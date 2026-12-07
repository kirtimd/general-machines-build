import { useStore } from '../state/store'
import type { EngineResult } from '../engine/useEngine'
import type { EdgeKind } from '../engine/site'
import { edgeSetback, edgeSetbackReason } from '../engine/envelope'
import { EDGE_COLORS } from '../map/MapView'
import { Approx, fmt } from './ui'

const KINDS: { id: EdgeKind; label: string }[] = [
  { id: 'road', label: 'Road' },
  { id: 'private', label: 'Neighbour' },
  { id: 'water', label: 'Canal' },
]

const DEFAULT_WIDTH: Record<EdgeKind, number> = { road: 12, private: 0, water: 8 }

/** Edge letters A, B, C… in input order, as shown on the map. */
export const edgeLetter = (i: number) => (i < 26 ? String.fromCharCode(65 + i) : `E${i + 1}`)
/** Corner i joins edge i − 1 and edge i: named after both, e.g. "D–A". */
export const cornerName = (i: number, n: number) => `${edgeLetter((i - 1 + n) % n)}–${edgeLetter(i)}`

export function EdgesPanel({ engine }: { engine: EngineResult | null }) {
  const edges = useStore((s) => s.edges)
  const selected = useStore((s) => s.selectedEdge)
  const selectEdge = useStore((s) => s.selectEdge)
  const setEdge = useStore((s) => s.setEdge)
  const regime = useStore((s) => s.regime)
  if (!engine) return null
  const env = engine.envelopes[regime]
  const byIndex = new Map(engine.site.edges.map((e) => [e.index, e]))
  const noRoad = !edges.some((e) => e.kind === 'road')

  return (
    <div className="space-y-1.5">
      {noRoad && (
        <p className="rounded-md bg-amber-50 px-2 py-1.5 text-xs text-amber-800 ring-1 ring-amber-600/20">
          Mark the edge(s) the plot faces a road on. Click an edge on the map, or set it below.
        </p>
      )}
      {edges.map((spec, i) => {
        const e = byIndex.get(i)
        if (!e) return null
        const sb = edgeSetback(e, env.params, 0)
        const isSel = selected === i
        return (
          <div
            key={i}
            className={`rounded-lg border px-2 py-1.5 text-xs transition ${isSel ? 'border-blue-400 bg-blue-50/60' : 'border-slate-200 hover:border-slate-300'}`}
            onClick={() => selectEdge(i)}
          >
            <div className="flex items-center gap-2">
              <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: `rgb(${EDGE_COLORS[spec.kind].join(',')})` }} />
              <span className="font-semibold text-slate-700">{edgeLetter(i)}</span>
              <span className="tabular-nums text-slate-500">{fmt(e.length, 1)} m</span>
              <select
                className="ml-auto rounded border border-slate-200 bg-white px-1 py-0.5 text-xs"
                value={spec.kind}
                onChange={(ev) => {
                  const kind = ev.target.value as EdgeKind
                  setEdge(i, { kind, width: spec.kind === kind ? spec.width : DEFAULT_WIDTH[kind] })
                }}
              >
                {KINDS.map((k) => (
                  <option key={k.id} value={k.id}>
                    {k.label}
                  </option>
                ))}
              </select>
            </div>
            {spec.kind === 'road' && spec.roadName && (
              <div className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-600">
                <span className="truncate">{spec.roadName}</span>
                {spec.widthApprox && <Approx why="Detected from OSM; right-of-way estimated from the road's tags or class (A6). Check it and type the surveyed width." />}
              </div>
            )}
            {(spec.kind === 'road' || spec.kind === 'water') && (
              <label className="mt-1.5 flex items-center gap-2 text-slate-600">
                <span className="w-24 shrink-0">{spec.kind === 'road' ? 'ROW width' : 'Canal width'}</span>
                <input
                  type="range"
                  min={spec.kind === 'road' ? 3 : 2}
                  max={spec.kind === 'road' ? 60 : 40}
                  step={0.5}
                  value={spec.width}
                  onChange={(ev) => setEdge(i, { width: Number(ev.target.value) })}
                  className="min-w-0 flex-1 accent-orange-600"
                />
                <input
                  type="number"
                  min={1}
                  max={120}
                  step={0.5}
                  value={spec.width}
                  onChange={(ev) => {
                    const v = Number(ev.target.value)
                    if (Number.isFinite(v) && v > 0) setEdge(i, { width: Math.min(120, v) })
                  }}
                  className="w-14 rounded border border-slate-200 px-1 py-0.5 text-right tabular-nums"
                />
                <span>m</span>
              </label>
            )}
            <div className="mt-1 text-[11px] text-slate-500">
              Setback at ground: <span className="font-medium tabular-nums text-slate-700">{fmt(sb, 1)} m</span> · {edgeSetbackReason(e, env.params, 0)}
              {spec.kind === 'road' && ' · rises with height (2× plane)'}
            </div>
          </div>
        )
      })}
    </div>
  )
}
