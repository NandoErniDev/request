import type {
  Collection,
  Environment,
  Folder,
  HttpMethod,
  Pair,
  RequestBody,
  SavedRequest,
} from '../types'
import { HTTP_METHODS } from '../types'
import { createId } from './ids'
import { emptyBody, emptyPair, normalizePair, normalizePairs } from './storage'
import { paramsFromUrl, splitUrl } from './url'

export const EXPORT_FORMAT = 'request.naerdev.ch/collections'

export interface ExportedPair {
  key: string
  value: string
  enabled: boolean
}

export interface ExportedRequest {
  name: string
  method: HttpMethod
  url: string
  params: ExportedPair[]
  headers: ExportedPair[]
  body: { mode: RequestBody['mode']; json: string; text: string; formData: ExportedPair[] }
  extracts: Array<{ name: string; path: string }>
  folder: string | null
}

export interface ExportedCollection {
  name: string
  folders: string[]
  requests: ExportedRequest[]
}

export interface ExportBundle {
  format: string
  version: number
  exportedAt: string
  app: string
  collections: ExportedCollection[]
  environments: Array<{ name: string; variables: Array<{ key: string; value: string; secret: boolean }> }>
}

export class ImportError extends Error {}

export interface ImportResult {
  collections: Collection[]
  requests: SavedRequest[]
  environments: Environment[]
  source: string
  skipped: number
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null
}

function asText(value: unknown, fallback = ''): string {
  if (typeof value === 'string') return value
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  return fallback
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : []
}

function pairsForExport(pairs: Pair[]): ExportedPair[] {
  return pairs
    .filter((pair) => pair.key.trim() !== '')
    .map((pair) => ({ key: pair.key, value: pair.value, enabled: pair.enabled }))
}

function pairsFromImport(raw: unknown): Pair[] {
  const pairs = asArray(raw)
    .map((entry) => asRecord(entry))
    .filter((entry): entry is Record<string, unknown> => entry !== null)
    .map((entry) => normalizePair(entry))
    .filter((pair) => pair.key.trim() !== '' || pair.value.trim() !== '')
  return pairs.length > 0 ? pairs : [emptyPair()]
}

function bodyFromImport(raw: unknown): RequestBody {
  const source = asRecord(raw)
  if (!source) return emptyBody()
  const mode = asText(source.mode)
  if (mode !== 'json' && mode !== 'text' && mode !== 'form-data') return emptyBody()
  return {
    mode,
    json: asText(source.json),
    text: asText(source.text),
    formData: pairsFromImport(source.formData),
  }
}

function localRequest(
  raw: unknown,
  collection: Collection,
): SavedRequest | null {
  const source = asRecord(raw)
  if (!source) return null
  const folderName = asText(source.folder)
  const folder = collection.folders.find((entry) => entry.name === folderName)
  const method = asText(source.method, 'GET').toUpperCase() as HttpMethod
  const extracts = asArray(source.extracts)
    .map((entry) => asRecord(entry))
    .filter((entry): entry is Record<string, unknown> => entry !== null)
    .map((entry) => ({
      id: createId('x'),
      name: asText(entry.name),
      path: asText(entry.path),
    }))
    .filter((entry) => entry.name.trim() !== '')

  return {
    id: createId('req'),
    name: asText(source.name, 'Imported request').trim() || 'Imported request',
    method: HTTP_METHODS.includes(method) ? method : 'GET',
    url: asText(source.url),
    params: pairsFromImport(source.params),
    headers: pairsFromImport(source.headers),
    body: bodyFromImport(source.body),
    extracts,
    collectionId: collection.id,
    folderId: folder?.id ?? null,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  }
}

function importNative(source: Record<string, unknown>): ImportResult {
  const collections: Collection[] = []
  const requests: SavedRequest[] = []
  let skipped = 0

  for (const rawCollection of asArray(source.collections)) {
    const record = asRecord(rawCollection)
    if (!record) {
      skipped += 1
      continue
    }
    const collection: Collection = {
      id: createId('col'),
      name: asText(record.name, 'Imported collection').trim() || 'Imported collection',
      folders: [],
      createdAt: Date.now(),
    }
    for (const rawFolder of asArray(record.folders)) {
      const name = typeof rawFolder === 'string' ? rawFolder : asText(asRecord(rawFolder)?.name)
      if (name.trim() && !collection.folders.some((folder) => folder.name === name)) {
        collection.folders.push({ id: createId('fld'), name })
      }
    }
    for (const rawRequest of asArray(record.requests)) {
      const request = localRequest(rawRequest, collection)
      if (request) requests.push(request)
      else skipped += 1
    }
    collections.push(collection)
  }

  const environments: Environment[] = asArray(source.environments)
    .map((entry) => asRecord(entry))
    .filter((entry): entry is Record<string, unknown> => entry !== null)
    .map((entry) => ({
      id: createId('env'),
      name: asText(entry.name, 'Imported environment').trim() || 'Imported environment',
      variables: asArray(entry.variables)
        .map((variable) => asRecord(variable))
        .filter((variable): variable is Record<string, unknown> => variable !== null)
        .map((variable) => ({
          id: createId('v'),
          key: asText(variable.key),
          value: asText(variable.value),
          secret: variable.secret === true,
        })),
    }))

  return {
    collections,
    requests,
    environments,
    source: 'REQUEST collection export',
    skipped,
  }
}

function postmanPair(raw: unknown): Pair {
  const source = asRecord(raw) ?? {}
  return {
    id: createId('p'),
    key: asText(source.key),
    value: asText(source.value),
    enabled: source.disabled !== true,
  }
}

function postmanUrl(value: unknown): { url: string; params: Pair[] } {
  if (typeof value === 'string') {
    const params = paramsFromUrl(value)
    return { url: splitUrl(value).base, params }
  }
  const source = asRecord(value)
  if (!source) return { url: '', params: [] }
  const query = asArray(source.query)
    .map(postmanPair)
    .filter((pair) => pair.key.trim() !== '')
  const raw = asText(source.raw)
  if (raw) {
    return { url: splitUrl(raw).base, params: query.length > 0 ? query : paramsFromUrl(raw) }
  }
  const protocol = asText(source.protocol, 'https')
  const host = asArray(source.host)
    .map((part) => asText(part))
    .join('.')
  const path = asArray(source.path)
    .map((part) => asText(part))
    .join('/')
  return {
    url: host ? `${protocol}://${host}${path ? `/${path}` : ''}` : '',
    params: query,
  }
}

function postmanBody(raw: unknown, headers: Pair[]): RequestBody {
  const source = asRecord(raw)
  if (!source) return emptyBody()
  const mode = asText(source.mode)

  if (mode === 'raw') {
    const text = asText(source.raw)
    const language = asText(asRecord(asRecord(source.options)?.raw)?.language)
    const contentType = headers.find((pair) => pair.key.toLowerCase() === 'content-type')?.value ?? ''
    const trimmed = text.trim()
    const isJson =
      language === 'json' ||
      contentType.includes('json') ||
      trimmed.startsWith('{') ||
      trimmed.startsWith('[')
    return {
      mode: isJson ? 'json' : 'text',
      json: isJson ? text : '',
      text: isJson ? '' : text,
      formData: [emptyPair()],
    }
  }

  if (mode === 'urlencoded') {
    const fields = asArray(source.urlencoded).map(postmanPair)
    const encoded = fields
      .filter((field) => field.enabled && field.key.trim() !== '')
      .map((field) => `${encodeURIComponent(field.key)}=${encodeURIComponent(field.value)}`)
      .join('&')
    if (!headers.some((pair) => pair.key.toLowerCase() === 'content-type')) {
      headers.push({
        id: createId('p'),
        key: 'Content-Type',
        value: 'application/x-www-form-urlencoded',
        enabled: true,
      })
    }
    return { mode: 'text', json: '', text: encoded, formData: [emptyPair()] }
  }

  if (mode === 'formdata') {
    const fields = asArray(source.formdata).map(postmanPair)
    return {
      mode: 'form-data',
      json: '',
      text: '',
      formData: fields.length > 0 ? fields : [emptyPair()],
    }
  }

  return emptyBody()
}

function postmanRequest(
  item: Record<string, unknown>,
  request: unknown,
  collection: Collection,
  folderId: string | null,
): SavedRequest | null {
  const source = typeof request === 'string' ? { url: request } : asRecord(request)
  if (!source) return null
  const method = asText(source.method, 'GET').toUpperCase() as HttpMethod
  const { url, params } = postmanUrl(source.url)
  const headers = asArray(source.header).map(postmanPair)
  const folder = collection.folders.find((entry) => entry.id === folderId)

  return {
    id: createId('req'),
    name: asText(item.name, 'Imported request').trim() || 'Imported request',
    method: HTTP_METHODS.includes(method) ? method : 'GET',
    url,
    params: params.length > 0 ? params : [emptyPair()],
    headers: headers.length > 0 ? headers : [emptyPair()],
    body: postmanBody(source.body, headers),
    extracts: [],
    collectionId: collection.id,
    folderId: folder?.id ?? null,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  }
}

function importPostman(source: Record<string, unknown>): ImportResult {
  const info = asRecord(source.info) ?? {}
  const collection: Collection = {
    id: createId('col'),
    name: asText(info.name, 'Imported collection').trim() || 'Imported collection',
    folders: [],
    createdAt: Date.now(),
  }
  const requests: SavedRequest[] = []
  let skipped = 0

  const walk = (items: unknown[], parentFolder: string | null, prefix: string) => {
    for (const rawItem of items) {
      const item = asRecord(rawItem)
      if (!item) {
        skipped += 1
        continue
      }
      if (Array.isArray(item.item)) {
        const name = asText(item.name, 'Folder').trim() || 'Folder'
        const folderName = prefix ? `${prefix} / ${name}` : name
        let folder: Folder | undefined = collection.folders.find((entry) => entry.name === folderName)
        if (!folder) {
          folder = { id: createId('fld'), name: folderName }
          collection.folders.push(folder)
        }
        walk(item.item, folder.id, folderName)
        continue
      }
      if (item.request === undefined) {
        skipped += 1
        continue
      }
      const request = postmanRequest(item, item.request, collection, parentFolder)
      if (request) requests.push(request)
      else skipped += 1
    }
  }

  walk(asArray(source.item), null, '')

  return {
    collections: [collection],
    requests,
    environments: [],
    source: 'Postman collection v2',
    skipped,
  }
}

export function buildExport(
  collections: Collection[],
  requests: SavedRequest[],
  environments: Environment[] = [],
): ExportBundle {
  return {
    format: EXPORT_FORMAT,
    version: 1,
    exportedAt: new Date().toISOString(),
    app: 'REQUEST — request.naerdev.ch',
    collections: collections.map((collection) => ({
      name: collection.name,
      folders: collection.folders.map((folder) => folder.name),
      requests: requests
        .filter((request) => request.collectionId === collection.id)
        .map((request) => ({
          name: request.name,
          method: request.method,
          url: request.url,
          params: pairsForExport(request.params),
          headers: pairsForExport(request.headers),
          body: {
            mode: request.body.mode,
            json: request.body.json,
            text: request.body.text,
            formData: pairsForExport(request.body.formData),
          },
          extracts: request.extracts.map((rule) => ({ name: rule.name, path: rule.path })),
          folder: collection.folders.find((folder) => folder.id === request.folderId)?.name ?? null,
        })),
    })),
    environments: environments.map((environment) => ({
      name: environment.name,
      variables: environment.variables.map((variable) => ({
        key: variable.key,
        value: variable.secret ? '' : variable.value,
        secret: variable.secret,
      })),
    })),
  }
}

export function exportToJson(bundle: ExportBundle): string {
  return JSON.stringify(bundle, null, 2)
}

export function importFromText(text: string): ImportResult {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    throw new ImportError('That file is not valid JSON.')
  }
  const source = asRecord(parsed)
  if (!source) {
    throw new ImportError('The file does not contain a collection object.')
  }
  if (source.format === EXPORT_FORMAT || Array.isArray(source.collections)) {
    return importNative(source)
  }
  if (Array.isArray(source.item)) {
    return importPostman(source)
  }
  throw new ImportError(
    'Unrecognised file. Import a REQUEST export or a Postman v2 collection in JSON format.',
  )
}

export function draftFromSaved(request: SavedRequest) {
  return {
    id: createId('tab'),
    name: request.name,
    method: request.method,
    url: request.url,
    params: normalizePairs(request.params),
    headers: normalizePairs(request.headers),
    body: bodyFromImport(request.body),
    extracts: request.extracts.map((rule) => ({ ...rule, id: createId('x') })),
  }
}
