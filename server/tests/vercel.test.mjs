import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { Readable } from 'node:stream'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import {
  createVercelHandler,
  normalizeVercelRequestUrl,
  resolveVercelConfig,
  toValidVercelHttpsOrigin,
} from '../../api/index.mjs'
import { MAX_COACH_BODY_BYTES } from '../validators/coach.mjs'
import { MAX_VISION_BODY_BYTES } from '../validators/vision.mjs'
import { readJsonBody } from '../security.mjs'

const FAKE_GEMINI_KEY = 'TEST_ONLY_GEMINI_KEY_VERCEL_1234'
const JPEG_BYTES = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
])
const JPEG_DATA_URL = `data:image/jpeg;base64,${JPEG_BYTES.toString('base64')}`

function makeStreamReq({
  method = 'GET',
  url = '/api/ready',
  headers = {},
  body = undefined,
  remoteAddress = '10.0.0.1',
} = {}) {
  const normalizedHeaders = Object.fromEntries(
    Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]),
  )
  const chunks =
    body === undefined
      ? []
      : [Buffer.isBuffer(body) ? body : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body), 'utf8')]
  const req = Readable.from(chunks)
  req.method = method
  req.url = url
  req.headers = normalizedHeaders
  req.socket = { remoteAddress }
  return req
}

function makeParsedReq({
  method = 'POST',
  url = '/api/coach',
  headers = {},
  body,
  remoteAddress = '10.0.0.1',
} = {}) {
  const normalizedHeaders = Object.fromEntries(
    Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]),
  )
  const req = new EventEmitter()
  req.method = method
  req.url = url
  req.headers = normalizedHeaders
  req.socket = { remoteAddress }
  req.readableEnded = true
  req.body = body
  return req
}

function makeMockRes() {
  const res = new EventEmitter()
  res.statusCode = 200
  res.headers = {}
  res.headersSent = false
  res.writableEnded = false
  res.destroyed = false
  const chunks = []

  res.setHeader = (name, value) => {
    res.headers[name.toLowerCase()] = value
  }
  res.getHeader = (name) => res.headers[name.toLowerCase()]
  res.writeHead = (status, hdrs = {}) => {
    res.statusCode = status
    for (const [k, v] of Object.entries(hdrs)) {
      res.headers[k.toLowerCase()] = v
    }
    res.headersSent = true
    return res
  }
  res.write = (chunk) => {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)))
    return true
  }
  res.end = (chunk) => {
    if (chunk !== undefined && chunk !== null) {
      res.write(chunk)
    }
    res.headersSent = true
    res.writableEnded = true
    res.emit('finish')
    res.emit('close')
    return res
  }
  res.getText = () => Buffer.concat(chunks).toString('utf8')
  res.getJson = () => JSON.parse(res.getText())
  return res
}

function geminiJsonResponse(payload) {
  return new Response(
    JSON.stringify({
      candidates: [
        {
          finishReason: 'STOP',
          content: { parts: [{ text: JSON.stringify(payload) }] },
        },
      ],
    }),
    { status: 200, headers: { 'Content-Type': 'application/json' } },
  )
}

describe('vercel: config, vercel.json, and handler initialization', () => {
  it('initializes with serveStatic: false in production without requiring client/dist or starting a server', () => {
    const prodConfig = resolveVercelConfig({
      VERCEL: '1',
      VERCEL_ENV: 'production',
      APP_ORIGIN: 'https://learnowl.vercel.app',
      GEMINI_API_KEY: FAKE_GEMINI_KEY,
    })
    assert.equal(prodConfig.serveStatic, false)
    assert.equal(prodConfig.isProduction, true)
    assert.equal(prodConfig.trustVercelIp, true)
    assert.equal(prodConfig.strictOriginAllowlist, true)
    assert.deepEqual(prodConfig.allowedOrigins, ['https://learnowl.vercel.app'])

    // Must not throw even when staticDir does not exist.
    const handler = createVercelHandler({
      env: {
        VERCEL: '1',
        VERCEL_ENV: 'production',
        APP_ORIGIN: 'https://learnowl.vercel.app',
      },
      overrides: { staticDir: '/nonexistent/dist/path' },
      log: () => {},
    })
    assert.equal(typeof handler, 'function')
  })

  it('has valid vercel.json with API rewrites before SPA fallback, maxDuration 300, region bom1, and no nodeVersion', () => {
    const vercelJsonPath = fileURLToPath(new URL('../../vercel.json', import.meta.url))
    const parsed = JSON.parse(readFileSync(vercelJsonPath, 'utf8'))
    assert.equal(parsed.installCommand, 'npm ci --prefix client')
    assert.equal(parsed.buildCommand, 'npm run build --prefix client')
    assert.equal(parsed.outputDirectory, 'client/dist')
    assert.deepEqual(parsed.regions, ['bom1'])
    assert.equal(parsed.functions['api/index.mjs'].maxDuration, 300)
    assert.equal('nodeVersion' in parsed, false)
    assert.ok(Array.isArray(parsed.rewrites) && parsed.rewrites.length >= 3)
    const apiIdx = parsed.rewrites.findIndex((r) => r.destination.startsWith('/api/index'))
    const spaIdx = parsed.rewrites.findIndex((r) => r.destination === '/index.html')
    assert.ok(apiIdx >= 0 && spaIdx > apiIdx)
  })
})

describe('vercel: shared API routing and query preservation', () => {
  it('normalizes rewritten URLs while preserving original query parameters and blocking traversal', () => {
    assert.equal(
      normalizeVercelRequestUrl('/api/index?__route=ready&foo=1&bar=2'),
      '/api/ready?foo=1&bar=2',
    )
    assert.equal(
      normalizeVercelRequestUrl('/api/index?__route=coach'),
      '/api/coach',
    )
    assert.equal(
      normalizeVercelRequestUrl('/api/index.mjs?__route=read-image&v=1'),
      '/api/read-image?v=1',
    )
    assert.equal(
      normalizeVercelRequestUrl('/api/index?__route=../secret&a=1'),
      '/api/__invalid?a=1',
    )
    assert.equal(
      normalizeVercelRequestUrl('/api/ready?ping=1'),
      '/api/ready?ping=1',
    )
  })

  it('routes /api/ready, /api/coach, /api/read-image, unknown 404 JSON, and 405 through one handler', async () => {
    const handler = createVercelHandler({
      env: {
        VERCEL: '1',
        VERCEL_ENV: 'production',
        APP_ORIGIN: 'https://learnowl.vercel.app',
        GEMINI_API_KEY: FAKE_GEMINI_KEY,
      },
      log: () => {},
      fetchImpl: async (url) => {
        const parsed = url.includes('generateContent') ? 'gemini' : 'other'
        assert.equal(parsed, 'gemini')
        return geminiJsonResponse({ topic: 'balance', style: 'concept' })
      },
    })

    // GET /api/ready via rewrite
    const readyRes = makeMockRes()
    await handler(
      makeStreamReq({ method: 'GET', url: '/api/index?__route=ready&check=1' }),
      readyRes,
    )
    assert.equal(readyRes.statusCode, 200)
    assert.deepEqual(readyRes.getJson(), {
      coach: true,
      plan: false,
      exercise: false,
      vision: true,
      voice: false,
    })

    // POST /api/coach via rewrite
    const coachRes = makeMockRes()
    await handler(
      makeStreamReq({
        method: 'POST',
        url: '/api/index?__route=coach',
        headers: {
          'Content-Type': 'application/json',
          Host: 'learnowl.vercel.app',
          Origin: 'https://learnowl.vercel.app',
        },
        body: { text: 'Why subtract from both sides?' },
      }),
      coachRes,
    )
    assert.equal(coachRes.statusCode, 200)
    assert.deepEqual(coachRes.getJson(), { topic: 'balance', style: 'concept' })

    // POST /api/read-image via rewrite with dedicated vision handler
    const visionHandler = createVercelHandler({
      env: {
        VERCEL: '1',
        VERCEL_ENV: 'production',
        APP_ORIGIN: 'https://learnowl.vercel.app',
        GEMINI_API_KEY: FAKE_GEMINI_KEY,
      },
      log: () => {},
      fetchImpl: async () =>
        geminiJsonResponse({
          status: 'ok',
          note: 'Equation lines extracted.',
          lines: [{ equation: '2x + 3 = 11', uncertain: false }],
        }),
    })
    const visionRes = makeMockRes()
    await visionHandler(
      makeStreamReq({
        method: 'POST',
        url: '/api/index?__route=read-image',
        headers: {
          'Content-Type': 'application/json',
          Host: 'learnowl.vercel.app',
          Origin: 'https://learnowl.vercel.app',
        },
        body: { mime: 'image/jpeg', image: JPEG_DATA_URL },
      }),
      visionRes,
    )
    assert.equal(visionRes.statusCode, 200)
    assert.deepEqual(visionRes.getJson(), {
      status: 'ok',
      note: 'Equation lines extracted.',
      lines: [{ equation: '2x + 3 = 11', uncertain: false }],
    })

    // Unknown API paths return sanitized JSON 404
    for (const url of [
      '/api/index?__route=unknown',
      '/api/index?__route=plan',
      '/api/index?__route=../.env',
      '/api/index',
      '/api',
    ]) {
      const res = makeMockRes()
      await handler(makeStreamReq({ method: 'GET', url }), res)
      assert.equal(res.statusCode, 404, `expected 404 for ${url}`)
      assert.match(res.headers['content-type'] ?? '', /^application\/json/i)
      assert.equal(res.headers['cache-control'], 'no-store')
      assert.deepEqual(res.getJson(), { error: 'Not found' })
    }

    // Unsupported methods return 405
    for (const [method, url, allow] of [
      ['POST', '/api/index?__route=ready', 'GET, OPTIONS'],
      ['GET', '/api/index?__route=coach', 'POST, OPTIONS'],
      ['GET', '/api/index?__route=read-image', 'POST, OPTIONS'],
    ]) {
      const res = makeMockRes()
      await handler(makeStreamReq({ method, url }), res)
      assert.equal(res.statusCode, 405)
      assert.equal(res.headers.allow, allow)
    }
  })
})

describe('vercel: request body compatibility (raw stream and pre-parsed req.body)', () => {
  it('never accesses a lazy req.body getter when stream is unread', async () => {
    let bodyGetterAccessed = false
    const req = makeStreamReq({
      method: 'POST',
      url: '/api/coach',
      headers: { 'Content-Type': 'application/json' },
      body: { text: 'hello' },
    })
    Object.defineProperty(req, 'body', {
      get() {
        bodyGetterAccessed = true
        throw new Error('must not touch req.body on unread stream')
      },
    })
    const parsed = await readJsonBody(req, { maxBytes: MAX_COACH_BODY_BYTES })
    assert.deepEqual(parsed, { text: 'hello' })
    assert.equal(bodyGetterAccessed, false)
  })

  it('supports pre-parsed object, JSON string, Buffer, and enforces size/content-type/magic-byte limits', async () => {
    // Object, string, Buffer all succeed when within limit
    assert.deepEqual(
      await readJsonBody(
        makeParsedReq({ body: { text: 'Why both sides?' } }),
        { maxBytes: MAX_COACH_BODY_BYTES },
      ),
      { text: 'Why both sides?' },
    )
    assert.deepEqual(
      await readJsonBody(
        makeParsedReq({ body: JSON.stringify({ text: 'From string' }) }),
        { maxBytes: MAX_COACH_BODY_BYTES },
      ),
      { text: 'From string' },
    )
    assert.deepEqual(
      await readJsonBody(
        makeParsedReq({ body: Buffer.from('{"text":"From buffer"}') }),
        { maxBytes: MAX_COACH_BODY_BYTES },
      ),
      { text: 'From buffer' },
    )

    // Missing / empty / malformed pre-parsed bodies reject with 400
    for (const badBody of [undefined, '', Buffer.alloc(0), '{bad-json']) {
      await assert.rejects(
        () =>
          readJsonBody(makeParsedReq({ body: badBody }), {
            maxBytes: MAX_COACH_BODY_BYTES,
          }),
        (err) => err.status === 400,
      )
    }

    // Oversized pre-parsed coach and vision bodies reject with 413
    await assert.rejects(
      () =>
        readJsonBody(
          makeParsedReq({ body: { text: 'a'.repeat(MAX_COACH_BODY_BYTES + 10) } }),
          { maxBytes: MAX_COACH_BODY_BYTES },
        ),
      (err) => err.status === 413,
    )
    await assert.rejects(
      () =>
        readJsonBody(
          makeParsedReq({
            body: { mime: 'image/jpeg', image: 'A'.repeat(MAX_VISION_BODY_BYTES + 10) },
          }),
          { maxBytes: MAX_VISION_BODY_BYTES },
        ),
      (err) => err.status === 413,
    )

    // Full handler still enforces Content-Type (415) and JPEG magic bytes (400) on pre-parsed bodies
    const handler = createVercelHandler({
      env: { VERCEL: '1', VERCEL_ENV: 'production', GEMINI_API_KEY: FAKE_GEMINI_KEY },
      log: () => {},
      fetchImpl: async () =>
        geminiJsonResponse({
          status: 'ok',
          note: 'Equation lines extracted.',
          lines: [{ equation: 'x = 2', uncertain: false }],
        }),
    })

    const badTypeRes = makeMockRes()
    await handler(
      makeParsedReq({
        url: '/api/index?__route=coach',
        headers: { 'Content-Type': 'text/plain' },
        body: { text: 'Why both sides?' },
      }),
      badTypeRes,
    )
    assert.equal(badTypeRes.statusCode, 415)

    const badMagicRes = makeMockRes()
    await handler(
      makeParsedReq({
        url: '/api/index?__route=read-image',
        headers: { 'Content-Type': 'application/json' },
        body: {
          mime: 'image/jpeg',
          image: `data:image/jpeg;base64,${Buffer.from('not-a-jpeg').toString('base64')}`,
        },
      }),
      badMagicRes,
    )
    assert.equal(badMagicRes.statusCode, 400)

    const validParsedVisionRes = makeMockRes()
    await handler(
      makeParsedReq({
        url: '/api/index?__route=read-image',
        headers: { 'Content-Type': 'application/json' },
        body: { mime: 'image/jpeg', image: JPEG_DATA_URL },
      }),
      validParsedVisionRes,
    )
    assert.equal(validParsedVisionRes.statusCode, 200)
  })
})

describe('vercel: origin enforcement, IP spoofing protection, and concurrency', () => {
  it('validates Vercel HTTPS hostnames and pins Preview deployments without wildcards', async () => {
    assert.equal(
      toValidVercelHttpsOrigin('learnowl-abc123.vercel.app'),
      'https://learnowl-abc123.vercel.app',
    )
    assert.equal(toValidVercelHttpsOrigin('*.vercel.app'), null)
    assert.equal(toValidVercelHttpsOrigin('https://learnowl.vercel.app'), null)
    assert.equal(toValidVercelHttpsOrigin('evil.app/path'), null)

    const previewHandler = createVercelHandler({
      env: {
        VERCEL: '1',
        VERCEL_ENV: 'preview',
        VERCEL_URL: 'learnowl-abc123.vercel.app',
        VERCEL_BRANCH_URL: 'learnowl-git-main.vercel.app',
        APP_ORIGIN: 'https://should-not-override-preview.example',
      },
      log: () => {},
    })

    for (const origin of [
      'https://learnowl-abc123.vercel.app',
      'https://learnowl-git-main.vercel.app',
    ]) {
      const res = makeMockRes()
      await previewHandler(
        makeStreamReq({ url: '/api/ready', headers: { Origin: origin } }),
        res,
      )
      assert.equal(res.statusCode, 200, `expected 200 for ${origin}`)
    }

    for (const badOrigin of [
      'https://other-app.vercel.app',
      'https://evil.example',
      'http://learnowl-abc123.vercel.app',
      'https://should-not-override-preview.example',
    ]) {
      const res = makeMockRes()
      await previewHandler(
        makeStreamReq({
          url: '/api/ready',
          headers: {
            Origin: badOrigin,
            'X-Forwarded-Host': 'evil.example',
            'X-Forwarded-Proto': 'https',
          },
        }),
        res,
      )
      assert.equal(res.statusCode, 403, `expected 403 for ${badOrigin}`)
    }
  })

  it('prevents IP spoofing both off Vercel and on Vercel', async () => {
    // Off Vercel: both X-Forwarded-For and X-Vercel-Forwarded-For are ignored.
    const localHandler = createVercelHandler({
      env: {},
      overrides: { rateLimitMax: 2 },
      log: () => {},
    })
    for (const [i, headers] of [
      [1, { 'X-Forwarded-For': '198.51.100.1', 'X-Vercel-Forwarded-For': '203.0.113.1' }],
      [2, { 'X-Forwarded-For': '198.51.100.2', 'X-Vercel-Forwarded-For': '203.0.113.2' }],
      [3, { 'X-Forwarded-For': '198.51.100.3', 'X-Vercel-Forwarded-For': '203.0.113.3' }],
    ]) {
      const res = makeMockRes()
      await localHandler(makeStreamReq({ url: '/api/ready', headers }), res)
      assert.equal(res.statusCode, i <= 2 ? 200 : 429)
    }

    // On Vercel: X-Forwarded-For is ignored, valid X-Vercel-Forwarded-For isolates clients, malformed falls back safely.
    const vercelHandler = createVercelHandler({
      env: { VERCEL: '1', VERCEL_ENV: 'production' },
      overrides: { rateLimitMax: 1 },
      log: () => {},
    })
    const ip1First = makeMockRes()
    await vercelHandler(
      makeStreamReq({
        url: '/api/ready',
        headers: {
          'X-Vercel-Forwarded-For': '203.0.113.10',
          'X-Forwarded-For': '198.51.100.1',
        },
      }),
      ip1First,
    )
    assert.equal(ip1First.statusCode, 200)

    const ip1Spoofed = makeMockRes()
    await vercelHandler(
      makeStreamReq({
        url: '/api/ready',
        headers: {
          'X-Vercel-Forwarded-For': '203.0.113.10',
          'X-Forwarded-For': '198.51.100.99',
        },
      }),
      ip1Spoofed,
    )
    assert.equal(ip1Spoofed.statusCode, 429)

    const ip2First = makeMockRes()
    await vercelHandler(
      makeStreamReq({
        url: '/api/ready',
        headers: { 'X-Vercel-Forwarded-For': '203.0.113.20' },
      }),
      ip2First,
    )
    assert.equal(ip2First.statusCode, 200)

    const badIp1 = makeMockRes()
    await vercelHandler(
      makeStreamReq({
        url: '/api/ready',
        headers: { 'X-Vercel-Forwarded-For': 'not-an-ip' },
      }),
      badIp1,
    )
    assert.equal(badIp1.statusCode, 200)

    const badIp2 = makeMockRes()
    await vercelHandler(
      makeStreamReq({
        url: '/api/ready',
        headers: { 'X-Vercel-Forwarded-For': 'still-not-an-ip' },
      }),
      badIp2,
    )
    assert.equal(badIp2.statusCode, 429)
  })

  it('isolates concurrent requests sharing one warm handler instance', async () => {
    const handler = createVercelHandler({
      env: { VERCEL: '1', VERCEL_ENV: 'production', GEMINI_API_KEY: FAKE_GEMINI_KEY },
      overrides: { rateLimitMax: 20, coachRateLimitMax: 20, visionRateLimitMax: 20 },
      log: () => {},
      fetchImpl: async (_url, init) => {
        const body = String(init.body)
        if (body.includes('inlineData')) {
          await new Promise((r) => setTimeout(r, 15))
          return geminiJsonResponse({
            status: 'ok',
            note: 'Extracted.',
            lines: [{ equation: '2x = 8', uncertain: false }],
          })
        }
        await new Promise((r) => setTimeout(r, 10))
        return geminiJsonResponse({ topic: 'divide', style: 'hint' })
      },
    })

    const readyRes = makeMockRes()
    const coachRes = makeMockRes()
    const visionRes = makeMockRes()
    const unknownRes = makeMockRes()

    await Promise.all([
      handler(makeStreamReq({ method: 'GET', url: '/api/index?__route=ready' }), readyRes),
      handler(
        makeStreamReq({
          method: 'POST',
          url: '/api/index?__route=coach',
          headers: { 'Content-Type': 'application/json' },
          body: { text: 'How to isolate x?' },
        }),
        coachRes,
      ),
      handler(
        makeStreamReq({
          method: 'POST',
          url: '/api/index?__route=read-image',
          headers: { 'Content-Type': 'application/json' },
          body: { mime: 'image/jpeg', image: JPEG_DATA_URL },
        }),
        visionRes,
      ),
      handler(makeStreamReq({ method: 'GET', url: '/api/index?__route=missing' }), unknownRes),
    ])

    assert.equal(readyRes.statusCode, 200)
    assert.equal(readyRes.getJson().coach, true)
    assert.equal(coachRes.statusCode, 200)
    assert.deepEqual(coachRes.getJson(), { topic: 'divide', style: 'hint' })
    assert.equal(visionRes.statusCode, 200)
    assert.equal(visionRes.getJson().lines[0].equation, '2x = 8')
    assert.equal(unknownRes.statusCode, 404)
    assert.deepEqual(unknownRes.getJson(), { error: 'Not found' })
  })
})
