let commuteMapDraft = null;
let commuteFinderDraft = null;
const COMMUTE_ENDPOINTS = ["home", "work"];

function commuteMapMarkup({ finder = false } = {}) {
  return '<form id="commute-map-form" class="commute-map-form" data-commute-form hidden>' +
    '<div class="commute-endpoints">' +
    commuteEndpointMarkup("home", label("집", "Nhà")) +
    (finder ? "" : commuteEndpointMarkup("work", label("근무지", "Nơi làm việc")) +
    '<button type="button" class="commute-swap" data-commute-action="swap" disabled aria-label="' +
    label("집과 근무지 바꾸기", "Đổi nhà và nơi làm việc") + '" title="' +
    label("집과 근무지 바꾸기", "Đổi nhà và nơi làm việc") + '">⇅</button>') + '</div><div class="commute-schedule">' +
    field(label("이동 날짜", "Ngày đi"), "commute-date", '<input id="commute-date" name="date" type="date" required>') +
    field(label("출근 출발", "Đi làm lúc"), "commute-out", '<input id="commute-out" name="departure" type="time" value="07:30" required>') +
    field(label("퇴근 출발", "Về lúc"), "commute-back", '<input id="commute-back" name="returnDeparture" type="time" value="18:00" required>') +
    '<button type="submit" class="commute-submit" disabled>' + label("경로 찾기", "Tìm đường") + '</button></div></form>';
}

function commuteEndpointMarkup(id, name) {
  const placeholder = id === "home" ? label("집 이름이나 주소", "Tên hoặc địa chỉ nhà") :
    label("사업장 이름이나 주소", "Tên hoặc địa chỉ nơi làm việc");
  const inputId = "commute-location-" + id;
  return '<div class="commute-endpoint" data-commute-endpoint="' + id + '">' +
    '<label class="commute-endpoint-label" for="' + inputId + '"><span class="commute-point ' + id +
    '" aria-hidden="true">' + (id === "home" ? "A" : "B") + '</span>' + name + '</label>' +
    '<div class="commute-address-entry"><input id="' + inputId + '" data-commute-input="' + id +
    '" type="text" inputmode="search" enterkeyhint="search" maxlength="160" autocomplete="off" spellcheck="false" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="' +
    inputId + '-options" placeholder="' + placeholder + '">' +
    '<button type="button" class="commute-clear" data-commute-clear="' + id + '" hidden aria-label="' +
    (id === "home" ? label("집 위치 지우기", "Xóa vị trí nhà") : label("근무지 위치 지우기", "Xóa vị trí nơi làm việc")) +
    '">×</button></div>' +
    '<button type="button" class="commute-pick" data-commute-pick="' + id + '" aria-pressed="false">' +
    label("지도에서 찍기", "Chọn trên bản đồ") + '</button>' +
    '<div class="commute-address-results" hidden><div id="' + inputId + '-options" role="listbox" aria-label="' + name +
    '"></div><p class="commute-address-message" role="status" hidden></p>' +
    '<button type="button" class="commute-address-search" data-commute-search="' + id +
    '">' + uiIcon("search") + label("지도에서 주소 검색", "Tìm địa chỉ trên bản đồ") + '</button></div></div>';
}

function closeCommuteSearch(state, role) {
  const entry = state.commute.entries[role];
  entry.request?.abort();
  entry.request = null;
  entry.open = false;
  entry.editing = false;
  entry.options = [];
  entry.highlight = -1;
  entry.popup.hidden = true;
  entry.input.setAttribute("aria-expanded", "false");
  entry.input.removeAttribute("aria-activedescendant");
  const chosen = state.commute.draft.points[role];
  entry.input.value = chosen?.name || "";
  entry.clear.hidden = !chosen;
}

function normalizedCommuteQuery(text) {
  return String(text || "").normalize("NFKC").toLocaleLowerCase().replace(/[\s()·.,-]+/g, "");
}

function commuteLocalOptions(role, query) {
  const compact = normalizedCommuteQuery(query);
  if (!compact) return [];
  const tokens = query.trim().split(/\s+/).map(normalizedCommuteQuery).filter(Boolean);
  const places = role === "home" ? catalogEntries() : workplaceDirectory.workplaces;
  const hubs = [...railHubs(), ...(transportHubStops || [])];
  const entries = [
    ...places.map(item => ({ name: item.name, address: item.address, point: role === "home" ? catalogHomePoint(item) : mapPointFor(item),
      workplaceId: role === "work" ? item.id : "" })),
    ...(role === "work" ? Object.entries(MAP_WORK).map(([area, point]) => ({
      name: HOUSING_DISTRICTS[area] || localize(WORK_AREAS[area]), address: label("권역 중심", "Tâm khu vực"), point, area,
    })) : []),
    ...hubs.map(item => ({ name: item.name, address: item.number || label("교통 거점", "Điểm giao thông"), point: mapPointFor(item) })),
  ];
  const ranked = entries.flatMap(item => {
    if (!item.name || !validMapPoint(item.point)) return [];
    const name = normalizedCommuteQuery(item.name);
    const address = normalizedCommuteQuery(item.address);
    if (!tokens.every(token => name.includes(token) || address.includes(token))) return [];
    const score = name === compact ? 0 : name.startsWith(compact) ? 1 : name.includes(compact) ? 2 : 3;
    return [{ ...item, score }];
  }).sort((a, b) => a.score - b.score || a.name.length - b.name.length);
  const seen = new Set();
  return ranked.filter(({name, point}) => {
    const key = name + point.map(value => value.toFixed(5)).join(",");
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, 5);
}

function showCommuteOptions(entry, options, message = "") {
  entry.open = true;
  entry.options = options;
  entry.highlight = -1;
  entry.popup.hidden = false;
  entry.input.setAttribute("aria-expanded", "true");
  entry.input.removeAttribute("aria-activedescendant");
  entry.message.textContent = message;
  entry.message.hidden = !message;
  entry.list.innerHTML = options.map((option, index) => '<div id="' + entry.list.id + '-' + index +
    '" role="option" aria-selected="false" class="commute-address-option" data-commute-option="' + index + '"><strong>' +
    escapeHtml(option.name) + '</strong>' + (option.address && option.address !== option.name ? '<small>' +
      escapeHtml(option.address) + '</small>' : "") + '</div>').join("");
}

function chooseCommuteOption(state, role, option) {
  if (!option || !state.commute.entries[role].open) return;
  if (state.commute.finder && role === "work") {
    setCommuteFinderTarget(state, option);
    return;
  }
  setCommutePoint(state, option.point, option.name, role);
  if (state.loaded) state.map.easeTo({ center: option.point, zoom: Math.max(13, state.map.getZoom()), duration: 350 });
}

function setCommuteFinderTarget(state, target) {
  if (target && !commutePointInArea(target.point)) {
    showCommuteOptions(state.commute.entries.work, [], label("서천군 주변에서 위치를 선택하세요.", "Chọn vị trí gần huyện Seocheon."));
    return;
  }
  const query = cleanCommuteFinderQuery(state.params);
  for (const key of ["work", "workplaceId", "workplace", "workLon", "workLat", "candidate", "page", "q", "area"]) query.delete(key);
  if (target) {
    const workplace = workplaceDirectory.workplaces.find(item => item.id === target.workplaceId);
    if (target.area || workplace?.workArea) query.set("work", target.area || workplace.workArea);
    if (workplace) query.set("workplaceId", workplace.id);
    if (!target.area) {
      query.set("workLon", target.point[0].toFixed(6));
      query.set("workLat", target.point[1].toFixed(6));
      query.set("workplace", target.name);
    }
  }
  state.commute.draft.active = "";
  query.set("view", "list");
  if (target) state.map?.jumpTo({ center: target.point, zoom: 12 });
  go("/dashboard?" + query.toString());
}

async function searchCommuteAddress(state, role) {
  const entry = state.commute.entries[role];
  const query = entry.input.value.trim();
  if (query.length < 2) return;
  entry.request?.abort();
  const request = new AbortController();
  entry.request = request;
  entry.input.focus({preventScroll:true});
  showCommuteOptions(entry, [], label("주소를 찾는 중", "Đang tìm địa chỉ"));
  const isCurrent = () => explorerMapState === state && entry.request === request && entry.input.value.trim() === query;
  try {
    const places = await findExplorerPlaces(query, request.signal);
    if (!isCurrent()) return;
    const options = places.map(place => ({
      name: place.name || place.display_name.split(",")[0],
      address: place.display_name, point: [Number(place.lon), Number(place.lat)],
    }));
    showCommuteOptions(entry, options, options.length ? "" : label("검색 결과가 없습니다. 지도에서 직접 위치를 찍을 수 있어요.", "Không có kết quả. Bạn có thể chọn vị trí trên bản đồ."));
  } catch {
    if (isCurrent()) showCommuteOptions(entry, [], label("주소 검색에 연결할 수 없습니다. 다시 시도해 주세요.", "Không thể tìm địa chỉ. Vui lòng thử lại."));
  } finally {
    if (entry.request === request) entry.request = null;
  }
}

function bindCommuteEndpoint(state, role) {
  const explorer = state.grid || state.panel;
  const row = explorer.querySelector('[data-commute-endpoint="' + role + '"]');
  const input = row.querySelector("[data-commute-input]");
  const entry = { row, input, popup: row.querySelector(".commute-address-results"),
    list: row.querySelector('[role="listbox"]'), message: row.querySelector(".commute-address-message"),
    clear: row.querySelector("[data-commute-clear]"), options: [], highlight: -1, open: false };
  state.commute.entries[role] = entry;
  input.addEventListener("input", () => {
    entry.request?.abort();
    entry.request = null;
    entry.editing = true;
    if (state.commute.draft.active) {
      state.commute.draft.active = "";
      updateCommuteMap(state);
    } else updateCommuteSubmit(state.commute);
    const query = input.value.trim();
    if (!query) {
      entry.popup.hidden = true;
      entry.open = false;
      input.setAttribute("aria-expanded", "false");
      input.removeAttribute("aria-activedescendant");
      return;
    }
    showCommuteOptions(entry, commuteLocalOptions(role, query));
    if (!transportHubStops) void loadTransportHubStops().then(() => {
      if (explorerMapState === state && entry.open && !entry.request && input.value.trim() === query) {
        showCommuteOptions(entry, commuteLocalOptions(role, query));
      }
    }).catch(() => {});
  });
  input.addEventListener("keydown", (event) => {
    if (event.isComposing || event.keyCode === 229) return;
    if (event.key === "Escape") {
      if (entry.open) event.preventDefault();
      closeCommuteSearch(state, role);
      updateCommuteSubmit(state.commute);
    }
    if (event.key === "Enter") {
      event.preventDefault();
      const option = entry.options[entry.highlight] || entry.options[0];
      if (option && entry.open) chooseCommuteOption(state, role, option);
      else if (entry.open) void searchCommuteAddress(state, role);
    }
    if ((event.key === "ArrowDown" || event.key === "ArrowUp") && entry.open && entry.options.length) {
      event.preventDefault();
      const length = entry.options.length;
      const index = entry.highlight < 0 && event.key === "ArrowUp" ? length - 1 :
        (entry.highlight + (event.key === "ArrowDown" ? 1 : -1) + length) % length;
      entry.highlight = index;
      for (const [position, element] of [...entry.list.children].entries()) element.setAttribute("aria-selected", String(position === index));
      input.setAttribute("aria-activedescendant", entry.list.children[index].id);
    }
  });
  row.addEventListener("focusout", () => requestAnimationFrame(() => {
    if (entry.editing && !row.contains(document.activeElement) && explorerMapState === state) {
      closeCommuteSearch(state, role);
      updateCommuteSubmit(state.commute);
    }
  }));
  entry.list.addEventListener("pointerdown", (event) => event.preventDefault());
  entry.list.addEventListener("click", (event) => {
    const index = event.target.closest("[data-commute-option]")?.dataset.commuteOption;
    if (index != null) chooseCommuteOption(state, role, entry.options[Number(index)]);
  });
  row.querySelector("[data-commute-search]").addEventListener("click", () => void searchCommuteAddress(state, role));
  row.querySelector("[data-commute-pick]").addEventListener("click", () => {
    const draft = state.commute.draft;
    draft.active = draft.active === role ? "" : role;
    if (!state.commute.finder || role === "home") draft.open = true;
    for (const endpoint of COMMUTE_ENDPOINTS) closeCommuteSearch(state, endpoint);
    state.selectionPopup?.remove();
    state.selection?.remove();
    if (!draft.active && state.commute.finder && role === "work") setExplorerPane(state, "list");
    updateCommuteMap(state);
    if (draft.active && matchMedia("(max-width: 760px)").matches) {
      setExplorerPane(state, "map");
      state.container.closest(".live-map-stage").scrollIntoView({block:"nearest"});
    }
  });
  entry.clear.addEventListener("click", () => {
    if (state.commute.finder && role === "work") {
      setCommuteFinderTarget(state, null);
      return;
    }
    delete state.commute.draft.points[role];
    state.commute.draft.active = "";
    closeCommuteSearch(state, role);
    clearCommuteResults(state);
    input.focus();
  });
  closeCommuteSearch(state, role);
}

function initCommuteMap(state) {
  if (state.options.intent === "application") return;
  const form = state.panel.querySelector("[data-commute-form]");
  if (!form) return;
  const finder = state.params.get("mode") === "commute";
  const openOnLoad = state.params.get("tool") === "commute";
  commuteMapDraft ??= {
    open: openOnLoad, active: "", points: {}, date: commuteToday(),
    departure: "07:30", returnDeparture: "18:00", results: null, direction: "outbound", mode: "",
  };
  let draft = commuteMapDraft;
  if (finder) {
    const target = commuteFinderTarget(state.params);
    const settings = commuteListSettings(state.params);
    const homeId = state.params.get("routeHome");
    const home = homeId && catalogEntries().find(item => item.id === homeId);
    const coordinate = home && catalogHomePoint(home);
    const key = JSON.stringify([target, homeId, coordinate || null, settings]);
    commuteFinderDraft ??= { ...commuteMapDraft, points: {}, results: null, direction: "outbound", mode: "", active: "" };
    draft = commuteFinderDraft;
    if (draft.key !== key) {
      draft.key = key;
      draft.open = Boolean(target && validMapPoint(coordinate));
      draft.date = settings.date;
      draft.departure = settings.departure;
      draft.returnDeparture = settings.returnDeparture;
      draft.returnNextDay = settings.returnNextDay;
      draft.direction = settings.direction;
      draft.points = {
        ...(target && {work: target}),
        ...(draft.open && {home: {point: coordinate, name: home.name}}),
      };
      draft.active = "";
      draft.results = null;
    }
  }
  state.commute = { draft, finder, form, markers: {}, entries: {}, carRequests: new Map() };
  for (const role of COMMUTE_ENDPOINTS) bindCommuteEndpoint(state, role);
  for (const key of ["date", "departure", "returnDeparture"]) form.elements[key].value = draft[key];
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    event.stopPropagation();
    void requestCommuteRoutes(state);
  });
  form.addEventListener("change", (event) => {
    const item = event.target;
    if (["date", "departure", "returnDeparture"].includes(item.name)) {
      state.commute.draft[item.name] = item.value;
      if (item.name !== "date") state.commute.draft.returnNextDay = undefined;
      clearCommuteResults(state);
    }
  });
  state.panel.addEventListener("click", (event) => {
    const action = event.target.closest("[data-commute-action]")?.dataset.commuteAction;
    const direction = event.target.closest("[data-commute-direction]")?.dataset.commuteDirection;
    const mode = event.target.closest("[data-commute-mode]")?.dataset.commuteMode;
    if (action === "toggle") {
      const draft = state.commute.draft;
      draft.open = !draft.open;
      draft.active = "";
      for (const role of COMMUTE_ENDPOINTS) closeCommuteSearch(state, role);
      state.panel.querySelector(".place-search-results").hidden = true;
      state.search?.abort();
      updateCommuteMap(state);
    }
    if (action === "swap") {
      const { points } = state.commute.draft;
      if (!points.home || !points.work) return;
      [points.home, points.work] = [points.work, points.home];
      state.commute.draft.active = "";
      for (const role of COMMUTE_ENDPOINTS) closeCommuteSearch(state, role);
      clearCommuteResults(state);
      startReadyCommuteRoute(state);
    }
    if (action === "cancel-pick") {
      const role = state.commute.draft.active;
      state.commute.draft.active = "";
      updateCommuteMap(state);
      if (state.commute.finder && role === "work") setExplorerPane(state, "list");
      if (role) state.commute.entries[role].row.querySelector("[data-commute-pick]").focus();
    }
    if (direction) {
      state.commute.draft.direction = direction;
      if (state.commute.draft.mode === "car") void requestCommuteCar(state);
      else state.commute.draft.mode = "";
      updateCommuteMap(state, { fit: true });
    }
    if (mode) {
      state.commute.draft.mode = mode;
      if (mode === "car") void requestCommuteCar(state);
      updateCommuteMap(state, { fit: true });
    }
  });
  updateCommuteMap(state);
  startReadyCommuteRoute(state);
}

function commutePointInArea(point) {
  const [[west, south], [east, north]] = EXPLORER_BOUNDS;
  return validMapPoint(point) && point[0] >= west && point[0] <= east && point[1] >= south && point[1] <= north;
}

function setCommutePoint(state, point, name, role = state.commute?.draft.active) {
  if (!state.commute || !COMMUTE_ENDPOINTS.includes(role) || !validMapPoint(point)) return false;
  if (!commutePointInArea(point)) {
    const message = label("서천군 주변에서 위치를 선택하세요.", "Chọn vị trí gần huyện Seocheon.");
    mapStatus(state, message);
    const prompt = state.panel.querySelector("[data-commute-map-prompt] span");
    if (prompt) prompt.textContent = message;
    return true;
  }
  const chosenName = name || label("지도에서 찍은 위치", "Vị trí đã chọn trên bản đồ");
  if (state.commute.finder && role === "work") {
    setCommuteFinderTarget(state, {point, name:chosenName});
    return true;
  }
  const draft = state.commute.draft;
  draft.open = true;
  draft.points[role] = { point: [...point], name: chosenName };
  draft.active = "";
  for (const endpoint of COMMUTE_ENDPOINTS) closeCommuteSearch(state, endpoint);
  state.selectionPopup?.remove();
  state.selection?.remove();
  clearCommuteResults(state);
  mapStatus(state, draft.points.home && draft.points.work ? ""
    : role === "home" ? label("근무지를 선택하세요.", "Chọn nơi làm việc.") : label("집을 선택하세요.", "Chọn nhà."));
  startReadyCommuteRoute(state);
  return true;
}

function clearCommuteResults(state) {
  const commute = state.commute;
  cancelCommuteCarRequests(state);
  commute.request?.abort();
  commute.request = null;
  commute.loading = false;
  commute.draft.results = null;
  commute.draft.mode = "";
  updateCommuteMap(state);
}

function cancelCommuteCarRequests(state) {
  const requests = state.commute?.carRequests;
  if (!requests) return;
  for (const request of requests.values()) request.abort();
  requests.clear();
}

async function requestCommuteCar(state) {
  const { draft, carRequests } = state.commute;
  const direction = draft.direction;
  const result = draft.results?.[direction];
  if (!result || (result.car && result.car.status !== "unavailable") || carRequests.has(direction)) return;
  delete result.car;
  const request = new AbortController();
  carRequests.set(direction, request);
  const { home, work } = draft.points;
  const [from, to] = direction === "inbound" ? [work.point, home.point] : [home.point, work.point];
  try {
    const route = await planCommuteCar(from, to, request.signal);
    if (explorerMapState !== state || request.signal.aborted) return;
    result.car = route;
    updateCommuteMap(state, { fit: direction === draft.direction && draft.mode === "car" });
  } catch {
    if (explorerMapState === state && !request.signal.aborted) {
      result.car = { status: "unavailable" };
      updateCommuteMap(state);
    }
  } finally {
    if (carRequests.get(direction) === request) carRequests.delete(direction);
  }
}

function startReadyCommuteRoute(state) {
  const { draft, loading } = state.commute;
  if (draft.open && draft.points.home && draft.points.work && !draft.results && !loading) {
    void requestCommuteRoutes(state);
  }
}

async function requestCommuteRoutes(state) {
  const commute = state.commute;
  const draft = commute.draft;
  if (!draft.points.home || !draft.points.work || COMMUTE_ENDPOINTS.some(role => commute.entries[role].editing) || !commute.form.reportValidity()) return;
  clearCommuteResults(state);
  const request = new AbortController();
  commute.request = request;
  commute.loading = true;
  draft.results = { outbound: {}, inbound: {} };
  updateCommuteMap(state);
  try {
    await planCommute({
      home: draft.points.home.point, work: draft.points.work.point,
      date: draft.date, departure: draft.departure, returnDeparture: draft.returnDeparture, returnNextDay: draft.returnNextDay, signal: request.signal,
      onResult(direction, mode, result) {
        if (explorerMapState !== state || commute.request !== request) return;
        draft.results[direction][mode] = result;
        updateCommuteMap(state);
      },
    });
  } catch (error) {
    if (commute.request !== request || request.signal.aborted) return;
    const unavailable = {status: "unavailable"};
    for (const direction of ["outbound", "inbound"]) {
      draft.results[direction].walk ??= unavailable;
      draft.results[direction].bus ??= unavailable;
    }
  } finally {
    if (explorerMapState === state && commute.request === request) {
      commute.loading = false;
      commute.request = null;
      updateCommuteMap(state, { fit: true });
    }
  }
}

function commuteMinutes(minutes) {
  const value = Math.ceil(minutes);
  return value < 60 ? value + label("분", " phút") : Math.floor(value/60) + label("시간 ", " giờ ") + value%60 + label("분", " phút");
}

function commuteTime(minute, { roundUp = false } = {}) {
  if (!Number.isFinite(minute)) return "";
  const elapsed = roundUp ? Math.ceil(minute) : Math.floor(minute);
  const hours = Math.floor(elapsed/60) % 24;
  return String(hours).padStart(2,"0") + ":" + String(elapsed%60).padStart(2,"0") +
    (elapsed >= 1440 ? " " + label("(다음 날)", "(ngày hôm sau)") : "");
}

function commuteModeText(mode) {
  if (mode === "car") return label("자동차", "Ô tô");
  return mode === "walk" ? label("도보", "Đi bộ") : label("버스", "Xe buýt");
}

function commuteStatus(result, mode, loading = false) {
  if (mode === "car" && !result && !loading) return label("도로 경로 확인", "Xem tuyến ô tô");
  if (!result) return label("경로 확인 중", "Đang tìm đường");
  if (result.status === "ok") return (mode === "car" ? label("약 ", "Khoảng ") : "") + commuteMinutes(result.minutes);
  if (result.status === "estimate") return label("약 ", "Khoảng ") + commuteMinutes(result.minutes) + " · " + label("대기 제외", "chưa tính chờ");
  if (result.status === "partial") return result.legs?.some(leg => leg.mode === "bus") ?
    label("노선 확인 · 운행 시각은 원문 참고", "Có tuyến · xem giờ xe tại nguồn") :
    label("시간표 확인 필요", "Cần kiểm tra lịch");
  if (result.status === "no-service") return label("해당 시간대 운행편 없음", "Không có chuyến vào giờ này");
  if (result.status === "no-route") return label("연결 경로 없음", "Không có tuyến kết nối");
  return label("경로 데이터 확인 불가", "Không xác nhận được dữ liệu tuyến");
}

function commuteDetails(result) {
  const distance = Number.isFinite(result.distanceKm) ? result.distanceKm.toFixed(1) + " km" : "";
  return '<div class="commute-route-summary">' +
    (Number.isFinite(result.arrivalMinute) ? '<strong>' + commuteTime(result.departureMinute) + ' → ' + commuteTime(result.arrivalMinute, { roundUp: true }) + '</strong>' : "") +
    (distance ? '<span>' + distance + '</span>' : "") +
    (Number.isFinite(result.waitMinutes) ? '<span>' + label("대기", "Chờ") + ' ' + commuteMinutes(result.waitMinutes) + '</span>' : "") +
    (result.transfers > 0 ? '<span>' + label("환승", "Đổi xe") + ' ' + result.transfers + '</span>' : "") +
    '</div>' + (result.status === "estimate" ? '<p class="commute-route-summary">' +
      label("시간표·노선 거리 기준 예상 시간 · 정류장 대기 제외", "Ước tính theo lịch và quãng đường, chưa tính thời gian chờ") + '</p>' : "") +
    '<ol class="commute-legs">' + (result.legs || []).map((leg) => '<li class="' + escapeHtml(leg.mode) + '"><div><strong>' +
      (commuteModeText(leg.mode) + (leg.mode === "bus" && leg.line ? " " + escapeHtml(String(leg.line)) : "")) +
      '</strong><span>' + (Number.isFinite(leg.minutes) ? commuteMinutes(leg.minutes) : "") + '</span></div>' +
      (leg.mode === "bus" ? '<p>' + escapeHtml((leg.from?.name || "") + " " + commuteTime(leg.boardMinute) +
      " → " + (leg.to?.name || "") + " " + commuteTime(leg.alightMinute)) + '</p>' : "") + '</li>').join("") + '</ol>';
}

function renderCommuteResults(state) {
  const commute = state.commute;
  const draft = commute.draft;
  const output = state.panel.querySelector("[data-commute-results]");
  output.hidden = !draft.open || !draft.results;
  if (output.hidden) return null;
  const activeFocus = output.contains(document.activeElement) ? document.activeElement.dataset : {};
  const direction = draft.results[draft.direction] || {};
  const busHasPath = direction.bus?.legs?.some(leg => leg.mode === "bus" && leg.coordinates?.length >= 2);
  const walkHasPath = direction.walk?.legs?.some(leg => leg.coordinates?.length >= 2);
  const mode = draft.mode || (busHasPath && (!walkHasPath || ["ok","estimate"].includes(direction.bus.status)) ? "bus" : "walk");
  const result = direction[mode];
  const sourceUrl = result?.source?.url || result?.sourceUrl;
  const timetableUrl = result?.timetableSource?.url;
  output.innerHTML = '<nav class="commute-directions" aria-label="' + label("이동 방향", "Chiều đi") + '">' +
    [["outbound",label("출근", "Đi làm")],["inbound",label("퇴근", "Về nhà")]].map(([id,title]) =>
      '<button type="button" data-commute-direction="' + id + '" aria-pressed="' + (draft.direction === id) + '">' + title + '</button>').join("") +
    '</nav><div class="commute-modes">' + ["walk","bus","car"].map((id) => '<button type="button" data-commute-mode="' + id +
      '" aria-pressed="' + (mode === id) + '"><span class="commute-mode-dot ' + id + '"></span><span><strong>' +
      commuteModeText(id) + '</strong><small>' + commuteStatus(direction[id], id, id === "car" && commute.carRequests.has(draft.direction)) +
      '</small></span></button>').join("") + '</div>' +
    (result?.legs?.length ? commuteDetails(result) : "") +
    '<p class="commute-credit">' + (mode === "car"
      ? label("실시간 교통정보 미반영", "Không tính giao thông trực tiếp") +
        ' · <a href="' + COMMUTE_CAR_SOURCE + '" target="_blank" rel="noopener">OSRM · OpenStreetMap</a>'
      : label("도보 경로 · OpenStreetMap", "Đường đi bộ · OpenStreetMap")) +
    ' · <a href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noopener">' + label("지도 오류 제보", "Báo lỗi bản đồ") + '</a>' +
    (mode === "bus" && typeof sourceUrl === "string" && /^https:\/\//.test(sourceUrl) ? ' · <a href="' + escapeHtml(sourceUrl) + '" target="_blank" rel="noopener">' +
      (result.status === "ok" ? label("공식 시간표", "Lịch chính thức") : label("버스 노선 출처", "Nguồn tuyến xe buýt")) + '</a>' : "") +
    (mode === "bus" && typeof timetableUrl === "string" && timetableUrl.startsWith("https://") && timetableUrl !== sourceUrl ?
      ' · <a href="' + escapeHtml(timetableUrl) + '" target="_blank" rel="noopener">' + label("공식 시간표", "Lịch chính thức") + '</a>' : "") + '</p>';
  const focus = activeFocus.commuteDirection ? '[data-commute-direction="' + activeFocus.commuteDirection + '"]'
    : activeFocus.commuteMode ? '[data-commute-mode="' + activeFocus.commuteMode + '"]' : "";
  if (focus) output.querySelector(focus)?.focus({preventScroll:true});
  return result?.legs?.length ? result : null;
}

function updateCommuteSubmit(commute) {
  const { draft } = commute;
  const submit = commute.form.querySelector(".commute-submit");
  submit.disabled = commute.loading || !draft.points.home || !draft.points.work ||
    COMMUTE_ENDPOINTS.some(role => commute.entries[role].editing);
  submit.textContent = commute.loading ? label("검색 중", "Đang tìm") : label("경로 찾기", "Tìm đường");
}

function updateCommuteMap(state, { fit = false } = {}) {
  const commute = state.commute;
  if (!commute) return;
  const draft = commute.draft;
  commute.form.hidden = !draft.open;
  state.panel.dataset.commuteOpen = String(draft.open || Boolean(draft.active) || commute.finder);
  state.panel.dataset.commutePicking = draft.active || "";
  const toggle = state.panel.querySelector('[data-commute-action="toggle"]');
  toggle.setAttribute("aria-expanded", String(draft.open));
  for (const role of COMMUTE_ENDPOINTS) {
    const entry = commute.entries[role];
    entry.row.classList.toggle("has-commute-location", Boolean(draft.points[role]));
    entry.row.querySelector("[data-commute-pick]").setAttribute("aria-pressed", String(draft.active === role));
  }
  const bothSelected = draft.points.home && draft.points.work;
  const swap = state.panel.querySelector('[data-commute-action="swap"]');
  if (swap) swap.disabled = !bothSelected;
  const prompt = state.panel.querySelector("[data-commute-map-prompt]");
  prompt.hidden = !draft.active;
  if (!prompt.hidden) prompt.querySelector("span").textContent = draft.active === "home"
    ? label("지도에서 집 위치를 찍으세요.", "Chọn vị trí nhà trên bản đồ.")
    : label("지도에서 근무지 위치를 찍으세요.", "Chọn vị trí làm việc trên bản đồ.");
  updateCommuteSubmit(commute);
  const result = renderCommuteResults(state);
  if (!state.loaded) return;
  const showingRoute = Boolean(result?.legs?.some(leg => leg.coordinates?.length >= 2) && draft.open);
  for (const id of ["dortory-home-clusters","dortory-home-count","dortory-home-points","dortory-work-clusters",
    "dortory-work-count","dortory-work-points","dortory-search-radius-fill","dortory-search-radius-line"]) {
    if (state.map.getLayer(id)) state.map.setLayoutProperty(id, "visibility", showingRoute ? "none" : "visible");
  }
  for (const marker of state.markers) marker.getElement().hidden = showingRoute;
  if (showingRoute) mapStatus(state, result.status === "estimate" || result.status === "partial"
    ? label("공식 노선 경로", "Tuyến chính thức")
    : draft.direction === "outbound" ? label("집 → 근무지", "Nhà → nơi làm việc")
      : label("근무지 → 집", "Nơi làm việc → nhà"));
  for (const role of ["home","work"]) {
    commute.markers[role]?.remove();
    const selection = (draft.open || commute.finder && role === "work") && draft.points[role];
    if (!selection) continue;
    const element = document.createElement("div");
    element.className = "commute-point commute-map-pin " + role;
    element.textContent = role === "home" ? "A" : "B";
    element.title = selection.name || (role === "home" ? label("집", "Nhà") : label("근무지", "Nơi làm việc"));
    commute.markers[role] = new maplibregl.Marker({element}).setLngLat(selection.point).addTo(state.map);
  }
  const features = (result?.legs || []).filter(leg => leg.coordinates?.length >= 2).map((leg) => ({
    type: "Feature", properties: { mode: leg.mode }, geometry: { type: "LineString", coordinates: leg.coordinates },
  }));
  const data = {type:"FeatureCollection", features};
  const source = state.map.getSource("dortory-commute");
  if (source) source.setData(data);
  else {
    state.map.addSource("dortory-commute", {type:"geojson", data});
    const layout = {"line-join":"round","line-cap":"round"};
    state.map.addLayer({id:"dortory-commute-casing",type:"line",source:"dortory-commute",layout,
      paint:{"line-color":"#fff","line-width":9,"line-opacity":.94}});
    for (const [mode,color] of [["walk","#265fcb"],["bus","#10785a"],["car","#7b3fa2"]]) {
      state.map.addLayer({id:"dortory-commute-"+mode,type:"line",source:"dortory-commute",filter:["==",["get","mode"],mode],layout,
        paint:{"line-color":color,"line-width":mode==="walk"?4:6,...(mode==="walk"&&{"line-dasharray":[1.2,1.5]})}});
    }
  }
  if (fit && draft.points.home && draft.points.work) {
    const bounds = new maplibregl.LngLatBounds(draft.points.home.point,draft.points.work.point);
    for (const feature of features) for (const coordinate of feature.geometry.coordinates) bounds.extend(coordinate);
    state.map.fitBounds(bounds,{padding:48,maxZoom:16,duration:400});
  }
}
