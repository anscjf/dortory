const EXPLORER_BOUNDS = [[126.43, 35.975], [126.925, 36.285]];
const EXPLORER_COUNTY_BOUNDS = [[126.49309, 35.99070], [126.87012, 36.19468]];
const EXPLORER_STYLE = "https://tiles.openfreemap.org/styles/liberty";
let explorerMapState = null;
let explorerCamera = null;

function explorerMapMarkup(params = new URLSearchParams(), { application = false } = {}) {
  return '<section class="live-map-panel" aria-label="' +
    (application ? label("근무지 지도", "Bản đồ nơi làm việc") : label("서천군 지도", "Bản đồ Seocheon")) + '">' +
    '<div class="live-map-header">' +
    '<div class="live-map-toolbar"><form id="place-search-form" class="place-search-form" role="search">' +
    '<label class="sr-only" for="place-query">' + label("장소·주소 검색", "Tìm địa điểm hoặc địa chỉ") + '</label>' +
    '<input id="place-query" name="place" type="search" maxlength="180" autocomplete="off" placeholder="' +
    label("서천의 장소·사업장·주소 검색", "Tìm địa điểm, cơ sở hoặc địa chỉ tại Seocheon") + '">' +
    '<button type="submit" aria-label="' + label("장소 검색", "Tìm địa điểm") + '">' +
    (typeof uiIcon === "function" ? uiIcon("search") : "⌕") + '</button></form>' +
    '<div class="place-search-results" role="list" hidden></div></div>' +
    (application ? "" : '<button type="button" class="commute-toggle" data-commute-action="toggle" aria-expanded="false" aria-controls="commute-map-form">' +
    uiIcon("route") + label("출퇴근 경로", "Đường đi làm") + '</button>') + '</div>' +
    (application ? "" : commuteMapMarkup({ finder: params.get("mode") === "commute" })) +
    '<div class="live-map-stage">' +
    '<div id="live-map" class="live-map" tabindex="0" aria-label="' + label("상세 지도", "Bản đồ chi tiết") + '"></div>' +
    '<div class="map-view-buttons" role="group" aria-label="' + label("지도 보기 방식", "Chế độ bản đồ") + '">' +
    '<button type="button" data-live-map-view="2d" aria-pressed="true">2D</button>' +
    '<button type="button" data-live-map-view="3d" aria-pressed="false">3D</button></div>' +
    (application ? "" : '<div class="commute-map-prompt" data-commute-map-prompt hidden><span role="status"></span>' +
    '<button type="button" data-commute-action="cancel-pick">' + label("취소", "Hủy") + '</button></div>') +
    '<div class="live-map-fallback" hidden><p>' + label("상세 지도를 불러오는 중입니다.", "Đang tải bản đồ chi tiết.") + '</p>' +
    '<button type="button" data-live-map-action="reload">' + label("다시 불러오기", "Tải lại") + '</button></div></div>' +
    '<div class="live-map-bottom"><button type="button" data-live-map-action="county">' +
    label("서천군 전체", "Toàn huyện Seocheon") + '</button><span data-live-map-status role="status"></span></div>' +
    (application ? "" : '<div class="commute-results" data-commute-results hidden aria-live="polite"></div>') + '</section>';
}

function disposeExplorerMap() {
  if (!explorerMapState) return;
  const state = explorerMapState;
  explorerMapState = null;
  state.search?.abort();
  if (state.commute) {
    for (const entry of Object.values(state.commute.entries)) entry.request?.abort();
    state.commute.draft.active = "";
  }
  if (state.commute?.request) {
    state.commute.request.abort();
    state.commute.draft.results = null;
  }
  if (state.commute) cancelCommuteCarRequests(state);
  state.observer?.disconnect();
  state.paneSwitch?.remove();
  state.grid?.classList.remove("has-explorer-map", "is-explorer-map-view", "is-explorer-list-view", "is-map-focused");
  if (state.map) {
    explorerCamera = {
      center: state.map.getCenter().toArray(),
      zoom: state.map.getZoom(),
      pitch: state.map.getPitch(),
      bearing: state.map.getBearing(),
    };
    state.map.remove();
  }
}

function setupExplorerPaneSwitch(state) {
  const grid = state.panel.closest(".workspace-grid");
  if (!grid || !grid.querySelector("#workspace-panel")) return;
  state.grid = grid;
  grid.classList.add("has-explorer-map");
  grid.classList.toggle("is-map-focused", state.params.get("mode") === "map");
  const toolbar = document.createElement("div");
  toolbar.className = "explorer-pane-switch";
  toolbar.setAttribute("role", "group");
  toolbar.setAttribute("aria-label", label("검색 결과 보기", "Xem kết quả tìm kiếm"));
  const panes = state.options.intent === "application" ?
    [["list", "신청서", "Đơn đăng ký"], ["map", "근무지 지도", "Bản đồ nơi làm việc"]] :
    [["map", "지도", "Bản đồ"], ["list", "목록", "Danh sách"]];
  for (const [pane, ko, vi] of panes) {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.explorerPane = pane;
    button.setAttribute("aria-controls", pane === "map" ? "workspace-map" : "workspace-panel");
    button.textContent = label(ko, vi);
    button.addEventListener("click", () => setExplorerPane(state, pane));
    toolbar.append(button);
  }
  state.paneSwitch = toolbar;
  grid.prepend(toolbar);
  setExplorerPane(state, state.params.get("view") === "list" ? "list" :
    state.params.get("view") === "map" || (state.options.intent !== "application" && state.params.get("mode") === "map") ? "map" : "list");
}

function setExplorerPane(state, pane) {
  if (!state.grid) return;
  const mapView = pane === "map";
  state.grid.classList.toggle("is-explorer-map-view", mapView);
  state.grid.classList.toggle("is-explorer-list-view", !mapView);
  for (const button of state.paneSwitch.querySelectorAll("button")) {
    button.setAttribute("aria-pressed", String(button.dataset.explorerPane === pane));
  }
  if (mapView) requestAnimationFrame(() => {
    if (explorerMapState === state) state.map?.resize();
  });
}

function validMapPoint(point) {
  return Array.isArray(point) && point.length === 2 && point.every(Number.isFinite) &&
    Math.abs(point[0]) <= 180 && Math.abs(point[1]) <= 85;
}

function mapPointFor(item) {
  const point = item?.coordinate || item?.point || [item?.lon, item?.lat];
  return validMapPoint(point) ? point : null;
}

function mapStatus(state, message) {
  const target = state.panel.querySelector("[data-live-map-status]");
  if (target) target.textContent = message;
}

function locationRoute(path, point, additions = {}) {
  return "#" + dashboardRoute(path, {
    ...additions,
    ...(path === "/apply" ? { workLon: point[0].toFixed(6), workLat: point[1].toFixed(6) }
      : { lon: point[0].toFixed(6), lat: point[1].toFixed(6) }),
  });
}

function closestWorkArea(point) {
  return Object.entries(MAP_WORK).map(([area, coordinate]) => ({ area, distance: distanceKm(point, coordinate) }))
    .sort((a, b) => a.distance - b.distance)[0]?.area || "janghang";
}

function locationPopup(point, title = "", additions = {}, state = null) {
  const content = document.createElement("div");
  content.className = "map-place-popup";
  const heading = document.createElement("h3");
  heading.textContent = title || label("선택한 위치", "Vị trí đã chọn");
  const coordinates = document.createElement("p");
  coordinates.className = "map-place-coordinates";
  coordinates.textContent = point[1].toFixed(5) + ", " + point[0].toFixed(5);
  const links = document.createElement("div");
  links.className = "map-place-actions";
  if (state?.options.intent === "application") {
    const select = document.createElement("button");
    select.type = "button";
    select.dataset.mapSelectWorkplace = "true";
    select.textContent = label("이 위치를 근무지로 선택", "Chọn vị trí này làm nơi làm việc");
    select.addEventListener("click", () => {
      if (explorerMapState !== state || typeof state.options.onSelectLocation !== "function") return;
      const selection = {
        point: [...point], name: title || label("지도에서 선택한 위치", "Vị trí đã chọn trên bản đồ"),
        workplaceId: additions.id || additions.workplaceId || "",
        area: additions.area || additions.workArea || closestWorkArea(point), sourceUrl: additions.sourceUrl || "",
      };
      if (state.options.onSelectLocation(selection) === false) return;
      select.textContent = label("근무지로 선택했어요", "Đã chọn nơi làm việc");
      select.setAttribute("aria-pressed", "true");
      mapStatus(state, label("신청서에 근무 위치를 반영했습니다.", "Đã cập nhật nơi làm việc trong đơn đăng ký."));
    });
    links.append(select);
  } else {
    const radius = document.createElement("a");
    radius.href = locationRoute("/dashboard", point, { mode: "radius", radius: "3" });
    radius.textContent = label("이 위치 주변 집 찾기", "Tìm nhà gần vị trí này");
    const application = document.createElement("a");
    application.href = locationRoute("/apply", point, { area: additions.area || additions.workArea || closestWorkArea(point), workplace: title });
    application.textContent = label("여기서 일해요", "Tôi làm việc tại đây");
    if (state?.commute) {
      for (const [role, caption] of [["home", label("집 위치로 선택", "Chọn làm vị trí nhà")],
        ["work", label("근무지로 선택", "Chọn làm nơi làm việc")]]) {
        const usePoint = document.createElement("button");
        usePoint.type = "button";
        usePoint.textContent = caption;
        usePoint.addEventListener("click", () => setCommutePoint(state, point, title, role));
        links.append(usePoint);
      }
    }
    links.append(radius, application);
  }
  content.append(heading, coordinates, links);
  if (additions.sourceUrl && /^https?:\/\//.test(additions.sourceUrl)) {
    const source = document.createElement("a");
    source.href = additions.sourceUrl;
    source.target = "_blank";
    source.rel = "noopener";
    source.className = "map-place-source";
    source.textContent = label("출처", "Nguồn") + " ↗";
    content.append(source);
  }
  return content;
}

function selectExplorerLocation(state, point, title = "", { fly = true, popup = true, ...additions } = {}) {
  if (explorerMapState !== state || !validMapPoint(point)) return;
  const role = state.commute?.draft.active;
  if (popup && setCommutePoint(state, point, title, role)) {
    if (fly && state.commute.draft.points[role]?.point.every((value, index) => value === point[index])) {
      state.map.easeTo({center: point, zoom: Math.max(state.map.getZoom(), 13.5), duration: 400});
    }
    return;
  }
  state.selection?.remove();
  state.selectionPopup?.remove();
  state.selection = new maplibregl.Marker({ color: "#2b5fd9", scale: .83 })
    .setLngLat(point).addTo(state.map);
  if (popup) {
    state.selectionPopup = new maplibregl.Popup({ offset: 23, maxWidth: "280px", closeOnClick: false })
      .setLngLat(point).setDOMContent(locationPopup(point, title, additions, state)).addTo(state.map);
  }
  if (fly) state.map.flyTo({ center: point, zoom: Math.max(state.map.getZoom(), 14.3), duration: 650 });
  mapStatus(state, title || label("선택한 위치", "Vị trí đã chọn"));
}

function addExplorerMarkers(state) {
  const rows = state.options.intent !== "application" && typeof explorerRows === "function" ? explorerRows(state.params) : [];
  const homes = rows.filter((home) => mapPointFor(home));
  state.homesById = new Map(homes.map((home) => [String(home.id), home]));
  state.housingCount = homes.length;
  if (homes.length > 60) addHousingClusterLayer(state, homes);
  else for (const home of homes) {
    const coordinate = mapPointFor(home);
    if (!coordinate) continue;
    const element = document.createElement("button");
    element.type = "button";
    element.className = "live-housing-marker" + (state.params.get("candidate") === home.id ? " is-selected" : "");
    element.title = home.name;
    element.setAttribute("aria-label", home.name);
    element.addEventListener("click", (event) => {
      event.stopPropagation();
      selectExplorerHome(state, home);
    });
    const marker = new maplibregl.Marker({ element, anchor: "center" }).setLngLat(coordinate).addTo(state.map);
    state.markers.push(marker);
  }
  const selected = state.homesById.get(state.params.get("candidate"));
  if (selected) selectExplorerHome(state, selected, { fly: true });
  for (const station of typeof publicLocations === "object" ? publicLocations.stations || [] : []) {
    const coordinate = mapPointFor(station);
    if (!coordinate) continue;
    const element = document.createElement("button");
    element.type = "button";
    element.className = "live-station-marker";
    element.textContent = "▣";
    element.title = station.name;
    element.setAttribute("aria-label", station.name);
    element.addEventListener("click", (event) => {
      event.stopPropagation();
      selectExplorerLocation(state, coordinate, station.name, { sourceUrl: station.sourceUrl });
    });
    state.markers.push(new maplibregl.Marker({ element, anchor: "center" }).setLngLat(coordinate).addTo(state.map));
  }
  const workplaces = state.options.workplaces || Object.entries(WORK_AREAS).map(([id, title]) => ({
    id, name: localize(title), point: MAP_WORK[id], area: id,
  }));
  if (workplaces.length > 80) {
    addWorkplaceClusterLayer(state, workplaces);
    return;
  }
  for (const workplace of workplaces) {
    const coordinate = mapPointFor(workplace);
    if (!coordinate) continue;
    const element = document.createElement("button");
    element.type = "button";
    element.className = "live-work-marker";
    element.title = workplace.name;
    element.setAttribute("aria-label", workplace.name);
    element.addEventListener("click", (event) => {
      event.stopPropagation();
      selectExplorerLocation(state, coordinate, workplace.name, workplace);
    });
    state.markers.push(new maplibregl.Marker({ element, anchor: "center" }).setLngLat(coordinate).addTo(state.map));
  }
}

function housingMapSource(home) {
  const source = home.sourceUrl || home.sourceLink || (typeof home.source === "string" ? home.source : home.source?.url);
  return typeof source === "string" && /^https?:\/\//.test(source) ? source : "";
}

function housingExplorerPopup(home, params, state) {
  const content = document.createElement("div");
  content.className = "map-place-popup map-housing-popup";
  const buildingRecord = home.type === "building-stock" || home.type === "아파트 현황";
  if (home.verified || !buildingRecord) {
    const badge = document.createElement("span");
    badge.className = "map-housing-badge" + (home.verified ? " is-verified" : "");
    badge.textContent = housingRecordLabel(home);
    content.append(badge);
  }
  const title = document.createElement("h3");
  title.textContent = home.name;
  const address = document.createElement("p");
  address.textContent = housingDisplayAddress(home);
  const query = new URLSearchParams(params);
  query.set("candidate", home.id);
  query.set("view", "list");
  const link = document.createElement("a");
  link.className = "map-home-consult";
  link.href = "#/dashboard?" + query.toString();
  link.textContent = label("주거 정보 보기", "Xem thông tin nhà ở");
  const actions = document.createElement("div");
  actions.className = "map-place-actions";
  actions.append(link);
  const useHome = document.createElement("button");
  useHome.type = "button";
  useHome.className = "map-home-consult";
  useHome.textContent = label("집 위치로 선택", "Chọn làm vị trí nhà");
  useHome.addEventListener("click", () => setCommutePoint(state, mapPointFor(home), home.name, "home"));
  if (state.commute) actions.append(useHome);
  content.append(title, address, actions);
  if (typeof housingMedia === "function") {
    const media = document.createElement("template");
    media.innerHTML = housingMedia(home, {context:"map", recordSource:housingMapSource(home)});
    if (media.content.firstElementChild) content.append(media.content.firstElementChild);
  }
  return content;
}

function selectExplorerHome(state, home, { fly = false } = {}) {
  const coordinate = mapPointFor(home);
  if (explorerMapState !== state || !coordinate) return;
  if (!fly && setCommutePoint(state, coordinate, home.name)) return;
  state.selection?.remove();
  state.selectionPopup?.remove();
  const element = document.createElement("button");
  element.type = "button";
  element.className = "live-housing-marker is-selected";
  element.setAttribute("aria-label", home.name);
  element.title = home.name;
  element.addEventListener("click", (event) => {
    event.stopPropagation();
    state.selectionPopup?.addTo(state.map);
  });
  state.selection = new maplibregl.Marker({ element, anchor: "center" }).setLngLat(coordinate).addTo(state.map);
  state.selectionPopup = new maplibregl.Popup({ offset: 13, maxWidth: "300px", closeOnClick: false })
    .setLngLat(coordinate).setDOMContent(housingExplorerPopup(home, state.params, state)).addTo(state.map);
  if (fly) state.map.easeTo({ center: coordinate, zoom: Math.max(state.map.getZoom(), 14), duration: 350 });
  mapStatus(state, home.name);
}

function addHousingClusterLayer(state, homes) {
  const features = homes.map((home) => ({
    type: "Feature", geometry: { type: "Point", coordinates: mapPointFor(home) },
    properties: { id: String(home.id), verified: home.verified === true,
      commercial: home.subtype === "commercial-upper-floor" || home.propertyCategory === "상가" },
  }));
  state.map.addSource("dortory-housing", {
    type: "geojson", data: { type: "FeatureCollection", features },
    cluster: true, clusterMaxZoom: 15, clusterRadius: 42,
  });
  state.map.addLayer({
    id: "dortory-home-clusters", type: "circle", source: "dortory-housing", filter: ["has", "point_count"],
    paint: { "circle-color": "#396c7b", "circle-radius": ["step", ["get", "point_count"], 13, 30, 16, 100, 19],
      "circle-opacity": .9, "circle-stroke-color": "#fff", "circle-stroke-width": 1.5 },
  });
  state.map.addLayer({
    id: "dortory-home-count", type: "symbol", source: "dortory-housing", filter: ["has", "point_count"],
    layout: { "text-field": ["get", "point_count_abbreviated"], "text-font": ["Noto Sans Regular"], "text-size": 12 },
    paint: { "text-color": "#fff" },
  });
  state.map.addLayer({
    id: "dortory-home-points", type: "circle", source: "dortory-housing", filter: ["!", ["has", "point_count"]],
    paint: { "circle-color": ["case", ["get", "commercial"], "#a97a57", ["get", "verified"], "#295f75", "#6b929d"],
      "circle-radius": ["interpolate", ["linear"], ["zoom"], 9, 3, 15, 4, 18, 5],
      "circle-opacity": .92, "circle-stroke-color": "#fff", "circle-stroke-width": 1.4 },
  });
  state.map.on("click", "dortory-home-clusters", async (event) => {
    const feature = event.features?.[0];
    if (!feature) return;
    try {
      const zoom = await state.map.getSource("dortory-housing").getClusterExpansionZoom(feature.properties.cluster_id);
      if (explorerMapState === state) state.map.easeTo({ center: feature.geometry.coordinates, zoom, duration: 450 });
    } catch { /* The map can be replaced while the worker resolves the cluster. */ }
  });
  state.map.on("click", "dortory-home-points", (event) => {
    const home = state.homesById.get(String(event.features?.[0]?.properties.id));
    if (home) selectExplorerHome(state, home);
  });
  for (const layer of ["dortory-home-clusters", "dortory-home-points"]) {
    state.map.on("mouseenter", layer, () => { state.map.getCanvas().style.cursor = "pointer"; });
    state.map.on("mouseleave", layer, () => { state.map.getCanvas().style.cursor = ""; });
  }
}

function addWorkplaceClusterLayer(state, workplaces) {
  const features = workplaces.flatMap((place) => {
    const coordinate = mapPointFor(place);
    return coordinate ? [{
      type: "Feature", geometry: { type: "Point", coordinates: coordinate },
      properties: { id: place.id || "", name: place.name || "", area: place.area || place.workArea || "", sourceUrl: place.sourceUrl || "", category: place.category || "" },
    }] : [];
  });
  state.map.addSource("dortory-workplaces", {
    type: "geojson", data: { type: "FeatureCollection", features },
    cluster: true, clusterMaxZoom: 13, clusterRadius: 32,
  });
  state.map.addLayer({
    id: "dortory-work-clusters", type: "circle", source: "dortory-workplaces", filter: ["has", "point_count"],
    paint: { "circle-color": "#8b6648", "circle-radius": ["step", ["get", "point_count"], 12, 30, 15, 100, 18],
      "circle-opacity": .88, "circle-stroke-color": "#fff", "circle-stroke-width": 1.5 },
  });
  state.map.addLayer({
    id: "dortory-work-count", type: "symbol", source: "dortory-workplaces", filter: ["has", "point_count"],
    layout: { "text-field": ["get", "point_count_abbreviated"], "text-font": ["Noto Sans Regular"], "text-size": 11 },
    paint: { "text-color": "#fff" },
  });
  state.map.addLayer({
    id: "dortory-work-points", type: "circle", source: "dortory-workplaces", filter: ["!", ["has", "point_count"]],
    paint: { "circle-color": "#a17353", "circle-radius": ["interpolate", ["linear"], ["zoom"], 9, 3, 16, 4.5],
      "circle-opacity": .9, "circle-stroke-color": "#fff", "circle-stroke-width": 1.4 },
  });
  state.map.on("click", "dortory-work-clusters", async (event) => {
    const feature = event.features?.[0];
    if (!feature) return;
    const zoom = await state.map.getSource("dortory-workplaces").getClusterExpansionZoom(feature.properties.cluster_id);
    if (explorerMapState === state) state.map.easeTo({ center: feature.geometry.coordinates, zoom, duration: 450 });
  });
  state.map.on("click", "dortory-work-points", (event) => {
    const feature = event.features?.[0];
    if (feature) selectExplorerLocation(state, feature.geometry.coordinates, feature.properties.name, feature.properties);
  });
  for (const layer of ["dortory-work-clusters", "dortory-work-points"]) {
    state.map.on("mouseenter", layer, () => { state.map.getCanvas().style.cursor = "pointer"; });
    state.map.on("mouseleave", layer, () => { state.map.getCanvas().style.cursor = ""; });
  }
}

function radiusGeometry(point, radius) {
  const latRadians = point[1] * Math.PI / 180;
  const ring = [];
  for (let i = 0; i <= 72; i++) {
    const angle = i * Math.PI * 2 / 72;
    ring.push([point[0] + Math.cos(angle) * radius / (111.32 * Math.cos(latRadians)),
      point[1] + Math.sin(angle) * radius / 111.32]);
  }
  return { type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [ring] } };
}

function showSearchRadius(state) {
  if (!["radius","station"].includes(state.params.get("mode"))) return;
  const point = transportHubPoint(state.params);
  if (!validMapPoint(point)) return;
  const [lon, lat] = point;
  const radius = transportHubRadius(state.params);
  state.map.addSource("dortory-search-radius", { type: "geojson", data: radiusGeometry([lon, lat], radius) });
  state.map.addLayer({ id: "dortory-search-radius-fill", type: "fill", source: "dortory-search-radius",
    paint: { "fill-color": "#2b5fd9", "fill-opacity": .07 } });
  state.map.addLayer({ id: "dortory-search-radius-line", type: "line", source: "dortory-search-radius",
    paint: { "line-color": "#2b5fd9", "line-opacity": .6, "line-width": 1.5, "line-dasharray": [3, 2] } });
  const hub = selectedTransportHub(state.params);
  selectExplorerLocation(state, [lon, lat], hub?.name || label("거리 검색 기준점", "Điểm mốc tìm kiếm"), { popup: false, fly: false });
  state.map.fitBounds([[lon-radius/90,lat-radius/111],[lon+radius/90,lat+radius/111]], { padding: 50, duration: 0 });
}

function addExplorerCountyBoundary(map) {
  const source = "dortory-county-boundary";
  if (map.getSource(source)) return;
  map.addSource(source, {
    type: "geojson",
    data: "./seocheon-boundary.json",
    maxzoom: 16,
    attribution: '<a href="https://github.com/vuski/admdongkor/tree/d5d5a821c8de6cc337d47eeca604d7af76271c9b/ver20261001">SGIS · admdongkor</a>',
  });
  const before = map.getStyle().layers.find((layer) => layer.type === "symbol")?.id;
  const area = ["==", ["get", "role"], "area"];
  map.addLayer({ id: "dortory-county-wash", type: "fill", source, filter: area,
    paint: { "fill-color": "#47785d", "fill-opacity": ["interpolate", ["linear"], ["zoom"], 7, .10, 11, .06, 15, .025] } }, before);
  const rounded = { "line-cap": "round", "line-join": "round" };
  map.addLayer({ id: "dortory-county-outline-halo", type: "line", source, filter: area, layout: rounded,
    paint: { "line-color": "#fffdf8", "line-opacity": .97, "line-width": ["interpolate", ["linear"], ["zoom"], 7, 4.4, 12, 5.4, 17, 7.1] } }, before);
  map.addLayer({ id: "dortory-county-outline", type: "line", source, filter: area, layout: rounded,
    paint: { "line-color": "#265849", "line-opacity": .96, "line-width": ["interpolate", ["linear"], ["zoom"], 7, 2.1, 12, 3, 17, 4.1] } }, before);
  map.addLayer({ id: "dortory-county-label", type: "symbol", source,
    filter: ["==", ["get", "role"], "label"], minzoom: 8, maxzoom: 13,
    layout: { "text-field": label("서천군", "Huyện Seocheon"), "text-font": ["Noto Sans Bold"],
      "text-size": ["interpolate", ["linear"], ["zoom"], 8, 14, 12, 19] },
    paint: { "text-color": "#265849", "text-halo-color": "#fffdf8", "text-halo-width": 2.1 } }, before);
}

function styleExplorerBasemap(map) {
  const fills = {
    park: "#e0e9d8",
    landuse_residential: "#ebe8dd",
    landcover_wood: "#dbe6d3",
    landcover_grass: "#e3ebda",
    landuse_pitch: "#dce8d6",
    landuse_track: "#dce8d6",
    landuse_cemetery: "#e4e9d9",
    landuse_hospital: "#eee9e2",
    landuse_school: "#ece8d9",
    landcover_sand: "#eee5cf",
    water: "#cbdfe2",
  };
  const poiZoom = { poi_r1: 16.3, poi_r7: 17.2, poi_r20: 18.3, poi_transit: 14.8 };
  const placeName = uiLanguage === "ko"
    ? ["coalesce", ["get", "name:ko"], ["get", "name:nonlatin"], ["get", "name"], ["get", "name:latin"]]
    : ["coalesce", ["get", "name_en"], ["get", "name:latin"], ["get", "name"]];
  for (const layer of map.getStyle().layers) {
    const id = layer.id;
    if (id === "background") map.setPaintProperty(id, "background-color", "#f3f1e9");
    if (layer.type === "fill" && Object.hasOwn(fills, id)) map.setPaintProperty(id, "fill-color", fills[id]);
    if (id === "park_outline") map.setPaintProperty(id, "line-color", "#becdb2");
    if (layer["source-layer"] === "waterway" && layer.type === "line") map.setPaintProperty(id, "line-color", "#a9c9cf");
    if (layer["source-layer"] === "building") {
      if (layer.type === "fill") {
        map.setPaintProperty(id, "fill-color", "#dacbb8");
        map.setPaintProperty(id, "fill-outline-color", "#ac9b86");
      } else if (layer.type === "fill-extrusion") {
        map.setPaintProperty(id, "fill-extrusion-color", "#cbbba8");
        map.setPaintProperty(id, "fill-extrusion-opacity", .92);
      }
    }
    if (layer["source-layer"] === "transportation" && layer.type === "line") {
      styleExplorerStreet(map, id);
    }
    if (layer.type !== "symbol") continue;
    if (Object.hasOwn(poiZoom, id)) map.setLayerZoomRange(id, poiZoom[id], 24);
    if (layer.layout?.["text-field"] && /^(label_|highway-name-|water|poi_|airport)/.test(id)) {
      map.setLayoutProperty(id, "text-field", placeName);
      if (id.startsWith("highway-name-")) {
        map.setPaintProperty(id, "text-color", "#514b42");
        map.setPaintProperty(id, "text-halo-color", "#fffdf7");
        map.setPaintProperty(id, "text-halo-width", 1.35);
      }
    }
  }
}

function styleExplorerStreet(map, id) {
  const casing = id.endsWith("_casing");
  if (id.includes("_rail")) {
    map.setPaintProperty(id, "line-color", "#8f9696");
    return;
  }
  if (id.includes("_path_pedestrian")) {
    map.setPaintProperty(id, "line-color", casing ? "#f8f5ec" : "#7c8277");
    map.setPaintProperty(id, "line-width",
      ["interpolate", ["linear"], ["zoom"], 14, casing ? 2.1 : 1, 18, casing ? 4.1 : 1.9, 20, casing ? 5.5 : 2.6]);
    if (!casing) map.setPaintProperty(id, "line-dasharray", [1.4, 1.3]);
    return;
  }
  const highway = /_(motorway|trunk_primary)/.test(id);
  const mainStreet = /_(secondary_tertiary|link)/.test(id);
  const localStreet = /_(minor|street|service_track)/.test(id);
  if (!(highway || mainStreet || localStreet)) return;
  const color = highway ? (casing ? "#ba9a68" : "#f0d6a2") :
    mainStreet ? (casing ? "#b8aa8c" : "#f6e7c6") : casing ? "#aaa79c" : "#fffdfa";
  map.setPaintProperty(id, "line-color", color);
  if (localStreet && !id.startsWith("tunnel_")) {
    const service = id.includes("_service_track");
    map.setPaintProperty(id, "line-width", service
      ? ["interpolate", ["linear"], ["zoom"], 13.5, 0, 15, casing ? 1.8 : 1, 17, casing ? 4 : 2.8, 20, casing ? 9 : 7]
      : ["interpolate", ["linear"], ["zoom"], 12, 0, 14, casing ? 3.4 : 2.2, 16, casing ? 6.6 : 4.9, 20, casing ? 18 : 16]);
  }
}

function applyExplorerView(state, dimension) {
  if (!state.loaded) return;
  const threeDimensional = dimension === "3d";
  if (threeDimensional && !state.map.getSource("dortory-terrain")) {
    state.map.addSource("dortory-terrain", {
      type: "raster-dem", tiles: ["https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"],
      tileSize: 256, maxzoom: 15, encoding: "terrarium",
      attribution: 'Terrain &copy; <a href="https://registry.opendata.aws/terrain-tiles/">Mapzen / AWS Open Data</a>',
    });
  }
  state.map.setTerrain(threeDimensional ? { source: "dortory-terrain", exaggeration: 1.2 } : null);
  for (const layer of state.map.getStyle().layers) {
    if (layer["source-layer"] !== "building") continue;
    // Liberty switches to extrusions at zoom 14. Extend the footprints when those extrusions are off.
    if (layer.type === "fill") state.map.setLayerZoomRange(layer.id, 13, threeDimensional ? 14 : 24);
    if (layer.type === "fill-extrusion") state.map.setLayoutProperty(layer.id, "visibility", threeDimensional ? "visible" : "none");
  }
  state.map.easeTo({ pitch: threeDimensional ? 58 : 0, bearing: threeDimensional ? -16 : 0, duration: 650 });
  for (const button of state.panel.querySelectorAll("[data-live-map-view]")) {
    button.setAttribute("aria-pressed", String(button.dataset.liveMapView === dimension));
  }
  state.dimension = dimension;
}

async function findExplorerPlaces(query, signal) {
  const request = new URL("https://nominatim.openstreetmap.org/search");
  request.search = new URLSearchParams({
    q: query, format: "jsonv2", addressdetails: "1", limit: "5", countrycodes: "kr",
    viewbox: "126.43,36.285,126.925,35.975", bounded: "1", "accept-language": "ko,en",
  });
  const response = await fetch(request, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]), referrerPolicy: "strict-origin-when-cross-origin",
  });
  if (!response.ok) throw new Error("search");
  return (await response.json()).filter(place => typeof place.display_name === "string" && validMapPoint([Number(place.lon), Number(place.lat)]));
}

async function searchExplorerPlace(state, form) {
  const query = form.elements.place.value.trim();
  if (query.length < 2) {
    form.elements.place.focus();
    return;
  }
  state.search?.abort();
  const search = new AbortController();
  state.search = search;
  const button = form.querySelector("button");
  const resultList = state.panel.querySelector(".place-search-results");
  button.disabled = true;
  resultList.hidden = true;
  mapStatus(state, label("장소를 찾는 중", "Đang tìm địa điểm"));
  try {
    const results = await findExplorerPlaces(query, search.signal);
    if (explorerMapState !== state || state.search !== search) return;
    resultList.replaceChildren();
    if (!results.length) {
      const message = document.createElement("p");
      message.textContent = label("일치하는 장소가 없습니다. 주소나 건물 이름을 바꿔 검색하세요.", "Không tìm thấy địa điểm. Thử địa chỉ hoặc tên khác.");
      resultList.append(message);
    }
    for (const place of results) {
      const item = document.createElement("button");
      item.type = "button";
      item.className = "place-search-result";
      item.setAttribute("role", "listitem");
      const name = document.createElement("strong");
      name.textContent = place.name || place.display_name.split(",")[0];
      const address = document.createElement("span");
      address.textContent = place.display_name;
      item.append(name,address);
      item.addEventListener("click", () => {
        resultList.hidden = true;
        selectExplorerLocation(state, [Number(place.lon),Number(place.lat)], name.textContent);
      });
      resultList.append(item);
    }
    resultList.hidden = false;
    mapStatus(state, label("장소 검색 결과", "Kết quả tìm địa điểm"));
  } catch (error) {
    if (error.name !== "AbortError") mapStatus(state, label("장소 검색을 다시 시도해 주세요.", "Vui lòng thử tìm địa điểm lại."));
  } finally {
    if (button.isConnected && state.search === search) button.disabled = false;
  }
}

function initExplorerMap(container = document.getElementById("live-map"), params = readRoute().params, options = {}) {
  if (!container) {
    if (explorerMapState && !explorerMapState.container.isConnected) disposeExplorerMap();
    return null;
  }
  if (explorerMapState?.container === container) return explorerMapState.map;
  disposeExplorerMap();
  const panel = container.closest(".live-map-panel");
  if (!panel) return null;
  const state = { container, panel, params: new URLSearchParams(params), options, markers: [], loaded: false, dimension: "2d" };
  explorerMapState = state;
  setupExplorerPaneSwitch(state);
  initCommuteMap(state);
  if (!window.maplibregl) {
    panel.querySelector(".live-map-fallback").hidden = false;
    return null;
  }
  try {
    state.map = new maplibregl.Map({
      container, style: EXPLORER_STYLE, center: [126.675,36.092], zoom: 10.5,
      ...(explorerCamera || {}), pitch: 0, bearing: 0,
      minZoom: 5, maxZoom: 20, maxPitch: 75, renderWorldCopies: false,
      scrollZoom: true, cooperativeGestures: !matchMedia("(any-pointer: fine)").matches,
      attributionControl: false, canvasContextAttributes: { antialias: true },
      locale: {
        "NavigationControl.ZoomIn": label("확대", "Phóng to"),
        "NavigationControl.ZoomOut": label("축소", "Thu nhỏ"),
        "NavigationControl.ResetBearing": label("북쪽으로", "Hướng Bắc"),
        "GeolocateControl.FindMyLocation": label("내 위치", "Vị trí của tôi"),
        "GeolocateControl.LocationNotAvailable": label("위치를 확인할 수 없습니다.", "Không xác định được vị trí."),
        "CooperativeGesturesHandler.MobileHelpText": label("두 손가락으로 지도를 움직이세요.", "Dùng hai ngón tay để di chuyển bản đồ."),
      },
    });
    state.map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "top-right");
    state.map.addControl(new maplibregl.ScaleControl({ maxWidth: 80, unit: "metric" }), "bottom-left");
    state.map.addControl(new maplibregl.AttributionControl({ compact: true }), "bottom-left");
    const geolocate = new maplibregl.GeolocateControl({
      positionOptions: { enableHighAccuracy: true, timeout: 12000 },
      trackUserLocation: false, showAccuracyCircle: true, showUserLocation: true,
      fitBoundsOptions: { maxZoom: 15 },
    });
    state.map.addControl(geolocate, "top-right");
    geolocate.on("geolocate", (event) => {
      state.currentLocation = [event.coords.longitude,event.coords.latitude];
      if (state.options.intent === "application" || state.commute?.draft.active) {
        selectExplorerLocation(state, state.currentLocation, label("내 위치", "Vị trí của tôi"), { fly: false });
      }
      mapStatus(state, label("내 위치", "Vị trí của tôi"));
    });
    geolocate.on("error", () => mapStatus(state,
      label("위치 권한과 기기의 위치 설정을 확인하세요.", "Kiểm tra quyền vị trí và cài đặt thiết bị.")));
    state.map.on("style.load", () => {
      if (explorerMapState === state) addExplorerCountyBoundary(state.map);
    });
    state.map.on("load", () => {
      if (explorerMapState !== state) return;
      state.loaded = true;
      state.panel.querySelector(".live-map-fallback").hidden = true;
      styleExplorerBasemap(state.map);
      addExplorerCountyBoundary(state.map);
      applyExplorerView(state, "2d");
      if (!explorerCamera) state.map.fitBounds(EXPLORER_COUNTY_BOUNDS, { padding: 26, duration: 0 });
      addExplorerMarkers(state);
      showSearchRadius(state);
      const finder = state.commute?.finder ? state.commute.draft : null;
      updateCommuteMap(state, {fit: Boolean(finder?.points.home)});
      if (finder?.points.work && !finder.points.home) {
        state.map.jumpTo({center: finder.points.work.point, zoom: 12});
      }
    });
    state.map.on("click", (event) => {
      const featureLayers = ["dortory-home-clusters", "dortory-home-points", "dortory-work-clusters", "dortory-work-points"]
        .filter((id) => state.map.getLayer(id));
      if (featureLayers.length && state.map.queryRenderedFeatures(event.point, { layers: featureLayers }).length) return;
      selectExplorerLocation(state, event.lngLat.toArray(), "", { fly: false });
    });
    state.map.on("error", (event) => {
      if (!state.loaded && event.error?.message?.includes("Failed to fetch")) {
        state.panel.querySelector(".live-map-fallback").hidden = false;
      }
    });
    const search = panel.querySelector("#place-search-form");
    search.addEventListener("submit", (event) => {
      event.preventDefault();
      event.stopPropagation();
      void searchExplorerPlace(state, search);
    });
    panel.addEventListener("click", (event) => {
      const view = event.target.closest("[data-live-map-view]");
      if (view) applyExplorerView(state, view.dataset.liveMapView);
      const action = event.target.closest("[data-live-map-action]")?.dataset.liveMapAction;
      if (action === "county") state.map.fitBounds(EXPLORER_COUNTY_BOUNDS, { padding: 26, duration: 650 });
      if (action === "reload") state.map.setStyle(EXPLORER_STYLE);
    });
    let mapWidth = container.clientWidth;
    state.observer = new ResizeObserver(() => {
      if (explorerMapState !== state) return;
      const width = container.clientWidth;
      const refitRoute = width > 0 && width !== mapWidth && state.commute?.draft.open && state.commute.draft.results;
      mapWidth = width;
      state.map.resize();
      if (refitRoute) updateCommuteMap(state, { fit: true });
    });
    state.observer.observe(container);
    return state.map;
  } catch (error) {
    panel.querySelector(".live-map-fallback").hidden = false;
    mapStatus(state, label("이 브라우저에서 상세 지도를 열지 못했습니다.", "Không mở được bản đồ chi tiết trên trình duyệt này."));
    return null;
  }
}
