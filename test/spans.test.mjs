import { test } from 'node:test'
import assert from 'node:assert/strict'

import { arg, defineArgs, remapRanges } from '../lib/index.js'

const translate = defineArgs({
  tags: arg.string().list().alias('t'),
  quiet: arg.bool().alias('q'),
  text: arg.text()
}, { flags: 'edges', unknown: 'text' })

test('spans point at where each value came from', () => {
  const { spans } = translate.parseFull('--t a,b hello --q')

  assert.deepEqual(spans, {
    tags: [{ start: 4, end: 7 }],
    quiet: [{ start: 14, end: 17 }],
    text: [{ start: 8, end: 13 }]
  })
})

test('offset shifts every span', () => {
  const { spans } = translate.parseFull('hello', { offset: 4 })

  assert.deepEqual(spans.text, [{ start: 4, end: 9 }])
})

test('error spans are shifted too', () => {
  const args = defineArgs({ limit: arg.int() })

  assert.throws(() => args.parse('--limit x', { offset: 10 }), { span: { start: 18, end: 19 } })
})

test('remapRanges moves formatting into the text value', () => {
  const message = '.tr --t x make *this* bold --q'
  const offset = '.tr '.length
  const { value, spans } = translate.parseFull(message.slice(offset), { offset })
  const bold = { type: 'bold', offset: message.indexOf('*this*'), length: 6 }
  const [moved] = remapRanges([bold], spans.text)

  assert.equal(value.text, 'make *this* bold')
  assert.equal(value.text.slice(moved.offset, moved.offset + moved.length), '*this*')
  assert.equal(moved.type, 'bold')
})

test('remapRanges trims ranges that cross a cut and drops ranges inside one', () => {
  const pieces = [{ start: 0, end: 5 }, { start: 10, end: 15 }]

  assert.deepEqual(remapRanges([
    { offset: 3, length: 9 },
    { offset: 6, length: 2 },
    { offset: 12, length: 10 }
  ], pieces), [
    { offset: 3, length: 4 },
    { offset: 7, length: 3 }
  ])
})

test('flags cut from the middle of text keep formatting aligned', () => {
  const args = defineArgs({ quiet: arg.bool().alias('q'), text: arg.text() })
  const message = 'a --q *b*'
  const { value, spans } = args.parseFull(message)
  const [moved] = remapRanges([{ offset: 6, length: 3 }], spans.text)

  assert.equal(value.text, 'a *b*')
  assert.equal(value.text.slice(moved.offset, moved.offset + moved.length), '*b*')
})
