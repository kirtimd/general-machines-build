/**
 * Roads and stations near a plot, from the bundled OSM extract (D9).
 * - Road edges: a plot edge becomes a road when an OSM centreline runs alongside it (within 20° of parallel,
 *   overlapping it along its length, and no further than half the road's right-of-way plus 8 m).
 * - Right-of-way defaults (A6, always marked approximate): OSM `width` is usually the carriageway, so
 *   ROW = width + 4 m (footpaths); else lanes × 3.25 + 4 m; else a default by road class.
 * - Station distance (A10): to the nearest mapped platform; to the station node, marked approximate, when the
 *   nearest station has no platform mapped.
 */
import type { Feature, FeatureCollection, LineString, Point, Polygon } from 'geojson'
import { cross, distToSegment, dot, len, makeFrame, signedArea, sub, type Pt } from '../geo/local'
import { pointInRegion } from '../geo/clip'
import type { EdgeSpec } from '../engine/site'
import type { LngLat } from '../state/store'

interface RoadProps {
  osm: number
  highway: string
  name: string | null
  name_th: string | null
  width: number | null
  lanes: number | null
}
type Road = Feature<LineString, RoadProps>

interface TransitProps {
  osm: string
  kind: 'station' | 'platform'
  name: string | null
  network: string | null
}
type Transit = Feature<Point | Polygon, TransitProps>

/** Right-of-way by OSM class when nothing better is tagged (m). Placeholders, shown as approximate (A6). */
export const ROW_BY_CLASS: Record<string, number> = {
  motorway: 40,
  trunk: 40,
  primary: 30,
  secondary: 20,
  tertiary: 16,
  unclassified: 10,
  residential: 8,
  motorway_link: 10,
  trunk_link: 10,
  primary_link: 10,
  secondary_link: 10,
  tertiary_link: 8,
}

/** Footpaths and verges added to a tagged carriageway width (m). */
const VERGE = 4
const MAX_ANGLE_DEG = 20
const EXTRA_REACH = 8

let roadsP: Promise<Road[]> | null = null
let transitP: Promise<Transit[]> | null = null

export function loadRoads(): Promise<Road[]> {
  roadsP ??= fetch('/data/site/roads.geojson')
    .then((r) => {
      if (!r.ok) throw new Error(`roads: HTTP ${r.status}`)
      return r.json() as Promise<FeatureCollection<LineString, RoadProps>>
    })
    // Service ways in Bangkok are mostly driveways and parking aisles: never auto-detected as a public road.
    .then((fc) => fc.features.filter((f) => f.properties.highway in ROW_BY_CLASS))
  return roadsP
}

export function loadTransit(): Promise<Transit[]> {
  transitP ??= fetch('/data/site/transit.geojson').then((r) => {
    if (!r.ok) throw new Error(`transit: HTTP ${r.status}`)
    return r.json().then((fc: FeatureCollection<Point | Polygon, TransitProps>) => fc.features)
  })
  return transitP
}

export function rowFor(p: RoadProps): number {
  if (p.width && p.width > 0) return Math.round(p.width + VERGE)
  if (p.lanes && p.lanes > 0) return Math.round(p.lanes * 3.25 + VERGE)
  return ROW_BY_CLASS[p.highway] ?? 8
}

/** The OSM road each plot edge faces, if any. */
export function detectRoadEdges(plot: LngLat[], roads: Road[]): (EdgeSpec | null)[] {
  const frame = makeFrame(plot)
  const local = plot.map(frame.toLocal)
  const n = local.length
  const ccw = signedArea(local) > 0
  const cosMax = Math.cos((MAX_ANGLE_DEG * Math.PI) / 180)
  // Only roads near the plot: a bounding box in degrees, 80 m around it.
  const lngs = plot.map((p) => p[0])
  const lats = plot.map((p) => p[1])
  const pad = 0.0008
  const [w, e, s, nn] = [Math.min(...lngs) - pad, Math.max(...lngs) + pad, Math.min(...lats) - pad, Math.max(...lats) + pad]
  const near = roads.filter((r) => r.geometry.coordinates.some(([x, y]) => x >= w && x <= e && y >= s && y <= nn))
  const segs = near.flatMap((r) => {
    const pts = r.geometry.coordinates.map((c) => frame.toLocal([c[0], c[1]]))
    return pts.slice(1).map((b, i) => ({ a: pts[i], b, road: r }))
  })
  return local.map((a, i) => {
    const b = local[(i + 1) % n]
    const d = sub(b, a)
    const L = len(d)
    if (L < 3) return null
    const u: Pt = [d[0] / L, d[1] / L]
    let best: { dist: number; road: Road } | null = null
    for (const sg of segs) {
      const sd = sub(sg.b, sg.a)
      const sl = len(sd)
      if (sl < 1) continue
      if (Math.abs(dot(u, sd)) / sl < cosMax) continue
      // Overlap along the edge: the segment's projection must cover part of [0, L].
      const t0 = dot(sub(sg.a, a), u)
      const t1 = dot(sub(sg.b, a), u)
      const lo = Math.max(0, Math.min(t0, t1))
      const hi = Math.min(L, Math.max(t0, t1))
      if (hi - lo < Math.min(5, L / 3)) continue
      // Perpendicular distance from the edge's line to the centreline, at the overlap's middle.
      const mid = (lo + hi) / 2
      const pa: Pt = [a[0] + u[0] * mid, a[1] + u[1] * mid]
      const dist = distToSegment(pa, sg.a, sg.b)
      const reach = rowFor(sg.road.properties) / 2 + EXTRA_REACH
      if (dist > reach) continue
      // The road must lie outside the plot: on the right of a → b for a CCW ring, on the left for a CW one.
      const sideOf = (p: Pt) => cross(u, sub(p, pa))
      const side = (sideOf(sg.a) + sideOf(sg.b)) / 2
      if (ccw ? side > 1 : side < -1) continue
      if (!best || dist < best.dist) best = { dist, road: sg.road }
    }
    if (!best) return null
    const p = best.road.properties
    return { kind: 'road', width: rowFor(p), widthApprox: true, roadName: p.name ?? p.name_th ?? `unnamed ${p.highway}` }
  })
}

export interface StationInfo {
  distanceM: number
  name: string
  approx: boolean
  /** Where the distance is measured: the nearest point of the plot, and of the platform (or station point). */
  from: LngLat
  to: LngLat
}

/** Closest point to p on segment ab. */
function closestOn(p: Pt, a: Pt, b: Pt): Pt {
  const ab = sub(b, a)
  const l2 = dot(ab, ab)
  const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, dot(sub(p, a), ab) / l2))
  return [a[0] + ab[0] * t, a[1] + ab[1] * t]
}

/** Closest pair between two rings: distance, the point on a, the point on b. */
function closestPair(a: Pt[], b: Pt[]): { d: number; p: Pt; q: Pt } {
  let best = { d: Infinity, p: a[0], q: b[0] }
  for (let i = 0; i < a.length; i++) {
    for (let j = 0; j < b.length; j++) {
      const q = closestOn(a[i], b[j], b[(j + 1) % b.length])
      const d1 = len(sub(q, a[i]))
      if (d1 < best.d) best = { d: d1, p: a[i], q }
      const p = closestOn(b[j], a[i], a[(i + 1) % a.length])
      const d2 = len(sub(p, b[j]))
      if (d2 < best.d) best = { d: d2, p, q: b[j] }
    }
  }
  return best
}

/** Point in a (possibly concave) ring. */
const inside = (p: Pt, ring: Pt[]) => pointInRegion(p, [{ outer: ring, holes: [] }])

/** Nearest station to the plot (A10): platform edge where mapped; else the station node, approximate. */
export function nearestStation(plot: LngLat[], transit: Transit[]): StationInfo | null {
  const frame = makeFrame(plot)
  const ring = plot.map(frame.toLocal)
  let plat: StationInfo | null = null
  let platAt: Pt | null = null
  let node: StationInfo | null = null
  for (const f of transit) {
    const name = f.properties.name ?? 'Unnamed station'
    if (f.geometry.type === 'Polygon') {
      const pr = f.geometry.coordinates[0].map((c) => frame.toLocal([c[0], c[1]]))
      const cp = closestPair(ring, pr)
      const d = pr.some((p) => inside(p, ring)) ? 0 : cp.d
      if (!plat || d < plat.distanceM) {
        plat = { distanceM: d, name, approx: false, from: frame.toLngLat(cp.p), to: frame.toLngLat(cp.q) }
        platAt = pr[0]
      }
    } else {
      const p = frame.toLocal([f.geometry.coordinates[0], f.geometry.coordinates[1]])
      const cp = closestPair(ring, [p])
      const d = inside(p, ring) ? 0 : cp.d
      if (!node || d < node.distanceM) node = { distanceM: d, name, approx: true, from: frame.toLngLat(cp.p), to: [f.geometry.coordinates[0], f.geometry.coordinates[1]] }
    }
  }
  // Platforms are often unnamed in OSM: name them after the nearest station point.
  if (plat && plat.name === 'Unnamed station') {
    let bestD = Infinity
    for (const f of transit) {
      if (f.geometry.type !== 'Point' || !f.properties.name) continue
      const d = len(sub(frame.toLocal([f.geometry.coordinates[0], f.geometry.coordinates[1]]), platAt!))
      if (d < bestD) [bestD, plat.name] = [d, f.properties.name]
    }
  }
  if (!plat) return node
  if (!node) return plat
  // A platform is usually ≤ ~150 m from its station node. If a node is much nearer than every mapped platform,
  // that station's platform is not mapped: use the node, marked approximate.
  return node.distanceM < plat.distanceM - 150 ? node : plat
}

/** Corners that fall within a road's right-of-way, and public roads whose centreline runs through the plot. */
export function roadIssues(plot: LngLat[], roads: Road[]): { cornersOnRoad: number[]; crossing: string[] } {
  const frame = makeFrame(plot)
  const ring = plot.map(frame.toLocal)
  const lngs = plot.map((p) => p[0])
  const lats = plot.map((p) => p[1])
  const pad = 0.0005
  const near = roads.filter((r) =>
    r.geometry.coordinates.some(([x, y]) => x >= Math.min(...lngs) - pad && x <= Math.max(...lngs) + pad && y >= Math.min(...lats) - pad && y <= Math.max(...lats) + pad),
  )
  const cornersOnRoad = new Set<number>()
  const crossing = new Set<string>()
  for (const r of near) {
    const pts = r.geometry.coordinates.map((c) => frame.toLocal([c[0], c[1]]))
    const half = rowFor(r.properties) / 2
    const name = r.properties.name ?? r.properties.name_th ?? `an unnamed ${r.properties.highway} road`
    for (let i = 0; i + 1 < pts.length; i++) {
      ring.forEach((c, k) => distToSegment(c, pts[i], pts[i + 1]) < half - 0.5 && cornersOnRoad.add(k))
      // A centreline point well inside the plot (not just grazing an edge).
      for (const t of [0, 0.25, 0.5, 0.75, 1]) {
        const p: Pt = [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t]
        if (inside(p, ring) && Math.min(...ring.map((a, k) => distToSegment(p, a, ring[(k + 1) % ring.length]))) > 2) crossing.add(name)
      }
    }
  }
  return { cornersOnRoad: [...cornersOnRoad].sort((a, b) => a - b), crossing: [...crossing] }
}
