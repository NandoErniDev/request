import { useState } from 'react'
import type { Environment, HeaderPreset, Pair } from '../types'
import { createId } from '../lib/ids'
import { KeyValueEditor } from './KeyValueEditor'
import { Icon, IconButton, Modal } from './ui'

export function EnvironmentDialog({
  environments,
  activeEnvironmentId,
  runtime,
  presets,
  onSetActive,
  onAddEnvironment,
  onUpdateEnvironment,
  onDeleteEnvironment,
  onAddPreset,
  onUpdatePreset,
  onDeletePreset,
  onClearRuntime,
  onClose,
}: {
  environments: Environment[]
  activeEnvironmentId: string | null
  runtime: Record<string, string>
  presets: HeaderPreset[]
  onSetActive: (id: string) => void
  onAddEnvironment: () => string
  onUpdateEnvironment: (environment: Environment) => void
  onDeleteEnvironment: (id: string, name: string) => void
  onAddPreset: () => string
  onUpdatePreset: (preset: HeaderPreset) => void
  onDeletePreset: (id: string, name: string) => void
  onClearRuntime: () => void
  onClose: () => void
}) {
  const [tab, setTab] = useState<'variables' | 'headers'>('variables')
  const [envId, setEnvId] = useState(activeEnvironmentId ?? environments[0]?.id ?? '')
  const [presetId, setPresetId] = useState(presets[0]?.id ?? '')
  const [revealed, setRevealed] = useState<Record<string, boolean>>({})

  const environment = environments.find((entry) => entry.id === envId) ?? environments[0]
  const preset = presets.find((entry) => entry.id === presetId) ?? presets[0]

  const updateVariable = (id: string, patch: Partial<Environment['variables'][number]>) => {
    if (!environment) return
    onUpdateEnvironment({
      ...environment,
      variables: environment.variables.map((variable) =>
        variable.id === id ? { ...variable, ...patch } : variable,
      ),
    })
  }

  return (
    <Modal
      title="Variables & reusable headers"
      subtitle="Resolve {{placeholders}} everywhere, and keep header sets for quick reuse."
      onClose={onClose}
      size="lg"
      footer={
        <>
          <span className="muted">Changes save automatically.</span>
          <button type="button" className="btn ghost" onClick={onClose}>
            Done
          </button>
        </>
      }
    >
      <div className="dialog-tabs" role="tablist" aria-label="Variable settings">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'variables'}
          className={`sec-tab${tab === 'variables' ? ' active' : ''}`}
          onClick={() => setTab('variables')}
        >
          Environments
          <span className="count">{environments.length}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'headers'}
          className={`sec-tab${tab === 'headers' ? ' active' : ''}`}
          onClick={() => setTab('headers')}
        >
          Reusable headers
          <span className="count">{presets.length}</span>
        </button>
      </div>

      {tab === 'variables' ? (
        <div className="split">
          <div className="split-list">
            {environments.map((entry) => (
              <button
                type="button"
                key={entry.id}
                className={`split-item${entry.id === environment?.id ? ' active' : ''}`}
                onClick={() => setEnvId(entry.id)}
              >
                <span className="split-item-name">{entry.name || 'Untitled'}</span>
                {entry.id === activeEnvironmentId ? <span className="tag">active</span> : null}
                <span className="count">{entry.variables.filter((variable) => variable.key.trim()).length}</span>
              </button>
            ))}
            {environments.length === 0 ? <p className="split-empty">No environments yet.</p> : null}
            <button type="button" className="btn ghost sm" onClick={() => setEnvId(onAddEnvironment())}>
              <Icon name="plus" size={13} />
              New environment
            </button>
          </div>

          <div className="split-body">
            {environment ? (
              <>
                <div className="env-head">
                  <label className="visually-hidden" htmlFor="env-name">
                    Environment name
                  </label>
                  <input
                    id="env-name"
                    className="input"
                    value={environment.name}
                    onChange={(event) => onUpdateEnvironment({ ...environment, name: event.target.value })}
                    placeholder="Environment name"
                  />
                  {environment.id === activeEnvironmentId ? (
                    <span className="tag solid">In use</span>
                  ) : (
                    <button type="button" className="btn ghost sm" onClick={() => onSetActive(environment.id)}>
                      Use this environment
                    </button>
                  )}
                  <IconButton
                    icon="trash"
                    label="Delete environment"
                    tone="danger"
                    onClick={() => onDeleteEnvironment(environment.id, environment.name)}
                  />
                </div>

                <div className="var-head" aria-hidden="true">
                  <span>Variable</span>
                  <span>Value</span>
                  <span>Visibility</span>
                  <span />
                </div>

                {environment.variables.map((variable) => (
                  <div className="var-row" key={variable.id}>
                    <input
                      className="input mono"
                      value={variable.key}
                      placeholder="name"
                      spellCheck={false}
                      aria-label="Variable name"
                      onChange={(event) => updateVariable(variable.id, { key: event.target.value })}
                    />
                    <div className="var-value">
                      <input
                        className="input mono"
                        type={variable.secret && !revealed[variable.id] ? 'password' : 'text'}
                        value={variable.value}
                        placeholder={variable.secret ? 'secret value' : 'value'}
                        spellCheck={false}
                        aria-label={`Value for ${variable.key || 'variable'}`}
                        onChange={(event) => updateVariable(variable.id, { value: event.target.value })}
                      />
                      {variable.secret ? (
                        <IconButton
                          icon={revealed[variable.id] ? 'eye-off' : 'eye'}
                          label={revealed[variable.id] ? 'Hide secret' : 'Show secret'}
                          size={14}
                          onClick={() =>
                            setRevealed((current) => ({ ...current, [variable.id]: !current[variable.id] }))
                          }
                        />
                      ) : null}
                    </div>
                    <button
                      type="button"
                      className={`secret-chip${variable.secret ? ' on' : ''}`}
                      aria-pressed={variable.secret}
                      onClick={() => updateVariable(variable.id, { secret: !variable.secret })}
                      title={variable.secret ? 'Stored in session storage only' : 'Stored with the collection'}
                    >
                      <Icon name="lock" size={11} />
                      {variable.secret ? 'Secret' : 'Public'}
                    </button>
                    <IconButton
                      icon="x"
                      label="Remove variable"
                      onClick={() =>
                        onUpdateEnvironment({
                          ...environment,
                          variables: environment.variables.filter((entry) => entry.id !== variable.id),
                        })
                      }
                    />
                  </div>
                ))}

                <button
                  type="button"
                  className="btn ghost sm"
                  onClick={() =>
                    onUpdateEnvironment({
                      ...environment,
                      variables: [
                        ...environment.variables,
                        { id: createId('v'), key: '', value: '', secret: false },
                      ],
                    })
                  }
                >
                  <Icon name="plus" size={13} />
                  Add variable
                </button>

                <p className="panel-note">
                  <Icon name="lock" size={12} /> Secret values are kept in session storage only: they vanish when the tab
                  closes, never appear in exports, and are not written to the longer-lived workspace store.
                </p>
              </>
            ) : (
              <p className="split-empty">Create an environment to start using variables.</p>
            )}

            <div className="runtime">
              <div className="runtime-head">
                <span className="eyebrow">Captured this session</span>
                {Object.keys(runtime).length > 0 ? (
                  <button type="button" className="btn ghost sm" onClick={onClearRuntime}>
                    Clear
                  </button>
                ) : null}
              </div>
              {Object.keys(runtime).length === 0 ? (
                <p className="muted">Response captures from request chaining appear here.</p>
              ) : (
                <ul className="runtime-list">
                  {Object.entries(runtime).map(([key, value]) => (
                    <li key={key}>
                      <code className="runtime-key">{`{{${key}}}`}</code>
                      <span className="runtime-value" title={value}>
                        {value.length > 40 ? `${value.slice(0, 40)}…` : value}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="split">
          <div className="split-list">
            {presets.map((entry) => (
              <button
                type="button"
                key={entry.id}
                className={`split-item${entry.id === preset?.id ? ' active' : ''}`}
                onClick={() => setPresetId(entry.id)}
              >
                <span className="split-item-name">{entry.name || 'Untitled'}</span>
                <span className="count">{entry.headers.filter((header) => header.key.trim()).length}</span>
              </button>
            ))}
            {presets.length === 0 ? <p className="split-empty">No header sets yet.</p> : null}
            <button type="button" className="btn ghost sm" onClick={() => setPresetId(onAddPreset())}>
              <Icon name="plus" size={13} />
              New header set
            </button>
          </div>

          <div className="split-body">
            {preset ? (
              <>
                <div className="env-head">
                  <label className="visually-hidden" htmlFor="preset-name">
                    Header set name
                  </label>
                  <input
                    id="preset-name"
                    className="input"
                    value={preset.name}
                    placeholder="Header set name"
                    onChange={(event) => onUpdatePreset({ ...preset, name: event.target.value })}
                  />
                  <IconButton
                    icon="trash"
                    label="Delete header set"
                    tone="danger"
                    onClick={() => onDeletePreset(preset.id, preset.name)}
                  />
                </div>
                <KeyValueEditor
                  idPrefix={`preset-${preset.id}`}
                  pairs={preset.headers}
                  onChange={(headers: Pair[]) => onUpdatePreset({ ...preset, headers })}
                  addLabel="Add header"
                  keyPlaceholder="Accept"
                  valuePlaceholder="application/json"
                />
                <p className="panel-note">
                  Insert a set from the Headers tab of any request. Values can use environment variables.
                </p>
              </>
            ) : (
              <p className="split-empty">Create a header set to reuse common headers.</p>
            )}
          </div>
        </div>
      )}
    </Modal>
  )
}
