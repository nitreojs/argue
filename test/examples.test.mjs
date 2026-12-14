import { test } from 'node:test'
import assert from 'node:assert/strict'

import { arg, defineArgs, defineCommands, remapRanges } from '../lib/index.js'

test('a search command', () => {
  const search = defineArgs({
    query: arg.string().alias('q').rest(),
    sites: arg.string().list().alias('s'),
    safe: arg.bool().optional(),
    limit: arg.int().min(1).default(5).alias('l')
  })

  assert.deepEqual(search.parse('cute cats -s "old reddit",imgur --safe —limit 3'), {
    query: 'cute cats',
    sites: ['old reddit', 'imgur'],
    safe: true,
    limit: 3
  })

  assert.equal(search.parse('-q “cute cats” --no-safe').safe, false)
  assert.equal(search.parse('cats').safe, undefined)
  assert.throws(() => search.parse('cats --limt 3'), { message: 'unknown flag --limt, did you mean --limit?' })
})

test('a ban command', () => {
  const ban = defineArgs({
    user: arg.string().positional().required(),
    duration: arg.string().positional({ match: /^\d+[mhdw]$/ }),
    reason: arg.text(),
    silent: arg.bool().alias('s')
  })

  assert.deepEqual(ban.parse('@spammer 7d posting crypto-scam links -s'), {
    user: '@spammer',
    duration: '7d',
    reason: 'posting crypto-scam links',
    silent: true
  })

  assert.deepEqual(ban.parse('@spammer being rude 1h'), {
    user: '@spammer',
    duration: '1h',
    reason: 'being rude',
    silent: false
  })

  assert.throws(() => ban.parse('-s'), { message: 'missing <user>' })
})

test('a translate command keeps formatting', () => {
  const translate = defineArgs({
    to: arg.string().alias('t').default('en'),
    text: arg.text()
  }, { flags: 'edges', unknown: 'text' })

  const message = '.tr -t de make *this* bold'
  const offset = 4
  const { value, spans } = translate.parseFull(message.slice(offset), { offset })
  const [bold] = remapRanges([{ offset: message.indexOf('*this*'), length: 6 }], spans.text)

  assert.deepEqual(value, { to: 'de', text: 'make *this* bold' })
  assert.equal(value.text.slice(bold.offset, bold.offset + bold.length), '*this*')
  assert.equal(translate.parse('what does git push --force do').text, 'what does git push --force do')
})

test('an image command', () => {
  const image = defineArgs({
    prompt: arg.string().rest(),
    format: arg.enum(['png', 'jpeg', 'webp']).alias('f').default('png'),
    styles: arg.enum(['photo', 'anime', 'sketch']).list(),
    size: arg.int().min(16).max(2048),
    seed: arg.number()
  })

  const value = image.parse('a red fox -f WEBP --styles photo,sketch --size 512 --seed 7')

  assert.deepEqual(value, { prompt: 'a red fox', format: 'webp', styles: ['photo', 'sketch'], size: 512, seed: 7 })
  assert.throws(() => image.parse('fox --styles photo,oil'), { message: '--styles must be one of photo, anime, sketch (got "oil")' })
  assert.throws(() => image.parse('fox --size 9000'), { message: '--size must be at most 2048 (got "9000")' })
})

test('short flags bundle', () => {
  const stats = defineArgs({
    noCache: arg.bool().alias('nc'),
    json: arg.bool().alias('j'),
    verbose: arg.count().alias('v')
  })

  assert.deepEqual(stats.parse('-nc -jvv'), { noCache: true, json: true, verbose: 2 })
})

test('a code runner', () => {
  const run = defineArgs({
    timeout: arg.string().alias('t'),
    quiet: arg.bool().alias('q'),
    code: arg.text()
  }, { flags: 'start' })

  const input = '-q -t 10s\nconst a = "--not a flag"\nreturn a -q'
  const { value, spans } = run.parseFull(input)

  assert.equal(value.code, 'const a = "--not a flag"\nreturn a -q')
  assert.equal(value.quiet, true)
  assert.equal(input.slice(0, spans.code[0].start).trim(), '-q -t 10s')
})

test('a todo command', () => {
  const todo = defineCommands({
    list: defineArgs({ all: arg.bool().alias('a') }).alias('ls'),
    add: defineArgs({ task: arg.text().required() }),
    done: defineArgs({ id: arg.int().positional().required() })
  }, { default: 'list' })

  assert.deepEqual(todo.parse(''), { name: 'list', value: { all: false } })
  assert.deepEqual(todo.parse('ls -a'), { name: 'list', value: { all: true } })
  assert.deepEqual(todo.parse('add buy milk\nand eggs'), { name: 'add', value: { task: 'buy milk\nand eggs' } })
  assert.deepEqual(todo.parse('--done=3'), { name: 'done', value: { id: 3 } })
  assert.throws(() => todo.parse('done three'), { message: '<id> needs a whole number (got "three")' })
})
