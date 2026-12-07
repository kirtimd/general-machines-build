import type { Feature, FeatureCollection, MultiPolygon, Polygon } from 'geojson'
import type { LngLat } from '../state/store'

/** Height source codes written by pipeline/merge.py (A4, D3). */
export type HeightSource = 'o' | 'l' | 'p' | 'g' | 'c' | 'e'

export const HEIGHT_SOURCES: Record<HeightSource, { label: string; color: [number, number, number] }> = {
  o: { label: 'OSM height', color: [203, 213, 225] },
  l: { label: 'OSM storeys × 3.2 m', color: [203, 213, 225] },
  p: { label: 'OSM building parts', color: [203, 213, 225] },
  g: { label: 'Google Open Buildings 2023', color: [199, 210, 254] },
  c: { label: 'Google, capped at 100 m', color: [165, 180, 252] },
  e: { label: 'Estimated from footprint', color: [253, 230, 170] },
}

export interface BuildingProps {
  id: string
  h: number
  s: HeightSource
  n?: string
}

export type Building = Feature<Polygon | MultiPolygon, BuildingProps>

interface ChunkIndex {
  origin: [number, number]
  cell: [number, number]
  cellMetres: number
  chunks: Record<string, number>
  sources: Record<string, number>
}

const BASE = '/data/site/buildings'
let indexPromise: Promise<ChunkIndex> | null = null
const chunkCache = new Map<string, Promise<Building[]>>()

export function loadIndex(): Promise<ChunkIndex> {
  indexPromise ??= fetch(`${BASE}/index.json`).then((r) => {
    if (!r.ok) throw new Error(`buildings index: HTTP ${r.status}`)
    return r.json()
  })
  return indexPromise
}

function loadChunk(key: string): Promise<Building[]> {
  let p = chunkCache.get(key)
  if (!p) {
    p = fetch(`${BASE}/${key}.geojson`)
      .then((r) => {
        if (!r.ok) throw new Error(`chunk ${key}: HTTP ${r.status}`)
        return r.json() as Promise<FeatureCollection<Polygon | MultiPolygon, BuildingProps>>
      })
      .then((fc) => fc.features as Building[])
    chunkCache.set(key, p)
    p.catch(() => chunkCache.delete(key))
  }
  return p
}

/** Chunk keys whose 500 m cells come within `radiusM` of a point. */
export function chunkKeysNear(index: ChunkIndex, [lng, lat]: LngLat, radiusM: number): string[] {
  const [lng0, lat0] = index.origin
  const [dlng, dlat] = index.cell
  const r = Math.ceil(radiusM / index.cellMetres)
  const ci = Math.floor((lng - lng0) / dlng)
  const cj = Math.floor((lat - lat0) / dlat)
  const keys: string[] = []
  for (let i = ci - r; i <= ci + r; i++) {
    for (let j = cj - r; j <= cj + r; j++) {
      const k = `${i}_${j}`
      if (k in index.chunks) keys.push(k)
    }
  }
  return keys
}

/** All bundled buildings within ~radius of a point (whole chunks, so a little more). */
export async function buildingsNear(center: LngLat, radiusM = 700): Promise<{ keys: string[]; buildings: Building[] }> {
  const index = await loadIndex()
  const keys = chunkKeysNear(index, center, radiusM)
  const parts = await Promise.all(keys.map(loadChunk))
  return { keys, buildings: parts.flat() }
}
