import { useEffect, useRef } from 'react'
import * as maplibregl from 'maplibre-gl'
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import { MapboxOverlay } from '@deck.gl/mapbox'
import {
  TerraDraw,
  TerraDrawPolygonMode,
  TerraDrawSelectMode,
  ValidateNotSelfIntersecting,
} from 'terra-draw'
import { TerraDrawMapLibreGLAdapter } from 'terra-draw-maplibre-gl-adapter'
import { useStore, type LngLat } from '../state/store'

// MapLibre 6 finds its worker relative to its own module URL, which breaks once Vite bundles it.
// Point it at the worker file explicitly; Vite emits it as an asset in dev and in the build.
maplibregl.setWorkerUrl(maplibreWorkerUrl)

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

export function MapView({ onReady }: { onReady?: (h: MapHandle) => void }) {
  const container = useRef<HTMLDivElement>(null)
  const setPlot = useStore((s) => s.setPlot)
  const setDrawing = useStore((s) => s.setDrawing)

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

    const overlay = new MapboxOverlay({ interleaved: true, layers: [] })
    map.addControl(overlay)

    let draw: TerraDraw | null = null

    map.on('load', () => {
      // Hide the basemap's own 3D/2D buildings; site context comes from our bundle (phase 1).
      for (const layer of map.getStyle().layers ?? []) {
        if (layer.id.includes('building')) map.setLayoutProperty(layer.id, 'visibility', 'none')
      }

      map.addSource('y10', { type: 'geojson', data: '/data/y10.geojson' })
      map.addLayer({ id: 'y10-fill', type: 'fill', source: 'y10', paint: { 'fill-color': '#f59e0b', 'fill-opacity': 0.16 } })
      map.addLayer({ id: 'y10-line', type: 'line', source: 'y10', paint: { 'line-color': '#d97706', 'line-width': 2.5, 'line-dasharray': [3, 2] } })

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
      map.remove()
    }
  }, [onReady, setPlot, setDrawing])

  return <div ref={container} className="h-full w-full" />
}
