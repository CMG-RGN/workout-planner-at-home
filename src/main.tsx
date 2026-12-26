import '@fontsource-variable/onest/wght.css'
import { useMemo, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Calendar } from './pages/Calendar'
import { Summary } from './pages/Summary'
import { Survey } from './pages/Survey'
import { Workout } from './pages/Workout'
import { activePlan, doneLog, entriesOn, logsOf } from './plan/week'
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
function Session({ store, plan, offset, survey }: { store: Store; plan: PlanRow; offset: number; survey: boolean }) {
  const preview = store.data!.role === 'admin'
  const [list] = useState(() => entriesOn(plan.plan, offset, logsOf(plan, store.data!.logs)))
  const [fixed] = useState(plan)
  return survey
    ? <Survey store={store} plan={fixed} offset={offset} list={list} />
    : <Workout plan={fixed} offset={offset} list={list} preview={preview} />
}

const Home = () => <section className="panel"><div><h1>Bu antrenman şu an açık değil</h1><button className="btn" onClick={() => go('/takvim')}>Takvime dön</button></div></section>

function App() {
  const store = useStore()
  const [page, arg] = useRoute()
  const active = useMemo(() => (store.data ? activePlan(store.data.plans, today()) : undefined), [store.data])
  const inSession = (page === 'antrenman' || page === 'anket') && /^[0-6]$/.test(arg ?? '')
  const offset = Number(arg)
  // Stays set while a session is open, even if saving changes what is allowed next.
  const [held, setHeld] = useState<{ plan: PlanRow; offset: number } | null>(null)

  if (store.status === 'loading') return <main><p className="muted center">Yükleniyor</p></main>
  if (store.status === 'signedOut') return <main><Login store={store} /></main>
  if (store.status === 'failed' || !store.data) return (
    <main><section className="panel"><div><h1>Bağlanılamadı</h1><p>İnternetini kontrol edip tekrar dene.</p><p className="muted">{store.message}</p>
      <button className="btn big" onClick={() => void store.refresh()}>Tekrar dene</button>
      <button className="btn quiet" onClick={() => void store.signOut()}>Çıkış yap</button></div></section></main>)

  const admin = store.data.role === 'admin'
  if (!inSession && held) setHeld(null)
  if (inSession && held?.offset !== offset) {
    const plan = active, logs = logsOf(active, store.data.logs)
    const allowed = plan && entriesOn(plan.plan, offset, logs).length > 0 && (admin || (!doneLog(logs, offset) && !logs.some((l) => l.date === today())))
    if (allowed) setHeld({ plan, offset })
  }

  let body
  if (inSession) body = held && held.offset === offset ? <Session key={page + arg} store={store} {...held} survey={page === 'anket'} /> : <Home />
  else if (page === 'ozet') body = <Summary store={store} />
  else body = <Calendar store={store} plan={active} />

  const at = page === 'ozet' ? 'ozet' : 'takvim'
  const tab = (to: string, t: string) => <a href={`#/${to}`} aria-current={at === to ? 'page' : undefined}>{t}</a>
  return (
    <>
      {store.offline && <p className="offline">{store.offline === 'net' ? 'İnternet yok. Kayıtların telefonda duruyor.' : 'Kayıtlar gönderilemedi, telefonda duruyor. Veritabanının güncellenmesi gerekiyor.'}</p>}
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
