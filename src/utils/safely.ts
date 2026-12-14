import type { SafeResult } from '../types.js'

import { ArgsError } from '../errors.js'

export const safely = <T>(parse: () => T): SafeResult<T> => {
  try {
    return { ok: true, value: parse() }
  } catch (error) {
    if (error instanceof ArgsError) {
      return { ok: false, error }
    }

    throw error
  }
}
