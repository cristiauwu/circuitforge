import type { ReactNode } from 'react'

const KEYWORDS = new Set([
  'const',
  'void',
  'int',
  'bool',
  'boolean',
  'float',
  'double',
  'long',
  'unsigned',
  'char',
  'byte',
  'String',
  'if',
  'else',
  'for',
  'while',
  'return',
  'true',
  'false',
])

const ARDUINO_API = new Set([
  'setup',
  'loop',
  'pinMode',
  'digitalWrite',
  'digitalRead',
  'analogRead',
  'analogWrite',
  'delay',
  'millis',
  'tone',
  'noTone',
  'Serial',
  'begin',
  'print',
  'println',
])

const CONSTANTS = new Set(['HIGH', 'LOW', 'INPUT', 'OUTPUT', 'INPUT_PULLUP'])

const TOKEN_RE =
  /(\/\/[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|#[A-Za-z_]\w*|\b\d+(?:\.\d+)?\b|\b[A-Za-z_]\w*\b)/g

export function highlightCpp(code: string): ReactNode[] {
  const nodes: ReactNode[] = []
  let lastIndex = 0
  let key = 0

  for (const match of code.matchAll(TOKEN_RE)) {
    const idx = match.index ?? 0
    if (idx > lastIndex) {
      nodes.push(code.slice(lastIndex, idx))
    }
    const token = match[0]
    let cls: string | null = null

    if (token.startsWith('//') || token.startsWith('/*')) {
      cls = 'cf-tok-com'
    } else if (token.startsWith('"')) {
      cls = 'cf-tok-str'
    } else if (token.startsWith('#')) {
      cls = 'cf-tok-pre'
    } else if (/^\d/.test(token)) {
      cls = 'cf-tok-num'
    } else if (KEYWORDS.has(token)) {
      cls = 'cf-tok-kw'
    } else if (CONSTANTS.has(token)) {
      cls = 'cf-tok-const'
    } else if (ARDUINO_API.has(token)) {
      cls = 'cf-tok-api'
    }

    if (cls) {
      nodes.push(
        <span key={key++} className={cls}>
          {token}
        </span>,
      )
    } else {
      nodes.push(token)
    }
    lastIndex = idx + token.length
  }

  if (lastIndex < code.length) {
    nodes.push(code.slice(lastIndex))
  }
  return nodes
}
