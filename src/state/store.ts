import { create } from 'zustand'

/** [lng, lat] */
export type LngLat = [number, number]

export type BuildingType = 'condo' | 'office' | 'hotel'

export interface AppState {
  /** Plot outline as an open ring (first vertex not repeated), WGS84. */
  plot: LngLat[] | null
  buildingType: BuildingType
  /** True while the user is drawing a new plot. */
  drawing: boolean
  setPlot: (plot: LngLat[] | null) => void
  setBuildingType: (t: BuildingType) => void
  setDrawing: (d: boolean) => void
}

export const useStore = create<AppState>((set) => ({
  plot: null,
  buildingType: 'condo',
  drawing: false,
  setPlot: (plot) => set({ plot }),
  setBuildingType: (buildingType) => set({ buildingType }),
  setDrawing: (drawing) => set({ drawing }),
}))

// Dev-only handle for scripts/browser-check.mjs.
if (import.meta.env.DEV) (window as unknown as { __store: typeof useStore }).__store = useStore
