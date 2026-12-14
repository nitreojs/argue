import type { Span } from './spans.js'

export type ArgsErrorCode =
  | 'unknown_flag'
  | 'missing_value'
  | 'invalid_value'
  | 'missing_required'
  | 'unexpected_argument'
  | 'unknown_command'
  | 'missing_command'

export interface ArgsErrorDetails {
  readonly field?: string
  readonly label?: string
  readonly value?: string
  readonly span?: Span
  readonly suggestion?: string
  readonly choices?: readonly string[]
}

export class ArgsError extends Error implements ArgsErrorDetails {
  readonly field?: string
  readonly label?: string
  readonly value?: string
  readonly span?: Span
  readonly suggestion?: string
  readonly choices?: readonly string[]

  constructor (readonly code: ArgsErrorCode, message: string, details: ArgsErrorDetails = {}) {
    super(message)

    this.name = 'ArgsError'

    Object.assign(this, details)
  }
}

export interface ArgIssueOptions {
  readonly custom?: boolean
  readonly suggestion?: string
}

export class ArgIssue extends Error {
  readonly custom: boolean
  readonly suggestion?: string

  constructor (message: string, options: ArgIssueOptions = {}) {
    super(message)

    this.custom = options.custom ?? false
    this.suggestion = options.suggestion
  }
}
