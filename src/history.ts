import type { Turn } from './books'

export type Conversation = { id: string; turns: Turn[] }

// Older versions kept one flat list per book. Leave those entries intact.
export function threadOf(turn: Turn) {
  return turn.thread ?? 'legacy'
}
export function titleOf(turns: Turn[]) {
  return turns[0]?.chatTitle || turns[0]?.question
}
export function changeChat(records: Turn[], id: string, patch: Pick<Turn, 'chatTitle' | 'pinned'>) {
  const first = records.findIndex((t) => threadOf(t) === id)
  return records.map((turn, i) => (i === first ? { ...turn, ...patch } : turn))
}
export function branch(turns: Turn[], index: number, id: string) {
  return turns.slice(0, index + 1).map((turn, i) => ({
    ...turn,
    thread: id,
    chatTitle: i === 0 ? '分支 · ' + turns[index].question.slice(0, 40) : undefined,
    pinned: false,
  }))
}

export function conversations(records: Turn[]) {
  const byId = new Map<string, Conversation>()
  for (const turn of records) {
    const id = threadOf(turn)
    const chat = byId.get(id) ?? { id, turns: [] as Turn[] }
    chat.turns.push(turn)
    byId.delete(id)
    byId.set(id, chat)
  }
  return Array.from(byId.values())
    .reverse()
    .sort((a, b) => Number(!!b.turns[0].pinned) - Number(!!a.turns[0].pinned))
}

export function searchChats(chats: Conversation[], chapters: { title: string }[], query: string) {
  const term = query.trim().toLowerCase()
  return chats.flatMap(({ id, turns }) => {
    const results: { id: string; index: number; turn: Turn; preview: string }[] = []
    if (!term) return results
    for (let index = turns.length - 1; index >= 0; index--) {
      const turn = turns[index]
      const field = [turn.question, turn.chatTitle, turn.quote, turn.answer, chapters[turn.ch]?.title].find(
        (s) => s?.toLowerCase().includes(term),
      )
      if (!field) continue
      const start = Math.max(0, field.toLowerCase().indexOf(term) - 18)
      const preview =
        field === turn.question
          ? turn.answer.slice(0, 100)
          : (start ? '…' : '') + field.slice(start, start + 110)
      results.push({ id, index, turn, preview })
    }
    return results
  })
}
