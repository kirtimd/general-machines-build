import type { LngLat } from '../state/store'

/**
 * Parse pasted coordinates: GeoJSON (Polygon, Feature, FeatureCollection), or one "a, b" pair per line in either
 * order (in Bangkok, latitude ≈ 13.7 and longitude ≈ 100.5, so the order is unambiguous).
 */
export function parseCoords(text: string): LngLat[] | string {
  const t = text.trim()
  if (!t) return 'Paste coordinates first.'
  if (t.startsWith('{')) {
    try {
      const j = JSON.parse(t)
      const g = j.type === 'FeatureCollection' ? j.features?.[0]?.geometry : j.type === 'Feature' ? j.geometry : j
      if (g?.type !== 'Polygon') return 'GeoJSON must be a Polygon (or a Feature with one).'
      const ring = (g.coordinates[0] as number[][]).map((c) => [c[0], c[1]] as LngLat)
      return close(ring)
    } catch {
      return 'Not valid JSON.'
    }
  }
  const pts: LngLat[] = []
  for (const line of t.split(/\n+/)) {
    const nums = line.match(/-?\d+(\.\d+)?/g)?.map(Number)
    if (!nums || nums.length < 2) continue
    const [a, b] = nums
    if (Math.abs(a) <= 90 && Math.abs(b) > 90) pts.push([b, a])
    else if (Math.abs(b) <= 90 && Math.abs(a) > 90) pts.push([a, b])
    else return `Can't tell latitude from longitude in "${line.trim()}". Use decimal degrees (UTM is not supported yet).`
  }
  return close(pts)
}

function close(ring: LngLat[]): LngLat[] | string {
  const r = [...ring]
  if (r.length > 1 && r[0][0] === r[r.length - 1][0] && r[0][1] === r[r.length - 1][1]) r.pop()
  if (r.length < 3) return 'Need at least 3 corners.'
  return r
}
