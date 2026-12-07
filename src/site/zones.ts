import {
  bbox as turfBbox,
  booleanIntersects,
  booleanWithin,
  point,
  pointToLineDistance,
  polygon,
  polygonToLine,
} from '@turf/turf'
import type { Feature, FeatureCollection, LineString, MultiPolygon, Polygon } from 'geojson'
import type { LngLat } from '../state/store'
import { ringAreaM2 } from '../geo/local'

export const SUPPORTED_ZONE = 'ย.10'
/** Plots closer than this to a zone boundary are flagged: the KNS polygons are simplified (A5). */
export const NEAR_BOUNDARY_M = 50

type ZoneFeature = Feature<Polygon | MultiPolygon, { zone: string; category: string | null }>

interface IndexedZone {
  feature: ZoneFeature
  bbox: [number, number, number, number]
}

let zonesPromise: Promise<IndexedZone[]> | null = null

export function loadZones(): Promise<IndexedZone[]> {
  if (!zonesPromise) {
    zonesPromise = fetch('/data/zones.geojson')
      .then((r) => {
        if (!r.ok) throw new Error(`zones.geojson: HTTP ${r.status}`)
        return r.json() as Promise<FeatureCollection<Polygon | MultiPolygon, ZoneFeature['properties']>>
      })
      .then((fc) =>
        fc.features.map((f) => ({ feature: f as ZoneFeature, bbox: turfBbox(f) as IndexedZone['bbox'] })),
      )
  }
  return zonesPromise
}

export interface ZoneResult {
  /** Zone the plot lies in, if it lies wholly inside one zone. */
  zone: string | null
  /** Every zone the plot touches, in order of overlap found. */
  touching: string[]
  supported: boolean
  /** Distance from the plot to the nearest boundary of its zone, metres. */
  boundaryDistanceM: number | null
  nearBoundary: boolean
  status: 'inside' | 'crosses' | 'outside-plan'
}

export function plotFeature(ring: LngLat[]): Feature<Polygon> {
  return polygon([[...ring, ring[0]]])
}

/** Same measure as the engine (WGS84 metres at the plot), so the panels agree to the m². */
export function plotAreaM2(ring: LngLat[]): number {
  return ringAreaM2(ring)
}

function bboxOverlap(a: number[], b: number[]) {
  return a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1]
}

export function lookupZone(zones: IndexedZone[], ring: LngLat[]): ZoneResult {
  const plot = plotFeature(ring)
  const pb = turfBbox(plot)
  const hits = zones.filter((z) => bboxOverlap(pb, z.bbox) && booleanIntersects(plot, z.feature))
  const touching = [...new Set(hits.map((h) => h.feature.properties.zone))]

  if (hits.length === 0) {
    return { zone: null, touching, supported: false, boundaryDistanceM: null, nearBoundary: false, status: 'outside-plan' }
  }

  const container = hits.find((h) => booleanWithin(plot, h.feature))
  if (!container || touching.length > 1) {
    return { zone: null, touching, supported: false, boundaryDistanceM: 0, nearBoundary: true, status: 'crosses' }
  }

  // Distance from each plot vertex to the zone outline (all rings).
  const lines = polygonToLine(container.feature)
  const lineFeatures = 'features' in lines ? lines.features : [lines]
  let minKm = Infinity
  for (const v of ring) {
    for (const l of lineFeatures) {
      if (l.geometry.type === 'LineString') {
        minKm = Math.min(minKm, pointToLineDistance(point(v), l as Feature<LineString>, { units: 'kilometers' }))
      } else {
        for (const coords of l.geometry.coordinates) {
          minKm = Math.min(minKm, pointToLineDistance(point(v), { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: coords } }, { units: 'kilometers' }))
        }
      }
    }
  }
  const d = minKm * 1000
  const zone = container.feature.properties.zone
  return {
    zone,
    touching,
    supported: zone === SUPPORTED_ZONE,
    boundaryDistanceM: d,
    nearBoundary: d < NEAR_BOUNDARY_M,
    status: 'inside',
  }
}
