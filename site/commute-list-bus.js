const COMMUTE_LIST_STOP_WALK_METERS = 2500;
const COMMUTE_LIST_STOP_GRID_DEGREES = 0.025;
const commuteListStopIndexes = new WeakMap();

// Stops between published times have an approximate riding time only, when
// the entire interval has a recorded road distance. Never extrapolate.
function commuteListInterpolateStops(route, times) {
  const result = times.slice();
  let first = -1;
  for (let end = 0; end < times.length; end++) {
    if (times[end] === null) continue;
    if (first >= 0 && end > first + 1) {
      const meters = route.segmentMeters?.slice(first, end);
      const interval = times[end] - times[first];
      if (interval > 0 && meters?.length === end - first &&
        meters.every(value => Number.isFinite(value) && value >= 0)) {
        const total = meters.reduce((sum, value) => sum + value, 0);
        if (total > 0) {
          let distance = 0;
          for (let offset = 0; offset < meters.length - 1; offset++) {
            distance += meters[offset];
            result[first + offset + 1] = times[first] + interval * distance / total;
          }
        }
      }
    }
    first = end;
  }
  return result;
}

function commuteListTimetable(trips, departureMinute, interpolate) {
  return trips.flatMap(({ route, times }) => {
    const timetable = interpolate ? commuteListInterpolateStops(route, times) : times;
    const ids = [];
    const minutes = [];
    const stopIndices = [];
    for (let i = 0; i < timetable.length; i++) {
      if (timetable[i] === null || timetable[i] < departureMinute) continue;
      ids.push(String(route.stopIds[i]));
      minutes.push(timetable[i]);
      stopIndices.push(i);
    }
    return ids.length < 2 ? [] : [{
      route: { id: route.id, name: route.name, stopIds: ids, source: route, stopIndices }, times: minutes,
    }];
  });
}

function commuteListReachableStarts(trips, stops) {
  const reachable = new Set();
  for (const { route, times } of trips) {
    let latestEnd = -Infinity;
    for (let i = times.length - 1; i >= 0; i--) {
      const id = route.stopIds[i];
      if (times[i] < latestEnd) reachable.add(id);
      if (stops.has(id)) latestEnd = Math.max(latestEnd, times[i]);
    }
  }
  return reachable;
}

function commuteListTripIndex(trips) {
  const byStop = new Map();
  for (const [index, trip] of trips.entries()) {
    for (const id of new Set(trip.route.stopIds.slice(0, -1))) {
      if (!byStop.has(id)) byStop.set(id, []);
      byStop.get(id).push(index);
    }
  }
  return { trips, byStop };
}

function commuteListTripRides(index, boarding, transferMinutes) {
  const candidates = new Set();
  for (const id of boarding.keys()) {
    for (const trip of index.byStop.get(id) || []) candidates.add(trip);
    if (candidates.size === index.trips.length) return commuteTripRides(index.trips, boarding, transferMinutes);
  }
  const trips = [...candidates].sort((a, b) => a - b).map(id => index.trips[id]);
  return commuteTripRides(trips, boarding, transferMinutes);
}

function commuteListArrivalMaps(index, minute, access) {
  const ready = new Map([...access].map(([id, walk]) => [id, { minute: minute + walk, stopId: id }]));
  const first = commuteListTripRides(index, ready, 0);
  return [first, commuteListTripRides(index, first, COMMUTE_TRANSFER_MINUTES)];
}

function commuteListArrivalAtHome(arrivals, egress) {
  let best;
  for (const arrivalsByStop of arrivals) {
    for (const [id, walk] of egress) {
      const arrival = arrivalsByStop.get(id);
      if (!arrival || (best && arrival.minute + walk >= best.minute)) continue;
      best = { minute: arrival.minute + walk, arrival, endId: id };
    }
  }
  if (!best) return null;
  const rides = [];
  let current = best.arrival;
  while (current.ride) {
    rides.unshift(current.ride);
    current = current.previous;
  }
  return { ...best, rides, startId: current.stopId };
}

function commuteListStopIndex(data) {
  const cached = commuteListStopIndexes.get(data);
  if (cached) return cached;
  const cells = new Map();
  const usable = new Set(data.routes.flatMap(route => (route.stopIds || []).map(String)));
  for (const [order, stop] of data.stops.entries()) {
    const id = String(stop.id);
    const point = commutePoint(stop);
    if (!usable.has(id) || !validCommutePoint(point)) continue;
    const key = point.map(value => Math.floor(value / COMMUTE_LIST_STOP_GRID_DEGREES)).join(",");
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push({ id, stop, point, order });
  }
  commuteListStopIndexes.set(data, cells);
  return cells;
}

function commuteListNearbyStops(point, cells) {
  const [x, y] = point.map(value => Math.floor(value / COMMUTE_LIST_STOP_GRID_DEGREES));
  const matches = [];
  // At Seocheon's latitude a cell is wider than the access radius, so
  // every nearby stop is in the query cell or one of its eight neighbors.
  for (let column = x - 1; column <= x + 1; column++) {
    for (let row = y - 1; row <= y + 1; row++) {
      for (const item of cells.get(column + "," + row) || []) {
        const km = commuteKm(point, item.point);
        if (km <= COMMUTE_ACCESS_RADIUS_KM) matches.push({ ...item, km });
      }
    }
  }
  return matches.sort((a, b) => a.km - b.km || a.order - b.order);
}

function commuteListCombinedStops(stops, sets) {
  const nearby = new Map();
  for (const ids of sets) {
    let count = 0;
    for (const { id, stop } of stops) {
      if (!ids.has(id)) continue;
      nearby.set(id, stop);
      if (++count === COMMUTE_ACCESS_LIMIT) break;
    }
  }
  return [...nearby.values()];
}

function commuteListStopMinutes(stops, results) {
  return new Map(stops.flatMap((stop, index) =>
    results[index]?.status === "ok" ? [[String(stop.id), results[index].minutes]] : []));
}

function commuteListBusSummary(best, walk, minute, source, estimated, includeJourney) {
  const rideMinutes = best.rides.reduce((total, ride) => total + ride.alightMinute - ride.boardMinute, 0);
  const walkMinutes = walk.access.get(best.startId) + walk.egress.get(best.endId);
  return {
    status: estimated ? "estimate" : "ok",
    reason: estimated ? "interpolated-timetable" : undefined,
    minutes: estimated ? rideMinutes + walkMinutes : best.minute - minute,
    rideMinutes, walkMinutes,
    waitMinutes: estimated ? null : Math.max(0, best.minute - minute - rideMinutes - walkMinutes),
    transfers: best.rides.length - 1,
    source,
    ...(includeJourney && { journey: {
      startId: best.startId,
      endId: best.endId,
      departureMinute: minute,
      arrivalMinute: estimated ? null : best.minute,
      rides: best.rides.map(ride => ({
        route: ride.route.source, fromIndex: ride.route.stopIndices[ride.fromIndex],
        toIndex: ride.route.stopIndices[ride.toIndex],
        boardMinute: ride.boardMinute, alightMinute: ride.alightMinute, waitMinutes: ride.waitMinutes,
      })),
    } }),
  };
}

async function commuteListBus(homes, work, {
  direction = "outbound", date = commuteToday(), time, signal, includeJourney = false,
} = {}) {
  const forAll = (status, reason, source) => new Map(homes.map(home => [home.id, { status, reason, source }]));
  const minute = commuteClockMinute(time);
  if (!validCommutePoint(work) || minute === null || !commuteDateShift(date, 0)) return forAll("unavailable", "conditions");
  if (signal?.aborted) throw signal.reason;
  let data;
  try { data = await loadTransitData(); }
  catch { return forAll("unavailable", "transit-data"); }
  if (signal?.aborted) throw signal.reason;
  const network = data.sources?.find(item => item.id === "chungnam-bis" || item.kind === "routes") || null;
  const source = data.scheduleSource || data.sources?.find(item =>
    item.id === "seocheon-passenger-timetable" || item.kind === "schedule") || network;
  if (!data.routes.length) return forAll("unavailable", "transit-data", source);
  const hasFullSchedule = data.scheduleComplete === true && (!data.validUntil || date <= data.validUntil);
  const unclipped = data.validUntil && date > data.validUntil ? [] : commuteServiceTrips(data, date);
  const scheduled = commuteListTimetable(unclipped, minute, false);
  const estimated = commuteListTimetable(unclipped, minute, true);
  const datedTrips = [scheduled, estimated];
  const indexes = datedTrips.map(commuteListTripIndex);
  const inbound = direction === "inbound";
  const stopIndex = commuteListStopIndex(data);
  const nearWork = commuteListNearbyStops(work, stopIndex);
  if (!nearWork.length) return forAll("no-route", "nearby-stops", network);

  const fixedStopIds = datedTrips.map(trips => new Set(trips.flatMap(({ route }) => inbound ?
    route.stopIds.slice(0, -1) : route.stopIds.slice(1))));
  const fixedStops = commuteListCombinedStops(nearWork, fixedStopIds);
  const toFootPair = (point, stop, fromStop) => {
    const stopPoint = commutePoint(stop);
    return { from: fromStop ? stopPoint : point, to: fromStop ? point : stopPoint, maxMeters: COMMUTE_LIST_STOP_WALK_METERS };
  };
  const fixedFoot = await commuteListWalkPairs(fixedStops.map(stop => toFootPair(work, stop, !inbound)), { signal });
  if (signal?.aborted) throw signal.reason;
  const fixed = commuteListStopMinutes(fixedStops, fixedFoot);
  const fixedUnavailable = fixedFoot.some(result => result.status === "unavailable");
  if (!fixed.size && fixedUnavailable) return forAll("unavailable", "walking-connections", source);

  const arrivals = inbound ? indexes.map(index => commuteListArrivalMaps(index, minute, fixed)) : [];
  const variableStopIds = datedTrips.map((trips, index) => {
    if (inbound) return new Set(arrivals[index].flatMap(byStop => [...byStop.keys()]));
    const direct = commuteListReachableStarts(trips, fixed);
    return new Set([...direct, ...commuteListReachableStarts(trips, direct)]);
  });
  const outcomes = new Map();
  const pairs = [];
  const pending = [];
  let updatedAt = performance.now();
  for (const home of homes) {
    if (performance.now() - updatedAt > 14) {
      await new Promise(resolve => setTimeout(resolve, 0));
      if (signal?.aborted) throw signal.reason;
      updatedAt = performance.now();
    }
    const point = home.coordinate;
    const nearby = validCommutePoint(point) ? commuteListNearbyStops(point, stopIndex) : [];
    if (!nearby.length) {
      outcomes.set(home.id, { status: "no-route", reason: "nearby-stops", source: network });
      continue;
    }
    const stops = commuteListCombinedStops(nearby, variableStopIds);
    pending.push({ id: home.id, stops, first: pairs.length });
    pairs.push(...stops.map(stop => toFootPair(point, stop, inbound)));
  }
  const allFoot = await commuteListWalkPairs(pairs, { signal });
  if (signal?.aborted) throw signal.reason;
  updatedAt = performance.now();
  for (const { id, stops, first } of pending) {
    if (performance.now() - updatedAt > 14) {
      await new Promise(resolve => setTimeout(resolve, 0));
      if (signal?.aborted) throw signal.reason;
      updatedAt = performance.now();
    }
    const foot = allFoot.slice(first, first + stops.length);
    const variable = commuteListStopMinutes(stops, foot);
    const walk = inbound ? { access: fixed, egress: variable } : { access: variable, egress: fixed };
    const bestAt = index => inbound ? commuteListArrivalAtHome(arrivals[index], variable) :
      commuteListArrivalAtHome(commuteListArrivalMaps(indexes[index], minute, variable), fixed);
    const exact = bestAt(0);
    if (exact) {
      outcomes.set(id, commuteListBusSummary(exact, walk, minute, source, false, includeJourney));
      continue;
    }
    const approximate = bestAt(1);
    if (approximate) {
      outcomes.set(id, commuteListBusSummary(approximate, walk, minute, source, true, includeJourney));
      continue;
    }
    outcomes.set(id, fixedUnavailable || foot.some(result => result.status === "unavailable")
      ? { status: "unavailable", reason: "walking-connections", source }
      : { status: hasFullSchedule ? "no-service" : "partial", reason: "timetable", source });
  }
  return outcomes;
}
