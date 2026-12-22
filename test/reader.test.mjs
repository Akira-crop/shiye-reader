import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { excerpt } from '../src/context.ts'
import { ask } from '../teacher.mjs'

const text = '开头' + '上'.repeat(18000) + '中间' + '下'.repeat(18000) + '结尾'
test('short chapters are passed in full', () => {
  assert.deepEqual(excerpt('短文', '', '解释一下', 0, false, false), { context: '短文', scope: '全章' })
})
test('a highlighted passage takes priority over an overview prompt', () => {
  const { context } = excerpt(text, '中间', '总结这句话', 17800, false, false)
  assert.equal(context.length, 2200)
  assert.ok(context.includes('中间') && !context.includes('开头'))
})
test('long chapter summaries include beginning and end', () => {
  for (const shortcut of [false, true]) {
    const { context } = excerpt(text, '', shortcut ? '出三道题' : '总结本章', 0, false, shortcut)
    assert.ok(context.startsWith('开头') && context.endsWith('结尾'))
    assert.equal(context.split('\n…\n').length, 10)
  }
})
test('current reading context is bounded even at the end', () => {
  const { context } = excerpt(text, '', '请解释', text.length, true, false)
  assert.equal(context.length, 4500)
  assert.ok(context.endsWith('结尾'))
})
test('custom service receives question, selection and history', async () => {
  let received
  const server = createServer(async (req, res) => {
    let body = ''
    for await (const chunk of req) body += chunk
    received = { url: req.url, body: JSON.parse(body) }
    res.end(JSON.stringify({ choices: [{ message: { content: '模拟回答' } }] }))
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  try {
    process.env.AI_BASE_URL = 'http://127.0.0.1:' + server.address().port + '/v1/'
    process.env.AI_MODEL = 'test'
    process.env.AI_API_KEY = 'dummy'
    const reply = await ask(
      { provider: 'api', question: '问题', quote: '选文', history: ['历史'] },
      new AbortController().signal,
    )
    assert.equal(reply, '模拟回答')
    assert.equal(received.url, '/v1/chat/completions')
    const data = JSON.parse(received.body.messages[1].content)
    assert.equal(data.选中内容, '选文')
    assert.deepEqual(data.对话记录, ['历史'])
    assert.equal(data.读者问题, '问题')
  } finally {
    server.close()
  }
})
