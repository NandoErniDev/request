import { describe, expect, it } from 'vitest'
import {
  decodeText,
  formatBytes,
  formatDuration,
  headerPairs,
  isBinaryContentType,
  looksLikeJson,
  parseContentType,
  parseResponse,
  statusTone,
  tryPrettyJson,
} from './response'

const encode = (text: string): ArrayBuffer => new TextEncoder().encode(text).buffer as ArrayBuffer

describe('content type parsing', () => {
  it('splits the type and charset', () => {
    expect(parseContentType('application/json; charset=UTF-8')).toEqual({ type: 'application/json', charset: 'utf-8' })
    expect(parseContentType(null)).toEqual({ type: null, charset: null })
  })

  it('recognises binary media types', () => {
    expect(isBinaryContentType('image/png')).toBe(true)
    expect(isBinaryContentType('application/pdf')).toBe(true)
    expect(isBinaryContentType('application/json')).toBe(false)
    expect(isBinaryContentType(null)).toBe(false)
  })
})

describe('decoding', () => {
  it('decodes utf-8 text', () => {
    expect(decodeText(encode('héllo {}'), 'utf-8')).toBe('héllo {}')
  })

  it('falls back to utf-8 for an unknown charset', () => {
    expect(decodeText(encode('ok'), 'not-a-charset')).toBe('ok')
  })

  it('honours a declared 8-bit charset', () => {
    expect(decodeText(new Uint8Array([0x63, 0x61, 0x66, 0xe9]).buffer as ArrayBuffer, 'iso-8859-1')).toBe('café')
  })
})

describe('JSON detection and pretty printing', () => {
  it('pretty prints valid JSON', () => {
    expect(tryPrettyJson('{"b":2,"a":1}').pretty).toBe('{\n  "b": 2,\n  "a": 1\n}')
  })

  it('returns the parser message for invalid JSON', () => {
    expect(tryPrettyJson('{oops').pretty).toBeNull()
    expect(tryPrettyJson('{oops').error).toBeTruthy()
  })

  it('detects JSON from the content type or the body', () => {
    expect(looksLikeJson('{"a":1}', null)).toBe(true)
    expect(looksLikeJson('plain', 'application/problem+json')).toBe(true)
    expect(looksLikeJson('plain', 'text/plain')).toBe(false)
  })
})

describe('parseResponse', () => {
  it('pretty prints a JSON response and keeps the raw body', () => {
    const parsed = parseResponse({
      status: 201,
      statusText: '',
      ok: true,
      headers: new Headers({ 'content-type': 'application/json; charset=utf-8' }),
      buffer: encode('{"id":1}'),
      durationMs: 42,
      finalUrl: 'https://api.example.com/users',
      redirected: false,
    })
    expect(parsed.status).toBe(201)
    expect(parsed.statusText).toBe('Created')
    expect(parsed.isJson).toBe(true)
    expect(parsed.prettyText).toBe('{\n  "id": 1\n}')
    expect(parsed.rawText).toBe('{"id":1}')
    expect(parsed.contentType).toBe('application/json')
    expect(parsed.charset).toBe('utf-8')
    expect(parsed.sizeBytes).toBe(8)
    expect(parsed.durationMs).toBe(42)
  })

  it('keeps plain text unformatted', () => {
    const parsed = parseResponse({
      status: 200,
      statusText: 'OK',
      ok: true,
      headers: new Headers({ 'content-type': 'text/plain' }),
      buffer: encode('hello'),
      durationMs: 3,
      finalUrl: 'https://api.example.com/health',
      redirected: false,
    })
    expect(parsed.isJson).toBe(false)
    expect(parsed.prettyText).toBe('hello')
    expect(parsed.rawText).toBe('hello')
  })

  it('does not decode a binary body as text', () => {
    const parsed = parseResponse({
      status: 200,
      statusText: 'OK',
      ok: true,
      headers: new Headers({ 'content-type': 'image/png' }),
      buffer: new Uint8Array([0x89, 0x50, 0x4e, 0x47]).buffer as ArrayBuffer,
      durationMs: 8,
      finalUrl: 'https://api.example.com/logo.png',
      redirected: false,
    })
    expect(parsed.binary).toBe(true)
    expect(parsed.rawText).toBe('')
    expect(parsed.isJson).toBe(false)
    expect(parsed.sizeBytes).toBe(4)
  })

  it('reports a redirect target', () => {
    const parsed = parseResponse({
      status: 200,
      statusText: 'OK',
      ok: true,
      headers: new Headers(),
      buffer: encode('moved'),
      durationMs: 11,
      finalUrl: 'https://api.example.com/v2/users',
      redirected: true,
    })
    expect(parsed.redirected).toBe(true)
    expect(parsed.finalUrl).toBe('https://api.example.com/v2/users')
  })

  it('sorts headers by name', () => {
    const pairs = headerPairs(new Headers({ 'x-b': '2', 'x-a': '1' }))
    expect(pairs).toEqual([
      { key: 'x-a', value: '1' },
      { key: 'x-b', value: '2' },
    ])
  })
})

describe('formatting helpers', () => {
  it('formats byte sizes', () => {
    expect(formatBytes(0)).toBe('0 B')
    expect(formatBytes(512)).toBe('512 B')
    expect(formatBytes(2048)).toBe('2.0 kB')
    expect(formatBytes(1.5 * 1024 * 1024)).toBe('1.50 MB')
    expect(formatBytes(-1)).toBe('—')
  })

  it('formats durations', () => {
    expect(formatDuration(0)).toBe('0 ms')
    expect(formatDuration(250.4)).toBe('250 ms')
    expect(formatDuration(1500)).toBe('1.50 s')
  })

  it('maps status codes to a tone', () => {
    expect(statusTone(204)).toBe('success')
    expect(statusTone(304)).toBe('redirect')
    expect(statusTone(404)).toBe('client')
    expect(statusTone(503)).toBe('server')
    expect(statusTone(0)).toBe('neutral')
  })
})
