export interface ParsedHeader {
  key: string
  value: string
}

export interface ParsedResponse {
  status: number
  statusText: string
  ok: boolean
  headers: ParsedHeader[]
  contentType: string | null
  charset: string | null
  rawText: string
  prettyText: string
  isJson: boolean
  binary: boolean
  sizeBytes: number
  durationMs: number
  finalUrl: string
  redirected: boolean
}

export type StatusTone = 'success' | 'redirect' | 'client' | 'server' | 'neutral'

const STATUS_TEXT: Record<number, string> = {
  200: 'OK',
  201: 'Created',
  202: 'Accepted',
  204: 'No Content',
  301: 'Moved Permanently',
  302: 'Found',
  304: 'Not Modified',
  307: 'Temporary Redirect',
  308: 'Permanent Redirect',
  400: 'Bad Request',
  401: 'Unauthorized',
  403: 'Forbidden',
  404: 'Not Found',
  405: 'Method Not Allowed',
  409: 'Conflict',
  410: 'Gone',
  418: "I'm a teapot",
  422: 'Unprocessable Entity',
  429: 'Too Many Requests',
  500: 'Internal Server Error',
  501: 'Not Implemented',
  502: 'Bad Gateway',
  503: 'Service Unavailable',
  504: 'Gateway Timeout',
}

const BINARY_TYPES = new Set([
  'application/octet-stream',
  'application/pdf',
  'application/zip',
  'application/gzip',
  'application/x-gzip',
  'application/x-tar',
  'application/x-7z-compressed',
  'application/x-rar-compressed',
  'application/wasm',
  'application/vnd.ms-fontobject',
  'application/vnd.openxmlformats-officedocument',
])

export function parseContentType(header: string | null): { type: string | null; charset: string | null } {
  if (!header) return { type: null, charset: null }
  const [rawType, ...parameters] = header.split(';')
  const type = (rawType ?? '').trim().toLowerCase() || null
  let charset: string | null = null
  for (const parameter of parameters) {
    const [name, value] = parameter.split('=')
    if (name?.trim().toLowerCase() === 'charset' && value) {
      charset = value.trim().replace(/^"|"$/g, '').toLowerCase()
    }
  }
  return { type, charset }
}

export function isBinaryContentType(contentType: string | null): boolean {
  if (!contentType) return false
  if (
    contentType.startsWith('image/') ||
    contentType.startsWith('audio/') ||
    contentType.startsWith('video/') ||
    contentType.startsWith('font/')
  ) {
    return true
  }
  if (BINARY_TYPES.has(contentType)) return true
  return contentType.startsWith('application/vnd.openxmlformats-officedocument')
}

function looksBinary(buffer: ArrayBuffer): boolean {
  const bytes = new Uint8Array(buffer, 0, Math.min(buffer.byteLength, 512))
  for (const byte of bytes) if (byte === 0) return true
  return false
}

export function decodeText(buffer: ArrayBuffer, charset: string | null): string {
  const label = charset && charset !== 'utf-8' ? charset : 'utf-8'
  try {
    return new TextDecoder(label).decode(buffer)
  } catch {
    return new TextDecoder('utf-8').decode(buffer)
  }
}

export function tryPrettyJson(text: string): { pretty: string | null; error: string | null } {
  try {
    return { pretty: JSON.stringify(JSON.parse(text), null, 2), error: null }
  } catch (error) {
    return { pretty: null, error: (error as Error).message }
  }
}

export function looksLikeJson(text: string, contentType: string | null): boolean {
  const type = contentType ?? ''
  if (type.includes('json') || type.endsWith('+json')) return true
  const trimmed = text.trim()
  if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) return false
  try {
    JSON.parse(trimmed)
    return true
  } catch {
    return false
  }
}

export interface ResponseInput {
  status: number
  statusText: string
  ok: boolean
  headers: Headers
  buffer: ArrayBuffer
  durationMs: number
  finalUrl: string
  redirected: boolean
}

export function parseResponse(input: ResponseInput): ParsedResponse {
  const { type, charset } = parseContentType(input.headers.get('content-type'))
  const binary = isBinaryContentType(type) || looksBinary(input.buffer)
  const rawText = binary ? '' : decodeText(input.buffer, charset)
  const isJson = !binary && looksLikeJson(rawText, type)

  let prettyText = rawText
  if (isJson) {
    const pretty = tryPrettyJson(rawText)
    if (pretty.pretty !== null) prettyText = pretty.pretty
  }

  return {
    status: input.status,
    statusText: input.statusText || STATUS_TEXT[input.status] || '',
    ok: input.ok,
    headers: headerPairs(input.headers),
    contentType: type,
    charset,
    rawText,
    prettyText,
    isJson,
    binary,
    sizeBytes: input.buffer.byteLength,
    durationMs: input.durationMs,
    finalUrl: input.finalUrl,
    redirected: input.redirected,
  }
}

export function headerPairs(headers: Headers): ParsedHeader[] {
  return [...headers.entries()]
    .map(([key, value]) => ({ key, value }))
    .sort((a, b) => a.key.localeCompare(b.key))
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '—'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} kB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

export function formatDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return '—'
  if (ms < 1000) return `${Math.round(ms)} ms`
  return `${(ms / 1000).toFixed(2)} s`
}

export function statusTone(status: number): StatusTone {
  if (status >= 200 && status < 300) return 'success'
  if (status >= 300 && status < 400) return 'redirect'
  if (status >= 400 && status < 500) return 'client'
  if (status >= 500) return 'server'
  return 'neutral'
}
