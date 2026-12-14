import type { HelpOptions, HelpRow } from '../help.js'
import type { Token } from '../parser/tokenize.js'
import type { Parsed, ParseOptions, SafeResult } from '../types.js'
import type { Meta, Runnable } from './runnable.js'

import { ArgsError } from '../errors.js'
import { renderHelp } from '../help.js'
import { tokenize } from '../parser/tokenize.js'
import { closest, normalizeName } from '../utils/names.js'
import { safely } from '../utils/safely.js'
import { run } from './runnable.js'

const COMMAND_FLAG = /^(?:--|—|–|-)(\p{L}[^=]*)(?:=([\s\S]*))?$/u

export type CommandEntry = Runnable

type OutputOf<R> = R extends { readonly '~output': infer T } ? T : never

export type CommandsOutput<M extends Readonly<Record<string, CommandEntry>>> = {
  [K in keyof M & string]: { readonly name: K, readonly value: OutputOf<M[K]> }
}[keyof M & string]

export interface CommandsOptions<M> {
  readonly default?: keyof M & string
}

interface Picked {
  readonly key: string
  readonly attached?: Token
}

export class Commands<T> implements Runnable<T> {
  declare readonly '~output': T

  private readonly names = new Map<string, string>()

  constructor (
    private readonly commands: Readonly<Record<string, CommandEntry>>,
    private readonly options: { readonly default?: string } = {},
    readonly meta: Meta = { aliases: [] }
  ) {
    for (const [key, command] of Object.entries(commands)) {
      for (const name of [key, ...command.meta.aliases]) {
        const normalized = normalizeName(name)
        const taken = this.names.get(normalized)

        if (taken !== undefined && taken !== key) {
          throw new TypeError(`argue: commands "${taken}" and "${key}" both answer to "${name}"`)
        }

        this.names.set(normalized, key)
      }
    }

    if (options.default !== undefined && !(options.default in commands)) {
      throw new TypeError(`argue: default command "${options.default}" doesn't exist`)
    }
  }

  parse (input: string, options: ParseOptions = {}): T {
    return this.parseFull(input, options).value
  }

  safeParse (input: string, options: ParseOptions = {}): SafeResult<T> {
    return safely(() => this.parse(input, options))
  }

  parseFull (input: string, options: ParseOptions = {}): Parsed<T> {
    return this[run](input, tokenize(input), options.offset ?? 0)
  }

  [run] (source: string, tokens: readonly Token[], offset: number): Parsed<T> {
    const [first, ...rest] = tokens
    const picked = first === undefined ? undefined : this.pick(first)

    if (picked !== undefined) {
      const remaining = picked.attached === undefined ? rest : [picked.attached, ...rest]

      return this.delegate(picked.key, source, remaining, offset)
    }

    if (this.options.default !== undefined) {
      return this.delegate(this.options.default, source, tokens, offset)
    }

    const keys = Object.keys(this.commands)

    if (first === undefined) {
      throw new ArgsError('missing_command', `missing command, expected one of: ${keys.join(', ')}`, { choices: keys })
    }

    const suggestion = closest(first.value, this.candidates())
    const hint = suggestion === undefined ? '' : `, did you mean ${suggestion}?`

    throw new ArgsError('unknown_command', `unknown command "${first.value}"${hint}`, {
      value: first.value,
      span: { start: first.start + offset, end: first.end + offset },
      suggestion,
      choices: keys
    })
  }

  usage (): string {
    return this.options.default === undefined ? '<command>' : '[command]'
  }

  help (options: HelpOptions = {}): string {
    const rows: HelpRow[] = Object.entries(this.commands).map(([key, command]) => {
      const usage = command.usage()
      const notes = [
        command.meta.description,
        key === this.options.default ? '(default)' : undefined
      ].filter(note => note !== undefined)

      return {
        left: [[key, ...command.meta.aliases].join(', '), usage].filter(part => part !== '').join(' '),
        right: notes.length > 0 ? notes.join(' ') : undefined
      }
    })

    return renderHelp(this.usage(), this.meta, rows, options)
  }

  alias (...names: string[]): Commands<T> {
    return new Commands(this.commands, this.options, { ...this.meta, aliases: [...this.meta.aliases, ...names] })
  }

  describe (description: string): Commands<T> {
    return new Commands(this.commands, this.options, { ...this.meta, description })
  }

  private delegate (key: string, source: string, tokens: readonly Token[], offset: number): Parsed<T> {
    const inner = this.commands[key][run](source, tokens, offset)

    return { value: { name: key, value: inner.value } as T, spans: inner.spans }
  }

  private pick (token: Token): Picked | undefined {
    if (token.quoted) {
      return undefined
    }

    const flag = COMMAND_FLAG.exec(token.value)
    const key = this.names.get(normalizeName(flag === null ? token.value : flag[1]))

    if (key === undefined) {
      return undefined
    }

    if (flag === null || flag[2] === undefined) {
      return { key }
    }

    const equals = token.raw.indexOf('=') + 1

    return {
      key,
      attached: { raw: token.raw.slice(equals), value: flag[2], start: token.start + equals, end: token.end, quoted: true }
    }
  }

  private candidates (): string[] {
    return Object.entries(this.commands).flatMap(([key, command]) => [key, ...command.meta.aliases])
  }
}

export const defineCommands = <M extends Readonly<Record<string, CommandEntry>>>(
  commands: M,
  options: CommandsOptions<M> = {}
): Commands<CommandsOutput<M>> => new Commands(commands, options)
