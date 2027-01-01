import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { View, Pressable, Text, Platform, AppState } from 'react-native'
import {
  Canvas,
  Circle,
  DashPathEffect,
  Line,
  LinearGradient as SkiaGradient,
  Path,
  vec,
} from '@shopify/react-native-skia'
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler'
import { LinearGradient } from 'expo-linear-gradient'
import type { PlayProps } from './play'
import { Back, navy } from './Chrome'
import { fx } from './sound'
import { useNudge, useRoundCues } from './roundCues'
import {
  CTA,
  IconFace,
  Pic,
  Sky,
  T,
  Tap,
  center,
  fill,
  gold,
  ink,
  mint,
  row,
  spread,
  useScreen,
  white,
} from './ui'
import { canonicalCut, onSlate, sliceOffset } from '../packages/game-core/slicePresentation'
import { perfectLesson, type Pigment } from '../packages/game-core/perfectLesson'
import type { Locale } from '../packages/game-core/common'
import {
  STOPWATCH_TARGET_MS,
  effectiveTests,
  evaluateAngle,
  evaluateCircle,
  evaluateColor,
  evaluateSlice,
  evaluateStopwatch,
  type AngleEvaluation,
  type AngleTest,
  type CircleEvaluation,
  type CircleTest,
  type ColorEvaluation,
  type ColorTest,
  type HslColor,
  type PerfectMove,
  type PerfectMoves,
  type PerfectRound,
  type Point,
  type SliceEvaluation,
  type SliceMaterial,
  type SliceTest,
  type StopwatchEvaluation,
  type StopwatchDial,
  type TestEvaluation,
  type TestKind,
} from '../packages/game-core/perfect'

import {
  circleFit, gradePrecision, precisionScore,
  type PrecisionRound, type PrecisionTest, type PracticeEvaluation,
} from '../packages/game-core/precision'
import { precisionText } from './PrecisionCopy'

const INNER_FRAC = 900 / 1024 // 0.8789 — matches art/games/build.py slate inner area
const INNER_OFFSET = 62 / 1024 // 0.0605
const SW_WIN_X = 184 / 768
const SW_WIN_Y = 368 / 768
const SW_WIN_W = 400 / 768
const SW_WIN_H = 136 / 768
const SW_CX = 384 / 768
const SW_CY = 435.5 / 768

const MATERIAL_GRADIENTS: Record<SliceMaterial, { hi: string; mid: string; lo: string; rim: string }> = {
  terracotta: { hi: '#FF9E7A', mid: '#DC5B3A', lo: '#93301A', rim: '#FFE0C9' },
  jade: { hi: '#7BF1C9', mid: '#17A680', lo: '#0C5C47', rim: '#CFFCEB' },
  cobalt: { hi: '#82C8FF', mid: '#1E70CC', lo: '#0D3B75', rim: '#D6ECFF' },
  amber: { hi: '#FFE07A', mid: '#E3971E', lo: '#8E5306', rim: '#FFF3C4' },
  plum: { hi: '#D49DFF', mid: '#844BD6', lo: '#482086', rim: '#EEDBFF' },
}

type Copy = {
  badge: string
  calm: string
  target: (n: number) => string
  titles: Record<TestKind, string>
  hints: Record<TestKind, string>
  idleCta: Record<TestKind, string>
  next: string
  finish: string
  start: string
  stop: string
  hideMix: string
  mixHint: string
  lockColor: string
  lockAngle: string
  keys: string
  redrawHint: string
  resliceHint: string
  holdSteady: string
  runningHidden: string
  targetChip: string
  yoursChip: string
  roundness: string
  loop: string
  join: string
  hue: string
  sat: string
  light: string
  minusLabel: (label: string) => string
  plusLabel: (label: string) => string
  decAngle: string
  incAngle: string
  doneTitle: string
  doneSub: (avg: number) => string
  circleFb: Record<CircleEvaluation['feedbackKey'], string>
  swFb: { exact: string; early: (s: string) => string; late: (s: string) => string }
  sliceFb: {
    miss: string
    exact: (a: string, b: string) => string
    close: (a: string, b: string) => string
    off: (a: string, b: string) => string
  }
  colorFb: {
    exact: string
    light: (pct: number) => string
    dark: (pct: number) => string
    vivid: (pct: number) => string
    muted: (pct: number) => string
    hue: (deg: number) => string
  }
  angleFb: {
    exact: (t: number, g: number) => string
    narrow: (d: number, t: number, g: number) => string
    wide: (d: number, t: number, g: number) => string
  }
}

const COPY: Record<Locale, Copy> = {
  en: {
    badge: 'PERFECT',
    calm: 'Calm',
    target: (n) => `Goal ${n}`,
    titles: {
      circle: 'Chalk circle',
      stopwatch: 'Stop at 7.00s',
      slice: 'Cut in half',
      color: 'Match the glaze',
      angle: 'Copy the angle',
    },
    hints: {
      circle: 'Draw one smooth loop on the slate',
      stopwatch: 'Keep counting when the dial goes dark',
      slice: 'Drag straight across to split 50 / 50',
      color: 'Study the glaze before mixing',
      angle: 'Match the arm to the reference',
    },
    idleCta: {
      circle: 'Draw a loop',
      stopwatch: 'Start watch',
      slice: 'Drag to slice',
      color: 'Hide & mix',
      angle: 'Lock angle',
    },
    next: 'Next craft',
    finish: 'Finish round',
    start: 'Start watch',
    stop: 'Stop now!',
    hideMix: 'Hide & mix',
    mixHint: 'Mix the shade from memory',
    lockColor: 'Lock glaze',
    lockAngle: 'Lock angle',
    keys: 'Arrows move · Space starts and ends · Esc cancels',
    redrawHint: 'Trace a fuller loop in one stroke',
    resliceHint: 'Drag all the way across the tile',
    holdSteady: 'Tap the watch on 7.00 seconds',
    runningHidden: 'Keep the beat in your head…',
    targetChip: 'Target',
    yoursChip: 'Yours',
    roundness: 'Round',
    loop: 'Loop',
    join: 'Join',
    hue: 'Hue',
    sat: 'Rich',
    light: 'Light',
    minusLabel: (l) => `Decrease ${l}`,
    plusLabel: (l) => `Increase ${l}`,
    decAngle: 'Decrease angle',
    incAngle: 'Increase angle',
    doneTitle: 'Craft complete',
    doneSub: (avg) => `Average precision ${avg}%`,
    circleFb: {
      perfect: 'Compass-true freehand loop!',
      small: 'Good curve — draw it larger next time',
      open: 'Smooth arc — close the ends cleanly',
      incomplete: 'Carry the chalk all the way around',
      overtraced: 'One crisp pass beats retracing',
      wobbly: 'Steady speed smooths the curve',
      close: 'Tidy circle with small wobble',
    },
    swFb: {
      exact: 'Right on time!',
      early: (s) => `${s}s early`,
      late: (s) => `${s}s late`,
    },
    sliceFb: {
      miss: 'Line missed the tile',
      exact: (a, b) => `Even cut · ${a}% / ${b}%`,
      close: (a, b) => `Very close · ${a}% / ${b}%`,
      off: (a, b) => `${a}% / ${b}% · Aim along the gold line`,
    },
    colorFb: {
      exact: 'Spot-on kiln glaze!',
      light: (p) => `${p}% too light — deepen it`,
      dark: (p) => `${p}% too dark — lift it`,
      vivid: (p) => `${p}% too vivid — soften chroma`,
      muted: (p) => `${p}% too muted — enrich hue`,
      hue: (d) => `${d}° off in hue — compare side by side`,
    },
    angleFb: {
      exact: (t, g) => `Sharp eye! ${g}° vs ${t}°`,
      narrow: (d, t, g) => `${d}° too narrow (${g}° vs ${t}°)`,
      wide: (d, t, g) => `${d}° too wide (${g}° vs ${t}°)`,
    },
  },
  bs: {
    badge: 'PERFEKTNO',
    calm: 'Mirno',
    target: (n) => `Cilj ${n}`,
    titles: {
      circle: 'Krug kredom',
      stopwatch: 'Zaustavi na 7,00s',
      slice: 'Presijeci napola',
      color: 'Pogodi glazuru',
      angle: 'Prekopiraj ugao',
    },
    hints: {
      circle: 'Nacrtaj jedan miran krug po tabli',
      stopwatch: 'Dodirni za start · cifre se sakriju',
      slice: 'Povuci liniju pravo preko pločice',
      color: 'Zapamti nijansu prije miješanja',
      angle: 'Pomjeri krak prema uzorku',
    },
    idleCta: {
      circle: 'Nacrtaj krug',
      stopwatch: 'Pokreni sat',
      slice: 'Povuci rez',
      color: 'Sakrij i miksaj',
      angle: 'Potvrdi ugao',
    },
    next: 'Sljedeći test',
    finish: 'Završi rundu',
    start: 'Pokreni sat',
    stop: 'Stani sad!',
    hideMix: 'Sakrij i miksaj',
    mixHint: 'Umiješaj nijansu po sjećanju',
    lockColor: 'Potvrdi boju',
    lockAngle: 'Potvrdi ugao',
    keys: 'Strelice za pomak · Razmak za početak i kraj · Esc za prekid',
    redrawHint: 'Nacrtaj veći krug jednim potezom',
    resliceHint: 'Povuci crtu skroz preko pločice',
    holdSteady: 'Zaustavi tačno na 7,00 sekundi',
    runningHidden: 'Prati ritam u glavi…',
    targetChip: 'Cilj',
    yoursChip: 'Tvoje',
    roundness: 'Krug',
    loop: 'Luk',
    join: 'Spoj',
    hue: 'Ton',
    sat: 'Jarko',
    light: 'Svjetlo',
    minusLabel: (l) => `Smanji ${l}`,
    plusLabel: (l) => `Povećaj ${l}`,
    decAngle: 'Smanji ugao',
    incAngle: 'Povećaj ugao',
    doneTitle: 'Završeno',
    doneSub: (avg) => `Prosječna preciznost ${avg}%`,
    circleFb: {
      perfect: 'Krug kao šestarom!',
      small: 'Lijep luk — nacrtaj veći',
      open: 'Približi početak i kraj linije',
      incomplete: 'Zatvori cijeli puni krug',
      overtraced: 'Dovoljan je jedan čist potez',
      wobbly: 'Ravnomjerna brzina smiruje crtu',
      close: 'Uredan krug uz malo odstupanje',
    },
    swFb: {
      exact: 'Tačno na vrijeme!',
      early: (s) => `${s}s prerano`,
      late: (s) => `${s}s prekasno`,
    },
    sliceFb: {
      miss: 'Linija je promašila pločicu',
      exact: (a, b) => `Savršeno pola: ${a}% / ${b}%`,
      close: (a, b) => `Vrlo blizu: ${a}% / ${b}%`,
      off: (a, b) => `Omjer ${a}% / ${b}% — vidi zlatnu crtu`,
    },
    colorFb: {
      exact: 'Tačno pogođena nijansa!',
      light: (p) => `${p}% presvijetlo — potamni`,
      dark: (p) => `${p}% pretamno — posvijetli`,
      vivid: (p) => `${p}% prejako — ublaži boju`,
      muted: (p) => `${p}% preblijedo — pojačaj ton`,
      hue: (d) => `${d}° razlike u tonu`,
    },
    angleFb: {
      exact: (t, g) => `Oštro oko! ${g}° od ${t}°`,
      narrow: (d, t, g) => `${d}° preusko (${g}° / ${t}°)`,
      wide: (d, t, g) => `${d}° preširoko (${g}° / ${t}°)`,
    },
  },
  hr: {
    badge: 'SAVRŠENO',
    calm: 'Mirno',
    target: (n) => `Cilj ${n}`,
    titles: {
      circle: 'Krug kredom',
      stopwatch: 'Zaustavi na 7,00s',
      slice: 'Presijeci napola',
      color: 'Pogodi glazuru',
      angle: 'Precrtaj kut',
    },
    hints: {
      circle: 'Nacrtaj jedan miran krug po ploči',
      stopwatch: 'Dodirni za start · brojke se skriju',
      slice: 'Povuci liniju ravno preko pločice',
      color: 'Zapamti nijansu prije miješanja',
      angle: 'Pomakni krak prema uzorku',
    },
    idleCta: {
      circle: 'Nacrtaj krug',
      stopwatch: 'Pokreni sat',
      slice: 'Povuci rez',
      color: 'Sakrij i miksaj',
      angle: 'Potvrdi kut',
    },
    next: 'Sljedeći test',
    finish: 'Završi rundu',
    start: 'Pokreni sat',
    stop: 'Stani sad!',
    hideMix: 'Sakrij i miksaj',
    mixHint: 'Umiješaj nijansu po sjećanju',
    lockColor: 'Potvrdi boju',
    lockAngle: 'Potvrdi kut',
    keys: 'Strelice za pomak · Razmak za početak i kraj · Esc za prekid',
    redrawHint: 'Nacrtaj puniji krug jednim potezom',
    resliceHint: 'Povuci rez skroz preko pločice',
    holdSteady: 'Zaustavi točno na 7,00 sekundi',
    runningHidden: 'Prati ritam u sebi…',
    targetChip: 'Cilj',
    yoursChip: 'Tvoje',
    roundness: 'Krug',
    loop: 'Luk',
    join: 'Spoj',
    hue: 'Ton',
    sat: 'Jarko',
    light: 'Svjetlo',
    minusLabel: (l) => `Smanji ${l}`,
    plusLabel: (l) => `Povećaj ${l}`,
    decAngle: 'Smanji kut',
    incAngle: 'Povećaj kut',
    doneTitle: 'Završeno',
    doneSub: (avg) => `Prosječna preciznost ${avg}%`,
    circleFb: {
      perfect: 'Krug kao šestarom!',
      small: 'Dobar luk — nacrtaj veći',
      open: 'Spoji početak i kraj linije',
      incomplete: 'Zatvori cijeli krug do kraja',
      overtraced: 'Jedan čisti krug je bolji',
      wobbly: 'Ujednačena brzina smiruje potez',
      close: 'Uredan krug uz sitno odstupanje',
    },
    swFb: {
      exact: 'Točno na vrijeme!',
      early: (s) => `${s}s prerano`,
      late: (s) => `${s}s prekasno`,
    },
    sliceFb: {
      miss: 'Linija nije presjekla pločicu',
      exact: (a, b) => `Točno pola: ${a}% / ${b}%`,
      close: (a, b) => `Vrlo blizu: ${a}% / ${b}%`,
      off: (a, b) => `Omjer ${a}% / ${b}% — vidi zlatnu crtu`,
    },
    colorFb: {
      exact: 'Točno pogođena glazura!',
      light: (p) => `${p}% presvijetlo — potamni`,
      dark: (p) => `${p}% pretamno — posvijetli`,
      vivid: (p) => `${p}% prejako — ublaži`,
      muted: (p) => `${p}% preblijedo — pojačaj ton`,
      hue: (d) => `${d}° razlike u tonu`,
    },
    angleFb: {
      exact: (t, g) => `Oštro oko! ${g}° od ${t}°`,
      narrow: (d, t, g) => `${d}° preusko (${g}° / ${t}°)`,
      wide: (d, t, g) => `${d}° preširoko (${g}° / ${t}°)`,
    },
  },
  sr: {
    badge: 'САВРШЕНО',
    calm: 'Мирно',
    target: (n) => `Циљ ${n}`,
    titles: {
      circle: 'Круг кредом',
      stopwatch: 'Заустави на 7,00s',
      slice: 'Пресеци напола',
      color: 'Погоди глазуру',
      angle: 'Прекопирај угао',
    },
    hints: {
      circle: 'Нацртај један миран круг по табли',
      stopwatch: 'Додирни за старт · цифре се крију',
      slice: 'Повуци линију право преко плочице',
      color: 'Запамти нијансу пре мешања',
      angle: 'Помери крак према узорку',
    },
    idleCta: {
      circle: 'Нацртај круг',
      stopwatch: 'Покрени сат',
      slice: 'Повуци рез',
      color: 'Сакриј и миксај',
      angle: 'Потврди угао',
    },
    next: 'Следећи тест',
    finish: 'Заврши рунду',
    start: 'Покрени сат',
    stop: 'Стани сад!',
    hideMix: 'Сакриј и миксај',
    mixHint: 'Умешај нијансу по сећању',
    lockColor: 'Потврди боју',
    lockAngle: 'Потврди угао',
    keys: 'Стрелице за померање · Размак за почетак и крај · Esc за прекид',
    redrawHint: 'Нацртај већи круг једним потезом',
    resliceHint: 'Повуци црту скроз преко плочице',
    holdSteady: 'Заустави тачно на 7,00 секунди',
    runningHidden: 'Прати ритам у глави…',
    targetChip: 'Циљ',
    yoursChip: 'Твоје',
    roundness: 'Круг',
    loop: 'Лук',
    join: 'Спој',
    hue: 'Тон',
    sat: 'Јарко',
    light: 'Светло',
    minusLabel: (l) => `Смањи ${l}`,
    plusLabel: (l) => `Повећај ${l}`,
    decAngle: 'Смањи угао',
    incAngle: 'Повећај угао',
    doneTitle: 'Завршено',
    doneSub: (avg) => `Просечна прецизност ${avg}%`,
    circleFb: {
      perfect: 'Круг као шестаром!',
      small: 'Леп лук — нацртај већи',
      open: 'Споји почетак и крај линије',
      incomplete: 'Затвори цео пун круг',
      overtraced: 'Један чист потез је бољи',
      wobbly: 'Равномерна брзина смирује потез',
      close: 'Уредан круг уз мало одступање',
    },
    swFb: {
      exact: 'Тачно на време!',
      early: (s) => `${s}s прерано`,
      late: (s) => `${s}s прекасно`,
    },
    sliceFb: {
      miss: 'Линија је промашила плочицу',
      exact: (a, b) => `Тачно пола: ${a}% / ${b}%`,
      close: (a, b) => `Врло близу: ${a}% / ${b}%`,
      off: (a, b) => `Однос ${a}% / ${b}% — види златну црту`,
    },
    colorFb: {
      exact: 'Тачно погођена нијанса!',
      light: (p) => `${p}% пресветло — потамни`,
      dark: (p) => `${p}% претамно — посветли`,
      vivid: (p) => `${p}% прејако — ублажи боју`,
      muted: (p) => `${p}% пребледо — појачај тон`,
      hue: (d) => `${d}° разлике у тону`,
    },
    angleFb: {
      exact: (t, g) => `Оштро око! ${g}° од ${t}°`,
      narrow: (d, t, g) => `${d}° преуско (${g}° / ${t}°)`,
      wide: (d, t, g) => `${d}° прешироко (${g}° / ${t}°)`,
    },
  },
}

const hslCss = (c: HslColor) => `hsl(${Math.round(c.h)}, ${Math.round(c.s)}%, ${Math.round(c.l)}%)`
const clampN = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

function polySvg(pts: readonly Point[], size: number, ox = 0, oy = 0): string {
  if (pts.length === 0) return ''
  let d = `M ${(pts[0].x * size + ox).toFixed(1)} ${(pts[0].y * size + oy).toFixed(1)}`
  for (let i = 1; i < pts.length; i++) {
    d += ` L ${(pts[i].x * size + ox).toFixed(1)} ${(pts[i].y * size + oy).toFixed(1)}`
  }
  return d + ' Z'
}

function strokeSvg(pts: readonly Point[], size: number): string {
  if (pts.length === 0) return ''
  let d = `M ${(pts[0].x * size).toFixed(1)} ${(pts[0].y * size).toFixed(1)}`
  for (let i = 1; i < pts.length; i++) {
    d += ` L ${(pts[i].x * size).toFixed(1)} ${(pts[i].y * size).toFixed(1)}`
  }
  return d
}

function downsample(pts: Point[], maxCount = 1200): Point[] {
  if (pts.length <= maxCount) return pts
  const out: Point[] = [pts[0]]
  const step = (pts.length - 1) / (maxCount - 1)
  for (let i = 1; i < maxCount - 1; i++) {
    out.push(pts[Math.round(i * step)])
  }
  out.push(pts[pts.length - 1])
  return out
}

function scoreColor(n: number): string {
  return n >= 88 ? '#3BE4B0' : n >= 65 ? gold : '#FF8A75'
}

function seconds(ms: number, c: Copy) {
  return (ms / 1000).toFixed(2).replace('.', c === COPY.en ? '.' : ',')
}

function percent(fraction: number, c: Copy) {
  return (fraction * 100).toFixed(1).replace('.', c === COPY.en ? '.' : ',')
}

function feedbackText(ev: TestEvaluation, c: Copy): string {
  switch (ev.kind) {
    case 'circle':
      return c.circleFb[ev.feedbackKey]
    case 'stopwatch': {
      if (ev.feedbackKey === 'exact') return c.swFb.exact
      const s = seconds(Math.abs(ev.diffMs), c)
      return ev.feedbackKey === 'early' ? c.swFb.early(s) : c.swFb.late(s)
    }
    case 'slice': {
      if (!ev.crossed || ev.feedbackKey === 'miss') return c.sliceFb.miss
      const a = percent(ev.ratioA, c)
      const b = percent(ev.ratioB, c)
      return c.sliceFb[ev.feedbackKey](a, b)
    }
    case 'color': {
      if (ev.feedbackKey === 'exact') return c.colorFb.exact
      if (ev.feedbackKey === 'light') return c.colorFb.light(Math.round(Math.abs(ev.dL)))
      if (ev.feedbackKey === 'dark') return c.colorFb.dark(Math.round(Math.abs(ev.dL)))
      if (ev.feedbackKey === 'vivid') return c.colorFb.vivid(Math.round(Math.abs(ev.dS)))
      if (ev.feedbackKey === 'muted') return c.colorFb.muted(Math.round(Math.abs(ev.dS)))
      return c.colorFb.hue(Math.round(Math.abs(ev.dH)))
    }
    case 'angle': {
      if (ev.feedbackKey === 'exact') return c.angleFb.exact(ev.targetDeg, Math.round(ev.guessDeg))
      const d = Math.round(Math.abs(ev.diffDeg))
      return ev.feedbackKey === 'narrow'
        ? c.angleFb.narrow(d, ev.targetDeg, Math.round(ev.guessDeg))
        : c.angleFb.wide(d, ev.targetDeg, Math.round(ev.guessDeg))
    }
  }
}

type PerfectProps = PlayProps<PerfectRound, PerfectMoves> & { archive?: boolean; visit?: boolean }

export function Perfect(props: PerfectProps) {
  const { round, locale, variant } = props
  return (
    <PerfectSession
      key={[round.seed, round.difficulty, round.mode, round.calm, locale, variant ?? ''].join('/')}
      {...props}
    />
  )
}

type PrivatePractice = { keyboard: React.RefObject<boolean>; board: PrecisionRound; retry?: number; record: (move: PerfectMove) => void }

export function PracticeBench({locale, exit, finish, practice}: {
  locale: Locale; exit: () => void; finish: (moves: PerfectMoves) => void; practice: PrivatePractice
}) {
  const round = practice.board.source
  return <PerfectSession round={round} seed={round.seed} mode="endless" difficulty="medium"
    locale={locale} exit={exit} finish={finish} practice={practice} />
}

function dialText(s: string, ms: number, c: Copy) {
  return s.replace(seconds(STOPWATCH_TARGET_MS, c), seconds(ms, c))
}

function titleFor(test: PrecisionTest, c: Copy) {
  return test.kind === 'stopwatch' ? dialText(c.titles.stopwatch, test.targetMs, c) : c.titles[test.kind]
}

export function practiceHeading(test: PrecisionTest, locale: Locale) {
  return test.kind === 'circle' ? precisionText(locale, 'trace') : titleFor(test, COPY[locale])
}

export function practiceFeedback(e: PracticeEvaluation, locale: Locale) {
  if (e.kind === 'circle' && e.score >= 95) return precisionText(locale, 'traced')
  if (e.kind === 'circle' && (e.feedbackKey === 'perfect' || ((e.guideMiss ?? 0) > .18 && e.coverage >= 70)))
    return precisionText(locale, 'missed')
  return feedbackText(e, COPY[locale])
}

function PerfectSession(props: PerfectProps & {practice?: PrivatePractice}) {
  const { round, difficulty, locale, exit, finish, variant, target, progress, practice } = props
  const cues = useRoundCues()
  const single = practice?.retry != null
  const { w, h, reduced, large, calm } = useScreen()
  const c = COPY[locale] ?? COPY.en
  const short = h < 750
  const split = !practice && w >= 550 && h < 530
  const panel = split ? clampN(Math.round(w * .414), 242, 348) : w
  const tight = panel < 360 || (panel < 400 && large)
  const finishedRef = useRef(false)

  const effectiveCalm = Boolean(calm || round.calm || variant === 'calm')
  const activeTests = useMemo(
    () => practice?.board.tests ?? effectiveTests(round, effectiveCalm),
    [round, effectiveCalm, practice?.board],
  )

  const [step, setStep] = useState(practice?.retry ?? 0)
  const [moves, setMoves] = useState<Array<PerfectMove | null>>([null, null, null])
  const [evals, setEvals] = useState<Array<PracticeEvaluation | null>>([null, null, null])
  const [stageBox, setStageBox] = useState({ w: w - 20, h: Math.max(240, h - 320) })
  const stage = useRef<React.ComponentRef<typeof View>>(null)

  const currentTest = activeTests[step]
  const currentEval = evals[step]

  const completedCount = evals.filter(Boolean).length
  const runningAvg = useMemo(() => {
    const done = evals.filter((e): e is TestEvaluation => e !== null)
    if (done.length === 0) return 0
    if (practice && done.length === 3) return precisionScore(done[0].score,done[1].score,done[2].score)
    return Math.round(done.reduce((sum, e) => sum + e.score, 0) / done.length)
  }, [evals, practice])

  // Keep the drawing surface fixed when the result chips appear.
  const boardMargin = practice ? 50 : split && currentTest.kind === 'circle' ? 42 : 14
  const boardSize = Math.max(188, Math.min(stageBox.w - 18, stageBox.h - boardMargin, 336))
  const watchSize = Math.max(188, Math.min(stageBox.w - 12, stageBox.h - (practice ? 60 : split ? 42 : 10), 340))

  const [statusLine, setStatusLine] = useState<string>('')
  const [ctaState, setCtaState] = useState<{ label: string; disabled: boolean; action: () => void } | null>(null)

  // Preserve the keyboard path across unmounts without stealing focus from touch.
  const keyboard = practice?.keyboard
  const focusId = currentEval ? 'perfect-cta'
    : currentTest.kind === 'color' && ctaState?.label === c.lockColor ? 'slider-hue'
    : currentTest.kind === 'color' || currentTest.kind === 'stopwatch' ? (ctaState ? 'perfect-cta' : null)
    : currentTest.kind + '-pad'
  useEffect(() => {
    if (Platform.OS !== 'web' || !keyboard?.current || !focusId) return
    document.querySelector<HTMLElement>('[data-testid="' + focusId + '"]')?.focus({preventScroll:true})
  }, [step, keyboard, focusId])

  const commitCraft = (move: PerfectMove, standard: TestEvaluation) => {
    if (currentEval || finishedRef.current) return
    const ev = practice ? gradePrecision(currentTest, standard) : standard
    const nextMoves = [...moves]
    nextMoves[step] = move
    const nextEvals = [...evals]
    nextEvals[step] = ev
    setMoves(nextMoves)
    setEvals(nextEvals)
    const click = move.kind === 'angle' ? 1.04 : move.kind === 'slice' ? .9 : move.kind === 'stopwatch' ? 1 : undefined
    cues.verdict(ev.score >= 88 ? 'great-hit' : ev.score >= 60 ? 'good-hit' : 'miss', click)
    progress?.(nextEvals.filter(Boolean).length)
  }

  const advance = () => {
    if (!currentEval || finishedRef.current) return
    cues.next()
    if (single && practice) {
      finishedRef.current = true
      practice.record(moves[step]!)
      return
    }
    if (step < 2) {
      setStatusLine('')
      setCtaState(null)
      setStep(step + 1)
    } else {
      finishedRef.current = true
      cues.settle()
      const finalMoves = moves as [PerfectMove, PerfectMove, PerfectMove]
      finish({
        tests: finalMoves,
        ...(effectiveCalm ? { calm: true } : {}),
      })
    }
  }

  // Only the committed practice move can produce a lesson. Keep its mark
  // separate from the temporary preview and avoid competing slider advice.
  const committed = moves[step]
  const lesson = useMemo(() => practice && currentTest.kind === 'color' &&
    committed?.kind === 'color' && currentEval && currentEval.score < 100
      ? perfectLesson(currentTest.target,committed.guess) : null,
    [practice,currentTest,committed,currentEval])
  const footerFeedback = lesson ? lessonCopy[locale].instruction : currentEval
    ? practice ? practiceFeedback(currentEval, locale) : feedbackText(currentEval, c)
    : statusLine || (practice && currentTest.kind === 'circle' ? precisionText(locale,'ring') : c.hints[currentTest.kind])

  const ctaLabel = currentEval
    ? step < 2 && !single
      ? c.next
      : practice ? precisionText(locale, 'review') : c.finish
    : ctaState?.label ?? c.idleCta[currentTest.kind]

  const titleSize = split ? Math.min(24, panel * (large ? .067 : .077)) : Math.min(short ? (large ? 22 : 26) : 33, w * (large ? 0.068 : 0.082))
  const titleLineH = Math.ceil(Math.max(15, titleSize) * (large ? 1.16 : 1) * 1.26)

  // On WebKit a queued layout notification can arrive after the next
  // gesture starts. Fit the slate before paint and read the current box
  // even if an older resize observation is delivered later.
  function fitStage(width:number,height:number) {
    if(Platform.OS==='web' && stage.current instanceof HTMLElement) {
      const rect=stage.current.getBoundingClientRect()
      width=rect.width
      height=rect.height
    }
    if(width>80 && height>80) {
      setStageBox(prev=>prev.w===width && prev.h===height ? prev : {w:width,h:height})
    }
  }
  useLayoutEffect(()=>{
    if(Platform.OS==='web')fitStage(0,0)
  },[w,h,large,step,ctaLabel,footerFeedback])

  return (
    <View testID="perfect" style={{ flex: 1, ...(split ? { paddingLeft: w-panel, justifyContent: 'space-between' } : {}) }}>
      {!practice && <Sky phase="noon" />}

      {split && <LinearGradient colors={['#113B63',navy,ink]} style={{ position:'absolute', right:0, width:panel, top:0, bottom:0 }} />}
      {/* Compact Top Bar */}
      <View
        style={{
          ...spread,
          gap: tight ? 4 : 8,
          paddingTop: split ? 0 : short ? 4 : 12,
          paddingHorizontal: tight ? 6 : 10,
          minHeight: split ? 44 : short ? 48 : 56,
        }}
      >
        <Back testID={practice ? 'precision-exit' : undefined} onPress={exit} />
        <View
          style={{
            ...row,
            flexShrink: 1,
            gap: tight ? 5 : 8,
            backgroundColor: navy,
            paddingHorizontal: split ? 4 : tight ? 7 : 12,
            paddingVertical: 5,
            borderRadius: 13,
            borderWidth: 1.5,
            borderColor: '#FCF4D1',
          }}
        >
          {!split && <T
            title
            color={gold}
            size={15}
            lines={1}
            style={{
              ...(tight ? { fontSize: 15 } : null),
              letterSpacing: tight ? 0.3 : 1.2,
              flexShrink: 1,
            }}
          >
            {practice ? precisionText(locale, single ? 'drill' : 'badge') : tight && completedCount > 0 ? `${step + 1}/3` : c.badge}
          </T>}
          <View style={{ ...row, gap: tight ? 3 : 4 }}>
            {(single ? [step] : [0, 1, 2]).map((i) => {
              const e = evals[i]
              const active = i === step
              return (
                <View
                  key={i}
                  testID={`perfect-pip-${i}`}
                  style={{
                    minWidth: e ? (split ? 29 : 33) : tight ? 16 : 20,
                    height: 22,
                    paddingHorizontal: e ? (split ? 1 : tight ? 3 : 4) : 0,
                    borderRadius: 10,
                    backgroundColor: e ? scoreColor(e.score) : active ? gold : '#2C425E',
                    borderWidth: active ? 2 : 1,
                    borderColor: active ? white : '#102038',
                    ...center,
                  }}
                >
                  {e ? (
                    <Text
                      style={{
                        fontFamily: 'Onest',
                        fontSize: 15,
                        fontWeight: '700',
                        color: ink,
                        fontVariant: ['tabular-nums'],
                        includeFontPadding: false,
                      }}
                    >
                      {e.score}
                    </Text>
                  ) : null}
                </View>
              )
            })}
          </View>
        </View>
        <View
          style={{
            ...row,
            flexShrink: 0,
            gap: tight ? 3 : 4,
            backgroundColor: navy,
            paddingHorizontal: tight ? 6 : 9,
            paddingVertical: 5,
            borderRadius: 12,
            minHeight: 32,
          }}
        >
          {practice && completedCount < 3 ? (
            <T title verbatim color={white} size={15}>{single ? '1/1' : `${step+1}/3`}</T>
          ) : effectiveCalm && completedCount === 0 ? (
            <T title color="#7AFFD9" size={15} lines={1}>
              {c.calm}
            </T>
          ) : (
            <>
              <Pic name="icons/medal" size={tight ? 16 : 20} />
              <T
                title
                color={white}
                size={15}
                lines={1}
                testID="perfect-avg"
              >
                {runningAvg}
              </T>
            </>
          )}
        </View>
      </View>

      {/* Craft Heading */}
      <View style={{ alignItems: 'center', paddingHorizontal: split ? 6 : 14, marginTop: short ? 2 : 6 }}>
        <T
          testID="perfect-heading"
          title
          color={split || practice ? white : ink}
          size={titleSize}
          lines={1}
          style={{ lineHeight: titleLineH, ...(practice ? {textShadowColor:navy,textShadowRadius:4,textShadowOffset:{width:0,height:2}} : {}) }}
        >
          {practice ? practiceHeading(currentTest,locale) : titleFor(currentTest,c)}
        </T>
        {practice && <View style={{backgroundColor: navy, borderRadius: 12, paddingVertical: 2, paddingHorizontal: 10, marginTop: 3}}>
          <T testID="precision-rule" color={gold} verbatim size={15}>{precisionText(locale,single?'original':'weight')}</T>
        </View>}
        {target !== undefined && (
          <View style={{ ...row, gap: 4, marginTop: 2 }}>
            <Pic name="icons/banner" size={18} />
            <T title color={split ? gold : navy} size={15}>
              {c.target(target)}
            </T>
          </View>
        )}
      </View>

      {/* Measured Workbench Stage */}
      <View
        ref={stage}
        onLayout={(e) => {
          const { width, height } = e.nativeEvent.layout
          fitStage(width,height)
        }}
        style={{
          ...(split ? { position:'absolute', left:0, top:0, bottom:0, width:w-panel } : { flex:1 }),
          alignItems: 'center',
          justifyContent: 'center',
          paddingHorizontal: 8,
          overflow: 'hidden',
        }}
      >
        {currentTest.kind === 'circle' && (
          <CircleCraft
            key={`circle-${step}`}
            guided={practice ? locale : undefined}
            test={currentTest}
            size={boardSize}
            difficulty={difficulty}
            evaluation={currentEval?.kind === 'circle' ? currentEval : null}
            c={c}
            onHint={setStatusLine}
            onCommit={commitCraft}
          />
        )}
        {currentTest.kind === 'stopwatch' && (
          <StopwatchCraft
            key={`sw-${step}`}
            onWatchStart={cues.startWatch}
            test={currentTest}
            size={watchSize}
            difficulty={difficulty}
            evaluation={currentEval as StopwatchEvaluation | null}
            large={large}
            reduced={reduced}
            c={c}
            onHint={setStatusLine}
            onCta={setCtaState}
            onCommit={commitCraft}
          />
        )}
        {currentTest.kind === 'slice' && (
          <SliceCraft
            key={`slice-${step}`}
            offset={sliceOffset(currentTest, { ...round, archive: props.archive, visit: props.visit, target })}
            test={currentTest}
            size={boardSize}
            difficulty={difficulty}
            evaluation={currentEval as SliceEvaluation | null}
            reduced={reduced}
            c={c}
            onHint={setStatusLine}
            onCommit={commitCraft}
          />
        )}
        {currentTest.kind === 'color' && (
          <ColorCraft
            key={`color-${step}`}
            test={currentTest}
            compact={split}
            lesson={lesson}
            locale={locale}
            maxH={stageBox.h - 8}
            difficulty={difficulty}
            calm={effectiveCalm}
            large={large}
            evaluation={currentEval as ColorEvaluation | null}
            c={c}
            onHint={setStatusLine}
            onCta={setCtaState}
            onCommit={commitCraft}
          />
        )}
        {currentTest.kind === 'angle' && (
          <AngleCraft
            key={`angle-${step}`}
            test={currentTest}
            beside={split}
            maxW={stageBox.w - 16}
            maxH={stageBox.h - 8}
            difficulty={difficulty}
            large={large}
            evaluation={currentEval as AngleEvaluation | null}
            c={c}
            onCta={setCtaState}
            onCommit={commitCraft}
          />
        )}
      </View>

      {/* Navy Console Footer */}
      <LinearGradient
        colors={['#0D203B00', navy, ink]}
        locations={[0, 0.25, 1]}
        style={{
          paddingHorizontal: split ? 7 : 16,
          paddingTop: split ? 2 : short ? 10 : 14,
          paddingBottom: split ? 6 : short ? 10 : 18,
          gap: short ? 6 : 10,
        }}
      >
        <View
          accessibilityLiveRegion="polite"
          style={{
            ...row,
            alignSelf: 'center',
            minHeight: practice ? (large ? 60 : 55) : undefined,
            backgroundColor: currentEval ? '#143054' : navy,
            borderRadius: 16,
            borderWidth: 1.5,
            borderColor: currentEval ? scoreColor(currentEval.score) : '#2F4D73',
            paddingHorizontal: split ? 7 : 14,
            paddingVertical: split ? 4 : 6,
            gap: 8,
            maxWidth: '100%',
          }}
        >
          {currentEval && (
            <View
              style={{
                backgroundColor: scoreColor(currentEval.score),
                borderRadius: 9,
                paddingHorizontal: 8,
                paddingVertical: 2,
              }}
            >
              <T title size={15} color={ink} testID="perfect-craft-score">
                {currentEval.score}
              </T>
            </View>
          )}
          <T size={15} color={white} lines={split ? 3 : 2} style={{ flexShrink: 1, ...(split ? {lineHeight:21} : {}) }} testID="perfect-feedback">
            {footerFeedback}
          </T>
        </View>

        <CTA
          testID="perfect-cta"
          quiet
          size={split ? (large ? 17 : 19) : 24}
          style={split ? { minHeight:52 } : undefined}
          label={ctaLabel}
          disabled={!currentEval && (!ctaState || ctaState.disabled)}
          onPress={currentEval ? advance : () => {
            if (currentTest.kind === 'color' && ctaState?.label === c.hideMix) cues.next()
            ctaState?.action()
          }}
        />
      </LinearGradient>
    </View>
  )
}

// ============================================================
// 1. Chalk Circle Craft
// ============================================================

type PadKey = Partial<Pick<KeyboardEvent,'key'|'metaKey'|'ctrlKey'|'shiftKey'|'altKey'|'repeat'|'isComposing'>> & {
  preventDefault:()=>void
  stopPropagation:()=>void
}

// A held pointer belongs to the coordinates of the board it touched.
// Keep the last intentional value if the board moves underneath the hand.
function usePadSurface(cancel:()=>void, span?:number) {
  const {w,h} = useScreen()
  const surface = useRef<React.ComponentRef<typeof View>>(null)
  const abort = useRef(cancel)
  abort.current = cancel
  useLayoutEffect(()=>{abort.current()},[w,h,span])
  useEffect(()=>{
    const interrupt = ()=>abort.current()
    const sub = AppState.addEventListener('change', state=>{ if(state!=='active') interrupt() })
    if(Platform.OS!=='web') return ()=>sub.remove()
    const node=surface.current as unknown as HTMLElement|null
    // Limit scroll suppression to the pad. Let the next tap on Lock
    // produce a click even immediately after a touch drag in Chromium.
    const hold=(e:TouchEvent)=>{if(e.cancelable)e.preventDefault()}
    node?.addEventListener('touchmove',hold,{passive:false})
    // These pads consume the gesture directly. After a rotation Chromium
    // can synthesize a click on a different button at the original point.
    node?.addEventListener('touchend',hold,{passive:false})
    window.addEventListener('resize',interrupt)
    window.addEventListener('blur',interrupt)
    return ()=>{
      sub.remove()
      node?.removeEventListener('touchmove',hold)
      node?.removeEventListener('touchend',hold)
      window.removeEventListener('resize',interrupt)
      window.removeEventListener('blur',interrupt)
    }
  },[])
  return surface
}

function useAdjustment(update:(x:number,y:number)=>void, span?:number) {
  const held = useRef(false)
  const cancel = ()=>{held.current=false}
  const surface = usePadSurface(cancel,span)
  const pan = usePanGesture({
    runOnJS:true, minDistance:0, maxPointers:1,
    onBegin:e=>{held.current=true;update(e.x,e.y)},
    onUpdate:e=>{if(held.current)update(e.x,e.y)},
    onFinalize:cancel,
  })
  return {surface,pan,cancel}
}

// Both pointer and keyboard draw the same unassisted stroke. Only an explicit
// release may score it. A lost pointer must not spend one of the three attempts.
function usePencil(size: number, locked: boolean, c: Copy, hint: (s:string)=>void,
  start:(p:Point)=>void, move:(p:Point)=>void, finish:(cancelled:boolean)=>void) {
  const source = useRef<'pointer'|'keyboard'|null>(null)
  const cursor = useRef({x:.2,y:.5})
  const [dot, show] = useState<Point|null>(null)
  const end = (cancelled:boolean) => {
    if (!source.current) return
    source.current = null
    finish(cancelled)
  }
  const surface = usePadSurface(()=>{ end(true); show(null) },size)
  const point = (p:Point)=>({x:clampN(p.x/size,-.08,1.08), y:clampN(p.y/size,-.08,1.08)})
  const pan = usePanGesture({
    runOnJS:true, minDistance:0, maxPointers:1,
    onBegin:e=>{
      if(locked)return
      show(null)
      source.current='pointer'
      start(point(e))
    },
    onUpdate:e=>{if(source.current==='pointer')move(point(e))},
    onFinalize:e=>{if(source.current==='pointer')end(e.canceled)},
  })
  const keyboard = Platform.OS!=='web'||locked ? {} : {
    tabIndex:0 as const, accessibilityHint:c.keys,
    onFocus:()=>{if(!source.current){show(cursor.current);hint(c.keys)}},
    onBlur:()=>{if(source.current==='keyboard')end(true);show(null);if(!source.current)hint('')},
    onKeyDownCapture:(e:PadKey)=>{
      if(e.ctrlKey||e.altKey||e.metaKey||e.isComposing||source.current==='pointer')return
      // Capture before gesture-handler translates Space/Enter into a tap at (0,0).
      const k=e.key==='Enter'?' ':e.key??''
      if(k===' ')e.stopPropagation()
      if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown',' ','Escape'].includes(k))return
      e.preventDefault()
      if(k==='Escape'){end(true);hint(c.keys);return}
      if(k===' '){
        if(e.repeat)return
        if(source.current)end(false)
        else {source.current='keyboard';start(cursor.current);hint(c.keys)}
        return
      }
      const d=e.shiftKey ? .01 : .05
      const p={x:clampN(cursor.current.x+d*(Number(k==='ArrowRight')-Number(k==='ArrowLeft')),0,1),
        y:clampN(cursor.current.y+d*(Number(k==='ArrowDown')-Number(k==='ArrowUp')),0,1)}
      if(!source.current)hint(c.keys)
      show(p)
      cursor.current=p
      if(source.current)move(p)
    },
  }
  const nib=dot&&!locked ? <>
    <Circle cx={dot.x*size} cy={dot.y*size} r={7} color={ink}/>
    <Circle cx={dot.x*size} cy={dot.y*size} r={5} color={gold}/>
  </> : null
  return {pan,keyboard,nib,surface}
}

function adjustable(value:number, min:number, max:number, step:number, change:(n:number)=>void, disabled:boolean){
  if(disabled)return {}
  const adjust=(by:number)=>change(clampN(value+step*by,min,max))
  return {
    'aria-valuemin':min,'aria-valuemax':max,'aria-valuenow':value,
    accessibilityActions:[{name:'increment'},{name:'decrement'}],
    onAccessibilityAction:(e:{nativeEvent:{actionName:string}})=>adjust(e.nativeEvent.actionName==='increment'?1:-1),
    ...(Platform.OS==='web'?{tabIndex:0 as const,onKeyDownCapture:(e:PadKey)=>{
      if(e.key===' '||e.key==='Enter'){e.preventDefault();e.stopPropagation();return}
      if(e.metaKey||e.ctrlKey||e.altKey||e.isComposing)return
      if(e.key==='Home'||e.key==='End'){
        e.preventDefault()
        change(e.key==='Home'?min:max)
        return
      }
      const sign=['ArrowRight','ArrowUp'].includes(e.key??'')?1:['ArrowLeft','ArrowDown'].includes(e.key??'')?-1:0
      if(!sign)return
      e.preventDefault()
      adjust(sign*(e.shiftKey?5:1))
    }}:{}),
  }
}

function CircleCraft({
  test,
  guided,
  size,
  difficulty,
  evaluation,
  c,
  onHint,
  onCommit,
}: {
  test: CircleTest
  guided?: Locale
  size: number
  difficulty: PerfectRound['difficulty']
  evaluation: (CircleEvaluation & {guideMiss?: number}) | null
  c: Copy
  onHint: (msg: string) => void
  onCommit: (move: PerfectMove, ev: TestEvaluation) => void
}) {
  const inner = Math.round(size * INNER_FRAC)
  const off = Math.round(size * INNER_OFFSET)
  const [pts, setPts] = useState<Point[]>([])

  const ptsRef = useRef<Point[]>([])
  const lockedRef = useRef(!!evaluation)
  const testRef = useRef(test)
  const diffRef = useRef(difficulty)
  const onCommitRef = useRef(onCommit)
  const onHintRef = useRef(onHint)
  const lastFxRef = useRef(0)

  lockedRef.current = !!evaluation
  testRef.current = test
  diffRef.current = difficulty
  onCommitRef.current = onCommit
  onHintRef.current = onHint

  const {pan, keyboard, nib, surface} = usePencil(inner, !!evaluation, c, onHint, p => {
      if (lockedRef.current) return
      ptsRef.current = [p]
      setPts([p])
      onHintRef.current('')
    },
    p => {
      if (lockedRef.current) return

      const arr = ptsRef.current
      const prev = arr[arr.length - 1]
      if (!prev || Math.hypot(p.x - prev.x, p.y - prev.y) >= 0.008) {
        const next = [...arr, p]
        ptsRef.current = next
        setPts(next)
        const now = Date.now()
        if (now - lastFxRef.current > 240) {
          fx('line-draws', 0.96 + Math.random() * 0.1)
          lastFxRef.current = now
        }
      }
    },
    cancelled => {
      if (lockedRef.current) return
      const raw = ptsRef.current
      let arc = 0
      for (let i = 1; i < raw.length; i++) {
        arc += Math.hypot(raw[i].x - raw[i - 1].x, raw[i].y - raw[i - 1].y)
      }
      if (cancelled || raw.length < 8 || arc < 0.25) {
        ptsRef.current = []
        setPts([])
        onHintRef.current(c.redrawHint)
        return
      }
      const clean = downsample(raw, 1200)
      const move: PerfectMove = { kind: 'circle', points: clean }
      const ev = evaluateCircle(testRef.current, move, diffRef.current)
      lockedRef.current = true
      onCommitRef.current(move, ev)
    },
  )

  const dPath = useMemo(() => strokeSvg(pts, inner), [pts, inner])
  const fitSvg = useMemo(() => {
    if (!evaluation) return ''
    const { cx, cy, r } = evaluation.fitted
    const sx = cx * inner
    const sy = cy * inner
    const sr = Math.max(4, r * inner)
    return `M ${(sx + sr).toFixed(1)} ${sy.toFixed(1)} A ${sr.toFixed(1)} ${sr.toFixed(1)} 0 1 0 ${(sx - sr).toFixed(1)} ${sy.toFixed(1)} A ${sr.toFixed(1)} ${sr.toFixed(1)} 0 1 0 ${(sx + sr).toFixed(1)} ${sy.toFixed(1)} Z`
  }, [evaluation, inner])

  return (
    <View style={{ alignItems: 'center', gap: 6 }}>
      <View
        testID="circle-board"
        style={{
          width: size,
          height: size,
          borderRadius: 12,
          overflow: 'hidden',
          boxShadow: '0 8px 18px rgba(7,21,47,0.34)',
        }}
      >
        <Pic name="games/slate" size={size} style={{ position: 'absolute' }} />
        <GestureDetector gesture={pan} touchAction="none">
          <View
            ref={surface} testID="circle-pad"
            accessibilityLabel={guided ? precisionText(guided,'ring') : c.titles.circle}
            {...keyboard}
            collapsable={false}
            style={{ position: 'absolute', left: off, top: off, width: inner, height: inner }}
          >
            <Canvas style={{ width: inner, height: inner }} pointerEvents="none">
              {guided && (
                <Circle cx={test.guideCenter.x * inner} cy={test.guideCenter.y * inner}
                  r={test.targetRadius * inner} color={mint} style="stroke" strokeWidth={2.5} strokeCap="round">
                  <DashPathEffect intervals={[2.5,6]} />
                </Circle>
              )}
              <Circle
                cx={test.guideCenter.x * inner}
                cy={test.guideCenter.y * inner}
                r={4.5}
                color="rgba(255,244,209,0.55)"
              />
              {dPath ? (
                <>
                  <Path
                    path={dPath}
                    color="rgba(16,26,43,0.35)"
                    style="stroke"
                    strokeWidth={8}
                    strokeCap="round"
                    strokeJoin="round"
                  />
                  <Path
                    path={dPath}
                    color="#FFF8E7"
                    style="stroke"
                    strokeWidth={4.5}
                    strokeCap="round"
                    strokeJoin="round"
                  />
                </>
              ) : null}
              {evaluation && fitSvg ? (
                <Path path={fitSvg} color={gold} style="stroke" strokeWidth={2.5}>
                  <DashPathEffect intervals={[8, 6]} />
                </Path>
              ) : null}
              {nib}
            </Canvas>
          </View>
        </GestureDetector>
        <Pic
          name="games/chalk"
          size={Math.round(size * 0.16)}
          style={{ position: 'absolute', right: 4, bottom: 2, opacity: 0.92 }}
        />
      </View>

      {!evaluation && guided && <View style={{height:28}}/>}
      {evaluation && (
        <View style={{ ...row, gap: 6, height: guided ? 28 : undefined }}>
          {[
            [c.roundness, evaluation.roundness],
            [c.loop, evaluation.coverage],
            guided ? [precisionText(guided,'fit'),Math.round(100 * circleFit(evaluation.guideMiss ?? 0))]
              : [c.join, evaluation.closure],
          ].map(([label, val]) => (
            <View
              key={String(label)}
              style={{
                backgroundColor: navy,
                borderRadius: 10,
                paddingHorizontal: 10,
                paddingVertical: 3,
                borderWidth: 1,
                borderColor: '#48688D',
              }}
            >
              <Text
                style={{
                  fontFamily: 'Onest',
                  fontSize: 15,
                  color: '#CFE4FF',
                  fontVariant: ['tabular-nums'],
                }}
              >
                {label} <Text style={{ color: gold, fontWeight: '700' }}>{val}</Text>
              </Text>
            </View>
          ))}
        </View>
      )}
    </View>
  )
}

// ============================================================
// 2. Brass Stopwatch Craft
// ============================================================

function StopwatchCraft({
  test,
  onWatchStart,
  size,
  difficulty,
  evaluation,
  large,
  reduced,
  c,
  onHint,
  onCta,
  onCommit,
}: {
  test: StopwatchDial
  onWatchStart: () => void
  size: number
  difficulty: PerfectRound['difficulty']
  evaluation: StopwatchEvaluation | null
  large: boolean
  reduced: boolean
  c: Copy
  onHint: (msg: string) => void
  onCta: (s: { label: string; disabled: boolean; action: () => void } | null) => void
  onCommit: (move: PerfectMove, ev: TestEvaluation) => void
}) {
  const [phase, setPhase] = useState<'idle' | 'running' | 'done'>(evaluation ? 'done' : 'idle')
  const [elapsedMs, setElapsedMs] = useState(evaluation ? evaluation.stoppedMs : 0)
  const startRef = useRef(0)
  const rafRef = useRef(0)
  const stoppedRef = useRef(!!evaluation)
  const lastSecRef = useRef(0)
  const hidRef = useRef(false)
  const handledPressInRef = useRef(false)
  const resetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const stopWatch = () => {
    if (stoppedRef.current || startRef.current === 0) return
    const nowMs = performance.now() - startRef.current
    if (nowMs < 180) return // ignore accidental bounce on the start tap itself
    stoppedRef.current = true
    if (rafRef.current) cancelAnimationFrame(rafRef.current)
    const stoppedMs = Math.min(15000, Math.max(100, Math.round(nowMs)))
    setElapsedMs(stoppedMs)
    setPhase('done')
    const move: PerfectMove = { kind: 'stopwatch', stoppedMs }
    const ev = evaluateStopwatch(test, move, difficulty)
    onCommit(move, ev)
  }

  const startWatch = () => {
    if (stoppedRef.current || startRef.current !== 0 || phase === 'running') return
    startRef.current = performance.now()
    lastSecRef.current = 0
    hidRef.current = false
    setPhase('running')
    onWatchStart()
    onHint(dialText(c.holdSteady, test.targetMs, c))

    let lastPaint = 0
    const frame = (t: number) => {
      if (stoppedRef.current) return
      const ms = t - startRef.current
      if (ms >= 15000) {
        stopWatch()
        return
      }
      const sec = Math.floor(ms / 1000)
      if (sec > lastSecRef.current) {
        lastSecRef.current = sec
        if (ms < test.hideAfterMs) fx('dial-turn', 0.94 + sec * 0.02)
      }
      if (!hidRef.current && ms >= test.hideAfterMs) {
        hidRef.current = true
        onHint(c.runningHidden)
      }
      const stepMs = reduced ? 80 : 16
      if (t - lastPaint >= stepMs) {
        setElapsedMs(ms)
        lastPaint = t
      }
      rafRef.current = requestAnimationFrame(frame)
    }
    rafRef.current = requestAnimationFrame(frame)
  }

  useEffect(() => {
    if (evaluation || phase === 'done') {
      onCta(null)
    } else if (phase === 'idle') {
      onCta({ label: c.start, disabled: false, action: startWatch })
    } else {
      onCta({ label: c.stop, disabled: false, action: stopWatch })
    }
  }, [phase, evaluation])

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current)
      if (resetTimerRef.current) clearTimeout(resetTimerRef.current)
    }
  }, [])

  const hidden = phase === 'running' && elapsedMs >= test.hideAfterMs
  const displaySec = evaluation ? evaluation.stoppedMs : elapsedMs
  const readoutText =
    phase === 'idle' ? seconds(0, c) : hidden ? '• • •' : seconds(displaySec, c)

  // Dial coordinates anchored precisely on assets/games/stopwatch.webp (768×768)
  const cx = size * SW_CX
  const cy = size * SW_CY
  const jewelR = size * (260 / 768)
  const targetAngle = (test.targetMs / 1000 / 60) * Math.PI * 2 - Math.PI / 2
  const jx = cx + Math.cos(targetAngle) * jewelR
  const jy = cy + Math.sin(targetAngle) * jewelR

  const needleVisible = phase !== 'running' || !hidden
  const needleAngle = ((displaySec / 1000) / 60) * Math.PI * 2 - Math.PI / 2
  const needleLen = size * (205 / 768)
  const nx = cx + Math.cos(needleAngle) * needleLen
  const ny = cy + Math.sin(needleAngle) * needleLen

  const readoutFont = Math.max(15, (size * 102) / 768 / (large ? 1.16 : 1))

  return (
    <View style={{ alignItems: 'center', gap: 8 }}>
      <Pressable
        testID="stopwatch-touch"
        accessibilityRole="button"
        accessibilityLabel={phase === 'running' ? c.stop : c.start}
        onPressIn={() => {
          if (resetTimerRef.current) {
            clearTimeout(resetTimerRef.current)
            resetTimerRef.current = null
          }
          handledPressInRef.current = true
          if (phase === 'running') stopWatch()
          else if (phase === 'idle') startWatch()
        }}
        onPressOut={() => {
          if (resetTimerRef.current) clearTimeout(resetTimerRef.current)
          resetTimerRef.current = setTimeout(() => {
            handledPressInRef.current = false
          }, 0)
        }}
        onPress={() => {
          if (handledPressInRef.current) {
            handledPressInRef.current = false
            return
          }
          if (phase === 'running') stopWatch()
          else if (phase === 'idle') startWatch()
        }}
        style={{ width: size, height: size }}
      >
        <View
          testID="stopwatch-img"
          pointerEvents="none"
          style={{ width: size, height: size, pointerEvents: 'none' } as any}
        >
          <Pic name="games/stopwatch" size={size} style={{ position: 'absolute' }} />

          <Canvas
            style={{ width: size, height: size, pointerEvents: 'none' } as any}
            pointerEvents="none"
          >
            {/* Gold jewel aligned with the current goal. */}
            <Circle cx={jx} cy={jy} r={Math.max(5.5, size * 0.02)} color="#734000" />
            <Circle cx={jx} cy={jy} r={Math.max(4, size * 0.015)} color={gold} />
            {needleVisible && phase !== 'idle' ? (
              <>
                <Line
                  p1={vec(cx, cy)}
                  p2={vec(nx, ny)}
                  color="rgba(16,26,43,0.22)"
                  style="stroke"
                  strokeWidth={4}
                  strokeCap="round"
                />
                <Line
                  p1={vec(cx, cy)}
                  p2={vec(nx, ny)}
                  color="#C81E3A"
                  style="stroke"
                  strokeWidth={2.5}
                  strokeCap="round"
                />
              </>
            ) : null}
          </Canvas>

          {/* Live timer window centered strictly at (0.5, 0.567) */}
          <View
            testID="stopwatch-readout"
            pointerEvents="none"
            style={{
              position: 'absolute',
              left: size * SW_WIN_X,
              top: size * SW_WIN_Y,
              width: size * SW_WIN_W,
              height: size * SW_WIN_H,
              ...center,
            }}
          >
            <T
              title
              size={readoutFont}
              color={hidden ? '#6A7B92' : ink}
              lines={1}
              style={{ letterSpacing: hidden ? 2 : -1 }}
            >
              {readoutText}
            </T>
          </View>
        </View>
      </Pressable>

      <View
        style={{
          ...row,
          gap: 8,
          backgroundColor: navy,
          borderRadius: 12,
          paddingHorizontal: 12,
          paddingVertical: 4,
          borderWidth: 1,
          borderColor: evaluation ? scoreColor(evaluation.score) : '#4B6A90',
        }}
      >
        <Text
          style={{
            fontFamily: 'Onest',
            fontSize: 15,
            color: '#CFE4FF',
            fontVariant: ['tabular-nums'],
          }}
        >
          {c.targetChip} <Text style={{ color: gold, fontWeight: '700' }}>{seconds(test.targetMs, c)}s</Text>
        </Text>
        {evaluation && (
          <Text
            style={{
              fontFamily: 'Onest',
              fontSize: 15,
              color: scoreColor(evaluation.score),
              fontWeight: '700',
              fontVariant: ['tabular-nums'],
            }}
          >
            {evaluation.diffMs >= 0 ? '+' : ''}
            {seconds(evaluation.diffMs, c)}s
          </Text>
        )}
      </View>
    </View>
  )
}

// ============================================================
// 3. Tile Slice Craft
// ============================================================

function SliceCraft({
  test,
  offset,
  size,
  difficulty,
  evaluation,
  reduced,
  c,
  onHint,
  onCommit,
}: {
  test: SliceTest
  offset: Point
  size: number
  difficulty: PerfectRound['difficulty']
  evaluation: SliceEvaluation | null
  reduced: boolean
  c: Copy
  onHint: (msg: string) => void
  onCommit: (move: PerfectMove, ev: TestEvaluation) => void
}) {
  const inner = Math.round(size * INNER_FRAC)
  const off = Math.round(size * INNER_OFFSET)
  const [drag, setDrag] = useState<{ a: Point; b: Point } | null>(null)

  const dragRef = useRef<{ a: Point; b: Point } | null>(null)
  const lockedRef = useRef(!!evaluation)
  const testRef = useRef(test)
  const diffRef = useRef(difficulty)
  const onCommitRef = useRef(onCommit)
  const onHintRef = useRef(onHint)

  lockedRef.current = !!evaluation
  testRef.current = test
  diffRef.current = difficulty
  onCommitRef.current = onCommit
  onHintRef.current = onHint

  const {pan, keyboard, nib, surface} = usePencil(inner, !!evaluation, c, onHint, p => {
      if (lockedRef.current) return
      const d = { a: p, b: p }
      dragRef.current = d
      setDrag(d)
      onHintRef.current('')
    },
    b => {
      if (lockedRef.current || !dragRef.current) return

      const d = { a: dragRef.current.a, b }
      dragRef.current = d
      setDrag(d)
    },
    cancelled => {
      if (lockedRef.current || !dragRef.current) return
      const { a, b } = dragRef.current
      if (cancelled || Math.hypot(b.x - a.x, b.y - a.y) < 0.05) {
        dragRef.current = null
        setDrag(null)
        onHintRef.current(c.resliceHint)
        return
      }
      const move = canonicalCut(a, b, offset)
      const ev = move && evaluateSlice(testRef.current, move, diffRef.current)
      if (!move || !ev?.crossed) {
        dragRef.current = null
        setDrag(null)
        onHintRef.current(c.resliceHint)
        return
      }
      lockedRef.current = true
      onCommitRef.current(move, ev)
    },
  )

  const mat = MATERIAL_GRADIENTS[test.material] ?? MATERIAL_GRADIENTS.terracotta
  const ox = offset.x * inner, oy = offset.y * inner
  const floating = ox !== 0 || oy !== 0
  const wholePath = useMemo(() => polySvg(test.vertices, inner, ox, oy), [test.vertices, inner, ox, oy])
  const shadow = useMemo(() => polySvg(test.vertices, inner, ox, oy + 6), [test.vertices, inner, ox, oy])
  const edge = useMemo(() => polySvg(test.vertices, inner, ox, oy + 3), [test.vertices, inner, ox, oy])

  const sep = useMemo(() => {
    if (!evaluation || !drag || reduced) return { ax: 0, ay: 0, bx: 0, by: 0 }
    const dx = drag.b.x - drag.a.x
    const dy = drag.b.y - drag.a.y
    const len = Math.hypot(dx, dy) || 1
    // Normal pointing left of a->b (matching keepLeft = true in clipPolygonHalfPlane)
    const nx = -dy / len
    const ny = dx / len
    const shift = 6
    return { ax: nx * shift, ay: ny * shift, bx: -nx * shift, by: -ny * shift }
  }, [evaluation, drag, reduced])

  const pathA = useMemo(
    () => (evaluation ? polySvg(evaluation.polyA, inner, ox + sep.ax, oy + sep.ay) : ''),
    [evaluation, inner, sep, ox, oy],
  )
  const pathB = useMemo(
    () => (evaluation ? polySvg(evaluation.polyB, inner, ox + sep.bx, oy + sep.by) : ''),
    [evaluation, inner, sep, ox, oy],
  )

  const idealSvg = useMemo(() => {
    if (!evaluation) return ''
    const a = onSlate(evaluation.idealLine.a, offset)
    const b = onSlate(evaluation.idealLine.b, offset)
    return `M ${(a.x * inner).toFixed(1)} ${(a.y * inner).toFixed(1)} L ${(b.x * inner).toFixed(1)} ${(b.y * inner).toFixed(1)}`
  }, [evaluation, inner, offset])

  const dragSvg = drag
    ? `M ${(drag.a.x * inner).toFixed(1)} ${(drag.a.y * inner).toFixed(1)} L ${(drag.b.x * inner).toFixed(1)} ${(drag.b.y * inner).toFixed(1)}`
    : ''

  const badges = evaluation ? [
    { pt: evaluation.centroidA, dx: sep.ax, dy: sep.ay, pct: evaluation.ratioA },
    { pt: evaluation.centroidB, dx: sep.bx, dy: sep.by, pct: evaluation.ratioB },
  ].map(({pt,dx,dy,pct}) => ({
    left: clampN(pt.x * inner + ox + dx - 30, 3, inner - 63),
    top: clampN(pt.y * inner + oy + dy - 13, 3, inner - 30), pct,
  })) : []
  if (badges.length && Math.abs(badges[0].left - badges[1].left) < 62 &&
      Math.abs(badges[0].top - badges[1].top) < 30) {
    const [upper, lower] = [...badges].sort((a,b) => a.top - b.top)
    upper.top = clampN((upper.top + lower.top) / 2 - 15, 3, inner - 60)
    lower.top = upper.top + 30
  }

  return (
    <View
      testID="slice-board"
      style={{
        width: size,
        height: size,
        borderRadius: 12,
        overflow: 'hidden',
        boxShadow: '0 8px 18px rgba(7,21,47,0.34)',
      }}
    >
      <Pic name="games/slate" size={size} style={{ position: 'absolute' }} />
      <GestureDetector gesture={pan} touchAction="none">
        <View
          ref={surface} testID="slice-pad"
          accessibilityLabel={c.titles.slice}
          {...keyboard}
          collapsable={false}
          style={{ position: 'absolute', left: off, top: off, width: inner, height: inner }}
        >
          <Canvas style={{ width: inner, height: inner }} pointerEvents="none">
            {!evaluation ? (
              <>
                {floating && <>
                  <Path path={shadow} color="rgba(5,12,24,0.48)" />
                  <Path path={edge} color={mat.lo} />
                </>}
                <Path path={wholePath}>
                  <SkiaGradient
                    start={vec(ox + inner * 0.2, oy + inner * 0.15)}
                    end={vec(ox + inner * 0.85, oy + inner * 0.85)}
                    colors={[mat.hi, mat.mid, mat.lo]}
                  />
                </Path>
                <Path path={wholePath} color={mat.rim} style="stroke" strokeWidth={2.5} strokeJoin="round" />
              </>
            ) : (
              <>
                <Path path={pathA}>
                  <SkiaGradient
                    start={vec(ox + inner * 0.2, oy + inner * 0.15)}
                    end={vec(ox + inner * 0.85, oy + inner * 0.85)}
                    colors={[mat.hi, mat.mid, mat.lo]}
                  />
                </Path>
                <Path path={pathA} color={mat.rim} style="stroke" strokeWidth={2} strokeJoin="round" />
                <Path path={pathB}>
                  <SkiaGradient
                    start={vec(ox + inner * 0.2, oy + inner * 0.15)}
                    end={vec(ox + inner * 0.85, oy + inner * 0.85)}
                    colors={[mat.hi, mat.mid, mat.lo]}
                  />
                </Path>
                <Path path={pathB} color={mat.rim} style="stroke" strokeWidth={2} strokeJoin="round" />
              </>
            )}

            {dragSvg ? (
              <>
                <Path path={dragSvg} color="#FFF8E7" style="stroke" strokeWidth={3} strokeCap="round">
                  <DashPathEffect intervals={[7, 5]} />
                </Path>
                {!evaluation && drag && (
                  <>
                    <Circle cx={drag.a.x * inner} cy={drag.a.y * inner} r={6} color={gold} />
                    <Circle cx={drag.b.x * inner} cy={drag.b.y * inner} r={6} color={gold} />
                  </>
                )}
              </>
            ) : null}

            {evaluation && idealSvg ? (
              <Path path={idealSvg} color={gold} style="stroke" strokeWidth={2.5} strokeCap="round">
                <DashPathEffect intervals={[8, 6]} />
              </Path>
            ) : null}
            {nib}
          </Canvas>

          {badges.map((half, i) => (
                <View
                  key={i}
                  testID={`slice-ratio-${i}`}
                  pointerEvents="none"
                  style={{
                    position: 'absolute',
                    left: half.left,
                    top: half.top,
                    width: 60,
                    paddingVertical: 2,
                    borderRadius: 8,
                    backgroundColor: 'rgba(13,32,59,0.88)',
                    borderWidth: 1,
                    borderColor: white,
                    ...center,
                  }}
                >
                  <Text numberOfLines={1} adjustsFontSizeToFit
                    style={{
                      fontFamily: 'Onest',
                      fontSize: 15,
                      lineHeight: 20,
                      fontWeight: '700',
                      color: white,
                      fontVariant: ['tabular-nums'],
                    }}
                  >
                    {percent(half.pct, c)}%
                  </Text>
                </View>
            ))}
        </View>
      </GestureDetector>
    </View>
  )
}

// ============================================================
// 4. Pigment Memory Craft
// ============================================================

function PigmentSlider({
  label,
  value,
  min,
  max,
  gradientColors,
  onChange,
  disabled,
  testID,
  large,
  minusLabel,
  plusLabel,
}: {
  label: string
  value: number
  min: number
  max: number
  gradientColors: string[]
  onChange: (next: number) => void
  disabled: boolean
  testID: string
  large: boolean
  minusLabel: string
  plusLabel: string
}) {
  const wRef = useRef(0)
  const onChangeRef = useRef(onChange)
  const disabledRef = useRef(disabled)
  onChangeRef.current = onChange
  disabledRef.current = disabled

  const updateFromX = (x: number) => {
    if (disabledRef.current) return
    // A tap can beat the first layout observation in mobile WebKit.
    // Gesture x and the rendered track must use the same CSS pixels.
    const width = Platform.OS === 'web' && track.current instanceof HTMLElement
      ? track.current.getBoundingClientRect().width
      : wRef.current
    if (!width || width <= 0) return
    const ratio = clampN(x / width, 0, 1)
    onChangeRef.current(Math.round(min + ratio * (max - min)))
  }

  const {surface:track,pan,cancel} = useAdjustment(updateFromX)

  const nudge = useNudge()
  const pct = clampN((value - min) / (max - min), 0, 1)
  const step = max - min > 120 ? 3 : 2

  return (
    <View style={{ ...row, gap: 6, width: '100%' }}>
      <Text
        numberOfLines={1}
        style={{
          width: large ? 62 : 54,
          fontFamily: 'Onest',
          fontSize: 15,
          fontWeight: '700',
          color: ink,
          textAlign: 'left',
        }}
      >
        {label}
      </Text>
      <Tap quiet
        testID={`${testID}-minus`}
        label={minusLabel}
        disabled={disabled}
        onPress={() => { nudge(); onChange(clampN(value - step, min, max)) }}
        style={{
          width: 44,
          height: 44,
          ...center,
        }}
      >
        <IconFace size={40}>
          <T title size={large ? 19 : 22} color={white} style={{ lineHeight: 24 }}>
            −
          </T>
        </IconFace>
      </Tap>
      <GestureDetector gesture={pan} touchAction="none">
        <View
          testID={testID}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={label}
          accessibilityValue={{ min, max, now: value }}
          {...adjustable(value,min,max,step,onChange,disabled)}
          collapsable={false}
          ref={track}
          onLayout={(e) => {
            const width=e.nativeEvent.layout.width
            if(wRef.current && width!==wRef.current)cancel()
            wRef.current=width
          }}
          style={{
            flex: 1,
            height: 44,
            justifyContent: 'center',
          }}
        >
          <LinearGradient
            colors={gradientColors as [string, string, ...string[]]}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={{
              height: 18,
              borderRadius: 9,
              borderWidth: 2,
              borderColor: ink,
            }}
          />
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              left: `${pct * 100}%` as any,
              marginLeft: -13,
              width: 26,
              height: 26,
              borderRadius: 13,
              backgroundColor: white,
              borderWidth: 3,
              borderColor: ink,
              boxShadow: '0 2px 5px rgba(0,0,0,0.35)',
            }}
          />
        </View>
      </GestureDetector>
      <Tap quiet
        testID={`${testID}-plus`}
        label={plusLabel}
        disabled={disabled}
        onPress={() => { nudge(); onChange(clampN(value + step, min, max)) }}
        style={{
          width: 44,
          height: 44,
          ...center,
        }}
      >
        <IconFace size={40}>
          <T title size={large ? 19 : 22} color={white} style={{ lineHeight: 24 }}>
            +
          </T>
        </IconFace>
      </Tap>
    </View>
  )
}

const lessonCopy = {
  en: {instruction:'Try one change. Your mark stays.',try:'Try', preview:'Preview', error:'Color error', reset:'Show my mix'},
  bs: {instruction:'Probaj promjenu. Ocjena ostaje.',try:'Probaj', preview:'Proba', error:'Greška boje', reset:'Prikaži moju boju'},
  hr: {instruction:'Probaj promjenu. Ocjena ostaje.',try:'Probaj', preview:'Proba', error:'Pogreška boje', reset:'Prikaži moju boju'},
  sr: {instruction:'Пробај промену. Оцена остаје.',try:'Пробај', preview:'Проба', error:'Грешка боје', reset:'Прикажи моју боју'},
}

function ColorCraft({
  test,
  lesson,
  locale,
  compact,
  maxH,
  difficulty,
  calm,
  large,
  evaluation,
  c,
  onHint,
  onCta,
  onCommit,
}: {
  test: ColorTest
  lesson: ReturnType<typeof perfectLesson>
  locale: Locale
  compact: boolean
  maxH: number
  difficulty: PerfectRound['difficulty']
  calm: boolean
  large: boolean
  evaluation: ColorEvaluation | null
  c: Copy
  onHint: (msg: string) => void
  onCta: (s: { label: string; disabled: boolean; action: () => void } | null) => void
  onCommit: (move: PerfectMove, ev: TestEvaluation) => void
}) {
  const [phase, setPhase] = useState<'memorize' | 'match' | 'done'>(evaluation ? 'done' : 'memorize')
  const [guess, setGuess] = useState<HslColor>({ ...test.start })
  const [memFrac, setMemFrac] = useState(1)
  // Private practice only. The original mix, mark and retry stay untouched.
  const [preview,setPreview] = useState<Pigment|null>(null)
  const selected = lesson?.options.find(x => x.axis === preview)
  const labels = {h:c.hue,s:c.sat,l:c.light}
  const words = lessonCopy[locale]
  const signed = (n:number) => n < 0 ? '−'+Math.abs(n) : n > 0 ? '+'+n : '0'
  const amount = (axis:Pigment,step:number) => signed(step)+(axis==='h'?'°':'')
  const message = selected ? words.error+' '+signed(selected.change)+'%'
    : lesson ? words.try+' '+labels[lesson.best.axis]+' '+amount(lesson.best.axis,lesson.best.step) : ''

  const guessRef = useRef(guess)
  guessRef.current = guess

  const toMatch = () => {
    setPhase((p) => (p === 'memorize' ? 'match' : p))
  }

  const lock = () => {
    const move: PerfectMove = { kind: 'color', guess: { ...guessRef.current } }
    const ev = evaluateColor(test, move, difficulty)
    setPhase('done')
    onCommit(move, ev)
  }

  useEffect(() => {
    if (phase !== 'memorize' || calm) return
    const start = performance.now()
    let id = 0
    const tick = (t: number) => {
      const rem = 1 - (t - start) / test.memorizeMs
      if (rem <= 0) {
        setMemFrac(0)
        setPhase('match')
        return
      }
      setMemFrac(rem)
      id = requestAnimationFrame(tick)
    }
    id = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(id)
  }, [phase, calm, test.memorizeMs])

  useEffect(() => {
    if (evaluation || phase === 'done') {
      onCta(null)
    } else if (phase === 'memorize') {
      onCta({ label: c.hideMix, disabled: false, action: toMatch })
    } else {
      onHint(c.mixHint)
      onCta({ label: c.lockColor, disabled: false, action: lock })
    }
  }, [phase, evaluation])

  // Let the rail and the card resize in the same layout pass. A delayed
  // onLayout width can otherwise shift the rail mid-press on WebKit.
  const cardW = '100%'
  // Three 44px rows, two 4px gaps, 10px of inset and 8px below the swatch.
  const tileH = compact
    ? phase === 'memorize' || evaluation ? clampN(maxH - 34, 130, 210) : clampN(maxH - 158, 58, 150)
    : phase === 'memorize' ? clampN(maxH - 72, 130, 210) : clampN(maxH - 186, 86, 150)

  const hueStops = ['#FF3B30', '#FFCC00', '#34C759', '#00C7BE', '#007AFF', '#AF52DE', '#FF3B30']
  const satStops = [hslCss({ h: guess.h, s: 0, l: guess.l }), hslCss({ h: guess.h, s: 100, l: guess.l })]
  const lightStops = ['#141821', hslCss({ h: guess.h, s: guess.s, l: 50 }), '#FFFFFF']

  return (
    <View style={{ width: cardW, maxWidth: 340, alignItems: 'center', gap: 10 }}>
      {phase === 'memorize' ? (
        <View
          testID="color-target"
          style={{
            width: cardW,
            height: tileH,
            borderRadius: 20,
            backgroundColor: hslCss(test.target),
            borderWidth: 6,
            borderColor: '#FFFDF7',
            boxShadow: '0 8px 18px rgba(7,21,47,0.32)',
            justifyContent: 'flex-end',
            padding: 12,
          }}
        >
          {!calm && (
            <View
              style={{
                height: 8,
                borderRadius: 4,
                backgroundColor: 'rgba(16,26,43,0.28)',
                overflow: 'hidden',
              }}
            >
              <View
                style={{
                  width: `${Math.round(memFrac * 100)}%` as any,
                  height: '100%',
                  backgroundColor: white,
                }}
              />
            </View>
          )}
        </View>
      ) : (
        <View style={{ width: cardW, gap: 8 }}>
          <View
            style={{
              ...row,
              width: cardW,
              height: tileH,
              borderRadius: 20,
              borderWidth: 5,
              borderColor: '#FFFDF7',
              overflow: 'hidden',
              boxShadow: '0 8px 18px rgba(7,21,47,0.32)',
            }}
          >
            <View
              testID="color-target"
              style={{
                flex: 1,
                height: '100%',
                backgroundColor: evaluation ? hslCss(test.target) : '#20324B',
                ...center,
              }}
            >
              {!evaluation ? (
                <T title size={38} color="#9BB6D6">
                  ?
                </T>
              ) : (
                <View
                  style={{
                    position: 'absolute',
                    bottom: 6,
                    paddingHorizontal: 8,
                    paddingVertical: 2,
                    borderRadius: 8,
                    backgroundColor: 'rgba(13,32,59,0.78)',
                  }}
                >
                  <T title size={15} color={white}>
                    {c.targetChip}
                  </T>
                </View>
              )}
            </View>
            <View style={{ width: evaluation ? 3 : 2, height: '100%', backgroundColor: evaluation ? gold : '#FFFDF7' }} />
            <View
              testID="color-mix"
              style={{
                flex: 1,
                height: '100%',
                backgroundColor: hslCss(selected?.mix ?? guess),
                ...center,
              }}
            >
              {evaluation && (
                <View
                  style={{
                    position: 'absolute',
                    bottom: 6,
                    paddingHorizontal: 8,
                    paddingVertical: 2,
                    borderRadius: 8,
                    backgroundColor: 'rgba(13,32,59,0.78)',
                  }}
                >
                  <T title size={15} color={gold}>
                    {selected ? words.preview : c.yoursChip}
                  </T>
                </View>
              )}
            </View>
          </View>

          {lesson && (
            <View testID="perfect-lesson" style={{backgroundColor:navy,borderRadius:15,padding:6,gap:5}}>
              <View accessibilityLiveRegion="polite" aria-live="polite">
                <T verbatim testID="lesson-change" color={white} size={15} lines={1}>{message}</T>
              </View>
              <View style={{...row,gap:5}}>
                {lesson.options.map(({axis,step}) => {
                  const active = axis === preview
                  const text = amount(axis,step)
                  return <Tap key={axis} verbatim quiet testID={'lesson-'+axis} selected={active} disabled={!step}
                    label={labels[axis]+' '+text+', '+(active ? message+', '+words.reset : words.preview)}
                    onPress={() => setPreview(active ? null : axis)}
                    style={{flex:1,...center,borderRadius:10,minHeight:52,
                      backgroundColor:active ? mint : '#294565',borderWidth:1,borderColor:active ? white : '#7792AB'}}>
                    <T verbatim size={14} lines={1} color={active ? ink : white}>{labels[axis]}</T>
                    <T verbatim title size={15} lines={1} color={active ? ink : gold}>{text}</T>
                  </Tap>
                })}
              </View>
            </View>
          )}
          {!evaluation && (
            <View style={{ width: cardW, gap: 4, backgroundColor: '#EEF5F8F5', borderRadius: 13, padding: 5 }}>
              <PigmentSlider
                testID="slider-hue"
                label={c.hue}
                value={guess.h}
                min={0}
                max={360}
                gradientColors={hueStops}
                disabled={false}
                large={large}
                minusLabel={c.minusLabel(c.hue)}
                plusLabel={c.plusLabel(c.hue)}
                onChange={(h) => setGuess((g) => ({ ...g, h }))}
              />
              <PigmentSlider
                testID="slider-sat"
                label={c.sat}
                value={guess.s}
                min={0}
                max={100}
                gradientColors={satStops}
                disabled={false}
                large={large}
                minusLabel={c.minusLabel(c.sat)}
                plusLabel={c.plusLabel(c.sat)}
                onChange={(s) => setGuess((g) => ({ ...g, s }))}
              />
              <PigmentSlider
                testID="slider-light"
                label={c.light}
                value={guess.l}
                min={10}
                max={92}
                gradientColors={lightStops}
                disabled={false}
                large={large}
                minusLabel={c.minusLabel(c.light)}
                plusLabel={c.plusLabel(c.light)}
                onChange={(l) => setGuess((g) => ({ ...g, l }))}
              />
            </View>
          )}
        </View>
      )}
    </View>
  )
}

// ============================================================
// 5. Draftsman's Angle Craft
// ============================================================

function wedgePath(cx: number, cy: number, r: number, baseDeg: number, sweepDeg: number): string {
  const steps = Math.max(8, Math.ceil(sweepDeg / 6))
  let d = `M ${cx.toFixed(1)} ${cy.toFixed(1)}`
  for (let i = 0; i <= steps; i++) {
    const rad = ((baseDeg + (sweepDeg * i) / steps) * Math.PI) / 180
    d += ` L ${(cx + Math.cos(rad) * r).toFixed(1)} ${(cy - Math.sin(rad) * r).toFixed(1)}`
  }
  return d + ' Z'
}

function AngleCraft({
  test,
  beside,
  maxW,
  maxH,
  difficulty,
  large,
  evaluation,
  c,
  onCta,
  onCommit,
}: {
  test: AngleTest
  beside: boolean
  maxW: number
  maxH: number
  difficulty: PerfectRound['difficulty']
  large: boolean
  evaluation: AngleEvaluation | null
  c: Copy
  onCta: (s: { label: string; disabled: boolean; action: () => void } | null) => void
  onCommit: (move: PerfectMove, ev: TestEvaluation) => void
}) {
  const nudge = useNudge()
  const [angleDeg, setAngleDeg] = useState(test.startDeg)
  const angleRef = useRef(angleDeg)
  angleRef.current = angleDeg

  // Budget the entire 44 px nudge row and both 6 px gaps before sizing
  // the slate. Moving the label left of the sample keeps every arm visible.
  const sideW = clampN(Math.round(maxW / 3), 96, 176)
  const refH = beside ? Math.min(sideW + 42, maxH) : clampN(Math.round(maxH * (maxH < 340 ? .235 : .28)), 64, 126)
  const boardSize = beside ? Math.min(maxW-sideW-6, maxH-50, 286)
    : Math.max(110, Math.min(maxW - 8, maxH - refH - 56, 286))
  const refW = beside ? sideW : Math.min(maxW - 8, Math.max(246,boardSize))
  const inner = Math.round(boardSize * INNER_FRAC)
  const off = Math.round(boardSize * INNER_OFFSET)

  const innerRef = useRef(inner)
  const lockedRef = useRef(!!evaluation)
  innerRef.current = inner
  lockedRef.current = !!evaluation

  const updateFromPointer = (px: number, py: number) => {
    if (lockedRef.current) return
    const cx = innerRef.current * 0.5
    const cy = innerRef.current * 0.5
    const dx = px - cx
    const dy = -(py - cy) // mathematical CCW angle
    if (Math.hypot(dx, dy) < 12) return
    const ptrDeg = ((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360
    let delta = ((ptrDeg - test.playerBaseDeg) % 360 + 360) % 360
    // Clamp smoothly without wrap-around jump across 180°..360°
    if (delta > 179) {
      delta = delta > 270 ? 1 : 179
    }
    setAngleDeg(Math.round(clampN(delta, 1, 179)))
  }

  const {surface,pan} = useAdjustment(updateFromPointer,inner)

  const lock = () => {
    const move: PerfectMove = { kind: 'angle', angleDeg: angleRef.current }
    const ev = evaluateAngle(test, move, difficulty)
    onCommit(move, ev)
  }

  useEffect(() => {
    if (evaluation) onCta(null)
    else onCta({ label: c.lockAngle, disabled: false, action: lock })
  }, [evaluation])

  const refCx = beside ? refW * .5 - 2 : refW * .68
  const refCy = refH * (beside ? .635 : .52)
  const refR = beside ? Math.min(refW * .38,refH * .27) : Math.min(boardSize, refH) * .36
  const refBaseRad = (test.referenceBaseDeg * Math.PI) / 180
  const refArmRad = ((test.referenceBaseDeg + test.targetDeg) * Math.PI) / 180

  const cx = inner * 0.5
  const cy = inner * 0.5
  const armR = inner * 0.42
  const baseRad = (test.playerBaseDeg * Math.PI) / 180
  const curRad = ((test.playerBaseDeg + angleDeg) * Math.PI) / 180
  const tgtRad = ((test.playerBaseDeg + test.targetDeg) * Math.PI) / 180

  const knobX = cx + Math.cos(curRad) * armR
  const knobY = cy - Math.sin(curRad) * armR

  return (
    <View style={{ alignItems: 'center', flexDirection:beside?'row':'column', gap: 6 }}>
      {/* Reference Bevel Card (no degrees shown before reveal) */}
      <View
        testID="angle-ref"
        style={{
          width: refW,
          height: refH,
          borderRadius: 16,
          backgroundColor: navy,
          borderWidth: 2,
          borderColor: '#FFDA72',
          overflow: 'hidden',
          boxShadow: '0 4px 12px rgba(7,21,47,0.32)',
        }}
      >
        <Canvas style={{ width: refW, height: refH }} pointerEvents="none">
          <Path
            path={wedgePath(refCx, refCy, refR * 0.72, test.referenceBaseDeg, test.targetDeg)}
            color="rgba(255,194,26,0.28)"
          />
          <Line
            p1={vec(refCx, refCy)}
            p2={vec(refCx + Math.cos(refBaseRad) * refR, refCy - Math.sin(refBaseRad) * refR)}
            color="#FFF4D1"
            style="stroke"
            strokeWidth={4}
            strokeCap="round"
          />
          <Line
            p1={vec(refCx, refCy)}
            p2={vec(refCx + Math.cos(refArmRad) * refR, refCy - Math.sin(refArmRad) * refR)}
            color={gold}
            style="stroke"
            strokeWidth={4}
            strokeCap="round"
          />
          <Circle cx={refCx} cy={refCy} r={6} color={gold} />
        </Canvas>
        <View style={{ position: 'absolute', left: 6, top: 0, bottom: beside ? refH-48 : 0, width: beside ? refW-16 : refW*.42, ...center }}>
          <T title size={15} color="#B8D4F5">
            {evaluation ? `${c.targetChip} ${test.targetDeg}°` : c.targetChip}
          </T>
        </View>
      </View>

      <View style={{ alignItems: 'center', gap: 6 }}>
      {/* Main Draggable Slate Caliper */}
      <View
        testID="angle-board"
        style={{
          width: boardSize,
          height: boardSize,
          borderRadius: 12,
          overflow: 'hidden',
          boxShadow: '0 8px 18px rgba(7,21,47,0.34)',
        }}
      >
        <Pic name="games/slate" size={boardSize} style={{ position: 'absolute' }} />
        <GestureDetector gesture={pan} touchAction="none">
          <View
            ref={surface} testID="angle-pad"
            accessible
            accessibilityRole="adjustable"
            accessibilityLabel={c.titles.angle}
            accessibilityValue={{ min: 1, max: 179, now: angleDeg }}
            {...adjustable(angleDeg,1,179,1,setAngleDeg,!!evaluation)}
            collapsable={false}
            style={{ position: 'absolute', left: off, top: off, width: inner, height: inner }}
          >
            <Canvas style={{ width: inner, height: inner }} pointerEvents="none">
              <Path
                path={wedgePath(cx, cy, armR * 0.68, test.playerBaseDeg, angleDeg)}
                color="rgba(255,194,26,0.22)"
              />
              <Line
                p1={vec(cx, cy)}
                p2={vec(cx + Math.cos(baseRad) * armR, cy - Math.sin(baseRad) * armR)}
                color="#FFF8E7"
                style="stroke"
                strokeWidth={5}
                strokeCap="round"
              />
              <Line
                p1={vec(cx, cy)}
                p2={vec(knobX, knobY)}
                color={mint}
                style="stroke"
                strokeWidth={5}
                strokeCap="round"
              />
              {evaluation && (
                <Path
                  path={`M ${cx.toFixed(1)} ${cy.toFixed(1)} L ${(cx + Math.cos(tgtRad) * armR).toFixed(1)} ${(cy - Math.sin(tgtRad) * armR).toFixed(1)}`}
                  color={gold}
                  style="stroke"
                  strokeWidth={3}
                  strokeCap="round"
                >
                  <DashPathEffect intervals={[7, 5]} />
                </Path>
              )}
              <Circle cx={cx} cy={cy} r={8} color={gold} />
              <Circle cx={cx} cy={cy} r={3.5} color={ink} />
              {!evaluation && (
                <>
                  <Circle cx={knobX} cy={knobY} r={14} color={ink} />
                  <Circle cx={knobX} cy={knobY} r={11} color={gold} />
                </>
              )}
            </Canvas>
          </View>
        </GestureDetector>
      </View>

      {/* Keep the caliper in place when the adjustments turn into the readout. */}
      {evaluation ? (
        <View style={{height:44,...center}}>
          <View style={{backgroundColor:navy,borderRadius:10,paddingHorizontal:14,paddingVertical:5}}>
            <T title size={16} color={gold}>{c.yoursChip} {Math.round(evaluation.guessDeg)}°</T>
          </View>
        </View>
      ) : (
        <View style={{ ...row, gap: 10 }}>
          <Tap quiet
            testID="angle-dec"
            label={c.decAngle}
            onPress={() => { nudge(); setAngleDeg((d) => clampN(d - 1, 1, 179)) }}
            style={{ width: 44, height: 44, ...center }}
          >
            <IconFace size={40}>
              <T title size={large ? 19 : 22} color={white} style={{ lineHeight: 24 }}>
                −
              </T>
            </IconFace>
          </Tap>
          <View
            style={{
              minWidth: 74,
              backgroundColor: navy,
              borderRadius: 10,
              paddingHorizontal: 10,
              paddingVertical: 6,
              borderWidth: 1,
              borderColor: '#48688D',
              ...center,
            }}
          >
            <T title size={17} color={gold} testID="angle-nudge">
              ±1°
            </T>
          </View>
          <Tap quiet
            testID="angle-inc"
            label={c.incAngle}
            onPress={() => { nudge(); setAngleDeg((d) => clampN(d + 1, 1, 179)) }}
            style={{ width: 44, height: 44, ...center }}
          >
            <IconFace size={40}>
              <T title size={large ? 19 : 22} color={white} style={{ lineHeight: 24 }}>
                +
              </T>
            </IconFace>
          </Tap>
        </View>
      )}
      </View>
    </View>
  )
}
