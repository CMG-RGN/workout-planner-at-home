import { useState } from 'react'
import { Still, sceneFor } from '../figure/Figure'
import { DAY_NAMES } from '../plan/exercises'
import type { Day } from '../plan/exercises'
import { DAYS, estimateMinutes, exercise } from '../plan/generator'
import { DAY_OFFSET, addDays, itemsFor, logsOf, mondayOf, parse } from '../plan/week'
import type { View } from '../plan/week'
import { today } from '../store'
import type { Store } from '../store'
import { Check, DayMark, amountText, fmt, go, range, shortDate, weekday } from '../ui'

export function Calendar({ store, v }: { store: Store; v: View }) {
  const { role, logs } = store.data!
  const now = today()
  const shown = v.active ?? v.upcoming
  const monday = shown?.plan.weekStart ?? mondayOf(now)
  const own = logsOf(shown, logs)
  const dateOf = (d: Day) => addDays(monday, DAY_OFFSET[d])
  const logOf = (d?: Day) => own.find((l) => l.day === d && l.done)
  const next = DAYS.find((d) => !logOf(d))
  const trained = own.some((l) => l.date === now)
  const inWeek = now >= monday && now <= addDays(monday, 6)

  // Opens on the workout that can be done now, otherwise on today.
  const [picked, setPicked] = useState<string | null>(null)
  const initial = next && !trained && inWeek && dateOf(next) <= now ? dateOf(next) : inWeek ? now : monday
  const sel = picked && picked >= monday && picked <= addDays(monday, 6) ? picked : initial
  const day = DAYS.find((d) => dateOf(d) === sel)

  const [title, text] = !shown ? ['Yeni haftan hazırlanıyor', 'İnternete bağlanınca yeni planın burada görünecek.']
    : !v.active ? ['Planın hazır', `İlk antrenman ${shortDate(monday)} ${weekday(monday)} günü.`]
    : !next ? ['Bu haftayı bitirdin', 'Üç antrenmanı da yaptın. Yeni haftan hazır.']
    : trained ? ['Bugünlük bu kadar', 'Antrenmanın kaydedildi. Şimdi dinlen.']
    : dateOf(next) === now ? [`Bugün ${DAY_NAMES[next].toLocaleLowerCase('tr')} günü`, 'Hazır olunca başla, acele yok.']
    : dateOf(next) < now ? [`${weekday(dateOf(next))} antrenmanın seni bekliyor`, 'Günü kaçırdıysan sorun değil, bugün yapabilirsin.']
    : ['Bugün dinlenme günü', `Sıradaki antrenman ${weekday(dateOf(next))}: ${DAY_NAMES[next]}.`]

  const log = logOf(day)
  const items = shown && day ? (log ? shown.plan.days[day].filter((i) => log.exercises.some((x) => x.exerciseId === i.exerciseId)) : itemsFor(shown.plan, day, own)) : []
  const open = !!day && items.length > 0 && (role === 'admin' || (!!v.active && !log && !trained))

  return (
    <>
      <header className="top">
        <div><h1>{title}</h1><p>{text}</p></div>
        <p className="range">{range(monday)}</p>
      </header>

      <div className="board" role="group" aria-label="Bu haftanın günleri">
        {Array.from({ length: 7 }, (_, n) => {
          const date = addDays(monday, n), d = shown && DAYS.find((x) => DAY_OFFSET[x] === n)
          const done = logOf(d), list = shown && d ? itemsFor(shown.plan, d, own) : []
          return (
            <button key={date} className={`col ${d ? `work d-${d}` : 'rest'} ${done ? 'done' : ''} ${date === now ? 'now' : ''}`}
              aria-pressed={date === sel} aria-label={`${fmt(date, { weekday: 'long', day: 'numeric', month: 'long' })}, ${d ? DAY_NAMES[d] : 'dinlenme'}${done ? ', yapıldı' : ''}`}
              onClick={() => setPicked(date)}>
              <span className="colhead"><span className="long">{weekday(date)}</span><span className="short">{fmt(date, { weekday: 'short' })}</span><b>{parse(date).getDate()}</b></span>
              {d ? <span className="slot">
                {done ? <Check /> : <DayMark day={d} />}
                <span className="slottext"><b>{DAY_NAMES[d]}</b>
                  <span>{done ? 'Yapıldı' : list.length ? `${list.length} hareket` : 'Ara verildi'}</span>
                  {!done && list.length > 0 && <span>{Math.round(estimateMinutes(list))} dakika</span>}</span>
              </span> : <span className="slot off"><span className="restdot" /><span className="slottext">Dinlenme</span></span>}
            </button>
          )
        })}
      </div>

      <section className={`detail ${day ? `d-${day}` : ''}`} aria-live="polite">
        <header>
          <div>
            <p className="kicker">{fmt(sel, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
            <h2>{day && shown ? DAY_NAMES[day] : 'Dinlenme günü'}</h2>
            <p>{!day || !shown ? 'Bugün kasların toparlanıyor. Kısa bir yürüyüş yeterli.'.replace('Bugün', sel === now ? 'Bugün' : 'Bu gün')
              : log ? `${weekday(log.date)} günü yapıldı.`
              : items.length ? `Molalar dahil yaklaşık ${Math.round(estimateMinutes(items))} dakika.` : 'Ağrı nedeniyle bu hafta bu hareketlere ara verildi.'}</p>
          </div>
          {open && <button className="btn big" onClick={() => go(`/antrenman/${day}`)}>{role === 'admin' ? 'Önizle' : sel === now ? 'Başla' : 'Bugün yap'}</button>}
        </header>
        {items.length > 0 && <ul className="tiles">
          {items.map((i) => (
            <li key={i.exerciseId}>
              <Still scene={sceneFor(i.exerciseId, i.level)} t={0.4} />
              <b>{exercise(i.exerciseId).levels[i.level].name}</b><span>{i.sets} set, {amountText(i)}</span>
            </li>))}
        </ul>}
      </section>
    </>
  )
}
