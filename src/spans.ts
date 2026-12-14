export interface Span {
  readonly start: number
  readonly end: number
}

export interface Range {
  readonly offset: number
  readonly length: number
}

export const remapRanges = <T extends Range>(ranges: readonly T[], pieces: readonly Span[]): T[] => {
  const result: T[] = []

  for (const range of ranges) {
    const rangeEnd = range.offset + range.length
    let start: number | undefined
    let end = 0
    let cursor = 0

    for (const piece of pieces) {
      const from = Math.max(range.offset, piece.start)
      const to = Math.min(rangeEnd, piece.end)

      if (from < to) {
        start ??= cursor + from - piece.start
        end = cursor + to - piece.start
      }

      cursor += piece.end - piece.start
    }

    if (start !== undefined && end > start) {
      result.push({ ...range, offset: start, length: end - start })
    }
  }

  return result
}
