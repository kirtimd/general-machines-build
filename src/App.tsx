import { useCallback, useEffect, useMemo, useState } from 'react'
import { MapView, type MapHandle } from './map/MapView'
import { useStore, type BuildingType } from './state/store'
import { loadZones, lookupZone, plotAreaM2, SUPPORTED_ZONE, type ZoneResult } from './site/zones'
import { useEngine } from './engine/useEngine'
import { PRESETS } from './site/presets'
import { CornersPanel } from './ui/CornersPanel'
import { detectRoadEdges, loadRoads, loadTransit, nearestStation, roadIssues } from './site/roads'
import { EdgesPanel, cornerName, edgeLetter } from './ui/EdgesPanel'
import { RulesPanel } from './ui/RulesPanel'
import { DesignsPanel, useDesignChecks } from './ui/DesignsPanel'
import type { EngineResult } from './engine/useEngine'
import type { Regime } from './engine/envelope'
import type { ZoneInfo } from './engine/checklist'
import { Section, Segmented } from './ui/ui'
import { makeFrame, selfCrossings } from './geo/local'
import { Guide } from './ui/Guide'

const TYPES: { id: BuildingType; label: string }[] = [
  { id: 'condo', label: 'Condo' },
  { id: 'office', label: 'Office' },
  { id: 'hotel', label: 'Hotel' },
]

const fmt = (n: number, d = 0) => n.toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: d })

/** On a new plot, mark the edges that face an OSM road (A6); on any plot change, find the nearest station (A10). */
function useSiteContext() {
  const plot = useStore((s) => s.plot)
  const version = useStore((s) => s.plotVersion)
  const applyDetectedRoads = useStore((s) => s.applyDetectedRoads)
  const setStation = useStore((s) => s.setStation)
  useEffect(() => {
    const p = useStore.getState().plot
    if (!p || version === 0) return
    loadRoads()
      .then((roads) => applyDetectedRoads(version, detectRoadEdges(p, roads)))
      .catch((e) => console.warn('road detection failed', e))
  }, [version, applyDetectedRoads])
  const setRoadIssues = useStore((s) => s.setRoadIssues)
  useEffect(() => {
    if (!plot) {
      setRoadIssues({ cornersOnRoad: [], crossing: [] })
      return
    }
    let live = true
    loadRoads()
      .then((roads) => live && setRoadIssues(roadIssues(plot, roads)))
      .catch((e) => console.warn('road checks failed', e))
    return () => {
      live = false
    }
  }, [plot, setRoadIssues])
  useEffect(() => {
    if (!plot) {
      setStation(null)
      return
    }
    let live = true
    loadTransit()
      .then((t) => live && setStation(nearestStation(plot, t)))
      .catch((e) => console.warn('station lookup failed', e))
    return () => {
      live = false
    }
  }, [plot, setStation])
}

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
  const pb = useStore((s) => s.plotBuildings)
  const ri = useStore((s) => s.roadIssues)
  const { result, error } = useZone()
  const crossings = useMemo(() => (plot ? selfCrossings(plot.map(makeFrame(plot).toLocal)) : []), [plot])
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
      {crossings.length > 0 && (
        <Badge tone="bad">
          The outline crosses itself (edge {crossings.map(([i, j]) => `${edgeLetter(i)} and ${edgeLetter(j)}`).join('; ')}). Drag a corner to untangle it; no
          envelope or designs until then.
        </Badge>
      )}
      {result?.status === 'outside-plan' && (
        <Badge tone="bad">Outside zone {SUPPORTED_ZONE}. This tool covers {SUPPORTED_ZONE} (high-density residential) only; other zones aren't supported.</Badge>
      )}
      {result?.status === 'crosses' && (
        <Badge tone="bad">The plot crosses the edge of {result.touching.join(', ')}: part of it is in another zone. Redraw it inside {SUPPORTED_ZONE}.</Badge>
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
      {ri.crossing.length > 0 && (
        <Badge tone="warn">
          {ri.crossing.length > 3 ? `${ri.crossing.slice(0, 3).join(', ')} and ${ri.crossing.length - 3} more` : ri.crossing.join(', ')}{' '}
          {ri.crossing.length > 1 ? 'run' : 'runs'} through the plot. A public road can't be built on: check the boundary.
        </Badge>
      )}
      {(ri.cornersOnRoad.length > 0 || pb.cornersInBuilding.length > 0) && (
        <Badge tone="warn">
          {[
            ri.cornersOnRoad.length ? `Corner ${ri.cornersOnRoad.map((i) => cornerName(i, plot.length)).join(', ')} is on a road` : '',
            pb.cornersInBuilding.length ? `Corner ${pb.cornersInBuilding.map((i) => cornerName(i, plot.length)).join(', ')} is inside a neighbouring building` : '',
          ]
            .filter(Boolean)
            .join('; ')}
          . Marked on the map; check against the title deed.
        </Badge>
      )}
      {pb.cut > 0 && (
        <Badge tone="warn">
          The boundary{pb.cutEdges.length ? ` (edge ${pb.cutEdges.map(edgeLetter).join(', ')})` : ''} cuts through {pb.cut} existing building{pb.cut > 1 ? 's' : ''}, shown in
          red. Check the plot corners; footprints can be 1–3 m off.
        </Badge>
      )}
      {pb.onPlot > 0 && (
        <p className="text-xs text-slate-500">
          {pb.onPlot} existing building{pb.onPlot > 1 ? 's' : ''} on the plot, shown as outlines, assumed replaced by the new building.
        </p>
      )}
    </div>
  )
}

function Outputs({ engine, zone }: { engine: EngineResult; zone: ZoneResult }) {
  const view = useStore((s) => s.view)
  const setView = useStore((s) => s.setView)
  const selected = useStore((s) => s.selectedDesign)
  const selectDesign = useStore((s) => s.selectDesign)
  const info = useMemo<ZoneInfo>(() => ({ zone: zone.zone ?? null, nearBoundary: !!zone.nearBoundary, boundaryDistanceM: zone.boundaryDistanceM ?? null }), [zone])
  const checks = useDesignChecks(engine, info)
  // Keep the selection valid: designs change with the inputs (A2 replaces B and C when high-rise is blocked).
  useEffect(() => {
    if (!engine.designs.some((d) => d.id === selected)) selectDesign(engine.designs[0].id, engine.designs[0].regime)
  }, [engine, selected, selectDesign])
  return (
    <>
      <Segmented
        value={view}
        options={[
          { id: 'designs', label: `Designs (${engine.designs.length})` },
          { id: 'rules', label: 'Rules' },
        ]}
        onChange={setView}
      />
      {view === 'designs' ? (
        <Section title="Designs that fit">
          <DesignsPanel engine={engine} checks={checks} />
        </Section>
      ) : (
        <Section title="Rules that apply">
          <RulesPanel engine={engine} />
        </Section>
      )}
    </>
  )
}

export default function App() {
  const [map, setMap] = useState<MapHandle | null>(null)
  const [guideOpen, setGuideOpen] = useState(false)
  const closeGuide = useCallback(() => setGuideOpen(false), [])
  const onReady = useCallback((h: MapHandle) => setMap(h), [])
  const drawing = useStore((s) => s.drawing)
  const plot = useStore((s) => s.plot)
  const buildingType = useStore((s) => s.buildingType)
  const setBuildingType = useStore((s) => s.setBuildingType)
  const regime = useStore((s) => s.regime)
  const setRegime = useStore((s) => s.setRegime)
  const hotelAsResidential = useStore((s) => s.hotelAsResidential)
  const setHotelAsResidential = useStore((s) => s.setHotelAsResidential)
  useSiteContext()
  const engine = useEngine()
  const selectDesign = useStore((s) => s.selectDesign)
  // Switching the class on the left also selects a design of that class on the right (and the reverse, in selectDesign).
  const chooseRegime = (r: Regime) => {
    const d = engine?.designs.find((x) => x.regime === r)
    if (d) selectDesign(d.id, r)
    else setRegime(r)
  }
  const view = useStore((s) => s.view)
  const selectedDesign = useStore((s) => s.selectedDesign)
  const { result: zone } = useZone()
  const supported = zone?.status === 'inside' && zone.supported
  const highGate = engine?.envelopes.high.gate

  return (
    <div className="flex h-full flex-col">
      <header className="flex items-center justify-between border-b border-slate-200 bg-white px-5 py-3">
        <div>
          <h1 className="text-base font-semibold tracking-tight">Plot Envelope · Bangkok</h1>
          <p className="text-xs text-slate-500">What you can build on a plot in zone {SUPPORTED_ZONE}, under the Bangkok Comprehensive Plan 2013 (in force; 4th revision in draft)</p>
        </div>
        <div className="flex items-center gap-3">
          {import.meta.env.DEV && engine && <span className="text-[11px] tabular-nums text-slate-400">engine {engine.ms.toFixed(1)} ms</span>}
          <button
            data-guide
            onClick={() => setGuideOpen(true)}
            className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-300 text-sm font-semibold text-slate-600 hover:border-blue-500 hover:text-blue-600"
            title="How to use this tool"
            aria-label="How to use this tool"
          >
            ?
          </button>
        </div>
      </header>
      <Guide open={guideOpen} onClose={closeGuide} />
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
        <aside className="order-2 w-full shrink-0 space-y-6 border-b border-slate-200 bg-white p-5 lg:order-none lg:w-80 lg:overflow-y-auto lg:border-r lg:border-b-0">
          <Section title="Plot">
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
            <CornersPanel map={map} />
          </Section>
          <Section title="Demo plots near Asok">
            <div className="grid grid-cols-2 gap-1.5">
              {PRESETS.map((p) => (
                <button
                  key={p.id}
                  data-preset={p.id}
                  title={p.blurb}
                  disabled={!map}
                  onClick={() => map?.loadPlot(p.ring)}
                  className="rounded-lg border border-slate-200 px-2 py-1.5 text-left text-xs text-slate-700 hover:border-blue-400 hover:bg-blue-50/50 disabled:opacity-50"
                >
                  {p.name}
                </button>
              ))}
            </div>
            <p className="text-[11px] text-slate-400">Drawn along real roads in ย.10; not surveyed parcels. Road widths are estimates.</p>
          </Section>
          <Section title="Building type">
            <Segmented value={buildingType} options={TYPES} onChange={setBuildingType} />
            {buildingType === 'hotel' && (
              <label className="flex items-start gap-2 text-xs text-slate-600">
                <input type="checkbox" className="mt-0.5" checked={hotelAsResidential} onChange={(e) => setHotelAsResidential(e.target.checked)} />
                <span>Treat the hotel as residential for open space (30% of land, not 10%). The ordinance is open to both readings (def. 109 vs 112).</span>
              </label>
            )}
          </Section>
          {engine && supported && (
            <>
              <Section title="Building class">
                <Segmented
                  value={regime}
                  options={[
                    { id: 'mid', label: 'Mid-rise < 23 m' },
                    { id: 'high', label: highGate?.ok ? 'High-rise' : 'High-rise ⊘' },
                  ]}
                  onChange={chooseRegime}
                />
                {highGate && !highGate.ok && (
                  <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                    <span className="font-semibold">High-rise blocked.</span> {highGate.reason}
                  </div>
                )}
                <p className="text-xs text-slate-500">
                  {regime === 'mid'
                    ? 'Under 23 m and 10,000 m²: smaller setbacks, but the height and floor area are capped.'
                    : highGate?.ok
                      ? 'MR 33 applies: 6 m from every edge, and the road plane sets the height.'
                      : 'No high-rise envelope or design until the access rule is met.'}
                </p>
              </Section>
              <Section title="Edges">
                <EdgesPanel engine={engine} />
              </Section>
            </>
          )}
        </aside>
        <main className="relative order-1 h-[58vh] min-w-0 shrink-0 lg:order-none lg:h-auto lg:flex-1">
          {!plot && !drawing && (
            <div className="pointer-events-none absolute inset-x-0 top-4 z-10 flex justify-center px-4">
              <div className="rounded-xl bg-white/95 px-4 py-2.5 text-center text-sm text-slate-700 shadow-md ring-1 ring-slate-200">
                Pick a <span className="font-medium">demo plot</span> on the left, or <span className="font-medium">draw a plot</span> inside the amber ย.10 zone.
              </div>
            </div>
          )}
          <MapView onReady={onReady} engine={supported ? engine : null} design={supported && view === 'designs' ? (engine?.designs.find((d) => d.id === selectedDesign && d.regime === regime) ?? null) : null} />
        </main>
        <aside className="order-3 w-full shrink-0 space-y-5 bg-white p-5 lg:order-none lg:w-96 lg:overflow-y-auto lg:border-l lg:border-slate-200">
          <Section title="Site">
            <ZonePanel />
          </Section>
          {engine && supported && zone && <Outputs engine={engine} zone={zone} />}
        </aside>
      </div>
    </div>
  )
}
