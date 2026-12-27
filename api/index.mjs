import { createRequestHandler } from '../server/app.mjs'
import { loadConfig } from '../server/config.mjs'

const HOSTNAME_PATTERN =
  /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i

export function toValidVercelHttpsOrigin(rawHost) {
  if (typeof rawHost !== 'string') return null
  const trimmed = rawHost.trim()
  if (!trimmed || !HOSTNAME_PATTERN.test(trimmed)) return null
  try {
    const parsed = new URL(`https://${trimmed}`)
    if (parsed.protocol !== 'https:' || parsed.hostname !== trimmed.toLowerCase()) {
      return null
    }
    return parsed.origin
  } catch {
    return null
  }
}

export function resolveVercelConfig(env = process.env, overrides = {}) {
  const isVercel = env.VERCEL === '1'
  const vercelEnv = env.VERCEL_ENV
  const mergedOverrides = {
    serveStatic: false,
    trustVercelIp: isVercel,
    ...overrides,
  }

  if (vercelEnv === 'preview') {
    mergedOverrides.nodeEnv = overrides.nodeEnv ?? 'production'
    if (overrides.allowedOrigins === undefined) {
      const previewOrigins = []
      for (const candidate of [env.VERCEL_URL, env.VERCEL_BRANCH_URL]) {
        const origin = toValidVercelHttpsOrigin(candidate)
        if (origin && !previewOrigins.includes(origin)) {
          previewOrigins.push(origin)
        }
      }
      mergedOverrides.allowedOrigins = previewOrigins
    }
  } else if (vercelEnv === 'production') {
    mergedOverrides.nodeEnv = overrides.nodeEnv ?? 'production'
  }

  return loadConfig(env, mergedOverrides)
}

export function normalizeVercelRequestUrl(rawUrl) {
  let parsed
  try {
    parsed = new URL(rawUrl || '/', 'http://localhost')
  } catch {
    return '/api/__invalid'
  }

  if (
    parsed.pathname === '/api/index' ||
    parsed.pathname === '/api/index.mjs' ||
    parsed.pathname === '/api'
  ) {
    const routeParam = parsed.searchParams.get('__route')
    if (routeParam !== null) {
      parsed.searchParams.delete('__route')
      const cleaned = routeParam.replace(/^\/+/, '')
      if (cleaned.includes('..') || cleaned.includes('\\') || cleaned.includes('\0')) {
        return `/api/__invalid${parsed.search}`
      }
      const pathname = cleaned ? `/api/${cleaned}` : '/api'
      return `${pathname}${parsed.search}`
    }
  }

  return `${parsed.pathname}${parsed.search}`
}

export function createVercelHandler(options = {}) {
  const env = options.env ?? process.env
  const config = options.config ?? resolveVercelConfig(env, options.overrides)
  const handleRequest = createRequestHandler(config, { ...options, env })

  return async function vercelHandler(req, res) {
    req.url = normalizeVercelRequestUrl(req.url)
    await handleRequest(req, res)
  }
}

let cachedHandler = null

function getDefaultHandler() {
  if (!cachedHandler) {
    cachedHandler = createVercelHandler()
  }
  return cachedHandler
}

export default async function handler(req, res) {
  return getDefaultHandler()(req, res)
}
