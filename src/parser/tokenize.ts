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

const findCloser = (input: string, from: number, closers: string): number => {
  for (let i = from; i < input.length; i++) {
    if (closers.includes(input[i]) && !isWordChar(input[i + 1])) {
      return i
    }
  }

  return -1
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
      value += input.slice(i + 1, close)
      i = close + 1
    }

    tokens.push({ raw: input.slice(start, i), value, start, end: i, quoted })
  }

  return tokens
}
