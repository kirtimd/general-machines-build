/**
 * Polygon booleans and offsets via clipper-lib (Clipper 6.4.2; integer coordinates: metres × 1000 = millimetres).
 * A Region is a list of polygons, each an outer ring (CCW) with holes (CW), in local metres.
 *
 * Not clipper2-js (used until phase 3): its 1.2.4 port returned malformed rings from InflatePaths on closed
 * polygons, and dropped area from unions of near-coincident rings. tests/clip.test.ts pins both cases.
 */
import ClipperLib from 'clipper-lib'
import { signedArea, type Pt } from './local'

export interface Poly {
  outer: Pt[]
  holes: Pt[][]
}
export type Region = Poly[]

const S = 1000 // mm
/** Arc tolerance for round joins and caps: 5 mm. */
const ARC_TOL = 5

type CPath = ClipperLib.IntPoint[]

const toPath = (ring: Pt[]): CPath => ring.map(([x, y]) => ({ X: Math.round(x * S), Y: Math.round(y * S) }))
const fromPath = (p: CPath): Pt[] => p.map((q) => [q.X / S, q.Y / S] as Pt)

function toPaths(region: Region): CPath[] {
  const out: CPath[] = []
  for (const poly of region) {
    out.push(toPath(poly.outer))
    for (const h of poly.holes) out.push(toPath(h))
  }
  return out
}

/** PolyTree → Region, with outers CCW and holes CW (y up). */
function fromTree(tree: ClipperLib.PolyTree): Region {
  const ex = ClipperLib.JS.PolyTreeToExPolygons(tree) as { outer: CPath; holes: CPath[] }[]
  const out: Region = []
  for (const e of ex) {
    if (e.outer.length < 3) continue
    const outer = fromPath(e.outer)
    const holes = e.holes.filter((h) => h.length >= 3).map(fromPath)
    out.push({ outer: signedArea(outer) < 0 ? outer.reverse() : outer, holes: holes.map((h) => (signedArea(h) > 0 ? h.reverse() : h)) })
  }
  return out
}

function boolean(type: ClipperLib.ClipType, subj: CPath[], clip: CPath[]): Region {
  const c = new ClipperLib.Clipper()
  c.AddPaths(subj, ClipperLib.PolyType.ptSubject, true)
  if (clip.length) c.AddPaths(clip, ClipperLib.PolyType.ptClip, true)
  const tree = new ClipperLib.PolyTree()
  c.Execute(type, tree, ClipperLib.PolyFillType.pftNonZero, ClipperLib.PolyFillType.pftNonZero)
  return fromTree(tree)
}

export function fromRing(ring: Pt[]): Region {
  const r = signedArea(ring) < 0 ? [...ring].reverse() : ring
  return [{ outer: r, holes: [] }]
}

export function union(...regions: Region[]): Region {
  const all = regions.flatMap(toPaths)
  if (all.length === 0) return []
  return boolean(ClipperLib.ClipType.ctUnion, all, [])
}

export function difference(a: Region, b: Region): Region {
  if (a.length === 0) return []
  if (b.length === 0) return a
  return boolean(ClipperLib.ClipType.ctDifference, toPaths(a), toPaths(b))
}

export function intersect(a: Region, b: Region): Region {
  if (a.length === 0 || b.length === 0) return []
  return boolean(ClipperLib.ClipType.ctIntersection, toPaths(a), toPaths(b))
}

function inflate(paths: CPath[], delta: number, join: ClipperLib.JoinType, end: ClipperLib.EndType): Region {
  const o = new ClipperLib.ClipperOffset(4, ARC_TOL)
  o.AddPaths(paths, join, end)
  const tree = new ClipperLib.PolyTree()
  o.Execute(tree, delta * S)
  return fromTree(tree)
}

/**
 * Offset a closed region by d metres: d > 0 grows it (every point within d), d < 0 shrinks it (every point at
 * least |d| from the boundary). Round joins: a Euclidean buffer (arcs within 5 mm).
 */
export function offset(region: Region, d: number): Region {
  if (region.length === 0) return []
  if (d === 0) return region
  return inflate(toPaths(region), d, ClipperLib.JoinType.jtRound, ClipperLib.EndType.etClosedPolygon)
}

/**
 * Keep-out band along a segment.
 * round: every point within r of the segment (Euclidean distance to a boundary).
 * square: the segment extended by r at each end, as if the road ran on past the plot corners (D4).
 */
export function segmentBand(a: Pt, b: Pt, r: number, ends: 'round' | 'square'): Region {
  if (r <= 0) return []
  return inflate(
    [toPath([a, b])],
    r,
    ends === 'round' ? ClipperLib.JoinType.jtRound : ClipperLib.JoinType.jtMiter,
    ends === 'round' ? ClipperLib.EndType.etOpenRound : ClipperLib.EndType.etOpenSquare,
  )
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

function inRing(p: Pt, ring: Pt[]): boolean {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]
    const [xj, yj] = ring[j]
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

/** Point in region (even-odd within each polygon: inside the outer and outside every hole). */
export function pointInRegion(p: Pt, region: Region): boolean {
  return region.some((poly) => inRing(p, poly.outer) && !poly.holes.some((h) => inRing(p, h)))
}
