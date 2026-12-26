import '@fontsource-variable/onest/wght.css'
import { useMemo, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Calendar } from './pages/Calendar'
import { Summary } from './pages/Summary'
import { Survey, isDay } from './pages/Survey'
import { Workout } from './pages/Workout'
import type { Day } from './plan/exercises'
import { itemsFor, logsOf, view } from './plan/week'
import type { PlanRow } from './plan/week'
import { today, useStore } from './store'
import type { Store } from './store'
import './style.css'
import { go, useRoute } from './ui'

const Logo = () => <svg className="logo" viewBox="0 0 512 512" aria-hidden="true"><rect width="512" height="512" rx="140" fill="var(--ust)" /><path d="M172 176 L184 300 M184 300 H318 M188 304 L180 400 M314 304 L322 400" fill="none" stroke="#fff" strokeWidth="34" strokeLinecap="round" /><path d="M232 214 V278 H318 V392" fill="none" stroke="#8ff0dc" strokeWidth="42" strokeLinecap="round" strokeLinejoin="round" /><circle cx="236" cy="140" r="36" fill="#8ff0dc" /></svg>

function Login({ store }: { store: Store }) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  return (
    <form className="login" onSubmit={async (e) => {
      e.preventDefault()
      const f = new FormData(e.currentTarget)
      setBusy(true)
      setError(await store.signIn(String(f.get('email')).trim(), String(f.get('password'))))
      setBusy(false)
    }}>
      <Logo /><h1>Evde Antrenman Planı</h1>
      <p>Bir kez giriş yapman yeterli.</p>
      <label className="field">E-posta<input name="email" type="email" autoComplete="username" required /></label>
      <label className="field">Şifre<input name="password" type="password" autoComplete="current-password" required /></label>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn big" disabled={busy}>{busy ? 'Giriş yapılıyor' : 'Giriş yap'}</button>
    </form>
  )
}

/** Freezes the exercise list while the workout or survey is open, so saving can't reshuffle it. */
function Session({ store, plan, day, survey }: { store: Store; plan: PlanRow; day: Day; survey: boolean }) {
  const preview = store.data!.role === 'admin'
  const [items] = useState(() => itemsFor(plan.plan, day, logsOf(plan, store.data!.logs)))
  const [fixed] = useState(plan)
  return survey
    ? <Survey store={store} plan={fixed} day={day} items={items} />
    : <Workout plan={fixed} day={day} items={items} preview={preview} />
}

const Home = () => <section className="panel"><div><h1>Bu antrenman şu an açık değil</h1><button className="btn" onClick={() => go('/takvim')}>Takvime dön</button></div></section>

function App() {
  const store = useStore()
  const [page, arg] = useRoute()
  const v = useMemo(() => (store.data ? view(store.data.plans, today()) : null), [store.data])
  const inSession = (page === 'antrenman' || page === 'anket') && isDay(arg)
  // Stays set while a session is open, even if saving changes what is allowed next.
  const [held, setHeld] = useState<{ plan: PlanRow; day: Day } | null>(null)

  if (store.status === 'loading') return <main><p className="muted center">Yükleniyor</p></main>
  if (store.status === 'signedOut') return <main><Login store={store} /></main>
  if (store.status === 'failed' || !store.data || !v) return (
    <main><section className="panel"><div><h1>Bağlanılamadı</h1><p>İnternetini kontrol edip tekrar dene.</p><p className="muted">{store.message}</p>
      <button className="btn big" onClick={() => void store.refresh()}>Tekrar dene</button>
      <button className="btn quiet" onClick={() => void store.signOut()}>Çıkış yap</button></div></section></main>)

  const admin = store.data.role === 'admin'
  if (!inSession && held) setHeld(null)
  if (inSession && held?.day !== arg) {
    const plan = v.active ?? (admin ? v.upcoming : undefined)
    const logs = logsOf(v.active, store.data.logs)
    const allowed = plan && (admin || !logs.some((l) => (l.day === arg && l.done) || l.date === today()))
    if (allowed) setHeld({ plan, day: arg })
  }

  let body
  if (inSession) body = held && held.day === arg ? <Session key={page + arg} store={store} {...held} survey={page === 'anket'} /> : <Home />
  else if (page === 'ozet') body = <Summary store={store} />
  else body = <Calendar store={store} v={v} />

  const at = page === 'ozet' ? 'ozet' : 'takvim'
  const tab = (to: string, t: string) => <a href={`#/${to}`} aria-current={at === to ? 'page' : undefined}>{t}</a>
  return (
    <>
      {store.offline && <p className="offline">İnternet yok. Kayıtların telefonda duruyor.</p>}
      {!inSession && <div className="appbar"><span className="brand"><Logo />Evde Antrenman Planı</span>
        <nav>{tab('takvim', 'Takvim')}{tab('ozet', 'Özet')}</nav></div>}
      <main className={inSession ? 'narrow' : ''}>{body}
        {!inSession && <button className="link out" onClick={() => { if (confirm('Çıkış yapmak istiyor musun?')) void store.signOut() }}>Çıkış yap</button>}
      </main>
    </>
  )
}

createRoot(document.getElementById('root')!).render(<App />)
if (import.meta.env.PROD && 'serviceWorker' in navigator) void navigator.serviceWorker.register('./sw.js')
