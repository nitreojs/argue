import { test } from 'node:test'
import assert from 'node:assert/strict'

import { arg, ArgsError, defineArgs } from '../lib/index.js'

test('positionals fill in declared order, flags can go anywhere', () => {
  const args = defineArgs({
    amount: arg.number().positional(),
    currency: arg.string().positional(),
    round: arg.bool().alias('r')
  })

  assert.deepEqual(args.parse('5 -r usd'), { amount: 5, currency: 'usd', round: true })
})

test('a positional can also be given as a flag', () => {
  const args = defineArgs({
    amount: arg.number().positional(),
    currency: arg.string().positional()
  })

  assert.deepEqual(args.parse('--amount 5 usd'), { amount: 5, currency: 'usd' })
  assert.deepEqual(args.parse('usd --amount 5'), { amount: 5, currency: 'usd' })
})

test('rest joins the remaining words', () => {
  const args = defineArgs({ query: arg.string().rest(), sites: arg.string().list().alias('s') })

  assert.deepEqual(args.parse('cute -s a cats'), { query: 'cute cats', sites: ['a'] })
  assert.deepEqual(args.parse('-s a'), { query: undefined, sites: ['a'] })
})

test('a list rest keeps each word', () => {
  const args = defineArgs({ files: arg.string().list().rest() })

  assert.deepEqual(args.parse('a b,c d'), { files: ['a', 'b', 'c', 'd'] })
})

test('positionals after the rest are filled from the end', () => {
  const args = defineArgs({
    sources: arg.string().list().rest(),
    target: arg.string().positional()
  })

  assert.deepEqual(args.parse('a b c'), { sources: ['a', 'b'], target: 'c' })
  assert.deepEqual(args.parse('c'), { sources: undefined, target: 'c' })
})

test('match picks words by shape, in any order', () => {
  const args = defineArgs({
    time: arg.string().alias('t').positional({ match: /^\d{1,2}:\d{2}$/g }),
    day: arg.string().alias('d').positional()
  })

  assert.deepEqual(args.parse('tomorrow 18:30'), { time: '18:30', day: 'tomorrow' })
  assert.deepEqual(args.parse('18:30 tomorrow'), { time: '18:30', day: 'tomorrow' })
  assert.deepEqual(args.parse('tomorrow'), { time: undefined, day: 'tomorrow' })
  assert.deepEqual(args.parse('-t 18:30 -d tomorrow'), { time: '18:30', day: 'tomorrow' })
})

test('extra words fail', () => {
  const args = defineArgs({ day: arg.string().positional() })

  assert.throws(() => args.parse('a b'), { code: 'unexpected_argument', message: 'unexpected argument "b"' })
})

test('extra words right after a string flag suggest quotes', () => {
  const args = defineArgs({ query: arg.string().alias('q'), limit: arg.int() })

  assert.throws(() => args.parse('-q cute cats'), {
    code: 'unexpected_argument',
    message: 'unexpected argument "cats", wrap values with spaces in quotes: -q "cute cats"'
  })

  assert.throws(() => args.parse('--limit 5 cats'), { message: 'unexpected argument "cats"' })
})

test('required positionals', () => {
  const args = defineArgs({ amount: arg.number().positional().required() })

  assert.throws(() => args.parse(''), { code: 'missing_required', message: 'missing <amount>' })
})

test('bad positional values name the slot', () => {
  const args = defineArgs({ amount: arg.number().positional() })

  assert.throws(() => args.parse('abc'), error => {
    assert.ok(error instanceof ArgsError)
    assert.equal(error.message, '<amount> needs a number (got "abc")')
    assert.deepEqual(error.span, { start: 0, end: 3 })

    return true
  })
})

test('text keeps the original text', () => {
  const args = defineArgs({ yes: arg.bool(), body: arg.text() })

  assert.deepEqual(args.parse('--yes  "quoted"   words\n\n  and lines'), {
    yes: true,
    body: '"quoted"   words\n\n  and lines'
  })
})

test('text closes the gap where a flag was cut out', () => {
  const args = defineArgs({ yes: arg.bool(), body: arg.text() })

  assert.equal(args.parse('what is --yes this').body, 'what is this')
  assert.equal(args.parse('line one --yes\nline two').body, 'line one\nline two')
  assert.equal(args.parse('line one\n--yes more').body, 'line one\nmore')
})

test('text after single positionals', () => {
  const args = defineArgs({ title: arg.string().positional(), body: arg.text() })

  assert.deepEqual(args.parse('shopping milk, eggs\nbread'), { title: 'shopping', body: 'milk, eggs\nbread' })
})
