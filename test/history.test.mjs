import test from 'node:test'
import assert from 'node:assert/strict'
import { conversations, searchChats, threadOf } from '../src/history.ts'
import { readingData } from '../src/context.ts'

const chapters = [{ title: '清晨的声音' }, { title: '城市公园' }]
const first = { ch: 0, question: '如何记录？', answer: '使用 Markdown 表格。', quote: '从家门口开始。' }
const second = { ch: 1, question: '另一条记录', answer: '划分区域。', thread: 'park' }
const third = { ch: 1, question: '再给一个例子', answer: '比较两个地点。', thread: 'legacy' }

test('legacy turns are grouped without mutating stored data; latest activity comes first', () => {
  const records = [first, second, third]
  const chats = conversations(records)
  assert.deepEqual(chats, [
    { id: 'legacy', turns: [first, third] },
    { id: 'park', turns: [second] },
  ])
  assert.equal(first.thread, undefined)
  assert.deepEqual(
    records.filter((t) => threadOf(t) !== 'legacy'),
    [second],
  )
})

test('search matches answer, quote, question and chapter, preserving each turn index', () => {
  const chats = conversations([first, second, third])
  const search = (q) => searchChats(chats, chapters, q).map((hit) => [hit.id, hit.index])
  assert.deepEqual(search('  mARKdown  '), [['legacy', 0]])
  assert.deepEqual(search('家门口'), [['legacy', 0]])
  assert.deepEqual(search('另一条'), [['park', 0]])
  assert.deepEqual(search('公园'), [
    ['legacy', 1],
    ['park', 0],
  ])
  assert.deepEqual(search('没找到'), [])
})

test('a resumed conversation excludes other threads from model history', () => {
  const chats = conversations([first, second, third])
  const context = readingData({ title: '习作', chapters }, 1, '', '', chats[0].turns, false)
  assert.deepEqual(
    context.history.map((t) => t.提问),
    [first.question, third.question],
  )
})
