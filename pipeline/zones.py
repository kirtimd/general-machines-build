"""Zone polygons for the plot -> zone lookup (assumption A5, decision D5).

Source: KNS.MAP extract of the BMA ArcGIS service DOL/LupDolWms, layer "ผังเมืองรวม 2556".
Pinned to a commit so the output is reproducible.

Writes:
  public/data/zones.geojson  all 498 zones, coordinates rounded to 6 dp (~0.1 m)
  public/data/y10.geojson    the 13 ย.10 polygons only (used to bound the site-data bundle)

Run: python3 -I pipeline/zones.py
"""

import hashlib
import json
import pathlib
import urllib.request

COMMIT = "1b421be8c018198128499254b8f91d7ce532a8ea"  # KNS.MAP main after PR #6, checked 2026-12-07
URL = f"https://raw.githubusercontent.com/Kanesuan/KNS.MAP/{COMMIT}/public/data/bkk-zoning-current.geojson"
OUT = pathlib.Path(__file__).resolve().parent.parent / "public" / "data"
TARGET_ZONE = "ย.10"


def round_coords(c):
    if isinstance(c[0], (int, float)):
        return [round(c[0], 6), round(c[1], 6)]
    return [round_coords(x) for x in c]


def main():
    raw = urllib.request.urlopen(URL, timeout=60).read()
    print(f"fetched {len(raw):,} bytes, sha256 {hashlib.sha256(raw).hexdigest()}")
    src = json.loads(raw)

    features = []
    for i, f in enumerate(src["features"]):
        g = f["geometry"]
        if g["type"] not in ("Polygon", "MultiPolygon"):
            continue
        features.append({
            "type": "Feature",
            "id": i,
            "properties": {"zone": f["properties"]["zone"], "category": f["properties"].get("category")},
            "geometry": {"type": g["type"], "coordinates": round_coords(g["coordinates"])},
        })

    meta = {
        "source": "KNS.MAP extract of BMA DOL/LupDolWms (Bangkok Comprehensive Plan 2556)",
        "url": URL,
        "note": "Simplified boundaries; approximate (assumption A5).",
    }
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "zones.geojson").write_text(json.dumps({"type": "FeatureCollection", "metadata": meta, "features": features}, ensure_ascii=False, separators=(",", ":")))
    y10 = [f for f in features if f["properties"]["zone"] == TARGET_ZONE]
    (OUT / "y10.geojson").write_text(json.dumps({"type": "FeatureCollection", "metadata": meta, "features": y10}, ensure_ascii=False, separators=(",", ":")))
    print(f"zones: {len(features)} features; {TARGET_ZONE}: {len(y10)} features")


if __name__ == "__main__":
    main()
