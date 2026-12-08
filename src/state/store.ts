import { create } from 'zustand'
import type { EdgeSpec } from '../engine/site'
import type { Regime } from '../engine/envelope'
import type { DesignId } from '../engine/designs'
import type { StationInfo } from '../site/roads'

/** [lng, lat] */
export type LngLat = [number, number]

export type BuildingType = 'condo' | 'office' | 'hotel'

export const DEFAULT_EDGE: EdgeSpec = { kind: 'private', width: 0 }

export interface PlotBuildings {
  onPlot: number
  /** Buildings the plot boundary cuts through, and the edges that cut them. */
  cut: number
  cutEdges: number[]
  /** Corners that land inside a neighbouring building. */
  cornersInBuilding: number[]
}
export const NO_PLOT_BUILDINGS: PlotBuildings = { onPlot: 0, cut: 0, cutEdges: [], cornersInBuilding: [] }

/** Checks of the drawn plot against OSM roads: corners on a road, roads running through the plot. */
export interface RoadIssues {
  cornersOnRoad: number[]
  crossing: string[]
}

export interface AppState {
  /** Plot outline as an open ring (first vertex not repeated), WGS84. */
  plot: LngLat[] | null
  /** One spec per plot edge; edge i runs plot[i] → plot[i+1]. */
  edges: EdgeSpec[]
  selectedEdge: number | null
  buildingType: BuildingType
  regime: Regime
  hotelAsResidential: boolean
  /** True while the user is drawing a new plot. */
  drawing: boolean
  /** Existing buildings against the plot: mostly on it (to be replaced), or cut by its boundary (a check). */
  /** Bumped when a new plot is drawn or loaded (not on edits): triggers road detection. */
  plotVersion: number
  /** A new plot: drawn, or loaded from a preset with its edges. */
  newPlot: (plot: LngLat[], edges?: EdgeSpec[]) => void
  /** Apply detected road edges, only to edges still at the default and only if the plot is still that version. */
  applyDetectedRoads: (version: number, specs: (EdgeSpec | null)[]) => void
  roadIssues: RoadIssues
  setRoadIssues: (r: RoadIssues) => void
  station: StationInfo | null
  setStation: (s: StationInfo | null) => void
  plotBuildings: PlotBuildings
  setPlotBuildings: (b: PlotBuildings) => void
  /** Right panel: the rules, or the designs with their checklists. */
  view: 'rules' | 'designs'
  setView: (v: 'rules' | 'designs') => void
  selectedDesign: DesignId
  /** Selecting a design also shows its class's envelope. */
  selectDesign: (id: DesignId, regime: Regime) => void
  setPlot: (plot: LngLat[] | null) => void
  setEdge: (i: number, patch: Partial<EdgeSpec>) => void
  selectEdge: (i: number | null) => void
  setBuildingType: (t: BuildingType) => void
  setRegime: (r: Regime) => void
  setHotelAsResidential: (v: boolean) => void
  setDrawing: (d: boolean) => void
}

const mid = (a: LngLat, b: LngLat): LngLat => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
const M_PER_DEG = 111_319.49

/**
 * Carry edge settings across a plot edit. Same vertex count (a drag): keep by index.
 * Otherwise (a vertex added or removed): each new edge takes the settings of the old edge whose midpoint
 * is nearest and which runs in a similar direction; anything else defaults to a private boundary.
 */
function remapEdges(oldPlot: LngLat[] | null, oldEdges: EdgeSpec[], plot: LngLat[]): EdgeSpec[] {
  const n = plot.length
  if (!oldPlot) return Array.from({ length: n }, () => ({ ...DEFAULT_EDGE }))
  if (oldPlot.length === n) return Array.from({ length: n }, (_, i) => oldEdges[i] ?? { ...DEFAULT_EDGE })
  const kx = Math.cos((plot[0][1] * Math.PI) / 180) * M_PER_DEG
  const vec = (a: LngLat, b: LngLat) => [(b[0] - a[0]) * kx, (b[1] - a[1]) * M_PER_DEG]
  return plot.map((a, i) => {
    const b = plot[(i + 1) % n]
    const m = mid(a, b)
    const v = vec(a, b)
    let best: EdgeSpec | null = null
    let bestD = Infinity
    oldPlot.forEach((oa, j) => {
      const ob = oldPlot[(j + 1) % oldPlot.length]
      const om = mid(oa, ob)
      const d = Math.hypot((om[0] - m[0]) * kx, (om[1] - m[1]) * M_PER_DEG)
      const ov = vec(oa, ob)
      const cos = (v[0] * ov[0] + v[1] * ov[1]) / (Math.hypot(v[0], v[1]) * Math.hypot(ov[0], ov[1]) || 1)
      if (cos > 0.9 && d < bestD && d < 60) {
        bestD = d
        best = oldEdges[j] ?? null
      }
    })
    return best ? { ...(best as EdgeSpec) } : { ...DEFAULT_EDGE }
  })
}

export const useStore = create<AppState>((set) => ({
  plot: null,
  edges: [],
  selectedEdge: null,
  buildingType: 'condo',
  regime: 'mid',
  hotelAsResidential: false,
  drawing: false,
  setPlot: (plot) =>
    set((s) => ({
      plot,
      edges: plot ? remapEdges(s.plot, s.edges, plot) : [],
      selectedEdge: plot && s.selectedEdge !== null && s.selectedEdge < plot.length ? s.selectedEdge : null,
    })),
  setEdge: (i, patch) =>
    set((s) => ({
      edges: s.edges.map((e, j) =>
        j === i
          ? { ...e, ...patch, touched: true, widthApprox: patch.width !== undefined ? false : e.widthApprox, roadName: patch.kind && patch.kind !== 'road' ? undefined : e.roadName }
          : e,
      ),
    })),
  selectEdge: (selectedEdge) => set({ selectedEdge }),
  setBuildingType: (buildingType) => set({ buildingType }),
  setRegime: (regime) => set({ regime }),
  setHotelAsResidential: (hotelAsResidential) => set({ hotelAsResidential }),
  setDrawing: (drawing) => set({ drawing }),
  plotVersion: 0,
  newPlot: (plot, edges) =>
    set((s) => ({
      plot,
      edges: edges ?? plot.map(() => ({ ...DEFAULT_EDGE })),
      selectedEdge: null,
      plotVersion: s.plotVersion + 1,
    })),
  applyDetectedRoads: (version, specs) =>
    set((s) => {
      if (version !== s.plotVersion || !s.plot || specs.length !== s.edges.length) return {}
      return { edges: s.edges.map((e, i) => (specs[i] && e.kind === 'private' && !e.touched ? specs[i]! : e)) }
    }),
  roadIssues: { cornersOnRoad: [], crossing: [] },
  setRoadIssues: (roadIssues) => set({ roadIssues }),
  station: null,
  setStation: (station) => set({ station }),
  plotBuildings: NO_PLOT_BUILDINGS,
  setPlotBuildings: (plotBuildings) => set({ plotBuildings }),
  view: 'designs',
  setView: (view) => set({ view }),
  selectedDesign: 'A',
  selectDesign: (selectedDesign, regime) => set({ selectedDesign, regime }),
}))

// Dev-only handle for scripts/browser-check.mjs.
if (import.meta.env.DEV && typeof window !== "undefined") (window as unknown as { __store: typeof useStore }).__store = useStore
