import { useEffect, useRef, useState } from 'react'
import { Check, ChevronDown, RefreshCw, SlidersHorizontal, X } from 'lucide-react'

const providers = { codex: 'Codex', ollama: 'Ollama', api: '自定义 API' }
type Provider = keyof typeof providers
export type Choice = { provider: Provider; model: string; effort: string }
type Model = { id: string; name: string; efforts: string[]; defaultEffort: string }
const labels: Record<string, string> = {
  none: '关闭',
  minimal: '最小',
  low: '低',
  medium: '中',
  high: '高',
  xhigh: '很高',
  max: '最大',
  ultra: '超强',
  persistent: '持续',
}
const key = (provider: Provider) => 'model:' + provider

function load(provider: Provider): Choice {
  try {
    const { model, effort } = JSON.parse(localStorage.getItem(key(provider)) || '{}')
    if (typeof model === 'string' && typeof effort === 'string')
      return { provider, model, effort: provider === 'codex' ? effort : '' }
  } catch {
    /* Invalid saved settings should not prevent reading. */
  }
  return { provider, model: '', effort: '' }
}
export function initialChoice() {
  const p = localStorage.provider
  return load(Object.hasOwn(providers, p) ? p : 'codex')
}
export function modelLabel(choice: Choice) {
  const id = choice.model
  return id
    ? id.replace(/^gpt-(\d+(?:\.\d+)?)-([a-z])/, (_, v, c) => 'GPT-' + v + ' ' + c.toUpperCase())
    : providers[choice.provider] + ' 默认'
}

export function ModelPicker({
  choice,
  change,
  disabled,
}: {
  choice: Choice
  change: (next: Choice) => void
  disabled: boolean
}) {
  const [open, show] = useState(false)
  const [models, setModels] = useState<Model[]>([])
  const [refresh, reload] = useState(0)
  const [busy, loading] = useState(false)
  const [failed, fail] = useState(false)
  const [draft, setDraft] = useState(choice)
  const list = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const current = models.find((m) => m.id === draft.model)
  const manual = draft.provider !== 'codex' || (!busy && !models.length)
  const missing = !manual && !busy && !!draft.model && !current
  const invalid = !!draft.model && !/^[a-z0-9][a-z0-9_.:/-]{0,127}$/i.test(draft.model)
  const incompatible = !!draft.effort && !current?.efforts.includes(draft.effort)
  function close() {
    show(false)
    trigger.current?.focus()
  }
  useEffect(() => {
    if (!open) return
    const stop = new AbortController()
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopImmediatePropagation()
        close()
      }
    }
    window.addEventListener('keydown', escape, true)
    loading(true)
    fail(false)
    fetch('/api/models', { headers: { 'X-Reader': 'models' }, signal: stop.signal })
      .then(async (r) => {
        if (!r.ok) throw Error()
        const data = await r.json()
        if (!Array.isArray(data)) throw Error()
        if (!stop.signal.aborted) setModels(data)
      })
      .catch(() => {
        if (!stop.signal.aborted) {
          fail(true)
          setModels([])
        }
      })
      .finally(() => {
        if (!stop.signal.aborted) loading(false)
      })
    return () => {
      stop.abort()
      window.removeEventListener('keydown', escape, true)
    }
  }, [open, refresh])
  useEffect(() => {
    if (open && !busy)
      list.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [open, busy, draft.provider, draft.model])
  function apply() {
    const next = { ...draft, effort: manual ? '' : draft.effort }
    localStorage.setItem(key(next.provider), JSON.stringify(next))
    localStorage.provider = next.provider
    change(next)
    close()
  }
  return (
    <>
      <button
        ref={trigger}
        className="model"
        title="选择模型与推理强度"
        aria-haspopup="dialog"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => {
          setDraft(choice)
          show(true)
        }}
      >
        <SlidersHorizontal size={14} />
        <span>{modelLabel(choice)}</span>
        {choice.provider === 'codex' && <em>{choice.effort ? '推理 ' + labels[choice.effort] : '设置'}</em>}
        <ChevronDown size={13} />
      </button>
      {open && (
        <>
          <button className="dismiss" aria-label="取消模型设置" onClick={close} />
          <section
            className="model-menu popup"
            role="dialog"
            aria-label="模型与推理强度"
            onKeyDown={(e) => e.stopPropagation()}
          >
            <div className="between">
              <strong>模型设置</strong>
              <button title="关闭模型设置" onClick={close}>
                <X size={16} />
              </button>
            </div>
            <div className="provider-tabs">
              {(Object.keys(providers) as Provider[]).map((p) => (
                <button key={p} aria-pressed={draft.provider === p} onClick={() => setDraft(load(p))}>
                  {providers[p]}
                </button>
              ))}
            </div>
            {draft.provider === 'codex' && (
              <>
                <div className="between picker-sub">
                  Codex 模型
                  <button title="重新读取本机模型列表" onClick={() => reload((v) => v + 1)} disabled={busy}>
                    <RefreshCw size={13} />
                    刷新
                  </button>
                </div>
                {busy ? (
                  <small>正在读取模型列表…</small>
                ) : !models.length ? (
                  <small>
                    {failed
                      ? '读取失败，请检查阅读器服务版本。'
                      : '还没有模型缓存。先用默认模型提问一次，再刷新列表。'}
                  </small>
                ) : (
                  <div ref={list} className="model-list">
                    {[{ id: '', name: 'Codex 默认', defaultEffort: '', efforts: [] }, ...models].map((m) => (
                      <button
                        key={m.id}
                        aria-pressed={m.id === draft.model}
                        onClick={() =>
                          setDraft({
                            ...draft,
                            model: m.id,
                            effort: m.id === draft.model && !incompatible ? draft.effort : m.defaultEffort,
                          })
                        }
                      >
                        {m.name}
                        {m.id === draft.model && <Check size={15} />}
                      </button>
                    ))}
                  </div>
                )}
                {missing && <small>上次的模型已不在列表中，请重新选择。</small>}
                {!busy && !manual && (
                  <>
                    <div className="picker-sub">推理强度</div>
                    {current?.efforts.length ? (
                      <div className="efforts">
                        {current.efforts.map((level) => (
                          <button
                            key={level}
                            aria-pressed={draft.effort === level}
                            onClick={() => setDraft({ ...draft, effort: level })}
                          >
                            {labels[level] || level}
                            <small>{level}</small>
                          </button>
                        ))}
                      </div>
                    ) : (
                      <small>
                        {draft.model ? '此模型未列出可调档位。' : '选择具体模型后，可调整推理强度。'}
                      </small>
                    )}
                    {incompatible && <small>请重新选择支持的档位。</small>}
                    {current?.efforts.length ? <small>更高档位可能增加等待时间和用量。</small> : null}
                  </>
                )}
              </>
            )}
            {manual && (
              <label className="manual-model">
                模型 ID
                <input
                  value={draft.model}
                  placeholder={draft.provider === 'ollama' ? '例如 qwen3:4b' : '留空使用默认值'}
                  autoComplete="off"
                  maxLength={128}
                  onChange={(e) => setDraft({ ...draft, model: e.target.value.trim(), effort: '' })}
                />
                <small>
                  {invalid
                    ? '请检查模型 ID 格式。'
                    : draft.provider === 'codex'
                      ? '手动指定时使用模型默认推理强度。'
                      : '留空时使用服务配置。密钥仅在本机 .env 中填写。'}
                </small>
              </label>
            )}
            <button
              className="apply-model"
              onClick={apply}
              disabled={missing || invalid || (!manual && (busy || incompatible))}
            >
              应用设置
            </button>
          </section>
        </>
      )}
    </>
  )
}
