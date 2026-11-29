const COMMUTE_FOOT_GRID_METERS = 200;
const COMMUTE_FOOT_METERS_PER_MINUTE = 75;
const COMMUTE_FOOT_CACHE_LIMIT = 10000;
const COMMUTE_LIST_NO_WALK = Object.freeze({ status: "no-route" });
const COMMUTE_LIST_WALK_UNAVAILABLE = Object.freeze({ status: "unavailable" });
const commuteListWalkCache = new Map();
let commuteFootNetworkRequest;

function loadCommuteFootNetwork() {
  commuteFootNetworkRequest ??= fetch("./commute-foot-network.json", { signal: AbortSignal.timeout(10000) })
    .then(async response => {
      if (!response.ok) throw new Error("Pedestrian network unavailable");
      return decodeCommuteFootNetwork(await response.json());
    }).catch(error => {
      commuteFootNetworkRequest = undefined;
      throw error;
    });
  return commuteFootNetworkRequest;
}

function commuteFootDecoder(encoded) {
  const bytes = atob(encoded);
  let cursor = 0;
  function unsigned() {
    let value = 0;
    for (let shift = 0; shift < 32 && cursor < bytes.length; shift += 7) {
      const byte = bytes.charCodeAt(cursor++);
      value |= (byte & 127) << shift;
      if (byte < 128) return value >>> 0;
    }
    throw new Error("Invalid pedestrian network encoding");
  }
  return { unsigned, signed: () => { const value = unsigned(); return (value >>> 1) ^ -(value & 1); } };
}

function commuteFootGridKey(x, y) {
  return x + "," + y;
}

function indexCommuteFootSegment(grid, segment) {
  const { x, y, dx, dy } = segment;
  const floor = value => Math.floor(value / COMMUTE_FOOT_GRID_METERS);
  for (let col = floor(Math.min(x, x + dx)); col <= floor(Math.max(x, x + dx)); col++) {
    for (let row = floor(Math.min(y, y + dy)); row <= floor(Math.max(y, y + dy)); row++) {
      const key = commuteFootGridKey(col, row);
      if (!grid.has(key)) grid.set(key, []);
      grid.get(key).push(segment);
    }
  }
}

function decodeCommuteFootNetwork(data) {
  if (data.version !== 1 || !Number.isInteger(data.nodeCount) || !Number.isInteger(data.edgeCount)) {
    throw new Error("Invalid pedestrian network version");
  }
  const pointReader = commuteFootDecoder(data.nodes);
  const xs = new Int32Array(data.nodeCount);
  const ys = new Int32Array(data.nodeCount);
  let x = 0;
  let y = 0;
  for (let i = 0; i < data.nodeCount; i++) {
    x += pointReader.signed();
    y += pointReader.signed();
    xs[i] = x;
    ys[i] = y;
  }
  const reader = commuteFootDecoder(data.edges);
  const edges = [];
  const forward = Array.from(xs, () => []);
  const reverse = Array.from(xs, () => []);
  const grid = new Map();
  const [mx, my] = data.metersPerUnit;
  let a = 0;
  for (let id = 0; id < data.edgeCount; id++) {
    a += reader.unsigned();
    const packed = reader.unsigned();
    const b = a + (packed >>> 2);
    const mode = packed & 3;
    const bendCount = reader.unsigned();
    let x = xs[a];
    let y = ys[a];
    const edge = { a, b, mode, meters: 0, segments: [] };
    for (let bend = 0; bend <= bendCount; bend++) {
      const nextX = bend === bendCount ? xs[b] : x + reader.signed();
      const nextY = bend === bendCount ? ys[b] : y + reader.signed();
      const dx = (nextX - x) * mx;
      const dy = (nextY - y) * my;
      const squared = dx * dx + dy * dy;
      const meters = Math.max(0, Math.round(Math.sqrt(squared)) + reader.signed());
      const segment = { id, x: x * mx, y: y * my, dx, dy, squared, meters, before: edge.meters };
      edge.segments.push(segment);
      indexCommuteFootSegment(grid, segment);
      edge.meters += meters;
      x = nextX;
      y = nextY;
    }
    edges.push(edge);
    if (mode & 1) {
      forward[a].push({ node: b, edge });
      reverse[b].push({ node: a, edge });
    }
    if (mode & 2) {
      forward[b].push({ node: a, edge });
      reverse[a].push({ node: b, edge });
    }
  }
  const source = { name: data.source, url: data.attribution, date: data.date };
  return { source, origin: data.origin, scale: data.scale, metersPerUnit: data.metersPerUnit,
    edges, forward, reverse, grid, snaps: new Map() };
}

function commuteListPointKey(point) {
  return point.map(value => value.toFixed(6)).join(",");
}

function setCommuteFootCache(cache, key, result) {
  if (cache.size >= COMMUTE_FOOT_CACHE_LIMIT) cache.delete(cache.keys().next().value);
  cache.set(key, result);
}

function commuteFootSnap(network, coordinate, key) {
  if (network.snaps.has(key)) return network.snaps.get(key);
  const x = (coordinate[0] * network.scale - network.origin[0]) * network.metersPerUnit[0];
  const y = (coordinate[1] * network.scale - network.origin[1]) * network.metersPerUnit[1];
  const floor = position => Math.floor(position / COMMUTE_FOOT_GRID_METERS);
  const limit = COMMUTE_SNAP_LIMIT_METERS;
  let bestSquare = limit ** 2;
  let nearest = null;
  for (let col = floor(x - limit); col <= floor(x + limit); col++) {
    for (let row = floor(y - limit); row <= floor(y + limit); row++) {
      for (const segment of network.grid.get(commuteFootGridKey(col, row)) || []) {
        const offsetX = x - segment.x;
        const offsetY = y - segment.y;
        const fraction = segment.squared ? Math.max(0, Math.min(1,
          (offsetX * segment.dx + offsetY * segment.dy) / segment.squared)) : 0;
        const square = (offsetX - fraction * segment.dx) ** 2 + (offsetY - fraction * segment.dy) ** 2;
        if (square >= bestSquare) continue;
        bestSquare = square;
        nearest = { id: segment.id, along: segment.before + fraction * segment.meters,
          x: segment.x + fraction * segment.dx, y: segment.y + fraction * segment.dy };
      }
    }
  }
  if (nearest) nearest.distance = Math.sqrt(bestSquare);
  setCommuteFootCache(network.snaps, key, nearest);
  return nearest;
}

function commuteFootAnchors(network, snap, reverse) {
  const { a, b, mode, meters } = network.edges[snap.id];
  const fromA = reverse ? 1 : 2;
  const fromB = reverse ? 2 : 1;
  const ends = [];
  if (mode & fromA || snap.along === 0) ends.push({ node: a, meters: snap.along, along: 0 });
  if (mode & fromB || snap.along === meters) ends.push({ node: b, meters: meters - snap.along, along: meters });
  return ends;
}

// A binary heap keeps sparse graph searches proportional to reachable junctions.
function commuteFootQueue() {
  const heap = [];
  return {
    get length() { return heap.length; },
    push(entry) {
      let index = heap.length;
      heap.push(entry);
      while (index > 0) {
        const parent = (index - 1) >> 1;
        if (heap[parent].meters <= entry.meters) break;
        heap[index] = heap[parent];
        index = parent;
      }
      heap[index] = entry;
    },
    pop() {
      const root = heap[0];
      const last = heap.pop();
      if (!heap.length) return root;
      let index = 0;
      for (let child = 1; child < heap.length; child = index * 2 + 1) {
        if (child + 1 < heap.length && heap[child + 1].meters < heap[child].meters) child++;
        if (last.meters <= heap[child].meters) break;
        heap[index] = heap[child];
        index = child;
      }
      heap[index] = last;
      return root;
    },
  };
}

function commuteFootSearch(network, start, reverse, limit, distances, trail) {
  const graph = reverse ? network.reverse : network.forward;
  distances.fill(Infinity);
  const queue = commuteFootQueue();
  for (const entry of commuteFootAnchors(network, start, reverse)) {
    if (entry.meters >= distances[entry.node] || entry.meters > limit) continue;
    distances[entry.node] = entry.meters;
    if (trail) trail[entry.node] = { along: entry.along };
    queue.push(entry);
  }
  while (queue.length) {
    const { node, meters } = queue.pop();
    if (meters !== distances[node]) continue;
    for (const link of graph[node]) {
      const added = meters + link.edge.meters;
      if (added >= distances[link.node] || added > limit) continue;
      distances[link.node] = added;
      if (trail) trail[link.node] = { node, edge: link.edge };
      queue.push({ node: link.node, meters: added });
    }
  }
}

function commuteFootFinish(network, start, end, reverse, distances) {
  let meters = Infinity;
  let anchor = null;
  if (start.id === end.id) {
    const step = end.along - start.along;
    const forward = reverse ? step < 0 : step > 0;
    if (step === 0 || (network.edges[start.id].mode & (forward ? 1 : 2))) meters = Math.abs(step);
  }
  for (const entry of commuteFootAnchors(network, end, !reverse)) {
    const candidate = distances[entry.node] + entry.meters;
    if (candidate < meters) {
      meters = candidate;
      anchor = entry;
    }
  }
  return { meters: meters + start.distance + end.distance, anchor };
}

function commuteFootLimit(result, maxMeters) {
  return result.status === "ok" && Number.isFinite(maxMeters) && result.distanceKm > maxMeters / 1000
    ? COMMUTE_LIST_NO_WALK : result;
}

async function commuteListWalkPairs(pairs, { signal, onBatch } = {}) {
  signal?.throwIfAborted();
  const results = new Array(pairs.length);
  const pending = new Map();
  const ready = [];
  function setResult(index, result, updates) {
    const limited = commuteFootLimit(result, pairs[index].maxMeters);
    results[index] = limited;
    updates.push({ index, result: limited });
  }
  for (const [index, pair] of pairs.entries()) {
    const { from, to } = pair;
    if (!validCommutePoint(from) || !validCommutePoint(to)) {
      setResult(index, COMMUTE_LIST_NO_WALK, ready);
      continue;
    }
    if (commuteKm(from, to) < .003) {
      setResult(index, { status: "ok", minutes: 0, distanceKm: 0 }, ready);
      continue;
    }
    const fromKey = commuteListPointKey(from);
    const toKey = commuteListPointKey(to);
    const key = fromKey + ";" + toKey;
    const cached = commuteListWalkCache.get(key);
    const maxMeters = Number.isFinite(pair.maxMeters) ? pair.maxMeters : Infinity;
    const duplicate = pending.get(key);
    if (cached) setResult(index, cached, ready);
    else if (duplicate) {
      duplicate.indices.push(index);
      duplicate.maxMeters = Math.max(duplicate.maxMeters, maxMeters);
    } else pending.set(key, { key, from, to, fromKey, toKey, maxMeters, indices: [index] });
  }
  if (ready.length) onBatch?.(ready);
  if (!pending.size) return results;

  let network;
  try { network = await loadCommuteFootNetwork(); }
  catch {
    signal?.throwIfAborted();
    const unavailable = [];
    for (const { indices } of pending.values()) {
      for (const index of indices) setResult(index, COMMUTE_LIST_WALK_UNAVAILABLE, unavailable);
    }
    onBatch?.(unavailable);
    return results;
  }
  signal?.throwIfAborted();
  const reverse = new Set([...pending.values()].map(pair => pair.toKey)).size <
    new Set([...pending.values()].map(pair => pair.fromKey)).size;
  const groups = new Map();
  const disconnected = [];
  for (const pair of pending.values()) {
    const from = commuteFootSnap(network, pair.from, pair.fromKey);
    const to = commuteFootSnap(network, pair.to, pair.toKey);
    if (!from || !to) {
      setCommuteFootCache(commuteListWalkCache, pair.key, COMMUTE_LIST_NO_WALK);
      for (const index of pair.indices) setResult(index, COMMUTE_LIST_NO_WALK, disconnected);
      continue;
    }
    const start = reverse ? to : from;
    const end = reverse ? from : to;
    if (!groups.has(start)) groups.set(start, []);
    groups.get(start).push({ pair, end });
  }
  if (disconnected.length) onBatch?.(disconnected);

  const distances = new Float64Array(network.forward.length);
  let updates = [];
  let startTime = performance.now();
  for (const [start, destinations] of groups) {
    const limit = destinations.reduce((maximum, { pair }) => Math.max(maximum, pair.maxMeters), 0);
    commuteFootSearch(network, start, reverse, limit, distances);
    for (const { pair, end } of destinations) {
      const { meters } = commuteFootFinish(network, start, end, reverse, distances);
      const result = Number.isFinite(meters) ? { status: "ok", minutes: meters / COMMUTE_FOOT_METERS_PER_MINUTE,
        distanceKm: meters / 1000, source: network.source } : COMMUTE_LIST_NO_WALK;
      if (result.status === "ok" || limit === Infinity) setCommuteFootCache(commuteListWalkCache, pair.key, result);
      for (const index of pair.indices) setResult(index, result, updates);
    }
    if (performance.now() - startTime > 10) {
      onBatch?.(updates);
      updates = [];
      await new Promise(resolve => setTimeout(resolve, 0));
      signal?.throwIfAborted();
      startTime = performance.now();
    }
  }
  if (updates.length) onBatch?.(updates);
  return results;
}

async function commuteListWalk(homes, work, { direction = "outbound", signal, onResult } = {}) {
  const pairs = homes.map(({ coordinate }) => direction === "inbound" ? { from: work, to: coordinate } : { from: coordinate, to: work });
  const rows = await commuteListWalkPairs(pairs, {
    signal,
    onBatch: updates => {
      for (const { index, result } of updates) onResult?.(homes[index].id, result);
    },
  });
  return new Map(homes.map(({ id }, index) => [id, rows[index]]));
}

function commuteFootGeoJSON(network, point) {
  return [
    (network.origin[0] + point.x / network.metersPerUnit[0]) / network.scale,
    (network.origin[1] + point.y / network.metersPerUnit[1]) / network.scale,
  ];
}

function commuteFootEdgePoints(edge, start, end) {
  const low = Math.min(start, end);
  const high = Math.max(start, end);
  const points = edge.segments.filter(segment => segment.before >= low && segment.before <= high);
  if (high === edge.meters) {
    const last = edge.segments.at(-1);
    points.push({ x: last.x + last.dx, y: last.y + last.dy });
  }
  return start <= end ? points : points.reverse();
}

async function commuteLocalWalkingRoute(from, to, { signal } = {}) {
  signal?.throwIfAborted();
  if (!validCommutePoint(from) || !validCommutePoint(to)) return COMMUTE_LIST_NO_WALK;
  let network;
  try { network = await loadCommuteFootNetwork(); }
  catch {
    signal?.throwIfAborted();
    return COMMUTE_LIST_WALK_UNAVAILABLE;
  }
  signal?.throwIfAborted();
  if (commuteKm(from, to) < .003) {
    return { status: "ok", minutes: 0, distanceKm: 0, legs: [], source: network.source };
  }
  const start = commuteFootSnap(network, from, commuteListPointKey(from));
  const end = commuteFootSnap(network, to, commuteListPointKey(to));
  if (!start || !end) return COMMUTE_LIST_NO_WALK;

  const distances = new Float64Array(network.forward.length);
  const trail = new Array(distances.length);
  commuteFootSearch(network, start, false, Infinity, distances, trail);
  const { meters, anchor } = commuteFootFinish(network, start, end, false, distances);
  if (!Number.isFinite(meters)) return COMMUTE_LIST_NO_WALK;

  const sections = [];
  if (anchor) {
    sections.push(commuteFootEdgePoints(network.edges[end.id], anchor.along, end.along));
    let current = anchor.node;
    while (trail[current].edge) {
      const { node, edge } = trail[current];
      sections.push(commuteFootEdgePoints(edge, node === edge.a ? 0 : edge.meters, node === edge.a ? edge.meters : 0));
      current = node;
    }
    sections.push(commuteFootEdgePoints(network.edges[start.id], start.along, trail[current].along));
    sections.reverse();
  } else {
    sections.push(commuteFootEdgePoints(network.edges[start.id], start.along, end.along));
  }
  const coordinates = [from, ...[start, ...sections.flat(), end].map(point => commuteFootGeoJSON(network, point)), to]
    .filter((point, index, all) => !index || point[0] !== all[index - 1][0] || point[1] !== all[index - 1][1]);
  const minutes = meters / COMMUTE_FOOT_METERS_PER_MINUTE;
  const distanceKm = meters / 1000;
  return { status: "ok", minutes, distanceKm, source: network.source,
    legs: [{ mode: "walk", minutes, distanceKm, coordinates }] };
}
