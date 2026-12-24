import { createServer as createHttpServer } from 'node:http'
import { loadConfig } from './config.mjs'
import {
  applyCorsHeaders,
  createRateLimiter,
  createRequestAbortSignal,
  isAllowedOrigin,
  sendJson,
} from './security.mjs'

export function getReadyPayload(config) {
  const geminiConfigured = Boolean(config?.capabilities?.gemini)
  const sarvamConfigured = Boolean(config?.capabilities?.sarvam)
  return {
    coach: geminiConfigured,
    plan: geminiConfigured,
    exercise: geminiConfigured,
    vision: geminiConfigured,
    voice: sarvamConfigured,
  }
}

function defaultLog(entry) {
  console.log(JSON.stringify(entry))
}

export function createRequestHandler(config, options = {}) {
  const rateLimiter =
    options.rateLimiter ??
    createRateLimiter({
      windowMs: config.rateLimitWindowMs,
      maxRequests: config.rateLimitMax,
      trustProxy: config.trustProxy,
    })
  const log = options.log ?? defaultLog

  return async function handleRequest(req, res) {
    const signal = createRequestAbortSignal(req, res)
    let pathname = '/'
    try {
      const url = new URL(req.url ?? '/', 'http://localhost')
      pathname = url.pathname

      const originCheck = isAllowedOrigin(req, config.allowedOrigins)
      if (!originCheck.allowed) {
        sendJson(res, 403, { error: 'Origin not allowed' })
        return
      }
      if (originCheck.origin) {
        applyCorsHeaders(res, originCheck.origin)
      }

      const limit = rateLimiter.check(req)
      if (!limit.allowed) {
        sendJson(
          res,
          429,
          { error: 'Too many requests' },
          { 'Retry-After': String(limit.retryAfterSeconds) },
        )
        return
      }

      if (signal.aborted) {
        return
      }

      if (pathname === '/api/ready') {
        if (req.method === 'OPTIONS') {
          res.writeHead(204, {
            'Cache-Control': 'no-store',
            'X-Content-Type-Options': 'nosniff',
          })
          res.end()
          return
        }
        if (req.method === 'GET') {
          sendJson(res, 200, getReadyPayload(config))
          return
        }
        sendJson(
          res,
          405,
          { error: 'Method not allowed' },
          { Allow: 'GET, OPTIONS' },
        )
        return
      }

      sendJson(res, 404, { error: 'Not found' })
    } catch (error) {
      log({
        event: 'request_error',
        method: req.method,
        path: pathname,
        name: error?.name ?? 'Error',
        code: error?.code ?? null,
      })
      if (!res.headersSent) {
        sendJson(res, 500, { error: 'Internal server error' })
      } else if (!res.writableEnded && !res.destroyed) {
        res.end()
      }
    }
  }
}

export function createServer(options = {}) {
  const config =
    options.config ?? loadConfig(options.env ?? process.env, options.overrides)
  const server = createHttpServer(createRequestHandler(config, options))
  server.headersTimeout = 10_000
  server.requestTimeout = 30_000
  server.keepAliveTimeout = 5_000
  server.on('clientError', (_err, socket) => {
    if (socket.writable && !socket.destroyed) {
      socket.end(
        'HTTP/1.1 400 Bad Request\r\n' +
          'Content-Type: application/json; charset=utf-8\r\n' +
          'Cache-Control: no-store\r\n' +
          'X-Content-Type-Options: nosniff\r\n' +
          'Connection: close\r\n\r\n' +
          '{"error":"Bad request"}',
      )
    }
    socket.destroy()
  })
  server.config = config
  return server
}
