"""Build the Seocheon stop snapshot from the official TAGO CSV download."""

import argparse
import csv
import json
from pathlib import Path


SOURCE = {
    "id": "molit-tago-stops",
    "title": "국토교통부 전국 버스정류장 위치정보",
    "url": "https://www.data.go.kr/data/15067528/fileData.do",
}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("csv_path", type=Path)
    parser.add_argument("output", type=Path, nargs="?", default=Path("site/transit-data.json"))
    arguments = parser.parse_args()
    existing = json.loads(arguments.output.read_text(encoding="utf-8")) if arguments.output.exists() else {}
    stops, dates, excluded = [], set(), 0
    with arguments.csv_path.open(encoding="cp949", newline="") as handle:
        for row in csv.DictReader(handle):
            if row["도시코드"] != "34340":
                continue
            if any(mark in row["정류장명"] for mark in ("(미정차)", "(미사용)", "(폐지)")):
                excluded += 1
                continue
            longitude = float(row["경도"])
            latitude = float(row["위도"])
            if not (125 < longitude < 130 and 34 < latitude < 39):
                raise ValueError(f"Invalid stop coordinates: {row['정류장번호']}")
            dates.add(row["정보수집일"])
            stop = {
                "id": row["정류장번호"], "name": row["정류장명"],
                "lon": longitude, "lat": latitude, "kind": "bus",
                "number": row["모바일단축번호"] if row["모바일단축번호"] != "0" else "",
            }
            stops.append(stop)
    if not stops or len(stops) != len({stop["id"] for stop in stops}) or len(dates) != 1:
        raise ValueError("Expected a nonempty snapshot with unique stop IDs and one collection date")
    source = {**SOURCE, "date": dates.pop()}
    sources = [source, *(item for item in existing.get("sources", []) if item["id"] != source["id"])]
    snapshot = {**existing, "version": 1, "source": source, "stops": sorted(stops, key=lambda stop: stop["id"]),
                "routes": existing.get("routes", []), "sources": sources,
                "stopCount": len(stops), "excludedNonStopCount": excluded}
    with arguments.output.open("w", encoding="utf-8", newline="\n") as handle:
        json.dump(snapshot, handle, ensure_ascii=False, separators=(",", ":"))
        handle.write("\n")
    print(f"{len(stops)} stops, {excluded} non-stopping records excluded")


if __name__ == "__main__":
    main()
