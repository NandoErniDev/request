import { useEffect, useState, type ReactNode } from 'react'
import { copyText } from '../lib/clipboard'
import { statusTone } from '../lib/response'
import type { HttpMethod } from '../types'

export type IconName =
  | 'send'
  | 'x'
  | 'plus'
  | 'search'
  | 'copy'
  | 'check'
  | 'chevron'
  | 'trash'
  | 'duplicate'
  | 'folder'
  | 'download'
  | 'upload'
  | 'sun'
  | 'moon'
  | 'sliders'
  | 'external'
  | 'github'
  | 'save'
  | 'clock'
  | 'layers'
  | 'alert'
  | 'terminal'
  | 'history'
  | 'eye'
  | 'eye-off'
  | 'menu'
  | 'lock'

const PATHS: Record<IconName, ReactNode> = {
  send: <path d="M4.5 12 20 4l-6.2 16-2.6-6.7L4.5 12Z" />,
  x: <path d="M6 6l12 12M18 6 6 18" />,
  plus: <path d="M12 5v14M5 12h14" />,
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="M20 20l-3.6-3.6" />
    </>
  ),
  copy: (
    <>
      <rect x="9" y="9" width="11" height="11" rx="2" />
      <path d="M5 15V5a2 2 0 0 1 2-2h10" />
    </>
  ),
  check: <path d="M5 13l4 4L19 7" />,
  chevron: <path d="M9 6l6 6-6 6" />,
  trash: <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />,
  duplicate: (
    <>
      <rect x="8" y="8" width="12" height="12" rx="2" />
      <path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3" />
    </>
  ),
  folder: <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z" />,
  download: <path d="M12 3v12M7 10l5 5 5-5M4 20h16" />,
  upload: <path d="M12 21V9M7 14l5-5 5 5M4 4h16" />,
  sun: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </>
  ),
  moon: <path d="M20.5 14.3A8.5 8.5 0 1 1 9.7 3.5a6.6 6.6 0 0 0 10.8 10.8Z" />,
  sliders: (
    <>
      <path d="M4 8h9M17 8h3M4 16h3M11 16h9" />
      <circle cx="15" cy="8" r="2" />
      <circle cx="9" cy="16" r="2" />
    </>
  ),
  external: <path d="M14 4h6v6M20 4l-9 9M11 5H5a1 1 0 0 0-1 1v13a1 1 0 0 0 1 1h13a1 1 0 0 0 1-1v-6" />,
  github: (
    <path d="M9 19c-4.5 1.3-4.5-2.2-6.3-2.7m12.6 5.2v-3.6a3.2 3.2 0 0 0-.9-2.5c3-.3 6.1-1.5 6.1-6.6a5.2 5.2 0 0 0-1.4-3.6 4.8 4.8 0 0 0-.1-3.5s-1.1-.3-3.6 1.3a12.2 12.2 0 0 0-6.4 0C6.5 1.1 5.4 1.4 5.4 1.4a4.8 4.8 0 0 0-.1 3.5A5.2 5.2 0 0 0 3.9 8.5c0 5.1 3.1 6.3 6.1 6.6a3.2 3.2 0 0 0-.9 2.5V22" />
  ),
  save: (
    <>
      <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2Z" />
      <path d="M17 21v-8H7v8M7 3v5h8" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </>
  ),
  layers: <path d="M12 3l9 5-9 5-9-5 9-5ZM3 14l9 5 9-5" />,
  alert: (
    <>
      <path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" />
      <path d="M12 9v4M12 17h.01" />
    </>
  ),
  terminal: <path d="M4 17l6-6-6-6M12 19h8" />,
  history: (
    <>
      <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
      <path d="M3 3v5h5M12 7v5l3.5 2" />
    </>
  ),
  eye: (
    <>
      <path d="M2 12s3.5-6.5 10-6.5S22 12 22 12s-3.5 6.5-10 6.5S2 12 2 12Z" />
      <circle cx="12" cy="12" r="2.6" />
    </>
  ),
  'eye-off': <path d="M4 4l16 16M9.9 5.7A10.6 10.6 0 0 1 12 5.5c6.5 0 10 6.5 10 6.5a17 17 0 0 1-3.3 3.9M6.3 8.1A17.4 17.4 0 0 0 2 12s3.5 6.5 10 6.5a10.7 10.7 0 0 0 4.2-.8" />,
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  lock: (
    <>
      <rect x="4" y="10" width="16" height="10" rx="2" />
      <path d="M8 10V7a4 4 0 0 1 8 0v3" />
    </>
  ),
}

export function Icon({
  name,
  size = 16,
  className,
}: {
  name: IconName
  size?: number
  className?: string
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      focusable="false"
    >
      {PATHS[name]}
    </svg>
  )
}

export function IconButton({
  icon,
  label,
  onClick,
  disabled,
  tone,
  size = 15,
}: {
  icon: IconName
  label: string
  onClick: () => void
  disabled?: boolean
  tone?: 'danger' | 'plain'
  size?: number
}) {
  return (
    <button
      type="button"
      className={`icon-btn${tone === 'danger' ? ' danger' : ''}`}
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
    >
      <Icon name={icon} size={size} />
    </button>
  )
}

export function MethodChip({ method }: { method: HttpMethod }) {
  return <span className={`method m-${method.toLowerCase()}`}>{method}</span>
}

export function StatusPill({ status, statusText }: { status: number; statusText: string }) {
  return (
    <span className={`status-pill tone-${statusTone(status)}`}>
      <strong>{status}</strong>
      {statusText ? <span>{statusText}</span> : null}
    </span>
  )
}

export function Modal({
  title,
  subtitle,
  onClose,
  children,
  footer,
  size = 'md',
}: {
  title: string
  subtitle?: string
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  size?: 'md' | 'lg'
}) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div className={`modal ${size === 'lg' ? 'modal-lg' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <header className="modal-head">
          <div>
            <h2>{title}</h2>
            {subtitle ? <p>{subtitle}</p> : null}
          </div>
          <IconButton icon="x" label="Close" onClick={onClose} />
        </header>
        <div className="modal-body">{children}</div>
        {footer ? <footer className="modal-foot">{footer}</footer> : null}
      </div>
    </div>
  )
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
  size,
}: {
  value: T
  options: Array<{ value: T; label: string }>
  onChange: (value: T) => void
  label: string
  size?: 'sm'
}) {
  return (
    <div className={`segmented${size === 'sm' ? ' segmented-sm' : ''}`} role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          className={`seg-btn${option.value === value ? ' active' : ''}`}
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}

export function CopyButton({
  text,
  label,
  onCopied,
  compact,
}: {
  text: string
  label: string
  onCopied: (message: string) => void
  compact?: boolean
}) {
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!copied) return
    const timer = window.setTimeout(() => setCopied(false), 1600)
    return () => window.clearTimeout(timer)
  }, [copied])

  return (
    <button
      type="button"
      className={`btn ghost${compact ? ' sm' : ''}`}
      onClick={async () => {
        const ok = await copyText(text)
        if (ok) {
          setCopied(true)
          onCopied(`${label} copied`)
        } else {
          onCopied('Could not access the clipboard in this browser.')
        }
      }}
      title={label}
    >
      <Icon name={copied ? 'check' : 'copy'} size={14} />
      <span>{copied ? 'Copied' : compact ? '' : 'Copy'}</span>
    </button>
  )
}
