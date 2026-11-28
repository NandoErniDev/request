import type { OpenTab } from '../types'
import { Icon } from './ui'

export function TabBar({
  tabs,
  activeId,
  onSelect,
  onClose,
  onNew,
}: {
  tabs: OpenTab[]
  activeId: string
  onSelect: (id: string) => void
  onClose: (id: string) => void
  onNew: () => void
}) {
  return (
    <div className="tabs" role="tablist" aria-label="Open requests">
      <div className="tabs-scroll">
        {tabs.map((tab) => (
          <div key={tab.id} className={`tab${tab.id === activeId ? ' active' : ''}`}>
            <button
              type="button"
              role="tab"
              aria-selected={tab.id === activeId}
              className="tab-main"
              onClick={() => onSelect(tab.id)}
              title={`${tab.draft.method} ${tab.draft.url || 'Untitled request'}`}
            >
              <span className={`tab-method m-${tab.draft.method.toLowerCase()}`}>{tab.draft.method}</span>
              <span className="tab-name">{tab.draft.name || 'Untitled request'}</span>
              {tab.dirty ? <span className="tab-dirty" aria-label="Unsaved changes" /> : null}
            </button>
            <button type="button" className="tab-close" aria-label={`Close ${tab.draft.name}`} onClick={() => onClose(tab.id)}>
              <Icon name="x" size={12} />
            </button>
          </div>
        ))}
      </div>
      <button type="button" className="tab-new" onClick={onNew} title="New request" aria-label="New request">
        <Icon name="plus" size={15} />
      </button>
    </div>
  )
}
