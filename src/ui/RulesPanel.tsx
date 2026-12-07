import type { ReactNode } from 'react'
import type { EngineResult } from '../engine/useEngine'
import { useStore } from '../state/store'
import { HEIGHT_PLANE, HIGH_RISE_HEIGHT, MR33_ACCESS, MR33_FIRE_ROAD, MR33_SETBACK, clearSpace, openingsSetback } from '../rules/control'
import { FAR, GATES, OSR, PERMEABLE_SHARE_OF_OSR, STATION_RADIUS, ZONE, BONUS_CAP } from '../rules/y10'
import { cite, type Cite } from '../rules/sources'
import { maxRow } from '../engine/site'
import { Approx, Badge, Cites, fmt } from './ui'

function Row({ label, value, effect, cites, tone, extra }: { label: string; value: ReactNode; effect?: ReactNode; cites: Cite[]; tone?: 'bind' | 'off'; extra?: ReactNode }) {
  return (
    <div className={`border-b border-slate-100 py-2 last:border-0 ${tone === 'off' ? 'opacity-50' : ''}`}>
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-sm text-slate-700">
          {label} {extra}
        </span>
        <span className={`shrink-0 text-right text-sm font-semibold tabular-nums ${tone === 'bind' ? 'text-blue-700' : 'text-slate-900'}`}>{value}</span>
      </div>
      {effect && <div className="text-xs text-slate-500">{effect}</div>}
      <Cites cites={cites} />
    </div>
  )
}

export function RulesPanel({ engine }: { engine: EngineResult }) {
  const regime = useStore((s) => s.regime)
  const station = useStore((s) => s.station)
  const { site } = engine
  const env = engine.envelopes[regime]
  const budget = engine.budgets[regime]
  const gfa = budget.gfaMax
  const osLand = budget.landOpenShare * budget.land
  const osGfa = OSR.value * gfa
  const anyApproxRoad = site.edges.some((e) => e.kind === 'road' && e.widthApprox)
  const row = maxRow(site)

  return (
    <div>
      <Row
        label="Zone"
        value={ZONE.code}
        effect={ZONE.name}
        cites={[ZONE.clause, cite('Assumption', 'A1: 2013 plan in force; A5: zone boundary approximate')]}
      />
      <Row
        label="Floor area ratio"
        value={`${FAR.value} : 1`}
        effect={`Up to ${fmt(FAR.value * budget.land)} m² of floor area on ${fmt(budget.land)} m² of land. Bonuses up to +${BONUS_CAP.value * 100}% not applied.`}
        cites={[FAR.cite, BONUS_CAP.cite]}
        tone={budget.binding.cite.includes(FAR.cite) ? 'bind' : undefined}
      />
      {budget.gfaCaps.slice(1).map((c) => (
        <Row key={c.label} label="Floor area cap" value={`${fmt(c.value)} m²`} effect={c.label} cites={c.cite} tone={c === budget.binding ? 'bind' : undefined} />
      ))}
      <Row
        label="Max floor area (GFA)"
        value={`${fmt(gfa)} m²`}
        effect={`Binding: ${budget.binding.label}. Parking and basements count (A3).`}
        cites={[cite('Assumption', 'A3')]}
        tone="bind"
      />
      <Row
        label="Open space"
        value={`${fmt(budget.openSpaceMin(gfa))} m²`}
        effect={
          <>
            The larger of {fmt(budget.landOpenShare * 100)}% of land ({fmt(osLand)} m²
            {site.buildingType === 'hotel' ? (budget.residential ? ', hotel treated as residential' : ', hotel as non-residential') : budget.residential ? ', residential' : ', non-residential'}) and{' '}
            {OSR.value * 100}% of GFA ({fmt(osGfa)} m²). Max ground coverage at full GFA: {fmt(budget.coverageMax(gfa))} m².
          </>
        }
        cites={[...budget.landOpenCite, OSR.cite]}
      />
      <Row label="Permeable, planted" value={`${fmt(budget.permeableMin(gfa))} m²`} effect={`${PERMEABLE_SHARE_OF_OSR.value * 100}% of the OSR open space.`} cites={[PERMEABLE_SHARE_OF_OSR.cite]} />

      <div className="mt-3 mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Allowed space · {regime === 'mid' ? 'mid-rise' : 'high-rise'}</div>
      {regime === 'high' && (
        <Row
          label="MR 33 access"
          value={env.gate.ok ? <Badge tone="ok">met</Badge> : <Badge tone="bad">not met</Badge>}
          effect={env.gate.reason}
          cites={MR33_ACCESS.cite}
          extra={anyApproxRoad ? <Approx why="Road width is an OSM default (A6)" /> : null}
        />
      )}
      {regime === 'mid' ? (
        <>
          <Row label="Height" value={`< ${HIGH_RISE_HEIGHT.value} m`} effect="At 23 m it becomes a high-rise and MR 33 applies." cites={HIGH_RISE_HEIGHT.cite} />
          <Row label="Neighbour setback" value={`${env.params.privateMin} m`} effect={`Openings ${openingsSetback(15.1, 5).value} m above 9 m; clear space ${clearSpace(15.1).value} m above 15 m.`} cites={[...openingsSetback(15.1, 5).cite, ...clearSpace(15.1).cite]} />
        </>
      ) : (
        <Row label="Setback, every edge" value={`${MR33_SETBACK.value} m`} effect={`Also a ${MR33_FIRE_ROAD.value} m fire-truck road around the building, which fits in this ring.`} cites={[...MR33_SETBACK.cite, ...MR33_FIRE_ROAD.cite]} />
      )}
      <Row
        label="Road height plane"
        value={`H ≤ ${HEIGHT_PLANE.factor} × d`}
        effect={
          site.edges.some((e) => e.kind === 'road')
            ? `d = distance to the far side of the road. On the ${row} m road the plane allows ${fmt(HEIGHT_PLANE.factor * (row + env.params.roadMin), 0)} m at the ${env.params.roadMin} m setback line, rising 2 m per metre back.`
            : 'Needs a road edge.'
        }
        cites={HEIGHT_PLANE.cite}
      />
      {env.gate.ok && env.slices.length > 0 && (
        <Row
          label="Allowed space"
          value={`${fmt(env.groundArea)} m² · ${env.top}${env.capped ? '+' : ''} m`}
          effect={
            regime === 'mid'
              ? `Footprint at ground, up to just under 23 m.`
              : `Footprint at ground; the plane closes it at ${env.top} m${env.capped ? ' (shown to 300 m)' : ''}. Floor area, not height, is usually the limit.`
          }
          cites={[cite('Assumption', 'D4: per-edge setbacks, 1 m slices')]}
        />
      )}

      <div className="mt-3 mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Use gates in ย.10</div>
      <Row
        label="Nearest station"
        value={station ? `${fmt(station.distanceM)} m` : '—'}
        effect={
          station
            ? `${station.name}${station.approx ? ' (to the station point; platform not mapped)' : ', to the platform edge'}. ${
                station.distanceM <= STATION_RADIUS.value ? `Within ${STATION_RADIUS.value} m: every road-width gate below is met.` : `Over ${STATION_RADIUS.value} m: the gates need the road widths below.`
              }`
            : 'No station data near this plot.'
        }
        cites={[STATION_RADIUS.cite, cite('Assumption', 'A10')]}
        tone={station && station.distanceM <= STATION_RADIUS.value ? 'bind' : undefined}
        extra={station?.approx ? <Approx why="Distance to the OSM station node; the platform is not mapped (A10)" /> : null}
      />
      <Row label={`Hotel > ${GATES.hotelRooms.threshold} rooms`} value={`ROW ≥ ${GATES.hotelRooms.minRow} m`} effect={`or ≤ ${STATION_RADIUS.value} m from a station platform`} cites={[GATES.hotelRooms.cite, STATION_RADIUS.cite]} tone={site.buildingType === 'hotel' ? undefined : 'off'} />
      <Row label={`Office > ${fmt(GATES.office.threshold)} m²`} value={`ROW ≥ ${GATES.office.minRow} m`} effect={`or ≤ ${STATION_RADIUS.value} m from a station platform`} cites={[GATES.office.cite]} tone={site.buildingType === 'office' ? undefined : 'off'} />
      <Row label={`Retail ${fmt(GATES.retailMid.threshold)}–${fmt(GATES.retailLarge.threshold)} m² / more`} value={`ROW ≥ ${GATES.retailMid.minRow} / ${GATES.retailLarge.minRow} m`} effect="Retail podiums only; or ≤ 500 m from a station" cites={[GATES.retailMid.cite, GATES.retailLarge.cite]} />
      <Row label="Condo" value="no size limit" effect="Not in ย.10's prohibited-use list" cites={[cite('Plan', 'cl. 17', 'L1435–1516')]} tone={site.buildingType === 'condo' ? undefined : 'off'} />
    </div>
  )
}
