import { useEffect, useRef, useState } from 'react'
import { Grip, useDrag } from '../drag'
import type { Load } from '../drag'
import { Still, sceneFor } from '../figure/Figure'
import { exercise } from '../plan/generator'
import { addDays, canDrop, doneLog, entries, entriesOn, groupsOf, logsOf, minutes, mondayOf, move, openDays, parse } from '../plan/week'
import type { Entry, PlanDoc, PlanRow } from '../plan/week'
import { today } from '../store'
import type { Store } from '../store'
import { Check, DayMark, amountText, classOf, fmt, go, range, titleOf, weekday } from '../ui'

const WEEK = [0, 1, 2, 3, 4, 5, 6]
const nameOf = (e: Entry) => exercise(e.item.exerciseId).levels[e.item.level].name
const shortName = (e: Entry) => nameOf(e).replace(/ \(.*\)$/, '')

export function Calendar({ store, plan }: { store: Store; plan?: PlanRow }) {
  const { role, logs } = store.data!
  const now = today()
  const monday = mondayOf(now)
  const doc = plan?.plan
  const own = logsOf(plan, logs)
  const dateOf = (n: number) => addDays(monday, n)
  const listOf = (n: number): Entry[] => {
    if (!doc) return []
    const log = doneLog(own, n)
    return log ? entries(doc).filter((e) => log.exercises.some((x) => x.key === e.key)) : entriesOn(doc, n, own)
  }
  const open = doc ? openDays(doc, own) : []
  const next = open[0]
  const trained = own.some((l) => l.date === now)

  const [picked, setPicked] = useState<number | null>(null)
  // Opens on a workout that can be done now, otherwise on today.
  const sel = picked ?? (next !== undefined && !trained && dateOf(next) <= now ? next : WEEK.find((n) => dateOf(n) === now)!)
  const [asking, setAsking] = useState<Load | null>(null)
  const [notice, setNotice] = useState<{ text: string; undo?: PlanDoc } | null>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => { if (asking) dialog.current?.showModal(); else dialog.current?.close() }, [asking])

  useEffect(() => {
    if (!notice) return
    const id = setTimeout(() => setNotice(null), 10000)
    return () => clearTimeout(id)
  }, [notice])

  const allowed = (n: number) => !!doc && canDrop(doc, own, n, now)
  const save = async (d: PlanDoc, text: string, undo?: PlanDoc) => {
    setNotice({ text, undo })
    if (!(await store.savePlan(plan!, d))) setNotice({ text: 'Taşınamadı. İnterneti kontrol edip tekrar dene.' })
  }
  const place = (load: Load, day: number) => {
    setAsking(null)
    if (!doc || !allowed(day) || load.keys.every((k) => doc.layout[k] === day)) return
    setPicked(day)
    void save(move(doc, load.keys, day, now), `${load.label}: ${weekday(dateOf(day))} gününe taşındı.`, doc)
  }
  const { active, grab, ghost } = useDrag(place)
  const loadOne = (e: Entry): Load => ({ keys: [e.key], label: shortName(e), cls: `d-${e.group}` })
  const loadAll = (list: Entry[]): Load => ({ keys: list.map((e) => e.key), label: titleOf(list), cls: classOf(list) })

  const [title, text] = !doc ? ['Yeni haftan hazırlanıyor', 'İnternete bağlanınca bu haftanın planı burada görünecek.']
    : next === undefined ? ['Bu haftayı bitirdin', 'Bütün antrenmanları yaptın. Yeni haftan pazartesi başlıyor.']
    : trained ? ['Bugünlük bu kadar', 'Antrenmanın kaydedildi. Şimdi dinlen.']
    : dateOf(next) === now ? ['Bugün antrenman günü', `${titleOf(listOf(next))}. Hazır olunca başla.`]
    : dateOf(next) < now ? [`${weekday(dateOf(next))} antrenmanın seni bekliyor`, 'Bugün yapabilir ya da başka güne taşıyabilirsin.']
    : ['Bugün dinlenme günü', `Sıradaki antrenman ${weekday(dateOf(next))}: ${titleOf(listOf(next))}.`]

  const list = listOf(sel), log = doneLog(own, sel)
  const startable = list.length > 0 && (role === 'admin' || (!log && !trained))
  const movable = !log && WEEK.some((n) => n !== sel && allowed(n))

  return (
    <>
      <header className="top">
        <div><h1>{title}</h1><p>{text}</p></div>
        <p className="range">{range(monday)}</p>
      </header>

      <div className={`board ${active ? 'dragging' : ''}`} role="group" aria-label="Bu haftanın günleri">
        {WEEK.map((n) => {
          const date = dateOf(n), items = listOf(n), done = !!doneLog(own, n)
          const canMove = !done && WEEK.some((d) => d !== n && allowed(d))
          return (
            <div key={n} data-day={n} data-closed={allowed(n) ? undefined : ''}
              className={`col ${items.length ? classOf(items) : 'rest'} ${done ? 'done' : ''} ${date === now ? 'now' : ''} ${n === sel ? 'sel' : ''} ${active?.over === n ? 'over' : ''}`}>
              <button className="colhead" aria-pressed={n === sel} onClick={() => setPicked(n)}
                aria-label={`${fmt(date, { weekday: 'long', day: 'numeric', month: 'long' })}, ${items.length ? `${titleOf(items)}, ${items.length} hareket` : 'dinlenme'}${done ? ', yapıldı' : ''}`}>
                <span className="long">{weekday(date)}</span><span className="short">{fmt(date, { weekday: 'short' })}</span><b>{parse(date).getDate()}</b>
              </button>
              <span className="tiny">{done ? <Check /> : items.length ? <DayMark groups={groupsOf(items)} /> : <span className="restdot" />}</span>
              <div className="stack">
                {items.length > 0
                  ? <button className={`sess ${canMove ? 'can' : ''}`} tabIndex={-1} onClick={() => setPicked(n)} onPointerDown={canMove ? grab(loadAll(items)) : undefined}>
                      {done && <Check />}<span><b>{titleOf(items)}</b>{done ? 'Yapıldı' : `${minutes(items)} dakika`}</span></button>
                  : <span className="off">Dinlenme</span>}
                {items.map((e) => (
                  <button key={e.key} tabIndex={-1} className={`chip d-${e.group} ${canMove ? 'can' : ''} ${active?.keys.includes(e.key) ? 'lift' : ''}`}
                    onClick={() => setPicked(n)} onPointerDown={canMove ? grab(loadOne(e)) : undefined}>
                    {shortName(e)}
                  </button>))}
              </div>
            </div>
          )
        })}
      </div>

      <section className={`detail ${classOf(list)}`}>
        <header>
          <div>
            <p className="kicker">{fmt(dateOf(sel), { weekday: 'long', day: 'numeric', month: 'long' })}</p>
            <h2>{list.length ? titleOf(list) : 'Dinlenme günü'}</h2>
            <p>{!list.length ? 'Bu gün için hareket yok.' : log ? `${weekday(log.date)} günü yapıldı.` : `Molalar dahil yaklaşık ${minutes(list)} dakika.`}</p>
          </div>
          {list.length > 0 && <div className="do">
            {startable && <button className="btn big" onClick={() => go(`/antrenman/${sel}`)}>{role === 'admin' ? 'Önizle' : dateOf(sel) === now ? 'Başla' : 'Bugün yap'}</button>}
            {movable && <button className="btn quiet" onClick={() => setAsking(loadAll(list))}>Hepsini taşı</button>}
          </div>}
        </header>
        {movable && list.length > 0 && <p className="muted hint">Bir hareketi başka güne almak için sürükle ya da “Taşı” düğmesine bas.</p>}
        {list.length > 0 && <ul className="tiles">
          {list.map((e) => (
            <li key={e.key} className={`d-${e.group} ${active?.keys.includes(e.key) ? 'lift' : ''}`}>
              <Still scene={sceneFor(e.item.exerciseId, e.item.level)} t={0.4} />
              <b>{nameOf(e)}</b><span>{e.item.sets} set, {amountText(e.item)}</span>
              {movable && <button className="mover" onPointerDown={grab(loadOne(e))} onClick={() => setAsking(loadOne(e))} aria-label={`${nameOf(e)}: başka güne taşı`}><Grip />Taşı</button>}
            </li>))}
        </ul>}
      </section>

      {notice && <div className="toast" role="status"><span>{notice.text}</span>
        {notice.undo && <button onClick={() => { const u = notice.undo!; setPicked(null); void save(u, 'Geri alındı.') }}>Geri al</button>}
        <button onClick={() => setNotice(null)} aria-label="Kapat">Tamam</button></div>}

      <dialog ref={dialog} className={asking?.cls} onClose={() => setAsking(null)} onClick={(e) => { if (e.target === dialog.current) setAsking(null) }}>
        {asking && <div>
          <h2>{asking.label} hangi güne gitsin?</h2>
          <div className="opts">
            {WEEK.filter((n) => allowed(n) && n !== sel).map((n) => (
              <button key={n} className="opt" onClick={() => place(asking, n)}>{weekday(dateOf(n))}{dateOf(n) === now && ' (bugün)'}<small>{listOf(n).length ? titleOf(listOf(n)) : 'Boş'}</small></button>))}
          </div>
          <button className="btn quiet" onClick={() => setAsking(null)}>Vazgeç</button>
        </div>}
      </dialog>
      {ghost}
    </>
  )
}
