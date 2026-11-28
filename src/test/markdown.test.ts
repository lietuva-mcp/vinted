import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fields, heading, link, quoted, sourceLine, table } from '#site/markdown'

test("a table cell's pipe and line breaks are escaped, so they cannot break its row", () => {
  assert.equal(
    table(['A', 'B'], [['x | y', 'one\n two\r\nthree']]),
    '| A | B |\n| --- | --- |\n| x \\| y | one two three |',
  )
})

test('a value the source left out is a dash, in a table cell or a label line', () => {
  assert.equal(table(['A', 'B'], [['x', ' ']]), '| A | B |\n| --- | --- |\n| x | — |')
  assert.equal(
    fields([
      ['Brand', 'Galaxy'],
      ['Condition', ''],
    ]),
    '**Brand:** Galaxy\n**Condition:** —',
  )
})

test("someone's own text is quoted line by line, so none of it reads as the answer's own", () => {
  assert.equal(quoted('Hello\n\n## Not a heading'), '> Hello\n>\n> ## Not a heading')
  assert.equal(quoted(' \n '), '—')
})

test('a heading is one line', () => {
  assert.equal(heading('Galaxy\n MT16'), '## Galaxy MT16')
})

test("a link's parentheses and spaces are encoded, so they cannot end it early", () => {
  assert.equal(link('https://example.com/a (b)'), '[open](https://example.com/a%20%28b%29)')
})

test('the source line names the source and the day it was read', () => {
  assert.equal(
    sourceLine('example.com, public pages', new Date('2026-11-28T23:30:00Z')),
    '_Source: example.com, public pages, read 2026-11-28._',
  )
})
