import type { ArgConfig } from '../builders/arg.js'

import { ArgIssue } from '../errors.js'
import { closest } from '../utils/names.js'

const TRUE = new Set(['true', 'yes', 'on', 'y', '1'])
const FALSE = new Set(['false', 'no', 'off', 'n', '0'])

const toNumber = (raw: string, reason: string): number => {
  const normalized = raw.trim().replace(/_/g, '')
  const value = Number(normalized)

  if (normalized === '' || !Number.isFinite(value)) {
    throw new ArgIssue(reason)
  }

  return value
}

const toInt = (raw: string, reason: string): number => {
  const value = toNumber(raw, reason)

  if (!Number.isInteger(value)) {
    throw new ArgIssue(reason)
  }

  return value
}

const toBool = (raw: string): boolean => {
  const normalized = raw.trim().toLowerCase()

  if (TRUE.has(normalized)) {
    return true
  }

  if (FALSE.has(normalized)) {
    return false
  }

  throw new ArgIssue('needs true or false')
}

const toChoice = (raw: string, choices: readonly string[]): string => {
  const normalized = raw.trim().toLowerCase()
  const found = choices.find(choice => choice.toLowerCase() === normalized)

  if (found === undefined) {
    throw new ArgIssue(`must be one of ${choices.join(', ')}`, { suggestion: closest(raw, choices) })
  }

  return found
}

export const coerce = (config: ArgConfig, raw: string): unknown => {
  switch (config.type) {
    case 'number':
      return toNumber(raw, 'needs a number')

    case 'int':
      return toInt(raw, 'needs a whole number')

    case 'count': {
      const value = toInt(raw, 'needs a whole number')

      if (value < 0) {
        throw new ArgIssue('needs a whole number')
      }

      return value
    }

    case 'bool':
      return toBool(raw)

    case 'enum':
      return toChoice(raw, config.choices ?? [])

    default:
      return raw
  }
}

export const splitList = (raw: string, delimiter: string): string[] =>
  raw.split(delimiter).map(part => part.trim()).filter(part => part !== '')
