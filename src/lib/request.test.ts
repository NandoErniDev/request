import { describe, expect, it } from 'vitest'
import type { Pair, RequestDraft } from '../types'
import { buildHttpRequest, hasRequestBody, previewRequest } from './request'
import { RequestBuildError } from './url'

const pair = (key: string, value = '', enabled = true): Pair => ({
  id: `p-${key}-${value}-${Math.random()}`,
  key,
  value,
  enabled,
})

function draft(patch: Partial<RequestDraft> = {}): RequestDraft {
  return {
    id: 'draft',
    name: 'Test request',
    method: 'GET',
    url: 'https://api.example.com/users',
    params: [],
    headers: [],
    body: { mode: 'none', json: '', text: '', formData: [] },
    extracts: [],
    ...patch,
  }
}

describe('buildHttpRequest — URL construction', () => {
  it('adds https when the scheme is missing', () => {
    expect(buildHttpRequest(draft({ url: 'api.example.com/users' }), {}).url).toBe('https://api.example.com/users')
  })

  it('uses http for loopback hosts', () => {
    expect(buildHttpRequest(draft({ url: 'localhost:8080/health' }), {}).url).toBe('http://localhost:8080/health')
  })

  it('encodes enabled query parameters and skips disabled or empty rows', () => {
    const built = buildHttpRequest(
      draft({
        params: [pair('page', '2'), pair('q', 'hello world'), pair('off', 'x', false), pair('', 'ignored')],
      }),
      {},
    )
    expect(built.url).toBe('https://api.example.com/users?page=2&q=hello%20world')
  })

  it('keeps a query string that is typed directly into the URL', () => {
    expect(buildHttpRequest(draft({ url: 'https://api.example.com/users?page=3' }), {}).url).toBe(
      'https://api.example.com/users?page=3',
    )
  })

  it('resolves variables and reports the ones that are missing', () => {
    const built = buildHttpRequest(draft({ url: '{{base}}/users/{{id}}/{{unknown}}' }), {
      base: 'https://api.example.com',
      id: '7',
    })
    expect(built.url).toContain('https://api.example.com/users/7/')
    expect(decodeURIComponent(built.url)).toContain('{{unknown}}')
    expect(built.missingVariables).toEqual(['unknown'])
  })

  it('rejects an empty URL', () => {
    expect(() => buildHttpRequest(draft({ url: '   ' }), {})).toThrow(RequestBuildError)
    expect(() => buildHttpRequest(draft({ url: '   ' }), {})).toThrow(/Enter a URL/)
  })

  it('rejects non-http protocols', () => {
    expect(() => buildHttpRequest(draft({ url: 'ftp://example.com/file' }), {})).toThrow(/Only http/)
  })
})

describe('buildHttpRequest — headers', () => {
  it('drops disabled headers and lets the last duplicate win', () => {
    const built = buildHttpRequest(
      draft({ headers: [pair('Accept', 'application/json'), pair('accept', 'text/plain'), pair('X-Off', '1', false)] }),
      {},
    )
    expect(built.headers).toEqual({ accept: 'text/plain' })
  })

  it('flags headers the browser will not send', () => {
    const built = buildHttpRequest(draft({ headers: [pair('Host', 'example.com'), pair('X-Trace', 'abc')] }), {})
    expect(built.unsupportedHeaders).toEqual(['Host'])
    expect(built.headers['X-Trace']).toBe('abc')
  })

  it('interpolates header values', () => {
    const built = buildHttpRequest(draft({ headers: [pair('Authorization', 'Bearer {{token}}')] }), { token: 'abc123' })
    expect(built.headers.Authorization).toBe('Bearer abc123')
  })
})

describe('buildHttpRequest — bodies', () => {
  it('sends a JSON body with a JSON content type', () => {
    const built = buildHttpRequest(
      draft({ method: 'POST', body: { mode: 'json', json: '{"name":"value"}', text: '', formData: [] } }),
      {},
    )
    expect(built.body).toBe('{"name":"value"}')
    expect(built.headers['Content-Type']).toBe('application/json')
  })

  it('keeps a Content-Type the user set', () => {
    const built = buildHttpRequest(
      draft({
        method: 'PATCH',
        headers: [pair('Content-Type', 'application/vnd.api+json')],
        body: { mode: 'json', json: '{"a":1}', text: '', formData: [] },
      }),
      {},
    )
    expect(built.headers['Content-Type']).toBe('application/vnd.api+json')
  })

  it('sends text with a plain text content type', () => {
    const built = buildHttpRequest(
      draft({ method: 'PUT', body: { mode: 'text', json: '', text: 'hello', formData: [] } }),
      {},
    )
    expect(built.body).toBe('hello')
    expect(built.headers['Content-Type']).toBe('text/plain;charset=UTF-8')
  })

  it('builds form-data and removes a manual multipart Content-Type', () => {
    const built = buildHttpRequest(
      draft({
        method: 'POST',
        headers: [pair('Content-Type', 'multipart/form-data')],
        body: { mode: 'form-data', json: '', text: '', formData: [pair('title', 'Hello'), pair('skip', 'x', false)] },
      }),
      {},
    )
    expect(built.body).toBeInstanceOf(FormData)
    expect(Object.keys(built.headers)).not.toContain('Content-Type')
    expect(built.warnings.some((warning) => warning.includes('multipart boundary'))).toBe(true)
    expect((built.body as FormData).get('title')).toBe('Hello')
    expect((built.body as FormData).get('skip')).toBeNull()
  })

  it('sends no body for GET and explains why', () => {
    const built = buildHttpRequest(
      draft({ method: 'GET', body: { mode: 'text', json: '', text: 'ignored', formData: [] } }),
      {},
    )
    expect(built.body).toBeUndefined()
    expect(built.warnings.some((warning) => warning.includes('GET requests cannot'))).toBe(true)
  })

  it('omits an empty JSON body entirely', () => {
    const built = buildHttpRequest(
      draft({ method: 'POST', body: { mode: 'json', json: '  ', text: '', formData: [] } }),
      {},
    )
    expect(built.body).toBeUndefined()
    expect(built.headers['Content-Type']).toBeUndefined()
  })

  it('warns but still sends invalid JSON exactly as typed', () => {
    const built = buildHttpRequest(
      draft({ method: 'POST', body: { mode: 'json', json: '{oops', text: '', formData: [] } }),
      {},
    )
    expect(built.body).toBe('{oops')
    expect(built.warnings.some((warning) => warning.includes('not valid JSON'))).toBe(true)
  })
})

describe('previewRequest and hasRequestBody', () => {
  it('never throws and reports the build error', () => {
    const preview = previewRequest(draft({ url: '' }), {})
    expect(preview.url).toBe('')
    expect(preview.error).toMatch(/Enter a URL/)
  })

  it('previews a resolved URL without errors', () => {
    const preview = previewRequest(draft({ params: [pair('page', '2')] }), {})
    expect(preview.error).toBeNull()
    expect(preview.url).toBe('https://api.example.com/users?page=2')
  })

  it('knows when a request carries a body', () => {
    expect(hasRequestBody(draft())).toBe(false)
    expect(
      hasRequestBody(draft({ method: 'POST', body: { mode: 'json', json: '{}', text: '', formData: [] } })),
    ).toBe(true)
    expect(
      hasRequestBody(
        draft({ method: 'POST', body: { mode: 'form-data', json: '', text: '', formData: [pair('a', '1')] } }),
      ),
    ).toBe(true)
  })
})
