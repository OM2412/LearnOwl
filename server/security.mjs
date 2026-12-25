import { isIP } from 'node:net'

export class HttpError extends Error {
  constructor(status, message) {
    super(message)
    this.name = 'HttpError'
    this.status = status
  }
}

export function sendJson(res, status, payload, extraHeaders = {}) {
  if (res.writableEnded || res.destroyed) return
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...extraHeaders,
  })
  res.end(JSON.stringify(payload))
}

const VALID_HOST_PATTERN = /^(?:[a-z0-9.-]+|\[::1\])(?::\d{1,5})?$/i
const LOOPBACK_HOST_PATTERN = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?$/i

export function isAllowedOrigin(req, allowedOrigins = [], options = {}) {
  const rawOrigin = req.headers?.origin
  if (rawOrigin === undefined || rawOrigin === null || rawOrigin === '') {
    return { allowed: true, origin: null }
  }
  if (typeof rawOrigin !== 'string') {
    return { allowed: false, origin: null }
  }

  let parsed
  try {
    parsed = new URL(rawOrigin)
  } catch {
    return { allowed: false, origin: rawOrigin }
  }

  if (
    parsed.origin !== rawOrigin ||
    (parsed.protocol !== 'http:' && parsed.protocol !== 'https:')
  ) {
    return { allowed: false, origin: rawOrigin }
  }

  if (allowedOrigins.includes(rawOrigin)) {
    return { allowed: true, origin: rawOrigin }
  }

  if (options.strictOriginAllowlist) {
    return { allowed: false, origin: rawOrigin }
  }

  // Only inspect the Host header; never trust forwarded host/protocol headers.
  const host = req.headers?.host
  if (typeof host === 'string' && VALID_HOST_PATTERN.test(host)) {
    if (options.isProduction) {
      if (rawOrigin === `https://${host}`) {
        return { allowed: true, origin: rawOrigin }
      }
      if (LOOPBACK_HOST_PATTERN.test(host) && rawOrigin === `http://${host}`) {
        return { allowed: true, origin: rawOrigin }
      }
    } else if (rawOrigin === `http://${host}` || rawOrigin === `https://${host}`) {
      return { allowed: true, origin: rawOrigin }
    }
  }

  return { allowed: false, origin: rawOrigin }
}

export function applyCorsHeaders(res, origin) {
  if (!origin) return
  res.setHeader('Access-Control-Allow-Origin', origin)
  res.setHeader('Vary', 'Origin')
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
}

export function hasJsonContentType(req) {
  const value = req.headers?.['content-type']
  if (typeof value !== 'string') return false
  return /^application\/json(?:\s*;|$)/i.test(value)
}

function getClientIp(req, { trustProxy = false, trustVercelIp = false } = {}) {
  if (trustVercelIp) {
    // On Vercel only, trust Vercel's edge-set IP header after strict IP validation.
    const vercelForwarded = req.headers?.['x-vercel-forwarded-for']
    if (typeof vercelForwarded === 'string' && vercelForwarded.trim()) {
      const candidate = vercelForwarded.split(',')[0].trim()
      if (isIP(candidate) !== 0) {
        return candidate
      }
    }
    return req.socket?.remoteAddress || 'unknown'
  }
  if (trustProxy) {
    const forwarded = req.headers?.['x-forwarded-for']
    if (typeof forwarded === 'string' && forwarded.trim()) {
      return forwarded.split(',')[0].trim()
    }
  }
  return req.socket?.remoteAddress || 'unknown'
}

export function createRateLimiter({
  windowMs = 60_000,
  maxRequests = 60,
  trustProxy = false,
  trustVercelIp = false,
  now = () => Date.now(),
} = {}) {
  const buckets = new Map()

  function prune(cutoff) {
    for (const [ip, timestamps] of buckets) {
      while (timestamps.length > 0 && timestamps[0] <= cutoff) {
        timestamps.shift()
      }
      if (timestamps.length === 0) {
        buckets.delete(ip)
      }
    }
  }

  return {
    check(req) {
      const currentTime = now()
      const cutoff = currentTime - windowMs
      prune(cutoff)

      const ip = getClientIp(req, { trustProxy, trustVercelIp })
      let timestamps = buckets.get(ip)
      if (!timestamps) {
        timestamps = []
        buckets.set(ip, timestamps)
      }

      if (timestamps.length >= maxRequests) {
        const retryAfterMs = Math.max(0, timestamps[0] + windowMs - currentTime)
        return {
          allowed: false,
          retryAfterSeconds: Math.max(1, Math.ceil(retryAfterMs / 1000)),
        }
      }

      timestamps.push(currentTime)
      return { allowed: true, retryAfterSeconds: 0 }
    },
    reset() {
      buckets.clear()
    },
  }
}

export function createRequestAbortSignal(req, res) {
  const controller = new AbortController()
  const onAbort = () => {
    if (!controller.signal.aborted) {
      controller.abort()
    }
  }
  const onClose = () => {
    if (!res.writableEnded) {
      onAbort()
    }
  }
  req.once('aborted', onAbort)
  res.once('close', onClose)
  res.once('finish', () => {
    req.removeListener('aborted', onAbort)
    res.removeListener('close', onClose)
  })
  return controller.signal
}

export function readJsonBody(req, { maxBytes = 16 * 1024, signal } = {}) {
  const rawLength = req.headers?.['content-length']
  if (rawLength !== undefined) {
    const contentLength = Number(rawLength)
    if (!Number.isFinite(contentLength) || contentLength < 0) {
      return Promise.reject(new HttpError(400, 'Invalid Content-Length header'))
    }
    if (contentLength > maxBytes) {
      return Promise.reject(new HttpError(413, 'Payload too large'))
    }
  }

  if (signal?.aborted) {
    return Promise.reject(new HttpError(499, 'Client closed request'))
  }

  // Check readableEnded BEFORE touching req.body so lazy body getters never pre-consume unread streams.
  if (req.readableEnded) {
    const preParsed = req.body
    if (preParsed === undefined) {
      return Promise.reject(new HttpError(400, 'Request body is required'))
    }
    if (Buffer.isBuffer(preParsed)) {
      if (preParsed.byteLength === 0) {
        return Promise.reject(new HttpError(400, 'Request body is required'))
      }
      if (preParsed.byteLength > maxBytes) {
        return Promise.reject(new HttpError(413, 'Payload too large'))
      }
      try {
        return Promise.resolve(JSON.parse(preParsed.toString('utf8')))
      } catch {
        return Promise.reject(new HttpError(400, 'Invalid JSON body'))
      }
    }
    if (typeof preParsed === 'string') {
      const byteLength = Buffer.byteLength(preParsed, 'utf8')
      if (byteLength === 0) {
        return Promise.reject(new HttpError(400, 'Request body is required'))
      }
      if (byteLength > maxBytes) {
        return Promise.reject(new HttpError(413, 'Payload too large'))
      }
      try {
        return Promise.resolve(JSON.parse(preParsed))
      } catch {
        return Promise.reject(new HttpError(400, 'Invalid JSON body'))
      }
    }
    if (
      preParsed === null ||
      typeof preParsed === 'object' ||
      typeof preParsed === 'number' ||
      typeof preParsed === 'boolean'
    ) {
      let serialized
      try {
        serialized = JSON.stringify(preParsed)
      } catch {
        return Promise.reject(new HttpError(400, 'Invalid JSON body'))
      }
      if (typeof serialized !== 'string') {
        return Promise.reject(new HttpError(400, 'Invalid JSON body'))
      }
      if (Buffer.byteLength(serialized, 'utf8') > maxBytes) {
        return Promise.reject(new HttpError(413, 'Payload too large'))
      }
      try {
        return Promise.resolve(JSON.parse(serialized))
      } catch {
        return Promise.reject(new HttpError(400, 'Invalid JSON body'))
      }
    }
    return Promise.reject(new HttpError(400, 'Invalid JSON body'))
  }

  return new Promise((resolve, reject) => {
    const chunks = []
    let totalBytes = 0
    let settled = false

    const cleanup = () => {
      req.removeListener('data', onData)
      req.removeListener('end', onEnd)
      req.removeListener('error', onError)
      req.removeListener('aborted', onAborted)
      signal?.removeEventListener('abort', onAborted)
    }

    const fail = (error) => {
      if (settled) return
      settled = true
      cleanup()
      reject(error)
    }

    const onAborted = () => {
      fail(new HttpError(499, 'Client closed request'))
    }

    const onError = () => {
      fail(new HttpError(400, 'Malformed request stream'))
    }

    const onData = (chunk) => {
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
      totalBytes += buffer.byteLength
      if (totalBytes > maxBytes) {
        fail(new HttpError(413, 'Payload too large'))
        req.resume()
        return
      }
      chunks.push(buffer)
    }

    const onEnd = () => {
      if (settled) return
      settled = true
      cleanup()
      if (totalBytes === 0) {
        reject(new HttpError(400, 'Request body is required'))
        return
      }
      try {
        const text = Buffer.concat(chunks, totalBytes).toString('utf8')
        resolve(JSON.parse(text))
      } catch {
        reject(new HttpError(400, 'Invalid JSON body'))
      }
    }

    req.on('data', onData)
    req.once('end', onEnd)
    req.once('error', onError)
    req.once('aborted', onAborted)
    signal?.addEventListener('abort', onAborted, { once: true })
  })
}
