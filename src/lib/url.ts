import type { Pair } from '../types'
import { createId } from './ids'

const SCHEME = /^[a-z][a-z0-9+.-]*:\/\//i
const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '0.0.0.0', '[::1]', '::1'])

export class RequestBuildError extends Error {}

function safeDecode(value: string): string {
  const spaced = value.replace(/\+/g, ' ')
  try {
    return decodeURIComponent(spaced)
  } catch {
    return spaced
  }
}

/** Splits a raw URL into the part before `?` and the raw query string (without the `?`). */
export function splitUrl(raw: string): { base: string; query: string } {
  const trimmed = raw.trim()
  const hashIndex = trimmed.indexOf('#')
  const withoutHash = hashIndex === -1 ? trimmed : trimmed.slice(0, hashIndex)
  const queryIndex = withoutHash.indexOf('?')
  if (queryIndex === -1) return { base: withoutHash, query: '' }
  return { base: withoutHash.slice(0, queryIndex), query: withoutHash.slice(queryIndex + 1) }
}

export function parseQuery(query: string): Array<{ key: string; value: string }> {
  if (!query.trim()) return []
  return query
    .split('&')
    .filter((part) => part.trim().length > 0)
    .map((part) => {
      const equals = part.indexOf('=')
      if (equals === -1) return { key: safeDecode(part), value: '' }
      return { key: safeDecode(part.slice(0, equals)), value: safeDecode(part.slice(equals + 1)) }
    })
}

export function paramsFromUrl(raw: string): Pair[] {
  return parseQuery(splitUrl(raw).query).map((entry) => ({
    id: createId('p'),
    key: entry.key,
    value: entry.value,
    enabled: true,
  }))
}

export function encodeQueryComponent(value: string): string {
  return encodeURIComponent(value)
    .replace(/%7B%7B/gi, '{{')
    .replace(/%7D%7D/gi, '}}')
}

function queryFromParams(params: Pair[]): string {
  return params
    .filter((pair) => pair.enabled && pair.key.trim() !== '')
    .map((pair) => `${encodeQueryComponent(pair.key.trim())}=${encodeQueryComponent(pair.value)}`)
    .join('&')
}

/** Rewrites only the query string of a URL, keeping the rest exactly as typed. */
export function replaceQuery(raw: string, params: Pair[]): string {
  const { base } = splitUrl(raw)
  const query = queryFromParams(params)
  return query ? `${base}?${query}` : base
}

function hostOf(base: string): string {
  const withoutScheme = base.replace(SCHEME, '')
  const authority = withoutScheme.split(/[/?#]/)[0] ?? ''
  const withoutCredentials = authority.replace(/^.*@/, '')
  return withoutCredentials.replace(/:\d+$/, '').toLowerCase()
}

export function ensureScheme(base: string): string {
  if (SCHEME.test(base)) return base
  return `${LOOPBACK_HOSTS.has(hostOf(base)) ? 'http' : 'https'}://${base}`
}

/**
 * Produces the URL that is actually sent. Enabled query-parameter rows win over
 * whatever query string is already in the field, so the table stays the source
 * of truth for parameters.
 */
export function buildRequestUrl(rawUrl: string, params: Pair[] = []): string {
  const raw = rawUrl.trim()
  if (!raw) throw new RequestBuildError('Enter a URL before sending a request.')
  const { base, query } = splitUrl(raw)
  if (!base.trim()) throw new RequestBuildError('The URL is missing a host.')

  const activeQuery = queryFromParams(params)
  const search = activeQuery || query
  const candidate = `${ensureScheme(base)}${search ? `?${search}` : ''}`

  let parsed: URL
  try {
    parsed = new URL(candidate)
  } catch {
    throw new RequestBuildError(`"${raw}" is not a valid URL.`)
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new RequestBuildError('Only http:// and https:// URLs can be sent from the browser.')
  }
  if (!parsed.hostname) throw new RequestBuildError('The URL is missing a host.')
  return parsed.toString()
}
