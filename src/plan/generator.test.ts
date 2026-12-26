import { describe, expect, it } from 'vitest'
import { EXERCISES } from './exercises'
import type { Day } from './exercises'
import { RULES, estimateMinutes, firstPlan, nextPlan } from './generator'
import type { Plan, SessionLog } from './generator'

const DAYS: Day[] = ['ust', 'alt', 'merkez']

const log = (p: Plan, day: Day, over: Partial<SessionLog> = {}): SessionLog => ({
  day, done: true, effort: 4, pains: [], needsLongerRest: false,
  exercises: p.days[day].filter((i) => !i.paused)
    .map((i) => ({ exerciseId: i.exerciseId, setsDone: i.sets, amountDone: i.amount })),
  ...over,
})
const week = (p: Plan, over: Partial<SessionLog> = {}) => DAYS.map((d) => log(p, d, over))
const run = (n: number, p = firstPlan()) => {
  for (let i = 0; i < n; i++) p = nextPlan(p, week(p))
  return p
}
const load = (p: Plan) => DAYS.map((d) => p.days[d].map(({ level, sets, amount }) => ({ level, sets, amount })))
const item = (p: Plan, id: string) => DAYS.flatMap((d) => p.days[d]).find((i) => i.exerciseId === id)!

describe('first plan', () => {
  it('has 5 exercises a day (plus the extra set) and fits 30-40 minutes', () => {
    const p = firstPlan()
    for (const d of DAYS) {
      expect(p.days[d].filter((i) => !i.extra)).toHaveLength(5)
      expect(estimateMinutes(p.days[d])).toBeGreaterThanOrEqual(30)
      expect(estimateMinutes(p.days[d])).toBeLessThanOrEqual(40)
    }
  })
  it('never uses the roller', () => {
    expect(JSON.stringify(EXERCISES).toLowerCase()).not.toMatch(/roller|rulo köpük|silindir/)
  })
})

describe('progression', () => {
  it('never increases load during the first 4 weeks', () => {
    for (let n = 1; n <= 3; n++) expect(load(run(n))).toEqual(load(firstPlan()))
  })
  it('increases at most 2 exercises per day from week 5', () => {
    const before = run(3), after = run(4)
    expect(after.week).toBe(5)
    DAYS.forEach((_, d) => {
      const changed = load(after)[d].filter((x, i) => JSON.stringify(x) !== JSON.stringify(load(before)[d][i]))
      expect(changed).toHaveLength(2)
    })
  })
  it('missed weeks do not count towards the first month', () => {
    let p = run(3)
    p = nextPlan(p, [])
    expect(p.week).toBe(5)
    expect(load(p)).toEqual(load(firstPlan()))
  })
  it('stays within 40 minutes, and max sets over a year', () => {
    let p = firstPlan()
    for (let n = 0; n < 52; n++) {
      p = nextPlan(p, week(p))
      for (const d of DAYS) {
        expect(estimateMinutes(p.days[d])).toBeLessThanOrEqual(40)
        for (const i of p.days[d]) expect(i.sets).toBeLessThanOrEqual(RULES.maxSets)
      }
    }
  })
  it('suggests 4 days after 8 active weeks but does not switch', () => {
    expect(run(7).notes.join()).not.toContain('4 günlük')
    expect(run(8).notes.join()).toContain('4 günlük')
    expect(Object.keys(run(8).days)).toHaveLength(3)
  })
})

describe('extra sit-to-stand set on the core day', () => {
  const extra = (p: Plan) => p.days.merkez.find((i) => i.extra)!
  const main = (p: Plan) => p.days.alt.find((i) => i.exerciseId === 'kalk-otur')!
  it('stays at one easy set and follows the main level for a year', () => {
    let p = firstPlan()
    for (let n = 0; n < 52; n++) {
      expect(extra(p)).toMatchObject({ exerciseId: 'kalk-otur', sets: 1, amount: 5, level: main(p).level })
      p = nextPlan(p, week(p))
    }
    expect(main(p).level).toBeGreaterThan(0)
  })
  it('is paused and comes back together with the main exercise', () => {
    const p = firstPlan()
    const n = nextPlan(p, week(p, { pains: [{ joint: 'omuz', level: 2, sharp: false }] }))
    expect([extra(n).paused, main(n).paused]).toEqual([true, true])
    const r = nextPlan(n, week(n))
    expect([extra(r).paused, main(r).paused]).toEqual([false, false])
  })
  it('drops after a hard session and recovers only to the start volume', () => {
    let p = firstPlan()
    p = nextPlan(p, week(p, { effort: 9 }))
    expect(extra(p)).toMatchObject({ sets: 1, amount: 4 })
    expect(extra(run(20, p)).amount).toBe(5)
  })
})

describe('safety', () => {
  it('pauses shoulder exercises on any shoulder pain, on every day', () => {
    const p = firstPlan()
    const n = nextPlan(p, week(p, { pains: [{ joint: 'omuz', level: 1, sharp: false }] }))
    for (const id of ['kurek-sikma', 'bastirma', 'kalk-otur']) expect(item(n, id).paused).toBe(true)
    expect(item(n, 'havlu-sikma').paused).toBe(false)
  })
  it('pauses at 4/10 or sharp, eases at 1-3/10', () => {
    const p = firstPlan()
    const knee = (level: number, sharp = false) =>
      item(nextPlan(p, week(p, { pains: [{ joint: 'diz', level, sharp }] })), 'diz-acma')
    expect(knee(4).paused).toBe(true)
    expect(knee(1, true).paused).toBe(true)
    expect(knee(3)).toMatchObject({ paused: false, sets: 1 })
  })
  it('brings a paused exercise back, easiest first, only after a pain-free week with training', () => {
    const knee = { pains: [{ joint: 'diz' as const, level: 5, sharp: false }] }
    let p = firstPlan()
    p = nextPlan(p, week(p, knee))
    p = nextPlan(p, week(p, knee))
    expect(item(p, 'diz-acma').paused).toBe(true)
    p = nextPlan(p, [])
    expect(item(p, 'diz-acma').paused).toBe(true)
    p = nextPlan(p, week(p))
    expect(item(p, 'diz-acma')).toMatchObject({ paused: false, level: 0, sets: 1 })
  })
})

describe('effort and rest', () => {
  it('reduces after high effort or low completion', () => {
    const p = firstPlan()
    expect(item(nextPlan(p, week(p, { effort: 8 })), 'kol-bukme').amount).toBe(6)
    const half = week(p).map((l) => ({ ...l, exercises: l.exercises.map((x) => ({ ...x, setsDone: 1 })) }))
    expect(item(nextPlan(p, half), 'kol-bukme').amount).toBe(6)
  })
  it('repeats at effort 6-7', () => {
    const p = firstPlan()
    expect(load(nextPlan(p, week(p, { effort: 7 })))).toEqual(load(p))
  })
  it('lengthens rests up to 3 minutes and still fits 40 minutes', () => {
    let p = firstPlan()
    for (let i = 0; i < 6; i++) p = nextPlan(p, week(p, { needsLongerRest: true }))
    expect(item(p, 'kalk-otur').restSec).toBe(180)
    for (const d of DAYS) expect(estimateMinutes(p.days[d])).toBeLessThanOrEqual(40)
  })
  it('does not change the plan it is given', () => {
    const p = firstPlan()
    const copy = structuredClone(p)
    nextPlan(p, week(p, { effort: 9 }))
    expect(p).toEqual(copy)
  })
})
