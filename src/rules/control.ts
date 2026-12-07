/**
 * Building control: Bangkok Ordinance 2544, MR 55 and MR 33, combined by "stricter rule wins" (A2).
 * The rule-by-rule comparison is research/ordinance-vs-mr55.md.
 */
import { cite, type Cite } from './sources'

export interface Value<T = number> {
  value: T
  cite: Cite[]
}

/** MR 33 thresholds (cl. 1). */
export const HIGH_RISE_HEIGHT = { value: 23, cite: [cite('MR33', 'cl. 1', 'L16'), cite('Ord', 'def. (110)', 'L262')] }
export const EXTRA_LARGE_GFA = { value: 10_000, cite: [cite('MR33', 'cl. 1', 'L20–22'), cite('Ord', 'def. (102)', 'L231')] }
export const LARGE_GFA = { value: 2_000, cite: [cite('Ord', 'def. (101)', 'L226')] }

/** MR 33 cl. 4: every outer edge, basements included, ≥ 6 m from neighbours' land and public roads. */
export const MR33_SETBACK = { value: 6, cite: [cite('MR33', 'cl. 4', 'L100–103')] }
/** MR 33 cl. 3: 6 m clear fire-truck road around the building. */
export const MR33_FIRE_ROAD = { value: 6, cite: [cite('MR33', 'cl. 3', 'L90–92')] }
/** MR 33 cl. 5: FAR ≤ 10 for high-rise / extra-large. */
export const MR33_FAR_CAP = { value: 10, cite: [cite('MR33', 'cl. 5', 'L105–111')] }
/** MR 33 cl. 2: access. Frontage ≥ 12 m on a road with ROW ≥ 10 m; ROW ≥ 18 m when GFA > 30,000 m². */
export const MR33_ACCESS = {
  frontage: 12,
  minRow: 10,
  bigGfa: 30_000,
  bigMinRow: 18,
  cite: [cite('MR33', 'cl. 2', 'L78–88')],
}

/**
 * Road building line (Ord. cl. 50 = MR 55 cl. 41), returned as distance from the plot's road edge,
 * assuming the plot edge is the ROW edge (A6).
 */
export function buildingLine(row: number): Value {
  const c = [cite('Ord', 'cl. 50', 'L592–603'), cite('MR55', 'cl. 41', 'L488–504')]
  if (row < 6) return { value: Math.max(0, 3 - row / 2), cite: c } // 3 m from the centreline
  if (row < 10) return { value: Math.max(0, 6 - row / 2), cite: c } // 6 m from the centreline
  if (row <= 20) return { value: row / 10, cite: c }
  return { value: 2, cite: c }
}

/** Height plane: H ≤ 2 × horizontal distance to the far side of the road (Ord. cl. 49, MR 55 cl. 44; A8). */
export const HEIGHT_PLANE = { factor: 2, cite: [cite('Ord', 'cl. 49', 'L584–585'), cite('MR55', 'cl. 44', 'L521–522'), cite('Assumption', 'A8')] }

/** Openings to a private boundary (Ord. cl. 54, stricter than MR 55 cl. 50). */
export function openingsSetback(heightM: number, storeys: number): Value {
  return { value: storeys <= 2 && heightM <= 9 ? 2 : 3, cite: [cite('Ord', 'cl. 54', 'L640')] }
}

/** Clear space around the building (Ord. cl. 55). */
export function clearSpace(heightM: number): Value {
  return { value: heightM <= 15 ? 1 : 2, cite: [cite('Ord', 'cl. 55', 'L643')] }
}

/** Waterway setback (MR 55 cl. 42). */
export function waterwaySetback(widthM: number): Value {
  return { value: widthM < 10 ? 3 : 6, cite: [cite('MR55', 'cl. 42', 'L506–509')] }
}

/** Open space as a share of land (Ord. cl. 52(1)–(2); MR 33 cl. 6 for high-rise / extra-large). */
export function landOpenSpace(residential: boolean): Value {
  return {
    value: residential ? 0.3 : 0.1,
    cite: [cite('Ord', 'cl. 52(1)–(2)', 'L607–610'), cite('MR33', 'cl. 6', 'L113–121')],
  }
}

/** Corner splay: 4 m where two roads ≥ 3 m wide meet at < 135° (union of Ord. cl. 51 and MR 55 cl. 5). */
export const CORNER_SPLAY = { value: 4, minRow: 3, maxAngleDeg: 135, cite: [cite('Ord', 'cl. 51', 'L604–606'), cite('MR55', 'cl. 5', 'L168')] }

/** EIA: condos with ≥ 80 units or ≥ 4,000 m² (secondary source; shown as a flag, not pass/fail). */
export const EIA = { units: 80, gfa: 4_000, cite: [cite('Secondary', 'ONEP EIA list')] }
