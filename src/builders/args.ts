import type { FieldInfo, HelpOptions } from '../help.js'
import type { ArgsOptions, Compiled } from '../parser/compile.js'
import type { Token } from '../parser/tokenize.js'
import type { InferFields, Parsed, ParseOptions, SafeResult } from '../types.js'
import type { AnyArg } from './arg.js'
import type { Meta, Runnable } from './runnable.js'

import { describeFields, renderHelp, renderRows, renderUsage } from '../help.js'
import { compile } from '../parser/compile.js'
import { parseTokens } from '../parser/parse.js'
import { tokenize } from '../parser/tokenize.js'
import { safely } from '../utils/safely.js'
import { run } from './runnable.js'

export class Args<T> implements Runnable<T> {
  declare readonly '~output': T

  constructor (private readonly compiled: Compiled, readonly meta: Meta = { aliases: [] }) {}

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
    return parseTokens(this.compiled, source, tokens, offset) as Parsed<T>
  }

  fields (): FieldInfo[] {
    return describeFields(this.compiled)
  }

  usage (): string {
    return renderUsage(this.compiled)
  }

  help (options: HelpOptions = {}): string {
    return renderHelp(this.usage(), this.meta, renderRows(this.compiled), options)
  }

  alias (...names: string[]): Args<T> {
    return new Args(this.compiled, { ...this.meta, aliases: [...this.meta.aliases, ...names] })
  }

  describe (description: string): Args<T> {
    return new Args(this.compiled, { ...this.meta, description })
  }
}

export const defineArgs = <F extends Readonly<Record<string, AnyArg>>>(fields: F, options: ArgsOptions = {}): Args<InferFields<F>> =>
  new Args(compile(fields, options))
