// Decode incrementally: a network read can split a UTF-8 character or contain many events.
export async function readAnswer(response: Response, update: (answer: string) => void) {
  if (!response.ok) throw Error((await response.text()) || '请求失败，请重试。')
  if (!response.headers.get('content-type')?.includes('application/x-ndjson')) {
    const text = await response.text()
    if (!text.trim()) throw Error('没有收到回答，请重试。')
    return text
  }
  if (!response.body) throw Error('浏览器未提供响应流。')
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
  let buffer = '',
    answer = ''
  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      buffer += value
      const lines = buffer.split('\n')
      buffer = lines.pop()!
      for (const line of lines) {
        if (!line.trim()) continue
        let event
        try {
          event = JSON.parse(line)
        } catch {
          throw Error('响应格式异常，请重试。')
        }
        if (event.error) throw Error(event.error)
        if (event.done) {
          if (!answer.trim()) throw Error('模型没有返回内容。')
          return answer
        }
        if (typeof event.delta === 'string') answer += event.delta
        else if (typeof event.replace === 'string') answer = event.replace
        else continue
        update(answer)
      }
    }
    throw Error('连接已断开，回答未完成。')
  } finally {
    reader.cancel().catch(() => {})
    reader.releaseLock()
  }
}
