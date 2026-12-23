import { useRef } from 'react'

type Props = {
  label: string
  horizontal?: boolean
  min: number
  max: number
  value: number
  change: (size: number) => void
}
export function ResizeHandle({ label, horizontal, min, max, value, change }: Props) {
  const start = useRef<{ point: number; size: number } | null>(null)
  const bound = (n: number) => change(Math.round(Math.max(min, Math.min(max, n))))
  return (
    <div
      role="separator"
      className={'resize-handle ' + (horizontal ? 'row' : 'column')}
      tabIndex={0}
      aria-label={label}
      aria-orientation={horizontal ? 'horizontal' : 'vertical'}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={value}
      title={label + '，双击恢复默认大小'}
      onDoubleClick={() => change(0)}
      onKeyDown={(e) => {
        const keys = horizontal ? ['ArrowUp', 'ArrowDown'] : ['ArrowLeft', 'ArrowRight']
        if (!keys.includes(e.key) && e.key !== 'Home' && e.key !== 'End' && e.key !== 'Enter') return
        e.preventDefault()
        e.stopPropagation()
        if (e.key === 'Enter') change(0)
        else if (e.key === 'Home') change(min)
        else if (e.key === 'End') change(max)
        else bound(value + (e.key === keys[0] ? 16 : -16))
      }}
      onPointerDown={(e) => {
        if (e.button !== 0 || !e.isPrimary) return
        e.currentTarget.setPointerCapture(e.pointerId)
        const element = horizontal
          ? e.currentTarget.parentElement?.querySelector('textarea')
          : e.currentTarget.parentElement
        start.current = {
          point: horizontal ? e.clientY : e.clientX,
          size: (horizontal ? element?.offsetHeight : element?.offsetWidth) || value,
        }
      }}
      onPointerMove={(e) => {
        if (!start.current || !e.currentTarget.hasPointerCapture(e.pointerId)) return
        bound(start.current.size + start.current.point - (horizontal ? e.clientY : e.clientX))
      }}
      onLostPointerCapture={() => {
        start.current = null
      }}
    />
  )
}
