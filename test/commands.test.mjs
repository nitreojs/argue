import { test } from 'node:test'
import assert from 'node:assert/strict'

import { arg, defineArgs, defineCommands } from '../lib/index.js'

const title = arg.string().positional().required()

const lists = defineCommands({
  all: defineArgs({}).alias('ls'),
  make: defineArgs({ title }).alias('new'),
  push: defineArgs({ title, item: arg.text().required() }).alias('p'),
  show: defineArgs({ title })
}, { default: 'show' })

test('picks a command by name or alias', () => {
  assert.deepEqual(lists.parse('all'), { name: 'all', value: {} })
  assert.deepEqual(lists.parse('LS'), { name: 'all', value: {} })
  assert.deepEqual(lists.parse('p shopping milk'), { name: 'push', value: { title: 'shopping', item: 'milk' } })
})

test('commands can be written as flags', () => {
  assert.deepEqual(lists.parse('--all'), { name: 'all', value: {} })
  assert.deepEqual(lists.parse('--new shopping'), { name: 'make', value: { title: 'shopping' } })
  assert.deepEqual(lists.parse('--push=shopping milk\neggs'), { name: 'push', value: { title: 'shopping', item: 'milk\neggs' } })
  assert.deepEqual(lists.parse('--push="my list" milk'), { name: 'push', value: { title: 'my list', item: 'milk' } })
})

test('falls back to the default command', () => {
  assert.deepEqual(lists.parse('shopping'), { name: 'show', value: { title: 'shopping' } })
  assert.throws(() => lists.parse(''), { code: 'missing_required', message: 'missing <title>' })
})

test('without a default, unknown and missing commands fail', () => {
  const commands = defineCommands({ list: defineArgs({}), make: defineArgs({ title }) })

  assert.throws(() => commands.parse('lsit'), { code: 'unknown_command', message: 'unknown command "lsit", did you mean list?' })
  assert.throws(() => commands.parse(''), { code: 'missing_command', message: 'missing command, expected one of: list, make' })
})

test('subcommand arguments are checked like any other', () => {
  assert.throws(() => lists.parse('all extra'), { code: 'unexpected_argument' })
  assert.throws(() => lists.parse('make'), { code: 'missing_required' })
})

test('commands nest', () => {
  const git = defineCommands({
    remote: defineCommands({
      add: defineArgs({ name: arg.string().positional(), url: arg.string().positional() }),
      remove: defineArgs({ name: arg.string().positional() }).alias('rm')
    }),
    status: defineArgs({ short: arg.bool().alias('s') })
  })

  assert.deepEqual(git.parse('remote rm origin'), { name: 'remote', value: { name: 'remove', value: { name: 'origin' } } })
  assert.deepEqual(git.parse('status -s'), { name: 'status', value: { short: true } })
})

test('spans point into the original input', () => {
  const { spans } = lists.parseFull('push shopping milk', { offset: 5 })

  assert.deepEqual(spans, { title: [{ start: 10, end: 18 }], item: [{ start: 19, end: 23 }] })
})

test('names clash at definition time', () => {
  assert.throws(() => defineCommands({ list: defineArgs({}).alias('l'), lock: defineArgs({}).alias('l') }), TypeError)
  assert.throws(() => defineCommands({ list: defineArgs({}) }, { default: 'nope' }), TypeError)
})
