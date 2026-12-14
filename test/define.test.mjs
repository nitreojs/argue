import { test } from 'node:test'
import assert from 'node:assert/strict'

import { arg, defineArgs } from '../lib/index.js'

test('names and aliases may not clash', () => {
  assert.throws(() => defineArgs({ limit: arg.int().alias('l'), list: arg.bool().alias('l') }), {
    name: 'TypeError',
    message: 'argue: "list" and "limit" both answer to "l"'
  })

  assert.throws(() => defineArgs({ maxResults: arg.string(), 'max-results': arg.string() }), TypeError)
})

test('an alias equal to its own name is fine', () => {
  assert.doesNotThrow(() => defineArgs({ limit: arg.int().alias('limit', 'LIMIT') }))
})

test('only one field can take the rest', () => {
  assert.throws(() => defineArgs({ a: arg.string().rest(), b: arg.text() }), TypeError)
})

test('switches cannot be positional or lists', () => {
  assert.throws(() => defineArgs({ yes: arg.bool().positional() }), TypeError)
  assert.throws(() => defineArgs({ v: arg.count().rest() }), TypeError)
})

test('builders are immutable', () => {
  const base = arg.string()
  const aliased = base.alias('x')

  assert.deepEqual(base.config.aliases, [])
  assert.deepEqual(aliased.config.aliases, ['x'])
})

test('a stateful regex in match behaves the same every time', () => {
  const args = defineArgs({ group: arg.string().positional({ match: /^g\d/g }) })

  assert.equal(args.parse('g1').group, 'g1')
  assert.equal(args.parse('g1').group, 'g1')
})
