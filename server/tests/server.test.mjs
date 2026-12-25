import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import net from 'node:net'
import { Readable } from 'node:stream'
import { createServer } from '../app.mjs'
import { hasConfiguredKey, loadConfig } from '../config.mjs'
import {
  HttpError,
  createRateLimiter,
  hasJsonContentType,
  readJsonBody,
} from '../security.mjs'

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
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const address = server.address()
  const baseUrl = `http://127.0.0.1:${address.port}`
  try {
    await fn(baseUrl, server)
  } finally {
    server.closeIdleConnections?.()
    server.closeAllConnections?.()
    await new Promise((resolve) => server.close(() => resolve()))
  }
}

function makeMockReq({ body = '', headers = {}, chunks = null } = {}) {
  const source = chunks ?? (body ? [Buffer.from(body, 'utf8')] : [])
  const stream = Readable.from(source)
  stream.headers = headers
  return stream
}

describe('server: config and boot', () => {
  it('boots cleanly without provider keys and reports all capabilities false', async () => {
    await withServer({ env: {} }, async (baseUrl, server) => {
      assert.deepEqual(server.config.capabilities, {
        gemini: false,
        sarvam: false,
      })
      const response = await fetch(`${baseUrl}/api/ready`)
      assert.equal(response.status, 200)
      assert.deepEqual(await response.json(), {
        coach: false,
        plan: false,
        exercise: false,
        vision: false,
        voice: false,
      })
    })
  })

  it('rejects empty, short, whitespace, and placeholder keys', () => {
    assert.equal(hasConfiguredKey(undefined), false)
    assert.equal(hasConfiguredKey(''), false)
    assert.equal(hasConfiguredKey('   '), false)
    assert.equal(hasConfiguredKey('short'), false)
    assert.equal(hasConfiguredKey('key with spaces'), false)
    assert.equal(hasConfiguredKey('your_api_key_here'), false)
    assert.equal(hasConfiguredKey('placeholder-value'), false)
    assert.equal(hasConfiguredKey('valid_test_key_value'), true)
  })

  it('does not retain raw API keys in loaded config', () => {
    const geminiSecret = 'TEST_ONLY_GEMINI_VALUE_12345'
    const sarvamSecret = 'TEST_ONLY_SARVAM_VALUE_12345'
    const config = loadConfig({
      GEMINI_API_KEY: geminiSecret,
      GEMINI_MODEL: 'custom-model-name',
      SARVAM_API_KEY: sarvamSecret,
    })
    const serialized = JSON.stringify(config)
    assert.equal(serialized.includes(geminiSecret), false)
    assert.equal(serialized.includes(sarvamSecret), false)
    assert.equal(serialized.includes('custom-model-name'), false)
  })
})

describe('server: GET /api/ready capability flags and headers', () => {
  it('sets coach and vision flags true only when GEMINI_API_KEY is configured', async () => {
    const fakeKey = 'DUMMY_GEMINI_KEY_VALUE_12345'
    await withServer(
      { env: { GEMINI_API_KEY: fakeKey, GEMINI_MODEL: 'hidden-model-id' } },
      async (baseUrl) => {
        const response = await fetch(`${baseUrl}/api/ready`)
        assert.equal(response.status, 200)
        const text = await response.text()
        assert.equal(text.includes(fakeKey), false)
        assert.equal(text.includes('hidden-model-id'), false)
        assert.deepEqual(JSON.parse(text), {
          coach: true,
          plan: false,
          exercise: false,
          vision: true,
          voice: false,
        })
      },
    )
  })

  it('keeps voice flag false until the voice endpoint is implemented', async () => {
    const fakeKey = 'DUMMY_SARVAM_KEY_VALUE_12345'
    await withServer({ env: { SARVAM_API_KEY: fakeKey } }, async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/ready`)
      assert.equal(response.status, 200)
      const text = await response.text()
      assert.equal(text.includes(fakeKey), false)
      assert.deepEqual(JSON.parse(text), {
        coach: false,
        plan: false,
        exercise: false,
        vision: false,
        voice: false,
      })
    })
  })

  it('sets expected JSON and security headers on API responses', async () => {
    await withServer({ env: {} }, async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/ready`)
      assert.match(response.headers.get('content-type') ?? '', /^application\/json/i)
      assert.equal(response.headers.get('cache-control'), 'no-store')
      assert.equal(response.headers.get('x-content-type-options'), 'nosniff')
    })
  })
})

describe('server: routing and HTTP methods', () => {
  it('returns 404 JSON with no-store for unknown and unimplemented routes', async () => {
    await withServer({ env: {} }, async (baseUrl) => {
      for (const path of ['/api/unknown', '/api/plan', '/api/exercise', '/api/voice', '/outside']) {
        const response = await fetch(`${baseUrl}${path}`)
        assert.equal(response.status, 404, `expected 404 for ${path}`)
        assert.match(response.headers.get('content-type') ?? '', /^application\/json/i)
        assert.equal(response.headers.get('cache-control'), 'no-store')
        assert.deepEqual(await response.json(), { error: 'Not found' })
      }
    })
  })

  it('returns 405 JSON with Allow header for unsupported methods on /api/ready', async () => {
    await withServer({ env: {} }, async (baseUrl) => {
      for (const method of ['POST', 'PUT', 'DELETE']) {
        const response = await fetch(`${baseUrl}/api/ready`, { method })
        assert.equal(response.status, 405, `expected 405 for ${method}`)
        assert.equal(response.headers.get('allow'), 'GET, OPTIONS')
        assert.equal(response.headers.get('cache-control'), 'no-store')
        assert.deepEqual(await response.json(), { error: 'Method not allowed' })
      }
    })
  })
})

describe('server: origin validation and CORS', () => {
  it('rejects disallowed Origin headers with 403', async () => {
    await withServer({ env: {} }, async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/ready`, {
        headers: { Origin: 'https://evil.example' },
      })
      assert.equal(response.status, 403)
      assert.equal(response.headers.get('access-control-allow-origin'), null)
      assert.deepEqual(await response.json(), { error: 'Origin not allowed' })

      const preflight = await fetch(`${baseUrl}/api/ready`, {
        method: 'OPTIONS',
        headers: { Origin: 'https://evil.example' },
      })
      assert.equal(preflight.status, 403)
    })
  })

  it('allows configured origins and responds properly to OPTIONS preflight', async () => {
    await withServer(
      { env: { APP_ORIGIN: 'https://learnowl.example' } },
      async (baseUrl) => {
        const get = await fetch(`${baseUrl}/api/ready`, {
          headers: { Origin: 'https://learnowl.example' },
        })
        assert.equal(get.status, 200)
        assert.equal(
          get.headers.get('access-control-allow-origin'),
          'https://learnowl.example',
        )
        assert.equal(get.headers.get('vary'), 'Origin')

        const preflight = await fetch(`${baseUrl}/api/ready`, {
          method: 'OPTIONS',
          headers: { Origin: 'https://learnowl.example' },
        })
        assert.equal(preflight.status, 204)
        assert.equal(preflight.headers.get('cache-control'), 'no-store')
        assert.equal(
          preflight.headers.get('access-control-allow-origin'),
          'https://learnowl.example',
        )

        // Default dev origin is no longer allowed when APP_ORIGIN overrides it.
        const devOrigin = await fetch(`${baseUrl}/api/ready`, {
          headers: { Origin: 'http://localhost:5173' },
        })
        assert.equal(devOrigin.status, 403)
      },
    )
  })
})

describe('server: rate limiting', () => {
  it('enforces per-IP sliding-window limits and ignores X-Forwarded-For by default', async () => {
    await withServer(
      {
        env: {},
        overrides: { rateLimitWindowMs: 60_000, rateLimitMax: 2 },
      },
      async (baseUrl) => {
        const r1 = await fetch(`${baseUrl}/api/ready`, {
          headers: { 'X-Forwarded-For': '203.0.113.1' },
        })
        assert.equal(r1.status, 200)

        const r2 = await fetch(`${baseUrl}/api/ready`, {
          headers: { 'X-Forwarded-For': '203.0.113.2' },
        })
        assert.equal(r2.status, 200)

        const r3 = await fetch(`${baseUrl}/api/ready`, {
          headers: { 'X-Forwarded-For': '203.0.113.3' },
        })
        assert.equal(r3.status, 429)
        assert.ok(Number(r3.headers.get('retry-after')) >= 1)
        assert.deepEqual(await r3.json(), { error: 'Too many requests' })
      },
    )
  })

  it('prunes expired timestamps in the sliding window', () => {
    let clock = 1_000
    const limiter = createRateLimiter({
      windowMs: 1_000,
      maxRequests: 2,
      now: () => clock,
    })
    const req = { socket: { remoteAddress: '127.0.0.1' }, headers: {} }
    assert.equal(limiter.check(req).allowed, true)
    assert.equal(limiter.check(req).allowed, true)
    assert.equal(limiter.check(req).allowed, false)

    clock = 2_001
    assert.equal(limiter.check(req).allowed, true)
  })
})

describe('server: request body and content-type utilities', () => {
  it('validates application/json content types accurately', () => {
    assert.equal(hasJsonContentType({ headers: { 'content-type': 'application/json' } }), true)
    assert.equal(
      hasJsonContentType({ headers: { 'content-type': 'application/json; charset=utf-8' } }),
      true,
    )
    assert.equal(hasJsonContentType({ headers: { 'content-type': 'text/plain' } }), false)
    assert.equal(
      hasJsonContentType({ headers: { 'content-type': 'application/json-patch+json' } }),
      false,
    )
    assert.equal(hasJsonContentType({ headers: {} }), false)
  })

  it('parses valid JSON within maxBytes', async () => {
    const req = makeMockReq({ body: '{"equation":"2x+3=11"}' })
    assert.deepEqual(await readJsonBody(req, { maxBytes: 128 }), {
      equation: '2x+3=11',
    })
  })

  it('rejects oversized bodies via Content-Length and streaming multi-byte UTF-8', async () => {
    const declaredTooBig = makeMockReq({
      body: '{}',
      headers: { 'content-length': '200' },
    })
    await assert.rejects(
      () => readJsonBody(declaredTooBig, { maxBytes: 100 }),
      (error) => error instanceof HttpError && error.status === 413,
    )

    // Each '₹' is 3 bytes in UTF-8, so 4 symbols exceed 10 bytes.
    const streamedTooBig = makeMockReq({
      chunks: [Buffer.from('{"a":"₹₹', 'utf8'), Buffer.from('₹₹"}', 'utf8')],
    })
    await assert.rejects(
      () => readJsonBody(streamedTooBig, { maxBytes: 10 }),
      (error) => error instanceof HttpError && error.status === 413,
    )
  })

  it('rejects empty body, malformed JSON, and aborted signals', async () => {
    await assert.rejects(
      () => readJsonBody(makeMockReq({ body: '' })),
      (error) => error instanceof HttpError && error.status === 400,
    )
    await assert.rejects(
      () => readJsonBody(makeMockReq({ body: '{bad json' })),
      (error) => error instanceof HttpError && error.status === 400,
    )
    const controller = new AbortController()
    controller.abort()
    await assert.rejects(
      () => readJsonBody(makeMockReq({ body: '{}' }), { signal: controller.signal }),
      (error) => error instanceof HttpError && error.status === 499,
    )
  })
})

describe('server: malformed requests and client disconnects', () => {
  it('responds 400 JSON to malformed raw HTTP requests and remains healthy', async () => {
    await withServer({ env: {} }, async (baseUrl, server) => {
      const port = server.address().port
      const rawResponse = await new Promise((resolve, reject) => {
        const socket = net.createConnection({ host: '127.0.0.1', port })
        let data = ''
        socket.on('data', (chunk) => {
          data += chunk.toString('utf8')
        })
        socket.on('end', () => resolve(data))
        socket.on('error', reject)
        socket.write('NOT_A_VALID_HTTP_REQUEST\r\n\r\n')
      })
      assert.match(rawResponse, /^HTTP\/1\.1 400 Bad Request/)
      assert.match(rawResponse, /"error":"Bad request"/)

      // Server must remain healthy for subsequent valid requests.
      const healthy = await fetch(`${baseUrl}/api/ready`)
      assert.equal(healthy.status, 200)
    })
  })

  it('handles aborted client requests safely without crashing', async () => {
    await withServer({ env: {} }, async (baseUrl) => {
      const controller = new AbortController()
      controller.abort()
      await assert.rejects(() =>
        fetch(`${baseUrl}/api/ready`, { signal: controller.signal }),
      )
      const after = await fetch(`${baseUrl}/api/ready`)
      assert.equal(after.status, 200)
    })
  })
})
