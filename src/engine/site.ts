/** The engine's view of a plot: local metres, CCW ring, one spec per edge (edge i runs ring[i] → ring[i+1]). */
import { ensureCCW, len, signedArea, sub, type Pt, type Frame, makeFrame } from '../geo/local'
import type { BuildingType, LngLat } from '../state/store'

export type EdgeKind = 'road' | 'private' | 'water'

export interface EdgeSpec {
  kind: EdgeKind
  /** Road: right-of-way width (A6). Waterway: width. Ignored for private boundaries. */
  width: number
  /** True when the width is an OSM/class default rather than user-entered (A6). */
  widthApprox?: boolean
  /** OSM name of the road, when the edge was detected from OSM. */
  roadName?: string
  /** Set once the user edits the edge: auto-detection never overwrites it. */
  touched?: boolean
}

export interface SiteOptions {
  buildingType: BuildingType
  /** Distance from the plot to the nearest station platform, metres (A10); null if unknown. */
  stationDistanceM: number | null
  stationApprox: boolean
  /** Hotel open space at 30% of land instead of 10% (zone-recommendation §4, Ord. def. 112). */
  hotelAsResidential: boolean
}

export interface Edge extends EdgeSpec {
  index: number // index into the user's (input-order) edge list
  a: Pt
  b: Pt
  length: number
}

export interface Site extends SiteOptions {
  frame: Frame
  ring: Pt[] // CCW, local metres
  edges: Edge[] // aligned with ring: edges[i] runs ring[i] → ring[i+1]
  landArea: number
}

export function buildSite(ringLngLat: LngLat[], specs: EdgeSpec[], opts: SiteOptions): Site {
  const frame = makeFrame(ringLngLat)
  const local = ringLngLat.map(frame.toLocal)
  const n = local.length
  const reversed = signedArea(local) < 0
  const ring = ensureCCW(local)
  const edges: Edge[] = ring.map((a, i) => {
    const b = ring[(i + 1) % n]
    // After reversal, CCW edge i is input edge n-2-i (mod n), traversed backwards.
    const index = reversed ? (((n - 2 - i) % n) + n) % n : i
    const spec = specs[index] ?? { kind: 'private', width: 0 }
    return { ...spec, index, a, b, length: len(sub(b, a)) }
  })
  return { ...opts, frame, ring, edges, landArea: Math.abs(signedArea(ring)) }
}

export const roadEdges = (site: Site) => site.edges.filter((e) => e.kind === 'road')
export const maxRow = (site: Site) => Math.max(0, ...roadEdges(site).map((e) => e.width))
