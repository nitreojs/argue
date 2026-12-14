import type { AnyArg } from './builders/arg.js'
import type { ArgsError } from './errors.js'
import type { Span } from './spans.js'

export interface Parsed<T> {
  readonly value: T
  readonly spans: Partial<Record<string, Span[]>>
}

export type SafeResult<T> =
  | { readonly ok: true, readonly value: T }
  | { readonly ok: false, readonly error: ArgsError }

export interface ParseOptions {
  readonly offset?: number
}

export type Simplify<T> = { [K in keyof T]: T[K] } & {}

export type ArgValue<A extends AnyArg> =
  | (A['~list'] extends true ? Array<A['~item']> : A['~item'])
  | (A['~present'] extends true ? never : undefined)

export type InferFields<F extends Readonly<Record<string, AnyArg>>> = Simplify<{ -readonly [K in keyof F]: ArgValue<F[K]> }>

export type Infer<T extends { readonly '~output': unknown }> = T['~output']
