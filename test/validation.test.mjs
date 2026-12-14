import { test } from 'node:test'
import assert from 'node:assert/strict'

import { arg, defineArgs } from '../lib/index.js'

const hexColor = {
  '~standard': {
    version: 1,
    vendor: 'test',
    validate: value => /^#?[\da-f]{6}$/i.test(value)
      ? { value: `#${value.replace('#', '').toLowerCase()}` }
      : { issues: [{ message: 'needs a hex color like #ff8800' }] }
  }
}

test('min and max', () => {
  const args = defineArgs({ limit: arg.int().min(1).max(10) })

  assert.equal(args.parse('--limit 10').limit, 10)
  assert.throws(() => args.parse('--limit 0'), { message: '--limit must be at least 1 (got "0")' })
  assert.throws(() => args.parse('--limit 11'), { message: '--limit must be at most 10 (got "11")' })
})

test('check with a fixed or computed message', () => {
  const args = defineArgs({
    key: arg.string().check(key => /^[\w-]+$/.test(key), 'letters, digits and hyphens only'),
    size: arg.int().check(size => size % 2 === 0, size => `${size} is odd`)
  })

  assert.throws(() => args.parse('--key "a b"'), { message: '--key: letters, digits and hyphens only (got "a b")' })
  assert.throws(() => args.parse('--size 3'), { message: '--size: 3 is odd (got "3")' })
})

test('pipe through a function', () => {
  const args = defineArgs({
    when: arg.string().pipe(value => {
      if (value !== 'today') {
        throw new Error('only today works')
      }

      return 0
    })
  })

  assert.equal(args.parse('--when today').when, 0)
  assert.throws(() => args.parse('--when tomorrow'), { message: '--when: only today works (got "tomorrow")' })
})

test('pipe through a standard schema', () => {
  const args = defineArgs({ color: arg.string().pipe(hexColor).alias('c') })

  assert.equal(args.parse('-c FF8800').color, '#ff8800')
  assert.throws(() => args.parse('-c red'), { code: 'invalid_value', message: '-c: needs a hex color like #ff8800 (got "red")' })
})

test('function-shaped standard schemas are treated as schemas', () => {
  const schema = Object.assign(() => 'called as a function', { '~standard': hexColor['~standard'] })
  const args = defineArgs({ color: arg.string().pipe(schema) })

  assert.equal(args.parse('--color 00ff00').color, '#00ff00')
})

test('async schemas are refused', () => {
  const schema = { '~standard': { version: 1, vendor: 'test', validate: async value => ({ value }) } }
  const args = defineArgs({ color: arg.string().pipe(schema) })

  assert.throws(() => args.parse('--color x'), TypeError)
})

test('steps run on every list item', () => {
  const args = defineArgs({ sizes: arg.int().list().min(1) })

  assert.deepEqual(args.parse('--sizes 1,2'), { sizes: [1, 2] })
  assert.throws(() => args.parse('--sizes 1,0'), { message: '--sizes must be at least 1 (got "0")' })
})

test('steps run on text', () => {
  const args = defineArgs({ body: arg.text().check(body => body.length <= 5, 'too long') })

  assert.throws(() => args.parse('hello world'), { message: '<body>: too long (got "hello world")' })
})

test('safeParse returns the error instead of throwing', () => {
  const args = defineArgs({ limit: arg.int() })

  assert.deepEqual(args.safeParse('--limit 3'), { ok: true, value: { limit: 3 } })

  const result = args.safeParse('--limit x')

  assert.equal(result.ok, false)
  assert.equal(result.error.code, 'invalid_value')
})

test('safeParse still throws bugs', () => {
  const args = defineArgs({ x: arg.string().check(() => { throw new RangeError('bug') }, 'never') })

  assert.throws(() => args.safeParse('--x y'), RangeError)
})
