/**
 * Demo plots near Asok (build-plan §8), found by scripts/find-presets.mjs in the bundled data: each faces a real
 * OSM road, lies ≥ 60 m inside ย.10, and its boundary cuts through no existing building. They are drawn along
 * real roads, not surveyed parcels. Their road edges come from the same OSM detection as a drawn plot (A6).
 */
import type { LngLat } from '../state/store'
import data from './presets.json'

export interface Preset {
  id: string
  name: string
  blurb: string
  ring: LngLat[]
}

export const PRESETS = data as unknown as Preset[]
