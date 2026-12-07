/**
 * Legal sources and citations. Line numbers point into the extracted .txt copies in research/sources/
 * (see research/zone-recommendation.md for the table of instruments).
 */
export type SourceId = 'Plan' | 'Ord' | 'MR55' | 'MR33' | 'Assumption' | 'Secondary'

export const SOURCES: Record<SourceId, { short: string; title: string; url?: string }> = {
  Plan: {
    short: 'Comprehensive Plan 2556',
    title: 'Ministerial Regulation enforcing the Bangkok Comprehensive Plan B.E. 2556 (2013), Royal Gazette vol. 130 part 41 ก',
    url: 'https://download.asa.or.th/03media/04law/cpa/mr56-bma.pdf',
  },
  Ord: {
    short: 'BKK Ordinance 2544',
    title: 'Bangkok Building Control Ordinance B.E. 2544 (2001)',
    url: 'https://download.asa.or.th/03media/04law/cba/bb/bb44-03.pdf',
  },
  MR55: {
    short: 'MR 55',
    title: 'Ministerial Regulation No. 55 B.E. 2543 (2000), consolidated to MR 68',
    url: 'https://download.asa.or.th/03media/04law/cba/mr/mr43-55-upd68.pdf',
  },
  MR33: {
    short: 'MR 33',
    title: 'Ministerial Regulation No. 33 B.E. 2535 (1992), high-rise and extra-large buildings, consolidated',
    url: 'https://download.asa.or.th/03media/04law/cba/mr/mr35-33-upd69.pdf',
  },
  Assumption: { short: 'Assumption', title: 'Stated assumption (research/assumptions.md)' },
  Secondary: { short: 'Secondary', title: 'Secondary source, not read in the primary text' },
}

export interface Cite {
  src: SourceId
  /** Clause, e.g. "cl. 17(1)" or "A6". */
  ref: string
  /** Line range in the research/sources .txt, e.g. "L1518–1520". */
  lines?: string
}

export const cite = (src: SourceId, ref: string, lines?: string): Cite => ({ src, ref, lines })

export function citeText(c: Cite): string {
  return `${SOURCES[c.src].short} ${c.ref}${c.lines ? ` · ${c.lines}` : ''}`
}
