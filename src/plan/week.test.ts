import { describe, expect, it } from 'vitest'
import { dueNext, firstDoc, freshStart, itemsFor, mondayOf, view } from './week'
import type { LogDoc, LogRow, PlanDoc, PlanRow } from './week'
import type { Day } from './exercises'

const row = (plan: PlanDoc): PlanRow => ({ id: `p${plan.week}`, user_id: 'u', week: plan.week, plan })
const log = (p: PlanRow, day: Day, over: Partial<LogDoc> = {}): LogRow => ({
  plan_id: p.id, day,
  log: {
    day, done: true, effort: 4, pains: [], needsLongerRest: false, date: p.plan.weekStart,
    exercises: p.plan.days[day].map((i) => ({ exerciseId: i.exerciseId, setsDone: i.sets, amountDone: i.amount })), ...over,
  },
})
const p = row(firstDoc('2026-12-21'))

describe('dates', () => {
  it('weeks start on Monday, also across a year end', () => {
    expect(mondayOf('2026-12-27')).toBe('2026-12-21')
    expect(mondayOf('2027-01-01')).toBe('2026-12-28')
    expect(mondayOf('2026-12-28')).toBe('2026-12-28')
  })
  it('a first plan made from Thursday on waits for next Monday', () => {
    expect(freshStart('2026-12-23')).toBe('2026-12-21')
    expect(freshStart('2026-12-24')).toBe('2026-12-28')
  })
})

describe('weekly flow', () => {
  it('a plan runs for its own week only', () => {
    expect(view([p], '2026-12-20').upcoming?.id).toBe('p1')
    expect(view([p], '2026-12-27').active?.id).toBe('p1')
    expect(view([p], '2026-12-28').active).toBeUndefined()
  })
  it('makes next week as soon as all three are done, and only once', () => {
    const logs = [log(p, 'ust'), log(p, 'alt'), log(p, 'merkez')]
    expect(dueNext([p], logs.slice(0, 2), '2026-12-25')).toBeNull()
    const next = dueNext([p], logs, '2026-12-25')!
    expect(next).toMatchObject({ week: 2, weekStart: '2026-12-28' })
    expect(dueNext([p, row(next)], logs, '2026-12-25')).toBeNull()
  })
  it('makes it on the first visit of a new week, even after a long gap', () => {
    expect(dueNext([p], [log(p, 'ust')], '2027-01-20')).toMatchObject({ week: 2, weekStart: '2027-01-18' })
  })
  it('shoulder pain drops shoulder work for the rest of the same week', () => {
    const sore = log(p, 'ust', { pains: [{ joint: 'omuz', level: 2, sharp: false }] }).log
    expect(itemsFor(p.plan, 'alt', []).map((i) => i.exerciseId)).toContain('kalk-otur')
    expect(itemsFor(p.plan, 'alt', [sore]).map((i) => i.exerciseId)).not.toContain('kalk-otur')
  })
})
