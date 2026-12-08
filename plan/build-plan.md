# Build plan: ย.10 plot envelope tool

Deadline: **2026-12-08 05:06 UTC (10:36 IST)**. Planning started 2026-12-07 ~04:15 UTC, leaving about 25 h, write-up included.
Stack and data calls: `decisions.md`. Rule sources: `research/`.

## 1. What the tool does (one screen)

```
┌ Inputs ─────────────┐┌ 3D map (MapLibre + deck.gl) ─────────────┐┌ Results ───────────────┐
│ Building type       ││ real buildings (coloured by height source)││ Rules that apply       │
│  Condo|Office|Hotel ││ plot (draw / drag vertices)               ││  value · clause · line │
│ Plot: area, edges   ││ allowed space (translucent, stepped)      ││  approx badges         │
│  edge → road/private││ selected design (floors coloured by use)  ││ Designs A | B | C      │
│  /waterway, ROW (m) ││ edges coloured by type, click to edit     ││  checklist pass/fail   │
│ Regime: mid / high  ││                                           ││  floor table + GFA sum │
│ Presets (4 plots)   ││                                           ││                        │
└─────────────────────┘└───────────────────────────────────────────┘└────────────────────────┘
```

Changing any input recomputes everything within one animation frame (target < 30 ms), with no reload.

## 2. Repo layout

```
pipeline/           Python: zones, OSM, Google heights → public/data/*.geojson
public/data/        static bundle (zones, buildings, roads, platforms, waterways)
src/
  geo/              local projection, Clipper2 wrappers, area, distance, inscribed rectangle
  rules/            y10.ts + building-control.ts: every number with {value, clause, file, line}
  engine/           envelope.ts, designs.ts, checklist.ts, areas.ts  (pure TS, no React)
  site/             data loading, zone lookup, road-edge detection, station distance
  map/              MapView, deck layers, terra-draw setup, mesh builder
  ui/               panels, checklist, floor table
  state/store.ts    zustand: inputs → memoised derived results
tests/              vitest + fast-check
```

## 3. Engine

### 3.1 Inputs
- Plot polygon. It is validated (simple, ≥ 3 vertices, 100 m² – 5 ha) and converted to local metres.
- Each edge has a type: `road(W)`, `waterway(width)` or `private`.
  - Defaults are set automatically: an edge within 15 m of an OSM road centreline, and within 20° of parallel to it, becomes a road.
  - W defaults to OSM `width`, else to a class-based guess. It is marked approximate (A6).
- Building type: condo, office or hotel. Hotel open space is a 10%/30% toggle (zone-rec §4).
- Station distance: from the plot to the nearest OSM platform polygon, else to the station node, marked approximate (A10).

### 3.2 Two regimes, two envelopes
Setbacks depend on the building's total height and size, so there is no single envelope. The tool shows two, and the user switches between them:
- **Mid-rise:** H < 23 m and GFA < 10,000 m². Private edges get 3 m (Ord. cl. 54 openings; Ord. cl. 55 2 m clear space if > 15 m). Road edges get the building line.
- **High-rise / extra-large (MR 33):** a 6 m setback on every edge (cl. 4).
  - **Gated:** some road edge must have W ≥ 10 m and frontage ≥ 12 m (cl. 2). If the gate fails, the regime is shown as blocked, with the reason.

### 3.3 Allowed footprint at height z
```
setback_i(z) =
  road:      max(buildingLine(W), regimeMin, z/2 − W)    # Ord. 50 / MR55 41; MR33 4; Ord. 49 / MR55 44 (A8)
  private:   regimeMin                                    # Ord. 54/55 or MR33 4
  waterway:  max(MR55 42 (3 m | 6 m), regimeMin)
keepOut_i(z) = road:    strip along the edge's infinite line, depth setback_i   # the road runs past the plot
               others:  segment buffer, round caps, radius setback_i           # Euclidean distance to the boundary
allowed(z) = plot − ∪ keepOut_i(z)  − cornerSplays            # Clipper2
buildingLine(W) = W<6: 3 − W/2 · W<10: 6 − W/2 · W≤20: W/10 · else 2
```
- The envelope is sampled every 1 m up to the regime cap: 23 m for mid-rise. For high-rise, it runs to the height where `allowed(z)` is empty, or 300 m, whichever is lower.
- It is rendered as one translucent mesh: earcut caps plus walls per slice. On road sides it looks stepped at 1 m, which reads as a slope.

### 3.4 Budgets (the numbers that aren't geometry)
- `GFA_max = min(8 × land, 10 × land (MR33 cl. 5), 30,000 if W_max < 18, 9,999 in the mid-rise regime)`. A bonus toggle adds up to +20% (cl. 57) via the type's eligible routes.
- `open_space_min = max(30% | 10% × land, 4% × GFA)`. Permeable area ≥ half of the 4% × GFA term (cl. 17(2)).
- `coverage_max = land − open_space_min`. Because this falls as GFA grows, the generator iterates (3.5).
- Zone gates (cl. 17(8)–(10)) are computed against the design's use mix:
  - hotel rooms = hotel GFA × 0.65 ÷ 35 (A11);
  - retail GFA;
  - office GFA.

### 3.5 Designs (at least 2, generated per input change)
| | Regime | Shape |
|---|---|---|
| **A. Mid-rise block** | mid | Ground footprint = `allowed(0)`, shrunk by an inward offset (binary search) until area ≤ coverage_max. Each floor = footprint ∩ allowed(z_top). Floors are added until H would reach 23 m or GFA reaches its budget |
| **B. Podium + tower** | high | A 1–2 storey podium (retail/lobby + parking) on the coverage-limited footprint, plus a tower. The tower rectangle is aligned to the main road edge and sized to a typical floor plate (condo ~900, hotel ~1,000, office ~1,600 m²). It is placed as far from the road as the envelope allows, to gain height under the plane. Floors are added until the GFA budget is met; each floor = rectangle ∩ allowed(z) |
| **C. Slab** | high | A tower that fills the coverage-limited footprint: fewer, larger floors, lower height |

- If the high-rise regime is blocked, B and C are replaced with a "mid-rise, max open space" variant. There are always ≥ 2 designs.
- The tower rectangle comes from a 1 m raster of `allowed(z)` plus the max-rectangle histogram algorithm, at a fixed orientation. It is fast and robust on any shape.
- Storey heights: condo 3.0 m, office 3.8 m, hotel 3.2 m, podium 4.5 m. They are stated in the UI as assumptions.

### 3.6 Checklist: checks the design, not what the generator intended
- Each item is evaluated from the design's actual geometry, so a generator bug shows up as a FAIL instead of being hidden:
  1. Zone is ย.10, flagged if within 50 m of the zone boundary (A5).
  2. The use is permitted, and every road/station gate is met.
  3. FAR ≤ 8 (or the bonus cap), and ≤ 10 (MR 33).
  4. Open space ≥ the % of land; OSR ≥ 4% of GFA; permeable ≥ half of that.
  5. Each floor's minimum distance to each edge ≥ that edge's setback for the design's real height class.
  6. Height plane: every vertex of every floor top satisfies z ≤ 2 × (distance to the road line + W).
  7. MR 33 access: frontage ≥ 12 m, ROW ≥ 10 m, or ≥ 18 m if GFA > 30,000 m².
  8. The classification (large / high-rise / extra-large) is stated.
  9. Waterway setback.
  10. EIA, shown as a flag, not as pass/fail (≥ 80 units or ≥ 4,000 m²).
  11. **Floor areas add up:** Σ floor polygons = the stated GFA, broken down by use.
  12. **Consistency (D8):** each number the generator claims (GFA, floors, height, coverage, open space) equals the measured value. Any mismatch is a FAIL.
- Each row shows the rule, the required value, the actual value, PASS / FAIL / FLAG, an "approx" badge, and its citation (clause · file · line).

### 3.7 Parking (A12, decided 2026-12-07: placeholders, labelled)
- The research did not find the Bangkok ratio (bangkok-rules §4 ⚠️). Placeholder: 1 space per 120 m² of condo or office GFA, and 1 per 5 hotel rooms, at 30 m² per space including aisles.
- Parking floors are counted in GFA (A3). The UI labels this "assumed, not sourced".

## 4. Data pipeline (`pipeline/`, Python, run once, output committed)
1. `zones.py`: KNS.MAP `bkk-zoning-current.geojson`, pinned to a commit SHA → `zones.geojson` (all 498 polygons).
2. `osm.py`: Overpass queries over all 13 ย.10 polygons plus 300 m, one bbox per polygon, for buildings (`height`, `building:levels`, `name`), `highway` lines (`width`, `lanes`), `railway=platform|station`, and waterways.
3. `heights_gee.py`: Open Buildings Temporal 2023, `building_height` band → `reduceRegions` (p90) over the OSM footprints → CSV.
   - Step 1 checks that Thailand pixels exist.
   - Time-boxed to 1 h (D3).
4. `merge.py`: writes `height_m` and `height_source ∈ {osm, osm_levels, google, google_capped, estimated}`, then splits the buildings into 500 m grid chunks `buildings/{i}_{j}.geojson` plus an `index.json` (D5). Reports coverage stats for the write-up.
5. Attribution in the UI: © OpenStreetMap contributors (ODbL), Google Open Buildings (CC BY 4.0), KNS.MAP / BMA.

## 5. Map layers (deck.gl, `MapboxOverlay` interleaved on an OpenFreeMap vector basemap, no key)
- Context buildings: a `SolidPolygonLayer`, extruded and coloured by height source. Buildings that intersect the plot are hidden, as the site is cleared.
- Plot edges: a `PathLayer`, coloured by edge type and pickable. Clicking one opens its editor.
- Envelope and design: `SimpleMeshLayer` meshes built by `map/mesh.ts`, in `METER_OFFSETS`.
- Road far-edge lines and the station 500 m ring, for explanation.
- Drawing: terra-draw (MapLibre adapter), polygon mode plus vertex dragging. Self-intersection is blocked.

## 6. Tests (we will be tried for breakage)
- **Unit:** each rule function against the cited numbers, and the worked example in bangkok-rules §6, re-done for ย.10.
- **Property (fast-check), over random simple polygons, road widths 4–40 m and the three types:**
  - every design passes its own checklist;
  - Σ floors = GFA;
  - each design's floors ⊂ allowed(z);
  - the engine never throws.
- **Break-it list, checked by hand:**
  - self-intersecting polygons;
  - a 3-vertex sliver;
  - a 5 ha plot;
  - no road edge;
  - a plot straddling the zone boundary;
  - a plot outside ย.10, which is told clearly that this zone isn't supported;
  - a plot on top of a road;
  - dragging vertices fast;
  - mobile width.

## 7. Build phases (IST, Dec 7–8)
Each phase ends with a commit and a Vercel deploy, so the live link always works. The schedule was re-timed at 12:23 IST on Dec 7, after planning ran 2.5 h over. There is no slack before phase 6. If a phase overruns by more than 30 min, apply the cut-line below rather than squeezing phase 6.

| # | When | Phase | Done when |
|---|---|---|---|
| 0 | 12:30–13:45 | Skeleton | Live URL: draw a plot, see its zone |
| 1 | 13:45–15:15 | Site data | ย.10 in 3D with its real neighbours |
| 2 | 15:15–19:15 | Rules + envelope | Moving a vertex or changing W reshapes the envelope live |
| 3 | 19:15–23:00 | Designs + checklist | ≥ 2 passing designs on every preset |
| 4 | 23:00–01:30 | Live + polish | Client-ready, smooth on a laptop |
| 5 | 01:30–02:30 | Break it | Property tests and the break-it list are green |
| 6 | 07:30–10:00 | Write-up + submit | Receipt ID |
| — | 10:00–10:36 | Buffer | |

### Phase 0: Skeleton (deployed)
- Vite + React + TS + Tailwind + zustand. Set up vitest. Write the README stub.
- Create the Vercel project from the GitHub repo and deploy the empty app.
- MapLibre on an OpenFreeMap basemap, with deck.gl `MapboxOverlay` (interleaved) and a pitched camera over Asok.
- Plot drawing and vertex dragging with terra-draw; self-intersection blocked.
- `pipeline/zones.py` → `zones.geojson`, with the KNS commit pinned. Zone lookup for the plot: zone name, the ย.10 check, and the near-boundary flag (A5).
- **Done:** on the live URL you can draw any polygon; the panel shows its area and zone, or "zone not supported".

### Phase 1: Site data
- `osm.py`: Overpass for the 13 ย.10 polygons plus 300 m, covering buildings, roads, platforms/stations and waterways.
- `heights_gee.py`: **time-boxed to 1 h.** First check that Thailand is covered, then take p90 height per OSM footprint.
- `merge.py`: assign heights and their source, split into 500 m chunks plus `index.json`, and print the coverage stats.
- Frontend: load the chunks around the plot. Context buildings go in a `SolidPolygonLayer`, coloured by height source, with a legend. Buildings that intersect the plot are hidden.
- Draw roads, the station 500 m ring and the attribution.
- **Done:** draw a plot anywhere in ย.10 and it sits among its real buildings in 3D.

### Phase 2: Rules + envelope (the core)
- `src/rules/`: every number from the research as `{value, clause, file, line}`.
  - Zone: FAR, OSR, permeable share, gates, bonus cap.
  - Building control: building line, height plane, openings, clear space, waterway, splay.
  - MR 33: thresholds, access, the 6 m rule, FAR 10, open space.
- `src/geo/`: local metres projection, Clipper2 wrappers (strip, segment buffer, union, difference, inward offset), area, distances.
- `src/engine/envelope.ts`: per-edge setbacks at height z, `allowed(z)`, 1 m slices, mid-rise and high-rise regimes, the MR 33 gate.
- `src/engine/` budgets: GFA max, open space, coverage max.
- Unit tests: each rule function, plus the §3.3 worked example (784 m² up to 36 m, empty at 92 m).
- Edge model: click an edge to set road / private / waterway and its ROW width. Edges are coloured by type.
- Envelope mesh (`map/mesh.ts`, earcut), regime toggle, and the rules panel with citations and "approx" badges.
- **Done:** dragging a vertex or changing W reshapes the envelope within one frame; each rule shows its citation.

### Phase 3: Designs + checklist (done 21:30; 18 plot × type cases pass in tests)
- `designs.ts`:
  - A, mid-rise block: coverage-limited footprint by inward-offset binary search; floors stacked to < 23 m or the budget.
  - B, podium + tower: max inscribed rectangle on a 1 m raster, pushed away from the road.
  - C, slab.
  - Fallback variant when the high-rise regime is blocked.
- Use mix per type: parking from A12, retail podium, hotel rooms from A11.
- `checklist.ts`: items 1–12 in §3.6, measured from the geometry, plus the consistency row (D8).
- UI:
  - design tabs and the 3D design view, with floors coloured by use;
  - checklist with PASS / FAIL / FLAG;
  - floor table: per floor and per use, with the total = GFA.
- **Done:** every preset shows ≥ 2 designs that pass every item.

### Phase 4: Live + polish (done 00:55; engine 5–20 ms per change with designs, so no Web Worker)
- Automatic road edges from OSM centrelines (within 15 m, within 20° of parallel), with W defaults marked approximate.
- Station distance to the platform (or the node, marked approximate). Building-type switch. Hotel open space 10%/30% toggle.
- Pick the 4 demo presets on real Asok parcels (§8).
- Visual pass: typography, colours, empty and error states, loading states, camera framing on the plot, and a mobile-width layout.
- Performance: measure a recompute while dragging. Move the engine to a Web Worker only if it takes > 30 ms.
- Plot accuracy (from user testing, if time permits):
  - Flag, don't block, corners that land inside a building or on a road. The data is 1–3 m approximate, and the true boundary is the title deed.
  - Corners table: lat/lng per corner and length per edge, editable; paste surveyed coordinates; export the plot as GeoJSON.
- Visibility while drawing (from user testing, if time permits): fade buildings within ~150 m of the plot while drawing or dragging, so the corner being placed stays visible.
- **Done:** a client could use it unaided.

### Phase 5: Break it (done 09:05; findings in decisions D11–D12)
- fast-check property tests (§6): designs pass, Σ floors = GFA, floors ⊂ allowed(z), no throws.
- Work through the break-it list by hand on the live URL, and fix what breaks.
- **Done:** all green; nothing on the break-it list crashes or shows a wrong number.

### Phase 6: Write-up + submit (the candidate writes it; the agent helps assemble it)
- Doc with the 7 parts in order. One-pager under the 4 headings, drawn from `research/` and `plan/`.
- Transcripts: the 2 research sessions plus this planning session, and the "what the AI missed" note.
- Make the repo public, check every link opens without a sign-in, call `submit_application`, keep the receipt ID, and run `check_submission`.

**Cut-line, dropped in this order if behind:**
1. Bonus toggle.
2. Corner splay.
3. Waterway edges.
4. Design C.
5. GEE heights (estimate instead).
6. Road auto-detect (manual edge tagging instead).

Never cut: any plot shape, the live envelope, 2 designs with checklists, real context, and the floor sums.

## 8. Demo presets (real Asok parcels, chosen in phase 4, well inside the ย.10 polygon)
Found by `scripts/find-presets.mjs` in the bundled data (real roads, ≥ 60 m inside ย.10, boundary cuts no building); road edges come from the same OSM detection as a drawn plot. Not surveyed parcels.
- **Change:** the main roads near Asok (Phetchaburi, Asok Montri, Asok–Din Daeng) bound ย.10 rather than run inside it, so no ย.10 plot fronts a road of 18 m or more here. The four presets are: square on a ~11 m soi, narrow and deep on an 8 m soi, large (4,922 m²) on an 11 m road (the 30,000 m² cap binds), and a corner plot on two sois. Each gets ≥ 2 designs that pass every item, for all three types (tests/designs.test.ts).
1. A square plot on a soi with a 12 m ROW (the height plane steps the mass back).
2. A narrow, deep plot of 20 × 80 m (mid-rise wins).
3. An irregular corner plot on two roads.
4. A plot of more than 3,750 m² on a 12 m road (the 30,000 m² cap binds).
