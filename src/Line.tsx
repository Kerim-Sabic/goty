import React, { useLayoutEffect, useEffect, useMemo, useRef, useState } from 'react'
import { Platform, Text, View } from 'react-native'
import { Canvas, Circle, CornerPathEffect, DashPathEffect, Line as SkiaLine, Path, RoundedRect } from '@shopify/react-native-skia'
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler'
import { scheduleOnRN } from 'react-native-worklets'
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated'
import { LinearGradient } from 'expo-linear-gradient'
import type { Locale, Mode } from '../packages/game-core/common'
import {
  clearPath,
  extendPathToCell,
  isPathComplete,
  nextWaypointIndex,
  stepDirection,
  undoStep,
  type LineMoves,
  type LineRound,
} from '../packages/game-core/line'
import {
  beginStroke,
  canRestore,
  ghostTrail,
  restoreAfterClear,
  trackStroke,
  type LineRestore,
  type LineStroke,
} from '../packages/game-core/lineTrail'
import { lineAdvice, strokeCells, strokeRecovery, type GridPoint, type LineAdvice } from '../packages/game-core/lineCoach'
import type { PlayProps } from './play'
import { Back, navy } from './Chrome'
import { fx } from './sound'
import { useStrokeCue } from './roundCues'
import {ArrowFace, Pic, Sky, T, Tap, center, fill, gold, ink, mint, row, spread, useScreen, white } from './ui'

const INNER_OFFSET = 62 / 1024 // matches art/games/build.py 900x900 inner area on 1024x1024 slate
const INNER_FRAC = 900 / 1024
const CHALK_TIP_X = 0.09 // measured on assets/games/chalk.webp (512x512)
const CHALK_TIP_Y = 0.902

type Copy = {
  title: string
  back: string
  calm: string
  par: (s: number) => string
  target: (n: number) => string
  modes: Record<Mode, string>
  undo: string
  clear: string
  up: string
  down: string
  left: string
  right: string
  startHint: (k: number) => string
  nextHint: (n: number) => string
  wallHint: string
  orderHint: (n: number) => string
  leftHint: (left: number) => string
  doneHint: string
  boardLabel: (filled: number, total: number, next: number) => string
  undoLabel: string
  clearLabel: string
  restore: (n: number) => string
  restoreLabel: (n: number) => string
  cutHint: (n: number) => string
  clearedHint: string
}

const COPY: Record<Locale, Copy> = {
  en: {
    title: 'One Line',
    back: 'Back',
    calm: 'Calm',
    par: (s) => `Par ${s}s`,
    target: (n) => `Beat ${n}`,
    modes: { daily: 'Daily', endless: 'Endless', duel: 'Duel', war: 'War' },
    undo: 'Undo',
    clear: 'Clear',
    up: 'Move up',
    down: 'Move down',
    left: 'Move left',
    right: 'Move right',
    startHint: (k) => `One line · 1 → ${k}`,
    nextHint: (n) => `Next #${n}`,
    wallHint: 'Wall blocks that edge',
    orderHint: (n) => `Hit #${n} next`,
    leftHint: (left) => `${left} left — drag back`,
    doneHint: 'Line complete!',
    boardLabel: (filled, total, next) => `One Line board, ${filled} of ${total} squares filled, next number ${next}`,
    undoLabel: 'Undo last step',
    clearLabel: 'Clear line back to 1',
    restore: (n) => `Restore ${n}`,
    restoreLabel: (n) => `Restore ${n} cut squares`,
    cutHint: (n) => `Cut ${n} · tap Restore`,
    clearedHint: 'Cleared · tap Restore',
  },
  bs: {
    title: 'Jedna linija',
    back: 'Nazad',
    calm: 'Bez sata',
    par: (s) => `Cilj ${s}s`,
    target: (n) => `Nadmaši ${n}`,
    modes: { daily: 'Dnevna', endless: 'Bez kraja', duel: 'Dvoboj', war: 'Rat' },
    undo: 'Nazad',
    clear: 'Obriši',
    up: 'Gore',
    down: 'Dolje',
    left: 'Lijevo',
    right: 'Desno',
    startHint: (k) => `Jedna linija · 1 → ${k}`,
    nextHint: (n) => `Sljedeći #${n}`,
    wallHint: 'Zid blokira taj prolaz',
    orderHint: (n) => `Prvo #${n}`,
    leftHint: (left) => `Još ${left} — vrati se`,
    doneHint: 'Linija gotova!',
    boardLabel: (filled, total, next) => `Tabla Jedna linija, ${filled} od ${total} polja, sljedeći broj ${next}`,
    undoLabel: 'Poništi zadnji korak',
    clearLabel: 'Obriši liniju na 1',
    restore: (n) => `Vrati ${n}`,
    restoreLabel: (n) => `Vrati odsječeni dio (${n})`,
    cutHint: (n) => `Odsječeno ${n} · Vrati ih`,
    clearedHint: 'Obrisano · Vrati liniju',
  },
  hr: {
    title: 'Jedna crta',
    back: 'Natrag',
    calm: 'Bez sata',
    par: (s) => `Cilj ${s}s`,
    target: (n) => `Nadmaši ${n}`,
    modes: { daily: 'Dnevna', endless: 'Bez kraja', duel: 'Dvoboj', war: 'Rat' },
    undo: 'Natrag',
    clear: 'Očisti',
    up: 'Gore',
    down: 'Dolje',
    left: 'Lijevo',
    right: 'Desno',
    startHint: (k) => `Jedna crta · 1 → ${k}`,
    nextHint: (n) => `Sljedeći #${n}`,
    wallHint: 'Zid blokira taj prolaz',
    orderHint: (n) => `Prvo #${n}`,
    leftHint: (left) => `Još ${left} — vrati se`,
    doneHint: 'Crta gotova!',
    boardLabel: (filled, total, next) => `Ploča Jedna crta, ${filled} od ${total} polja, sljedeći broj ${next}`,
    undoLabel: 'Poništi zadnji korak',
    clearLabel: 'Očisti crtu na 1',
    restore: (n) => `Vrati ${n}`,
    restoreLabel: (n) => `Vrati odrezani dio (${n})`,
    cutHint: (n) => `Odrezano ${n} · Vrati ih`,
    clearedHint: 'Očišćeno · Vrati crtu',
  },
  sr: {
    title: 'Једна линија',
    back: 'Назад',
    calm: 'Без сата',
    par: (s) => `Циљ ${s}s`,
    target: (n) => `Надмаши ${n}`,
    modes: { daily: 'Дневна', endless: 'Без краја', duel: 'Двобој', war: 'Рат' },
    undo: 'Корак назад',
    clear: 'Обриши',
    up: 'Горе',
    down: 'Доле',
    left: 'Лево',
    right: 'Десно',
    startHint: (k) => `Једна линија · 1 → ${k}`,
    nextHint: (n) => `Следећи #${n}`,
    wallHint: 'Зид блокира тај пролаз',
    orderHint: (n) => `Прво #${n}`,
    leftHint: (left) => `Још ${left} — врати се`,
    doneHint: 'Линија готова!',
    boardLabel: (filled, total, next) => `Табла Једна линија, ${filled} од ${total} поља, следећи број ${next}`,
    undoLabel: 'Поништи последњи корак',
    clearLabel: 'Обриши линију на 1',
    restore: (n) => `Врати ${n}`,
    restoreLabel: (n) => `Врати одсечени део (${n})`,
    cutHint: (n) => `Одсечено ${n} · Врати их`,
    clearedHint: 'Обрисано · Врати линију',
  },
}

function formatClock(ms: number): string {
  const sec = Math.max(0, Math.floor(ms / 1000))
  const m = Math.floor(sec / 60)
  const s = sec % 60
  return `${m}:${String(s).padStart(2, '0')}`
}

type Props = PlayProps<LineRound, LineMoves> & { localCoach?:boolean }

const GUIDE = {
  en: { hint:'Hint', rewind:'Rewind', fill:'Fill every square', cut:'Go back', try:'Try undoing a turn', move:'Try', stuck:'No way through' },
  bs: { hint:'Pomoć', rewind:'Vrati', fill:'Popuni sva polja', cut:'Vrati se', try:'Poništi korak', move:'Probaj', stuck:'Nema prolaza' },
  hr: { hint:'Pomoć', rewind:'Vrati', fill:'Popuni sva polja', cut:'Vrati se', try:'Poništi korak', move:'Pokušaj', stuck:'Nema prolaza' },
  sr: { hint:'Помоћ', rewind:'Врати', fill:'Попуни сва поља', cut:'Врати се', try:'Поништи корак', move:'Пробај', stuck:'Нема пролаза' },
}

// Only the contact mark expands. The stroke and chalk move to the accepted
// cell immediately, including a cut or restore while a previous mark is fading.
const ContactMark = React.memo(function ContactMark({ head, x, y, size, numbered, solved, delay }: {
  head: number; x: number; y: number; size: number; numbered: boolean; solved: boolean; delay?:number
}) {
  const age = useSharedValue(1)
  useEffect(() => {
    age.value = delay===undefined ? 0 : -1
    const pulse = withTiming(1, { duration: solved ? (delay===undefined ? 320 : 185) : 165, easing: Easing.out(Easing.quad) })
    age.value = delay===undefined ? pulse : withDelay(delay,pulse)
  }, [age, head, solved, delay])
  const motion = useAnimatedStyle(() => {
    const t = Math.max(0,age.value)
    const start = numbered ? .7 : .4
    return { opacity: age.value<0 ? 0 : (1-t*t) * (solved ? 1 : .78), transform: [{ scale: start + (1-start)*t }] }
  })
  return <Animated.View pointerEvents="none" testID={delay===undefined?'line-pulse':'line-echo-'+head} style={[{
    position:'absolute', left:x-size/2, top:y-size/2, width:size, height:size,
    borderRadius:size/2, borderWidth:solved ? 3 : 2, borderColor:solved ? '#FFF4AD' : '#92F7DD',
  }, motion]}/>
})

function LineBoard({ round, mode, locale, target, exit, finish, progress, localCoach }: Props) {
  const { w, h, reduced, large, calm: shellCalm } = useScreen()
  const pencil = useStrokeCue()
  const isCalm = round.calm
  const hideClock = shellCalm || isCalm
  const c = COPY[locale] ?? COPY.en
  const guide = GUIDE[locale]
  const coach = localCoach===true && mode==='endless' && round.mode==='endless' && target===undefined && !progress
  const [advice, advise] = useState<LineAdvice|null>(null)
  const compact = h < 755
  const tight = w < 360
  const total = round.rows * round.cols
  const endCell = round.waypoints[round.waypoints.length - 1]
  const k = round.waypoints.length

  const [path, setPath] = useState<number[]>(() => clearPath(round))
  const [dragging, setDragging] = useState(false)
  const [solved, setSolved] = useState(false)
  const [hint, setHint] = useState<string>(() => c.startHint(k))
  const [hintTone, setHintTone] = useState<'normal' | 'warn' | 'done'>('normal')
  const [elapsedMs, setElapsedMs] = useState(0)
  const [stageH, setStageH] = useState(() => Math.max(260, h - (compact ? 210 : 246)))
  // The player's own line from before a cut of 3+ squares or a Clear.
  const [restore, setRestore] = useState<LineRestore | null>(null)

  const pathRef = useRef<number[]>(path)
  const solvedRef = useRef(false)
  const finishedRef = useRef(false)
  const startedRef = useRef<number>(Date.now())
  const finishTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const lastDrawSfxRef = useRef(0)
  const lastMissSfxRef = useRef(0)
  const lastWpRef = useRef(1)
  const strokeRef = useRef<LineStroke | null>(null)
  const restoreRef = useRef<LineRestore | null>(null)
  const finishRef = useRef(finish)
  finishRef.current = finish

  const wpMap = useMemo(() => {
    const map = new Map<number, number>()
    round.waypoints.forEach((cell, i) => map.set(cell, i))
    return map
  }, [round.waypoints])

  const visitedSet = useMemo(() => new Set(path), [path])
  const nextWpIdx = useMemo(() => nextWaypointIndex(round, path), [round, path])
  const head = path[path.length - 1] ?? round.waypoints[0]
  const rewind = coach && advice ? path.length-advice.keep : 0
  const marked = coach && advice ? (rewind ? path[advice.keep-1] : advice.next) : undefined
  const earlyEnd = head === endCell && path.length < total
  const restorable = !solved && canRestore(restore, path) ? restore : null

  function offerRestore(next: LineRestore | null) {
    restoreRef.current = next
    setRestore(next)
  }

  useEffect(() => {
    return () => {
      if (finishTimerRef.current) clearTimeout(finishTimerRef.current)
    }
  }, [])

  // Live timer ONLY when not in Calm mode and not solved yet.
  useEffect(() => {
    if (hideClock || solved) return
    const timer = setInterval(() => {
      if (!solvedRef.current) setElapsedMs(Date.now() - startedRef.current)
    }, 200)
    return () => clearInterval(timer)
  }, [hideClock, solved])

  // In a shallow web viewport keep the whole playable grid in reach.
  const split = w >= 550 && h < 530
  const panel = Math.max(264, Math.min(338, w - h))
  const inset = Math.max(0, Math.floor((w - h - panel) / 2))
  const rail = split ? { width: panel, alignSelf: 'flex-end' as const, marginRight: inset } : {}
  const stack = split && (h >= 290 || panel < 288)
  const maxBoardW = w - (compact ? 18 : 26)
  const boardSize = split ? Math.floor(Math.min(w - panel - 2 * inset, h)) - 12
    : Math.floor(Math.max(230, Math.min(maxBoardW, stageH - 8, 520)))
  const innerOffset = Math.round(boardSize * INNER_OFFSET)
  const innerSize = Math.floor(boardSize * INNER_FRAC)
  const cellSize = innerSize / round.cols
  const gridHeight = cellSize * round.rows
  const gridTopOffset = Math.round((innerSize - gridHeight) / 2)

  function centerOf(cell: number) {
    const r = Math.floor(cell / round.cols)
    const col = cell % round.cols
    return {
      x: (col + 0.5) * cellSize,
      y: gridTopOffset + (r + 0.5) * cellSize,
    }
  }

  function applyResult(res: ReturnType<typeof extendPathToCell>) {
    if (solvedRef.current) return
    if (res.action === 'noop') return

    advise(null)
    if (res.action === 'blocked') {
      pencil.cancel()
      const now = performance.now()
      if (now - lastMissSfxRef.current > 280) {
        lastMissSfxRef.current = now
        fx('miss', 1.0)
      }
      const curNext = Math.min(k, nextWaypointIndex(round, pathRef.current) + 1)
      if (pathRef.current[pathRef.current.length - 1] === endCell && pathRef.current.length < total) {
        setHint(c.leftHint(total - pathRef.current.length))
      } else if (res.blockedReason === 'wall') {
        setHint(c.wallHint)
      } else if (res.blockedReason === 'order') {
        setHint(c.orderHint(curNext))
      } else {
        setHint(guide.stuck)
      }
      setHintTone('warn')
      return
    }

    pathRef.current = res.path
    setPath(res.path)
    if (strokeRef.current) strokeRef.current = trackStroke(strokeRef.current, res.path)
    if (restoreRef.current) offerRestore(null)

    const wpCount = nextWaypointIndex(round, res.path)
    if (wpCount !== lastWpRef.current) {
      lastWpRef.current = wpCount
      progress?.(wpCount)
    }

    const complete = isPathComplete(round, res.path)
    if (complete) {
      pencil.cancel()
      solvedRef.current = true
      setSolved(true)
      setDragging(false)
      setElapsedMs(Date.now() - startedRef.current)
      setHint(c.doneHint)
      setHintTone('done')
      // The solve rings here. The score has its own landing on Results.
      fx('great-hit', 1.0)
      const finalPath = [...res.path]
      finishTimerRef.current = setTimeout(() => {
        if (finishedRef.current) return
        finishedRef.current = true
        finishRef.current({ path: finalPath })
      }, reduced ? 120 : 380)
      return
    }

    const now = performance.now()
    if (res.action === 'backtrack') {
      pencil.cancel()
      fx('back', 1.08)
      setHintTone('normal')
      setHint(c.nextHint(Math.min(k, wpCount + 1)))
      return
    }

    const hitWaypoint = res.added.some((cell) => wpMap.has(cell))
    if (hitWaypoint) {
      fx('good-hit', 0.92 + (wpCount / k) * 0.28)
    } else if (now - lastDrawSfxRef.current > 400) {
      lastDrawSfxRef.current = now
      pencil.draw(0.96 + (res.path.length / total) * 0.14)
      if (!activeStroke.current) pencil.lift()
    } else {
      fx('score-tick', 0.85 + (res.path.length / total) * 0.45)
    }

    const newHead = res.path[res.path.length - 1]
    if (newHead === endCell && res.path.length < total) {
      setHint(c.leftHint(total - res.path.length))
      setHintTone('warn')
    } else {
      setHint(c.nextHint(Math.min(k, wpCount + 1)))
      setHintTone('normal')
    }
  }

  const boardRef = useRef<React.ComponentRef<typeof View>>(null)
  const activeStroke = useRef(false)
  const sample = useRef<GridPoint|null>(null)
  const release = useRef<GridPoint|null>(null)
  const gridRef = useRef<React.ComponentRef<typeof View>>(null)
  function handlePointer(x: number, y: number, isBegin: boolean) {
    if (solvedRef.current) return
    if (isBegin) {
      activeStroke.current = true
      strokeRef.current = beginStroke(pathRef.current)
    }
    if (!activeStroke.current) return
    const point = { x:x/cellSize, y:(y-gridTopOffset)/cellSize }
    if (isBegin) setDragging(true)
    const cells = strokeCells(round,pathRef.current[pathRef.current.length-1],isBegin ? null : sample.current,point)
    sample.current=point
    for (const cell of cells) {
      const res=extendPathToCell(round,pathRef.current,cell)
      applyResult(res)
      if (res.action==='blocked' || solvedRef.current) break
    }
  }

  function finalize(canceled:boolean,x:number,y:number) {
    const end=Platform.OS==='web' ? release.current : {x,y}
    release.current=null
    if (!canceled && end && activeStroke.current) handlePointer(end.x,end.y,false)
    handleEnd(canceled)
  }

  function handleEnd(interrupted: boolean | Event = true) {
    if (interrupted) pencil.cancel()
    else pencil.lift()
    activeStroke.current=false
    sample.current=null
    release.current=null
    setDragging(false)
    const stroke = strokeRef.current
    strokeRef.current = null
    if (!stroke || solvedRef.current) return
    const offer = strokeRecovery(stroke, pathRef.current, !!interrupted)
    if (offer) {
      offerRestore(offer)
      setHint(c.cutHint(offer.restored))
      setHintTone('warn')
    }
  }

  // Keep every filled cell. A pointer from the old grid cannot backtrack
  // across the new one until the player puts a finger down again.
  useLayoutEffect(() => {
    if (activeStroke.current) handleEnd()
  }, [w, h, stageH, boardSize])

  useLayoutEffect(() => {
    if (Platform.OS !== 'web') return
    const board = boardRef.current as unknown as HTMLElement | null
    // Keep a drag on the slate from consuming the next control's click.
    // The handler is scoped to this board so buttons and page scroll keep
    // their ordinary touch behaviour.
    const draw = (e: TouchEvent) => { if (e.cancelable) e.preventDefault() }
    // Capture the actual lift before the gesture library drops its pointer.
    let pointer:number|undefined
    const up = (e:PointerEvent) => {
      const grid=gridRef.current as unknown as HTMLElement|null
      if (!grid || e.pointerId!==pointer) return
      pointer=undefined
      const b=grid.getBoundingClientRect()
      release.current={x:e.clientX-b.left,y:e.clientY-b.top}
    }
    const down = (e:PointerEvent) => {
      release.current=null
      if (pointer!==undefined && activeStroke.current) handleEnd()
      pointer=e.isPrimary && board?.contains(e.target as Node) ? e.pointerId : undefined
    }
    const cancel = (e:PointerEvent) => {
      if (e.pointerId!==pointer) return
      pointer=undefined
      if (activeStroke.current) handleEnd()
    }
    window.addEventListener('pointerup',up,true)
    window.addEventListener('pointerdown',down,true)
    window.addEventListener('pointercancel',cancel,true)
    board?.addEventListener('touchmove', draw, { passive: false })
    window.addEventListener('resize', handleEnd)
    return () => {
      window.removeEventListener('pointerup',up,true)
      window.removeEventListener('pointerdown',down,true)
      window.removeEventListener('pointercancel',cancel,true)
      board?.removeEventListener('touchmove', draw)
      window.removeEventListener('resize', handleEnd)
    }
  }, [])

  function handleUndo() {
    if (solvedRef.current) return
    advise(null)
    const offer = restoreRef.current
    if (canRestore(offer, pathRef.current)) {
      // Undo after a cut undoes the cut: the same squares, in the same order.
      const next = [...offer.line]
      pathRef.current = next
      setPath(next)
      offerRestore(null)
      const wpCount = nextWaypointIndex(round, next)
      lastWpRef.current = wpCount
      progress?.(wpCount)
      pencil.draw(1.04)
      pencil.lift()
      const newHead = next[next.length - 1]
      if (newHead === endCell && next.length < total) {
        setHint(c.leftHint(total - next.length))
        setHintTone('warn')
      } else {
        setHint(c.nextHint(Math.min(k, wpCount + 1)))
        setHintTone('normal')
      }
      return
    }
    if (pathRef.current.length <= 1) return
    pencil.cancel()
    const next = undoStep(round, pathRef.current)
    pathRef.current = next
    setPath(next)
    if (restoreRef.current) offerRestore(null)
    const wpCount = nextWaypointIndex(round, next)
    lastWpRef.current = wpCount
    progress?.(wpCount)
    fx('back', 1.05)
    setHint(c.nextHint(Math.min(k, wpCount + 1)))
    setHintTone('normal')
  }

  function handleClear() {
    if (solvedRef.current || pathRef.current.length <= 1) return
    advise(null)
    const before = pathRef.current
    pencil.cancel()
    const next = clearPath(round)
    pathRef.current = next
    setPath(next)
    lastWpRef.current = 1
    progress?.(1)
    fx('back', 0.9)
    const offer = restoreAfterClear(before, next)
    offerRestore(offer)
    setHint(offer ? c.clearedHint : c.startHint(k))
    setHintTone('normal')
  }

  function coachStep() {
    if (!coach || solvedRef.current || activeStroke.current || pathRef.current!==path) return
    if (rewind && advice) {
      const cut=path.slice(0,advice.keep)
      applyResult({action:'backtrack',path:cut,removed:path.slice(advice.keep),added:[]})
      offerRestore(restoreAfterClear(path,cut,1))
      return
    }
    const result=lineAdvice(round,path)
    advise(result)
    setHintTone(result && result.keep===path.length ? 'normal' : 'warn')
    if (!result) return setHint(guide.try)
    if (result.keep<path.length) return setHint(guide.cut+' · '+(path.length-result.keep))
    const delta=result.next-head
    setHint(guide.move+' · '+(delta===1?c.right:delta===-1?c.left:delta>0?c.down:c.up))
  }

  const pan = usePanGesture({
    minDistance: 0,
    maxPointers: 1,
    onBegin: (e) => {
      if (e.numberOfPointers>1) return
      scheduleOnRN(handlePointer, e.x, e.y, true)
    },
    onUpdate: (e) => {
      if (e.numberOfPointers>1) scheduleOnRN(handleEnd,true)
      else scheduleOnRN(handlePointer, e.x, e.y, false)
    },
    onFinalize: (e) => {
      scheduleOnRN(finalize, e.canceled, e.x, e.y)
    },
  })

  const actionsRef = useRef({ applyResult, handleUndo, handleClear })
  actionsRef.current = { applyResult, handleUndo, handleClear }

  // Keyboard support on web (Arrow/WASD to draw or backtrack, Backspace/Z undo, Esc/R clear).
  useLayoutEffect(() => {
    if (Platform.OS !== 'web') return
    const onKey = (e: KeyboardEvent) => {
      if (solvedRef.current || activeStroke.current || e.ctrlKey || e.altKey || e.metaKey || e.isComposing) return
      const tag = (e.target as HTMLElement | null)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      const key = e.key
      if (key === 'ArrowUp' || key === 'w' || key === 'W') {
        e.preventDefault()
        actionsRef.current.applyResult(stepDirection(round, pathRef.current, -1, 0))
      } else if (key === 'ArrowDown' || key === 's' || key === 'S') {
        e.preventDefault()
        actionsRef.current.applyResult(stepDirection(round, pathRef.current, 1, 0))
      } else if (key === 'ArrowLeft' || key === 'a' || key === 'A') {
        e.preventDefault()
        actionsRef.current.applyResult(stepDirection(round, pathRef.current, 0, -1))
      } else if (key === 'ArrowRight' || key === 'd' || key === 'D') {
        e.preventDefault()
        actionsRef.current.applyResult(stepDirection(round, pathRef.current, 0, 1))
      } else if (key === 'Backspace' || key === 'z' || key === 'Z') {
        e.preventDefault()
        actionsRef.current.handleUndo()
      } else if (key === 'Escape' || key === 'Delete' || key === 'r' || key === 'R') {
        e.preventDefault()
        actionsRef.current.handleClear()
      }
    }
    window.addEventListener('blur', handleEnd)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('blur', handleEnd)
      window.removeEventListener('keydown', onKey)
    }
  }, [round])

  const pathD = useMemo(() => {
    if (path.length < 2) return ''
    const parts: string[] = []
    for (let i = 0; i < path.length; i++) {
      const p = centerOf(path[i])
      parts.push(`${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    }
    return parts.join(' ')
  }, [path, cellSize, gridTopOffset, round.cols])

  const ghostD = useMemo(() => {
    if (!restorable) return ''
    return ghostTrail(restorable)
      .map((cell, i) => {
        const p = centerOf(cell)
        return `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`
      })
      .join(' ')
  }, [restorable, cellSize, gridTopOffset, round.cols])

  const headCenter = centerOf(head)
  const chalkSize = Math.round(Math.max(48, Math.min(82, cellSize * 1.18)))
  const chalkActive = dragging && !reduced && !hideClock && !solved
  const chalkLeft = chalkActive
    ? innerOffset + headCenter.x - chalkSize * CHALK_TIP_X
    : boardSize - chalkSize * 0.78
  const restingTop = boardSize - chalkSize * 0.8
  const chalkTop = chalkActive
    ? innerOffset + headCenter.y - chalkSize * CHALK_TIP_Y
    : split ? Math.min(restingTop, (boardSize + h) / 2 - chalkSize - 2) : restingTop

  const cellPad = Math.max(2, Math.round(cellSize * 0.065))
  const badgeSize = Math.round(Math.max(24, Math.min(46, cellSize * 0.62)))
  const badgeFont = Math.round(Math.max(15, Math.min(22, badgeSize * 0.54)))
  const lineColor = solved ? gold : '#C5F4E8'
  const lineGlow = solved ? 'rgba(255,194,26,0.42)' : 'rgba(86,225,193,0.18)'
  const numbered = wpMap.has(head)
  const wallStroke = Math.max(5, Math.round(cellSize * 0.14))

  const nextNumber = Math.min(k, nextWpIdx + 1)
  const parSeconds = Math.round(round.parTimeMs / 1000)

  const clock = (
    <View
      testID="line-clock"
      style={{
        ...center,
        minWidth: isCalm ? 72 : 66,
        paddingHorizontal: 9,
        paddingVertical: 4,
        borderRadius: 12,
        borderWidth: 1.5,
        borderColor: isCalm ? mint : gold,
        backgroundColor: isCalm ? '#0A473A' : '#101A2BE0',
      }}
    >
      <T title size={15} color={isCalm ? '#CFFCEB' : white} lines={1}>
        {isCalm ? c.calm : hideClock ? ({en:'Speed',bs:'Brzina',hr:'Brzina',sr:'Брзина'})[locale] : formatClock(elapsedMs)}
      </T>
    </View>
  )

  return (
    <View testID="line" style={{ flex: 1, backgroundColor: navy }}>
      <Sky phase="noon" />
      <LinearGradient
        colors={['#091B36CC', '#0D203BE6', '#0A1930F8']}
        locations={[0, 0.45, 1]}
        style={fill}
        pointerEvents="none"
      />

      {/* Top HUD */}
      <View
        style={{
          ...rail,
          ...spread,
          paddingHorizontal: 12,
          ...(split ? { paddingRight: 56 } : {}),
          paddingTop: split ? Math.max(6, (h - 290) / 2) : compact ? 6 : 12,
          paddingBottom: compact ? 4 : 6,
        }}
      >
        <Tap label={c.back} testID="line-exit" onPress={exit} style={{ ...center, width: 44, height: 44 }}>
          <ArrowFace/>
        </Tap>

        <View style={{ alignItems: 'center', flex: 1, paddingHorizontal: 4 }}>
          <T
            title
            size={split && large ? 19 : large || compact ? 20 : 24}
            color={white}
            lines={1}
            style={{ textShadowColor: ink, textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 3 }}
          >
            {c.title}
          </T>
          <T size={15} color="#BFE0FF" lines={1}>
            {(!isCalm && (tight || large)) ? '' : c.modes[mode] + ' · '}{round.rows}×{round.cols}
            {!isCalm ? ` · ${c.par(parSeconds)}` : ''}
          </T>
        </View>

        {!split && clock}
      </View>

      {/* Progress / target strip */}
      <View
        style={{
          ...rail,
          ...row,
          gap: split ? 5 : 8,
          paddingHorizontal: split ? 5 : 14,
          paddingBottom: compact ? 4 : 6,
          flexWrap: 'wrap',
        }}
      >
        {split && clock}
        <View
          testID="line-progress"
          style={{
            backgroundColor: '#132C4E',
            borderRadius: 10,
            borderWidth: 1,
            borderColor: solved ? gold : '#4A73A3',
            paddingHorizontal: 10,
            paddingVertical: 3,
          }}
        >
          <T title size={15} color={solved ? gold : white}>
            {path.length} / {total}
          </T>
        </View>

        <View
          style={{
            backgroundColor: '#132C4E',
            borderRadius: 10,
            borderWidth: 1,
            borderColor: '#4A73A3',
            paddingHorizontal: 10,
            paddingVertical: 3,
          }}
        >
          <T title size={15} color={gold}>
            #{nextNumber} / {k}
          </T>
        </View>

        {target !== undefined && !isCalm && (
          <View
            style={{
              ...row,
              gap: 3,
              backgroundColor: '#101A2BE0',
              borderRadius: 10,
              borderWidth: 1,
              borderColor: gold,
              paddingHorizontal: 8,
              paddingVertical: 3,
            }}
          >
            <Pic name="icons/banner" size={16} />
            <T title size={15} color={white}>
              {c.target(target)}
            </T>
          </View>
        )}
      </View>

      {/* Center calibrated walnut slate board */}
      <View
        style={split ? { ...center, position: 'absolute', left: inset, top: 0, bottom: 0, width: w - panel - 2 * inset }
          : { flex: 1, ...center, paddingHorizontal: 8 }}
        onLayout={(e) => {
          const nextH = Math.floor(e.nativeEvent.layout.height)
          if (nextH > 180) setStageH(nextH)
        }}
      >
        <View
          ref={boardRef}
          testID="line-board"
          accessible
          accessibilityLabel={c.boardLabel(path.length, total, nextNumber)}
          accessibilityActions={[
            { name: 'up', label: c.up },
            { name: 'down', label: c.down },
            { name: 'left', label: c.left },
            { name: 'right', label: c.right },
            { name: 'undo', label: restorable ? c.restoreLabel(restorable.restored) : c.undoLabel },
            { name: 'clear', label: c.clearLabel },
          ]}
          onAccessibilityAction={(e) => {
            if (solvedRef.current) return
            const name = e.nativeEvent.actionName
            if (name === 'up') actionsRef.current.applyResult(stepDirection(round, pathRef.current, -1, 0))
            else if (name === 'down') actionsRef.current.applyResult(stepDirection(round, pathRef.current, 1, 0))
            else if (name === 'left') actionsRef.current.applyResult(stepDirection(round, pathRef.current, 0, -1))
            else if (name === 'right') actionsRef.current.applyResult(stepDirection(round, pathRef.current, 0, 1))
            else if (name === 'undo') actionsRef.current.handleUndo()
            else if (name === 'clear') actionsRef.current.handleClear()
          }}
          style={{ width: boardSize, height: boardSize }}
        >
          <Pic name="games/slate" size={boardSize} fit="stretch" style={{ position: 'absolute', left: 0, top: 0 }} />

          <GestureDetector gesture={pan} touchAction="none">
            <View
              ref={gridRef}
              collapsable={false}
              style={{
                position: 'absolute',
                left: innerOffset,
                top: innerOffset,
                width: innerSize,
                height: innerSize,
              }}
            >
              <Canvas style={{ width: innerSize, height: innerSize }} pointerEvents="none">
                {/* Recessed slate cells */}
                {Array.from({ length: total }, (_, idx) => {
                  const r = Math.floor(idx / round.cols)
                  const col = idx % round.cols
                  const cx = col * cellSize + cellPad
                  const cy = gridTopOffset + r * cellSize + cellPad
                  const cw = cellSize - cellPad * 2
                  const visited = visitedSet.has(idx)
                  const unvisitedWarn = earlyEnd && !visited
                  const fillColor = visited
                    ? solved
                      ? 'rgba(255,194,26,0.22)'
                      : 'rgba(23,184,144,0.18)'
                    : unvisitedWarn
                      ? 'rgba(255,91,74,0.24)'
                      : 'rgba(255,255,255,0.035)'
                  const strokeColor = visited
                    ? solved
                      ? 'rgba(255,232,142,0.52)'
                      : 'rgba(123,241,201,0.34)'
                    : unvisitedWarn
                      ? 'rgba(255,130,115,0.65)'
                      : 'rgba(190,218,245,0.16)'
                  return (
                    <React.Fragment key={idx}>
                      <RoundedRect x={cx} y={cy} width={cw} height={cw} r={Math.max(5, cellSize * 0.14)} color={fillColor} />
                      <RoundedRect
                        x={cx}
                        y={cy}
                        width={cw}
                        height={cw}
                        r={Math.max(5, cellSize * 0.14)}
                        style="stroke"
                        strokeWidth={1.2}
                        color={strokeColor}
                      />
                    </React.Fragment>
                  )
                })}

                {/* Faint dashed trace of the line Undo would bring back */}
                {ghostD !== '' && (
                  <Path
                    path={ghostD}
                    style="stroke"
                    strokeWidth={Math.max(4, cellSize * 0.12)}
                    strokeCap="round"
                    strokeJoin="round"
                    color="rgba(255,248,231,0.46)"
                  >
                    <DashPathEffect intervals={[Math.max(5, cellSize * 0.16), Math.max(5, cellSize * 0.15)]} />
                  </Path>
                )}

                {/* Continuous chalk stroke with rounded corners */}
                {pathD !== '' && (
                  <>
                    <Path
                      path={pathD}
                      style="stroke"
                      strokeWidth={Math.max(12, cellSize * 0.34)}
                      strokeCap="round"
                      strokeJoin="round"
                      color="rgba(6,16,32,0.42)"
                    >
                      <CornerPathEffect r={cellSize * 0.28} />
                    </Path>
                    <Path
                      path={pathD}
                      style="stroke"
                      strokeWidth={Math.max(14, cellSize * 0.4)}
                      strokeCap="round"
                      strokeJoin="round"
                      color={lineGlow}
                    >
                      <CornerPathEffect r={cellSize * 0.28} />
                    </Path>
                    <Path
                      path={pathD}
                      style="stroke"
                      strokeWidth={Math.max(7, cellSize * 0.21)}
                      strokeCap="round"
                      strokeJoin="round"
                      color={lineColor}
                    >
                      <CornerPathEffect r={cellSize * 0.28} />
                    </Path>
                    <Path
                      path={pathD}
                      style="stroke"
                      strokeWidth={Math.max(2.5, cellSize * 0.065)}
                      strokeCap="round"
                      strokeJoin="round"
                      color={solved ? '#FFF5C1' : '#FFFEF5'}
                    >
                      <CornerPathEffect r={cellSize * 0.28} />
                    </Path>
                  </>
                )}

                {/* The nib stays visible after release, even without motion. */}
                {numbered ? (
                  <Circle cx={headCenter.x} cy={headCenter.y} r={badgeSize/2+2}
                    color={solved ? '#FFCE52' : '#58EDCA'} />
                ) : (
                  <>
                    <Circle cx={headCenter.x} cy={headCenter.y} r={cellSize*.214} color="#092F38" />
                    <Circle cx={headCenter.x} cy={headCenter.y} r={cellSize*.175} color="#FFFEF5" />
                    <Circle cx={headCenter.x} cy={headCenter.y} r={cellSize*.112} color="#15BE96" />
                  </>
                )}

                {/* Raised brass-timber walls between blocked squares */}
                {round.walls.map(([a, b]) => {
                  const ra = Math.floor(a / round.cols)
                  const ca = a % round.cols
                  const rb = Math.floor(b / round.cols)
                  const isHoriz = ra === rb
                  const x1 = isHoriz ? (ca + 1) * cellSize : ca * cellSize
                  const y1 = isHoriz ? gridTopOffset + ra * cellSize : gridTopOffset + (ra + 1) * cellSize
                  const x2 = isHoriz ? (ca + 1) * cellSize : (ca + 1) * cellSize
                  const y2 = isHoriz ? gridTopOffset + (ra + 1) * cellSize : gridTopOffset + (ra + 1) * cellSize
                  return (
                    <React.Fragment key={`${a}-${b}`}>
                      <SkiaLine
                        p1={{ x: x1, y: y1 + 2 }}
                        p2={{ x: x2, y: y2 + 2 }}
                        color="rgba(7,16,30,0.85)"
                        strokeWidth={wallStroke + 3}
                        strokeCap="round"
                      />
                      <SkiaLine
                        p1={{ x: x1, y: y1 }}
                        p2={{ x: x2, y: y2 }}
                        color="#F29F2A"
                        strokeWidth={wallStroke}
                        strokeCap="round"
                      />
                      <SkiaLine
                        p1={{ x: x1, y: y1 - 1 }}
                        p2={{ x: x2, y: y2 - 1 }}
                        color="#FFF0AE"
                        strokeWidth={Math.max(2, wallStroke * 0.3)}
                        strokeCap="round"
                      />
                    </React.Fragment>
                  )
                })}
              </Canvas>
              {!reduced && !hideClock && path.length>1 && (
                <ContactMark head={head} x={headCenter.x} y={headCenter.y} size={cellSize*(solved ? .99 : .91)}
                  numbered={numbered} solved={solved} />
              )}

              {/* A short echo runs back from the closing disc to the first. */}
              {solved && !reduced && !hideClock && round.waypoints.slice(0,-1).map((cell,i)=>
                <ContactMark key={cell} head={cell} {...centerOf(cell)} size={cellSize*.99}
                  numbered solved delay={Math.round(152*(k-1-i)/(k-1))}/>
              )}
              {marked!==undefined && !solved && (
                <View pointerEvents="none" testID="line-guide" style={{
                  position:'absolute',left:centerOf(marked).x-cellSize*.47,top:centerOf(marked).y-cellSize*.47,
                  width:cellSize*.94,height:cellSize*.94,borderRadius:cellSize*.25,
                  borderWidth:3,borderColor:rewind?'#FFA994':'#8FFFE4',backgroundColor:rewind?'#F9614926':'#62FEDC29',
                }}/>
              )}
              {/* Sculpted numbered waypoint discs */}
              <View pointerEvents="none" style={fill}>
                {round.waypoints.map((cell, idx) => {
                  const pos = centerOf(cell)
                  const visited = visitedSet.has(cell)
                  const isNext = !solved && idx === nextWpIdx
                  const isStart = idx === 0
                  const bg = solved
                    ? gold
                    : visited
                      ? mint
                      : isNext
                        ? gold
                        : '#163255'
                  const border = solved
                    ? '#FFF6C8'
                    : visited
                      ? '#CFFCEB'
                      : isNext
                        ? '#FFF8CC'
                        : '#8DB8E4'
                  const fg = visited || isNext || solved ? ink : white
                  return (
                    <View
                      key={cell}
                      style={{
                        position: 'absolute',
                        left: pos.x - badgeSize / 2,
                        top: pos.y - badgeSize / 2,
                        width: badgeSize,
                        height: badgeSize,
                        borderRadius: badgeSize / 2,
                        backgroundColor: bg,
                        borderWidth: isNext || isStart ? 2.5 : 2,
                        borderColor: border,
                        ...center,
                        boxShadow: isNext
                          ? '0 0 12px 3px rgba(255,194,26,0.75)'
                          : '0 2px 3px rgba(8,18,34,0.65)',
                      }}
                    >
                      <Text
                        style={{
                          fontFamily: 'Bricolage',
                          fontSize: badgeFont,
                          color: fg,
                          lineHeight: badgeFont + 2,
                          textAlign: 'center',
                          fontVariant: ['tabular-nums'],
                          includeFontPadding: false,
                        }}
                      >
                        {idx + 1}
                      </Text>
                    </View>
                  )
                })}
              </View>
            </View>
          </GestureDetector>

          {/* Blender-rendered chalk piece following pointer tip during drag */}
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              left: chalkLeft,
              top: chalkTop,
              width: chalkSize,
              height: chalkSize,
              opacity: chalkActive ? 0.98 : 0.88,
            }}
          >
            <Pic name="games/chalk" size={chalkSize} style={{ opacity: chalkActive && numbered ? .28 : 1 }} />
          </View>
        </View>
      </View>

      {/* Bottom status + tactile controls */}
      <View
        style={{
          ...rail,
          ...(split ? { flex: 1, justifyContent: 'space-evenly' as const } : {}),
          paddingHorizontal: split ? 10 : 16,
          paddingTop: compact ? 4 : 8,
          paddingBottom: split ? Math.max(6, (h - 290) / 2) : compact ? 10 : 18,
          gap: compact ? 6 : 8,
        }}
      >
        <View style={{...row,gap:6,minHeight:coach?44:22}}>
        <View testID="line-hint" accessibilityLiveRegion="polite" style={{ flex:1, ...center }}>
          <T
            verbatim
            title={hintTone === 'done'}
            size={large ? 16 : 15}
            color={hintTone === 'done' ? gold : hintTone === 'warn' ? '#FFC2B3' : '#CFE6FF'}
            lines={split || coach ? 2 : 1}
            style={coach && large ? {fontSize:16,lineHeight:20} : undefined}
          >
            {hint===c.startHint(k) ? guide.fill+' · 1 → '+k : hint}
          </T>
        </View>

        {coach && !solved && <Tap testID="line-coach" verbatim face="slate" label={rewind?guide.rewind+' '+rewind:guide.hint}
          disabled={dragging} onPress={coachStep} style={{...center,height:44,minWidth:78,paddingHorizontal:8}}>
          <T title verbatim size={15} color={rewind?'#FFD1AA':mint}>{rewind?guide.rewind:guide.hint}</T>
        </Tap>}
        </View>

        <View style={stack ? { gap: 8 } : { ...spread, gap: 10 }}>
          <Tap
            face="blue"
            quiet
            label={restorable ? c.restoreLabel(restorable.restored) : c.undoLabel}
            testID="line-undo"
            onPress={handleUndo}
            disabled={solved || (path.length <= 1 && !restorable)}
            style={{
              flex: stack ? undefined : 1,
              minHeight: compact ? 48 : 52,
              paddingHorizontal: tight ? 8 : 12,
            }}
          >
            <T
              title
              size={tight ? 15 : large ? 17 : 16}
              color={white}
              lines={1}
              style={tight && large ? { fontSize: 15.5 } : undefined}
            >
              {restorable ? c.restore(restorable.restored) : c.undo}
            </T>
          </Tap>

          <Tap
            face="danger"
            quiet
            label={c.clearLabel}
            testID="line-clear"
            onPress={handleClear}
            disabled={solved || path.length <= 1}
            style={{
              flex: stack ? undefined : 1,
              minHeight: compact ? 48 : 52,
              paddingHorizontal: tight ? 8 : 12,
            }}
          >
            <T
              title
              size={tight ? 15 : large ? 17 : 16}
              color={white}
              lines={1}
              style={tight && large ? { fontSize: 15.5 } : undefined}
            >
              {c.clear}
            </T>
          </Tap>
        </View>
      </View>
    </View>
  )
}

export function Line(props: Props) {
  const { seed, difficulty, mode, locale, rows, cols, calm } = props.round
  return <LineBoard key={[seed, difficulty, mode, locale, rows, cols, calm].join('/')} {...props} />
}
