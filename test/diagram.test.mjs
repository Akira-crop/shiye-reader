import test from 'node:test'
import assert from 'node:assert/strict'
import { diagramToken } from '../src/diagram.ts'

const chart = '<svg viewBox="0 0 360 480" width="100%">\n<g><text>静态图</text></g></svg>'
test('a raw SVG ends before the following Markdown or second diagram', () => {
  assert.deepEqual(diagramToken(chart + '\n说明\n' + chart, false), { raw: chart, source: chart })
  const nested = '<svg>' + chart + '</svg>'
  assert.equal(diagramToken(nested + ' next', false).source, nested)
})
test('recognizes entity-escaped diagrams and XML declarations', () => {
  const escaped = chart.replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
  assert.deepEqual(diagramToken(escaped, false), { raw: escaped, source: chart })
  const xml = '<?xml version="1.0"?>\n' + chart
  assert.equal(diagramToken(xml, false).source, xml)
})
test('only consume SVG openings, including incomplete streaming diagrams', () => {
  assert.equal(diagramToken('<svg ', true).raw, '<svg ')
  assert.equal(diagramToken(chart.slice(0, -6), false).source, chart.slice(0, -6))
  for (const sample of ['<svg-icon>', '<div>', '普通文字', '<script>', '<svg> 这个标签'])
    assert.equal(diagramToken(sample, false), undefined)
})
