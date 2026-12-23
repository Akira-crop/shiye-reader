import { lazy, Suspense, useLayoutEffect, useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowUp,
  ArrowDown,
  Maximize2,
  Minimize2,
  Type,
  History,
  Layers,
  GitBranch,
  BookOpen,
  ChevronRight,
  CircleHelp,
  Copy,
  Lightbulb,
  ListTree,
  Plus,
  Quote,
  RotateCcw,
  Sparkles,
  Square,
  X,
  Check,
} from 'lucide-react'
import { get, update } from 'idb-keyval'
import { conversations, threadOf, titleOf, branch, changeChat, type Conversation } from './history'
import { verifySources, parseCard, cardInput, type Location, type Card } from './study'
import { CardDeck } from './CardDeck'
import { ChatHistory } from './ChatHistory'
import { type Turn, type Book } from './books'
import { ResizeHandle } from './ResizeHandle'
import { readAnswer } from './stream'
import { Cat } from './Art'
import { excerpt, readingData } from './context'
import { initialChoice, modelLabel, ModelPicker } from './ModelPicker'

function Waiting() {
  const [seconds, tick] = useState(0)
  useEffect(() => {
    const start = Date.now()
    const timer = setInterval(() => tick(Math.floor((Date.now() - start) / 1000)), 1000)
    return () => clearInterval(timer)
  }, [])
  return <div className="thinking">正在阅读相关段落… {seconds} 秒</div>
}
const Answer = lazy(() => import('./Answer'))
const actions = [
  [ListTree, '总结本章要点', '请梳理本章的核心观点、论证逻辑和最值得记住的例子，最后给我一句话总结。'],
  [Lightbulb, '解释关键概念', '找出当前章节的关键概念，用通俗的语言解释，每个概念举一个生活中的例子。'],
  [CircleHelp, '出几道题考考我', '根据本章从易到难出三道思考题，先不要给答案，等我回答后再逐一点评。'],
] as const

export function Companion({
  panel,
  book,
  ch,
  quote,
  selectionStart,
  locate,
  clear,
  close,
  near,
}: {
  panel: {
    width?: number
    maxWidth: number
    height: number
    wide: boolean
    resize: (size: number) => void
    toggle: () => void
  }
  book: Book
  ch: number
  quote: string
  selectionStart?: number
  locate: (turn: Location) => void
  clear: () => void
  close: () => void
  near: () => number
}) {
  const key = 'chat:' + book.id
  const [choice, change] = useState(initialChoice)
  const { provider, model, effort } = choice
  const [limitQuote, limit] = useState(() => localStorage.selectionOnly === 'true')
  const isolated = !!quote && limitQuote
  const activeKey = 'activeChat:' + book.id
  const [records, setRecords] = useState<Turn[]>([])
  const [active, setActive] = useState('')
  const [historyOpen, showHistory] = useState(false)
  const cardKey = 'cards:' + book.id
  const [cards, setCards] = useState<Card[]>([])
  const [deck, showDeck] = useState<string>()
  const [making, make] = useState('')
  const [cardError, cardFail] = useState<{ id: string; message: string }>()
  const [jump, setJump] = useState<number>()
  const drafts = useRef(new Map<string, string>())
  const chats = useMemo(() => conversations(records), [records])
  const turns = chats.find((c) => c.id === active)?.turns ?? []
  const historyButton = useRef<HTMLButtonElement>(null)
  const [ready, init] = useState(false)
  const [question, edit] = useState('')
  const [fontMenu, showFonts] = useState(false)
  const [chatFont, setChatFont] = useState(() =>
    Math.max(13, Math.min(22, Number(localStorage.chatFont) || 15)),
  )
  const [inputSize, sizeInput] = useState(() => Number(localStorage.chatInputHeight) || 0)
  const minHeight = panel.height <= 740 ? 44 : 58
  const maxHeight = Math.max(minHeight, Math.floor(Math.min(panel.height * 0.4, panel.height - 400)))
  const height = inputSize ? Math.max(minHeight, Math.min(inputSize, maxHeight)) : undefined
  const [away, showLatest] = useState(false)
  const follow = useRef(true)
  const content = useRef<HTMLDivElement>(null)
  const [pending, wait] = useState<Turn>()
  const busy = !!pending || !!making
  const [error, fail] = useState('')
  const [copied, copy] = useState(-1)
  const feed = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const controller = useRef<AbortController | null>(null)
  const retry = useRef<{ ch: number; quote: string; label: string; prompt: string } | null>(null)
  const chapter = book.chapters[ch]
  useEffect(() => {
    Promise.all([get<Turn[]>(key), get<Card[]>(cardKey)])
      .then(([t, saved]) => {
        setCards(saved || [])
        const all = t || []
        setRecords(all)
        const last = all.at(-1)
        setActive(localStorage.getItem(activeKey) || (last ? threadOf(last) : crypto.randomUUID()))
        init(true)
      })
      .catch(() => fail('读取历史对话失败，请检查浏览器存储权限并刷新。'))
    return () => controller.current?.abort()
  }, [key, activeKey, cardKey])
  function latest() {
    follow.current = true
    showLatest(false)
    const box = feed.current
    if (box) box.scrollTop = box.scrollHeight
  }
  useLayoutEffect(() => {
    if (historyOpen || jump === undefined) return
    const box = feed.current!
    const item = content.current?.querySelectorAll<HTMLElement>('.turn')[jump]
    if (!item) return
    const position = () => {
      box.scrollTop += item.getBoundingClientRect().top - box.getBoundingClientRect().top - 8
      follow.current = box.scrollHeight - box.scrollTop - box.clientHeight < 36
      showLatest(!follow.current)
    }
    position()
    if (!content.current?.querySelector('.plain-answer')) return
    const observer = new MutationObserver(() => {
      if (!content.current?.querySelector('.plain-answer')) {
        position()
        observer.disconnect()
      }
    })
    observer.observe(content.current, { childList: true, subtree: true })
    return () => observer.disconnect()
  }, [active, jump, historyOpen])
  useLayoutEffect(() => {
    const box = feed.current!
    const observer = new ResizeObserver(() => {
      if (follow.current && box.clientHeight) box.scrollTop = box.scrollHeight
    })
    observer.observe(box)
    observer.observe(content.current!)
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    localStorage.chatInputHeight = String(inputSize)
  }, [inputSize])
  useEffect(() => {
    localStorage.chatFont = String(chatFont)
  }, [chatFont])
  useEffect(() => {
    if (quote) {
      showHistory(false)
      showDeck(undefined)
      requestAnimationFrame(() => input.current?.focus())
    }
  }, [quote])
  function save(turn: Turn) {
    const entry = { ...turn, thread: active, at: Date.now() }
    localStorage.setItem(activeKey, active)
    setRecords((all) => [...all, entry])
    update<Turn[]>(key, (all) => [...(all ?? []), entry]).catch(() =>
      fail('无法保存对话，请检查浏览器存储空间。'),
    )
  }
  async function revise(transform: (all: Turn[]) => Turn[]) {
    let result: Turn[] = []
    await update<Turn[]>(key, (all) => (result = transform(all ?? [])))
    setRecords(result)
  }
  function storageError() {
    showHistory(false)
    fail('修改失败，请检查浏览器存储空间。')
  }
  async function fork(index: number) {
    if (busy) return
    const id = crypto.randomUUID()
    const copy = branch(turns, index, id)
    try {
      await revise((all) => [...all, ...copy])
      openChat(id)
    } catch {
      storageError()
    }
  }
  async function changeCard(id: string, card?: Card) {
    let result: Card[] = []
    await update<Card[]>(cardKey, (all = []) => {
      if (!card) result = all.filter((c) => c.id !== id)
      else if (all.some((c) => c.id === id)) result = all.map((c) => (c.id === id ? card : c))
      else result = [card, ...all]
      return result
    })
    setCards(result)
  }
  async function generateCard(t: Turn, id: string) {
    if (controller.current) return
    const cancel = new AbortController()
    controller.current = cancel
    cardFail(undefined)
    make(id)
    try {
      const response = await fetch('/api/ask', {
        method: 'POST',
        signal: cancel.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider, model, effort, ...cardInput(t) }),
      })
      const raw = await readAnswer(response, () => {})
      const pair = parseCard(raw)
      const source = t.sources?.[0] ?? { offset: t.offset, quote: t.quote?.slice(0, 240) }
      await changeCard(id, { id, ...pair, ch: t.ch, ...source, mastered: false })
      showDeck(id)
    } catch (e) {
      if (!cancel.signal.aborted) cardFail({ id, message: (e as Error).message })
    } finally {
      make('')
      controller.current = null
    }
  }
  function openChat(id: string = crypto.randomUUID(), index?: number) {
    if (!ready || controller.current) return
    if (active !== id) {
      if (question) drafts.current.set(active, question)
      else drafts.current.delete(active)
      edit(drafts.current.get(id) || '')
      clear()
      retry.current = null
      copy(-1)
      fail('')
      setActive(id)
      localStorage.setItem(activeKey, id)
    }
    showHistory(false)
    setJump(index)
    if (index === undefined) {
      latest()
      requestAnimationFrame(() => {
        latest()
        input.current?.focus({ preventScroll: true })
      })
    } else follow.current = false
  }
  async function removeChat(chat: Conversation) {
    if (
      !confirm(
        '删除「' +
          titleOf(chat.turns).slice(0, 32) +
          '」的全部 ' +
          chat.turns.length +
          ' 轮问答？删除后无法恢复，已生成的知识卡片仍会保留。',
      )
    )
      return
    const keep = (entry: Turn) => threadOf(entry) !== chat.id
    try {
      await revise((all) => all.filter(keep))
      if (active === chat.id) openChat(chats.find((c) => c.id !== chat.id)?.id)
      drafts.current.delete(chat.id)
    } catch {
      showHistory(false)
      fail('删除失败，原对话仍然保留。')
    }
  }
  async function send(q = question, extra = '') {
    if (!ready || controller.current || !q.trim()) return
    const offset = selectionStart ?? near()
    const { context, scope } = isolated
      ? { context: '', scope: '仅选文' }
      : excerpt(chapter.text, quote, q, offset, provider === 'ollama', !!extra)
    const settings = [modelLabel(choice), effort].filter(Boolean).join(' · ')
    const item = { ch, question: q.trim(), quote, answer: '', scope, offset, settings }
    retry.current = { ch, quote, label: q.trim(), prompt: extra }
    setJump(undefined)
    latest()
    wait(item)
    if (q === question) edit('')
    fail('')
    const cancel = new AbortController()
    controller.current = cancel
    let partial = '',
      timer = 0
    try {
      const response = await fetch('/api/ask', {
        method: 'POST',
        signal: cancel.signal,
        headers: { 'Content-Type': 'application/json', Accept: 'application/x-ndjson' },
        body: JSON.stringify({
          provider,
          model,
          effort,
          ...readingData(book, ch, quote, context, turns, isolated),
          question: extra || q,
        }),
      })
      const answer = await readAnswer(response, (text) => {
        partial = text
        if (!timer)
          timer = window.setTimeout(() => {
            wait({ ...item, answer: partial })
            timer = 0
          }, 65)
      })
      save({ ...item, answer, sources: verifySources(answer, chapter.text, context, quote, offset) })
      retry.current = null
      clear()
    } catch (e) {
      if (partial.trim()) save({ ...item, answer: partial, interrupted: true })
      else edit((current) => current || item.question)
      fail(cancel.signal.aborted ? '已停止回答' : (e as Error).message)
    } finally {
      clearTimeout(timer)
      controller.current = null
      wait(undefined)
    }
  }
  return (
    <aside className="right" style={{ width: panel.width }}>
      {panel.width && (
        <ResizeHandle
          label="拖动调整伴读宽度"
          min={290}
          max={panel.maxWidth}
          value={panel.width}
          change={panel.resize}
        />
      )}
      {deck !== undefined && (
        <CardDeck
          book={book}
          cards={cards}
          initial={deck}
          back={() => showDeck(undefined)}
          locate={locate}
          change={changeCard}
        />
      )}
      {historyOpen && (
        <ChatHistory
          book={book}
          chats={chats}
          active={active}
          busy={busy}
          change={(id, patch) => revise((all) => changeChat(all, id, patch)).catch(storageError)}
          back={() => {
            showHistory(false)
            requestAnimationFrame(() => historyButton.current?.focus())
          }}
          open={openChat}
          remove={removeChat}
        />
      )}
      <div className="chat-view" hidden={historyOpen || deck !== undefined}>
        <div className="assistant-head">
          <Sparkles className="accent" size={20} />
          <strong>AI 伴读</strong>
          <div className="spacer" />
          <button title="伴读字号" aria-expanded={fontMenu} onClick={() => showFonts(!fontMenu)}>
            <Type size={17} />
          </button>
          {panel.width && (
            <button title={panel.wide ? '还原宽度' : '展开伴读'} onClick={panel.toggle}>
              {panel.wide ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
            </button>
          )}
          <button title="新对话（保留历史记录）" onClick={() => openChat()} disabled={!ready || busy}>
            <Plus size={19} />
          </button>
          <button title="收起伴读" onClick={close}>
            <X size={18} />
          </button>
        </div>
        <div className="conversation-bar">
          <span title={titleOf(turns)}>{titleOf(turns) || pending?.question || '新对话'}</span>
          <button
            title="知识卡片"
            disabled={!ready || !!making}
            onClick={() => {
              setJump(undefined)
              showDeck('')
            }}
          >
            <Layers size={15} />
            知识卡片{cards.length ? ' ' + cards.length : ''}
          </button>
          <button
            title="历史对话"
            ref={historyButton}
            disabled={!ready || !!making}
            onClick={() => {
              setJump(undefined)
              showHistory(true)
            }}
          >
            <History size={15} />
            历史对话
          </button>
        </div>
        {fontMenu && (
          <div className="chat-font">
            <label htmlFor="chat-size">字号 {chatFont}</label>
            <input
              type="range"
              min={13}
              max={22}
              id="chat-size"
              value={chatFont}
              onChange={(e) => setChatFont(e.target.valueAsNumber)}
            />
            <button onClick={() => setChatFont(15)}>重置</button>
            <button onClick={() => showFonts(false)}>完成</button>
          </div>
        )}
        <div
          className="feed"
          ref={feed}
          onScroll={(e) => {
            const box = e.currentTarget
            if (!box.clientHeight) return
            follow.current = box.scrollHeight - box.scrollTop - box.clientHeight < 36
            showLatest(!follow.current)
          }}
        >
          <div ref={content} className="messages">
            {!pending && !turns.length && !error && (
              <div className="welcome">
                <Cat />
                <h3>一起读懂这本书</h3>
                <p>选中正文提问，或试试下面的问题</p>
                <div className="suggestions">
                  {actions.map(([Icon, label, prompt]) => (
                    <button key={label} disabled={!ready} onClick={() => send(label, prompt)}>
                      <Icon size={18} />
                      {label}
                      <ChevronRight size={15} />
                    </button>
                  ))}
                </div>
              </div>
            )}
            {[...turns, ...(pending ? [pending] : [])].map((t, i) => {
              const id = active + ':' + i
              const exists = cards.some((c) => c.id === id)
              return (
                <div
                  className={'turn' + (jump === i ? ' found-turn' : '')}
                  key={active + ':' + i}
                  style={{ fontSize: chatFont }}
                >
                  <button className="chat-source" title="回到提问时的原文" onClick={() => locate(t)}>
                    <BookOpen size={13} />
                    <b>{book.chapters[t.ch]?.title}</b>
                    {t.scope && <span>· {t.scope}</span>}
                  </button>
                  <div className="user">
                    {t.quote && <blockquote>{t.quote.slice(0, 180)}</blockquote>}
                    {t.question}
                  </div>
                  <div className="by">
                    <Sparkles size={16} />
                    拾页
                    {t.settings && <small>{t.settings}</small>}
                  </div>
                  {t.answer ? (
                    <>
                      <Suspense fallback={<div className="plain-answer">{t.answer}</div>}>
                        <Answer
                          streaming={t === pending}
                          text={t.answer}
                          sources={t.sources}
                          visit={(s) => locate({ ...s, ch: t.ch })}
                        />
                      </Suspense>
                      {!!t.sources?.length && (
                        <div className="source-list">
                          {t.sources.map((s, j) => (
                            <button
                              key={j}
                              title={'定位并高亮原文 · ' + s.quote}
                              onClick={() => locate({ ...s, ch: t.ch })}
                            >
                              <BookOpen size={13} />
                              原文 {j + 1}
                              <span>{s.quote}</span>
                              <ChevronRight size={14} />
                            </button>
                          ))}
                        </div>
                      )}
                      {t === pending ? (
                        <span className="generating" role="status">
                          正在回答…
                        </span>
                      ) : (
                        <div className="turn-tools">
                          <button
                            className="copy"
                            title="复制回答为 Markdown"
                            onClick={async () => {
                              try {
                                await navigator.clipboard.writeText(t.answer)
                                copy(i)
                                setTimeout(() => copy(-1), 1400)
                              } catch {
                                fail('无法写入剪贴板，请手动复制。')
                              }
                            }}
                          >
                            {copied === i ? <Check size={14} /> : <Copy size={14} />}
                            {copied === i ? '已复制' : '复制回答'}
                          </button>
                          {t.interrupted ? (
                            <small>未完成</small>
                          ) : (
                            <>
                              {making === id ? (
                                <button onClick={() => controller.current?.abort()}>
                                  <Square size={12} />
                                  制卡中 · 停止
                                </button>
                              ) : (
                                <button
                                  className="make-card"
                                  title={
                                    exists
                                      ? '查看已保存的卡片'
                                      : '仅将这轮问答发送给 ' + modelLabel(choice) + ' 生成知识卡片'
                                  }
                                  disabled={!!making || (!exists && busy)}
                                  onClick={() => (exists ? showDeck(id) : generateCard(t, id))}
                                >
                                  <Layers size={14} />
                                  {exists ? '查看卡片' : '生成卡片'}
                                </button>
                              )}
                              <button
                                disabled={busy}
                                title="从这条回答创建新对话，保留此前问答"
                                onClick={() => fork(i)}
                              >
                                <GitBranch size={14} />
                                分支
                              </button>
                            </>
                          )}
                        </div>
                      )}
                      {cardError?.id === id && <small role="alert">制卡失败，{cardError.message}</small>}
                    </>
                  ) : (
                    <Waiting />
                  )}
                </div>
              )
            })}
            {error && (
              <div className="error">
                {error}
                {retry.current?.ch === ch && retry.current.quote === quote && (
                  <button
                    onClick={() => {
                      const last = retry.current
                      if (last) send(last.label, last.prompt)
                    }}
                  >
                    <RotateCcw size={14} />
                    重试
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
        <div className="compose">
          {away && (
            <button className="latest" onClick={latest}>
              <ArrowDown size={14} />
              回到最新
            </button>
          )}
          <ResizeHandle
            horizontal
            label="拖动调整输入框高度"
            min={minHeight}
            max={maxHeight}
            value={height || minHeight}
            change={sizeInput}
          />
          {quote ? (
            <div className="quote">
              <Quote size={14} />
              <span title={quote}>{quote}</span>
              <button
                className={'limit-quote ' + (isolated ? 'active' : '')}
                aria-pressed={isolated}
                title="只发问题和所选文字，不附带书名、章节、上下文和对话记录"
                disabled={!!pending}
                onClick={() => {
                  localStorage.selectionOnly = String(!limitQuote)
                  limit(!limitQuote)
                }}
              >
                仅选文
              </button>
              <button onClick={clear} title="取消引用">
                <X size={14} />
              </button>
            </div>
          ) : (
            <div className="context" title={chapter.title}>
              <BookOpen size={14} />
              当前章节<span>{chapter.title}</span>
            </div>
          )}
          <div className="input-box">
            <textarea
              maxLength={3500}
              rows={2}
              ref={input}
              style={{ height, maxHeight }}
              aria-label="输入你的问题"
              title="Enter 发送，Shift + Enter 换行"
              value={question}
              onChange={(e) => edit(e.target.value)}
              onKeyDown={(e) => {
                if (!e.nativeEvent.isComposing && e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault()
                  send()
                }
              }}
              placeholder={
                pending ? '可以先写下一个问题…' : quote ? '想了解这段话的什么内容？' : '输入你的问题…'
              }
            />
            <div className="input-tools">
              <ModelPicker choice={choice} change={change} disabled={busy} />
              {busy ? (
                <button
                  className="send"
                  title={making ? '停止制卡' : '停止回答'}
                  onClick={() => controller.current?.abort()}
                >
                  <Square fill="currentColor" size={13} />
                </button>
              ) : (
                <button
                  className="send"
                  title="发送问题"
                  disabled={!question.trim() || !ready}
                  onClick={() => send()}
                >
                  <ArrowUp size={19} />
                </button>
              )}
            </div>
          </div>
          <small className="privacy">
            {making
              ? '正在用当前模型整理这一轮问答…'
              : isolated
                ? '本次仅发送问题和选文'
                : provider === 'ollama'
                  ? '提问与制卡将在本机处理'
                  : '提问发送相关原文和近期对话，制卡仅发送该轮问答'}
            {quote.length > 4500 && ' · 选文仅取前 4500 字'}
          </small>
        </div>
      </div>
    </aside>
  )
}
