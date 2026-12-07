/** The numbers that are not geometry: GFA caps, open space, coverage (build-plan §3.4). */
import { EXTRA_LARGE_GFA, landOpenSpace, MR33_ACCESS, MR33_FAR_CAP } from '../rules/control'
import { cite, type Cite } from '../rules/sources'
import { FAR, OSR, PERMEABLE_SHARE_OF_OSR } from '../rules/y10'
import type { Regime } from './envelope'
import { maxRow, type Site } from './site'

export interface Cap {
  value: number
  label: string
  cite: Cite[]
}

export interface Budget {
  land: number
  /** Every cap on GFA; the binding one is the smallest. */
  gfaCaps: Cap[]
  gfaMax: number
  binding: Cap
  residential: boolean
  landOpenShare: number
  landOpenCite: Cite[]
  /** Minimum open (uncovered) land for a given GFA. */
  openSpaceMin: (gfa: number) => number
  /** Minimum permeable, planted area for a given GFA. */
  permeableMin: (gfa: number) => number
  /** Maximum ground coverage for a given GFA. */
  coverageMax: (gfa: number) => number
}

/** Hotels count as residential for open space only if the user says so (the Ord. def. 112 reading). */
export function isResidential(site: Site): boolean {
  return site.buildingType === 'condo' || (site.buildingType === 'hotel' && site.hotelAsResidential)
}

export function computeBudget(site: Site, regime: Regime): Budget {
  const land = site.landArea
  const caps: Cap[] = [{ value: FAR.value * land, label: `FAR ${FAR.value} × ${Math.round(land).toLocaleString()} m² land`, cite: [FAR.cite] }]
  if (regime === 'high') {
    caps.push({ value: MR33_FAR_CAP.value * land, label: `MR 33 FAR ≤ ${MR33_FAR_CAP.value}`, cite: MR33_FAR_CAP.cite })
    if (maxRow(site) < MR33_ACCESS.bigMinRow) {
      caps.push({
        value: MR33_ACCESS.bigGfa,
        label: `${MR33_ACCESS.bigGfa.toLocaleString()} m² max: widest road ${maxRow(site)} m < ${MR33_ACCESS.bigMinRow} m`,
        cite: MR33_ACCESS.cite,
      })
    }
  } else {
    caps.push({
      value: EXTRA_LARGE_GFA.value - 1,
      label: `Under ${EXTRA_LARGE_GFA.value.toLocaleString()} m² (else MR 33 applies)`,
      cite: EXTRA_LARGE_GFA.cite,
    })
  }
  const binding = caps.reduce((a, b) => (b.value < a.value ? b : a))
  const residential = isResidential(site)
  const los = landOpenSpace(residential)
  const landCite = site.buildingType === 'hotel' ? [...los.cite, cite('Assumption', 'hotel open space toggle (Ord. def. 109 / 112)')] : los.cite
  const openSpaceMin = (gfa: number) => Math.max(los.value * land, OSR.value * gfa)
  return {
    land,
    gfaCaps: caps,
    gfaMax: binding.value,
    binding,
    residential,
    landOpenShare: los.value,
    landOpenCite: landCite,
    openSpaceMin,
    permeableMin: (gfa) => PERMEABLE_SHARE_OF_OSR.value * OSR.value * gfa,
    coverageMax: (gfa) => land - openSpaceMin(gfa),
  }
}
