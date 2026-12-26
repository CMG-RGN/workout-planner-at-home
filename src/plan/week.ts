// Calendar rules around the generator. Pure functions, no network.
import { DAYS, exercise, firstPlan, isStopPain, nextPlan } from './generator'
import type { Plan, PlanItem, SessionLog } from './generator'
import type { Day } from './exercises'

/** What is stored in plans.plan */
export interface PlanDoc extends Plan {
  /** Monday, YYYY-MM-DD */
  weekStart: string
}
/** What is stored in session_logs.log */
export interface LogDoc extends SessionLog {
  date: string
  problem?: string
  note?: string
}
export interface PlanRow { id: string; user_id: string; week: number; plan: PlanDoc }
export interface LogRow { plan_id: string; day: Day; log: LogDoc }

/** Suggested weekday for each workout, counted from Monday. */
export const DAY_OFFSET: Record<Day, number> = { ust: 0, alt: 2, merkez: 4 }

const pad = (n: number) => String(n).padStart(2, '0')
export const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const parse = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d) }
export const addDays = (s: string, n: number) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d) }
export const mondayOf = (s: string) => addDays(s, -((parse(s).getDay() + 6) % 7))
/** A start late in the week would be wasted, so from Thursday on the first plan begins next Monday. */
export const freshStart = (today: string) =>
  (parse(today).getDay() + 6) % 7 >= 3 ? addDays(mondayOf(today), 7) : mondayOf(today)

export const firstDoc = (today: string): PlanDoc => ({ ...firstPlan(), weekStart: freshStart(today) })

export const logsOf = (row: PlanRow | undefined, logs: LogRow[]) =>
  row ? logs.filter((l) => l.plan_id === row.id).map((l) => l.log) : []

const latestOf = (plans: PlanRow[]) => plans.reduce<PlanRow | undefined>((a, b) => (!a || b.week > a.week ? b : a), undefined)

export interface View {
  /** Plan for this calendar week. */
  active?: PlanRow
  /** Starts on a later Monday. */
  upcoming?: PlanRow
}
export function view(plans: PlanRow[], today: string): View {
  const monday = mondayOf(today)
  return {
    active: latestOf(plans.filter((p) => p.plan.weekStart === monday)),
    upcoming: latestOf(plans.filter((p) => p.plan.weekStart > monday)),
  }
}

/** Next week's plan, once all three workouts are done or the week is over. */
export function dueNext(plans: PlanRow[], logs: LogRow[], today: string): PlanDoc | null {
  const latest = latestOf(plans)
  if (!latest) return null
  const monday = mondayOf(today)
  const own = logsOf(latest, logs)
  const allDone = DAYS.every((d) => own.some((l) => l.day === d && l.done))
  if (!allDone && monday <= latest.plan.weekStart) return null
  const following = addDays(latest.plan.weekStart, 7)
  return { ...nextPlan(latest.plan, own), weekStart: following > monday ? following : monday }
}

/** Today's items: paused ones and any that load a joint which already hurt this week are left out. */
export function itemsFor(doc: PlanDoc, day: Day, weekLogs: SessionLog[]): PlanItem[] {
  const sore = weekLogs.flatMap((l) => l.pains).filter(isStopPain).map((p) => p.joint)
  return doc.days[day].filter((i) =>
    !i.paused && !exercise(i.exerciseId).levels[i.level].joints.some((j) => sore.includes(j)))
}
