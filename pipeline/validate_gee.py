"""How well do Google Open Buildings heights match OSM where OSM has a height? (D3; for the write-up)

Samples buildings with an OSM `height` or `building:levels`, takes the Google p90 the same way as
heights_gee.py, and reports error statistics. Writes pipeline/work/gee_validation.json.

Run: EE_PROJECT=... .venv/bin/python -I pipeline/validate_gee.py
"""

import json
import os
import pathlib
import random
import statistics

import ee

ROOT = pathlib.Path(__file__).resolve().parent.parent
WORK = ROOT / "pipeline" / "work"


def main():
    ee.Initialize(project=os.environ["EE_PROJECT"])
    img = ee.ImageCollection("GOOGLE/Research/open-buildings-temporal/v1").filterDate("2023-01-01", "2024-01-01").select("building_height").mosaic()
    fc = json.loads((WORK / "buildings_osm.geojson").read_text())
    known = [f for f in fc["features"] if f["properties"]["h"] is not None]
    random.seed(7)
    sample = random.sample(known, min(1500, len(known)))
    feats = ee.FeatureCollection([ee.Feature(ee.Geometry(f["geometry"]), {"osm": f["properties"]["osm"]}) for f in sample])
    res = img.reduceRegions(collection=feats, reducer=ee.Reducer.percentile([90]).setOutputs(["height"]), scale=4, tileScale=4).getInfo()
    g = {r["properties"]["osm"]: r["properties"].get("height") for r in res["features"]}

    rows = []
    for f in sample:
        p = f["properties"]
        gh = g.get(p["osm"])
        if gh is None:
            continue
        rows.append({"osm_h": p["h"], "src": p["src"], "google": gh})

    def stats(rs, label):
        if not rs:
            return None
        err = [r["google"] - r["osm_h"] for r in rs]
        ae = sorted(abs(e) for e in err)
        return {
            "label": label, "n": len(rs),
            "mean_error_m": round(statistics.mean(err), 2),
            "median_abs_error_m": round(statistics.median(ae), 2),
            "p90_abs_error_m": round(ae[int(0.9 * len(ae)) - 1], 2),
            "within_1_storey_pct": round(100 * sum(1 for e in ae if e <= 3.2) / len(ae), 1),
        }

    out = {
        "all": stats(rows, "all"),
        "osm_le_100": stats([r for r in rows if r["osm_h"] < 100], "OSM height < 100 m"),
        "osm_ge_100": stats([r for r in rows if r["osm_h"] >= 100], "OSM height ≥ 100 m (Google clipped at 100)"),
        "low_rise": stats([r for r in rows if r["osm_h"] < 15], "OSM height < 15 m"),
    }
    (WORK / "gee_validation.json").write_text(json.dumps(out, indent=1))
    print(json.dumps(out, indent=1))


if __name__ == "__main__":
    main()
