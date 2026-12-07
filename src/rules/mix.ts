/**
 * Use mix: storey heights, hotel rooms (A11), parking (A12). Placeholders, stated in the UI as assumptions.
 */
import type { BuildingType } from '../state/store'
import { cite } from './sources'

export type Use = 'residential' | 'hotel' | 'office' | 'retail' | 'lobby' | 'parking'

export const USE_LABEL: Record<Use, string> = {
  residential: 'Residential',
  hotel: 'Hotel',
  office: 'Office',
  retail: 'Retail',
  lobby: 'Lobby',
  parking: 'Parking',
}

/** The main use of each building type. */
export const MAIN_USE: Record<BuildingType, Use> = { condo: 'residential', office: 'office', hotel: 'hotel' }

/** Floor-to-floor heights, m (build-plan §3.5). */
export const STOREY = { residential: 3.0, office: 3.8, hotel: 3.2, podium: 4.5, parking: 3.0 } as const
export const STOREY_CITE = cite('Assumption', 'storey heights: condo 3.0, office 3.8, hotel 3.2, ground floor 4.5, parking 3.0 m')

/** Typical tower floor plates, m² (build-plan §3.5). */
export const FLOOR_PLATE: Record<BuildingType, number> = { condo: 900, hotel: 1_000, office: 1_600 }

/** A11: rooms (or condo units) = GFA × 0.65 ÷ 35 m². */
export const ROOM = { efficiency: 0.65, size: 35, cite: cite('Assumption', 'A11: rooms = GFA × 0.65 ÷ 35 m²') }
export const roomsFor = (gfa: number) => Math.floor((gfa * ROOM.efficiency) / ROOM.size)

/** A12 placeholders: 1 space / 120 m² condo or office, 1 / 5 hotel rooms, 30 m² per space. Assumed, not sourced. */
export const PARKING = {
  perArea: 120,
  perRooms: 5,
  areaPerSpace: 30,
  cite: cite('Assumption', 'A12: parking ratio assumed, not sourced'),
}

export function parkingSpacesFor(type: BuildingType, mainGfa: number): number {
  if (type === 'hotel') return Math.ceil(roomsFor(mainGfa) / PARKING.perRooms)
  return Math.ceil(mainGfa / PARKING.perArea)
}
