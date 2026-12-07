/**
 * Triangle meshes for deck.gl SimpleMeshLayer, in local metres (x east, y north, z up), drawn with
 * COORDINATE_SYSTEM.METER_OFFSETS around the plot's frame origin.
 */
import earcut from 'earcut'
import type { Region } from '../geo/clip'
import type { Pt } from '../geo/local'

export interface Mesh {
  attributes: {
    positions: { value: Float32Array; size: 3 }
    normals: { value: Float32Array; size: 3 }
    colors: { value: Float32Array; size: 4 }
  }
}

export interface Prism {
  region: Region
  z0: number
  z1: number
  /** RGBA 0..1 */
  color: [number, number, number, number]
  /** Skip the bottom cap (hidden anyway when stacked). */
  noBottom?: boolean
  /** Skip the top cap (a translucent stack of caps reads as a solid block). */
  noTop?: boolean
}

/** `t` maps engine metres to render metres (Frame.toDeck). */
export function buildMesh(prisms: Prism[], t: (p: Pt) => Pt = (p) => p): Mesh {
  const pos: number[] = []
  const nor: number[] = []
  const col: number[] = []
  const tri = (a: number[], b: number[], c: number[], n: number[], color: number[]) => {
    pos.push(...a, ...b, ...c)
    nor.push(...n, ...n, ...n)
    col.push(...color, ...color, ...color)
  }

  for (const { region: src, z0, z1, color, noBottom, noTop } of prisms) {
    const region = src.map((p) => ({ outer: p.outer.map(t), holes: p.holes.map((h) => h.map(t)) }))
    for (const poly of region) {
      const rings = [poly.outer, ...poly.holes]
      const flat: number[] = []
      const holeIdx: number[] = []
      const all: Pt[] = []
      rings.forEach((r, k) => {
        if (k > 0) holeIdx.push(all.length)
        for (const p of r) {
          flat.push(p[0], p[1])
          all.push(p)
        }
      })
      const idx = earcut(flat, holeIdx, 2)
      for (let i = 0; i < idx.length; i += 3) {
        const [a, b, c] = [all[idx[i]], all[idx[i + 1]], all[idx[i + 2]]]
        // earcut keeps input winding; outer rings are CCW, so (a, b, c) faces up.
        if (!noTop) tri([a[0], a[1], z1], [b[0], b[1], z1], [c[0], c[1], z1], [0, 0, 1], color)
        if (!noBottom) tri([a[0], a[1], z0], [c[0], c[1], z0], [b[0], b[1], z0], [0, 0, -1], color)
      }
      // Walls: outer CCW and holes CW both give outward normals as (dy, -dx).
      for (const r of rings) {
        for (let i = 0; i < r.length; i++) {
          const p = r[i]
          const q = r[(i + 1) % r.length]
          const dx = q[0] - p[0]
          const dy = q[1] - p[1]
          const l = Math.hypot(dx, dy) || 1
          const n = [dy / l, -dx / l, 0]
          tri([p[0], p[1], z0], [q[0], q[1], z0], [q[0], q[1], z1], n, color)
          tri([p[0], p[1], z0], [q[0], q[1], z1], [p[0], p[1], z1], n, color)
        }
      }
    }
  }
  return {
    attributes: {
      positions: { value: new Float32Array(pos), size: 3 },
      normals: { value: new Float32Array(nor), size: 3 },
      colors: { value: new Float32Array(col), size: 4 },
    },
  }
}

/** Outline rings at the top of each prism, as 3D paths (for crisp edges on the translucent envelope). */
export function topOutlines(prisms: Prism[], t: (p: Pt) => Pt = (p) => p): [number, number, number][][] {
  const out: [number, number, number][][] = []
  for (const { region, z1 } of prisms) {
    for (const poly of region) {
      for (const r of [poly.outer, ...poly.holes]) out.push([...r, r[0]].map((p) => [...t(p), z1] as [number, number, number]))
    }
  }
  return out
}
