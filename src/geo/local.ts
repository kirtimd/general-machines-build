/**
 * Local metric frame centred on the plot (D4): x east, y north, metres.
 * Equirectangular about the origin; over a few hundred metres the error is far below a millimetre per metre.
 */
import type { LngLat } from '../state/store'

export type Pt = [number, number]

const M_PER_DEG = 111_319.49

export interface Frame {
  origin: LngLat
  toLocal: (p: LngLat) => Pt
  toLngLat: (p: Pt) => LngLat
}

export function makeFrame(ring: LngLat[]): Frame {
  const lng0 = ring.reduce((s, p) => s + p[0], 0) / ring.length
  const lat0 = ring.reduce((s, p) => s + p[1], 0) / ring.length
  const kx = M_PER_DEG * Math.cos((lat0 * Math.PI) / 180)
  const ky = M_PER_DEG
  return {
    origin: [lng0, lat0],
    toLocal: ([lng, lat]) => [(lng - lng0) * kx, (lat - lat0) * ky],
    toLngLat: ([x, y]) => [lng0 + x / kx, lat0 + y / ky],
  }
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
