import { useState } from 'react'
import { DAYS, exercise } from '../plan/generator'
import type { PlanItem } from '../plan/generator'
import { doneLog, entries, entriesOn, groupsOf, logsOf, mondayOf } from '../plan/week'
import type { Entry } from '../plan/week'
import { today } from '../store'
import type { Store } from '../store'
import { DayMark, EFFORTS, JOINTS, amountText, classOf, effortName, range, titleOf, weekday } from '../ui'

/** One arc per workout, filled when it was done. */
function Ring({ days }: { days: { offset: number; list: Entry[]; done: boolean }[] }) {
  const n = days.length, r = 52, len = 2 * Math.PI * r, part = len / n, gap = n > 1 ? 18 : 0, done = days.filter((d) => d.done).length
  return (
    <svg className="ring" viewBox="0 0 128 128" role="img" aria-label={`${n} antrenmandan ${done} tanesi yapıldı`}>
      {days.map((d, i) => <circle key={d.offset} className={classOf(d.list)} cx="64" cy="64" r={r} fill="none" strokeWidth="13" strokeLinecap="round"
        stroke={d.done ? 'var(--c)' : 'var(--line)'} strokeDasharray={`${part - gap} ${len}`} transform={`rotate(${-90 + i * (360 / n) + 10} 64 64)`} />)}
      <text x="64" y="76" textAnchor="middle">{done}/{n}</text>
    </svg>
  )
}

const describe = (i: PlanItem) => `${i.sets} set, ${amountText(i)}`

export function Summary({ store }: { store: Store }) {
  const { plans, logs } = store.data!
  const monday = mondayOf(today())
  const weeks = plans.filter((p) => p.plan.weekStart <= monday).sort((a, b) => a.week - b.week)
  // Opens on last week; the current one is a tap away.
  const past = weeks.findLastIndex((p) => p.plan.weekStart < monday)
  const [i, setI] = useState(past >= 0 ? past : weeks.length - 1)
  const p = weeks[i]
  if (!p) return <section className="panel"><h1>Henüz özet yok</h1><p>İlk antrenmandan sonra haftanın özeti burada görünecek.</p></section>

  const own = logsOf(p, logs)
  // A finished day shows what was done; an open one shows what was planned.
  const days = [0, 1, 2, 3, 4, 5, 6].map((offset) => {
    const log = own.find((l) => l.offset === offset)
    const list = log ? entries(p.plan).filter((e) => log.exercises.some((x) => x.key === e.key)) : entriesOn(p.plan, offset, own)
    return { offset, log, list, done: !!doneLog(own, offset) }
  }).filter((d) => d.list.length)
  const done = days.filter((d) => d.done)
  const pains = own.flatMap((l) => l.pains)
  const after = plans.find((x) => x.week === p.week + 1)
  const changes = after ? DAYS.flatMap((d) => after.plan.days[d].flatMap((n) => {
    const o = p.plan.days[d].find((x) => x.exerciseId === n.exerciseId)
    if (!o || n.extra) return []
    const name = (x: PlanItem) => exercise(x.exerciseId).levels[x.level].name
    const what = n.paused ? (o.paused ? '' : 'Ara verildi') : o.paused ? `Geri geldi: ${describe(n)}`
      : o.level !== n.level ? `Yeni: ${describe(n)}. Önceki: ${name(o)}.`
      : describe(o) !== describe(n) ? `Yeni: ${describe(n)}. Önceki: ${describe(o)}.`
      : o.restSec !== n.restSec ? `Yeni mola: ${n.restSec} saniye. Önceki: ${o.restSec}.` : ''
    return what ? [{ d, name: name(n), what }] : []
  })) : []
  const line = own.length === 0 ? 'Bu hafta kayıt yok.' : done.length === days.length ? 'Bütün antrenmanları yaptın, eline sağlık.' : `${done.length} antrenman yaptın, eline sağlık.`

  return (
    <>
      <header className="top">
        <div><h1>{p.plan.weekStart === monday ? 'Bu haftanın özeti' : i === past ? 'Geçen haftanın özeti' : `${p.week}. haftanın özeti`}</h1><p>{range(p.plan.weekStart)}</p></div>
        <div className="pager">
          <button className="btn quiet" disabled={i === 0} onClick={() => setI(i - 1)}>Önceki</button>
          <button className="btn quiet" disabled={i === weeks.length - 1} onClick={() => setI(i + 1)}>Sonraki</button>
        </div>
      </header>

      <div className="sum">
        <section className="panel score"><Ring days={days} /><p>{line}</p></section>

        <section className="panel days">
          {days.map(({ offset, log: l, list }) => {
            const planned = list.reduce((s, e) => s + e.item.sets, 0)
            const did = l?.exercises.reduce((s, x) => s + x.setsDone, 0) ?? 0
            // Exercises she rated harder or easier than the middle.
            const rated = (ok: (n: number) => boolean) => list.filter((e) => ok(l?.exercises.find((x) => x.key === e.key)?.effort ?? 6))
              .map((e) => exercise(e.item.exerciseId).levels[e.item.level].name).join(', ')
            const hard = rated((n) => n >= 8), easy = rated((n) => n <= 4)
            return (
              <article key={offset} className={classOf(list)}>
                <DayMark groups={groupsOf(list)} />
                <div className="who"><h2>{titleOf(list)}</h2><p>{l ? weekday(l.date) : 'Yapılmadı'}</p></div>
                {l && <>
                  <div className="meter"><span>{did} / {planned} set</span><progress max={planned || 1} value={did} /></div>
                  <div className="meter"><span>{effortName(l.effort)}</span><span className="dots" aria-hidden="true">{EFFORTS.map(([n]) => <i key={n} className={n <= l.effort ? 'on' : ''} />)}</span></div>
                  {(l.needsLongerRest || l.problem || l.note) && <p className="extra">{[l.needsLongerRest && 'Daha uzun mola istedin.', l.problem && `Yarım kaldı: ${l.problem.toLocaleLowerCase('tr')}.`, l.note && `“${l.note}”`].filter(Boolean).join(' ')}</p>}
                  {hard && <p className="extra">Zor gelenler: {hard}.</p>}
                  {easy && <p className="extra">Kolay gelenler: {easy}.</p>}
                </>}
              </article>
            )
          })}
        </section>

        <section className="panel pain"><h2>Ağrı</h2>
          {pains.length
            ? <ul className="chips">{pains.map((x, k) => <li key={k}><b>{JOINTS[x.joint]}</b> {x.level >= 7 ? 'şiddetli' : x.level >= 4 ? 'orta' : 'hafif'}{x.sharp && ', keskin'}</li>)}</ul>
            : <p>{own.length ? 'Ağrı yok.' : 'Kayıt yok.'}</p>}
        </section>

        <section className="panel changes"><h2>Sonraki haftada ne değişti</h2>
          {!after ? <p>Sonraki plan, bu haftanın antrenmanları bitince kendiliğinden hazırlanır.</p>
            : changes.length ? <ul>{changes.map((c) => <li key={c.d + c.name} className={`d-${c.d}`}><b>{c.name}</b><span>{c.what}</span></li>)}</ul>
            : <p>Aynı hareketlerle devam.</p>}
        </section>
      </div>
    </>
  )
}
