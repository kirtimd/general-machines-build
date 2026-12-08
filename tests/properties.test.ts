/**
 * Property tests (build-plan §6), over random simple polygons, road widths 4–40 m and the three building types:
 * - the engine never throws;
 * - every design passes its own checklist (the checklist re-measures the floors, D8);
 * - Σ floor areas = the design's GFA;
 * - every floor lies inside the envelope at its top, from the reference boolean (allowedAt), not the sampled one.
 */
import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import type { EdgeSpec } from '../src/engine/site'
import { allowedAt } from '../src/engine/envelope'
import { checklist, designPasses } from '../src/engine/checklist'
import { compute } from '../src/engine/useEngine'
import { area, difference } from '../src/geo/clip'
import { metresPerDegree } from '../src/geo/local'
import type { BuildingType, LngLat } from '../src/state/store'

const LAT0 = 13.7424
const LNG0 = 100.5705
const [KX, KY] = metresPerDegree(LAT0)
const toLngLat = (pts: [number, number][]): LngLat[] => pts.map(([x, y]) => [LNG0 + x / KX, LAT0 + y / KY])
const zone = { zone: 'ย.10', nearBoundary: false, boundaryDistanceM: 300 }

/** A star-shaped polygon (so always simple): sorted angles, a radius per vertex. Spans small soi plots to ~2 ha. */
const starPolygon = fc
  .record({
    n: fc.integer({ min: 3, max: 9 }),
    scale: fc.double({ min: 15, max: 90, noNaN: true }),
    seed: fc.array(fc.tuple(fc.double({ min: 0, max: 1, noNaN: true }), fc.double({ min: 0.55, max: 1, noNaN: true })), { minLength: 9, maxLength: 9 }),
    rot: fc.double({ min: 0, max: 2 * Math.PI, noNaN: true }),
  })
  .map(({ n, scale, seed, rot }) => {
    // Evenly spread angles with jitter, so no two vertices coincide and no edge is degenerate.
    return seed.slice(0, n).map(([j, r], i) => {
      const a = rot + ((i + 0.15 + 0.7 * j) / n) * 2 * Math.PI
      return [scale * r * Math.cos(a), scale * r * Math.sin(a)] as [number, number]
    })
  })

/** A rotated rectangle W × D: the common case, with extreme aspect ratios. */
const rectangle = fc
  .record({ w: fc.double({ min: 8, max: 120, noNaN: true }), d: fc.double({ min: 8, max: 120, noNaN: true }), rot: fc.double({ min: 0, max: Math.PI, noNaN: true }) })
  .map(({ w, d, rot }) => {
    const c = Math.cos(rot)
    const s = Math.sin(rot)
    return ([[0, 0], [w, 0], [w, d], [0, d]] as [number, number][]).map(([x, y]) => [x * c - y * s, x * s + y * c] as [number, number])
  })

const edgeKind = fc.oneof(
  { weight: 3, arbitrary: fc.constant<EdgeSpec>({ kind: 'private', width: 0 }) },
  { weight: 2, arbitrary: fc.integer({ min: 4, max: 40 }).map((w): EdgeSpec => ({ kind: 'road', width: w })) },
  { weight: 1, arbitrary: fc.integer({ min: 4, max: 30 }).map((w): EdgeSpec => ({ kind: 'water', width: w })) },
)

const scenario = fc
  .tuple(fc.oneof(starPolygon, rectangle), fc.array(edgeKind, { minLength: 9, maxLength: 9 }), fc.constantFrom<BuildingType>('condo', 'office', 'hotel'), fc.option(fc.integer({ min: 0, max: 1500 })))
  .map(([pts, kinds, type, station]) => {
    const edges = pts.map((_, i) => kinds[i])
    // Most real plots face at least one road; keep a share with none (the "no road edge" case).
    return { pts, edges, type, station }
  })

describe('engine properties (fast-check)', () => {
  it('designs pass their checklists, floors add up and sit inside the envelope', () => {
    let checked = 0
    let runs = 0
    fc.assert(
      fc.property(scenario, ({ pts, edges, type, station }) => {
        const r = compute(toLngLat(pts), edges, type, false, station == null ? null : { distanceM: station, approx: false })
        runs++
        checked += r.designs.filter((d) => d.floors.length).length
        for (const d of r.designs) {
          if (!d.floors.length) continue // an explained empty design (e.g. the plot is too small) is allowed
          const items = checklist(r.site, d, r.budgets[d.regime], zone)
          const fails = items.filter((i) => i.status === 'fail').map((i) => `${i.n} ${i.rule}: ${i.actual}`)
          expect(fails, `${d.id} fails`).toEqual([])
          expect(designPasses(items)).toBe(true)

          const sum = d.floors.reduce((s, f) => s + area(f.region), 0)
          expect(Math.abs(sum - d.claims.gfa), `${d.id} Σ floors vs GFA`).toBeLessThan(0.5)

          const params = r.envelopes[d.regime].params
          for (const f of d.floors) {
            const outside = area(difference(f.region, allowedAt(r.site, params, f.z1)))
            expect(outside, `${d.id} level ${f.level} outside allowed(${f.z1.toFixed(1)} m)`).toBeLessThan(0.5)
          }
        }
      }),
      { numRuns: Number(process.env.FC_RUNS ?? 150), seed: Number(process.env.FC_SEED ?? 20261208) },
    )
    // Not vacuous: most scenarios produce real massing to check.
    console.log(`property runs: ${runs}, designs with floors checked: ${checked}`)
    expect(checked).toBeGreaterThan(runs)
  }, 240_000)

  it('the engine never throws on bad rings (self-intersecting, duplicate or collinear corners, slivers)', () => {
    const anyRing = fc.array(fc.tuple(fc.double({ min: -80, max: 80, noNaN: true }), fc.double({ min: -80, max: 80, noNaN: true })), { minLength: 3, maxLength: 8 })
    fc.assert(
      fc.property(anyRing, fc.array(edgeKind, { minLength: 8, maxLength: 8 }), (pts, kinds) => {
        const edges = pts.map((_, i) => kinds[i])
        compute(toLngLat(pts as [number, number][]), edges, 'condo', false, null)
      }),
      { numRuns: 150, seed: 7 },
    )
    // Hand-picked degenerate cases.
    const bad: [number, number][][] = [
      [[0, 0], [40, 40], [40, 0], [0, 40]], // bow-tie
      [[0, 0], [30, 0], [60, 0]], // collinear
      [[0, 0], [0, 0], [0, 0]], // one point
      [[0, 0], [50, 0], [50, 0.2]], // 3-vertex sliver
      [[0, 0], [40, 0], [40, 40], [40, 40], [0, 40]], // duplicate corner
    ]
    for (const p of bad) compute(toLngLat(p), p.map(() => ({ kind: 'road', width: 12 }) as EdgeSpec), 'office', false, null)
  })
})

describe('self-crossing outlines', () => {
  it('finds a bow-tie and passes simple shapes', async () => {
    const { selfCrossings } = await import('../src/geo/local')
    expect(selfCrossings([[0, 0], [40, 40], [40, 0], [0, 40]])).toEqual([[0, 2]])
    expect(selfCrossings([[0, 0], [40, 0], [40, 40], [0, 40]])).toEqual([])
    expect(selfCrossings([[0, 0], [60, 0], [60, 30], [30, 30], [30, 60], [0, 60]])).toEqual([]) // L-shape
    fc.assert(fc.property(starPolygon, (p) => selfCrossings(p).length === 0))
  })
})
