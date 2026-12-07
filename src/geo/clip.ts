/**
 * Polygon booleans and offsets via Clipper2 (integer coordinates: metres × 1000 = millimetres).
 * A Region is a list of polygons, each an outer ring (CCW) with holes (CW), in local metres.
 */
import { Clipper, EndType, FillRule, JoinType, Path64, Paths64, Point64, PointInPolygonResult } from 'clipper2-js'
import { signedArea, type Pt } from './local'

export interface Poly {
  outer: Pt[]
  holes: Pt[][]
}
export type Region = Poly[]

const S = 1000 // mm

function toPath(ring: Pt[]): Path64 {
  const p = new Path64()
  for (const [x, y] of ring) p.push(new Point64(Math.round(x * S), Math.round(y * S)))
  return p
}

function toPaths(region: Region): Paths64 {
  const out = new Paths64()
  for (const poly of region) {
    out.push(toPath(poly.outer))
    for (const h of poly.holes) out.push(toPath(h))
  }
  return out
}

function ringFromPath(p: Path64): Pt[] {
  return p.map((q) => [q.x / S, q.y / S] as Pt)
}

/** Group Clipper output (outers positive, holes negative) back into polygons. */
function fromPaths(paths: Paths64): Region {
  const outers: { ring: Pt[]; path: Path64; holes: Pt[][] }[] = []
  const holes: Path64[] = []
  for (const p of paths) {
    if (p.length < 3) continue
    if (Clipper.area(p) > 0) outers.push({ ring: ringFromPath(p), path: p, holes: [] })
    else holes.push(p)
  }
  for (const h of holes) {
    // A hole belongs to the smallest outer that contains its first vertex.
    let best: (typeof outers)[number] | null = null
    for (const o of outers) {
      if (Clipper.pointInPolygon(new Point64(h[0].x, h[0].y), o.path) !== PointInPolygonResult.IsOutside) {
        if (!best || Math.abs(Clipper.area(o.path)) < Math.abs(Clipper.area(best.path))) best = o
      }
    }
    best?.holes.push(ringFromPath(h))
  }
  return outers.map((o) => ({ outer: o.ring, holes: o.holes }))
}

export function fromRing(ring: Pt[]): Region {
  const r = signedArea(ring) < 0 ? [...ring].reverse() : ring
  return [{ outer: r, holes: [] }]
}

export function union(...regions: Region[]): Region {
  const all = new Paths64()
  for (const r of regions) for (const p of toPaths(r)) all.push(p)
  if (all.length === 0) return []
  return fromPaths(Clipper.Union(all, undefined, FillRule.NonZero))
}

export function difference(a: Region, b: Region): Region {
  if (a.length === 0) return []
  if (b.length === 0) return a
  return fromPaths(Clipper.Difference(toPaths(a), toPaths(b), FillRule.NonZero))
}

export function intersect(a: Region, b: Region): Region {
  if (a.length === 0 || b.length === 0) return []
  return fromPaths(Clipper.Intersect(toPaths(a), toPaths(b), FillRule.NonZero))
}

/** Offset a closed region by d metres (negative shrinks), mitred corners. */
export function offset(region: Region, d: number): Region {
  if (region.length === 0) return []
  if (d === 0) return region
  return fromPaths(Clipper.InflatePaths(toPaths(region), d * S, JoinType.Miter, EndType.Polygon, 4))
}

/**
 * Keep-out band along a segment.
 * round: every point within r of the segment (Euclidean distance to a boundary).
 * square: the segment extended by r at each end, as if the road ran on past the plot corners (D4).
 */
export function segmentBand(a: Pt, b: Pt, r: number, ends: 'round' | 'square'): Region {
  if (r <= 0) return []
  const path = new Paths64()
  path.push(toPath([a, b]))
  // For open paths clipper2-js treats delta as the full band width (measured: delta 5 → ±2.5),
  // so pass 2r to get r on each side. tests/envelope.test.ts pins this.
  const out = Clipper.InflatePaths(path, 2 * r * S, ends === 'round' ? JoinType.Round : JoinType.Miter, ends === 'round' ? EndType.Round : EndType.Square)
  return fromPaths(out)
}

export function ringArea(ring: Pt[]): number {
  return Math.abs(signedArea(ring))
}

export function area(region: Region): number {
  let s = 0
  for (const p of region) {
    s += ringArea(p.outer)
    for (const h of p.holes) s -= ringArea(h)
  }
  return s
}

/** Drop slivers below minArea m² (numerical noise from offsetting). */
export function clean(region: Region, minArea = 0.25): Region {
  return region.filter((p) => ringArea(p.outer) >= minArea)
}
