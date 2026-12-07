import { useState } from 'react'
import type { MapHandle } from '../map/MapView'
import { useStore, type LngLat } from '../state/store'
import { plotAreaM2 } from '../site/zones'
import { cornerName } from './EdgesPanel'
import { fmt } from './ui'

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

function download(name: string, text: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([text], { type: 'application/geo+json' }))
  a.download = name
  a.click()
  URL.revokeObjectURL(a.href)
}

export function CornersPanel({ map }: { map: MapHandle | null }) {
  const plot = useStore((s) => s.plot)
  const edges = useStore((s) => s.edges)
  const [paste, setPaste] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [draft, setDraft] = useState<Record<string, string>>({})

  const commit = (i: number, axis: 0 | 1, value: string) => {
    const v = Number(value)
    setDraft((d) => {
      const n = { ...d }
      delete n[`${i}-${axis}`]
      return n
    })
    if (!plot || !Number.isFinite(v)) return
    const ring = plot.map((p) => [...p] as LngLat)
    ring[i][axis] = v
    map?.replaceGeometry(ring)
  }

  const exportPlot = () => {
    if (!plot) return
    const fc = {
      type: 'Feature',
      geometry: { type: 'Polygon', coordinates: [[...plot, plot[0]]] },
      properties: {
        area_m2: Math.round(plotAreaM2(plot) * 10) / 10,
        edges: edges.map((e, i) => ({ edge: String.fromCharCode(65 + i), kind: e.kind, width_m: e.kind === 'private' ? null : e.width, approx: !!e.widthApprox, road: e.roadName ?? null })),
        note: 'Drawn on a map; not a surveyed boundary.',
      },
    }
    download('plot.geojson', JSON.stringify(fc, null, 2))
  }

  return (
    <details className="text-xs">
      <summary className="cursor-pointer text-slate-500 hover:text-slate-700">Corners: exact coordinates, paste, export</summary>
      <div className="mt-2 space-y-2">
        {plot && (
          <table className="w-full tabular-nums">
            <thead className="text-slate-500">
              <tr>
                <th className="py-0.5 text-left font-medium">Corner</th>
                <th className="py-0.5 text-left font-medium">Latitude</th>
                <th className="py-0.5 text-left font-medium">Longitude</th>
              </tr>
            </thead>
            <tbody>
              {plot.map((p, i) => (
                <tr key={i}>
                  <td className="py-0.5 pr-1 text-slate-600">{cornerName(i, plot.length)}</td>
                  {([1, 0] as const).map((axis) => (
                    <td key={axis} className="py-0.5 pr-1">
                      <input
                        className="w-full rounded border border-slate-200 px-1 py-0.5"
                        value={draft[`${i}-${axis}`] ?? p[axis].toFixed(7)}
                        onChange={(e) => setDraft((d) => ({ ...d, [`${i}-${axis}`]: e.target.value }))}
                        onBlur={(e) => commit(i, axis, e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <textarea
          className="h-16 w-full rounded border border-slate-200 p-1 font-mono text-[11px]"
          placeholder={'Paste a surveyed outline: one "lat, lng" per line, or GeoJSON'}
          value={paste}
          onChange={(e) => setPaste(e.target.value)}
        />
        {error && <p className="text-rose-700">{error}</p>}
        <div className="flex gap-1.5">
          <button
            className="flex-1 rounded border border-slate-300 px-2 py-1 hover:bg-slate-50"
            onClick={() => {
              const r = parseCoords(paste)
              if (typeof r === 'string') return setError(r)
              setError(null)
              map?.loadPlot(r)
            }}
          >
            Use pasted plot
          </button>
          <button className="flex-1 rounded border border-slate-300 px-2 py-1 hover:bg-slate-50 disabled:opacity-50" disabled={!plot} onClick={exportPlot}>
            Export GeoJSON
          </button>
        </div>
        {plot && <p className="text-slate-400">Area {fmt(plotAreaM2(plot))} m². Coordinates are WGS84 decimal degrees.</p>}
      </div>
    </details>
  )
}
