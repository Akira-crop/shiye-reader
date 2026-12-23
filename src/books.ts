import { unzipSync, strFromU8 } from 'fflate'
import DOMPurify from 'dompurify'
import { marked } from 'marked'
import { get, set, del, keys } from 'idb-keyval'
import { conversations, titleOf } from './history'
import { cardMarkdown, type Card, type SourceRef } from './study'

export type Source = { id: string; name: string; bytes: ArrayBuffer }
export type Entry = { id: string; name: string; title: string; author: string }
export type Chapter = {
  path: string
  title: string
  no: string
  html: string
  text: string
  sections: { title: string; id: string }[]
}
export type Book = Entry & { chapters: Chapter[]; cover?: string; release: () => void }
export type Mark = { ch: number; pos: number; quote?: string; note?: string; start?: number; end?: number }
export type Turn = {
  chatTitle?: string
  pinned?: boolean
  sources?: SourceRef[]
  thread?: string
  at?: number
  interrupted?: boolean
  ch: number
  question: string
  answer: string
  quote?: string
  scope?: string
  offset?: number
  settings?: string
}

const allowed = [
  'p',
  'br',
  'div',
  'b',
  'i',
  'hr',
  'em',
  'mark',
  'strong',
  'a',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'figure',
  'section',
  'aside',
  'article',
  'img',
  'sup',
  'sub',
  'ul',
  'ol',
  'li',
  'table',
  'th',
  'td',
  'thead',
  'tbody',
  'tr',
  'tfoot',
  'pre',
  'code',
  'blockquote',
  'span',
  'figcaption',
  'dl',
  'dt',
  'dd',
  'ruby',
  'rt',
  'rp',
  'small',
  'del',
  's',
  'u',
  'caption',
  'details',
  'summary',
  'kbd',
  'math',
  'mrow',
  'mi',
  'mn',
  'mo',
  'mtext',
  'msup',
  'msub',
  'msubsup',
  'mfrac',
  'msqrt',
  'mover',
  'munder',
]
function clean(source: string) {
  return (
    DOMPurify.sanitize(source, {
      ALLOWED_TAGS: allowed,
      ALLOWED_ATTR: [
        'id',
        'href',
        'src',
        'alt',
        'title',
        'rowspan',
        'colspan',
        'start',
        'data-number',
        'name',
      ],
      ALLOW_DATA_ATTR: false,
      ALLOW_ARIA_ATTR: false,
      RETURN_DOM_FRAGMENT: true,
    }) ?? document.createDocumentFragment()
  )
}
function xml(source: string) {
  return new DOMParser().parseFromString(source, 'application/xml')
}
function decode(s: string) {
  try {
    return decodeURIComponent(s)
  } catch {
    return s
  }
}
function resolve(base: string, raw: string) {
  if (!raw) return base
  try {
    return decode(new URL(raw, 'https://epub.invalid/' + base).pathname.slice(1))
  } catch {
    return ''
  }
}
function parseChapter(
  source: string,
  path: string,
  name: string,
  image: (path: string) => string | undefined,
) {
  const wrapper = document.createElement('div')
  const body = source.match(/<body\b[^>]*>([\s\S]*)<\/body\s*>/i)?.[1] ?? source
  wrapper.append(
    clean(
      body
        .replace(/<image\b[^>]*?href=["']([^"']+)["'][^>]*>/gi, '<img src="$1">')
        .replace(/<\/?svg\b[^>]*>/gi, ''),
    ),
  )
  for (const img of wrapper.querySelectorAll('img')) {
    const src = img.getAttribute('src') || ''
    const url = /^data:image\/(png|jpeg|gif|webp);base64,/i.test(src) ? src : image(resolve(path, src))
    if (url) img.src = url
    else img.replaceWith(img.alt || '')
  }
  for (const link of wrapper.querySelectorAll('a')) {
    const href = link.getAttribute('href')
    if (!href) continue
    if (/^https?:\/\//i.test(href)) {
      link.target = '_blank'
      link.rel = 'noopener noreferrer'
    } else {
      const [part, anchor] = href.split('#')
      link.dataset.dest = resolve(path, part)
      link.dataset.anchor = decode(anchor || '')
      link.href = '#'
    }
  }
  for (const table of wrapper.querySelectorAll('table')) {
    const scroll = document.createElement('div')
    scroll.className = 'table-scroll'
    table.before(scroll)
    scroll.append(table)
  }
  for (const note of wrapper.querySelectorAll<HTMLElement>('aside[id^="fn"]')) {
    note.dataset.number = note.id.slice(2)
  }
  const first = wrapper.firstElementChild?.matches('section,article,div')
    ? wrapper.firstElementChild.firstElementChild
    : wrapper.firstElementChild
  const heading = first?.matches('h1,h2,h3') ? first : null
  const no = heading?.getAttribute('data-number') || ''
  const title =
    (heading?.textContent || name)
      .trim()
      .replace(no ? new RegExp('^' + no.replace(/[^\d.]/g, '') + '\\s+') : /$^/, '') || name
  if (heading) {
    const target = document.createElement('span')
    target.id = heading.id
    heading.replaceWith(target)
  }
  const headers = wrapper.querySelectorAll('h1,h2,h3')
  const level = Array.from(headers).sort((a, b) => a.tagName.localeCompare(b.tagName))[0]?.tagName
  const sections = Array.from(headers)
    .filter((h) => h.tagName === level)
    .map((h, i) => {
      if (!h.id) h.id = 'shiye-section-' + i
      return { id: h.id, title: h.textContent?.trim() || '' }
    })
  return { path, title, no, sections, html: wrapper.innerHTML, text: wrapper.textContent || '' }
}

function epub(source: Source, urls: Map<string, string>) {
  let size = 0
  const files = unzipSync(new Uint8Array(source.bytes), {
    filter: (f) => {
      size += f.originalSize
      if (size > 320 * 1024 * 1024) throw Error('解压后超过 320 MB，请使用较小的 EPUB。')
      return true
    },
  })
  const read = (path: string) => (files[path] ? strFromU8(files[path]) : '')
  const opf = xml(read('META-INF/container.xml')).querySelector('rootfile')?.getAttribute('full-path')
  if (!opf) throw Error('无法读取这本 EPUB 的目录文件。')
  const pkg = xml(read(opf))
  const title = pkg.getElementsByTagNameNS('*', 'title')[0]?.textContent?.trim() || source.name
  const author = pkg.getElementsByTagNameNS('*', 'creator')[0]?.textContent?.trim() || ''
  const manifest = new Map<string, string>()
  const coverId = pkg.querySelector('meta[name="cover"]')?.getAttribute('content')
  let cover = '',
    nav = '',
    ncx = ''
  for (const item of pkg.querySelectorAll('manifest > item')) {
    const path = resolve(opf, item.getAttribute('href') || '')
    manifest.set(item.id, path)
    const props = item.getAttribute('properties')?.split(/\s+/) || []
    if (item.id === coverId || props.includes('cover-image')) cover = path
    if (props.includes('nav')) nav = path
    if (item.getAttribute('media-type') === 'application/x-dtbncx+xml') ncx = path
  }
  function image(path: string) {
    if (urls.has(path)) return urls.get(path)
    const data = files[path]
    const ext = path.split('.').pop()?.toLowerCase() || ''
    if (!data || !['png', 'jpg', 'jpeg', 'gif', 'svg', 'webp', 'avif', 'bmp'].includes(ext)) return
    const url = URL.createObjectURL(
      new Blob([new Uint8Array(data)], {
        type: 'image/' + (ext === 'svg' ? 'svg+xml' : ext === 'jpg' ? 'jpeg' : ext),
      }),
    )
    urls.set(path, url)
    return url
  }
  const names = new Map<string, string>()
  const index = xml(read(nav || ncx))
  for (const a of index.querySelectorAll(nav ? 'nav a' : 'navPoint content')) {
    const path = resolve(nav || ncx, a.getAttribute(nav ? 'href' : 'src') || '')
    const label = (nav ? a : a.parentElement?.querySelector('navLabel text'))?.textContent?.trim()
    if (label && !names.has(path)) names.set(path, label)
  }
  const chapters: Chapter[] = []
  for (const ref of pkg.querySelectorAll('spine > itemref')) {
    const path = manifest.get(ref.getAttribute('idref') || '')
    if (!path || path === nav || !files[path]) continue
    const data = read(path)
    if (
      /epub:type="titlepage"|<body[^>]+id="cover"/i.test(data) &&
      pkg.querySelectorAll('itemref').length > 3
    )
      continue
    const ch = parseChapter(data, path, names.get(path) || '第 ' + (chapters.length + 1) + ' 节', image)
    if (ch.text.trim() || ch.html.includes('<img')) chapters.push(ch)
  }
  return { title, author, chapters, cover: image(cover) }
}
function plain(source: Source) {
  const title = source.name.replace(/\.[^.]+$/, '')
  const isMD = /\.md$|\.markdown$/i.test(source.name)
  let text = new TextDecoder().decode(source.bytes)
  if (text.includes('\uFFFD')) text = new TextDecoder('gb18030').decode(source.bytes)
  const chunks = text
    .replace(/\r\n?/g, '\n')
    .split(isMD ? /^(?=# (?!#))/m : /^(?=第[零一二三四五六七八九十百千万两〇\d]+[卷章节回部篇][^\n]{0,60}$)/m)
  const chapters = chunks
    .filter((s) => s.trim())
    .map((s, i) => {
      const lines = s.trim().split('\n')
      const name =
        !isMD && /^第.+[卷章节回部篇]/.test(lines[0])
          ? lines.shift()!
          : i === 0
            ? title
            : '第 ' + (i + 1) + ' 节'
      const html = isMD
        ? marked.parse(s, { async: false })
        : lines.map((l) => '<p>' + l.replaceAll('&', '&amp;').replaceAll('<', '&lt;') + '</p>').join('')
      return parseChapter(html, 'part-' + i, name, () => undefined)
    })
  return { title, author: isMD ? 'Markdown' : '纯文本', chapters }
}
export function openSource(source: Source): Book {
  const urls = new Map<string, string>()
  const release = () => urls.forEach((url) => URL.revokeObjectURL(url))
  try {
    const parsed = /\.epub$/i.test(source.name) ? epub(source, urls) : plain(source)
    if (!parsed.chapters.length) throw Error('未找到可阅读的正文。')
    return { id: source.id, name: source.name, ...parsed, release }
  } catch (e) {
    release()
    throw e
  }
}
export async function saveSource(name: string, bytes: ArrayBuffer) {
  if (!/\.(epub|txt|md|markdown)$/i.test(name)) throw Error('请选择 EPUB、TXT 或 Markdown 文件。')
  const hash = await crypto.subtle.digest('SHA-256', bytes)
  const id = Array.from(new Uint8Array(hash), (n) => n.toString(16).padStart(2, '0')).join('')
  const source = { name, id, bytes }
  const book = openSource(source)
  const entry: Entry = { name, id, title: book.title, author: book.author }
  try {
    await set('file:' + id, source)
    await set('meta:' + id, entry)
  } catch (e) {
    book.release()
    throw e
  }
  return book
}
export async function library() {
  const ids = (await keys<string>()).filter((k) => String(k).startsWith('meta:'))
  return Promise.all(ids.map((id) => get<Entry>(id).then((item) => item!)))
}
export async function loadBook(id: string) {
  const source = await get<Source>('file:' + id)
  if (!source) throw Error('未找到书籍，请重新导入。')
  return openSource(source)
}
export async function removeBook(id: string) {
  await Promise.all(['file:', 'meta:', 'chat:', 'marks:', 'cards:'].map((k) => del(k + id)))
  localStorage.removeItem('pos:' + id)
  localStorage.removeItem('activeChat:' + id)
}

export async function exportStudy(book: Book, marks: Mark[]) {
  const history = (await get<Turn[]>('chat:' + book.id)) || []
  const lines = ['# ' + book.title, book.author, '## 摘录与笔记']
  const quoted = (text: string) =>
    text
      .split('\n')
      .map((l) => '> ' + l)
      .join('\n')
  for (const item of marks.filter((m) => m.quote).sort((a, b) => a.ch - b.ch || a.pos - b.pos)) {
    lines.push('### ' + book.chapters[item.ch].title, quoted(item.quote!), item.note || '')
  }
  lines.push('## 伴读对话')
  conversations(history).forEach(({ turns }, n) => {
    lines.push('### 对话 ' + (n + 1) + ' · ' + titleOf(turns).replace(/\s+/g, ' ').slice(0, 60))
    turns.forEach((t, i) => {
      lines.push('#### ' + (i + 1) + '. ' + (book.chapters[t.ch]?.title || ''))
      if (t.settings) lines.push([t.settings, t.scope].filter(Boolean).join(' · '))
      if (t.quote) lines.push(quoted(t.quote))
      lines.push('**提问**', t.question, t.interrupted ? '**回答（未完成）**' : '**回答**', t.answer)
      t.sources?.forEach((source, i) => lines.push(quoted('原文 ' + (i + 1) + ' · ' + source.quote)))
    })
  })
  const cards = await get<Card[]>('cards:' + book.id)
  if (cards?.length) lines.push('## 知识卡片', cardMarkdown(cards, book.chapters))
  downloadMarkdown(book, '学习笔记', lines.join('\n\n'))
}
export function downloadMarkdown(book: Book, suffix: string, text: string) {
  const a = document.createElement('a')
  a.download = book.title.replace(/[\\/:*?"<>|]/g, '-') + '-' + suffix + '.md'
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/markdown;charset=utf-8' }))
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1500)
}
