# Zone recommendation for the first client build

**Brief:**
- Pick one zone whose rules are stated unambiguously, with explicit limits, and where the different instruments don't contradict each other.
- The building type is open: condo isn't required.
- The zone should let a demo show the tool reacting to different plot shapes and to rule changes.

**Sources.** Background notes: `bangkok-rules.md` (rules), `ordinance-vs-mr55.md` (building control), `assumptions.md`. Every number below is cited to the legal text itself. `Lnnn` is a line in the extracted `.txt` copy in `sources/`; retrieval, hashes and how to re-fetch are in `sources/MANIFEST.md`.

| Short name | Instrument | File (`sources/`) | Original |
|---|---|---|---|
| **Plan** | Bangkok Comprehensive Plan MR 2556 (2013), Royal Gazette vol. 130, part 41 ก, 16 May 2013 | `bkk-comprehensive-plan-2556_royal-gazette.txt` | https://download.asa.or.th/03media/04law/cpa/mr56-bma.pdf |
| **MR 33** | Ministerial Regulation 33 (2535), ASA consolidation to MR 69 | `mr33-2535_asa-consolidated.txt` | https://download.asa.or.th/03media/04law/cba/mr/mr35-33-upd69.pdf |
| **MR 55** | Ministerial Regulation 55 (2543), ASA consolidation to MR 68 | `mr55-2543_asa-consolidated.txt` | https://download.asa.or.th/03media/04law/cba/mr/mr43-55-upd68.pdf |
| **Ord.** | Bangkok Building Control Ordinance 2544, ASA copy | `bkk-building-control-ordinance-2544_asa.txt` | https://download.asa.or.th/03media/04law/cba/bb/bb44-03.pdf |

A bare `Lnnn` means a line in the Plan. Markers follow `bangkok-rules.md`:
- **[P]** primary text, read directly;
- **[S]** secondary source;
- **[I]** my own inference or arithmetic.

---

> **Decision (2026-12-06): ย.10.** The candidate's reasons:
> - all the numbers needed to render realistically are stated;
> - the road gates are defined;
> - the 3D models vary visibly with road width and plot shape and size;
> - the surroundings are dense.
>
> **Building types (decided 2026-12-06): condo, office, hotel.** Retail only as a podium use within these.

## Recommendation: **ย.10** (very-high-density residential, Plan cl. 17, L1433), with ย.9 as the fallback

### Why ย.10

**1. Every number we need is stated, and the stated limits agree** [P]
- FAR **8 : 1** (Plan cl. 17(1), L1518–1520).
- OSR **≥ 4% of GFA**, and at least half of that open space permeable for planting (cl. 17(2), L1521–1525).
- The FAR bonus cap is +20% for all bonuses combined (Plan cl. 57, L3192–3193) → max FAR **8 × 1.2 = 9.6** [I].
  - That stays under MR 33's FAR ceiling of **10** for high-rise and extra-large buildings (MR 33 cl. 5, L105–111).
  - So the zone and building control don't contradict each other, even with a bonus.
- By contrast, **พ.5** allows FAR 10 (Plan cl. 22(1), L2043) + 20% = 12, which collides with MR 33's cap of 10. That is a real conflict, so I've excluded it.
- No condo size cap: อาคารอยู่อาศัยรวม (multi-family residential) doesn't appear in ย.10's prohibited-use list (cl. 17, L1435–1516).
- Condo, office, hotel and retail are all allowed, with clear road-width gates (next point).

**2. The zone's road gates are single clear thresholds** [P, cl. 17 use list, L1435–1516]

The road measure is right-of-way width (เขตทาง; see A6 in `assumptions.md`). In every gate the station alternative is "within 500 m of the area around a mass-transit station".

| Use | Allowed outright | Needs ROW ≥ 12 m **or** ≤ 500 m from a station | Needs ROW ≥ 16 m **or** ≤ 500 m from a station |
|---|---|---|---|
| Condo (อาคารอยู่อาศัยรวม) | any size | n/a | n/a |
| Hotel | ≤ 80 rooms | > 80 rooms (17(8), L1462–1464) | n/a |
| Retail (พาณิชยกรรม) | ≤ 5,000 m² | 5,000–10,000 m² (17(9)(ก), L1465–1469) | > 10,000 m² (17(9)(ข), L1471–1473) |
| Office | ≤ 10,000 m² | > 10,000 m² (17(10), L1474–1476) | n/a |

**3. Changing the road visibly changes the result at almost every step.** The zone gates above combine with building control (MR 55, the Ord. and MR 33) [P]:

| ROW width | What changes | Source |
|---|---|---|
| < 6 m | Building line 3 m from the centreline | Ord. cl. 50 para 1, L592–594; MR 55 cl. 41 para 1, L488–489 |
| < 10 m | Building line 6 m from the centreline | Ord. cl. 50(1), L598–599; MR 55 cl. 41(1) |
| < 10 m | **No high-rise (≥ 23 m) and nothing ≥ 10,000 m²**, so the design is capped low whatever the FAR | MR 33 cl. 2, L78–81; definitions in cl. 1, L16 and L20–22 |
| ≥ 10 m | High-rise unlocked up to 30,000 m² | MR 33 cl. 2 para 1, L79–81 |
| 10–20 m | Building line W/10 from the ROW edge | Ord. cl. 50(2), L600–601; MR 55 cl. 41(2) |
| ≥ 12 m | Hotel > 80 rooms, retail 5–10k m² and office > 10k m² unlocked | Plan cl. 17(8)–(10) (table above) |
| ≥ 16 m | Retail > 10k m² unlocked | Plan cl. 17(9)(ข) |
| ≥ 18 m | GFA > 30,000 m² unlocked | MR 33 cl. 2 para 2, L83–85 |
| > 20 m | Building line drops to 2 m | Ord. cl. 50(3), L602–603; MR 55 cl. 41(3) |
| any | A wider road always raises the height plane: H ≤ 2 × the distance to the far side of the nearest road | Ord. cl. 49, L584–585; MR 55 cl. 44, L521–522 |

Two notes on these rows:
- MR 33 cl. 2 also needs **≥ 12 m of plot frontage** on that road. The road must run continuously to another public road of the same width class, and a 12 m-wide clear access must reach the building (L79–88). The tool should check frontage and treat the connection as a declared input.
- The plan's gates are worded as right-of-way (เขตทาง). Building control says "width" (ความกว้าง). Both are treated as ROW (A6).

**4. Changing the plot visibly changes the result** [I, arithmetic from the rules above]
- **Size:**
  - At full FAR, a plot ≥ 10,000 / 8 = **1,250 m²** reaches 10,000 m², the extra-large threshold. MR 33 then applies: a 6 m setback from every boundary and road (cl. 4, L100–103) and a 6 m fire road around the building (cl. 3, L90–92).
  - Above 30,000 / 8 = **3,750 m²** the GFA passes 30,000 m², which needs an 18 m road (MR 33 cl. 2 para 2).
  - Small plots therefore face a real choice: a low-rise design under 23 m and 10,000 m², or a skinny tower with 6 m setbacks.
- **Building type changes open space** [P]:
  - The land-based rule is the Ord. cl. 52(1)–(2), L607–610, repeated for high-rise and extra-large buildings in MR 33 cl. 6, L113–121. The zone OSR is Plan cl. 17(2).
  - Condo: max(30% of land, 4% × GFA). The OSR term takes over above FAR 0.30 / 0.04 = **7.5** [I], so the crossover shows as FAR is pushed up.
  - Hotel and office: max(10% of land, 4% × GFA). Much more footprint is allowed.
  - ⚠️ **Hotel open space is open to interpretation** [I]. Both the Ord. cl. 52(2) and MR 33 cl. 6(2) switch a non-residential building to 30% "if it is also used for living in". The Ord. defines อาคารอยู่อาศัย (residential building) as one people live in "permanently **or temporarily**" (def. 112, L267–268). Read that way, a hotel could need 30%. The Ord. also lists hotels explicitly as public buildings (def. 109, L255–258). **Working call:** hotel = 10%. State the assumption in the UI and add a toggle.
  - Hotels are public buildings (Ord. def. 109, L255–258, which names โรงแรม). Condos and offices are not, though the def. 109 list ends "etc." [I]. So two bonuses unlock for hotels only:
    - the park bonus: public buildings in ย.8–ย.10 and พ.2–พ.5 (Plan cl. 53, L3141–3145);
    - the station-parking bonus (Plan cl. 54, L3155–3161).
  - Condos and offices can still reach the same +20% another way:
    - rainwater retention (cl. 55, L3164–3168) or green-building certification (cl. 56, L3169–3180);
    - condos also have affordable housing (cl. 52, L3130–3133).
    - So the cap is the same for every type. Only the routes to it differ.
- **Shape:** the setback offsets and the 2× road plane follow the real outline, so irregular plots produce visibly irregular envelopes. Demo shapes:
  1. **Square plot on a soi** (side street; e.g. 40 × 40 m, 12 m ROW): the height plane cuts the front, so the mass steps back.
  2. **Narrow, deep plot** (20 × 80 m): 6 m setbacks leave an 8 m strip, so a tower barely works and the low-rise option wins.
  3. **Irregular corner plot on two roads:** setbacks from both roads, and the plane follows the nearest road (A8). The 4 m corner splay applies only where the roads are 3–8 m wide and the corner is < 135° (Ord. cl. 51, L604–606), so pick road widths that trigger it if the splay should show.
  4. **Large plot** (> 3,750 m²) on a 12 m road: GFA is capped at 30,000 m², below FAR 8, and the checklist explains why.
  5. Optional: **a plot backing onto a khlong** (canal): 3 m waterway setback if the waterway is < 10 m wide, 6 m if ≥ 10 m (MR 55 cl. 42, L506–509).

**5. A real site with dense 3D context** [S/I]
- ย.10 is 13 polygons, about 13 km². This was computed from the KNS.MAP extract `public/data/bkk-zoning-current.geojson`, https://github.com/Kanesuan/KNS.MAP, itself taken from the BMA's `DOL/LupDolWms` service (A5). [S]
- The largest polygon (~285 ha, centroid 13.7424 N, 100.5705 E) is within 1.2 km of **MRT Sukhumvit and MRT Phetchaburi**. Station positions came from OpenStreetMap via the Overpass API (https://overpass-api.de), queried 2026-12-06. [S]
- That puts it in the Asok / Sukhumvit / Phetchaburi high-rise area: dense surroundings, and real stations for the 500 m rule.
- ⚠️ Confirm the exact demo plot on the official map before showing a client. The KNS polygons are simplified (A5).

### Risks with ย.10
- Station proximity unlocks the same gates as road width. That needs platform geometry (A10). If OSM platforms are patchy near the site, it falls back to the station node, marked approximate.
- The polygons are simplified, so pick a demo plot well inside the zone.
- Hotel open space is open to interpretation (10% or 30%; see §4).

---

## Fallback: **ย.9** (Plan cl. 16, L1341)
- Same structure:
  - FAR **7** (cl. 16(1), L1425–1427);
  - OSR **4.5%** of GFA, at least half of it permeable (cl. 16(2), L1428–1432);
  - bonus to 7 × 1.2 = 8.4 (cl. 57), which is < 10, so no conflict with MR 33 cl. 5.
- No condo cap: อาคารอยู่อาศัยรวม isn't in the prohibited-use list (L1343–1424).
- Gates [P]. Each can also be met by being ≤ 500 m from a station:
  - hotel > 80 rooms needs ROW ≥ 12 m (16(8), L1362–1364);
  - retail 5–10k m² needs 12 m (16(9)(ก), L1367–1369), > 10k m² needs 16 m (16(9)(ข), L1371–1373);
  - office > 10k m² needs **16 m** (16(10), L1374–1376). ย.10 needs only 12 m.
- Much larger area: 30 polygons, about 51 km² (KNS extract, as above). That gives more choice of demo site (e.g. a ~301 ha polygon near **MRT Phra Ram 9 / Thailand Cultural Centre**; OSM Overpass, 2026-12-06) [S]. Less dense 3D context than ย.10.
- The thresholds shift [I]:
  - 10,000 m² at a plot of 10,000 / 7 ≈ 1,429 m²;
  - 30,000 m² at ≈ 4,286 m²;
  - OSR overtakes 30% of land above FAR 0.30 / 0.045 ≈ 6.67.

## Considered and not recommended

| Zone | Reason |
|---|---|
| **พ.5** (FAR 10, OSR 3%: cl. 22(1)–(2), L2043, L2046) | The FAR bonus (to 12, cl. 57) contradicts MR 33's FAR ≤ 10 cap (cl. 5, L105): the instruments disagree |
| **ย.8** (FAR 6, OSR 5%: cl. 15(1)–(2), L1326, L1329) | 5% × 6 = 30%, exactly the 30%-of-land rule, so the open-space crossover never shows [I]. Offices face a 4-tier road ladder (15(12), L1266ff) up to 10,000 m², with nothing allowed above that. Fine, but more clutter for the demo |
| **ย.5–ย.7** (FAR 4–5) | Condo > 10,000 m² needs a road ≥ 30 m or a station (L856–860, L1002–1007, L1129–1131). Few roads qualify, and the station path relies on platform data, so the demo leans on the least certain input. Lower FAR also means less dramatic 3D |
| **ย.1–ย.4** | Condos largely prohibited or capped (1,000–10,000 m²); low intensity (see `bangkok-rules.md` §1a) |
| **พ.1–พ.3** | Condo capped at 5,000 m² (L1558, L1663, L1785). I didn't fully read the exception text after the "เว้นแต่" (except) at L1663 and L1785 ⚠️ |
| **ศ.1–ศ.2** | Conservation zones (Rattanakosin and similar). [I] Extra height and appearance controls likely sit outside this plan text, so the risk of hidden rules is high. Not verified |
| **อ., ก.** | Industrial or rural: not a developer's condo or office case |

## Building types for the build (decided: condo, office, hotel)
**Condo, Office, Hotel.** These three change the outcome in distinct ways:
- open space at 30% vs 10% of land (Ord. cl. 52; MR 33 cl. 6);
- different road gates (Plan cl. 17(8), 17(10));
- different routes to the FAR bonus (hotel = public building, Ord. def. 109; Plan cl. 53–54).

Retail can be a podium use within the others rather than a fourth type.

---

## Verification log (2026-12-07)

The ย.10 and ย.9 numbers were re-checked line by line against the Thai text in `sources/`. The building-control numbers they depend on were checked the same way.

| Claim | Result |
|---|---|
| ย.10 FAR 8, OSR 4%, 50% of open space permeable | ✅ L1518–1525 |
| ย.9 FAR 7, OSR 4.5%, 50% permeable | ✅ L1425–1432 |
| ย.10 gates: hotel 80 rooms / 12 m; retail 5k / 12 m, 10k / 16 m; office 10k / 12 m; all "or ≤ 500 m from a station" | ✅ L1462–1476 |
| ย.9 gates: same, except office 10k / **16 m** | ✅ L1362–1376 |
| No condo cap in ย.9 or ย.10 | ✅ not in either prohibited-use list |
| Bonus cap +20% combined (cl. 57); cl. 53 applies to public buildings in ย.8–ย.10; cl. 54 to public buildings near stations | ✅ L3141, L3155, L3192 |
| MR 33: FAR ≤ 10, 10 m / 18 m road at 30,000 m², 6 m setback, 6 m fire road, open space 30% / 10%, high-rise ≥ 23 m, extra-large ≥ 10,000 m² | ✅ L16, L20–22, L78–121 |
| Road building line 3 m / 6 m from centreline, W/10, 2 m | ✅ Ord. L592–603 = MR 55 L488–504 |
| Height plane 2 × distance to the far side of the nearest road | ✅ Ord. L584; MR 55 L521 |
| Waterway setback 3 m / 6 m | ✅ MR 55 L506–509 |
| Hotel is a public building | ✅ Ord. def. 109, L255–258 |
| Threshold arithmetic (1,250 / 3,750 m²; 1,429 / 4,286 m²; crossovers 7.5 and 6.67) | ✅ recomputed |

What changed in this file:
- Every figure now carries a clause and a line number.
- Missing gate conditions added: the MR 33 frontage and road-connection requirement, and "or station" in the ย.9 gates.
- The corner-splay condition (roads 3–8 m wide, corner < 135°) added to demo shape 3.
- The hotel open-space question (def. 112) flagged.
- The bonus point clarified: condos and offices can still reach +20% via cl. 55 and 56.
- The ย.8 office row corrected: the earlier note sounded as if offices > 10,000 m² were simply banned; in fact a 4-tier road ladder applies up to 10,000 m² and nothing is allowed above it.
- Unsourced claims marked [I].

None of these changes the ย.10 decision.
