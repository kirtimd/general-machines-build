/**
 * Zone ย.10 (high-density residential, Plan cl. 17) and the plan-wide clauses it relies on.
 * Every number is from research/zone-recommendation.md, re-verified against the Thai text on 2026-12-07.
 */
import { cite } from './sources'

export const ZONE = {
  code: 'ย.10',
  name: 'High-density residential (inner city, next to the CBD and mass transit)',
  clause: cite('Plan', 'cl. 17', 'L1433'),
}

/** Floor area ratio: all floors of all buildings ÷ land (definition L48). */
export const FAR = { value: 8, cite: cite('Plan', 'cl. 17(1)', 'L1518–1520') }

/** Open space ratio: open, uncovered land ÷ total floor area (definition L50). */
export const OSR = { value: 0.04, cite: cite('Plan', 'cl. 17(2)', 'L1521–1525') }

/** At least half of the OSR open space must be permeable, planted ground. */
export const PERMEABLE_SHARE_OF_OSR = { value: 0.5, cite: cite('Plan', 'cl. 17(2)', 'L1521–1525') }

/** All FAR bonuses combined are capped at +20%. */
export const BONUS_CAP = { value: 0.2, cite: cite('Plan', 'cl. 57', 'L3192–3193') }

/** Distance to a mass-transit station that substitutes for every road-width gate, measured from the platform. */
export const STATION_RADIUS = { value: 500, cite: cite('Plan', 'cl. 37', 'L2968') }

/** Use gates in ย.10. Each is met by ROW ≥ minRow, or by being within 500 m of a station. */
export const GATES = {
  hotelRooms: { threshold: 80, minRow: 12, cite: cite('Plan', 'cl. 17(8)', 'L1462–1464') },
  retailMid: { threshold: 5_000, minRow: 12, cite: cite('Plan', 'cl. 17(9)(ก)', 'L1465–1469') },
  retailLarge: { threshold: 10_000, minRow: 16, cite: cite('Plan', 'cl. 17(9)(ข)', 'L1471–1473') },
  office: { threshold: 10_000, minRow: 12, cite: cite('Plan', 'cl. 17(10)', 'L1474–1476') },
} as const

/**
 * Clause 36: what "on a public road with ROW ≥ X m" requires. Frontage on that road ≥ 12 m for the
 * 10/12 m classes, ≥ 16 m for the 16 m class; the road must connect onward (declared, not checked).
 */
export const ROAD_CLASS_FRONTAGE = {
  value: { 10: 12, 12: 12, 16: 16, 30: 30 } as Record<number, number>,
  cite: cite('Plan', 'cl. 36', 'L2933–2967'),
}
