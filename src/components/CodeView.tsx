import { useMemo } from 'react'
import { tokenizeJsonLine, type Token } from '../lib/highlight'

const MAX_CHARS = 320_000
const MAX_LINES = 4000
const rawLines = (text: string): Token[][] =>
  text.split('\n').map((line) => [{ kind: 'plain' as const, text: line }])

export function CodeView({
  text,
  json,
  wrap,
  label,
}: {
  text: string
  json: boolean
  wrap: boolean
  label: string
}) {
  const { lines, truncated } = useMemo(() => {
    const clipped = text.length > MAX_CHARS ? text.slice(0, MAX_CHARS) : text
    const all = clipped.split('\n')
    const shown = all.slice(0, MAX_LINES)
    return {
      lines: json ? shown.map(tokenizeJsonLine) : rawLines(clipped).slice(0, MAX_LINES),
      truncated: text.length > clipped.length || all.length > MAX_LINES,
    }
  }, [text, json])

  return (
    <div className={`code-view${wrap ? ' wrap' : ''}`}>
      <div className="code-pre" role="region" aria-label={label} tabIndex={0}>
        {lines.map((tokens, index) => (
          <div className="code-line" key={index}>
            <span className="code-ln" aria-hidden="true">
              {index + 1}
            </span>
            <span className="code-src">
              {tokens.map((token, tokenIndex) =>
                token.kind === 'plain' ? (
                  token.text
                ) : (
                  <span key={tokenIndex} className={`tok-${token.kind}`}>
                    {token.text}
                  </span>
                ),
              )}
            </span>
          </div>
        ))}
      </div>
      {truncated ? (
        <p className="code-note">Large response — display truncated. Copy the response for the full body.</p>
      ) : null}
    </div>
  )
}
