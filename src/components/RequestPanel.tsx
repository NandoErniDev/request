import { useState } from 'react'
import { emptyPair } from '../lib/storage'
import { copyText } from '../lib/clipboard'
import { tryPrettyJson } from '../lib/response'
import { paramsFromUrl, replaceQuery } from '../lib/url'
import type { RequestPreview } from '../lib/request'
import type { HeaderPreset, HttpMethod, OpenTab, Pair, RequestDraft } from '../types'
import { HTTP_METHODS } from '../types'
import { createId } from '../lib/ids'
import { Icon, IconButton, Segmented } from './ui'
import { KeyValueEditor } from './KeyValueEditor'

type Section = 'params' | 'headers' | 'body' | 'chain'

const BODY_MODES = [
  { value: 'none' as const, label: 'None' },
  { value: 'json' as const, label: 'JSON' },
  { value: 'text' as const, label: 'Text' },
  { value: 'form-data' as const, label: 'Form-data' },
]

export function RequestPanel({
  tab,
  preview,
  presets,
  environmentName,
  runtime,
  sending,
  onPatch,
  onSend,
  onCancel,
  onSave,
  onDuplicate,
  onClearRuntime,
  onToast,
}: {
  tab: OpenTab
  preview: RequestPreview
  presets: HeaderPreset[]
  environmentName: string | null
  runtime: Record<string, string>
  sending: boolean
  onPatch: (patch: Partial<RequestDraft>) => void
  onSend: () => void
  onCancel: () => void
  onSave: () => void
  onDuplicate: () => void
  onClearRuntime: () => void
  onToast: (message: string) => void
}) {
  const [section, setSection] = useState<Section>('params')
  const draft = tab.draft

  const enabledCount = (pairs: Pair[]) => pairs.filter((pair) => pair.enabled && pair.key.trim() !== '').length

  const changeUrl = (value: string) => {
    const parsed = paramsFromUrl(value)
    onPatch({ url: value, params: parsed.length > 0 ? parsed : [emptyPair()] })
  }

  const changeParams = (params: Pair[]) => {
    onPatch({ params, url: replaceQuery(draft.url, params) })
  }

  const applyPreset = (presetId: string) => {
    const preset = presets.find((entry) => entry.id === presetId)
    if (!preset) return
    const existing = draft.headers.filter((pair) => pair.key.trim() !== '')
    const additions = preset.headers
      .filter((pair) => pair.key.trim() !== '')
      .map((pair) => ({ ...pair, id: createId('p'), enabled: true }))
    onPatch({ headers: [...existing, ...additions, emptyPair()] })
    onToast(`Added ${additions.length} header${additions.length === 1 ? '' : 's'} from “${preset.name}”`)
  }

  const hasUrl = draft.url.trim() !== ''
  const urlError = hasUrl ? preview.error : null
  const jsonState = draft.body.json.trim() ? tryPrettyJson(draft.body.json) : null
  const jsonHasVariables = /\{\{/.test(draft.body.json)
  const jsonInvalid = Boolean(jsonState?.error) && !jsonHasVariables
  const chainCount = draft.extracts.filter((rule) => rule.name.trim() !== '').length

  return (
    <section className="request-panel" aria-label="Request">
      <header className="req-head">
        <div className="req-name-row">
          <input
            className="name-input"
            value={draft.name}
            placeholder="Untitled request"
            aria-label="Request name"
            onChange={(event) => onPatch({ name: event.target.value })}
          />
          <span className={`save-state${tab.savedId ? (tab.dirty ? ' dirty' : '') : ' unsaved'}`}>
            {tab.savedId ? (tab.dirty ? 'Unsaved changes' : 'Saved') : 'Not saved'}
          </span>
          <div className="req-name-actions">
            <IconButton icon="duplicate" label="Duplicate request" onClick={onDuplicate} />
            <button type="button" className="btn ghost sm" onClick={onSave}>
              <Icon name="save" size={14} />
              Save
            </button>
          </div>
        </div>

        <div className="url-row">
          <label className="visually-hidden" htmlFor={`method-${tab.id}`}>
            HTTP method
          </label>
          <select
            id={`method-${tab.id}`}
            className={`method-select m-${draft.method.toLowerCase()}`}
            value={draft.method}
            onChange={(event) => onPatch({ method: event.target.value as HttpMethod })}
          >
            {HTTP_METHODS.map((method) => (
              <option key={method} value={method}>
                {method}
              </option>
            ))}
          </select>

          <label className="visually-hidden" htmlFor={`url-${tab.id}`}>
            Request URL
          </label>
          <input
            id={`url-${tab.id}`}
            className="url-input"
            value={draft.url}
            placeholder="https://api.example.com/items  or  {{baseUrl}}/items"
            spellCheck={false}
            autoComplete="off"
            onChange={(event) => changeUrl(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') onSend()
            }}
          />

          {sending ? (
            <button type="button" className="btn send cancel" onClick={onCancel}>
              <Icon name="x" size={15} />
              Cancel
            </button>
          ) : (
            <button type="button" className="btn send" onClick={onSend} disabled={!draft.url.trim()}>
              <Icon name="send" size={15} />
              Send
              <kbd>⌘↵</kbd>
            </button>
          )}
        </div>

        <div className="req-meta">
          <span className="env-badge" title={environmentName ? `Environment: ${environmentName}` : 'No environment selected'}>
            <Icon name="layers" size={11} />
            {environmentName ?? 'No environment'}
          </span>
          <span className={`resolved-url${urlError ? ' invalid' : ''}`} title={preview.url || urlError || ''}>
            {urlError ?? (preview.url || 'Enter a URL to preview the sent request')}
          </span>
          {!preview.error && preview.url ? (
            <IconButton
              icon="copy"
              label="Copy resolved URL"
              onClick={async () => {
                const ok = await copyText(preview.url)
                onToast(ok ? 'Resolved URL copied' : 'Could not access the clipboard')
              }}
              size={13}
            />
          ) : null}
        </div>

        {preview.missing.length > 0 ? (
          <p className="notice warn">
            <Icon name="alert" size={13} />
            Unknown variable{preview.missing.length === 1 ? '' : 's'}{' '}
            <code>{preview.missing.map((name) => `{{${name}}}`).join(', ')}</code> — the placeholder is sent literally.
          </p>
        ) : null}
        {preview.blockedHeaders.length > 0 ? (
          <p className="notice warn">
            <Icon name="alert" size={13} />
            The browser will ignore <code>{preview.blockedHeaders.join(', ')}</code>. It controls these headers itself.
          </p>
        ) : null}
        {preview.warnings.map((warning) => (
          <p className="notice" key={warning}>
            <Icon name="alert" size={13} />
            {warning}
          </p>
        ))}
      </header>

      <nav className="section-tabs" role="tablist" aria-label="Request configuration">
        {(
          [
            { id: 'params' as Section, label: 'Params', count: enabledCount(draft.params) },
            { id: 'headers' as Section, label: 'Headers', count: enabledCount(draft.headers) },
            {
              id: 'body' as Section,
              label: 'Body',
              count: draft.body.mode === 'none' ? 0 : 1,
              badge: draft.body.mode === 'none' ? undefined : draft.body.mode.toUpperCase(),
            },
            { id: 'chain' as Section, label: 'Chain', count: chainCount },
          ] as const
        ).map((entry) => (
          <button
            key={entry.id}
            type="button"
            role="tab"
            aria-selected={section === entry.id}
            className={`sec-tab${section === entry.id ? ' active' : ''}`}
            onClick={() => setSection(entry.id)}
          >
            {entry.label}
            {'badge' in entry && entry.badge ? <span className="sec-badge">{entry.badge}</span> : null}
            {entry.count > 0 ? <span className="count">{entry.count}</span> : null}
          </button>
        ))}
      </nav>

      <div className="req-scroll">
        {section === 'params' ? (
          <div className="section-panel">
            <p className="panel-intro">
              Query parameters are encoded and appended to the URL as <code>?key=value</code>. The URL field stays in sync.
            </p>
            <KeyValueEditor
              pairs={draft.params}
              onChange={changeParams}
              keyPlaceholder="limit"
              valuePlaceholder="10"
              addLabel="Add parameter"
              hint="Disabled rows are kept but not sent."
              idPrefix={`param-${tab.id}`}
            />
          </div>
        ) : null}

        {section === 'headers' ? (
          <div className="section-panel">
            <div className="preset-row">
              <label className="field-label" htmlFor={`preset-${tab.id}`}>
                Reusable headers
              </label>
              <select
                id={`preset-${tab.id}`}
                className="select"
                value=""
                onChange={(event) => {
                  applyPreset(event.target.value)
                  event.target.value = ''
                }}
                disabled={presets.length === 0}
              >
                <option value="">{presets.length === 0 ? 'No saved header sets' : 'Insert a saved set…'}</option>
                {presets.map((preset) => (
                  <option key={preset.id} value={preset.id}>
                    {preset.name}
                  </option>
                ))}
              </select>
            </div>
            <KeyValueEditor
              pairs={draft.headers}
              onChange={(headers) => onPatch({ headers })}
              keyPlaceholder="Content-Type"
              valuePlaceholder="application/json"
              addLabel="Add header"
              hint="Variables such as {{token}} resolve before sending."
              idPrefix={`header-${tab.id}`}
            />
            <p className="panel-note">
              Custom headers make a cross-origin request non-simple. The server must answer the browser's CORS preflight
              (<code>OPTIONS</code>) before the real request is sent.
            </p>
          </div>
        ) : null}

        {section === 'body' ? (
          <div className="section-panel">
            <Segmented
              label="Body type"
              value={draft.body.mode}
              options={BODY_MODES}
              onChange={(mode) => onPatch({ body: { ...draft.body, mode } })}
            />

            {draft.method === 'GET' ? (
              <p className="panel-note">
                GET requests cannot include a body in the browser. Switch to POST, PUT, PATCH or DELETE to send one.
              </p>
            ) : null}

            {draft.body.mode === 'none' ? (
              <p className="empty-inline">No body is attached to this request.</p>
            ) : null}

            {draft.body.mode === 'json' ? (
              <>
                <div className="body-toolbar">
                  <span className={jsonInvalid ? 'status-text warn' : 'status-text ok'}>
                    {draft.body.json.trim() === ''
                      ? 'Empty body'
                      : jsonInvalid
                        ? 'Not valid JSON'
                        : jsonHasVariables && jsonState?.error
                          ? 'Contains variables'
                          : 'Valid JSON'}
                  </span>
                  <button
                    type="button"
                    className="btn ghost sm"
                    disabled={!jsonState || Boolean(jsonState.error)}
                    onClick={() => {
                      const result = tryPrettyJson(draft.body.json)
                      if (result.pretty) onPatch({ body: { ...draft.body, json: result.pretty } })
                    }}
                  >
                    Format
                  </button>
                </div>
                <label className="visually-hidden" htmlFor={`json-${tab.id}`}>
                  JSON body
                </label>
                <textarea
                  id={`json-${tab.id}`}
                  className="textarea body-input"
                  value={draft.body.json}
                  spellCheck={false}
                  placeholder={'{\n  "name": "value"\n}'}
                  onChange={(event) => onPatch({ body: { ...draft.body, json: event.target.value } })}
                />
                <p className="panel-note">
                  Sent with <code>Content-Type: application/json</code> unless you set your own. Variables work inside the
                  body.
                </p>
              </>
            ) : null}

            {draft.body.mode === 'text' ? (
              <>
                <label className="visually-hidden" htmlFor={`text-${tab.id}`}>
                  Text body
                </label>
                <textarea
                  id={`text-${tab.id}`}
                  className="textarea body-input"
                  value={draft.body.text}
                  spellCheck={false}
                  placeholder="Plain text payload"
                  onChange={(event) => onPatch({ body: { ...draft.body, text: event.target.value } })}
                />
                <p className="panel-note">
                  Sent with <code>Content-Type: text/plain;charset=UTF-8</code> unless you set your own.
                </p>
              </>
            ) : null}

            {draft.body.mode === 'form-data' ? (
              <>
                <KeyValueEditor
                  pairs={draft.body.formData}
                  onChange={(formData) => onPatch({ body: { ...draft.body, formData } })}
                  keyPlaceholder="field"
                  valuePlaceholder="value"
                  addLabel="Add field"
                  hint="Multipart text fields only."
                  idPrefix={`form-${tab.id}`}
                />
                <p className="panel-note">
                  The browser sets <code>multipart/form-data</code> with its own boundary, so any Content-Type header you add
                  is removed. File attachments are not possible in this client.
                </p>
              </>
            ) : null}
          </div>
        ) : null}

        {section === 'chain' ? (
          <div className="section-panel">
            <p className="panel-intro">
              Capture values from this response and use them in later requests as <code>{'{{name}}'}</code>. Paths read the
              JSON body — for example <code>data.items[0].id</code> or <code>access_token</code>.
            </p>

            {draft.extracts.map((rule) => (
              <div className="extract-row" key={rule.id}>
                <span className="braces">{'{{'}</span>
                <input
                  className="input mono"
                  value={rule.name}
                  placeholder="variable"
                  aria-label="Variable name"
                  spellCheck={false}
                  onChange={(event) =>
                    onPatch({
                      extracts: draft.extracts.map((entry) =>
                        entry.id === rule.id ? { ...entry, name: event.target.value } : entry,
                      ),
                    })
                  }
                />
                <span className="braces">{'}}'}</span>
                <span className="extract-arrow">←</span>
                <input
                  className="input mono"
                  value={rule.path}
                  placeholder="data.token"
                  aria-label="JSON path in the response"
                  spellCheck={false}
                  onChange={(event) =>
                    onPatch({
                      extracts: draft.extracts.map((entry) =>
                        entry.id === rule.id ? { ...entry, path: event.target.value } : entry,
                      ),
                    })
                  }
                />
                <IconButton
                  icon="x"
                  label="Remove capture rule"
                  onClick={() => onPatch({ extracts: draft.extracts.filter((entry) => entry.id !== rule.id) })}
                />
              </div>
            ))}

            <button
              type="button"
              className="btn ghost sm"
              onClick={() =>
                onPatch({ extracts: [...draft.extracts, { id: createId('x'), name: '', path: '' }] })
              }
            >
              <Icon name="plus" size={13} />
              Add capture
            </button>

            <div className="runtime">
              <div className="runtime-head">
                <span className="eyebrow">Captured in this session</span>
                {Object.keys(runtime).length > 0 ? (
                  <button type="button" className="btn ghost sm" onClick={onClearRuntime}>
                    Clear
                  </button>
                ) : null}
              </div>
              {Object.keys(runtime).length === 0 ? (
                <p className="muted">
                  Nothing captured yet. Send this request and each matching path becomes a variable for the rest of the
                  session.
                </p>
              ) : (
                <ul className="runtime-list">
                  {Object.entries(runtime).map(([key, value]) => (
                    <li key={key}>
                      <code className="runtime-key">{`{{${key}}}`}</code>
                      <span className="runtime-value" title={value}>
                        {value.length > 48 ? `${value.slice(0, 48)}…` : value}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        ) : null}
      </div>

      <footer className="req-foot">
        <Icon name="lock" size={11} />
        Requests run directly in this tab. Servers must allow browser clients (CORS) — this client never proxies or
        bypasses that.
      </footer>
    </section>
  )
}
