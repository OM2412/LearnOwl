import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from '../app.mjs'
import { DEFAULTS, loadGeminiConfig } from '../config.mjs'
import {
  buildVisionGenerateContentBody,
  createGeminiVisionProvider,
} from '../providers/gemini-vision.mjs'
import {
  MAX_DECODED_IMAGE_BYTES,
  MAX_EQUATION_LENGTH,
  MAX_VISION_BODY_BYTES,
  MAX_VISION_LINES,
  validateImageMagicBytes,
  validateVisionRequest,
  validateVisionResponse,
} from '../validators/vision.mjs'

const FAKE_GEMINI_KEY = 'TEST_ONLY_GEMINI_KEY_VALUE_VISION_9876'
const FAKE_MODEL = 'gemini-3.6-flash'

// Minimal buffers carrying real JPEG, PNG, and WebP magic bytes.
const JPEG_BYTES = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01])
const PNG_BYTES = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d])
const WEBP_BYTES = Buffer.concat([
  Buffer.from('RIFF', 'ascii'),
  Buffer.from([0x04, 0x00, 0x00, 0x00]),
  Buffer.from('WEBP', 'ascii'),
  Buffer.from('VP8 ', 'ascii'),
])

const JPEG_DATA_URL = `data:image/jpeg;base64,${JPEG_BYTES.toString('base64')}`
const PNG_DATA_URL = `data:image/png;base64,${PNG_BYTES.toString('base64')}`
const WEBP_DATA_URL = `data:image/webp;base64,${WEBP_BYTES.toString('base64')}`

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
  const baseUrl = `http://127.0.0.1:${port}`
  try {
    await fn(baseUrl, server)
  } finally {
    await new Promise((resolve) => server.close(resolve))
  }
}

function postVision(baseUrl, body, headers = {}) {
  return fetch(`${baseUrl}/api/read-image`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...headers,
    },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  })
}

function geminiJsonResponse(payload, status = 200, finishReason = 'STOP') {
  return new Response(
    JSON.stringify({
      candidates: [
        {
          finishReason,
          content: {
            parts: [
              {
                text: typeof payload === 'string' ? payload : JSON.stringify(payload),
              },
            ],
          },
        },
      ],
    }),
    { status, headers: { 'Content-Type': 'application/json' } },
  )
}

describe('vision: A. request and magic-byte validation', () => {
  it('accepts valid JPEG, PNG, and WebP data URLs with matching magic bytes', () => {
    assert.equal(validateImageMagicBytes(JPEG_BYTES, 'image/jpeg'), true)
    assert.equal(validateImageMagicBytes(PNG_BYTES, 'image/png'), true)
    assert.equal(validateImageMagicBytes(WEBP_BYTES, 'image/webp'), true)

    assert.equal(validateImageMagicBytes(PNG_BYTES, 'image/jpeg'), false)
    assert.equal(validateImageMagicBytes(JPEG_BYTES, 'image/png'), false)
    assert.equal(validateImageMagicBytes(Buffer.from('RIFF1234WAVE'), 'image/webp'), false)
    assert.equal(validateImageMagicBytes(Buffer.from('not-an-image'), 'image/jpeg'), false)

    for (const [mime, image, bytes] of [
      ['image/jpeg', JPEG_DATA_URL, JPEG_BYTES],
      ['image/png', PNG_DATA_URL, PNG_BYTES],
      ['image/webp', WEBP_DATA_URL, WEBP_BYTES],
    ]) {
      const validated = validateVisionRequest({ mime, image })
      assert.equal(validated.mime, mime)
      assert.equal(validated.base64, bytes.toString('base64'))
      assert.equal(validated.byteLength, bytes.length)
    }
  })

  it('rejects invalid MIME, mismatched MIME, malformed base64, invalid signature, empty image, and extra keys', async () => {
    const valid = { mime: 'image/jpeg', image: JPEG_DATA_URL }
    const badCases = [
      null,
      [],
      'string',
      {},
      { mime: 'image/jpeg' },
      { image: JPEG_DATA_URL },
      { ...valid, extra: 'unexpected' },
      { mime: 'image/gif', image: `data:image/gif;base64,${Buffer.from('GIF89a').toString('base64')}` },
      { mime: 'image/svg+xml', image: `data:image/svg+xml;base64,${Buffer.from('<svg/>').toString('base64')}` },
      // Mismatched declared vs data URL MIME
      { mime: 'image/jpeg', image: PNG_DATA_URL },
      // Malformed / non-canonical base64
      { mime: 'image/jpeg', image: 'data:image/jpeg;base64,not*valid*base64' },
      { mime: 'image/jpeg', image: 'data:image/jpeg;base64,/9j/4Q=' }, // bad length % 4
      { mime: 'image/jpeg', image: 'data:image/jpeg;base64,/9j/4R==' }, // non-canonical padding bits
      // Empty data URL
      { mime: 'image/jpeg', image: 'data:image/jpeg;base64,' },
      // Raw base64 without data URL prefix
      { mime: 'image/jpeg', image: JPEG_BYTES.toString('base64') },
      // Valid base64 but wrong magic bytes (PNG bytes labelled JPEG with matching data URL)
      { mime: 'image/jpeg', image: `data:image/jpeg;base64,${PNG_BYTES.toString('base64')}` },
      { mime: 'image/png', image: `data:image/png;base64,${Buffer.from('fake png data').toString('base64')}` },
      { mime: 'image/webp', image: `data:image/webp;base64,${Buffer.from('RIFF1234AVI ').toString('base64')}` },
    ]

    await withServer(
      {
        env: { GEMINI_API_KEY: FAKE_GEMINI_KEY },
        overrides: { visionRateLimitMax: 50, rateLimitMax: 100 },
        fetchImpl: async () => {
          throw new Error('fetch must not be called for invalid requests')
        },
      },
      async (baseUrl) => {
        for (const payload of badCases) {
          const res = await postVision(baseUrl, payload)
          assert.equal(res.status, 400, `expected 400 for ${JSON.stringify(payload)?.slice(0, 60)}`)
          const text = await res.text()
          assert.equal(text.includes(JPEG_BYTES.toString('base64')), false)
        }

        const nonJson = await fetch(`${baseUrl}/api/read-image`, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain' },
          body: JSON.stringify(valid),
        })
        assert.equal(nonJson.status, 415)

        const badMethod = await fetch(`${baseUrl}/api/read-image`, { method: 'GET' })
        assert.equal(badMethod.status, 405)
        assert.equal(badMethod.headers.get('allow'), 'POST, OPTIONS')

        const preflight = await fetch(`${baseUrl}/api/read-image`, { method: 'OPTIONS' })
        assert.equal(preflight.status, 204)
      },
    )
  })

  it('rejects oversized decoded images and oversized JSON bodies with 413', async () => {
    const oversizedDecoded = Buffer.alloc(MAX_DECODED_IMAGE_BYTES + 1, 0x00)
    oversizedDecoded[0] = 0xff
    oversizedDecoded[1] = 0xd8
    oversizedDecoded[2] = 0xff
    assert.throws(
      () =>
        validateVisionRequest({
          mime: 'image/jpeg',
          image: `data:image/jpeg;base64,${oversizedDecoded.toString('base64')}`,
        }),
      (err) => err.status === 413,
    )

    await withServer(
      {
        env: { GEMINI_API_KEY: FAKE_GEMINI_KEY },
        overrides: { visionRateLimitMax: 20 },
        fetchImpl: async () => {
          throw new Error('fetch must not be called for oversized payloads')
        },
      },
      async (baseUrl) => {
        const hugeBody = JSON.stringify({
          mime: 'image/jpeg',
          image: `data:image/jpeg;base64,${'A'.repeat(MAX_VISION_BODY_BYTES + 10)}`,
        })
        const res = await postVision(baseUrl, hugeBody)
        assert.equal(res.status, 413)
      },
    )
  })
})

describe('vision: B. strict response schema validation', () => {
  it('accepts valid ok and unclear payloads and enforces line/length/key invariants', () => {
    const ok = validateVisionResponse({
      status: 'ok',
      note: 'Equation lines extracted. Please review before verification.',
      lines: [
        { equation: '2x + 3 = 11', uncertain: false },
        { equation: '2x = 8', uncertain: true },
      ],
    })
    assert.deepEqual(ok, {
      status: 'ok',
      note: 'Equation lines extracted. Please review before verification.',
      lines: [
        { equation: '2x + 3 = 11', uncertain: false },
        { equation: '2x = 8', uncertain: true },
      ],
    })

    // Empty lines always normalize to status "unclear"
    assert.deepEqual(
      validateVisionResponse({
        status: 'ok',
        note: 'No readable equation found.',
        lines: [],
      }),
      { status: 'unclear', note: 'No readable equation found.', lines: [] },
    )

    assert.deepEqual(
      validateVisionResponse({
        status: 'unclear',
        note: 'Image is too blurry.',
        lines: [],
      }),
      { status: 'unclear', note: 'Image is too blurry.', lines: [] },
    )

    // Exactly MAX_VISION_LINES and MAX_EQUATION_LENGTH accepted
    const maxLines = Array.from({ length: MAX_VISION_LINES }, (_, i) => ({
      equation: `${i + 1}x = ${i + 1}`,
      uncertain: false,
    }))
    assert.equal(
      validateVisionResponse({ status: 'ok', note: 'ok', lines: maxLines })?.lines.length,
      MAX_VISION_LINES,
    )
    assert.ok(
      validateVisionResponse({
        status: 'ok',
        note: 'ok',
        lines: [{ equation: 'x'.repeat(MAX_EQUATION_LENGTH), uncertain: false }],
      }),
    )

    // Reject invalid shapes
    const invalid = [
      null,
      [],
      { status: 'ok', note: 'ok' },
      { status: 'ok', note: 'ok', lines: [], extra: 1 },
      { status: 'error', note: 'bad', lines: [] },
      { status: 'ok', note: '', lines: [] },
      { status: 'ok', note: 'line1\nline2', lines: [] },
      { status: 'unclear', note: 'unclear', lines: [{ equation: 'x = 1', uncertain: false }] },
      {
        status: 'ok',
        note: 'too many',
        lines: Array.from({ length: MAX_VISION_LINES + 1 }, () => ({
          equation: 'x = 1',
          uncertain: false,
        })),
      },
      {
        status: 'ok',
        note: 'too long',
        lines: [{ equation: 'x'.repeat(MAX_EQUATION_LENGTH + 1), uncertain: false }],
      },
      {
        status: 'ok',
        note: 'extra line key',
        lines: [{ equation: 'x = 1', uncertain: false, confidence: 0.9 }],
      },
      {
        status: 'ok',
        note: 'newline in eq',
        lines: [{ equation: 'x = 1\ny = 2', uncertain: false }],
      },
      {
        status: 'ok',
        note: 'non-boolean uncertain',
        lines: [{ equation: 'x = 1', uncertain: 'false' }],
      },
    ]
    for (const candidate of invalid) {
      assert.equal(
        validateVisionResponse(candidate),
        null,
        `expected null for ${JSON.stringify(candidate)?.slice(0, 80)}`,
      )
    }
  })
})

describe('vision: C. Gemini multimodal provider integration and diagnostics', () => {
  it('sends inlineData without data URL prefix, key in header, minimal thinking, and strict schema', async () => {
    let capturedUrl = ''
    let capturedHeaders = null
    let capturedBody = null

    await withServer(
      {
        env: { GEMINI_API_KEY: FAKE_GEMINI_KEY, GEMINI_MODEL: FAKE_MODEL },
        fetchImpl: async (url, init) => {
          capturedUrl = url
          capturedHeaders = init.headers
          capturedBody = JSON.parse(init.body)
          return geminiJsonResponse({
            status: 'ok',
            note: 'Equation lines extracted. Please review before verification.',
            lines: [
              { equation: '3x + 2 = 11', uncertain: false },
              { equation: '3x = 9', uncertain: true },
            ],
          })
        },
      },
      async (baseUrl) => {
        const res = await postVision(baseUrl, {
          mime: 'image/png',
          image: PNG_DATA_URL,
        })
        assert.equal(res.status, 200)
        assert.deepEqual(await res.json(), {
          status: 'ok',
          note: 'Equation lines extracted. Please review before verification.',
          lines: [
            { equation: '3x + 2 = 11', uncertain: false },
            { equation: '3x = 9', uncertain: true },
          ],
        })
      },
    )

    assert.equal(
      capturedUrl,
      `https://generativelanguage.googleapis.com/v1beta/models/${FAKE_MODEL}:generateContent`,
    )
    assert.equal(capturedUrl.includes(FAKE_GEMINI_KEY), false)
    assert.equal(capturedHeaders['x-goog-api-key'], FAKE_GEMINI_KEY)
    assert.equal(
      capturedBody.contents[0].parts[0].inlineData.mimeType,
      'image/png',
    )
    assert.equal(
      capturedBody.contents[0].parts[0].inlineData.data,
      PNG_BYTES.toString('base64'),
    )
    assert.equal(
      capturedBody.contents[0].parts[0].inlineData.data.includes('data:'),
      false,
    )
    assert.equal(capturedBody.generationConfig.maxOutputTokens, 1024)
    assert.equal(capturedBody.generationConfig.thinkingConfig.thinkingLevel, 'MINIMAL')
    assert.equal(capturedBody.generationConfig.temperature, undefined)
    assert.equal(capturedBody.generationConfig.responseMimeType, 'application/json')
    assert.equal(capturedBody.generationConfig.responseJsonSchema.additionalProperties, false)
    assert.match(capturedBody.systemInstruction.parts[0].text, /untrusted data/i)
    assert.match(capturedBody.systemInstruction.parts[0].text, /do not solve/i)

    const directBody = buildVisionGenerateContentBody({
      mime: 'image/webp',
      base64: WEBP_BYTES.toString('base64'),
    })
    assert.equal(directBody.contents[0].parts[0].inlineData.mimeType, 'image/webp')
  })

  it('returns 502 and logs metadata only on malformed Gemini responses, never image/key/text', async () => {
    const secretEquation = 'SECRET_EQ_99x+7=106'
    const fakeBase64 = JPEG_BYTES.toString('base64')
    const cases = [
      {
        name: 'missing_candidate',
        response: () => new Response(JSON.stringify({ candidates: [] }), { status: 200 }),
        expectedReason: 'missing_candidate',
      },
      {
        name: 'max_tokens',
        response: () => geminiJsonResponse('', 200, 'MAX_TOKENS'),
        expectedReason: 'unexpected_finish_reason',
      },
      {
        name: 'missing_text_part',
        response: () =>
          new Response(
            JSON.stringify({
              candidates: [{ finishReason: 'STOP', content: { parts: [{ thought: true, text: 'thinking' }] } }],
            }),
            { status: 200 },
          ),
        expectedReason: 'missing_text_part',
      },
      {
        name: 'invalid_json',
        response: () => geminiJsonResponse(`not json ${secretEquation}`),
        expectedReason: 'invalid_output_json',
      },
      {
        name: 'schema_failure',
        response: () =>
          geminiJsonResponse({
            status: 'ok',
            note: 'bad',
            lines: [{ equation: secretEquation, uncertain: false, extra: true }],
          }),
        expectedReason: 'schema_validation_failed',
      },
    ]

    for (const tc of cases) {
      const logs = []
      const read = createGeminiVisionProvider({
        apiKey: FAKE_GEMINI_KEY,
        model: FAKE_MODEL,
        fetchImpl: async () => tc.response(),
        log: (entry) => logs.push(entry),
      })
      await assert.rejects(
        () => read({ mime: 'image/jpeg', base64: fakeBase64 }),
        (err) => err.status === 502 && err.message === 'Invalid image reading response',
        `expected 502 for ${tc.name}`,
      )
      assert.equal(logs.length, 1, `expected 1 log entry for ${tc.name}`)
      assert.equal(logs[0].event, 'gemini_vision_invalid_response')
      assert.equal(logs[0].reason, tc.expectedReason)
      const serialized = JSON.stringify(logs)
      assert.equal(serialized.includes(FAKE_GEMINI_KEY), false)
      assert.equal(serialized.includes(fakeBase64), false)
      assert.equal(serialized.includes(secretEquation), false)
    }
  })
})

describe('vision: D. timeout, error sanitization, rate limit, and readiness', () => {
  it('validates GEMINI_VISION_TIMEOUT_MS default, valid, invalid, negative, and clamped values', () => {
    assert.equal(DEFAULTS.geminiVisionTimeoutMs, 45_000)
    assert.equal(loadGeminiConfig({}).visionTimeoutMs, 45_000)
    assert.equal(loadGeminiConfig({ GEMINI_VISION_TIMEOUT_MS: '20000' }).visionTimeoutMs, 20_000)
    assert.equal(loadGeminiConfig({ GEMINI_VISION_TIMEOUT_MS: '60000' }).visionTimeoutMs, 60_000)
    assert.equal(loadGeminiConfig({ GEMINI_VISION_TIMEOUT_MS: '99999' }).visionTimeoutMs, 60_000)
    for (const bad of ['', 'abc', '0', '-100', '12.5']) {
      assert.equal(loadGeminiConfig({ GEMINI_VISION_TIMEOUT_MS: bad }).visionTimeoutMs, 45_000)
    }
  })

  it('returns 503 without calling fetch when GEMINI_API_KEY is missing', async () => {
    let calls = 0
    await withServer(
      {
        env: {},
        fetchImpl: async () => {
          calls++
          return geminiJsonResponse({ status: 'unclear', note: 'none', lines: [] })
        },
      },
      async (baseUrl) => {
        const res = await postVision(baseUrl, { mime: 'image/jpeg', image: JPEG_DATA_URL })
        assert.equal(res.status, 503)
        assert.equal(calls, 0)
      },
    )
  })

  it('sanitizes upstream HTTP errors with zero retries, handles timeout and client abort', async () => {
    for (const { upstream, expected } of [
      { upstream: 400, expected: 502 },
      { upstream: 401, expected: 503 },
      { upstream: 403, expected: 503 },
      { upstream: 429, expected: 503 },
      { upstream: 500, expected: 502 },
    ]) {
      let calls = 0
      await withServer(
        {
          env: { GEMINI_API_KEY: FAKE_GEMINI_KEY },
          fetchImpl: async () => {
            calls++
            return new Response(`LEAK_${FAKE_GEMINI_KEY}`, { status: upstream })
          },
        },
        async (baseUrl) => {
          const res = await postVision(baseUrl, { mime: 'image/jpeg', image: JPEG_DATA_URL })
          assert.equal(res.status, expected)
          const body = await res.text()
          assert.equal(body.includes(FAKE_GEMINI_KEY), false)
          assert.equal(body.includes('LEAK_'), false)
          assert.equal(calls, 1)
        },
      )
    }

    const readTimeout = createGeminiVisionProvider({
      apiKey: FAKE_GEMINI_KEY,
      model: FAKE_MODEL,
      timeoutMs: 25,
      fetchImpl: async (_url, init) =>
        new Promise((_resolve, reject) => {
          init.signal.addEventListener('abort', () => reject(init.signal.reason))
        }),
    })
    await assert.rejects(
      () => readTimeout({ mime: 'image/jpeg', base64: JPEG_BYTES.toString('base64') }),
      (err) => err.status === 504 && err.message === 'Image reading timed out',
    )

    const clientController = new AbortController()
    clientController.abort()
    const readAborted = createGeminiVisionProvider({
      apiKey: FAKE_GEMINI_KEY,
      model: FAKE_MODEL,
      fetchImpl: async (_url, init) => {
        if (init.signal.aborted) throw init.signal.reason
        return geminiJsonResponse({ status: 'unclear', note: 'none', lines: [] })
      },
    })
    await assert.rejects(
      () =>
        readAborted(
          { mime: 'image/jpeg', base64: JPEG_BYTES.toString('base64') },
          { signal: clientController.signal },
        ),
      (err) => err.status === 499,
    )
  })

  it('enforces dedicated per-IP rate limiting (ignoring X-Forwarded-For) and origin checks', async () => {
    await withServer(
      {
        env: { GEMINI_API_KEY: FAKE_GEMINI_KEY },
        overrides: { visionRateLimitMax: 2, rateLimitMax: 100 },
        fetchImpl: async () =>
          geminiJsonResponse({
            status: 'unclear',
            note: 'No readable equation found.',
            lines: [],
          }),
      },
      async (baseUrl) => {
        const forbidden = await postVision(
          baseUrl,
          { mime: 'image/jpeg', image: JPEG_DATA_URL },
          { Origin: 'https://evil.example' },
        )
        assert.equal(forbidden.status, 403)

        const ok1 = await postVision(
          baseUrl,
          { mime: 'image/jpeg', image: JPEG_DATA_URL },
          { 'X-Forwarded-For': '198.51.100.1' },
        )
        assert.equal(ok1.status, 200)

        const ok2 = await postVision(
          baseUrl,
          { mime: 'image/jpeg', image: JPEG_DATA_URL },
          { 'X-Forwarded-For': '198.51.100.2' },
        )
        assert.equal(ok2.status, 200)

        const limited = await postVision(
          baseUrl,
          { mime: 'image/jpeg', image: JPEG_DATA_URL },
          { 'X-Forwarded-For': '198.51.100.3' },
        )
        assert.equal(limited.status, 429)
        assert.ok(Number(limited.headers.get('retry-after')) >= 1)
      },
    )
  })

  it('reports vision capability accurately in GET /api/ready', async () => {
    await withServer({ env: {} }, async (baseUrl) => {
      const res = await fetch(`${baseUrl}/api/ready`)
      assert.deepEqual(await res.json(), {
        coach: false,
        plan: false,
        exercise: false,
        vision: false,
        voice: false,
      })
    })
    await withServer({ env: { GEMINI_API_KEY: FAKE_GEMINI_KEY } }, async (baseUrl) => {
      const res = await fetch(`${baseUrl}/api/ready`)
      assert.deepEqual(await res.json(), {
        coach: true,
        plan: false,
        exercise: false,
        vision: true,
        voice: false,
      })
    })
  })
})
