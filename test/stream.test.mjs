import test from 'node:test'
import assert from 'node:assert/strict'
import { readAnswer } from '../src/stream.ts'
import { EventEmitter } from 'node:events'
import { PassThrough } from 'node:stream'
import { runCodex, readChatStream } from '../teacher.mjs'
import { readingData } from '../src/context.ts'

function fragmented(text) {
  return new Response(
    new ReadableStream({
      start(controller) {
        for (const byte of new TextEncoder().encode(text)) controller.enqueue(Uint8Array.of(byte))
        controller.close()
      },
    }),
    { headers: { 'Content-Type': 'application/x-ndjson' } },
  )
}
test('reader decodes split UTF-8 and authoritative replacements', async () => {
  const chunks = []
  const stream = fragmented('{"delta":"你"}\n{"delta":"好"}\n{"replace":"你好！"}\n{"done":true}\n')
  assert.equal(await readAnswer(stream, (s) => chunks.push(s)), '你好！')
  assert.deepEqual(chunks, ['你', '你好', '你好！'])
})
test('missing terminator and remote errors preserve partial text', async () => {
  for (const [trailer, re] of [
    ['', /断开/],
    ['{"error":"超时"}\n', /超时/],
  ]) {
    let partial = ''
    await assert.rejects(
      readAnswer(fragmented('{"delta":"部分"}\n' + trailer), (s) => (partial = s)),
      re,
    )
    assert.equal(partial, '部分')
  }
  const data = readingData(
    { title: 'demo', chapters: [{ title: '一' }] },
    0,
    '',
    '',
    [{ ch: 0, question: '?', answer: '部分', interrupted: true }],
    false,
  )
  assert.deepEqual(data.history, [])
})
test('SSE ignores reasoning fields, handles split Unicode and comments', async () => {
  const chunks = []
  const response = fragmented(
    ': ping\r\n\r\ndata: {"choices":[{"delta":{"reasoning_content":"ignored"}}]}\n\ndata: {"choices":[{"delta":{"content":"开"}}]}\r\n\r\ndata: {"choices":[{"delta":{"content":"始"}}]}\n\ndata: [DONE]\n\n',
  )
  assert.equal(await readChatStream(response, (s) => chunks.push(s)), '开始')
  assert.deepEqual(chunks, ['开', '开始'])
})
test('SSE distinguishes incomplete data from a normal stop', async () => {
  const data = 'data: {"choices":[{"delta":{"content":"A"}}]}\n\n'
  await assert.rejects(
    readChatStream(fragmented(data), () => {}),
    /中断/,
  )
  await assert.rejects(
    readChatStream(fragmented(data + 'data: {"error":{}}\n\n'), () => {}),
    /中断/,
  )
  assert.equal(
    await readChatStream(fragmented(data + 'data: {"choices":[{"finish_reason":"stop"}]}\n\n'), () => {}),
    'A',
  )
})
function session() {
  const child = Object.assign(new EventEmitter(), {
    stdin: new PassThrough(),
    stdout: new PassThrough(),
    stderr: new PassThrough(),
  })
  const requests = [],
    chunks = [],
    controller = new AbortController()
  child.stdin.on('data', (line) => requests.push(JSON.parse(line)))
  const result = runCodex(child, 'example', { model: 'example', effort: 'medium' }, controller.signal, (s) =>
    chunks.push(s),
  )
  const send = (data) => child.stdout.write(JSON.stringify(data) + '\n')
  send({ id: 1, result: {} })
  send({ id: 2, result: { thread: { id: 'test' } } })
  send({ id: 3, result: { turn: { id: 'one' } } })
  return {
    requests,
    chunks,
    result,
    controller,
    emit: (method, params) => send({ method, params: { threadId: 'test', ...params } }),
  }
}
test('Codex streams assistant events only and reconciles final text', async () => {
  const { requests, chunks, result, emit } = session()
  assert.deepEqual(
    requests.map((r) => r.method),
    ['initialize', 'initialized', 'thread/start', 'turn/start'],
  )
  assert.equal(requests[2].params.ephemeral, true)
  assert.equal(requests[3].params.effort, 'medium')
  emit('item/reasoning/textDelta', { delta: 'ignored' })
  emit('item/agentMessage/delta', { threadId: 'elsewhere', delta: 'ignored' })
  emit('item/agentMessage/delta', { itemId: 'i', delta: 'A' })
  emit('item/agentMessage/delta', { itemId: 'i', delta: 'B' })
  assert.deepEqual(chunks, ['A', 'AB'])
  emit('item/completed', { item: { type: 'agentMessage', id: 'i', text: 'ABC' } })
  emit('turn/completed', { turn: { status: 'completed' } })
  assert.equal(await result, 'ABC')
  assert.deepEqual(chunks, ['A', 'AB', 'ABC'])
})
test('stop sends turn/interrupt and suppresses further deltas', async () => {
  const { controller, result, requests, chunks, emit } = session()
  controller.abort()
  await assert.rejects(result, /停止/)
  assert.equal(requests.at(-1).method, 'turn/interrupt')
  emit('item/agentMessage/delta', { delta: 'ignored' })
  assert.deepEqual(chunks, [])
})
