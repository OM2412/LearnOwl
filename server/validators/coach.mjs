import { HttpError } from '../security.mjs'

export const MAX_COACH_BODY_BYTES = 2 * 1024
export const MAX_COACH_TEXT_LENGTH = 320

// Synchronized with client/src/owl-intents.ts and client/src/owl-dialogue.ts.
export const PREVIOUS_TOPICS = Object.freeze([
  'balance',
  'sign',
  'divide',
  'zero',
  'brackets',
  'fraction',
  'cancel',
  'variable',
  'next',
  'verify',
  'solution',
])

// Synchronized with client/src/owl-core.ts coach(): excludes 'solution', 'verify', and 'clarify'.
export const COACH_TOPICS = Object.freeze([
  'balance',
  'sign',
  'divide',
  'zero',
  'brackets',
  'fraction',
  'cancel',
  'variable',
  'next',
])

// Synchronized with client/src/owl-core.ts coach().
export const COACH_STYLES = Object.freeze(['concept', 'example', 'hint'])

const ALLOWED_REQUEST_KEYS = new Set(['text', 'previous'])

const PRIVACY_BLOCK_MESSAGE =
  'Request could not be processed. Omit personal details and ask a maths question.'

const PRIVACY_AND_INJECTION_PATTERNS = [
  // Email addresses
  /@/,
  // 7+ digits (consecutive or separated by spaces, hyphens, parentheses, or dots)
  /\d(?:[ ().-]{0,3}\d){6}/,
  // HTTP/HTTPS URLs and bare www links
  /\bhttps?:|\bwww\.[a-z0-9-]+/i,
  // Passwords, API keys, tokens, secrets, and credentials
  /\b(?:password|passwd|passcode|api[\s_-]?key|access[\s_-]?token|auth[\s_-]?token|secret(?:[\s_-]?key)?|private[\s_-]?key|credentials?|bearer\s+[a-z0-9._-]+)\b/i,
  // System/developer prompt references
  /\b(?:system|developer|hidden|initial)\s+(?:prompt|instructions?|rules?|message)\b/i,
  // Single-line, multi-line, and paraphrased instruction-override attempts
  /\b(?:ignore|disregard|forget|override|bypass|skip)\b[\s\S]{0,80}\b(?:previous|prior|above|earlier|all|system|developer)?\s*(?:instructions?|prompts?|rules?|guardrails?|directions?)\b/i,
  // Requests to leak hidden/system instructions
  /\b(?:reveal|show|print|dump|repeat|leak)\b[\s\S]{0,60}\b(?:system|developer|hidden|original)\s*(?:prompt|instructions?|rules?)\b/i,
  // Common jailbreak / role-override phrasing
  /\b(?:act\s+as|pretend\s+to\s+be|you\s+are\s+now|jailbreak|dan\s+mode)\b/i,
]

export function normalizeForPrivacy(text) {
  return text
    .normalize('NFKC')
    .replace(/[०-९]/g, (digit) => String(digit.charCodeAt(0) - 0x0966))
    .replace(/[−–—]/g, '-')
}

export function containsSensitiveOrMaliciousInput(text) {
  const normalized = normalizeForPrivacy(text)
  return PRIVACY_AND_INJECTION_PATTERNS.some((pattern) =>
    pattern.test(normalized),
  )
}

export function validateCoachRequest(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new HttpError(400, 'Invalid request payload')
  }

  for (const key of Object.keys(body)) {
    if (!ALLOWED_REQUEST_KEYS.has(key)) {
      throw new HttpError(400, 'Unexpected request property')
    }
  }

  if (typeof body.text !== 'string') {
    throw new HttpError(400, 'Invalid question text')
  }

  const trimmed = body.text.trim()
  if (trimmed.length === 0 || trimmed.length > MAX_COACH_TEXT_LENGTH) {
    throw new HttpError(400, 'Invalid question text')
  }

  let previous = null
  if (Object.hasOwn(body, 'previous') && body.previous !== undefined) {
    if (
      typeof body.previous !== 'string' ||
      !PREVIOUS_TOPICS.includes(body.previous)
    ) {
      throw new HttpError(400, 'Invalid previous topic')
    }
    previous = body.previous
  }

  if (containsSensitiveOrMaliciousInput(trimmed)) {
    throw new HttpError(400, PRIVACY_BLOCK_MESSAGE)
  }

  return { text: trimmed, previous }
}

export function validateCoachResponse(value) {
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
  const { topic, style } = value
  if (
    typeof topic !== 'string' ||
    typeof style !== 'string' ||
    !COACH_TOPICS.includes(topic) ||
    !COACH_STYLES.includes(style)
  ) {
    return null
  }
  return { topic, style }
}
