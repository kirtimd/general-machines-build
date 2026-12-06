# Zone recommendation for the first client build

**Brief:**
- Pick one zone whose rules are stated unambiguously, with explicit limits, and where the different instruments don't contradict each other.
- The building type is open: condo isn't required.
- The zone should let a demo show the tool reacting to different plot shapes and to rule changes.

Sources: `bangkok-rules.md` (rules), `ordinance-vs-mr55.md` (building control), `assumptions.md`. Zone numbers are from the 2013 plan (`sources/bkk-comprehensive-plan-2556_royal-gazette.txt`).

---

> **Decision (2026-12-06): ย.10.** The candidate's reasons:
> - all the numbers needed to render realistically are stated;
> - the road gates are defined;
> - the 3D models vary visibly with road width and plot shape and size;
> - the surroundings are dense.
>
> **Building types (decided 2026-12-06): condo, office, hotel.** Retail only as a podium use within these.

## Recommendation: **ย.10** (very-high-density residential, clause 17), with ย.9 as the fallback

### Why ย.10

**1. Every number we need is stated, and the stated limits agree** [P]
- FAR **8 : 1** and OSR **≥ 4% of GFA**, half of it permeable (cl. 17(1)–(2), L1518–1525).
- The FAR bonus cap is +20% (cl. 57) → max FAR **9.6**. That stays under MR 33's FAR ceiling of **10** (cl. 5, `mr33…txt` L105). The zone and building control don't contradict each other even with a bonus.
- By contrast, **พ.5** allows FAR 10 + 20% = 12, which collides with MR 33's cap of 10. That is a real conflict, so I've excluded it.
- No condo size cap. Condo, office, hotel and retail are all allowed, with clear road-width gates (next point).

**2. The zone's road gates are single clear thresholds** [P, cl. 17 use list, L1433–1517]

| Use | Allowed outright | Needs ROW ≥ 12 m **or** ≤ 500 m from a station | Needs ROW ≥ 16 m **or** ≤ 500 m from a station |
|---|---|---|---|
| Condo (อาคารอยู่อาศัยรวม) | any size | n/a | n/a |
| Hotel | ≤ 80 rooms | > 80 rooms (17(8)) | n/a |
| Retail (พาณิชยกรรม) | ≤ 5,000 m² | 5,000–10,000 m² (17(9)(ก)) | > 10,000 m² (17(9)(ข)) |
| Office | ≤ 10,000 m² | > 10,000 m² (17(10)) | n/a |

**3. Changing the road visibly changes the result at almost every step.** The zone gates above combine with building control (MR 55, the ordinance and MR 33) [P]:

| ROW width | What changes |
|---|---|
| < 6 m | Building line 3 m from the centreline |
| < 10 m | Building line 6 m from the centreline. **No high-rise (≥ 23 m) and nothing ≥ 10,000 m²** (MR 33 cl. 2), so the design is capped low whatever the FAR |
| ≥ 10 m | High-rise unlocked up to 30,000 m². Building line W/10 |
| ≥ 12 m | Hotel > 80 rooms, retail 5–10k m² and office > 10k m² unlocked |
| ≥ 16 m | Retail > 10k m² unlocked |
| ≥ 18 m | GFA > 30,000 m² unlocked (MR 33 cl. 2) |
| > 20 m | Building line drops to 2 m. Plus a wider road always raises the height plane (2 × distance) |

**4. Changing the plot visibly changes the result** [I, arithmetic from the rules above]
- **Size:**
  - At full FAR, a plot ≥ **1,250 m²** crosses 10,000 m², so MR 33's 6 m all-round setback and fire road apply.
  - Above **3,750 m²** it crosses 30,000 m² and needs an 18 m road.
  - Small plots therefore face a real choice: a low-rise design under 23 m and 10,000 m², or a skinny tower with 6 m setbacks.
- **Building type changes open space:**
  - Condo: max(30% of land, 4% × GFA). The OSR term takes over above FAR 7.5, so the crossover is visible as FAR is pushed up.
  - Hotel and office: max(10% of land, 4% × GFA). Much more footprint is allowed.
  - Hotels are "public buildings" (ordinance def. 109), so the park bonus (cl. 53) and the station-parking bonus (cl. 54) unlock for hotels but **not** for condos or offices.
- **Shape:** the setback offsets and the 2× road plane follow the real outline, so irregular plots produce visibly irregular envelopes. Demo shapes:
  1. **Square plot on a soi** (side street; e.g. 40 × 40 m, 12 m ROW): the height plane cuts the front, so the mass steps back.
  2. **Narrow, deep plot** (20 × 80 m): 6 m setbacks leave an 8 m strip, so a tower barely works and the low-rise option wins.
  3. **Irregular corner plot on two roads:** corner splay, setbacks from two roads, and the plane follows the nearest road.
  4. **Large plot** (> 3,750 m²) on a 12 m road: GFA is capped at 30,000 m², below FAR 8, and the checklist explains why.
  5. Optional: **a plot backing onto a khlong:** waterway setback of 3 or 6 m.

**5. A real site with dense 3D context** [P/S]
- ย.10 is 13 polygons, about 13 km² (KNS extract).
- The largest polygon (~285 ha, centroid 13.7424 N, 100.5705 E) is within 1.2 km of **MRT Sukhumvit and MRT Phetchaburi** (OSM Overpass, 2026-12-06). That puts it in the Asok / Sukhumvit / Phetchaburi high-rise area: dense surroundings, and real stations for the 500 m rule.
- ⚠️ Confirm the exact demo plot on the official map before showing a client. The KNS polygons are simplified (A5).

### Risks with ย.10
- Station proximity unlocks the same gates as road width. That needs platform geometry (A10). If OSM platforms are patchy near the site, it falls back to the station node, marked approximate.
- The polygons are simplified, so pick a demo plot well inside the zone.

---

## Fallback: **ย.9** (clause 16)
- Same structure: FAR **7**, OSR **4.5%**; bonus to 8.4 (< 10, no conflict). No condo cap.
- Gates [P, L1341–1424]:
  - hotel > 80 rooms needs ROW ≥ 12 m;
  - retail 5–10k m² needs 12 m, > 10k m² needs 16 m;
  - office > 10k m² needs **16 m** (12 m in ย.10).
- Much larger area: 30 polygons, about 51 km². That gives more choice of demo site (e.g. a ~301 ha polygon near **MRT Phra Ram 9 / Thailand Cultural Centre**). Less dense 3D context than ย.10.
- The thresholds shift: 10,000 m² at a plot of ≈ 1,429 m²; 30,000 m² at ≈ 4,286 m²; OSR overtakes 30% of land above FAR 6.67.

## Considered and not recommended

| Zone | Reason |
|---|---|
| **พ.5** (FAR 10, OSR 3%) | The FAR bonus (to 12) contradicts MR 33's FAR ≤ 10 cap: the instruments disagree |
| **ย.8** (FAR 6, OSR 5%) | 5% × 6 = 30%, exactly the 30%-of-land rule, so the open-space crossover never shows. Office > 10,000 m² is prohibited outright, and offices need a 4-tier road ladder (15(12), L1221ff). Fine, but more clutter for the demo |
| **ย.5–ย.7** (FAR 4–5) | Condo > 10,000 m² needs a road ≥ 30 m or a station (L856, L1002, L1129). Few roads qualify, and the station path relies on platform data, so the demo leans on the least certain input. Lower FAR also means less dramatic 3D |
| **ย.1–ย.4** | Condos largely prohibited or capped (1,000–10,000 m²); low intensity |
| **พ.1–พ.3** | Condo capped at 5,000 m² (L1558, L1663, L1785); I didn't fully read the exception text ⚠️ |
| **ศ.1–ศ.2** | Conservation zones (Rattanakosin and similar) have extra height and appearance controls outside this plan text, so the risk of hidden rules is high |
| **อ., ก.** | Industrial or rural: not a developer's condo or office case |

## Building types for the build (decided: condo, office, hotel)
**Condo, Office, Hotel.** These three change the outcome in distinct ways:
- open space at 30% vs 10% of land;
- different road gates;
- FAR bonus eligibility differs (hotel = public building).

Retail can be a podium use within the others rather than a fourth type.
