// Keep the excerpt policy independent of both the renderer and the AI provider.
export function excerpt(
  text: string,
  quote: string,
  question: string,
  offset: number,
  local: boolean,
  shortcut: boolean,
) {
  const overview =
    shortcut || /(?:总结|概括|梳理|归纳|要点|考考|出题|小结|本章|这一章|全章|整章)/.test(question)
  const limit = quote ? 2200 : local ? 4500 : overview ? 16000 : 6500
  if (text.length <= limit) return { context: text, scope: quote ? '选文及本章' : '全章' }
  if (overview && !quote) {
    const chunks = 10
    const context = Array.from({ length: chunks }, (_, i) => {
      const a = Math.floor((i * (text.length - limit / chunks)) / (chunks - 1))
      return text.slice(a, a + limit / chunks)
    }).join('\n…\n')
    return { context, scope: '全章分段节选' }
  }
  const index = quote ? text.indexOf(quote, Math.max(0, offset - 1000)) : -1
  const point = index < 0 ? offset : index
  const start = Math.max(0, Math.min(text.length - limit, point - Math.floor(limit * 0.35)))
  return { context: text.slice(start, start + limit), scope: quote ? '选文及附近段落' : '当前位置附近' }
}
