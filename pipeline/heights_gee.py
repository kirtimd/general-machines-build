"""Google Open Buildings 2.5D Temporal heights for OSM buildings that have no OSM height (A4, D3).

Dataset: GOOGLE/Research/open-buildings-temporal/v1, band building_height (m above ground, clipped to 0-100 m),
year 2023 (the latest), ~4 m effective resolution. Licence: CC BY 4.0.

Step 1 checks that the dataset covers Bangkok, and exits if not (fallback: estimated heights, D3).
Step 2 takes the 90th-percentile height inside each OSM footprint (the roof, not the edges), in batches.

Needs:  .venv/bin/earthengine authenticate   and   EE_PROJECT=<cloud project registered for Earth Engine>
Writes: pipeline/work/heights_google.csv  (osm, height)

Run: EE_PROJECT=my-project .venv/bin/python -I pipeline/heights_gee.py
"""

import csv
import json
import os
import pathlib
import sys
import time

import ee

ROOT = pathlib.Path(__file__).resolve().parent.parent
WORK = ROOT / "pipeline" / "work"
DATASET = "GOOGLE/Research/open-buildings-temporal/v1"
YEAR = 2023
BATCH = 2000
BANGKOK = [100.50, 13.70, 100.60, 13.80]  # covers every ย.10 polygon


def height_image():
    col = ee.ImageCollection(DATASET).filterDate(f"{YEAR}-01-01", f"{YEAR + 1}-01-01")
    return col, col.select("building_height").mosaic()


def check_coverage(col, img):
    region = ee.Geometry.Rectangle(BANGKOK)
    n = col.filterBounds(region).size().getInfo()
    print(f"{DATASET} {YEAR}: {n} image tiles over Bangkok")
    if n == 0:
        sys.exit("No coverage over Bangkok: fall back to estimated heights (D3). Run merge.py without this step.")
    # Sanity: Asok has many tall buildings, so the max over a small box should be well above zero.
    asok = ee.Geometry.Rectangle([100.555, 13.735, 100.575, 13.750])
    stats = img.reduceRegion(ee.Reducer.max().combine(ee.Reducer.mean(), sharedInputs=True), asok, scale=4, maxPixels=1e8).getInfo()
    print(f"Asok check: {stats}")


def main():
    project = os.environ.get("EE_PROJECT")
    if not project:
        sys.exit("Set EE_PROJECT to the Google Cloud project registered for Earth Engine.")
    ee.Initialize(project=project)
    col, img = height_image()
    check_coverage(col, img)

    fc = json.loads((WORK / "buildings_osm.geojson").read_text())
    todo = [f for f in fc["features"] if f["properties"]["h"] is None]
    print(f"{len(todo):,} buildings without an OSM height")

    out = WORK / "heights_google.csv"
    done = {}
    if out.exists():  # resume
        with out.open() as f:
            done = {r["osm"]: r["height"] for r in csv.DictReader(f)}
    todo = [f for f in todo if f["properties"]["osm"] not in done]

    reducer = ee.Reducer.percentile([90]).setOutputs(["height"])
    with out.open("a", newline="") as f:
        w = csv.writer(f)
        if not done:
            w.writerow(["osm", "height"])
        for start in range(0, len(todo), BATCH):
            batch = todo[start:start + BATCH]
            feats = ee.FeatureCollection([ee.Feature(ee.Geometry(b["geometry"]), {"osm": b["properties"]["osm"]}) for b in batch])
            for attempt in range(3):
                try:
                    res = img.reduceRegions(collection=feats, reducer=reducer, scale=4, tileScale=4).getInfo()
                    break
                except Exception as ex:  # noqa: BLE001 - EE transient errors
                    print(f"  batch {start}: {ex}; retry")
                    time.sleep(10 * (attempt + 1))
            else:
                raise RuntimeError(f"batch {start} failed")
            for r in res["features"]:
                h = r["properties"].get("height")
                w.writerow([r["properties"]["osm"], "" if h is None else round(h, 2)])
            f.flush()
            print(f"  {min(start + BATCH, len(todo)):,}/{len(todo):,}")


if __name__ == "__main__":
    main()
