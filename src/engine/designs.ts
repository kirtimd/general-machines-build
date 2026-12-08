/**
 * Design generators (build-plan §3.5). Each design is a stack of floors, every floor a region inside the envelope.
 * The generator records what it believes (its claims) as it builds; the checklist re-measures the geometry and
 * fails any mismatch (D8), so a generator bug shows instead of hiding.
 */
import { area, clean, difference, fromRing, intersect, offset, pointInRegion, type Region } from '../geo/clip'
import { add, dot, len, scale, sub, type Pt } from '../geo/local'
import { MR33_FIRE_ROAD } from '../rules/control'
import { FLOOR_PLATE, MAIN_USE, PARKING, parkingSpacesFor, STOREY, type Use } from '../rules/mix'
import { GATES, STATION_RADIUS } from '../rules/y10'
import type { Budget } from './budget'
import { HIGH_RISE_HEIGHT } from '../rules/control'
import { regionAt, type Envelope, type Regime } from './envelope'
import { maxRow, type Edge, type Site } from './site'

export interface Floor {
  level: number
  z0: number
  z1: number
  use: Use
  region: Region
  /** Area as the generator computed it (the checklist re-measures). */
  area: number
}

export interface Claims {
  gfa: number
  floors: number
  height: number
  coverage: number
  openSpace: number
  planted: number
  byUse: Partial<Record<Use, number>>
  parkingSpaces: number
  parkingNeeded: number
}

export type DesignId = 'A' | 'B' | 'C' | 'A2'

export interface Design {
  id: DesignId
  name: string
  /** One line on the idea, for the design tab. */
  idea: string
  regime: Regime
  floors: Floor[]
  claims: Claims
  notes: string[]
  /** Empty when the design could not be built; reason says why. */
  reason?: string
}

/** High-rise footprints are capped at GFA ÷ this, so a big plot still gets a building, not a one-storey shed. */
const MIN_HIGH_FLOORS = 6
/** Floors smaller than this are not built (m²). */
export const MIN_FLOOR = 60
/** Width of hard paving kept clear around the building when computing planted area: the MR 33 fire road, else 0. */
export const hardRing = (regime: Regime) => (regime === 'high' ? MR33_FIRE_ROAD.value : 0)

/** Planted (permeable) ground for a building footprint: the plot outside the footprint and its paved ring. */
export function plantedArea(site: Site, footprint: Region, regime: Regime): number {
  const ring = hardRing(regime)
  const plot = fromRing(site.ring)
  const paved = ring > 0 ? offset(footprint, ring) : footprint
  return area(clean(difference(plot, paved)))
}

/** The most GFA of the main use the zone gates allow without a wider road or a station (Plan cl. 17(8)–(10)). */
export function mainUseCap(site: Site): number {
  const row = maxRow(site)
  const nearStation = site.stationDistanceM !== null && site.stationDistanceM <= STATION_RADIUS.value
  if (nearStation) return Infinity
  if (site.buildingType === 'hotel' && row < GATES.hotelRooms.minRow) return Math.floor((GATES.hotelRooms.threshold * 35) / 0.65)
  if (site.buildingType === 'office' && row < GATES.office.minRow) return GATES.office.threshold
  return Infinity
}

/** Retail allowed on the ground floor without a wider road (cl. 17(9)): under 5,000 m² below 12 m, under 10,000 below 16 m. */
export function retailCap(site: Site): number {
  const row = maxRow(site)
  const nearStation = site.stationDistanceM !== null && site.stationDistanceM <= STATION_RADIUS.value
  if (nearStation) return Infinity
  if (row < GATES.retailMid.minRow) return GATES.retailMid.threshold - 1
  if (row < GATES.retailLarge.minRow) return GATES.retailLarge.threshold - 1
  return Infinity
}

/** Shrink a region by an inward offset until area ≤ target (binary search on the offset). */
export function shrinkTo(region: Region, target: number): Region {
  if (area(region) <= target) return region
  let lo = 0
  let hi = 1
  while (area(clean(offset(region, -hi))) > target && hi < 200) hi *= 2
  for (let i = 0; i < 18; i++) {
    const mid = (lo + hi) / 2
    if (area(clean(offset(region, -mid))) > target) lo = mid
    else hi = mid
  }
  return clean(offset(region, -hi))
}

/**
 * Largest inward offset of `base` is not what we want: the smallest offset d ≥ 0 such that ok(offset(base, −d)).
 * ok must get easier as the footprint shrinks (coverage and planted area both do).
 */
function fitFootprint(base: Region, ok: (f: Region) => boolean): Region | null {
  if (area(base) < MIN_FLOOR) return null
  if (ok(base)) return base
  let lo = 0
  let hi = 1
  const at = (d: number) => clean(offset(base, -d))
  // ok holds for every smaller footprint, the empty one included: search for the smallest inset where it holds.
  while (hi < 512 && !ok(at(hi))) {
    lo = hi
    hi *= 2
  }
  if (!ok(at(hi))) return null
  for (let i = 0; i < 16; i++) {
    const mid = (lo + hi) / 2
    if (ok(at(mid))) hi = mid
    else lo = mid
  }
  const f = at(hi)
  return area(f) >= MIN_FLOOR ? f : null
}

/** Footprint inside the envelope at the ground-floor top that meets coverage and planted area at the target GFA. */
function footprintFor(site: Site, env: Envelope, budget: Budget, gfaTarget: number, groundTop: number, maxArea = Infinity): Region | null {
  const base = regionAt(env, groundTop)
  const covMax = budget.coverageMax(gfaTarget)
  const plantMin = budget.permeableMin(gfaTarget)
  return fitFootprint(base, (f) => {
    const a = area(f)
    return a <= Math.min(covMax, maxArea) + 1e-6 && site.landArea - a >= budget.openSpaceMin(gfaTarget) - 1e-6 && plantedArea(site, f, env.params.regime) >= plantMin - 1e-6
  })
}

interface StackSpec {
  /** Uses of the floors below the main use, bottom up, with their storey heights. */
  base: { use: Use; h: number }[]
  /** Region for the main-use floors (defaults to the footprint). */
  mainRegion?: Region
  footprint: Region
  mainUse: Use
  mainH: number
  gfaCap: number
  mainCap: number
  retailCap: number
}

/** Stack floors bottom up: each floor = its region ∩ allowed(top of floor), stopping at the budget or the envelope. */
function stack(env: Envelope, s: StackSpec): Floor[] {
  const floors: Floor[] = []
  const strictMax = env.params.regime === 'mid' ? HIGH_RISE_HEIGHT.value : Infinity
  let z = 0
  let gfa = 0
  let mainGfa = 0
  let retail = 0
  const push = (use: Use, h: number, src: Region): boolean => {
    const z1 = z + h
    if (z1 >= strictMax - 1e-9) return false
    let region = clean(intersect(src, regionAt(env, z1)))
    let a = area(region)
    if (a < MIN_FLOOR) return false
    let room = s.gfaCap - gfa
    if (use === s.mainUse) room = Math.min(room, s.mainCap - mainGfa)
    if (use === 'retail') room = Math.min(room, s.retailCap - retail)
    if (room < MIN_FLOOR) return false
    if (a > room) {
      region = shrinkTo(region, room)
      a = area(region)
      if (a < MIN_FLOOR) return false
    }
    floors.push({ level: floors.length + 1, z0: z, z1, use, region, area: a })
    z = z1
    gfa += a
    if (use === s.mainUse) mainGfa += a
    if (use === 'retail') retail += a
    return true
  }
  for (const b of s.base) {
    // Retail over its cap becomes lobby rather than stopping the building.
    if (b.use === 'retail' && area(s.footprint) > s.retailCap - retail) {
      if (!push('lobby', b.h, s.footprint)) return floors
    } else if (!push(b.use, b.h, s.footprint)) return floors
  }
  while (push(s.mainUse, s.mainH, s.mainRegion ?? s.footprint));
  return floors
}

/** Stack with as many parking floors as the main use needs (A12), adding one parking floor at a time. */
function stackWithParking(site: Site, env: Envelope, s: Omit<StackSpec, 'base'> & { ground: Use }): Floor[] {
  let best: Floor[] = []
  for (let k = 0; k <= 12; k++) {
    const base = [{ use: s.ground, h: STOREY.podium }, ...Array.from({ length: k }, () => ({ use: 'parking' as Use, h: STOREY.parking }))]
    const floors = stack(env, { ...s, base })
    best = floors
    const main = floors.filter((f) => f.use === s.mainUse).reduce((t, f) => t + f.area, 0)
    const parking = floors.filter((f) => f.use === 'parking').reduce((t, f) => t + f.area, 0)
    if (parking >= parkingSpacesFor(site.buildingType, main) * PARKING.areaPerSpace) return floors
    // Parking floors that did not get built (envelope or budget ran out): more won't help.
    if (floors.filter((f) => f.use === 'parking').length < k) return floors
  }
  return best
}

function claimsFor(site: Site, floors: Floor[], regime: Regime): Claims {
  const byUse: Partial<Record<Use, number>> = {}
  let gfa = 0
  for (const f of floors) {
    byUse[f.use] = (byUse[f.use] ?? 0) + f.area
    gfa += f.area
  }
  // The generator believes every floor sits on the ground floor's footprint.
  const ground = floors[0]
  const coverage = ground ? ground.area : 0
  const main = byUse[MAIN_USE[site.buildingType]] ?? 0
  return {
    gfa,
    floors: floors.length,
    height: floors.length ? floors[floors.length - 1].z1 : 0,
    coverage,
    openSpace: site.landArea - coverage,
    planted: ground ? plantedArea(site, ground.region, regime) : site.landArea,
    byUse,
    parkingSpaces: Math.floor((byUse.parking ?? 0) / PARKING.areaPerSpace),
    parkingNeeded: parkingSpacesFor(site.buildingType, main),
  }
}

function make(site: Site, id: DesignId, name: string, idea: string, regime: Regime, floors: Floor[], notes: string[], reason?: string): Design {
  return { id, name, idea, regime, floors, claims: claimsFor(site, floors, regime), notes, reason: floors.length ? undefined : (reason ?? 'Nothing fits.') }
}

/** The main road edge: the widest, then the longest. */
export function mainRoad(site: Site): Edge | null {
  const roads = site.edges.filter((e) => e.kind === 'road')
  if (!roads.length) return null
  return roads.reduce((a, b) => (b.width > a.width || (b.width === a.width && b.length > a.length) ? b : a))
}

/**
 * Tower rectangle of about `target` m² inside `region`, aligned to the road edge, as far from the road as it fits.
 * 1 m raster of the region (cells fully inside), prefix sums, a few aspect ratios; shrinks the target if nothing fits.
 */
export function towerRect(region: Region, road: Edge, target: number): Region | null {
  const u = scale(sub(road.b, road.a), 1 / (len(sub(road.b, road.a)) || 1))
  const n: Pt = [-u[1], u[0]] // CCW ring: the plot is on the left of a → b
  const toST = (p: Pt): Pt => [dot(sub(p, road.a), u), dot(sub(p, road.a), n)]
  const fromST = ([s, t]: Pt): Pt => add(road.a, add(scale(u, s), scale(n, t)))
  const inner = clean(offset(region, -0.71)) // a cell whose centre is in here lies wholly inside the region
  if (!inner.length) return null
  let s0 = Infinity, s1 = -Infinity, t0 = Infinity, t1 = -Infinity
  for (const poly of region) for (const p of poly.outer) {
    const [s, t] = toST(p)
    s0 = Math.min(s0, s); s1 = Math.max(s1, s); t0 = Math.min(t0, t); t1 = Math.max(t1, t)
  }
  s0 = Math.floor(s0); t0 = Math.floor(t0)
  const W = Math.ceil(s1 - s0)
  const H = Math.ceil(t1 - t0)
  if (W <= 0 || H <= 0 || W * H > 250_000) return null
  // P[j][i]: number of inside cells in [0, i) × [0, j)
  const P = new Int32Array((W + 1) * (H + 1))
  for (let j = 0; j < H; j++) {
    for (let i = 0; i < W; i++) {
      const c = pointInRegion(fromST([s0 + i + 0.5, t0 + j + 0.5]), inner) ? 1 : 0
      P[(j + 1) * (W + 1) + i + 1] = c + P[j * (W + 1) + i + 1] + P[(j + 1) * (W + 1) + i] - P[j * (W + 1) + i]
    }
  }
  const full = (i: number, j: number, w: number, h: number) =>
    P[(j + h) * (W + 1) + i + w] - P[j * (W + 1) + i + w] - P[(j + h) * (W + 1) + i] + P[j * (W + 1) + i] === w * h
  const centre = W / 2
  for (let tgt = target; tgt >= 150; tgt *= 0.85) {
    let best: { i: number; j: number; w: number; h: number; score: number } | null = null
    for (const asp of [1, 1.25, 1.5, 2, 2.5]) {
      for (const along of [true, false]) {
        const long = Math.round(Math.sqrt(tgt * asp))
        const short = Math.max(1, Math.round(tgt / long))
        const w = along ? long : short
        const h = along ? short : long
        if (w > W || h > H) continue
        for (let j = H - h; j >= 0; j--) {
          let found = -1
          let bestDev = Infinity
          for (let i = 0; i + w <= W; i++) {
            if (!full(i, j, w, h)) continue
            const dev = Math.abs(i + w / 2 - centre)
            if (dev < bestDev) [bestDev, found] = [dev, i]
          }
          if (found >= 0) {
            // Furthest from the road first; then closest to the target area; then centred.
            const score = j * 1e6 - Math.abs(w * h - tgt) * 10 - bestDev
            if (!best || score > best.score) best = { i: found, j, w, h, score }
            break
          }
        }
      }
    }
    if (best) {
      const { i, j, w, h } = best
      const [a, b, c, d]: Pt[] = [
        [s0 + i, t0 + j],
        [s0 + i + w, t0 + j],
        [s0 + i + w, t0 + j + h],
        [s0 + i, t0 + j + h],
      ]
      return fromRing([a, b, c, d].map(fromST))
    }
  }
  return null
}

export interface DesignInputs {
  site: Site
  envelopes: Record<Regime, Envelope>
  budgets: Record<Regime, Budget>
}

const MAIN_H: Record<Use, number> = { residential: STOREY.residential, hotel: STOREY.hotel, office: STOREY.office, retail: STOREY.podium, lobby: STOREY.podium, parking: STOREY.parking }

/** A: mid-rise block on the coverage-limited footprint, under 23 m and 10,000 m². */
function designA(x: DesignInputs): Design {
  const { site } = x
  const env = x.envelopes.mid
  const budget = x.budgets.mid
  const mainUse = MAIN_USE[site.buildingType]
  const name = 'A · Mid-rise block'
  const idea = 'Under 23 m and 10,000 m², so the lighter setbacks apply. Parking on the lower floors.'
  // On a big plot the full footprint would spend the whole budget on one or two floors: spread it over the floors
  // that fit under 23 m (ground floor plus main floors).
  const nMax = 1 + Math.floor((HIGH_RISE_HEIGHT.value - 0.01 - STOREY.podium) / MAIN_H[mainUse])
  const fp = footprintFor(site, env, budget, budget.gfaMax, STOREY.podium, budget.gfaMax / nMax)
  if (!fp) return make(site, 'A', name, idea, 'mid', [], [], 'The mid-rise footprint is too small once setbacks and open space are taken.')
  const floors = stackWithParking(site, env, { ground: 'parking', footprint: fp, mainUse, mainH: MAIN_H[mainUse], gfaCap: budget.gfaMax, mainCap: mainUseCap(site), retailCap: retailCap(site) })
  return make(site, 'A', name, idea, 'mid', floors, ['Ground floor: parking and lobby.'])
}

/** A2: the mid-rise block on a smaller footprint (85% of A's floor area), for more garden. Used when high-rise is blocked. */
function designA2(x: DesignInputs, a: Design): Design {
  const { site } = x
  const env = x.envelopes.mid
  const mainUse = MAIN_USE[site.buildingType]
  const name = 'A2 · Mid-rise, more garden'
  const idea = 'The mid-rise block on a smaller footprint: 85% of A’s floor area, more open, planted ground.'
  const target = 0.85 * a.claims.gfa
  const base = a.floors[0]?.region
  if (!base) return make(site, 'A2', name, idea, 'mid', [], [], 'No mid-rise footprint fits.')
  const build = (fp: Region) =>
    stackWithParking(site, env, { ground: 'parking', footprint: fp, mainUse, mainH: MAIN_H[mainUse], gfaCap: target, mainCap: mainUseCap(site), retailCap: retailCap(site) })
  const total = (fs: Floor[]) => fs.reduce((t, f) => t + f.area, 0)
  // Largest inset that still reaches the target.
  let lo = 0
  let hi = 30
  for (let i = 0; i < 14; i++) {
    const mid = (lo + hi) / 2
    const fp = clean(offset(base, -mid))
    if (area(fp) >= MIN_FLOOR && total(build(fp)) >= target - 1) lo = mid
    else hi = mid
  }
  const floors = build(clean(offset(base, -lo)))
  return make(site, 'A2', name, idea, 'mid', floors, ['Ground floor: parking and lobby.'])
}

/** B: podium (ground floor retail or lobby, parking above) plus a tower set back from the road. */
function designB(x: DesignInputs): Design {
  const { site } = x
  const env = x.envelopes.high
  const budget = x.budgets.high
  const mainUse = MAIN_USE[site.buildingType]
  const name = 'B · Podium + tower'
  const idea = `A podium with a ~${FLOOR_PLATE[site.buildingType].toLocaleString()} m² tower set back from the road, where the height plane allows the most height.`
  const road = mainRoad(site)
  const fp = footprintFor(site, env, budget, budget.gfaMax, STOREY.podium, budget.gfaMax / MIN_HIGH_FLOORS)
  if (!fp || !road) return make(site, 'B', name, idea, 'high', [], [], 'No high-rise footprint fits.')
  const mainH = MAIN_H[mainUse]
  const plate = FLOOR_PLATE[site.buildingType]
  const common = { footprint: fp, mainUse, mainH, gfaCap: budget.gfaMax, mainCap: mainUseCap(site), retailCap: retailCap(site) }
  // Size the podium first (parking for the target GFA), then fit the tallest tower whose rectangle clears the plane at its top.
  let floors: Floor[] = []
  for (let k = 1; k <= 12; k++) {
    const base = [{ use: 'retail' as Use, h: STOREY.podium }, ...Array.from({ length: k - 1 }, () => ({ use: 'parking' as Use, h: STOREY.parking }))]
    const podium = stack(env, { ...common, base, mainCap: 0 })
    if (podium.length < base.length) {
      floors = podium
      break
    }
    const podTop = podium[podium.length - 1].z1
    const podGfa = podium.reduce((t, f) => t + f.area, 0)
    const remaining = Math.min(budget.gfaMax - podGfa, mainUseCap(site))
    let rect: Region | null = null
    for (let nFloors = Math.max(1, Math.ceil(remaining / plate)); nFloors >= 1 && !rect; nFloors--) {
      const top = podTop + nFloors * mainH
      const r = clean(intersect(fp, regionAt(env, top)))
      if (area(r) >= MIN_FLOOR) rect = towerRect(r, road, Math.min(plate, remaining))
    }
    if (!rect) {
      floors = podium
      break
    }
    floors = stack(env, { ...common, base, mainRegion: rect })
    const main = floors.filter((f) => f.use === mainUse).reduce((t, f) => t + f.area, 0)
    const parking = floors.filter((f) => f.use === 'parking').reduce((t, f) => t + f.area, 0)
    if (parking >= parkingSpacesFor(site.buildingType, main) * PARKING.areaPerSpace) break
  }
  const notes = [floors[0]?.use === 'lobby' ? 'Ground floor: lobby (retail here would need a wider road, cl. 17(9)).' : 'Ground floor: retail and lobby.']
  return make(site, 'B', name, idea, 'high', floors, notes)
}

/** C: slab filling the coverage-limited footprint: fewer, larger floors, lower height. */
function designC(x: DesignInputs): Design {
  const { site } = x
  const env = x.envelopes.high
  const budget = x.budgets.high
  const mainUse = MAIN_USE[site.buildingType]
  const name = 'C · Slab'
  const idea = 'Every floor fills the footprint: fewer, larger floors and the lowest height for the floor area.'
  const fp = footprintFor(site, env, budget, budget.gfaMax, STOREY.podium, budget.gfaMax / MIN_HIGH_FLOORS)
  if (!fp) return make(site, 'C', name, idea, 'high', [], [], 'No high-rise footprint fits.')
  const floors = stackWithParking(site, env, { ground: 'retail', footprint: fp, mainUse, mainH: MAIN_H[mainUse], gfaCap: budget.gfaMax, mainCap: mainUseCap(site), retailCap: retailCap(site) })
  const notes = [floors[0]?.use === 'lobby' ? 'Ground floor: lobby (retail here would need a wider road, cl. 17(9)).' : 'Ground floor: retail and lobby.']
  return make(site, 'C', name, idea, 'high', floors, notes)
}

/** At least two designs: A, B, C; or A and A2 when the high-rise class is blocked (MR 33 cl. 2). */
export const NO_ROAD_REASON = 'No road edge: a building needs a road to face (and the height plane is measured from it). Mark the edge(s) the plot faces a road on.'

export function generateDesigns(x: DesignInputs): Design[] {
  const a = designA(x)
  const ds = !x.envelopes.high.gate.ok ? [a, designA2(x, a)] : [a, designB(x), designC(x)]
  // A plot with no road edge has no access and no height plane: offer the design ideas, but no massing.
  if (!x.site.edges.some((e) => e.kind === 'road'))
    return ds.map((d) => ({ ...d, floors: [], claims: claimsFor(x.site, [], d.regime), notes: [], reason: NO_ROAD_REASON }))
  return ds
}
