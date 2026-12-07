import { describe, expect, it } from 'vitest'
import { buildSite, type EdgeSpec } from '../src/engine/site'
import { allowedAt, computeEnvelope, highRiseGate, regimeParams } from '../src/engine/envelope'
import { area } from '../src/geo/clip'
import { buildingLine } from '../src/rules/control'
import type { LngLat } from '../src/state/store'
import { metresPerDegree } from '../src/geo/local'

const LAT0 = 13.7424
const LNG0 = 100.5705
const [KX, KY] = metresPerDegree(LAT0)

/** Build a lng/lat ring from local metre coordinates around the demo centre. */
function ringFromMetres(pts: [number, number][]): LngLat[] {
  return pts.map(([x, y]) => [LNG0 + x / KX, LAT0 + y / KY])
}

const opts = { buildingType: 'condo' as const, stationDistanceM: null, stationApprox: false, hotelAsResidential: false }

// 40 x 40 m, CCW from the south-west corner; edge 0 is the south edge.
const square = ringFromMetres([[0, 0], [40, 0], [40, 40], [0, 40]])
const southRoad = (w: number): EdgeSpec[] => [
  { kind: 'road', width: w },
  { kind: 'private', width: 0 },
  { kind: 'private', width: 0 },
  { kind: 'private', width: 0 },
]

describe('building line (Ord. cl. 50 / MR 55 cl. 41)', () => {
  it.each([
    [4, 1], // 3 m from the centreline of a 4 m road
    [8, 2], // 6 m from the centreline of an 8 m road
    [12, 1.2],
    [20, 2],
    [30, 2],
  ])('ROW %d m → %d m from the plot edge', (w, d) => {
    expect(buildingLine(w).value).toBeCloseTo(d, 6)
  })
})

describe('envelope, 40 × 40 m plot, 12 m road on the south side (D4 worked example)', () => {
  const site = buildSite(square, southRoad(12), opts)
  const high = regimeParams('high')

  it('has 1,600 m² of land', () => {
    expect(site.landArea).toBeCloseTo(1600, 0)
  })

  it('high-rise: 28 × 28 = 784 m² while MR 33’s 6 m governs (up to 36 m)', () => {
    expect(area(allowedAt(site, high, 10))).toBeCloseTo(784, 0)
    expect(area(allowedAt(site, high, 36))).toBeCloseTo(784, 0)
  })

  it('high-rise: the height plane takes over above 36 m', () => {
    expect(area(allowedAt(site, high, 50))).toBeCloseTo(28 * 21, 0) // road setback 13 m
    expect(area(allowedAt(site, high, 80))).toBeCloseTo(28 * 6, 0) // road setback 28 m
  })

  it('high-rise: closes at 92 m (sampled at 1 m, each slice checked at its top → 91 m)', () => {
    expect(allowedAt(site, high, 92.5)).toEqual([])
    expect(area(allowedAt(site, high, 91.5))).toBeGreaterThan(0)
    const env = computeEnvelope(site, 'high')
    expect(env.top).toBeGreaterThanOrEqual(91)
    expect(env.top).toBeLessThanOrEqual(92)
    expect(env.capped).toBe(false)
  })

  it('mid-rise: 3 m private, 2 m road → 34 × 35 m, flat up to 23 m (the plane needs z > 28 m)', () => {
    const env = computeEnvelope(site, 'mid')
    expect(env.slices).toHaveLength(1)
    expect(env.top).toBe(23)
    expect(env.groundArea).toBeCloseTo(34 * 35, 0)
  })

  it('high-rise gate passes: ROW 12 m ≥ 10 m, frontage 40 m ≥ 12 m', () => {
    expect(highRiseGate(site).ok).toBe(true)
  })
})

describe('high-rise gate (MR 33 cl. 2)', () => {
  it('fails on an 8 m road', () => {
    const site = buildSite(square, southRoad(8), opts)
    expect(highRiseGate(site).ok).toBe(false)
  })
  it('fails with no road edge', () => {
    const site = buildSite(square, southRoad(12).map(() => ({ kind: 'private' as const, width: 0 })), opts)
    expect(highRiseGate(site).ok).toBe(false)
  })
  it('fails with only 10 m of frontage', () => {
    const narrow = ringFromMetres([[0, 0], [10, 0], [10, 60], [0, 60]])
    const site = buildSite(narrow, southRoad(12), opts)
    expect(highRiseGate(site).ok).toBe(false)
  })
})

describe('edge order survives a clockwise input ring', () => {
  it('maps the road to the same physical edge', () => {
    // Same square drawn clockwise: input edge 0 is the west edge (0,0)→(0,40); make the south edge the road.
    const cw = ringFromMetres([[0, 0], [0, 40], [40, 40], [40, 0]])
    // Input edges: 0 west, 1 north, 2 east, 3 south (40,0)→(0,0).
    const specs: EdgeSpec[] = [
      { kind: 'private', width: 0 },
      { kind: 'private', width: 0 },
      { kind: 'private', width: 0 },
      { kind: 'road', width: 12 },
    ]
    const site = buildSite(cw, specs, opts)
    const road = site.edges.find((e) => e.kind === 'road')!
    expect(road.index).toBe(3)
    // The road edge lies along y ≈ min y (the south side).
    const minY = Math.min(...site.ring.map((p) => p[1]))
    expect(Math.abs(road.a[1] - minY)).toBeLessThan(0.01)
    expect(Math.abs(road.b[1] - minY)).toBeLessThan(0.01)
    expect(area(allowedAt(site, regimeParams('high'), 50))).toBeCloseTo(28 * 21, 0)
  })
})

describe('concave plot (L shape)', () => {
  it('keeps both arms; the setbacks follow the real outline', () => {
    // L: 60 × 20 m bottom arm + 20 × 40 m left arm. Road along the bottom.
    const L = ringFromMetres([[0, 0], [60, 0], [60, 20], [20, 20], [20, 60], [0, 60]])
    const specs: EdgeSpec[] = [{ kind: 'road', width: 12 }, ...Array(5).fill({ kind: 'private', width: 0 })]
    const site = buildSite(L, specs, opts)
    expect(site.landArea).toBeCloseTo(60 * 20 + 20 * 40, 0)
    const r = allowedAt(site, regimeParams('high'), 10)
    // Inset 6 m: bottom arm x∈[6,54], y∈[6,14]; left arm x∈[6,14], y∈[6,54] → 48·8 + 8·48 − 8·8 = 704.
    // Plus the reflex corner: setback is distance to the boundary, so near (20,20) the allowed region reaches
    // round the corner: + (6² − π·6²/4).
    expect(area(r)).toBeCloseTo(704 + 36 - 9 * Math.PI, 1)
    expect(r).toHaveLength(1)
  })
})

describe('fast envelope matches the reference boolean at every slice', () => {
  const shapes: Record<string, [number, number][]> = {
    square: [[0, 0], [40, 0], [40, 40], [0, 40]],
    L: [[0, 0], [60, 0], [60, 20], [20, 20], [20, 60], [0, 60]],
    skewed: [[0, 0], [70, 8], [55, 50], [12, 62], [-6, 30]],
  }
  for (const [name, pts] of Object.entries(shapes)) {
    for (const regime of ['mid', 'high'] as const) {
      it(`${name}, ${regime}`, () => {
        const ring = ringFromMetres(pts)
        const specs: EdgeSpec[] = pts.map((_, i) => (i === 0 ? { kind: 'road', width: 12 } : i === 2 ? { kind: 'road', width: 8 } : { kind: 'private', width: 0 }))
        const site = buildSite(ring, specs, opts)
        const env = computeEnvelope(site, regime)
        const p = regimeParams(regime)
        for (const sl of env.slices) {
          expect(sl.area).toBeCloseTo(area(allowedAt(site, p, sl.z1)), 0) // ±0.5 m²: mm rounding
        }
      })
    }
  }
})
