import type { BodyMode, Pair } from '../types'

/**
 * Headers the browser will not let a page set. They are documented so the UI can
 * explain why a header silently has no effect.
 */
const FORBIDDEN = new Set([
  'accept-charset',
  'accept-encoding',
  'access-control-request-headers',
  'access-control-request-method',
  'connection',
  'content-length',
  'cookie',
  'cookie2',
  'date',
  'dnt',
  'expect',
  'host',
  'keep-alive',
  'origin',
  'permissions-policy',
  'referer',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
  'user-agent',
  'via',
])

export function isForbiddenHeader(name: string): boolean {
  const normalized = name.trim().toLowerCase()
  return FORBIDDEN.has(normalized) || normalized.startsWith('proxy-') || normalized.startsWith('sec-')
}

/** Reads enabled rows into a header map. The last row wins for duplicate names. */
export function collectHeaders(pairs: Pair[]): Record<string, string> {
  const entries = new Map<string, { key: string; value: string }>()
  for (const pair of pairs) {
    if (!pair.enabled) continue
    const key = pair.key.trim()
    if (!key) continue
    entries.set(key.toLowerCase(), { key, value: pair.value })
  }
  const headers: Record<string, string> = {}
  for (const entry of entries.values()) headers[entry.key] = entry.value
  return headers
}

export function findHeaderKey(headers: Record<string, string>, name: string): string | null {
  const wanted = name.toLowerCase()
  return Object.keys(headers).find((key) => key.toLowerCase() === wanted) ?? null
}

export function withContentType(
  headers: Record<string, string>,
  contentType: string | null,
  bodyMode: BodyMode,
): { headers: Record<string, string>; removedContentType: boolean } {
  const result = { ...headers }
  const existing = findHeaderKey(result, 'content-type')

  if (bodyMode === 'form-data') {
    if (existing) {
      delete result[existing]
      return { headers: result, removedContentType: true }
    }
    return { headers: result, removedContentType: false }
  }

  if (contentType && !existing) result['Content-Type'] = contentType
  return { headers: result, removedContentType: false }
}

export function unsupportedHeaderNames(headers: Record<string, string>): string[] {
  return Object.keys(headers).filter(isForbiddenHeader)
}
