# Assumptions

Calls made where the sources are silent, ambiguous or unreachable. Each entry gives the call, why it was made, and what would change it.
- **Status: Decided** means the candidate made the call. **Proposed** means it awaits the candidate's OK.
- Sources are cited as in `bangkok-rules.md`: clause numbers, plus line numbers into `research/sources/*.txt`.

---

## A1. The 2013 Bangkok Comprehensive Plan governs. **Decided** (2026-12-06)
- **Call:** apply กฎกระทรวงให้ใช้บังคับผังเมืองรวมกรุงเทพมหานคร พ.ศ. 2556 (Royal Gazette vol. 130, part 41 ก, 16 May 2013) as the zoning law.
- **Why:**
  - It is still the plan in effect. The candidate checked this on 2026-12-06, and it matches [S] https://en.wikipedia.org/wiki/Bangkok_Comprehensive_Plan.
  - The 4th revision is still a draft and has no legal force.
- **Caveat:** the plan's own clause 1 sets a 5-year term (`bkk-comprehensive-plan-2556_royal-gazette.txt` L27), which would have ended in 2018. The instrument that keeps it in force was not located.
- **In the tool:** label the rules "Bangkok Comprehensive Plan 2013 (in force; 4th revision in draft)".
- **Revisit if:** the 4th revision is gazetted.

## A2. Bangkok ordinance vs MR 55: the stricter rule wins, rule by rule. **Decided** (2026-12-06)
- **Call:** where the Bangkok Building Control Ordinance 2544 and Ministerial Regulation 55 (2543) both regulate the same thing, apply whichever is stricter. Where only one regulates it, apply that one. MR 33 (high-rise and extra-large buildings) applies on top of both.
- **Why:** the precedence rule between the two instruments was not confirmed from a primary source. Taking the stricter of the two makes the tool never overstate what can be built.
- **Detail:** the rule-by-rule comparison, with citations, is in [`ordinance-vs-mr55.md`](ordinance-vs-mr55.md).
- **Consequence:** wherever either instrument offers a *relaxation*, it is not applied. Examples: the ordinance's 80 m-road height rule, and MR 55's two-road and corner rules (cl. 45–46).

## A3. Parking and basements count toward GFA and FAR. **Decided** (2026-12-06)
- **Call:** every enclosed floor counts in GFA, including basement levels and parking floors (above or below ground).
- **Why:**
  - The plan defines FAR as the floor area of **all floors of all buildings** ÷ land area (L48), with no exclusion for parking or basements.
  - Clause 54 explicitly exempts *bonus* public parking from FAR (L3155ff). That exemption would be pointless if parking were already excluded.
- **Floor area definition used:** MR 33 cl. 1 "พื้นที่อาคาร" (`mr33-2535_asa-consolidated.txt` L13ff). It counts floor area within the outer edge of the walls or beams and **includes verandas and balconies**. It excludes the open roof deck and external stairs outside the roof line.
- **Effect:** podium or basement parking eats into the GFA budget. The designs should show parking area as its own line item.

## A4. Building heights: OSM first, then Google Open Buildings 2.5D Temporal. **Decided** (2026-12-06)
- **Call:** for buildings around the site, take height from OSM `height`, else from `building:levels` × 3.2 m (the storey height is a proposed constant). Otherwise use the **Google Open Buildings 2.5D Temporal** height (https://sites.research.google/gr/open-buildings/temporal; Earth Engine `GOOGLE/Research/open-buildings-temporal/v1`).
- **Why:** only 170 of 6,409 OSM buildings in a Thonglor bounding box (13.715–13.740 N, 100.575–100.595 E) have `height` or `building:levels`. That is 3%, measured via Overpass on 2026-12-06.
- **Known limits:**
  - The latest year is 2023, so buildings finished after 2023 will be missing or short.
  - The effective resolution is about 4 m.
  - Heights are clipped to 0–100 m (Earth Engine catalogue entry). Asok towers over 100 m without an OSM height will read as 100 m and are labelled "capped" (added 2026-12-07; see `plan/decisions.md` D3).
  - Thailand's coverage is still to be confirmed. If it isn't covered, fall back to a fixed default height, visibly marked as estimated.
- **In the tool:** colour or label the height source per building (OSM / Google / estimated).

---

### A5. Zone polygons: KNS.MAP extract of the BMA plan service, as an interim source. **Decided** (2026-12-06), with all three mitigations below adopted. The candidate's browser also timed out on all four BMA sites.
- **Call:** use `public/data/bkk-zoning-current.geojson` from https://github.com/Kanesuan/KNS.MAP (PR #6) for the plot → zone lookup.
  - It has 498 polygons with a `zone` code (e.g. `ย.10`).
  - It was extracted from the BMA's ArcGIS service `DOL/LupDolWms` (http://3d-cpd.bangkok.go.th/ArcGIS/rest/services/DOL/LupDolWms/MapServer, layer "ผังเมืองรวม 2556").
- **Why:**
  - `cityplangis.bangkok.go.th`, `cpd.bangkok.go.th`, `data.bangkok.go.th` and `3d-cpd.bangkok.go.th` all timed out from here on 2026-12-06. KNS reports reaching the service from GitHub Actions, so it may block some networks.
  - The `data.go.th` dataset page (BDCTL_POLYGON) returned 403.
- **Caveats:**
  - The polygons are heavily simplified (about 20–40 vertices for zones of 100–500 ha), so boundaries are approximate.
  - Sub-area IDs (ย.10-1 and so on) are not kept.
  - The repo has **no licence**. KNS argues that the plan, as a ministerial regulation, is excluded from copyright (Copyright Act 2537 s.7) [S, unverified].
- **Mitigation:**
  - Pick the demo site well inside a zone.
  - Have the tool flag plots that cross or sit near a zone boundary.
  - Re-fetch from the BMA service ourselves (e.g. from a GitHub Actions runner) to get our own copy and the full geometry.

### A6. "Road width" = right-of-way (เขตทาง), boundary to boundary. **Decided** (2026-12-06), mostly stated in the sources rather than assumed

**What the sources say [P]:**

| Instrument | Wording | Example |
|---|---|---|
| **Comprehensive Plan 2013**: every road condition | **"ริมถนนสาธารณะที่มีขนาดเขตทางไม่น้อยกว่า … เมตร"** = "on a public road whose **right-of-way width** is at least … m" | ย.9 cl. 16(8), `bkk-comprehensive-plan-2556_royal-gazette.txt` L1362–1363: "โรงแรม…ที่มีจํานวนห้องพักเกิน ๘๐ ห้อง เว้นแต่ที่ตั้งอยู่ริมถนนสาธารณะที่มีขนาด**เขตทาง**ไม่น้อยกว่า ๑๒ เมตร…". The same wording recurs, e.g. fuel stations ≥ 12 m ROW at L276 |
| **MR 33**: high-rise plot access | **"ติดถนนสาธารณะที่มีเขตทางกว้างไม่น้อยกว่า 10.00 เมตร"** = "a public road with a right-of-way at least 10 m wide" | cl. 2, `mr33-2535_asa-consolidated.txt` L80–81 |
| **Ordinance 2544** and **MR 55**: setbacks, height | **"ถนนสาธารณะที่มีความกว้าง…"** = "a public road whose **width** is…". Here the word is *width*, not right-of-way | Ordinance cl. 50, `bkk-building-control-ordinance-2544_asa.txt` L592; MR 55 cl. 41, `mr55-2543_asa-consolidated.txt` L488 |
| **Ordinance 2544**: definition of เขตทาง | **"ความกว้างรวมของทางระหว่างแนวที่ดินทั้งสองด้าน ซึ่งรวมความกว้างของผิวจราจร ทางเท้า ที่ว่างสำหรับปลูกต้นไม้ คูน้ำ และอื่นๆ"** = "the total width of the way **between the land lines on both sides**, including carriageway, footpaths, planting strips, ditches, etc." | def. (4), `bkk-building-control-ordinance-2544_asa.txt` L35–36 |

- **What is assumed [I]:** only the building-control wording, "ความกว้าง" (width), is undefined. Two reasons to read it as right-of-way:
  1. The same clauses measure the setback **from the road boundary**, "ห่างจาก**เขตถนนสาธารณะ**" (ordinance L600–601, MR 55 L500). The road's extent is therefore its boundary lines, not its kerbs.
  2. Using one measure across all instruments avoids a second input.
- **In the tool:** a single input, "Road right-of-way width (m), boundary to boundary", defaulted from OSM `width` where it is tagged. The default is marked approximate, because OSM `width` is often the carriageway.

### A7. Road level = ground level. **Decided** (2026-12-06)
The ordinance measures building height from road level (def. (7), L41). MR 33 and the high-rise definition measure from the ground at the site.
- **Call:** treat them as one datum.
- **Revisit if:** a demo site is clearly not flat, e.g. a raised road, an expressway frontage, or a plot well below the road.

### A8. Height plane uses the nearest road, with no relaxations. **Decided** (2026-12-06; follows from A2)
H(p) ≤ 2 × the perpendicular distance from p to the far edge of the nearest public road (ordinance cl. 49; MR 55 cl. 44). Not applied: ordinance cl. 49 para 2 (roads ≥ 80 m), MR 55 cl. 45 (two parallel roads) and MR 55 cl. 46 (corner).

### A9. "Operating area" (พื้นที่ประกอบการ) = GFA of that use. **Decided** (2026-12-06)
The zone gates for hotel, office and retail are written in operating area. The tool uses the GFA given to that use.

### A10. The 500 m station distance is measured from the platform edge. **Decided** (2026-12-06)
Clause 37 (L2968) says to measure from the platform boundary.
- Use OSM `railway=platform` geometry where present, and the station node otherwise.
- **Every result that relies on the station-node fallback is labelled "approximate"** wherever it appears: the rules panel, the checklist and the map. The same applies to every other approximate value: OSM road width (A6), estimated building heights (A4) and zone boundaries (A5).

### A11. Hotel room count = hotel GFA × 0.65 ÷ 35 m². **Decided as placeholders** (2026-12-06)
This is needed for the "> 80 rooms" gate. The efficiency (0.65) and average room size (35 m²) are placeholders, to be tuned if time permits. The tool shows them as stated assumptions.

### A12. Parking ratio: placeholders, labelled as unsourced. **Decided** (2026-12-07)
- **Call:**
  - 1 space per 120 m² of condo or office GFA, and 1 space per 5 hotel rooms;
  - 30 m² per space, including aisles.
- Parking floors count toward GFA (A3).
- **Why:** the research did not find the Bangkok parking ratio (`bangkok-rules.md` §4 ⚠️). The tool needs a number to size the podium.
- **In the tool:** labelled "assumed, not sourced" wherever parking appears.
- **Revisit if:** MR 7 (2517) / MR 41 (2537) are read directly.

### A13. The height plane is applied from every road edge, not only the nearest road. **Decided** (2026-12-07)
- **Call:** a corner plot gets the plane of each road it faces. This is stricter than A8's "nearest road" wherever the nearest road is the wider one.
- **Why:** "nearest" changes from point to point across the plot, which splits the plot into Voronoi-like zones. Applying every plane is simple, never over-permits, and costs height only on corner plots with very different road widths.
- **Revisit if:** corner plots matter to the client. MR 55 cl. 46 (corner relaxation) would then also need reading.

### A14. Planted ground lies outside the MR 33 fire road; condo units use the A11 ratio. **Decided** (2026-12-07)
- **Planted:** for a high-rise, the 6 m fire road around the building (MR 33 cl. 3) is taken as paved. So the permeable, planted area is the plot minus the building and a 6 m ring around it. For a mid-rise, it is all the open land (driveways are not modelled).
- **Units:** condo units for the EIA flag = residential GFA × 0.65 ÷ 35 m², the same placeholder as hotel rooms.
- **In the tool:** both are stated in the checklist rows that use them.
