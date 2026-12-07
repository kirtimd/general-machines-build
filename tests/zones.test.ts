import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { bbox } from '@turf/turf'
import { lookupZone } from '../src/site/zones'
import type { LngLat } from '../src/state/store'

const fc = JSON.parse(readFileSync(new URL('../public/data/zones.geojson', import.meta.url), 'utf8'))
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const zones = fc.features.map((f: any) => ({ feature: f, bbox: bbox(f) }))

/** ~40 x 40 m square centred on a lng/lat. */
function square([lng, lat]: LngLat, half = 20): LngLat[] {
  const dLat = half / 111_320
  const dLng = half / (111_320 * Math.cos((lat * Math.PI) / 180))
  return [
    [lng - dLng, lat - dLat],
    [lng + dLng, lat - dLat],
    [lng + dLng, lat + dLat],
    [lng - dLng, lat + dLat],
  ]
}

describe('lookupZone', () => {
  it('finds ย.10 at the Asok demo centre', () => {
    const r = lookupZone(zones, square([100.5705, 13.7424]))
    expect(r.status).toBe('inside')
    expect(r.zone).toBe('ย.10')
    expect(r.supported).toBe(true)
    expect(r.nearBoundary).toBe(false)
  })

  it('reports outside-plan far from Bangkok', () => {
    expect(lookupZone(zones, square([101.5, 14.5])).status).toBe('outside-plan')
  })

  it('reports crossing for a plot spanning a zone boundary', () => {
    // A long thin plot through the demo centre, 3 km wide: must cross the ย.10 edge.
    const r = lookupZone(zones, square([100.5705, 13.7424], 1500))
    expect(r.status).toBe('crosses')
    expect(r.supported).toBe(false)
  })
})

describe('pasted coordinates', () => {
  it('reads lat,lng or lng,lat lines and closes rings', async () => {
    const { parseCoords } = await import('../src/site/coords')
    const a = parseCoords('13.7424, 100.5705\n13.7430 100.5705\n100.5712, 13.7430\n13.7424,100.5705')
    expect(a).toEqual([[100.5705, 13.7424], [100.5705, 13.743], [100.5712, 13.743]])
    expect(parseCoords('{"type":"Polygon","coordinates":[[[100.57,13.74],[100.571,13.74],[100.571,13.741],[100.57,13.74]]]}')).toHaveLength(3)
    expect(typeof parseCoords('1, 2\n3, 4\n5, 6')).toBe('string') // ambiguous: not Bangkok degrees
    expect(typeof parseCoords('13.74, 100.57')).toBe('string') // too few corners
  })
})
