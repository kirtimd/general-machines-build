/**
 * Local metric frame centred on the plot (D4): x east, y north, metres.
 * Equirectangular about the origin; over a few hundred metres the error is far below a millimetre per metre.
 */
import type { LngLat } from '../state/store'

export type Pt = [number, number]

// WGS84 ellipsoid: true ground metres at the plot's latitude (areas within ~0.01% over a plot).
const A = 6_378_137
const E2 = 0.00669437999014
/** deck.gl's sphere for METER_OFFSETS (@math.gl/web-mercator EARTH_CIRCUMFERENCE). */
const DECK_CIRCUMFERENCE = 40.03e6

export interface Frame {
  origin: LngLat
  toLocal: (p: LngLat) => Pt
  toLngLat: (p: Pt) => LngLat
  /** Local (true) metres → deck.gl METER_OFFSETS metres about the same origin. */
  toDeck: (p: Pt) => Pt
}

/** Metres per degree of longitude and latitude on the WGS84 ellipsoid at latitude lat. */
export function metresPerDegree(lat: number): [number, number] {
  const phi = (lat * Math.PI) / 180
  const s2 = Math.sin(phi) ** 2
  const N = A / Math.sqrt(1 - E2 * s2) // prime vertical radius
  const M = (A * (1 - E2)) / (1 - E2 * s2) ** 1.5 // meridional radius
  return [(Math.PI / 180) * N * Math.cos(phi), (Math.PI / 180) * M]
}

export function makeFrame(ring: LngLat[]): Frame {
  const lng0 = ring.reduce((s, p) => s + p[0], 0) / ring.length
  const lat0 = ring.reduce((s, p) => s + p[1], 0) / ring.length
  const [kx, ky] = metresPerDegree(lat0)
  const dkx = (DECK_CIRCUMFERENCE * Math.cos((lat0 * Math.PI) / 180)) / 360
  const dky = DECK_CIRCUMFERENCE / 360
  const sx = dkx / kx
  const sy = dky / ky
  return {
    origin: [lng0, lat0],
    toLocal: ([lng, lat]) => [(lng - lng0) * kx, (lat - lat0) * ky],
    toLngLat: ([x, y]) => [lng0 + x / kx, lat0 + y / ky],
    toDeck: ([x, y]) => [x * sx, y * sy],
  }
}

/** Plot area in true m², the same measure the engine uses. */
export function ringAreaM2(ring: LngLat[]): number {
  const f = makeFrame(ring)
  return Math.abs(signedArea(ring.map(f.toLocal)))
}

export const sub = (a: Pt, b: Pt): Pt => [a[0] - b[0], a[1] - b[1]]
export const add = (a: Pt, b: Pt): Pt => [a[0] + b[0], a[1] + b[1]]
export const scale = (a: Pt, k: number): Pt => [a[0] * k, a[1] * k]
export const dot = (a: Pt, b: Pt) => a[0] * b[0] + a[1] * b[1]
export const cross = (a: Pt, b: Pt) => a[0] * b[1] - a[1] * b[0]
export const len = (a: Pt) => Math.hypot(a[0], a[1])

/** Signed area, positive when counter-clockwise. */
export function signedArea(ring: Pt[]): number {
  let s = 0
  for (let i = 0; i < ring.length; i++) {
    const [x1, y1] = ring[i]
    const [x2, y2] = ring[(i + 1) % ring.length]
    s += x1 * y2 - x2 * y1
  }
  return s / 2
}

export function ensureCCW(ring: Pt[]): Pt[] {
  return signedArea(ring) < 0 ? [...ring].reverse() : ring
}

/** Euclidean distance from p to segment ab. */
export function distToSegment(p: Pt, a: Pt, b: Pt): number {
  const ab = sub(b, a)
  const l2 = dot(ab, ab)
  const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, dot(sub(p, a), ab) / l2))
  return len(sub(p, add(a, scale(ab, t))))
}

/**
 * Distance from p to a road edge ab when the road is taken to run on past the edge's ends (D4):
 * perpendicular distance, or the overshoot beyond an end if larger. Matches a square-capped buffer.
 */
export function distToRoadEdge(p: Pt, a: Pt, b: Pt): number {
  const ab = sub(b, a)
  const L = len(ab)
  if (L === 0) return len(sub(p, a))
  const u = scale(ab, 1 / L)
  const ap = sub(p, a)
  const along = dot(ap, u)
  const perp = Math.abs(cross(u, ap))
  const beyond = Math.max(0, -along, along - L)
  return Math.max(perp, beyond)
}

/** Pairs of non-adjacent edges (i, j) that cross or touch: a self-intersecting outline (e.g. a bow-tie). */
export function selfCrossings(ring: Pt[]): [number, number][] {
  const n = ring.length
  const out: [number, number][] = []
  const orient = (a: Pt, b: Pt, c: Pt) => cross(sub(b, a), sub(c, a))
  for (let i = 0; i < n; i++) {
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue // adjacent through the closing corner
      const [a, b, c, d] = [ring[i], ring[(i + 1) % n], ring[j], ring[(j + 1) % n]]
      const o1 = orient(a, b, c), o2 = orient(a, b, d), o3 = orient(c, d, a), o4 = orient(c, d, b)
      if (o1 * o2 <= 0 && o3 * o4 <= 0 && !(o1 === 0 && o2 === 0)) out.push([i, j])
    }
  }
  return out
}
