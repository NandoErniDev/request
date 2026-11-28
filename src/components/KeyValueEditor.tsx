import { emptyPair } from '../lib/storage'
import type { Pair } from '../types'
import { Icon, IconButton } from './ui'

export function KeyValueEditor({
  pairs,
  onChange,
  keyPlaceholder = 'Key',
  valuePlaceholder = 'Value',
  addLabel = 'Add row',
  hint,
  idPrefix,
}: {
  pairs: Pair[]
  onChange: (pairs: Pair[]) => void
  keyPlaceholder?: string
  valuePlaceholder?: string
  addLabel?: string
  hint?: string
  idPrefix: string
}) {
  const setField = (pair: Pair, field: 'key' | 'value', value: string) => {
    const next = pairs.map((entry) => (entry.id === pair.id ? { ...entry, [field]: value } : entry))
    const edited = next.find((entry) => entry.id === pair.id)
    const isLast = pairs[pairs.length - 1]?.id === pair.id
    if (isLast && edited && edited.key.trim() !== '' && next.every((entry) => entry.id === pair.id || entry.key || entry.value)) {
      next.push(emptyPair())
    }
    onChange(next)
  }

  const remove = (pair: Pair) => {
    const next = pairs.filter((entry) => entry.id !== pair.id)
    onChange(next.length > 0 ? next : [emptyPair()])
  }

  return (
    <div className="kv">
      <div className="kv-head" aria-hidden="true">
        <span />
        <span>Key</span>
        <span>Value</span>
        <span />
      </div>
      {pairs.map((pair, index) => (
        <div className={`kv-row${pair.enabled ? '' : ' is-off'}`} key={pair.id}>
          <input
            type="checkbox"
            className="kv-check"
            checked={pair.enabled}
            onChange={(event) => onChange(pairs.map((entry) => (entry.id === pair.id ? { ...entry, enabled: event.target.checked } : entry)))}
            aria-label={`Enable ${pair.key || `row ${index + 1}`}`}
          />
          <label className="visually-hidden" htmlFor={`${idPrefix}-key-${pair.id}`}>
            Key
          </label>
          <input
            id={`${idPrefix}-key-${pair.id}`}
            className="input mono kv-key"
            value={pair.key}
            placeholder={keyPlaceholder}
            spellCheck={false}
            autoComplete="off"
            onChange={(event) => setField(pair, 'key', event.target.value)}
          />
          <label className="visually-hidden" htmlFor={`${idPrefix}-value-${pair.id}`}>
            Value
          </label>
          <input
            id={`${idPrefix}-value-${pair.id}`}
            className="input mono kv-value"
            value={pair.value}
            placeholder={valuePlaceholder}
            spellCheck={false}
            autoComplete="off"
            onChange={(event) => setField(pair, 'value', event.target.value)}
          />
          <IconButton icon="x" label="Remove row" onClick={() => remove(pair)} />
        </div>
      ))}
      <div className="kv-actions">
        <button type="button" className="btn ghost sm" onClick={() => onChange([...pairs, emptyPair()])}>
          <Icon name="plus" size={13} />
          {addLabel}
        </button>
        {hint ? <span className="kv-hint">{hint}</span> : null}
      </div>
    </div>
  )
}
