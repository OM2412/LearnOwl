import { createReadStream, realpathSync, statSync } from 'node:fs'
import { realpath, stat } from 'node:fs/promises'
import path from 'node:path'

export const MIME_TYPES = Object.freeze({
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
})

const ENCODED_TRAVERSAL_PATTERN = /%2e|%2f|%5c|%00/i
const HASHED_ASSET_PATTERN = /^\/assets\/.+-[A-Za-z0-9_-]{6,}\.[a-z0-9]+$/i

function sendText(res, status, message, method, extraHeaders = {}) {
  if (res.writableEnded || res.destroyed) return
  const headers = {
    'Content-Type': 'text/plain; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    ...extraHeaders,
  }
  if (method === 'HEAD') {
    headers['Content-Length'] = Buffer.byteLength(message)
    res.writeHead(status, headers)
    res.end()
    return
  }
  res.writeHead(status, headers)
  res.end(message)
}

export function assertStaticAssetsExist(staticDir) {
  const resolvedRoot = path.resolve(staticDir)
  const indexPath = path.join(resolvedRoot, 'index.html')
  let indexStat
  try {
    indexStat = statSync(indexPath)
  } catch {
    throw new Error(
      `Production frontend assets are missing (${indexPath}). Run: npm ci --prefix client && npm run build --prefix client`,
    )
  }
  if (!indexStat.isFile()) {
    throw new Error(
      `Production frontend entry is not a regular file (${indexPath}). Run: npm ci --prefix client && npm run build --prefix client`,
    )
  }
  return { rootDir: resolvedRoot, indexPath }
}

function getCacheControl(decodedPath) {
  if (decodedPath === '/' || decodedPath === '/index.html') {
    return 'no-cache'
  }
  if (HASHED_ASSET_PATTERN.test(decodedPath) || decodedPath.startsWith('/assets/')) {
    return 'public, max-age=31536000, immutable'
  }
  return 'public, max-age=3600'
}

export function createStaticHandler(staticDir) {
  const { rootDir, indexPath } = assertStaticAssetsExist(staticDir)
  const realRootDir = realpathSync(rootDir)

  function isInsideRoot(targetPath, baseDir) {
    return targetPath === baseDir || targetPath.startsWith(baseDir + path.sep)
  }

  async function sendFile(req, res, filePath, cacheControl) {
    let realFilePath
    let fileStat
    try {
      realFilePath = await realpath(filePath)
      if (!isInsideRoot(realFilePath, realRootDir)) {
        sendText(res, 404, 'Not found', req.method)
        return
      }
      fileStat = await stat(realFilePath)
    } catch {
      sendText(res, 404, 'Not found', req.method)
      return
    }

    if (!fileStat.isFile()) {
      sendText(res, 404, 'Not found', req.method)
      return
    }

    const ext = path.extname(realFilePath).toLowerCase()
    const contentType = MIME_TYPES[ext] ?? 'application/octet-stream'

    if (res.writableEnded || res.destroyed) return
    res.writeHead(200, {
      'Content-Type': contentType,
      'Content-Length': fileStat.size,
      'Cache-Control': cacheControl,
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
    })

    if (req.method === 'HEAD') {
      res.end()
      return
    }

    const stream = createReadStream(realFilePath)
    stream.on('error', () => {
      if (!res.headersSent) {
        sendText(res, 500, 'Internal server error', req.method)
      } else if (!res.writableEnded && !res.destroyed) {
        res.destroy()
      }
    })
    res.once('close', () => {
      if (!stream.destroyed) stream.destroy()
    })
    stream.pipe(res)
  }

  return async function serveStatic(req, res, pathname) {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      sendText(res, 405, 'Method not allowed', req.method, {
        Allow: 'GET, HEAD',
      })
      return
    }

    const rawUrl = req.url ?? '/'
    const queryIndex = rawUrl.indexOf('?')
    const rawPath = queryIndex === -1 ? rawUrl : rawUrl.slice(0, queryIndex)
    if (
      ENCODED_TRAVERSAL_PATTERN.test(rawPath) ||
      rawPath.includes('\\') ||
      rawPath.includes('\0')
    ) {
      sendText(res, 400, 'Bad request', req.method)
      return
    }

    let decodedPath
    try {
      decodedPath = decodeURIComponent(pathname)
    } catch {
      sendText(res, 400, 'Bad request', req.method)
      return
    }

    if (
      !decodedPath.startsWith('/') ||
      decodedPath.includes('\\') ||
      decodedPath.includes('\0')
    ) {
      sendText(res, 400, 'Bad request', req.method)
      return
    }

    const segments = decodedPath.split('/')
    for (const segment of segments) {
      if (!segment) continue
      if (segment === '.' || segment === '..' || segment.startsWith('.')) {
        sendText(res, 404, 'Not found', req.method)
        return
      }
    }

    if (decodedPath === '/' || decodedPath === '/index.html') {
      await sendFile(req, res, indexPath, 'no-cache')
      return
    }

    const candidate = path.resolve(rootDir, decodedPath.replace(/^\/+/, ''))
    if (!isInsideRoot(candidate, rootDir)) {
      sendText(res, 404, 'Not found', req.method)
      return
    }

    let candidateStat = null
    try {
      candidateStat = await stat(candidate)
    } catch {
      candidateStat = null
    }

    if (candidateStat?.isFile()) {
      await sendFile(req, res, candidate, getCacheControl(decodedPath))
      return
    }

    // Never silently return index.html for missing assets or file-like paths.
    const baseName = path.posix.basename(decodedPath)
    if (decodedPath.startsWith('/assets/') || baseName.includes('.')) {
      sendText(res, 404, 'Not found', req.method)
      return
    }

    await sendFile(req, res, indexPath, 'no-cache')
  }
}
