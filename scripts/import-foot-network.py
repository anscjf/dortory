"""Build the local pedestrian graph from the original OSM API .osm tiles.

Usage: py scripts/import-foot-network.py <osm-tile-directory> --boundary <geojson> --date YYYY-MM-DD
The input files must retain OSM way/node IDs and access tags. At-grade paths
connect only through shared OSM nodes. The output is an ODbL derivative database.
"""

import argparse
from base64 import b64encode
from collections import defaultdict
import json
import math
from pathlib import Path
import xml.etree.ElementTree as ET


WALKABLE = set("""
    primary primary_link secondary secondary_link tertiary tertiary_link
    unclassified residential living_street service road track pedestrian
    footway path steps corridor crossing
""".split())
ALLOWED = {"yes", "designated", "permissive", "official"}
RESTRICTED = {"no", "private", "customers", "permit", "destination", "delivery", "agricultural", "forestry", "use_sidepath"}
IMPASSABLE = {"wall", "fence", "retaining_wall", "jersey_barrier", "block"}
SCALE = 100000
METERS_PER_Y = math.pi * 6371000 / (180 * SCALE)
METERS_PER_X = METERS_PER_Y * math.cos(math.radians(36.15))
SHAPE_TOLERANCE_METERS = 8
ORIGIN = (round(126.4 * SCALE), round(36.0 * SCALE))
BOUNDARY_CELL = .004
BOUNDARY_MARGIN_CELLS = 4


def tags(element):
    return {tag.get("k"): tag.get("v") for tag in element.findall("tag")}


def permitted(values):
    foot = values.get("foot")
    if foot in RESTRICTED or values.get("locked") == "yes":
        return False
    if foot in ALLOWED:
        return True
    return values.get("access") not in RESTRICTED and values.get("barrier") not in IMPASSABLE


def pedestrian_direction(values):
    kind = values.get("highway")
    foot = values.get("foot")
    if values.get("motorroad") == "yes" or not permitted(values):
        return 0
    if kind not in WALKABLE and not (kind in {"cycleway", "bridleway"} and foot in ALLOWED):
        return 0
    if values.get("sidewalk") == "separate" and foot not in ALLOWED:
        return 0

    direction = values.get("oneway:foot")
    forward = direction not in {"-1", "reverse"}
    backward = direction not in ALLOWED and direction not in {"1", "true"}
    if values.get("foot:forward") in RESTRICTED:
        forward = False
    if values.get("foot:backward") in RESTRICTED:
        backward = False
    return int(forward) | (int(backward) << 1)


def reverse(direction):
    return ((direction & 1) << 1) | (direction >> 1)


def read_tiles(files):
    nodes = {}
    ways = {}
    latest_change = ""
    for path in files:
        root = ET.parse(path).getroot()
        for element in root:
            if element.tag == "node":
                node_id = int(element.get("id"))
                version = int(element.get("version", "0"))
                if version <= nodes.get(node_id, (-1,))[0]:
                    continue
                point = (float(element.get("lon")), float(element.get("lat")))
                nodes[node_id] = version, point, permitted(tags(element))
            elif element.tag == "way":
                way_id = int(element.get("id"))
                version = int(element.get("version", "0"))
                if version <= ways.get(way_id, (-1,))[0]:
                    continue
                mode = pedestrian_direction(tags(element))
                refs = [int(node.get("ref")) for node in element.findall("nd")] if mode else []
                ways[way_id] = version, mode, refs
                if mode:
                    latest_change = max(latest_change, element.get("timestamp", ""))
    return nodes, ways, latest_change


def clip_cells(boundary):
    """Keep the county and a margin so footpaths can cross its edges."""
    data = json.loads(boundary.read_text(encoding="utf-8-sig"))
    county = [feature["geometry"] for feature in data["features"] if str(feature["properties"].get("sgg")) == "44770"]
    if not county:
        raise SystemExit("Boundary GeoJSON does not contain Seocheon (44770)")
    inside = set()
    for geom in county:
        polygons = geom["coordinates"] if geom["type"] == "MultiPolygon" else [geom["coordinates"]]
        for polygon in polygons:
            ring = polygon[0]
            min_y = math.floor(min(point[1] for point in ring) / BOUNDARY_CELL)
            max_y = math.floor(max(point[1] for point in ring) / BOUNDARY_CELL)
            # Mark outline cells too, including islands smaller than a grid cell.
            inside.update((math.floor(x / BOUNDARY_CELL), math.floor(y / BOUNDARY_CELL)) for x, y in ring)
            for row in range(min_y, max_y + 1):
                scan_y = (row + .5) * BOUNDARY_CELL
                hits = sorted(x + (scan_y - y) * (xx - x) / (yy - y)
                              for (x, y), (xx, yy) in zip(ring, ring[1:]) if (y > scan_y) != (yy > scan_y))
                for left, right in zip(hits[::2], hits[1::2]):
                    inside.update((col, row) for col in range(math.floor(left / BOUNDARY_CELL), math.floor(right / BOUNDARY_CELL) + 1))
    margin = range(-BOUNDARY_MARGIN_CELLS, BOUNDARY_MARGIN_CELLS + 1)
    return {(x + dx, y + dy) for x, y in inside for dx in margin for dy in margin}


def connections(nodes, ways, covered):
    def in_coverage(point):
        return (math.floor(point[0] / BOUNDARY_CELL), math.floor(point[1] / BOUNDARY_CELL)) in covered

    inside = {node_id for node_id, (_, point, allowed) in nodes.items() if allowed and in_coverage(point)}
    links = defaultdict(dict)
    for _, mode, refs in ways.values():
        for a, b in zip(refs, refs[1:]):
            if a == b or a not in inside or b not in inside:
                continue
            links[a][b] = links[a].get(b, 0) | mode
            links[b][a] = links[b].get(a, 0) | reverse(mode)
    return links


def chains(links):
    anchors = set()
    for node, neighbors in links.items():
        if len(neighbors) != 2:
            anchors.add(node)
        else:
            a, b = neighbors
            if links[a][node] != neighbors[b]:
                anchors.add(node)
    visited = set()

    def extend(start, following):
        path = [start, following]
        visited.add((min(start, following), max(start, following)))
        while following not in anchors:
            previous, center = path[-2:]
            following = next(node for node in links[center] if node != previous)
            path.append(following)
            visited.add((min(center, following), max(center, following)))
        return path

    for start in sorted(links):
        if start not in anchors:
            continue
        for following in links[start]:
            if (min(start, following), max(start, following)) not in visited:
                yield extend(start, following)
    # Components without a degree-change or access boundary consist of a ring.
    for start in sorted(links):
        for following in links[start]:
            if (min(start, following), max(start, following)) not in visited:
                anchors.add(start)
                yield extend(start, following)


def point_meters(point):
    return point[0] * METERS_PER_X, point[1] * METERS_PER_Y


def segment_distance_squared(point, start, end):
    dx, dy = end[0] - start[0], end[1] - start[1]
    square = dx * dx + dy * dy
    fraction = min(1, max(0, ((point[0] - start[0]) * dx + (point[1] - start[1]) * dy) / square)) if square else 0
    return (point[0] - start[0] - fraction * dx) ** 2 + (point[1] - start[1] - fraction * dy) ** 2


def shape_indices(points):
    """Retain geometry for snapping while recording the original travel lengths."""
    indices = {0, len(points) - 1}
    queued = [(0, len(points) - 1)]
    while queued:
        first, last = queued.pop()
        if last <= first + 1:
            continue
        farthest = max(range(first + 1, last), key=lambda i: segment_distance_squared(points[i], points[first], points[last]))
        if segment_distance_squared(points[farthest], points[first], points[last]) > SHAPE_TOLERANCE_METERS ** 2:
            indices.add(farthest)
            queued.extend(((first, farthest), (farthest, last)))
    return sorted(indices)


def unsigned(out, value):
    while value > 127:
        out.append((value & 127) | 128)
        value >>= 7
    out.append(value)


def signed(out, value):
    unsigned(out, value * 2 if value >= 0 else -2 * value - 1)


def pack_graph(nodes, links, paths):
    def position(node):
        return tuple(round(value * SCALE) for value in nodes[node][1])

    def morton(node):
        x, y = position(node)
        x, y = x - ORIGIN[0], y - ORIGIN[1]
        return sum((((x >> i) & 1) | (((y >> i) & 1) << 1)) << (2 * i) for i in range(18))

    ordered = sorted({path[end] for path in paths for end in (0, -1)}, key=lambda node: (morton(node), node))
    ids = {node: i for i, node in enumerate(ordered)}
    points = bytearray()
    x, y = ORIGIN
    for node in ordered:
        lon, lat = position(node)
        signed(points, lon - x)
        signed(points, lat - y)
        x, y = lon, lat

    records = bytearray()
    previous = 0
    oriented = [path if ids[path[0]] <= ids[path[-1]] else path[::-1] for path in paths]
    for path in sorted(oriented, key=lambda path: (ids[path[0]], ids[path[-1]])):
        start, end = ids[path[0]], ids[path[-1]]
        mode = links[path[0]][path[1]]
        positions = [position(node) for node in path]
        projected = [point_meters(tuple(value * SCALE for value in nodes[node][1])) for node in path]
        shape = shape_indices(projected)
        unsigned(records, start - previous)
        unsigned(records, ((end - start) << 2) | mode)
        unsigned(records, len(shape) - 2)
        previous = start
        for first, last in zip(shape, shape[1:]):
            length = sum(math.dist(projected[i], projected[i + 1]) for i in range(first, last))
            a, b = positions[first], positions[last]
            if last != len(path) - 1:
                signed(records, b[0] - a[0])
                signed(records, b[1] - a[1])
            chord_meters = math.dist(point_meters(a), point_meters(b))
            signed(records, round(length) - round(chord_meters))

    return {
        "nodeCount": len(ordered), "edgeCount": len(paths),
        "nodes": b64encode(points).decode(), "edges": b64encode(records).decode(),
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("tiles", type=Path)
    parser.add_argument("--boundary", type=Path, required=True, help="WGS84 GeoJSON with Seocheon boundary features (sgg 44770)")
    parser.add_argument("--date", required=True, help="date on the acquired OSM snapshot")
    parser.add_argument("--output", type=Path, default=Path("site/commute-foot-network.json"))
    args = parser.parse_args()
    nodes, ways, latest_change = read_tiles(sorted(args.tiles.glob("tile_*.osm")))
    links = connections(nodes, ways, clip_cells(args.boundary))
    paths = list(chains(links))
    if not paths:
        raise SystemExit("No pedestrian paths found in tile_*.osm")
    payload = {
        "version": 1,
        "source": "OpenStreetMap contributors",
        "license": "ODbL-1.0",
        "licenseUrl": "https://opendatacommons.org/licenses/odbl/1-0/",
        "attribution": "https://www.openstreetmap.org/copyright",
        "date": args.date,
        "latestWayEdit": latest_change,
        "origin": ORIGIN,
        "scale": SCALE,
        "metersPerUnit": [METERS_PER_X, METERS_PER_Y],
        **pack_graph(nodes, links, paths),
    }
    args.output.write_text(json.dumps(payload, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"{len(links):,} OSM nodes · {payload['nodeCount']:,} junctions · {len(paths):,} paths · {args.output.stat().st_size:,} bytes")


if __name__ == "__main__":
    main()
