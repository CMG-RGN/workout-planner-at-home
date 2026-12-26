import { createClient } from '@supabase/supabase-js'
import { useCallback, useEffect, useRef, useState } from 'react'
import { SUPABASE_KEY, SUPABASE_URL } from './config'
import { dueNext, firstDoc, iso, readLog, readPlan, repaired } from './plan/week'
import type { LogDoc, LogRow, PlanDoc, PlanRow } from './plan/week'

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY)

export type Role = 'anne' | 'admin'
interface Snapshot { userId: string; role: Role; plans: PlanRow[]; logs: LogRow[] }

// All sites under one github.io account share localStorage, hence the prefix.
const key = (k: string) => `antrenman:${k}`
export const local = {
  get<T>(k: string): T | null {
    try { return JSON.parse(localStorage.getItem(key(k)) ?? 'null') } catch { return null }
  },
  set(k: string, v: unknown) { try { localStorage.setItem(key(k), JSON.stringify(v)) } catch { /* storage full or blocked */ } },
  del(k: string) { try { localStorage.removeItem(key(k)) } catch { /* same */ } },
}

export const today = () => iso(new Date())

const getPending = () => local.get<LogRow[]>('bekleyen') ?? []
const same = (a: LogRow, b: LogRow) => a.plan_id === b.plan_id && a.day === b.day
/** Logs that are not on the server yet win over the server copy. */
const overlay = (s: Snapshot): Snapshot => {
  const p = getPending()
  return { ...s, logs: [...s.logs.filter((l) => !p.some((x) => same(x, l))), ...p] }
}

async function flush() {
  for (const row of getPending()) {
    const { error } = await supabase.from('session_logs').upsert(row, { onConflict: 'plan_id,day' })
    if (error) throw error
    // Drop only this exact version: a newer one may have been queued meanwhile.
    local.set('bekleyen', getPending().filter((x) => JSON.stringify(x) !== JSON.stringify(row)))
  }
}

async function fetchAll(userId: string): Promise<Snapshot> {
  const [me, plans, logs] = await Promise.all([
    supabase.from('profiles').select('role').eq('user_id', userId).maybeSingle(),
    supabase.from('plans').select('id,user_id,week,plan').order('week'),
    supabase.from('session_logs').select('plan_id,day,log'),
  ])
  const error = me.error ?? plans.error ?? logs.error
  if (error) throw error
  if (!me.data) throw new Error('Bu hesap için rol tanımlı değil (profiles tablosu).')
  return { userId, role: me.data.role, plans: (plans.data as PlanRow[]).map(readPlan), logs: (logs.data as LogRow[]).map(readLog) }
}

const writePlan = async (row: PlanRow) => {
  const { data, error } = await supabase.from('plans').update({ plan: row.plan }).eq('id', row.id).select('id')
  return !error && data.length > 0
}
const withPlan = (s: Snapshot, row: PlanRow): Snapshot => ({ ...s, plans: s.plans.map((p) => (p.id === row.id ? row : p)) })

/** Creates the first or the next plan when it is due. Returns true if anything was added. */
async function createDue(s: Snapshot): Promise<boolean> {
  const doc = s.plans.length === 0 ? (s.role === 'anne' ? firstDoc(today()) : null) : dueNext(s.plans, s.logs, today())
  if (!doc) return false
  const { error } = await supabase.from('plans')
    .insert({ user_id: s.plans[0]?.user_id ?? s.userId, week: doc.week, plan: doc })
  // 23505: the other phone created the same week first, which is fine.
  if (error && error.code !== '23505') throw error
  return true
}

/** A refused write needs a different message than a lost connection. */
const isNetwork = (e: unknown) => !(e as { code?: string }).code

export type Status = 'loading' | 'signedOut' | 'ready' | 'failed'

export function useStore() {
  const [status, setStatus] = useState<Status>('loading')
  const [data, setData] = useState<Snapshot | null>(null)
  const [offline, setOffline] = useState<false | 'net' | 'db'>(false)
  const [message, setMessage] = useState('')
  const running = useRef<Promise<void> | null>(null)

  const load = useCallback(async () => {
    const { data: { session }, error: authError } = await supabase.auth.getSession()
    const cache = local.get<Snapshot>('veri')
    const useCache = (why: 'net' | 'db') => {
      if (!cache) return false
      setData(overlay(cache)); setOffline(why); setStatus('ready')
      return true
    }
    if (!session) {
      // An expired login that could not be renewed without internet is not a sign-out.
      if ((authError || !navigator.onLine) && useCache('net')) return
      setData(null); setStatus('signedOut')
      return
    }
    try {
      await flush()
      let s = await fetchAll(session.user.id)
      if (await createDue(s)) s = await fetchAll(session.user.id)
      const fixed = repaired(s.plans, s.logs, today())
      if (fixed) { await writePlan(fixed); s = withPlan(s, fixed) }
      local.set('veri', s)
      setData(overlay(s)); setOffline(false); setStatus('ready')
    } catch (e) {
      console.error(e)
      if (cache?.userId === session.user.id && useCache(isNetwork(e) ? 'net' : 'db')) return
      setMessage(e instanceof Error ? e.message : String((e as { message?: string }).message ?? e))
      setStatus('failed')
    }
  }, [])

  const refresh = useCallback(() => {
    running.current ??= load().finally(() => { running.current = null })
    return running.current
  }, [load])

  useEffect(() => {
    void refresh()
    const onShow = () => { if (document.visibilityState === 'visible') void refresh() }
    document.addEventListener('visibilitychange', onShow)
    window.addEventListener('online', onShow)
    return () => { document.removeEventListener('visibilitychange', onShow); window.removeEventListener('online', onShow) }
  }, [refresh])

  const signIn = async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) return error.message === 'Invalid login credentials' ? 'E-posta veya şifre yanlış.' : 'Giriş yapılamadı. İnternetini kontrol edip tekrar dene.'
    setStatus('loading')
    await refresh()
    return ''
  }

  const signOut = async () => {
    await supabase.auth.signOut({ scope: 'local' })
    for (const k of ['veri', 'bekleyen', 'ilerleme']) local.del(k)
    setData(null); setStatus('signedOut')
  }

  /** Kept on the phone first, so nothing is lost without internet. */
  const saveLog = async (plan: PlanRow, log: LogDoc) => {
    const row: LogRow = { plan_id: plan.id, day: `d${log.offset}`, log }
    local.set('bekleyen', [...getPending().filter((x) => !same(x, row)), row])
    setData((d) => d && overlay(d))
    // A refresh already under way may have started before this log was queued.
    if (running.current) await running.current
    await refresh()
  }

  /** Shown at once, taken back if it can't be saved. */
  const savePlan = async (row: PlanRow, plan: PlanDoc) => {
    const next = { ...row, plan }
    setData((d) => d && withPlan(d, next))
    if (running.current) await running.current
    const ok = await writePlan(next).catch(() => false)
    setData((d) => d && withPlan(d, ok ? next : row))
    if (ok) { const c = local.get<Snapshot>('veri'); if (c) local.set('veri', withPlan(c, next)) }
    return ok
  }

  return { status, data, offline, message, refresh, signIn, signOut, saveLog, savePlan }
}
export type Store = ReturnType<typeof useStore>
