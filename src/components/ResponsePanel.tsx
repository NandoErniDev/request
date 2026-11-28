import { useState } from 'react'
import { formatBytes, formatDuration } from '../lib/response'
import type { HttpMethod, RequestOutcome } from '../types'
import { CodeView } from './CodeView'
import { CopyButton, Icon, MethodChip, Segmented, StatusPill } from './ui'

export function ResponsePanel({
  result,
  method,
  wrap,
  onToggleWrap,
  onToast,
  onRetry,
  requestUrl,
}: {
  result: RequestOutcome
  method: HttpMethod
  wrap: boolean
  onToggleWrap: () => void
  onToast: (message: string) => void
  onRetry: () => void
  requestUrl: string
}) {
  const [tab, setTab] = useState<'body' | 'headers'>('body')
  const [view, setView] = useState<'pretty' | 'raw'>('pretty')

  const response = result.state === 'done' ? result.response : null
  const displayText = response ? (view === 'pretty' ? response.prettyText : response.rawText) : ''

  return (
    <section className="response-panel" aria-label="Response">
      <header className="panel-bar">
        <div className="panel-bar-left">
          <span className="eyebrow">Response</span>
          {response ? (
            <>
              <StatusPill status={response.status} statusText={response.statusText} />
              <span className="metric" title="Time until the body was received">
                <Icon name="clock" size={12} />
                {formatDuration(response.durationMs)}
              </span>
              <span className="metric" title="Decoded body size">
                {formatBytes(response.sizeBytes)}
              </span>
            </>
          ) : result.state === 'error' ? (
            <span className="metric danger-text">
              <Icon name="alert" size={12} />
              failed
            </span>
          ) : null}
        </div>
        <div className="panel-bar-right">
          {response && tab === 'body' ? (
            <>
              <Segmented
                size="sm"
                label="Response view"
                value={view}
                options={[
                  { value: 'pretty', label: 'Pretty' },
                  { value: 'raw', label: 'Raw' },
                ]}
                onChange={setView}
              />
              <button type="button" className={`btn ghost sm${wrap ? ' is-on' : ''}`} onClick={onToggleWrap}>
                {wrap ? 'Wrap on' : 'Wrap'}
              </button>
              <CopyButton text={displayText} label="Response body" onCopied={onToast} />
            </>
          ) : null}
        </div>
      </header>

      {result.state === 'idle' ? (
        <div className="pane-empty">
          <span className="pane-empty-icon">
            <Icon name="terminal" size={22} />
          </span>
          <h3>No response yet</h3>
          <p>
            Send a request with <kbd>⌘</kbd>
            <kbd>↵</kbd> to see the status, headers, timing and body here.
          </p>
          <p className="pane-empty-note">
            Requests go straight from this tab to the server. Cross-origin APIs must allow browser clients — if they do not,
            the browser blocks the response and this panel explains exactly why.
          </p>
        </div>
      ) : null}

      {result.state === 'loading' ? (
        <div className="pane-loading">
          <div className="loading-row">
            <MethodChip method={method} />
            <span className="loading-url">{requestUrl || 'Sending…'}</span>
          </div>
          <div className="loading-bar" aria-hidden="true">
            <span />
          </div>
          <p className="muted">Waiting for the server. Some APIs take a moment.</p>
        </div>
      ) : null}

      {result.state === 'error' ? (
        <div className="failure">
          <div className="failure-head">
            <span className="failure-icon">
              <Icon name={result.failure.cancelled ? 'x' : 'alert'} size={18} />
            </span>
            <div>
              <h3>{result.failure.title}</h3>
              <p>{result.failure.summary}</p>
            </div>
          </div>

          <p className="failure-attempt">
            <MethodChip method={method} />
            <code>{result.url}</code>
            <span className="muted">{formatDuration(result.durationMs)}</span>
          </p>

          {result.failure.causes.length > 0 ? (
            <section className="failure-section">
              <h4>Likely causes</h4>
              <ul>
                {result.failure.causes.map((cause) => (
                  <li key={cause}>{cause}</li>
                ))}
              </ul>
            </section>
          ) : null}

          <section className="failure-section">
            <h4>What you can do</h4>
            <ul>
              {result.failure.actions.map((action) => (
                <li key={action}>{action}</li>
              ))}
            </ul>
          </section>

          <details className="failure-details">
            <summary>Technical detail</summary>
            <code>{result.failure.detail}</code>
          </details>

          <p className="failure-foot">
            This app never proxies requests and never disables browser security to make a request pass. A failed CORS check
            is a server-side configuration decision.
          </p>

          <button type="button" className="btn ghost sm" onClick={onRetry}>
            <Icon name="send" size={13} />
            Try again
          </button>
        </div>
      ) : null}

      {response ? (
        <>
          {response.redirected ? (
            <p className="redirect-note">
              <Icon name="external" size={12} />
              Redirected to <code>{response.finalUrl}</code>
            </p>
          ) : null}

          <div className="res-tabs" role="tablist" aria-label="Response sections">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'body'}
              className={`sec-tab${tab === 'body' ? ' active' : ''}`}
              onClick={() => setTab('body')}
            >
              Body
              {response.contentType ? <span className="ctype">{response.contentType}</span> : null}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'headers'}
              className={`sec-tab${tab === 'headers' ? ' active' : ''}`}
              onClick={() => setTab('headers')}
            >
              Headers
              <span className="count">{response.headers.length}</span>
            </button>
          </div>

          <div className="res-content">
            {tab === 'body' ? (
              response.binary ? (
                <div className="pane-empty compact">
                  <span className="pane-empty-icon">
                    <Icon name="layers" size={20} />
                  </span>
                  <h3>Binary response</h3>
                  <p>
                    {response.contentType ?? 'Unknown content type'} · {formatBytes(response.sizeBytes)}. The body is not
                    rendered as text, but the status, headers and size are accurate.
                  </p>
                  <button type="button" className="btn ghost sm" onClick={() => setTab('headers')}>
                    View headers
                  </button>
                </div>
              ) : response.rawText === '' ? (
                <div className="pane-empty compact">
                  <span className="pane-empty-icon">
                    <Icon name="check" size={20} />
                  </span>
                  <h3>Empty body</h3>
                  <p>
                    The server returned <strong>{response.status}</strong> with no content.
                  </p>
                </div>
              ) : (
                <CodeView text={displayText} json={response.isJson} wrap={wrap} label="Response body" />
              )
            ) : response.headers.length === 0 ? (
              <div className="pane-empty compact">
                <h3>No headers exposed</h3>
                <p>
                  A cross-origin response only exposes CORS-safelisted headers unless the server lists more in{' '}
                  <code>Access-Control-Expose-Headers</code>.
                </p>
              </div>
            ) : (
              <div className="headers-wrap">
                <table className="headers-table">
                  <thead>
                    <tr>
                      <th scope="col">Header</th>
                      <th scope="col">Value</th>
                    </tr>
                  </thead>
                  <tbody>
                    {response.headers.map((header) => (
                      <tr key={header.key}>
                        <td>{header.key}</td>
                        <td>{header.value}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <CopyButton
                  text={response.headers.map((header) => `${header.key}: ${header.value}`).join('\n')}
                  label="Response headers"
                  onCopied={onToast}
                />
              </div>
            )}
          </div>
        </>
      ) : null}
    </section>
  )
}
