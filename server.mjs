import http from 'node:http'
import { existsSync, createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { spawn } from 'node:child_process'
import { extname, resolve, sep } from 'node:path'
import { ask, codexModels } from './teacher.mjs'

process.chdir(fileURLToPath(new URL('.', import.meta.url)))
if (existsSync('.env')) process.loadEnvFile('.env')
const port = Number(process.env.READER_PORT || 4173)
const origin = 'http://127.0.0.1:' + port
const dev = process.argv.includes('--dev')
const book = process.env.READER_BOOK
const root = resolve('dist')
const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'application/javascript',
  '.svg': 'image/svg+xml',
  '.epub': 'application/epub+zip',
  '.woff2': 'font/woff2',
}
let vite,
  busy = false

async function sendFile(res, file) {
  if (!(await stat(file).catch(() => null))?.isFile()) return res.writeHead(404).end()
  res.setHeader('Content-Type', types[extname(file)] || 'application/octet-stream')
  createReadStream(file)
    .on('error', () => res.destroy())
    .pipe(res)
}

const server = http.createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('X-Frame-Options', 'DENY')
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
  res.setHeader('Cache-Control', 'no-store')
  const host = req.headers.host
  if (
    !['127.0.0.1:' + port, 'localhost:' + port].includes(host) ||
    (req.headers.origin && req.headers.origin !== 'http://' + host) ||
    (req.headers['sec-fetch-site'] === 'cross-site' && req.url !== '/')
  )
    return res.writeHead(403).end()
  const path = req.url.split('?')[0]
  if (path === '/api/health') return res.end('shiye-reader')
  if (path === '/api/models') {
    if (req.method !== 'GET' || req.headers['x-reader'] !== 'models') return res.writeHead(403).end()
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    return res.end(JSON.stringify(await codexModels()))
  }
  if (path === '/api/default.epub') {
    if (!book || extname(book).toLowerCase() !== '.epub') return res.writeHead(204).end()
    return sendFile(res, book)
  }
  if (path === '/api/ask') {
    if (req.method !== 'POST' || req.headers['content-type'] !== 'application/json' || !req.headers.origin)
      return res.writeHead(403).end()
    if (busy) return res.writeHead(429).end('上一个问题还在回答中，请稍后再试。')
    const stop = new AbortController()
    res.on('close', () => stop.abort())
    const timer = setTimeout(() => stop.abort(), 600000)
    const streaming = req.headers.accept === 'application/x-ndjson'
    let sent = ''
    function emit(event) {
      if (!res.destroyed) res.write(JSON.stringify(event) + '\n')
    }
    busy = true
    try {
      let body = ''
      req.setEncoding('utf8')
      for await (const chunk of req) {
        body += chunk
        if (body.length > 100000) throw Error('内容太长，请缩短问题。')
      }
      const data = JSON.parse(body)
      if (streaming) {
        res.writeHead(200, {
          'Content-Type': 'application/x-ndjson; charset=utf-8',
          'X-Accel-Buffering': 'no',
        })
        res.flushHeaders()
      }
      const answer = await ask(data, stop.signal, (text) => {
        if (!streaming || text === sent) return
        emit(text.startsWith(sent) ? { delta: text.slice(sent.length) } : { replace: text })
        sent = text
      })
      if (streaming) {
        if (sent !== answer) emit({ replace: answer })
        emit({ done: true })
        res.end()
      } else res.end(answer)
    } catch (error) {
      const message = stop.signal.aborted ? '等待超时，请检查服务后重试。' : error.message
      if (res.headersSent) {
        emit({ error: message })
        res.end()
      } else if (!res.destroyed) res.writeHead(502).end(message)
    } finally {
      clearTimeout(timer)
      busy = false
    }
    return
  }
  if (vite) return vite.middlewares(req, res)
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
  )
  const file = resolve(root, '.' + (path === '/' ? '/index.html' : path))
  if (!file.startsWith(root + sep)) return res.writeHead(403).end()
  return sendFile(res, file)
})
if (dev)
  vite = await (await import('vite')).createServer({ server: { middlewareMode: true, hmr: { server } } })
function open() {
  if (process.argv.includes('--open'))
    spawn('explorer.exe', [origin], { detached: true, windowsHide: true, stdio: 'ignore' }).unref()
}
server.on('error', async (e) => {
  if (
    e.code === 'EADDRINUSE' &&
    (await fetch(origin + '/api/health')
      .then((r) => r.text())
      .catch(() => null)) === 'shiye-reader'
  ) {
    open()
    process.exit(0)
  }
  console.error(e.message)
  process.exit(1)
})
server.listen(port, '127.0.0.1', () => {
  console.log('拾页  ' + origin + '  ·  Ctrl+C 退出')
  open()
})
