import { test } from 'node:test'
import assert from 'node:assert/strict'

import { tokenize } from '../lib/index.js'

const values = input => tokenize(input).map(token => token.value)

test('splits on any whitespace and keeps positions', () => {
  assert.deepEqual(tokenize('a  bc\n\td'), [
    { raw: 'a', value: 'a', start: 0, end: 1, quoted: false },
    { raw: 'bc', value: 'bc', start: 3, end: 5, quoted: false },
    { raw: 'd', value: 'd', start: 7, end: 8, quoted: false }
  ])
})

test('groups quoted words with straight and phone quotes', () => {
  assert.deepEqual(values('"new york" x'), ['new york', 'x'])
  assert.deepEqual(values("'new york' x"), ['new york', 'x'])
  assert.deepEqual(values('“new york” x'), ['new york', 'x'])
  assert.deepEqual(values('”new york” x'), ['new york', 'x'])
  assert.deepEqual(values('„new york“ x'), ['new york', 'x'])
  assert.deepEqual(values('«new york» x'), ['new york', 'x'])
  assert.deepEqual(values('‘new york’ x'), ['new york', 'x'])
})

test('marks quoted words so they never become flags', () => {
  const [token] = tokenize('"--limit"')

  assert.equal(token.value, '--limit')
  assert.equal(token.quoted, true)
})

test('opens a quote right after an equals sign', () => {
  const [token] = tokenize('--city="new york"')

  assert.equal(token.value, '--city=new york')
  assert.equal(token.raw, '--city="new york"')
  assert.equal(token.quoted, false)
})

test('leaves apostrophes inside words alone', () => {
  assert.deepEqual(values("don't stop"), ["don't", 'stop'])
  assert.deepEqual(values("'don't stop' now"), ["don't stop", 'now'])
})

test('a backslash escapes the closing quote and itself inside quotes', () => {
  assert.deepEqual(values('"say \\"hi\\"" x'), ['say "hi"', 'x'])
  assert.deepEqual(values("'don\\'t' x"), ["don't", 'x'])
  assert.deepEqual(values('"a\\\\" b'), ['a\\', 'b'])
  assert.deepEqual(values('"C:\\temp" x'), ['C:\\temp', 'x'])
  assert.deepEqual(values('a\\"b'), ['a\\"b'])
  assert.equal(tokenize('"say \\"hi\\""')[0].raw, '"say \\"hi\\""')
})

test('keeps an unclosed quote as a literal character', () => {
  assert.deepEqual(values('"hello world'), ['"hello', 'world'])
})

test('quotes close before punctuation and open after commas', () => {
  assert.deepEqual(values('"a b",c,"d e"'), ['a b,c,d e'])
  assert.deepEqual(values('"hi", she said'), ['hi,', 'she', 'said'])
})

test('quotes can span lines', () => {
  assert.deepEqual(values('"a\nb" c'), ['a\nb', 'c'])
})
