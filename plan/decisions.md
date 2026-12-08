# Build decisions

Each entry gives the options, the call, why, and what would change it. Same conventions as `research/assumptions.md`:
- **Decided** means the candidate made the call.
- **Proposed** means it is waiting for the candidate's OK.

---

## D1. Rendering stack: MapLibre + deck.gl. **Decided** (2026-12-07)

**Options considered**

| Option | For | Against |
|---|---|---|
| **MapLibre GL + deck.gl** (chosen) | Basemap, plot drawing and 3D all share one map and one camera. No API keys. deck.gl draws thousands of extruded buildings and custom meshes smoothly on a laptop | The sloped envelope has to be built as our own mesh (deck.gl has no CSG) |
| three.js scene + a separate 2D map picker | Full control over materials, lighting and post-processing | Ground, roads, camera and picking are all ours to build. The 2D draw view and the 3D view are separate and can drift apart. More code for the same result |
| Cesium + Google Photorealistic 3D Tiles | Photoreal city context | Needs a billed Google key, which a public static site would expose. Heavy on a normal laptop. The building already standing on the plot is baked into the mesh and can't be removed, so it would clash with the designs |

**Why:** "Keep it simple". It meets every brief requirement (any plot shape drawn on a map, real site in 3D, live updates, smooth) with the least custom code.

**Revisit if:** the client look needs lighting or materials that deck.gl can't do. three.js can then be added as a deck.gl/MapLibre custom layer, without a rewrite.

## D2. Hosting: Vercel, static site, public GitHub repo. **Decided** (2026-12-07)
- **Options:** Vercel, GitHub Pages, Cloudflare Pages.
- **Why Vercel:** it deploys on every push, gives a preview URL per branch, and needs no backend.
- All site data is bundled as static files (D5). The live link therefore has no server that can fail during review.
- **Repo:** `github.com/kirtimd/general-machines-build`, public at submission. The brief, and the ASA copies of the law texts, stay gitignored, as now.

## D3. Heights of nearby buildings: OSM, then Google Open Buildings Temporal, then an estimate. **Decided** (2026-12-07; confirms A4)
- The candidate has Earth Engine access. The export script is time-boxed to **1 hour**; past that, fall back to the estimate.
- **New limit:** the Open Buildings Temporal height band is clipped to **0–100 m** (Earth Engine catalogue, `GOOGLE/Research/open-buildings-temporal/v1`).
  - Towers over 100 m in Asok will show at 100 m unless OSM has their height.
  - In the UI, a Google height of ≥ 99 m is labelled "≥ 100 m (capped)".
- Thailand coverage is still unconfirmed. The catalogue says "South-East Asia", with no country list. The export script checks it first, as step 1 of the time box.

**Result (2026-12-07):**
- Bangkok is covered: 1 tile for 2023, and the Asok maximum is 99.0 m, which is the clip.
- Of 30,582 buildings:
  - 85.9% get their height from Google;
  - 11.7% from OSM: height tag, storeys × 3.2 m, or building parts;
  - 2.4% are estimated: Google < 2.5 m or no pixels.
- **Accuracy vs OSM, where both exist** (`pipeline/validate_gee.py`, n = 1,500; `public/data/site/gee_validation.json`):

| OSM height | n | median \|error\| | p90 \|error\| | within one storey (3.2 m) |
|---|---|---|---|---|
| < 15 m | 914 | 2.0 m | 6.4 m | 66% |
| < 100 m | 1,419 | 3.0 m | 11.3 m | 51% |
| ≥ 100 m | 81 | 35 m | 76 m | 0% (clipped at 100 m) |

- So Google is fine as context below 100 m, and towers above 100 m read low.
- The OSM "truth" is mostly storeys × 3.2 m, so part of this error is OSM's.
- A footprint's p90 never reached 99 m, so no building is labelled "capped". Tall towers with no OSM height just read low; the D3 caveat holds.

## D4. Geometry engine: per-edge setbacks via polygon offsetting, in local metres. **Decided** (2026-12-07)
- All geometry is computed in a local metric frame centred on the plot. The projection is equirectangular; its error over a few hundred metres is negligible.
- Rendering uses deck.gl `METER_OFFSETS` around the same origin, so geometry is never converted back to lon/lat.
- The allowed footprint at height z is the plot minus the union of one "keep-out" band per edge. The bands come from Clipper2 (offsetting, union and difference). This works for any simple polygon, including concave ones.
- The road height plane (H ≤ 2 × distance to the far side of the road) becomes a road setback that grows with height: `max(building line, z/2 − W)`. So every rule is the same primitive: a setback distance per edge.
- Full algorithm in `build-plan.md` §3.

## D5. Site data: precomputed static bundle covering all of ย.10. **Decided** (2026-12-07)
- A Python pipeline (`pipeline/`) writes static files into `public/data/`:
  - **Zones:** all of Bangkok (the 498 KNS polygons), so any plot can be named.
  - **Site data** for **all 13 ย.10 polygons plus a 300 m buffer**: buildings, roads, waterways and station platforms.
    - The buildings are split into a 500 m grid of GeoJSON chunks, and only the chunks around the plot are loaded.
- **Why precompute:** live Overpass can rate-limit or go down exactly when someone tests the tool.
- **Why all of ย.10, and not only the Asok area:** the brief needs real neighbouring buildings around *any* plot in the zone. With the full zone bundled, every plot the tool accepts has its neighbours. Plots outside ย.10 get their zone named and "zone not supported", so none is ever shown on an empty grid.
- **Why chunks and not one file:** about 25 km² of buildings is too large to load at once. Chunks keep the first load small, and no tile toolchain is needed.
- **Revisit if:** the chunks are slow. Then switch to PMTiles via tippecanoe.

## D6. App framework: Vite + React + TypeScript, zustand for state, Tailwind for styling. **Decided** (2026-12-07)
- These are standard and quick to build with, and agents know them well.
- The rules engine is plain TypeScript with no React dependency, so it is unit-testable with vitest.

## D7. Two allowed spaces (mid-rise and high-rise), not one. **Decided** (2026-12-07)
- **Why:** the setbacks depend on the building's own height and size. MR 33 applies at ≥ 23 m or ≥ 10,000 m², and the low-rise distances step at 9 m and 15 m. A single envelope would have to assume one of the two cases.
- **So:** the tool computes both:
  - **mid-rise:** < 23 m, < 10,000 m²;
  - **high-rise:** MR 33, gated on ROW ≥ 10 m and frontage ≥ 12 m.
- The user switches between them. When the high-rise regime is gated out, it is shown as blocked, with the reason.

## D8. The checklist checks the measured design, and the generator's claims too. **Decided** (2026-12-07)
- Every item is measured from the design's actual geometry: floor polygons, distances, heights.
- The generator also states what it intended: GFA, floors, height, open space.
- **Any mismatch between the claim and the measurement is a FAIL** (tolerance 0.5 m² / 0.01 m), shown as a "Consistency" row.
- So a generator bug can never pass silently, and "the floor areas add up" is checked rather than asserted.

## D9. OSM data from the Geofabrik Thailand extract, not Overpass. **Decided** (2026-12-07)
- **What happened:** on 2026-12-07, all three public Overpass instances failed on Bangkok tiles of every size, down to ~300 m, for about 30 minutes:
  - overpass-api.de returned 502;
  - maps.mail.ru returned 504;
  - private.coffee returned HTML error pages.
- **Call:** download `thailand-latest.osm.pbf` from Geofabrik (331 MB, MD5 checked) and filter it locally with pyosmium (`pipeline/osm.py`, ~2 min).
- **Why:** it's the same OSM data, but with one download, no rate limits, and a reproducible extract timestamp, recorded in `public/data/site/osm_meta.json`.
- **Checked:** the 12 tiles Overpass did return before failing were all valid and complete. On one of them (y10_122), 7,311 of 7,351 buildings match (99.5%). The gap comes from how each run decides "inside the area" (first vertex vs a point inside the footprint), plus edits between the two snapshots.
- **Also learned:** Overpass can answer 200 with `remark: runtime error`, meaning incomplete data. Mirrors can answer 200 with an HTML page. Neither may be cached as data.

## D1 note: MapLibre pinned to 5.24.1 (2026-12-07)
- deck.gl 9.4's interleaved mode (`@deck.gl/mapbox`) reads `map.transform`, which MapLibre 6 removed. Every frame threw `Cannot read properties of undefined (reading 'height')`.
- 5.24.1 is the newest 5.x release. Revisit when deck.gl supports MapLibre 6.

## D10. Geometry library: clipper-lib (Clipper 6.4.2), not clipper2-js. **Decided** (2026-12-07)
- **What happened:** the phase 3 checklist (D8) failed designs that were in fact fine. Tracing it found two bugs in clipper2-js 1.2.4:
  - `InflatePaths` on closed polygons returns malformed rings: a 10 × 10 square grown by 2 comes back as a skewed hexagon;
  - a union of near-coincident rings drops area: a pentagon plus three near-identical rectangles inside it came back 9% smaller.
- **Options:**
  - **Work around clipper2-js** (offset built from bands, a guard on unions): tried; still left a 5% planted-area mismatch.
  - **polyclip-ts** (turf's robust boolean engine): correct, but the test suite went from ~1 s to over 5 minutes.
  - **clipper-lib**, the long-established JS port of Clipper 6.4.2 (chosen): right on every failing case, ~15 µs per union, and its open-path offset delta is per side, as documented.
- **Checked:** the phase 2 envelope tests (exact worked examples and fast path vs reference) pass unchanged on the new library. The two bugs are pinned in `tests/clip.test.ts`.
- **Lesson:** D8 paid off at once. Both bugs would have shipped as silently wrong numbers if the checklist trusted the generator.

## D11. npm audit: 6 "high" findings accepted, not fixed. **Decided** (2026-12-08)
- **Finding:** all six come from one advisory: `image-size` ≤ 2.0.2 can loop forever on a crafted ICNS image. It reaches us through `@deck.gl/mesh-layers` → `@loaders.gl/gltf` → `@loaders.gl/textures` → `texture-compressor` (a Node CLI tool).
- **Options:**
  - **`npm audit fix --force`:** downgrades deck.gl to 8.9.36, two majors back. That loses the MapLibre interleaved mode (D1) and needs a rewrite of the map layers.
  - **Override `image-size` to a patched version:** texture-compressor pins an old major; untested in a path we don't run.
  - **Accept (chosen):** the app never loads a glTF, texture or ICNS image. SimpleMeshLayer gets meshes built in code from our own geometry, and no user file reaches loaders.gl. The vulnerable parser is never called in the browser.
- **Revisit** when deck.gl ships a loaders.gl without texture-compressor.

## D12. Break-it findings (phase 5, 2026-12-08)
- **Property tests** (`tests/properties.test.ts`, fast-check): random star polygons and rotated rectangles (8 m to ~2 ha), road, water and neighbour edges, ROW 4–40 m, the three types and the station distance. They check:
  - every design passes its own checklist;
  - the floors add up to the GFA;
  - every floor is inside `allowedAt(z1)`, the reference boolean;
  - the engine never throws, including on random self-crossing rings. 150 runs per CI pass; 2,400 run by hand across 4 extra seeds.
- **Found and fixed:**
  - **No road edge:** designs were offered and then failed item 6. A building needs a road to face, so the designs now come back empty with that reason.
  - **Waterway setback 5.99 m vs 6 m:** Clipper draws round setbacks as chords that sag up to 5 mm (twice, once for the envelope and once for the floor). The checklist tolerance went from 1 cm to 2 cm; vertices were never short.
  - **Bow-tie outline:** showed "0 m²" and nothing else. It is now detected (`selfCrossings`), named by edge, and the engine skips it.
  - **Outside ย.10:** said "Outside the Bangkok Comprehensive Plan area", which is false for, say, Lumphini. Only ย.10 is bundled, so it now says the plot is outside ย.10 and that other zones aren't supported.
- **Held up:** a 3-corner sliver, 5 ha, a plot straddling the zone edge, a plot over a soi, 120 vertex moves at frame rate, and phone width (390 px). None threw. Script: `scripts/break-it.mjs`.
