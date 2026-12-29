// Movement data for the 2D figure. Units are arbitrary; the floor is at y = 298.
// Side view faces right. Angles are in degrees: 0 = forward, 90 = down, -90 = up.
export type P = [number, number]

export interface Leg { ankle: P; foot: number }
export interface SidePose {
  hip: P
  /** Lean from vertical; positive = forward. */
  lean: number
  /** Either joint angles, or a hand target solved with the elbow pointing back. */
  arm: { up: number; fore: number; hand: number } | { to: P; hand: number }
  near: Leg
  far: Leg
  /** 0 = relaxed belly, 1 = drawn in. */
  belly: number
}
export interface FrontPose {
  sh: P; hip: P
  /** l / r are screen left and right. */
  le: P; lh: P; re: P; rh: P
  lk: P; la: P; rk: P; ra: P
  /** 0..1: shoulder blades together, or towel squeezed. */
  squeeze: number
}
export type Prop =
  | 'chair' | 'cushion' | 'support' | 'wall' | 'dumbbell' | 'cuff' | 'band' | 'towel' | 'loop' | 'supportSide' | 'chairFront' | 'chairBack'

interface Base { props: Prop[]; box?: [number, number, number, number]; arrow?: { from: P; to: P }; /** Relative time of each move between poses. */ times: number[] }
export interface SideScene extends Base { view: 'side'; poses: SidePose[] }
export interface FrontScene extends Base { view: 'front'; back?: boolean; poses: FrontPose[] }
export type Scene = SideScene | FrontScene

const rad = (d: number) => (d * Math.PI) / 180
const FLOOR = 298
/** Ankle position that keeps the toes (heel raise) or the heel (toe raise) planted. */
const rot = (x: number, y: number, a: number): P => [x * Math.cos(rad(a)) - y * Math.sin(rad(a)), x * Math.sin(rad(a)) + y * Math.cos(rad(a))]
export const TOE: P = [24, 9], HEEL: P = [-7, 9]
const planted = (ankle: P, pivot: P, foot: number): Leg => {
  const [px, py] = rot(...pivot, foot)
  return { ankle: [ankle[0] + pivot[0] - px, ankle[1] + pivot[1] - py], foot }
}

const A: P = [180, FLOOR - 15]
const flat = (ankle: P): Leg => ({ ankle, foot: 0 })
const LAP = { to: [158, 197] as P, hand: 10 }
const sit = (o: Partial<SidePose> = {}): SidePose =>
  ({ hip: [118, 211], lean: 2, arm: LAP, near: flat(A), far: flat([A[0] + 8, A[1]]), belly: 0, ...o })

const HOLD = { to: [164, 138] as P, hand: 25 }
const stand = (o: Partial<SidePose> = {}): SidePose =>
  ({ hip: [122, 150], lean: 1, arm: HOLD, near: flat([120, 283]), far: flat([127, 283]), belly: 0, ...o })

const fsit = (o: Partial<FrontPose> = {}): FrontPose => ({
  sh: [150, 132], hip: [150, 214], le: [115, 176], lh: [128, 208], re: [185, 176], rh: [172, 208],
  lk: [130, 226], la: [130, 284], rk: [170, 226], ra: [170, 284], squeeze: 0, ...o })
const fstand = (o: Partial<FrontPose> = {}): FrontPose => ({
  sh: [150, 74], hip: [150, 152], le: [115, 118], lh: [112, 158], re: [186, 116], rh: [206, 150],
  lk: [137, 218], la: [136, 284], rk: [163, 218], ra: [164, 284], squeeze: 0, ...o })
const move = (p: FrontPose, dx: number): FrontPose => ({
  ...p, sh: [p.sh[0] + dx, p.sh[1]], hip: [p.hip[0] + dx, p.hip[1]], le: [p.le[0] + dx, p.le[1]], lh: [p.lh[0] + dx, p.lh[1]],
  re: [p.re[0] + dx * 0.6, p.re[1]], lk: [p.lk[0] + dx * 0.55, p.lk[1]], rk: [p.rk[0] + dx * 0.55, p.rk[1]] })

/** move, hold, return, rest */
const SLOW = [2, 1, 2, 0.6]
const LONG = [1, 3, 1, 0.8]
const two = <T,>(a: T, b: T): T[] => [a, b, b, a]

const curlDown = { up: 88, fore: 28, hand: 20 }, curlUp = { up: 88, fore: -62, hand: -70 }
const wristDown = { up: 74, fore: 4, hand: 30 }, wristUp = { up: 74, fore: 4, hand: -48 }

const rise = (seatY: number, sitArm: SidePose['arm'], midArm: SidePose['arm'], upArm: SidePose['arm']): SidePose[] => {
  const feet = { near: flat([172, 283]), far: flat([180, 283]) }
  const down = sit({ hip: [122, seatY], lean: 4, arm: sitArm, ...feet })
  const lean = sit({ hip: [126, seatY], lean: 36, arm: midArm, ...feet })
  const mid = sit({ hip: [146, 184], lean: 32, arm: midArm, ...feet })
  const up = sit({ hip: [173, 150], lean: 1, arm: upArm, ...feet })
  return [down, lean, mid, up, up, mid, lean, down]
}
const RISE = [1, 1.2, 1, 0.8, 1, 1.2, 1, 0.5]
const HANG = { up: 94, fore: 80, hand: 85 }
const wall = (lean: number): SidePose => {
  const s = Math.sin(rad(lean)), c = Math.cos(rad(lean))
  return { hip: [96 + 133 * s, 283 - 133 * c], lean, arm: { to: [204, 92], hand: -80 }, near: flat([96, 283]), far: flat([103, 283]), belly: 0 }
}
const heels = (foot: number): SidePose => {
  const near = planted([120, 283], TOE, foot), far = planted([127, 283], TOE, foot)
  return stand({ hip: [122 + near.ankle[0] - 120, 150 + near.ankle[1] - 283], near, far })
}

const SEATED: [number, number, number, number] = [40, 66, 210, 244]
const STANDING: [number, number, number, number] = [30, 0, 250, 310]

/** One entry per level, same order as Exercise.levels. */
export const SCENES: Record<string, Scene[]> = {
  'kol-bukme': [[] as Prop[], ['dumbbell'] as Prop[]].map((extra): Scene => ({
    view: 'side', props: ['chair', ...extra], box: SEATED, times: SLOW, arrow: { from: [196, 172], to: [182, 128] },
    poses: two(sit({ arm: curlDown }), sit({ arm: curlUp })),
  })),
  'kurek-sikma': [
    { view: 'front', back: true, props: ['chairBack'], box: [70, 66, 160, 172], times: SLOW,
      poses: two(fsit({ le: [116, 172], lh: [118, 208], re: [184, 172], rh: [182, 208] }),
        fsit({ le: [112, 171], lh: [118, 208], re: [188, 171], rh: [182, 208], squeeze: 1 })) },
    { view: 'side', props: ['chair', 'band'], box: [40, 66, 250, 244], times: SLOW, arrow: { from: [214, 150], to: [180, 150] },
      poses: two(sit({ arm: { to: [192, 172], hand: 5 } }), sit({ arm: { to: [150, 174], hand: 0 } })) },
  ],
  bastirma: [
    { view: 'side', props: ['chair'], box: SEATED, times: LONG, arrow: { from: [176, 148], to: [176, 184] },
      poses: two(sit({ arm: { to: [156, 193], hand: 8 } }), sit({ lean: 4, arm: { to: [157, 199], hand: 8 } })) },
    { view: 'side', props: ['wall'], box: STANDING, times: SLOW, arrow: { from: [140, 14], to: [172, 14] },
      poses: two(wall(7), wall(17)) },
  ],
  'havlu-sikma': [{ view: 'front', props: ['chairFront', 'towel'], box: [60, 66, 180, 190], times: LONG,
    poses: two(fsit({ le: [112, 176], lh: [132, 192], re: [188, 176], rh: [168, 192] }),
      fsit({ le: [112, 176], lh: [132, 192], re: [188, 176], rh: [168, 192], squeeze: 1 })) }],
  'bilek-bukme': [[] as Prop[], ['dumbbell'] as Prop[]].map((extra): Scene => ({
    view: 'side', props: ['chair', ...extra], box: [84, 112, 150, 140], times: SLOW, arrow: { from: [208, 200], to: [204, 160] },
    poses: two(sit({ lean: 8, arm: wristDown }), sit({ lean: 8, arm: wristUp })),
  })),
  'kalk-otur': [
    { view: 'side', props: ['chair', 'cushion'], box: STANDING, times: RISE, poses: rise(197, { to: [128, 196], hand: 60 }, { to: [136, 194], hand: 60 }, HANG) },
    { view: 'side', props: ['chair'], box: STANDING, times: RISE, poses: rise(211, { to: [128, 210], hand: 60 }, { to: [136, 206], hand: 60 }, HANG) },
    { view: 'side', props: ['chair'], box: STANDING, times: RISE, poses: rise(211, { to: [174, 200], hand: 30 }, { to: [184, 196], hand: 40 }, HANG) },
    { view: 'side', props: ['chair'], box: STANDING, times: RISE,
      poses: rise(211, { up: 50, fore: 10, hand: 0 }, { up: 55, fore: 5, hand: 0 }, { up: 60, fore: 15, hand: 10 }) },
  ],
  'diz-acma': [[] as Prop[], ['cuff'] as Prop[]].map((extra): Scene => ({
    view: 'side', props: ['chair', ...extra], box: [40, 66, 250, 244], times: SLOW, arrow: { from: [262, 290], to: [280, 258] },
    poses: two(sit(), sit({ near: { ankle: [246, 238], foot: -62 } })),
  })),
  'topuk-kaldirma': [
    { view: 'side', props: ['chair'], box: SEATED, times: SLOW, arrow: { from: [138, 290], to: [138, 262] },
      poses: two(sit(), sit({ near: planted(A, TOE, 34), far: planted([A[0] + 8, A[1]], TOE, 34) })) },
    { view: 'side', props: ['support', 'wall'], box: STANDING, times: SLOW, arrow: { from: [92, 290], to: [92, 260] }, poses: two(heels(0), heels(32)) },
  ],
  'ayak-ucu': [{ view: 'side', props: ['chair'], box: SEATED, times: SLOW, arrow: { from: [224, 292], to: [222, 262] },
    poses: two(sit(), sit({ near: planted(A, HEEL, -26), far: planted([A[0] + 8, A[1]], HEEL, -26) })) }],
  'yana-acma': [
    { view: 'front', props: ['chairFront'], box: [40, 66, 220, 244], times: SLOW, arrow: { from: [224, 262], to: [250, 262] },
      poses: two(fsit(), fsit({ rk: [190, 227], ra: [208, 283] })) },
    { view: 'front', props: ['supportSide'], box: STANDING, times: SLOW, arrow: { from: [112, 246], to: [84, 238] },
      poses: two(fstand(), fstand({ lk: [120, 216], la: [102, 278] })) },
    { view: 'front', props: ['chairFront', 'loop'], box: [40, 66, 220, 244], times: SLOW, arrow: { from: [206, 250], to: [232, 250] },
      poses: two(fsit(), fsit({ rk: [194, 227], rh: [180, 209], re: [188, 176] })) },
  ],
  'karin-sikma': [
    { view: 'side', props: ['chair'], box: [50, 70, 170, 170], times: LONG, arrow: { from: [174, 168], to: [148, 168] },
      poses: two(sit({ arm: { to: [164, 199], hand: 10 } }), sit({ arm: { to: [164, 199], hand: 10 }, belly: 1 })) },
  ],
  'oturarak-yuruyus': [[] as Prop[], ['cuff'] as Prop[]].map((extra): Scene => ({
    view: 'side', props: ['chair', ...extra], box: SEATED, times: SLOW, arrow: { from: [206, 226], to: [206, 192] },
    poses: two(sit({ arm: { to: [136, 206], hand: 40 } }), sit({ arm: { to: [136, 206], hand: 40 }, near: { ankle: [178, 256], foot: 4 } })) })),
  yaslanma: [{ view: 'side', props: ['chair'], box: [40, 48, 210, 262], times: SLOW, arrow: { from: [126, 62], to: [94, 64] },
    poses: two(sit({ hip: [128, 211], lean: 4, near: flat([188, 283]), far: flat([196, 283]) }),
      sit({ hip: [128, 211], lean: -17, near: flat([188, 283]), far: flat([196, 283]), arm: { to: [156, 198], hand: 10 } })) }],
  'agirlik-aktarma': [{ view: 'front', props: ['supportSide'], box: STANDING, times: SLOW, arrow: { from: [100, 34], to: [70, 34] },
    poses: two(fstand({ la: [128, 284], ra: [172, 284], lk: [132, 218], rk: [168, 218] }),
      move(fstand({ la: [128, 284], ra: [172, 284], lk: [132, 218], rk: [168, 218] }), -18)) }],
  denge: [
    { view: 'front', props: ['supportSide'], box: STANDING, times: [2, 0.2, 2, 0.2],
      poses: two(fstand({ la: [142, 284], ra: [158, 284], lk: [141, 218], rk: [159, 218] }),
        move(fstand({ la: [142, 284], ra: [158, 284], lk: [141, 218], rk: [159, 218] }), -2)) },
    { view: 'side', props: ['support', 'wall'], box: STANDING, times: [2, 0.2, 2, 0.2],
      poses: two(stand({ hip: [124, 152], near: flat([138, 283]), far: flat([106, 283]) }),
        stand({ hip: [126, 152], near: flat([138, 283]), far: flat([106, 283]) })) },
  ],
}

/** Shown during warm-up and cool-down. */
export const EXTRA_SCENES: Record<string, Scene> = {
  'Oturarak yavaş yürüyüş': { view: 'side', props: ['chair'], box: SEATED, times: [1, 1, 1, 1],
    poses: [sit(), sit({ near: { ankle: [178, 268], foot: 4 } }), sit(), sit({ far: { ankle: [186, 268], foot: 4 } })] },
  'Kolları hafifçe sallama': { view: 'side', props: ['chair'], box: SEATED, times: [1.5, 0.1, 1.5, 0.1],
    poses: two(sit({ arm: { up: 108, fore: 96, hand: 95 } }), sit({ arm: { up: 62, fore: 36, hand: 34 } })) },
  'Boş elle dirsek büküp açma': SCENES['kol-bukme'][0],
  'Boş elle bilek oynatma': SCENES['bilek-bukme'][0],
  'Hafifçe öne eğilip doğrulma': { view: 'side', props: ['chair'], box: SEATED, times: SLOW, arrow: { from: [140, 78], to: [170, 84] },
    poses: two(sit(), sit({ lean: 17, arm: { to: [166, 198], hand: 10 } })) },
  'Dizleri hafifçe açıp bükme': { view: 'side', props: ['chair'], box: [40, 66, 230, 244], times: [1, 0.2, 1, 0.2],
    poses: [sit(), sit({ near: { ankle: [222, 266], foot: -28 } }), sit(), sit({ far: { ankle: [230, 266], foot: -28 } })] },
  'Dizleri yana açıp kapama': { view: 'front', props: ['chairFront'], box: [40, 66, 220, 244], times: SLOW, arrow: { from: [196, 250], to: [222, 250] },
    poses: two(fsit(), fsit({ lk: [112, 228], rk: [188, 228], lh: [120, 210], rh: [180, 210], le: [111, 177], re: [189, 177] })) },
  'Ayak bileklerini çevirme': { view: 'side', props: ['chair'], box: [90, 180, 160, 126], times: [1, 1, 1, 1],
    poses: [-22, 6, 28, 2].map((foot) => sit({ near: { ankle: [204, 268], foot } })) },
  'Elleri açıp kapama': { view: 'front', props: ['chairFront'], box: [60, 66, 180, 190], times: [1, 0.6, 1, 0.6],
    poses: two(fsit({ le: [112, 176], lh: [120, 196], re: [188, 176], rh: [180, 196] }),
      fsit({ le: [112, 176], lh: [120, 196], re: [188, 176], rh: [180, 196], squeeze: 1 })) },
  'Oturarak rahat nefes alıp verme': { view: 'front', props: ['chairFront'], box: [40, 66, 220, 244], times: [3, 0.5, 3, 0.5],
    poses: two(fsit(), fsit({ sh: [150, 129], le: [114, 174], re: [186, 174] })) },
  'Oturarak bacak arkasını hafifçe esnetme': { view: 'side', props: ['chair'], box: [40, 66, 250, 244], times: [2, 3, 2, 1],
    poses: two(sit({ near: { ankle: [236, 280], foot: -24 } }),
      sit({ lean: 16, near: { ankle: [236, 280], foot: -24 }, arm: { to: [170, 198], hand: 15 } })) },
}
