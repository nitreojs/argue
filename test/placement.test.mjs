import { test } from 'node:test'
import assert from 'node:assert/strict'

import { arg, defineArgs } from '../lib/index.js'

const message = (options) => defineArgs({
  tags: arg.string().list().alias('t'),
  quiet: arg.bool().alias('q'),
  lang: arg.string().alias('l'),
  text: arg.text()
}, options)

test('anywhere: flags in the middle are flags', () => {
  assert.deepEqual(message().parse('what is --quiet this'), {
    tags: undefined,
    quiet: true,
    lang: undefined,
    text: 'what is this'
  })
})

test('edges: flags count only at the start and the end', () => {
  const args = message({ flags: 'edges' })

  assert.deepEqual(args.parse('--tags work what is x --quiet'), {
    tags: ['work'],
    quiet: true,
    lang: undefined,
    text: 'what is x'
  })

  assert.equal(args.parse('what is --quiet this').text, 'what is --quiet this')
  assert.equal(args.parse('what is --quiet this').quiet, false)
  assert.equal(args.parse('say hi -l de').lang, 'de')
  assert.equal(args.parse('say hi -l de').text, 'say hi')
  assert.equal(args.parse('a --quiet b --quiet').text, 'a --quiet b')
})

test('edges: a value flag at the very end without a value fails', () => {
  assert.throws(() => message({ flags: 'edges' }).parse('hi --lang'), { code: 'missing_value' })
})

test('edges: -- keeps the end as text', () => {
  assert.equal(message({ flags: 'edges' }).parse('--quiet -- what is --quiet').text, 'what is --quiet')
})

test('edges: -- in the middle is text', () => {
  assert.deepEqual(message({ flags: 'edges' }).parse('what does -- mean --quiet'), {
    tags: undefined,
    quiet: true,
    lang: undefined,
    text: 'what does -- mean'
  })
})

test('start: -- after the flags is code', () => {
  const args = defineArgs({ quiet: arg.bool().alias('q'), code: arg.text() }, { flags: 'start' })

  assert.equal(args.parse('-q select 1 -- note').code, 'select 1 -- note')
  assert.equal(args.parse('-q -- -q code').code, '-q code')
  assert.equal(args.parse('-q -- -q code').quiet, true)
})

test('start: everything after the first word is text', () => {
  const args = defineArgs({
    quiet: arg.bool().alias('q'),
    timeout: arg.string().alias('t'),
    code: arg.text()
  }, { flags: 'start' })

  assert.deepEqual(args.parse('-q -t 5s const x = "a b" -q\n  return x'), {
    quiet: true,
    timeout: '5s',
    code: 'const x = "a b" -q\n  return x'
  })
})

test('unknown: text keeps unknown flags in the text', () => {
  const args = message({ flags: 'edges', unknown: 'text' })

  assert.deepEqual(args.parse('explain git push --force --quiet'), {
    tags: undefined,
    quiet: true,
    lang: undefined,
    text: 'explain git push --force'
  })
})

test('unknown: error is the default even at the edges', () => {
  assert.throws(() => message({ flags: 'edges' }).parse('explain --force'), { code: 'unknown_flag' })
})
