"""Build route geometry from the public Chungnam BIS route query export.

Input directory contains index.json and one route detail JSON per route ID.
Requires pyproj for the official EPSG:5186 and EPSG:3857 transformations.
"""

import argparse
from collections import defaultdict
import heapq
import json
import math
from pathlib import Path

from pyproj import Transformer


GRID = 100
SHAPE_CRS = 5186
TO_SHAPE = Transformer.from_crs(3857, SHAPE_CRS, always_xy=True)
TO_WGS = Transformer.from_crs(SHAPE_CRS, 4326, always_xy=True)
SOURCE = {
    "id": "chungnam-bis",
    "title": "충청남도 버스정보시스템 서천군 노선 조회",
    "url": "https://www.chungnam.go.kr/cnbus/mobile.jsp?areaCd=295",
    "date": "2026-11-22",
}
TIMETABLE = {
    "id": "seocheon-passenger-timetable",
    "title": "서천여객 농어촌버스 노선별 운행시간표",
    "url": "https://www.seocheonbus.com/bustimetable",
    "date": "2026-03-15",
}


def minutes(clock):
    value = str(clock or "")
    if len(value) == 4 and value.isdecimal() and int(value[:2]) < 24 and int(value[2:]) < 60:
        return int(value[:2]) * 60 + int(value[2:])
    return None


def grid_key(point):
    return tuple(math.floor(value / GRID) for value in point)


def nearby(point, cells, radius):
    x, y = grid_key(point)
    for i in range(x - 1, x + 2):
        for j in range(y - 1, y + 2):
            for candidate in cells.get((i, j), ()):
                distance = math.dist(point, candidate)
                if distance <= radius:
                    yield distance, candidate


def road_graph(parts):
    graph = defaultdict(dict)
    cells = defaultdict(list)
    endpoints = set()
    for part in parts:
        nodes = [tuple(round(value) for value in point) for point in part]
        if len(nodes) < 2:
            continue
        endpoints.update((nodes[0], nodes[-1]))
        for first, second in zip(nodes, nodes[1:]):
            if first == second:
                continue
            distance = math.dist(first, second)
            graph[first][second] = distance
            graph[second][first] = distance
    for point in graph:
        cells[grid_key(point)].append(point)
    # Join tiny rounding gaps between separately published road edges.
    for point in endpoints.intersection(graph):
        for distance, candidate in nearby(point, cells, 4):
            if candidate != point:
                graph[point].setdefault(candidate, distance)
                graph[candidate].setdefault(point, distance)
    return graph, cells


def shortest_path(graph, start, finish):
    distances = {start: 0}
    parents = {}
    queue = [(0, start)]
    while queue:
        distance, point = heapq.heappop(queue)
        if distance != distances[point]:
            continue
        if point == finish:
            path = [finish]
            while path[-1] != start:
                path.append(parents[path[-1]])
            return list(reversed(path)), distance
        for target, weight in graph[point].items():
            cost = distance + weight
            if cost < distances.get(target, float("inf")):
                distances[target] = cost
                parents[target] = point
                heapq.heappush(queue, (cost, target))
    return None, None


def line_distance(point, start, end):
    dx, dy = end[0] - start[0], end[1] - start[1]
    denominator = dx * dx + dy * dy
    fraction = ((point[0] - start[0]) * dx + (point[1] - start[1]) * dy) / denominator if denominator else 0
    fraction = min(1, max(0, fraction))
    return math.hypot(point[0] - start[0] - fraction * dx, point[1] - start[1] - fraction * dy)


def simplify(points, tolerance):
    if len(points) < 3:
        return points
    furthest, index = max((line_distance(point, points[0], points[-1]), i) for i, point in enumerate(points[1:-1], 1))
    if furthest <= tolerance:
        return [points[0], points[-1]]
    return simplify(points[:index + 1], tolerance)[:-1] + simplify(points[index:], tolerance)


def encode_path(points):
    previous = [0, 0]
    result = []
    for x, y in points:
        longitude, latitude = TO_WGS.transform(x, y)
        for index, number in enumerate((latitude, longitude)):
            rounded = round(number * 100000)
            delta = rounded - previous[index]
            previous[index] = rounded
            value = (delta << 1) if delta >= 0 else ~(delta << 1)
            while value >= 32:
                result.append(chr((32 | (value & 31)) + 63))
                value >>= 5
            result.append(chr(value + 63))
    return "".join(result)


def stop_segments(detail, shapes, shape_index, tolerance):
    graph, cells = road_graph(detail.get("NON_GEOM", {}).get("coordinates", []))
    stop_rows = []
    segments, distances = [], []
    previous = None
    road = []
    total = 0
    complete = True
    for station in sorted(detail["STATION_LIST"], key=lambda row: row["sequence"]):
        boarding = station["station_name"] != "지점"
        point = TO_SHAPE.transform(*station["geom"]["coordinates"])
        match = min(nearby(point, cells, 85 if boarding else 40), default=None)
        snapped = match[1] if match else None
        if not boarding and snapped is None:
            continue
        if stop_rows and snapped is not None and previous is not None:
            part, distance = shortest_path(graph, previous, snapped)
            if part:
                road.extend(part if not road else part[1:])
                total += distance
            else:
                complete = False
        elif stop_rows:
            complete = False
        previous = snapped
        if not boarding:
            continue
        if stop_rows:
            if complete and len(road) >= 2:
                path = simplify(road, tolerance)
                code = encode_path(path)
                if code not in shape_index:
                    shape_index[code] = len(shapes) + 1
                    shape_index[encode_path(list(reversed(path)))] = -shape_index[code] if road[0] != road[-1] else shape_index[code]
                    shapes.append(code)
                segments.append(shape_index[code])
                distances.append(round(total))
            else:
                segments.append(0)
                distances.append(0 if complete and total == 0 else None)
            road = []
            total = 0
            complete = snapped is not None
        stop_rows.append(station)
    return stop_rows, segments, distances


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path)
    parser.add_argument("output", type=Path, nargs="?", default=Path("site/transit-data.json"))
    parser.add_argument("--tolerance", type=float, default=10)
    parser.add_argument("--timetable", type=Path)
    args = parser.parse_args()
    data = json.loads(args.output.read_text(encoding="utf-8"))
    stops = {stop["id"]: stop for stop in data["stops"]}
    timetable = json.loads(args.timetable.read_text(encoding="utf-8")) if args.timetable else {}
    index = json.loads((args.directory / "index.json").read_text(encoding="utf-8"))
    routes, shapes, omitted_routes = [], [], []
    shape_index = {}
    for route in index:
        route_id = route["ROUTE_ID"]
        file = args.directory / (route_id + ".json")
        if not file.exists():
            omitted_routes.append({"id": route_id, "name": route["ROUTE_NM"]})
            continue
        detail = json.loads(file.read_text(encoding="utf-8"))
        if detail["ROUTE_ID"] != route_id:
            raise ValueError(f"Route {route_id} file has a different ID")
        stop_rows, segment_ids, segment_meters = stop_segments(detail, shapes, shape_index, args.tolerance)
        stop_ids = []
        for station in stop_rows:
            stop_id = "CNB" + station["station_id"]
            if stop_id not in stops:
                longitude, latitude = TO_WGS.transform(*TO_SHAPE.transform(*station["geom"]["coordinates"]))
                stops[stop_id] = {"id": stop_id, "name": station["station_name"],
                                  "lon": round(longitude, 6), "lat": round(latitude, 6), "kind": "bus", "number": "",
                                  "sourceId": SOURCE["id"]}
            stop_ids.append(stop_id)
        route_timetable = timetable.get(route_id, {})
        if route_timetable and route_timetable.get("stopIds") != stop_ids:
            raise ValueError(f"Timetable and BIS stop order disagree: {route_id}")
        trips = [{**trip, "sourceId": TIMETABLE["id"], "validFrom": TIMETABLE["date"]}
                 for trip in route_timetable.get("trips", [])]
        for trip in trips:
            times = [value for value in trip["stopTimes"] if value is not None]
            if len(trip["stopTimes"]) != len(stop_ids) or len(times) < 2 or times != sorted(times):
                raise ValueError(f"Invalid timetable alignment: {route_id}")
        routes.append({"id": route_id, "name": detail["ROUTE_NM"], "stopIds": stop_ids,
                       "firstDeparture": minutes(detail["FIRST_TIME"]), "lastDeparture": minutes(detail["LAST_TIME"]),
                       "distanceMeters": detail["DISTANCE"], "segmentIds": segment_ids, "segmentMeters": segment_meters,
                       "trips": trips, "scheduleComplete": False,
                       "sourceId": SOURCE["id"], **({"timetableSourceId": TIMETABLE["id"]} if route_timetable else {})})
    data.update({"stops": sorted(stops.values(), key=lambda stop: stop["id"]), "stopCount": len(stops), "routes": routes,
                 "shapes": shapes, "routeCount": len(routes), "missingRouteDetails": omitted_routes})
    data["sources"] = [row for row in data["sources"] if row["id"] not in (SOURCE["id"], TIMETABLE["id"])] + [SOURCE, TIMETABLE]
    args.output.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"{len(routes)} routes, {len(stops)} stops, {len(shapes)} road shapes, {sum(len(row['trips']) for row in routes)} timetable trips")
    print(f"Road geometry gaps: {sum(value is None for row in routes for value in row['segmentMeters'])}")


if __name__ == "__main__":
    main()
