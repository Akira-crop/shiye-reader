import { memo, useLayoutEffect, useRef, useState } from 'react'
import DOMPurify from 'dompurify'
import { Marked, type TokenizerAndRendererExtension } from 'marked'
import { diagramStart, diagramToken, diagramUrl } from './diagram'
import { Maximize2, Minus, Plus, X } from 'lucide-react'
import hljs from 'highlight.js/lib/core'
import javascript from 'highlight.js/lib/languages/javascript'
import typescript from 'highlight.js/lib/languages/typescript'
import python from 'highlight.js/lib/languages/python'
import sql from 'highlight.js/lib/languages/sql'
import json from 'highlight.js/lib/languages/json'
import bash from 'highlight.js/lib/languages/bash'
import css from 'highlight.js/lib/languages/css'
import xml from 'highlight.js/lib/languages/xml'
import katex from 'katex'
import 'katex/dist/katex.min.css'
import type { SourceRef } from './study'

for (const [name, language] of Object.entries({ javascript, typescript, python, sql, json, bash, css, xml }))
  hljs.registerLanguage(name, language)

function render(text: string, streaming: boolean) {
  const diagrams: string[] = []
  const svgExtension = (level: 'block' | 'inline'): TokenizerAndRendererExtension => ({
    name: 'diagram-' + level,
    level,
    start: (src) => src.search(diagramStart),
    tokenizer(src) {
      const token = diagramToken(src, streaming)
      if (!token) return
      return { type: 'diagram-' + level, raw: token.raw, index: diagrams.push(token.source) - 1 }
    },
    renderer: (token) => '<span data-diagram="' + token.index + '"></span>',
  })
  const formulas: { tex: string; block: boolean }[] = []
  const parser = new Marked({
    gfm: true,
    // Markdown is data, so untrusted inline HTML never becomes a UI control.
    renderer: { html: ({ text }) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;') },
    extensions: [
      svgExtension('block'),
      svgExtension('inline'),
      {
        name: 'formula',
        level: 'inline',
        start: (src) => src.search(/\$|\\[(\[]/),
        tokenizer(src) {
          const match =
            /^(?:\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\\\((.+?)\\\)|\$(?!\s)([^$\n]+?)(?<!\s)\$(?!\d))/.exec(
              src,
            )
          if (!match) return
          const index =
            formulas.push({
              tex: match[1] || match[2] || match[3] || match[4],
              block: !!(match[1] || match[2]),
            }) - 1
          return { type: 'formula', raw: match[0], index }
        },
        renderer: (token) => '<span data-formula="' + token.index + '"></span>',
      },
    ],
  })
  const dom =
    DOMPurify.sanitize(parser.parse(text, { async: false }), {
      ALLOWED_TAGS: [
        'p',
        'br',
        'hr',
        'em',
        'strong',
        'del',
        'a',
        'h1',
        'h2',
        'h3',
        'h4',
        'h5',
        'h6',
        'ul',
        'ol',
        'li',
        'table',
        'th',
        'td',
        'thead',
        'tbody',
        'tr',
        'pre',
        'code',
        'blockquote',
        'span',
      ],
      ALLOWED_ATTR: ['href', 'title', 'start', 'class', 'data-formula', 'data-diagram'],
      ALLOW_DATA_ATTR: false,
      RETURN_DOM_FRAGMENT: true,
    }) ?? document.createDocumentFragment()
  for (const a of dom.querySelectorAll('a')) {
    if (!/^https?:\/\//i.test(a.getAttribute('href') || '')) a.replaceWith(...a.childNodes)
    else {
      a.target = '_blank'
      a.rel = 'noopener noreferrer'
    }
  }
  for (const node of dom.querySelectorAll<HTMLElement>('[data-formula]')) {
    const f = formulas[Number(node.dataset.formula)]
    if (!f) continue
    try {
      katex.render(f.tex, node, {
        displayMode: f.block,
        throwOnError: true,
        trust: false,
        strict: 'ignore',
        maxSize: 10,
        maxExpand: 500,
      })
    } catch {
      node.textContent = f.tex
    }
  }
  for (const table of dom.querySelectorAll('table')) {
    const box = document.createElement('div')
    box.className = 'table-scroll'
    box.tabIndex = 0
    table.before(box)
    box.append(table)
  }
  for (const placeholder of dom.querySelectorAll<HTMLElement>('[data-diagram]')) {
    const pre = document.createElement('pre')
    const code = document.createElement('code')
    code.className = 'language-svg'
    code.textContent = diagrams[Number(placeholder.dataset.diagram)]
    pre.append(code)
    placeholder.replaceWith(pre)
  }
  for (const pre of dom.querySelectorAll('pre')) {
    const code = pre.querySelector('code')
    if (!code) continue
    const language = code.className.match(/language-([\w.+#-]+)/)?.[1]?.toLowerCase() || 'text'
    const src = code.textContent || ''
    const token = diagramToken(src.trim(), false)
    const isDiagram = language === 'svg' || (token && token.raw === src.trim())
    const markup = token?.raw === src.trim() ? token.source : src.trim()
    if (isDiagram && streaming && !/<\/svg\s*>/i.test(markup)) {
      const pending = document.createElement('div')
      pending.className = 'diagram-pending'
      pending.textContent = '正在绘制 SVG…'
      pre.replaceWith(pending)
      continue
    }
    const url = isDiagram ? diagramUrl(markup) : undefined
    if (src.length < 32000 && hljs.getLanguage(language))
      code.innerHTML = hljs.highlight(src, { language, ignoreIllegals: true }).value
    const box = document.createElement('div')
    box.className = 'snippet'
    pre.before(box)
    const bar = document.createElement('div')
    bar.className = 'snippet-head'
    const label = document.createElement('span')
    label.textContent = isDiagram ? 'SVG' : language
    bar.append(label)
    if (url) {
      box.classList.add('diagram')
      const preview = document.createElement('button')
      preview.className = 'diagram-preview'
      preview.dataset.action = 'zoom'
      preview.title = '放大查看 SVG'
      const img = document.createElement('img')
      img.alt = 'SVG 图示'
      img.src = url
      preview.append(img)
      box.append(preview)
      for (const [action, name] of [
        ['source', '源码'],
        ['zoom', '放大'],
      ]) {
        const button = document.createElement('button')
        button.dataset.action = action
        button.textContent = name
        bar.append(button)
      }
    }
    for (const [action, name] of [
      ['wrap', '换行'],
      ['copy', '复制代码'],
    ]) {
      const button = document.createElement('button')
      button.dataset.action = action
      button.textContent = name
      if (action === 'wrap') button.setAttribute('aria-pressed', 'false')
      bar.append(button)
    }
    box.append(bar, pre)
    if (isDiagram && !url) {
      const hint = document.createElement('div')
      hint.className = 'diagram-pending'
      hint.textContent = 'SVG 不完整或包含不支持的图形，已显示源码。'
      bar.after(hint)
    }
  }
  return dom
}

function showSource(box: Element, active: boolean) {
  box.classList.toggle('show-source', active)
  box.querySelector('[data-action="source"]')!.textContent = active ? '预览' : '源码'
}

function DiagramViewer({ url, close }: { url: string; close: () => void }) {
  const modal = useRef<HTMLDialogElement>(null)
  const [zoom, setZoom] = useState(1)
  useLayoutEffect(() => {
    const element = modal.current!
    element.showModal()
    return () => element.close()
  }, [])
  return (
    <dialog
      className="diagram-viewer"
      aria-label="放大查看 SVG"
      ref={modal}
      onCancel={close}
      onKeyDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <div className="diagram-toolbar">
        <strong>SVG 图示</strong>
        <div className="spacer" />
        <button title="缩小" disabled={zoom <= 1} onClick={() => setZoom(zoom - 0.5)}>
          <Minus size={16} />
        </button>
        <button title="适应窗口" onClick={() => setZoom(1)}>
          {zoom === 1 ? <Maximize2 size={15} /> : zoom * 100 + '%'}
        </button>
        <button title="放大" disabled={zoom >= 4} onClick={() => setZoom(zoom + 0.5)}>
          <Plus size={16} />
        </button>
        <button title="关闭图示" onClick={close}>
          <X size={18} />
        </button>
      </div>
      <div className="diagram-canvas">
        <img src={url} alt="SVG 图示" style={{ height: zoom * 100 + '%', width: zoom * 100 + '%' }} />
      </div>
    </dialog>
  )
}

function setWrap(box: Element, wrapped: boolean) {
  box.classList.toggle('wrapped', wrapped)
  const button = box.querySelector('[data-action="wrap"]')!
  button.setAttribute('aria-pressed', String(wrapped))
  button.textContent = wrapped ? '取消换行' : '换行'
}

function addCitations(next: DocumentFragment, sources: SourceRef[]) {
  sources.forEach((source, index) => {
    const walker = document.createTreeWalker(next, NodeFilter.SHOW_TEXT)
    while (walker.nextNode()) {
      const node = walker.currentNode as Text
      if (node.parentElement?.closest('code,pre,a,button,.katex')) continue
      const at = node.data.indexOf(source.quote)
      if (at === -1) continue
      const end = at + source.quote.length
      const button = document.createElement('button')
      button.className = 'source-index'
      button.dataset.source = String(index)
      button.title = '查看原文 · ' + source.quote
      button.textContent = String(index + 1)
      node.splitText(end + Number(/[」”"]/.test(node.data.charAt(end)))).before(button)
      break
    }
  })
}

export default memo(function Answer({
  text,
  streaming,
  sources,
  visit,
}: {
  text: string
  streaming: boolean
  sources?: SourceRef[]
  visit: (source: SourceRef) => void
}) {
  const root = useRef<HTMLDivElement>(null)
  const [expanded, expand] = useState('')
  useLayoutEffect(() => {
    const target = root.current!
    const next = render(text, streaming)
    if (sources?.length) addCitations(next, sources)
    // Keep completed blocks in place while the tail streams in.
    const snippets = target.querySelectorAll('.snippet')
    next.querySelectorAll('.snippet').forEach((box, i) => {
      if (snippets[i]?.classList.contains('wrapped')) setWrap(box, true)
      if (box.classList.contains('diagram') && snippets[i]?.classList.contains('show-source'))
        showSource(box, true)
    })
    const nodes = Array.from(next.childNodes)
    nodes.forEach((node, i) => {
      const current = target.childNodes[i]
      if (!current) target.append(node)
      else if (!current.isEqualNode(node)) {
        const scroller =
          current instanceof HTMLElement &&
          (current.matches('.table-scroll') ? current : current.querySelector('pre'))
        const x = scroller && scroller.scrollLeft
        current.replaceWith(node)
        if (x && node instanceof HTMLElement) (node.querySelector('pre') || node).scrollLeft = x
      }
    })
    while (target.childNodes.length > nodes.length) target.lastChild!.remove()
  }, [text, sources, streaming])
  const [notice, notify] = useState('')
  return (
    <div className="answer-body">
      <div
        className="answer"
        ref={root}
        onClick={async (event) => {
          const button = (event.target as HTMLElement).closest('button')
          const source = sources?.[Number(button?.dataset.source)]
          if (source) return visit(source)
          const box = button?.closest('.snippet')
          if (!box || !button) return
          if (button.dataset.action === 'zoom') return expand(box.querySelector('img')!.src)
          if (button.dataset.action === 'source')
            return showSource(box, !box.classList.contains('show-source'))
          if (button.dataset.action === 'wrap') {
            setWrap(box, !box.classList.contains('wrapped'))
          } else {
            try {
              await navigator.clipboard.writeText(box.querySelector('code')?.textContent || '')
              notify('代码已复制')
            } catch {
              notify('无法写入剪贴板，请手动复制')
            }
            setTimeout(() => notify(''), 1700)
          }
        }}
      />
      {expanded && <DiagramViewer url={expanded} close={() => expand('')} />}
      {notice && (
        <div className="toast" role="status">
          {notice}
        </div>
      )}
    </div>
  )
})
