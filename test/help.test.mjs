import { test } from 'node:test'
import assert from 'node:assert/strict'

import { arg, defineArgs, defineCommands } from '../lib/index.js'

const ban = defineArgs({
  user: arg.string().positional().required().describe('who to ban'),
  duration: arg.string().positional().required(),
  reason: arg.text(),
  silent: arg.bool().alias('s').describe("don't announce it"),
  format: arg.enum(['short', 'full']).default('short'),
  limit: arg.int().alias('l').default(5)
}).describe('bans someone')

test('usage lists positionals then flags', () => {
  assert.equal(ban.usage(), '<user> <duration> [reason...] [flags]')
  assert.equal(defineArgs({ yes: arg.bool() }).usage(), '[flags]')
  assert.equal(defineArgs({}).usage(), '')
})

test('help renders every field', () => {
  assert.equal(ban.help({ name: '.ban' }), [
    'usage: .ban <user> <duration> [reason...] [flags]',
    '',
    'bans someone',
    '',
    '  <user>, --user <text>          who to ban',
    '  <duration>, --duration <text>',
    '  [reason...], --reason <text>',
    "  -s, --silent                   don't announce it",
    '  --format <short|full>          default: short',
    '  -l, --limit <int>              default: 5'
  ].join('\n'))
})

test('fields() gives the raw pieces for custom rendering', () => {
  const [user, , , silent] = ban.fields()

  assert.deepEqual(user, {
    key: 'user',
    flags: ['--user'],
    positional: '<user>',
    placeholder: '<text>',
    description: 'who to ban',
    default: undefined,
    required: true,
    list: false,
    choices: undefined
  })

  assert.deepEqual(silent.flags, ['-s', '--silent'])
})

test('optional booleans show --[no-]', () => {
  const args = defineArgs({ safe: arg.bool().optional().alias('s') })

  assert.deepEqual(args.fields()[0].flags, ['-s', '--[no-]safe'])
})

test('commands help lists commands with their usage', () => {
  const todo = defineCommands({
    list: defineArgs({}).alias('ls').describe('show open tasks'),
    add: defineArgs({ task: arg.text().required() }).alias('a'),
    done: defineArgs({ id: arg.int().positional().required() })
  }, { default: 'list' })

  assert.equal(todo.help({ name: '.todo' }), [
    'usage: .todo [command]',
    '',
    '  list, ls          show open tasks (default)',
    '  add, a <task...>',
    '  done <id>'
  ].join('\n'))
})
