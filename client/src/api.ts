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
export const IMAGE_READ_TIMEOUT_MS = 55_000

const READINESS_KEYS = ['coach', 'plan', 'exercise', 'vision', 'voice'] as const

// Synchronized with server/validators/vision.mjs.
export const ALLOWED_IMAGE_MIMES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const

export const VISION_STATUSES = ['ok', 'unclear'] as const
export const MAX_VISION_LINES = 12
export const MAX_EQUATION_LENGTH = 160
export const MAX_NOTE_LENGTH = 240

export type AllowedImageMime = (typeof ALLOWED_IMAGE_MIMES)[number]
export type ImageReadStatus = (typeof VISION_STATUSES)[number]

export type ImageReadRequest = {
  mime: AllowedImageMime
  image: string
}

export type ExtractedLine = {
  equation: string
  uncertain: boolean
}

export type ImageReadResponse = {
  status: ImageReadStatus
  note: string
  lines: ExtractedLine[]
}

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

function hasControlChar(text: string): boolean {
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i)
    if (code <= 0x1f || (code >= 0x7f && code <= 0x9f)) {
      return true
    }
  }
  return false
}

export function canRequestImageRead(
  vision: boolean,
  consented: boolean,
  busy = false,
): boolean {
  return Boolean(vision && consented && !busy)
}

export function parseImageReadResponse(
  value: unknown,
): ImageReadResponse | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null
  }
  const keys = Object.keys(value)
  if (
    keys.length !== 3 ||
    !Object.hasOwn(value, 'status') ||
    !Object.hasOwn(value, 'note') ||
    !Object.hasOwn(value, 'lines')
  ) {
    return null
  }
  const record = value as Record<string, unknown>
  const { status, note, lines } = record
  if (
    typeof status !== 'string' ||
    !(VISION_STATUSES as readonly string[]).includes(status)
  ) {
    return null
  }
  if (typeof note !== 'string') {
    return null
  }
  const trimmedNote = note.trim()
  if (
    trimmedNote.length === 0 ||
    trimmedNote.length > MAX_NOTE_LENGTH ||
    hasControlChar(trimmedNote)
  ) {
    return null
  }
  if (!Array.isArray(lines) || lines.length > MAX_VISION_LINES) {
    return null
  }

  const parsedLines: ExtractedLine[] = []
  for (const item of lines) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      return null
    }
    const itemKeys = Object.keys(item)
    if (
      itemKeys.length !== 2 ||
      !Object.hasOwn(item, 'equation') ||
      !Object.hasOwn(item, 'uncertain')
    ) {
      return null
    }
    const lineRecord = item as Record<string, unknown>
    if (
      typeof lineRecord.equation !== 'string' ||
      typeof lineRecord.uncertain !== 'boolean'
    ) {
      return null
    }
    const equation = lineRecord.equation.trim()
    if (
      equation.length === 0 ||
      equation.length > MAX_EQUATION_LENGTH ||
      equation.includes('\r') ||
      equation.includes('\n')
    ) {
      return null
    }
    parsedLines.push({ equation, uncertain: lineRecord.uncertain })
  }

  if (status === 'unclear' && parsedLines.length > 0) {
    return null
  }
  if (status === 'ok' && parsedLines.length === 0) {
    return null
  }

  return {
    status: status as ImageReadStatus,
    note: trimmedNote,
    lines: parsedLines,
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

export async function requestImageRead(
  input: ImageReadRequest,
  options: RequestOptions = {},
): Promise<ImageReadResponse> {
  const mime = input?.mime
  const image = input?.image
  if (
    typeof mime !== 'string' ||
    !(ALLOWED_IMAGE_MIMES as readonly string[]).includes(mime) ||
    typeof image !== 'string' ||
    !image.startsWith(`data:${mime};base64,`) ||
    image.length <= `data:${mime};base64,`.length
  ) {
    throw new ApiError(400, 'invalid', 'Invalid image request')
  }

  const fetchImpl = options.fetchImpl ?? globalThis.fetch
  const timeoutMs = options.timeoutMs ?? IMAGE_READ_TIMEOUT_MS
  const { combined, timeoutSignal } = makeSignal(options.signal, timeoutMs)

  let response: Response
  try {
    response = await fetchImpl('/api/read-image', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mime, image }),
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
      throw new ApiError(504, 'timeout', 'Image reading timed out')
    }
    throw new ApiError(0, 'network', 'Image reading service unavailable')
  }

  if (!response.ok) {
    throw new ApiError(response.status, 'http', 'Image reading request failed')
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
      throw new ApiError(504, 'timeout', 'Image reading timed out')
    }
    throw new ApiError(502, 'invalid', 'Invalid image reading response')
  }

  const parsed = parseImageReadResponse(data)
  if (!parsed) {
    throw new ApiError(502, 'invalid', 'Invalid image reading response')
  }

  return parsed
}
