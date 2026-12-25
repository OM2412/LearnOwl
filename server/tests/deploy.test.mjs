import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { createServer } from '../app.mjs'
import { loadConfig } from '../config.mjs'
import { assertStaticAssetsExist } from '../static.mjs'

function makeTempDist() {
  const base = mkdtempSync(path.join(os.tmpdir(), 'learnowl-deploy-'))
  const distDir = path.join(base, 'dist')
  const assetsDir = path.join(distDir, 'assets')
  mkdirSync(assetsDir, { recursive: true })
  writeFileSync(
    path.join(distDir, 'index.html'),
    '<!doctype html><html><head><title>LearnOwl</title></head><body><div id="root"></div></body></html>',
  )
  writeFileSync(
    path.join(assetsDir, 'app-AbCd1234.js'),
    'console.log("learnowl");',
  )
  writeFileSync(
    path.join(assetsDir, 'style-EfGh5678.css'),
    'body { margin: 0; }',
  )
  writeFileSync(
    path.join(assetsDir, 'logo-IjKl9012.png'),
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  )
  writeFileSync(
    path.join(assetsDir, 'hero-MnOp3456.webp'),
    Buffer.from('RIFF\x04\x00\x00\x00WEBPVP8 ', 'latin1'),
  )
  writeFileSync(
    path.join(distDir, 'favicon.svg'),
    '<svg xmlns="http://www.w3.org/2000/svg"></svg>',
  )
  // Sensitive sibling files outside distDir (must never be served).
  writeFileSync(path.join(base, '.env'), 'GEMINI_API_KEY=SECRET_MUST_NOT_LEAK')
  writeFileSync(path.join(base, 'secret.txt'), 'TOP_SECRET')
  return { base, distDir, assetsDir }
}

function rawRequest(port, reqPath, { method = 'GET', headers = {} } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      { host: '127.0.0.1', port, path: reqPath, method, headers },
      (res) => {
        const chunks = []
        res.on('data', (chunk) => chunks.push(chunk))
        res.on('end', () => {
          resolve({
            status: res.statusCode ?? 0,
            headers: res.headers,
            body: Buffer.concat(chunks),
          })
        })
      },
    )
    req.on('error', reject)
    req.end()
  })
}

async function withServer(options, fn) {
  const server = createServer({
    log: () => {},
    ...options,
    overrides: {
      port: 0,
      host: '127.0.0.1',
      ...(options?.overrides ?? {}),
    },
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address()
  try {
    await fn(port, `http://127.0.0.1:${port}`, server)
  } finally {
    await new Promise((resolve) => server.close(resolve))
  }
}

describe('deploy: config host/port and missing assets guard', () => {
  it('binds 0.0.0.0 and process.env.PORT in production, and 127.0.0.1:4317 in dev', () => {
    const prod = loadConfig({ NODE_ENV: 'production', PORT: '10000' })
    assert.equal(prod.host, '0.0.0.0')
    assert.equal(prod.port, 10000)
    assert.equal(prod.isProduction, true)
    assert.equal(prod.serveStatic, true)
    assert.deepEqual(prod.allowedOrigins, [])
    assert.equal(prod.strictOriginAllowlist, false)

    const prodWithOrigin = loadConfig({
      NODE_ENV: 'production',
      PORT: '8080',
      APP_ORIGIN: 'https://learnowl.onrender.com',
    })
    assert.equal(prodWithOrigin.strictOriginAllowlist, true)
    assert.deepEqual(prodWithOrigin.allowedOrigins, [
      'https://learnowl.onrender.com',
    ])

    const dev = loadConfig({})
    assert.equal(dev.host, '127.0.0.1')
    assert.equal(dev.port, 4317)
    assert.equal(dev.isProduction, false)
    assert.equal(dev.serveStatic, false)
    assert.deepEqual(dev.allowedOrigins, [
      'http://localhost:5173',
      'http://127.0.0.1:5173',
    ])
  })

  it('fails fast with a clear message when production frontend assets are missing', () => {
    const missingDir = path.join(os.tmpdir(), 'learnowl-does-not-exist-987654')
    assert.throws(
      () => assertStaticAssetsExist(missingDir),
      /Production frontend assets are missing.*npm ci --prefix client && npm run build --prefix client/,
    )
    assert.throws(
      () =>
        createServer({
          env: { NODE_ENV: 'production' },
          overrides: { staticDir: missingDir },
          log: () => {},
        }),
      /Production frontend assets are missing/,
    )
  })

  it('continues running in local development mode even without production assets', async () => {
    const missingDir = path.join(os.tmpdir(), 'learnowl-dev-missing-987654')
    await withServer(
      {
        env: {},
        overrides: { staticDir: missingDir, serveStatic: false },
      },
      async (_port, baseUrl) => {
        const res = await fetch(`${baseUrl}/api/ready`)
        assert.equal(res.status, 200)
        assert.deepEqual(await res.json(), {
          coach: false,
          plan: false,
          exercise: false,
          vision: false,
          voice: false,
        })
      },
    )
  })
})

describe('deploy: static frontend serving and security', () => {
  it('serves index.html, hashed assets with proper MIME/cache headers, HEAD, and SPA fallback', async () => {
    const { base, distDir } = makeTempDist()
    try {
      await withServer(
        {
          env: { NODE_ENV: 'production' },
          overrides: { staticDir: distDir },
        },
        async (port) => {
          const indexRes = await rawRequest(port, '/')
          assert.equal(indexRes.status, 200)
          assert.match(indexRes.headers['content-type'] ?? '', /^text\/html/i)
          assert.equal(indexRes.headers['cache-control'], 'no-cache')
          assert.equal(indexRes.headers['x-content-type-options'], 'nosniff')
          assert.match(indexRes.body.toString('utf8'), /<div id="root"><\/div>/)

          const headIndex = await rawRequest(port, '/', { method: 'HEAD' })
          assert.equal(headIndex.status, 200)
          assert.equal(headIndex.body.length, 0)
          assert.ok(Number(headIndex.headers['content-length']) > 0)

          const jsRes = await rawRequest(port, '/assets/app-AbCd1234.js')
          assert.equal(jsRes.status, 200)
          assert.match(jsRes.headers['content-type'] ?? '', /^text\/javascript/i)
          assert.equal(
            jsRes.headers['cache-control'],
            'public, max-age=31536000, immutable',
          )

          const headJs = await rawRequest(port, '/assets/app-AbCd1234.js', {
            method: 'HEAD',
          })
          assert.equal(headJs.status, 200)
          assert.equal(headJs.body.length, 0)
          assert.equal(
            Number(headJs.headers['content-length']),
            jsRes.body.length,
          )

          const cssRes = await rawRequest(port, '/assets/style-EfGh5678.css')
          assert.equal(cssRes.status, 200)
          assert.match(cssRes.headers['content-type'] ?? '', /^text\/css/i)

          const pngRes = await rawRequest(port, '/assets/logo-IjKl9012.png')
          assert.equal(pngRes.status, 200)
          assert.equal(pngRes.headers['content-type'], 'image/png')

          const webpRes = await rawRequest(port, '/assets/hero-MnOp3456.webp')
          assert.equal(webpRes.status, 200)
          assert.equal(webpRes.headers['content-type'], 'image/webp')

          const svgRes = await rawRequest(port, '/favicon.svg')
          assert.equal(svgRes.status, 200)
          assert.equal(svgRes.headers['content-type'], 'image/svg+xml')
          assert.equal(svgRes.headers['cache-control'], 'public, max-age=3600')

          // SPA fallback serves index.html with no-cache.
          for (const route of ['/practice', '/tutor/session']) {
            const spaRes = await rawRequest(port, route)
            assert.equal(spaRes.status, 200, `expected 200 for ${route}`)
            assert.match(spaRes.headers['content-type'] ?? '', /^text\/html/i)
            assert.equal(spaRes.headers['cache-control'], 'no-cache')
          }

          // Unsupported method on static route returns 405.
          const postRoot = await rawRequest(port, '/', { method: 'POST' })
          assert.equal(postRoot.status, 405)
          assert.equal(postRoot.headers.allow, 'GET, HEAD')

          // Missing static assets MUST return 404, not index.html.
          for (const missing of [
            '/assets/missing-12345678.js',
            '/nope.css',
            '/missing.png',
            '/favicon.ico',
          ]) {
            const res = await rawRequest(port, missing)
            assert.equal(res.status, 404, `expected 404 for ${missing}`)
            assert.equal(
              res.body.toString('utf8').includes('<div id="root">'),
              false,
            )
          }
        },
      )
    } finally {
      rmSync(base, { recursive: true, force: true })
    }
  })

  it('keeps unknown /api/* routes returning 404 JSON and /api/ready working', async () => {
    const { base, distDir } = makeTempDist()
    try {
      await withServer(
        {
          env: { NODE_ENV: 'production' },
          overrides: { staticDir: distDir },
        },
        async (port, baseUrl) => {
          const ready = await fetch(`${baseUrl}/api/ready`)
          assert.equal(ready.status, 200)
          assert.deepEqual(await ready.json(), {
            coach: false,
            plan: false,
            exercise: false,
            vision: false,
            voice: false,
          })

          for (const reqSpec of [
            { path: '/api/unknown', method: 'GET' },
            { path: '/api/plan', method: 'GET' },
            { path: '/api/does-not-exist', method: 'POST' },
          ]) {
            const res = await rawRequest(port, reqSpec.path, {
              method: reqSpec.method,
            })
            assert.equal(res.status, 404)
            assert.match(res.headers['content-type'] ?? '', /^application\/json/i)
            assert.equal(res.headers['cache-control'], 'no-store')
            assert.deepEqual(JSON.parse(res.body.toString('utf8')), {
              error: 'Not found',
            })
          }
        },
      )
    } finally {
      rmSync(base, { recursive: true, force: true })
    }
  })

  it('blocks path traversal, malformed URLs, dotfiles, and external symlinks', async () => {
    const { base, distDir } = makeTempDist()
    let symlinkCreated = false
    try {
      symlinkSync(
        path.join(base, 'secret.txt'),
        path.join(distDir, 'leak.txt'),
        'file',
      )
      symlinkCreated = true
    } catch {
      // Windows without Developer Mode may throw EPERM for symlinks.
    }

    try {
      await withServer(
        {
          env: { NODE_ENV: 'production' },
          overrides: { staticDir: distDir },
        },
        async (port) => {
          const attacks = [
            '/../.env',
            '/../server/app.mjs',
            '/%2e%2e/server/app.mjs',
            '/%2e%2e%2f.env',
            '/assets/..%2f..%2f.env',
            '/.env',
            '/.git/config',
            '/.node-version',
            '/%ZZ',
          ]
          for (const target of attacks) {
            const res = await rawRequest(port, target)
            assert.ok(
              res.status === 400 || res.status === 404,
              `expected 400/404 for ${target}, got ${res.status}`,
            )
            const text = res.body.toString('utf8')
            assert.equal(text.includes('SECRET_MUST_NOT_LEAK'), false)
            assert.equal(text.includes('TOP_SECRET'), false)
          }

          if (symlinkCreated) {
            const symRes = await rawRequest(port, '/leak.txt')
            assert.equal(symRes.status, 404)
            assert.equal(
              symRes.body.toString('utf8').includes('TOP_SECRET'),
              false,
            )
          }
        },
      )
    } finally {
      rmSync(base, { recursive: true, force: true })
    }
  })
})

describe('deploy: production origin enforcement', () => {
  it('allows same-origin HTTPS and rejects cross-origin, insecure HTTP, and spoofed forwarded headers', async () => {
    const { base, distDir } = makeTempDist()
    try {
      await withServer(
        {
          env: { NODE_ENV: 'production' },
          overrides: { staticDir: distDir },
        },
        async (port) => {
          const sameOriginHttps = await rawRequest(port, '/api/ready', {
            headers: {
              Host: 'learnowl.onrender.com',
              Origin: 'https://learnowl.onrender.com',
            },
          })
          assert.equal(sameOriginHttps.status, 200)

          const loopbackHttp = await rawRequest(port, '/api/ready', {
            headers: {
              Host: `127.0.0.1:${port}`,
              Origin: `http://127.0.0.1:${port}`,
            },
          })
          assert.equal(loopbackHttp.status, 200)

          for (const badHeaders of [
            {
              Host: 'learnowl.onrender.com',
              Origin: 'https://evil.example',
            },
            {
              Host: 'learnowl.onrender.com',
              Origin: 'http://localhost:5173',
            },
            {
              Host: 'learnowl.onrender.com',
              Origin: 'http://learnowl.onrender.com',
            },
            {
              Host: 'learnowl.onrender.com',
              Origin: 'https://spoofed.example',
              'X-Forwarded-Host': 'spoofed.example',
              'X-Forwarded-Proto': 'https',
            },
          ]) {
            const res = await rawRequest(port, '/api/ready', {
              headers: badHeaders,
            })
            assert.equal(res.status, 403)
          }
        },
      )

      // When APP_ORIGIN is set in production, only that allowlist is accepted.
      await withServer(
        {
          env: {
            NODE_ENV: 'production',
            APP_ORIGIN: 'https://learnowl.onrender.com',
          },
          overrides: { staticDir: distDir },
        },
        async (port) => {
          const allowed = await rawRequest(port, '/api/ready', {
            headers: {
              Host: 'other.internal',
              Origin: 'https://learnowl.onrender.com',
            },
          })
          assert.equal(allowed.status, 200)

          const pinnedReject = await rawRequest(port, '/api/ready', {
            headers: {
              Host: 'other.internal',
              Origin: 'https://other.internal',
            },
          })
          assert.equal(pinnedReject.status, 403)
        },
      )
    } finally {
      rmSync(base, { recursive: true, force: true })
    }
  })
})
