const COMMUTE_ACCESS_RADIUS_KM = 1.5;
const COMMUTE_ACCESS_LIMIT = 8;
const COMMUTE_SNAP_LIMIT_METERS = 180;
const COMMUTE_TRANSFER_MINUTES = 3;
const COMMUTE_MAX_WAIT_MINUTES = 120;
const COMMUTE_WEEKDAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
let commuteDataRequest;

function loadTransitData() {
  commuteDataRequest ??= fetch("./transit-data.json", { signal: AbortSignal.timeout(10000) }).then(async (response) => {
    if (!response.ok) throw new Error("Transit data unavailable");
    const data = await response.json();
    if (!Array.isArray(data.stops)) throw new Error("Invalid transit stops");
    return { ...data, routes: Array.isArray(data.routes) ? data.routes : [] };
  }).catch((error) => {
    commuteDataRequest = undefined;
    throw error;
  });
  return commuteDataRequest;
}

async function loadTransitStops() {
  return (await loadTransitData()).stops;
}

function validCommutePoint(point) {
  return Array.isArray(point) && point.length === 2 && point.every(Number.isFinite)
    && Math.abs(point[0]) <= 180 && Math.abs(point[1]) <= 85;
}

function commutePoint(stop) {
  return [Number(stop.lon), Number(stop.lat)];
}

function commuteClockMinute(value) {
  if (Number.isFinite(value)) return value >= 0 && value < 2880 ? value : null;
  const match = typeof value === "string" && /^(\d{1,2}):([0-5]\d)(?::([0-5]\d))?$/.exec(value);
  if (!match || Number(match[1]) >= 48) return null;
  return Number(match[1]) * 60 + Number(match[2]) + Number(match[3] || 0) / 60;
}

function commuteToday() {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" }).format(new Date());
}

function commuteDateShift(date, days) {
  const day = new Date(date + "T00:00:00Z");
  if (!Number.isFinite(day.getTime()) || day.toISOString().slice(0,10) !== date) return null;
  day.setUTCDate(day.getUTCDate() + days);
  return day.toISOString().slice(0, 10);
}

function commuteKm(a, b) {
  const radians = Math.PI / 180;
  const phi = (b[1] - a[1]) * radians;
  const lambda = (b[0] - a[0]) * radians;
  const sine = Math.sin(phi / 2) ** 2 + Math.cos(a[1] * radians) * Math.cos(b[1] * radians) * Math.sin(lambda / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(Math.min(1, sine)));
}

function commuteServiceRuns(trip, route, data, date) {
  const service = data.calendars?.[trip.serviceId] || {};
  const start = trip.validFrom || service.validFrom || route.validFrom || data.validFrom;
  const end = trip.validUntil || service.validUntil || route.validUntil || data.validUntil;
  if ((start && date < start) || (end && date > end)) return false;
  if ((trip.excludedDates || service.excludedDates || []).includes(date)) return false;
  if ((trip.addedDates || service.addedDates || []).includes(date)) return true;
  const weekday = new Date(date + "T00:00:00Z").getUTCDay();
  const days = trip.serviceDays || service.serviceDays || route.serviceDays || data.serviceDays;
  return Array.isArray(days) && (days.includes(weekday) || days.includes(COMMUTE_WEEKDAYS[weekday]));
}

function commuteServiceTrips(data, date) {
  const dates = [commuteDateShift(date, -1), date, commuteDateShift(date, 1)];
  return data.routes.flatMap(route => {
    if (!Array.isArray(route.stopIds) || !Array.isArray(route.trips)) return [];
    return route.trips.flatMap(trip => {
      if (!Array.isArray(trip.stopTimes) || trip.stopTimes.length !== route.stopIds.length) return [];
      const times = trip.stopTimes.map(commuteClockMinute);
      if (times.filter(time => time !== null).length < 2) return [];
      const defined = times.filter(time => time !== null);
      if (defined.some((time, index) => index && time < defined[index - 1])) return [];
      return dates.flatMap((day, i) => commuteServiceRuns(trip, route, data, day) ?
        [{ route, times: times.map(time => time === null ? null : time + (i - 1) * 1440) }] : []);
    });
  });
}

function nearbyCommuteStops(point, stops, usable) {
  return stops.filter(stop => usable.has(String(stop.id)) && validCommutePoint(commutePoint(stop)))
    .map(stop => ({ stop, km: commuteKm(point, commutePoint(stop)) }))
    .filter(item => item.km <= COMMUTE_ACCESS_RADIUS_KM).sort((a,b) => a.km - b.km)
    .slice(0, COMMUTE_ACCESS_LIMIT).map(item => item.stop);
}

async function commuteWalkMatrix(from, to, starts, ends, signal) {
  const pairs = [...starts.map(stop => ({ from, to: commutePoint(stop) })), ...ends.map(stop => ({ from: commutePoint(stop), to }))];
  const results = await commuteListWalkPairs(pairs.map(pair => ({ ...pair, maxMeters: COMMUTE_LIST_STOP_WALK_METERS })), { signal });
  if (results.some(result => result.status === "unavailable")) return null;
  return {
    access: commuteListStopMinutes(starts, results.slice(0, starts.length)),
    egress: commuteListStopMinutes(ends, results.slice(starts.length)),
  };
}

function commuteTripRides(trips, boarding, minimumTransfer = 0) {
  const arrivals = new Map();
  for (const trip of trips) {
    let boarded;
    const { route, times } = trip;
    for (let index = 0; index < route.stopIds.length; index++) {
      const stopId = String(route.stopIds[index]);
      const minute = times[index];
      if (minute === null) continue;
      if (boarded && minute > boarded.minute && (arrivals.get(stopId)?.minute ?? Infinity) > minute) {
        arrivals.set(stopId, { minute, previous: boarded.ready,
          ride: { route, fromIndex: boarded.index, toIndex: index, boardMinute: boarded.minute, alightMinute: minute,
            waitMinutes: boarded.minute - boarded.ready.minute } });
      }
      const ready = boarding.get(stopId);
      const wait = ready ? minute - ready.minute : -1;
      if (!boarded && wait >= minimumTransfer && wait <= COMMUTE_MAX_WAIT_MINUTES) boarded = { index, minute, ready };
    }
  }
  return arrivals;
}

function decodeCommuteShape(encoded) {
  if (typeof encoded !== "string") return [];
  let index = 0;
  let latitude = 0;
  let longitude = 0;
  const points = [];
  const readDelta = () => {
    let value = 0;
    let shift = 0;
    while (index < encoded.length && shift < 30) {
      const next = encoded.charCodeAt(index++) - 63;
      if (next < 0 || next > 63) return null;
      value |= (next & 31) << shift;
      if (next < 32) return value & 1 ? ~(value >> 1) : value >> 1;
      shift += 5;
    }
    return null;
  };
  while (index < encoded.length) {
    const latitudeDelta = readDelta();
    const longitudeDelta = readDelta();
    if (latitudeDelta === null || longitudeDelta === null) return [];
    latitude += latitudeDelta;
    longitude += longitudeDelta;
    const point = [longitude / 100000, latitude / 100000];
    if (!validCommutePoint(point)) return [];
    points.push(point);
  }
  return points;
}

function documentedCommuteShape(route, fromIndex, toIndex, shapes) {
  if (Array.isArray(route.segmentIds) && shapes) {
    const selected = route.segmentIds.slice(fromIndex,toIndex);
    if (selected.length !== toIndex - fromIndex || selected.some((id,index) => !id && route.segmentMeters?.[fromIndex + index] !== 0)) return [];
    const parts = selected.filter(Boolean).map(id => {
      const value = Array.isArray(shapes) ? shapes[Math.abs(id) - 1] : shapes[Math.abs(id)];
      const shape = decodeCommuteShape(value);
      return id < 0 ? shape.reverse() : shape;
    });
    if (parts.some(part => part.length < 2)) return [];
    if (parts.some((part,index) => index && commuteKm(parts[index - 1].at(-1),part[0]) > .12)) return [];
    return parts.flatMap((part,index) => index && commuteKm(parts[index - 1].at(-1),part[0]) < .001 ? part.slice(1) : part);
  }
  if (Array.isArray(route.geometry) && Array.isArray(route.stopShapeIndices)) {
    const start = route.stopShapeIndices[fromIndex];
    const end = route.stopShapeIndices[toIndex];
    if (Number.isInteger(start) && Number.isInteger(end) && end > start) {
      const shape = route.geometry.slice(start,end + 1);
      if (shape.length > 1 && shape.every(validCommutePoint)) return shape;
    }
  }
  const parts = route.segments;
  if (!Array.isArray(parts)) return [];
  const selected = parts.slice(fromIndex,toIndex);
  if (selected.length !== toIndex - fromIndex || !selected.every(part => Array.isArray(part) && part.length > 1 && part.every(validCommutePoint))) return [];
  return selected.flatMap((part,index) => index ? part.slice(1) : part);
}

function commuteGeometryKm(coordinates) {
  return coordinates.reduce((sum,point,index) => index ? sum + commuteKm(coordinates[index - 1],point) : sum,0);
}

function commuteBusDistance(route, fromIndex, toIndex, coordinates) {
  const meters = route.segmentMeters?.slice(fromIndex,toIndex);
  if (meters?.length === toIndex - fromIndex && meters.every(Number.isFinite)) {
    return meters.reduce((sum,value) => sum + value,0) / 1000;
  }
  return coordinates.length > 1 ? commuteGeometryKm(coordinates) : null;
}

function commuteTotalDistance(access, egress, busLegs) {
  if (busLegs.some(leg => !Number.isFinite(leg.distanceKm))) return null;
  return access.distanceKm + egress.distanceKm + busLegs.reduce((sum,leg) => sum + leg.distanceKm,0);
}

function commutePossibleRides(routes, stops) {
  return routes.flatMap(route => {
    if (!Array.isArray(route.stopIds) || route.stopIds.length < 2) return [];
    const ids = route.stopIds.map(String);
    const cumulativeKm = [0];
    for (let index = 1; index < ids.length; index++) {
      const before = stops.get(ids[index - 1]);
      const after = stops.get(ids[index]);
      const meters = route.segmentMeters?.[index - 1];
      const piece = Number.isFinite(meters) ? [] : documentedCommuteShape(route,index - 1,index);
      const km = Number.isFinite(meters) ? meters / 1000 : piece.length > 1 ? commuteGeometryKm(piece)
        : before && after ? commuteKm(commutePoint(before),commutePoint(after)) : 0;
      cumulativeKm.push(cumulativeKm[index - 1] + km);
    }
    return [{ route, ids, cumulativeKm }];
  });
}

function bestPublishedCommutePath(routes, stops, walk) {
  const patterns = commutePossibleRides(routes,stops);
  let best;
  const evaluate = (starts, transferred = false) => {
    const reachable = new Map();
    for (const pattern of patterns) {
      let boarding;
      for (let index = 0; index < pattern.ids.length; index++) {
        const id = pattern.ids[index];
        const cumulative = pattern.cumulativeKm[index];
        if (boarding && id !== boarding.id && cumulative > pattern.cumulativeKm[boarding.index]) {
          const score = boarding.score + 3 * cumulative;
          const ride = { route: pattern.route, fromIndex: boarding.index, toIndex: index };
          if ((reachable.get(id)?.score ?? Infinity) > score) {
            const candidate = { score, rides: [...boarding.rides,ride], startId: boarding.startId };
            reachable.set(id,candidate);
            const egress = walk.egress.get(id);
            if (egress != null && (!best || score + egress < best.score)) best = { ...candidate, score:score + egress, endId:id };
          }
        }
        const start = starts.get(id);
        if (!start || (transferred && start.rides[0].route.id === pattern.route.id)) continue;
        // Relative road length only ranks candidate patterns. Travel time is
        // calculated separately after choosing a verified sequence of stops.
        const boardingScore = start.score - 3 * cumulative;
        if (!boarding || boardingScore < boarding.score) boarding = { ...start, id,index,score:boardingScore };
      }
    }
    return reachable;
  };
  const starts = new Map([...walk.access].map(([id,score]) => [id,{score,rides:[],startId:id}]));
  const first = evaluate(starts);
  const transfers = new Map([...first].map(([id,candidate]) => [id,{...candidate,score:candidate.score + 8}]));
  evaluate(transfers,true);
  return best;
}

async function getCommuteAccess(best, stopById, from, to, signal) {
  const board = stopById.get(best.startId);
  const alight = stopById.get(best.endId);
  if (!board || !alight) return null;
  const paths = await Promise.all([
    commuteLocalWalkingRoute(from, commutePoint(board), { signal }),
    commuteLocalWalkingRoute(commutePoint(alight), to, { signal }),
  ]);
  return paths.every(leg => leg.status === "ok") ? paths : null;
}

function commuteBusLeg(ride, stopById, shapes, timed) {
  const { route, fromIndex, toIndex, boardMinute, alightMinute, waitMinutes } = ride;
  const coordinates = documentedCommuteShape(route, fromIndex, toIndex, shapes);
  return {
    mode: "bus", line: route.name || route.id,
    from: stopById.get(String(route.stopIds[fromIndex])), to: stopById.get(String(route.stopIds[toIndex])),
    boardMinute: timed ? boardMinute : null, alightMinute: timed ? alightMinute : null,
    waitMinutes: timed ? waitMinutes : null,
    minutes: Number.isFinite(boardMinute) && Number.isFinite(alightMinute) ? alightMinute - boardMinute : null,
    distanceKm: commuteBusDistance(route, fromIndex, toIndex, coordinates), coordinates,
    stopCount: toIndex - fromIndex + 1,
  };
}

async function commuteBus(from, to, { direction, time, date, signal }) {
  const inbound = direction === "inbound";
  const home = inbound ? to : from;
  const workplace = inbound ? from : to;
  try {
    const results = await commuteListBus([{ id: "route", coordinate: home }], workplace, { direction, time, date, signal, includeJourney: true });
    const { journey, ...summary } = results.get("route");
    if (!journey && summary.status !== "partial") return summary;
    const data = await loadTransitData();
    const stopById = new Map(data.stops.map(stop => [String(stop.id), stop]));
    let path = journey;
    if (!path) {
      const usable = new Set(data.routes.flatMap(route => (route.stopIds || []).map(String)));
      const starts = nearbyCommuteStops(from, data.stops, usable);
      const ends = nearbyCommuteStops(to, data.stops, usable);
      const walk = await commuteWalkMatrix(from, to, starts, ends, signal);
      if (!walk) return { ...summary, status: "unavailable", reason: "walking-connections" };
      path = bestPublishedCommutePath(data.routes, stopById, walk);
      if (!path) return summary;
    }
    const paths = await getCommuteAccess(path, stopById, from, to, signal);
    if (!paths) return { ...summary, status: "unavailable", reason: "walking-connections" };
    const [access, egress] = paths;
    const timed = summary.status === "ok";
    const busLegs = path.rides.map(ride => commuteBusLeg(ride, stopById, data.shapes, timed));
    return { ...summary, departureMinute: timed ? journey.departureMinute : null,
      arrivalMinute: timed ? journey.arrivalMinute : null,
      distanceKm: commuteTotalDistance(access, egress, busLegs), transfers: busLegs.length - 1,
      legs: [...access.legs, ...busLegs, ...egress.legs] };
  } catch {
    if (signal?.aborted) throw signal.reason;
    return { status: "unavailable", reason: "route-data" };
  }
}

async function planCommuteLeg(from, to, { mode = "walk", direction = "outbound", date = commuteToday(), time, signal } = {}) {
  if (!validCommutePoint(from) || !validCommutePoint(to)) return { status: "no-route" };
  const departureMinute = commuteClockMinute(time);
  if (mode === "bus") return commuteBus(from, to, { direction, date, time: departureMinute, signal });
  const result = await commuteLocalWalkingRoute(from, to, { signal });
  if (result.status === "ok" && departureMinute !== null) {
    return { ...result, departureMinute, arrivalMinute: departureMinute + result.minutes };
  }
  return result;
}

async function planCommute({ home, work, departure, returnDeparture, returnNextDay, date = commuteToday(), signal, onResult } = {}) {
  const departureMinute = commuteClockMinute(departure);
  const returnMinute = commuteClockMinute(returnDeparture);
  const returningTomorrow = returnNextDay ?? (returnMinute !== null && departureMinute !== null && returnMinute < departureMinute);
  const directions = [
    { key: "outbound", from: home, to: work, date, time: departure },
    { key: "inbound", from: work, to: home, date: returningTomorrow ? commuteDateShift(date,1) : date, time: returnDeparture },
  ];
  const results = { outbound: {}, inbound: {} };
  await Promise.all(["walk","bus"].flatMap(mode => directions.map(async ({key,from,to,date,time}) => {
    const result = await planCommuteLeg(from,to,{mode,direction:key,date,time,signal});
    results[key][mode] = result;
    onResult?.(key,mode,result);
  })));
  return results;
}
