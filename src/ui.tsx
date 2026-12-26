import { useEffect, useState } from 'react'
import { DAY_NAMES } from './plan/exercises'
import type { Day, Joint } from './plan/exercises'
import { exercise } from './plan/generator'
import type { PlanItem } from './plan/generator'
import { addDays, groupsOf, parse } from './plan/week'
import type { Entry } from './plan/week'

export const go = (path: string) => { location.hash = path }

export function useRoute() {
  const read = () => location.hash.replace(/^#\/?/, '').split('/')
  const [r, set] = useState(read)
  useEffect(() => {
    const f = () => { set(read()); scrollTo(0, 0) }
    addEventListener('hashchange', f)
    return () => removeEventListener('hashchange', f)
  }, [])
  return r
}

export const fmt = (s: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('tr-TR', o).format(parse(s))
export const shortDate = (s: string) => fmt(s, { day: 'numeric', month: 'long' })
export const range = (monday: string) => {
  const end = addDays(monday, 6), same = monday.slice(0, 7) === end.slice(0, 7)
  return `${same ? parse(monday).getDate() : shortDate(monday)} – ${shortDate(end)}`
}
export const weekday = (s: string) => fmt(s, { weekday: 'long' })

export const JOINTS: Record<Joint, string> = {
  omuz: 'Omuz', dirsek: 'Dirsek', bilek: 'El bileği', bel: 'Bel', kalca: 'Kalça', diz: 'Diz', ayak_bilegi: 'Ayak bileği',
}
export const EFFORTS: [number, string][] = [[2, 'Çok kolay'], [4, 'Kolay'], [6, 'Biraz zor'], [8, 'Zor'], [10, 'Çok zor']]
export const effortName = (n: number) => EFFORTS.find(([v]) => v >= n)?.[1] ?? 'Çok zor'

const SIDE: Record<string, string> = { 'agirlik-aktarma': 'her yöne' }
export const amountText = (i: PlanItem) => {
  const e = exercise(i.exerciseId)
  return `${e.perSide ? `${SIDE[e.id] ?? 'her bacakla'} ` : ''}${i.amount} ${e.unit}`
}

export const Check = () => (
  <svg className="mark" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="18" fill="var(--c)" /><path d="M12 21 l6 6 l11 -13" fill="none" stroke="#fff" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
)

/** A day can hold exercises from more than one group once they have been moved. */
export const titleOf = (list: Entry[]) => { const g = groupsOf(list); return g.length === 1 ? DAY_NAMES[g[0]] : 'Karışık' }
export const classOf = (list: Entry[]) => { const g = groupsOf(list); return g.length === 1 ? `d-${g[0]}` : 'd-mix' }

/** Small drawing that marks the body parts a day works on. */
export function DayMark({ groups }: { groups: Day[] }) {
  const on = (d: Day) => (groups.includes(d) ? `var(--${d})` : 'var(--faint)')
  return (
    <svg className="mark" viewBox="0 0 40 60" aria-hidden="true">
      <circle cx="20" cy="8" r="6.5" fill={on('ust')} />
      <path d="M12 20 L5 34 M28 20 L35 34" stroke={on('ust')} strokeWidth="5" strokeLinecap="round" />
      <path d="M12 17 H28 V25 H12 Z" fill={on('ust')} stroke={on('ust')} strokeWidth="3" strokeLinejoin="round" />
      <rect x="11" y="27.5" width="18" height="10" rx="2" fill={on('merkez')} />
      <path d="M15.5 43 V56 M24.5 43 V56" stroke={on('alt')} strokeWidth="6.5" strokeLinecap="round" />
    </svg>
  )
}
