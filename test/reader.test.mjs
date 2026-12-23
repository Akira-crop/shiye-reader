import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { mkdtemp, writeFile, unlink, rmdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { excerpt, readingData } from '../src/context.ts'
import { ask, codexModels, codexOptions } from '../teacher.mjs'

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
test('only the selected passage is attached in selection-only mode', () => {
  const book = { title: '标题', chapters: [{ title: '章节' }] }
  const history = [{ ch: 0, question: '提问', answer: '回答', quote: '上一段' }]
  assert.deepEqual(readingData(book, 0, '选文', '上下文', history, true), { quote: '选文' })
  assert.equal(readingData(book, 0, '选文', '上下文', history, false).history[0].回答, '回答')
})
test('model picker only exposes visible models and checks efforts before launching Codex', async (t) => {
  const previous = process.env.CODEX_HOME
  const folder = await mkdtemp(join(tmpdir(), 'shiye-model-test-'))
  const file = join(folder, 'models_cache.json')
  t.after(async () => {
    if (previous === undefined) delete process.env.CODEX_HOME
    else process.env.CODEX_HOME = previous
    await unlink(file).catch(() => {})
    await rmdir(folder)
  })
  process.env.CODEX_HOME = folder
  assert.deepEqual(await codexModels(), [])
  assert.deepEqual(await codexOptions(), {})
  assert.deepEqual(await codexOptions('example'), { model: 'example' })
  await assert.rejects(codexOptions('--help'))
  const model = {
    slug: 'example',
    display_name: 'Example',
    visibility: 'list',
    default_reasoning_level: 'low',
    supported_reasoning_levels: [{ effort: 'low' }, { effort: 'medium' }],
    model_messages: 'not for the browser',
  }
  await writeFile(
    file,
    JSON.stringify({ identity: 'sample', models: [model, { ...model, slug: 'hidden', visibility: 'hide' }] }),
  )
  assert.deepEqual(await codexModels(), [
    { id: 'example', name: 'Example', efforts: ['low', 'medium'], defaultEffort: 'low' },
  ])
  assert.deepEqual(await codexOptions('example', 'medium'), { model: 'example', effort: 'medium' })
  await assert.rejects(codexOptions('hidden', 'low'))
  await assert.rejects(codexOptions('example', 'ultra'))
  await assert.rejects(codexOptions('example', 'invalid'))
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
    assert.equal(received.body.stream, true)
    assert.equal(received.url, '/v1/chat/completions')
    const data = JSON.parse(received.body.messages[1].content)
    assert.equal(data.选中内容, '选文')
    assert.deepEqual(data.对话记录, ['历史'])
    assert.equal(data.读者问题, '问题')
    await ask(
      {
        task: 'card',
        provider: 'api',
        question: '问题',
        answer: '回答',
        title: '书名',
        chapter: '第一章',
        quote: '选文',
        context: '额外内容',
        history: ['历史'],
      },
      new AbortController().signal,
    )
    assert.deepEqual(JSON.parse(received.body.messages[1].content), { 提问: '问题', 回答: '回答' })
    assert.match(received.body.messages[0].content, /front 和 back/)
  } finally {
    server.close()
  }
})
