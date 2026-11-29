let publicCatalog = { loading: false, loaded: false, error: "", apartments: [], homes: [], transits: [], green: { listings: [] } };
let publicLocations = { stations: [], areas: [], homes: {} };
let workplaceDirectory = { loaded: false, workplaces: [], sources: [] };
let transportHubStops;
const FALLBACK_RAIL_HUBS = [
  { id: "seocheon", name: "서천역", point: [126.7084727, 36.0821954] },
  { id: "janghang", name: "장항역", point: [126.7153815, 36.0400309] },
  { id: "pangyo", name: "판교역", point: [126.6798745, 36.1556495] },
];
const SEARCH_MODES = {
  recommend: ["맞춤 추천", "Gợi ý phù hợp", "home"],
  station: ["역·교통 거점", "Ga và điểm giao thông", "train"],
  area: ["지역별", "Theo khu vực", "grid"],
  map: ["지도", "Bản đồ", "map"],
  radius: ["거리 범위", "Theo khoảng cách", "radius"],
  commute: ["출퇴근", "Đi làm", "route"],
};

function uiIcon(name, className = "") {
  const paths = {
    train: '<rect x="5" y="3" width="14" height="15" rx="4"/><path d="M5 10h14M9 18l-2 3m8-3 2 3M9 6h6"/><path d="M9 14h.01M15 14h.01"/>',
    grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    map: '<path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3V6Zm6-3v15m6-12v15"/>',
    radius: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3"/><path d="M12 1v3m0 16v3M1 12h3m16 0h3"/>',
    route: '<circle cx="5" cy="6" r="2"/><circle cx="19" cy="18" r="2"/><path d="M7 6h8a4 4 0 0 1 0 8H9a4 4 0 0 0 0 8h8"/>',
    home: '<path d="m3 10 9-7 9 7M5 9v12h14V9M9 21v-8h6v8"/>',
    file: '<path d="M14 3H5v18h14V8l-5-5Zm0 0v5h5M8 12h8M8 16h6"/>',
    search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
    arrow: '<path d="M5 12h14m-6-6 6 6-6 6"/>',
    check: '<path d="m5 12 4 4L19 6"/>',
    heart: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z"/>',
    users: '<circle cx="9" cy="7" r="3"/><path d="M3 21v-3a6 6 0 0 1 12 0v3M16 4a3 3 0 0 1 0 6m2 4a5 5 0 0 1 3 4v3"/>',
  };
  return '<svg class="ui-icon ' + className + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (paths[name] || paths.home) + "</svg>";
}

function searchMode(params) {
  const value = params?.get("mode");
  return Object.hasOwn(SEARCH_MODES, value) ? value : "area";
}

function searchTabs(mode, home = false) {
  return '<nav class="search-mode-tabs" aria-label="' + label("찾는 방법", "Cách tìm") + '">' +
    Object.entries(SEARCH_MODES).map(([key, [ko, vi, icon]]) =>
      '<a href="#' + (home && key !== "recommend" ? "/" : "/dashboard") + "?mode=" + key + '" class="search-mode-tab" data-search-mode="' + key + '"' +
      (mode === key ? ' aria-current="page"' : "") + ">" + uiIcon(icon) + "<span>" +
      (key === "recommend" ? housingFitText("find") : label(ko, vi)) + "</span></a>").join("") + "</nav>";
}

function railHubs() {
  return publicLocations.stations.length ? publicLocations.stations : FALLBACK_RAIL_HUBS;
}

function railHubId(params) {
  return params.get("station") || "seocheon";
}

async function loadTransportHubStops() {
  if (!transportHubStops) transportHubStops = await loadTransitStops();
  return transportHubStops;
}

function selectedTransportHub(params) {
  if (params.get("stationType") === "bus" || params.has("busStop")) {
    return transportHubStops?.find((stop) => stop.id === params.get("busStop")) || null;
  }
  return railHubs().find((station) => station.id === railHubId(params)) || railHubs()[0];
}

function transportHubPoint(params) {
  const point = params.has("lon") && params.has("lat") ? [Number(params.get("lon")), Number(params.get("lat"))] : null;
  return validMapPoint(point) ? point : mapPointFor(selectedTransportHub(params));
}

function transportHubRadius(params) {
  const radius = Number(params.get("radius") || 5);
  return Number.isFinite(radius) && radius > 0 ? Math.min(radius, 30) : 5;
}

function transportHubControl(params) {
  const busMode = params.get("stationType") === "bus" || params.has("busStop");
  const busStop = busMode ? selectedTransportHub(params) : null;
  const railOptions = railHubs().map((station) => '<option value="' + escapeHtml(station.id) + '"' +
    (railHubId(params) === station.id ? " selected" : "") + ">" + escapeHtml(station.name) + "</option>").join("");
  return '<div class="transport-hub-control" data-hub-search><div class="transport-hub-kind" role="group" aria-label="' +
    label("교통 거점 종류", "Loại điểm giao thông") + '">' +
    '<button type="button" data-hub-kind="rail" aria-pressed="' + !busMode + '">' + label("기차역", "Ga tàu") + '</button>' +
    '<button type="button" data-hub-kind="bus" aria-pressed="' + busMode + '">' + label("버스 정류장", "Trạm xe buýt") + '</button></div>' +
    '<input type="hidden" name="stationType" value="' + (busMode ? "bus" : "rail") + '">' +
    '<div class="field transport-hub-rail"' + (busMode ? " hidden" : "") + '><label class="sr-only" for="search-station">' +
    label("기준 역", "Ga làm mốc") + '</label><select name="station" id="search-station"' + (busMode ? " disabled" : "") + '>' + railOptions + '</select></div>' +
    '<div class="field transport-hub-bus"' + (busMode ? "" : " hidden") + '>' +
    '<label class="sr-only" for="search-bus-stop">' + label("정류장 이름·번호", "Tên hoặc mã trạm") + '</label>' +
    '<input id="search-bus-stop" type="text" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="bus-stop-options" autocomplete="off" maxlength="100" placeholder="' +
    label("정류장 이름·번호", "Tên hoặc mã trạm") + '" value="' + escapeHtml(busStop?.name || "") + '"' + (busMode ? " required" : " disabled") + '>' +
    '<input type="hidden" name="busStop" value="' + escapeHtml(busStop?.id || (busMode ? params.get("busStop") || "" : "")) + '"' + (busMode ? "" : " disabled") + '>' +
    '<div class="transport-hub-results" data-hub-results hidden><ul role="listbox" id="bus-stop-options"></ul><p role="status"></p></div>' +
    '</div></div>';
}

function initTransportHubSearch() {
  const control = document.querySelector("[data-hub-search]");
  if (!control || control.dataset.hubReady) return;
  control.dataset.hubReady = "true";
  const form = control.closest("form");
  const rail = control.querySelector(".transport-hub-rail");
  const bus = control.querySelector(".transport-hub-bus");
  const type = form.elements.stationType;
  const stopId = form.elements.busStop;
  const input = bus.querySelector('[role="combobox"]');
  const panel = bus.querySelector("[data-hub-results]");
  const options = panel.querySelector("[role=listbox]");
  const status = panel.querySelector("[role=status]");
  let matches = [];
  let active = -1;
  let loading = false;
  let failed = false;

  function close() {
    panel.hidden = true;
    input.setAttribute("aria-expanded", "false");
    input.removeAttribute("aria-activedescendant");
    active = -1;
  }

  function selectStop(stop) {
    if (!stop) return;
    stopId.value = stop.id;
    input.value = stop.name;
    input.setCustomValidity("");
    close();
  }

  function show() {
    if (type.value !== "bus") return;
    const query = input.value.trim().toLocaleLowerCase().replace(/\s+/g, "");
    const normalize = (value) => String(value || "").toLocaleLowerCase().replace(/\s+/g, "");
    const found = (transportHubStops || []).filter((stop) => [stop.name, stop.number, stop.id].some((value) => normalize(value).includes(query)))
      .sort((first, second) => Number(normalize(second.name) === query) - Number(normalize(first.name) === query));
    matches = found.slice(0, 10);
    active = -1;
    input.removeAttribute("aria-activedescendant");
    options.innerHTML = matches.map((stop, index) => '<li id="bus-stop-option-' + index + '" role="option" aria-selected="false" data-stop-index="' + index + '"><span>' +
      escapeHtml(stop.name) + '</span><small>' + escapeHtml(stop.number || stop.id) + '</small></li>').join("");
    status.textContent = loading ? label("정류장을 불러오는 중", "Đang tải trạm xe buýt")
      : failed ? label("정류장 정보를 불러오지 못했습니다.", "Không tải được dữ liệu trạm.")
      : found.length === 0 ? label("검색된 정류장이 없습니다.", "Không tìm thấy trạm.")
      : found.length > matches.length ? label("정류장 이름이나 번호로 좁혀보세요.", "Thu hẹp theo tên hoặc mã trạm.") : "";
    status.hidden = !status.textContent;
    panel.hidden = false;
    input.setAttribute("aria-expanded", "true");
  }

  async function load() {
    if (loading || transportHubStops) return;
    loading = true;
    failed = false;
    if (!panel.hidden) show();
    try {
      await loadTransportHubStops();
      if (stopId.value && !input.value) {
        const restored = transportHubStops.find((stop) => stop.id === stopId.value);
        if (restored) selectStop(restored);
      }
    } catch {
      failed = true;
    } finally {
      loading = false;
      if (!panel.hidden && input.isConnected) show();
    }
  }

  function setKind(kind, focus = false) {
    const isBus = kind === "bus";
    type.value = isBus ? "bus" : "rail";
    rail.hidden = isBus;
    form.elements.station.disabled = isBus;
    bus.hidden = !isBus;
    input.disabled = !isBus;
    input.required = isBus;
    stopId.disabled = !isBus;
    for (const button of control.querySelectorAll("[data-hub-kind]")) {
      button.setAttribute("aria-pressed", String(button.dataset.hubKind === kind));
    }
    if (isBus) {
      void load();
      if (focus) input.focus();
    } else {
      close();
      if (focus) form.elements.station.focus();
    }
  }

  for (const button of control.querySelectorAll("[data-hub-kind]")) button.addEventListener("click", () => setKind(button.dataset.hubKind, true));
  input.addEventListener("focus", () => { show(); void load(); });
  input.addEventListener("input", () => {
    stopId.value = "";
    input.setCustomValidity(label("검색 결과에서 정류장을 선택해 주세요.", "Chọn trạm trong kết quả tìm kiếm."));
    show();
  });
  input.addEventListener("invalid", show);
  input.addEventListener("keydown", (event) => {
    if (event.key === "Escape") { close(); return; }
    if (event.key === "Enter" && !panel.hidden && matches.length && !stopId.value) {
      event.preventDefault();
      selectStop(matches[active >= 0 ? active : 0]);
      return;
    }
    if (!["ArrowDown", "ArrowUp"].includes(event.key)) return;
    event.preventDefault();
    if (panel.hidden) show();
    if (!matches.length) return;
    active = active < 0 ? (event.key === "ArrowDown" ? 0 : matches.length - 1)
      : (active + (event.key === "ArrowDown" ? 1 : -1) + matches.length) % matches.length;
    Array.from(options.children).forEach((option, index) => option.setAttribute("aria-selected", String(index === active)));
    input.setAttribute("aria-activedescendant", options.children[active].id);
    options.children[active].scrollIntoView({ block: "nearest" });
  });
  options.addEventListener("pointerdown", (event) => event.preventDefault());
  options.addEventListener("click", (event) => {
    const option = event.target.closest("[data-stop-index]");
    if (option) selectStop(matches[Number(option.dataset.stopIndex)]);
  });
  control.addEventListener("focusout", (event) => { if (!control.contains(event.relatedTarget)) close(); });
  form.addEventListener("submit", (event) => {
    if (type.value !== "bus" || transportHubStops?.some((stop) => stop.id === stopId.value)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    input.setCustomValidity(label("검색 결과에서 정류장을 선택해 주세요.", "Chọn trạm trong kết quả tìm kiếm."));
    input.reportValidity();
  });
  setKind(type.value);
}

function searchControls(params = new URLSearchParams(), home = false) {
  const mode = searchMode(params);
  if (mode === "commute") return '<div class="commute-home-entry"><a class="button" href="#/dashboard?mode=commute">' +
    label("근무지 선택하기", "Chọn nơi làm việc") + uiIcon("arrow") + '</a></div>';
  const area = params.get("area") || "";
  const selectedPoint = params.has("lon") && params.has("lat") ? [Number(params.get("lon")), Number(params.get("lat"))] : null;
  const mapCenter = mode === "radius" && validMapPoint(selectedPoint);
  const areas = { "": label("서천군 전체", "Toàn huyện Seocheon"), ...areaOptions(HOME_GROUPS) };
  return '<form id="' + (home ? "home-search-form" : "explore-search-form") + '" class="explore-search-form">' +
    '<input type="hidden" name="mode" value="' + mode + '">' +
    (!home && params.get("saved") === "1" ? '<input type="hidden" name="saved" value="1">' : "") +
    ((mode === "station" || mode === "radius") ?
      (mapCenter ? field(label("지도에서 선택한 위치", "Vị trí đã chọn trên bản đồ"), "search-center",
        '<input id="search-center" value="' + selectedPoint.map(value => value.toFixed(5)).join(", ") + '" readonly>' +
        '<input type="hidden" name="lon" value="' + selectedPoint[0] + '"><input type="hidden" name="lat" value="' + selectedPoint[1] + '">') :
        transportHubControl(params)) +
      field(label("검색 반경", "Bán kính tìm kiếm"), "search-radius",
        select("search-radius", { "1": "1 km", "3": "3 km", "5": "5 km", "10": "10 km" }, params.get("radius") || "5").replace('name="search-radius"', 'name="radius"')) :
        field(label("희망 지역", "Khu vực mong muốn"), "search-area", select("search-area", areas, area).replace('name="search-area"', 'name="area"'))) +
    field(label("이름·주소 검색", "Tìm tên hoặc địa chỉ"), "search-q",
      '<input id="search-q" name="q" type="search" maxlength="120" placeholder="' +
      label("주택명 또는 읍·면", "Tên nhà hoặc khu vực") + '" value="' + escapeHtml(params.get("q") || "") + '">') +
    (home ? "" : housingKindField(params)) +
    '<button class="button" type="submit">' + uiIcon("search") + label("집 찾아보기", "Tìm nhà") + "</button></form>";
}

function renderUserHome(params) {
  return '<div class="home-content"><section class="home-hero wrap">' +
    '<div class="hero-copy"><h1>' + label("서천에서 살 집,<br>출퇴근길까지", "Nhà ở và đường đi làm<br>tại Seocheon") + "</h1>" +
    '<p class="hero-description">' + label("서천에서 일하는 외국인 노동자를 위한 주거 상담입니다. 살 집과 통근편, 입주 서류를 한곳에서 확인하세요.", "Dịch vụ tư vấn cho người lao động nước ngoài tại Seocheon. Xem nhà ở, cách đi làm và hồ sơ vào ở tại đây.") + "</p>" +
    '<a class="button hero-primary" href="#/dashboard">' + label("이용자 화면 열기", "Mở trang người dùng") + uiIcon("arrow") + "</a></div>" +
    '<figure class="hero-photo"><img src="./assets/seocheon-harbor.webp" width="1120" height="630" fetchpriority="high" alt="' +
    label("서천 포구의 해 질 무렵", "Hoàng hôn tại cảng Seocheon") + '"></figure></section>' +
    '<section class="home-search wrap" aria-label="' + label("주거 검색", "Tìm chỗ ở") + '"><div class="home-search-card">' +
    searchTabs(searchMode(params), true) + searchControls(params, true) + "</div></section>" +
    renderHomeHousing() +
    '<footer class="public-footer wrap"><span>dortory · 도토리</span><a href="#/staff">' + label("기관·담당자 업무함", "Dành cho đơn vị và nhân viên") + "</a></footer></div>";
}

async function loadPublicCatalog() {
  if (publicCatalog.loaded || publicCatalog.loading) return;
  publicCatalog.loading = true;
  try {
    const [catalogResult, locationsResult] = await Promise.allSettled([
      fetch("/api/catalog", { signal: AbortSignal.timeout(10000) }).then((response) => {
        if (!response.ok) throw new Error("catalog");
        return response.json();
      }).catch(async () => {
        const fallback = await fetch("./catalog-snapshot.json");
        if (!fallback.ok) throw new Error("catalog");
        return fallback.json();
      }),
      fetch("./catalog-locations.json").then((response) => response.ok ? response.json() : {}),
      readRoute().params.has("busStop") ? loadTransportHubStops() : undefined,
    ]);
    if (catalogResult.status === "rejected") throw catalogResult.reason;
    publicCatalog = { ...publicCatalog, ...catalogResult.value, loading: false, loaded: true, error: "" };
    await loadResearchCatalogs();
    if (locationsResult.status === "fulfilled") publicLocations = { ...publicLocations, ...locationsResult.value };
  } catch {
    publicCatalog.loading = false;
    publicCatalog.error = label("주거 정보를 불러오지 못했습니다.", "Không tải được thông tin nhà ở.");
  }
  const {path, params} = readRoute();
  if (path === "/dashboard" && searchMode(params) === "recommend") refreshHousingFitCatalog();
  else if (["/dashboard", "/compare"].includes(path)) render(false);
  else if (path === "/apply") updateApplicationCatalog();
}

function catalogHomePoint(item) {
  if (item.coordinateSource?.precision !== "area-center" && validMapPoint(item.coordinate)) return item.coordinate;
  const found = publicLocations.homes?.[item.sourceId || item.id];
  return found?.precision === "area-center" ? null : mapPointFor(found);
}

function distanceKm(first, second) {
  const radians = Math.PI / 180;
  const phi = (second[1] - first[1]) * radians;
  const lambda = (second[0] - first[0]) * radians;
  const a = Math.sin(phi / 2) ** 2 + Math.cos(first[1] * radians) * Math.cos(second[1] * radians) * Math.sin(lambda / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function catalogEntries() {
  const checked = (publicCatalog.homes || []).filter((home) => home.ready && home.address).map((home) => ({ ...home, verified: true }));
  const checkedSourceIds = new Set(checked.map((home) => home.sourceId).filter(Boolean));
  const apartments = (publicCatalog.apartments || []).filter((item) => !checkedSourceIds.has(item.id)).map((item) => ({
    ...item, origin: "public", type: "아파트 현황", source: publicCatalog.apartmentSource,
    area: Object.keys(HOUSING_DISTRICTS).find((key) => HOUSING_DISTRICTS[key] === item.region) || "",
  }));
  const vacant = (publicCatalog.green?.listings || []).map((item) => ({
    ...item, origin: "public", listing: true, area: Object.keys(HOUSING_DISTRICTS).find((key) => HOUSING_DISTRICTS[key] === item.region) || "",
  }));
  return [...checked, ...apartments, ...vacant, ...researchedHousing()];
}

function savedHomes() {
  try { return new Set(JSON.parse(stored("dortory-shortlist", "[]"))); }
  catch { return new Set(); }
}

function isPublishedListing(home) {
  return home.listing === true || home.type?.endsWith("-listing") === true;
}

function commuteFinderTarget(params) {
  const workplace = workplaceDirectory.workplaces.find(item => item.id === params.get("workplaceId"));
  if (mapPointFor(workplace)) return { point: mapPointFor(workplace), name: workplace.name };
  if (params.has("workLon") && params.has("workLat")) {
    const point = [Number(params.get("workLon")), Number(params.get("workLat"))];
    if (commutePointInArea(point)) return { point, name: (params.get("workplace") || label("지도에서 찍은 위치", "Vị trí đã chọn trên bản đồ")).slice(0, 160) };
  }
  const area = params.get("work");
  if (!Object.hasOwn(MAP_WORK, area)) return null;
  const name = HOUSING_DISTRICTS[area] || localize(WORK_AREAS[area]);
  return { point: MAP_WORK[area], name: name + " · " + label("권역 중심", "Tâm khu vực") };
}

function commuteFinderControls(params, target) {
  const picker = '<div class="commute-work-picker">' + commuteEndpointMarkup("work", label("근무지", "Nơi làm việc")) + "</div>";
  const recommendation = target && typeof housingFitConditionsHref === "function"
    ? '<a class="text-link commute-fit-link" href="' + escapeHtml(housingFitConditionsHref(params)) + '">' +
      label("이 근무지로 맞춤 추천", "Tìm nhà phù hợp với nơi làm việc này") + '</a>' : "";
  return '<section class="commute-finder">' + picker + recommendation + (target ? commuteListControls(params, target) : "") + '</section>';
}

function cleanCommuteFinderQuery(params) {
  const query = new URLSearchParams(params);
  for (const key of ["minutes", "routeHome", "tool", "q", "area", "workRadius", "page"]) query.delete(key);
  return query;
}

function explorerRows(params) {
  const mode = searchMode(params);
  const query = mode === "commute" ? "" : (params.get("q") || "").trim().toLocaleLowerCase();
  const selectedArea = mode === "commute" ? null : params.get("area");
  const commuteTarget = mode === "commute" ? commuteFinderTarget(params) : null;
  if (mode === "commute" && !commuteTarget) return [];
  const center = commuteTarget?.point || transportHubPoint(params);
  const radius = transportHubRadius(params);
  const shortlist = savedHomes();
  return catalogEntries().flatMap((home) => {
    if (query && ![home.name, home.address, home.region, HOUSING_DISTRICTS[home.area]].join(" ").toLowerCase().includes(query)) return [];
    const kind = params.get("kind");
    if (commuteTarget && home.type === "upper-floor-listing" && kind !== "upper") return [];
    if (kind === "ready" && !home.verified) return [];
    if (kind === "listings" && !isPublishedListing(home)) return [];
    if (kind === "upper" && !recordIsUpperFloor(home)) return [];
    if (kind === "stock" && home.type !== "building-stock") return [];
    if (selectedArea && home.area !== selectedArea) return [];
    if (params.get("saved") === "1" && !shortlist.has(home.id)) return [];
    const coordinate = catalogHomePoint(home);
    const distance = coordinate && center ? distanceKm(coordinate, center) : null;
    if ((mode === "station" || mode === "radius") && (distance === null || distance > radius)) return [];
    if (commuteTarget && distance === null) return [];
    return [{ ...home, coordinate, distance }];
  }).sort((a, b) => (commuteTarget ? a.distance - b.distance : 0) || Number(b.verified) - Number(a.verified)
    || ((mode === "radius" || mode === "station") ? a.distance - b.distance : 0)
    || Number(isPublishedListing(b)) - Number(isPublishedListing(a))
    || a.name.localeCompare(b.name, localeIntl(uiLanguage)));
}

function explorerCard(home, params, commuteScope = null) {
  const selected = params.get("candidate") === home.id;
  const saved = savedHomes().has(home.id);
  const query = new URLSearchParams(params);
  query.set("candidate", home.id);
  const source = typeof home.source === "string" && /^https?:\/\//.test(home.source) ? home.source : home.source?.url;
  const hasHousingCost = home.verified && Number.isSafeInteger(home.rent) && Number.isSafeInteger(home.bills);
  const cost = hasHousingCost ? home.rent + home.bills : null;
  const isCommute = searchMode(params) === "commute";
  const routeQuery = isCommute ? cleanCommuteFinderQuery(params) : null;
  if (routeQuery) {
    routeQuery.set("routeHome", home.id);
    routeQuery.set("view", "map");
  }
  const applyQuery = new URLSearchParams({ home: home.id });
  if (params.get("work")) applyQuery.set("area", params.get("work"));
  for (const key of ["workplaceId", "workplace", "workLon", "workLat"]) if (params.has(key)) applyQuery.set(key, params.get(key));
  const address = housingDisplayAddress(home);
  const name = /^\([\d-]+\)$/.test(home.name) ? address.replace(/^충청남도\s+서천군\s+/, "")
    : home.name.replace(/\s*·\s*OSM\s+\d+$/, "");
  const facts = (!isCommute && home.distance !== null ? "<span>" + uiIcon("radius") + home.distance.toFixed(1) + " km</span>" : "") +
    (home.places ? "<span>" + uiIcon("users") + home.places + label("명", " người") + "</span>" : "");
  return '<article class="housing-card' + (selected ? " is-map-selected" : "") + '" id="catalog-' + escapeHtml(home.id) + '">' +
    '<div class="housing-card-body"><div class="housing-card-top"><span class="catalog-state' + (home.verified ? " is-verified" : "") + '">' +
    housingRecordLabel(home) +
    '</span><button class="save-home' + (saved ? " is-saved" : "") + '" data-action="save-home" data-home="' + escapeHtml(home.id) +
    '" type="button" aria-pressed="' + saved + '" aria-label="' + label("관심 주택 저장", "Lưu nhà quan tâm") + '">' + uiIcon("heart") + "</button></div>" +
    '<h2><a href="#/dashboard?' + escapeHtml(query.toString()) + '">' + escapeHtml(name) + "</a></h2>" +
    '<p class="housing-address">' + escapeHtml(address) + "</p>" +
    (cost !== null ? '<p class="housing-price">' + money(cost) + '<small>' + label("/ 월", "/ tháng") + "</small></p>" : "") +
    (facts ? '<div class="housing-facts">' + facts + '</div>' : "") +
    (commuteScope ? commuteListMetrics(home.id, commuteScope) : "") +
    '<div class="housing-card-actions">' + (isCommute ? '<a class="commute-card-link" href="#/dashboard?' + escapeHtml(routeQuery.toString()) +
      '">' + uiIcon("route") + label("통근 경로", "Tuyến đi làm") + '</a>' : "") +
    '<a class="button button-soft housing-consult" href="#/apply?' + escapeHtml(applyQuery.toString()) + '">' +
    label("이 집 상담하기", "Tư vấn về nhà này") + "</a>" + housingCompareButton(home.id) +
    '</div></div>' + housingMedia(home, { recordSource: source }) + '</article>';
}

function renderPublicExplorer(area, params) {
  const rows = explorerRows(params);
  const mode = searchMode(params);
  const commuteTarget = mode === "commute" ? commuteFinderTarget(params) : null;
  const commute = mode === "commute";
  const heading = '<div class="explorer-heading"><h1>' +
    (commute ? label("근무지 주변 집 찾기", "Tìm nhà gần nơi làm việc") : label("서천에서 집 찾기", "Tìm nhà tại Seocheon")) +
    '</h1></div>';
  const controls = commute ? commuteFinderControls(params, commuteTarget) : searchControls(params);
  if (commute && !commuteTarget) return '<div class="explorer-page">' + heading + searchTabs(mode) + controls + '</div>';
  const pageSize = 30;
  const pages = Math.max(1, Math.ceil(rows.length / pageSize));
  const selectedIndex = rows.findIndex((home) => home.id === params.get("candidate"));
  const page = selectedIndex >= 0 ? Math.floor(selectedIndex / pageSize) + 1
    : Math.min(pages, Math.max(1, Math.trunc(Number(params.get("page"))) || 1));
  const visibleRows = rows.slice((page - 1) * pageSize, page * pageSize);
  const favoriteQuery = commute ? cleanCommuteFinderQuery(params) : new URLSearchParams(params);
  favoriteQuery.delete("page");
  favoriteQuery.delete("candidate");
  if (params.get("saved") === "1") favoriteQuery.delete("saved"); else favoriteQuery.set("saved", "1");
  const hasFilter = commuteTarget || params.get("q") || params.get("area") || params.get("work") || params.get("saved") || params.get("kind");
  const reset = "/dashboard?mode=" + mode;
  const nearHub = mode === "radius" || mode === "station";
  const nextRadius = nearHub && transportHubPoint(params)
    ? [1, 3, 5, 10].find((value) => value > transportHubRadius(params))
    : null;
  const widerSearch = new URLSearchParams(params);
  widerSearch.delete("page");
  widerSearch.delete("candidate");
  if (nextRadius) widerSearch.set("radius", String(nextRadius));
  return '<div class="explorer-page">' + heading + searchTabs(mode) + controls +
    '<div class="explorer-toolbar"><p>' + (publicCatalog.loading ? label("주거 정보를 불러오는 중", "Đang tải thông tin nhà ở") :
      '<strong>' + rows.length.toLocaleString(localeIntl(uiLanguage)) + "</strong>" + label("건", " kết quả")) + '</p><div class="actions">' +
    '<a class="filter-chip' + (params.get("saved") === "1" ? " is-active" : "") + '" href="#' +
    "/dashboard?" + escapeHtml(favoriteQuery.toString()) + '">' + uiIcon("heart") +
    label("관심 주택", "Nhà quan tâm") + "</a>" +
    (hasFilter ? '<a class="text-link" href="#' + reset + '">' + label("초기화", "Đặt lại") + "</a>" : "") + "</div></div>" + housingCompareBar(params) +
    (nearHub ? '<p class="explorer-note">' +
      label("위치가 확인된 주택의 직선거리 기준입니다.", "Khoảng cách đường thẳng đến nhà có vị trí đã xác nhận.") + "</p>" : "") +
    (publicCatalog.error ? '<div class="empty-state"><p>' + escapeHtml(publicCatalog.error) + '</p><button class="button button-soft" data-action="retry-catalog" type="button">' + label("다시 불러오기", "Tải lại") + "</button></div>" :
      rows.length ? (commute ? '<div data-commute-list>' + commuteListResults(params, rows, commuteListScope(params, commuteTarget)) + '</div>' :
        '<div class="housing-list">' + visibleRows.map((home) => explorerCard(home, params)).join("") + "</div>" + explorerPagination(params, page, pages)) :
        commute ? '<p class="commute-empty">' + label("이 자료 유형에 위치가 확인된 집이 없습니다.", "Không có nhà đã xác nhận vị trí trong loại này.") + '</p>' :
        '<div class="empty-state">' + uiIcon("search") + "<h2>" + label("검색 결과가 없습니다.", "Không có kết quả.") +
        '</h2><div class="actions">' +
        (nextRadius ? '<a class="button" href="#/dashboard?' + escapeHtml(widerSearch.toString()) + '">' +
          label("반경 " + nextRadius + " km로 확대", "Mở rộng bán kính đến " + nextRadius + " km") + "</a>" : "") +
        '<a class="button' + (nextRadius ? ' button-soft' : '') + '" href="#/apply' + (params.get("work") ? "?area=" + encodeURIComponent(params.get("work")) : "") + '">' +
        label("주거 상담 신청", "Đăng ký tư vấn nhà ở") + "</a></div></div>") + "</div>";
}

function publicExplorerMap(params) {
  return explorerMapMarkup(params);
}

function explorerPagination(params, current, total) {
  if (total < 2) return "";
  const numbers = [...new Set([1,current-1,current,current+1,total].filter((page) => page > 0 && page <= total))].sort((a,b)=>a-b);
  let previous = 0;
  return '<nav class="explorer-pagination" aria-label="' + label("검색 결과 페이지", "Trang kết quả") + '">' + numbers.map((page) => {
    const query = new URLSearchParams(params);
    query.set("page", page);
    query.delete("candidate");
    const gap = previous && page > previous + 1 ? '<span aria-hidden="true">…</span>' : "";
    previous = page;
    return gap + '<a href="#/dashboard?' + escapeHtml(query.toString()) + '"' + (page === current ? ' aria-current="page"' : "") + '>' + page + '</a>';
  }).join("") + '</nav>';
}

function userCaseJourney(record) {
  const stages = [
    [["received", "waiting"], "상담 접수", "Tiếp nhận"],
    [["offered", "reviewing"], "주거·통근 연결", "Kết nối nhà ở"],
    [["preparing", "visitReady", "visit", "docs"], "서류·현장 방문", "Hồ sơ và lịch hẹn"],
    [["submitted", "complete"], "입주 확인", "Xác nhận vào ở"],
  ];
  const current = stages.findIndex(([values]) => values.includes(record.stage));
  return '<ol class="user-journey">' + stages.map(([values, ko, vi], index) =>
    '<li class="' + (index < current ? "is-complete" : index === current ? "is-current" : "") + '">' +
    '<span class="journey-point">' + (index < current ? uiIcon("check") : "") + "</span><span>" + label(ko, vi) + "</span></li>").join("") + "</ol>";
}

function decorateUserCase(record) {
  const page = main.querySelector(".worker-page, .receipt-panel");
  if (!record || !page) return;
  if (page.classList.contains("worker-page")) {
    const heading = page.querySelector(".page-heading");
    heading?.insertAdjacentHTML("afterend", userCaseJourney(record));
  }
  const anchor = page.querySelector(".page-heading .actions") || page.querySelector(".page-heading") || page;
  anchor.insertAdjacentHTML("beforeend", '<button class="button button-soft guide-download" type="button" data-action="download-case-guide">' +
    uiIcon("file") + label("상담 안내 PDF", "Tải hướng dẫn PDF") + "</button>");
}

function applySearchContext(params) {
  const form = document.getElementById("apply-form");
  if (!form || form.dataset.staff === "true" || form.dataset.searchContext) return;
  const bits = [];
  const homeId = params.get("home");
  const workplaceId = params.get("workplaceId");
  const workplace = workplaceDirectory.workplaces.find(item => item.id === workplaceId);
  if (homeId) {
    const home = catalogEntries().find(item => item.id === homeId);
    bits.push("관심 주택: " + (home?.name || homeId) + " [" + homeId + "]");
  }
  if (workplace) bits.push("근무 사업장: " + workplace.name + " [" + workplace.id + "]");
  else if (params.get("workplace")) bits.push("근무 위치: " + params.get("workplace").slice(0,100));
  const coordinates = [Number(params.get("workLon")), Number(params.get("workLat"))];
  if (params.has("workLon") && params.has("workLat") && validMapPoint(coordinates)) bits.push("선택한 근무 위치: " + coordinates.join(", "));
  const enteredNotes = bits.length && !form.elements.notes.value.trim();
  if (enteredNotes) {
    form.elements.notes.value = bits.join("\n").slice(0,280);
    form.dataset.searchContext = "true";
  }
  if (typeof applyHousingFitContext === "function") applyHousingFitContext(form, params);
  if (enteredNotes) {
    persistIntakeDraft(form);
    initIntakeExperience();
  }
}
