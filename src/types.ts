import type { RequestFailure } from './lib/cors'
import type { ParsedResponse } from './lib/response'

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'

export const HTTP_METHODS: HttpMethod[] = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE']

export type Theme = 'dark' | 'light'

export interface Pair {
  id: string
  key: string
  value: string
  enabled: boolean
}

export type BodyMode = 'none' | 'json' | 'text' | 'form-data'

export interface RequestBody {
  mode: BodyMode
  json: string
  text: string
  formData: Pair[]
}

export interface ExtractRule {
  id: string
  name: string
  path: string
}

export interface RequestDraft {
  id: string
  name: string
  method: HttpMethod
  url: string
  params: Pair[]
  headers: Pair[]
  body: RequestBody
  extracts: ExtractRule[]
}

export interface SavedRequest extends RequestDraft {
  collectionId: string
  folderId: string | null
  createdAt: number
  updatedAt: number
}

export interface Folder {
  id: string
  name: string
}

export interface Collection {
  id: string
  name: string
  folders: Folder[]
  createdAt: number
}

export interface EnvironmentVariable {
  id: string
  key: string
  value: string
  secret: boolean
}

export interface Environment {
  id: string
  name: string
  variables: EnvironmentVariable[]
}

export interface HeaderPreset {
  id: string
  name: string
  headers: Pair[]
}

export interface HistoryEntry {
  id: string
  method: HttpMethod
  url: string
  status: number | null
  ok: boolean
  durationMs: number
  sizeBytes: number
  at: number
  error?: string
}

export interface Settings {
  pretty: boolean
  wrap: boolean
}

export interface Workspace {
  version: number
  collections: Collection[]
  requests: SavedRequest[]
  environments: Environment[]
  activeEnvironmentId: string | null
  headerPresets: HeaderPreset[]
  history: HistoryEntry[]
  settings: Settings
}

export type RequestOutcome =
  | { state: 'idle' }
  | { state: 'loading'; startedAt: number }
  | { state: 'done'; response: ParsedResponse }
  | { state: 'error'; failure: RequestFailure; durationMs: number; url: string; method: HttpMethod }

export interface OpenTab {
  id: string
  draft: RequestDraft
  savedId: string | null
  dirty: boolean
  result: RequestOutcome
}
