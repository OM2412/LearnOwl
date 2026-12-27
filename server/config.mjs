import { fileURLToPath } from 'node:url'

export const DEFAULTS = Object.freeze({
  port: 4317,
  devHost: '127.0.0.1',
  prodHost: '0.0.0.0',
  staticDir: fileURLToPath(new URL('../client/dist', import.meta.url)),
  rateLimitWindowMs: 60_000,
  rateLimitMax: 60,
  coachRateLimitWindowMs: 60_000,
  coachRateLimitMax: 12,
  visionRateLimitWindowMs: 60_000,
  visionRateLimitMax: 5,
  maxJsonBytes: 16 * 1024,
  // Fallback model ID when GEMINI_MODEL is unset/invalid; deployments should set
  // GEMINI_MODEL explicitly to a model enabled on their configured GEMINI_API_KEY.
  geminiModel: 'gemini-3.8-flash',
  geminiTimeoutMs: 30_000,
  maxGeminiTimeoutMs: 60_000,
  geminiVisionTimeoutMs: 45_000,
  maxGeminiVisionTimeoutMs: 60_000,
  defaultOrigins: Object.freeze([
    'http://localhost:5173',
    'http://127.0.0.1:5173',
  ]),
})

const PLACEHOLDER_KEY_PATTERN =
  /^(your[_-]|replace[_-]|placeholder|changeme|example)/i

export function hasConfiguredKey(raw) {
  if (typeof raw !== 'string') return false
  const trimmed = raw.trim()
  if (trimmed.length < 8) return false
  if (/\s/.test(trimmed)) return false
  if (PLACEHOLDER_KEY_PATTERN.test(trimmed)) return false
  return true
}

export function parseOrigins(raw) {
  if (typeof raw !== 'string') return []
  const origins = []
  for (const part of raw.split(',')) {
    const entry = part.trim()
    if (!entry) continue
    try {
      const parsed = new URL(entry)
      if (
        (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
        parsed.origin === entry &&
        !origins.includes(parsed.origin)
      ) {
        origins.push(parsed.origin)
      }
    } catch {
      // Ignore invalid origin entries.
    }
  }
  return origins
}

function parsePort(raw, fallback) {
  if (raw === undefined || raw === null || raw === '') return fallback
  const text = String(raw).trim()
  if (!/^\d+$/.test(text)) return fallback
  const value = Number(text)
  if (!Number.isInteger(value) || value < 0 || value > 65535) return fallback
  return value
}

function parsePositiveInt(raw, fallback) {
  if (raw === undefined || raw === null || raw === '') return fallback
  const value = Number(raw)
  if (!Number.isInteger(value) || value <= 0) return fallback
  return value
}

export function loadConfig(env = process.env, overrides = {}) {
  const isProduction = (overrides.nodeEnv ?? env.NODE_ENV) === 'production'
  const port = parsePort(
    overrides.port ?? env.PORT ?? env.API_PORT,
    DEFAULTS.port,
  )
  const host =
    overrides.host ??
    env.HOST ??
    (isProduction || env.PORT ? DEFAULTS.prodHost : DEFAULTS.devHost)

  let allowedOrigins
  let strictOriginAllowlist = false
  if (Array.isArray(overrides.allowedOrigins)) {
    allowedOrigins = parseOrigins(overrides.allowedOrigins.join(','))
    strictOriginAllowlist = isProduction && allowedOrigins.length > 0
  } else if (typeof env.APP_ORIGIN === 'string' && env.APP_ORIGIN.trim()) {
    allowedOrigins = parseOrigins(env.APP_ORIGIN)
    strictOriginAllowlist = isProduction && allowedOrigins.length > 0
  } else if (isProduction) {
    allowedOrigins = []
  } else {
    allowedOrigins = [...DEFAULTS.defaultOrigins]
  }

  const staticDir = overrides.staticDir ?? DEFAULTS.staticDir
  const serveStatic =
    overrides.serveStatic !== undefined
      ? Boolean(overrides.serveStatic)
      : isProduction || Boolean(overrides.staticDir)

  const rateLimitWindowMs = parsePositiveInt(
    overrides.rateLimitWindowMs ?? env.RATE_LIMIT_WINDOW_MS,
    DEFAULTS.rateLimitWindowMs,
  )
  const rateLimitMax = parsePositiveInt(
    overrides.rateLimitMax ?? env.RATE_LIMIT_MAX,
    DEFAULTS.rateLimitMax,
  )
  const coachRateLimitWindowMs = parsePositiveInt(
    overrides.coachRateLimitWindowMs ?? env.COACH_RATE_LIMIT_WINDOW_MS,
    DEFAULTS.coachRateLimitWindowMs,
  )
  const coachRateLimitMax = parsePositiveInt(
    overrides.coachRateLimitMax ?? env.COACH_RATE_LIMIT_MAX,
    DEFAULTS.coachRateLimitMax,
  )
  const visionRateLimitWindowMs = parsePositiveInt(
    overrides.visionRateLimitWindowMs ?? env.VISION_RATE_LIMIT_WINDOW_MS,
    DEFAULTS.visionRateLimitWindowMs,
  )
  const visionRateLimitMax = parsePositiveInt(
    overrides.visionRateLimitMax ?? env.VISION_RATE_LIMIT_MAX,
    DEFAULTS.visionRateLimitMax,
  )
  const trustProxy = Boolean(overrides.trustProxy ?? false)
  const trustVercelIp = Boolean(overrides.trustVercelIp ?? false)

  // Expose configuration booleans only; never retain raw API keys or model names in config.
  const capabilities = Object.freeze({
    gemini: hasConfiguredKey(env.GEMINI_API_KEY),
    sarvam: hasConfiguredKey(env.SARVAM_API_KEY),
  })

  return Object.freeze({
    port,
    host,
    isProduction,
    allowedOrigins: Object.freeze(allowedOrigins),
    strictOriginAllowlist,
    staticDir,
    serveStatic,
    rateLimitWindowMs,
    rateLimitMax,
    coachRateLimitWindowMs,
    coachRateLimitMax,
    visionRateLimitWindowMs,
    visionRateLimitMax,
    trustProxy,
    trustVercelIp,
    capabilities,
  })
}

const VALID_MODEL_PATTERN = /^[a-z0-9][a-z0-9._-]{1,63}$/i

function parseBoundedPositiveInt(raw, fallback, max) {
  if (raw === undefined || raw === null || raw === '') return fallback
  const text = String(raw).trim()
  if (!/^\d+$/.test(text)) return fallback
  const value = Number(text)
  if (!Number.isSafeInteger(value) || value <= 0) return fallback
  return Math.min(value, max)
}

export function loadGeminiConfig(env = process.env, overrides = {}) {
  const candidateKey =
    overrides.apiKey !== undefined ? overrides.apiKey : env.GEMINI_API_KEY
  const apiKey = hasConfiguredKey(candidateKey) ? candidateKey.trim() : null

  const rawModel =
    typeof (overrides.model ?? env.GEMINI_MODEL) === 'string'
      ? (overrides.model ?? env.GEMINI_MODEL).trim()
      : ''
  const model = VALID_MODEL_PATTERN.test(rawModel)
    ? rawModel
    : DEFAULTS.geminiModel

  const timeoutMs = parseBoundedPositiveInt(
    overrides.timeoutMs ?? env.GEMINI_TIMEOUT_MS,
    DEFAULTS.geminiTimeoutMs,
    DEFAULTS.maxGeminiTimeoutMs,
  )
  const visionTimeoutMs = parseBoundedPositiveInt(
    overrides.visionTimeoutMs ?? env.GEMINI_VISION_TIMEOUT_MS,
    DEFAULTS.geminiVisionTimeoutMs,
    DEFAULTS.maxGeminiVisionTimeoutMs,
  )

  return { apiKey, model, timeoutMs, visionTimeoutMs }
}
