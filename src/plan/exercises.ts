// All user-visible strings are Turkish; identifiers and comments are English.

export type Day = 'ust' | 'alt' | 'merkez'
export type Joint = 'omuz' | 'dirsek' | 'bilek' | 'bel' | 'kalca' | 'diz' | 'ayak_bilegi'

export interface Level {
  name: string
  how: string
  equipment: string[]
  joints: Joint[]
}

export interface Exercise {
  id: string
  day: Day
  unit: 'tekrar' | 'saniye'
  start: number
  max: number
  /** Index into levels for a new plan. */
  startLevel: number
  /** Seconds per rep, including any hold. Ignored when unit is 'saniye'. */
  secPerRep: number
  perSide: boolean
  restSec: number
  caution: string
  /** Loads the shoulder most: needs two easy weeks and goes up one step at a time. */
  slow?: boolean
  /** Easiest first. */
  levels: Level[]
}

export const DAY_NAMES: Record<Day, string> = {
  ust: 'Üst Vücut',
  alt: 'Alt Vücut',
  merkez: 'Karın ve Denge',
}

export interface WarmupMove {
  name: string
  how: string
  sec: number
  /** Main joint it moves. Left out when the exercise, at its current level, does not use that joint. */
  joint: Joint
  /** Exercise ids it prepares for. Every exercise needs at least one move. */
  prepares: string[]
}

/** In the order they are done. generator.warmupFor() picks the ones that fit a session. Arms stay below shoulder height. */
export const WARMUP: WarmupMove[] = [
  { name: 'Oturarak yavaş yürüyüş', sec: 50, joint: 'kalca', prepares: ['kalk-otur', 'oturarak-yuruyus'],
    how: 'Dik otur. Yürür gibi ayaklarını sırayla biraz kaldır.' },
  { name: 'Kolları hafifçe sallama', sec: 50, joint: 'omuz', prepares: ['kol-bukme', 'kurek-sikma', 'bastirma'],
    how: 'Kolların yanında gevşek dursun. Yavaşça öne ve arkaya salla. Ellerin bel hizasını geçmesin.' },
  { name: 'Boş elle dirsek büküp açma', sec: 50, joint: 'dirsek', prepares: ['kol-bukme', 'kurek-sikma', 'bastirma'],
    how: 'Dirseklerin gövdenin yanında kalsın. Ağırlık almadan yavaşça bük ve aç.' },
  { name: 'Boş elle bilek oynatma', sec: 50, joint: 'bilek', prepares: ['bilek-bukme', 'bastirma'],
    how: 'Ön kollarını uyluklarına koy. Bileklerini yavaşça yukarı ve aşağı oynat.' },
  { name: 'Elleri açıp kapama', sec: 50, joint: 'bilek', prepares: ['havlu-sikma', 'bilek-bukme'],
    how: 'Parmaklarını rahatça aç, sonra yumuşak bir yumruk yap.' },
  { name: 'Hafifçe öne eğilip doğrulma', sec: 50, joint: 'bel', prepares: ['karin-sikma', 'oturarak-yuruyus', 'yaslanma'],
    how: 'Ellerin uyluklarında dursun. Sırtın düz kalsın. Biraz öne eğil, sonra yavaşça doğrul.' },
  { name: 'Dizleri hafifçe açıp bükme', sec: 50, joint: 'diz', prepares: ['kalk-otur', 'diz-acma'],
    how: 'Bir ayağını yerden biraz kaldırıp öne uzat, geri getir. Bacak değiştirerek devam et.' },
  { name: 'Dizleri yana açıp kapama', sec: 50, joint: 'kalca', prepares: ['yana-acma'],
    how: 'Ayakların yerde kalsın. Dizlerini yavaşça yana aç, sonra ortaya getir.' },
  { name: 'Ayak bileklerini çevirme', sec: 50, joint: 'ayak_bilegi', prepares: ['topuk-kaldirma', 'ayak-ucu', 'agirlik-aktarma', 'denge'],
    how: 'Bir ayağını biraz kaldır, bileğini yavaşça çevir. Sonra diğer ayağına geç.' },
]

export const COOLDOWN = [
  { name: 'Oturarak rahat nefes alıp verme', sec: 90 },
  { name: 'Oturarak bacak arkasını hafifçe esnetme', sec: 90 },
]

export const EXERCISES: Exercise[] = [
  // ---------- UPPER: elbows stay by the sides, nothing overhead ----------
  {
    id: 'kol-bukme', day: 'ust', unit: 'tekrar', start: 12, max: 15, startLevel: 1, secPerRep: 5, perSide: false, restSec: 60,
    caution: 'Dirseklerini gövdenin yanında tut. Omzunu yukarı kaldırma.',
    levels: [
      { name: 'Kol Bükme (ağırlıksız)', equipment: ['sandalye'], joints: ['dirsek'],
        how: 'Sandalyede dik otur. Avuçların yukarı baksın. Dirseklerini yavaşça bük, yavaşça indir.' },
      { name: 'Kol Bükme (1 kg)', equipment: ['sandalye', '2 x 1 kg dambıl'], joints: ['dirsek', 'bilek', 'omuz'],
        how: 'Sandalyede dik otur. Dambılları tut. Dirseklerini yavaşça bük, yavaşça indir.' },
    ],
  },
  {
    id: 'kurek-sikma', slow: true, day: 'ust', unit: 'tekrar', start: 12, max: 15, startLevel: 0, secPerRep: 5, perSide: false, restSec: 60,
    caution: 'Omuzlarını kulaklarına doğru kaldırma. Hareket küçük olsun.',
    levels: [
      { name: 'Kürek Kemiklerini Sıkma', equipment: ['sandalye'], joints: ['omuz'],
        how: 'Dik otur, kolların yanında dursun. Kürek kemiklerini hafifçe birbirine yaklaştır, 2 saniye tut, bırak.' },
      { name: 'Bantla Geriye Çekme', equipment: ['sandalye', 'kolay bant'], joints: ['omuz', 'dirsek'],
        how: 'Bel hizasında sağlam bir yere bağlı bandın iki ucunu tut. Dirseklerini gövdene yakın tutarak yavaşça geriye çek.' },
    ],
  },
  {
    id: 'bastirma', slow: true, day: 'ust', unit: 'tekrar', start: 10, max: 12, startLevel: 0, secPerRep: 6, perSide: false, restSec: 60,
    caution: 'Nefesini tutma. Gücünün yarısından azını kullan.',
    levels: [
      { name: 'Ellerle Uyluğa Bastırma', equipment: ['sandalye'], joints: ['dirsek', 'bilek', 'omuz'],
        how: 'Dik otur, ellerini uyluklarına koy. Hafifçe aşağı bastır, 3 saniye tut, bırak.' },
      { name: 'Duvarda Şınav', equipment: ['duvar'], joints: ['omuz', 'dirsek', 'bilek'],
        how: 'Ellerini göğüs hizasında duvara koy. Dirseklerini yavaşça bükerek duvara yaklaş, sonra geri it.' },
    ],
  },
  {
    id: 'havlu-sikma', day: 'ust', unit: 'tekrar', start: 15, max: 20, startLevel: 0, secPerRep: 5, perSide: false, restSec: 60,
    caution: 'Nefesini tutma. Omuzların gevşek kalsın.',
    levels: [
      { name: 'Havlu Sıkma', equipment: ['sandalye', 'havlu'], joints: ['bilek'],
        how: 'Rulo yapılmış havluyu iki elinle tut. 3 saniye sık, sonra gevşet.' },
    ],
  },
  {
    id: 'bilek-bukme', day: 'ust', unit: 'tekrar', start: 12, max: 15, startLevel: 1, secPerRep: 4, perSide: false, restSec: 60,
    caution: 'Kolların uyluklarından ayrılmasın.',
    levels: [
      { name: 'Bilek Bükme (ağırlıksız)', equipment: ['sandalye'], joints: ['bilek'],
        how: 'Ön kollarını uyluklarına koy, avuçların yukarı baksın. Bileklerini yavaşça yukarı bük, indir.' },
      { name: 'Bilek Bükme (1 kg)', equipment: ['sandalye', '2 x 1 kg dambıl'], joints: ['bilek'],
        how: 'Dambılları tut, ön kollarını uyluklarına koy. Bileklerini yavaşça yukarı bük, indir.' },
    ],
  },

  // ---------- LOWER ----------
  {
    id: 'kalk-otur', day: 'alt', unit: 'tekrar', start: 10, max: 12, startLevel: 1, secPerRep: 7, perSide: false, restSec: 90,
    caution: 'Sandalye duvara dayalı olsun. Başın dönerse hemen otur.',
    levels: [
      { name: 'Kalk Otur (minderli, el destekli)', equipment: ['sandalye', 'sert minder'], joints: ['diz', 'kalca', 'omuz'],
        how: 'Sert minderli sandalyenin önüne doğru otur. Daha çok güçlü kolundan destek alıp yavaşça kalk, yavaşça otur.' },
      { name: 'Kalk Otur (el destekli)', equipment: ['sandalye'], joints: ['diz', 'kalca', 'omuz'],
        how: 'Sandalyenin önüne doğru otur. Daha çok güçlü kolundan destek alıp yavaşça kalk, yavaşça otur.' },
      { name: 'Kalk Otur (eller dizde)', equipment: ['sandalye'], joints: ['diz', 'kalca'],
        how: 'Ellerini dizlerine koy. Öne eğilip yavaşça kalk, yavaşça otur.' },
      { name: 'Kalk Otur (elsiz)', equipment: ['sandalye'], joints: ['diz', 'kalca'],
        how: 'Kollarını önünde rahatça tut. Öne eğilip yavaşça kalk, yavaşça otur.' },
    ],
  },
  {
    id: 'diz-acma', day: 'alt', unit: 'tekrar', start: 10, max: 15, startLevel: 1, secPerRep: 5, perSide: true, restSec: 60,
    caution: 'Dizini sonuna kadar kilitleme.',
    levels: [
      { name: 'Oturarak Diz Açma', equipment: ['sandalye'], joints: ['diz'],
        how: 'Dik otur. Bir bacağını yavaşça öne doğru uzat, 2 saniye tut, indir.' },
      { name: 'Oturarak Diz Açma (1 kg)', equipment: ['sandalye', '1 kg bilek ağırlığı'], joints: ['diz', 'ayak_bilegi'],
        how: 'Ağırlığı ayak bileğine tak. Bacağını yavaşça öne uzat, 2 saniye tut, indir. Bir bacak bitince ağırlığı diğerine tak.' },
    ],
  },
  {
    id: 'topuk-kaldirma', day: 'alt', unit: 'tekrar', start: 12, max: 15, startLevel: 1, secPerRep: 4, perSide: false, restSec: 60,
    caution: 'Yavaş in, topuklarını yere bırakma.',
    levels: [
      { name: 'Oturarak Topuk Kaldırma', equipment: ['sandalye'], joints: ['ayak_bilegi'],
        how: 'Ayakların yerde otur. Topuklarını yavaşça kaldır, yavaşça indir.' },
      { name: 'Ayakta Topuk Kaldırma', equipment: ['sandalye', 'duvar'], joints: ['ayak_bilegi'],
        how: 'Duvara dayalı sandalyeye tutun. Topuklarını yavaşça kaldır, yavaşça indir.' },
    ],
  },
  {
    id: 'ayak-ucu', day: 'alt', unit: 'tekrar', start: 12, max: 15, startLevel: 0, secPerRep: 4, perSide: false, restSec: 60,
    caution: 'Topukların yerden kalkmasın.',
    levels: [
      { name: 'Oturarak Ayak Ucu Kaldırma', equipment: ['sandalye'], joints: ['ayak_bilegi'],
        how: 'Ayakların yerde otur. Ayak uçlarını yukarı kaldır, yavaşça indir.' },
    ],
  },
  {
    id: 'yana-acma', day: 'alt', unit: 'tekrar', start: 8, max: 12, startLevel: 2, secPerRep: 4, perSide: true, restSec: 60,
    caution: 'Gövdeni yana yatırma. Hareket küçük olsun.',
    levels: [
      { name: 'Oturarak Yana Adım', equipment: ['sandalye'], joints: ['kalca'],
        how: 'Dik otur. Bir ayağını yana doğru aç, sonra ortaya getir.' },
      { name: 'Ayakta Yana Bacak Açma', equipment: ['sandalye', 'duvar'], joints: ['kalca'],
        how: 'Duvara dayalı sandalyeye tutun. Bir bacağını hafifçe yana aç, yavaşça indir.' },
      { name: 'Oturarak Yana Açma (sert bant)', equipment: ['sandalye', 'sert bant (halka)'], joints: ['kalca', 'diz'],
        how: 'Halka bandı dizlerinin hemen üstüne geçir. Ayakların yerde kalsın. Bir dizini bandı gererek yavaşça yana aç, yavaşça geri getir.' },
    ],
  },

  // ---------- CORE: no floor work, no twisting, no sit-ups ----------
  {
    id: 'karin-sikma', day: 'merkez', unit: 'tekrar', start: 8, max: 12, startLevel: 0, secPerRep: 7, perSide: false, restSec: 60,
    caution: 'Nefesini tutma, normal nefes almaya devam et.',
    levels: [
      { name: 'Oturarak Karın Sıkma', equipment: ['sandalye'], joints: ['bel'],
        how: 'Dik otur. Göbeğini hafifçe içeri çek, 4 saniye tut, bırak.' },
    ],
  },
  {
    id: 'oturarak-yuruyus', day: 'merkez', unit: 'tekrar', start: 8, max: 12, startLevel: 1, secPerRep: 4, perSide: true, restSec: 60,
    caution: 'Geriye yaslanma. Dizini rahat ettiğin kadar kaldır.',
    levels: [
      { name: 'Oturarak Diz Kaldırma', equipment: ['sandalye'], joints: ['kalca', 'bel'],
        how: 'Dik otur. Bir dizini biraz kaldır, yavaşça indir.' },
      { name: 'Oturarak Diz Kaldırma (1 kg)', equipment: ['sandalye', '1 kg bilek ağırlığı'], joints: ['kalca', 'bel', 'ayak_bilegi'],
        how: 'Ağırlığı ayak bileğine tak. Dizini biraz kaldır, yavaşça indir. Bir bacak bitince ağırlığı diğerine tak.' },
    ],
  },
  {
    id: 'yaslanma', day: 'merkez', unit: 'tekrar', start: 8, max: 12, startLevel: 0, secPerRep: 5, perSide: false, restSec: 60,
    caution: 'Sırtını yuvarlama. Belin ağrırsa dur.',
    levels: [
      { name: 'Hafif Geriye Yaslanma', equipment: ['sandalye'], joints: ['bel'],
        how: 'Arkalıktan biraz önde dik otur. Sırtın düz kalsın. Arkalığa değene kadar yavaşça yaslan, sonra doğrul.' },
    ],
  },
  {
    id: 'agirlik-aktarma', day: 'merkez', unit: 'tekrar', start: 8, max: 12, startLevel: 0, secPerRep: 4, perSide: true, restSec: 60,
    caution: 'Sandalyeyi bırakma.',
    levels: [
      { name: 'Ayakta Ağırlık Aktarma', equipment: ['sandalye', 'duvar'], joints: ['kalca', 'ayak_bilegi'],
        how: 'Duvara dayalı sandalyeye tutun. Ağırlığını yavaşça bir ayağına ver, sonra ortaya dön.' },
    ],
  },
  {
    id: 'denge', day: 'merkez', unit: 'saniye', start: 20, max: 45, startLevel: 1, secPerRep: 1, perSide: false, restSec: 60,
    caution: 'Sandalyeyi bırakma. Yanında biri olsun.',
    levels: [
      { name: 'Ayaklar Bitişik Durma', equipment: ['sandalye', 'duvar'], joints: ['ayak_bilegi'],
        how: 'Duvara dayalı sandalyeye tutun. Ayaklarını birleştir ve dik dur.' },
      { name: 'Bir Ayak Yarım Adım Önde Durma', equipment: ['sandalye', 'duvar'], joints: ['ayak_bilegi'],
        how: 'Sandalyeye tutun. Bir ayağını yarım adım öne al ve dik dur. Sonraki sette ayak değiştir.' },
    ],
  },
]

export const exerciseById = new Map(EXERCISES.map((e) => [e.id, e]))
