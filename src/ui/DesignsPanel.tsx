import { useMemo } from 'react'
import type { EngineResult } from '../engine/useEngine'
import { checklist, measure, type CheckItem, type Status, type ZoneInfo } from '../engine/checklist'
import type { Design } from '../engine/designs'
import { PARKING, ROOM, STOREY_CITE, USE_LABEL, roomsFor, type Use } from '../rules/mix'
import { useStore } from '../state/store'
import { Approx, Badge, Cites, fmt } from './ui'

export const USE_COLORS: Record<Use, [number, number, number]> = {
  residential: [234, 179, 8],
  hotel: [217, 70, 239],
  office: [14, 165, 233],
  retail: [249, 115, 22],
  lobby: [148, 163, 184],
  parking: [100, 116, 139],
}

const rgb = (c: [number, number, number]) => `rgb(${c.join(',')})`

const STATUS: Record<Status, { label: string; tone: 'ok' | 'bad' | 'warn' | 'info' }> = {
  pass: { label: 'PASS', tone: 'ok' },
  fail: { label: 'FAIL', tone: 'bad' },
  flag: { label: 'FLAG', tone: 'warn' },
  info: { label: 'INFO', tone: 'info' },
}

export function useDesignChecks(engine: EngineResult, zone: ZoneInfo) {
  return useMemo(
    () => engine.designs.map((d) => (d.floors.length ? checklist(engine.site, d, engine.budgets[d.regime], zone) : [])),
    [engine, zone],
  )
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-lg bg-slate-50 px-2.5 py-2">
      <div className="text-[11px] text-slate-500">{label}</div>
      <div className="text-sm font-semibold tabular-nums text-slate-900">{value}</div>
      {sub && <div className="text-[11px] tabular-nums text-slate-500">{sub}</div>}
    </div>
  )
}

function Checklist({ items }: { items: CheckItem[] }) {
  return (
    <ol className="divide-y divide-slate-100">
      {items.map((it) => (
        <li key={it.n} className="py-2">
          <div className="flex items-start gap-2">
            <span className="w-4 shrink-0 pt-0.5 text-right text-[11px] tabular-nums text-slate-400">{it.n}</span>
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-2">
                <span className="text-sm text-slate-800">
                  {it.rule} {it.approx && <Approx why={it.approx} />}
                </span>
                <Badge tone={STATUS[it.status].tone}>{STATUS[it.status].label}</Badge>
              </div>
              <div className="text-xs text-slate-500">
                <span className="text-slate-400">Need</span> {it.required}
              </div>
              <div className={`text-xs ${it.status === 'fail' ? 'font-medium text-rose-700' : 'text-slate-700'}`}>
                <span className="text-slate-400">Have</span> {it.actual}
              </div>
              {it.approx && <div className="text-[11px] text-amber-700">{it.approx}</div>}
              <Cites cites={it.cites} />
            </div>
          </div>
        </li>
      ))}
    </ol>
  )
}

function FloorTable({ design }: { design: Design }) {
  const byUse = useMemo(() => {
    const m = new Map<Use, { floors: number; area: number }>()
    for (const f of design.floors) {
      const e = m.get(f.use) ?? { floors: 0, area: 0 }
      e.floors += 1
      e.area += f.area
      m.set(f.use, e)
    }
    return [...m.entries()]
  }, [design])
  const total = design.floors.reduce((t, f) => t + f.area, 0)
  return (
    <div className="space-y-2">
      <table className="w-full text-xs tabular-nums">
        <thead className="text-slate-500">
          <tr>
            <th className="py-1 text-left font-medium">Use</th>
            <th className="py-1 text-right font-medium">Floors</th>
            <th className="py-1 text-right font-medium">Floor area</th>
            <th className="py-1 text-right font-medium">Share</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {byUse.map(([use, e]) => (
            <tr key={use}>
              <td className="py-1">
                <span className="mr-1.5 inline-block h-2.5 w-2.5 rounded-sm align-middle" style={{ background: rgb(USE_COLORS[use]) }} />
                {USE_LABEL[use]}
              </td>
              <td className="py-1 text-right">{e.floors}</td>
              <td className="py-1 text-right">{fmt(e.area)} m²</td>
              <td className="py-1 text-right">{fmt((100 * e.area) / total)}%</td>
            </tr>
          ))}
          <tr className="font-semibold">
            <td className="py-1">Total (GFA)</td>
            <td className="py-1 text-right">{design.floors.length}</td>
            <td className="py-1 text-right">{fmt(total)} m²</td>
            <td className="py-1 text-right">100%</td>
          </tr>
        </tbody>
      </table>
      <details className="text-xs">
        <summary className="cursor-pointer text-slate-500 hover:text-slate-700">Every floor</summary>
        <table className="mt-1 w-full tabular-nums">
          <thead className="text-slate-500">
            <tr>
              <th className="py-0.5 text-left font-medium">Floor</th>
              <th className="py-0.5 text-left font-medium">Use</th>
              <th className="py-0.5 text-right font-medium">Level</th>
              <th className="py-0.5 text-right font-medium">Area</th>
            </tr>
          </thead>
          <tbody>
            {[...design.floors].reverse().map((f) => (
              <tr key={f.level}>
                <td className="py-0.5">{f.level}</td>
                <td className="py-0.5">{USE_LABEL[f.use]}</td>
                <td className="py-0.5 text-right">
                  {fmt(f.z0, 1)}–{fmt(f.z1, 1)} m
                </td>
                <td className="py-0.5 text-right">{fmt(f.area)} m²</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
      <Cites cites={[STOREY_CITE, PARKING.cite, ROOM.cite]} />
    </div>
  )
}

export function DesignsPanel({ engine, checks }: { engine: EngineResult; checks: CheckItem[][] }) {
  const selected = useStore((s) => s.selectedDesign)
  const selectDesign = useStore((s) => s.selectDesign)
  const idx = Math.max(0, engine.designs.findIndex((d) => d.id === selected))
  const design = engine.designs[idx]
  const items = checks[idx] ?? []
  const budget = engine.budgets[design.regime]
  const m = useMemo(() => measure(engine.site, design), [engine.site, design])
  const mainUse = design.floors.find((f) => f.use !== 'parking' && f.use !== 'retail' && f.use !== 'lobby')?.use
  const mainGfa = mainUse ? (design.claims.byUse[mainUse] ?? 0) : 0

  return (
    <div className="space-y-4">
      <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${engine.designs.length}, minmax(0, 1fr))` }}>
        {engine.designs.map((d, i) => {
          const fails = (checks[i] ?? []).filter((c) => c.status === 'fail').length
          const ok = d.floors.length > 0 && fails === 0
          return (
            <button
              key={d.id}
              onClick={() => selectDesign(d.id, d.regime)}
              className={`rounded-lg border px-2 py-1.5 text-left transition ${i === idx ? 'border-blue-500 bg-blue-50/60 ring-1 ring-blue-500' : 'border-slate-200 hover:border-slate-300'}`}
            >
              <div className="text-xs font-semibold text-slate-800">{d.name.split(' · ')[0]}</div>
              <div className="truncate text-[11px] text-slate-500">{d.name.split(' · ')[1]}</div>
              <div className="mt-1">
                {d.floors.length === 0 ? <Badge tone="info">none fits</Badge> : ok ? <Badge tone="ok">all pass</Badge> : <Badge tone="bad">{fails} fail</Badge>}
              </div>
            </button>
          )
        })}
      </div>

      <div>
        <h3 className="text-sm font-semibold text-slate-900">{design.name}</h3>
        <p className="text-xs text-slate-500">{design.idea}</p>
      </div>

      {design.floors.length === 0 ? (
        <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-600">{design.reason}</p>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-1.5">
            <Stat label="Floor area" value={`${fmt(m.gfa)} m²`} sub={`${fmt((100 * m.gfa) / budget.gfaMax)}% of max`} />
            <Stat label="Height" value={`${fmt(m.height, 1)} m`} sub={`${m.floors} floors`} />
            <Stat label="FAR" value={fmt(m.gfa / engine.site.landArea, 2)} sub={`max ${fmt(budget.gfaMax / engine.site.landArea, 2)}`} />
            <Stat label="Coverage" value={`${fmt(m.coverage)} m²`} sub={`${fmt((100 * m.coverage) / engine.site.landArea)}% of land`} />
            <Stat label="Open space" value={`${fmt(m.openSpace)} m²`} sub={`${fmt(m.planted)} m² planted`} />
            <Stat
              label={engine.site.buildingType === 'office' ? 'Parking' : engine.site.buildingType === 'hotel' ? 'Rooms' : 'Units'}
              value={engine.site.buildingType === 'office' ? `${design.claims.parkingSpaces} spaces` : `~${roomsFor(mainGfa)}`}
              sub={engine.site.buildingType === 'office' ? 'assumed ratio' : `${design.claims.parkingSpaces} parking`}
            />
          </div>
          {design.notes.length > 0 && <p className="text-xs text-slate-500">{design.notes.join(' ')}</p>}

          <div>
            <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Checklist · measured from the floors</div>
            <Checklist items={items} />
          </div>

          <div>
            <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Floors</div>
            <FloorTable design={design} />
          </div>
        </>
      )}
    </div>
  )
}
