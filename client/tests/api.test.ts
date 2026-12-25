import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  ApiError,
  COACH_STYLES,
  COACH_TOPICS,
  DEFAULT_READINESS,
  MAX_EQUATION_LENGTH,
  MAX_VISION_LINES,
  canRequestImageRead,
  getReadiness,
  parseCoachResponse,
  parseImageReadResponse,
  parseReadiness,
  requestCoach,
  requestImageRead,
} from '../src/api.ts'

describe('api: getReadiness', () => {
  it('fetches /api/ready and returns all five independent capability flags', async () => {
    let capturedUrl = ''
    let capturedMethod = ''
    const fetchImpl = async (url: string, init?: RequestInit) => {
      capturedUrl = url
      capturedMethod = init?.method ?? ''
      return new Response(
        JSON.stringify({
          coach: true,
          plan: false,
          exercise: false,
          vision: false,
          voice: false,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )
    }

    const result = await getReadiness({ fetchImpl })
    assert.equal(capturedUrl, '/api/ready')
    assert.equal(capturedMethod, 'GET')
    assert.deepEqual(result, {
      coach: true,
      plan: false,
      exercise: false,
      vision: false,
      voice: false,
    })

    const mixed = await getReadiness({
      fetchImpl: async () =>
        new Response(
          JSON.stringify({
            coach: false,
            plan: true,
            exercise: false,
            vision: true,
            voice: true,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
    })
    assert.deepEqual(mixed, {
      coach: false,
      plan: true,
      exercise: false,
      vision: true,
      voice: true,
    })
  })

  it('returns all-false readiness on malformed payloads or non-boolean values', async () => {
    assert.equal(parseReadiness(null), null)
    assert.equal(parseReadiness([]), null)
    assert.equal(parseReadiness({ coach: true }), null)
    assert.equal(
      parseReadiness({
        coach: 'true',
        plan: false,
        exercise: false,
        vision: false,
        voice: false,
      }),
      null,
    )
    assert.equal(
      parseReadiness({
        coach: true,
        plan: false,
        exercise: false,
        vision: false,
        voice: false,
        extra: true,
      }),
      null,
    )

    const badBodies = [
      'not-json',
      JSON.stringify({ coach: true }),
      JSON.stringify({
        coach: 1,
        plan: 0,
        exercise: 0,
        vision: 0,
        voice: 0,
      }),
    ]
    for (const body of badBodies) {
      let calls = 0
      const result = await getReadiness({
        fetchImpl: async () => {
          calls++
          return new Response(body, {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          })
        },
      })
      assert.deepEqual(result, DEFAULT_READINESS)
      assert.equal(calls, 1)
    }
  })

  it('returns all-false readiness on HTTP error, network error, and timeout without retrying', async () => {
    let httpCalls = 0
    assert.deepEqual(
      await getReadiness({
        fetchImpl: async () => {
          httpCalls++
          return new Response('{}', { status: 503 })
        },
      }),
      DEFAULT_READINESS,
    )
    assert.equal(httpCalls, 1)

    let netCalls = 0
    assert.deepEqual(
      await getReadiness({
        fetchImpl: async () => {
          netCalls++
          throw new TypeError('Failed to fetch')
        },
      }),
      DEFAULT_READINESS,
    )
    assert.equal(netCalls, 1)

    let timeoutCalls = 0
    assert.deepEqual(
      await getReadiness({
        timeoutMs: 20,
        fetchImpl: async (_url, init) => {
          timeoutCalls++
          return new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () =>
              reject(init.signal?.reason),
            )
          })
        },
      }),
      DEFAULT_READINESS,
    )
    assert.equal(timeoutCalls, 1)
  })
})

describe('api: requestCoach', () => {
  it('posts minimal payload to /api/coach and omits previous when undefined', async () => {
    const captured: Array<{ url: string; method: string; contentType: string; body: string }> = []
    const fetchImpl = async (url: string, init?: RequestInit) => {
      const headers = new Headers(init?.headers)
      captured.push({
        url,
        method: init?.method ?? '',
        contentType: headers.get('content-type') ?? '',
        body: String(init?.body ?? ''),
      })
      return new Response(
        JSON.stringify({ topic: 'balance', style: 'concept' }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )
    }

    const r1 = await requestCoach(
      { text: '  Why both sides?  ' },
      { fetchImpl },
    )
    assert.deepEqual(r1, { topic: 'balance', style: 'concept' })
    assert.equal(captured[0].url, '/api/coach')
    assert.equal(captured[0].method, 'POST')
    assert.equal(captured[0].contentType, 'application/json')
    assert.deepEqual(JSON.parse(captured[0].body), { text: 'Why both sides?' })

    const r2 = await requestCoach(
      { text: 'Another example', previous: 'sign' },
      { fetchImpl },
    )
    assert.deepEqual(r2, { topic: 'balance', style: 'concept' })
    assert.deepEqual(JSON.parse(captured[1].body), {
      text: 'Another example',
      previous: 'sign',
    })
  })

  it('rejects empty text without calling fetch', async () => {
    let calls = 0
    await assert.rejects(
      () =>
        requestCoach(
          { text: '   ' },
          {
            fetchImpl: async () => {
              calls++
              return new Response('{}', { status: 200 })
            },
          },
        ),
      (err: unknown) => err instanceof ApiError && err.kind === 'invalid',
    )
    assert.equal(calls, 0)
  })

  it('accepts only allowed topic/style pairs and rejects extra keys or invalid shapes', async () => {
    assert.equal(COACH_TOPICS.includes('balance'), true)
    assert.equal(COACH_STYLES.includes('hint'), true)
    assert.equal(parseCoachResponse({ topic: 'balance', style: 'concept' }) !== null, true)

    const invalidPayloads: unknown[] = [
      null,
      [],
      'balance',
      { topic: 'balance' },
      { style: 'concept' },
      { topic: 'balance', style: 'concept', extra: true },
      { topic: 'solution', style: 'concept' },
      { topic: 'verify', style: 'concept' },
      { topic: 'clarify', style: 'concept' },
      { topic: 'unknown', style: 'concept' },
      { topic: 'balance', style: 'solve' },
    ]
    for (const payload of invalidPayloads) {
      assert.equal(parseCoachResponse(payload), null)
      let calls = 0
      await assert.rejects(
        () =>
          requestCoach(
            { text: 'Why both sides?' },
            {
              fetchImpl: async () => {
                calls++
                return new Response(JSON.stringify(payload), {
                  status: 200,
                  headers: { 'Content-Type': 'application/json' },
                })
              },
            },
          ),
        (err: unknown) =>
          err instanceof ApiError && err.kind === 'invalid' && err.status === 502,
      )
      assert.equal(calls, 1)
    }
  })

  it('handles HTTP 503, 504, malformed JSON, network failure, timeout, and client abort without retrying', async () => {
    for (const status of [503, 504]) {
      let calls = 0
      await assert.rejects(
        () =>
          requestCoach(
            { text: 'Why both sides?' },
            {
              fetchImpl: async () => {
                calls++
                return new Response('{"error":"SECRET_DETAIL"}', { status })
              },
            },
          ),
        (err: unknown) =>
          err instanceof ApiError &&
          err.kind === 'http' &&
          err.status === status &&
          !err.message.includes('SECRET_DETAIL'),
      )
      assert.equal(calls, 1)
    }

    let jsonCalls = 0
    await assert.rejects(
      () =>
        requestCoach(
          { text: 'Why both sides?' },
          {
            fetchImpl: async () => {
              jsonCalls++
              return new Response('{bad json', {
                status: 200,
                headers: { 'Content-Type': 'application/json' },
              })
            },
          },
        ),
      (err: unknown) => err instanceof ApiError && err.kind === 'invalid',
    )
    assert.equal(jsonCalls, 1)

    let netCalls = 0
    await assert.rejects(
      () =>
        requestCoach(
          { text: 'Why both sides?' },
          {
            fetchImpl: async () => {
              netCalls++
              throw new TypeError('Network down')
            },
          },
        ),
      (err: unknown) => err instanceof ApiError && err.kind === 'network',
    )
    assert.equal(netCalls, 1)

    let timeoutCalls = 0
    await assert.rejects(
      () =>
        requestCoach(
          { text: 'Why both sides?' },
          {
            timeoutMs: 20,
            fetchImpl: async (_url, init) => {
              timeoutCalls++
              return new Promise<Response>((_resolve, reject) => {
                init?.signal?.addEventListener('abort', () =>
                  reject(init.signal?.reason),
                )
              })
            },
          },
        ),
      (err: unknown) =>
        err instanceof ApiError && err.kind === 'timeout' && err.status === 504,
    )
    assert.equal(timeoutCalls, 1)

    const controller = new AbortController()
    controller.abort()
    await assert.rejects(
      () =>
        requestCoach(
          { text: 'Why both sides?' },
          {
            signal: controller.signal,
            fetchImpl: async (_url, init) => {
              if (init?.signal?.aborted) throw init.signal.reason
              return new Response('{}', { status: 200 })
            },
          },
        ),
      (err: unknown) => err instanceof ApiError && err.kind === 'aborted',
    )
  })
})

describe('api: requestImageRead and consent gating', () => {
  const sampleDataUrl = 'data:image/jpeg;base64,/9j/4AAQSkZJRg=='

  it('requires vision enabled, explicit consent, and idle state', () => {
    assert.equal(canRequestImageRead(false, false, false), false)
    assert.equal(canRequestImageRead(false, true, false), false)
    assert.equal(canRequestImageRead(true, false, false), false)
    assert.equal(canRequestImageRead(true, true, true), false)
    assert.equal(canRequestImageRead(true, true, false), true)
  })

  it('posts full data URL to /api/read-image and validates ok and unclear responses', async () => {
    let capturedUrl = ''
    let capturedMethod = ''
    let capturedBody: unknown = null

    const okResult = await requestImageRead(
      { mime: 'image/jpeg', image: sampleDataUrl },
      {
        fetchImpl: async (url, init) => {
          capturedUrl = url
          capturedMethod = init?.method ?? ''
          capturedBody = JSON.parse(String(init?.body ?? '{}'))
          return new Response(
            JSON.stringify({
              status: 'ok',
              note: 'Equation lines extracted. Please review before verification.',
              lines: [
                { equation: '2x + 3 = 11', uncertain: false },
                { equation: '2x = 8', uncertain: true },
              ],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          )
        },
      },
    )

    assert.equal(capturedUrl, '/api/read-image')
    assert.equal(capturedMethod, 'POST')
    assert.deepEqual(capturedBody, { mime: 'image/jpeg', image: sampleDataUrl })
    assert.deepEqual(okResult, {
      status: 'ok',
      note: 'Equation lines extracted. Please review before verification.',
      lines: [
        { equation: '2x + 3 = 11', uncertain: false },
        { equation: '2x = 8', uncertain: true },
      ],
    })

    const unclearResult = await requestImageRead(
      { mime: 'image/png', image: 'data:image/png;base64,iVBORw0KGgo=' },
      {
        fetchImpl: async () =>
          new Response(
            JSON.stringify({
              status: 'unclear',
              note: 'No readable equation found.',
              lines: [],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
      },
    )
    assert.deepEqual(unclearResult, {
      status: 'unclear',
      note: 'No readable equation found.',
      lines: [],
    })
  })

  it('rejects invalid requests and malformed vision responses', async () => {
    await assert.rejects(
      () =>
        requestImageRead(
          { mime: 'image/jpeg', image: 'data:image/png;base64,iVBORw0KGgo=' },
          {
            fetchImpl: async () => {
              throw new Error('should not call fetch')
            },
          },
        ),
      (err: unknown) => err instanceof ApiError && err.kind === 'invalid',
    )

    assert.equal(parseImageReadResponse(null), null)
    assert.equal(
      parseImageReadResponse({
        status: 'ok',
        note: 'extra',
        lines: [{ equation: 'x = 1', uncertain: false }],
        extra: true,
      }),
      null,
    )
    assert.equal(
      parseImageReadResponse({ status: 'ok', note: 'empty ok', lines: [] }),
      null,
    )
    assert.equal(
      parseImageReadResponse({
        status: 'unclear',
        note: 'bad unclear',
        lines: [{ equation: 'x = 1', uncertain: false }],
      }),
      null,
    )
    assert.equal(
      parseImageReadResponse({
        status: 'ok',
        note: 'too many lines',
        lines: Array.from({ length: MAX_VISION_LINES + 1 }, () => ({
          equation: 'x = 1',
          uncertain: false,
        })),
      }),
      null,
    )
    assert.equal(
      parseImageReadResponse({
        status: 'ok',
        note: 'too long equation',
        lines: [{ equation: 'x'.repeat(MAX_EQUATION_LENGTH + 1), uncertain: false }],
      }),
      null,
    )

    await assert.rejects(
      () =>
        requestImageRead(
          { mime: 'image/jpeg', image: sampleDataUrl },
          {
            fetchImpl: async () =>
              new Response(
                JSON.stringify({
                  status: 'ok',
                  note: 'bad line key',
                  lines: [{ equation: 'x = 1', uncertain: false, confidence: 1 }],
                }),
                { status: 200 },
              ),
          },
        ),
      (err: unknown) => err instanceof ApiError && err.status === 502 && err.kind === 'invalid',
    )
  })

  it('handles 503, 504, timeout, network, and abort without retrying', async () => {
    for (const status of [503, 504, 429]) {
      let calls = 0
      await assert.rejects(
        () =>
          requestImageRead(
            { mime: 'image/jpeg', image: sampleDataUrl },
            {
              fetchImpl: async () => {
                calls++
                return new Response(JSON.stringify({ error: 'nope' }), { status })
              },
            },
          ),
        (err: unknown) =>
          err instanceof ApiError && err.kind === 'http' && err.status === status,
      )
      assert.equal(calls, 1)
    }

    let timeoutCalls = 0
    await assert.rejects(
      () =>
        requestImageRead(
          { mime: 'image/jpeg', image: sampleDataUrl },
          {
            timeoutMs: 20,
            fetchImpl: async (_url, init) => {
              timeoutCalls++
              return new Promise<Response>((_resolve, reject) => {
                init?.signal?.addEventListener('abort', () =>
                  reject(init.signal?.reason),
                )
              })
            },
          },
        ),
      (err: unknown) =>
        err instanceof ApiError && err.kind === 'timeout' && err.status === 504,
    )
    assert.equal(timeoutCalls, 1)

    let netCalls = 0
    await assert.rejects(
      () =>
        requestImageRead(
          { mime: 'image/jpeg', image: sampleDataUrl },
          {
            fetchImpl: async () => {
              netCalls++
              throw new TypeError('Offline')
            },
          },
        ),
      (err: unknown) => err instanceof ApiError && err.kind === 'network',
    )
    assert.equal(netCalls, 1)

    const controller = new AbortController()
    controller.abort()
    await assert.rejects(
      () =>
        requestImageRead(
          { mime: 'image/jpeg', image: sampleDataUrl },
          {
            signal: controller.signal,
            fetchImpl: async (_url, init) => {
              if (init?.signal?.aborted) throw init.signal.reason
              return new Response('{}', { status: 200 })
            },
          },
        ),
      (err: unknown) => err instanceof ApiError && err.kind === 'aborted',
    )
  })
})
