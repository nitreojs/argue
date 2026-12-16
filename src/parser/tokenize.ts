export interface Token {
  readonly raw: string
  readonly value: string
  readonly start: number
  readonly end: number
  readonly quoted: boolean
}

const CLOSERS: Readonly<Record<string, string>> = {
  '"': '"“”',
  '“': '”“"',
  '”': '”',
  '„': '“”',
  '«': '»',
  "'": "'’",
  '‘': '’‘'
}

const isSpace = (char: string | undefined) => char !== undefined && /\s/.test(char)

const isWordChar = (char: string | undefined) => char !== undefined && /[\p{L}\p{N}]/u.test(char)

const isEscaped = (input: string, i: number, closers: string) => {
  const next = input[i + 1]

  return input[i] === '\\' && next !== undefined && (next === '\\' || closers.includes(next))
}

const findCloser = (input: string, from: number, closers: string): number => {
  for (let i = from; i < input.length; i++) {
    if (isEscaped(input, i, closers)) {
      i++
    } else if (closers.includes(input[i]) && !isWordChar(input[i + 1])) {
      return i
    }
  }

  return -1
}

const unescape = (input: string, closers: string) => {
  let value = ''

  for (let i = 0; i < input.length; i++) {
    if (isEscaped(input, i, closers)) {
      i++
    }

    value += input[i]
  }

  return value
}

export const tokenize = (input: string): Token[] => {
  const tokens: Token[] = []
  let i = 0

  while (i < input.length) {
    if (isSpace(input[i])) {
      i++

      continue
    }

    const start = i
    let value = ''
    let quoted = false

    while (i < input.length && !isSpace(input[i])) {
      const closers = CLOSERS[input[i]]
      const canOpen = closers !== undefined && (i === start || input[i - 1] === '=' || input[i - 1] === ',')
      const close = canOpen ? findCloser(input, i + 1, closers) : -1

      if (close === -1) {
        value += input[i]
        i++

        continue
      }

      quoted ||= i === start
      value += unescape(input.slice(i + 1, close), closers)
      i = close + 1
    }

    tokens.push({ raw: input.slice(start, i), value, start, end: i, quoted })
  }

  return tokens
}
