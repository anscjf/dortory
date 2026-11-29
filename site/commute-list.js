const COMMUTE_LIST_PAGE_SIZE = 24;
const commuteListScopes = new Map();
let commuteListJob = null;

function commuteListSettings(params) {
  const direction = params.get("direction") === "inbound" ? "inbound" : "outbound";
  const requestedDate = params.get("travelDate") || "";
  const date = /^\d{4}-\d{2}-\d{2}$/.test(requestedDate) && commuteDateShift(requestedDate, 0) ? requestedDate : commuteToday();
  const getTime = (key, fallback) => {
    const value = params.get(key) || "";
    return /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value) ? value : fallback;
  };
  const departure = getTime("departAt", "07:30");
  const returnDeparture = getTime("returnAt", "18:00");
  const returnNextDay = params.has("returnNextDay") ? params.get("returnNextDay") === "1" : undefined;
  return { direction, date, departure, returnDeparture, returnNextDay, time: direction === "inbound" ? returnDeparture : departure,
    serviceDate: direction === "inbound" && (returnNextDay ?? returnDeparture < departure) ? commuteDateShift(date, 1) : date };
}

function commuteListScope(params, target) {
  const settings = commuteListSettings(params);
  const key = JSON.stringify([target.point, settings.direction, settings.serviceDate, settings.time, params.get("kind"), params.get("saved")]);
  let scope = commuteListScopes.get(key);
  if (!scope) {
    scope = { key, page: 0, sort: "walk", walk: new Map(), bus: new Map() };
    if (commuteListScopes.size >= 12) commuteListScopes.delete(commuteListScopes.keys().next().value);
    commuteListScopes.set(key, scope);
  }
  return scope;
}

function commuteListControls(params, target) {
  const scope = commuteListScope(params, target);
  const settings = commuteListSettings(params);
  const directionLinks = [["outbound", label("출근", "Đi làm")], ["inbound", label("퇴근", "Về nhà")]].map(([direction, title]) => {
    const query = cleanCommuteFinderQuery(params);
    query.set("direction", direction);
    query.set("view", "list");
    return '<a href="#/dashboard?' + escapeHtml(query.toString()) + '"' +
      (direction === settings.direction ? ' aria-current="page"' : "") + ">" + title + "</a>";
  }).join("");
  return '<div class="commute-list-toolbar"><div class="commute-list-direction">' + directionLinks + '</div>' +
    '<form id="commute-list-time" class="commute-list-time">' +
    field(label("출근 날짜", "Ngày đi làm"), "commute-list-date", '<input id="commute-list-date" name="travelDate" type="date" value="' + settings.date + '" required>') +
    field(label("출발 시각", "Giờ khởi hành"), "commute-list-clock", '<input id="commute-list-clock" name="clock" type="time" value="' + settings.time + '" required>') +
    housingKindField(params) +
    '<button type="submit">' + label("적용", "Áp dụng") + '</button></form>' +
    '<label class="commute-list-sort"><span>' + label("정렬", "Sắp xếp") +
    '</span><select data-commute-list-sort><option value="walk"' + (scope.sort === "walk" ? " selected" : "") + '>' +
    label("도보 빠른 순", "Đi bộ nhanh nhất") + '</option><option value="bus"' + (scope.sort === "bus" ? " selected" : "") + '>' +
    label("버스 빠른 순", "Xe buýt nhanh nhất") + '</option></select></label></div>';
}

function commuteTimeMetric(result, mode) {
  if (!result) return label("계산 중", "Đang tính");
  if (result.status === "ok") return commuteMinutes(result.minutes);
  if (result.status === "estimate") return label("약 ", "Khoảng ") + commuteMinutes(result.minutes) + ' <small>' +
    label("대기 제외", "Chưa tính chờ") + "</small>";
  if (result.status === "no-route") return label("연결 경로 없음", "Không có tuyến kết nối");
  if (result.status === "no-service") return label("운행편 없음", "Không có chuyến");
  if (mode === "bus" && result.status === "partial") return label("시간표 확인 필요", "Cần kiểm tra lịch");
  return label("시간 확인 불가", "Không có thời gian");
}

function commuteListMetrics(id, scope) {
  return '<dl class="commute-home-times" data-commute-times>' +
    [["walk", label("도보", "Đi bộ")], ["bus", label("버스", "Xe buýt")]].map(([mode, title]) =>
      "<div><dt>" + title + '</dt><dd data-commute-time="' + mode + '">' + commuteTimeMetric(scope[mode].get(id), mode) + "</dd></div>"
    ).join("") + "</dl>";
}

function commuteListRanks(result) {
  if (result?.status === "ok") return 0;
  if (result?.status === "estimate") return 1;
  return 2;
}

function commuteListResults(params, rows, scope) {
  const sorted = [...rows].sort((first, second) => {
    const a = scope[scope.sort].get(first.id);
    const b = scope[scope.sort].get(second.id);
    return commuteListRanks(a) - commuteListRanks(b) || (a?.minutes ?? Infinity) - (b?.minutes ?? Infinity) || first.distance - second.distance;
  });
  const pages = Math.max(1, Math.ceil(rows.length / COMMUTE_LIST_PAGE_SIZE));
  const page = Math.min(scope.page, pages - 1);
  const firstRow = page * COMMUTE_LIST_PAGE_SIZE;
  const visible = sorted.slice(firstRow, firstRow + COMMUTE_LIST_PAGE_SIZE);
  const pending = rows.some(home => !scope.walk.has(home.id) || !scope.bus.has(home.id));
  const retry = !pending && rows.some(home => [scope.walk.get(home.id), scope.bus.get(home.id)].some(result => result?.status === "unavailable"));
  return '<p class="commute-list-progress" role="status"' + (pending ? "" : " hidden") + '>' +
    (pending ? label("경로 시간 계산 중", "Đang tính thời gian") : "") +
    '</p><div class="housing-list" tabindex="-1">' + visible.map(home => explorerCard(home, params, scope)).join("") + '</div>' +
    '<div class="commute-list-footer">' +
    (pages > 1 ? '<button class="button button-soft" type="button" data-commute-list-page="-1"' + (page ? "" : " disabled") + '>' +
      label("이전", "Trước") + '</button><span class="commute-list-page">' + (page + 1) + ' / ' + pages +
      '</span><button class="button button-soft" type="button" data-commute-list-page="1"' + (page + 1 < pages ? "" : " disabled") + '>' +
      label("다음", "Tiếp") + '</button>' : "") +
    (retry ? '<button class="button button-soft" type="button" data-commute-list-retry>' + label("시간 다시 확인", "Thử tính lại") + '</button>' : "") +
    '<p>' + (scope.sort === "bus" ? label("버스는 시간표로 확인된 경로를 먼저 정렬합니다.", "Các tuyến có giờ theo lịch được xếp trước.") + ' · ' : "") +
    label("도보 시속 4.5km 기준", "Tốc độ đi bộ 4,5 km/giờ") + ' · ' +
    '<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap</a> · ' +
    '<a href="./commute-foot-network.json" download>' + label("도보망 데이터", "Dữ liệu mạng lưới đi bộ") + '</a> · ' +
    '<a href="https://www.seocheonbus.com/timetableroute" target="_blank" rel="noopener">' + label("서천여객 시간표", "Lịch xe Seocheon") +
    '</a></p></div>';
}

function initCommuteList(params) {
  const output = document.querySelector("[data-commute-list]");
  const timeForm = document.getElementById("commute-list-time");
  const settings = commuteListSettings(params);
  timeForm?.addEventListener("submit", event => {
    event.preventDefault();
    event.stopPropagation();
    const query = cleanCommuteFinderQuery(params);
    query.set("travelDate", timeForm.elements.travelDate.value);
    query.set(settings.direction === "inbound" ? "returnAt" : "departAt", timeForm.elements.clock.value);
    if (timeForm.elements.kind.value) query.set("kind", timeForm.elements.kind.value);
    else query.delete("kind");
    query.set("view", "list");
    go("/dashboard?" + query.toString());
  });
  const target = output && commuteFinderTarget(params);
  if (!target) {
    if (commuteListJob) commuteListJob.controller.abort();
    commuteListJob = null;
    return;
  }
  const scope = commuteListScope(params, target);
  const rows = explorerRows(params);
  const rowIds = new Set(rows.map(home => home.id));
  const matchesJob = commuteListJob?.scope === scope &&
    commuteListJob.rowCount === rows.length && commuteListJob.homes.every(home => rowIds.has(home.id));
  if (commuteListJob && !matchesJob) {
    commuteListJob.controller.abort();
    commuteListJob = null;
  }
  const redraw = () => { if (output.isConnected) output.innerHTML = commuteListResults(params, rows, scope); };
  if (matchesJob) commuteListJob.redraw = redraw;
  document.querySelector("[data-commute-list-sort]").addEventListener("change", event => {
    scope.sort = event.target.value === "bus" ? "bus" : "walk";
    scope.page = 0;
    redraw();
  });
  output.addEventListener("click", event => {
    const page = event.target.closest("[data-commute-list-page]");
    if (page) {
      const last = Math.ceil(rows.length / COMMUTE_LIST_PAGE_SIZE) - 1;
      scope.page = Math.max(0, Math.min(last, scope.page + Number(page.dataset.commuteListPage)));
      redraw();
      output.querySelector(".housing-list").focus();
    } else if (event.target.closest("[data-commute-list-retry]")) {
      for (const table of [scope.walk, scope.bus]) for (const [id,result] of table) {
        if (result.status === "unavailable") table.delete(id);
      }
      redraw();
      loadCommuteList(rows, target, settings, scope, redraw);
    }
  });
  if (!matchesJob) loadCommuteList(rows, target, settings, scope, redraw);
}

function loadCommuteList(rows, target, settings, scope, redraw) {
  if (commuteListJob || !publicCatalog.loaded || typeof loadCommuteFootNetwork !== "function") return;
  const walking = rows.filter(home => !scope.walk.has(home.id));
  const buses = rows.filter(home => !scope.bus.has(home.id));
  if (!walking.length && !buses.length) return;
  const controller = new AbortController();
  const job = { controller, scope, rowCount: rows.length, homes: [...walking, ...buses], redraw };
  commuteListJob = job;
  const process = async (mode, homes, calculate) => {
    if (!homes.length) return;
    try {
      const times = await calculate();
      if (controller.signal.aborted) return;
      for (const [id,result] of times) scope[mode].set(id,result);
    } catch {
      if (controller.signal.aborted) return;
    }
    for (const {id} of homes) if (!scope[mode].has(id)) scope[mode].set(id,{status:"unavailable"});
    job.redraw();
  };
  const signal = controller.signal;
  const walk = process("walk", walking, () => commuteListWalk(walking, target.point, {direction:settings.direction, signal}));
  const bus = process("bus", buses, () => commuteListBus(buses, target.point, {
    direction:settings.direction, date:settings.serviceDate, time:settings.time, signal,
  }));
  void Promise.all([walk,bus]).finally(() => {
    if (commuteListJob === job) {
      commuteListJob = null;
      job.redraw();
    }
  });
}
