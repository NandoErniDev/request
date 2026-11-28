import type { HttpMethod, Pair, RequestBody, RequestDraft } from '../types'
import { buildRequestBody } from './body'
import { collectHeaders, unsupportedHeaderNames, withContentType } from './headers'
import { buildRequestUrl } from './url'
import { interpolate } from './variables'

export interface BuiltRequest {
  url: string
  method: HttpMethod
  headers: Record<string, string>
  body: BodyInit | undefined
  warnings: string[]
  missingVariables: string[]
  unsupportedHeaders: string[]
}

function interpolatePairs(
  pairs: Pair[],
  variables: Record<string, string>,
  missing: Set<string>,
): Pair[] {
  return pairs.map((pair) => {
    const key = interpolate(pair.key, variables)
    const value = interpolate(pair.value, variables)
    key.missing.forEach((name) => missing.add(name))
    value.missing.forEach((name) => missing.add(name))
    return { ...pair, key: key.text, value: value.text }
  })
}

function interpolateBody(
  body: RequestBody,
  variables: Record<string, string>,
  missing: Set<string>,
): RequestBody {
  if (body.mode === 'json') {
    const json = interpolate(body.json, variables)
    json.missing.forEach((name) => missing.add(name))
    return { ...body, json: json.text }
  }
  if (body.mode === 'text') {
    const text = interpolate(body.text, variables)
    text.missing.forEach((name) => missing.add(name))
    return { ...body, text: text.text }
  }
  if (body.mode === 'form-data') {
    return { ...body, formData: interpolatePairs(body.formData, variables, missing) }
  }
  return body
}

/**
 * Turns the editor state into exactly what `fetch` receives. This is the single
 * place where variables are resolved, headers merged, defaults applied and the
 * URL validated.
 */
export function buildHttpRequest(
  draft: RequestDraft,
  variables: Record<string, string>,
): BuiltRequest {
  const missing = new Set<string>()

  const rawUrl = interpolate(draft.url, variables)
  rawUrl.missing.forEach((name) => missing.add(name))

  const params = interpolatePairs(draft.params, variables, missing)
  const headers = interpolatePairs(draft.headers, variables, missing)
  const body = interpolateBody(draft.body, variables, missing)

  const url = buildRequestUrl(rawUrl.text, params)
  const builtBody = buildRequestBody(body)
  const merged = withContentType(collectHeaders(headers), builtBody.contentType, body.mode)

  const warnings = [...builtBody.warnings]
  if (merged.removedContentType) {
    warnings.push(
      'Your Content-Type header was removed for form-data so the browser can set the multipart boundary.',
    )
  }

  let outgoingBody = builtBody.body
  if (draft.method === 'GET' && outgoingBody !== undefined) {
    warnings.push('GET requests cannot carry a body in a browser, so the body was not sent.')
    outgoingBody = undefined
  }

  return {
    url,
    method: draft.method,
    headers: merged.headers,
    body: outgoingBody,
    warnings,
    missingVariables: [...missing],
    unsupportedHeaders: unsupportedHeaderNames(merged.headers),
  }
}

export interface RequestPreview {
  url: string
  error: string | null
  warnings: string[]
  missing: string[]
  blockedHeaders: string[]
}

/** Safe preview for the editor: never throws, so it can run on every keystroke. */
export function previewRequest(
  draft: RequestDraft,
  variables: Record<string, string>,
): RequestPreview {
  try {
    const built = buildHttpRequest(draft, variables)
    return {
      url: built.url,
      error: null,
      warnings: built.warnings,
      missing: built.missingVariables,
      blockedHeaders: built.unsupportedHeaders,
    }
  } catch (error) {
    return {
      url: '',
      error: error instanceof Error ? error.message : 'The request is not valid yet.',
      warnings: [],
      missing: [],
      blockedHeaders: [],
    }
  }
}

export function hasRequestBody(draft: RequestDraft): boolean {
  if (draft.method === 'GET') return false
  if (draft.body.mode === 'json') return draft.body.json.trim().length > 0
  if (draft.body.mode === 'text') return draft.body.text.trim().length > 0
  if (draft.body.mode === 'form-data') {
    return draft.body.formData.some((pair) => pair.enabled && pair.key.trim() !== '')
  }
  return false
}
