import type { Topic } from './owl-intents'

export type Readiness = {
  coach: boolean
  plan: boolean
  exercise: boolean
  vision: boolean
  voice: boolean
}

export const DEFAULT_READINESS: Readiness = {
  coach: false,
  plan: false,
  exercise: false,
  vision: false,
  voice: false,
}

export const READINESS_TIMEOUT_MS = 5_000
export const COACH_TIMEOUT_MS = 35_000

const READINESS_KEYS = ['coach', 'plan', 'exercise', 'vision', 'voice'] as const

// Synchronized with server/validators/coach.mjs and client/src/owl-core.ts coach().
export const COACH_TOPICS = [
  'balance',
  'sign',
  'divide',
  'zero',
  'brackets',
  'fraction',
  'cancel',
  'variable',
  'next',
] as const

export const COACH_STYLES = ['concept', 'example', 'hint'] as const

export type CoachTopic = (typeof COACH_TOPICS)[number]
export type CoachStyle = (typeof COACH_STYLES)[number]

export type CoachRequest = {
  text: string
  previous?: Topic
}

export type CoachResponse = {
  topic: CoachTopic
  style: CoachStyle
}

export type FetchLike = (
  input: string,
  init?: RequestInit,
) => Promise<Response>

export type RequestOptions = {
  signal?: AbortSignal
  fetchImpl?: FetchLike
  timeoutMs?: number
}

export type ApiErrorKind = 'http' | 'network' | 'timeout' | 'aborted' | 'invalid'

export class ApiError extends Error {
  readonly status: number
  readonly kind: ApiErrorKind

  constructor(status: number, kind: ApiErrorKind, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.kind = kind
  }
}

export function parseReadiness(value: unknown): Readiness | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null
  }
  const keys = Object.keys(value)
  if (keys.length !== READINESS_KEYS.length) {
    return null
  }
  const record = value as Record<string, unknown>
  for (const key of READINESS_KEYS) {
    if (!Object.hasOwn(record, key) || typeof record[key] !== 'boolean') {
      return null
    }
  }
  return {
    coach: record.coach as boolean,
    plan: record.plan as boolean,
    exercise: record.exercise as boolean,
    vision: record.vision as boolean,
    voice: record.voice as boolean,
  }
}

export function parseCoachResponse(value: unknown): CoachResponse | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null
  }
  const keys = Object.keys(value)
  if (
    keys.length !== 2 ||
    !Object.hasOwn(value, 'topic') ||
    !Object.hasOwn(value, 'style')
  ) {
    return null
  }
  const record = value as Record<string, unknown>
  const { topic, style } = record
  if (
    typeof topic !== 'string' ||
    typeof style !== 'string' ||
    !(COACH_TOPICS as readonly string[]).includes(topic) ||
    !(COACH_STYLES as readonly string[]).includes(style)
  ) {
    return null
  }
  return {
    topic: topic as CoachTopic,
    style: style as CoachStyle,
  }
}

function makeSignal(signal: AbortSignal | undefined, timeoutMs: number) {
  const timeoutSignal = AbortSignal.timeout(timeoutMs)
  const combined = signal
    ? AbortSignal.any([signal, timeoutSignal])
    : timeoutSignal
  return { combined, timeoutSignal }
}

export async function getReadiness(
  options: RequestOptions = {},
): Promise<Readiness> {
  const fetchImpl = options.fetchImpl ?? globalThis.fetch
  const timeoutMs = options.timeoutMs ?? READINESS_TIMEOUT_MS
  const { combined } = makeSignal(options.signal, timeoutMs)

  try {
    const response = await fetchImpl('/api/ready', {
      method: 'GET',
      signal: combined,
    })
    if (!response.ok) {
      return { ...DEFAULT_READINESS }
    }
    const data: unknown = await response.json()
    return parseReadiness(data) ?? { ...DEFAULT_READINESS }
  } catch {
    return { ...DEFAULT_READINESS }
  }
}

export async function requestCoach(
  input: CoachRequest,
  options: RequestOptions = {},
): Promise<CoachResponse> {
  const text = typeof input?.text === 'string' ? input.text.trim() : ''
  if (!text) {
    throw new ApiError(400, 'invalid', 'Invalid question')
  }

  const payload: { text: string; previous?: Topic } = { text }
  if (input.previous !== undefined) {
    payload.previous = input.previous
  }

  const fetchImpl = options.fetchImpl ?? globalThis.fetch
  const timeoutMs = options.timeoutMs ?? COACH_TIMEOUT_MS
  const { combined, timeoutSignal } = makeSignal(options.signal, timeoutMs)

  let response: Response
  try {
    response = await fetchImpl('/api/coach', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: combined,
    })
  } catch (error) {
    if (options.signal?.aborted) {
      throw new ApiError(0, 'aborted', 'Request cancelled')
    }
    if (
      timeoutSignal.aborted ||
      (error instanceof Error && error.name === 'TimeoutError')
    ) {
      throw new ApiError(504, 'timeout', 'Coach request timed out')
    }
    throw new ApiError(0, 'network', 'Coach service unavailable')
  }

  if (!response.ok) {
    throw new ApiError(response.status, 'http', 'Coach request failed')
  }

  let data: unknown
  try {
    data = await response.json()
  } catch (error) {
    if (options.signal?.aborted) {
      throw new ApiError(0, 'aborted', 'Request cancelled')
    }
    if (
      timeoutSignal.aborted ||
      (error instanceof Error && error.name === 'TimeoutError')
    ) {
      throw new ApiError(504, 'timeout', 'Coach request timed out')
    }
    throw new ApiError(502, 'invalid', 'Invalid coach response')
  }

  const parsed = parseCoachResponse(data)
  if (!parsed) {
    throw new ApiError(502, 'invalid', 'Invalid coach response')
  }

  return parsed
}
