// Calendar rules around the generator. Pure functions, no network.
import { DAYS, estimateMinutes, exercise, firstPlan, isStopPain, keyOf, nextPlan } from './generator'
import type { Plan, PlanItem, SessionLog } from './generator'
import type { Day } from './exercises'

/** Weekday per item key, 0 = Monday. */
export type Layout = Record<string, number>
/** What is stored in plans.plan */
export interface PlanDoc extends Plan {
  /** Program version. Plans from an older one are lifted to the current volume. */
  v: number
  /** Monday, YYYY-MM-DD */
  weekStart: string
  /** Where each exercise is this week. */
  layout: Layout
  /** Where it goes next week. Catching up on a missed day does not change this. */
  usual: Layout
}
/** What is stored in session_logs.log */
export interface LogDoc extends SessionLog {
  /** Weekday the session was planned for. */
  offset: number
  /** Day it was really done. */
  date: string
  problem?: string
  note?: string
}
export interface PlanRow { id: string; user_id: string; week: number; plan: PlanDoc }
/** day is "d0" (Monday) to "d6". */
export interface LogRow { plan_id: string; day: string; log: LogDoc }
export interface Entry { key: string; group: Day; item: PlanItem }

const VERSION = 2
const GROUP_OFFSET: Record<Day, number> = { ust: 0, alt: 2, merkez: 4 }

const pad = (n: number) => String(n).padStart(2, '0')
export const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const parse = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d) }
export const addDays = (s: string, n: number) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d) }
export const offsetOf = (s: string) => (parse(s).getDay() + 6) % 7
export const mondayOf = (s: string) => addDays(s, -offsetOf(s))

const defaultLayout = (p: Plan): Layout =>
  Object.fromEntries(DAYS.flatMap((g) => p.days[g].map((i) => [keyOf(g, i), GROUP_OFFSET[g]])))

export function firstDoc(today: string): PlanDoc {
  const p = firstPlan(), layout = defaultLayout(p)
  return { ...p, v: VERSION, weekStart: mondayOf(today), layout, usual: layout }
}

/** Lifts an old, lighter plan to the current starting volume. Paused exercises stay paused. */
function lift<P extends Plan>(p: P): P {
  const fresh = firstPlan()
  const up = (g: Day) => p.days[g].map((i) => (i.paused ? i : { ...i, ...fresh.days[g].find((x) => x.exerciseId === i.exerciseId) }))
  return { ...p, days: { ust: up('ust'), alt: up('alt'), merkez: up('merkez') } }
}

/** Reads rows saved by any version of the site. */
export function readPlan(row: PlanRow): PlanRow {
  if (row.plan.layout) return row
  const layout = defaultLayout(row.plan)
  return { ...row, plan: { ...row.plan, v: 1, layout, usual: layout } }
}
export function readLog(row: LogRow): LogRow {
  const g = row.day as Day
  if (!DAYS.includes(g)) return row
  return { ...row, day: `d${GROUP_OFFSET[g]}`, log: { ...row.log, offset: GROUP_OFFSET[g], exercises: row.log.exercises.map((x) => ({ ...x, key: `${g}:${x.exerciseId}` })) } }
}

export const logsOf = (row: PlanRow | undefined, logs: LogRow[]) =>
  row ? logs.filter((l) => l.plan_id === row.id).map((l) => l.log) : []

const latestOf = (plans: PlanRow[]) => plans.reduce<PlanRow | undefined>((a, b) => (!a || b.week > a.week ? b : a), undefined)

/** The plan for this calendar week. */
export const activePlan = (plans: PlanRow[], today: string) => latestOf(plans.filter((p) => p.plan.weekStart === mondayOf(today)))

/** An unused plan that is too light, or a first plan that was set to start later, is fixed in place. */
export function repaired(plans: PlanRow[], logs: LogRow[], today: string): PlanRow | null {
  const row = latestOf(plans)
  if (!row || logsOf(row, logs).length) return null
  const early = plans.length === 1 && row.plan.weekStart > mondayOf(today)
  if (row.plan.v === VERSION && !early) return null
  return { ...row, plan: { ...(row.plan.v === VERSION ? row.plan : lift(row.plan)), v: VERSION, weekStart: early ? mondayOf(today) : row.plan.weekStart } }
}

export const entries = (doc: PlanDoc): Entry[] =>
  DAYS.flatMap((group) => doc.days[group].map((item) => ({ key: keyOf(group, item), group, item })))

/** What to do on a weekday. Paused items and any that load a joint which already hurt this week are left out. */
export function entriesOn(doc: PlanDoc, offset: number, weekLogs: SessionLog[]): Entry[] {
  const sore = weekLogs.flatMap((l) => l.pains).filter(isStopPain).map((p) => p.joint)
  return entries(doc).filter(({ key, item }) =>
    doc.layout[key] === offset && !item.paused && !exercise(item.exerciseId).levels[item.level].joints.some((j) => sore.includes(j)))
}
export const minutes = (list: Entry[]) => Math.round(estimateMinutes(list.map((e) => e.item)))
export const groupsOf = (list: Entry[]) => DAYS.filter((g) => list.some((e) => e.group === g))
export const doneLog = (logs: LogDoc[], offset: number) => logs.find((l) => l.offset === offset && l.done)
/** Weekdays that still have something to do. */
export const openDays = (doc: PlanDoc, logs: LogDoc[]) =>
  [0, 1, 2, 3, 4, 5, 6].filter((n) => !doneLog(logs, n) && entriesOn(doc, n, logs).length > 0)

/** Exercises can go to today or later, but not onto a finished day. */
export const canDrop = (doc: PlanDoc, logs: LogDoc[], offset: number, today: string) =>
  addDays(doc.weekStart, offset) >= today && !doneLog(logs, offset)

export function move(doc: PlanDoc, keys: string[], to: number, today: string): PlanDoc {
  const layout = { ...doc.layout }, usual = { ...doc.usual }
  for (const k of keys) {
    if (addDays(doc.weekStart, layout[k]) >= today) usual[k] = to
    layout[k] = to
  }
  return { ...doc, layout, usual }
}

/** Next week's plan, once everything is done or the week is over. */
export function dueNext(plans: PlanRow[], logs: LogRow[], today: string): PlanDoc | null {
  const latest = latestOf(plans)
  if (!latest) return null
  const monday = mondayOf(today), { plan } = latest
  const own = logsOf(latest, logs)
  const allDone = own.some((l) => l.done) && openDays(plan, own).length === 0
  if (!allDone && monday <= plan.weekStart) return null
  const next = nextPlan(plan, own), following = addDays(plan.weekStart, 7)
  return {
    ...(plan.v === VERSION ? next : lift(next)), v: VERSION,
    weekStart: following > monday ? following : monday, layout: plan.usual, usual: plan.usual,
  }
}
