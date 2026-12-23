import { createRoot } from 'react-dom/client'
import {
  useState,
  useEffect,
  useRef,
  useLayoutEffect,
  useMemo,
  type CSSProperties,
  type ReactNode,
} from 'react'
import { get, set } from 'idb-keyval'
import {
  ArrowLeft,
  Bookmark,
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Copy,
  Download,
  FilePlus2,
  Highlighter,
  Library,
  Maximize,
  Minimize,
  Minus,
  NotebookPen,
  PanelLeft,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react'
import {
  exportStudy,
  library,
  loadBook,
  removeBook,
  saveSource,
  type Book,
  type Entry,
  type Mark,
} from './books'
import { Companion } from './Companion'
import { Mountains } from './Art'
import './style.css'

const defaults = { theme: 0, size: 18, line: 1.98, font: 0, width: 730 }
type Prefs = typeof defaults
const names = ['暖杏', '豆绿', '素白', '雾蓝']
const tabs = ['目录', '书签', '笔记']
const fonts = ['宋体', '黑体', '楷体']
const fmt = (v: number) => Math.round(v * 1000) / 10 + '%'
const n = (v: string) => v.padStart(2, '0')
function read<T>(key: string, initial: T): T {
  try {
    return JSON.parse(localStorage.getItem(key)!) ?? initial
  } catch {
    return initial
  }
}
function Dialog({ children, close, title }: { children: ReactNode; close: () => void; title: string }) {
  return (
    <div
      className="backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <div className="dialog popup" role="dialog" aria-modal="true" aria-label={title}>
        <div className="dialog-title">
          {title}
          <button title="关闭" onClick={close}>
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

function Appearance({ prefs, change }: { prefs: Prefs; change: (p: Prefs) => void }) {
  const options = [
    ['size', '字号', 14, 30, 1],
    ['line', '行距', 1.4, 2.6, 0.1],
    ['width', '正文宽度', 550, 1000, 50],
  ] as const
  return (
    <div className="appearance popup">
      <div className="between">
        <strong>阅读样式</strong>
        <button onClick={() => change(defaults)}>恢复默认</button>
      </div>
      <div className="themes">
        {names.map((name, i) => (
          <button key={name} data-theme={i} onClick={() => change({ ...prefs, theme: i })}>
            <span>{prefs.theme === i && <Check size={17} />}</span>
            {name}
          </button>
        ))}
      </div>
      <div className="fonts">
        {fonts.map((f, i) => (
          <button
            key={i}
            data-font={i}
            className={prefs.font === i ? 'active' : ''}
            onClick={() => change({ ...prefs, font: i })}
          >
            {f}
          </button>
        ))}
      </div>
      {options.map(([k, label, min, max, step]) => (
        <div className="adjust" key={k}>
          {label}
          <button
            title={'减小' + label}
            disabled={prefs[k] <= min}
            onClick={() => change({ ...prefs, [k]: Math.max(min, +(prefs[k] - step).toFixed(1)) })}
          >
            <Minus size={15} />
          </button>
          <span>{prefs[k].toFixed(k === 'line' ? 1 : 0)}</span>
          <button
            title={'增大' + label}
            disabled={prefs[k] >= max}
            onClick={() => change({ ...prefs, [k]: Math.min(max, +(prefs[k] + step).toFixed(1)) })}
          >
            <Plus size={15} />
          </button>
        </div>
      ))}
    </div>
  )
}

function App() {
  const [book, display] = useState<Book>()
  const [entries, list] = useState<Entry[]>([])
  const [loading, load] = useState(true)
  const [shelf, show] = useState(false)
  const [error, fail] = useState('')
  const file = useRef<HTMLInputElement>(null)
  const [prefs, style] = useState(() => ({ ...defaults, ...read('prefs', defaults) }))
  const latest = useRef<Book | undefined>(undefined)
  function open(next: Book) {
    latest.current?.release()
    latest.current = next
    display(next)
    localStorage.current = next.id
    show(false)
    document.title = next.title + ' · 拾页'
  }
  async function run(job: () => Promise<Book | undefined>) {
    load(true)
    fail('')
    try {
      const next = await job()
      if (next) open(next)
      list(await library())
    } catch (e) {
      fail('打开失败，' + (e as Error).message)
    } finally {
      load(false)
    }
  }
  useEffect(() => {
    run(async () => {
      const all = await library()
      list(all)
      if (all.length) return loadBook(all.find((a) => a.id === localStorage.current)?.id ?? all[0].id)
      if (!localStorage.skipDefault) {
        const r = await fetch('/api/default.epub')
        if (r.status === 200) return saveSource('default.epub', await r.arrayBuffer())
      }
    })
  }, [])
  async function remove(item: Entry) {
    if (!confirm('从本机书架删除《' + item.title + '》及其笔记、对话和知识卡片？原文件会保留。')) return
    await removeBook(item.id)
    localStorage.skipDefault = '1'
    list(await library())
    if (book?.id === item.id) {
      book.release()
      display(undefined)
      document.title = '拾页 · AI 阅读器'
    }
  }
  function importFile(f?: File) {
    if (f && !loading) run(async () => saveSource(f.name, await f.arrayBuffer()))
  }
  return (
    <div
      className="app"
      data-theme={prefs.theme}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault()
        importFile(e.dataTransfer.files[0])
      }}
    >
      {book && (
        <Reader
          key={book.id}
          book={book}
          shelf={() => show(true)}
          prefs={prefs}
          change={(p) => {
            localStorage.prefs = JSON.stringify(p)
            style(p)
          }}
          inactive={shelf}
        />
      )}
      {loading && (
        <div className="backdrop loading">
          <img src="/logo.svg" width="42" />
          正在打开书籍…
        </div>
      )}
      {!loading && (shelf || !book) && (
        <Dialog title="我的书架" close={() => show(false)}>
          <button className="import" onClick={() => file.current?.click()}>
            <FilePlus2 size={18} />
            导入书籍
          </button>
          <p className="hint">支持 EPUB、TXT、Markdown，也可以拖入文件</p>
          <div className="books">
            {entries.map((item) => (
              <div className="book-entry" key={item.id}>
                <button onClick={() => (item.id === book?.id ? show(false) : run(() => loadBook(item.id)))}>
                  {book?.id === item.id && book.cover ? <img src={book.cover} /> : <BookOpen size={26} />}
                  <div>
                    {item.title}
                    <small>
                      {item.author} {item.id === book?.id ? ' · 正在阅读' : ''}
                    </small>
                  </div>
                </button>
                <button title="移出书架" onClick={() => remove(item)}>
                  <Trash2 size={16} />
                </button>
              </div>
            ))}
          </div>
        </Dialog>
      )}
      <input
        hidden
        type="file"
        accept=".epub,.txt,.md,.markdown"
        ref={file}
        onChange={(e) => {
          importFile(e.target.files?.[0])
          e.target.value = ''
        }}
      />
      {error && (
        <button className="toast" onClick={() => fail('')}>
          {error}
          <X size={14} />
        </button>
      )}
    </div>
  )
}
type SelectionInfo = { quote: string; x: number; y: number; start: number; end: number }
type Target = { ch: number; pos: number; id?: string; find?: string; offset?: number }
function Reader({
  book,
  shelf,
  prefs,
  change,
  inactive,
}: {
  book: Book
  shelf: () => void
  prefs: Prefs
  change: (p: Prefs) => void
  inactive: boolean
}) {
  const { chapters } = book
  const key = 'pos:' + book.id
  const [target, jump] = useState<Target>(() =>
    read(key, {
      ch: Math.max(
        0,
        chapters.findIndex((c) => c.no === '1'),
      ),
      pos: 0,
    }),
  )
  const { ch } = target
  const chapter = chapters[ch]
  const [expanded, expand] = useState([ch])
  const [pos, position] = useState(target.pos)
  const [tab, choose] = useState(0)
  const [left, nav] = useState(innerWidth >= 1050)
  const [right, ai] = useState(innerWidth >= 820)
  const [focus, full] = useState(false)
  const [appearance, settings] = useState(false)
  const [query, search] = useState('')
  const [marks, mark] = useState<Mark[]>([])
  const [citation, cite] = useState<SelectionInfo>()
  const [sel, select] = useState<SelectionInfo>()
  const [editing, edit] = useState<Mark>()
  const [img, zoom] = useState('')
  const [msg, notify] = useState('')
  const [back, returnTo] = useState<Target>()
  const timer = useRef<number>(0)
  const view = useRef<HTMLDivElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const scroll = useRef(pos)
  const restore = useRef(false)
  const [viewport, resize] = useState({ width: innerWidth, height: innerHeight })
  const small = viewport.width < 1050
  const [chatWidth, setChatWidth] = useState(() => Number(localStorage.chatWidth) || 0)
  const [wide, expandChat] = useState(false)
  const w = viewport.width
  const navSize = left && !small ? (w <= 1250 ? 230 : Math.min(310, Math.max(246, w * 0.197))) : 0
  const maxWidth = Math.floor(Math.min(920, w - navSize - 390))
  const defaultWidth = w <= 1250 ? 290 : Math.min(390, Math.max(312, Math.round(w * 0.24)))
  const width =
    w < 820 ? undefined : wide ? maxWidth : Math.min(maxWidth, Math.max(290, chatWidth || defaultWidth))
  useEffect(() => {
    localStorage.chatWidth = String(chatWidth)
  }, [chatWidth])
  const chapterHTML = useMemo(() => ({ __html: chapter.html }), [chapter])
  const results = useMemo(() => {
    const s = query.toLowerCase().trim()
    if (!s) return []
    return chapters
      .flatMap((c, i) => {
        const text = c.text.toLowerCase()
        const hits = []
        let at = text.indexOf(s)
        while (at >= 0 && hits.length < 50) {
          hits.push({
            ch: i,
            at,
            before: c.text.slice(Math.max(0, at - 18), at),
            hit: c.text.slice(at, at + s.length),
            after: c.text.slice(at + s.length, at + s.length + 35),
          })
          at = text.indexOf(s, at + s.length)
        }
        return hits
      })
      .slice(0, 200)
  }, [query, chapters])
  const total = chapters.reduce((sum, c) => sum + c.text.length + 1, 0)
  const progress =
    (chapters.slice(0, ch).reduce((sum, c) => sum + c.text.length + 1, 0) + (chapter.text.length + 1) * pos) /
    total
  const bookmarked = marks.find((m) => !m.quote && m.ch === ch && Math.abs(m.pos - pos) < 0.002)
  function toast(s: string) {
    notify(s)
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => notify(''), 2000)
  }
  function save(next: Mark[]) {
    mark(next)
    set('marks:' + book.id, next).catch(() => toast('保存失败，请检查浏览器存储空间'))
  }
  function bookmark() {
    save(bookmarked ? marks.filter((m) => m !== bookmarked) : [...marks, { ch, pos }])
    toast(bookmarked ? '已取消书签' : '已添加书签')
  }
  function go(index: number, p = 0, id?: string, offset?: number, find?: string) {
    if (!chapters[index]) return
    jump({ ch: index, pos: p, id, offset, find })
    returnTo(undefined)
    if (index !== ch) {
      expand([index])
      cite(undefined)
    }
    if (small) nav(false)
    select(undefined)
  }
  function ratio() {
    const v = view.current!
    return Math.min(1, Math.max(0, v.scrollTop / Math.max(1, v.scrollHeight - v.clientHeight)))
  }
  function visibleOffset() {
    const root = body.current!
    const top = view.current!.getBoundingClientRect().top
    const el = Array.from(root.querySelectorAll('p,h2,h3,li,pre,figure')).find(
      (node) => node.getBoundingClientRect().bottom > top,
    )
    if (!el) return Math.floor(ratio() * chapter.text.length)
    const before = new Range()
    before.selectNodeContents(root)
    before.setEndBefore(el)
    return before.toString().length
  }
  function remember() {
    if (restore.current) return
    const p = ratio()
    position(p)
    scroll.current = p
    localStorage.setItem(key, JSON.stringify({ ch, pos: p }))
  }
  function seek(value: number) {
    const v = view.current!
    v.scrollTop = (v.scrollHeight - v.clientHeight) * value
    remember()
  }
  function showNav(on: boolean, t = tab) {
    nav(on)
    choose(t)
    full(false)
    if (small && on) ai(false)
  }
  function showAI(on: boolean) {
    ai(on)
    full(false)
    if (small && on) nav(false)
  }
  function escape() {
    if (img) zoom('')
    else if (editing) edit(undefined)
    else if (appearance) settings(false)
    else if (sel) select(undefined)
    else if (focus) full(false)
    else if (small) {
      nav(false)
      ai(false)
    } else if (tab === 3) choose(0)
  }
  useEffect(() => {
    get<Mark[]>('marks:' + book.id).then((r) => mark(r || []))
    let previous = innerWidth
    function refresh() {
      resize({ width: innerWidth, height: innerHeight })
      if (previous >= 1050 && innerWidth < 1050) nav(false)
      if (previous >= 820 && innerWidth < 820) ai(false)
      previous = innerWidth
    }
    window.addEventListener('resize', refresh)
    return () => window.removeEventListener('resize', refresh)
  }, [book])
  useEffect(() => {
    function keys(e: KeyboardEvent) {
      if (inactive) return
      if (e.key === 'Escape') return escape()
      if (
        editing ||
        img ||
        document.querySelector('.model-menu') ||
        (e.target instanceof Element && e.target.closest('.right')) ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLInputElement
      )
        return
      if (e.ctrlKey && e.key === 'f') {
        e.preventDefault()
        showNav(true, 3)
        return
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (e.key === 'ArrowLeft') go(ch - 1)
      if (e.key === 'ArrowRight') go(ch + 1)
      if (
        e.key === 'PageDown' ||
        e.key === 'PageUp' ||
        (e.key === ' ' && !(e.target instanceof HTMLButtonElement))
      ) {
        e.preventDefault()
        view.current?.scrollBy({
          top: view.current.clientHeight * 0.87 * (e.key === 'PageUp' ? -1 : 1),
          behavior: 'smooth',
        })
      }
    }
    window.addEventListener('keydown', keys)
    return () => window.removeEventListener('keydown', keys)
  })
  function range(start: number, end: number) {
    const walk = document.createTreeWalker(body.current!, NodeFilter.SHOW_TEXT)
    const r = new Range()
    let at = 0
    while (walk.nextNode()) {
      const node = walk.currentNode
      const next = at + node.textContent!.length
      if (start >= at && start < next) r.setStart(node, start - at)
      if (end > at && end <= next) {
        r.setEnd(node, end - at)
        return r
      }
      at = next
    }
  }
  useLayoutEffect(() => {
    if (!CSS.highlights) return
    const ranges = marks
      .filter((m) => m.ch === ch && m.start !== undefined)
      .map((m) => range(m.start!, m.end!))
      .filter((r) => !!r)
    CSS.highlights.set('notes', new Highlight(...ranges))
    return () => {
      CSS.highlights.delete('notes')
    }
  }, [marks, ch])
  useLayoutEffect(() => {
    const v = view.current!
    restore.current = true
    CSS.highlights?.delete('found')
    const apply = () => {
      v.scrollTop = (v.scrollHeight - v.clientHeight) * target.pos
      if (target.id) {
        const el = Array.from(body.current!.querySelectorAll('[id],[name]')).find(
          (e) => e.id === target.id || e.getAttribute('name') === target.id,
        )
        if (el) v.scrollTop += el.getBoundingClientRect().top - v.getBoundingClientRect().top - 65
      }
      if (target.offset !== undefined) {
        const found = range(target.offset, target.offset + (target.find?.length || 1))
        if (found) {
          v.scrollTop += found.getBoundingClientRect().top - v.getBoundingClientRect().top - 100
          if (target.find && CSS.highlights) CSS.highlights.set('found', new Highlight(found))
        }
      }
    }
    apply()
    let live = true
    Promise.all([
      document.fonts.ready,
      ...Array.from(v.querySelectorAll('img')).map((im) => im.decode().catch(() => null)),
    ]).then(() => {
      if (!live) return
      apply()
      restore.current = false
      remember()
    })
    return () => {
      live = false
      restore.current = false
    }
  }, [target])
  useLayoutEffect(() => {
    if (!restore.current) seek(scroll.current)
  }, [prefs, left, right, focus, width, viewport])
  useEffect(() => {
    if (tab === 0) document.querySelector('.toc .current')?.scrollIntoView({ block: 'nearest' })
  }, [ch, tab, left])
  function selection() {
    const s = window.getSelection()
    if (
      !s?.rangeCount ||
      s.isCollapsed ||
      !body.current?.contains(s.anchorNode) ||
      !body.current.contains(s.focusNode)
    )
      return select(undefined)
    const selected = s.getRangeAt(0)
    const rect = selected.getBoundingClientRect()
    const before = new Range()
    before.selectNodeContents(body.current)
    before.setEnd(selected.startContainer, selected.startOffset)
    const start = before.toString().length
    const quote = selected.toString()
    if (!quote.trim()) return
    select({
      start,
      end: start + quote.length,
      quote,
      x: Math.max(148, Math.min(innerWidth - 148, rect.left + rect.width / 2)),
      y: rect.top > 130 ? rect.top - 52 : Math.min(innerHeight - 60, rect.bottom + 8),
    })
  }
  function annotate(note: boolean) {
    if (!sel) return
    const { quote, start, end } = sel
    const m = { quote, start, end, ch, pos, note: '' }
    if (note) edit(m)
    else {
      save([...marks, m])
      toast('已保存到笔记')
    }
    select(undefined)
    window.getSelection()?.removeAllRanges()
  }
  function clickBody(e: React.MouseEvent) {
    const el = e.target as HTMLElement
    if (el instanceof HTMLImageElement) zoom(el.src)
    const a = el.closest('a')
    if (a?.dataset.dest) {
      e.preventDefault()
      const i = chapters.findIndex((c) => c.path === a.dataset.dest)
      if (i < 0) return toast('没有找到链接指向的章节')
      go(i, 0, a.dataset.anchor)
      returnTo({ ch, pos })
    }
  }
  return (
    <>
      <header>
        <div className="branding">
          <img src="/logo.svg" width="32" />
          <b>拾页</b>
          <i />
          <button className="shelf" onClick={shelf} title="我的书架">
            <Library size={18} />
            书架
          </button>
          <div className="spacer" />
          <button title="目录面板" onClick={() => showNav(!left || focus)}>
            <PanelLeft size={19} />
          </button>
        </div>
        <div className="book-title" title={book.title}>
          {book.title}
        </div>
        <div className="tools">
          <button title="搜索全书 (Ctrl+F)" onClick={() => showNav(!left || tab !== 3, 3)}>
            <Search />
          </button>
          <button
            title="阅读样式"
            className={'aa ' + (appearance ? 'active' : '')}
            onClick={() => settings(!appearance)}
          >
            Aa
          </button>
          <button
            title={bookmarked ? '取消书签' : '添加书签'}
            className={bookmarked ? 'accent' : ''}
            onClick={bookmark}
          >
            <Bookmark fill={bookmarked ? 'currentColor' : 'none'} />
          </button>
          <button title={focus ? '退出专注阅读' : '专注阅读'} onClick={() => full(!focus)}>
            {focus ? <Minimize /> : <Maximize />}
          </button>
          <i />
          <button
            title="AI 伴读"
            className={'ai-toggle ' + (right && !focus ? 'active' : '')}
            onClick={() => showAI(!right || focus)}
          >
            <Sparkles />
            <span>AI 伴读</span>
          </button>
        </div>
      </header>
      {appearance && (
        <>
          <button className="dismiss" aria-label="关闭样式" onClick={() => settings(false)} />
          <Appearance prefs={prefs} change={change} />
        </>
      )}
      <div
        className={'workspace ' + (left && !focus ? 'has-left ' : '') + (right && !focus ? 'has-right ' : '')}
      >
        {small && !focus && (left || (right && innerWidth < 820)) && (
          <button
            className="shade"
            aria-label="收起侧栏"
            onClick={() => {
              nav(false)
              if (innerWidth < 820) ai(false)
            }}
          />
        )}
        <aside className="left">
          <div className="tabs">
            {tabs.map((name, i) => (
              <button key={name} className={tab === i ? 'chosen' : ''} onClick={() => choose(i)}>
                {name}
              </button>
            ))}
            <div className="spacer" />
            {tab === 0 && (
              <button
                title={expanded.length ? '全部折叠' : '全部展开'}
                onClick={() => expand(expanded.length ? [] : chapters.map((_, i) => i))}
              >
                {expanded.length ? <ChevronsDownUp size={17} /> : <ChevronsUpDown size={17} />}
              </button>
            )}
            {tab === 3 && (
              <button title="关闭搜索" onClick={() => choose(0)}>
                <X size={17} />
              </button>
            )}
          </div>
          {tab === 0 ? (
            <div className="toc">
              {chapters.map((c, i) => (
                <div key={i}>
                  <div className={'row ' + (ch === i ? 'current' : '')}>
                    {c.sections.length ? (
                      <button
                        title={expanded.includes(i) ? '折叠小节' : '展开小节'}
                        onClick={() =>
                          expand(expanded.includes(i) ? expanded.filter((k) => k !== i) : [...expanded, i])
                        }
                      >
                        {expanded.includes(i) ? <ChevronDown /> : <ChevronRight />}
                      </button>
                    ) : (
                      <div />
                    )}
                    <button
                      title={c.title}
                      onClick={() => {
                        go(i)
                        if (!expanded.includes(i)) expand([i])
                      }}
                    >
                      {c.no && <span>{n(c.no)}</span>}
                      <b>{c.title}</b>
                    </button>
                  </div>
                  {expanded.includes(i) && c.sections.length > 0 && (
                    <div className="sub">
                      {c.sections.map((s) => (
                        <button key={s.id} title={s.title} onClick={() => go(i, 0, s.id)}>
                          {s.title}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : tab === 3 ? (
            <div className="results">
              <input
                type="search"
                autoFocus
                placeholder="搜索全书…"
                value={query}
                onChange={(e) => search(e.target.value)}
              />
              {query && (
                <small>
                  {results.length === 200 ? '显示前 200 条' : '找到 ' + results.length + ' 条结果'}
                </small>
              )}
              {results.map((r) => (
                <button key={r.ch + '-' + r.at} onClick={() => go(r.ch, 0, undefined, r.at, r.hit)}>
                  <small>{chapters[r.ch].title}</small>
                  {r.before}
                  <mark>{r.hit}</mark>
                  {r.after}
                </button>
              ))}
            </div>
          ) : (
            <div className="results">
              {tab === 2 && (
                <button
                  className="export"
                  onClick={() => exportStudy(book, marks).catch(() => toast('暂时无法导出，请稍后重试'))}
                >
                  <Download size={15} />
                  导出笔记与对话
                </button>
              )}
              {!marks.some((m) => !!m.quote === (tab === 2)) && (
                <div className="empty">
                  {tab === 1 ? '点击顶部书签，记住当前位置' : '选中正文即可划线或写笔记'}
                </div>
              )}
              {marks
                .filter((m) => !!m.quote === (tab === 2))
                .map((m, i) => (
                  <div className="mark" key={i}>
                    <button onClick={() => go(m.ch, m.pos, undefined, m.start)}>
                      <small>
                        {chapters[m.ch].title} · {fmt(m.pos)}
                      </small>
                      {m.quote?.slice(0, 120)}
                      {m.note && <p>{m.note}</p>}
                    </button>
                    {m.quote && (
                      <button title="编辑笔记" onClick={() => edit(m)}>
                        <NotebookPen size={15} />
                      </button>
                    )}
                    <button
                      title="删除"
                      onClick={() => {
                        save(marks.filter((a) => a !== m))
                      }}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                ))}
            </div>
          )}
          <div className="total">
            <div className="between">
              全书进度<span>{fmt(progress)}</span>
            </div>
            <div>
              <b style={{ width: fmt(progress) }} />
            </div>
          </div>
        </aside>
        <main>
          {back && (
            <button
              className="return popup"
              onClick={() => {
                go(back.ch, back.pos)
                returnTo(undefined)
              }}
            >
              <ArrowLeft size={15} />
              返回原处
            </button>
          )}
          <div
            className="scroll"
            ref={view}
            onScroll={() => {
              remember()
              select(undefined)
            }}
            onMouseDown={() => select(undefined)}
            onMouseUp={selection}
            onTouchEnd={() => setTimeout(selection, 60)}
          >
            <article
              data-font={prefs.font}
              style={
                {
                  '--size': prefs.size + 'px',
                  '--line': prefs.line,
                  '--width': prefs.width + 'px',
                } as CSSProperties
              }
            >
              <div className="chapter">
                <Mountains />
                <div className="chapter-num">
                  {chapter.no
                    ? '第 ' + chapter.no + ' 章'
                    : chapter.title.startsWith('前言')
                      ? '卷首'
                      : chapter.title.startsWith('后记')
                        ? '卷末'
                        : chapters.length > 1
                          ? '第 ' + (ch + 1) + ' 节'
                          : book.author || '正文'}
                </div>
                <h1>{chapter.title}</h1>
              </div>
              <div className="prose" ref={body} onClick={clickBody} dangerouslySetInnerHTML={chapterHTML} />
              <button className="end" onClick={() => (ch === chapters.length - 1 ? shelf() : go(ch + 1))}>
                {ch === chapters.length - 1 ? '读完了，返回书架' : '下一章 · ' + chapters[ch + 1].title}
                <ChevronRight size={16} />
              </button>
            </article>
          </div>
          <footer>
            <button disabled={ch === 0} onClick={() => go(ch - 1)}>
              <ChevronLeft />
              上一章
            </button>
            <input
              aria-label="章节进度"
              title={'本章已读 ' + fmt(pos)}
              type="range"
              min={0}
              max={1000}
              value={Math.round(pos * 1000)}
              style={{ '--progress': fmt(pos) } as CSSProperties}
              onChange={(e) => seek(e.target.valueAsNumber / 1000)}
            />
            <span>{fmt(pos)}</span>
            <button disabled={ch === chapters.length - 1} onClick={() => go(ch + 1)}>
              下一章
              <ChevronRight />
            </button>
          </footer>
        </main>
        <Companion
          panel={{
            width,
            maxWidth,
            height: viewport.height,
            wide,
            resize: (size) => {
              expandChat(false)
              setChatWidth(size)
            },
            toggle: () => expandChat(!wide),
          }}
          book={book}
          ch={ch}
          quote={citation?.quote || ''}
          selectionStart={citation?.start}
          clear={() => cite((value) => (value === citation ? undefined : value))}
          locate={(t) => {
            go(t.ch, 0, undefined, t.offset, t.quote || undefined)
            if (innerWidth < 820) showAI(false)
          }}
          close={() => showAI(false)}
          near={visibleOffset}
        />
      </div>
      {msg && <div className="toast">{msg}</div>}
      {sel && (
        <div
          className="selection popup"
          style={{ left: sel.x, top: sel.y }}
          onMouseDown={(e) => e.preventDefault()}
        >
          <button
            onClick={() => {
              cite(sel)
              showAI(true)
              select(undefined)
            }}
          >
            <Sparkles />问 AI
          </button>
          <button onClick={() => annotate(false)}>
            <Highlighter />
            划线
          </button>
          <button onClick={() => annotate(true)}>
            <NotebookPen />
            笔记
          </button>
          <button
            title="复制选文"
            onClick={() => {
              navigator.clipboard.writeText(sel.quote)
              toast('已复制')
              select(undefined)
            }}
          >
            <Copy />
          </button>
        </div>
      )}
      {editing && (
        <Dialog title="读书笔记" close={() => edit(undefined)}>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              save([
                ...marks.filter((m) => m !== editing),
                { ...editing, note: String(new FormData(e.currentTarget).get('note')) },
              ])
              edit(undefined)
              toast('已保存笔记')
            }}
          >
            <blockquote>{editing.quote}</blockquote>
            <textarea
              rows={5}
              name="note"
              autoFocus
              defaultValue={editing.note}
              placeholder="记下你的想法…"
            />
            <button className="import">保存笔记</button>
          </form>
        </Dialog>
      )}
      {img && (
        <div className="backdrop zoom" onClick={() => zoom('')}>
          <img src={img} alt="放大查看" />
        </div>
      )}
    </>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
