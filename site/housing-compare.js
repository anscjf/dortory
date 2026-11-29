// The comparison tray stores only public catalog IDs on this device.
const HOUSING_COMPARE_KEY = "dortory-housing-compare-v1";
let housingCompareMemory = null;
let housingCompareStorageAvailable = true;
let housingCompareEventsBound = false;

const HOUSING_COMPARE_COPY = {
  ko: {
    photos:"사진·로드뷰",
    title:"주택 비교", add:"비교에 담기", selected:"비교에 담음", remove:"비교에서 빼기", clear:"전체 비우기", compare:"나란히 비교", selectedCount:"비교할 집", max:"집은 최대 3곳까지 비교할 수 있어요. 먼저 한 곳을 빼 주세요.", added:"비교 목록에 담았습니다.", removed:"비교 목록에서 뺐습니다.", temporary:"브라우저 저장소를 사용할 수 없어 현재 화면에서만 유지됩니다.", fallback:"비교 화면을 영어로 표시합니다.", empty:"비교할 집이 없습니다", emptyHint:"집 찾기에서 ‘비교에 담기’를 선택하세요.", find:"집 찾기로 돌아가기", favorites:"관심 주택에서 담기", work:"근무 권역", chooseWork:"근무 권역을 선택하세요", workHint:"실제 승하차 위치와 근무시간 적합 여부는 상담에서 확인하세요.", workChanged:"근무 권역을 바꿨습니다.", route:"비교할 통근편", routeCount:"개의 확인된 노선", noRoute:"이 근무 권역의 확인된 왕복편 없음", workNeeded:"근무 권역 선택 필요", verified:"입주 조건 확인", unconfirmed:"입주 조건 미확인", missing:"현재 목록에서 찾을 수 없는 집", missingHint:"이 집을 목록에서 빼고 다시 선택하세요.", loading:"주거·통근 정보를 불러오고 있어요", loadError:"주거 정보를 불러오지 못했어요", retry:"다시 불러오기", unknown:"미확인", people:"명", minutes:"분", transfers:"회", costs:"비용", deposit:"보증금", rent:"월세", bills:"관리비·공과금", commute:"월 통근비", monthly:"월 총비용", monthlyHint:"월세 + 관리비·공과금 + 통근비", totalUnknown:"모든 비용 확인 후 계산", travel:"통근", outbound:"출근편 출발", arrival:"근무지 도착", inbound:"귀가편 출발", homeArrival:"귀가편 기준 집 도착", rideHome:"귀가편 출발 후 이동", walk:"승차 지점까지 도보", transferCount:"귀가편 환승", housing:"입주 조건과 정보 출처", from:"입주 가능일", until:"계약 가능 종료일", capacity:"거주 가능 인원", status:"확인 상태", checked:"조건 확인일", source:"정보 출처", published:"원문 기준일", captured:"자료 수집일", staffLedger:"담당자 주택 대장", officialSource:"원문 보기", sourceUnknown:"원문 연결 정보 없음", publicHint:"공개 자료의 입주 가능 여부와 비용은 상담에서 확인하세요.", nextDay:"다음 날", map:"지도에서 보기", apply:"이 집 상담하기", comparisonTable:"선택한 집의 주거비와 통근 조건 비교", registered:"담당자 확인 정보", research:"공개 참고 자료", noFavorites:"관심 주택에 저장한 집이 현재 목록에 없습니다.", routeUnknown:"노선 확인 필요", areaRoute:"권역 기준 노선", refresh:"주거 정보 새로 확인", nextStep:"다음 단계", sourceDateUnknown:"기준일 미기재", removeNamed:"비교에서 빼기: ", clearMessage:"비교 목록을 비웠습니다.", referenceOnly:"주거 활용 가능 여부 상담 대상"
  },
  vi: {
    photos:"Ảnh và góc nhìn đường phố",
    title:"So sánh nhà", add:"Thêm so sánh", selected:"Đã thêm so sánh", remove:"Bỏ khỏi so sánh", clear:"Xóa tất cả", compare:"So sánh cạnh nhau", selectedCount:"Nhà để so sánh", max:"Chỉ so sánh tối đa 3 nhà. Hãy bỏ một nhà trước.", added:"Đã thêm vào danh sách so sánh.", removed:"Đã bỏ khỏi danh sách so sánh.", temporary:"Không dùng được bộ nhớ trình duyệt. Danh sách chỉ giữ trong trang hiện tại.", fallback:"Màn hình so sánh hiển thị bằng tiếng Anh.", empty:"Chưa có nhà để so sánh", emptyHint:"Nhấn ‘Thêm so sánh’ khi tìm nhà.", find:"Quay lại tìm nhà", favorites:"Thêm từ nhà quan tâm", work:"Khu vực làm việc", chooseWork:"Chọn khu vực làm việc", workHint:"Hỏi nhân viên về điểm đón thực tế và sự phù hợp với ca làm.", workChanged:"Đã đổi khu vực làm việc.", route:"Chuyến đi để so sánh", routeCount:"chuyến đã xác nhận", noRoute:"Chưa có chuyến hai chiều được xác nhận cho khu vực này", workNeeded:"Chọn khu vực làm việc", verified:"Đã kiểm tra điều kiện", unconfirmed:"Chưa kiểm tra điều kiện", missing:"Không tìm thấy nhà trong danh sách hiện tại", missingHint:"Hãy bỏ nhà này rồi chọn lại.", loading:"Đang tải thông tin nhà ở và đi lại", loadError:"Không tải được thông tin nhà ở", retry:"Thử lại", unknown:"Chưa xác nhận", people:"người", minutes:"phút", transfers:"lần", costs:"Chi phí", deposit:"Tiền đặt cọc", rent:"Tiền thuê", bills:"Phí quản lý và tiện ích", commute:"Phí đi làm hằng tháng", monthly:"Tổng mỗi tháng", monthlyHint:"Tiền thuê + phí quản lý + đi lại", totalUnknown:"Tính sau khi xác nhận đủ chi phí", travel:"Đi làm", outbound:"Khởi hành đi làm", arrival:"Đến nơi làm việc", inbound:"Khởi hành về nhà", homeArrival:"Đến nhà theo chuyến về", rideHome:"Thời gian từ chuyến về đến nhà", walk:"Đi bộ đến điểm đón", transferCount:"Chuyển xe khi về", housing:"Điều kiện vào ở và nguồn tin", from:"Ngày có thể vào ở", until:"Kết thúc thời hạn hợp đồng", capacity:"Số người có thể ở", status:"Tình trạng kiểm tra", checked:"Ngày kiểm tra điều kiện", source:"Nguồn thông tin", published:"Ngày của nguồn gốc", captured:"Ngày thu thập", staffLedger:"Sổ nhà ở của nhân viên", officialSource:"Xem nguồn gốc", sourceUnknown:"Chưa có liên kết nguồn", publicHint:"Hỏi nhân viên về tình trạng cho thuê hiện tại và chi phí của các nhà trong nguồn công khai.", nextDay:"ngày hôm sau", map:"Xem trên bản đồ", apply:"Tư vấn về nhà này", comparisonTable:"So sánh chi phí nhà ở và đi lại của nhà đã chọn", registered:"Thông tin nhân viên đã kiểm tra", research:"Dữ liệu tham khảo công khai", noFavorites:"Không tìm thấy nhà quan tâm trong danh sách hiện tại.", routeUnknown:"Cần xác nhận chuyến đi", areaRoute:"Chuyến theo khu vực", refresh:"Kiểm tra lại thông tin nhà", nextStep:"Bước tiếp theo", sourceDateUnknown:"Không nêu ngày", removeNamed:"Bỏ khỏi so sánh: ", clearMessage:"Đã xóa danh sách so sánh.", referenceOnly:"Cần tư vấn khả năng dùng làm nhà ở"
  },
  en: {
    photos:"Photos and street view",
    title:"Compare homes", add:"Add to compare", selected:"Added to compare", remove:"Remove from comparison", clear:"Clear all", compare:"Compare side by side", selectedCount:"Homes to compare", max:"You can compare up to 3 homes. Remove one before adding another.", added:"Added to your comparison.", removed:"Removed from your comparison.", temporary:"Browser storage is unavailable. Your selection lasts only in this page session.", fallback:"English is shown for this comparison.", empty:"No homes to compare", emptyHint:"Choose ‘Add to compare’ when finding homes.", find:"Back to finding homes", favorites:"Add from saved homes", work:"Work area", chooseWork:"Choose a work area", workHint:"Ask a counselor about actual stops and whether the trip fits your shift.", workChanged:"Work area changed.", route:"Route to compare", routeCount:"verified routes", noRoute:"No verified round trip to this work area", workNeeded:"Choose a work area", verified:"Housing conditions checked", unconfirmed:"Housing conditions unconfirmed", missing:"Home not found in the current catalog", missingHint:"Remove this home and choose another.", loading:"Loading housing and travel information", loadError:"Housing information could not be loaded", retry:"Try again", unknown:"Unconfirmed", people:"people", minutes:"min", transfers:"changes", costs:"Costs", deposit:"Deposit", rent:"Rent", bills:"Management and utility bills", commute:"Monthly travel cost", monthly:"Monthly total", monthlyHint:"Rent + bills + travel", totalUnknown:"Calculated after all costs are confirmed", travel:"Commute", outbound:"Outbound departure", arrival:"Workplace arrival", inbound:"Return departure", homeArrival:"Home arrival on the return route", rideHome:"Return departure to home", walk:"Walk to pickup point", transferCount:"Changes on the way home", housing:"Housing conditions and provenance", from:"Available from", until:"Contract available until", capacity:"Occupancy capacity", status:"Verification status", checked:"Conditions checked", source:"Information source", published:"Original source date", captured:"Collected", staffLedger:"Staff housing register", officialSource:"View original source", sourceUnknown:"No original source link", publicHint:"Ask a counselor about current availability and costs for homes from public sources.", nextDay:"next day", map:"View on map", apply:"Ask about this home", comparisonTable:"Comparison of selected homes, housing costs and travel", registered:"Staff-verified information", research:"Public reference information", noFavorites:"Your saved homes are not in the current catalog.", routeUnknown:"Route verification needed", areaRoute:"Route to the work area", refresh:"Check housing information again", nextStep:"Next step", sourceDateUnknown:"Date not stated", removeNamed:"Remove from comparison: ", clearMessage:"Comparison cleared.", referenceOnly:"Consultation needed on residential use"
  }
};

function housingCompareLocale() { return typeof uiLanguage === "string" && ["ko","vi","en"].includes(uiLanguage) ? uiLanguage : "en"; }
function housingCompareText(key) { return HOUSING_COMPARE_COPY[housingCompareLocale()][key] || HOUSING_COMPARE_COPY.en[key] || key; }
function housingCompareEscape(value) { return String(value ?? "").replace(/[&<>"']/g, token => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[token]); }
function housingCompareIcon(name) { return typeof uiIcon === "function" ? uiIcon(name) : ""; }
function housingCompareLocalized(value) { return typeof value === "string" ? value : value?.[housingCompareLocale()] || value?.en || value?.vi || value?.ko || ""; }

function housingCompareRead() {
  if (housingCompareMemory) return housingCompareMemory;
  housingCompareMemory = [];
  try {
    const saved = JSON.parse(localStorage.getItem(HOUSING_COMPARE_KEY) || "null");
    if (saved?.version === 1 && Array.isArray(saved.ids)) housingCompareMemory = [...new Set(saved.ids.filter(id => typeof id === "string" && id.length > 0 && id.length <= 200))].slice(0,3);
  } catch { housingCompareStorageAvailable = false; }
  return housingCompareMemory;
}

function housingCompareWrite(ids) {
  housingCompareMemory = [...new Set(ids.filter(id => typeof id === "string" && id.length > 0 && id.length <= 200))].slice(0,3);
  try { localStorage.setItem(HOUSING_COMPARE_KEY, JSON.stringify({version:1,ids:housingCompareMemory})); housingCompareStorageAvailable = true; }
  catch { housingCompareStorageAvailable = false; }
}

function housingCompareCatalog() {
  const entries = typeof catalogEntries === "function" ? catalogEntries() : [];
  const found = new Map();
  for (const home of entries) {
    if (!home || typeof home.id !== "string") continue;
    const previous = found.get(home.id);
    if (!previous || (!previous.verified && home.verified)) found.set(home.id,home);
  }
  return found;
}

function housingCompareVerified(home) { return Boolean(home?.verified && home.origin !== "public" && home.origin !== "research" && home.ready !== false); }
function housingCompareAmount(value) { return Number.isSafeInteger(value) && value >= 0; }
function housingCompareTime(value) { return typeof value === "string" && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value); }
function housingCompareSafeUrl(value) { try { const url = new URL(value); return ["http:","https:"].includes(url.protocol) && !url.username && !url.password ? url.href : ""; } catch { return ""; } }
function housingCompareFormatMoney(value) { return new Intl.NumberFormat(({ko:"ko-KR",vi:"vi-VN",en:"en-GB"})[housingCompareLocale()],{style:"currency",currency:"KRW",maximumFractionDigits:0}).format(value); }
function housingCompareDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || "")) return housingCompareText("unknown");
  const date = new Date(value + "T12:00:00+09:00");
  if (!Number.isFinite(date.getTime())) return housingCompareText("unknown");
  return new Intl.DateTimeFormat(({ko:"ko-KR",vi:"vi-VN",en:"en-GB"})[housingCompareLocale()],{year:"numeric",month:"short",day:"numeric",timeZone:"Asia/Seoul"}).format(date);
}

function housingCompareName(home) {
  if (!home) return housingCompareText("missing");
  const name = String(home.name || home.address || home.id);
  return /^\([\d-]+\)$/.test(name) ? String(home.address || name).replace(/^충청남도\s+서천군\s+/,"") : name.replace(/\s*·\s*OSM\s+\d+$/, "");
}

function housingCompareParams(params) {
  if (params instanceof URLSearchParams) return new URLSearchParams(params);
  if (typeof readRoute === "function") return new URLSearchParams(readRoute().params);
  return new URLSearchParams();
}

function housingCompareLink(path, params, homeId = "") {
  const query = housingCompareParams(params);
  for (const key of [...query.keys()]) if (key.startsWith("compare-route-")) query.delete(key);
  if (path === "/apply") {
    const application = new URLSearchParams();
    if (homeId) application.set("home",homeId);
    if (query.get("work")) application.set("area",query.get("work"));
    for (const key of ["workplaceId","workplace","workLon","workLat"]) if (query.has(key)) application.set(key,query.get(key));
    return path + (application.size ? "?" + application : "");
  }
  if (homeId) query.set("candidate",homeId);
  if (path === "/compare") { query.delete("candidate"); query.delete("page"); }
  return path + (query.size ? "?" + query : "");
}

function housingCompareRoutes(home, work) {
  if (!home || !work || typeof publicCatalog === "undefined") return [];
  return (publicCatalog.transits || []).filter(route => route?.homeId === home.id && route.work === work && route.ready === true && housingCompareTime(route.outbound) && housingCompareTime(route.arrival) && housingCompareTime(route.inbound))
    .sort((a,b) => (Number.isInteger(a.rideHome) && a.rideHome >= 0 ? a.rideHome : Infinity) - (Number.isInteger(b.rideHome) && b.rideHome >= 0 ? b.rideHome : Infinity) || (housingCompareAmount(a.cost) ? a.cost : Infinity) - (housingCompareAmount(b.cost) ? b.cost : Infinity) || String(a.id).localeCompare(String(b.id)));
}

function housingCompareColumn(id, params, catalog = housingCompareCatalog()) {
  const home = catalog.get(id);
  const work = params.get("work") || "";
  const routes = housingCompareRoutes(home,work);
  const route = routes.find(item => item.id === params.get("compare-route-" + id)) || routes[0] || null;
  const verified = housingCompareVerified(home);
  const rent = verified && housingCompareAmount(home.rent) ? home.rent : null;
  const bills = verified && housingCompareAmount(home.bills) ? home.bills : null;
  const commute = route && housingCompareAmount(route.cost) ? route.cost : null;
  const sum = rent !== null && bills !== null && commute !== null ? rent + bills + commute : null;
  const monthly = housingCompareAmount(sum) ? sum : null;
  return { id,home,work,routes,route,verified,rent,bills,commute,monthly };
}

function housingCompareButton(homeId) {
  const selected = housingCompareRead().includes(homeId);
  const home = housingCompareCatalog().get(homeId);
  const caption = housingCompareText(selected ? "selected" : "add");
  return '<button class="housing-compare-toggle' + (selected ? ' is-selected' : '') + '" type="button" data-housing-compare-toggle="' + housingCompareEscape(homeId) + '" aria-pressed="' + selected + '" aria-label="' + housingCompareEscape(caption + ": " + (home ? housingCompareName(home) : homeId)) + '">' + housingCompareIcon(selected ? "check" : "grid") + '<span>' + housingCompareEscape(caption) + '</span></button>';
}

function housingCompareBar(params) {
  const ids = housingCompareRead();
  if (!ids.length) return "";
  const catalog = housingCompareCatalog();
  return '<aside class="housing-compare-bar" aria-label="' + housingCompareEscape(housingCompareText("selectedCount")) + '"><div class="housing-compare-bar-summary"><span class="housing-compare-bar-icon" aria-hidden="true">' + housingCompareIcon("grid") + '</span><div><strong>' + housingCompareEscape(housingCompareText("selectedCount")) + ' <b>' + ids.length + '<small>/3</small></b></strong><div class="housing-compare-bar-names">' + ids.map(id => '<span>' + housingCompareEscape(catalog.has(id) ? housingCompareName(catalog.get(id)) : id) + '</span>').join("") + '</div></div></div><a class="button" href="#' + housingCompareEscape(housingCompareLink("/compare",params)) + '">' + housingCompareEscape(housingCompareText("compare")) + ' →</a></aside>';
}

function housingCompareUnknown(message = "") { return '<span class="housing-compare-unknown">' + housingCompareEscape(message || housingCompareText("unknown")) + '</span>'; }
function housingCompareCost(value) { return value !== null && housingCompareAmount(value) ? '<span class="housing-compare-amount">' + housingCompareEscape(housingCompareFormatMoney(value)) + '</span>' : housingCompareUnknown(); }

function housingCompareHomeArrival(route) {
  if (!route || !housingCompareTime(route.inbound) || !Number.isInteger(route.rideHome) || route.rideHome < 0 || route.rideHome > 1440) return null;
  const [hour,minute] = route.inbound.split(":").map(Number);
  const minutes = hour * 60 + minute + route.rideHome;
  return String(Math.floor(minutes % 1440 / 60)).padStart(2,"0") + ":" + String(minutes % 60).padStart(2,"0") + (minutes >= 1440 ? " · " + housingCompareText("nextDay") : "");
}

function housingCompareProvenance(home) {
  const raw = typeof home.source === "object" && home.source ? home.source : {};
  const research = typeof housingResearch !== "undefined" ? (housingResearch.sources || []).find(source => source.id === home.sourceId) : null;
  const url = housingCompareSafeUrl(home.sourceLink || (typeof home.source === "string" ? home.source : raw.url) || home.sourceUrl || research?.url);
  return { raw,research,url };
}

function housingCompareSource(home) {
  if (!home) return housingCompareUnknown();
  const { raw,research,url } = housingCompareProvenance(home);
  const title = raw.title || research?.title || (housingCompareVerified(home) ? housingCompareText("staffLedger") : housingCompareText("officialSource"));
  const sourceDate = home.sourceDate || home.publishedDate || raw.date || research?.date || home.date;
  const captured = home.captureDate || research?.captureDate;
  return '<div class="housing-compare-source">' + (url ? '<a href="' + housingCompareEscape(url) + '" target="_blank" rel="noopener noreferrer">' + housingCompareEscape(title) + ' ↗</a>' : '<span>' + housingCompareEscape(title) + '</span>') + (sourceDate ? '<small>' + housingCompareEscape(housingCompareText("published")) + ' · ' + housingCompareEscape(housingCompareDate(sourceDate)) + '</small>' : !housingCompareVerified(home) ? '<small>' + housingCompareEscape(housingCompareText("sourceDateUnknown")) + '</small>' : "") + (captured ? '<small>' + housingCompareEscape(housingCompareText("captured")) + ' · ' + housingCompareEscape(housingCompareDate(captured)) + '</small>' : "") + '</div>';
}

function housingComparePhoto(home, context = "compare") {
  if (!home || typeof housingMedia !== "function") return "";
  const linkedSource = context === "compare" ? housingCompareProvenance(home).url : "";
  return housingMedia(home, {context,linkedSource});
}

function housingCompareHomeHeading(column, params) {
  const esc = housingCompareEscape;
  const homeName = column.home ? housingCompareName(column.home) : housingCompareText("missing");
  const condition = column.verified ? "verified" : "unconfirmed";
  const application = column.home && typeof housingFitHousingLink === "function"
    ? housingFitHousingLink(column.home, housingFitProfileFor(params), "apply")
    : "#" + housingCompareLink("/apply", params, column.id);
  const actions = column.home ? '<div class="housing-compare-next"><a class="button button-soft" href="' +
    esc(application) + '">' + esc(housingCompareText("apply")) + '</a><a href="#' +
    esc(housingCompareLink("/dashboard",params,column.id)) + '">' + esc(housingCompareText("map")) + ' ↗</a></div>' : "";
  return '<th scope="col"><div class="housing-compare-home-heading"><h2>' + esc(homeName) +
    '</h2><button type="button" class="housing-compare-remove" data-housing-compare-remove="' + esc(column.id) +
    '" aria-label="' + esc(housingCompareText("removeNamed") + (column.home ? homeName : column.id)) + '">×</button></div>' +
    '<p class="housing-compare-home-address">' + esc(column.home?.address || column.id) + '</p>' +
    (column.home ? '<span class="housing-compare-state' + (column.verified ? ' is-verified' : '') + '">' +
      esc(housingCompareText(condition)) + '</span>' + actions :
      '<p class="housing-compare-stale">' + esc(housingCompareText("missingHint")) + '</p>') + '</th>';
}

function housingCompareTable(columns, params) {
  const esc = housingCompareEscape;
  const row = (key, content, className = "") => '<tr class="' + className + '"><th scope="row">' + esc(housingCompareText(key)) + (key === "monthly" ? '<small>' + esc(housingCompareText("monthlyHint")) + '</small>' : "") + '</th>' + columns.map(column => '<td>' + (column.home ? content(column) : housingCompareUnknown()) + '</td>').join("") + '</tr>';
  const section = key => '<tr class="housing-compare-section"><th colspan="' + (columns.length + 1) + '">' + esc(housingCompareText(key)) + '</th></tr>';
  const time = (column,key) => column.route && housingCompareTime(column.route[key]) ? '<span class="housing-compare-time">' + esc(column.route[key]) + '</span>' : housingCompareUnknown(column.work ? housingCompareText("routeUnknown") : housingCompareText("workNeeded"));
  const unit = (value,label) => Number.isInteger(value) && value >= 0 ? esc(value + " " + housingCompareText(label)) : housingCompareUnknown();
  return '<div class="housing-compare-scroll" style="--housing-compare-columns:' + columns.length + '" role="region" aria-label="' + esc(housingCompareText("comparisonTable")) + '" tabindex="0"><table class="housing-compare-table"><caption class="sr-only">' + esc(housingCompareText("comparisonTable")) + '</caption><thead><tr><td class="housing-compare-corner"></td>' +
    columns.map(column => housingCompareHomeHeading(column, params)).join("") + '</tr></thead><tbody>' +
    section("costs") + row("monthly",column => column.monthly !== null ? housingCompareCost(column.monthly) : housingCompareUnknown(housingCompareText("totalUnknown")),"housing-compare-total-row") +
    row("deposit",column => housingCompareCost(column.verified && housingCompareAmount(column.home.deposit) ? column.home.deposit : null)) + row("rent",column => housingCompareCost(column.rent)) + row("bills",column => housingCompareCost(column.bills)) + row("commute",column => column.work ? housingCompareCost(column.commute) : housingCompareUnknown(housingCompareText("workNeeded"))) +
    section("travel") + row("route",column => {
      if (!column.work) return housingCompareUnknown(housingCompareText("workNeeded"));
      if (!column.routes.length) return housingCompareUnknown(housingCompareText("noRoute"));
      return column.routes.length > 1 ? '<label class="housing-compare-route-choice"><span>' + column.routes.length + ' ' + esc(housingCompareText("routeCount")) + '</span><select data-housing-compare-route="' + esc(column.id) + '" aria-label="' + esc(housingCompareText("route") + ": " + housingCompareName(column.home)) + '">' + column.routes.map(route => '<option value="' + esc(route.id) + '"' + (route.id === column.route.id ? ' selected' : '') + '>' + esc(route.name || route.id) + '</option>').join("") + '</select></label>' : '<span class="housing-compare-route-name">' + esc(column.route.name || column.route.id) + '</span>';
    }) + row("outbound",column => time(column,"outbound")) + row("arrival",column => time(column,"arrival")) + row("inbound",column => time(column,"inbound")) + row("homeArrival",column => housingCompareHomeArrival(column.route) ? '<span class="housing-compare-time">' + esc(housingCompareHomeArrival(column.route)) + '</span>' : housingCompareUnknown()) + row("rideHome",column => unit(column.route?.rideHome,"minutes")) + row("walk",column => unit(column.route?.walk,"minutes")) + row("transferCount",column => unit(column.route?.transfers,"transfers")) +
    section("housing") + row("from",column => column.verified && column.home.from ? esc(housingCompareDate(column.home.from)) : housingCompareUnknown()) + row("until",column => column.verified && column.home.until ? esc(housingCompareDate(column.home.until)) : housingCompareUnknown()) + row("capacity",column => column.verified && Number.isInteger(column.home.places) && column.home.places > 0 ? unit(column.home.places,"people") : housingCompareUnknown()) + row("checked",column => column.verified && column.home.checked ? esc(housingCompareDate(column.home.checked)) : housingCompareUnknown()) + row("source",column => housingCompareSource(column.home)) +
    row("photos",column => housingComparePhoto(column.home)) + '</tbody></table></div>';
}

function renderHousingComparePage(params = new URLSearchParams()) {
  const query = housingCompareParams(params);
  const ids = housingCompareRead();
  const catalog = housingCompareCatalog();
  const columns = ids.map(id => housingCompareColumn(id,query,catalog));
  const loaded = typeof publicCatalog !== "undefined" && publicCatalog.loaded;
  const loading = typeof publicCatalog !== "undefined" && publicCatalog.loading;
  const failed = typeof publicCatalog !== "undefined" && publicCatalog.error;
  const workAreas = typeof WORK_AREAS === "undefined" ? {} : WORK_AREAS;
  const work = Object.hasOwn(workAreas,query.get("work")) ? query.get("work") : "";
  const favorites = typeof savedHomes === "function" ? [...savedHomes()].map(id => catalog.get(id)).filter(Boolean).slice(0,6) : [];
  const esc = housingCompareEscape;
  const fallback = typeof uiLanguage === "string" && !["ko","vi","en"].includes(uiLanguage);
  const empty = '<section class="housing-compare-empty"><div><h2>' + esc(housingCompareText("empty")) + '</h2><p>' + esc(housingCompareText("emptyHint")) + '</p></div><a class="button" href="#' + esc(housingCompareLink("/dashboard",query)) + '">' + esc(housingCompareText("find")) + ' →</a></section>' + (favorites.length ? '<section class="housing-compare-favorites"><h2>' + esc(housingCompareText("favorites")) + '</h2><div>' + favorites.map(home => '<article>' + housingComparePhoto(home,"favorite") + '<div><h3>' + esc(housingCompareName(home)) + '</h3><p>' + esc(home.address) + '</p></div>' + housingCompareButton(home.id) + '</article>').join("") + '</div></section>' : "");
  const clear = '<div class="housing-compare-work-actions"><span>' + esc(housingCompareText("selectedCount")) + ' <b>' + ids.length + '/3</b></span>' +
    '<button class="text-button" type="button" data-housing-compare-clear>' + esc(housingCompareText("clear")) + '</button></div>';
  let body;
  if (loading || (!loaded && !failed)) body = '<div class="housing-compare-loading" role="status"><span aria-hidden="true"></span>' + esc(housingCompareText("loading")) + '</div>';
  else if (failed && !loaded) body = '<div class="housing-compare-empty"><h2>' + esc(housingCompareText("loadError")) + '</h2><button class="button" type="button" data-housing-compare-retry>' + esc(housingCompareText("retry")) + '</button></div>';
  else if (!ids.length) body = empty;
  else body = '<section class="housing-compare-work-panel"><div class="housing-compare-work-field"><label for="housing-compare-work">' + esc(housingCompareText("work")) + '</label><select id="housing-compare-work" data-housing-compare-work><option value="">' + esc(housingCompareText("chooseWork")) + '</option>' + Object.entries(workAreas).map(([key,value]) => '<option value="' + esc(key) + '"' + (work === key ? ' selected' : '') + '>' + esc(housingCompareLocalized(value)) + '</option>').join("") + '</select></div>' + clear + '<p>' + esc(housingCompareText("workHint")) + '</p></section>' + housingCompareTable(columns,query) + (columns.some(column => column.home && !column.verified) ? '<p class="housing-compare-public-note">' + esc(housingCompareText("publicHint")) + '</p>' : "");
  const back = loaded && !loading && !ids.length ? "" : '<a class="housing-compare-back" href="#' + esc(housingCompareLink("/dashboard",query)) + '">← ' + esc(housingCompareText("find")) + '</a>';
  const storageWarning = housingCompareStorageAvailable ? "" : '<p class="housing-compare-fallback" role="status">' + esc(housingCompareText("temporary")) + '</p>';
  const fit = typeof renderHousingFitComparison === "function" ? renderHousingFitComparison(query, ids) : "";
  return '<div class="housing-compare-page" lang="' + housingCompareLocale() + '"><header class="housing-compare-page-heading"><h1>' + esc(housingCompareText("title")) + '</h1>' + back + '</header>' + (fallback ? '<p class="housing-compare-fallback">' + esc(housingCompareText("fallback")) + '</p>' : "") + storageWarning + fit + body + '</div>';
}

function housingCompareRefresh(focusId = "") {
  if (typeof render !== "function") return;
  const panel = document.getElementById("workspace-panel");
  const panelScroll = panel?.scrollTop || 0;
  const oldTable = document.querySelector(".housing-compare-scroll");
  const tableScroll = oldTable?.scrollLeft || 0;
  const pageScroll = window.scrollY;
  render(false);
  const nextPanel = document.getElementById("workspace-panel");
  if (nextPanel) nextPanel.scrollTop = panelScroll;
  const table = document.querySelector(".housing-compare-scroll");
  if (table) table.scrollLeft = tableScroll;
  window.scrollTo({top:pageScroll,behavior:"instant"});
  if (focusId) [...document.querySelectorAll("[data-housing-compare-toggle]")].find(button => button.dataset.housingCompareToggle === focusId)?.focus({preventScroll:true});
}

function initHousingCompareExperience() {
  if (!housingCompareEventsBound) {
    housingCompareEventsBound = true;
    document.addEventListener("click",event => {
      const toggle = event.target.closest("[data-housing-compare-toggle]");
      const remove = event.target.closest("[data-housing-compare-remove]");
      const clear = event.target.closest("[data-housing-compare-clear]");
      const retry = event.target.closest("[data-housing-compare-retry]");
      if (retry && typeof loadPublicCatalog === "function") {
        publicCatalog.error = "";
        publicCatalog.loaded = false;
        void loadPublicCatalog();
        housingCompareRefresh();
        return;
      }
      if (!toggle && !remove && !clear) return;
      const current = housingCompareRead();
      const id = toggle?.dataset.housingCompareToggle || remove?.dataset.housingCompareRemove;
      let message;
      if (clear) { housingCompareWrite([]); message = housingCompareText("clearMessage"); }
      else if (remove || current.includes(id)) { housingCompareWrite(current.filter(value => value !== id)); message = housingCompareText("removed"); }
      else if (current.length >= 3) { if (typeof announce === "function") announce(housingCompareText("max")); return; }
      else { housingCompareWrite([...current,id]); message = housingCompareText("added"); }
      housingCompareRefresh(toggle ? id : "");
      if (typeof announce === "function") announce(housingCompareStorageAvailable ? message : housingCompareText("temporary"));
      if (!toggle) {
        const heading = document.querySelector(".housing-compare-page h1");
        if (heading) { heading.tabIndex = -1; heading.focus({preventScroll:true}); }
      }
    });
    document.addEventListener("change",event => {
      const work = event.target.closest("[data-housing-compare-work]");
      const route = event.target.closest("[data-housing-compare-route]");
      if (!work && !route) return;
      const params = typeof readRoute === "function" ? housingCompareParams(readRoute().params) : new URLSearchParams();
      if (work) {
        for (const key of [...params.keys()]) if (key.startsWith("compare-route-")) params.delete(key);
        if (work.value) params.set("work",work.value); else params.delete("work");
        for (const key of ["workplaceId","workplace","workLon","workLat"]) params.delete(key);
      } else params.set("compare-route-" + route.dataset.housingCompareRoute,route.value);
      if (typeof go === "function") go("/compare" + (params.size ? "?" + params : ""));
    });
    window.addEventListener("storage",event => {
      if (event.key !== HOUSING_COMPARE_KEY && event.key !== null) return;
      housingCompareMemory = null;
      const path = typeof readRoute === "function" ? readRoute().path : "";
      if (["/dashboard","/compare"].includes(path)) housingCompareRefresh();
    });
  }
  if (document.querySelector(".housing-compare-page") && typeof publicCatalog !== "undefined" && !publicCatalog.loaded && !publicCatalog.loading && !publicCatalog.error && typeof loadPublicCatalog === "function") void loadPublicCatalog();
}
