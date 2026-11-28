export type TokenKind = 'key' | 'string' | 'number' | 'literal' | 'punct' | 'plain'

export interface Token {
  kind: TokenKind
  text: string
}

const LITERAL = /^(true|false|null)\b/
const NUMBER = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/
const STRUCTURE = new Set(['{', '}', '[', ']', ':', ','])

/** Tokenises one line of pretty-printed JSON. Keys are told apart by a following colon. */
export function tokenizeJsonLine(line: string): Token[] {
  const tokens: Token[] = []
  let plain = ''
  let index = 0

  const flushPlain = () => {
    if (plain) {
      tokens.push({ kind: 'plain', text: plain })
      plain = ''
    }
  }

  while (index < line.length) {
    const char = line[index] ?? ''

    if (char === '"') {
      let end = index + 1
      while (end < line.length) {
        if (line[end] === '\\') {
          end += 2
          continue
        }
        if (line[end] === '"') {
          end += 1
          break
        }
        end += 1
      }
      flushPlain()
      let lookahead = end
      while (lookahead < line.length && /\s/.test(line[lookahead] ?? '')) lookahead += 1
      tokens.push({ kind: line[lookahead] === ':' ? 'key' : 'string', text: line.slice(index, end) })
      index = end
      continue
    }

    if (STRUCTURE.has(char)) {
      flushPlain()
      tokens.push({ kind: 'punct', text: char })
      index += 1
      continue
    }

    const rest = line.slice(index)
    const literal = LITERAL.exec(rest)
    if (literal) {
      flushPlain()
      tokens.push({ kind: 'literal', text: literal[0] })
      index += literal[0].length
      continue
    }

    const number = NUMBER.exec(rest)
    if (number && number[0].length > 0) {
      flushPlain()
      tokens.push({ kind: 'number', text: number[0] })
      index += number[0].length
      continue
    }

    plain += char
    index += 1
  }

  flushPlain()
  return tokens
}

export function tokenizeJson(source: string): Token[] {
  const lines = source.split('\n')
  const tokens: Token[] = []
  lines.forEach((line, position) => {
    tokens.push(...tokenizeJsonLine(line))
    if (position < lines.length - 1) tokens.push({ kind: 'plain', text: '\n' })
  })
  return tokens
}
