import { COOLDOWN, EXERCISES, WARMUP, exerciseById } from './exercises'
import type { Day, Joint, WarmupMove } from './exercises'

export const RULES = {
  startSets: 3,
  extraSets: 2,
  maxSets: 4,
  maxRestSec: 180,
  maxMinutes: 45,
  /** After this many active weeks, suggest (never apply) the 4-day split. */
  fourDayWeeks: 8,
  /** A week is active if at least this share of its exercises was done. */
  activeShare: 0.6,
  maxWarmupMoves: 6,
  /** Easy weeks in a row before an exercise gets harder. */
  easyStreakNeeded: 1,
  /** Same, for exercises marked slow. */
  slowStreakNeeded: 2,
  /** Steps at once when an exercise was "Kolay" / "Çok kolay". */
  easySteps: 1,
  veryEasySteps: 2,
} as const

export const DAYS: Day[] = ['ust', 'alt', 'merkez']

/** Standing up is the main weakness, so it is also trained once on the core day. */
const EXTRA = { exerciseId: 'kalk-otur', from: 'alt', to: 'merkez' } as const

export interface PlanItem {
  exerciseId: string
  level: number
  sets: number
  amount: number // reps or seconds, see Exercise.unit
  restSec: number
  easyStreak: number
  /** Skipped because of pain. Comes back by itself after a week without that pain. */
  paused: boolean
  /** One easy bonus set on another day. Follows the main item's level, never grows past start volume. */
  extra?: boolean
}

export interface Plan {
  week: number
  activeWeeks: number
  days: Record<Day, PlanItem[]>
  notes: string[]
}

export interface Pain { joint: Joint; level: number; sharp: boolean }

/** Stable name of an item. Its group never changes, whichever weekday it is done on. */
export const keyOf = (group: Day, i: PlanItem) => `${group}:${i.exerciseId}`

export interface SessionLog {
  done: boolean
  /** Whole workout, 1-10. */
  effort: number
  pains: Pain[]
  /** Breaks felt too short. */
  needsLongerRest: boolean
  exercises: { key: string; exerciseId: string; setsDone: number; amountDone: number; /** This exercise only, 1-10. Missing if she did not answer. */ effort?: number }[]
}

/** Any shoulder pain counts as a stop: that joint gets the strictest rule. */
export const isStopPain = (p: Pain) => p.sharp || p.level >= 4 || (p.joint === 'omuz' && p.level > 0)

export function firstPlan(): Plan {
  const make = (day: Day): PlanItem[] =>
    EXERCISES.filter((e) => e.day === day).map((e) => ({
      exerciseId: e.id, level: e.startLevel, sets: RULES.startSets, amount: e.start,
      restSec: e.restSec, easyStreak: 0, paused: false,
    }))
  const days = { ust: make('ust'), alt: make('alt'), merkez: make('merkez') }
  const main = days[EXTRA.from].find((i) => i.exerciseId === EXTRA.exerciseId)!
  // First in the session, while she is still fresh.
  days[EXTRA.to].unshift({ ...main, sets: RULES.extraSets, extra: true })
  return { week: 1, activeWeeks: 0, notes: [], days }
}

export const exercise = (id: string) => {
  const e = exerciseById.get(id)
  if (!e) throw new Error(`Unknown exercise: ${id}`)
  return e
}

/**
 * Warm-up for exactly these exercises, whichever group or weekday they come from.
 * A long mixed session keeps the moves that prepare the most exercises.
 */
export function warmupFor(items: PlanItem[]): WarmupMove[] {
  const active = items.filter((i) => !i.paused)
  const uses = (w: WarmupMove) => active.filter((i) =>
    w.prepares.includes(i.exerciseId) && exercise(i.exerciseId).levels[i.level].joints.includes(w.joint)).length
  const kept = WARMUP.filter((w) => uses(w) > 0).sort((a, b) => uses(b) - uses(a)).slice(0, RULES.maxWarmupMoves)
  return WARMUP.filter((w) => kept.includes(w))
}

/** Whole session: warm-up, sets, a rest after every set but the last, 20 s setup each, cool-down. */
export function estimateMinutes(items: PlanItem[]): number {
  let sec = [...warmupFor(items), ...COOLDOWN].reduce((s, x) => s + x.sec, 0)
  for (const it of items) {
    if (it.paused) continue
    const e = exercise(it.exerciseId)
    const perSet = it.amount * (e.unit === 'saniye' ? 1 : e.secPerRep) * (e.perSide ? 2 : 1)
    sec += it.sets * (perSet + it.restSec) + 20
  }
  const last = items.findLast((i) => !i.paused)
  return (sec - (last?.restSec ?? 0)) / 60
}

/** Drops sets from the end until the session fits the time limit. */
export function fitTime(list: PlanItem[]): PlanItem[] {
  const items = [...list]
  for (let i = items.length - 1; i >= 0 && estimateMinutes(items) > RULES.maxMinutes; i--) {
    if (!items[i].paused && items[i].sets > 1) items[i] = { ...items[i], sets: items[i].sets - 1 }
  }
  return items
}

function reduceVolume(it: PlanItem): PlanItem {
  const e = exercise(it.exerciseId)
  const min = e.unit === 'saniye' ? 10 : 4
  const amount = Math.max(min, Math.floor(it.amount * 0.8))
  if (amount < it.amount) return { ...it, amount }
  return { ...it, sets: Math.max(1, it.sets - 1) }
}

function makeEasier(it: PlanItem): PlanItem {
  const level = Math.max(0, it.level - 1)
  return { ...it, level, sets: Math.max(1, it.sets - 1) }
}

/** The next version, with fewer reps. */
function nextVersion(it: PlanItem): PlanItem | null {
  const e = exercise(it.exerciseId)
  if (it.extra || !e.levels[it.level + 1]) return null
  return { ...it, level: it.level + 1, sets: Math.min(it.sets, RULES.startSets), amount: Math.ceil(e.start * 0.75) }
}

/** One step only: back to full sets, then more reps, then the next level (with fewer reps), then one more set. */
function increase(it: PlanItem): PlanItem | null {
  const e = exercise(it.exerciseId)
  const full = it.extra ? RULES.extraSets : RULES.startSets
  if (it.sets < full) return { ...it, sets: it.sets + 1 }
  if (it.extra) {
    // Only regains reps lost to an earlier reduction.
    return it.amount < e.start ? { ...it, amount: Math.min(e.start, it.amount + 2) } : null
  }
  if (it.amount < e.max) {
    return { ...it, amount: Math.min(e.max, it.amount + (e.unit === 'saniye' ? 5 : 2)) }
  }
  const next = nextVersion(it)
  if (next) return next
  return it.sets < RULES.maxSets ? { ...it, sets: it.sets + 1 } : null
}

export function nextPlan(prev: Plan, logs: SessionLog[]): Plan {
  const notes = new Set<string>()
  const doneKeys = new Set(logs.flatMap((l) => l.exercises).filter((x) => x.setsDone > 0).map((x) => x.key))
  const planned = DAYS.flatMap((d) => prev.days[d].filter((i) => !i.paused))
  const activeWeeks = prev.activeWeeks + (doneKeys.size >= planned.length * RULES.activeShare ? 1 : 0)

  // Pain counts for the whole week: it affects every exercise loading that joint.
  const pains = logs.flatMap((l) => l.pains).filter((p) => p.level > 0 || p.sharp)

  const buildDay = (day: Day): PlanItem[] => {
    /** Exercises she found very easy. */
    const veryEasy = new Set<string>()
    const items = fitTime(prev.days[day].map((it): PlanItem => {
      const key = keyOf(day, it)
      const log = logs.find((l) => l.done && l.exercises.some((x) => x.key === key))
      if (it.paused) {
        const e = exercise(it.exerciseId)
        const stillHurts = pains.some((p) => e.levels[0].joints.includes(p.joint))
        if (stillHurts || doneKeys.size === 0) return it
        notes.add('Ara verilen hareketler en kolay haliyle geri geldi.')
        return { ...it, paused: false, level: 0, sets: 1, amount: e.start, easyStreak: 0 }
      }
      const joints = exercise(it.exerciseId).levels[it.level].joints
      const hits = pains.filter((p) => joints.includes(p.joint))

      if (hits.some(isStopPain)) {
        notes.add('Ağrıyan yeri zorlayan hareketlere ara verildi.')
        return { ...it, paused: true, easyStreak: 0 }
      }
      if (hits.length > 0) {
        notes.add('Hafif ağrı olduğu için bazı hareketler kolaylaştırıldı.')
        return { ...makeEasier(it), easyStreak: 0 }
      }
      if (!log) return { ...it, easyStreak: 0 }

      const rested = log.needsLongerRest
        ? { ...it, restSec: Math.min(RULES.maxRestSec, it.restSec + 30) }
        : it
      if (log.needsLongerRest) notes.add('Molalar uzatıldı.')

      const ex = log.exercises.find((x) => x.key === key)
      const completion = ex ? (ex.setsDone * ex.amountDone) / (it.sets * it.amount) : 0
      // Her answer for this exercise counts; the whole workout stands in when she skipped it.
      const effort = ex?.effort ?? log.effort
      if (completion < 0.7 || effort >= 8) {
        notes.add('Zorlandığın hareketler azaltıldı.')
        return { ...reduceVolume(rested), easyStreak: 0 }
      }
      // A workout that was hard as a whole holds everything in it.
      const easy = effort <= 5 && log.effort < 8 && completion >= 1 && !log.needsLongerRest && pains.length === 0
      if (easy && effort <= 2) veryEasy.add(it.exerciseId)
      return { ...rested, easyStreak: easy ? it.easyStreak + 1 : 0 }
    })) // Longer rests can push the session over the limit.

    // Longest streak first, so exercises held back by the time limit get their turn.
    const order = items.map((_, i) => i).sort((a, b) => items[b].easyStreak - items[a].easyStreak)
    for (const i of order) {
      const { slow } = exercise(items[i].exerciseId)
      if (items[i].paused || items[i].easyStreak < (slow ? RULES.slowStreakNeeded : RULES.easyStreakNeeded)) continue
      const steps = !slow && veryEasy.has(items[i].exerciseId) ? RULES.veryEasySteps : RULES.easySteps
      for (let n = 0; n < steps; n++) {
        const now = items[i], e = exercise(now.exerciseId)
        // No time left for more reps: a harder version with fewer reps, once she has done the full start amount.
        const ready = !slow && now.sets >= RULES.startSets && now.amount >= e.start
        const harder = [increase(now), ready ? nextVersion(now) : null].find((x) =>
          x && estimateMinutes(items.map((y, j) => (j === i ? x : y))) <= RULES.maxMinutes)
        if (!harder) break
        const newVersion = harder.level > now.level
        items[i] = { ...harder, easyStreak: 0 }
        notes.add('Bazı hareketler biraz artırıldı.')
        if (newVersion) break // She tries a new version first.
      }
    }
    return items
  }

  const days = { ust: buildDay('ust'), alt: buildDay('alt'), merkez: buildDay('merkez') }
  const main = days[EXTRA.from].find((i) => i.exerciseId === EXTRA.exerciseId)!
  days[EXTRA.to] = days[EXTRA.to].map((i) =>
    i.extra ? { ...i, level: main.level, amount: Math.min(i.amount, main.amount), paused: i.paused || main.paused } : i)
  if (activeWeeks >= RULES.fourDayWeeks) notes.add('4 günlük programa geçiş değerlendirilebilir.')
  return { week: prev.week + 1, activeWeeks, days, notes: [...notes] }
}
