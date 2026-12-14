import type { Token } from '../parser/tokenize.js'
import type { Parsed } from '../types.js'

export const run = Symbol('argue.run')

export interface Meta {
  readonly aliases: readonly string[]
  readonly description?: string
}

export interface Runnable<T = unknown> {
  readonly '~output': T
  readonly meta: Meta
  [run] (source: string, tokens: readonly Token[], offset: number): Parsed<T>
  usage (): string
}
