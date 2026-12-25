import { HttpError } from '../security.mjs'

export const MAX_VISION_BODY_BYTES = 2_621_440
export const MAX_DECODED_IMAGE_BYTES = 1_887_436
export const MAX_VISION_LINES = 12
export const MAX_EQUATION_LENGTH = 160
export const MAX_NOTE_LENGTH = 240

export const ALLOWED_IMAGE_MIMES = Object.freeze([
  'image/jpeg',
  'image/png',
  'image/webp',
])

export const VISION_STATUSES = Object.freeze(['ok', 'unclear'])

const ALLOWED_MIME_SET = new Set(ALLOWED_IMAGE_MIMES)
const STATUS_SET = new Set(VISION_STATUSES)
const DATA_URL_PATTERN =
  /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/
const CONTROL_CHAR_PATTERN = /\p{Cc}/u
const LINE_BREAK_PATTERN = /[\r\n]/

const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

export function validateImageMagicBytes(buffer, mime) {
  if (!Buffer.isBuffer(buffer) && !(buffer instanceof Uint8Array)) {
    return false
  }
  if (mime === 'image/jpeg') {
    return (
      buffer.length >= 3 &&
      buffer[0] === 0xff &&
      buffer[1] === 0xd8 &&
      buffer[2] === 0xff
    )
  }
  if (mime === 'image/png') {
    if (buffer.length < PNG_MAGIC.length) return false
    for (let i = 0; i < PNG_MAGIC.length; i++) {
      if (buffer[i] !== PNG_MAGIC[i]) return false
    }
    return true
  }
  if (mime === 'image/webp') {
    if (buffer.length < 12) return false
    const riff = Buffer.from(buffer.subarray(0, 4)).toString('ascii')
    const webp = Buffer.from(buffer.subarray(8, 12)).toString('ascii')
    return riff === 'RIFF' && webp === 'WEBP'
  }
  return false
}

export function validateVisionRequest(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new HttpError(400, 'Request body must be a JSON object')
  }

  const keys = Object.keys(body)
  if (
    keys.length !== 2 ||
    !Object.hasOwn(body, 'mime') ||
    !Object.hasOwn(body, 'image')
  ) {
    throw new HttpError(400, 'Request must include only mime and image')
  }

  const { mime, image } = body
  if (typeof mime !== 'string' || !ALLOWED_MIME_SET.has(mime)) {
    throw new HttpError(400, 'Unsupported image type')
  }

  if (typeof image !== 'string') {
    throw new HttpError(400, 'Image must be a base64 data URL')
  }

  const match = DATA_URL_PATTERN.exec(image)
  if (!match) {
    throw new HttpError(400, 'Invalid image data URL')
  }

  const dataUrlMime = match[1]
  const base64 = match[2]
  if (dataUrlMime !== mime) {
    throw new HttpError(400, 'Image MIME type does not match data URL')
  }

  if (base64.length === 0 || base64.length % 4 !== 0) {
    throw new HttpError(400, 'Invalid base64 image data')
  }

  const decoded = Buffer.from(base64, 'base64')
  if (decoded.length === 0) {
    throw new HttpError(400, 'Image data is empty')
  }
  if (decoded.length > MAX_DECODED_IMAGE_BYTES) {
    throw new HttpError(413, 'Image exceeds maximum allowed size')
  }
  if (decoded.toString('base64') !== base64) {
    throw new HttpError(400, 'Invalid base64 image data')
  }
  if (!validateImageMagicBytes(decoded, mime)) {
    throw new HttpError(400, 'Invalid image file signature')
  }

  return { mime, base64, byteLength: decoded.length }
}

export function validateVisionResponse(value) {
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

  const { status, note, lines } = value
  if (typeof status !== 'string' || !STATUS_SET.has(status)) {
    return null
  }

  if (typeof note !== 'string') {
    return null
  }
  const trimmedNote = note.trim()
  if (
    trimmedNote.length === 0 ||
    trimmedNote.length > MAX_NOTE_LENGTH ||
    CONTROL_CHAR_PATTERN.test(trimmedNote)
  ) {
    return null
  }

  if (!Array.isArray(lines) || lines.length > MAX_VISION_LINES) {
    return null
  }

  const sanitizedLines = []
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
    if (typeof item.equation !== 'string' || typeof item.uncertain !== 'boolean') {
      return null
    }
    const equation = item.equation.trim()
    if (
      equation.length === 0 ||
      equation.length > MAX_EQUATION_LENGTH ||
      LINE_BREAK_PATTERN.test(equation)
    ) {
      return null
    }
    sanitizedLines.push({ equation, uncertain: item.uncertain })
  }

  if (status === 'unclear' && sanitizedLines.length > 0) {
    return null
  }

  if (sanitizedLines.length === 0) {
    return { status: 'unclear', note: trimmedNote, lines: [] }
  }

  return { status: 'ok', note: trimmedNote, lines: sanitizedLines }
}
