// SVG from an answer is untrusted. Rebuild a static document and use it only
// as an image, never as markup in the reader's DOM.
const ns = 'http://www.w3.org/2000/svg'
const shapes = new Set(
  'svg g defs title desc text tspan path rect circle ellipse line polyline polygon marker clipPath mask linearGradient radialGradient stop pattern'.split(
    ' ',
  ),
)
const paint = new Set(
  'fill fill-opacity fill-rule opacity color stroke stroke-width stroke-dasharray stroke-dashoffset stroke-linecap stroke-linejoin stroke-opacity stroke-miterlimit text-anchor dominant-baseline alignment-baseline baseline-shift font-family font-size font-weight font-style letter-spacing word-spacing text-decoration stop-color stop-opacity marker-start marker-mid marker-end clip-path mask vector-effect paint-order transform visibility display'.split(
    ' ',
  ),
)
const geometry = new Set(
  'id class viewBox preserveAspectRatio width height x y dx dy x1 y1 x2 y2 cx cy r rx ry fx fy fr rotate d points pathLength textLength lengthAdjust refX refY markerWidth markerHeight markerUnits orient gradientUnits gradientTransform spreadMethod offset patternUnits patternTransform maskUnits clipPathUnits'.split(
    ' ',
  ),
)

function safePaint(value: string) {
  return (
    !/[\\@;{}<>/*]/.test(value) &&
    !/(?:url|image|var)\s*\(/i.test(value.replace(/url\(\s*#[\w:.-]+\s*\)/gi, ''))
  )
}

function styleRules(value: string) {
  // Only presentation declarations. No imports, remote fonts or CSS selectors
  // outside the basic type/class/id selectors used by flowcharts.
  return value
    .split(';')
    .filter((declaration) => {
      const key = declaration.split(':')[0]?.trim()
      return paint.has(key) && safePaint(declaration)
    })
    .join(';')
}

export function diagramUrl(raw: string) {
  if (raw.length > 400000 || /<!DOCTYPE|<!ENTITY/i.test(raw)) return
  const xml = raw
    .replace(/&nbsp;/g, '&#160;')
    .replace(/&(?!(?:amp|lt|gt|apos|quot|#\d+|#x[\da-fA-F]+);)/g, '&amp;')
  const doc = new DOMParser().parseFromString(xml, 'image/svg+xml')
  const input = doc.documentElement
  if (
    input.localName !== 'svg' ||
    doc.querySelector('parsererror') ||
    doc.getElementsByTagName('*').length > 4000
  )
    return
  const out = document.implementation.createDocument(ns, 'svg')
  const root = out.documentElement
  let visible = false
  function copy(from: Element, to: Element, depth: number) {
    if (depth > 48) return
    for (const { name, value } of Array.from(from.attributes)) {
      if (geometry.has(name) || (paint.has(name) && safePaint(value))) to.setAttribute(name, value)
      if (name === 'style') to.setAttribute('style', styleRules(value))
    }
    for (const part of from.childNodes) {
      if (part.nodeType === 3 || part.nodeType === 4) {
        if (['text', 'tspan', 'title', 'desc'].includes(from.localName)) to.append(part.textContent || '')
        continue
      }
      if (!(part instanceof Element)) continue
      const tag = part.localName
      if (tag === 'style') {
        const style = out.createElementNS(ns, 'style')
        for (const rule of (part.textContent || '').split('}')) {
          const [selector, body] = rule.split('{')
          if (body && /^[\w\s.#,-]+$/.test(selector)) style.append(selector + '{' + styleRules(body) + '}')
        }
        to.append(style)
        continue
      }
      if (!shapes.has(tag)) continue
      if (/^(?:path|rect|line|polyline|polygon|circle|ellipse|text)$/.test(tag)) visible = true
      const el = out.createElementNS(ns, tag)
      copy(part, el, depth + 1)
      to.append(el)
    }
  }
  copy(input, root, 0)
  if (!visible) return
  const view = root
    .getAttribute('viewBox')
    ?.trim()
    .split(/[,\s]+/)
    .map(Number)
  if (view) {
    if (view.length !== 4 || !view.every(Number.isFinite) || view[2] <= 0 || view[3] <= 0) return
    // Percentage widths alone have no intrinsic height in a standalone image.
    root.setAttribute('width', String(view[2]))
    root.setAttribute('height', String(view[3]))
  } else {
    const width = Number(root.getAttribute('width')?.replace(/px$/, ''))
    const height = Number(root.getAttribute('height')?.replace(/px$/, ''))
    if (width > 0 && height > 0 && Number.isFinite(width + height))
      root.setAttribute('viewBox', '0 0 ' + width + ' ' + height)
  }
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(root))
}

export const diagramStart = /(?:<|&lt;)svg(?=\s|>|&gt;)/i
export function diagramToken(src: string, streaming: boolean) {
  const start = /^(?:[ \t]{0,3})(?:<\?xml[^>]*>\s*)?(<|&lt;)svg(?=\s|>|&gt;)/i.exec(src)
  if (!start) return
  const encoded = start[1] === '&lt;'
  let depth = 0
  const tags = encoded ? /&lt;(\/?)svg(?=\s|&gt;)/gi : /<(\/?)svg(?=\s|>)/gi
  for (const match of src.matchAll(tags)) {
    depth += match[1] ? -1 : 1
    if (depth !== 0) continue
    const end = match.index + match[0].length
    const tail = (encoded ? /^\s*&gt;/i : /^\s*>/).exec(src.slice(end))
    if (!tail) continue
    const raw = src.slice(0, end + tail[0].length)
    const source = encoded
      ? raw
          .replaceAll('&lt;', '<')
          .replaceAll('&gt;', '>')
          .replaceAll('&quot;', '"')
          .replaceAll('&#39;', "'")
          .replaceAll('&amp;', '&')
      : raw
    return { raw, source }
  }
  if (streaming || /^(\s*<svg\s+[^>]*(viewBox|xmlns|width|height)=)/i.test(src))
    return { raw: src, source: src }
}
