import { describe, expect, it } from 'vitest'
import { EXTRA_SCENES, SCENES } from '../figure/scenes'
import { COOLDOWN, EXERCISES, WARMUP } from './exercises'
import { DAYS, RULES, estimateMinutes, firstPlan, keyOf, nextPlan, warmupFor } from './generator'
import type { Plan, SessionLog } from './generator'

const week = (p: Plan, over: Partial<SessionLog> = {}): SessionLog[] => DAYS.map((d) => ({
  done: true, effort: 4, pains: [], needsLongerRest: false,
  exercises: p.days[d].filter((i) => !i.paused)
    .map((i) => ({ key: keyOf(d, i), exerciseId: i.exerciseId, setsDone: i.sets, amountDone: i.amount })),
  ...over,
}))
const run = (n: number, p = firstPlan()) => { for (let i = 0; i < n; i++) p = nextPlan(p, week(p)); return p }
const load = (p: Plan) => DAYS.map((d) => p.days[d].map(({ level, sets, amount }) => ({ level, sets, amount })))
const item = (p: Plan, id: string) => DAYS.flatMap((d) => p.days[d]).find((i) => i.exerciseId === id)!

describe('first plan', () => {
  it('has 5 exercises a day plus the extra one, 3 sets each, in 30-40 minutes', () => {
    const p = firstPlan()
    for (const d of DAYS) {
      const main = p.days[d].filter((i) => !i.extra)
      expect(main).toHaveLength(5)
      for (const i of main) expect(i.sets).toBe(3)
      expect(estimateMinutes(p.days[d])).toBeGreaterThanOrEqual(30)
      expect(estimateMinutes(p.days[d])).toBeLessThanOrEqual(40)
    }
  })
  it('every level has a figure', () => { for (const e of EXERCISES) expect(SCENES[e.id], e.id).toHaveLength(e.levels.length) })
  it('start levels exist', () => { for (const e of EXERCISES) expect(e.levels[e.startLevel]).toBeDefined() })
})

describe('warm-up', () => {
  const names = (items: Plan['days']['ust']) => warmupFor(items).map((w) => w.name)
  const LEGS = ['kalca', 'diz', 'ayak_bilegi'], ARMS = ['omuz', 'dirsek', 'bilek']
  it('matches the body part of each day', () => {
    const { ust, alt, merkez } = firstPlan().days
    for (const d of [ust, alt, merkez]) expect(warmupFor(d)).toHaveLength(4)
    for (const w of warmupFor(ust)) expect(ARMS).toContain(w.joint)
    for (const w of warmupFor(alt)) expect(LEGS).toContain(w.joint)
    for (const w of warmupFor(merkez)) expect([...LEGS, 'bel']).toContain(w.joint)
    expect(warmupFor(merkez).map((w) => w.joint)).toContain('bel')
  })
  it('covers every exercise at every level', () => {
    for (const e of EXERCISES) e.levels.forEach((_, level) =>
      expect(warmupFor([{ exerciseId: e.id, level, sets: 3, amount: 8, restSec: 60, easyStreak: 0, paused: false }]).length, e.id).toBeGreaterThan(0))
  })
  it('follows exercises moved to another day, up to 6 moves', () => {
    const { ust, alt, merkez } = firstPlan().days
    const mixed = names([...alt, ust.find((i) => i.exerciseId === 'havlu-sikma')!])
    expect(mixed).toEqual(expect.arrayContaining([...names(alt), 'Elleri açıp kapama']))
    expect(warmupFor([...ust, ...alt, ...merkez])).toHaveLength(6)
  })
  it('does not move a sore shoulder', () => {
    const p = firstPlan()
    const n = nextPlan(p, week(p, { pains: [{ joint: 'omuz', level: 1, sharp: false }] }))
    for (const d of DAYS) expect(warmupFor(n.days[d]).map((w) => w.joint)).not.toContain('omuz')
  })
  it('every timed move has a figure', () => { for (const w of [...WARMUP, ...COOLDOWN]) expect(EXTRA_SCENES[w.name], w.name).toBeDefined() })
})

describe('progression', () => {
  const rate = (p: Plan, id: string, effort: number, whole = 4) =>
    week(p, { effort: whole }).map((l) => ({ ...l, exercises: l.exercises.map((x) => (x.exerciseId === id ? { ...x, effort } : x)) }))
  it('one easy week is enough, and very easy counts double', () => {
    const p = firstPlan()
    expect(item(nextPlan(p, week(p)), 'havlu-sikma').amount).toBe(17)
    expect(item(nextPlan(p, week(p, { effort: 2 })), 'havlu-sikma').amount).toBe(19)
  })
  it('shoulder work still needs two easy weeks', () => {
    expect(item(run(1), 'kurek-sikma').amount).toBe(12)
    expect(item(run(2), 'kurek-sikma').amount).toBe(14)
  })
  it('each exercise follows its own answer', () => {
    const p = firstPlan(), n = nextPlan(p, rate(p, 'havlu-sikma', 8))
    expect(item(n, 'havlu-sikma').amount).toBe(12)
    expect(item(n, 'kol-bukme').amount).toBe(14)
    expect(item(nextPlan(p, rate(p, 'havlu-sikma', 6)), 'havlu-sikma').amount).toBe(15)
  })
  it('reaches the hardest sit-to-stand even when sessions are full', () => {
    expect(item(run(8), 'kalk-otur').level).toBe(3)
  })
  it('a hard workout holds an exercise that was easy', () => {
    const p = firstPlan()
    expect(item(nextPlan(p, rate(p, 'havlu-sikma', 2, 8)), 'havlu-sikma').amount).toBe(15)
  })
  it('missed weeks do not count', () => {
    const p = nextPlan(firstPlan(), [])
    expect(p.activeWeeks).toBe(0)
    expect(load(p)).toEqual(load(firstPlan()))
  })
  it('stays within 45 minutes and max sets over a year', () => {
    let p = firstPlan()
    for (let n = 0; n < 52; n++) {
      p = nextPlan(p, week(p))
      for (const d of DAYS) {
        expect(estimateMinutes(p.days[d])).toBeLessThanOrEqual(45)
        for (const i of p.days[d]) expect(i.sets).toBeLessThanOrEqual(RULES.maxSets)
      }
    }
  })
  it('does not care which session an exercise was done in', () => {
    const p = firstPlan(), logs = week(p)
    const all = { ...logs[0], exercises: logs.flatMap((l) => l.exercises) }
    expect(nextPlan(p, [all])).toEqual(nextPlan(p, logs))
  })
})

describe('extra sit-to-stand', () => {
  const extra = (p: Plan) => p.days.merkez.find((i) => i.extra)!
  const main = (p: Plan) => p.days.alt.find((i) => i.exerciseId === 'kalk-otur')!
  it('follows the main level and never grows past its start', () => {
    let p = firstPlan()
    for (let n = 0; n < 52; n++) {
      expect(extra(p)).toMatchObject({ sets: 2, level: main(p).level })
      expect(extra(p).amount).toBeLessThanOrEqual(10)
      p = nextPlan(p, week(p))
    }
  })
  it('pauses and comes back together with the main exercise', () => {
    const p = firstPlan()
    const n = nextPlan(p, week(p, { pains: [{ joint: 'diz', level: 5, sharp: false }] }))
    expect([extra(n).paused, main(n).paused]).toEqual([true, true])
    const r = nextPlan(n, week(n))
    expect([extra(r).paused, main(r).paused]).toEqual([false, false])
  })
})

describe('pain', () => {
  it('any shoulder pain pauses shoulder exercises', () => {
    const p = firstPlan()
    const n = nextPlan(p, week(p, { pains: [{ joint: 'omuz', level: 1, sharp: false }] }))
    for (const id of ['kurek-sikma', 'bastirma', 'kalk-otur']) expect(item(n, id).paused).toBe(true)
    expect(item(n, 'havlu-sikma').paused).toBe(false)
  })
  it('pauses at 4/10 or sharp, eases at 1-3/10', () => {
    const p = firstPlan()
    const knee = (level: number, sharp = false) => item(nextPlan(p, week(p, { pains: [{ joint: 'diz', level, sharp }] })), 'diz-acma')
    expect(knee(4).paused).toBe(true)
    expect(knee(1, true).paused).toBe(true)
    expect(knee(3)).toMatchObject({ paused: false, level: 0, sets: 2 })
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
  it('reduces after high effort or low completion, repeats at 6-7', () => {
    const p = firstPlan()
    expect(item(nextPlan(p, week(p, { effort: 8 })), 'kol-bukme').amount).toBe(9)
    const part = week(p).map((l) => ({ ...l, exercises: l.exercises.map((x) => ({ ...x, setsDone: 1 })) }))
    expect(item(nextPlan(p, part), 'kol-bukme').amount).toBe(9)
    expect(load(nextPlan(p, week(p, { effort: 7 })))).toEqual(load(p))
  })
  it('lengthens rests up to 3 minutes within the time limit', () => {
    let p = firstPlan()
    for (let i = 0; i < 6; i++) p = nextPlan(p, week(p, { needsLongerRest: true }))
    expect(item(p, 'kalk-otur').restSec).toBe(180)
    for (const d of DAYS) expect(estimateMinutes(p.days[d])).toBeLessThanOrEqual(45)
  })
  it('does not change the plan it is given', () => {
    const p = firstPlan(), copy = structuredClone(p)
    nextPlan(p, week(p, { effort: 9 }))
    expect(p).toEqual(copy)
  })
})
