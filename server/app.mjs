import { createServer as createHttpServer } from 'node:http'
import { loadConfig, loadGeminiConfig } from './config.mjs'
import { createGeminiCoachProvider } from './providers/gemini.mjs'
import {
  HttpError,
  applyCorsHeaders,
  createRateLimiter,
  createRequestAbortSignal,
  hasJsonContentType,
  isAllowedOrigin,
  readJsonBody,
  sendJson,
} from './security.mjs'
import {
  MAX_COACH_BODY_BYTES,
  validateCoachRequest,
  validateCoachResponse,
} from './validators/coach.mjs'

export function getReadyPayload(config) {
  const geminiConfigured = Boolean(config?.capabilities?.gemini)
  // Milestone 2 implements /api/coach only; other routes stay false until implemented.
  return {
    coach: geminiConfigured,
    plan: false,
    exercise: false,
    vision: false,
    voice: false,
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
  const coachRateLimiter =
    options.coachRateLimiter ??
    createRateLimiter({
      windowMs: config.coachRateLimitWindowMs,
      maxRequests: config.coachRateLimitMax,
      trustProxy: config.trustProxy,
    })
  const geminiConfig = loadGeminiConfig(
    options.env ?? process.env,
    options.geminiOverrides,
  )
  const coachProvider =
    options.coachProvider ??
    createGeminiCoachProvider({
      ...geminiConfig,
      fetchImpl: options.fetchImpl,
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

      if (pathname === '/api/coach') {
        if (req.method === 'OPTIONS') {
          res.writeHead(204, {
            'Cache-Control': 'no-store',
            'X-Content-Type-Options': 'nosniff',
          })
          res.end()
          return
        }
        if (req.method !== 'POST') {
          sendJson(
            res,
            405,
            { error: 'Method not allowed' },
            { Allow: 'POST, OPTIONS' },
          )
          return
        }

        const coachLimit = coachRateLimiter.check(req)
        if (!coachLimit.allowed) {
          sendJson(
            res,
            429,
            { error: 'Too many requests' },
            { 'Retry-After': String(coachLimit.retryAfterSeconds) },
          )
          return
        }

        if (!hasJsonContentType(req)) {
          sendJson(res, 415, { error: 'Content-Type must be application/json' })
          return
        }

        const rawBody = await readJsonBody(req, {
          maxBytes: MAX_COACH_BODY_BYTES,
          signal,
        })
        const validated = validateCoachRequest(rawBody)

        if (!config.capabilities.gemini && !options.coachProvider) {
          sendJson(res, 503, { error: 'AI coach is not configured' })
          return
        }

        const suggestion = await coachProvider(validated, { signal })
        const safeSuggestion = validateCoachResponse(suggestion)
        if (!safeSuggestion) {
          throw new HttpError(502, 'Invalid coach response')
        }

        if (!signal.aborted) {
          sendJson(res, 200, safeSuggestion)
        }
        return
      }

      sendJson(res, 404, { error: 'Not found' })
    } catch (error) {
      if (error instanceof HttpError) {
        if (error.status === 499 || signal.aborted) {
          return
        }
        sendJson(res, error.status, { error: error.message })
        return
      }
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
  const geminiConfig = loadGeminiConfig(
    options.env ?? process.env,
    options.geminiOverrides,
  )
  const server = createHttpServer(createRequestHandler(config, options))
  server.headersTimeout = 10_000
  server.requestTimeout = Math.max(30_000, geminiConfig.timeoutMs + 5_000)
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
