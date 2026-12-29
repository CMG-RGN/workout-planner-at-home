import { useEffect, useMemo, useRef, useState } from 'react'
import { Figure, sceneFor, sceneForTimed } from '../figure/Figure'
import { COOLDOWN, EXERCISES } from '../plan/exercises'
import { exercise, warmupFor } from '../plan/generator'
import type { PlanItem } from '../plan/generator'
import { minutes } from '../plan/week'
import type { Entry, PlanRow } from '../plan/week'
import { local, today } from '../store'
import { EFFORTS, amountText, classOf, go, titleOf } from '../ui'

export interface Progress { planId: string; /** Which exercises this belongs to. */ keys: string; date: string; step: number; /** Finished sets per item. */ done: number[]; /** Answer per item, 0 = none. */ efforts?: number[] }
const keysOf = (list: Entry[]) => list.map((e) => `${e.key}/${e.item.level}/${e.item.sets}`).join()
export const readProgress = (planId: string, list: Entry[]): Progress | null => {
  const p = local.get<Progress>('ilerleme')
  return p && p.planId === planId && p.keys === keysOf(list) && p.date === today() ? p : null
}

const STANDING = new Set(EXERCISES.flatMap((e) => e.levels).filter((l) => /^Ayakta|Durma$|^Kalk Otur/.test(l.name)).map((l) => l.name))

type Step =
  | { kind: 'timed'; title: string; name: string; sec: number; how?: string }
  | { kind: 'set'; item: PlanItem; index: number; set: number }
  /** rate: the item that just ended. */
  | { kind: 'rest'; sec: number; rate?: number }

function stepsOf(items: PlanItem[]): Step[] {
  const sets = items.flatMap((item, index) =>
    Array.from({ length: item.sets }, (_, k): Step[] => [{ kind: 'set', item, index, set: k + 1 }, { kind: 'rest', sec: item.restSec, ...(k + 1 === item.sets && { rate: index }) }]).flat())
  return [
    ...warmupFor(items).map(({ name, sec, how }): Step => ({ kind: 'timed', title: 'Isınma', name, sec, how })),
    ...sets,
    ...COOLDOWN.map((w): Step => ({ kind: 'timed', title: 'Soğuma', ...w })),
  ]
}

let audio: AudioContext | null = null
/** Browsers only allow sound after a tap, so this runs on the start button. */
const wakeAudio = () => { try { audio ??= new AudioContext(); void audio.resume() } catch { /* no sound */ } }
function chime() {
  try { navigator.vibrate?.([200, 100, 200]) } catch { /* not supported */ }
  if (!audio) return
  for (const [i, f] of [660, 880].entries()) {
    const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + i * 0.28
    o.frequency.value = f
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.35, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6)
    o.connect(g).connect(audio.destination); o.start(t); o.stop(t + 0.65)
  }
}

function useWakeLock() {
  useEffect(() => {
    let lock: WakeLockSentinel | null = null, gone = false
    const ask = async () => {
      if (document.visibilityState !== 'visible') return
      try { const l = await navigator.wakeLock?.request('screen'); if (gone) void l?.release(); else lock = l ?? null } catch { /* low battery */ }
    }
    void ask()
    document.addEventListener('visibilitychange', ask)
    return () => { gone = true; document.removeEventListener('visibilitychange', ask); void lock?.release() }
  }, [])
}

/** Works from the end time, so it stays right if the phone sleeps. */
function Timer({ sec, auto, onStart }: { sec: number; auto: boolean; onStart?: () => void }) {
  const [end, setEnd] = useState<number | null>(auto ? () => Date.now() + sec * 1000 : null)
  const [left, setLeft] = useState(sec)
  const rang = useRef(false)
  useEffect(() => {
    if (end === null) return
    const f = () => {
      const s = Math.max(0, Math.ceil((end - Date.now()) / 1000))
      setLeft(s)
      if (s === 0 && !rang.current) { rang.current = true; chime() }
    }
    f()
    const id = setInterval(f, 200)
    return () => clearInterval(id)
  }, [end])
  return (
    <div className="timer">
      <div className="clock" role="timer">{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</div>
      <progress max={sec} value={sec - left} />
      {end === null
        ? <button className="btn quiet" onClick={() => { wakeAudio(); setEnd(Date.now() + sec * 1000); onStart?.() }}>Süreyi başlat</button>
        : <p className="muted" aria-live="polite">{left === 0 ? 'Süre doldu.' : ' '}</p>}
    </div>
  )
}

export function Workout({ plan, offset, list, preview }: { plan: PlanRow; offset: number; list: Entry[]; preview: boolean }) {
  const items = useMemo(() => list.map((e) => e.item), [list])
  const cls = classOf(list)
  const steps = useMemo(() => stepsOf(items), [items])
  const [p, setP] = useState<Progress>(() => {
    const old = preview ? null : readProgress(plan.id, list)
    return old && old.step < steps.length ? old
      : { planId: plan.id, keys: keysOf(list), date: today(), step: -1, done: items.map(() => 0) }
  })
  useWakeLock()
  const save = (n: Progress) => { setP(n); if (!preview) local.set('ilerleme', n) }
  const finish = () => go(preview ? '/takvim' : `/anket/${offset}`)
  const next = (from = p) => { if (from.step + 1 >= steps.length) { save({ ...from, step: from.step }); finish() } else { save({ ...from, step: from.step + 1 }); scrollTo(0, 0) } }

  if (p.step < 0) {
    const gear = [...new Set(items.flatMap((i) => exercise(i.exerciseId).levels[i.level].equipment))]
    return (
      <div className={`intro ${cls}`}>
        {preview && <p className="note">Önizleme: hiçbir şey kaydedilmez.</p>}
        <h1>{titleOf(list)}</h1>
        <p>Yaklaşık {minutes(list)} dakika. Acele etme, istediğin zaman dur.</p>
        <h2>Yanına al</h2>
        <p>{gear.join(', ')}, su</p>
        {items.some((i) => STANDING.has(exercise(i.exerciseId).levels[i.level].name)) &&
          <p className="note">Ayakta yaptığın hareketlerde yanında biri olsun. Sandalye duvara dayalı dursun.</p>}
        <h2>Hareketler</h2>
        <ol className="moves">
          {items.map((i, k) => <li key={k}><b>{exercise(i.exerciseId).levels[i.level].name}</b><span>{i.sets} set, {amountText(i)}</span></li>)}
        </ol>
        <div className="actions"><button className="btn big" onClick={() => { wakeAudio(); next() }}>Başla</button></div>
      </div>
    )
  }

  const s = steps[p.step]
  const upcoming = steps.slice(p.step + 1).find((x) => x.kind !== 'rest')
  const nextName = !upcoming ? '' : upcoming.kind === 'timed' ? upcoming.name
    : `${exercise(upcoming.item.exerciseId).levels[upcoming.item.level].name}, set ${upcoming.set}`

  return (
    <div className={`workout ${cls} ${s.kind === 'timed' || (s.kind === 'set' && exercise(s.item.exerciseId).unit === 'saniye') ? 'timed' : ''} ${s.kind === 'timed' && s.how ? 'guided' : ''}`} key={p.step}>
      <div className="bar">
        <progress max={steps.length} value={p.step} aria-label="Antrenmanın ne kadarı bitti" />
        <button className="btn quiet" onClick={() => finish()}>Bitir</button>
      </div>

      {s.kind === 'timed' && <>
        <div className="head"><p className="kicker">{s.title}</p><h1>{s.name}</h1></div>
        <Figure scene={sceneForTimed(s.name)} seconds={7} />
        <div className="body"><Timer sec={s.sec} auto={false} />
          {s.how && <p>{s.how}</p>}
          <div className="actions"><button className="btn big" onClick={() => next()}>Devam et</button></div></div>
      </>}

      {s.kind === 'set' && (() => {
        const e = exercise(s.item.exerciseId), level = e.levels[s.item.level]
        return <>
          <div className="head"><p className="kicker">Set {s.set} / {s.item.sets}</p><h1>{level.name}</h1><p className="amount">{amountText(s.item)}</p></div>
          <Figure scene={sceneFor(e.id, s.item.level)} seconds={e.unit === 'saniye' ? 5 : e.secPerRep} />
          <div className="body">{e.unit === 'saniye' && <Timer sec={s.item.amount} auto={false} />}
          <p>{level.how}</p>
          <p className="note">{e.caution}</p>
          <div className="actions">
            <button className="btn big" onClick={() => next({ ...p, done: p.done.map((n, i) => (i === s.index ? Math.min(s.item.sets, n + 1) : n)) })}>Seti bitirdim</button>
            <button className="btn quiet" onClick={() => next()}>Tamamlayamadım</button>
          </div></div>
        </>
      })()}

      {s.kind === 'rest' && <div className={`pause ${s.rate !== undefined ? 'rating' : ''}`}>
        <p className="kicker">Mola</p>
        <h1>Otur, nefesini topla</h1>
        <Timer sec={s.sec} auto />
        {s.rate !== undefined && <>
          <h2>{exercise(items[s.rate].exerciseId).levels[items[s.rate].level].name} nasıldı?</h2>
          <div className="opts rate">{EFFORTS.map(([n, t]) => {
            const on = p.efforts?.[s.rate!] === n
            return <button key={n} aria-pressed={on} className={`opt ${on ? 'on' : ''}`}
              onClick={() => save({ ...p, efforts: items.map((_, i) => (i === s.rate ? n : p.efforts?.[i] ?? 0)) })}>{t}</button>
          })}</div>
        </>}
        <p>Sırada: <b>{nextName}</b></p>
        {s.rate === undefined && <p className="muted">Süre dolsa da acele etme. Hazır olunca devam et.</p>}
        <div className="actions"><button className="btn big" onClick={() => next()}>Hazırım</button></div>
      </div>}

    </div>
  )
}
