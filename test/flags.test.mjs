import { test } from 'node:test'
import assert from 'node:assert/strict'

import { arg, ArgsError, defineArgs } from '../lib/index.js'

const fails = (args, input, code, message) => {
  assert.throws(() => args.parse(input), error => {
    assert.ok(error instanceof ArgsError)
    assert.equal(error.code, code)

    if (message !== undefined) {
      assert.equal(error.message, message)
    }

    return true
  })
}

test('coerces each type', () => {
  const args = defineArgs({
    name: arg.string(),
    ratio: arg.number(),
    limit: arg.int(),
    format: arg.enum(['png', 'webp'])
  })

  assert.deepEqual(args.parse('--name 123 --ratio 0.5 --limit 1_000 --format WEBP'), {
    name: '123',
    ratio: 0.5,
    limit: 1000,
    format: 'webp'
  })
})

test('missing fields are undefined, booleans are false, counts are zero', () => {
  const args = defineArgs({
    name: arg.string(),
    tags: arg.string().list(),
    verbose: arg.count().alias('v'),
    yes: arg.bool()
  })

  assert.deepEqual(args.parse(''), { name: undefined, tags: undefined, verbose: 0, yes: false })
})

test('defaults and required fields', () => {
  const args = defineArgs({
    limit: arg.int().default(5),
    tags: arg.string().list().default(['a']),
    key: arg.string().required()
  })

  assert.deepEqual(args.parse('--key x'), { limit: 5, tags: ['a'], key: 'x' })
  fails(args, '', 'missing_required', 'missing --key')
})

test('default lists are copied, not shared', () => {
  const args = defineArgs({ tags: arg.string().list().default(['a']) })

  args.parse('').tags.push('b')

  assert.deepEqual(args.parse('').tags, ['a'])
})

test('attached values with = and quotes', () => {
  const args = defineArgs({ city: arg.string(), limit: arg.int() })

  assert.deepEqual(args.parse('--city="new york" --limit=3'), { city: 'new york', limit: 3 })
})

test('flag names ignore case, dashes and underscores', () => {
  const args = defineArgs({ maxResults: arg.string() })

  for (const input of ['--maxResults x', '--max-results x', '--maxresults x', '--MAX_RESULTS x']) {
    assert.equal(args.parse(input).maxResults, 'x')
  }
})

test('em and en dashes work as --', () => {
  const args = defineArgs({ limit: arg.int() })

  assert.equal(args.parse('—limit 3').limit, 3)
  assert.equal(args.parse('–limit 3').limit, 3)
})

test('aliases, short and long', () => {
  const args = defineArgs({ limit: arg.int().alias('l', 'max') })

  assert.equal(args.parse('-l 1').limit, 1)
  assert.equal(args.parse('--max 2').limit, 2)
  assert.equal(args.parse('--l 3').limit, 3)
})

test('negative numbers are values, not flags', () => {
  const args = defineArgs({ offset: arg.int() })

  assert.equal(args.parse('--offset -5').offset, -5)
})

test('repeated scalar flags keep the last value', () => {
  const args = defineArgs({ lang: arg.string() })

  assert.equal(args.parse('--lang en --lang de').lang, 'de')
})

test('lists split on the delimiter and collect repeats', () => {
  const args = defineArgs({
    tags: arg.string().list().alias('t'),
    ids: arg.int().list(';')
  })

  assert.deepEqual(args.parse('-t a -t b,c,,d, --ids 1;2'), { tags: ['a', 'b', 'c', 'd'], ids: [1, 2] })
  assert.deepEqual(args.parse('-t "new york",paris,"san diego"').tags, ['new york', 'paris', 'san diego'])
})

test('booleans take no value unless attached', () => {
  const args = defineArgs({ yes: arg.bool(), name: arg.string().positional() })

  assert.deepEqual(args.parse('--yes x'), { yes: true, name: 'x' })
  assert.deepEqual(args.parse('--yes=no'), { yes: false, name: undefined })
  fails(args, '--yes=maybe', 'invalid_value', '--yes needs true or false (got "maybe")')
})

test('--no- turns a boolean off', () => {
  const args = defineArgs({ safe: arg.bool().optional(), noCache: arg.bool() })

  assert.equal(args.parse('').safe, undefined)
  assert.equal(args.parse('--safe').safe, true)
  assert.equal(args.parse('--no-safe').safe, false)
  assert.equal(args.parse('--no-cache').noCache, true)
})

test('short flags bundle when every letter is known', () => {
  const args = defineArgs({
    all: arg.bool().alias('a'),
    sort: arg.bool().alias('s'),
    limit: arg.int().alias('l'),
    noCache: arg.bool().alias('nc')
  })

  assert.deepEqual(args.parse('-as'), { all: true, sort: true, limit: undefined, noCache: false })
  assert.deepEqual(args.parse('-asl 3'), { all: true, sort: true, limit: 3, noCache: false })
  assert.equal(args.parse('-nc').noCache, true)
  fails(args, '-ax', 'unknown_flag')
  fails(args, '-la 3', 'unknown_flag')
})

test('counts', () => {
  const args = defineArgs({ verbose: arg.count().alias('v') })

  assert.equal(args.parse('-vvv').verbose, 3)
  assert.equal(args.parse('-v -v').verbose, 2)
  assert.equal(args.parse('--verbose=4').verbose, 4)
})

test('unknown flags fail with a suggestion', () => {
  const args = defineArgs({ limit: arg.int(), colors: arg.string().list().alias('background') })

  fails(args, '--limt 3', 'unknown_flag', 'unknown flag --limt, did you mean --limit?')
  fails(args, '--backgrond x', 'unknown_flag', 'unknown flag --backgrond, did you mean --background?')
  fails(args, '--zzz', 'unknown_flag', 'unknown flag --zzz')
})

test('a value flag without a value fails', () => {
  const args = defineArgs({ limit: arg.int(), yes: arg.bool() })

  fails(args, '--limit', 'missing_value', '--limit needs a value')
  fails(args, '--limit --yes', 'missing_value')
})

test('bad values fail with what was typed', () => {
  const args = defineArgs({ limit: arg.int().alias('l'), ratio: arg.number(), format: arg.enum(['png', 'webp']) })

  fails(args, '-l abc', 'invalid_value', '-l needs a whole number (got "abc")')
  fails(args, '--limit 1.5', 'invalid_value', '--limit needs a whole number (got "1.5")')
  fails(args, '--ratio 1,5', 'invalid_value', '--ratio needs a number (got "1,5")')
  fails(args, '--format pgn', 'invalid_value', '--format must be one of png, webp (got "pgn"), did you mean png?')
})

test('-- ends flags', () => {
  const args = defineArgs({ yes: arg.bool(), words: arg.string().list().rest() })

  assert.deepEqual(args.parse('--yes -- --no -x'), { yes: true, words: ['--no', '-x'] })
})

test('quoted words are never flags', () => {
  const args = defineArgs({ title: arg.string() })

  assert.equal(args.parse('--title "--wow--"').title, '--wow--')
})
