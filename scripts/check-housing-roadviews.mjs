import { mkdir, readFile, writeFile } from "node:fs/promises";
import { setTimeout } from "node:timers/promises";
import proj4 from "proj4";

const root = new URL("../", import.meta.url);
const readJson = async (path) => JSON.parse(await readFile(new URL(path, root), "utf8"));
const research = await readJson("site/housing-research.json");
const snapshot = await readJson("site/catalog-snapshot.json");
const locations = await readJson("site/catalog-locations.json");
const outputPath = new URL("site/housing-roadview-matches.js", root);
const cachePath = new URL(".local/housing-roadview-links.json", root);
const projectedCoordinate = proj4("EPSG:4326", "+proj=tmerc +lat_0=38 +lon_0=127 +k=1 +x_0=200000 +y_0=500000 +ellps=GRS80 +units=m");
const geocodeData = await readJson(process.argv[2] || "scripts/data/seocheon-roadview-addresses.json");
const providedGeocodes = geocodeData.records || geocodeData;
const records = [...research.records, ...snapshot.apartments];
const candidates = new Map();
// Public coordinate links near the missing building points in Janghang.
const nearbyCameraProbes = [
  "36.010374,126.687511",
  "36.009983,126.687321",
  "36.026863,126.663543",
  "36.025380,126.665376",
  "36.008975,126.688932"
];

for (const home of records) {
  if (home.id.startsWith("upper-daangn-")) continue;
  const geocode = providedGeocodes[home.id];
  const point = geocode?.point || home.coordinate || locations.homes[home.id]?.point;
  if (!Array.isArray(point) || point.length !== 2) continue;
  const [lon, lat] = point;
  if (!(lon > 126.4 && lon < 127 && lat > 35.9 && lat < 36.4)) continue;
  const coordinate = lat.toFixed(6) + "," + lon.toFixed(6);
  const scope = geocode?.scope || (home.coordinatePrecision === "complex" || locations.homes[home.id]?.precision === "complex" ? "complex" : "nearby");
  if (!candidates.has(coordinate)) candidates.set(coordinate, []);
  candidates.get(coordinate).push({ id: home.id, scope });
}

const prefix = "const HOUSING_ROADVIEW_MATCHES = ";
const rawCache = await readFile(cachePath, "utf8").catch(() => "");
const cached = new Map(rawCache ? JSON.parse(rawCache) : []);
const matches = new Map();
const cameras = new Map();
const statistics = { checked: 0, noPanorama: 0, errors: 0 };
const queue = candidates.entries();
const maxDistance = 100;

function targetFromCamera([easting, northing], [cameraX, cameraY], initialBearing = 0) {
  // Kakao's shared link represents the camera in WCONGNAMUL (2.5 × EPSG:5181).
  const east = easting - cameraX / 2.5;
  const north = northing - cameraY / 2.5;
  const distance = Math.round(Math.hypot(east, north));
  const bearing = distance > 2 ? Math.round((Math.atan2(east, north) * 180 / Math.PI + 360) % 360) % 360 : initialBearing;
  return { distance, bearing };
}

function projectTarget(coordinate) {
  const [lat, lon] = coordinate.split(",").map(Number);
  return projectedCoordinate.forward([lon, lat]);
}

function saveTarget(homes, panoId, { distance, bearing }) {
  for (const { id, scope } of homes) {
    matches.set(id, [Number(panoId), bearing, distance, ...(scope === "complex" ? [1] : [])]);
  }
}

async function readRoadview(coordinate) {
  const url = new URL("/link/roadview/" + coordinate, "https://map.kakao.com");
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(7000) });
      const location = response.headers.get("location");
      if (response.status !== 302 || !location) throw new Error("HTTP " + response.status);
      const result = new URL(location, url);
      if (result.origin !== url.origin || result.pathname !== "/") throw new Error("Unexpected Roadview redirect");
      const panoId = result.searchParams.get("panoid");
      return /^\d{6,12}$/.test(panoId || "") ? [panoId, result.search] : null;
    } catch (error) {
      if (attempt === 2) throw error;
      await setTimeout(500 * (attempt + 1));
    }
  }
}

async function checkCandidates() {
  for (const [coordinate, homes] of queue) {
    let match = cached.get(coordinate);
    if (!cached.has(coordinate)) {
      try {
        match = await readRoadview(coordinate);
        cached.set(coordinate, match);
        statistics.checked++;
        if (!match) statistics.noPanorama++;
      } catch (error) {
        statistics.errors++;
        if (statistics.errors <= 8) console.error(coordinate, error.message);
      }
      await setTimeout(120);
    }
    if (!match) continue;
    const [panoId, search] = match;
    const parameters = new URLSearchParams(search);
    const cameraX = Number(parameters.get("urlX"));
    const cameraY = Number(parameters.get("urlY"));
    if (!cameraX || !cameraY) continue;
    const camera = [cameraX, cameraY];
    const target = targetFromCamera(projectTarget(coordinate), camera, Number(parameters.get("pan")) || 0);
    if (target.distance > maxDistance) {
      statistics.distant = (statistics.distant || 0) + homes.length;
      continue;
    }
    cameras.set(panoId, camera);
    saveTarget(homes, panoId, target);
  }
}

await Promise.all(Array.from({ length: 4 }, checkCandidates));

for (const coordinate of nearbyCameraProbes) {
  try {
    if (!cached.has(coordinate)) {
      cached.set(coordinate, await readRoadview(coordinate));
      statistics.checked++;
    }
    const probe = cached.get(coordinate);
    if (!probe) continue;
    const [panoId, search] = probe;
    const params = new URLSearchParams(search);
    const camera = [Number(params.get("urlX")), Number(params.get("urlY"))];
    if (camera.every(Number.isFinite) && camera.every(Boolean)) cameras.set(panoId, camera);
  } catch (error) {
    statistics.errors++;
    console.error(coordinate, error.message);
  }
}

// Coordinate links occasionally return the plain map despite verified nearby cameras.
for (const [coordinate, homes] of candidates) {
  if (matches.has(homes[0].id)) continue;
  const point = projectTarget(coordinate);
  let nearest;
  for (const [panoId, camera] of cameras) {
    const target = targetFromCamera(point, camera);
    if (target.distance <= maxDistance && (!nearest || target.distance < nearest.target.distance)) {
      nearest = { panoId, target };
    }
  }
  if (nearest) saveTarget(homes, nearest.panoId, nearest.target);
}

const entries = [...matches].sort(([a], [b]) => a.localeCompare(b));
const formatEntries = (items) => items.map(([id, data]) => "  " + JSON.stringify(id) + ": " + JSON.stringify(data)).join(",\n");
const camerasById = [...cameras].sort(([a], [b]) => Number(a) - Number(b));
const header = "// Kakao Roadview cameras and building-facing bearings, verified by the public map links.\n";
const body = prefix + "{\n" + formatEntries(entries) + "\n};\nconst HOUSING_ROADVIEW_CAMERAS = {\n" + formatEntries(camerasById) + "\n};\n";
await mkdir(new URL(".local/", root), { recursive: true });
await writeFile(cachePath, JSON.stringify([...cached]));
await writeFile(outputPath, header + body);
console.log({ records: records.length, located: [...candidates.values()].flat().length, uniquePoints: candidates.size, matches: entries.length, ...statistics });
