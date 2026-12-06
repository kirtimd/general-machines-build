# Bangkok ordinance 2544 vs MR 55: the stricter rule applied (Assumption A2)

Sources (all [P], read in full for these clauses):
- **ORD**: Bangkok Building Control Ordinance 2544. `sources/bkk-building-control-ordinance-2544_asa.txt` (ASA copy: https://download.asa.or.th/03media/04law/cba/bb/bb44-03.pdf)
- **MR55**: Ministerial Regulation 55 (2543), consolidated to MR 68 (2563). `sources/mr55-2543_asa-consolidated.txt` (https://download.asa.or.th/03media/04law/cba/mr/mr43-55-upd68.pdf)
- **MR33**: Ministerial Regulation 33 (2535), consolidated. `sources/mr33-2535_asa-consolidated.txt` (https://download.asa.or.th/03media/04law/cba/mr/mr35-33-upd69.pdf). National rule for high-rise (≥ 23 m) and extra-large (≥ 10,000 m²) buildings. The ordinance has no competing version, so it applies on top.

Line numbers refer to the `.txt` files.

| # | Topic | ORD | MR55 | **Applied (stricter)** |
|---|---|---|---|---|
| 1 | **Road building line**: who it applies to | cl. 50 (L592): buildings > 2 storeys or > 8 m, large buildings, shophouses, commercial, factories, public buildings, warehouses, signs. **Exempts** residential ≤ 3 storeys or ≤ 10 m that is ≤ 1,000 m² | cl. 41 (L488): > 2 storeys or > 8 m, shophouses, commercial, factories, public buildings, signs, warehouses. **No residential exemption** | **MR55's trigger.** Every building > 2 storeys or > 8 m. All our building types trigger it anyway |
| 1b | Road building line: distances | ROW < 6 m: 3 m from centreline. < 10 m: 6 m from centreline. 10–20 m: W/10 from ROW edge. > 20 m: 2 m | Same numbers | Same in both |
| 2 | **Height vs road** | cl. 49 (L584): H ≤ 2 × distance to the far side of the nearest road. **Relaxation:** within 100 m of a road ≥ 80 m wide with ≥ 12 m access, use the widest road | cl. 44 (L521): same base rule. **Relaxations:** cl. 45 (L536), two parallel roads ≤ 60 m apart → the wider road; cl. 46 (L540), corner of two roads → the wider road, length along the narrower ≤ 60 m | **Base rule only, nearest road, no relaxations** (A8) |
| 3 | **Open space** (ที่ว่าง) | cl. 52(1)–(2) (L607): residential ≥ **30% of land**; non-residential ≥ 10% of land (30% if any residential use) | cl. 33 (L398): residential ≥ **30% of the largest floor**; non-residential 10% of the largest floor | **Both computed, larger one applied.** The land-based figure wins whenever the floor plate is smaller than the plot, which is always true for a tower. MR33 cl. 6 (L113) repeats the land-based rule for high-rise and extra-large buildings |
| 4 | **Openings** (windows, doors, vents, balcony edges) to a private boundary | cl. 54 (L640): ≤ 2 storeys **or** ≤ 9 m → 2 m; ≥ 3 storeys **or** > 9 m → 3 m | cl. 50 (L619): ≤ 9 m → 2 m; 9 to < 23 m → 3 m | **ORD.** Its storey trigger reaches 3 m earlier, e.g. a 3-storey, 8.5 m building |
| 5 | **Solid walls / clear space around the building** | cl. 55 (L643): clear space all round ≥ **1 m** (≤ 15 m tall) or ≥ **2 m** (> 15 m). Can't be shared except with a high-rise or extra-large building | cl. 50 para 2: a solid wall may sit ≥ 0.5 m from the boundary, or on it if ≤ 15 m tall with the neighbour's written consent | **ORD cl. 55.** Minimum 1 m / 2 m on every side, with no zero-lot-line option |
| 6 | **Front open space** for buildings not fronting a public road | cl. 52(6) (L620): > 3 storeys → 12 m front open space, continuous along ≥ 1/6 of the perimeter, linked to a ≥ 6 m internal road. cl. 53 (L635) exempts buildings whose road-facing side is > 1/8 of the perimeter and ≤ 20 m from the road | cl. 34 covers shophouses only | **ORD** (only source) |
| 7 | **Corner splay** | cl. 51 (L604): corner on roads **3–8 m** wide, angle < 135° → 4 m splay; no fence **or building part** in it | cl. 5 (L168): corner on roads **≥ 3 m** (no upper limit), angle < 135° → 4 m splay of the fence or wall | **Union.** A 4 m splay at every corner on roads ≥ 3 m with angle < 135°, kept free of fences and buildings |
| 8 | **Waterway setback** | none found | cl. 42 (L506): waterway < 10 m wide → 3 m; ≥ 10 m → 6 m; lakes or sea → 12 m | **MR55** (only source) |
| 9 | **Separation between buildings on one plot** | none found | cl. 48 (L549): 4–6 m between walls with openings, by height band (< 23 m) | **MR55** (only source); only matters for multi-building designs |
| 10 | **High-rise / extra-large** | repeats the definitions only: (102) L231, (110) L262 | n/a | **MR33:** cl. 2 (L78) plot frontage ≥ 12 m on a ROW ≥ 10 m (≥ 18 m if > 30,000 m²); cl. 3 (L90) 6 m fire road around the building; cl. 4 (L100) every edge, incl. basement, ≥ 6 m from boundaries and roads; cl. 5 (L105) FAR ≤ 10; cl. 6 (L113) open space 30% / 10% of land |

**How the engine combines these, per plot edge:**
- **Road edge:** setback = max(road building line, MR33 6 m if high-rise or extra-large, ORD 55 clear space).
- **Private boundary:** setback = max(ORD 54 openings distance, ORD 55 clear space, MR33 6 m if applicable).
- **Waterway edge:** max(MR55 42, the above).

The setbacks step up with height, at 9 m, 15 m and 23 m. So the envelope is a stack of offset polygons, cut by the road height plane.
