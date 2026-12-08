/**
 * The checklist (build-plan §3.6): every item is measured from the design's floors, not taken from the generator.
 * Item 12 compares the generator's claims with the measurements and fails any mismatch (D8).
 */
import { area, clean, difference, fromRing, union, type Region } from '../geo/clip'
import { distToRoadEdge, distToSegment, type Pt } from '../geo/local'
import {
  EIA,
  EXTRA_LARGE_GFA,
  HEIGHT_PLANE,
  HIGH_RISE_HEIGHT,
  MR33_ACCESS,
  MR33_FAR_CAP,
  waterwaySetback,
} from '../rules/control'
import { MAIN_USE, PARKING, parkingSpacesFor, ROOM, roomsFor, USE_LABEL, type Use } from '../rules/mix'
import { cite, type Cite } from '../rules/sources'
import { FAR, GATES, OSR, PERMEABLE_SHARE_OF_OSR, STATION_RADIUS, ZONE } from '../rules/y10'
import type { Budget } from './budget'
import { plantedArea, type Design } from './designs'
import { edgeSetback, highRiseGate, regimeParams, type Regime } from './envelope'
import { maxRow, type Site } from './site'

export type Status = 'pass' | 'fail' | 'flag' | 'info'

export interface CheckItem {
  n: number
  rule: string
  required: string
  actual: string
  status: Status
  approx?: string
  cites: Cite[]
}

export interface ZoneInfo {
  zone: string | null
  nearBoundary: boolean
  boundaryDistanceM: number | null
}

/**
 * Tolerances. Clipper rounds to the millimetre, and draws each round setback as chords that sag up to 5 mm
 * inside the true arc (ARC_TOL); a floor is offset from the envelope again, so a side can sag ~1 cm in all.
 * 2 cm is far inside survey precision (found by the property tests: 5.99 m vs 6 m at a canal-edge corner).
 */
const TOL_M = 0.02
const TOL_M2 = 0.5

const f0 = (n: number) => Math.round(n).toLocaleString('en-US')
const f1 = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 1, minimumFractionDigits: 1 })
const f2 = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 2, minimumFractionDigits: 2 })

export interface Measured {
  gfa: number
  floors: number
  height: number
  coverageRegion: Region
  coverage: number
  openSpace: number
  planted: number
  byUse: Partial<Record<Use, number>>
  /** The class the design actually falls in. */
  regime: Regime
}

export function measure(site: Site, design: Design): Measured {
  const byUse: Partial<Record<Use, number>> = {}
  let gfa = 0
  for (const f of design.floors) {
    const a = area(f.region)
    byUse[f.use] = (byUse[f.use] ?? 0) + a
    gfa += a
  }
  const height = Math.max(0, ...design.floors.map((f) => f.z1))
  const coverageRegion = design.floors.length ? clean(union(...design.floors.map((f) => f.region))) : []
  const coverage = area(coverageRegion)
  const regime: Regime = height >= HIGH_RISE_HEIGHT.value || gfa >= EXTRA_LARGE_GFA.value ? 'high' : 'mid'
  return {
    gfa,
    floors: design.floors.length,
    height,
    coverageRegion,
    coverage,
    openSpace: site.landArea - coverage,
    // The fire road applies if either the rules designed for or the measured class is high-rise (the stricter reading).
    planted: coverageRegion.length ? plantedArea(site, coverageRegion, regime === 'high' || design.regime === 'high' ? 'high' : 'mid') : site.landArea,
    byUse,
    regime,
  }
}

/** Smallest distance between a floor region and a plot edge (vertices both ways; road edges use the D4 metric). */
function minDistToEdge(region: Region, a: Pt, b: Pt, road: boolean): number {
  let d = Infinity
  const dist = road ? distToRoadEdge : distToSegment
  for (const poly of region) {
    for (const ring of [poly.outer, ...poly.holes]) {
      for (let i = 0; i < ring.length; i++) {
        d = Math.min(d, dist(ring[i], a, b))
        // Plot corners against the floor's sides (a floor side can pass a reflex corner between its vertices).
        const q = ring[(i + 1) % ring.length]
        d = Math.min(d, distToSegment(a, ring[i], q), distToSegment(b, ring[i], q))
      }
    }
  }
  return d
}

export function checklist(site: Site, design: Design, budget: Budget, zone: ZoneInfo): CheckItem[] {
  const m = measure(site, design)
  const items: CheckItem[] = []
  const add = (it: Omit<CheckItem, 'n'>) => items.push({ n: items.length + 1, ...it })
  const row = maxRow(site)
  const nearStation = site.stationDistanceM !== null && site.stationDistanceM <= STATION_RADIUS.value
  const anyApproxRoad = site.edges.some((e) => e.kind === 'road' && e.widthApprox)
  const roadApprox = anyApproxRoad ? 'Road width is an OSM default (A6)' : undefined

  // 1. Zone
  add({
    rule: 'Zone',
    required: ZONE.code,
    actual: zone.zone ?? 'unknown',
    status: zone.zone !== ZONE.code ? 'fail' : zone.nearBoundary ? 'flag' : 'pass',
    approx: zone.nearBoundary ? `${f0(zone.boundaryDistanceM ?? 0)} m from the zone edge (A5)` : undefined,
    cites: [ZONE.clause, cite('Assumption', 'A5')],
  })

  // 2. Use and its gates, from the measured use areas.
  const gateFails: string[] = []
  const gateNotes: string[] = []
  const hotel = m.byUse.hotel ?? 0
  const office = m.byUse.office ?? 0
  const retail = m.byUse.retail ?? 0
  const rooms = roomsFor(hotel)
  if (hotel > 0) {
    gateNotes.push(`${rooms} hotel rooms`)
    if (rooms > GATES.hotelRooms.threshold && row < GATES.hotelRooms.minRow && !nearStation) gateFails.push(`${rooms} rooms > ${GATES.hotelRooms.threshold} needs ROW ≥ ${GATES.hotelRooms.minRow} m`)
  }
  if (office > 0) {
    gateNotes.push(`${f0(office)} m² office`)
    if (office > GATES.office.threshold && row < GATES.office.minRow && !nearStation) gateFails.push(`office > ${f0(GATES.office.threshold)} m² needs ROW ≥ ${GATES.office.minRow} m`)
  }
  if (retail > 0) {
    gateNotes.push(`${f0(retail)} m² retail`)
    if (retail >= GATES.retailLarge.threshold && row < GATES.retailLarge.minRow && !nearStation) gateFails.push(`retail ≥ ${f0(GATES.retailLarge.threshold)} m² needs ROW ≥ ${GATES.retailLarge.minRow} m`)
    else if (retail >= GATES.retailMid.threshold && row < GATES.retailMid.minRow && !nearStation) gateFails.push(`retail ≥ ${f0(GATES.retailMid.threshold)} m² needs ROW ≥ ${GATES.retailMid.minRow} m`)
  }
  add({
    rule: 'Use permitted; road / station gates',
    required: `${USE_LABEL[MAIN_USE[site.buildingType]]} allowed in ${ZONE.code}; gates by size`,
    actual: gateFails.length
      ? gateFails.join('; ')
      : `Met (${nearStation ? `${Math.round(site.stationDistanceM ?? 0)} m from a station` : `ROW ${row} m`}${gateNotes.length ? '; ' + gateNotes.join(', ') : ''})`,
    status: gateFails.length ? 'fail' : 'pass',
    approx: [roadApprox, hotel > 0 ? 'Rooms from A11 placeholders' : undefined, nearStation && site.stationApprox ? 'Station distance to the station point (A10)' : undefined].filter(Boolean).join('; ') || undefined,
    cites: [GATES.hotelRooms.cite, GATES.office.cite, GATES.retailMid.cite, STATION_RADIUS.cite, ROOM.cite],
  })

  // 3. FAR
  const far = m.gfa / site.landArea
  const farCap = m.regime === 'high' ? Math.min(FAR.value, MR33_FAR_CAP.value) : FAR.value
  add({
    rule: 'Floor area ratio',
    required: `≤ ${farCap}${m.regime === 'high' ? ` (and ≤ ${MR33_FAR_CAP.value}, MR 33)` : ''}; GFA ≤ ${f0(budget.gfaMax)} m²`,
    actual: `${f2(far)} (${f0(m.gfa)} m²)`,
    status: far <= farCap + 1e-6 && m.gfa <= budget.gfaMax + TOL_M2 ? 'pass' : 'fail',
    cites: [FAR.cite, ...MR33_FAR_CAP.cite, ...budget.binding.cite],
  })

  // 4. Open space and planted area
  const osMin = budget.openSpaceMin(m.gfa)
  const plantMin = PERMEABLE_SHARE_OF_OSR.value * OSR.value * m.gfa
  add({
    rule: 'Open space; permeable planted ground',
    required: `≥ ${f0(osMin)} m² open; ≥ ${f0(plantMin)} m² planted`,
    actual: `${f0(m.openSpace)} m² open; ${f0(m.planted)} m² planted${m.regime === 'high' ? ' (outside the 6 m fire road)' : ''}`,
    status: m.openSpace >= osMin - TOL_M2 && m.planted >= plantMin - TOL_M2 ? 'pass' : 'fail',
    cites: [...budget.landOpenCite, OSR.cite, PERMEABLE_SHARE_OF_OSR.cite],
  })

  // 5. Setbacks for the design's real class, every floor to every edge; and every floor inside the plot.
  const params = regimeParams(m.regime)
  const plot = fromRing(site.ring)
  let worst: { slack: number; text: string } | null = null
  let outside = 0
  for (const f of design.floors) {
    outside += area(clean(difference(f.region, plot), 0.01))
    for (const e of site.edges) {
      if (e.kind === 'water') continue
      // Base setback without the height plane (item 6 checks the plane).
      const need = edgeSetback(e, params, 0)
      const d = minDistToEdge(f.region, e.a, e.b, e.kind === 'road')
      const slack = d - need
      if (!worst || slack < worst.slack) worst = { slack, text: `floor ${f.level}, edge ${String.fromCharCode(65 + e.index)}: ${f2(d)} m vs ${f2(need)} m` }
    }
  }
  add({
    rule: `Setbacks (${m.regime === 'high' ? 'MR 33: 6 m every edge' : 'mid-rise: building line, 3 m to neighbours'})`,
    required: 'Every floor clear of every edge; inside the plot',
    actual: outside > TOL_M2 ? `${f1(outside)} m² outside the plot` : worst ? `Tightest: ${worst.text}` : 'No floors',
    status: outside <= TOL_M2 && (!worst || worst.slack >= -TOL_M) ? 'pass' : 'fail',
    cites: [...params.privateMin === 6 ? [cite('MR33', 'cl. 4', 'L100–103')] : [cite('Ord', 'cl. 54', 'L640'), cite('Ord', 'cl. 55', 'L643')], cite('Ord', 'cl. 50', 'building line')],
  })

  // 6. Height plane from every road edge, at every vertex of every floor's top.
  const roads = site.edges.filter((e) => e.kind === 'road')
  let planeWorst: { slack: number; text: string } | null = null
  for (const f of design.floors) {
    for (const e of roads) {
      for (const poly of f.region) {
        for (const p of poly.outer) {
          const allowed = HEIGHT_PLANE.factor * (distToRoadEdge(p, e.a, e.b) + e.width)
          const slack = allowed - f.z1
          if (!planeWorst || slack < planeWorst.slack) planeWorst = { slack, text: `floor ${f.level} top ${f1(f.z1)} m ≤ ${f1(allowed)} m (edge ${String.fromCharCode(65 + e.index)})` }
        }
      }
    }
  }
  add({
    rule: 'Road height plane: H ≤ 2 × distance to the far side of the road',
    required: roads.length ? 'Every floor top under the plane of every road edge' : 'Needs a road edge',
    actual: planeWorst ? `Tightest: ${planeWorst.text}` : roads.length ? 'No floors' : 'No road edge',
    status: !roads.length ? 'fail' : !planeWorst || planeWorst.slack >= -TOL_M ? 'pass' : 'fail',
    approx: roadApprox,
    cites: [...HEIGHT_PLANE.cite, cite('Assumption', 'A13: plane from every road edge')],
  })

  // 7. MR 33 access (only when the design is high-rise or extra-large).
  if (m.regime === 'high') {
    const gate = highRiseGate(site)
    const bigOk = m.gfa <= MR33_ACCESS.bigGfa || row >= MR33_ACCESS.bigMinRow
    add({
      rule: 'MR 33 access road',
      required: `ROW ≥ ${MR33_ACCESS.minRow} m with ≥ ${MR33_ACCESS.frontage} m frontage; ≥ ${MR33_ACCESS.bigMinRow} m if GFA > ${f0(MR33_ACCESS.bigGfa)} m²`,
      actual: !gate.ok ? gate.reason : !bigOk ? `GFA ${f0(m.gfa)} m² on a ${row} m road` : gate.reason,
      status: gate.ok && bigOk ? 'pass' : 'fail',
      approx: roadApprox,
      cites: MR33_ACCESS.cite,
    })
  } else {
    add({ rule: 'MR 33 access road', required: 'Only for ≥ 23 m or ≥ 10,000 m²', actual: 'Not needed: mid-rise', status: 'pass', cites: MR33_ACCESS.cite })
  }

  // 8. Classification, stated.
  const classes = [
    m.gfa > 2_000 ? 'large (> 2,000 m²)' : null,
    m.height >= HIGH_RISE_HEIGHT.value ? 'high-rise (≥ 23 m)' : null,
    m.gfa >= EXTRA_LARGE_GFA.value ? 'extra-large (≥ 10,000 m²)' : null,
  ].filter(Boolean)
  add({
    rule: 'Building class',
    required: 'Stated',
    actual: `${f1(m.height)} m, ${f0(m.gfa)} m²: ${classes.length ? classes.join(', ') : 'ordinary'}`,
    status: m.regime === design.regime ? 'info' : 'flag',
    approx: m.regime !== design.regime ? `Designed under the ${design.regime}-rise rules but measures as ${m.regime}-rise` : undefined,
    cites: [...HIGH_RISE_HEIGHT.cite, ...EXTRA_LARGE_GFA.cite],
  })

  // 9. Waterway setback (only with a canal edge).
  const waters = site.edges.filter((e) => e.kind === 'water')
  if (waters.length) {
    let wWorst = Infinity
    let wNeed = 0
    for (const e of waters) {
      const need = Math.max(waterwaySetback(e.width).value, params.privateMin)
      for (const f of design.floors) {
        const d = minDistToEdge(f.region, e.a, e.b, false)
        if (d - need < wWorst - wNeed) [wWorst, wNeed] = [d, need]
      }
    }
    add({
      rule: 'Waterway setback',
      required: `≥ ${f1(wNeed)} m from the canal`,
      actual: Number.isFinite(wWorst) ? `${f2(wWorst)} m` : 'No floors',
      status: !Number.isFinite(wWorst) || wWorst >= wNeed - TOL_M ? 'pass' : 'fail',
      cites: waterwaySetback(10).cite,
    })
  }

  // 10. EIA (a flag, not pass/fail).
  const mainGfa = m.byUse[MAIN_USE[site.buildingType]] ?? 0
  const units = roomsFor(mainGfa)
  const eiaHit = site.buildingType !== 'office' && (units >= EIA.units || mainGfa >= EIA.gfa)
  add({
    rule: 'Environmental impact assessment',
    required: site.buildingType === 'office' ? 'Not on the size list for offices' : `Needed if ≥ ${EIA.units} units/rooms or ≥ ${f0(EIA.gfa)} m²`,
    actual: site.buildingType === 'office' ? '—' : `~${units} ${site.buildingType === 'hotel' ? 'rooms' : 'units'}, ${f0(mainGfa)} m²`,
    status: eiaHit ? 'flag' : 'info',
    approx: eiaHit ? 'EIA needed before a permit' : undefined,
    cites: [...EIA.cite, ROOM.cite],
  })

  // 11. Floor areas add up, per use.
  const sumFloors = design.floors.reduce((t, f) => t + area(f.region), 0)
  const sumUses = Object.values(m.byUse).reduce((t, v) => t + (v ?? 0), 0)
  add({
    rule: 'Floor areas add up',
    required: 'Σ floors = Σ uses = GFA',
    actual: `${f0(sumFloors)} = ${f0(sumUses)} = ${f0(design.claims.gfa)} m²`,
    status: Math.abs(sumFloors - sumUses) <= TOL_M2 && Math.abs(sumFloors - design.claims.gfa) <= TOL_M2 ? 'pass' : 'fail',
    cites: [cite('Plan', 'def. FAR', 'L48'), cite('Assumption', 'A3: parking counts')],
  })

  // 12. Consistency: the generator's claims against the measurements (D8).
  const c = design.claims
  const mism: string[] = []
  const cmp = (label: string, claim: number, actual: number, tol: number, fmt = f0) => {
    if (Math.abs(claim - actual) > tol) mism.push(`${label} ${fmt(claim)} vs ${fmt(actual)}`)
  }
  cmp('GFA', c.gfa, m.gfa, TOL_M2)
  cmp('floors', c.floors, m.floors, 0)
  cmp('height', c.height, m.height, TOL_M, f2)
  cmp('coverage', c.coverage, m.coverage, TOL_M2)
  cmp('open space', c.openSpace, m.openSpace, TOL_M2)
  cmp('planted', c.planted, m.planted, TOL_M2)
  for (const u of Object.keys({ ...c.byUse, ...m.byUse }) as Use[]) cmp(USE_LABEL[u], c.byUse[u] ?? 0, m.byUse[u] ?? 0, TOL_M2)
  add({
    rule: 'Consistency: stated = measured',
    required: 'GFA, floors, height, coverage, open space, planted, uses',
    actual: mism.length ? mism.join('; ') : 'All match',
    status: mism.length ? 'fail' : 'pass',
    cites: [cite('Assumption', 'D8: the checklist measures the design')],
  })

  // 13. Parking (A12 placeholder).
  const need = parkingSpacesFor(site.buildingType, mainGfa)
  const have = Math.floor((m.byUse.parking ?? 0) / PARKING.areaPerSpace)
  add({
    rule: 'Parking',
    required: `≥ ${need} spaces`,
    actual: `${have} spaces (${f0(m.byUse.parking ?? 0)} m² at ${PARKING.areaPerSpace} m²)`,
    status: have >= need ? 'pass' : 'fail',
    approx: 'Ratio assumed, not sourced (A12)',
    cites: [PARKING.cite],
  })

  return items
}

export const designPasses = (items: CheckItem[]) => items.every((i) => i.status !== 'fail')
