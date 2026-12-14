export const normalizeName = (name: string): string => name.toLowerCase().replace(/[-_]/g, '')

export const kebab = (name: string): string =>
  name.replace(/([\p{Ll}\d])(\p{Lu})/gu, '$1-$2').replace(/_/g, '-').toLowerCase()

export const flagLabel = (name: string): string => `${[...name].length === 1 ? '-' : '--'}${kebab(name)}`

export const distance = (a: string, b: string): number => {
  const d = Array.from({ length: a.length + 1 }, (_, i) =>
    Array.from({ length: b.length + 1 }, (_, j) => i === 0 ? j : j === 0 ? i : 0))

  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1

      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost)

      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1)
      }
    }
  }

  return d[a.length][b.length]
}

export const closest = (input: string, candidates: Iterable<string>): string | undefined => {
  const target = normalizeName(input)

  if (target.length < 3) {
    return undefined
  }

  let best: string | undefined
  let bestDistance = Math.max(1, Math.floor(target.length / 3)) + 1

  for (const candidate of candidates) {
    const current = distance(target, normalizeName(candidate))

    if (current < bestDistance) {
      best = candidate
      bestDistance = current
    }
  }

  return best
}
