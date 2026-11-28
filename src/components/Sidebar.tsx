import { useState } from 'react'
import { formatDuration } from '../lib/response'
import { displayUrl, relativeTime } from '../lib/time'
import type { Collection, HistoryEntry, SavedRequest } from '../types'
import { Icon, IconButton } from './ui'

type Editing =
  | { kind: 'collection'; collectionId: string; value: string }
  | { kind: 'folder'; collectionId: string; folderId: string; value: string }

type Creating = { kind: 'collection' } | { kind: 'folder'; collectionId: string }

export function Sidebar({
  collections,
  requests,
  history,
  activeRequestId,
  view,
  onViewChange,
  search,
  onSearch,
  onOpenRequest,
  onOpenHistory,
  onNewRequest,
  onCreateCollection,
  onCreateFolder,
  onRenameCollection,
  onDeleteCollection,
  onRenameFolder,
  onDeleteFolder,
  onDuplicateRequest,
  onDeleteRequest,
  onExportCollection,
  onExportAll,
  onImport,
  onClearHistory,
  onClose,
  open,
}: {
  collections: Collection[]
  requests: SavedRequest[]
  history: HistoryEntry[]
  activeRequestId: string | null
  view: 'collections' | 'history'
  onViewChange: (view: 'collections' | 'history') => void
  search: string
  onSearch: (value: string) => void
  onOpenRequest: (request: SavedRequest) => void
  onOpenHistory: (entry: HistoryEntry) => void
  onNewRequest: (collectionId: string, folderId: string | null) => void
  onCreateCollection: (name: string) => void
  onCreateFolder: (collectionId: string, name: string) => void
  onRenameCollection: (collectionId: string, name: string) => void
  onDeleteCollection: (collectionId: string) => void
  onRenameFolder: (collectionId: string, folderId: string, name: string) => void
  onDeleteFolder: (collectionId: string, folderId: string) => void
  onDuplicateRequest: (request: SavedRequest) => void
  onDeleteRequest: (request: SavedRequest) => void
  onExportCollection: (collectionId: string) => void
  onExportAll: () => void
  onImport: () => void
  onClearHistory: () => void
  onClose: () => void
  open: boolean
}) {
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})
  const [editing, setEditing] = useState<Editing | null>(null)
  const [creating, setCreating] = useState<Creating | null>(null)
  const [newName, setNewName] = useState('')

  const query = search.trim().toLowerCase()
  const matches = (request: SavedRequest) =>
    !query ||
    request.name.toLowerCase().includes(query) ||
    request.url.toLowerCase().includes(query) ||
    request.method.toLowerCase() === query

  const visibleCollections = collections.filter((collection) => {
    if (!query) return true
    if (collection.name.toLowerCase().includes(query)) return true
    return requests.some((request) => request.collectionId === collection.id && matches(request))
  })

  const visibleHistory = history.filter(
    (entry) => !query || entry.url.toLowerCase().includes(query) || entry.method.toLowerCase() === query,
  )

  const commitEdit = () => {
    if (!editing) return
    const name = editing.value.trim()
    if (name) {
      if (editing.kind === 'collection') onRenameCollection(editing.collectionId, name)
      else onRenameFolder(editing.collectionId, editing.folderId, name)
    }
    setEditing(null)
  }

  const commitCreate = () => {
    if (!creating) return
    const name = newName.trim()
    if (name) {
      if (creating.kind === 'collection') onCreateCollection(name)
      else onCreateFolder(creating.collectionId, name)
    }
    setCreating(null)
    setNewName('')
  }

  const createField = (placeholder: string) => (
    <div className="create-row">
      <input
        className="input sm"
        autoFocus
        value={newName}
        placeholder={placeholder}
        onChange={(event) => setNewName(event.target.value)}
        onBlur={commitCreate}
        onKeyDown={(event) => {
          if (event.key === 'Enter') commitCreate()
          if (event.key === 'Escape') {
            setCreating(null)
            setNewName('')
          }
        }}
        aria-label={placeholder}
      />
    </div>
  )

  return (
    <aside className="sidebar" data-open={open}>
      <div className="sidebar-head">
        <h2 className="eyebrow">Workspace</h2>
        <div className="sidebar-head-actions">
          <IconButton
            icon="plus"
            label="New collection"
            onClick={() => {
              setCreating({ kind: 'collection' })
              setNewName('')
            }}
          />
          <button type="button" className="icon-btn sidebar-close" aria-label="Close sidebar" onClick={onClose}>
            <Icon name="x" size={16} />
          </button>
        </div>
      </div>

      <div className="sidebar-search">
        <Icon name="search" size={14} />
        <input
          className="search-input"
          value={search}
          placeholder={view === 'history' ? 'Search history' : 'Search saved requests'}
          onChange={(event) => onSearch(event.target.value)}
          aria-label="Search"
          spellCheck={false}
        />
        {search ? <IconButton icon="x" label="Clear search" onClick={() => onSearch('')} /> : null}
      </div>

      <div className="sidebar-views" role="tablist" aria-label="Sidebar sections">
        <button
          type="button"
          role="tab"
          aria-selected={view === 'collections'}
          className={`view-tab${view === 'collections' ? ' active' : ''}`}
          onClick={() => onViewChange('collections')}
        >
          <Icon name="layers" size={13} />
          Collections
          <span className="count">{requests.length}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={view === 'history'}
          className={`view-tab${view === 'history' ? ' active' : ''}`}
          onClick={() => onViewChange('history')}
        >
          <Icon name="history" size={13} />
          History
        </button>
      </div>

      <div className="sidebar-scroll">
        {view === 'collections' ? (
          <>
            {visibleCollections.length === 0 ? (
              <div className="sidebar-empty">
                <p>{query ? 'No saved request matches that search.' : 'No collections yet.'}</p>
                {!query ? (
                  <button type="button" className="btn ghost sm" onClick={() => {
                    setCreating({ kind: 'collection' })
                    setNewName('')
                  }}>
                    <Icon name="plus" size={13} />
                    Create a collection
                  </button>
                ) : null}
              </div>
            ) : null}

            {visibleCollections.map((collection) => {
              const collectionRequests = requests.filter((request) => request.collectionId === collection.id)
              const isOpen = query ? true : collapsed[collection.id] !== true
              const rootRequests = collectionRequests.filter((request) => !request.folderId && matches(request))

              return (
                <div className="tree-collection" key={collection.id}>
                  <div className="tree-row collection-row">
                    <button
                      type="button"
                      className="tree-toggle"
                      aria-label={isOpen ? `Collapse ${collection.name}` : `Expand ${collection.name}`}
                      aria-expanded={isOpen}
                      onClick={() =>
                        setCollapsed((current) => ({ ...current, [collection.id]: isOpen }))
                      }
                    >
                      <Icon name="chevron" size={12} className={isOpen ? 'rot' : ''} />
                    </button>
                    {editing?.kind === 'collection' && editing.collectionId === collection.id ? (
                      <input
                        className="inline-edit"
                        autoFocus
                        value={editing.value}
                        onChange={(event) => setEditing({ ...editing, value: event.target.value })}
                        onBlur={commitEdit}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter') commitEdit()
                          if (event.key === 'Escape') setEditing(null)
                        }}
                        aria-label="Collection name"
                      />
                    ) : (
                      <button
                        type="button"
                        className="tree-label strong"
                        onClick={() => setCollapsed((current) => ({ ...current, [collection.id]: isOpen }))}
                        onDoubleClick={() => setEditing({ kind: 'collection', collectionId: collection.id, value: collection.name })}
                        title="Double-click to rename"
                      >
                        {collection.name}
                      </button>
                    )}
                    <div className="tree-actions">
                      <IconButton icon="plus" label="New request" onClick={() => onNewRequest(collection.id, null)} size={14} />
                      <IconButton
                        icon="folder"
                        label="New folder"
                        onClick={() => {
                          setCreating({ kind: 'folder', collectionId: collection.id })
                          setNewName('')
                        }}
                        size={14}
                      />
                      <IconButton icon="download" label="Export collection" onClick={() => onExportCollection(collection.id)} size={14} />
                      <IconButton
                        icon="trash"
                        label="Delete collection"
                        tone="danger"
                        onClick={() => onDeleteCollection(collection.id)}
                        size={14}
                      />
                    </div>
                  </div>

                  {creating?.kind === 'folder' && creating.collectionId === collection.id && isOpen
                    ? createField('Folder name')
                    : null}

                  {isOpen ? (
                    <div className="tree-children">
                      {collection.folders.map((folder) => {
                        const folderRequests = collectionRequests.filter(
                          (request) => request.folderId === folder.id && matches(request),
                        )
                        if (query && folderRequests.length === 0 && !folder.name.toLowerCase().includes(query)) return null
                        const folderOpen = query ? true : collapsed[folder.id] !== true
                        return (
                          <div className="tree-folder" key={folder.id}>
                            <div className="tree-row folder-row">
                              <button
                                type="button"
                                className="tree-toggle"
                                aria-expanded={folderOpen}
                                aria-label={folderOpen ? `Collapse ${folder.name}` : `Expand ${folder.name}`}
                                onClick={() => setCollapsed((current) => ({ ...current, [folder.id]: folderOpen }))}
                              >
                                <Icon name="chevron" size={11} className={folderOpen ? 'rot' : ''} />
                              </button>
                              <Icon name="folder" size={13} className="folder-glyph" />
                              {editing?.kind === 'folder' && editing.folderId === folder.id ? (
                                <input
                                  className="inline-edit"
                                  autoFocus
                                  value={editing.value}
                                  onChange={(event) => setEditing({ ...editing, value: event.target.value })}
                                  onBlur={commitEdit}
                                  onKeyDown={(event) => {
                                    if (event.key === 'Enter') commitEdit()
                                    if (event.key === 'Escape') setEditing(null)
                                  }}
                                  aria-label="Folder name"
                                />
                              ) : (
                                <button
                                  type="button"
                                  className="tree-label"
                                  onClick={() => setCollapsed((current) => ({ ...current, [folder.id]: folderOpen }))}
                                  onDoubleClick={() =>
                                    setEditing({ kind: 'folder', collectionId: collection.id, folderId: folder.id, value: folder.name })
                                  }
                                  title="Double-click to rename"
                                >
                                  {folder.name}
                                </button>
                              )}
                              <div className="tree-actions">
                                <IconButton icon="plus" label="New request in folder" onClick={() => onNewRequest(collection.id, folder.id)} size={14} />
                                <IconButton
                                  icon="trash"
                                  label="Delete folder"
                                  tone="danger"
                                  onClick={() => onDeleteFolder(collection.id, folder.id)}
                                  size={14}
                                />
                              </div>
                            </div>
                            {folderOpen
                              ? folderRequests.map((request) => (
                                  <RequestRow
                                    key={request.id}
                                    request={request}
                                    active={request.id === activeRequestId}
                                    onOpen={() => onOpenRequest(request)}
                                    onDuplicate={() => onDuplicateRequest(request)}
                                    onDelete={() => onDeleteRequest(request)}
                                  />
                                ))
                              : null}
                          </div>
                        )
                      })}

                      {rootRequests.map((request) => (
                        <RequestRow
                          key={request.id}
                          request={request}
                          active={request.id === activeRequestId}
                          onOpen={() => onOpenRequest(request)}
                          onDuplicate={() => onDuplicateRequest(request)}
                          onDelete={() => onDeleteRequest(request)}
                        />
                      ))}

                      {collectionRequests.length === 0 ? (
                        <p className="tree-hint">No requests yet — add one with the plus above.</p>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              )
            })}

            {creating?.kind === 'collection' ? createField('Collection name') : null}
          </>
        ) : (
          <>
            <div className="history-head">
              <span className="eyebrow">Recent</span>
              {history.length > 0 ? (
                <button type="button" className="btn ghost sm" onClick={onClearHistory}>
                  Clear
                </button>
              ) : null}
            </div>
            {visibleHistory.length === 0 ? (
              <p className="sidebar-empty">{query ? 'No history entry matches.' : 'Requests you send appear here.'}</p>
            ) : null}
            {visibleHistory.map((entry) => (
              <button type="button" className="history-row" key={entry.id} onClick={() => onOpenHistory(entry)}>
                <span className={`method-mini m-${entry.method.toLowerCase()}`}>{entry.method}</span>
                <span className="history-main">
                  <span className="history-url">{displayUrl(entry.url)}</span>
                  <span className="history-sub">
                    <span className={entry.ok ? 'tone-text success' : entry.status === null ? 'tone-text failed' : 'tone-text warn'}>
                      {entry.status ?? 'failed'}
                    </span>
                    <span>{formatDuration(entry.durationMs)}</span>
                    <span>{relativeTime(entry.at)}</span>
                  </span>
                </span>
              </button>
            ))}
          </>
        )}
      </div>

      <footer className="sidebar-foot">
        <button type="button" className="btn ghost sm" onClick={onImport}>
          <Icon name="upload" size={14} />
          Import
        </button>
        <button type="button" className="btn ghost sm" onClick={onExportAll}>
          <Icon name="download" size={14} />
          Export all
        </button>
      </footer>
      <p className="sidebar-note">
        <Icon name="lock" size={11} />
        Saved in this browser only. Secret values never leave the tab.
      </p>
    </aside>
  )
}

function RequestRow({
  request,
  active,
  onOpen,
  onDuplicate,
  onDelete,
}: {
  request: SavedRequest
  active: boolean
  onOpen: () => void
  onDuplicate: () => void
  onDelete: () => void
}) {
  return (
    <div className={`tree-row request-row${active ? ' active' : ''}`}>
      <button type="button" className="tree-open" onClick={onOpen} title={`${request.method} ${request.url}`}>
        <span className={`method-mini m-${request.method.toLowerCase()}`}>{request.method}</span>
        <span className="tree-label">{request.name}</span>
      </button>
      <div className="tree-actions">
        <IconButton icon="duplicate" label="Duplicate request" onClick={onDuplicate} size={14} />
        <IconButton icon="trash" label="Delete request" tone="danger" onClick={onDelete} size={14} />
      </div>
    </div>
  )
}
