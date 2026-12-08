import { useMemo } from 'react'
import { makeFrame, selfCrossings } from '../geo/local'
import { useStore } from '../state/store'
import { computeBudget, type Budget } from './budget'
import { computeEnvelope, type Envelope, type Regime } from './envelope'
import { buildSite, type Site } from './site'
import { generateDesigns, type Design } from './designs'

export interface EngineResult {
  site: Site
  envelopes: Record<Regime, Envelope>
  budgets: Record<Regime, Budget>
  designs: Design[]
  /** Compute time, ms: shown in dev and used to decide on a Web Worker (build-plan phase 4). */
  ms: number
}

export function compute(
  plot: NonNullable<ReturnType<typeof useStore.getState>['plot']>,
  edges: ReturnType<typeof useStore.getState>['edges'],
  buildingType: ReturnType<typeof useStore.getState>['buildingType'],
  hotelAsResidential: boolean,
  station: { distanceM: number; approx: boolean } | null = null,
): EngineResult {
  const t0 = performance.now()
  const site = buildSite(plot, edges, { buildingType, stationDistanceM: station?.distanceM ?? null, stationApprox: station?.approx ?? false, hotelAsResidential })
  const envelopes = { mid: computeEnvelope(site, 'mid'), high: computeEnvelope(site, 'high') }
  const budgets = { mid: computeBudget(site, 'mid'), high: computeBudget(site, 'high') }
  const designs = generateDesigns({ site, envelopes, budgets })
  return { site, envelopes, budgets, designs, ms: performance.now() - t0 }
}

export function useEngine(): EngineResult | null {
  const plot = useStore((s) => s.plot)
  const edges = useStore((s) => s.edges)
  const buildingType = useStore((s) => s.buildingType)
  const hotelAsResidential = useStore((s) => s.hotelAsResidential)
  const station = useStore((s) => s.station)
  return useMemo(() => {
    if (!plot || plot.length < 3 || edges.length !== plot.length) return null
    // A self-intersecting outline has no meaningful area or setbacks: the site panel says so instead.
    const frame = makeFrame(plot)
    if (selfCrossings(plot.map(frame.toLocal)).length) return null
    try {
      return compute(plot, edges, buildingType, hotelAsResidential, station)
    } catch (e) {
      console.error('engine failed', e)
      return null
    }
  }, [plot, edges, buildingType, hotelAsResidential, station])
}
