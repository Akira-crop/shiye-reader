import { memo, useEffect, useRef, useState } from 'react'
import {
  ArrowUp,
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
import { get, set } from 'idb-keyval'
import { markdown, type Turn, type Book } from './books'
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
const Answer = memo(({ text }: { text: string }) => (
  <div className="answer" dangerouslySetInnerHTML={{ __html: markdown(text) }} />
))
const actions = [
  [ListTree, '总结本章要点', '请梳理本章的核心观点、论证逻辑和最值得记住的例子，最后给我一句话总结。'],
  [Lightbulb, '解释关键概念', '找出当前章节的关键概念，用通俗的语言解释，每个概念举一个生活中的例子。'],
  [CircleHelp, '出几道题考考我', '根据本章从易到难出三道思考题，先不要给答案，等我回答后再逐一点评。'],
] as const

export function Companion({
  book,
  ch,
  quote,
  selectionStart,
  locate,
  clear,
  close,
  near,
}: {
  book: Book
  ch: number
  quote: string
  selectionStart?: number
  locate: (turn: Turn) => void
  clear: () => void
  close: () => void
  near: () => number
}) {
  const key = 'chat:' + book.id
  const [choice, change] = useState(initialChoice)
  const { provider, model, effort } = choice
  const [limitQuote, limit] = useState(() => localStorage.selectionOnly === 'true')
  const isolated = !!quote && limitQuote
  const [turns, update] = useState<Turn[]>([])
  const [ready, init] = useState(false)
  const [question, edit] = useState('')
  const [pending, wait] = useState<Turn>()
  const [error, fail] = useState('')
  const [copied, copy] = useState(-1)
  const feed = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const controller = useRef<AbortController | null>(null)
  const retry = useRef<{ ch: number; quote: string; label: string; prompt: string } | null>(null)
  const chapter = book.chapters[ch]
  useEffect(() => {
    get<Turn[]>(key).then((t) => {
      update(t || [])
      init(true)
    })
    return () => controller.current?.abort()
  }, [key])
  useEffect(() => {
    const box = feed.current
    if (!box) return
    const last = box.querySelector('.turn:last-child')
    if (!last || pending || error) box.scrollTop = box.scrollHeight
    else box.scrollTop += last.getBoundingClientRect().top - box.getBoundingClientRect().top - 8
  }, [pending, turns, error])
  useEffect(() => {
    if (quote) input.current?.focus()
  }, [quote])
  function save(t: Turn[]) {
    update(t)
    set(key, t).catch(() => fail('无法保存对话，请检查浏览器存储空间。'))
  }
  async function send(q = question, extra = '') {
    if (!ready || pending || !q.trim()) return
    const offset = selectionStart ?? near()
    const { context, scope } = isolated
      ? { context: '', scope: '仅选文' }
      : excerpt(chapter.text, quote, q, offset, provider === 'ollama', !!extra)
    const settings = [modelLabel(choice), effort].filter(Boolean).join(' · ')
    const item = { ch, question: q.trim(), quote, answer: '', scope, offset, settings }
    retry.current = { ch, quote, label: q.trim(), prompt: extra }
    wait(item)
    edit('')
    fail('')
    const cancel = new AbortController()
    controller.current = cancel
    try {
      const response = await fetch('/api/ask', {
        method: 'POST',
        signal: cancel.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider,
          model,
          effort,
          ...readingData(book, ch, quote, context, turns, isolated),
          question: extra || q,
        }),
      })
      const answer = await response.text()
      if (!response.ok) throw Error(answer || '请求失败，请重试。')
      save([...turns, { ...item, answer }])
      clear()
    } catch (e) {
      edit(item.question)
      if (!cancel.signal.aborted) fail((e as Error).message)
    } finally {
      wait(undefined)
    }
  }
  return (
    <aside className="right">
      <div className="assistant-head">
        <Sparkles className="accent" size={20} />
        <strong>AI 伴读</strong>
        <div className="spacer" />
        <button
          title="新对话"
          onClick={() => {
            if (!turns.length || confirm('要清空这本书的对话记录并重新开始吗？')) {
              save([])
              clear()
              fail('')
              edit('')
              input.current?.focus()
            }
          }}
          disabled={!!pending}
        >
          <Plus size={19} />
        </button>
        <button title="收起伴读" onClick={close}>
          <X size={18} />
        </button>
      </div>
      <div className="feed" ref={feed} aria-live="polite">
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
        {[...turns, ...(pending ? [pending] : [])].map((t, i) => (
          <div className="turn" key={i}>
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
                <Answer text={t.answer} />
                <button
                  className="copy"
                  title="复制回答"
                  onClick={async () => {
                    await navigator.clipboard.writeText(t.answer)
                    copy(i)
                    setTimeout(() => copy(-1), 1400)
                  }}
                >
                  {copied === i ? <Check size={14} /> : <Copy size={14} />}
                </button>
              </>
            ) : (
              <Waiting />
            )}
          </div>
        ))}
        {error && (
          <div className="error">
            {error}
            <button
              onClick={() => {
                const last = retry.current
                if (last && last.ch === ch && last.quote === quote && last.label === question.trim())
                  send(question, last.prompt)
                else send()
              }}
            >
              <RotateCcw size={14} />
              重试
            </button>
          </div>
        )}
      </div>
      <div className="compose">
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
            disabled={!!pending}
            value={question}
            onChange={(e) => edit(e.target.value)}
            onKeyDown={(e) => {
              if (!e.nativeEvent.isComposing && e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                send()
              }
            }}
            placeholder={quote ? '想了解这段话的什么内容？' : '输入你的问题…'}
          />
          <div className="input-tools">
            <ModelPicker choice={choice} change={change} disabled={!!pending} />
            {pending ? (
              <button className="send" title="停止回答" onClick={() => controller.current?.abort()}>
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
          {isolated
            ? '本次仅发送问题和选文'
            : provider === 'ollama'
              ? '提问将在本机处理'
              : '提问时会发送相关原文和近期对话'}
          {quote.length > 4500 && ' · 选文仅取前 4500 字'}
        </small>
      </div>
    </aside>
  )
}
