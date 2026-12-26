import { useCallback, useEffect, useRef, useState } from 'react'
import type { PointerEvent as ReactPointer } from 'react'

export interface Load { keys: string[]; label: string; cls: string }
interface Active extends Load { x: number; y: number; over: number | null }

const dayAt = (x: number, y: number) => {
  const el = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-day]')
  return el && !el.dataset.closed ? Number(el.dataset.day) : null
}

/** Drag with a finger or a mouse. A press without movement stays an ordinary click. */
export function useDrag(onDrop: (load: Load, day: number) => void) {
  const [active, setActive] = useState<Active | null>(null)
  const drop = useRef(onDrop)
  drop.current = onDrop
  const stop = useRef<(() => void) | null>(null)
  useEffect(() => () => stop.current?.(), [])

  const grab = useCallback((load: Load) => (e: ReactPointer) => {
    if (e.button !== 0 || stop.current) return
    const { clientX, clientY, pointerId } = e
    let on = false
    const moveTo = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return
      if (!on && Math.hypot(ev.clientX - clientX, ev.clientY - clientY) < 8) return
      on = true
      setActive({ ...load, x: ev.clientX, y: ev.clientY, over: dayAt(ev.clientX, ev.clientY) })
    }
    const end = () => {
      removeEventListener('pointermove', moveTo); removeEventListener('pointerup', up)
      removeEventListener('pointercancel', cancel); removeEventListener('keydown', key)
      stop.current = null
      setActive(null)
    }
    const up = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return
      end()
      if (!on) return
      // The browser still sends a click after a drag; it must not open anything.
      const block = (c: Event) => { c.stopPropagation(); c.preventDefault() }
      addEventListener('click', block, { capture: true, once: true })
      setTimeout(() => removeEventListener('click', block, { capture: true }), 50)
      const day = dayAt(ev.clientX, ev.clientY)
      if (day !== null) drop.current(load, day)
    }
    const cancel = (ev: PointerEvent) => { if (ev.pointerId === pointerId) end() }
    const key = (k: KeyboardEvent) => { if (k.key === 'Escape') end() }
    addEventListener('pointermove', moveTo); addEventListener('pointerup', up)
    addEventListener('pointercancel', cancel); addEventListener('keydown', key)
    stop.current = end
  }, [])

  const ghost = active && <div className={`ghost ${active.cls}`} style={{ transform: `translate(${active.x}px, ${active.y}px) translate(-50%, -120%) rotate(-2deg)` }}>{active.label}</div>
  return { active, grab, ghost }
}

export const Grip = () => (
  <svg className="grip" viewBox="0 0 12 18" aria-hidden="true">{[3, 9, 15].flatMap((y) => [3, 9].map((x) => <circle key={`${x}${y}`} cx={x} cy={y} r="1.7" fill="currentColor" />))}</svg>
)
