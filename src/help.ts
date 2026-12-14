import type { ArgConfig } from './builders/arg.js'
import type { Meta } from './builders/runnable.js'
import type { Compiled, Field } from './parser/compile.js'

import { flagLabel, kebab } from './utils/names.js'

export interface FieldInfo {
  readonly key: string
  readonly flags: readonly string[]
  readonly positional?: string
  readonly placeholder?: string
  readonly description?: string
  readonly default?: unknown
  readonly required: boolean
  readonly list: boolean
  readonly choices?: readonly string[]
}

export interface HelpOptions {
  readonly name?: string
}

export interface HelpRow {
  readonly left: string
  readonly right?: string
}

const MAX_WIDTH = 32

const placeholder = (config: ArgConfig): string | undefined => {
  if (config.type === 'bool' || config.type === 'count') {
    return undefined
  }

  const choices = config.choices ?? []
  const name = config.type === 'enum'
    ? choices.length <= 5 ? choices.join('|') : 'choice'
    : config.type === 'string' ? 'text' : config.type

  return `<${name}${config.list ? `${config.delimiter}...` : ''}>`
}

const positionalForm = ({ key, config }: Field): string | undefined => {
  if (config.placement === 'flag') {
    return undefined
  }

  const name = config.placement === 'positional' ? kebab(key) : `${kebab(key)}...`

  return config.presence === 'required' ? `<${name}>` : `[${name}]`
}

const flagForms = ({ key, config }: Field): string[] => {
  const names = [key, ...config.aliases]
  const short = names.filter(name => [...name].length === 1)
  const long = names.filter(name => [...name].length > 1)
  const negatable = config.type === 'bool' && config.presence === 'optional'

  return [
    ...short.map(flagLabel),
    ...long.map(name => negatable ? `--[no-]${kebab(name)}` : flagLabel(name))
  ]
}

const formatDefault = (value: unknown): string => Array.isArray(value) ? value.join(',') : String(value)

export const describeFields = (compiled: Compiled): FieldInfo[] => compiled.fields.map(field => {
  const { config } = field

  return {
    key: field.key,
    flags: flagForms(field),
    positional: positionalForm(field),
    placeholder: placeholder(config),
    description: config.description,
    default: config.defaultValue,
    required: config.presence === 'required',
    list: config.list,
    choices: config.choices
  }
})

export const renderUsage = (compiled: Compiled): string => {
  const parts = compiled.fields.flatMap(field => positionalForm(field) ?? [])

  if (compiled.fields.some(field => field.config.placement === 'flag')) {
    parts.push('[flags]')
  }

  return parts.join(' ')
}

export const renderRows = (compiled: Compiled): HelpRow[] => describeFields(compiled).map(info => {
  const flags = info.flags.join(', ') + (info.placeholder === undefined ? '' : ` ${info.placeholder}`)
  const left = info.positional === undefined ? flags : `${info.positional}, ${flags}`
  const choices = info.choices ?? []
  const notes = [
    info.description,
    choices.length > 5 ? `one of: ${choices.join(', ')}` : undefined,
    info.default === undefined || typeof info.default === 'boolean' || info.placeholder === undefined
      ? undefined
      : `default: ${formatDefault(info.default)}`
  ].filter(note => note !== undefined)

  return { left, right: notes.length > 0 ? notes.join(', ') : undefined }
})

export const renderHelp = (usage: string, meta: Meta, rows: readonly HelpRow[], options: HelpOptions = {}): string => {
  const width = Math.max(0, ...rows.map(row => row.left.length).filter(length => length <= MAX_WIDTH))
  const lines = [`usage: ${options.name === undefined ? '' : `${options.name} `}${usage}`.trimEnd()]

  if (meta.description !== undefined) {
    lines.push('', meta.description)
  }

  if (rows.length > 0) {
    lines.push('')
  }

  for (const row of rows) {
    lines.push(`  ${row.right === undefined ? row.left : `${row.left.padEnd(width)}  ${row.right}`}`.trimEnd())
  }

  return lines.join('\n')
}
