import { useEffect, useRef, useState } from 'react'
import { EXTRA_SCENES, HEEL, SCENES, TOE } from './scenes'
import type { FrontPose, FrontScene, P, Scene, SidePose, SideScene } from './scenes'

const C = {
  skin: '#e8b08c', skinFar: '#d0946f', hair: '#8f93a8', top: '#3d5afe', topFar: '#2c43cc',
  pants: '#2b3150', pantsFar: '#1e2239', shoe: '#ff7a59', shoeFar: '#cc573a',
  wood: '#c99355', woodDark: '#a27137', prop: '#0aa391', wall: '#dfe4f1', arrow: '#0aa391',
}
const THIGH = 62, SHIN = 72, TORSO = 78, UPPER = 46, FORE = 42, HAND = 13

const rad = (d: number) => (d * Math.PI) / 180
const at = (p: P, len: number, deg: number): P => [p[0] + len * Math.cos(rad(deg)), p[1] + len * Math.sin(rad(deg))]
const ease = (t: number) => t * t * (3 - 2 * t)

function mix<T>(a: T, b: T, t: number): T {
  if (typeof a === 'number') return (a + ((b as number) - a) * t) as T
  if (Array.isArray(a)) return a.map((x, i) => mix(x, (b as unknown[])[i], t)) as T
  return Object.fromEntries(Object.entries(a as object).map(([k, v]) => [k, mix(v, (b as Record<string, unknown>)[k], t)])) as T
}

/** Middle joint of a two-bone limb. side picks which way it bends. */
function joint(a: P, b: P, l1: number, l2: number, side: 1 | -1): P {
  const dx = b[0] - a[0], dy = b[1] - a[1]
  const d = Math.min(Math.hypot(dx, dy), l1 + l2 - 0.01) || 1
  const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d)
  const h = Math.sqrt(Math.max(0, l1 * l1 - x * x)) * side
  const ux = dx / Math.hypot(dx, dy), uy = dy / Math.hypot(dx, dy)
  return [a[0] + ux * x + uy * h, a[1] + uy * x - ux * h]
}

const solveArm = (sh: P, arm: SidePose['arm']) => {
  if ('to' in arm) {
    const d = Math.hypot(arm.to[0] - sh[0], arm.to[1] - sh[1]), k = Math.min(1, (UPPER + FORE - 0.5) / d)
    const wrist: P = [sh[0] + (arm.to[0] - sh[0]) * k, sh[1] + (arm.to[1] - sh[1]) * k]
    return { elbow: joint(sh, wrist, UPPER, FORE, -1), wrist }
  }
  const elbow = at(sh, UPPER, arm.up)
  return { elbow, wrist: at(elbow, FORE, arm.fore) }
}
const shoulderOf = (p: SidePose) => at(p.hip, TORSO, p.lean - 90)
/** Arms may mix angles and hand targets between poses, so bring both to a hand position first. */
const blend = (a: SidePose, b: SidePose, t: number): SidePose => {
  if ('to' in a.arm === 'to' in b.arm) return mix(a, b, t)
  const asTarget = (p: SidePose): SidePose => ({ ...p, arm: { to: solveArm(shoulderOf(p), p.arm).wrist, hand: p.arm.hand } })
  return mix(asTarget(a), asTarget(b), t)
}

const Limb = ({ pts, w, c }: { pts: P[]; w: number; c: string }) =>
  <polyline points={pts.map((p) => p.map((n) => n.toFixed(1)).join()).join(' ')} fill="none" stroke={c} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" />

function Foot({ ankle, foot, c }: { ankle: P; foot: number; c: string }) {
  return (
    <g transform={`translate(${ankle[0].toFixed(1)} ${ankle[1].toFixed(1)}) rotate(${foot.toFixed(1)})`}>
      <path d={`M${HEEL[0] - 4} ${HEEL[1] + 5} v-10 q3 -8 11 -8 q6 0 10 5 l${TOE[0] - 12} 5 q5 3 4 8 z`} fill={c} />
    </g>
  )
}

function Chair() {
  return (
    <g>
      <path d="M92 226 L82 134" stroke={C.woodDark} strokeWidth="8" strokeLinecap="round" />
      <path d="M94 230 L88 296 M154 230 L160 296" stroke={C.woodDark} strokeWidth="7" strokeLinecap="round" />
      <rect x="84" y="224" width="80" height="9" rx="4" fill={C.wood} />
    </g>
  )
}
/** Chair pushed against the wall; she holds the top of its back. */
function Support() {
  return (
    <g>
      <path d="M182 226 L174 142 M186 230 L182 296 M244 230 L250 296" stroke={C.woodDark} strokeWidth="7" strokeLinecap="round" />
      <path d="M178 180 L174 142" stroke={C.wood} strokeWidth="9" strokeLinecap="round" />
      <rect x="180" y="224" width="74" height="9" rx="4" fill={C.wood} />
    </g>
  )
}

function Side({ s, p }: { s: SideScene; p: SidePose }) {
  const has = (x: SideScene['props'][number]) => s.props.includes(x)
  const sh = shoulderOf(p)
  const neck = at(sh, 12, p.lean - 90), head = at(sh, 32, p.lean - 86)
  const { elbow, wrist } = solveArm(sh, p.arm)
  const hand = at(wrist, HAND, p.arm.hand)
  const knee = (a: P) => joint(p.hip, a, THIGH, SHIN, 1)
  const kn = knee(p.near.ankle), kf = knee(p.far.ankle)
  return (
    <g>
      {has('wall') && <rect x={has('support') ? 256 : 211} y="0" width="40" height="299" fill={C.wall} />}
      {has('chair') && <Chair />}
      {has('cushion') && <rect x="88" y="209" width="74" height="16" rx="7" fill={C.prop} />}
      {has('support') && <Support />}
      {has('band') && <><path d={`M${hand[0]} ${hand[1]} L282 176`} stroke={C.prop} strokeWidth="5" /><rect x="278" y="150" width="8" height="52" rx="3" fill={C.woodDark} /></>}

      <Limb pts={[p.hip, kf]} w={23} c={C.pantsFar} /><Limb pts={[kf, p.far.ankle]} w={16} c={C.pantsFar} />
      <Foot {...p.far} c={C.shoeFar} />

      <circle cx={at(head, 19, p.lean + 198)[0]} cy={at(head, 19, p.lean + 198)[1]} r="9" fill={C.hair} />
      <Limb pts={[sh, neck, head]} w={13} c={C.skinFar} />
      <circle cx={head[0]} cy={head[1]} r="18" fill={C.skin} />
      <g transform={`translate(${head[0]} ${head[1]}) rotate(${p.lean})`}>
        <path d="M-18 4 A18 18 0 0 1 12 -14 Q2 -8 -4 -3 Q-7 6 -10 13 A18 18 0 0 1 -18 4 Z" fill={C.hair} />
        <circle cx="9" cy="-1" r="1.9" fill="#2b2b33" />
        <path d="M17 1 q5 4 0 6" fill={C.skin} stroke={C.skinFar} strokeWidth="1" />
        <path d="M8 9 q3 2 6 0" stroke="#8c4a35" strokeWidth="1.8" fill="none" strokeLinecap="round" />
      </g>

      <Limb pts={[p.hip, sh]} w={32} c={C.top} />
      <path transform={`translate(${p.hip}) rotate(${p.lean})`} fill={C.top}
        d={`M0 -86 Q15 -84 18 -62 Q${26 - 9 * p.belly} -40 ${27 - 13 * p.belly} -20 Q${25 - 10 * p.belly} 4 8 12 L-8 12 Z`} />

      <Limb pts={[p.hip, kn]} w={25} c={C.pants} /><Limb pts={[kn, p.near.ankle]} w={17} c={C.pants} />
      <Foot {...p.near} c={C.shoe} />
      {has('cuff') && <Limb pts={[at(p.near.ankle, 10, Math.atan2(kn[1] - p.near.ankle[1], kn[0] - p.near.ankle[0]) * 180 / Math.PI), at(p.near.ankle, 17, Math.atan2(kn[1] - p.near.ankle[1], kn[0] - p.near.ankle[0]) * 180 / Math.PI)]} w={25} c={C.prop} />}

      <Limb pts={[sh, elbow]} w={16} c={C.topFar} />
      <Limb pts={[elbow, wrist]} w={11} c={C.skin} />
      <Limb pts={[wrist, hand]} w={11} c={C.skin} />
      {has('dumbbell') && <g><circle cx={hand[0]} cy={hand[1]} r="12" fill={C.prop} /><circle cx={hand[0]} cy={hand[1]} r="4.5" fill="#fff" /></g>}
    </g>
  )
}

function Front({ s, p }: { s: FrontScene; p: FrontPose }) {
  const has = (x: FrontScene['props'][number]) => s.props.includes(x)
  const [sx, sy] = p.sh, [hx, hy] = p.hip
  const ls: P = [sx - 25, sy + 4], rs: P = [sx + 25, sy + 4]
  const head: P = [sx, sy - 34]
  const fist = s.props.includes('chairFront') && !has('towel') ? 8 - 2.5 * p.squeeze : 7.5
  const seated = has('chairFront') || has('chairBack')
  const shoe = (a: P) => <ellipse cx={a[0]} cy={a[1] + 8} rx="11" ry="7.5" fill={C.shoe} />
  return (
    <g>
      {seated && <g>
        <path d="M112 232 L108 296 M188 232 L192 296" stroke={C.woodDark} strokeWidth="7" strokeLinecap="round" />
        {has('chairFront') && <path d="M114 226 V138 M186 226 V138 M114 142 H186" stroke={C.woodDark} strokeWidth="7" strokeLinecap="round" />}
        <rect x="104" y="224" width="92" height="9" rx="4" fill={C.wood} />
      </g>}
      {has('supportSide') && <g>
        <path d="M204 156 V296 M262 156 V296" stroke={C.woodDark} strokeWidth="7" strokeLinecap="round" />
        <rect x="200" y="152" width="66" height="12" rx="5" fill={C.wood} /><rect x="204" y="180" width="58" height="8" fill={C.wood} />
        <rect x="200" y="224" width="66" height="10" rx="4" fill={C.wood} />
      </g>}
      {!s.back && <>
        <Limb pts={[[hx - 12, hy], p.lk]} w={24} c={C.pants} /><Limb pts={[p.lk, p.la]} w={17} c={C.pants} />
        <Limb pts={[[hx + 12, hy], p.rk]} w={24} c={C.pants} /><Limb pts={[p.rk, p.ra]} w={17} c={C.pants} />
        {shoe(p.la)}{shoe(p.ra)}
        {has('loop') && <Limb pts={[[p.lk[0] - 9, p.lk[1] - 5], [p.rk[0] + 9, p.rk[1] - 5]]} w={9} c={C.prop} />}
      </>}
      {s.back && <rect x={hx - 28} y={hy - 14} width="56" height="26" rx="12" fill={C.pants} />}
      <Limb pts={[p.sh, [sx, sy - 20]]} w={14} c={C.skinFar} />
      <path d={`M${ls[0] - 2} ${ls[1] - 5} Q${sx} ${sy - 13} ${rs[0] + 2} ${rs[1] - 5} L${hx + 24} ${hy + 4} Q${hx} ${hy + 12} ${hx - 24} ${hy + 4} Z`} fill={C.top} stroke={C.top} strokeWidth="8" strokeLinejoin="round" />
      {s.back
        ? <g><circle cx={head[0]} cy={head[1]} r="19" fill={C.hair} /><circle cx={head[0]} cy={head[1] + 2} r="9" fill="#75778a" /></g>
        : <g>
            <circle cx={head[0]} cy={head[1] - 18} r="9" fill={C.hair} /><circle cx={head[0]} cy={head[1]} r="19.5" fill={C.hair} />
            <ellipse cx={head[0]} cy={head[1] + 3} rx="15" ry="16" fill={C.skin} />
            <path d={`M${head[0] - 15} ${head[1]} Q${head[0] - 4} ${head[1] - 14} ${head[0]} ${head[1] - 14} Q${head[0] + 4} ${head[1] - 14} ${head[0] + 15} ${head[1]} L${head[0] + 14} ${head[1] - 12} L${head[0] - 14} ${head[1] - 12} Z`} fill={C.hair} />
            <circle cx={head[0] - 6} cy={head[1] + 3} r="1.9" fill="#2b2b33" /><circle cx={head[0] + 6} cy={head[1] + 3} r="1.9" fill="#2b2b33" />
            <path d={`M${head[0] - 5} ${head[1] + 11} q5 4 10 0`} stroke="#8c4a35" strokeWidth="1.8" fill="none" strokeLinecap="round" />
          </g>}
      {s.back && [-1, 1].map((k) => (
        <g key={k} transform={`translate(${sx + k * (21 - 8 * p.squeeze)} ${sy + 30}) scale(${k} 1)`}>
          <path d="M-7 -14 Q8 -16 9 -8 Q5 8 -2 17 Q-8 4 -7 -14 Z" fill="#7fb0ff" opacity={0.55 + 0.45 * p.squeeze} />
          <path d="M26 0 H15 M20 -5 L14 0 L20 5" stroke="#fff" strokeWidth="3.5" fill="none" strokeLinecap="round" strokeLinejoin="round" opacity={p.squeeze} />
        </g>))}
      {has('towel') && <rect x={p.lh[0] - 14} y={p.lh[1] - 11 + 3.5 * p.squeeze} width={p.rh[0] - p.lh[0] + 28} height={22 - 7 * p.squeeze} rx={11 - 3.5 * p.squeeze} fill={C.prop} />}
      <Limb pts={[ls, p.le]} w={16} c={C.topFar} /><Limb pts={[p.le, p.lh]} w={11} c={C.skin} />
      <Limb pts={[rs, p.re]} w={16} c={C.topFar} /><Limb pts={[p.re, p.rh]} w={11} c={C.skin} />
      {[p.lh, p.rh].map((h, i) => <g key={i}>
        {has('chairFront') && !has('towel') && s.poses.some((q) => q.squeeze) &&
          [-7, -2.4, 2.4, 7].map((x) => <path key={x} d={`M${h[0] + x} ${h[1]} l${x * 0.5} ${15 - 11 * p.squeeze}`} stroke={C.skin} strokeWidth="4.4" strokeLinecap="round" />)}
        <circle cx={h[0]} cy={h[1]} r={fist + 1.5} fill={C.skin} />
      </g>)}
    </g>
  )
}

export function poseAt(s: Scene, t: number): SidePose | FrontPose {
  const total = s.times.reduce((a, b) => a + b, 0)
  let x = (t % 1) * total, i = 0
  while (i < s.times.length - 1 && x > s.times[i]) x -= s.times[i++]
  const k = ease(Math.min(1, x / s.times[i])), n = s.poses.length
  const a = s.poses[i % n], b = s.poses[(i + 1) % n]
  return s.view === 'side' ? blend(a as SidePose, b as SidePose, k) : mix(a as FrontPose, b as FrontPose, k)
}

export function Still({ scene, t }: { scene: Scene; t: number }) {
  const [x, y, w, h] = scene.box ?? [0, 0, 300, 310]
  const p = poseAt(scene, t)
  const a = scene.arrow
  const ang = a ? Math.atan2(a.to[1] - a.from[1], a.to[0] - a.from[0]) * 180 / Math.PI : 0
  return (
    <svg viewBox={`${x} ${y} ${w} ${h}`} role="img" aria-label="Hareketin gösterimi">
      <rect x="-300" y="298" width="900" height="60" fill="#e6eaf6" />
      <path d="M-300 298.5 H600" stroke="#cdd4e8" strokeWidth="1.5" />
      {scene.view === 'side' ? <Side s={scene} p={p as SidePose} /> : <Front s={scene} p={p as FrontPose} />}
      {a && <g stroke={C.arrow} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" fill="none">
        <path d={`M${a.from} L${a.to}`} />
        <path d="M-9 -7 L0 0 L-9 7" transform={`translate(${a.to}) rotate(${ang})`} />
      </g>}
    </svg>
  )
}

export function Figure({ scene, seconds }: { scene: Scene; seconds: number }) {
  const [t, setT] = useState(0)
  const [on, setOn] = useState(true)
  const pos = useRef(0)
  useEffect(() => { pos.current = 0; setT(0) }, [scene])
  useEffect(() => {
    if (!on) return
    let id = 0, last = performance.now()
    const tick = (now: number) => {
      pos.current += Math.min(100, now - last) / 1000 / seconds
      last = now
      setT(pos.current % 1)
      id = requestAnimationFrame(tick)
    }
    id = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(id)
  }, [on, seconds, scene])
  return (
    <div className="figure">
      <Still scene={scene} t={t} />
      <button type="button" className="figure-toggle" onClick={() => setOn(!on)}>{on ? 'Durdur' : 'Oynat'}</button>
    </div>
  )
}

export const sceneFor = (exerciseId: string, level: number): Scene => SCENES[exerciseId][level]
export const sceneForTimed = (name: string): Scene => EXTRA_SCENES[name]
