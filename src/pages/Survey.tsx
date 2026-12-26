import { useState } from 'react'
import { DAY_NAMES } from '../plan/exercises'
import type { Day, Joint } from '../plan/exercises'
import { DAYS } from '../plan/generator'
import type { Pain, PlanItem } from '../plan/generator'
import type { LogDoc, PlanRow } from '../plan/week'
import { local, today } from '../store'
import type { Store } from '../store'
import { EFFORTS, JOINTS, go } from '../ui'
import { readProgress } from './Workout'

const LEVELS: [number, string][] = [[2, 'Hafif'], [5, 'Orta'], [8, 'Şiddetli']]
const REASONS = ['Yoruldum', 'Ağrım oldu', 'Hareketi anlamadım', 'Vaktim olmadı', 'Başka bir şey']

export function Survey({ store, plan, day, items }: { store: Store; plan: PlanRow; day: Day; items: PlanItem[] }) {
  // Read once: saving clears it.
  const [progress] = useState(() => readProgress(plan.id, day))
  const sets = items.map((i, k) => ({ exerciseId: i.exerciseId, setsDone: progress?.done[k] ?? 0, amountDone: i.amount }))
  const complete = items.every((i, k) => sets[k].setsDone >= i.sets)
  const [step, setStep] = useState(0)
  const [effort, setEffort] = useState(0)
  const [longer, setLonger] = useState<boolean | null>(null)
  const [pains, setPains] = useState<Pain[]>([])
  const [problem, setProblem] = useState('')
  const [note, setNote] = useState('')
  const [end, setEnd] = useState(false)

  const send = async () => {
    const log: LogDoc = {
      day, date: today(), done: sets.some((s) => s.setsDone > 0), effort, pains,
      needsLongerRest: longer === true, exercises: sets,
      ...(problem && { problem }), ...(note.trim() && { note: note.trim() }),
    }
    setEnd(true)
    local.del('ilerleme')
    await store.saveLog(plan, day, log)
  }

  if (end) {
    const hurt = pains.some((p) => p.sharp || p.level >= 4 || p.joint === 'omuz')
    return (
      <section className="panel"><div>
        <h1>Eline sağlık!</h1>
        <p>{store.offline ? 'Cevapların telefonda duruyor, internet gelince gönderilecek.' : 'Cevapların kaydedildi. Gelecek haftanın planı buna göre hazırlanacak.'}</p>
        {hurt && <p className="note">Ağrıyan yeri zorlayan hareketlere ara verildi. Ağrısız bir haftadan sonra geri gelecekler.</p>}
        <button className="btn big" onClick={() => go('/takvim')}>Takvime dön</button>
      </div></section>
    )
  }
  if (!progress) return <section className="panel"><div><h1>Önce antrenman</h1><p>Sorular antrenmandan sonra açılıyor.</p><button className="btn" onClick={() => go('/takvim')}>Takvime dön</button></div></section>

  const setPain = (j: Joint, over: Partial<Pain>) => setPains(pains.map((p) => (p.joint === j ? { ...p, ...over } : p)))
  const pick = (on: boolean) => `opt ${on ? 'on' : ''}`
  const total = 3

  return (
    <div className={`survey d-${day}`}>
      <p className="kicker">{DAY_NAMES[day]}, soru {step + 1} / {total}</p>

      {step === 0 && <>
        <h1>Antrenman nasıldı?</h1>
        <div className="opts">{EFFORTS.map(([n, t]) => <button key={n} aria-pressed={effort === n} className={pick(effort === n)} onClick={() => setEffort(n)}>{t}</button>)}</div>
        <h2>Molalar yetti mi?</h2>
        <div className="opts two">
          <button aria-pressed={longer === false} className={pick(longer === false)} onClick={() => setLonger(false)}>Yetti</button>
          <button aria-pressed={longer === true} className={pick(longer === true)} onClick={() => setLonger(true)}>Daha uzun olsun</button>
        </div>
        <Nav next={() => setStep(1)} ready={effort > 0 && longer !== null} />
      </>}

      {step === 1 && <>
        <h1>Bir yerin ağrıdı mı?</h1>
        <p>Ağrıyan yerlere dokun. Ağrı yoksa devam et.</p>
        <div className="opts two">
          {(Object.keys(JOINTS) as Joint[]).map((j) => {
            const on = pains.some((p) => p.joint === j)
            return <button key={j} aria-pressed={on} className={pick(on)} onClick={() => setPains(on ? pains.filter((p) => p.joint !== j) : [...pains, { joint: j, level: 0, sharp: false }])}>{JOINTS[j]}</button>
          })}
        </div>
        {pains.map((p) => (
          <fieldset key={p.joint}>
            <legend>{JOINTS[p.joint]} ne kadar ağrıdı?</legend>
            <div className="opts three">{LEVELS.map(([n, t]) => <button key={n} aria-pressed={p.level === n} className={pick(p.level === n)} onClick={() => setPain(p.joint, { level: n })}>{t}</button>)}</div>
            <label className="check"><input type="checkbox" checked={p.sharp} onChange={(e) => setPain(p.joint, { sharp: e.target.checked })} /> Bıçak saplanır gibi, keskin bir ağrıydı</label>
          </fieldset>))}
        <Nav back={() => setStep(0)} next={() => setStep(2)} ready={pains.every((p) => p.level > 0)} label={pains.length ? 'Devam et' : 'Ağrım yok'} />
      </>}

      {step === 2 && <>
        {complete ? <h1>Hepsini tamamladın!</h1> : <>
          <h1>Neden yarım kaldı?</h1>
          <div className="opts">{REASONS.map((r) => <button key={r} aria-pressed={problem === r} className={pick(problem === r)} onClick={() => setProblem(problem === r ? '' : r)}>{r}</button>)}</div>
        </>}
        <label className="field">Eklemek istediğin bir şey var mı?
          <textarea rows={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Boş bırakabilirsin" />
        </label>
        <Nav back={() => setStep(1)} next={() => void send()} ready label="Kaydet" />
      </>}
    </div>
  )
}

const Nav = ({ back, next, ready, label = 'Devam et' }: { back?: () => void; next: () => void; ready: boolean; label?: string }) => (
  <div className="actions">
    <button className="btn big" disabled={!ready} onClick={() => { next(); scrollTo(0, 0) }}>{label}</button>
    {back && <button className="btn quiet" onClick={back}>Geri</button>}
  </div>
)

export const isDay = (s?: string): s is Day => DAYS.includes(s as Day)
