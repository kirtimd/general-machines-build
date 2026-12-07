/**
 * The space the building may fill (D4, D7).
 * Every rule is a setback per edge at height z; allowed(z) = plot − ∪ keep-out bands.
 * Road edges use square-ended bands (the road runs on past the corners); other edges use round ends
 * (Euclidean distance to the boundary).
 */
import { clean, difference, fromRing, segmentBand, union, area, type Region } from '../geo/clip'
import {
  buildingLine,
  clearSpace,
  HEIGHT_PLANE,
  HIGH_RISE_HEIGHT,
  MR33_ACCESS,
  MR33_SETBACK,
  openingsSetback,
  waterwaySetback,
} from '../rules/control'
import type { Edge, Site } from './site'

export type Regime = 'mid' | 'high'

export interface RegimeParams {
  regime: Regime
  label: string
  /** Minimum setback on private boundaries. */
  privateMin: number
  /** Minimum setback on road edges, before the building line and the height plane. */
  roadMin: number
  /** Envelope height cap: < 23 m for mid-rise; a display cap for high-rise (the plane governs). */
  maxHeight: number
  /** Why these minimums. */
  why: string
}

export const MID_MAX_HEIGHT = HIGH_RISE_HEIGHT.value // strictly below
export const HIGH_DISPLAY_CAP = 300
export const SLICE_M = 1

export function regimeParams(regime: Regime): RegimeParams {
  if (regime === 'mid') {
    // Assumes the building is over 9 m and over 15 m (it will be, to use the plot): openings 3 m, clear space 2 m.
    const openings = openingsSetback(15.1, 5).value
    const clear = clearSpace(15.1).value
    return {
      regime,
      label: 'Mid-rise: under 23 m and under 10,000 m²',
      privateMin: Math.max(openings, clear),
      roadMin: clear,
      maxHeight: MID_MAX_HEIGHT,
      why: `Private edges ${Math.max(openings, clear)} m (Ord. cl. 54 openings 3 m; cl. 55 clear space 2 m above 15 m). Road edges: building line, at least ${clear} m.`,
    }
  }
  return {
    regime,
    label: 'High-rise / extra-large: MR 33 applies',
    privateMin: MR33_SETBACK.value,
    roadMin: MR33_SETBACK.value,
    maxHeight: HIGH_DISPLAY_CAP,
    why: `Every edge ${MR33_SETBACK.value} m (MR 33 cl. 4), roads included.`,
  }
}

/** Setback (m) of one edge at height z (top of the slice). */
export function edgeSetback(edge: Edge, p: RegimeParams, z: number): number {
  if (edge.kind === 'road') {
    const plane = z / HEIGHT_PLANE.factor - edge.width
    return Math.max(buildingLine(edge.width).value, p.roadMin, plane, 0)
  }
  if (edge.kind === 'water') return Math.max(waterwaySetback(edge.width).value, p.privateMin)
  return p.privateMin
}

/** Which rule sets an edge's setback at height z: for the rules panel and the 3D labels. */
export function edgeSetbackReason(edge: Edge, p: RegimeParams, z: number): string {
  const s = edgeSetback(edge, p, z)
  if (edge.kind === 'road') {
    if (s === z / HEIGHT_PLANE.factor - edge.width && s > p.roadMin) return 'height plane'
    if (s === buildingLine(edge.width).value && s > p.roadMin) return 'building line'
    return p.regime === 'high' ? 'MR 33 6 m' : 'clear space'
  }
  if (edge.kind === 'water') return s > p.privateMin ? 'waterway' : p.regime === 'high' ? 'MR 33 6 m' : 'openings'
  return p.regime === 'high' ? 'MR 33 6 m' : 'openings / clear space'
}

export function allowedAt(site: Site, p: RegimeParams, z: number): Region {
  const bands: Region[] = site.edges.map((e) => segmentBand(e.a, e.b, edgeSetback(e, p, z), e.kind === 'road' ? 'square' : 'round'))
  return clean(difference(fromRing(site.ring), union(...bands)))
}

export interface Slice {
  z0: number
  z1: number
  region: Region
  area: number
}

export interface Gate {
  ok: boolean
  reason: string
}

/** MR 33 cl. 2: high-rise / extra-large needs a road edge with ROW ≥ 10 m and ≥ 12 m of frontage. */
export function highRiseGate(site: Site): Gate {
  const roads = site.edges.filter((e) => e.kind === 'road')
  if (roads.length === 0) return { ok: false, reason: 'No road edge: mark the edge(s) the plot faces a road on.' }
  const ok = roads.find((e) => e.width >= MR33_ACCESS.minRow && e.length >= MR33_ACCESS.frontage)
  if (ok) return { ok: true, reason: `Road ROW ${ok.width} m ≥ ${MR33_ACCESS.minRow} m with ${ok.length.toFixed(1)} m frontage ≥ ${MR33_ACCESS.frontage} m (MR 33 cl. 2).` }
  const wide = roads.find((e) => e.width >= MR33_ACCESS.minRow)
  if (wide) return { ok: false, reason: `Frontage on the ${wide.width} m road is ${wide.length.toFixed(1)} m; MR 33 cl. 2 needs ≥ ${MR33_ACCESS.frontage} m.` }
  return { ok: false, reason: `Widest road is ${Math.max(...roads.map((e) => e.width))} m; MR 33 cl. 2 needs ROW ≥ ${MR33_ACCESS.minRow} m for a building ≥ 23 m or ≥ 10,000 m².` }
}

export interface Envelope {
  params: RegimeParams
  gate: Gate
  slices: Slice[]
  /** Top of the highest non-empty slice. */
  top: number
  groundArea: number
  /** True when the envelope was cut off at the display cap rather than closing. */
  capped: boolean
}

/**
 * Sample allowed(z) every SLICE_M metres. Each slice [z0, z1] uses the setbacks at its top z1 (the stricter end).
 * Consecutive slices with identical setbacks are merged.
 */
export function computeEnvelope(site: Site, regime: Regime): Envelope {
  const params = regimeParams(regime)
  const gate = regime === 'high' ? highRiseGate(site) : { ok: true, reason: '' }
  const slices: Slice[] = []
  let prevKey = ''
  let capped = false
  for (let z1 = SLICE_M; ; z1 += SLICE_M) {
    if (z1 > params.maxHeight + 1e-9) {
      if (regime === 'high') capped = true
      break
    }
    const key = site.edges.map((e) => edgeSetback(e, params, z1).toFixed(3)).join('|')
    const last = slices[slices.length - 1]
    if (last && key === prevKey) {
      last.z1 = z1
      continue
    }
    const region = allowedAt(site, params, z1)
    if (region.length === 0) break
    slices.push({ z0: z1 - SLICE_M, z1, region, area: area(region) })
    prevKey = key
  }
  // Mid-rise: the top is strictly below 23 m; show it at 23 m but designs keep below (checked in the checklist).
  return { params, gate, slices, top: slices.length ? slices[slices.length - 1].z1 : 0, groundArea: slices[0]?.area ?? 0, capped }
}

/** The allowed region at an arbitrary height, from the sampled envelope. */
export function regionAt(env: Envelope, z: number): Region {
  const s = env.slices.find((sl) => z >= sl.z0 - 1e-9 && z <= sl.z1 + 1e-9)
  return s ? s.region : []
}
