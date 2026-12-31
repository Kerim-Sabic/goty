import { rng, seedFor, type Mode } from './common.ts'
import type { Point, SliceMove, SliceTest } from './perfect.ts'

// Only the client sees the offset. Never serialize it into a move or round.
type Context = { seed: number; mode: Mode; archive?: boolean; visit?: boolean; target?: number }
export const SLICE_PAD = .08

export function sliceOffset(test: SliceTest, context: Context): Point {
  if (context.mode !== 'endless' || context.archive || context.visit || context.target != null)
    return { x: 0, y: 0 }
  const roll = rng(seedFor('perfect-slate-v1', context.seed))
  function shift(axis: 'x' | 'y') {
    const values = test.vertices.map(p => p[axis])
    const low = SLICE_PAD - Math.min(...values)
    const high = 1 - SLICE_PAD - Math.max(...values)
    // Sample each side of the available interval. No centroid or solution input.
    if (low > high) return 0
    const side = roll() < .5 ? -1 : 1
    return (low + high + side * (.25 + .75 * roll()) * (high - low)) / 2
  }
  return { x: shift('x'), y: shift('y') }
}

export function onSlate(p: Point, offset: Point): Point {
  return { x: p.x + offset.x, y: p.y + offset.y }
}

// Intersect with the safe wire rectangle along the line. Clamping each
// coordinate separately rotates diagonal strokes. Only empty margins can be
// clipped, since every validated canonical polygon lies in [.05,.95]².
export function canonicalCut(a: Point, b: Point, offset: Point): SliceMove | null {
  if (offset.x === 0 && offset.y === 0) return { kind: 'slice', a, b }
  const start = { x: a.x - offset.x, y: a.y - offset.y }
  const d = { x: b.x - a.x, y: b.y - a.y }
  let lo = 0, hi = 1
  for (const axis of ['x', 'y'] as const) {
    const v = d[axis], p = start[axis]
    if (v === 0) {
      if (p < -.09 || p > 1.09) return null
      continue
    }
    const u = (-.09 - p) / v, w = (1.09 - p) / v
    lo = Math.max(lo, Math.min(u, w))
    hi = Math.min(hi, Math.max(u, w))
  }
  if (hi <= lo || (hi - lo) * Math.hypot(d.x, d.y) < .04) return null
  const at = (t: number) => ({ x: start.x + t * d.x, y: start.y + t * d.y })
  return { kind: 'slice', a: at(lo), b: at(hi) }
}
