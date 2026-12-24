export const DEFAULTS = Object.freeze({
  port: 4317,
  devHost: '127.0.0.1',
  prodHost: '0.0.0.0',
  rateLimitWindowMs: 60_000,
  rateLimitMax: 60,
  maxJsonBytes: 16 * 1024,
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
  const port = parsePort(
    overrides.port ?? env.PORT ?? env.API_PORT,
    DEFAULTS.port,
  )
  const host =
    overrides.host ??
    env.HOST ??
    (env.PORT ? DEFAULTS.prodHost : DEFAULTS.devHost)

  let allowedOrigins
  if (Array.isArray(overrides.allowedOrigins)) {
    allowedOrigins = parseOrigins(overrides.allowedOrigins.join(','))
  } else if (typeof env.APP_ORIGIN === 'string' && env.APP_ORIGIN.trim()) {
    allowedOrigins = parseOrigins(env.APP_ORIGIN)
  } else {
    allowedOrigins = [...DEFAULTS.defaultOrigins]
  }

  const rateLimitWindowMs = parsePositiveInt(
    overrides.rateLimitWindowMs ?? env.RATE_LIMIT_WINDOW_MS,
    DEFAULTS.rateLimitWindowMs,
  )
  const rateLimitMax = parsePositiveInt(
    overrides.rateLimitMax ?? env.RATE_LIMIT_MAX,
    DEFAULTS.rateLimitMax,
  )
  const trustProxy = Boolean(overrides.trustProxy ?? false)

  // Expose configuration booleans only; never retain raw API keys in config.
  const capabilities = Object.freeze({
    gemini: hasConfiguredKey(env.GEMINI_API_KEY),
    sarvam: hasConfiguredKey(env.SARVAM_API_KEY),
  })

  return Object.freeze({
    port,
    host,
    allowedOrigins: Object.freeze(allowedOrigins),
    rateLimitWindowMs,
    rateLimitMax,
    trustProxy,
    capabilities,
  })
}
