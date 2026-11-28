import type { Environment } from '../types'

export interface Interpolation {
  text: string
  missing: string[]
}

const PLACEHOLDER = /\{\{\s*([^{}\s]+)\s*\}\}/g

export function interpolate(template: string, variables: Record<string, string>): Interpolation {
  const missing = new Set<string>()
  const text = template.replace(PLACEHOLDER, (match, name: string) => {
    if (Object.prototype.hasOwnProperty.call(variables, name)) return variables[name] ?? ''
    missing.add(name)
    return match
  })
  return { text, missing: [...missing] }
}

export function collectPlaceholders(...templates: string[]): string[] {
  const found = new Set<string>()
  for (const template of templates) {
    const result = interpolate(template, {})
    for (const name of result.missing) found.add(name)
  }
  return [...found]
}

export function buildVariableMap(
  ...sources: Array<Record<string, string> | undefined>
): Record<string, string> {
  const map: Record<string, string> = {}
  for (const source of sources) {
    if (!source) continue
    for (const [key, value] of Object.entries(source)) map[key] = value
  }
  return map
}

export function environmentValues(environment: Environment | undefined): Record<string, string> {
  if (!environment) return {}
  const map: Record<string, string> = {}
  for (const variable of environment.variables) {
    const key = variable.key.trim()
    if (key) map[key] = variable.value
  }
  return map
}

function tokenizePath(path: string): Array<string | number> {
  const tokens: Array<string | number> = []
  const pattern = /\[(\d+)\]|\["([^"]*)"\]|\['([^']*)'\]|([^.[\]]+)/g
  let match: RegExpExecArray | null
  while ((match = pattern.exec(path)) !== null) {
    if (match[1] !== undefined) tokens.push(Number(match[1]))
    else if (match[2] !== undefined) tokens.push(match[2])
    else if (match[3] !== undefined) tokens.push(match[3])
    else if (match[4]) tokens.push(match[4])
  }
  return tokens
}

/** Reads a value from parsed JSON with a dot/bracket path: data.items[0].id */
export function resolvePath(value: unknown, path: string): unknown {
  const cleaned = path.trim().replace(/^\$\.?/, '')
  if (!cleaned) return value
  let cursor: unknown = value
  for (const token of tokenizePath(cleaned)) {
    if (cursor === null || cursor === undefined) return undefined
    if (typeof token === 'number') {
      if (!Array.isArray(cursor)) return undefined
      cursor = cursor[token]
      continue
    }
    if (typeof cursor !== 'object') return undefined
    cursor = (cursor as Record<string, unknown>)[token]
  }
  return cursor
}

export function stringifyExtract(value: unknown): string {
  if (value === undefined || value === null) return ''
  if (typeof value === 'string') return value
  if (typeof value === 'number' || typeof value === 'boolean') return String(value)
  return JSON.stringify(value)
}

function randomUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const random = Math.floor(Math.random() * 16)
    const digit = char === 'x' ? random : (random & 0x3) | 0x8
    return digit.toString(16)
  })
}

export function builtinVariables(now: Date = new Date()): Record<string, string> {
  return {
    $timestamp: String(Math.floor(now.getTime() / 1000)),
    $isoTimestamp: now.toISOString(),
    $uuid: randomUuid(),
    $randomInt: String(Math.floor(Math.random() * 1000)),
  }
}
