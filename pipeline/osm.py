"""Site context from OpenStreetMap for every ย.10 polygon plus a 300 m buffer (decisions D5, D9).

Reads the Geofabrik Thailand extract (one download, filtered locally) instead of querying Overpass:
on 2026-12-07 all three public Overpass instances returned 502/504 or HTML error pages for Bangkok
tiles of every size for ~30 min (D9).

Input:  pipeline/work/geofabrik/thailand-latest.osm.pbf
        https://download.geofabrik.de/asia/thailand-latest.osm.pbf (verify against the .md5 alongside)
Writes:
  pipeline/work/buildings_osm.geojson   building outlines with OSM heights (input to heights_gee.py, merge.py)
  public/data/site/roads.geojson        drivable roads: highway, name, width, lanes
  public/data/site/transit.geojson      rail stations (points) and platforms (lines/polygons)
  public/data/site/water.geojson        waterways and water areas
  public/data/site/osm_meta.json        extract timestamp and counts

Run: .venv/bin/python -I pipeline/osm.py
"""

import json
import math
import pathlib
import re
import time

import osmium
import shapely.wkb
from shapely import STRtree
from shapely.geometry import LineString, MultiPolygon, Point, Polygon, mapping, shape
from shapely.ops import unary_union

ROOT = pathlib.Path(__file__).resolve().parent.parent
WORK = ROOT / "pipeline" / "work"
PBF = WORK / "geofabrik" / "thailand-latest.osm.pbf"
OUT = ROOT / "public" / "data" / "site"
BUFFER_M = 300
STATION_EXTRA_M = 500  # stations up to 500 m beyond the area still matter for the 500 m rule (A10)
STOREY_M = 3.2  # A4: storey height for building:levels

ROAD_CLASSES = {
    "motorway", "trunk", "primary", "secondary", "tertiary", "unclassified", "residential",
    "service", "living_street", "motorway_link", "trunk_link", "primary_link", "secondary_link", "tertiary_link",
}

LAT0 = 13.74
M_PER_DEG_LAT = 111_320.0
M_PER_DEG_LNG = 111_320.0 * math.cos(math.radians(LAT0))


def deg_buffer(m):
    """Buffer distance in degrees; uses the smaller (longitude) scale so the buffer is never short."""
    return m / M_PER_DEG_LNG


def parse_height(v):
    """'45', '45 m', '45m', '45.5' -> float metres; feet and junk -> None."""
    if not v:
        return None
    m = re.fullmatch(r"\s*([0-9]+(?:\.[0-9]+)?)\s*(m|metres|meters)?\s*", v)
    return float(m.group(1)) if m else None


def parse_levels(v):
    if not v:
        return None
    m = re.fullmatch(r"\s*([0-9]+(?:\.[0-9]+)?)\s*", v)
    return float(m.group(1)) if m else None


def osm_height(tags):
    h = parse_height(tags.get("height"))
    if h and 2 <= h <= 600:
        return h, "osm"
    lv = parse_levels(tags.get("building:levels"))
    if lv and 1 <= lv <= 150:
        return lv * STOREY_M, "osm_levels"
    return None, None


def round_geom(g):
    return json.loads(json.dumps(mapping(g)), parse_float=lambda x: round(float(x), 6))


def feature(geom, props):
    return {"type": "Feature", "properties": props, "geometry": round_geom(geom)}


def single(g):
    """Largest polygon of a multipolygon (building outlines are almost always one polygon)."""
    if isinstance(g, MultiPolygon):
        return max(g.geoms, key=lambda x: x.area) if len(g.geoms) > 1 else g.geoms[0]
    return g


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    y10 = json.loads((ROOT / "public" / "data" / "y10.geojson").read_text())
    area = unary_union([shape(f["geometry"]) for f in y10["features"]]).buffer(deg_buffer(BUFFER_M))
    wide = area.buffer(deg_buffer(STATION_EXTRA_M))
    W, S, E, N = wide.bounds

    def in_box(lon, lat):
        return W <= lon <= E and S <= lat <= N

    wkb = osmium.geom.WKBFactory()
    buildings, parts, roads, transit, water = [], [], [], [], []
    t0 = time.time()
    fp = (osmium.FileProcessor(str(PBF))
          .with_locations()
          .with_areas()
          .with_filter(osmium.filter.KeyFilter("building", "building:part", "highway", "railway", "public_transport", "waterway", "natural")))
    for o in fp:
        try:
            if o.is_area():
                tags = dict(o.tags)
                if not ("building" in tags or "building:part" in tags or tags.get("natural") == "water"):
                    continue
                ring = next(iter(o.outer_rings()), None)
                if ring is None or len(ring) == 0 or not in_box(ring[0].lon, ring[0].lat):
                    continue
                g = shapely.wkb.loads(wkb.create_multipolygon(o), hex=True)
                if g.is_empty:
                    continue
                oid = f"{'w' if o.from_way() else 'r'}{o.orig_id()}"
                if "building" in tags:
                    g = single(g)
                    if not area.intersects(g.representative_point()):
                        continue
                    h, src = osm_height(tags)
                    buildings.append((g, {"osm": oid, "h": h, "src": src, "name": tags.get("name:en") or tags.get("name"), "building": tags.get("building")}))
                elif "building:part" in tags:
                    h, _ = osm_height(tags)
                    if h:
                        parts.append((single(g), h))
                elif area.intersects(g):
                    water.append(feature(g, {"osm": oid, "waterway": None, "name": tags.get("name"), "width": None, "kind": "area"}))
            elif o.is_way():
                tags = dict(o.tags)
                nodes = o.nodes
                if len(nodes) < 2 or not in_box(nodes[0].lon, nodes[0].lat):
                    continue
                coords = [(n.lon, n.lat) for n in nodes]
                if tags.get("highway") in ROAD_CLASSES:
                    line = LineString(coords)
                    if area.intersects(line):
                        roads.append(feature(line, {
                            "osm": o.id, "highway": tags["highway"], "name": tags.get("name:en") or tags.get("name"),
                            "name_th": tags.get("name"), "width": parse_height(tags.get("width")), "lanes": parse_levels(tags.get("lanes")),
                            "oneway": tags.get("oneway") == "yes",
                        }))
                elif tags.get("railway") == "platform" or tags.get("public_transport") == "platform":
                    if not any(tags.get(k) == "yes" for k in ("train", "subway", "light_rail", "monorail")) and tags.get("railway") != "platform":
                        continue  # bus platforms
                    closed = nodes[0].ref == nodes[-1].ref and len(coords) >= 4
                    g = Polygon(coords) if closed else LineString(coords)
                    if wide.intersects(g):
                        transit.append(feature(g, {"osm": f"w{o.id}", "kind": "platform", "name": tags.get("name:en") or tags.get("name"),
                                                   "network": tags.get("network"), "station": tags.get("station")}))
                elif "waterway" in tags:
                    line = LineString(coords)
                    if area.intersects(line):
                        water.append(feature(line, {"osm": o.id, "waterway": tags["waterway"], "name": tags.get("name"),
                                                    "width": parse_height(tags.get("width")), "kind": "line"}))
            elif o.is_node():
                tags = dict(o.tags)
                if tags.get("railway") in ("station", "halt") and in_box(o.lon, o.lat):
                    p = Point(o.lon, o.lat)
                    if wide.intersects(p):
                        transit.append(feature(p, {"osm": f"n{o.id}", "kind": "station", "name": tags.get("name:en") or tags.get("name"),
                                                   "network": tags.get("network"), "station": tags.get("station")}))
        except (osmium.InvalidLocationError, RuntimeError, ValueError):
            continue
    print(f"read extract in {time.time() - t0:.0f}s")

    # Lift building:part heights onto outlines that have none (tall towers are often mapped by parts).
    lifted = 0
    if parts:
        tree = STRtree([g for g, _ in parts])
        for g, props in buildings:
            if props["h"] is None:
                hs = [parts[i][1] for i in tree.query(g, predicate="intersects") if g.intersection(parts[i][0]).area > 0.5 * parts[i][0].area]
                if hs:
                    props["h"], props["src"] = max(hs), "osm_parts"
                    lifted += 1

    bfeat = [feature(g, p) for g, p in buildings]
    (WORK / "buildings_osm.geojson").write_text(json.dumps({"type": "FeatureCollection", "features": bfeat}, ensure_ascii=False, separators=(",", ":")))
    for name, feats in (("roads", roads), ("transit", transit), ("water", water)):
        (OUT / f"{name}.geojson").write_text(json.dumps({"type": "FeatureCollection", "features": feats}, ensure_ascii=False, separators=(",", ":")))

    with_h = sum(1 for _, p in buildings if p["h"] is not None)
    meta = {
        "source": "OpenStreetMap via Geofabrik thailand-latest.osm.pbf",
        "extract_timestamp": osmium.io.Reader(str(PBF), osmium.osm.osm_entity_bits.NOTHING).header().get("osmosis_replication_timestamp"),
        "buildings": len(buildings), "buildings_with_osm_height": with_h, "heights_from_parts": lifted,
        "roads": len(roads), "roads_with_width": sum(1 for r in roads if r["properties"]["width"]),
        "stations": sum(1 for t in transit if t["properties"]["kind"] == "station"),
        "platforms": sum(1 for t in transit if t["properties"]["kind"] == "platform"),
        "water": len(water),
    }
    (OUT / "osm_meta.json").write_text(json.dumps(meta, indent=1))
    print(json.dumps(meta, indent=1))


if __name__ == "__main__":
    main()
