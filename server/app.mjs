import { createServer as createHttpServer } from 'node:http'
import { loadConfig, loadGeminiConfig } from './config.mjs'
import { createGeminiCoachProvider } from './providers/gemini.mjs'
import { createGeminiVisionProvider } from './providers/gemini-vision.mjs'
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
import {
  MAX_VISION_BODY_BYTES,
  validateVisionRequest,
  validateVisionResponse,
} from './validators/vision.mjs'
import { assertStaticAssetsExist, createStaticHandler } from './static.mjs'

export function getReadyPayload(config) {
  const geminiConfigured = Boolean(config?.capabilities?.gemini)
  // Milestone 3 implements /api/coach and /api/read-image; other routes stay false until implemented.
  return {
    coach: geminiConfigured,
    plan: false,
    exercise: false,
    vision: geminiConfigured,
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
      trustVercelIp: config.trustVercelIp,
    })
  const coachRateLimiter =
    options.coachRateLimiter ??
    createRateLimiter({
      windowMs: config.coachRateLimitWindowMs,
      maxRequests: config.coachRateLimitMax,
      trustProxy: config.trustProxy,
      trustVercelIp: config.trustVercelIp,
    })
  const visionRateLimiter =
    options.visionRateLimiter ??
    createRateLimiter({
      windowMs: config.visionRateLimitWindowMs,
      maxRequests: config.visionRateLimitMax,
      trustProxy: config.trustProxy,
      trustVercelIp: config.trustVercelIp,
    })
  const geminiConfig = loadGeminiConfig(
    options.env ?? process.env,
    options.geminiOverrides,
  )
  const log = options.log ?? defaultLog
  const coachProvider =
    options.coachProvider ??
    createGeminiCoachProvider({
      apiKey: geminiConfig.apiKey,
      model: geminiConfig.model,
      timeoutMs: geminiConfig.timeoutMs,
      fetchImpl: options.fetchImpl,
      log,
    })
  const visionProvider =
    options.visionProvider ??
    createGeminiVisionProvider({
      apiKey: geminiConfig.apiKey,
      model: geminiConfig.model,
      timeoutMs: geminiConfig.visionTimeoutMs,
      fetchImpl: options.fetchImpl,
      log,
    })
  const staticHandler = config.serveStatic
    ? (options.staticHandler ?? createStaticHandler(config.staticDir))
    : null

  return async function handleRequest(req, res) {
    const signal = createRequestAbortSignal(req, res)
    let pathname = '/'
    try {
      const url = new URL(req.url ?? '/', 'http://localhost')
      pathname = url.pathname

      const isApiRoute = pathname === '/api' || pathname.startsWith('/api/')
      if (!isApiRoute && staticHandler) {
        await staticHandler(req, res, pathname)
        return
      }

      const originCheck = isAllowedOrigin(req, config.allowedOrigins, {
        isProduction: config.isProduction,
        strictOriginAllowlist: config.strictOriginAllowlist,
      })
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

      if (pathname === '/api/read-image') {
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

        const visionLimit = visionRateLimiter.check(req)
        if (!visionLimit.allowed) {
          sendJson(
            res,
            429,
            { error: 'Too many requests' },
            { 'Retry-After': String(visionLimit.retryAfterSeconds) },
          )
          return
        }

        if (!hasJsonContentType(req)) {
          sendJson(res, 415, { error: 'Content-Type must be application/json' })
          return
        }

        const rawBody = await readJsonBody(req, {
          maxBytes: MAX_VISION_BODY_BYTES,
          signal,
        })
        const validated = validateVisionRequest(rawBody)

        if (!config.capabilities.gemini && !options.visionProvider) {
          sendJson(res, 503, { error: 'Image reading is not configured' })
          return
        }

        const result = await visionProvider(validated, { signal })
        const safeResult = validateVisionResponse(result)
        if (!safeResult) {
          throw new HttpError(502, 'Invalid image reading response')
        }

        if (!signal.aborted) {
          sendJson(res, 200, safeResult)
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
  if (config.serveStatic && !options.staticHandler) {
    assertStaticAssetsExist(config.staticDir)
  }
  const geminiConfig = loadGeminiConfig(
    options.env ?? process.env,
    options.geminiOverrides,
  )
  const server = createHttpServer(createRequestHandler(config, options))
  server.headersTimeout = 10_000
  server.requestTimeout = Math.max(
    30_000,
    geminiConfig.timeoutMs + 5_000,
    geminiConfig.visionTimeoutMs + 5_000,
  )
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
