const HOUSING_FIT_ROUTE_LIMIT = 24;
const HOUSING_FIT_ROUTE_CACHE_LIMIT = 512;
const housingFitRouteCache = new Map();
const housingFitRouteModes = { public: ["walk", "bus"], walk: ["walk"], bus: ["bus"], car: [] };
const housingFitRouteStatuses = new Set(["ok", "estimate", "partial", "no-service", "no-route", "unavailable"]);

function housingFitRoutePoint(home) {
  if (!home || home.coordinatePrecision === "area-center" || home.coordinateSource?.precision === "area-center") return null;
  if (validCommutePoint(home.coordinate)) return home.coordinate;
  const point = typeof catalogHomePoint === "function" ? catalogHomePoint(home) : null;
  return validCommutePoint(point) ? point : null;
}

function housingFitRouteMetric(result, mode) {
  if (!housingFitRouteStatuses.has(result?.status)
      || (["ok", "estimate"].includes(result.status) && (!Number.isFinite(result.minutes) || result.minutes < 0))) {
    return { status: "unavailable", reason: "route-data", retryable: true };
  }
  if (result.status === "no-route") {
    // A graph that cannot snap or connect a point does not establish absence of real routes.
    const coverage = mode === "walk" ? "walking-coverage" : mode === "car" ? "driving-coverage"
      : result.reason === "nearby-stops" ? "route-coverage" : null;
    if (coverage) return { ...result, status: "unavailable", reason: coverage };
  }
  if (result.status === "unavailable") {
    const reason = result.reason || (mode === "walk" ? "walking-network" : "route-data");
    return { ...result, reason, retryable: reason !== "conditions" };
  }
  return result;
}

function housingFitBusMetric(result, date, data) {
  const { journey, ...metric } = housingFitRouteMetric(result, "bus");
  const fullCalendar = data?.scheduleComplete === true
    && (!data.validFrom || date >= data.validFrom) && (!data.validUntil || date <= data.validUntil);
  if (metric.status === "partial" || (metric.status === "no-service" && !fullCalendar)) {
    return { ...metric, status: "partial", reason: "timetable-unverified" };
  }
  if (metric.status !== "ok" || !journey) return metric;
  const firstRide = journey.rides?.[0];
  const lastRide = journey.rides?.at(-1);
  const stopId = journey.startId;
  const stop = data?.stops?.find(item => String(item.id) === String(stopId));
  const boardingLine = firstRide?.route?.name;
  return {
    ...metric,
    ...(Number.isFinite(journey.departureMinute) && { departureMinute: journey.departureMinute }),
    ...(Number.isFinite(journey.arrivalMinute) && { arrivalMinute: journey.arrivalMinute }),
    ...(Number.isFinite(firstRide?.boardMinute) && { boardMinute: firstRide.boardMinute }),
    ...(Number.isFinite(lastRide?.alightMinute) && { alightMinute: lastRide.alightMinute }),
    ...(typeof boardingLine === "string" && boardingLine && { boardingLine }),
    ...(typeof stopId === "string" && stopId && { boardingStopId: stopId }),
    ...(typeof stop?.name === "string" && stop.name && { boardingStop: stop.name }),
  };
}

function housingFitRoutePointKey(coordinate) {
  return coordinate.map(value => value.toFixed(6)).join(",");
}

function housingFitCacheRoute(key, metric) {
  if (metric.status === "unavailable" || housingFitRouteCache.has(key)) return;
  if (housingFitRouteCache.size >= HOUSING_FIT_ROUTE_CACHE_LIMIT) {
    housingFitRouteCache.delete(housingFitRouteCache.keys().next().value);
  }
  housingFitRouteCache.set(key, metric);
}

async function housingFitRouteBatch(homes, work, results, { mode, direction, date, time, signal }) {
  signal?.throwIfAborted();
  const hasWork = validCommutePoint(work);
  const canRoute = hasWork && (mode === "walk" || time !== null);
  const prefix = canRoute ? [mode, direction, mode === "bus" ? date : "", mode === "bus" ? time : "", housingFitRoutePointKey(work)].join("|") : "";
  const pending = new Map();
  for (const home of homes) {
    const leg = results.get(home.id)[direction];
    if (!canRoute || !home.coordinate) {
      leg[mode] = { status: "unavailable", date, reason: !hasWork ? "work-location" : !home.coordinate ? "home-location" : "time-required" };
      continue;
    }
    const key = prefix + "|" + housingFitRoutePointKey(home.coordinate);
    const cached = housingFitRouteCache.get(key);
    if (cached) {
      leg[mode] = { ...cached, date };
      continue;
    }
    if (!pending.has(key)) pending.set(key, []);
    pending.get(key).push(home);
  }
  if (!pending.size) return;

  const representatives = [...pending.values()].map(group => group[0]);
  let metrics;
  let transit;
  try {
    metrics = mode === "walk"
      ? await commuteListWalk(representatives, work, { direction, signal })
      : await commuteListBus(representatives, work, { direction, date, time, signal, includeJourney: true });
    if (mode === "bus" && [...metrics.values()].some(metric => metric?.status === "no-service" || metric?.status === "ok" && metric.journey)) {
      signal?.throwIfAborted();
      // The routing engine already loaded and cached this same snapshot.
      transit = await loadTransitData();
    }
  } catch {
    signal?.throwIfAborted();
  }
  signal?.throwIfAborted();
  for (const [key, group] of pending) {
    const result = metrics?.get(group[0].id);
    const metric = mode === "bus" ? housingFitBusMetric(result, date, transit) : housingFitRouteMetric(result, mode);
    housingFitCacheRoute(key, metric);
    for (const home of group) results.get(home.id)[direction][mode] = { ...metric, date };
  }
}

async function loadHousingFitRoutes(homes, workPoint, profile = {}, signal) {
  signal?.throwIfAborted();
  const selected = new Map();
  for (const home of Array.isArray(homes) ? homes : []) {
    if (selected.size >= HOUSING_FIT_ROUTE_LIMIT) break;
    if (typeof home?.id === "string" && home.id && !selected.has(home.id)) {
      selected.set(home.id, { id: home.id, coordinate: housingFitRoutePoint(home) });
    }
  }
  const results = new Map([...selected.keys()].map(id => [id, { outbound: {}, inbound: {} }]));
  const mode = Object.hasOwn(housingFitRouteModes, profile?.mode) ? profile.mode : "public";
  if (!selected.size || !housingFitRouteModes[mode].length) return results;

  const date = typeof profile?.travelDate === "string" && commuteDateShift(profile.travelDate, 0)
    ? profile.travelDate
    : commuteToday();
  const departure = commuteClockMinute(profile?.departAt);
  const returnAt = commuteClockMinute(profile?.returnAt);
  const overnight = typeof profile?.returnNextDay === "boolean" ? profile.returnNextDay
    : departure !== null && returnAt !== null && returnAt < departure;
  const returnDate = overnight ? commuteDateShift(date, 1) : date;
  const candidates = [...selected.values()];
  for (const routeMode of housingFitRouteModes[mode]) {
    await Promise.all([
      housingFitRouteBatch(candidates, workPoint, results, { mode: routeMode, direction: "outbound", date, time: departure, signal }),
      housingFitRouteBatch(candidates, workPoint, results, { mode: routeMode, direction: "inbound", date: returnDate, time: returnAt, signal }),
    ]);
  }
  signal?.throwIfAborted();
  return results;
}

async function loadHousingFitCar(home, workPoint, signal = new AbortController().signal) {
  signal.throwIfAborted();
  const coordinate = housingFitRoutePoint(home);
  if (!coordinate || !validCommutePoint(workPoint)) {
    const metric = { status: "unavailable", reason: !coordinate ? "home-location" : "work-location" };
    return { outbound: { car: metric }, inbound: { car: { ...metric } } };
  }
  const { legs: outboundGeometry, ...outbound } = housingFitRouteMetric(await planCommuteCar(coordinate, workPoint, signal), "car");
  signal.throwIfAborted();
  const { legs: inboundGeometry, ...inbound } = housingFitRouteMetric(await planCommuteCar(workPoint, coordinate, signal), "car");
  signal.throwIfAborted();
  return { outbound: { car: outbound }, inbound: { car: inbound } };
}
