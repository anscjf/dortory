const applicationWorkplaceStates = new WeakMap();

function renderApplicationWorkplace(name, address) {
  return '<div class="application-workplace full" data-application-workplace>' +
    '<label for="application-workplace-query">' + label("사업장 찾기", "Tìm nơi làm việc") + '</label>' +
    '<div class="application-workplace-search"><input id="application-workplace-query" type="search" maxlength="160" ' +
    'autocomplete="off" role="combobox" aria-expanded="false" aria-autocomplete="list" aria-controls="application-workplace-results" ' +
    'placeholder="' + label("이름 또는 주소", "Tên hoặc địa chỉ") + '">' +
    '<button type="button" class="text-button" data-application-workplace-action="search">' + label("검색", "Tìm kiếm") + '</button></div>' +
    '<ul id="application-workplace-results" class="application-workplace-results" role="listbox" hidden></ul>' +
    '<p class="application-workplace-message" data-application-workplace-message role="status"></p>' +
    '<div class="application-workplace-chosen" data-application-workplace-chosen hidden></div>' +
    '<div class="application-workplace-actions"><button type="button" class="text-button" data-application-workplace-action="manual">' +
    label("직접 입력", "Nhập trực tiếp") + '</button>' +
    '<button type="button" class="text-button" data-application-workplace-action="map">' +
    label("지도에서 위치 찍기", "Chọn vị trí trên bản đồ") + '</button></div>' +
    '<div class="application-workplace-manual" data-application-workplace-manual hidden>' +
    '<label for="workplaceName">' + label("사업장 이름 (선택)", "Tên cơ sở làm việc (không bắt buộc)") + '</label>' +
    '<input id="workplaceName" name="workplaceName" maxlength="200" value="' + escapeHtml(name) + '">' +
    '<label for="workplaceAddress">' + label("사업장 주소 (선택)", "Địa chỉ nơi làm việc (không bắt buộc)") + '</label>' +
    '<input id="workplaceAddress" name="workplaceAddress" maxlength="240" value="' + escapeHtml(address) + '"></div></div>';
}

function workplaceQueryKey(value) {
  return String(value || "").normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
}

function applicationWorkplaceMatches(value) {
  const query = workplaceQueryKey(value);
  if (!query) return [];
  return workplaceDirectory.workplaces.flatMap(row => {
    const name = workplaceQueryKey(row.name);
    const address = workplaceQueryKey([row.address, row.parcelAddress, row.complex, row.district].filter(Boolean).join(" "));
    const rank = name === query ? 0 : name.startsWith(query) ? 1 : name.includes(query) ? 2 : address.includes(query) ? 3 : null;
    return rank === null ? [] : [{ row, rank }];
  }).sort((a, b) => a.rank - b.rank || a.row.name.localeCompare(b.row.name, "ko"))
    .slice(0, 8).map(({ row }) => ({ id: row.id, name: row.name, address: row.address || row.parcelAddress || "",
      detail: row.industryName || row.district || "" }));
}

function applicationWorkplaceLocated(form) {
  return form.elements.workplaceLon.value !== "" && form.elements.workplaceLat.value !== "" &&
    validWorkplaceCoordinates(Number(form.elements.workplaceLon.value), Number(form.elements.workplaceLat.value));
}

function setApplicationWorkplace(form, { id = "", name = "", address = "", point = null, area = "" } = {}) {
  const targetArea = Object.hasOwn(WORK_AREAS, area) ? area : form.elements.area.value;
  form.elements.workplaceId.value = id;
  form.elements.workplaceName.value = name.slice(0, 200);
  form.elements.workplaceAddress.value = address.slice(0, 240);
  const located = validMapPoint(point) && validWorkplaceCoordinates(point[0], point[1]);
  form.elements.workplaceLon.value = located ? point[0].toFixed(6) : "";
  form.elements.workplaceLat.value = located ? point[1].toFixed(6) : "";
  form.elements.area.value = targetArea;
  refreshApplicationWorkplace(form);
  rememberApplicationWorkplace(form);
  syncApplicationMap(form);
}

function rememberApplicationWorkplace(form) {
  delete form.dataset.requestId;
  dirtyForms.add("apply-form");
  persistIntakeDraft(form);
  initIntakeExperience();
}

function refreshApplicationWorkplace(form) {
  const state = applicationWorkplaceStates.get(form);
  if (!state) return;
  const id = form.elements.workplaceId.value;
  const registered = workplaceDirectory.workplaces.find(row => row.id === id);
  const name = form.elements.workplaceName.value.trim();
  const address = form.elements.workplaceAddress.value.trim();
  const located = applicationWorkplaceLocated(form);
  const verifiedMapPoint = registered && validWorkplaceCoordinates(registered.lon, registered.lat);
  const locationText = !located ? label("지도 위치 미지정", "Chưa chọn vị trí trên bản đồ") : verifiedMapPoint
    ? label("지도 위치 확인", "Có vị trí trên bản đồ") : label("선택한 지도 위치", "Vị trí đã chọn trên bản đồ");
  if (registered) form.elements.area.value = registered.workArea;
  form.elements.area.disabled = Boolean(registered);
  form.elements.area.closest(".field").hidden = Boolean(registered);
  const hasChoice = Boolean(id || name || address || located);
  state.manual.hidden = !state.manualOpen;
  state.chosen.hidden = !hasChoice;
  state.chosen.innerHTML = hasChoice ? '<div><strong>' +
    escapeHtml(name || address || label("지도에서 선택한 근무지", "Nơi làm việc đã chọn trên bản đồ")) + '</strong>' +
    (address && address !== name ? '<p>' + escapeHtml(address) + '</p>' : "") +
    '<p class="application-workplace-detail">' +
    (registered ? label("사업장 명부", "Danh bạ cơ sở làm việc") : label("신청자 입력", "Do người nộp đơn nhập")) +
    ' · ' + locationText +
    (registered?.sourceUrl?.startsWith("https://") ? ' · <a href="' + escapeHtml(registered.sourceUrl) +
      '" target="_blank" rel="noopener">' + label("출처", "Nguồn") + '</a>' : "") +
    '</p></div><button type="button" class="text-button" data-application-workplace-action="clear">' +
    label("지우기", "Xóa") + '</button>' : "";
}

function refreshApplicationWorkplaceCatalog(form) {
  const state = applicationWorkplaceStates.get(form);
  if (!state) return;
  const row = workplaceDirectory.workplaces.find(item => item.id === form.elements.workplaceId.value);
  if (row) {
    form.elements.workplaceName.value = row.name;
    form.elements.workplaceAddress.value = row.address || row.parcelAddress || "";
    form.elements.area.value = row.workArea;
    if (validWorkplaceCoordinates(row.lon, row.lat)) {
      form.elements.workplaceLon.value = row.lon;
      form.elements.workplaceLat.value = row.lat;
    }
    persistIntakeDraft(form);
    initIntakeExperience();
  } else if (workplaceDirectory.loaded && form.elements.workplaceId.value) {
    form.elements.workplaceId.value = "";
  }
  refreshApplicationWorkplace(form);
  if (state.query === document.activeElement && state.query.value.trim()) state.showLocalMatches();
}

function initApplicationWorkplace(form = document.getElementById("apply-form")) {
  const root = form?.querySelector("[data-application-workplace]");
  if (!root || applicationWorkplaceStates.has(form)) return;
  const query = root.querySelector("#application-workplace-query");
  const results = root.querySelector("#application-workplace-results");
  const message = root.querySelector("[data-application-workplace-message]");
  const manual = root.querySelector("[data-application-workplace-manual]");
  const chosen = root.querySelector("[data-application-workplace-chosen]");
  const state = { root, query, manual, chosen, manualOpen: !form.elements.workplaceId.value &&
    Boolean(form.elements.workplaceName.value || form.elements.workplaceAddress.value) };
  applicationWorkplaceStates.set(form, state);
  let matches = [];
  let active = -1;
  let request;

  function showRows(rows, emptyMessage = "") {
    matches = rows;
    active = -1;
    query.removeAttribute("aria-activedescendant");
    results.hidden = !rows.length;
    query.setAttribute("aria-expanded", String(Boolean(rows.length)));
    results.innerHTML = rows.map((item, index) => '<li id="application-workplace-option-' + index +
      '" role="option" aria-selected="false" data-application-workplace-index="' + index + '"><strong>' +
      escapeHtml(item.name) + '</strong><small>' + escapeHtml([item.address, item.detail].filter(Boolean).join(" · ")) +
      '</small></li>').join("");
    message.textContent = emptyMessage;
  }

  function showLocalMatches() {
    const term = query.value.trim();
    const rows = applicationWorkplaceMatches(term);
    showRows(rows, term.length >= 2 && !rows.length && workplaceDirectory.loaded
      ? label("명부에 일치하는 사업장이 없습니다.", "Không tìm thấy cơ sở phù hợp trong danh bạ.") : "");
  }
  state.showLocalMatches = showLocalMatches;

  function selectResult(index) {
    const match = matches[index];
    if (!match) return;
    const row = workplaceDirectory.workplaces.find(item => item.id === match.id);
    const point = row && validWorkplaceCoordinates(row.lon, row.lat) ? [row.lon, row.lat] : match.point;
    state.manualOpen = !row;
    setApplicationWorkplace(form, { id: row?.id || "", name: match.name, address: match.address, area: row?.workArea || match.area, point });
    query.value = "";
    showRows([]);
    query.focus();
  }

  function closeResults() {
    request?.abort();
    showRows([]);
  }

  async function searchAddress() {
    const term = query.value.trim();
    if (term.length < 2) {
      query.focus();
      return;
    }
    request?.abort();
    const controller = new AbortController();
    request = controller;
    showRows([], label("주소를 찾는 중이에요.", "Đang tìm địa chỉ."));
    try {
      const rows = (await findExplorerPlaces(term, controller.signal)).flatMap(place => {
        const point = [Number(place.lon), Number(place.lat)];
        if (!validWorkplaceCoordinates(point[0], point[1])) return [];
        return [{ name: place.name || place.display_name.split(",")[0], address: place.display_name,
          point, area: closestWorkArea(point), detail: label("지도 검색", "Kết quả bản đồ") }];
      });
      if (!root.isConnected || controller.signal.aborted) return;
      showRows(rows, rows.length ? "" : label("일치하는 주소가 없습니다. 주소를 직접 입력하거나 지도에서 찍으세요.",
        "Không tìm thấy địa chỉ phù hợp. Nhập địa chỉ hoặc chọn trên bản đồ."));
      if (rows.length) query.focus();
    } catch {
      if (!controller.signal.aborted && root.isConnected) showRows([],
        label("주소 검색에 연결되지 않았습니다. 직접 입력할 수 있어요.", "Không thể kết nối tìm kiếm địa chỉ. Bạn có thể nhập trực tiếp."));
    }
  }

  query.addEventListener("focus", () => { if (query.value.trim() && results.hidden) showLocalMatches(); });
  query.addEventListener("input", () => {
    request?.abort();
    showLocalMatches();
  });
  query.addEventListener("keydown", event => {
    if (event.isComposing || event.keyCode === 229) return;
    if (event.key === "Escape") {
      closeResults();
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      if (active >= 0 || matches.length === 1) selectResult(Math.max(0, active));
      if (!matches.length && results.hidden && query.value.trim()) void searchAddress();
      return;
    }
    if (!matches.length || !["ArrowDown", "ArrowUp"].includes(event.key)) return;
    event.preventDefault();
    active = event.key === "ArrowDown" ? (active + 1) % matches.length :
      (active <= 0 ? matches.length - 1 : active - 1);
    for (const [index, child] of [...results.children].entries()) child.setAttribute("aria-selected", String(index === active));
    query.setAttribute("aria-activedescendant", results.children[active].id);
    results.children[active].scrollIntoView({ block: "nearest" });
  });
  results.addEventListener("pointerdown", event => event.preventDefault());
  results.addEventListener("click", event => {
    const option = event.target.closest("[data-application-workplace-index]");
    if (option) selectResult(Number(option.dataset.applicationWorkplaceIndex));
  });
  root.addEventListener("focusout", event => {
    if (event.relatedTarget && !root.contains(event.relatedTarget)) closeResults();
  });
  root.addEventListener("click", event => {
    const action = event.target.closest("[data-application-workplace-action]")?.dataset.applicationWorkplaceAction;
    if (action === "search") {
      showLocalMatches();
      if (!matches.length) void searchAddress();
      else query.focus();
    } else if (action === "clear") {
      state.manualOpen = false;
      closeResults();
      setApplicationWorkplace(form);
      query.value = "";
      query.focus();
    } else if (action === "manual") {
      state.manualOpen = true;
      if (form.elements.workplaceId.value) {
        form.elements.workplaceId.value = "";
        form.elements.workplaceLon.value = "";
        form.elements.workplaceLat.value = "";
        rememberApplicationWorkplace(form);
        syncApplicationMap(form);
      } else if (!form.elements.workplaceName.value && !form.elements.workplaceAddress.value) {
        form.elements.workplaceName.value = query.value.trim().slice(0, 200);
        if (form.elements.workplaceName.value) rememberApplicationWorkplace(form);
      }
      closeResults();
      refreshApplicationWorkplace(form);
      form.elements.workplaceName.focus();
    } else if (action === "map") {
      closeResults();
      const map = explorerMapState;
      if (!map) return;
      setExplorerPane(map, "map");
      map.container.scrollIntoView({ block: "nearest" });
      map.container.focus({ preventScroll: true });
    }
  });
  for (const input of [form.elements.workplaceName, form.elements.workplaceAddress]) {
    input.addEventListener("change", () => {
      // A changed address cannot retain an earlier point for another address.
      if (input.name === "workplaceAddress" && applicationWorkplaceLocated(form)) {
        form.elements.workplaceLon.value = "";
        form.elements.workplaceLat.value = "";
        syncApplicationMap(form);
      }
      refreshApplicationWorkplace(form);
      rememberApplicationWorkplace(form);
    });
  }
  refreshApplicationWorkplace(form);
}
