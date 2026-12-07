import { useCallback, useEffect, useState } from 'react'
import { MapView, type MapHandle } from './map/MapView'
import { useStore, type BuildingType } from './state/store'
import { loadZones, lookupZone, plotAreaM2, SUPPORTED_ZONE, type ZoneResult } from './site/zones'

const TYPES: { id: BuildingType; label: string }[] = [
  { id: 'condo', label: 'Condo' },
  { id: 'office', label: 'Office' },
  { id: 'hotel', label: 'Hotel' },
]

const fmt = (n: number, d = 0) => n.toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: d })

function useZone(): { result: ZoneResult | null; error: string | null } {
  const plot = useStore((s) => s.plot)
  const [result, setResult] = useState<ZoneResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    let live = true
    if (!plot) {
      setResult(null)
      return
    }
    loadZones()
      .then((zones) => live && setResult(lookupZone(zones, plot)))
      .catch((e) => live && setError(String(e)))
    return () => {
      live = false
    }
  }, [plot])
  return { result, error }
}

function Badge({ tone, children }: { tone: 'ok' | 'warn' | 'bad' | 'info'; children: React.ReactNode }) {
  const cls = {
    ok: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
    warn: 'bg-amber-50 text-amber-800 ring-amber-600/20',
    bad: 'bg-rose-50 text-rose-700 ring-rose-600/20',
    info: 'bg-slate-100 text-slate-700 ring-slate-500/20',
  }[tone]
  return <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${cls}`}>{children}</span>
}

function ZonePanel() {
  const plot = useStore((s) => s.plot)
  const { result, error } = useZone()
  if (!plot) return <p className="text-sm text-slate-500">Draw a plot on the map to see its zone and the rules that apply.</p>
  if (error) return <p className="text-sm text-rose-700">Could not load zone data: {error}</p>
  return (
    <div className="space-y-3">
      <dl className="grid grid-cols-2 gap-y-1 text-sm">
        <dt className="text-slate-500">Plot area</dt>
        <dd className="text-right font-medium tabular-nums">{fmt(plotAreaM2(plot))} m²</dd>
        <dt className="text-slate-500">Vertices</dt>
        <dd className="text-right tabular-nums">{plot.length}</dd>
        <dt className="text-slate-500">Zone</dt>
        <dd className="text-right font-medium">{result?.zone ?? (result ? '—' : '…')}</dd>
      </dl>
      {result?.status === 'outside-plan' && <Badge tone="bad">Outside the Bangkok Comprehensive Plan area</Badge>}
      {result?.status === 'crosses' && (
        <Badge tone="bad">Plot crosses a zone boundary ({result.touching.join(', ')}). Redraw it inside one zone.</Badge>
      )}
      {result?.status === 'inside' && !result.supported && (
        <Badge tone="warn">Zone {result.zone} is not supported yet. This tool covers {SUPPORTED_ZONE} only.</Badge>
      )}
      {result?.status === 'inside' && result.supported && (
        <div className="flex flex-wrap gap-1.5">
          <Badge tone="ok">{SUPPORTED_ZONE} · high-density residential</Badge>
          {result.nearBoundary ? (
            <Badge tone="warn">Approx: {fmt(result.boundaryDistanceM ?? 0)} m from the zone edge; check the official map</Badge>
          ) : (
            <Badge tone="info">{fmt(result.boundaryDistanceM ?? 0)} m inside the zone edge</Badge>
          )}
        </div>
      )}
    </div>
  )
}

export default function App() {
  const [map, setMap] = useState<MapHandle | null>(null)
  const onReady = useCallback((h: MapHandle) => setMap(h), [])
  const drawing = useStore((s) => s.drawing)
  const plot = useStore((s) => s.plot)
  const buildingType = useStore((s) => s.buildingType)
  const setBuildingType = useStore((s) => s.setBuildingType)

  return (
    <div className="flex h-full flex-col">
      <header className="flex items-center justify-between border-b border-slate-200 bg-white px-5 py-3">
        <div>
          <h1 className="text-base font-semibold tracking-tight">Plot Envelope · Bangkok</h1>
          <p className="text-xs text-slate-500">What you can build on a plot in zone {SUPPORTED_ZONE}, under the Bangkok Comprehensive Plan 2013 (in force; 4th revision in draft)</p>
        </div>
      </header>
      <div className="flex min-h-0 flex-1">
        <aside className="w-72 shrink-0 space-y-6 overflow-y-auto border-r border-slate-200 bg-white p-5">
          <section className="space-y-2">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Plot</h2>
            <div className="flex gap-2">
              <button
                className="flex-1 rounded-lg bg-blue-600 px-3 py-2 text-sm font-medium text-white shadow-sm hover:bg-blue-700 disabled:opacity-50"
                disabled={!map || drawing}
                onClick={() => map?.startDrawing()}
              >
                {drawing ? 'Click to add points…' : plot ? 'Redraw plot' : 'Draw plot'}
              </button>
              {(plot || drawing) && (
                <button className="rounded-lg border border-slate-300 px-3 py-2 text-sm hover:bg-slate-50" onClick={() => map?.clearPlot()}>
                  Clear
                </button>
              )}
            </div>
            <p className="text-xs text-slate-500">
              {drawing ? 'Click each corner; click the first point (or double-click) to close.' : 'Drag corners to edit; drag a midpoint to add a corner.'}
            </p>
          </section>
          <section className="space-y-2">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Building type</h2>
            <div className="grid grid-cols-3 rounded-lg bg-slate-100 p-1 text-sm">
              {TYPES.map((t) => (
                <button
                  key={t.id}
                  className={`rounded-md py-1.5 font-medium ${buildingType === t.id ? 'bg-white shadow-sm' : 'text-slate-600'}`}
                  onClick={() => setBuildingType(t.id)}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </section>
        </aside>
        <main className="relative min-w-0 flex-1">
          <MapView onReady={onReady} />
        </main>
        <aside className="w-80 shrink-0 space-y-4 overflow-y-auto border-l border-slate-200 bg-white p-5">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Site</h2>
          <ZonePanel />
        </aside>
      </div>
    </div>
  )
}
