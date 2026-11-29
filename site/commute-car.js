const COMMUTE_CAR_SOURCE = "https://routing.openstreetmap.de/about.html";
const commuteCarCache = new Map();
let nextCommuteCarRequest = 0;

async function planCommuteCar(from, to, signal) {
  if (!validCommutePoint(from) || !validCommutePoint(to)) return { status: "no-route" };
  const endpoints = [from, to].map(point => point.map(value => value.toFixed(6)).join(",")).join(";");
  const cached = commuteCarCache.get(endpoints);
  if (cached?.expires > Date.now()) return cached.route;
  const now = performance.now();
  const start = Math.max(now, nextCommuteCarRequest);
  nextCommuteCarRequest = start + 1100;
  if (start > now) await new Promise(resolve => setTimeout(resolve, start - now));
  signal.throwIfAborted();
  try {
    const response = await fetch("https://routing.openstreetmap.de/routed-car/route/v1/driving/" + endpoints +
      "?steps=false&alternatives=false&overview=full&geometries=geojson&radiuses=250;250", {
      signal: AbortSignal.any([signal, AbortSignal.timeout(7000)]), referrerPolicy: "strict-origin",
    });
    const payload = await response.json();
    if (["NoRoute", "NoSegment"].includes(payload.code)) return { status: "no-route" };
    const route = payload.routes?.[0];
    const coordinates = route?.geometry?.coordinates;
    if (!response.ok || payload.code !== "Ok" || !Number.isFinite(route?.duration) || route.duration < 0
      || !Number.isFinite(route.distance) || route.distance < 0 || route.geometry?.type !== "LineString"
      || !Array.isArray(coordinates) || coordinates.length < 2 || !coordinates.every(validCommutePoint)) return { status: "unavailable" };
    const minutes = route.duration / 60;
    const distanceKm = route.distance / 1000;
    const result = { status: "ok", minutes, distanceKm, legs: [{ mode: "car", minutes, coordinates }] };
    if (commuteCarCache.size >= 40) commuteCarCache.delete(commuteCarCache.keys().next().value);
    commuteCarCache.set(endpoints, { route: result, expires: Date.now() + 600000 });
    return result;
  } catch {
    signal.throwIfAborted();
    return { status: "unavailable" };
  }
}
