import { COOLDOWN, EXERCISES, WARMUP, exerciseById } from './exercises'
import type { Day, Joint } from './exercises'

export const RULES = {
  startSets: 2,
  maxSets: 3,
  maxRestSec: 180,
  maxMinutes: 40,
  /** No load increase until this many active weeks are finished. */
  lockedWeeks: 4,
  /** After this many active weeks, suggest (never apply) the 4-day split. */
  fourDayWeeks: 8,
  /** A week is active if at least this many sessions were done. */
  activeWeekSessions: 2,
  maxIncreasesPerDay: 2,
  easyStreakNeeded: 2,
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

export interface SessionLog {
  day: Day
  done: boolean
  effort: number // 1-10
  pains: Pain[]
  /** Breaks felt too short. */
  needsLongerRest: boolean
  exercises: { exerciseId: string; setsDone: number; amountDone: number }[]
}

/** Any shoulder pain counts as a stop: that joint gets the strictest rule. */
export const isStopPain = (p: Pain) => p.sharp || p.level >= 4 || (p.joint === 'omuz' && p.level > 0)

export function firstPlan(): Plan {
  const make = (day: Day): PlanItem[] =>
    EXERCISES.filter((e) => e.day === day).map((e) => ({
      exerciseId: e.id, level: 0, sets: RULES.startSets, amount: e.start,
      restSec: e.restSec, easyStreak: 0, paused: false,
    }))
  const days = { ust: make('ust'), alt: make('alt'), merkez: make('merkez') }
  const main = days[EXTRA.from].find((i) => i.exerciseId === EXTRA.exerciseId)!
  // First in the session, while she is still fresh.
  days[EXTRA.to].unshift({ ...main, sets: 1, extra: true })
  return { week: 1, activeWeeks: 0, notes: [], days }
}

export const exercise = (id: string) => {
  const e = exerciseById.get(id)
  if (!e) throw new Error(`Unknown exercise: ${id}`)
  return e
}

/** Whole session: warm-up, sets, a rest after every set, 30 s setup each, cool-down. */
export function estimateMinutes(items: PlanItem[]): number {
  let sec = [...WARMUP, ...COOLDOWN].reduce((s, x) => s + x.sec, 0)
  for (const it of items) {
    if (it.paused) continue
    const e = exercise(it.exerciseId)
    const perSet = it.amount * (e.unit === 'saniye' ? 1 : e.secPerRep) * (e.perSide ? 2 : 1)
    sec += it.sets * (perSet + it.restSec) + 30
  }
  return sec / 60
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

/** One step only: more reps, else the next level (reset to start volume), else one more set. */
function increase(it: PlanItem): PlanItem | null {
  const e = exercise(it.exerciseId)
  if (it.extra) {
    // Only regains reps lost to an earlier reduction.
    return it.amount < e.start ? { ...it, amount: Math.min(e.start, it.amount + 2) } : null
  }
  if (it.amount < e.max) {
    return { ...it, amount: Math.min(e.max, it.amount + (e.unit === 'saniye' ? 5 : 2)) }
  }
  const next = e.levels[it.level + 1]
  if (next) {
    return { ...it, level: it.level + 1, sets: Math.min(it.sets, RULES.startSets), amount: e.start }
  }
  return it.sets < RULES.maxSets ? { ...it, sets: it.sets + 1 } : null
}

export function nextPlan(prev: Plan, logs: SessionLog[]): Plan {
  const notes = new Set<string>()
  const doneCount = DAYS.filter((d) => logs.some((l) => l.day === d && l.done)).length
  const activeWeeks = prev.activeWeeks + (doneCount >= RULES.activeWeekSessions ? 1 : 0)
  const mayIncrease = activeWeeks >= RULES.lockedWeeks

  // Pain counts for the whole week: it affects every exercise loading that joint.
  const pains = logs.flatMap((l) => l.pains).filter((p) => p.level > 0 || p.sharp)

  const buildDay = (day: Day): PlanItem[] => {
    const log = logs.find((l) => l.day === day && l.done)

    const items = prev.days[day].map((it): PlanItem => {
      if (it.paused) {
        const e = exercise(it.exerciseId)
        const stillHurts = pains.some((p) => e.levels[0].joints.includes(p.joint))
        if (stillHurts || doneCount === 0) return it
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

      const ex = log.exercises.find((x) => x.exerciseId === it.exerciseId)
      const completion = ex ? (ex.setsDone * ex.amountDone) / (it.sets * it.amount) : 0
      if (completion < 0.7 || log.effort >= 8) {
        notes.add('Zorlandığın hareketler azaltıldı.')
        return { ...reduceVolume(rested), easyStreak: 0 }
      }
      const easy = log.effort <= 5 && completion >= 1 && !log.needsLongerRest && pains.length === 0
      return { ...rested, easyStreak: easy ? it.easyStreak + 1 : 0 }
    })

    // Longer rests can push the session over the limit: trim sets from the end.
    for (let i = items.length - 1; i >= 0 && estimateMinutes(items) > RULES.maxMinutes; i--) {
      if (!items[i].paused && items[i].sets > 1) items[i] = { ...items[i], sets: items[i].sets - 1 }
    }

    if (mayIncrease) {
      // Longest streak first, so the same two exercises don't always win.
      const order = items.map((_, i) => i).sort((a, b) => items[b].easyStreak - items[a].easyStreak)
      let count = 0
      for (const i of order) {
        if (count >= RULES.maxIncreasesPerDay) break
        if (items[i].paused || items[i].easyStreak < RULES.easyStreakNeeded) continue
        const harder = increase(items[i])
        if (!harder) continue
        const trial = items.map((x, j) => (j === i ? { ...harder, easyStreak: 0 } : x))
        if (estimateMinutes(trial) > RULES.maxMinutes) continue
        items[i] = trial[i]
        count++
        notes.add('Bazı hareketler biraz artırıldı.')
      }
    }
    return items
  }

  const days = { ust: buildDay('ust'), alt: buildDay('alt'), merkez: buildDay('merkez') }
  const main = days[EXTRA.from].find((i) => i.exerciseId === EXTRA.exerciseId)!
  days[EXTRA.to] = days[EXTRA.to].map((i) =>
    i.extra ? { ...i, level: main.level, paused: i.paused || main.paused } : i)
  if (activeWeeks >= RULES.fourDayWeeks) notes.add('4 günlük programa geçiş değerlendirilebilir.')
  return { week: prev.week + 1, activeWeeks, days, notes: [...notes] }
}
