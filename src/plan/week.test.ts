import { describe, expect, it } from 'vitest'
import { activePlan, canDrop, dueNext, entriesOn, firstDoc, mondayOf, move, openDays, readLog, readPlan, repaired } from './week'
import type { Pain } from './generator'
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

describe('raising a version 2 plan', () => {
  const V2: Record<string, [number, number]> = {
    'kol-bukme': [1, 10], 'kurek-sikma': [0, 12], bastirma: [0, 10], 'havlu-sikma': [0, 12], 'bilek-bukme': [1, 10],
    'kalk-otur': [1, 8], 'diz-acma': [1, 10], 'topuk-kaldirma': [1, 10], 'ayak-ucu': [0, 12], 'yana-acma': [1, 8],
    'karin-sikma': [0, 8], 'oturarak-yuruyus': [0, 8], yaslanma: [0, 8], 'agirlik-aktarma': [0, 8], denge: [1, 20],
  }
  const v2 = () => {
    const r = row(firstDoc('2026-12-28'))
    r.plan.v = 2
    for (const g of ['ust', 'alt', 'merkez'] as const) for (const i of r.plan.days[g]) [i.level, i.amount] = V2[i.exerciseId]
    return r
  }
  const after = (over: Partial<LogDoc>) => {
    const r = v2()
    return dueNext([r], [0, 2, 4].map((n) => log(r, n, over)), '2027-01-04')!
  }
  const find = (d: PlanDoc, id: string) => [...d.days.ust, ...d.days.alt, ...d.days.merkez].find((i) => i.exerciseId === id)!
  const load = (d: PlanDoc) => Object.values(d.days).flat().map(({ level, sets, amount }) => [level, sets, amount])

  it('gives the new load next week, also when she has not trained', () => {
    const fresh = firstDoc('2027-01-04')
    expect(after({ effort: 6 })).toMatchObject({ v: 3, weekStart: '2027-01-04' })
    expect(load(after({ effort: 6 }))).toEqual(load(fresh))
    expect(load(repaired([v2()], [], '2026-12-29')!.plan)).toEqual(load(fresh))
  })
  it('does not touch what was made easier or paused', () => {
    const knee = (level: number): Partial<LogDoc> => ({ pains: [{ joint: 'diz', level, sharp: false } as Pain] })
    expect(find(after(knee(2)), 'diz-acma')).toMatchObject({ level: 0, sets: 2, amount: 10 })
    expect(find(after(knee(5)), 'diz-acma').paused).toBe(true)
    expect(find(after({ effort: 8 }), 'kol-bukme').amount).toBe(8)
    const hard = after({ effort: 8 })
    expect(hard.days.merkez.find((i) => i.extra)!.amount).toBeLessThanOrEqual(find(hard, 'kalk-otur').amount)
  })
  it('keeps progress beyond the new start', () => {
    const r = v2()
    r.plan.days.ust.find((i) => i.exerciseId === 'kol-bukme')!.amount = 15
    expect(find(dueNext([r], [], '2027-01-04')!, 'kol-bukme').amount).toBe(15)
  })
})
