import type { StandardSchemaV1 } from '../utils/standard-schema.js'

import { ArgIssue } from '../errors.js'
import { isStandardSchema } from '../utils/standard-schema.js'

export type ArgType = 'string' | 'number' | 'int' | 'bool' | 'count' | 'enum'

export type ArgPlacement = 'flag' | 'positional' | 'rest' | 'text'

export type ArgPresence = 'optional' | 'required' | 'default'

export type ArgStep = (value: unknown) => unknown

export interface ArgConfig {
  readonly type: ArgType
  readonly choices?: readonly string[]
  readonly aliases: readonly string[]
  readonly placement: ArgPlacement
  readonly match?: RegExp
  readonly list: boolean
  readonly delimiter: string
  readonly presence: ArgPresence
  readonly defaultValue?: unknown
  readonly steps: readonly ArgStep[]
  readonly description?: string
}

export interface PositionalOptions {
  readonly match?: RegExp
}

export class Arg<Item, List extends boolean = false, Present extends boolean = false> {
  declare readonly '~item': Item
  declare readonly '~list': List
  declare readonly '~present': Present

  constructor (readonly config: ArgConfig) {}

  alias (...names: string[]): Arg<Item, List, Present> {
    return this.with({ aliases: [...this.config.aliases, ...names] })
  }

  describe (description: string): Arg<Item, List, Present> {
    return this.with({ description })
  }

  default (value: List extends true ? readonly Item[] : Item): Arg<Item, List, true> {
    return this.with({ presence: 'default', defaultValue: value })
  }

  required (): Arg<Item, List, true> {
    return this.with({ presence: 'required', defaultValue: undefined })
  }

  optional (): Arg<Item, List, false> {
    return this.with({ presence: 'optional', defaultValue: undefined })
  }

  list (delimiter = ','): Arg<Item, true, Present> {
    return this.with({ list: true, delimiter })
  }

  positional (options: PositionalOptions = {}): Arg<Item, List, Present> {
    return this.with({ placement: 'positional', match: options.match })
  }

  rest (): Arg<Item, List, Present> {
    return this.with({ placement: 'rest' })
  }

  min (this: Arg<number, List, Present>, limit: number): Arg<number, List, Present> {
    return this.step(value => {
      if ((value as number) < limit) {
        throw new ArgIssue(`must be at least ${limit}`)
      }

      return value
    })
  }

  max (this: Arg<number, List, Present>, limit: number): Arg<number, List, Present> {
    return this.step(value => {
      if ((value as number) > limit) {
        throw new ArgIssue(`must be at most ${limit}`)
      }

      return value
    })
  }

  check (predicate: (value: Item) => boolean, message: string | ((value: Item) => string)): Arg<Item, List, Present> {
    return this.step(value => {
      if (predicate(value as Item)) {
        return value
      }

      throw new ArgIssue(typeof message === 'string' ? message : message(value as Item), { custom: true })
    })
  }

  pipe<Out> (through: StandardSchemaV1<Item, Out> | ((value: Item) => Out)): Arg<Out, List, Present> {
    if (isStandardSchema(through)) {
      return this.step(value => {
        const result = through['~standard'].validate(value)

        if (result instanceof Promise) {
          throw new TypeError('argue: async schemas are not supported')
        }

        if (result.issues) {
          throw new ArgIssue(result.issues[0]?.message ?? 'is invalid', { custom: true })
        }

        return result.value
      })
    }

    return this.step(value => {
      try {
        return through(value as Item)
      } catch (error) {
        throw new ArgIssue(error instanceof Error ? error.message : String(error), { custom: true })
      }
    })
  }

  private step<Out = Item> (step: ArgStep): Arg<Out, List, Present> {
    return this.with({ steps: [...this.config.steps, step] })
  }

  private with<I = Item, L extends boolean = List, P extends boolean = Present> (patch: Partial<ArgConfig>): Arg<I, L, P> {
    return new Arg<I, L, P>({ ...this.config, ...patch })
  }
}

export interface AnyArg {
  readonly config: ArgConfig
  readonly '~item': unknown
  readonly '~list': boolean
  readonly '~present': boolean
}

const base = (type: ArgType, patch: Partial<ArgConfig> = {}): ArgConfig => ({
  type,
  aliases: [],
  placement: 'flag',
  list: false,
  delimiter: ',',
  presence: 'optional',
  steps: [],
  ...patch
})

export const arg = {
  string: () => new Arg<string>(base('string')),
  number: () => new Arg<number>(base('number')),
  int: () => new Arg<number>(base('int')),
  bool: () => new Arg<boolean, false, true>(base('bool', { presence: 'default', defaultValue: false })),
  count: () => new Arg<number, false, true>(base('count', { presence: 'default', defaultValue: 0 })),
  enum: <const T extends readonly string[]>(choices: T) => new Arg<T[number]>(base('enum', { choices })),
  text: () => new Arg<string>(base('string', { placement: 'text' }))
}
