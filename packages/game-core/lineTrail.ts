// One Line: restoring the player's own line after a cut.
//
// extendPathToCell cuts the line back to any earlier cell the pointer
// touches. On a grid a drawn cell that is orthogonally next to the head and
// is not the previous cell is always at least 3 steps back (cells alternate
// colour along a path), so a one-cell finger slip always removes 3 or more
// squares, while a deliberate step back over the last one or two squares
// removes 1 or 2. This module only remembers lines the player drew. It never
// searches the board, so it gives no information about the solution.

export const SLIP_CUT = 3

export type LineStroke = Readonly<{
  start: readonly number[]
  peak: readonly number[]
}>

export type LineRestore = Readonly<{
  // The line Undo brings back.
  line: readonly number[]
  // The line on the board when the offer was made. The offer only holds while
  // the board still shows exactly this line.
  cut: readonly number[]
  // Length of the part both lines share.
  fork: number
  // Squares that come back, and squares drawn after the cut that go.
  restored: number
  dropped: number
}>

export function sameLine(a: readonly number[], b: readonly number[]): boolean {
  if (a === b) return true
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false
  return true
}

export function sharedLength(a: readonly number[], b: readonly number[]): number {
  let i = 0
  while (i < a.length && i < b.length && a[i] === b[i]) i++
  return i
}

export function beginStroke(path: readonly number[]): LineStroke {
  const start = Object.freeze([...path])
  return Object.freeze({ start, peak: start })
}

// The longest line seen during the stroke. Ties keep the earlier line.
export function trackStroke(stroke: LineStroke, path: readonly number[]): LineStroke {
  if (path.length <= stroke.peak.length) return stroke
  return Object.freeze({ start: stroke.start, peak: Object.freeze([...path]) })
}

function offer(line: readonly number[], cut: readonly number[], min: number): LineRestore | null {
  if (line.length <= cut.length) return null
  const fork = sharedLength(line, cut)
  const restored = line.length - fork
  if (fork < 1 || restored < min) return null
  return Object.freeze({
    line: Object.freeze([...line]),
    cut: Object.freeze([...cut]),
    fork,
    restored,
    dropped: cut.length - fork,
  })
}

// After a stroke ends: offer the longest line of the stroke back when the
// stroke left the board shorter and cut at least `min` squares of it.
export function restoreAfterStroke(stroke: LineStroke, end: readonly number[], min = SLIP_CUT): LineRestore | null {
  return offer(stroke.peak, end, min)
}

// After Clear: offer the cleared line back.
export function restoreAfterClear(before: readonly number[], after: readonly number[], min = SLIP_CUT): LineRestore | null {
  return offer(before, after, min)
}

export function canRestore(restore: LineRestore | null | undefined, path: readonly number[]): restore is LineRestore {
  return !!restore && sameLine(restore.cut, path)
}

// Cells of the line that would come back, starting at the fork so the trace
// joins the current line.
export function ghostTrail(restore: LineRestore): number[] {
  return restore.line.slice(Math.max(0, restore.fork - 1))
}
