import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { EnvironmentDialog } from './components/EnvironmentDialog'
import { RequestPanel } from './components/RequestPanel'
import { ResponsePanel } from './components/ResponsePanel'
import { SaveDialog } from './components/SaveDialog'
import { Sidebar } from './components/Sidebar'
import { TabBar } from './components/TabBar'
import { Icon } from './components/ui'
import { explainFetchFailure, type RequestFailure } from './lib/cors'
import { createId } from './lib/ids'
import { buildExport, draftFromSaved, exportToJson, importFromText, ImportError } from './lib/importExport'
import { buildHttpRequest, previewRequest } from './lib/request'
import { parseResponse } from './lib/response'
import {
  emptyBody,
  emptyPair,
  HISTORY_LIMIT,
  loadTheme,
  loadWorkspace,
  saveTheme,
  saveWorkspace,
} from './lib/storage'
import { paramsFromUrl } from './lib/url'
import {
  buildVariableMap,
  builtinVariables,
  environmentValues,
  resolvePath,
  stringifyExtract,
} from './lib/variables'
import type {
  Collection,
  Environment,
  HeaderPreset,
  HistoryEntry,
  HttpMethod,
  OpenTab,
  Pair,
  RequestDraft,
  SavedRequest,
  Theme,
  Workspace,
} from './types'

const GITHUB_URL = 'https://github.com/NandoErniDev/request'

function blankDraft(name = 'Untitled request'): RequestDraft {
  return {
    id: createId('draft'),
    name,
    method: 'GET',
    url: '',
    params: [emptyPair()],
    headers: [emptyPair()],
    body: emptyBody(),
    extracts: [],
  }
}

function createTab(draft: RequestDraft, savedId: string | null = null, dirty = false): OpenTab {
  return { id: createId('tab'), draft, savedId, dirty, result: { state: 'idle' } }
}

function clonePairs(pairs: Pair[]): Pair[] {
  return pairs.map((pair) => ({ ...pair, id: createId('p') }))
}

function download(filename: string, text: string) {
  const blob = new Blob([text], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

function slug(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'collection'
  )
}

export default function App() {
  const [workspace, setWorkspace] = useState<Workspace>(() => loadWorkspace())
  const [tabs, setTabs] = useState<OpenTab[]>(() => [createTab(blankDraft())])
  const [activeId, setActiveId] = useState<string>('')
  const [theme, setTheme] = useState<Theme>(() => loadTheme())
  const [runtime, setRuntime] = useState<Record<string, string>>({})
  const [sidebarView, setSidebarView] = useState<'collections' | 'history'>('collections')
  const [search, setSearch] = useState('')
  const [dialog, setDialog] = useState<'variables' | 'save' | null>(null)
  const [saveLocation, setSaveLocation] = useState<{ collectionId: string; folderId: string | null } | null>(null)
  const [toast, setToast] = useState<{ id: number; message: string } | null>(null)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [storageError, setStorageError] = useState<string | null>(null)

  const abortRef = useRef<AbortController | null>(null)
  const importRef = useRef<HTMLInputElement | null>(null)

  const { collections, requests, environments, activeEnvironmentId, headerPresets, history } = workspace
  const activeTab = tabs.find((tab) => tab.id === activeId) ?? tabs[0]
  const activeEnvironment = environments.find((environment) => environment.id === activeEnvironmentId)

  const notify = useCallback((message: string) => {
    setToast({ id: Date.now() + Math.random(), message })
  }, [])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 3200)
    return () => window.clearTimeout(timer)
  }, [toast])

  useEffect(() => {
    const result = saveWorkspace(workspace)
    setStorageError(result.ok ? null : (result.error ?? 'Could not save to browser storage.'))
  }, [workspace])

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    saveTheme(theme)
  }, [theme])

  useEffect(() => {
    if (!activeId && tabs[0]) setActiveId(tabs[0].id)
  }, [activeId, tabs])

  const variables = useMemo(
    () => buildVariableMap(builtinVariables(), environmentValues(activeEnvironment), runtime),
    [activeEnvironment, runtime],
  )

  const preview = useMemo(() => previewRequest(activeTab.draft, variables), [activeTab.draft, variables])

  const patchActive = useCallback(
    (patch: Partial<RequestDraft>) => {
      setTabs((current) =>
        current.map((tab) =>
          tab.id === activeTab.id ? { ...tab, draft: { ...tab.draft, ...patch }, dirty: true } : tab,
        ),
      )
    },
    [activeTab.id],
  )

  const setTabResult = useCallback((tabId: string, result: OpenTab['result']) => {
    setTabs((current) => current.map((tab) => (tab.id === tabId ? { ...tab, result } : tab)))
  }, [])

  const pushHistory = useCallback((entry: HistoryEntry) => {
    setWorkspace((current) => ({ ...current, history: [entry, ...current.history].slice(0, HISTORY_LIMIT) }))
  }, [])

  const runRequest = useCallback(
    async (tab: OpenTab) => {
      const draft = tab.draft
      const map = buildVariableMap(builtinVariables(), environmentValues(activeEnvironment), runtime)

      let built: ReturnType<typeof buildHttpRequest>
      try {
        built = buildHttpRequest(draft, map)
      } catch (error) {
        const message = error instanceof Error ? error.message : 'The request is not valid yet.'
        const failure: RequestFailure = {
          title: 'This request cannot be built yet',
          summary: message,
          causes: [],
          actions: ['Fix the URL or the variables above, then send again.'],
          detail: message,
          cancelled: false,
        }
        setTabResult(tab.id, { state: 'error', failure, durationMs: 0, url: draft.url, method: draft.method })
        return
      }

      abortRef.current?.abort()
      const controller = new AbortController()
      abortRef.current = controller
      setTabResult(tab.id, { state: 'loading', startedAt: Date.now() })

      const startedAt = performance.now()
      try {
        const response = await fetch(built.url, {
          method: built.method,
          headers: built.headers,
          body: built.body,
          mode: 'cors',
          credentials: 'omit',
          cache: 'no-store',
          redirect: 'follow',
          signal: controller.signal,
        })
        const buffer = await response.arrayBuffer()
        const durationMs = Math.round(performance.now() - startedAt)
        const parsed = parseResponse({
          status: response.status,
          statusText: response.statusText,
          ok: response.ok,
          headers: response.headers,
          buffer,
          durationMs,
          finalUrl: response.url,
          redirected: response.redirected,
        })

        setTabResult(tab.id, { state: 'done', response: parsed })
        pushHistory({
          id: createId('h'),
          method: draft.method,
          url: parsed.finalUrl || built.url,
          status: parsed.status,
          ok: parsed.ok,
          durationMs,
          sizeBytes: parsed.sizeBytes,
          at: Date.now(),
        })

        const rules = draft.extracts.filter((rule) => rule.name.trim() !== '')
        if (rules.length > 0 && parsed.isJson && parsed.rawText) {
          try {
            const body: unknown = JSON.parse(parsed.rawText)
            const captured: Record<string, string> = {}
            for (const rule of rules) {
              const value = stringifyExtract(resolvePath(body, rule.path))
              if (value !== '') captured[rule.name.trim()] = value
            }
            const keys = Object.keys(captured)
            if (keys.length > 0) {
              setRuntime((current) => ({ ...current, ...captured }))
              notify(`Captured ${keys.map((key) => `{{${key}}}`).join(', ')}`)
            }
          } catch {
            notify('Response is not JSON, so nothing was captured.')
          }
        }
      } catch (error) {
        const durationMs = Math.round(performance.now() - startedAt)
        const failure = explainFetchFailure(error, { url: built.url, method: built.method })
        setTabResult(tab.id, { state: 'error', failure, durationMs, url: built.url, method: built.method })
        if (!failure.cancelled) {
          pushHistory({
            id: createId('h'),
            method: draft.method,
            url: built.url,
            status: null,
            ok: false,
            durationMs,
            sizeBytes: 0,
            at: Date.now(),
            error: failure.title,
          })
        }
      } finally {
        if (abortRef.current === controller) abortRef.current = null
      }
    },
    [activeEnvironment, runtime, setTabResult, pushHistory, notify],
  )

  const canSend = activeTab.draft.url.trim() !== ''

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const meta = event.metaKey || event.ctrlKey
      if (meta && event.key === 'Enter') {
        event.preventDefault()
        if (canSend) void runRequest(activeTab)
      }
      if (meta && event.key.toLowerCase() === 's') {
        event.preventDefault()
        setDialog('save')
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [activeTab, canSend, runRequest])

  const openSaved = (request: SavedRequest) => {
    const existing = tabs.find((tab) => tab.savedId === request.id)
    if (existing) {
      setActiveId(existing.id)
      setSidebarOpen(false)
      return
    }
    const tab = createTab(draftFromSaved(request), request.id, false)
    setTabs((current) => [...current, tab])
    setActiveId(tab.id)
    setSidebarOpen(false)
  }

  const openHistory = (entry: HistoryEntry) => {
    const draft = blankDraft(`${entry.method} ${entry.url.replace(/^https?:\/\//, '').slice(0, 40)}`)
    draft.method = entry.method
    draft.url = entry.url
    draft.params = paramsFromUrl(entry.url)
    if (draft.params.length === 0) draft.params = [emptyPair()]
    const tab = createTab(draft, null, true)
    setTabs((current) => [...current, tab])
    setActiveId(tab.id)
    setSidebarOpen(false)
  }

  const newTab = () => {
    const tab = createTab(blankDraft())
    setTabs((current) => [...current, tab])
    setActiveId(tab.id)
  }

  const newRequestIn = (collectionId: string, folderId: string | null) => {
    const tab = createTab(blankDraft())
    setTabs((current) => [...current, tab])
    setActiveId(tab.id)
    setSaveLocation({ collectionId, folderId })
    setSidebarOpen(false)
  }

  const closeTab = (id: string) => {
    const index = tabs.findIndex((tab) => tab.id === id)
    const next = tabs.filter((tab) => tab.id !== id)
    if (next.length === 0) {
      const fresh = createTab(blankDraft())
      setTabs([fresh])
      setActiveId(fresh.id)
      return
    }
    setTabs(next)
    if (id === activeTab.id) setActiveId(next[Math.max(0, index - 1)]?.id ?? next[0].id)
  }

  const duplicateTab = () => {
    const draft = activeTab.draft
    const copy: RequestDraft = {
      ...draft,
      id: createId('draft'),
      name: draft.name.endsWith(' copy') ? `${draft.name} 2` : `${draft.name || 'Untitled request'} copy`,
      params: clonePairs(draft.params),
      headers: clonePairs(draft.headers),
      body: { ...draft.body, formData: clonePairs(draft.body.formData) },
      extracts: draft.extracts.map((rule) => ({ ...rule, id: createId('x') })),
    }
    const tab = createTab(copy, null, true)
    setTabs((current) => [...current, tab])
    setActiveId(tab.id)
    notify('Request duplicated into a new tab')
  }

  const saveActive = (name: string, collectionId: string, folderId: string | null) => {
    const draft = activeTab.draft
    if (!collectionId) {
      notify('Create a collection first.')
      return
    }
    const now = Date.now()
    const payload: RequestDraft = { ...draft, name }

    if (activeTab.savedId) {
      setWorkspace((current) => ({
        ...current,
        requests: current.requests.map((request) =>
          request.id === activeTab.savedId
            ? { ...request, ...payload, collectionId, folderId, updatedAt: now }
            : request,
        ),
      }))
      setTabs((current) =>
        current.map((tab) =>
          tab.id === activeTab.id ? { ...tab, draft: { ...tab.draft, name }, savedId: tab.savedId, dirty: false } : tab,
        ),
      )
      notify('Request updated')
    } else {
      const saved: SavedRequest = { ...payload, collectionId, folderId, createdAt: now, updatedAt: now }
      setWorkspace((current) => ({ ...current, requests: [...current.requests, saved] }))
      setTabs((current) =>
        current.map((tab) =>
          tab.id === activeTab.id ? { ...tab, draft: { ...tab.draft, name }, savedId: saved.id, dirty: false } : tab,
        ),
      )
      notify('Request saved to your collection')
    }
    setSaveLocation(null)
    setDialog(null)
  }

  const duplicateSaved = (request: SavedRequest) => {
    const now = Date.now()
    const copy: SavedRequest = {
      ...request,
      id: createId('req'),
      name: `${request.name} copy`,
      params: clonePairs(request.params),
      headers: clonePairs(request.headers),
      body: { ...request.body, formData: clonePairs(request.body.formData) },
      extracts: request.extracts.map((rule) => ({ ...rule, id: createId('x') })),
      createdAt: now,
      updatedAt: now,
    }
    setWorkspace((current) => ({ ...current, requests: [...current.requests, copy] }))
    notify(`Duplicated “${request.name}”`)
  }

  const deleteSaved = (request: SavedRequest) => {
    setWorkspace((current) => ({
      ...current,
      requests: current.requests.filter((entry) => entry.id !== request.id),
    }))
    setTabs((current) =>
      current.map((tab) => (tab.savedId === request.id ? { ...tab, savedId: null, dirty: true } : tab)),
    )
    notify(`Deleted “${request.name}”`)
  }

  const createCollection = (name: string) => {
    const collection: Collection = { id: createId('col'), name, folders: [], createdAt: Date.now() }
    setWorkspace((current) => ({ ...current, collections: [...current.collections, collection] }))
    notify(`Collection “${name}” created`)
  }

  const renameCollection = (collectionId: string, name: string) => {
    setWorkspace((current) => ({
      ...current,
      collections: current.collections.map((collection) =>
        collection.id === collectionId ? { ...collection, name } : collection,
      ),
    }))
  }

  const deleteCollection = (collectionId: string) => {
    const collection = collections.find((entry) => entry.id === collectionId)
    if (!collection) return
    if (!window.confirm(`Delete “${collection.name}” and every request inside it?`)) return
    const removed = requests.filter((request) => request.collectionId === collectionId).map((request) => request.id)
    setWorkspace((current) => ({
      ...current,
      collections: current.collections.filter((entry) => entry.id !== collectionId),
      requests: current.requests.filter((request) => request.collectionId !== collectionId),
    }))
    setTabs((current) =>
      current.map((tab) => (tab.savedId && removed.includes(tab.savedId) ? { ...tab, savedId: null } : tab)),
    )
    setSaveLocation(null)
    notify(`Deleted “${collection.name}”`)
  }

  const createFolder = (collectionId: string, name: string) => {
    setWorkspace((current) => ({
      ...current,
      collections: current.collections.map((collection) =>
        collection.id === collectionId
          ? { ...collection, folders: [...collection.folders, { id: createId('fld'), name }] }
          : collection,
      ),
    }))
  }

  const renameFolder = (collectionId: string, folderId: string, name: string) => {
    setWorkspace((current) => ({
      ...current,
      collections: current.collections.map((collection) =>
        collection.id === collectionId
          ? {
              ...collection,
              folders: collection.folders.map((folder) => (folder.id === folderId ? { ...folder, name } : folder)),
            }
          : collection,
      ),
    }))
  }

  const deleteFolder = (collectionId: string, folderId: string) => {
    const folder = collections
      .find((collection) => collection.id === collectionId)
      ?.folders.find((entry) => entry.id === folderId)
    if (!folder) return
    if (!window.confirm(`Delete the folder “${folder.name}”? Requests inside move to the collection root.`)) return
    setWorkspace((current) => ({
      ...current,
      collections: current.collections.map((collection) =>
        collection.id === collectionId
          ? { ...collection, folders: collection.folders.filter((entry) => entry.id !== folderId) }
          : collection,
      ),
      requests: current.requests.map((request) =>
        request.folderId === folderId ? { ...request, folderId: null } : request,
      ),
    }))
  }

  const addEnvironment = (): string => {
    const environment: Environment = {
      id: createId('env'),
      name: 'New environment',
      variables: [{ id: createId('v'), key: '', value: '', secret: false }],
    }
    setWorkspace((current) => ({ ...current, environments: [...current.environments, environment] }))
    return environment.id
  }

  const updateEnvironment = (environment: Environment) => {
    setWorkspace((current) => ({
      ...current,
      environments: current.environments.map((entry) => (entry.id === environment.id ? environment : entry)),
    }))
  }

  const deleteEnvironment = (id: string, name: string) => {
    if (!window.confirm(`Delete the environment “${name}”?`)) return
    setWorkspace((current) => {
      const environmentsNext = current.environments.filter((entry) => entry.id !== id)
      return {
        ...current,
        environments: environmentsNext,
        activeEnvironmentId:
          current.activeEnvironmentId === id ? (environmentsNext[0]?.id ?? null) : current.activeEnvironmentId,
      }
    })
  }

  const addPreset = (): string => {
    const preset: HeaderPreset = { id: createId('preset'), name: 'New header set', headers: [emptyPair()] }
    setWorkspace((current) => ({ ...current, headerPresets: [...current.headerPresets, preset] }))
    return preset.id
  }

  const updatePreset = (preset: HeaderPreset) => {
    setWorkspace((current) => ({
      ...current,
      headerPresets: current.headerPresets.map((entry) => (entry.id === preset.id ? preset : entry)),
    }))
  }

  const deletePreset = (id: string, name: string) => {
    if (!window.confirm(`Delete the header set “${name}”?`)) return
    setWorkspace((current) => ({
      ...current,
      headerPresets: current.headerPresets.filter((entry) => entry.id !== id),
    }))
  }

  const exportCollection = (collectionId: string) => {
    const collection = collections.find((entry) => entry.id === collectionId)
    if (!collection) return
    const bundle = buildExport([collection], requests)
    download(`${slug(collection.name)}.request.json`, exportToJson(bundle))
    notify(`Exported “${collection.name}”`)
  }

  const exportAll = () => {
    const bundle = buildExport(collections, requests, environments)
    download(`request-workspace-${new Date().toISOString().slice(0, 10)}.json`, exportToJson(bundle))
    notify('Exported every collection and environment')
  }

  const runImport = async (file: File) => {
    try {
      const text = await file.text()
      const result = importFromText(text)
      setWorkspace((current) => ({
        ...current,
        collections: [...current.collections, ...result.collections],
        requests: [...current.requests, ...result.requests],
        environments: [...current.environments, ...result.environments],
        activeEnvironmentId: current.activeEnvironmentId ?? result.environments[0]?.id ?? null,
      }))
      const parts = [
        `${result.requests.length} request${result.requests.length === 1 ? '' : 's'}`,
        `${result.collections.length} collection${result.collections.length === 1 ? '' : 's'}`,
      ]
      if (result.environments.length > 0) parts.push(`${result.environments.length} environment(s)`)
      notify(`Imported ${parts.join(', ')} from ${result.source}`)
    } catch (error) {
      notify(error instanceof ImportError ? error.message : 'That file could not be read.')
    }
  }

  const clearRuntime = () => {
    setRuntime({})
    notify('Captured variables cleared')
  }

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <button
            type="button"
            className="icon-btn menu-btn"
            aria-label="Open collections"
            onClick={() => setSidebarOpen(true)}
          >
            <Icon name="menu" size={17} />
          </button>
          <span className="brand-mark" aria-hidden="true">
            <Icon name="send" size={15} />
          </span>
          <span className="brand-text">
            <strong>REQUEST</strong>
            <span>Browser API client</span>
          </span>
        </div>

        <div className="topbar-actions">
          <label className="env-picker">
            <Icon name="layers" size={13} />
            <span className="visually-hidden">Active environment</span>
            <select
              value={activeEnvironmentId ?? ''}
              onChange={(event) =>
                setWorkspace((current) => ({ ...current, activeEnvironmentId: event.target.value || null }))
              }
            >
              <option value="">No environment</option>
              {environments.map((environment) => (
                <option key={environment.id} value={environment.id}>
                  {environment.name}
                </option>
              ))}
            </select>
          </label>
          <button type="button" className="btn ghost sm" onClick={() => setDialog('variables')}>
            <Icon name="sliders" size={14} />
            Variables
          </button>
          <a className="icon-btn" href={GITHUB_URL} target="_blank" rel="noreferrer" aria-label="Source on GitHub">
            <Icon name="github" size={16} />
          </a>
          <button
            type="button"
            className="icon-btn"
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
          >
            <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={16} />
          </button>
        </div>
      </header>

      {storageError ? (
        <p className="storage-warning">
          <Icon name="alert" size={13} />
          {storageError}
        </p>
      ) : null}

      <div className="workspace">
        <Sidebar
          collections={collections}
          requests={requests}
          history={history}
          activeRequestId={activeTab.savedId}
          view={sidebarView}
          onViewChange={setSidebarView}
          search={search}
          onSearch={setSearch}
          onOpenRequest={openSaved}
          onOpenHistory={openHistory}
          onNewRequest={newRequestIn}
          onCreateCollection={createCollection}
          onCreateFolder={createFolder}
          onRenameCollection={renameCollection}
          onDeleteCollection={deleteCollection}
          onRenameFolder={renameFolder}
          onDeleteFolder={deleteFolder}
          onDuplicateRequest={duplicateSaved}
          onDeleteRequest={deleteSaved}
          onExportCollection={exportCollection}
          onExportAll={exportAll}
          onImport={() => importRef.current?.click()}
          onClearHistory={() => setWorkspace((current) => ({ ...current, history: [] }))}
          onClose={() => setSidebarOpen(false)}
          open={sidebarOpen}
        />

        {sidebarOpen ? (
          <button
            type="button"
            className="sidebar-scrim"
            aria-label="Close collections"
            onClick={() => setSidebarOpen(false)}
          />
        ) : null}

        <main className="main">
          <TabBar
            tabs={tabs}
            activeId={activeTab.id}
            onSelect={setActiveId}
            onClose={closeTab}
            onNew={newTab}
          />
          <div className="panes">
            <RequestPanel
              tab={activeTab}
              preview={preview}
              presets={headerPresets}
              environmentName={activeEnvironment?.name ?? null}
              runtime={runtime}
              sending={activeTab.result.state === 'loading'}
              onPatch={patchActive}
              onSend={() => void runRequest(activeTab)}
              onCancel={() => abortRef.current?.abort()}
              onSave={() => setDialog('save')}
              onDuplicate={duplicateTab}
              onClearRuntime={clearRuntime}
              onToast={notify}
            />
            <ResponsePanel
              result={activeTab.result}
              method={activeTab.draft.method}
              requestUrl={preview.url}
              wrap={workspace.settings.wrap}
              onToggleWrap={() =>
                setWorkspace((current) => ({
                  ...current,
                  settings: { ...current.settings, wrap: !current.settings.wrap },
                }))
              }
              onToast={notify}
              onRetry={() => void runRequest(activeTab)}
            />
          </div>
        </main>
      </div>

      {dialog === 'variables' ? (
        <EnvironmentDialog
          environments={environments}
          activeEnvironmentId={activeEnvironmentId}
          runtime={runtime}
          presets={headerPresets}
          onSetActive={(id) => setWorkspace((current) => ({ ...current, activeEnvironmentId: id }))}
          onAddEnvironment={addEnvironment}
          onUpdateEnvironment={updateEnvironment}
          onDeleteEnvironment={deleteEnvironment}
          onAddPreset={addPreset}
          onUpdatePreset={updatePreset}
          onDeletePreset={deletePreset}
          onClearRuntime={clearRuntime}
          onClose={() => setDialog(null)}
        />
      ) : null}

      {dialog === 'save' ? (
        <SaveDialog
          defaultName={activeTab.draft.name || 'Untitled request'}
          collections={collections}
          defaultCollectionId={
            requests.find((request) => request.id === activeTab.savedId)?.collectionId ??
            saveLocation?.collectionId ??
            collections[0]?.id
          }
          defaultFolderId={
            requests.find((request) => request.id === activeTab.savedId)?.folderId ?? saveLocation?.folderId ?? null
          }
          onClose={() => setDialog(null)}
          onSave={saveActive}
        />
      ) : null}

      <input
        ref={importRef}
        type="file"
        accept="application/json,.json"
        className="visually-hidden"
        onChange={(event) => {
          const file = event.target.files?.[0]
          if (file) void runImport(file)
          event.target.value = ''
        }}
      />

      {toast ? (
        <div className="toast" role="status" key={toast.id}>
          <Icon name="check" size={14} />
          {toast.message}
        </div>
      ) : null}
    </div>
  )
}

export type { HttpMethod }
