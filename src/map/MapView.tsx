import { useEffect, useMemo, useRef, useState } from 'react'
import * as maplibregl from 'maplibre-gl'
import { MapboxOverlay } from '@deck.gl/mapbox'
import { PathLayer, PolygonLayer, ScatterplotLayer, SolidPolygonLayer, TextLayer } from '@deck.gl/layers'
import { SimpleMeshLayer } from '@deck.gl/mesh-layers'
import { COORDINATE_SYSTEM } from '@deck.gl/core'
import { area as turfArea, bbox as turfBbox, booleanIntersects, booleanPointInPolygon, featureCollection, intersect, lineString } from '@turf/turf'
import {
  TerraDraw,
  TerraDrawPolygonMode,
  TerraDrawSelectMode,
  ValidateNotSelfIntersecting,
} from 'terra-draw'
import { TerraDrawMapLibreGLAdapter } from 'terra-draw-maplibre-gl-adapter'
import { useStore, type LngLat, type PlotBuildings } from '../state/store'
import { buildingsNear, HEIGHT_SOURCES, type Building } from '../site/buildings'
import { plotFeature } from '../site/zones'
import type { EngineResult } from '../engine/useEngine'
import type { Design } from '../engine/designs'
import { USE_COLORS } from '../ui/DesignsPanel'
import { USE_LABEL } from '../rules/mix'
import { loadTransit } from '../site/roads'
import type { Feature, Point as GeoPoint, Polygon as GeoPolygon } from 'geojson'

type TransitFeature = Feature<GeoPoint | GeoPolygon, { name: string | null; network: string | null }>
import type { EdgeKind, EdgeSpec } from '../engine/site'
import { buildMesh, topOutlines, type Prism } from './mesh'

export const EDGE_COLORS: Record<EdgeKind, [number, number, number]> = {
  road: [234, 88, 12],
  private: [100, 116, 139],
  water: [14, 165, 233],
}
const ENVELOPE_COLOR: Record<'mid' | 'high', [number, number, number]> = { mid: [16, 185, 129], high: [37, 99, 235] }

interface EdgeDatum {
  index: number
  path: [number, number][]
  kind: EdgeKind
}

// MapLibre is pinned to 5.x: deck.gl 9.4's interleaved mode reads map.transform, which MapLibre 6 removed (D1).

/** Centre of the largest ย.10 polygon (Asok / Sukhumvit / Phetchaburi), from zone-recommendation.md §5. */
export const DEMO_CENTER: LngLat = [100.5705, 13.7424]
const BASEMAP = 'https://tiles.openfreemap.org/styles/positron'

const PLOT_COLOR = '#2563eb'

function ringFromFeature(coords: number[][][]): LngLat[] {
  const ring = coords[0].map((c) => [c[0], c[1]] as LngLat)
  const [a, b] = [ring[0], ring[ring.length - 1]]
  if (a[0] === b[0] && a[1] === b[1]) ring.pop()
  return ring
}

/** Room around a framed plot, scaled to the map's size (a phone gets much less than a laptop). */
function framePadding(map: maplibregl.Map) {
  const { clientWidth: w, clientHeight: h } = map.getContainer()
  return { top: Math.round(h * 0.3), bottom: Math.round(h * 0.12), left: Math.round(w * 0.15), right: Math.round(w * 0.15) }
}

export interface MapHandle {
  startDrawing: () => void
  clearPlot: () => void
  /** Move the plot's corners (typed coordinates), keeping its edge settings. */
  replaceGeometry: (ring: LngLat[]) => boolean
  /** Load a plot (a preset): replaces any plot, sets its edges, and frames the camera on it. */
  loadPlot: (ring: LngLat[], edges?: EdgeSpec[]) => void
}

const bboxCache = new WeakMap<Building, number[]>()
function buildingBbox(b: Building) {
  let bb = bboxCache.get(b)
  if (!bb) bboxCache.set(b, (bb = turfBbox(b)))
  return bb
}

/** Share of a building's footprint inside the plot at or above which it counts as standing on the plot. */
const ON_PLOT_SHARE = 0.6
/** Overlaps below this (m²) are drawing slack or footprint error against a shared wall: ignored. */
const MIN_OVERLAP_M2 = 1

interface PlotBuildingSets {
  /** Mostly on the plot: shown as ghosts, to be replaced by the new building. */
  onPlot: Set<string>
  /** Cut by the plot boundary: a neighbour's building, or a mis-drawn corner. Shown in red and flagged. */
  cut: Set<string>
  cutEdges: number[]
  /** Plot corners (vertex indices) that land inside a building the boundary cuts. */
  cornersInBuilding: number[]
}

function classifyBuildings(buildings: Building[], plot: LngLat[] | null): PlotBuildingSets {
  const out: PlotBuildingSets = { onPlot: new Set(), cut: new Set(), cutEdges: [], cornersInBuilding: [] }
  if (!plot || plot.length < 3) return out
  const pf = plotFeature(plot)
  const [w, s, e, n] = turfBbox(pf)
  const edgeLines = plot.map((a, i) => lineString([a, plot[(i + 1) % plot.length]]))
  const cutEdges = new Set<number>()
  for (const b of buildings) {
    const [bw, bs, be, bn] = buildingBbox(b)
    if (bw > e || be < w || bs > n || bn < s) continue
    if (!booleanIntersects(pf, b)) continue
    let overlap = 0
    try {
      const x = intersect(featureCollection([pf, b]))
      overlap = x ? turfArea(x) : 0
    } catch {
      overlap = MIN_OVERLAP_M2 // invalid footprint geometry: treat as cut rather than hide it
    }
    if (overlap < MIN_OVERLAP_M2) continue
    if (overlap / turfArea(b) >= ON_PLOT_SHARE) {
      out.onPlot.add(b.properties.id)
    } else {
      out.cut.add(b.properties.id)
      edgeLines.forEach((l, i) => booleanIntersects(l, b) && cutEdges.add(i))
      plot.forEach((c, i) => booleanPointInPolygon(c, b) && !out.cornersInBuilding.includes(i) && out.cornersInBuilding.push(i))
    }
  }
  out.cutEdges = [...cutEdges].sort((a, b) => a - b)
  return out
}

const GHOST_FILL: [number, number, number, number] = [148, 163, 184, 35]
const GHOST_LINE: [number, number, number, number] = [100, 116, 139, 140]
const CUT_COLOR: [number, number, number, number] = [225, 29, 72, 235]

export function MapView({ onReady, engine, design }: { onReady?: (h: MapHandle) => void; engine: EngineResult | null; design?: Design | null }) {
  const container = useRef<HTMLDivElement>(null)
  const overlayRef = useRef<MapboxOverlay | null>(null)
  const mapRef = useRef<maplibregl.Map | null>(null)
  const setPlot = useStore((s) => s.setPlot)
  const newPlot = useStore((s) => s.newPlot)
  const setDrawing = useStore((s) => s.setDrawing)
  const plot = useStore((s) => s.plot)
  const edges = useStore((s) => s.edges)
  const selectedEdge = useStore((s) => s.selectedEdge)
  const selectEdge = useStore((s) => s.selectEdge)
  const regime = useStore((s) => s.regime)
  const roadIssuesState = useStore((s) => s.roadIssues)
  const station = useStore((s) => s.station)
  const [transit, setTransit] = useState<TransitFeature[]>([])
  // The plot-to-station line and its label are drawn only once asked for (the bottom button), to keep the map quiet.
  const [stationLine, setStationLine] = useState(false)
  /** Frame the plot and its nearest station together. */
  const showStation = () => {
    const m = mapRef.current
    const st = useStore.getState().station
    const p = useStore.getState().plot
    if (!m || !st || !p) return
    const pts = [...p, st.to]
    m.fitBounds(
      [
        [Math.min(...pts.map((q) => q[0])), Math.min(...pts.map((q) => q[1]))],
        [Math.max(...pts.map((q) => q[0])), Math.max(...pts.map((q) => q[1]))],
      ],
      { padding: framePadding(m), duration: 900 },
    )
  }
  useEffect(() => {
    loadTransit()
      .then((t) => setTransit(t as TransitFeature[]))
      .catch((e) => console.warn('stations unavailable', e))
  }, [])
  const drawing = useStore((s) => s.drawing)
  const [dragging, setDragging] = useState(false)
  const [context, setContext] = useState<Building[]>([])
  const [contextError, setContextError] = useState<string | null>(null)
  const classesRef = useRef<PlotBuildingSets | null>(null)

  useEffect(() => {
    if (!container.current) return
    const map = new maplibregl.Map({
      container: container.current,
      style: BASEMAP,
      center: DEMO_CENTER,
      zoom: 16.2,
      pitch: 55,
      bearing: -20,
      maxPitch: 75,
      attributionControl: { compact: true },
    })
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right')
    mapRef.current = map
    if (import.meta.env.DEV) (window as unknown as { __map: maplibregl.Map }).__map = map

    const overlay = new MapboxOverlay({
      interleaved: true,
      layers: [],
      getTooltip: ({ object }) => {
        const b = object as Building | undefined
        if (!b?.properties?.s || useStore.getState().drawing) return null
        const src = HEIGHT_SOURCES[b.properties.s]
        const c = classesRef.current
        const note = c?.onPlot.has(b.properties.id)
          ? '\nExisting, on the plot: to be replaced'
          : c?.cut.has(b.properties.id)
            ? '\nThe plot boundary cuts through this building: check the corners'
            : ''
        return { text: `${b.properties.n ? b.properties.n + '\n' : ''}${b.properties.h.toFixed(0)} m · ${src.label}${note}` }
      },
    })
    map.addControl(overlay)
    overlayRef.current = overlay
    if (import.meta.env.DEV) (window as unknown as { __overlay: MapboxOverlay }).__overlay = overlay

    // Load the bundled site chunks around wherever the map is looking (D5).
    let lastKeys = ''
    const loadContext = () => {
      const c = map.getCenter()
      buildingsNear([c.lng, c.lat], 900)
        .then(({ keys, buildings }) => {
          const k = keys.join(',')
          if (k !== lastKeys) {
            lastKeys = k
            setContext(buildings)
          }
          setContextError(null)
        })
        .catch((e) => setContextError(String(e)))
    }
    map.on('moveend', loadContext)

    let draw: TerraDraw | null = null
    let dragTimer: ReturnType<typeof setTimeout> | undefined

    map.on('load', () => {
      // Hide the basemap's own 3D/2D buildings; site context comes from our bundle (phase 1).
      for (const layer of map.getStyle().layers ?? []) {
        if (layer.id.includes('building')) map.setLayoutProperty(layer.id, 'visibility', 'none')
      }

      map.addSource('y10', { type: 'geojson', data: '/data/y10.geojson' })
      map.addLayer({ id: 'y10-fill', type: 'fill', source: 'y10', paint: { 'fill-color': '#f59e0b', 'fill-opacity': 0.16 } })
      map.addLayer({ id: 'y10-line', type: 'line', source: 'y10', paint: { 'line-color': '#d97706', 'line-width': 2.5, 'line-dasharray': [3, 2] } })

      loadContext()

      draw = new TerraDraw({
        adapter: new TerraDrawMapLibreGLAdapter({ map }),
        modes: [
          new TerraDrawPolygonMode({
            validation: (feature, { updateType }) =>
              updateType === 'finish' || updateType === 'commit' ? ValidateNotSelfIntersecting(feature) : { valid: true },
            styles: { fillColor: PLOT_COLOR, fillOpacity: 0.15, outlineColor: PLOT_COLOR, outlineWidth: 2, closingPointColor: PLOT_COLOR },
          }),
          new TerraDrawSelectMode({
            flags: {
              polygon: {
                feature: {
                  draggable: true,
                  coordinates: { midpoints: true, draggable: true, deletable: true },
                },
              },
            },
            validation: (feature) => ValidateNotSelfIntersecting(feature),
            styles: {
              selectedPolygonColor: PLOT_COLOR,
              selectedPolygonFillOpacity: 0.12,
              selectedPolygonOutlineColor: PLOT_COLOR,
              selectedPolygonOutlineWidth: 2,
              selectionPointColor: '#ffffff',
              selectionPointOutlineColor: PLOT_COLOR,
              selectionPointWidth: 5,
              midPointColor: PLOT_COLOR,
              midPointOutlineColor: '#ffffff',
            },
          }),
        ],
      })
      draw.start()
      draw.setMode('select')
      const d = draw

      const exists = (id: string | number) => d.getSnapshot().some((x) => x.id === id)
      const syncFromStore = (id: string | number) => {
        if (!exists(id)) return // removed (cleared, or replaced by a preset)
        const f = d.getSnapshotFeature(id)
        if (f && f.geometry.type === 'Polygon') setPlot(ringFromFeature(f.geometry.coordinates as number[][][]))
      }

      d.on('finish', (id, ctx) => {
        if (ctx.mode === 'polygon') {
          // Keep exactly one plot: drop any previous polygon.
          const others = d.getSnapshot().filter((f) => f.id !== id).map((f) => f.id!)
          if (others.length) d.removeFeatures(others)
          d.setMode('select')
          d.selectFeature(id)
          setDrawing(false)
          const f = d.getSnapshotFeature(id)
          if (f && f.geometry.type === 'Polygon') newPlot(ringFromFeature(f.geometry.coordinates as number[][][]))
          return
        }
        syncFromStore(id)
      })

      d.on('change', (ids, type) => {
        if (type !== 'update' || d.getMode() !== 'select') return
        // Dragging: fade nearby buildings until the edits pause.
        setDragging(true)
        clearTimeout(dragTimer)
        dragTimer = setTimeout(() => setDragging(false), 700)
        for (const id of ids) syncFromStore(id)
      })

      d.on('deselect', () => {
        // Keep the plot selectable for editing: re-select it on deselect.
        const f = d.getSnapshot()[0]
        if (f?.id !== undefined && d.getMode() === 'select') setTimeout(() => exists(f.id!) && d.selectFeature(f.id!), 0)
      })

      /** Replace the drawn polygon with `ring`; false if terra-draw rejects it (e.g. self-intersecting). */
      const putPolygon = (ring: LngLat[]): boolean => {
        const id = crypto.randomUUID()
        const feature = { id, type: 'Feature' as const, geometry: { type: 'Polygon' as const, coordinates: [[...ring, ring[0]]] }, properties: { mode: 'polygon' } }
        d.clear()
        d.setMode('select')
        setDrawing(false)
        const res = d.addFeatures([feature])
        if (res[0] && !res[0].valid) {
          console.warn('plot rejected by terra-draw', res[0].reason)
          return false
        }
        d.selectFeature(id)
        return true
      }

      onReady?.({
        startDrawing: () => {
          d.clear()
          setPlot(null)
          d.setMode('polygon')
          setDrawing(true)
        },
        clearPlot: () => {
          d.clear()
          d.setMode('select')
          setPlot(null)
          setDrawing(false)
        },
        replaceGeometry: (ring) => {
          if (!putPolygon(ring)) return false
          setPlot(ring) // keeps the edge settings (same corner count: by index)
          return true
        },
        loadPlot: (ring, edges) => {
          if (!putPolygon(ring)) return
          newPlot(ring, edges)
          // Frame the plot: fit it with room for the building above it.
          const lngs = ring.map((p) => p[0])
          const lats = ring.map((p) => p[1])
          map.fitBounds(
            [
              [Math.min(...lngs), Math.min(...lats)],
              [Math.max(...lngs), Math.max(...lats)],
            ],
            { padding: framePadding(map), pitch: 55, bearing: -20, maxZoom: 18.2, duration: 900 },
          )
        },
      })
    })

    return () => {
      draw?.stop()
      overlayRef.current = null
      map.remove()
    }
  }, [onReady, setPlot, newPlot, setDrawing])

  const classes = useMemo(() => classifyBuildings(context, plot), [context, plot])
  // deck.gl compares updateTriggers shallowly, and a Set has no enumerable keys: use a string key.
  const classKey = useMemo(() => [...classes.onPlot].sort().join(',') + '|' + [...classes.cut].sort().join(','), [classes])
  // Buildings to see through while drawing (all) or dragging (within 150 m of the plot), so corners stay visible.
  const faded = useMemo(() => {
    if (drawing) return 'all'
    if (!dragging || !plot) return ''
    const cx = plot.reduce((t, p) => t + p[0], 0) / plot.length
    const cy = plot.reduce((t, p) => t + p[1], 0) / plot.length
    const kx = 111_320 * Math.cos((cy * Math.PI) / 180)
    const ids = context.filter((b) => {
      const [w, s, e, n] = buildingBbox(b)
      return Math.hypot(((w + e) / 2 - cx) * kx, ((s + n) / 2 - cy) * 110_574) < 150
    })
    return ids.map((b) => b.properties.id).join(',')
  }, [drawing, dragging, plot, context])
  const fadedSet = useMemo(() => new Set(faded === 'all' ? [] : faded.split(',')), [faded])
  const ghosts = useMemo(() => context.filter((b) => classes.onPlot.has(b.properties.id)), [context, classes])
  const setPlotBuildings = useStore((s) => s.setPlotBuildings)
  useEffect(() => {
    classesRef.current = classes
    const pb: PlotBuildings = { onPlot: classes.onPlot.size, cut: classes.cut.size, cutEdges: classes.cutEdges, cornersInBuilding: classes.cornersInBuilding.sort((a, b) => a - b) }
    setPlotBuildings(pb)
  }, [classes, setPlotBuildings])

  const edgeData = useMemo<EdgeDatum[]>(() => {
    if (!plot) return []
    return plot.map((a, i) => ({ index: i, path: [a, plot[(i + 1) % plot.length]], kind: edges[i]?.kind ?? 'private' }))
  }, [plot, edges])

  const envelopeMesh = useMemo(() => {
    const env = engine?.envelopes[regime]
    if (!env || !env.gate.ok || env.slices.length === 0) return null
    const [r, g, b] = ENVELOPE_COLOR[regime]
    const n = env.slices.length
    const prisms: Prism[] = env.slices.map((sl, i) => ({
      region: sl.region,
      z0: sl.z0,
      z1: sl.z1,
      color: [r / 255, g / 255, b / 255, 1],
      noBottom: i > 0,
      noTop: i < n - 1,
    }))
    // Outlines: ground, every 5 m, and the top; a line every metre reads as hatching.
    const last = prisms.length - 1
    const every = env.top > 120 ? 10 : 5
    const outlinePrisms = prisms.filter((p, i) => i === 0 || i === last || Math.floor(p.z1 / every) !== Math.floor(prisms[i - 1].z1 / every))
    const groundRing: Prism = { ...prisms[0], z1: 0.05 }
    const t = engine.site.frame.toDeck
    // Height labels on the outlines (they mark heights, not floors), at the outline's south-east-most corner.
    // At most ~12 labels: thin them to every 2nd/3rd… outline on tall envelopes; always label the top.
    const marks = outlinePrisms.slice(1)
    const stride = Math.max(1, Math.ceil(marks.length / 6))
    const topZ = marks.length ? marks[marks.length - 1].z1 : 0
    const labels = marks
      .filter((p, i) => i === marks.length - 1 || ((i + 1) % stride === 0 && topZ - p.z1 >= (every * stride) / 2))
      .map((p, i, arr) => {
        let best: [number, number] = [0, 0]
        let score = -Infinity
        for (const poly of p.region) for (const q of poly.outer) if (q[0] - q[1] > score) [score, best] = [q[0] - q[1], q]
        const [x, y] = t(best)
        const top = i === arr.length - 1
        return { position: [x, y, p.z1] as [number, number, number], text: top ? `${p.z1} m${env.capped ? '+' : ''} top` : `${p.z1} m` }
      })
    return { mesh: buildMesh(prisms, t), outlines: topOutlines([groundRing, ...outlinePrisms], t), labels, origin: engine.site.frame.origin }
  }, [engine, regime])

  // The selected design: one solid slab per floor, coloured by use, with a thin gap so the floors read.
  const designMesh = useMemo(() => {
    if (!engine || !design || !design.floors.length) return null
    const prisms: Prism[] = design.floors.map((f) => {
      const [r, g, b] = USE_COLORS[f.use]
      return { region: f.region, z0: f.z0, z1: Math.max(f.z0 + 0.3, f.z1 - 0.35), color: [r / 255, g / 255, b / 255, 1], noBottom: f.level > 1 }
    })
    return { mesh: buildMesh(prisms, engine.site.frame.toDeck), origin: engine.site.frame.origin }
  }, [engine, design])

  useEffect(() => {
    const layers = [
      new SolidPolygonLayer<Building>({
        id: 'context-buildings',
        data: context,
        extruded: true,
        pickable: true,
        getPolygon: (b) => (b.geometry.type === 'Polygon' ? b.geometry.coordinates : b.geometry.coordinates[0]) as [number, number][][],
        getElevation: (b) => (classes.onPlot.has(b.properties.id) ? 0 : b.properties.h),
        getFillColor: (b) => {
          if (classes.onPlot.has(b.properties.id)) return [0, 0, 0, 0]
          const a = faded === 'all' || fadedSet.has(b.properties.id) ? 60 : 255
          return classes.cut.has(b.properties.id) ? [...CUT_COLOR.slice(0, 3), Math.min(a, CUT_COLOR[3])] as [number, number, number, number] : [...HEIGHT_SOURCES[b.properties.s].color, a]
        },
        updateTriggers: { getElevation: classKey, getFillColor: [classKey, faded] },
        material: { ambient: 0.55, diffuse: 0.55, shininess: 12, specularColor: [40, 40, 40] },
      }),
      // Existing buildings on the plot: kept visible as ghosts (the new building replaces them).
      new PolygonLayer<Building>({
        id: 'existing-on-plot',
        data: ghosts,
        extruded: true,
        wireframe: true,
        pickable: true,
        getPolygon: (b) => (b.geometry.type === 'Polygon' ? b.geometry.coordinates : b.geometry.coordinates[0]) as [number, number][][],
        getElevation: (b) => b.properties.h,
        getFillColor: GHOST_FILL,
        getLineColor: GHOST_LINE,
        material: false,
        parameters: { depthWriteEnabled: false },
      }) as unknown as SolidPolygonLayer<Building>,
      new PathLayer<EdgeDatum>({
        id: 'plot-edges',
        data: edgeData,
        pickable: true,
        widthUnits: 'pixels',
        getPath: (d) => d.path,
        getWidth: (d) => (d.index === selectedEdge ? 9 : d.kind === 'private' ? 3 : 6),
        getColor: (d) => [...EDGE_COLORS[d.kind], d.index === selectedEdge ? 255 : 220],
        capRounded: true,
        onClick: ({ object }) => {
          if (object) selectEdge((object as EdgeDatum).index)
          return true
        },
        updateTriggers: { getWidth: selectedEdge, getColor: selectedEdge },
        parameters: { depthCompare: 'always' },
      }),
      new TextLayer<EdgeDatum>({
        id: 'edge-labels',
        data: edgeData,
        getPosition: (d) => [(d.path[0][0] + d.path[1][0]) / 2, (d.path[0][1] + d.path[1][1]) / 2],
        getText: (d) => (d.index < 26 ? String.fromCharCode(65 + d.index) : `E${d.index + 1}`),
        getSize: 13,
        fontFamily: 'ui-sans-serif, system-ui, sans-serif',
        getColor: (d) => [...EDGE_COLORS[d.kind], 255],
        fontWeight: 700,
        background: true,
        getBackgroundColor: [255, 255, 255, 230],
        backgroundPadding: [4, 2],
        pickable: true,
        onClick: ({ object }) => {
          if (object) selectEdge((object as EdgeDatum).index)
          return true
        },
        parameters: { depthCompare: 'always' },
      }) as unknown as PathLayer<EdgeDatum>,
    ]
    if (envelopeMesh) {
      const common = {
        coordinateSystem: COORDINATE_SYSTEM.METER_OFFSETS,
        coordinateOrigin: [envelopeMesh.origin[0], envelopeMesh.origin[1], 0] as [number, number, number],
      }
      layers.push(
        new SimpleMeshLayer({
          id: 'envelope',
          ...common,
          data: [{ position: [0, 0, 0] }],
          mesh: envelopeMesh.mesh,
          getPosition: (d: { position: [number, number, number] }) => d.position,
          getColor: [...ENVELOPE_COLOR[regime], designMesh ? 22 : 46],
          material: { ambient: 0.6, diffuse: 0.5, shininess: 0, specularColor: [0, 0, 0] },
          parameters: { depthWriteEnabled: false },
          pickable: false,
        }) as unknown as PathLayer<EdgeDatum>,
        new PathLayer<[number, number, number][]>({
          id: 'envelope-outlines',
          ...common,
          data: envelopeMesh.outlines,
          getPath: (d) => d,
          getColor: [...ENVELOPE_COLOR[regime], designMesh ? 90 : 170],
          widthUnits: 'pixels',
          getWidth: 1.2,
        }) as unknown as PathLayer<EdgeDatum>,
        new TextLayer<{ position: [number, number, number]; text: string }>({
          id: 'envelope-heights',
          ...common,
          data: envelopeMesh.labels,
          getPosition: (d) => d.position,
          getText: (d) => d.text,
          getSize: 9,
          fontFamily: 'ui-sans-serif, system-ui, sans-serif',
          fontWeight: 500,
          getColor: [...ENVELOPE_COLOR[regime], designMesh ? 130 : 170],
          getTextAnchor: 'start',
          getAlignmentBaseline: 'center',
          getPixelOffset: [5, 0],
          parameters: { depthCompare: 'always' },
        }) as unknown as PathLayer<EdgeDatum>,
      )
    }
    // Stations: platforms, station points with names, and the measured line from the plot to the nearest one.
    if (transit.length) {
      layers.push(
        new PolygonLayer<TransitFeature>({
          id: 'platforms',
          data: transit.filter((f) => f.geometry.type === 'Polygon'),
          getPolygon: (f) => (f.geometry as GeoPolygon).coordinates as [number, number][][],
          getFillColor: [124, 58, 237, 120],
          getLineColor: [124, 58, 237, 255],
          lineWidthUnits: 'pixels',
          getLineWidth: 1.5,
          parameters: { depthCompare: 'always' },
        }) as unknown as PathLayer<EdgeDatum>,
        new ScatterplotLayer<TransitFeature>({
          id: 'stations',
          data: transit.filter((f) => f.geometry.type === 'Point'),
          getPosition: (f) => (f.geometry as GeoPoint).coordinates as [number, number],
          radiusUnits: 'pixels',
          getRadius: 6,
          getFillColor: [124, 58, 237, 255],
          stroked: true,
          getLineColor: [255, 255, 255, 255],
          lineWidthUnits: 'pixels',
          getLineWidth: 2,
          parameters: { depthCompare: 'always' },
        }) as unknown as PathLayer<EdgeDatum>,
        new TextLayer<TransitFeature>({
          id: 'station-names',
          data: transit.filter((f) => f.geometry.type === 'Point' && f.properties.name),
          getPosition: (f) => (f.geometry as GeoPoint).coordinates as [number, number],
          getText: (f) => `${f.properties.network ? f.properties.network + ' ' : ''}${f.properties.name}`,
          getSize: 12,
          fontFamily: 'ui-sans-serif, system-ui, sans-serif',
          fontWeight: 600,
          getColor: [91, 33, 182, 255],
          getPixelOffset: [0, -14],
          background: true,
          getBackgroundColor: [255, 255, 255, 220],
          backgroundPadding: [4, 2],
          parameters: { depthCompare: 'always' },
        }) as unknown as PathLayer<EdgeDatum>,
      )
    }
    if (station && plot && stationLine) {
      // Label at the plot end of the line, growing toward the station (often off-screen at plot zoom).
      const west = station.to[0] < station.from[0]
      layers.push(
        new PathLayer<{ path: LngLat[] }>({
          id: 'station-line',
          data: [{ path: [station.from, station.to] }],
          getPath: (d) => d.path,
          getColor: [124, 58, 237, 220],
          widthUnits: 'pixels',
          getWidth: 2,
          parameters: { depthCompare: 'always' },
        }) as unknown as PathLayer<EdgeDatum>,
        new TextLayer<{ p: LngLat; t: string }>({
          id: 'station-distance',
          data: [{ p: station.from, t: `${west ? '← ' : ''}${station.name} station · ${Math.round(station.distanceM)} m${station.approx ? ' (approx)' : ''}${west ? '' : ' →'}` }],
          getPosition: (d) => d.p,
          getText: (d) => d.t,
          getSize: 12,
          fontFamily: 'ui-sans-serif, system-ui, sans-serif',
          fontWeight: 600,
          getColor: [255, 255, 255, 255],
          characterSet: 'auto',
          getTextAnchor: west ? 'end' : 'start',
          getPixelOffset: [west ? -10 : 10, 0],
          background: true,
          getBackgroundColor: [124, 58, 237, 235],
          backgroundPadding: [5, 3],
          pickable: true,
          // Click: frame the plot and the station together.
          onClick: () => {
            showStation()
            return true
          },
          parameters: { depthCompare: 'always' },
        }) as unknown as PathLayer<EdgeDatum>,
      )
    }
    // Flagged corners: inside a neighbouring building or on a road.
    const flagged = plot ? [...new Set([...roadIssuesState.cornersOnRoad, ...classes.cornersInBuilding])].filter((i) => i < plot.length).map((i) => plot[i]) : []
    if (flagged.length) {
      layers.push(
        new ScatterplotLayer<LngLat>({
          id: 'flagged-corners',
          data: flagged,
          getPosition: (d) => d,
          radiusUnits: 'pixels',
          getRadius: 11,
          stroked: true,
          filled: true,
          getFillColor: [225, 29, 72, 50],
          getLineColor: [225, 29, 72, 255],
          lineWidthUnits: 'pixels',
          getLineWidth: 2.5,
          parameters: { depthCompare: 'always' },
        }) as unknown as PathLayer<EdgeDatum>,
      )
    }
    if (designMesh) {
      layers.push(
        new SimpleMeshLayer({
          id: 'design-floors',
          coordinateSystem: COORDINATE_SYSTEM.METER_OFFSETS,
          coordinateOrigin: [designMesh.origin[0], designMesh.origin[1], 0] as [number, number, number],
          data: [{ position: [0, 0, 0] }],
          mesh: designMesh.mesh,
          getPosition: (d: { position: [number, number, number] }) => d.position,
          getColor: [255, 255, 255, 255],
          material: { ambient: 0.55, diffuse: 0.6, shininess: 16, specularColor: [30, 30, 30] },
          pickable: false,
        }) as unknown as PathLayer<EdgeDatum>,
      )
    }
    overlayRef.current?.setProps({ layers })
  }, [context, classes, classKey, faded, fadedSet, ghosts, designMesh, transit, station, stationLine, roadIssuesState, plot, edgeData, selectedEdge, selectEdge, envelopeMesh, regime])

  return (
    <div className="relative h-full w-full">
      <div ref={container} className="h-full w-full" />
      <Legend error={contextError} count={context.length} />
      {design && design.floors.length > 0 && <FloorKey design={design} />}
      {station && plot && (
        <button
          data-show-station
          aria-pressed={stationLine}
          onClick={() => {
            if (!stationLine) showStation()
            setStationLine(!stationLine)
          }}
          className={`absolute right-3 bottom-10 rounded-lg px-3 py-1.5 text-xs font-medium shadow-md ${stationLine ? 'border border-violet-600 bg-white text-violet-700 hover:bg-violet-50' : 'bg-violet-600 text-white hover:bg-violet-700'}`}
          title={stationLine ? 'Hide the line to the station' : 'Draw the line to the nearest station and frame both'}
        >
          {station.name} station · {Math.round(station.distanceM)} m{station.approx ? ' (approx)' : ''} · {stationLine ? 'hide' : 'show'}
        </button>
      )}
    </div>
  )
}

/** Key for the selected design's floor colours: the uses it has, top floor's use first. */
function FloorKey({ design }: { design: Design }) {
  const uses = [...new Set([...design.floors].reverse().map((f) => f.use))]
  return (
    <div className="pointer-events-none absolute top-3 left-3 rounded-lg bg-white/90 px-3 py-2 text-xs shadow-sm ring-1 ring-slate-200 backdrop-blur">
      <div className="mb-1 font-medium text-slate-700">Design {design.id} floors</div>
      {uses.map((u) => (
        <div key={u} className="flex items-center gap-2 text-slate-600">
          <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: `rgb(${USE_COLORS[u].join(',')})` }} />
          {USE_LABEL[u]}
        </div>
      ))}
    </div>
  )
}

function Legend({ error, count }: { error: string | null; count: number }) {
  const rows: [string, [number, number, number]][] = [
    ['OSM (height, storeys or parts)', HEIGHT_SOURCES.o.color],
    ['Google Open Buildings 2023', HEIGHT_SOURCES.g.color],
    ['Google, capped at 100 m', HEIGHT_SOURCES.c.color],
    ['Estimated from footprint', HEIGHT_SOURCES.e.color],
  ]
  const marks: [string, string][] = [
    ['Existing on the plot (to be replaced)', 'rgba(148,163,184,0.35)'],
    ['Cut by the plot boundary: check', `rgb(${CUT_COLOR.slice(0, 3).join(',')})`],
  ]
  return (
    <div className="pointer-events-none absolute bottom-8 left-3 hidden rounded-lg bg-white/90 px-3 py-2 text-xs shadow-sm ring-1 ring-slate-200 backdrop-blur sm:block">
      <div className="mb-1 font-medium text-slate-700">Building height source</div>
      {rows.map(([label, c]) => (
        <div key={label} className="flex items-center gap-2 text-slate-600">
          <span className="inline-block h-2.5 w-2.5 rounded-sm ring-1 ring-slate-300" style={{ background: `rgb(${c.join(',')})` }} />
          {label}
        </div>
      ))}
      {marks.map(([label, c]) => (
        <div key={label} className="flex items-center gap-2 text-slate-600">
          <span className="inline-block h-2.5 w-2.5 rounded-sm ring-1 ring-slate-400" style={{ background: c }} />
          {label}
        </div>
      ))}
      <div className="mt-1 text-slate-400">{error ? `Site data unavailable: ${error}` : `${count.toLocaleString()} buildings loaded · © OpenStreetMap`}</div>
    </div>
  )
}
