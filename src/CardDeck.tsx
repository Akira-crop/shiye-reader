import { useState } from 'react'
import {
  ArrowLeft,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Pencil,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react'
import { downloadMarkdown, type Book } from './books'
import { cardMarkdown, type Card, type Location } from './study'

export function CardDeck({
  book,
  cards,
  initial,
  back,
  locate,
  change,
}: {
  book: Book
  cards: Card[]
  initial: string
  back: () => void
  locate: (where: Location) => void
  change: (id: string, next?: Card) => Promise<void>
}) {
  const [selected, select] = useState(initial)
  const [revealed, show] = useState(!!initial)
  const [draft, edit] = useState<Card>()
  const [query, search] = useState('')
  const [reviewOnly, filter] = useState(false)
  const [error, fail] = useState('')
  const [saving, lock] = useState(false)
  const remaining = cards.filter((c) => !c.mastered).length
  const matches = cards.filter(
    (c) =>
      (!reviewOnly || !c.mastered) &&
      [c.front, c.back, book.chapters[c.ch]?.title].some((s) =>
        s?.toLowerCase().includes(query.trim().toLowerCase()),
      ),
  )
  const index = matches.findIndex((c) => c.id === selected)
  const card = matches[index]
  function open(id: string) {
    edit(undefined)
    show(false)
    select(id)
    fail('')
  }
  function leave() {
    if (draft) edit(undefined)
    else if (card) open('')
    else back()
  }
  async function save(next?: Card) {
    if (saving) return
    lock(true)
    try {
      await change(card.id, next)
      edit(undefined)
      fail('')
      if (!next) open('')
      else if (reviewOnly && next.mastered) open(matches[index + 1]?.id || matches[index - 1]?.id || '')
    } catch {
      fail('保存失败，请检查浏览器存储空间。')
    } finally {
      lock(false)
    }
  }
  return (
    <section
      className="chat-history deck"
      aria-label="本书知识卡片"
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation()
          leave()
        }
      }}
    >
      <div className="history-head">
        <button title={draft ? '取消编辑' : card ? '返回卡片列表' : '返回对话'} onClick={leave}>
          <ArrowLeft size={18} />
        </button>
        <strong>知识卡片</strong>
        <div className="spacer" />
        {card ? (
          <small>
            {index + 1} / {matches.length}
          </small>
        ) : (
          <button
            disabled={!cards.length}
            className="new-chat"
            title="导出本书全部卡片"
            onClick={() =>
              downloadMarkdown(
                book,
                '知识卡片',
                '# ' + book.title + ' · 知识卡片\n\n' + cardMarkdown(cards, book.chapters),
              )
            }
          >
            <Download size={15} />
            导出
          </button>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      {card ? (
        <div className="card-detail" key={card.id}>
          <button className="card-source" onClick={() => locate(card)} title="回到书中">
            <BookOpen size={15} />
            <span>{book.chapters[card.ch]?.title}</span>
            <ChevronRight size={15} />
          </button>
          {draft ? (
            <form
              className="edit-card"
              onSubmit={(e) => {
                e.preventDefault()
                save({ ...draft, front: draft.front.trim(), back: draft.back.trim() })
              }}
            >
              <label>
                正面 · 问题
                <textarea
                  autoFocus
                  rows={3}
                  maxLength={300}
                  value={draft.front}
                  onChange={(e) => edit({ ...draft, front: e.target.value })}
                />
              </label>
              <label>
                背面 · 答案
                <textarea
                  rows={8}
                  maxLength={1800}
                  value={draft.back}
                  onChange={(e) => edit({ ...draft, back: e.target.value })}
                />
              </label>
              <button disabled={saving || !draft.front.trim() || !draft.back.trim()} className="new-chat">
                <Check size={16} />
                保存修改
              </button>
              <button type="button" onClick={() => edit(undefined)}>
                取消
              </button>
            </form>
          ) : (
            <>
              <article className="study-card">
                <small>正面 · 问题</small>
                <h3>{card.front}</h3>
                {revealed && (
                  <div className="card-back">
                    <small>背面 · 答案</small>
                    <p>{card.back}</p>
                    {card.quote && (
                      <button className="card-quote" onClick={() => locate(card)} title="定位并高亮原文">
                        {card.quote}
                      </button>
                    )}
                  </div>
                )}
                <button className="flip-card" aria-expanded={revealed} onClick={() => show(!revealed)}>
                  <RotateCcw size={14} />
                  {revealed ? '隐藏答案' : '翻面看答案'}
                </button>
              </article>
              <div className="card-nav">
                <button
                  disabled={index === 0 || saving}
                  onClick={() => open(matches[index - 1].id)}
                  title="上一张"
                >
                  <ChevronLeft size={18} />
                </button>
                <button
                  className="new-chat"
                  disabled={saving}
                  onClick={() => save({ ...card, mastered: !card.mastered })}
                >
                  {card.mastered ? <RotateCcw size={15} /> : <Check size={15} />}
                  {card.mastered ? '重新复习' : '标为已掌握'}
                </button>
                <button
                  disabled={index === matches.length - 1 || saving}
                  onClick={() => open(matches[index + 1].id)}
                  title="下一张"
                >
                  <ChevronRight size={18} />
                </button>
              </div>
              <div className="card-controls">
                <button disabled={saving} onClick={() => edit(card)}>
                  <Pencil size={14} />
                  编辑
                </button>
                <button
                  disabled={saving}
                  onClick={() => {
                    if (confirm('删除这张知识卡片？原对话会保留。')) save()
                  }}
                >
                  <Trash2 size={14} />
                  删除
                </button>
              </div>
            </>
          )}
        </div>
      ) : (
        <>
          <div className="history-search">
            <Search size={16} />
            <input
              aria-label="搜索卡片"
              placeholder="搜索问题、答案或章节"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
            {query && (
              <button title="清空搜索" onClick={() => search('')}>
                <X size={15} />
              </button>
            )}
          </div>
          <div className="deck-tabs">
            <button aria-pressed={!reviewOnly} onClick={() => filter(false)}>
              全部 {cards.length}
            </button>
            <button aria-pressed={reviewOnly} onClick={() => filter(true)}>
              待复习 {remaining}
            </button>
            <div className="spacer" />
            {!!matches.length && (
              <button className="new-chat" onClick={() => open(matches[0].id)}>
                开始复习
              </button>
            )}
          </div>
          <div className="history-list">
            {matches.map((c) => (
              <button key={c.id} className="chat-hit" onClick={() => open(c.id)}>
                <small>
                  <b>{c.mastered ? '已掌握' : '待复习'}</b>
                  {book.chapters[c.ch]?.title}
                </small>
                <strong>{c.front}</strong>
              </button>
            ))}
            {!matches.length && (
              <p>
                {!cards.length
                  ? '在回答下点「生成卡片」，将知识点整理成一问一答，随时回来复习。'
                  : query
                    ? '没有匹配的卡片。'
                    : '已完成本书的全部卡片。'}
              </p>
            )}
          </div>
        </>
      )}
    </section>
  )
}
