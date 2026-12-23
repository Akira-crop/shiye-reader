import test from 'node:test'
import assert from 'node:assert/strict'
import { branch, changeChat, conversations, searchChats, titleOf } from '../src/history.ts'
import { verifySources, parseCard, cardInput, cardMarkdown } from '../src/study.ts'

const quote = '两段鸟鸣之间的停顿'
const text = '清晨。' + quote + '很重要。\n正文以外的句子。' + quote + '也可以记录。'
const q = { ch: 0, question: '为什么？', answer: '先听再看', quote }
test('citations stay within supplied excerpts and never match a paraphrase', () => {
  const question = '「两段鸟鸣之间的停顿」和“正文以外的句子”以及「两段鸣唱之间的暂停」'
  const refs = verifySources(question, text, text.slice(0, 16), '', 0)
  assert.deepEqual(refs, [{ quote, offset: 3 }])
  assert.deepEqual(verifySources(question, text, '', quote, text.lastIndexOf(quote)), [
    { quote, offset: text.lastIndexOf(quote) },
  ])
  assert.deepEqual(verifySources('「正文以外的句子」', text, '', quote, 3), [])
})
test('references cannot bridge sampled segments or use code examples', () => {
  const context = '清晨。两段鸟鸣\n…\n之间的停顿很重要。'
  assert.deepEqual(verifySources('「' + quote + '」', text, context, '', 0), [])
  assert.deepEqual(verifySources('~~~\n「' + quote + '」\n~~~', text, text, '', 0), [])
  assert.equal(verifySources('「' + quote + '」和“' + quote + '”', text, text, '', 0).length, 1)
})
test('a renamed and pinned legacy chat remains searchable and branch preserves only the prefix', () => {
  const records = [q, { ...q, question: '再说说。' }, { ...q, thread: 'second' }]
  const next = changeChat(records, 'legacy', { chatTitle: '声音地图', pinned: true })
  const chats = conversations(next)
  assert.equal(chats[0].id, 'legacy')
  assert.equal(titleOf(chats[0].turns), '声音地图')
  assert.equal(searchChats(chats, [], '声音地图').length, 1)
  const fork = branch(chats[0].turns, 0, 'new')
  assert.equal(fork.length, 1)
  assert.equal(fork[0].pinned, false)
  assert.equal(fork[0].thread, 'new')
  assert.equal(records[0].chatTitle, undefined)
  assert.equal(next[0].pinned, true)
})
test('generation sends only the selected question and answer, cards require nonempty sides', () => {
  assert.deepEqual(cardInput({ ...q, thread: 'test', sources: [{ quote, offset: 0 }] }), {
    task: 'card',
    question: q.question,
    answer: q.answer,
  })
  const pair = parseCard('~~~json\n{"front":" 问 ","back":"答","ignored":true}\n~~~')
  assert.deepEqual(pair, { front: '问', back: '答' })
  for (const bad of ['null', 'bad', '{"front":" ","back":"B"}', '{"front":"A","back":[]}'])
    assert.throws(() => parseCard(bad))
  const md = cardMarkdown([{ ...pair, mastered: true, ch: 0, id: 'x', quote }], [{ title: '第一章' }])
  for (const snippet of ['问', '答', quote, '第一章', '已掌握']) assert.ok(md.includes(snippet))
})
