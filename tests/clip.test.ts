import { describe, expect, it } from 'vitest'
import { area, fromRing, offset, union } from '../src/geo/clip'

const bbox = (r: ReturnType<typeof offset>) => {
  const pts = r.flatMap((p) => p.outer)
  return [Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1]))]
}

describe('offset (Euclidean buffer; clipper2-js 1.2.4 returned malformed rings here)', () => {
  const sq = fromRing([[-16.5, -29], [16.5, -29], [16.5, 29], [-16.5, 29]])
  it('shrinks a rectangle symmetrically, corners stay square', () => {
    const r = offset(sq, -1)
    expect(area(r)).toBeCloseTo(31 * 56, 1)
    bbox(r).forEach((v, i) => expect(v).toBeCloseTo([-15.5, -28, 15.5, 28][i], 2))
  })
  it('grows a rectangle with rounded corners: area = A + P·d + π d²', () => {
    const r = offset(sq, 6)
    expect(area(r)).toBeCloseTo(33 * 58 + 2 * (33 + 58) * 6 + Math.PI * 36, -1)
    bbox(r).forEach((v, i) => expect(Math.abs(v)).toBeCloseTo([22.5, 35, 22.5, 35][i], 0))
  })
  it('a shrink past the inradius is empty', () => {
    expect(area(offset(sq, -17))).toBe(0)
  })
})

describe('union of near-coincident rings (clipper2-js 1.2.4 dropped 9% here)', () => {
  // Minimal case from design B on an irregular pentagon: the ground floor plus three tower floors inside it.
  const ground = fromRing([[25.641, 9.297], [-0.984, 23.689], [-24.118, 2.795], [-20.263, -16.478], [20.836, -20.215]])
  const t1 = fromRing([[23.138, 10.385], [-11.718, 13.553], [-13.257, -3.377], [21.599, -6.546]])
  const t2 = fromRing([[23.138, 10.385], [-11.718, 13.553], [-13.256, -3.376], [21.599, -6.544]])
  const t3 = fromRing([[23.138, 10.385], [-11.718, 13.553], [-12.759, 2.1], [22.096, -1.067]])
  it('the union of a region and regions inside it is the region', () => {
    expect(area(union(ground, t1, t2, t3))).toBeCloseTo(area(ground), 0)
  })
})
