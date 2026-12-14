import type { AnyArg, ArgConfig } from '../builders/arg.js'

import { flagLabel, kebab, normalizeName } from '../utils/names.js'

export type FlagPlacement = 'anywhere' | 'edges' | 'start'

export type UnknownFlags = 'error' | 'text'

export interface ArgsOptions {
  readonly flags?: FlagPlacement
  readonly unknown?: UnknownFlags
}

export interface Field {
  readonly key: string
  readonly config: ArgConfig
  readonly index: number
  readonly label: string
  readonly match?: RegExp
}

export interface Compiled {
  readonly fields: readonly Field[]
  readonly names: ReadonlyMap<string, Field>
  readonly shorts: ReadonlyMap<string, Field>
  readonly flags: FlagPlacement
  readonly unknown: UnknownFlags
}

export const isSwitch = (config: ArgConfig): boolean => config.type === 'bool' || config.type === 'count'

export const takesRest = (config: ArgConfig): boolean => config.placement === 'rest' || config.placement === 'text'

const stateless = (pattern: RegExp | undefined) =>
  pattern && new RegExp(pattern.source, pattern.flags.replace(/[gy]/g, ''))

export const compile = (definition: Readonly<Record<string, AnyArg>>, options: ArgsOptions = {}): Compiled => {
  const fields: Field[] = []
  const names = new Map<string, Field>()
  const shorts = new Map<string, Field>()
  let restKey: string | undefined

  for (const [index, [key, { config }]] of Object.entries(definition).entries()) {
    const fail = (reason: string): never => {
      throw new TypeError(`argue: "${key}" ${reason}`)
    }

    if (isSwitch(config) && config.placement !== 'flag') {
      fail(`is a ${config.type} and can't take words by position`)
    }

    if (config.list && (isSwitch(config) || config.placement === 'text')) {
      fail("can't be a list")
    }

    if (takesRest(config)) {
      if (restKey !== undefined) {
        fail(`takes the rest of the input, but so does "${restKey}"`)
      }

      restKey = key
    }

    const field: Field = {
      key,
      config,
      index,
      label: config.placement === 'flag' ? flagLabel(key) : `<${kebab(key)}>`,
      match: stateless(config.match)
    }

    fields.push(field)

    for (const name of [key, ...config.aliases]) {
      const normalized = normalizeName(name)
      const taken = names.get(normalized)

      if (normalized === '') {
        fail(`has an empty name "${name}"`)
      }

      if (taken !== undefined && taken !== field) {
        fail(`and "${taken.key}" both answer to "${name}"`)
      }

      names.set(normalized, field)

      if ([...normalized].length === 1) {
        shorts.set(normalized, field)
      }
    }
  }

  return { fields, names, shorts, flags: options.flags ?? 'anywhere', unknown: options.unknown ?? 'error' }
}
