import type { Turn } from './books'

export type SourceRef = { quote: string; offset: number }
export type Location = { ch: number; quote?: string; offset?: number }
export type Card = Location & { id: string; front: string; back: string; mastered: boolean }

function nearest(text: string, part: string, offset: number) {
  const before = text.lastIndexOf(part, offset)
  const after = text.indexOf(part, offset)
  if (before < 0) return after
  return after < 0 || offset - before <= after - offset ? before : after
}

// Only allow continuous, verbatim spans inside the material supplied for this turn.
export function verifySources(
  answer: string,
  text: string,
  context: string,
  selection: string,
  offset: number,
) {
  const spans = [selection.slice(0, 4500), ...context.split('\n…\n')]
    .filter(Boolean)
    .map((part) => ({
      part,
      start: nearest(text, part, offset),
    }))
    .filter((s) => s.start >= 0)
  const sources: SourceRef[] = []
  const prose = answer.replace(/(?:^|\n)(~~~|\x60\x60\x60)[^\n]*\n[\s\S]*?\n\1/g, '')
  for (const match of prose.matchAll(
    /「([^」\n]{4,180})」|“([^”\n]{4,180})”|"([^"\n]{4,180})"|^>\s+(.{4,180})$/gm,
  )) {
    const quote = (match[1] || match[2] || match[3] || match[4]).trim()
    if (quote.length < 4 || sources.some((s) => s.quote === quote)) continue
    for (const { part, start } of spans) {
      const at = nearest(part, quote, Math.max(0, offset - start))
      if (at < 0) continue
      sources.push({ quote, offset: start + at })
      break
    }
    if (sources.length === 3) break
  }
  return sources
}

export function parseCard(raw: string) {
  let pair
  try {
    pair = JSON.parse(raw.trim().replace(/^~~~(?:json)?\s*|^```(?:json)?\s*|\s*(?:~~~|```)$/gi, ''))
  } catch {
    throw Error('模型返回的卡片格式不完整，请重新生成。')
  }
  if (
    typeof pair?.front !== 'string' ||
    typeof pair?.back !== 'string' ||
    !pair.front.trim() ||
    !pair.back.trim() ||
    pair.front.length > 300 ||
    pair.back.length > 1800
  )
    throw Error('卡片内容为空或过长，请重试。')
  return { front: pair.front.trim(), back: pair.back.trim() }
}

export function cardInput(turn: Turn) {
  return { task: 'card', question: turn.question.slice(0, 3500), answer: turn.answer.slice(0, 12000) }
}

export function cardMarkdown(cards: Card[], chapters: { title: string }[]) {
  return cards
    .map((c, i) =>
      [
        '### ' + (i + 1) + '. ' + c.front,
        (chapters[c.ch]?.title || '') + ' · ' + (c.mastered ? '已掌握' : '待复习'),
        c.back,
        c.quote ? '> ' + c.quote.replaceAll('\n', '\n> ') : '',
      ]
        .filter(Boolean)
        .join('\n\n'),
    )
    .join('\n\n')
}
