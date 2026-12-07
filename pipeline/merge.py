"""Assign one height and source to every building and split them into 500 m chunks (A4, D3, D5).

Height order (A4/D3):
  1. OSM `height`                          -> osm
  2. OSM `building:levels` x 3.2 m         -> osm_levels
  3. OSM building:part heights (max)       -> osm_parts
  4. Google Open Buildings Temporal 2023   -> google, or google_capped when >= 99 m (band clipped at 100 m)
  5. Estimate from footprint size          -> estimated

Inputs:  pipeline/work/buildings_osm.geojson (osm.py), pipeline/work/heights_google.csv (heights_gee.py, optional)
Writes:  public/data/site/buildings/{i}_{j}.geojson, public/data/site/buildings/index.json

Run: .venv/bin/python -I pipeline/merge.py
"""

import csv
import json
import math
import pathlib
from collections import Counter, defaultdict

from shapely.geometry import shape

ROOT = pathlib.Path(__file__).resolve().parent.parent
WORK = ROOT / "pipeline" / "work"
OUT = ROOT / "public" / "data" / "site" / "buildings"
CELL_M = 500
LAT0 = 13.74
M_LAT = 111_320.0
M_LNG = 111_320.0 * math.cos(math.radians(LAT0))
STOREY_M = 3.2
GOOGLE_CAP_M = 99.0
GOOGLE_MIN_M = 2.5  # below this the raster is mostly noise / missed buildings

SOURCE_CODE = {"osm": "o", "osm_levels": "l", "osm_parts": "p", "google": "g", "google_capped": "c", "estimated": "e"}


def estimate(area_m2):
    """Storeys from footprint size: a labelled guess for buildings with no measured height."""
    if area_m2 < 120:
        storeys = 2
    elif area_m2 < 400:
        storeys = 3
    elif area_m2 < 1500:
        storeys = 4
    else:
        storeys = 5
    return storeys * STOREY_M


def main():
    fc = json.loads((WORK / "buildings_osm.geojson").read_text())
    google = {}
    gpath = WORK / "heights_google.csv"
    if gpath.exists():
        with gpath.open() as f:
            for row in csv.DictReader(f):
                if row.get("height") not in (None, "", "None"):
                    google[row["osm"]] = float(row["height"])
    print(f"{len(fc['features']):,} buildings; Google heights available for {len(google):,}")

    lng0, lat0 = 100.50, 13.70  # grid origin, south-west of every ย.10 polygon
    dlng, dlat = CELL_M / M_LNG, CELL_M / M_LAT
    chunks = defaultdict(list)
    sources = Counter()

    for f in fc["features"]:
        p = f["properties"]
        g = shape(f["geometry"])
        area_m2 = g.area * M_LAT * M_LNG
        if area_m2 < 4:
            continue
        h, src = p["h"], p["src"]
        if h is None:
            gh = google.get(p["osm"])
            if gh is not None and gh >= GOOGLE_MIN_M:
                h, src = (100.0, "google_capped") if gh >= GOOGLE_CAP_M else (gh, "google")
            else:
                h, src = estimate(area_m2), "estimated"
        sources[src] += 1
        c = g.representative_point()
        i, j = int((c.x - lng0) // dlng), int((c.y - lat0) // dlat)
        props = {"id": p["osm"], "h": round(h, 1), "s": SOURCE_CODE[src]}
        if p.get("name"):
            props["n"] = p["name"]
        chunks[f"{i}_{j}"].append({"type": "Feature", "properties": props, "geometry": f["geometry"]})

    OUT.mkdir(parents=True, exist_ok=True)
    for old in OUT.glob("*.geojson"):
        old.unlink()
    for key, feats in chunks.items():
        (OUT / f"{key}.geojson").write_text(json.dumps({"type": "FeatureCollection", "features": feats}, ensure_ascii=False, separators=(",", ":")))

    total = sum(sources.values())
    index = {
        "origin": [lng0, lat0],
        "cell": [dlng, dlat],
        "cellMetres": CELL_M,
        "chunks": {k: len(v) for k, v in sorted(chunks.items())},
        "sources": {k: sources[k] for k in SOURCE_CODE},
        "storeyMetres": STOREY_M,
        "googleYear": 2023 if google else None,
    }
    (OUT / "index.json").write_text(json.dumps(index, separators=(",", ":")))
    print(f"{total:,} buildings in {len(chunks)} chunks")
    for k in SOURCE_CODE:
        print(f"  {k:14s} {sources[k]:7,}  {100 * sources[k] / max(1, total):5.1f}%")


if __name__ == "__main__":
    main()
