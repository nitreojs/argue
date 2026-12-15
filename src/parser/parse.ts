import type { Span } from '../spans.js'
import type { Parsed } from '../types.js'
import type { Compiled, Field } from './compile.js'
import type { Token } from './tokenize.js'

import { ArgsError, ArgIssue } from '../errors.js'
import { closest, flagLabel, normalizeName } from '../utils/names.js'
import { coerce, splitList } from './coerce.js'
import { isSwitch, takesRest } from './compile.js'

const FLAG = /^(--|—|–|-)(\p{L}[^=]*)(?:=([\s\S]*))?$/u
const NEGATION = /^no[-_](.+)$/i

interface Hit {
  readonly field: Field
  readonly negated: boolean
}

interface Attached {
  readonly value: string
  readonly span: Span
}

interface FlagEntry {
  readonly kind: 'flag'
  readonly typed: string
  readonly hits: readonly Hit[]
  readonly attached?: Attached
}

interface UnknownEntry {
  readonly kind: 'unknown'
  readonly typed: string
  readonly name: string
}

type Entry = FlagEntry | UnknownEntry | { readonly kind: 'word' } | { readonly kind: 'end' }

interface Slot {
  items: unknown[]
  spans: Span[]
  set: boolean
}

interface ValueOwner {
  readonly field: Field
  readonly typed: string
}

const WORD: Entry = { kind: 'word' }
const END: Entry = { kind: 'end' }

const preview = (value: string) => value.length > 40 ? `${value.slice(0, 39)}…` : value

const isFlagLike = (entry: Entry): entry is FlagEntry | UnknownEntry => entry.kind === 'flag' || entry.kind === 'unknown'

class Run {
  private readonly entries: Entry[]
  private readonly slots: Slot[]
  private readonly valueOwners = new Map<number, ValueOwner>()

  constructor (
    private readonly compiled: Compiled,
    private readonly source: string,
    private readonly tokens: readonly Token[],
    private readonly offset: number
  ) {
    this.entries = tokens.map(token => this.classify(token))
    this.slots = compiled.fields.map(() => ({ items: [], spans: [], set: false }))
  }

  run (): Parsed<Record<string, unknown>> {
    const end = this.terminator()
    const limit = end === -1 ? this.tokens.length : end
    const flags = this.eligible(limit)
    const words: number[] = []

    for (let i = 0; i < this.tokens.length; i++) {
      const entry = this.entries[i]

      if (i === end) {
        continue
      }

      if (flags.has(i) && entry.kind === 'unknown') {
        throw this.unknownFlag(i, entry)
      }

      if (flags.has(i) && entry.kind === 'flag') {
        i = this.applyFlag(i, entry)

        continue
      }

      words.push(i)
    }

    this.assignWords(words)

    return this.finish()
  }

  private classify (token: Token): Entry {
    if (token.quoted) {
      return WORD
    }

    if (token.raw === '--') {
      return END
    }

    const match = FLAG.exec(token.value)

    if (match === null) {
      return WORD
    }

    const [, dashes, name, attachedValue] = match
    const short = dashes === '-'
    const typed = `${short ? '-' : '--'}${name}`
    const attached = attachedValue === undefined
      ? undefined
      : { value: attachedValue, span: this.span(token.start + token.raw.indexOf('=') + 1, token.end) }

    const hits = this.lookup(name, short, attached !== undefined)

    if (hits !== undefined) {
      return { kind: 'flag', typed, hits, attached }
    }

    return this.compiled.unknown === 'text' ? WORD : { kind: 'unknown', typed, name }
  }

  private lookup (name: string, short: boolean, attached: boolean): Hit[] | undefined {
    const { names, shorts } = this.compiled
    const direct = names.get(normalizeName(name))

    if (direct !== undefined) {
      return [{ field: direct, negated: false }]
    }

    const negation = NEGATION.exec(name)
    const negated = negation !== null && !attached ? names.get(normalizeName(negation[1])) : undefined

    if (negated?.config.type === 'bool') {
      return [{ field: negated, negated: true }]
    }

    const chars = [...name]

    if (!short || chars.length < 2) {
      return undefined
    }

    const bundle = chars.flatMap(char => shorts.get(normalizeName(char)) ?? [])
    const switches = bundle.slice(0, -1).every(field => isSwitch(field.config))

    if (bundle.length !== chars.length || !switches) {
      return undefined
    }

    return bundle.map(field => ({ field, negated: false }))
  }

  private takesValue (i: number): boolean {
    const entry = this.entries[i]

    if (entry.kind !== 'flag' || entry.attached !== undefined) {
      return false
    }

    return !isSwitch(entry.hits[entry.hits.length - 1].field.config)
  }

  private terminator (): number {
    const first = this.entries.findIndex(entry => entry.kind === 'end')

    if (first === -1 || this.compiled.flags === 'anywhere') {
      return first
    }

    let i = 0

    while (i < first && isFlagLike(this.entries[i])) {
      i += this.takesValue(i) && this.entries[i + 1].kind === 'word' ? 2 : 1
    }

    return i === first ? first : -1
  }

  private eligible (limit: number): Set<number> {
    const flags = new Set<number>()
    const flagLike = (i: number) => isFlagLike(this.entries[i])

    if (this.compiled.flags === 'anywhere') {
      for (let i = 0; i < limit; i++) {
        if (flagLike(i)) {
          flags.add(i)
        }
      }

      return flags
    }

    let i = 0

    while (i < limit && flagLike(i)) {
      flags.add(i)
      i += this.takesValue(i) && i + 1 < limit && !flagLike(i + 1) ? 2 : 1
    }

    if (this.compiled.flags === 'start' || limit < this.tokens.length) {
      return flags
    }

    for (let start = i; start < limit; start++) {
      const run = this.trailingRun(start, limit)

      if (run !== undefined) {
        for (const index of run) {
          flags.add(index)
        }

        break
      }
    }

    return flags
  }

  private trailingRun (start: number, limit: number): number[] | undefined {
    const run: number[] = []
    let i = start

    while (i < limit) {
      if (!isFlagLike(this.entries[i])) {
        return undefined
      }

      run.push(i)
      i += this.takesValue(i) && i + 1 < limit && this.entries[i + 1].kind === 'word' ? 2 : 1
    }

    return run
  }

  private applyFlag (i: number, entry: FlagEntry): number {
    const token = this.tokens[i]
    const tokenSpan = this.span(token.start, token.end)

    for (const [n, { field, negated }] of entry.hits.entries()) {
      const attached = n === entry.hits.length - 1 ? entry.attached : undefined
      const slot = this.slot(field)

      if (field.config.type === 'bool') {
        const value = attached ? this.convert(field, attached.value, entry.typed, attached.span) : !negated

        this.store(field, value, attached?.span ?? tokenSpan)

        continue
      }

      if (field.config.type === 'count') {
        const previous = slot.set ? slot.items[0] as number : 0
        const value = attached ? this.convert(field, attached.value, entry.typed, attached.span) : previous + 1

        this.store(field, value, attached?.span ?? tokenSpan)

        continue
      }

      if (attached !== undefined) {
        this.assign(field, attached.value, attached.span, entry.typed)

        return i
      }

      const next = i + 1

      if (next >= this.tokens.length || this.entries[next].kind !== 'word') {
        throw new ArgsError('missing_value', `${entry.typed} needs a value`, {
          field: field.key,
          label: entry.typed,
          span: tokenSpan
        })
      }

      const value = this.tokens[next]

      this.valueOwners.set(next, { field, typed: entry.typed })
      this.assign(field, value.value, this.span(value.start, value.end), entry.typed)

      return next
    }

    return i
  }

  private assignWords (words: readonly number[]) {
    const open = this.compiled.fields.filter(field => field.config.placement !== 'flag' && !this.slot(field).set)
    const taken = new Set<number>()

    for (const field of open) {
      const { match } = field
      const index = match && words.find(i => !taken.has(i) && match.test(this.tokens[i].value))

      if (index !== undefined) {
        taken.add(index)
        this.assignWord(field, index)
      }
    }

    const free = words.filter(i => !taken.has(i))
    const rest = open.find(field => takesRest(field.config))
    const singles = open.filter(field => field.config.placement === 'positional' && field.match === undefined)
    const front = singles.filter(field => rest === undefined || field.index < rest.index)
    const back = singles.filter(field => rest !== undefined && field.index > rest.index).reverse()
    let head = 0
    let tail = free.length

    for (const field of front) {
      if (head < tail) {
        this.assignWord(field, free[head++])
      }
    }

    for (const field of back) {
      if (head < tail) {
        this.assignWord(field, free[--tail])
      }
    }

    const remaining = free.slice(head, tail)

    if (remaining.length === 0) {
      return
    }

    if (rest === undefined) {
      throw this.unexpected(remaining[0])
    }

    if (rest.config.placement === 'text') {
      this.assignText(rest, remaining)

      return
    }

    if (rest.config.list) {
      for (const i of remaining) {
        this.assignWord(rest, i)
      }

      return
    }

    const first = this.tokens[remaining[0]]
    const last = this.tokens[remaining[remaining.length - 1]]
    const joined = remaining.map(i => this.tokens[i].value).join(' ')

    this.assign(rest, joined, this.span(first.start, last.end), rest.label)
  }

  private assignWord (field: Field, i: number) {
    const token = this.tokens[i]

    this.assign(field, token.value, this.span(token.start, token.end), field.label)
  }

  private assignText (field: Field, indices: readonly number[]) {
    const pieces: Span[] = []
    const push = (start: number, end: number) => {
      const previous = pieces[pieces.length - 1]

      if (previous !== undefined && previous.end === start) {
        pieces[pieces.length - 1] = { start: previous.start, end }
      } else {
        pieces.push({ start, end })
      }
    }

    for (const [n, index] of indices.entries()) {
      const token = this.tokens[index]

      if (n > 0) {
        const gap = this.widestGap(indices[n - 1], index)

        push(gap.start, gap.end)
      }

      push(token.start, token.end)
    }

    const text = pieces.map(piece => this.source.slice(piece.start, piece.end)).join('')
    const spans = pieces.map(piece => this.span(piece.start, piece.end))
    const value = this.convert(field, text, field.label, spans[0])
    const slot = this.slot(field)

    slot.items = [value]
    slot.spans = spans
    slot.set = true
  }

  private widestGap (from: number, to: number): Span {
    let best: Span | undefined
    let bestBreaks = -1

    for (let i = from; i < to; i++) {
      const start = this.tokens[i].end
      const end = this.tokens[i + 1].start
      const breaks = this.source.slice(start, end).split('\n').length - 1

      if (breaks > bestBreaks) {
        best = { start, end }
        bestBreaks = breaks
      }
    }

    return best ?? { start: this.tokens[from].end, end: this.tokens[to].start }
  }

  private assign (field: Field, raw: string, span: Span, label: string) {
    const { config } = field
    const slot = this.slot(field)
    const parts = config.list ? splitList(raw, config.delimiter) : [raw]
    const values = parts.map(part => this.convert(field, part, label, span))

    if (config.list) {
      slot.items.push(...values)
      slot.spans.push(span)
    } else {
      slot.items = values
      slot.spans = [span]
    }

    slot.set = true
  }

  private store (field: Field, value: unknown, span: Span) {
    const slot = this.slot(field)

    slot.items = [value]
    slot.spans = [span]
    slot.set = true
  }

  private convert (field: Field, raw: string, label: string, span: Span): unknown {
    try {
      let value = coerce(field.config, raw)

      for (const step of field.config.steps) {
        value = step(value)
      }

      return value
    } catch (error) {
      if (!(error instanceof ArgIssue)) {
        throw error
      }

      const reason = error.custom ? `${label}: ${error.message}` : `${label} ${error.message}`
      const hint = error.suggestion === undefined ? '' : `, did you mean ${error.suggestion}?`

      throw new ArgsError('invalid_value', `${reason} (got "${preview(raw)}")${hint}`, {
        field: field.key,
        label,
        value: raw,
        span,
        suggestion: error.suggestion,
        choices: field.config.choices
      })
    }
  }

  private finish (): Parsed<Record<string, unknown>> {
    const value: Record<string, unknown> = {}
    const spans: Partial<Record<string, Span[]>> = {}

    for (const field of this.compiled.fields) {
      const { config } = field
      const slot = this.slot(field)

      if (slot.set) {
        value[field.key] = config.list ? slot.items : slot.items[slot.items.length - 1]
        spans[field.key] = slot.spans

        continue
      }

      if (config.presence === 'required') {
        throw new ArgsError('missing_required', `missing ${field.label}`, { field: field.key, label: field.label })
      }

      value[field.key] = Array.isArray(config.defaultValue) ? [...config.defaultValue] : config.defaultValue
    }

    return { value, spans }
  }

  private unknownFlag (i: number, entry: UnknownEntry): ArgsError {
    const token = this.tokens[i]
    const candidates = this.compiled.fields.flatMap(field => [field.key, ...field.config.aliases])
    const match = closest(entry.name, candidates)
    const suggestion = match === undefined ? undefined : flagLabel(match)
    const hint = suggestion === undefined ? '' : `, did you mean ${suggestion}?`

    return new ArgsError('unknown_flag', `unknown flag ${entry.typed}${hint}`, {
      label: entry.typed,
      span: this.span(token.start, token.end),
      suggestion
    })
  }

  private unexpected (i: number): ArgsError {
    const token = this.tokens[i]
    const owner = this.valueOwners.get(i - 1)
    const quotable = owner !== undefined && owner.field.config.type === 'string' && !owner.field.config.list
    const hint = quotable
      ? `, wrap values with spaces in quotes: ${owner.typed} "${this.tokens[i - 1].value} ${token.value}"`
      : ''

    return new ArgsError('unexpected_argument', `unexpected argument "${preview(token.value)}"${hint}`, {
      value: token.value,
      span: this.span(token.start, token.end)
    })
  }

  private slot (field: Field): Slot {
    return this.slots[field.index]
  }

  private span (start: number, end: number): Span {
    return { start: start + this.offset, end: end + this.offset }
  }
}

export const parseTokens = (compiled: Compiled, source: string, tokens: readonly Token[], offset: number) =>
  new Run(compiled, source, tokens, offset).run()
