# Bangkok development rules: research notes

Research session 1, 2026-12-06. Goal: the rules that decide **how big, how tall and where** a building can go on a Bangkok plot, for a condo (อาคารชุด / อาคารอยู่อาศัยรวม), with sources you can check.

**How to read this**
- **[P]** means primary: I read the legal text myself, and a clause number is given. Line numbers (`Lnnn`) point into the extracted `.txt` copies in `research/sources/`, so you can jump to the Thai text quickly. A bare `Lnnn` means the plan .txt; for the ordinance, MR 33 or MR 55 the row names the file. Only the Royal Gazette copy is committed. To get the ASA copies (MR 33, MR 55, ordinance), run `python3 -I research/fetch_sources.py`; see `sources/MANIFEST.md`.
- **[S]** means secondary (a blog, a paper or another repo). Treat it as a lead, not a fact.
- **[I]** means my inference. It needs a decision or a verification.
- Status labels: ✅ read in source · ⚠️ needs verification · ❓ open question.

---

## 0. Which laws apply (the stack)

| Layer | Instrument | What it controls | Copy used |
|---|---|---|---|
| City plan (zoning) | **กฎกระทรวงให้ใช้บังคับผังเมืองรวมกรุงเทพมหานคร พ.ศ. 2556**: the Bangkok Comprehensive Plan Ministerial Regulation 2013, Royal Gazette vol. 130, part 41 ก, 16 May 2013 | Permitted uses per zone, **FAR**, **OSR** (open space ratio), permeable area, FAR bonuses, size limits that depend on road width or station distance | [P] Gazette scan: `sources/bkk-comprehensive-plan-2556_royal-gazette.pdf`, from https://download.asa.or.th/03media/04law/cpa/mr56-bma.pdf |
| Building control (Bangkok) | **ข้อบัญญัติกรุงเทพมหานคร เรื่อง ควบคุมอาคาร พ.ศ. 2544**: the Bangkok Building Control Ordinance 2001 | Road setbacks, height-vs-road plane, open space as % of land, side and opening setbacks, front open space | [P] ASA copy: `sources/bkk-building-control-ordinance-2544_asa.pdf`, from https://download.asa.or.th/03media/04law/cba/bb/bb44-03.pdf |
| Building control (national) | **กฎกระทรวง ฉบับที่ 55 (พ.ศ. 2543)**: Ministerial Regulation 55 (2000), consolidated to amendment 68 (2020) | Same topics as the ordinance, nationwide | [P] ASA consolidated: `sources/mr55-2543_asa-consolidated.pdf`, from https://download.asa.or.th/03media/04law/cba/mr/mr43-55-upd68.pdf |
| High-rise / extra-large | **กฎกระทรวง ฉบับที่ 33 (พ.ศ. 2535)**: Ministerial Regulation 33 (1992), consolidated | Applies at ≥ 23 m high or ≥ 10,000 m²: plot access, 6 m setback, FAR ≤ 10, 30% open space, fire road | [P] ASA consolidated: `sources/mr33-2535_asa-consolidated.pdf`, from https://download.asa.or.th/03media/04law/cba/mr/mr35-33-upd69.pdf |

⚠️ **About the copies.** The building-control texts are consolidations hosted by ASA (สมาคมสถาปนิกสยาม, the Association of Siamese Architects), not Royal Gazette originals. They carry footnotes naming each amending regulation, which is a good sign, but spot-check them against the Gazette (https://ratchakitcha.soc.go.th). The BMA's own copy (webportal.bangkok.go.th …/Legis_Building_2544.pdf) returned a Cloudflare block page to my script, so open it in a browser.

❓ **Ordinance vs Ministerial Regulation.** Bangkok's ordinance and MR 55 overlap and sometimes differ (open space is one example, in §3). The ordinance was issued under ss. 9–10 of the Building Control Act 2522. I have **not** verified the precedence rule. **Working call [I]:** check both and apply the stricter. Verify this.

⚠️ **Is the 2013 plan still in force?** Clause 1 [P, L27] says it is valid for **5 years**. Secondary sources say it is still the plan in use, that a 4th revision is in drafting, and that adoption has slipped to about 2027 ([S] Wikipedia https://en.wikipedia.org/wiki/Bangkok_Comprehensive_Plan; [S] thebangkokinsight https://www.thebangkokinsight.com/45400/). I have not found the instrument that extended it. **Working call:** use 2013 and say so in the UI.

---

## 1. Zoning table (Comprehensive Plan 2013), all zones [P] ✅

Source: the clauses below, sub-clauses (1) and (2) of each zone's "การใช้ประโยชน์ที่ดินประเภทนี้ให้เป็นไปดังต่อไปนี้".
- **FAR** = total floor area of all floors of all buildings ÷ the land area the buildings sit on. Definition at L48.
- **OSR** = open, uncovered land ÷ **total floor area** (not ÷ land). Definition at L50.
- **Every zone** also requires **≥ 50% of the OSR open space to be permeable, planted ground** (checked by grep in every zone clause; e.g. L1432 for ย.9).

| Zone | Clause | Description (short) | FAR max | OSR min (% of GFA) |
|---|---|---|---|---|
| ย.1 | 8 | low-density residential | 1 | 40 |
| ย.2 | 9 | low-density residential | 1.5 | 20 |
| ย.3 | 10 | low-density residential | 2.5 | 12.5 |
| ย.4 | 11 | low-density residential | 3 | 10 |
| ย.5 | 12 | medium-density residential | 4 | 7.5 |
| ย.6 | 13 | medium-density residential | 4.5 | 6.5 |
| ย.7 | 14 | medium-density residential | 5 | 6 |
| ย.8 | 15 | high-density residential | 6 | 5 |
| ย.9 | 16 | high-density, inner city, within transit service area | 7 | 4.5 |
| ย.10 | 17 | high-density, inner city next to the CBD and transit | 8 | 4 |
| พ.1 | 18 | commercial | 5 | 6 |
| พ.2 | 19 | commercial | 6 | 5 |
| พ.3 | 20 | commercial | 7 | 4.5 |
| พ.4 | 21 | commercial | 8 | 4 |
| พ.5 | 22 | commercial (CBD) | 10 | 3 |
| อ.1 | 23 | industrial | 2 | 15 |
| อ.2 | 24 | industrial | 1.5 | 20 |
| อ.3 | 25 | warehouse | 1 | 40 |
| ก.1 | 26 | rural/agri conservation | 0.5 | 100 |
| ก.2 | 27 | rural/agri conservation | 1 | 40 |
| ก.3 | 28 | rural/agri conservation | 0.5 | 100 |
| ก.4 | 29 | rural & agricultural | 1 | 40 |
| ก.5 | 30 | rural & agricultural | 1 | 40 |
| ศ.1 | 31 | Thai art & culture conservation | 3 | 10 |
| ศ.2 | 32 | Thai art & culture conservation | 4 | 7.5 |

Other conditions in the zone text:
- The zone OSR must also be at least the building-control minimum open space. Example: ย.9 (2), L1428–1430.
- When a used plot is subdivided, the FAR and OSR are computed over all the resulting pieces together. This matters for "draw a sub-plot" edge cases.

### 1a. Can you build a condo here, and how big? (zone use limits for อาคารอยู่อาศัยรวม) [P] ✅

| Zone | Rule on multi-unit residential (condo) | Clause / line |
|---|---|---|
| ย.1 | Prohibited, apart from listed semi-detached and row-house exceptions | 8(12), L304 |
| ย.2 | Prohibited **except** GFA ≤ 1,000 m² **and** on a public road with right-of-way ≥ 16 m | 9(12)(ค), L411–420 |
| ย.3 | > 1,000 m² prohibited, except 1,000–10,000 m² on a road ≥ **30 m** or within **500 m of a rail transit station** | 10(11), L560 |
| ย.4 | > 2,000 m² prohibited, except 2,000–10,000 m² on a road ≥ **10 m** or within 500 m of a station (plus BMA / National Housing Authority projects) | 11(11), L707 |
| ย.5, ย.6, ย.7 | > 10,000 m² prohibited, except on a road ≥ **30 m** or within 500 m of a station | 12(11) L856, 13(11) L1002, 14(11) L1129 |
| ย.8, ย.9, ย.10 | **No condo size limit in the zone text** (ย.9's prohibited-use list at L1341–1424 has none) | 15–17 |
| พ.1, พ.2, พ.3 | > 5,000 m² prohibited (no exception printed in the lines I read; ⚠️ read the full sub-clause) | 18(9) L1558, 19(9) L1663, 20(9) L1785 |
| อ.1, อ.2 / อ.3 | > 2,000 m² / > 1,000 m² prohibited (exceptions not read ⚠️) | L2080, L2159, L2232 |

**"On a public road with ROW ≥ X m" has a precise meaning: clause 36 [P, L2933–2967].** Every exception that depends on road width also requires:
- a plot side of **≥ 12 m** fronting that road for the 10 m and 12 m road classes, **≥ 16 m** for the 16 m class, and **≥ 30 m** for the 30 m class;
- the road continuously reaches another public road, of ≥ 8 m for the 10 and 12 m classes, ≥ 12 m for the 16 m class, and ≥ 16 m for the 30 m class;
- the plot is **within 200 m** of the road edge (10 and 12 m classes), **300 m** (16 m class) or **500 m** (30 m class).

Also in that clause, the planned widening lines of ก and ข roads count as the ROW line for building-control setbacks.

**Station distance is measured from the station platform boundary**: clause 37, L2968 [P].

**"Road width" means right-of-way width (เขตทาง), not the carriageway.** That is the wording throughout the plan. The building-control texts say only "width". [assumptions.md](assumptions.md) A6 cites both wordings and the ordinance's definition of เขตทาง.

### 1b. FAR bonus (clauses 51–57) [P] ✅, L3121–3193
- **Cap: all bonuses together are ≤ +20% FAR** (cl. 57).
- **cl. 52:** affordable housing, or housing for existing residents, in a **residential** project. Up to +20%; the added GFA is ≤ 4× the affordable area.
- **cl. 53:** public open space or a park. Applies **only to อาคารสาธารณะ (public buildings) in ย.8–ย.10 and พ.2–พ.5**. Up to +20%; added GFA ≤ 5× the park area.
- **cl. 54:** public parking within 500 m of a station. Also **public buildings only**. ≤ 30 m² extra per extra space, and that parking is exempt from FAR and OSR.
- **cl. 55:** on-site rainwater retention (any building). +5% per 1 m³ per 50 m² of land, scaled up to +20%.
- **cl. 56:** green-building certification (TREES or another approved scheme), levels 1–4 give +5, +10, +15 or +20%.
- ⚠️ **A condo is not a "public building".** In Bangkok ordinance definition (109), L255, public buildings are assembly-type: theatres, hotels, hospitals, malls and so on. [I] So **cl. 53 and 54 don't apply to a condo**, and the realistic condo bonuses are 52, 55 and 56. At least one public candidate repo claims "Cl. 53–55" for a ย.9 condo, which looks wrong to me.
- [I] Clause 54 exempts *bonus* parking from FAR. That implies ordinary parking **does** count toward FAR. ⚠️ Not stated outright anywhere I read. Matters for podium designs.

---

## 2. Thresholds that switch extra rules on [P] ✅

| Term | Threshold | Source |
|---|---|---|
| อาคารสูง (high-rise) | height **≥ 23 m**, measured from ground to the roof deck (or to the top of the top-floor wall for pitched roofs) | MR 33 cl. 1; ordinance (110) |
| อาคารขนาดใหญ่พิเศษ (extra-large) | **≥ 10,000 m²** total, or on any single floor | MR 33 cl. 1; ordinance (102) |
| อาคารขนาดใหญ่ (large) | **> 2,000 m²**, or **≥ 15 m** high and > 1,000 m² | ordinance (101), L226 |
| อาคารอยู่อาศัยรวม (multi-unit residential) | Multi-family with separate units; includes dormitories | ordinance (113), L269 |

Building height for the road-plane rule (ordinance (7), L41) is measured **from road level to the highest part**. The high-rise definition is measured from ground to the roof deck. Two different datums ⚠️.

---

## 3. Geometry rules: what shapes the envelope

### 3.1 Setback from the road (building line) [P] ✅
**Bangkok ordinance cl. 50 (L592–603)**, which matches **MR 55 cl. 41**.

It applies to buildings over 2 storeys or 8 m, large buildings, shophouses and similar. It exempts residential buildings of ≤ 3 storeys or ≤ 10 m that are also ≤ 1,000 m². A condo is always in scope.

| ROW width W | Building line |
|---|---|
| W < 6 m (applies to all buildings) | ≥ 3 m from the road **centreline** |
| W < 10 m | ≥ **6 m from the road centreline**. [I] From the plot edge that is 6 − W/2, assuming the plot edge is the ROW edge |
| 10 ≤ W ≤ 20 m | ≥ **W/10** from the ROW edge |
| W > 20 m | ≥ **2 m** from the ROW edge |

**Canals (MR 55 cl. 42):** ≥ 3 m from the edge of a public waterway < 10 m wide, ≥ 6 m if ≥ 10 m wide, and 12 m for lakes or the sea. Relevant because many Bangkok plots back onto a khlong (canal).

### 3.2 Height vs road ("2× distance" plane) [P] ✅
**Ordinance cl. 49 (L584)** and **MR 55 cl. 44**: at any point, building height ≤ **2 × the horizontal distance from that point, measured perpendicular to the far side of the nearest public road**.
- This produces a sloped plane. At the building line it is H ≤ 2 × (W + setback); it then rises by 2 m per metre moving back from the road.
- **Exception (ordinance only):** within 100 m of a road ≥ **80 m** wide, with a ≥ 12 m access, the widest road sets the height.
- **MR 55 cl. 45:** a building between two roads of different widths, ≤ 60 m apart, with frontage on the wider road ≤ 60 m, uses the wider road.
- **MR 55 cl. 46:** on a corner of two unequal roads, use the wider road, and the length along the narrower road is ≤ 60 m.
- MR 55 cl. 44, para 3 (added by MR 68, 2020): rooftop structures don't count toward height.
- ❓ There is **no absolute height cap** in the zone text I read. Special height-control areas exist, such as Rattanakosin and around airports, but are out of scope unless the chosen site is near one. ⚠️

### 3.3 Side and rear setbacks
**Low-rise (< 23 m)**
- **Openings** (windows, doors, vents, balcony edges) need ≥ **2 m** from a private boundary up to 2 storeys or 9 m, and ≥ **3 m** above that. Ordinance cl. 54, L640 [P] ✅. MR 55 cl. 50 is equivalent and adds that a solid wall can sit at ≥ 0.5 m, or on the boundary if ≤ 15 m tall with the neighbour's written consent.
- **Clear space around the building:** ≥ **1 m** if ≤ 15 m tall, ≥ **2 m** if > 15 m. Ordinance cl. 55, L643 [P] ✅.

**High-rise or extra-large (MR 33)**
- **Every outer edge, including basements, sits ≥ 6 m from neighbours' land and from public roads.** MR 33 cl. 4 [P] ✅.
- [I] For a condo of ≥ 10,000 m² or ≥ 23 m, this 6 m rule usually beats the road building line on roads of 20–60 m (W/10 or 2 m). It is the dominant setback.

**Not a building rule:** MR 55 cl. 51, the "1/8 of height, min 3 m, max 6 m" setback added in 2020. It applies to **tanks, antenna towers and other structures that count as buildings** of ≥ 10 m, not to habitable buildings [P, MR 55 txt L635ff]. Some secondary sources describe an "L/8 building setback". The L/6 and L/8 figures that do apply to buildings are the front open space rule in §3.5.

### 3.4 Open space (two different rules; satisfy both)
- **Zone OSR** (§1): open land ≥ OSR% × **GFA**. Half of it must be permeable and planted.
- **Building control:** a residential building needs open space ≥ **30% of the land area**. Ordinance cl. 52(1), L607 [P] ✅, and MR 33 cl. 6(1) for high-rise or extra-large [P] ✅.
- MR 55 cl. 33(1) says **30% of the largest floor plate** instead [P] ✅. [I] For a tower, the land-based rule is the stricter one.
- **What counts as open space (MR 33 definition):** areas with no roof or structure over them. It may include pools, ponds, parking and waste points outside the building, and structures ≤ 1.20 m above ground that have nothing over them [P] ✅. That means an open-air podium ≤ 1.2 m counts; a roofed podium does not.
- So **max footprint = land − max(30% × land, OSR × GFA)**. The second term grows with GFA, which is the interesting coupling: more floor area means less allowed footprint.

### 3.5 Front open space and fire access
**Ordinance cl. 52(6) [P] ✅, L620–630**
- Applies to buildings > 2 storeys or 8 m (except residential ≤ 3 storeys) that are **not on a public road**. They need front open space ≥ 6 m, or ≥ **12 m if > 3 storeys**.
- That space must be continuous along ≥ **1/6 of the building's outer perimeter** and connect to a ≥ 6 m internal road. A drive-under passage needs ≥ 5 m clearance.

**Ordinance cl. 53 [P] ✅, L635:** the building is exempt from 52(6) if it sits on a public road with the road-facing side **longer than 1/8 of its perimeter**, and that side is **≤ 20 m from the road**. ⇒ These are the "L/6 and L/8" rules ([S] Real Plus, https://realplusgroup.com/สรุปประเด็นเรื่อง-ระยะร/).

**MR 33**
- cl. 3: a high-rise or extra-large building needs a **≥ 6 m clear fire-truck road around the building** [P] ✅.
- cl. 2: the plot needs **≥ 12 m of frontage on a public road with ROW ≥ 10 m**, rising to **≥ 18 m ROW if GFA > 30,000 m²**. The road must connect to another road of the same class, and the 12 m-wide access must run clear to the building [P] ✅.
- [I] This is a hard gate. On a road with ROW < 10 m, **no high-rise and nothing ≥ 10,000 m²**. The design is then capped below 23 m and under 10,000 m², whatever the FAR allows.

### 3.6 FAR ceiling outside zoning
MR 33 cl. 5: FAR ≤ 10 for high-rise or extra-large [P] ✅. This only binds in พ.5, or with a bonus in ย.10 and พ.4.

---

## 4. Other checklist items (not geometry)

- **EIA:** condos with **≥ 80 units or ≥ 4,000 m²** need an EIA ([S] ONEP, https://www.onep.go.th/eia/). ⚠️ Read the actual ministry notification. Show it as a flag, not as pass/fail.
- **Parking:** condo units ≥ 60 m² need 1 space per unit ([S] lecture slide on Ministerial Regulation 7 (2517), as amended). Stall size is 2.40 × 5.00 m per MR 41 (2537) ([S] Chula thesis). ⚠️ I haven't found the Bangkok ratio for units < 60 m², or a "120 m²" rule. Read MR 7 / MR 41 directly.
- **Separation between buildings on one plot:** MR 55 cl. 48 sets 4–6 m between walls with openings for buildings < 23 m [P] ✅. Relevant if a design uses two towers.

---

## 5. Site data (for the "real site" requirement)

| Need | Source | Status |
|---|---|---|
| Zone polygons | Official: BMA City Planning GIS portal, https://cityplangis.bangkok.go.th/cpdPortal/index.php/map-download/ (lists 2556 plan maps, data updated 16 Aug 2018). [S] A third-party repo reports the BMA ArcGIS 10.0 service can be paged by object ID into GeoJSON (~498 zones). KNS.MAP, https://github.com/Kanesuan/KNS.MAP, has a non-commercial digitisation | ⚠️ Not yet opened; check the format and licence |
| Building footprints | OSM via Overpass / Overture | ✅ **Measured:** 6,409 OSM buildings in a Thonglor box (13.715–13.740 N, 100.575–100.595 E), today |
| Building heights | OSM `height` / `building:levels` | ✅ **Measured: only 170 of 6,409 (3%) have either tag.** We need a fallback: Google Open Buildings 2.5D Temporal (Thailand coverage ⚠️ unconfirmed, https://sites.research.google/gr/open-buildings/temporal), Overture, or a labelled heuristic |
| Roads and ROW widths | OSM `highway`, sometimes `width` | ❓ ROW width is rarely tagged. Probably a user input with an OSM-based default |
| Transit stations (500 m rule) | OSM `railway=station` (BTS/MRT) | ⚠️ The plan measures from the **platform** edge, not the station point |

---

## 6. Worked example (sanity check for the engine) [I]: my arithmetic

40 × 40 m plot (1,600 m²) in **ย.9**, one road with **12 m ROW**, condo.
- FAR 7 → **GFA ≤ 11,200 m²**. That is ≥ 10,000, so the building is extra-large and **MR 33 applies** whatever its height.
- Gate: a 12 m ROW is ≥ 10 m and the frontage of 40 m is ≥ 12 m, so it passes if the road connects to another road of ≥ 10 m.
- Open space ≥ max(30% × 1,600 = 480; 4.5% × 11,200 = **504**) = 504 m², with ≥ 252 m² permeable. → footprint ≤ 1,096 m².
- Setbacks: 6 m on all sides (MR 33), which beats the road line of 12/10 = 1.2 m. → buildable box 28 × 28 = **784 m²** per floor.
- Height plane: the front face is 12 + 6 = 18 m from the far road edge → H ≤ **36 m** there. The rear face is 12 + 34 = 46 m away → H ≤ 92 m.
- 11,200 / 784 ≈ 14.3 floors ≈ 46 m at 3.2 m per floor. That is **too tall at the front**, so the mass must step back or the tower must sit toward the rear. A good case to show how each rule changes the envelope.

---

## 7. Choosing the zone: trade-offs (your call)

- **ย.9 or ย.10 (FAR 7 / 8):** the classic Bangkok condo zones. There are no condo size gates, so the interesting behaviour comes from building control (the height plane, MR 33, OSR vs GFA). Simple, and highly relevant to a condo developer.
- **ย.5–ย.7 (FAR 4–5):** the size gate (> 10,000 m² needs a road ≥ 30 m or a station within 500 m) makes the **road input visibly change** what's allowed. That is a good fit for the brief's "live" requirement, but it needs station data.
- **พ. zones:** mixed use, with a condo cap of 5,000 m² in พ.1–พ.3. That cap is awkward for a condo demo.

---

## 8. Corrections log (claims checked against the text)

| Claim | From | What the text says |
|---|---|---|
| "MR 55 cl. 51 sets back buildings 1/8 of height" | my own first read of the clause list | Applies to tanks, towers and other structures ≥ 10 m, not habitable buildings (MR 55 txt L635ff) |
| "FAR bonus Cl. 53–55 applies to a ย.9 condo" | a public GitHub repo | Cl. 53 and 54 apply only to public buildings; a condo isn't one (ordinance def. 109) |
| ASA described as "Association of Structural Engineers" | a search-tool summary | ASA = สมาคมสถาปนิกสยามฯ (architects) |
| "≥ 18 m road and 6 m surround" for high-rises | unconfirmed by search | Both confirmed in MR 33 cl. 2–4: 18 m ROW only when > 30,000 m²; 6 m both as a setback (cl. 4) and as a fire road (cl. 3) |
| "Open space 30%" | blogs | Two different bases: % of **land** (ordinance 52, MR 33 cl. 6) vs % of the **largest floor** (MR 55 cl. 33) |

---

## 9. Open questions: status (updated 2026-12-06)
1. ✅ **Plan in force:** use the 2013 plan. See [assumptions.md](assumptions.md) A1. The extension instrument is still not located.
2. ✅ **Ordinance vs MR 55:** apply the stricter rule, rule by rule. See [ordinance-vs-mr55.md](ordinance-vs-mr55.md) and A2.
3. ✅ **Parking and basements:** counted in GFA/FAR (A3).
4. ✅ **Zone polygons:** use the KNS.MAP extract of the BMA `DOL/LupDolWms` service, with three mitigations: a demo plot well inside the zone, flagging plots near a zone boundary, and re-fetching from BMA via GitHub Actions (A5). All four BMA sites also time out from the candidate's browser.
5. ✅ **Building heights:** OSM, then Google Open Buildings 2.5D Temporal (A4). Thailand coverage still to confirm.
6. ✅ **Zone choice:** **ย.10** (decided 2026-12-06), with ย.9 as fallback. See [zone-recommendation.md](zone-recommendation.md).

## Other sources seen (not relied on)
- CBRE Thailand, zoning guide: https://property.cbre.co.th/guides/zoning-laws-in-thailand [S]
- Wikipedia, Bangkok Comprehensive Plan: https://en.wikipedia.org/wiki/Bangkok_Comprehensive_Plan [S]
- English translation of MR 55 (Scribd): https://www.scribd.com/document/733373713/MR-No-55-BE-2543-ENG [S]
- Thai thesis on FAR bonus (TU 2015): http://ethesisarchive.library.tu.ac.th/thesis/2015/TU_2015_5716033021_3151_3117.pdf [S]
- MDPI 2025, Bangkok building heights with Overture/OSM: https://www.mdpi.com/2072-4292/17/7/1204 [S]
- Note: several public GitHub repos from other candidates on this same brief came up in searches. They were not used as sources.
