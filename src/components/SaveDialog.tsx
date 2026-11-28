import { useState, type FormEvent } from 'react'
import type { Collection } from '../types'
import { Modal } from './ui'

export function SaveDialog({
  defaultName,
  collections,
  defaultCollectionId,
  defaultFolderId,
  onClose,
  onSave,
}: {
  defaultName: string
  collections: Collection[]
  defaultCollectionId?: string
  defaultFolderId?: string | null
  onClose: () => void
  onSave: (name: string, collectionId: string, folderId: string | null) => void
}) {
  const [name, setName] = useState(defaultName)
  const [collectionId, setCollectionId] = useState(defaultCollectionId ?? collections[0]?.id ?? '')
  const [folderId, setFolderId] = useState(defaultFolderId ?? '')

  const collection = collections.find((entry) => entry.id === collectionId) ?? collections[0]
  const folders = collection?.folders ?? []
  const canSave = name.trim() !== '' && Boolean(collection)

  const submit = (event?: FormEvent) => {
    event?.preventDefault()
    if (!canSave || !collection) return
    onSave(name.trim(), collection.id, folderId || null)
  }

  return (
    <Modal
      title="Save request"
      subtitle="Saved collections live in this browser. Export them to move between machines."
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn primary" onClick={() => submit()} disabled={!canSave}>
            Save request
          </button>
        </>
      }
    >
      <form className="form" onSubmit={submit}>
        <div className="field">
          <label className="field-label" htmlFor="save-name">
            Name
          </label>
          <input
            id="save-name"
            className="input"
            autoFocus
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Request name"
          />
        </div>

        <div className="field-row">
          <div className="field">
            <label className="field-label" htmlFor="save-collection">
              Collection
            </label>
            <select
              id="save-collection"
              className="select"
              value={collection?.id ?? ''}
              onChange={(event) => {
                setCollectionId(event.target.value)
                setFolderId('')
              }}
            >
              {collections.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.name}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label className="field-label" htmlFor="save-folder">
              Folder
            </label>
            <select
              id="save-folder"
              className="select"
              value={folderId}
              onChange={(event) => setFolderId(event.target.value)}
              disabled={folders.length === 0}
            >
              <option value="">No folder</option>
              {folders.map((folder) => (
                <option key={folder.id} value={folder.id}>
                  {folder.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </form>
    </Modal>
  )
}
