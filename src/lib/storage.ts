import type {
  BodyMode,
  Collection,
  Environment,
  Folder,
  HeaderPreset,
  HistoryEntry,
  HttpMethod,
  Pair,
  RequestBody,
  SavedRequest,
  Settings,
  Theme,
  Workspace,
} from '../types'
import { HTTP_METHODS } from '../types'
import { createId } from './ids'

export const WORKSPACE_KEY = 'request.workspace.v1'
export const SECRETS_KEY = 'request.secrets.v1'
export const THEME_KEY = 'request-theme'
export const WORKSPACE_VERSION = 1
export const HISTORY_LIMIT = 100

export function emptyPair(): Pair {
  return { id: createId('p'), key: '', value: '', enabled: true }
}

export function emptyBody(): RequestBody {
  return { mode: 'none', json: '', text: '', formData: [emptyPair()] }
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

function asBool(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : []
}

function asTime(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

function normalizeMethod(value: unknown): HttpMethod {
  return HTTP_METHODS.includes(value as HttpMethod) ? (value as HttpMethod) : 'GET'
}

export function normalizePair(raw: unknown): Pair {
  const source = asRecord(raw) ?? {}
  return {
    id: asText(source.id) || createId('p'),
    key: asText(source.key),
    value: asText(source.value),
    enabled: asBool(source.enabled, true),
  }
}

/** Always returns at least one row so the key/value editors have something to type into. */
export function normalizePairs(raw: unknown): Pair[] {
  const items = asArray(raw).map(normalizePair)
  return items.length > 0 ? items : [emptyPair()]
}

function normalizeBody(raw: unknown): RequestBody {
  const source = asRecord(raw) ?? {}
  const mode = asText(source.mode)
  const valid: BodyMode = mode === 'json' || mode === 'text' || mode === 'form-data' ? mode : 'none'
  return {
    mode: valid,
    json: asText(source.json),
    text: asText(source.text),
    formData: normalizePairs(source.formData),
  }
}

function normalizeCollection(raw: unknown): Collection {
  const source = asRecord(raw) ?? {}
  const folders: Folder[] = []
  for (const folder of asArray(source.folders)) {
    const record = asRecord(folder)
    const name = asText(record?.name).trim()
    if (!name) continue
    folders.push({ id: asText(record?.id) || createId('fld'), name })
  }
  return {
    id: asText(source.id) || createId('col'),
    name: asText(source.name, 'Collection').trim() || 'Collection',
    folders,
    createdAt: asTime(source.createdAt, Date.now()),
  }
}

function normalizeRequest(
  raw: unknown,
  collectionId: string,
  folderIds: Set<string>,
): SavedRequest | null {
  const source = asRecord(raw)
  if (!source) return null
  const folderId = asText(source.folderId)
  const extracts = asArray(source.extracts)
    .map((entry) => asRecord(entry))
    .filter((entry): entry is Record<string, unknown> => entry !== null)
    .map((entry) => ({
      id: asText(entry.id) || createId('x'),
      name: asText(entry.name),
      path: asText(entry.path),
    }))
    .filter((entry) => entry.name.trim() !== '')

  return {
    id: asText(source.id) || createId('req'),
    name: asText(source.name, 'Untitled request').trim() || 'Untitled request',
    method: normalizeMethod(source.method),
    url: asText(source.url),
    params: normalizePairs(source.params),
    headers: normalizePairs(source.headers),
    body: normalizeBody(source.body),
    extracts,
    collectionId,
    folderId: folderId && folderIds.has(folderId) ? folderId : null,
    createdAt: asTime(source.createdAt, Date.now()),
    updatedAt: asTime(source.updatedAt, Date.now()),
  }
}

function normalizeEnvironment(raw: unknown): Environment {
  const source = asRecord(raw) ?? {}
  return {
    id: asText(source.id) || createId('env'),
    name: asText(source.name, 'Environment').trim() || 'Environment',
    variables: asArray(source.variables)
      .map((entry) => asRecord(entry))
      .filter((entry): entry is Record<string, unknown> => entry !== null)
      .map((entry) => ({
        id: asText(entry.id) || createId('v'),
        key: asText(entry.key),
        value: asText(entry.value),
        secret: asBool(entry.secret, false),
      })),
  }
}

function normalizePreset(raw: unknown): HeaderPreset {
  const source = asRecord(raw) ?? {}
  return {
    id: asText(source.id) || createId('preset'),
    name: asText(source.name, 'Header set').trim() || 'Header set',
    headers: normalizePairs(source.headers),
  }
}

function normalizeHistory(raw: unknown): HistoryEntry | null {
  const source = asRecord(raw)
  if (!source) return null
  const status = typeof source.status === 'number' ? source.status : null
  return {
    id: asText(source.id) || createId('h'),
    method: normalizeMethod(source.method),
    url: asText(source.url),
    status,
    ok: asBool(source.ok, status !== null && status >= 200 && status < 300),
    durationMs: asTime(source.durationMs, 0),
    sizeBytes: asTime(source.sizeBytes, 0),
    at: asTime(source.at, Date.now()),
    error: asText(source.error) || undefined,
  }
}

function normalizeSettings(raw: unknown): Settings {
  const source = asRecord(raw) ?? {}
  return {
    pretty: asBool(source.pretty, true),
    wrap: asBool(source.wrap, false),
  }
}

export function normalizeWorkspace(raw: unknown): Workspace {
  const source = asRecord(raw)
  if (!source) return defaultWorkspace()

  const collections = asArray(source.collections)
    .map(normalizeCollection)
    .filter((collection, index, all) => all.findIndex((item) => item.id === collection.id) === index)

  const requests: SavedRequest[] = []
  if (collections.length > 0) {
    for (const entry of asArray(source.requests)) {
      const record = asRecord(entry)
      if (!record) continue
      const preferred = asText(record.collectionId)
      const collection = collections.find((item) => item.id === preferred) ?? collections[0]
      if (!collection) continue
      const folderIds = new Set(collection.folders.map((folder) => folder.id))
      const request = normalizeRequest(record, collection.id, folderIds)
      if (request) requests.push(request)
    }
  }

  const environments = asArray(source.environments).map(normalizeEnvironment)
  const activeId = asText(source.activeEnvironmentId)

  return {
    version: WORKSPACE_VERSION,
    collections,
    requests,
    environments,
    activeEnvironmentId: environments.some((environment) => environment.id === activeId)
      ? activeId
      : (environments[0]?.id ?? null),
    headerPresets: asArray(source.headerPresets).map(normalizePreset),
    history: asArray(source.history)
      .map(normalizeHistory)
      .filter((entry): entry is HistoryEntry => entry !== null)
      .slice(0, HISTORY_LIMIT),
    settings: normalizeSettings(source.settings),
  }
}

/** Secret values never go into localStorage or exports; they live in session storage only. */
export function splitSecrets(workspace: Workspace): {
  workspace: Workspace
  secrets: Record<string, string>
} {
  const secrets: Record<string, string> = {}
  const environments = workspace.environments.map((environment) => ({
    ...environment,
    variables: environment.variables.map((variable) => {
      if (!variable.secret) return variable
      if (variable.value) secrets[`${environment.id}:${variable.id}`] = variable.value
      return { ...variable, value: '' }
    }),
  }))
  return { workspace: { ...workspace, environments }, secrets }
}

export function mergeSecrets(workspace: Workspace, secrets: Record<string, string>): Workspace {
  if (Object.keys(secrets).length === 0) return workspace
  return {
    ...workspace,
    environments: workspace.environments.map((environment) => ({
      ...environment,
      variables: environment.variables.map((variable) => {
        const stored = secrets[`${environment.id}:${variable.id}`]
        return variable.secret && stored !== undefined ? { ...variable, value: stored } : variable
      }),
    })),
  }
}

export function loadSecrets(): Record<string, string> {
  if (typeof window === 'undefined') return {}
  try {
    const raw = window.sessionStorage.getItem(SECRETS_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as unknown
    const record = asRecord(parsed)
    if (!record) return {}
    const secrets: Record<string, string> = {}
    for (const [key, value] of Object.entries(record)) {
      if (typeof value === 'string') secrets[key] = value
    }
    return secrets
  } catch {
    return {}
  }
}

export function loadWorkspace(): Workspace {
  if (typeof window === 'undefined') return defaultWorkspace()
  try {
    const stored = window.localStorage.getItem(WORKSPACE_KEY)
    if (!stored) return defaultWorkspace()
    return mergeSecrets(normalizeWorkspace(JSON.parse(stored)), loadSecrets())
  } catch {
    return defaultWorkspace()
  }
}

export function saveWorkspace(workspace: Workspace): { ok: boolean; error?: string } {
  if (typeof window === 'undefined') return { ok: true }
  const { workspace: safe, secrets } = splitSecrets(workspace)
  try {
    window.localStorage.setItem(WORKSPACE_KEY, JSON.stringify(safe))
    if (Object.keys(secrets).length > 0) {
      window.sessionStorage.setItem(SECRETS_KEY, JSON.stringify(secrets))
    } else {
      window.sessionStorage.removeItem(SECRETS_KEY)
    }
    return { ok: true }
  } catch (error) {
    const name = error instanceof Error ? error.name : ''
    return {
      ok: false,
      error:
        name === 'QuotaExceededError' || name === 'NS_ERROR_DOM_QUOTA_REACHED'
          ? 'Browser storage is full. Remove some history or collections and try again.'
          : 'Could not save to browser storage. Your changes are only in this tab.',
    }
  }
}

export function loadTheme(): Theme {
  if (typeof window === 'undefined') return 'dark'
  try {
    const stored = window.localStorage.getItem(THEME_KEY)
    if (stored === 'light' || stored === 'dark') return stored
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  } catch {
    return 'dark'
  }
}

export function saveTheme(theme: Theme): void {
  try {
    window.localStorage.setItem(THEME_KEY, theme)
  } catch {
    // A blocked storage API should never break the theme toggle.
  }
}

export function defaultWorkspace(): Workspace {
  const collectionId = createId('col')
  const environmentId = createId('env')
  const now = Date.now()

  const repoRequest: SavedRequest = {
    id: createId('req'),
    name: 'Repository info',
    method: 'GET',
    url: '{{baseUrl}}/repos/NandoErniDev/request',
    params: [emptyPair()],
    headers: [
      { id: createId('p'), key: 'Accept', value: 'application/vnd.github+json', enabled: true },
      emptyPair(),
    ],
    body: emptyBody(),
    extracts: [{ id: createId('x'), name: 'defaultBranch', path: 'default_branch' }],
    collectionId,
    folderId: null,
    createdAt: now,
    updatedAt: now,
  }

  const branchRequest: SavedRequest = {
    id: createId('req'),
    name: 'Default branch',
    method: 'GET',
    url: '{{baseUrl}}/repos/NandoErniDev/request/branches/{{defaultBranch}}',
    params: [emptyPair()],
    headers: [
      { id: createId('p'), key: 'Accept', value: 'application/vnd.github+json', enabled: true },
      emptyPair(),
    ],
    body: emptyBody(),
    extracts: [],
    collectionId,
    folderId: null,
    createdAt: now,
    updatedAt: now,
  }

  const jsonRequest: SavedRequest = {
    id: createId('req'),
    name: 'Create post',
    method: 'POST',
    url: 'https://jsonplaceholder.typicode.com/posts',
    params: [emptyPair()],
    headers: [{ id: createId('p'), key: 'Accept', value: 'application/json', enabled: true }, emptyPair()],
    body: {
      mode: 'json',
      json: '{\n  "title": "Hello from REQUEST",\n  "body": "Composed in the browser.",\n  "userId": 1\n}',
      text: '',
      formData: [emptyPair()],
    },
    extracts: [],
    collectionId,
    folderId: null,
    createdAt: now,
    updatedAt: now,
  }

  return {
    version: WORKSPACE_VERSION,
    collections: [{ id: collectionId, name: 'Getting started', folders: [], createdAt: now }],
    requests: [repoRequest, branchRequest, jsonRequest],
    environments: [
      {
        id: environmentId,
        name: 'GitHub',
        variables: [
          { id: createId('v'), key: 'baseUrl', value: 'https://api.github.com', secret: false },
          { id: createId('v'), key: 'token', value: '', secret: true },
        ],
      },
    ],
    activeEnvironmentId: environmentId,
    headerPresets: [
      {
        id: createId('preset'),
        name: 'GitHub API',
        headers: [
          { id: createId('p'), key: 'Accept', value: 'application/vnd.github+json', enabled: true },
          { id: createId('p'), key: 'X-GitHub-Api-Version', value: '2022-11-28', enabled: true },
          emptyPair(),
        ],
      },
    ],
    history: [],
    settings: { pretty: true, wrap: false },
  }
}
