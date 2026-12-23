import { useState } from 'react'
import { ArrowLeft, Plus, Search, Trash2, X, Pin, Pencil, Check } from 'lucide-react'
import { searchChats, titleOf, type Conversation } from './history'
import type { Book, Turn } from './books'

function Highlight({ text, term }: { text: string; term: string }) {
  const i = text.toLowerCase().indexOf(term.toLowerCase())
  if (!term || i < 0) return <>{text}</>
  return (
    <>
      {text.slice(0, i)}
      <mark>{text.slice(i, i + term.length)}</mark>
      {text.slice(i + term.length)}
    </>
  )
}

function dateLabel(at?: number) {
  return at
    ? new Date(at).toLocaleString('zh-CN', {
        month: 'numeric',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      })
    : '早期记录'
}

export function ChatHistory({
  book,
  chats,
  active,
  busy,
  back,
  open,
  remove,
  change,
}: {
  book: Book
  chats: Conversation[]
  active: string
  busy: boolean
  back: () => void
  open: (id?: string, index?: number) => void
  remove: (chat: Conversation) => void
  change: (id: string, patch: Pick<Turn, 'chatTitle' | 'pinned'>) => void
}) {
  const [query, setQuery] = useState('')
  const [renaming, rename] = useState('')
  const [name, setName] = useState('')
  const term = query.trim()
  const hits = searchChats(chats, book.chapters, term)
  return (
    <section
      className="chat-history"
      aria-label="本书历史对话"
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation()
          if (renaming) rename('')
          else if (query) setQuery('')
          else back()
        }
      }}
    >
      <div className="history-head">
        <button title="返回对话" onClick={back}>
          <ArrowLeft size={18} />
        </button>
        <strong>历史对话</strong>
        <div className="spacer" />
        <button className="new-chat" onClick={() => open()} disabled={busy}>
          <Plus size={15} />
          新对话
        </button>
      </div>
      <div className="history-search">
        <Search size={16} />
        <input
          autoFocus
          type="text"
          aria-label="搜索本书对话"
          placeholder="搜索标题、问答、选文或章节"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        {query && (
          <button title="清空搜索" onClick={() => setQuery('')}>
            <X size={15} />
          </button>
        )}
      </div>
      <div className="history-count" role="status">
        {term ? '找到 ' + hits.length + ' 条问答' : '本书共 ' + chats.length + ' 个对话'}
        {busy && ' · 请在生成结束后切换'}
      </div>
      <div className="history-list">
        {term
          ? hits.map(({ id, index, turn, preview }) => (
              <button
                className="chat-hit"
                key={id + ':' + index}
                disabled={busy}
                onClick={() => open(id, index)}
              >
                <small>
                  {book.chapters[turn.ch]?.title} · 第 {index + 1} 问
                </small>
                <strong>
                  <Highlight text={turn.question} term={term} />
                </strong>
                <span>
                  <Highlight text={preview} term={term} />
                </span>
              </button>
            ))
          : chats.map((chat) => {
              const { id, turns } = chat
              const last = turns.at(-1)!
              const pinned = turns[0].pinned
              if (renaming === id)
                return (
                  <form
                    key={id}
                    className="rename-chat"
                    onSubmit={(e) => {
                      e.preventDefault()
                      if (!name.trim()) return
                      change(id, { chatTitle: name.trim() })
                      rename('')
                    }}
                  >
                    <input
                      autoFocus
                      aria-label="对话标题"
                      maxLength={60}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      onFocus={(e) => e.target.select()}
                    />
                    <button title="保存标题" disabled={!name.trim()}>
                      <Check size={16} />
                    </button>
                    <button type="button" title="取消重命名" onClick={() => rename('')}>
                      <X size={16} />
                    </button>
                  </form>
                )
              return (
                <div key={id} className={'chat-row' + (active === id ? ' selected' : '')}>
                  <button className="chat-hit" onClick={() => open(id)} disabled={busy}>
                    <small>
                      {active === id && <b>当前</b>}
                      {dateLabel(last.at)} · {turns.length} 轮
                    </small>
                    <strong>{titleOf(turns)}</strong>
                    <span>{turns.length > 1 ? last.question : last.answer.slice(0, 100)}</span>
                  </button>
                  <div className="chat-actions">
                    <button
                      title={pinned ? '取消置顶' : '置顶对话'}
                      aria-pressed={!!pinned}
                      disabled={busy}
                      className={pinned ? 'accent' : ''}
                      onClick={() => change(id, { pinned: !pinned })}
                    >
                      <Pin size={14} fill={pinned ? 'currentColor' : 'none'} />
                    </button>
                    <button
                      title="重命名对话"
                      disabled={busy}
                      onClick={() => {
                        rename(id)
                        setName(titleOf(turns).slice(0, 60))
                      }}
                    >
                      <Pencil size={14} />
                    </button>
                    <button
                      title="删除此对话"
                      className="delete-chat"
                      disabled={busy}
                      onClick={() => remove(chat)}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              )
            })}
        {!(term ? hits.length : chats.length) && (
          <p>{term ? '没有匹配的问答，试试其他关键词。' : '这本书还没有对话。提问后会自动保存在这里。'}</p>
        )}
      </div>
    </section>
  )
}
