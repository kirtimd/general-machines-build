import { useEffect, useMemo, useRef, useState } from 'react'
import * as maplibregl from 'maplibre-gl'
import { MapboxOverlay } from '@deck.gl/mapbox'
import { SolidPolygonLayer } from '@deck.gl/layers'
import { bbox as turfBbox, booleanIntersects } from '@turf/turf'
import {
  TerraDraw,
  TerraDrawPolygonMode,
  TerraDrawSelectMode,
  ValidateNotSelfIntersecting,
} from 'terra-draw'
import { TerraDrawMapLibreGLAdapter } from 'terra-draw-maplibre-gl-adapter'
import { useStore, type LngLat } from '../state/store'
import { buildingsNear, HEIGHT_SOURCES, type Building } from '../site/buildings'
import { plotFeature } from '../site/zones'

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

export interface MapHandle {
  startDrawing: () => void
  clearPlot: () => void
}

const bboxCache = new WeakMap<Building, number[]>()
function buildingBbox(b: Building) {
  let bb = bboxCache.get(b)
  if (!bb) bboxCache.set(b, (bb = turfBbox(b)))
  return bb
}

/** Buildings standing on the plot: hidden, because the site is assumed cleared for the new building. */
function buildingsOnPlot(buildings: Building[], plot: LngLat[] | null): Set<string> {
  const hidden = new Set<string>()
  if (!plot || plot.length < 3) return hidden
  const pf = plotFeature(plot)
  const [w, s, e, n] = turfBbox(pf)
  for (const b of buildings) {
    const [bw, bs, be, bn] = buildingBbox(b)
    if (bw > e || be < w || bs > n || bn < s) continue
    if (booleanIntersects(pf, b)) hidden.add(b.properties.id)
  }
  return hidden
}

export function MapView({ onReady }: { onReady?: (h: MapHandle) => void }) {
  const container = useRef<HTMLDivElement>(null)
  const overlayRef = useRef<MapboxOverlay | null>(null)
  const setPlot = useStore((s) => s.setPlot)
  const setDrawing = useStore((s) => s.setDrawing)
  const plot = useStore((s) => s.plot)
  const [context, setContext] = useState<Building[]>([])
  const [contextError, setContextError] = useState<string | null>(null)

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
    if (import.meta.env.DEV) (window as unknown as { __map: maplibregl.Map }).__map = map

    const overlay = new MapboxOverlay({
      interleaved: true,
      layers: [],
      getTooltip: ({ object }) => {
        const b = object as Building | undefined
        if (!b?.properties?.s) return null
        const src = HEIGHT_SOURCES[b.properties.s]
        return { text: `${b.properties.n ? b.properties.n + '\n' : ''}${b.properties.h.toFixed(0)} m · ${src.label}` }
      },
    })
    map.addControl(overlay)
    overlayRef.current = overlay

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

      const syncFromStore = (id: string | number) => {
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
        }
        syncFromStore(id)
      })

      d.on('change', (ids, type) => {
        if (type !== 'update' || d.getMode() !== 'select') return
        for (const id of ids) syncFromStore(id)
      })

      d.on('deselect', () => {
        // Keep the plot selectable for editing: re-select it on deselect.
        const f = d.getSnapshot()[0]
        if (f?.id !== undefined && d.getMode() === 'select') setTimeout(() => d.selectFeature(f.id!), 0)
      })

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
      })
    })

    return () => {
      draw?.stop()
      overlayRef.current = null
      map.remove()
    }
  }, [onReady, setPlot, setDrawing])

  const hidden = useMemo(() => buildingsOnPlot(context, plot), [context, plot])
  // deck.gl compares updateTriggers shallowly, and a Set has no enumerable keys: use a string key.
  const hiddenKey = useMemo(() => [...hidden].sort().join(','), [hidden])

  useEffect(() => {
    overlayRef.current?.setProps({
      layers: [
        new SolidPolygonLayer<Building>({
          id: 'context-buildings',
          data: context,
          extruded: true,
          pickable: true,
          getPolygon: (b) => (b.geometry.type === 'Polygon' ? b.geometry.coordinates : b.geometry.coordinates[0]) as [number, number][][],
          getElevation: (b) => (hidden.has(b.properties.id) ? 0 : b.properties.h),
          getFillColor: (b) => (hidden.has(b.properties.id) ? [0, 0, 0, 0] : [...HEIGHT_SOURCES[b.properties.s].color, 255]),
          updateTriggers: { getElevation: hiddenKey, getFillColor: hiddenKey },
          material: { ambient: 0.55, diffuse: 0.55, shininess: 12, specularColor: [40, 40, 40] },
        }),
      ],
    })
  }, [context, hidden, hiddenKey])

  return (
    <div className="relative h-full w-full">
      <div ref={container} className="h-full w-full" />
      <Legend error={contextError} count={context.length - hidden.size} />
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
  return (
    <div className="pointer-events-none absolute bottom-8 left-3 rounded-lg bg-white/90 px-3 py-2 text-xs shadow-sm ring-1 ring-slate-200 backdrop-blur">
      <div className="mb-1 font-medium text-slate-700">Building height source</div>
      {rows.map(([label, c]) => (
        <div key={label} className="flex items-center gap-2 text-slate-600">
          <span className="inline-block h-2.5 w-2.5 rounded-sm ring-1 ring-slate-300" style={{ background: `rgb(${c.join(',')})` }} />
          {label}
        </div>
      ))}
      <div className="mt-1 text-slate-400">{error ? `Site data unavailable: ${error}` : `${count.toLocaleString()} buildings loaded · © OpenStreetMap`}</div>
    </div>
  )
}
