import { useState } from 'react'
import { DAY_NAMES } from '../plan/exercises'
import type { Day } from '../plan/exercises'
import { DAYS, exercise } from '../plan/generator'
import type { PlanItem } from '../plan/generator'
import { logsOf, mondayOf } from '../plan/week'
import { today } from '../store'
import type { Store } from '../store'
import { DayMark, EFFORTS, JOINTS, amountText, effortName, range, weekday } from '../ui'

const COLOR: Record<Day, string> = { ust: 'var(--ust)', alt: 'var(--alt)', merkez: 'var(--merkez)' }

/** One arc per workout, filled when it was done. */
function Ring({ done }: { done: Day[] }) {
  const r = 52, len = 2 * Math.PI * r, part = len / 3, gap = 18
  return (
    <svg className="ring" viewBox="0 0 128 128" role="img" aria-label={`3 antrenmandan ${done.length} tanesi yapıldı`}>
      {DAYS.map((d, i) => <circle key={d} cx="64" cy="64" r={r} fill="none" strokeWidth="13" strokeLinecap="round"
        stroke={done.includes(d) ? COLOR[d] : 'var(--line)'} strokeDasharray={`${part - gap} ${len}`} transform={`rotate(${-90 + i * 120 + 10} 64 64)`} />)}
      <text x="64" y="76" textAnchor="middle">{done.length}/3</text>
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
  const done = DAYS.filter((d) => own.some((l) => l.day === d && l.done))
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
  const line = own.length === 0 ? 'Bu hafta kayıt yok.' : done.length === 3 ? 'Üç antrenmanı da yaptın, eline sağlık.' : `${done.length} antrenman yaptın, eline sağlık.`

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
        <section className="panel score"><Ring done={done} /><p>{line}</p></section>

        <section className="panel days">
          {DAYS.map((d) => {
            const l = own.find((x) => x.day === d)
            const planned = l?.exercises.reduce((s, x) => s + (p.plan.days[d].find((k) => k.exerciseId === x.exerciseId)?.sets ?? 0), 0) ?? 0
            const did = l?.exercises.reduce((s, x) => s + x.setsDone, 0) ?? 0
            return (
              <article key={d} className={`d-${d}`}>
                <DayMark day={d} />
                <div className="who"><h2>{DAY_NAMES[d]}</h2><p>{l ? weekday(l.date) : 'Yapılmadı'}</p></div>
                {l && <>
                  <div className="meter"><span>{did} / {planned} set</span><progress max={planned || 1} value={did} /></div>
                  <div className="meter"><span>{effortName(l.effort)}</span><span className="dots" aria-hidden="true">{EFFORTS.map(([n]) => <i key={n} className={n <= l.effort ? 'on' : ''} />)}</span></div>
                  {(l.needsLongerRest || l.problem || l.note) && <p className="extra">{[l.needsLongerRest && 'Daha uzun mola istedin.', l.problem && `Yarım kaldı: ${l.problem.toLocaleLowerCase('tr')}.`, l.note && `“${l.note}”`].filter(Boolean).join(' ')}</p>}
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
