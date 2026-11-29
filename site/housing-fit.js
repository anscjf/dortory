const HOUSING_FIT_STORAGE = "dortory-housing-fit-v1";
const HOUSING_FIT_REQUIREMENTS = ["family", "privateKitchen", "privateBathroom", "furnished", "stepFree", "cookingAnytime", "privateBedroom"];
const HOUSING_FIT_BATCH = 24;
const HOUSING_FIT_MODES = ["public", "walk", "bus", "car"];
const HOUSING_FIT_PRESETS = {
  short: { days: 30, people: 1, needs: ["furnished"] },
  medium: { days: 120, people: 1, needs: ["privateKitchen"] },
  family: { days: 180, people: 3, needs: ["family", "privateKitchen", "privateBathroom"] },
  long: { days: 180, people: 1, needs: [], maxMinutes: 75 },
};
const HOUSING_FIT_COPY = {
  title: ["내 조건에 맞는 집", "Tìm nhà phù hợp", "Find a home that fits"],
  compareTitle: ["내 조건으로 비교", "So sánh theo nhu cầu", "Compare with my needs"],
  criteria: ["추천 조건", "Tiêu chí gợi ý", "My housing needs"],
  find: ["맞춤 추천", "Gợi ý phù hợp", "Find matches"],
  results: ["추천 후보", "Nhà được gợi ý", "Recommended homes"],
  edit: ["조건 바꾸기", "Sửa tiêu chí", "Change criteria"],
  reset: ["초기화", "Đặt lại", "Reset"],
  short: ["단기 체류", "Ở ngắn hạn", "Short stay"],
  medium: ["중단기 체류", "Ở vài tháng", "Stay a few months"],
  family: ["가족과 거주", "Ở cùng gia đình", "Live with family"],
  long: ["장거리 통근", "Đi làm xa", "Long commute"],
  from: ["입주 희망일", "Ngày muốn vào ở", "Move-in date"],
  until: ["거주 종료일", "Ngày kết thúc", "Move-out date"],
  people: ["함께 사는 인원", "Số người ở", "Household size"],
  monthlyBudget: ["월 주거비 상한(원)", "Giới hạn chi phí nhà/tháng (won)", "Monthly housing budget (KRW)"],
  depositBudget: ["보증금 상한(원)", "Giới hạn tiền cọc (won)", "Maximum deposit (KRW)"],
  monthlyCost: ["월 주거비", "Chi phí nhà mỗi tháng", "Monthly housing cost"],
  depositCost: ["보증금", "Tiền cọc", "Deposit"],
  area: ["희망 거주 지역", "Khu vực muốn ở", "Preferred home area"],
  all: ["서천군 전체", "Toàn huyện Seocheon", "All of Seocheon"],
  requirements: ["집에서 꼭 필요한 조건", "Điều kiện cần có", "Features I need"],
  privateKitchen: ["전용 주방", "Bếp riêng", "Private kitchen"],
  privateBathroom: ["전용 화장실", "Phòng tắm riêng", "Private bathroom"],
  furnished: ["가구 포함", "Có nội thất", "Furnished"],
  stepFree: ["계단 없는 출입", "Lối vào không bậc", "Step-free entrance"],
  cookingAnytime: ["시간 제한 없는 취사", "Nấu ăn không giới hạn giờ", "Cooking at any hour"],
  privateBedroom: ["독립 침실", "Phòng ngủ riêng", "Private bedroom"],
  commute: ["통근 조건", "Điều kiện đi làm", "Commute preferences"],
  work: ["근무 권역", "Khu vực làm việc", "Work area"],
  workplace: ["사업장 이름이나 주소", "Tên hoặc địa chỉ nơi làm việc", "Workplace name or address"],
  chooseWork: ["근무지가 정해지면 입력", "Chọn nếu đã biết", "Choose if known"],
  workArea: ["권역 중심", "Trung tâm khu vực", "Area centre"],
  workplacePin: ["지도에서 근무지 고르기", "Chọn nơi làm việc trên bản đồ", "Pick workplace on map"],
  noWork: ["좌표가 확인된 사업장 결과가 없습니다.", "Không tìm thấy nơi làm việc có tọa độ.", "No workplace with a mapped location found."],
  mode: ["이동 수단", "Phương tiện", "Travel method"],
  public: ["도보·버스", "Đi bộ hoặc xe buýt", "Walk or bus"],
  walk: ["도보", "Đi bộ", "Walk"],
  bus: ["버스", "Xe buýt", "Bus"],
  car: ["자동차", "Ô tô", "Car"],
  maxMinutes: ["편도 최대 시간(분)", "Thời gian tối đa mỗi chiều (phút)", "Maximum one-way time (minutes)"],
  departAt: ["집에서 출발", "Rời nhà", "Leave home"],
  arriveBy: ["근무 시작", "Giờ bắt đầu làm", "Work starts"],
  returnAt: ["근무지에서 출발", "Rời nơi làm việc", "Leave work"],
  travelDate: ["통근 확인일", "Ngày kiểm tra", "Travel date"],
  commuteOutbound: ["출근", "Đi làm", "To work"],
  commuteInbound: ["귀가", "Về nhà", "Homebound"],
  availability: ["임대·입주 조건", "Điều kiện thuê và vào ở", "Rental and move-in terms"],
  dates: ["희망 거주 기간", "Thời gian ở", "Stay dates"],
  availableDates: ["계약 가능 기간", "Thời gian có thể thuê", "Available rental dates"],
  homeType: ["주택 유형", "Loại nhà", "Housing type"],
  anyType: ["모든 유형", "Mọi loại nhà", "Any type"],
  apartment: ["공동주택", "Căn hộ", "Apartment"],
  house: ["단독주택", "Nhà riêng", "Detached house"],
  dorm: ["기숙사", "Ký túc xá", "Dormitory"],
  arriveNextDay: ["근무 시작일", "Ngày bắt đầu ca", "Shift start day"],
  returnNextDay: ["귀가 출발일", "Ngày bắt đầu về", "Return departure day"],
  sameDay: ["출발 당일", "Cùng ngày", "Same day"],
  nextDay: ["출발 다음 날", "Hôm sau", "Next day"],
  routeDetails: ["통근 계산 근거", "Chi tiết đường đi làm", "Commute calculation details"],
  wait: ["대기", "Chờ", "Wait"],
  sourceRecord: ["자료 원문", "Nguồn dữ liệu", "Source record"],
  report: ["비교표 PDF", "Bản so sánh PDF", "Comparison PDF"],
  checkRoutes: ["통근 다시 확인", "Kiểm tra lại đường đi", "Check routes again"],
  routeCoverage: ["노선 자료 범위 밖", "Ngoài phạm vi dữ liệu tuyến", "Outside routing coverage"],
  noTimetable: ["시간표 확인 필요", "Cần xác nhận giờ xe", "Timetable needs checking"],
  checkShift: ["근무 시작과 귀가가 다음 날이면 날짜를 바꿔 주세요.", "Chọn ngày hôm sau nếu bắt đầu ca hoặc về vào hôm sau.", "Select the next day for a shift start or return after midnight."],
  capacity: ["거주 인원", "Số người có thể ở", "Occupancy"],
  fitMatched: ["조건 일치", "Phù hợp", "Matches your needs"],
  fitCheck: ["상담 후보", "Cần xác minh", "Check before applying"],
  fitConflict: ["조건 불일치", "Không phù hợp", "Conditions differ"],
  pending: ["확인 필요", "Cần xác minh", "Needs checking"],
  confirmed: ["충족", "Đáp ứng", "Meets requirement"],
  mismatch: ["불일치", "Chưa phù hợp", "Does not match"],
  estimate: ["대기 제외", "Chưa tính chờ", "Wait time excluded"],
  carEstimate: ["정체 미반영", "Chưa tính tắc đường", "Traffic not included"],
  partialRoute: ["일부 구간 기준", "Chỉ tính một phần tuyến", "Partial route"],
  noService: ["해당 시각 운행편 없음", "Không có chuyến vào giờ này", "No service at this time"],
  noRoute: ["연결 경로 없음", "Không có tuyến kết nối", "No connecting route"],
  route: ["왕복 경로 보기", "Xem tuyến hai chiều", "View both routes"],
  more: ["후보 더 보기", "Xem thêm nhà", "Show more homes"],
  apply: ["이 조건으로 상담", "Tư vấn với các tiêu chí này", "Request advice with these needs"],
  map: ["지도에서 보기", "Xem trên bản đồ", "See on map"],
  noResults: ["입력한 조건에 맞는 후보가 없습니다.", "Không có nhà phù hợp với tiêu chí đã chọn.", "No candidates meet these criteria."],
  noCompare: ["비교할 집을 추가하면 각 집이 내 조건에 맞는지 볼 수 있습니다.", "Thêm nhà để kiểm tra mức độ phù hợp.", "Add a home to see how it fits your needs."],
  routeLoading: ["출근과 귀가 경로 확인 중", "Đang kiểm tra đường đi và về", "Checking both commute directions"],
  routePartial: ["일부 경로를 확인하지 못했습니다.", "Chưa xác minh được một số tuyến.", "Some routes could not be checked."],
  waitCatalog: ["주택과 사업장 불러오는 중", "Đang tải nhà và nơi làm việc", "Loading homes and workplaces"],
  loadError: ["주택 자료를 불러오지 못했습니다.", "Không tải được dữ liệu nhà ở.", "Housing data could not be loaded."],
  retry: ["다시 불러오기", "Tải lại", "Try again"],
  checkCar: ["자동차 시간 확인", "Kiểm tra thời gian đi ô tô", "Check driving time"],
  valuePeople: ["명", " người", " people"],
  valueMinutes: ["분", " phút", " min"],
  invalidDates: ["입주일과 종료일을 모두 입력해 주세요. 종료일은 입주일보다 늦어야 합니다.", "Nhập hai ngày. Ngày kết thúc phải sau ngày vào ở.", "Enter both dates. Move-out must be after move-in."],
  invalidWork: ["왕복 경로를 보려면 사업장이나 근무 권역을 선택하세요.", "Chọn nơi làm việc để kiểm tra đường đi và về.", "Choose a workplace or work area to check your commute."],
  minimumStay: ["최소 계약", "Thời hạn thuê tối thiểu", "Minimum stay"],
  maximumStay: ["최대 계약", "Thời hạn thuê tối đa", "Maximum stay"],
  valueDays: ["일", " ngày", " days"],
  setCriteria: ["조건을 적용하면 맞는 주택과 확인할 항목이 표시됩니다.", "Áp dụng tiêu chí để xem nhà và mục cần xác minh.", "Apply your criteria to see homes and what needs checking."],
  checkBefore: ["확인할 조건", "Điều kiện cần xác minh", "Conditions to check"],
  support: ["내 언어로 받을 수 있는 생활 지원", "Hỗ trợ sinh hoạt bằng ngôn ngữ của tôi", "Living support in my language"],
};
const housingFitText = (key) => housingFitExtraText(uiLanguage, key)
  ?? HOUSING_FIT_COPY[key]?.[uiLanguage === "ko" ? 0 : uiLanguage === "vi" ? 1 : 2] ?? key;
const housingFitEsc = (value) => escapeHtml(String(value ?? ""));
let housingFitProfile = null;
let housingFitRun = null;
let housingFitExpanded = 0;
let housingFitEventsBound = false;
const housingFitDriving = new Map();
const housingFitDrivingJobs = new Map();

function housingFitInputDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return "";
  const parsed = new Date(value + "T00:00:00Z");
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value ? value : "";
}

function housingFitTime(value, fallback) {
  return /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value ?? "") ? value : fallback;
}

function housingFitNumber(value, minimum, maximum, fallback = null) {
  if (value == null || value === "" || !/^\d+$/.test(String(value))) return fallback;
  const number = Number(value);
  return Number.isSafeInteger(number) && number >= minimum && number <= maximum ? number : fallback;
}

function housingFitNormalize(input = {}) {
  const point = input.workLon !== "" && input.workLat !== "" && input.workLon != null && input.workLat != null
    ? [Number(input.workLon), Number(input.workLat)] : null;
  const located = point && typeof commutePointInArea === "function" && commutePointInArea(point);
  const departAt = housingFitTime(input.departAt, "07:30");
  const arriveBy = housingFitTime(input.arriveBy, "");
  const returnAt = housingFitTime(input.returnAt, "18:00");
  return {
    from: housingFitInputDate(input.from), until: housingFitInputDate(input.until),
    people: housingFitNumber(input.people, 1, 30, 1),
    monthlyBudget: housingFitNumber(input.monthlyBudget, 0, 1e8),
    depositBudget: housingFitNumber(input.depositBudget, 0, 1e9),
    area: Object.hasOwn(HOUSING_DISTRICTS, input.area) ? input.area : "",
    homeType: Object.hasOwn(HOUSING_BUILDING_TYPES, input.homeType) ? input.homeType : "",
    work: Object.hasOwn(WORK_AREAS, input.work) ? input.work : "",
    workplaceId: typeof input.workplaceId === "string" ? input.workplaceId.slice(0, 120) : "",
    workplace: typeof input.workplace === "string" ? input.workplace.slice(0, 160) : "",
    workLon: located ? point[0] : null, workLat: located ? point[1] : null,
    mode: HOUSING_FIT_MODES.includes(input.mode) ? input.mode : "public",
    maxMinutes: housingFitNumber(input.maxMinutes, 1, 240, 45),
    departAt,
    arriveBy,
    arriveNextDay: input.arriveNextDay === "next" || input.arriveNextDay === true ||
      Boolean(input.arriveNextDay == null && departAt >= "18:00" && arriveBy && arriveBy < "06:00"),
    returnAt,
    returnNextDay: input.returnNextDay === "next" || input.returnNextDay === true || (input.returnNextDay == null && returnAt < departAt),
    travelDate: housingFitInputDate(input.travelDate) || commuteToday(),
    needs: HOUSING_FIT_REQUIREMENTS.filter((need) => Array.isArray(input.needs) && input.needs.includes(need)),
  };
}

function housingFitSaved() {
  if (housingFitProfile) return housingFitProfile;
  try {
    const saved = JSON.parse(localStorage.getItem(HOUSING_FIT_STORAGE) || "null");
    if (saved?.version === 1) housingFitProfile = housingFitNormalize(saved.profile || {});
  } catch { /* Some browsers block storage. The open page still holds the selection. */ }
  return housingFitProfile;
}

function housingFitStore(profile) {
  housingFitProfile = profile;
  try {
    if (profile) localStorage.setItem(HOUSING_FIT_STORAGE, JSON.stringify({ version: 1, profile }));
    else localStorage.removeItem(HOUSING_FIT_STORAGE);
  } catch { /* The profile remains available in the current tab. */ }
}

function housingFitWorkParams(profile) {
  const query = new URLSearchParams();
  for (const key of ["work", "workplaceId", "workplace", "workLon", "workLat"]) {
    if (profile[key] !== "" && profile[key] != null) query.set(key, profile[key]);
  }
  return query;
}

function housingFitProfileFor(params) {
  const saved = housingFitSaved() || housingFitNormalize();
  const values = { ...saved };
  if (["work", "workplaceId", "workLon", "workLat"].some((key) => params.has(key))) {
    for (const key of ["work", "workplaceId", "workplace", "workLon", "workLat"]) values[key] = params.get(key) ?? "";
  }
  return housingFitNormalize(values);
}

function housingFitConditionsHref(params) {
  const query = new URLSearchParams({ mode: "recommend" });
  for (const key of ["work", "workplaceId", "workplace", "workLon", "workLat"]) if (params.has(key)) query.set(key, params.get(key));
  return "#/dashboard?" + query;
}

function housingFitInput(key, type, value, attributes = "") {
  return `<label class="housing-fit-field"><span>${housingFitText(key)}</span>
    <input type="${type}" name="${key}" value="${housingFitEsc(value)}" ${attributes}></label>`;
}

function housingFitSelect(key, current, options) {
  return `<label class="housing-fit-field"><span>${housingFitText(key)}</span><select name="${key}">
    ${Object.entries(options).map(([value, title]) => `<option value="${housingFitEsc(value)}"${value === current ? " selected" : ""}>${housingFitEsc(title)}</option>`).join("")}</select></label>`;
}

function housingFitWorkName(profile) {
  return workplaceDirectory.workplaces.find((item) => item.id === profile.workplaceId)?.name || profile.workplace || "";
}

function housingFitForm(profile, scope = "search") {
  const regions = Object.fromEntries(Object.entries(HOUSING_DISTRICTS).map(([key, title]) => [key, title]));
  const workAreas = Object.fromEntries(Object.entries(WORK_AREAS).map(([key, value]) => [key, localize(value)]));
  const workChosen = Boolean(profile.work || profile.workplaceId || profile.workLon != null);
  const location = housingFitWorkName(profile);
  const e = housingFitEsc;
  const stayDays = profile.from && profile.until ? (Date.parse(profile.until) - Date.parse(profile.from)) / 86400000 : null;
  const active = Object.entries(HOUSING_FIT_PRESETS).find(([, preset]) => stayDays === preset.days
    && profile.people === preset.people && profile.needs.length === preset.needs.length
    && preset.needs.every((need) => profile.needs.includes(need))
    && (!preset.maxMinutes || profile.maxMinutes === preset.maxMinutes))?.[0];
  return `<form id="housing-fit-form" class="housing-fit-form" data-fit-scope="${scope}">
    <div class="housing-fit-presets">${Object.keys(HOUSING_FIT_PRESETS).map((key) =>
      `<button type="button" class="button button-soft" data-fit-preset="${key}" aria-pressed="${active === key}">${housingFitText(key)}</button>`).join("")}</div>
    <h2>${housingFitText("criteria")}</h2>
    <div class="housing-fit-fields">
      ${housingFitInput("from", "date", profile.from)}
      ${housingFitInput("until", "date", profile.until)}
      ${housingFitInput("people", "number", profile.people, 'min="1" max="30" inputmode="numeric" required')}
      ${housingFitInput("monthlyBudget", "number", profile.monthlyBudget, 'min="0" max="100000000" inputmode="numeric"')}
      ${housingFitInput("depositBudget", "number", profile.depositBudget, 'min="0" max="1000000000" inputmode="numeric"')}
      ${housingFitSelect("area", profile.area, { "": housingFitText("all"), ...regions })}
      ${housingFitSelect("homeType", profile.homeType, { "": housingFitText("anyType"),
        ...Object.fromEntries(Object.keys(HOUSING_BUILDING_TYPES).map((key) => [key, housingFitText(key)])) })}
    </div>
    <fieldset class="housing-fit-needs"><legend>${housingFitText("requirements")}</legend>
      ${HOUSING_FIT_REQUIREMENTS.map((need) => `<label><input type="checkbox" name="needs" value="${need}"${profile.needs.includes(need) ? " checked" : ""}>${housingFitText(need)}</label>`).join("")}</fieldset>
    <details class="housing-fit-commute"${workChosen ? " open" : ""}>
      <summary>${housingFitText("commute")}</summary>
      <div class="housing-fit-work">
        <label class="housing-fit-field"><span>${housingFitText("workplace")}</span>
          <input type="search" maxlength="160" autocomplete="off" data-fit-work-query value="${e(location)}"></label>
        <div data-fit-work-matches class="housing-fit-work-matches" aria-live="polite" hidden></div>
        ${["workplaceId", "workplace", "workLon", "workLat"].map((key) => `<input type="hidden" name="${key}" value="${e(key === "workplace" ? location : profile[key])}">`).join("")}
        ${housingFitSelect("work", profile.work, { "": housingFitText("chooseWork"), ...workAreas })}
        <a class="text-link" href="#/dashboard?mode=commute">${housingFitText("workplacePin")}</a>
      </div>
      <div class="housing-fit-fields">
        ${housingFitSelect("mode", profile.mode, Object.fromEntries(HOUSING_FIT_MODES.map((key) => [key, housingFitText(key)])))}
        ${housingFitInput("maxMinutes", "number", profile.maxMinutes, 'min="1" max="240" inputmode="numeric"')}
        ${housingFitInput("departAt", "time", profile.departAt)}
        ${housingFitInput("arriveBy", "time", profile.arriveBy)}
        ${housingFitSelect("arriveNextDay", profile.arriveNextDay ? "next" : "same", {same:housingFitText("sameDay"), next:housingFitText("nextDay")})}
        ${housingFitInput("returnAt", "time", profile.returnAt)}
        ${housingFitSelect("returnNextDay", profile.returnNextDay ? "next" : "same", {same:housingFitText("sameDay"), next:housingFitText("nextDay")})}
        ${housingFitInput("travelDate", "date", profile.travelDate)}
      </div>
    </details>
    <p class="form-error" data-error role="alert"></p>
    <div class="housing-fit-actions"><button class="button" type="submit">${housingFitText("find")}</button>
      <button class="text-button" type="button" data-fit-reset>${housingFitText("reset")}</button></div>
  </form>`;
}

function renderHousingFitPage(params) {
  const profile = housingFitProfileFor(params);
  return `<section class="explorer-page housing-fit-page">
    <div class="explorer-heading"><h1>${housingFitText("title")}</h1></div>
    ${searchTabs("recommend")}
    ${housingCompareBar(params)}
    <div class="housing-fit-layout">${housingFitForm(profile)}
    <section data-fit-results="search" aria-label="${housingFitText("find")}"></section></div>
  </section>`;
}

function renderHousingFitComparison(params, ids) {
  const hasHomes = ids.length > 0;
  return `<section class="housing-fit-compare" data-fit-compare lang="${housingFitEsc(uiLanguage)}">
    <div class="housing-fit-compare-header"><h2>${housingFitText("compareTitle")}</h2>
      ${hasHomes ? `<button class="button button-soft" type="button" data-fit-report disabled>${housingFitText("report")}</button>` :
        `<a class="button button-soft" href="${housingFitEsc(housingFitConditionsHref(params))}">${housingFitText("find")}</a>`}
    </div>
    ${hasHomes ? `${publicCatalog.loaded ? `<details class="housing-fit-edit"><summary>${housingFitText("edit")}</summary>
      ${housingFitForm(housingFitProfileFor(params), "compare")}</details>` : ""}<div data-fit-results="compare"></div>`
      : '<p>' + housingFitText("noCompare") + '</p>'}
  </section>`;
}

function housingFitSetWork(form, row = null) {
  form.elements.workplaceId.value = row?.id || "";
  form.elements.workplace.value = row?.name || "";
  form.elements.workLon.value = row?.lon ?? "";
  form.elements.workLat.value = row?.lat ?? "";
  if (row && Object.hasOwn(WORK_AREAS, row.workArea)) form.elements.work.value = row.workArea;
}

function housingFitWorkOptions(form, query) {
  const output = form.querySelector("[data-fit-work-matches]");
  if (query.trim().length < 2) {
    output.hidden = true;
    return;
  }
  const matches = applicationWorkplaceMatches(query).flatMap(({ id, name, address }) => {
    const row = workplaceDirectory.workplaces.find((item) => item.id === id);
    return row && mapPointFor(row) ? [{id, name, address}] : [];
  });
  output.hidden = false;
  output.innerHTML = matches.length ? matches.map(({id,name,address}) =>
    `<button type="button" data-fit-work="${housingFitEsc(id)}"><strong>${housingFitEsc(name)}</strong> <small>${housingFitEsc(address)}</small></button>`).join("")
    : `<p>${housingFitText(workplaceDirectory.loaded ? "noWork" : "waitCatalog")}</p>`;
}

function refreshHousingFitCatalog() {
  const form = document.getElementById("housing-fit-form");
  if (!form) return;
  const query = form.querySelector("[data-fit-work-query]");
  const selected = form.elements.workplaceId.value;
  if (!query.value && selected) query.value = housingFitWorkName({workplaceId:selected});
  if (query.value && !selected && !form.elements.workLon.value) housingFitWorkOptions(form, query.value);
  housingFitRefresh();
}

function housingFitPreset(form, key) {
  const from = commuteDateShift(commuteToday(), 7);
  const settings = HOUSING_FIT_PRESETS[key];
  if (!settings) return;
  for (const button of form.querySelectorAll("[data-fit-preset]")) button.setAttribute("aria-pressed", String(button.dataset.fitPreset === key));
  form.elements.from.value = from;
  form.elements.until.value = commuteDateShift(from, settings.days);
  form.elements.people.value = settings.people;
  form.querySelectorAll('input[name="needs"]').forEach((input) => { input.checked = settings.needs.includes(input.value); });
  if (settings.maxMinutes) {
    form.elements.maxMinutes.value = settings.maxMinutes;
    form.querySelector("details.housing-fit-commute").open = true;
    form.querySelector("[data-fit-work-query]").focus();
  } else form.elements.from.focus();
}
function housingFitMoney(value) {
  return new Intl.NumberFormat(localeIntl(uiLanguage), {style:"currency", currency:"KRW", maximumFractionDigits:0}).format(value);
}

function housingFitFactValue(fact) {
  if (fact.reason === "lateArrival") return housingFitText("arriveBy") + " · " + housingFitText("mismatch");
  if (["walking-coverage", "route-coverage", "driving-coverage"].includes(fact.routeReason)) return housingFitText("routeCoverage");
  if (fact.routeReason === "timetable-unverified" && !Number.isFinite(fact.value)) return housingFitText("noTimetable");
  if (fact.reason === "noService" || fact.reason === "no-service") return housingFitText("noService");
  if (fact.reason === "noRoute" || fact.reason === "no-route") return housingFitText("noRoute");
  if (["monthlyBudget", "depositBudget"].includes(fact.key) && Number.isFinite(fact.value)) return housingFitMoney(fact.value);
  if (fact.key === "capacity" && Number.isFinite(fact.value)) return fact.value + housingFitText("valuePeople");
  if (fact.key === "homeType" && fact.value) return housingFitText(fact.value);
  if (["commuteOutbound", "commuteInbound"].includes(fact.key) && Number.isFinite(fact.value)) {
    const mode = fact.mode ? housingFitText(fact.mode) + " " : "";
    const note = fact.mode === "car" ? "carEstimate" : fact.reason === "partialRoute" ? "partialRoute" : "estimate";
    return mode + Math.ceil(fact.value) + housingFitText("valueMinutes") + (fact.estimated ? " · " + housingFitText(note) : "");
  }
  if (fact.key === "dates" && fact.value?.from && fact.value?.until && fact.status !== "check") {
    if (fact.reason === "minimumStay") return housingFitText("minimumStay") + " " + fact.value.minStayDays + housingFitText("valueDays");
    if (fact.reason === "maximumStay") return housingFitText("maximumStay") + " " + fact.value.maxStayDays + housingFitText("valueDays");
    return fact.value.from + " – " + fact.value.until;
  }
  return housingFitText({match:"confirmed", check:"pending", conflict:"mismatch"}[fact.status]);
}

function housingFitFacts(evaluation, compare = false) {
  const priority = new Map(["commuteOutbound", "commuteInbound", "dates", "capacity", "monthlyBudget", "depositBudget", "homeType",
    ...HOUSING_FIT_REQUIREMENTS, "availability", "area"].map((key, index) => [key, index]));
  const relevant = evaluation.facts.filter((fact) => fact.key !== "area");
  const ordered = relevant.toSorted((a,b) => (priority.get(a.key) ?? 99) - (priority.get(b.key) ?? 99));
  const shown = compare ? ordered : ordered.filter((fact) => fact.status !== "check" || fact.key.startsWith("commute")).slice(0, 6);
  const toCheck = compare ? [] : ordered.filter((fact) => fact.status === "check" && !fact.key.startsWith("commute"));
  const facts = shown.map((fact) => `<div data-fit-fact="${housingFitEsc(fact.key)}" data-fit-status="${housingFitEsc(fact.status)}">
    <dt>${housingFitText({monthlyBudget:"monthlyCost", depositBudget:"depositCost", dates:"availableDates"}[fact.key] || fact.key)}</dt><dd>${housingFitEsc(housingFitFactValue(fact))}</dd></div>`).join("");
  return (facts ? `<dl class="housing-fit-facts">${facts}</dl>` : "") + (toCheck.length
    ? `<p class="housing-fit-checklist"><strong>${housingFitText("checkBefore")}</strong> ${toCheck.map((fact) => housingFitText(fact.key)).join(" · ")}</p>` : "");
}

function housingFitRouteDetails(evaluation, profile) {
  if (!evaluation.route) return "";
  const rows = Object.entries(evaluation.route).flatMap(([direction, modes]) => Object.entries(modes).map(([mode, result]) => {
    const key = direction === "outbound" ? "commuteOutbound" : "commuteInbound";
    const fact = { key, ...housingFitCommuteFact(result, profile.maxMinutes, mode, direction === "outbound" ? profile : null) };
    const day = direction === "inbound" && profile.returnNextDay ? " · " + housingFitText("nextDay") : "";
    const travel = [Number.isFinite(result.boardMinute) && commuteTime(result.boardMinute),
      result.boardingLine && result.boardingLine + " " + (result.boardingStop || ""),
      Number.isFinite(result.arrivalMinute) && "→ " + commuteTime(result.arrivalMinute, {roundUp:true}),
      Number.isFinite(result.waitMinutes) && housingFitText("wait") + " " + Math.ceil(result.waitMinutes) + housingFitText("valueMinutes")].filter(Boolean);
    return `<div><dt>${housingFitText(key)} · ${housingFitText(mode)}${day}</dt>
      <dd>${housingFitEsc(housingFitFactValue(fact))}${travel.length ? `<small>${housingFitEsc(travel.join(" · "))}</small>` : ""}</dd></div>`;
  }));
  return rows.length ? `<details class="housing-fit-evidence"><summary>${housingFitText("routeDetails")}</summary>
    <dl>${rows.join("")}</dl></details>` : "";
}

function housingFitHousingLink(home, profile, kind) {
  const query = housingFitWorkParams(profile);
  if (kind === "apply") {
    query.set("fit", "1");
    if (home) query.set("home", home.id);
    if (query.has("work")) query.set("area", query.get("work"));
    return "#/apply?" + query;
  }
  if (kind === "route") {
    query.set("mode", "commute");
    query.set("routeHome", home.id);
    query.set("view", "map");
    for (const key of ["departAt","returnAt","travelDate"]) query.set(key, profile[key]);
    query.set("returnNextDay", profile.returnNextDay ? "1" : "0");
  } else {
    query.set("mode", "map");
    query.set("view", "map");
    query.set("candidate", home.id);
  }
  return "#/dashboard?" + query;
}

function housingFitCard(evaluation, task, compare = false) {
  const {home, tier} = evaluation;
  const {profile, work} = task;
  const badge = {matched:"fitMatched", check:"fitCheck", conflict:"fitConflict"}[tier] || "fitCheck";
  const name = housingCompareName(home);
  const address = housingDisplayAddress(home);
  const type = housingFitHomeType(home);
  const {url} = housingCompareProvenance(home);
  const source = url ? `<a class="text-link" href="${housingFitEsc(url)}" target="_blank" rel="noopener noreferrer">${housingFitText("sourceRecord")}</a>` : "";
  const map = home.coordinate ? `<a class="text-link" href="${housingFitEsc(housingFitHousingLink(home, profile, "map"))}">${housingFitText("map")}</a>` : "";
  const route = home.coordinate && work ? `<a class="text-link" href="${housingFitEsc(housingFitHousingLink(home, profile, "route"))}">${housingFitText("route")}</a>` : "";
  const apply = compare ? "" : `<a class="text-link" href="${housingFitEsc(housingFitHousingLink(home, profile, "apply"))}">${housingFitText("apply")}</a>`;
  const compareButton = compare ? "" : housingCompareButton(home.id);
  const carPending = housingFitDrivingJobs.has(housingFitDrivingKey(task, home));
  const driving = housingFitDriving.get(housingFitDrivingKey(task, home));
  const carChecked = driving && !Object.values(driving).some((leg) => leg.car?.retryable);
  const car = profile.mode === "car" && work && home.coordinate && !carChecked
    ? `<button type="button" class="button button-soft" data-fit-car="${housingFitEsc(home.id)}"${carPending ? " disabled" : ""}>${housingFitText(carPending ? "routeLoading" : "checkCar")}</button>` : "";
  return `<article class="housing-fit-card" data-fit-home="${housingFitEsc(home.id)}">
    <div class="housing-fit-card-heading"><div><span class="housing-fit-status" data-fit-tier="${housingFitEsc(tier)}">${housingFitText(badge)}</span>
      <h3>${housingFitEsc(name)}</h3>${address ? `<p>${housingFitEsc(address)}</p>` : ""}
      ${type ? `<p class="housing-fit-origin">${housingFitText(type)}</p>` : ""}</div>${compareButton}</div>
    ${housingFitFacts(evaluation, compare)}
    ${housingFitRouteDetails(evaluation, profile)}
    <div class="housing-fit-card-actions">${map}${route}${car}${source}${apply}</div>
  </article>`;
}

function housingFitCatalog(scope) {
  const catalog = housingCompareCatalog();
  const records = scope === "compare"
    ? housingCompareRead().flatMap((id) => catalog.has(id) ? [catalog.get(id)] : [])
    : [...catalog.values()];
  return records.map((home) => ({ ...home, coordinate: catalogHomePoint(home) }));
}

function housingFitTask(output) {
  const {params} = readRoute();
  const scope = output.dataset.fitResults;
  const profile = housingFitProfileFor(params);
  const work = commuteFinderTarget(housingFitWorkParams(profile));
  const homes = housingFitCatalog(scope);
  const limit = scope === "compare" ? 3 : HOUSING_FIT_BATCH + housingFitExpanded * HOUSING_FIT_BATCH;
  const key = JSON.stringify([scope, profile, work?.point, homes.length, scope === "compare" ? homes.map((home) => home.id) : null, limit]);
  return {scope, profile, work, homes, key, limit};
}

function housingFitDrivingKey(task, home) {
  return task.work ? JSON.stringify([home.id, home.coordinate, task.work.point]) : "";
}

function housingFitRoutePool(task) {
  const candidates = rankHousingFit(task.homes, task.profile).filter(({home, excluded, tier}) =>
    !excluded && home.coordinate && (tier !== "conflict" || task.scope === "compare"));
  if (task.scope === "compare") return candidates.map(({home}) => home);
  const nearest = candidates.map(({home,score}) => ({
    home, score, distance: distanceKm(home.coordinate, task.work.point),
  })).sort((a,b) => b.score - a.score || a.distance - b.distance || a.home.id.localeCompare(b.home.id));
  const picked = [];
  const deferred = [];
  const areas = new Map();
  for (const {home} of nearest) {
    const limit = task.profile.area && home.area === task.profile.area ? 12 : 6;
    const count = areas.get(home.area) || 0;
    if (count >= limit) deferred.push(home);
    else { picked.push(home); areas.set(home.area, count + 1); }
  }
  return [...picked, ...deferred].slice(0, task.limit);
}

function housingFitResultsMarkup(run) {
  const {task, routes, loading, error} = run;
  const evidence = new Map(routes);
  const search = task.scope === "search";
  const evaluated = search && task.work ? run.pool : task.homes;
  for (const home of evaluated) {
    const driving = housingFitDriving.get(housingFitDrivingKey(task, home));
    if (driving && task.profile.mode === "car") evidence.set(home.id, driving);
  }
  const inspected = search
    ? rankHousingFit(evaluated, task.profile, evidence).filter((item) => !item.excluded && item.tier !== "conflict")
    : task.homes.map((home) => evaluateHousingFit(home, task.profile, evidence.get(home.id)));
  const visible = search ? inspected.slice(0, 9 + 9 * housingFitExpanded) : inspected;
  run.reportRows = visible;
  const retry = task.profile.mode !== "car" && !loading && (error || [...routes.values()].some((route) => Object.values(route)
    .some((modes) => Object.values(modes).some((metric) => metric.retryable))));
  const notices = loading || retry || error ? `<div class="housing-fit-route-status" role="status">
    ${housingFitText(loading ? "routeLoading" : "routePartial")}
    ${retry ? `<button type="button" class="text-button" data-fit-route-retry>${housingFitText("checkRoutes")}</button>` : ""}</div>` : "";
  const hasMore = search && (inspected.length > visible.length || Boolean(task.work && run.pool.length === task.limit));
  const sections = visible.length ? `<div class="housing-fit-results-grid">${visible.map((row) => housingFitCard(row, task, !search)).join("")}</div>`
    : `<div class="housing-fit-empty"><p>${housingFitText("noResults")}</p></div>`;
  const work = task.work ? `<p class="housing-fit-work-summary">${housingFitEsc(task.work.name)} · ${housingFitText(task.profile.mode)}</p>` : "";
  return (search ? `<div class="housing-fit-results-heading"><h2>${housingFitText("results")}</h2>${work}</div>` : work) + notices + sections +
    (hasMore ? `<button type="button" class="button button-soft housing-fit-more" data-fit-more>${housingFitText("more")}</button>` : "") +
    (search ? `<div class="housing-fit-next">
      <a class="button button-soft" href="${housingFitEsc(housingFitHousingLink(null, task.profile, "apply"))}">${housingFitText("apply")}</a>
      <a class="text-link" href="#/support">${housingFitText("support")}</a></div>` : "");
}

function housingFitDraw(run) {
  const output = document.querySelector("[data-fit-results]");
  if (!output || housingFitRun !== run || output.dataset.fitResults !== run.task.scope) return;
  const activeId = output.contains(document.activeElement) ? document.activeElement.dataset.fitCar : "";
  const openRoutes = new Set([...output.querySelectorAll(".housing-fit-evidence[open]")].map((details) => details.closest("[data-fit-home]").dataset.fitHome));
  output.innerHTML = housingFitResultsMarkup(run);
  for (const details of output.querySelectorAll(".housing-fit-evidence")) {
    details.open = openRoutes.has(details.closest("[data-fit-home]").dataset.fitHome);
  }
  const report = output.closest("[data-fit-compare]")?.querySelector("[data-fit-report]");
  if (report) report.disabled = !run.reportRows.length;
  if (activeId) [...output.querySelectorAll("[data-fit-car]")].find((item) => item.dataset.fitCar === activeId)?.focus({preventScroll:true});
}

async function housingFitCheckRoutes(run) {
  const {task, controller} = run;
  try {
    const outstanding = run.pool.filter((home) => !run.routes.has(home.id));
    for (let start = 0; start < outstanding.length; start += HOUSING_FIT_BATCH) {
      const batch = await loadHousingFitRoutes(outstanding.slice(start, start + HOUSING_FIT_BATCH), task.work.point, task.profile, controller.signal);
      if (controller.signal.aborted || housingFitRun !== run) return;
      for (const [id, facts] of batch) run.routes.set(id, facts);
      housingFitDraw(run);
    }
  } catch (e) {
    if (controller.signal.aborted) return;
    run.error = true;
  } finally {
    if (housingFitRun === run) {
      run.loading = false;
      housingFitDraw(run);
    }
  }
}

function housingFitRefresh() {
  const output = document.querySelector("[data-fit-results]");
  if (!output) {
    housingFitRun?.controller.abort();
    housingFitRun = null;
    return;
  }
  if (!publicCatalog.loaded) {
    output.innerHTML = publicCatalog.error
      ? `<div class="housing-fit-empty"><p>${housingFitText("loadError")}</p><button type="button" class="button button-soft" data-fit-retry>${housingFitText("retry")}</button></div>`
      : `<p class="housing-fit-route-status" role="status">${housingFitText("waitCatalog")}</p>`;
    return;
  }
  const task = housingFitTask(output);
  if (task.scope === "search" && !housingFitSaved() && !task.work) {
    output.innerHTML = `<div class="housing-fit-empty"><p>${housingFitText("setCriteria")}</p></div>`;
    return;
  }
  if (housingFitRun?.task.key === task.key) { housingFitDraw(housingFitRun); return; }
  const previous = housingFitRun;
  previous?.controller.abort();
  const routes = previous && JSON.stringify(previous.task.profile) === JSON.stringify(task.profile)
    ? new Map(previous.routes) : new Map();
  const pool = task.work ? housingFitRoutePool(task) : task.homes;
  const loading = Boolean(task.work && task.profile.mode !== "car" && pool.some((home) => !routes.has(home.id)));
  const run = {task, pool, routes, loading, error:false, controller:new AbortController()};
  housingFitRun = run;
  housingFitDraw(run);
  if (loading) void housingFitCheckRoutes(run);
}

async function housingFitCheckCar(id) {
  const run = housingFitRun;
  const home = run?.task.homes.find((item) => item.id === id);
  if (!home?.coordinate || !run.task.work) return;
  const key = housingFitDrivingKey(run.task,home);
  if (housingFitDrivingJobs.has(key)) return;
  const controller = new AbortController();
  housingFitDrivingJobs.set(key, controller);
  housingFitDraw(run);
  try {
    const route = await loadHousingFitCar(home, run.task.work.point, controller.signal);
    if (!controller.signal.aborted) {
      housingFitDriving.set(key, route);
      if (housingFitDriving.size > 30) housingFitDriving.delete(housingFitDriving.keys().next().value);
    }
  } catch {
    if (!controller.signal.aborted) run.error = true;
  } finally {
    housingFitDrivingJobs.delete(key);
    housingFitDraw(run);
  }
}

function housingFitSubmit(form) {
  const data = new FormData(form);
  const profile = housingFitNormalize({ ...Object.fromEntries(data), needs:data.getAll("needs") });
  const error = form.querySelector("[data-error]");
  if ((profile.from || profile.until) && (!profile.from || !profile.until || profile.until <= profile.from)) {
    error.textContent = housingFitText("invalidDates");
    return;
  }
  if (form.querySelector("[data-fit-work-query]").value.trim() && !profile.workplaceId && profile.workLon == null) {
    error.textContent = housingFitText("invalidWork");
    return;
  }
  const departure = housingFitClockMinutes(profile.departAt);
  const arrivalTarget = profile.arriveBy ? housingFitClockMinutes(profile.arriveBy) + (profile.arriveNextDay ? 1440 : 0) : departure;
  const returning = housingFitClockMinutes(profile.returnAt) + (profile.returnNextDay ? 1440 : 0);
  if ((profile.work || profile.workplaceId || profile.workLon != null) && (arrivalTarget < departure || returning < arrivalTarget)) {
    error.textContent = housingFitText("checkShift");
    form.querySelector("details.housing-fit-commute").open = true;
    return;
  }
  error.textContent = "";
  housingFitExpanded = 0;
  housingFitStore(profile);
  const params = readRoute().params;
  if (form.dataset.fitScope === "compare") {
    for (const key of ["work","workplaceId","workplace","workLon","workLat"]) params.delete(key);
    for (const [key, value] of housingFitWorkParams(profile)) params.set(key,value);
    go("/compare" + (params.size ? "?" + params : ""));
  } else if (["work","workplaceId","workLon","workLat"].some((key) => params.has(key))) {
    go("/dashboard?mode=recommend");
  } else housingFitRefresh();
}

function initHousingFitExperience() {
  if (!housingFitEventsBound) {
    housingFitEventsBound = true;
    document.addEventListener("submit", (event) => {
      if (event.target.id !== "housing-fit-form") return;
      event.preventDefault();
      housingFitSubmit(event.target);
    });
    document.addEventListener("input", (event) => {
      if (!event.target.matches("[data-fit-work-query]")) return;
      const form = event.target.form;
      if (form.elements.workplaceId.value || form.elements.workLon.value) form.elements.work.value = "";
      housingFitSetWork(form);
      housingFitWorkOptions(form, event.target.value);
    });
    document.addEventListener("change", (event) => {
      if (event.target.name !== "work" || event.target.form?.id !== "housing-fit-form") return;
      housingFitSetWork(event.target.form);
      event.target.form.querySelector("[data-fit-work-query]").value = "";
      event.target.form.querySelector("[data-fit-work-matches]").hidden = true;
    });
    document.addEventListener("click", (event) => {
      const button = event.target.closest("[data-fit-work],[data-fit-preset],[data-fit-reset],[data-fit-more],[data-fit-car],[data-fit-retry],[data-fit-route-retry],[data-fit-report]");
      if (!button) return;
      const form = button.closest("#housing-fit-form");
      if (button.hasAttribute("data-fit-reset")) {
        housingFitExpanded = 0;
        housingFitRun?.controller.abort();
        housingFitRun = null;
        housingFitStore(null);
        go(form?.dataset.fitScope === "compare" ? "/compare" : "/dashboard?mode=recommend");
      } else if (button.hasAttribute("data-fit-more")) {
        housingFitExpanded++;
        housingFitRefresh();
      } else if (button.hasAttribute("data-fit-car")) {
        void housingFitCheckCar(button.dataset.fitCar);
      } else if (button.hasAttribute("data-fit-report")) {
        if (housingFitRun?.reportRows?.length) openHousingFitReport(housingFitRun);
      } else if (button.hasAttribute("data-fit-route-retry")) {
        const run = housingFitRun;
        if (!run || run.loading) return;
        for (const [id, route] of run.routes) {
          if (Object.values(route).some((modes) => Object.values(modes).some((metric) => metric.retryable))) run.routes.delete(id);
        }
        run.error = false;
        run.loading = true;
        housingFitDraw(run);
        void housingFitCheckRoutes(run);
      } else if (button.hasAttribute("data-fit-retry")) {
        publicCatalog.error = "";
        publicCatalog.loaded = false;
        void loadPublicCatalog();
        housingFitRefresh();
      } else if (button.hasAttribute("data-fit-preset") && form) {
        housingFitPreset(form, button.dataset.fitPreset);
      } else if (button.hasAttribute("data-fit-work") && form) {
        const row = workplaceDirectory.workplaces.find((item) => item.id === button.dataset.fitWork);
        if (!row) return;
        housingFitSetWork(form,row);
        form.querySelector("[data-fit-work-query]").value = row.name;
        form.querySelector("[data-fit-work-matches]").hidden = true;
        form.querySelector("[data-fit-work-query]").focus();
      }
    });
  }
  if (!document.querySelector("[data-fit-results]")) {
    for (const job of housingFitDrivingJobs.values()) job.abort();
  }
  housingFitRefresh();
}

function applyHousingFitContext(form, params) {
  if (form.dataset.fitApplied || params.get("fit") !== "1") return;
  const profile = housingFitSaved();
  if (!profile) return;
  form.dataset.fitApplied = "true";
  const fields = { moveIn:profile.from, moveOut:profile.until, people:profile.people,
    workFrom:profile.arriveBy, workTo:profile.returnAt };
  const saved = stored(INTAKE_DRAFT_KEY, "", true);
  let draft;
  try { draft = JSON.parse(saved); } catch { draft = null; }
  const draftEdited = ["alias","moveIn","moveOut","budget","contactEmail","workFrom","workTo"].some((name) => draft?.values?.[name]);
  for (const [key,value] of Object.entries(fields)) {
    const field = form.elements.namedItem(key);
    if (!field || value == null || value === "" || (draftEdited && field.value)) continue;
    if (key === "people" && value > 12) continue;
    field.value = value;
  }
  const interests = profile.needs.map((need) => HOUSING_FIT_COPY[need][0]);
  if (profile.homeType) interests.unshift(HOUSING_BUILDING_TYPES[profile.homeType]);
  const deposit = profile.depositBudget == null ? "" : "보증금 상한 " + profile.depositBudget.toLocaleString("ko") + "원";
  const commute = profile.workplaceId || profile.work || profile.workLon != null
    ? "편도 " + profile.maxMinutes + "분 · " + HOUSING_FIT_COPY[profile.mode][0] + " · 출근 출발 " + profile.departAt + " · 귀가 출발 " + profile.returnAt : "";
  const housingBudget = profile.monthlyBudget == null ? "" : "월 주거비 상한 " + profile.monthlyBudget.toLocaleString("ko") + "원";
  const people = profile.people <= 12 ? "" : "거주 인원 " + profile.people + "명";
  const conditions = [people,housingBudget,deposit,...interests,commute].filter(Boolean).join(" / ");
  if (conditions && !draft?.values?.notes?.trim()) {
    const note = form.elements.notes;
    const existing = note.value.trim();
    note.value = [existing, "희망 주거 조건: " + conditions].filter(Boolean).join("\n").slice(0,280);
  }
  persistIntakeDraft(form);
  initIntakeExperience();
}
