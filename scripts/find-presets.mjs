// Search the bundled data for demo plots (build-plan §8): rectangles facing a real OSM road, at least 60 m inside
// ย.10, whose boundary cuts through no existing building and which no road crosses.
// Usage: node scripts/find-presets.mjs > src/site/presets.json   (candidates are printed to stderr)
// The app ignores the edges written here: it detects road edges itself (src/site/roads.ts), as for a drawn plot.
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import * as turf from '@turf/turf'

const ROOT = new URL('..', import.meta.url).pathname
const read = (p) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'))
const CENTER = [100.5705, 13.7424]
const SEARCH_M = 900

const ROW_BY_CLASS = { motorway: 40, trunk: 40, primary: 30, secondary: 20, tertiary: 16, unclassified: 10, residential: 8 }
const rowFor = (p) => (p.width > 0 ? Math.round(p.width + 4) : p.lanes > 0 ? Math.round(p.lanes * 3.25 + 4) : ROW_BY_CLASS[p.highway] ?? 8)

const y10 = read('public/data/y10.geojson')
const roadsAll = read('public/data/site/roads.geojson').features
const near = (c) => turf.distance(CENTER, c, { units: 'meters' }) < SEARCH_M + 200
const roads = roadsAll.filter((r) => r.geometry.coordinates.some(near))
const publicRoads = roads.filter((r) => r.properties.highway in ROW_BY_CLASS)

// Buildings: every chunk file, filtered to the search area.
const bdir = join(ROOT, 'public/data/site/buildings')
const buildings = readdirSync(bdir)
  .filter((f) => /^\d+_\d+\.geojson$/.test(f))
  .flatMap((f) => JSON.parse(readFileSync(join(bdir, f), 'utf8')).features)
  .filter((b) => near(turf.centroid(b).geometry.coordinates))
const bboxes = buildings.map((b) => turf.bbox(b))
console.error(`${publicRoads.length} public roads, ${buildings.length} buildings in the search area`)

const zonePolys = y10.features.flatMap((f) => (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates))
const zoneLines = zonePolys.flatMap((p) => p.map((r) => turf.lineString(r)))
function insideZone(poly) {
  const inOne = zonePolys.some((p) => turf.booleanWithin(poly, turf.polygon(p)))
  if (!inOne) return false
  return poly.geometry.coordinates[0].every((c) => zoneLines.every((l) => turf.pointToLineDistance(c, l, { units: 'meters' }) > 60))
}

function cutsBuildings(poly) {
  const [w, s, e, n] = turf.bbox(poly)
  let onPlot = 0
  for (let i = 0; i < buildings.length; i++) {
    const [bw, bs, be, bn] = bboxes[i]
    if (bw > e || be < w || bs > n || bn < s) continue
    const b = buildings[i]
    if (!turf.booleanIntersects(poly, b)) continue
    let x = null
    try {
      x = turf.intersect(turf.featureCollection([poly, b]))
    } catch {
      return { cut: true, onPlot }
    }
    const ov = x ? turf.area(x) : 0
    if (ov < 1) continue
    if (ov / turf.area(b) >= 0.6) onPlot++
    else return { cut: true, onPlot }
  }
  return { cut: false, onPlot }
}

let allowService = false
// Service ways are driveways and parking aisles; a main-road plot is allowed to contain one (allowService).
const crossesRoad = (poly) => (allowService ? publicRoads : roads).some((r) => turf.booleanIntersects(poly, r))

// Local metres around the centre (equirectangular is fine over 1 km).
const KX = 111320 * Math.cos((CENTER[1] * Math.PI) / 180)
const KY = 110574
const toL = ([x, y]) => [(x - CENTER[0]) * KX, (y - CENTER[1]) * KY]
const toG = ([x, y]) => [CENTER[0] + x / KX, CENTER[1] + y / KY]
const add = (a, b) => [a[0] + b[0], a[1] + b[1]]
const mul = (a, k) => [a[0] * k, a[1] * k]
const r6 = (c) => [Math.round(c[0] * 1e7) / 1e7, Math.round(c[1] * 1e7) / 1e7]

/** Rectangles W (along the road) × D (deep) beside each segment, both sides, every 6 m along it. */
function* rectangles(filterRoad, W, D) {
  for (const r of publicRoads.filter(filterRoad)) {
    const row = rowFor(r.properties)
    const pts = r.geometry.coordinates.map(toL)
    for (let i = 0; i + 1 < pts.length; i++) {
      const a = pts[i]
      const b = pts[i + 1]
      const L = Math.hypot(b[0] - a[0], b[1] - a[1])
      if (L < W + 4) continue
      const u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]
      for (const side of [1, -1]) {
        const n = [-u[1] * side, u[0] * side]
        for (let t = 2; t + W <= L - 2; t += 6) {
          const p0 = add(add(a, mul(u, t)), mul(n, row / 2 + 0.3))
          const ring = [p0, add(p0, mul(u, W)), add(add(p0, mul(u, W)), mul(n, D)), add(p0, mul(n, D))].map(toG).map(r6)
          // The road edge is the first edge (p0 → p0 + W u).
          yield { ring, road: r, row, roadEdge: 0 }
        }
      }
    }
  }
}

function valid(c) {
  const poly = turf.polygon([[...c.ring, c.ring[0]]])
  if (turf.distance(CENTER, turf.centroid(poly), { units: 'meters' }) > SEARCH_M) return null
  if (crossesRoad(poly)) return null
  if (!insideZone(poly)) return null
  const k = cutsBuildings(poly)
  if (k.cut) return null
  return { ...c, onPlot: k.onPlot, area: Math.round(turf.area(poly)) }
}

function first(gen, label, limit = 1) {
  const out = []
  for (const c of gen) {
    const v = valid(c)
    if (v) {
      out.push(v)
      console.error(`${label}: ${v.road.properties.name ?? v.road.properties.highway} ROW ${v.row} m, ${v.area} m², ${v.onPlot} buildings on plot`)
      if (out.length >= limit) break
    }
  }
  return out
}

const edgesFor = (c, n = 4, extra = {}) =>
  Array.from({ length: n }, (_, i) =>
    i === c.roadEdge
      ? { kind: 'road', width: c.row, widthApprox: true, roadName: c.road.properties.name ?? c.road.properties.name_th ?? `unnamed ${c.road.properties.highway}` }
      : extra[i] ?? { kind: 'private', width: 0 },
  )

const presets = []
// 1. Square plot on a soi with ~12 m ROW: the height plane steps the tower back.
const p1 = first(rectangles((r) => { const w = rowFor(r.properties); return w >= 11 && w <= 14 }, 45, 45), 'square on 12 m soi')[0]
if (p1) presets.push({ id: 'square-soi', name: 'Square plot on a soi', blurb: 'About 45 × 45 m on a road of ~12 m: the height plane steps the tower back from the road.', ring: p1.ring, edges: edgesFor(p1) })
// 2. Narrow, deep plot on a narrow soi: high-rise blocked, mid-rise wins.
const p2 = first(rectangles((r) => rowFor(r.properties) < 10, 20, 80), 'narrow deep on narrow soi')[0]
if (p2) presets.push({ id: 'narrow-deep', name: 'Narrow, deep plot', blurb: '20 × 80 m on a soi under 10 m: high-rise is blocked (MR 33 cl. 2), so the designs are mid-rise.', ring: p2.ring, edges: edgesFor(p2) })
// 4. Big plot on a road under 18 m: the 30,000 m² MR 33 cap binds.
const p4 = first(rectangles((r) => { const w = rowFor(r.properties); return w >= 10 && w < 18 }, 70, 70), 'big plot on < 18 m road')[0]
if (p4) presets.push({ id: 'big-plot', name: 'Large plot, mid-width road', blurb: 'About 70 × 70 m on a road under 18 m: the 30,000 m² cap (MR 33 cl. 2) binds before FAR 8.', ring: p4.ring, edges: edgesFor(p4) })
// 3. Corner plot on two public roads meeting at 60–120°. (Main roads near Asok bound ย.10 rather than run
// inside it, so a main-road frontage plot is not in this zone.)
function* corners(L1, L2) {
  const key = (c) => `${c[0].toFixed(6)},${c[1].toFixed(6)}`
  const ends = new Map()
  for (const r of publicRoads) {
    const cs = r.geometry.coordinates
    for (let i = 0; i < cs.length; i++) {
      const k = key(cs[i])
      // Directions leaving this node along the road.
      const dirs = []
      if (i + 1 < cs.length) dirs.push(cs[i + 1])
      if (i > 0) dirs.push(cs[i - 1])
      for (const nxt of dirs) {
        if (!ends.has(k)) ends.set(k, [])
        ends.get(k).push({ r, at: cs[i], nxt })
      }
    }
  }
  for (const list of ends.values()) {
    for (let i = 0; i < list.length; i++) for (let j = 0; j < list.length; j++) {
      const A = list[i], B = list[j]
      if (A.r === B.r) continue
      const I = toL(A.at)
      const a = toL(A.nxt), b = toL(B.nxt)
      const la = Math.hypot(a[0] - I[0], a[1] - I[1]), lb = Math.hypot(b[0] - I[0], b[1] - I[1])
      if (la < 15 || lb < 15) continue
      const u1 = [(a[0] - I[0]) / la, (a[1] - I[1]) / la]
      const u2 = [(b[0] - I[0]) / lb, (b[1] - I[1]) / lb]
      const cos = u1[0] * u2[0] + u1[1] * u2[1]
      const ang = (Math.acos(Math.max(-1, Math.min(1, cos))) * 180) / Math.PI
      if (ang < 60 || ang > 120) continue
      // Only one orientation per pair: u2 to the left of u1.
      if (u1[0] * u2[1] - u1[1] * u2[0] <= 0) continue
      const r1 = rowFor(A.r.properties), r2 = rowFor(B.r.properties)
      const sin = Math.sin((ang * Math.PI) / 180)
      // Corner where the two road boundaries (offset by half the ROW + 0.3 m) meet.
      const C = add(add(I, mul(u1, (r2 / 2 + 0.3) / sin)), mul(u2, (r1 / 2 + 0.3) / sin))
      // Plot: along road 1 for L1, along road 2 for L2, with a slightly skewed back corner (irregular).
      const p1 = add(C, mul(u1, L1))
      const p3 = add(C, mul(u2, L2))
      const p2 = add(add(p1, mul(u2, L2 * 0.85)), mul(u1, -4))
      const ring = [C, p1, p2, p3].map(toG).map(r6)
      // Edges: C → p1 faces road 1, p3 → C faces road 2 (ring order C, p1, p2, p3).
      yield { ring, road: A.r, row: r1, roadEdge: 0, road2: B.r, row2: r2 }
    }
  }
}
allowService = false
const p3 = first(corners(45, 40), 'corner plot')[0]
if (p3) {
  const name = (r) => r.properties.name ?? r.properties.name_th ?? `unnamed ${r.properties.highway}`
  presets.push({
    id: 'corner',
    name: 'Corner plot on two roads',
    blurb: 'An irregular plot where two roads meet: two road edges, two height planes (A13).',
    ring: p3.ring,
    edges: edgesFor(p3, 4, { 3: { kind: 'road', width: p3.row2, widthApprox: true, roadName: name(p3.road2) } }),
  })
}

console.log(JSON.stringify(presets, null, 1))
