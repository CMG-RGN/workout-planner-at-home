import { describe, expect, it } from 'vitest'
import { activePlan, canDrop, dueNext, entriesOn, firstDoc, mondayOf, move, openDays, readLog, readPlan, repaired } from './week'
import type { LogDoc, LogRow, PlanDoc, PlanRow } from './week'

const row = (plan: PlanDoc): PlanRow => ({ id: `p${plan.week}`, user_id: 'u', week: plan.week, plan })
const log = (p: PlanRow, offset: number, over: Partial<LogDoc> = {}): LogRow => ({
  plan_id: p.id, day: `d${offset}`,
  log: {
    offset, done: true, effort: 4, pains: [], needsLongerRest: false, date: p.plan.weekStart,
    exercises: entriesOn(p.plan, offset, []).map((e) => ({ key: e.key, exerciseId: e.item.exerciseId, setsDone: e.item.sets, amountDone: e.item.amount })), ...over,
  },
})
const p = row(firstDoc('2026-12-26'))

describe('weeks', () => {
  it('start on Monday, also across a year end', () => {
    expect(mondayOf('2026-12-27')).toBe('2026-12-21')
    expect(mondayOf('2027-01-01')).toBe('2026-12-28')
  })
  it('a plan made on Saturday 26 December is for 21-27 December', () => {
    expect(p.plan.weekStart).toBe('2026-12-21')
    expect(activePlan([p], '2026-12-27')?.id).toBe('p1')
    expect(activePlan([p], '2026-12-28')).toBeUndefined()
  })
  it('next week is made when all is done, once, or when the week is over', () => {
    const logs = [log(p, 0), log(p, 2), log(p, 4)]
    expect(dueNext([p], logs.slice(0, 2), '2026-12-26')).toBeNull()
    const next = dueNext([p], logs, '2026-12-26')!
    expect(next).toMatchObject({ week: 2, weekStart: '2026-12-28' })
    expect(dueNext([p, row(next)], logs, '2026-12-26')).toBeNull()
    expect(dueNext([p], [], '2027-01-20')).toMatchObject({ week: 2, weekStart: '2027-01-18' })
  })
})

describe('moving', () => {
  it('moves one exercise or a whole day, and keeps it for next week', () => {
    const wed = '2026-12-21'
    const doc = move(p.plan, ['alt:diz-acma'], 3, wed)
    expect(entriesOn(doc, 3, []).map((e) => e.key)).toEqual(['alt:diz-acma'])
    expect(openDays(doc, [])).toEqual([0, 2, 3, 4])
    expect(dueNext([row(doc)], [], '2026-12-28')!.layout['alt:diz-acma']).toBe(3)
  })
  it('catching up on a missed day changes this week only', () => {
    const doc = move(p.plan, ['ust:kol-bukme'], 5, '2026-12-26')
    expect(doc.layout['ust:kol-bukme']).toBe(5)
    expect(dueNext([row(doc)], [], '2026-12-28')!.layout['ust:kol-bukme']).toBe(0)
  })
  it('only today or later, never onto a finished day', () => {
    expect(canDrop(p.plan, [], 4, '2026-12-26')).toBe(false)
    expect(canDrop(p.plan, [], 5, '2026-12-26')).toBe(true)
    expect(canDrop(p.plan, [log(p, 4).log], 4, '2026-12-25')).toBe(false)
  })
})

describe('older data', () => {
  const old = structuredClone(p) as PlanRow
  const raw = old.plan as Partial<PlanDoc>
  delete raw.v; delete raw.layout; delete raw.usual
  old.plan.weekStart = '2026-12-28'
  for (const i of old.plan.days.ust) { i.sets = 2; i.level = 0; i.amount = 6 }
  it('an unused light plan starting next week becomes the full plan for this week', () => {
    const r = repaired([readPlan(old)], [], '2026-12-26')!
    expect(r.plan).toEqual(p.plan)
    expect(repaired([r], [], '2026-12-26')).toBeNull()
  })
  it('old logs are read as weekdays', () => {
    const l = readLog({ plan_id: 'p1', day: 'alt', log: { ...log(p, 2).log, exercises: [{ exerciseId: 'diz-acma', setsDone: 1, amountDone: 1 } as never] } })
    expect(l).toMatchObject({ day: 'd2', log: { offset: 2, exercises: [{ key: 'alt:diz-acma' }] } })
  })
})

it('shoulder pain drops shoulder work for the rest of the same week', () => {
  const sore = log(p, 0, { pains: [{ joint: 'omuz', level: 2, sharp: false }] }).log
  expect(entriesOn(p.plan, 2, [sore]).map((e) => e.key)).not.toContain('alt:kalk-otur')
  expect(entriesOn(p.plan, 2, []).map((e) => e.key)).toContain('alt:kalk-otur')
})
