import { describe, expect, it } from 'vitest'
import { buildSite, type EdgeSpec } from '../src/engine/site'
import { computeEnvelope } from '../src/engine/envelope'
import { computeBudget } from '../src/engine/budget'
import { generateDesigns, type Design } from '../src/engine/designs'
import { checklist, designPasses } from '../src/engine/checklist'
import { metresPerDegree } from '../src/geo/local'
import type { BuildingType, LngLat } from '../src/state/store'
import { PRESETS } from '../src/site/presets'
import { detectRoadEdges, ROW_BY_CLASS } from '../src/site/roads'
import { readFileSync } from 'node:fs'

// The bundled OSM roads, filtered as loadRoads() does.
const ROADS = JSON.parse(readFileSync(new URL('../public/data/site/roads.geojson', import.meta.url), 'utf8')).features.filter(
  (f: { properties: { highway: string } }) => f.properties.highway in ROW_BY_CLASS,
)

const LAT0 = 13.7424
const LNG0 = 100.5705
const [KX, KY] = metresPerDegree(LAT0)
const ring = (pts: [number, number][]): LngLat[] => pts.map(([x, y]) => [LNG0 + x / KX, LAT0 + y / KY])
const zone = { zone: 'ย.10', nearBoundary: false, boundaryDistanceM: 300 }

function run(pts: [number, number][], edges: EdgeSpec[], buildingType: BuildingType = 'condo') {
  const site = buildSite(ring(pts), edges, { buildingType, stationDistanceM: null, stationApprox: false, hotelAsResidential: false })
  const envelopes = { mid: computeEnvelope(site, 'mid'), high: computeEnvelope(site, 'high') }
  const budgets = { mid: computeBudget(site, 'mid'), high: computeBudget(site, 'high') }
  const designs = generateDesigns({ site, envelopes, budgets })
  const checks = designs.map((d) => checklist(site, d, budgets[d.regime], zone))
  return { site, designs, checks, budgets }
}

const P = (n: number): EdgeSpec[] => Array.from({ length: n }, () => ({ kind: 'private', width: 0 }))
const withRoad = (n: number, i: number, w: number): EdgeSpec[] => P(n).map((e, j) => (j === i ? { kind: 'road', width: w } : e))

const summary = (d: Design) =>
  `${d.id}: ${d.floors.length} floors, ${d.claims.height.toFixed(1)} m, GFA ${Math.round(d.claims.gfa)} (${Object.entries(d.claims.byUse)
    .map(([u, a]) => `${u} ${Math.round(a!)}`)
    .join(', ')}), coverage ${Math.round(d.claims.coverage)}`

const CASES: { name: string; pts: [number, number][]; edges: EdgeSpec[] }[] = [
  { name: '40 × 40, 12 m road', pts: [[0, 0], [40, 0], [40, 40], [0, 40]], edges: withRoad(4, 0, 12) },
  { name: '45 × 70, 12 m road', pts: [[0, 0], [45, 0], [45, 70], [0, 70]], edges: withRoad(4, 0, 12) },
  { name: '20 × 80 narrow, 8 m soi (high-rise blocked)', pts: [[0, 0], [20, 0], [20, 80], [0, 80]], edges: withRoad(4, 0, 8) },
  { name: '80 × 60, 30 m road (big)', pts: [[0, 0], [80, 0], [80, 60], [0, 60]], edges: withRoad(4, 0, 30) },
  {
    name: 'L-shape, two roads',
    pts: [[0, 0], [60, 0], [60, 30], [30, 30], [30, 60], [0, 60]],
    edges: [{ kind: 'road', width: 16 }, ...P(4), { kind: 'road', width: 10 }],
  },
  { name: '170 × 175 big plot, 12 m road', pts: [[0, 0], [170, 0], [170, 175], [0, 175]], edges: withRoad(4, 0, 12) },
  { name: 'irregular pentagon, 12 m road', pts: [[0, 0], [55, -5], [62, 38], [25, 58], [-6, 30]], edges: withRoad(5, 0, 12) },
]

describe('designs pass their own checklists', () => {
  for (const type of ['condo', 'office', 'hotel'] as BuildingType[]) {
    for (const c of CASES) {
      it(`${type}: ${c.name}`, () => {
        const { designs, checks } = run(c.pts, c.edges, type)
        expect(designs.length).toBeGreaterThanOrEqual(2)
        designs.forEach((d, i) => {
          const fails = checks[i].filter((x) => x.status === 'fail')
          if (fails.length || !d.floors.length) console.log(type, c.name, summary(d), fails.map((f) => `${f.n} ${f.rule}: ${f.actual}`))
          expect(d.floors.length, `${d.id} has floors`).toBeGreaterThan(0)
          expect(designPasses(checks[i]), `${d.id} passes`).toBe(true)
        })
      })
    }
  }
})

describe('designs are buildings, not sheds', () => {
  it('on a big plot every design has floors of its main use above the podium', () => {
    for (const type of ['condo', 'office', 'hotel'] as BuildingType[]) {
      const { designs } = run([[0, 0], [170, 0], [170, 175], [0, 175]], withRoad(4, 0, 12), type)
      for (const d of designs) {
        const main = d.floors.filter((f) => f.use !== 'parking' && f.use !== 'retail' && f.use !== 'lobby')
        expect(main.length, `${type} ${d.id}`).toBeGreaterThanOrEqual(3)
      }
    }
  })
})

describe('the checklist catches a generator that lies (D8)', () => {
  it('a claimed GFA that differs from the floors fails consistency', () => {
    const { site, designs, budgets } = run(CASES[1].pts, CASES[1].edges)
    const d = designs[0]
    const liar: Design = { ...d, claims: { ...d.claims, gfa: d.claims.gfa + 100 } }
    const items = checklist(site, liar, budgets[d.regime], zone)
    expect(items.find((i) => i.rule.startsWith('Consistency'))!.status).toBe('fail')
    expect(items.find((i) => i.rule === 'Floor areas add up')!.status).toBe('fail')
  })

  it('a floor pushed past the setback fails the setback item', () => {
    const { site, designs, budgets } = run(CASES[1].pts, CASES[1].edges)
    const d = designs[1] // B, high-rise: 6 m
    const f = d.floors[0]
    const moved = { ...f, region: f.region.map((p) => ({ outer: p.outer.map(([x, y]) => [x, y - 5] as [number, number]), holes: p.holes })) }
    const bad: Design = { ...d, floors: [moved, ...d.floors.slice(1)] }
    const items = checklist(site, bad, budgets[d.regime], zone)
    expect(items.find((i) => i.rule.startsWith('Setbacks'))!.status).toBe('fail')
  })
})

describe('demo plots (build-plan §8): at least 2 designs that pass every item', () => {
  // Loaded through the same JSON the app bundles.
  it.each(PRESETS.map((p) => [p.name, p] as const))('%s', (_, p) => {
    for (const type of ['condo', 'office', 'hotel'] as BuildingType[]) {
      const edges = detectRoadEdges(p.ring, ROADS).map((e) => e ?? ({ kind: 'private', width: 0 } as EdgeSpec))
      expect(edges.some((e) => e.kind === 'road'), `${p.id} has a detected road`).toBe(true)
      const site = buildSite(p.ring, edges, { buildingType: type, stationDistanceM: null, stationApprox: false, hotelAsResidential: false })
      const envelopes = { mid: computeEnvelope(site, 'mid'), high: computeEnvelope(site, 'high') }
      const budgets = { mid: computeBudget(site, 'mid'), high: computeBudget(site, 'high') }
      const designs = generateDesigns({ site, envelopes, budgets })
      const passing = designs.filter((d) => d.floors.length && designPasses(checklist(site, d, budgets[d.regime], zone)))
      expect(passing.length, `${p.id} ${type}`).toBeGreaterThanOrEqual(2)
    }
  })
})
