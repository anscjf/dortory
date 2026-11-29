// Official support information is curated in support-data.json. Preparation
// records contain only catalog IDs and completion flags, and stay on this device.
const SUPPORT_PREP_KEY = "dortory-support-preparation-v1";
let supportCatalogState = { status: "idle", data: null, error: "" };
let supportCatalogRequest = null;
let supportPreparation = null;
let supportStorageAvailable = true;

const SUPPORT_COPY = {
  ko: {
    eyebrow: "서천 생활·상담 안내", title: "생활 지원", staffTitle: "지원 안내와 공식 근거",
    find: "지원 찾기", prep: "내 준비 목록", sources: "공식 자료", fallback: "선택한 언어의 번역을 제공하지 않아 영어로 표시합니다.",
    loading: "공식 안내를 불러오고 있어요", loadError: "지원 안내를 불러오지 못했어요", retry: "다시 불러오기", errorHint: "연결 상태를 확인해 주세요.",
    profile: "내 상황", topic: "지원 주제", allTopics: "전체", results: "개의 안내", noServices: "이 조건에 맞는 안내가 아직 없어요", reset: "전체 주제 보기", emptyHint: "다른 주제를 선택하거나 공식 자료에서 담당 기관을 확인해 주세요.",
    eligibility: "안내 대상", eligibilityUnknown: "기관 확인 필요", contact: "문의", noPhone: "연락처는 공식 원문에서 확인", address: "방문 장소", hours: "이용 시간", languages: "안내된 언어", evidence: "공식 근거", original: "공식 원문", noSource: "연결된 공식 자료가 없습니다", publication: "게시일", unknownDate: "게시일 미기재", locator: "확인 위치", published: "발행", confirmation: "최종 확인", dateEnded: "접수 기간 종료", dateFuture: "접수 시작 전", inquiry: "기관에 확인", open: "공고상 접수 기간", closed: "접수 마감", reference: "제도·서비스 안내", valid: "공고 기간", until: "까지", add: "준비할 일 추가", added: "준비 목록에 추가했습니다", alreadyAdded: "이미 준비 목록에 있어요", periodHint: "접수 기간이 지난 안내입니다. 현재 모집 여부는 기관에 문의하세요.", referenceHint: "제도·서비스 안내입니다. 현재 신청 가능 여부를 뜻하지 않습니다.",
    prepTitle: "내 준비 목록", local: "이 기기에만 저장됩니다.", temporary: "브라우저 저장소를 사용할 수 없어 이 화면에서만 유지됩니다.", completed: "완료", remaining: "남음", print: "준비 목록 인쇄", clearDone: "완료한 항목 지우기", remove: "목록에서 삭제", prepEmpty: "아직 추가한 준비 항목이 없어요", suggested: "상황에 맞는 준비 안내", checklistAdd: "이 준비 목록 추가", noTasks: "준비할 항목이 아직 등록되지 않았습니다.",
    sourceTitle: "공식 자료", sourceSearch: "자료 검색", sourcePlaceholder: "기관명·자료 제목·내용", search: "검색", sourceResults: "개의 공식 자료", noSources: "검색어에 맞는 공식 자료가 없어요", plan: "공식 계획", guide: "안내 자료", ordinance: "조례", service: "기관 서비스", printTitle: "도토리 · 나의 상담 준비 목록", printDate: "인쇄일", step: "준비 항목", sourceUnavailable: "유효한 원문 링크가 없습니다", taskRemoved: "준비 목록에서 삭제했습니다", emptyCatalog: "등록된 공식 안내가 아직 없습니다", startFind: "지원 찾기로 이동", of: "/"
  },
  vi: {
    eyebrow: "Hướng dẫn sinh hoạt tại Seocheon", title: "Hỗ trợ sinh hoạt", staffTitle: "Hỗ trợ và nguồn chính thức",
    find: "Tìm hỗ trợ", prep: "Việc cần chuẩn bị", sources: "Nguồn chính thức", fallback: "Nội dung hiển thị bằng tiếng Anh vì chưa có bản dịch tương ứng.",
    loading: "Đang tải hướng dẫn chính thức", loadError: "Không tải được hướng dẫn", retry: "Thử lại", errorHint: "Kiểm tra kết nối mạng.",
    profile: "Hoàn cảnh của bạn", topic: "Chủ đề hỗ trợ", allTopics: "Tất cả", results: "hướng dẫn", noServices: "Chưa có hướng dẫn phù hợp", reset: "Xem tất cả chủ đề", emptyHint: "Chọn chủ đề khác hoặc xem nguồn chính thức để tìm đơn vị phụ trách.",
    eligibility: "Đối tượng", eligibilityUnknown: "Cần xác nhận với đơn vị", contact: "Liên hệ", noPhone: "Xem liên hệ trong nguồn chính thức", address: "Địa điểm", hours: "Giờ làm việc", languages: "Ngôn ngữ được nêu", evidence: "Căn cứ chính thức", original: "Mở nguồn gốc", noSource: "Chưa có nguồn chính thức được liên kết", publication: "Ngày đăng", unknownDate: "Không nêu ngày đăng", locator: "Vị trí tham chiếu", published: "Công bố", confirmation: "Kiểm tra gần nhất", dateEnded: "Đã hết thời hạn", dateFuture: "Chưa mở đăng ký", inquiry: "Hỏi đơn vị cung cấp", open: "Trong kỳ theo thông báo", closed: "Đã đóng đăng ký", reference: "Hướng dẫn dịch vụ", valid: "Thời hạn thông báo", until: "đến", add: "Thêm việc chuẩn bị", added: "Đã thêm vào danh sách", alreadyAdded: "Đã có trong danh sách", periodHint: "Thông báo đã hết hạn. Hỏi đơn vị về đợt đăng ký hiện tại.", referenceHint: "Đây là thông tin về dịch vụ, không phải xác nhận đang nhận đăng ký.",
    prepTitle: "Việc cần chuẩn bị", local: "Chỉ lưu trên thiết bị này.", temporary: "Không dùng được bộ nhớ trình duyệt. Danh sách chỉ giữ trong màn hình hiện tại.", completed: "Hoàn thành", remaining: "Còn lại", print: "In danh sách", clearDone: "Xóa việc đã xong", remove: "Xóa khỏi danh sách", prepEmpty: "Chưa có việc cần chuẩn bị", suggested: "Hướng dẫn chuẩn bị phù hợp", checklistAdd: "Thêm danh sách này", noTasks: "Chưa có mục cần chuẩn bị.",
    sourceTitle: "Nguồn chính thức", sourceSearch: "Tìm tài liệu", sourcePlaceholder: "Đơn vị, tiêu đề hoặc nội dung", search: "Tìm kiếm", sourceResults: "nguồn chính thức", noSources: "Không tìm thấy tài liệu phù hợp", plan: "Kế hoạch chính thức", guide: "Tài liệu hướng dẫn", ordinance: "Điều lệ", service: "Dịch vụ của đơn vị", printTitle: "Dortory · Danh sách chuẩn bị tư vấn", printDate: "Ngày in", step: "Việc cần chuẩn bị", sourceUnavailable: "Không có liên kết nguồn hợp lệ", taskRemoved: "Đã xóa khỏi danh sách", emptyCatalog: "Chưa có hướng dẫn chính thức", startFind: "Tìm hỗ trợ", of: "/"
  },
  en: {
    eyebrow: "Seocheon living & support", title: "Local support", staffTitle: "Support guidance & official evidence",
    find: "Find support", prep: "My preparation", sources: "Official sources", fallback: "English is shown because this guide is unavailable in your selected language.",
    loading: "Loading official guidance", loadError: "We could not load the guide", retry: "Try again", errorHint: "Check your internet connection.",
    profile: "Your situation", topic: "Support topics", allTopics: "All topics", results: "guides", noServices: "No guidance matches these choices yet", reset: "View all topics", emptyHint: "Choose another topic or check the official sources for the responsible organization.",
    eligibility: "Who it is for", eligibilityUnknown: "Confirm with the provider", contact: "Contact", noPhone: "See the official source for contact details", address: "Visit", hours: "Hours", languages: "Languages stated", evidence: "Official evidence", original: "Open official source", noSource: "No official source is linked", publication: "Published", unknownDate: "Publication date not stated", locator: "Location in source", published: "Published", confirmation: "Last checked", dateEnded: "Application period ended", dateFuture: "Applications not yet open", inquiry: "Ask the provider", open: "Within the published period", closed: "Applications closed", reference: "Service guidance", valid: "Published period", until: "until", add: "Add preparation steps", added: "Added to your preparation list", alreadyAdded: "Already in your preparation list", periodHint: "This application period has ended. Ask the provider about any current intake.", referenceHint: "This describes a service or policy; it does not confirm that applications are open.",
    prepTitle: "My preparation", local: "Saved only on this device.", temporary: "Browser storage is unavailable. Your list will last only in this page session.", completed: "Complete", remaining: "Remaining", print: "Print preparation list", clearDone: "Remove completed items", remove: "Remove from list", prepEmpty: "No preparation steps added yet", suggested: "Relevant preparation guides", checklistAdd: "Add this checklist", noTasks: "No preparation steps have been published yet.",
    sourceTitle: "Official sources", sourceSearch: "Search sources", sourcePlaceholder: "Organization, document title or content", search: "Search", sourceResults: "official sources", noSources: "No sources match your search", plan: "Official plan", guide: "Guidance", ordinance: "Ordinance", service: "Organization service", printTitle: "Dortory · My consultation preparation", printDate: "Printed", step: "Preparation step", sourceUnavailable: "No valid source link is available", taskRemoved: "Removed from your preparation list", emptyCatalog: "No official guidance has been added yet", startFind: "Find support", of: "/"
  }
};

function supportLocale() {
  return typeof uiLanguage === "string" && ["ko", "vi", "en"].includes(uiLanguage) ? uiLanguage : "en";
}

function supportText(key) {
  const extra = {
    historical: { ko: "이전 기준 자료", vi: "Tài liệu trước đây", en: "Historical reference" },
    law: { ko: "법령", vi: "Pháp luật", en: "Legislation" },
    historicalHint: { ko: "과거 기준 자료입니다. 현재 운영·지원 여부는 기관에 확인하세요.", vi: "Tài liệu theo thời điểm trước đây. Hỏi đơn vị về hỗ trợ hiện tại.", en: "This is a historical reference. Confirm current services with the provider." },
    inspectionStatus: { ko: "주거 확인 상태", vi: "Tình trạng kiểm tra nhà ở", en: "Housing check status" },
    unchecked: { ko: "미확인", vi: "Chưa kiểm tra", en: "Not checked" },
    confirmed: { ko: "확인", vi: "Đã kiểm tra", en: "Checked" },
    needsFix: { ko: "보완 필요", vi: "Cần khắc phục", en: "Action needed" },
    operatingPeriod: { ko: "안내된 운영 기간", vi: "Thời gian hoạt động được nêu", en: "Published operating period" },
    applicationDeadline: { ko: "안내된 접수 마감", vi: "Hạn đăng ký được nêu", en: "Published application deadline" },
    operatingEnded: { ko: "운영·행사 기간 종료", vi: "Đã kết thúc hoạt động", en: "Activity period ended" },
    operatingFuture: { ko: "운영·행사 시작 전", vi: "Hoạt động chưa bắt đầu", en: "Activity has not started" },
    endedHint: { ko: "이 안내의 운영·모집이 종료되었습니다. 현재 이용 가능 여부는 기관에 문의하세요.", vi: "Hoạt động hoặc đợt đăng ký này đã kết thúc. Hỏi đơn vị về khả năng sử dụng hiện tại.", en: "This activity or intake has ended. Ask the provider about current availability." }
  };
  return extra[key]?.[supportLocale()] || SUPPORT_COPY[supportLocale()][key] || SUPPORT_COPY.en[key] || key;
}

function supportContent(value) {
  if (typeof value === "string") return value;
  return value?.[supportLocale()] || value?.en || value?.ko || "";
}

function supportEscape(value) {
  return String(value ?? "").replace(/[&<>"']/g, token => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[token]);
}

function supportIcon(name = "file") {
  return typeof uiIcon === "function" ? uiIcon(name) : "";
}

function supportSafeUrl(value) {
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol) && !url.username && !url.password ? url.href : "";
  } catch { return ""; }
}

function supportToday() {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" }).format(new Date());
}

function supportDate(value) {
  if (!value) return supportText("unknownDate");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return String(value);
  const date = new Date(value + "T12:00:00+09:00");
  if (!Number.isFinite(date.getTime())) return String(value);
  return new Intl.DateTimeFormat(({ ko: "ko-KR", vi: "vi-VN", en: "en-GB" })[supportLocale()], { year: "numeric", month: "short", day: "numeric", timeZone: "Asia/Seoul" }).format(date);
}

function supportValidCatalog(data) {
  if (!data || data.version !== 1 || !["profiles", "topics", "sources", "services", "checklists"].every(key => Array.isArray(data[key]) && data[key].length <= 500)) return false;
  return ["profiles", "topics", "sources", "services", "checklists"].every(key => {
    const ids = data[key].map(row => row?.id);
    return ids.every(id => typeof id === "string" && /^[a-zA-Z0-9_-]{1,100}$/.test(id)) && new Set(ids).size === ids.length;
  });
}

async function loadSupportCatalog({ retry = false } = {}) {
  if (supportCatalogState.status === "loaded" && !retry) return supportCatalogState.data;
  if (supportCatalogRequest) return supportCatalogRequest;
  supportCatalogState = { ...supportCatalogState, status: "loading", error: "" };
  supportCatalogRequest = (async () => {
    try {
      const response = await fetch("/support-data.json", { cache: "no-cache", signal: AbortSignal.timeout(12000) });
      if (!response.ok) throw new Error("Support catalog unavailable");
      const data = await response.json();
      if (!supportValidCatalog(data)) throw new Error("Support catalog format invalid");
      supportCatalogState = { status: "loaded", data, error: "" };
      return data;
    } catch {
      supportCatalogState = { status: "error", data: null, error: "load" };
      return null;
    } finally {
      supportCatalogRequest = null;
      if (typeof readRoute === "function" && ["/support", "/staff/support"].includes(readRoute().path) && typeof render === "function") render(false);
    }
  })();
  return supportCatalogRequest;
}

function supportSelections(params, staff) {
  const data = supportCatalogState.data;
  const profile = data?.profiles.some(row => row.id === params.get("profile")) ? params.get("profile") : data?.profiles.find(row => row.id === "worker")?.id || data?.profiles[0]?.id || "worker";
  const topic = data?.topics.some(row => row.id === params.get("topic")) ? params.get("topic") : "all";
  const view = ["find", "prep", "sources"].includes(params.get("view")) ? params.get("view") : staff ? "sources" : "find";
  return { profile, topic, view, q: (params.get("q") || "").trim().slice(0, 160), staff };
}

function supportRoute(selection, changes = {}) {
  const values = { ...selection, ...changes };
  const params = new URLSearchParams();
  if (values.profile) params.set("profile", values.profile);
  if (values.topic && values.topic !== "all") params.set("topic", values.topic);
  if (values.view) params.set("view", values.view);
  if (values.q && values.view === "sources") params.set("q", values.q);
  return (values.staff ? "/staff/support" : "/support") + (params.size ? "?" + params : "");
}

function supportMatches(item, selection) {
  const profiles = Array.isArray(item.profiles) ? item.profiles : [];
  return (profiles.includes("all") || profiles.includes(selection.profile)) && (selection.topic === "all" || (item.topics || []).includes(selection.topic));
}

function supportReadPreparation() {
  if (supportPreparation) return supportPreparation;
  supportPreparation = [];
  try {
    const value = JSON.parse(localStorage.getItem(SUPPORT_PREP_KEY) || "null");
    if (value?.version === 1 && Array.isArray(value.items)) {
      supportPreparation = value.items.slice(0, 200).filter(item => item && ["service", "checklist"].includes(item.kind) && typeof item.ownerId === "string" && typeof item.taskId === "string" && /^[a-zA-Z0-9_-]{1,100}$/.test(item.ownerId) && /^[a-zA-Z0-9_-]{1,100}$/.test(item.taskId))
        .map(item => ({ kind: item.kind, ownerId: item.ownerId, taskId: item.taskId, done: item.done === true, inspectionStatus: ["unchecked", "confirmed", "needs-fix"].includes(item.inspectionStatus) ? item.inspectionStatus : item.done === true ? "confirmed" : "unchecked" }))
        .filter((item, index, items) => items.findIndex(other => supportTaskKey(other) === supportTaskKey(item)) === index);
    }
  } catch { supportStorageAvailable = false; }
  return supportPreparation;
}

function supportTaskKey(item) { return [item.kind, item.ownerId, item.taskId].join("|"); }

function supportWritePreparation(items) {
  supportPreparation = items.slice(0, 200);
  try {
    localStorage.setItem(SUPPORT_PREP_KEY, JSON.stringify({ version: 1, items: supportPreparation }));
    supportStorageAvailable = true;
  } catch { supportStorageAvailable = false; }
}

function supportResolvedPreparation() {
  const data = supportCatalogState.data;
  if (!data) return [];
  return supportReadPreparation().flatMap(item => {
    const owner = (item.kind === "service" ? data.services : data.checklists).find(row => row.id === item.ownerId);
    const task = (item.kind === "service" ? owner?.steps : owner?.tasks)?.find(row => row.id === item.taskId);
    return owner && task ? [{ ...item, done: task.kind === "inspection" ? item.inspectionStatus === "confirmed" : item.done, owner, task, key: supportTaskKey(item) }] : [];
  });
}

function supportSourceRows(ids = []) {
  const sources = supportCatalogState.data?.sources || [];
  return [...new Set(ids)].map(id => sources.find(row => row.id === id)).filter(Boolean);
}

function supportSourceLink(source, label) {
  const url = supportSafeUrl(source.url);
  return url ? '<a href="' + supportEscape(url) + '" target="_blank" rel="noopener noreferrer">' + supportEscape(label || source.title) + '<span aria-hidden="true"> ↗</span></a>' : '<span>' + supportEscape(label || source.title) + '</span>';
}

function supportHistoricalNote(source) {
  if (source.referenceStatus !== "historical") return "";
  return '<div class="support-historical-note"><strong>' + supportEscape(supportText("historical")) + '</strong><p>' + supportEscape(supportContent(source.note) || supportText("historicalHint")) + '</p></div>';
}

function supportChecklistNote(item) {
  return item.note ? '<p class="support-checklist-note">' + supportEscape(supportContent(item.note)) + '</p>' : "";
}

function supportEvidenceSummary(source) {
  return source.summary ? '<p class="support-evidence-summary">' + supportEscape(supportContent(source.summary)) + '</p>' : "";
}

function supportEvidence(ids, staff = false) {
  const sources = supportSourceRows(ids);
  if (!sources.length) return '<p class="support-missing-source">' + supportEscape(supportText("noSource")) + '</p>';
  return '<details class="support-evidence"><summary>' + supportIcon("file") + '<span>' + supportEscape(supportText(staff ? "evidence" : "sources")) + '</span><span class="support-disclosure" aria-hidden="true">＋</span></summary><div class="support-evidence-body">' + sources.map(source =>
    '<article><p class="support-source-publisher">' + supportEscape(source.publisher) + '</p>' + supportSourceLink(source) + supportEvidenceSummary(source) + '<dl><div><dt>' + supportEscape(supportText("publication")) + '</dt><dd>' + supportEscape(source.publishedAt ? supportDate(source.publishedAt) : source.dateLabel || supportText("unknownDate")) + '</dd></div><div><dt>' + supportEscape(supportText("confirmation")) + '</dt><dd>' + supportEscape(supportDate(source.checkedAt || supportCatalogState.data.checkedAt)) + '</dd></div>' + (source.locator ? '<div><dt>' + supportEscape(supportText("locator")) + '</dt><dd>' + supportEscape(source.locator) + '</dd></div>' : "") + '</dl>' + supportHistoricalNote(source) + '</article>'
  ).join("") + '</div></details>';
}

function supportStatus(service) {
  const today = supportToday();
  if (service.validUntil && /^\d{4}-\d{2}-\d{2}$/.test(service.validUntil) && service.validUntil < today) return { text: supportText("operatingEnded"), style: "ended", ended: true };
  if (service.applicationUntil && /^\d{4}-\d{2}-\d{2}$/.test(service.applicationUntil) && service.applicationUntil < today) return { text: supportText("dateEnded"), style: "ended", ended: true };
  if (service.status === "closed") return { text: supportText("closed"), style: "ended", ended: true };
  if (service.validFrom && /^\d{4}-\d{2}-\d{2}$/.test(service.validFrom) && service.validFrom > today) return { text: supportText("operatingFuture"), style: "inquiry", ended: false };
  if (service.status === "open" && service.validFrom && service.validUntil) return { text: supportText("open"), style: "open", ended: false };
  return { text: supportText(service.status === "reference" ? "reference" : "inquiry"), style: service.status === "reference" ? "reference" : "inquiry", ended: false };
}

function supportContact(service, compact = false) {
  const phone = String(service.phone || "");
  const phoneLink = /^[+\d\s()-]{3,40}$/.test(phone) ? '<a class="support-phone" href="tel:' + supportEscape(phone.replace(/[^+\d]/g, "")) + '">' + supportEscape(phone) + '</a>' : "";
  const url = supportSafeUrl(service.accessUrl);
  const source = !phoneLink ? supportSourceRows(service.sourceIds)[0] : null;
  const action = url ? supportSourceLink({ url }, supportContent({ ko: "신청 사이트", vi: "Trang đăng ký", en: "Registration site" }))
    : source ? supportSourceLink(source, supportText("original")) : "";
  const fact = (key, value, className = "") => '<div' + (className ? ' class="' + className + '"' : '') +
    '><dt>' + supportEscape(supportText(key)) + '</dt><dd>' + value + '</dd></div>';
  const period = service.validFrom || service.validUntil
    ? (service.validFrom ? supportDate(service.validFrom) : "—") + ' → ' + (service.validUntil ? supportDate(service.validUntil) : "—") : "";
  return '<dl class="support-contact' + (compact ? " is-compact" : "") + '">' +
    (!compact ? fact("eligibility", supportEscape(supportContent(service.eligibility) || supportText("eligibilityUnknown")), "support-eligibility") : "") +
    fact("contact", [phoneLink, action].filter(Boolean).join(' · ') || supportEscape(supportText("noPhone")), "support-contact-action") +
    (service.hours ? fact("hours", supportEscape(supportContent(service.hours))) : "") +
    (service.address ? fact("address", supportEscape(supportContent(service.address))) : "") +
    (!compact && period ? fact("operatingPeriod", supportEscape(period)) : "") +
    (!compact && service.applicationUntil ? fact("applicationDeadline", supportEscape(supportDate(service.applicationUntil))) : "") + '</dl>';
}

function supportFilters(selection) {
  const data = supportCatalogState.data;
  return '<div class="support-filters"><label class="support-profile-control"><span>' + supportEscape(supportText("profile")) + '</span>' +
    '<select data-support-profile>' + data.profiles.map(profile => '<option value="' + supportEscape(profile.id) + '"' +
      (selection.profile === profile.id ? ' selected' : '') + '>' + supportEscape(supportContent(profile.label)) + '</option>').join("") + '</select></label>' +
    '<nav class="support-topics" aria-label="' + supportEscape(supportText("topic")) + '">' +
    [{ id: "all", label: supportText("allTopics") }, ...data.topics].map(topic => '<a href="#' + supportEscape(supportRoute(selection, { topic: topic.id })) + '"' +
      (selection.topic === topic.id ? ' aria-current="true"' : "") + '>' + supportEscape(supportContent(topic.label)) + '</a>').join("") + '</nav></div>';
}

function supportServiceCard(service, selection) {
  const status = supportStatus(service);
  const steps = Array.isArray(service.steps) ? service.steps : [];
  const showStatus = selection.staff || status.style !== "inquiry";
  const staffDetails = selection.staff ?
    (service.note ? '<p class="support-service-note">' + supportEscape(supportContent(service.note)) + '</p>' : "") +
      '<div class="support-card-actions">' + supportEvidence(service.sourceIds, true) +
      (steps.length ? '<button class="button button-soft support-add-button" type="button" data-support-add-kind="service" data-support-owner="' + supportEscape(service.id) + '">' + supportEscape(supportText("add")) + '</button>' : "") + '</div>' : "";
  return '<article class="support-service-card"><div class="support-card-heading"><h2>' + supportEscape(supportContent(service.title)) + '</h2>' +
    (showStatus ? '<span class="support-status support-status-' + status.style + '">' + supportEscape(status.text) + '</span>' : "") +
    '</div><p class="support-organization">' + supportEscape(supportContent(service.organization)) + '</p><p class="support-service-description">' +
    supportEscape(supportContent(service.description)) + '</p>' +
    supportContact(service) + staffDetails + '</article>';
}

function supportEmpty(title, hint = "", action = "") {
  return '<div class="support-empty">' + supportIcon("search") + '<h3>' + supportEscape(title) + '</h3>' + (hint ? '<p>' + supportEscape(hint) + '</p>' : "") + action + '</div>';
}

function supportFinder(selection) {
  const services = supportCatalogState.data.services.filter(item => supportMatches(item, selection));
  return supportFilters(selection) + '<section class="support-results" aria-label="' + supportEscape(supportText("find")) + '">' +
    (services.length ? '<p class="support-result-count">' + services.length + ' ' + supportEscape(supportText("results")) + '</p>' +
      '<div class="support-service-grid">' + services.map(service => supportServiceCard(service, selection)).join("") + '</div>' : supportEmpty(supportText("noServices"))) + '</section>';
}

function supportTaskMarkup(item) {
  const text = supportEscape(supportContent(item.task.text));
  const key = supportEscape(item.key);
  const remove = '<button class="support-remove" type="button" data-support-remove="' + key + '" aria-label="' + supportEscape(supportText("remove") + ": " + supportContent(item.task.text)) + '">×</button>';
  if (item.task.kind === "inspection") {
    const status = item.inspectionStatus || "unchecked";
    const options = [["unchecked", "unchecked"], ["confirmed", "confirmed"], ["needs-fix", "needsFix"]].map(([value, label]) => '<option value="' + value + '"' + (value === status ? " selected" : "") + '>' + supportEscape(supportText(label)) + '</option>').join("");
    return '<li><label class="support-task support-inspection' + (status === "confirmed" ? " is-done" : "") + (status === "needs-fix" ? " needs-fix" : "") + '"><span>' + text + '</span><select data-support-inspection="' + key + '" aria-label="' + supportEscape(supportText("inspectionStatus") + ": " + supportContent(item.task.text)) + '">' + options + '</select></label>' + remove + '</li>';
  }
  return '<li><label class="support-task' + (item.done ? " is-done" : "") + '"><input type="checkbox" data-support-task="' + key + '"' + (item.done ? " checked" : "") + '><span>' + text + '</span></label>' + remove + '</li>';
}

function supportPreparationView(selection) {
  const items = supportResolvedPreparation();
  const done = items.filter(item => item.done).length;
  const checklists = supportCatalogState.data.checklists.filter(item => supportMatches(item, selection));
  const groups = [...new Set(items.map(item => item.kind + "|" + item.ownerId))];
  return '<section class="support-preparation" aria-label="' + supportEscape(supportText("prep")) + '">' +
    '<p class="support-local-notice" data-support-storage-note>' + supportEscape(supportText(supportStorageAvailable ? "local" : "temporary")) + '</p>' +
    (items.length ? '<div class="support-progress-panel"><div><strong data-support-done>' + done + '</strong><span>' + supportEscape(supportText("of")) + ' ' + items.length + ' ' + supportEscape(supportText("completed")) + '</span></div>' +
    '<progress data-support-progress max="' + items.length + '" value="' + done + '" aria-label="' + supportEscape(supportText("completed")) + '"></progress>' +
    '<div class="support-prep-actions"><button class="text-button" type="button" data-support-clear-done' + (!done ? " disabled" : "") + '>' + supportEscape(supportText("clearDone")) + '</button>' +
    '<button class="button button-soft" type="button" data-support-print>' + supportIcon("file") + supportEscape(supportText("print")) + '</button></div></div><div class="support-prep-groups">' + groups.map(groupKey => {
      const group = items.filter(item => item.kind + "|" + item.ownerId === groupKey);
      const owner = group[0].owner;
      const service = group[0].kind === "service";
      return '<article class="support-prep-group"><div class="support-prep-group-heading"><h2>' + supportEscape(supportContent(owner.title)) + '</h2>' +
        (service ? '<p>' + supportEscape(supportContent(owner.organization)) + '</p>' : '') + '</div>' + supportChecklistNote(owner) +
        '<ul class="support-task-list">' + group.map(supportTaskMarkup).join("") + '</ul>' + (service ? supportContact(owner, true) : "") +
        supportEvidence([...new Set([...(owner.sourceIds || []), ...group.flatMap(item => item.task.sourceIds || [])])]) + '</article>';
    }).join("") + '</div>' : '<p class="support-prep-empty">' + supportEscape(supportText("prepEmpty")) + '</p>') +
    '<section class="support-suggested"><h2>' + supportEscape(supportText("suggested")) + '</h2><div class="support-checklist-grid">' +
    checklists.map(checklist => '<article class="support-checklist-card"><h3>' + supportEscape(supportContent(checklist.title)) + '</h3>' + supportChecklistNote(checklist) +
      '<ol>' + (checklist.tasks || []).slice(0, 3).map(task => '<li>' + supportEscape(supportContent(task.text)) + '</li>').join("") + '</ol>' +
      '<div class="support-card-actions">' + supportEvidence(checklist.sourceIds) + '<button class="button button-soft support-add-button" type="button" data-support-add-kind="checklist" data-support-owner="' + supportEscape(checklist.id) + '"' +
      (!(checklist.tasks || []).length ? " disabled" : "") + '>' + supportEscape(supportText("checklistAdd")) + '</button></div></article>').join("") +
    (!checklists.length ? '<p class="support-subtle">' + supportEscape(supportText("noTasks")) + '</p>' : "") + '</div></section></section>';
}

function supportNormalized(value) {
  return String(value || "").toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/g, "d");
}

function supportSourcesView(selection) {
  const terms = supportNormalized(selection.q).split(/\s+/).filter(Boolean);
  const sources = supportCatalogState.data.sources.filter(source => {
    const search = supportNormalized([source.title, source.publisher, source.locator, ...Object.values(source.summary || {})].join(" "));
    return terms.every(term => search.includes(term));
  });
  return '<section class="support-source-library" aria-label="' + supportEscape(supportText("sources")) + '"><div class="support-source-toolbar">' +
    '<form class="support-source-search" role="search" data-support-source-search><label class="sr-only" for="support-source-query">' + supportEscape(supportText("sourceSearch")) + '</label>' +
    '<input id="support-source-query" name="q" type="search" maxlength="160" value="' + supportEscape(selection.q) + '" placeholder="' + supportEscape(supportText("sourcePlaceholder")) + '">' +
    '<button class="button" type="submit">' + supportEscape(supportText("search")) + '</button></form>' +
    (sources.length ? '<p class="support-result-count">' + sources.length + ' ' + supportEscape(supportText("sourceResults")) + '</p>' : "") + '</div>' +
    (sources.length ? '<div class="support-source-list">' + sources.map(source => {
      const kind = ["plan", "guide", "ordinance", "law", "service"].includes(source.kind) ? source.kind : "guide";
      return '<article class="support-source-card"><h2>' + supportSourceLink(source) + '</h2><p class="support-source-publisher">' +
        supportEscape(source.publisher) + ' · ' + supportEscape(supportText(kind)) + '</p><p class="support-source-summary">' + supportEscape(supportContent(source.summary)) + '</p>' +
        supportHistoricalNote(source) + '<dl class="support-source-meta"><div><dt>' + supportEscape(supportText("publication")) + '</dt><dd>' +
        supportEscape(source.publishedAt ? supportDate(source.publishedAt) : source.dateLabel || supportText("unknownDate")) + '</dd></div><div><dt>' +
        supportEscape(supportText("confirmation")) + '</dt><dd>' + supportEscape(supportDate(source.checkedAt || supportCatalogState.data.checkedAt)) + '</dd></div>' +
        (source.locator ? '<div class="support-locator"><dt>' + supportEscape(supportText("locator")) + '</dt><dd>' + supportEscape(source.locator) + '</dd></div>' : "") + '</dl></article>';
    }).join("") + '</div>' : supportEmpty(supportText("noSources"))) + '</section>';
}

function supportPrintReport() {
  const items = supportResolvedPreparation();
  const groups = [...new Set(items.map(item => item.kind + "|" + item.ownerId))];
  return '<section class="support-print-report" aria-label="' + supportEscape(supportText("printTitle")) + '"><h1>' + supportEscape(supportText("printTitle")) + '</h1><p>' + supportEscape(supportText("printDate")) + ' · ' + supportEscape(supportDate(supportToday())) + '</p>' + groups.map(key => {
    const group = items.filter(item => item.kind + "|" + item.ownerId === key);
    const owner = group[0].owner;
    const sources = supportSourceRows([...new Set([...(owner.sourceIds || []), ...group.flatMap(item => item.task.sourceIds || [])])]);
    return '<article><h2>' + supportEscape(supportContent(owner.title)) + '</h2>' + supportChecklistNote(owner) + (group[0].kind === "service" ? '<p>' + supportEscape(supportContent(owner.organization)) + (owner.phone ? ' · ' + supportEscape(owner.phone) : "") + '</p>' : "") + '<ul>' + group.map(item => '<li>' + (item.task.kind === "inspection" ? '[' + supportEscape(supportText(item.inspectionStatus === "confirmed" ? "confirmed" : item.inspectionStatus === "needs-fix" ? "needsFix" : "unchecked")) + '] ' : item.done ? "☑ " : "☐ ") + supportEscape(supportContent(item.task.text)) + '</li>').join("") + '</ul>' + (owner.address ? '<p>' + supportEscape(supportContent(owner.address)) + '</p>' : "") + '<div class="support-print-sources">' + sources.map(source => '<p>' + supportEscape(source.title) + ' · ' + supportEscape(source.publisher) + '<br>' + supportEscape(supportSafeUrl(source.url) || supportText("sourceUnavailable")) + (source.locator ? '<br>' + supportEscape(source.locator) : "") + '</p>').join("") + '</div></article>';
  }).join("") + '</section>';
}

function renderSupportPage(params = new URLSearchParams(), staff = false) {
  const selection = supportSelections(params, staff);
  const data = supportCatalogState.data;
  const prepCount = data ? supportResolvedPreparation().length : supportReadPreparation().length;
  const fallback = typeof uiLanguage === "string" && !["ko", "vi", "en"].includes(uiLanguage);
  let content;
  if (["idle", "loading"].includes(supportCatalogState.status)) content = '<div class="support-loading" role="status"><span class="support-loading-mark" aria-hidden="true"></span><p>' + supportEscape(supportText("loading")) + '</p></div>';
  else if (supportCatalogState.status === "error") content = supportEmpty(supportText("loadError"), supportText("errorHint"), '<button class="button" type="button" data-support-retry>' + supportEscape(supportText("retry")) + '</button>');
  else content = selection.view === "prep" ? supportPreparationView(selection) : selection.view === "sources" ? supportSourcesView(selection) : supportFinder(selection);
  return '<div class="support-root" lang="' + supportLocale() + '" data-support-staff="' + staff + '"><header class="support-page-heading"><h1>' + supportEscape(supportText(staff ? "staffTitle" : "title")) + '</h1>' +
    '<nav class="support-page-tabs" aria-label="' + supportEscape(supportText("eyebrow")) + '">' + ["find", "prep", "sources"].map(view =>
      '<a href="#' + supportEscape(supportRoute(selection, { view })) + '"' + (selection.view === view ? ' aria-current="page"' : "") + '>' + supportEscape(supportText(view)) +
      (view === "prep" && prepCount ? '<span class="support-tab-count" data-support-prep-count>' + prepCount + '</span>' : "") + '</a>').join("") + '</nav></header>' +
    (fallback ? '<p class="support-language-notice">' + supportEscape(supportText("fallback")) + '</p>' : "") + '<div class="support-page-content">' + content + '</div>' + (data ? supportPrintReport() : "") + '</div>';
}

function supportRefresh(focusSelector = "") {
  if (typeof render !== "function") return;
  const panel = document.getElementById("workspace-panel");
  const scroll = panel?.scrollTop || 0;
  const windowScroll = window.scrollY;
  render(false);
  const nextPanel = document.getElementById("workspace-panel");
  if (nextPanel) nextPanel.scrollTop = scroll;
  window.scrollTo({ top: windowScroll, behavior: "instant" });
  if (focusSelector) (document.querySelector(focusSelector) || document.querySelector('.support-page-tabs [aria-current="page"]'))?.focus({ preventScroll: true });
}

function supportUpdateProgress(root) {
  const items = supportResolvedPreparation();
  const done = items.filter(item => item.done).length;
  const doneLabel = root.querySelector("[data-support-done]");
  if (doneLabel) doneLabel.textContent = done;
  const progress = root.querySelector("[data-support-progress]");
  if (progress) progress.value = done;
  const clear = root.querySelector("[data-support-clear-done]");
  if (clear) clear.disabled = !done;
  const notice = root.querySelector("[data-support-storage-note]");
  if (notice) notice.textContent = supportText(supportStorageAvailable ? "local" : "temporary");
  const oldPrint = root.querySelector(".support-print-report");
  if (oldPrint) oldPrint.outerHTML = supportPrintReport();
}

function initSupportExperience() {
  const root = document.querySelector(".support-root");
  if (!root || root.dataset.supportInitialized) return;
  root.dataset.supportInitialized = "true";
  if (supportCatalogState.status === "idle") void loadSupportCatalog();
  root.addEventListener("click", event => {
    const retry = event.target.closest("[data-support-retry]");
    if (retry) {
      void loadSupportCatalog({ retry: true });
      supportRefresh();
      return;
    }
    const add = event.target.closest("[data-support-add-kind]");
    if (add && supportCatalogState.data) {
      const kind = add.dataset.supportAddKind;
      const owner = (kind === "service" ? supportCatalogState.data.services : supportCatalogState.data.checklists).find(row => row.id === add.dataset.supportOwner);
      if (!owner) return;
      const tasks = (kind === "service" ? owner.steps : owner.tasks) || [];
      const current = [...supportReadPreparation()];
      const existing = new Set(current.map(supportTaskKey));
      const added = tasks.map(task => ({ kind, ownerId: owner.id, taskId: task.id, done: false, inspectionStatus: "unchecked" })).filter(item => !existing.has(supportTaskKey(item)));
      supportWritePreparation([...current, ...added]);
      const focus = '[data-support-add-kind="' + kind + '"][data-support-owner="' + owner.id + '"]';
      supportRefresh(focus);
      if (typeof announce === "function") announce(supportText(!supportStorageAvailable ? "temporary" : added.length ? "added" : "alreadyAdded"));
      return;
    }
    const remove = event.target.closest("[data-support-remove]");
    if (remove) {
      supportWritePreparation(supportReadPreparation().filter(item => supportTaskKey(item) !== remove.dataset.supportRemove));
      supportRefresh("[data-support-print]");
      if (typeof announce === "function") announce(supportText("taskRemoved"));
      return;
    }
    if (event.target.closest("[data-support-clear-done]")) {
      supportWritePreparation(supportReadPreparation().filter(item => !item.done));
      supportRefresh("[data-support-print]");
      return;
    }
    if (event.target.closest("[data-support-print]")) {
      const report = root.querySelector(".support-print-report");
      if (report) report.outerHTML = supportPrintReport();
      window.print();
    }
  });
  root.addEventListener("change", event => {
    if (event.target.matches("[data-support-profile]")) {
      const route = readRoute();
      const selection = supportSelections(route.params, root.dataset.supportStaff === "true");
      go(supportRoute(selection, { profile: event.target.value }));
      return;
    }
    const inspection = event.target.closest("[data-support-inspection]");
    if (inspection && ["unchecked", "confirmed", "needs-fix"].includes(inspection.value)) {
      supportWritePreparation(supportReadPreparation().map(item => supportTaskKey(item) === inspection.dataset.supportInspection ? { ...item, inspectionStatus: inspection.value, done: inspection.value === "confirmed" } : item));
      const task = inspection.closest(".support-task");
      task?.classList.toggle("is-done", inspection.value === "confirmed");
      task?.classList.toggle("needs-fix", inspection.value === "needs-fix");
      supportUpdateProgress(root);
      return;
    }
    const checkbox = event.target.closest("[data-support-task]");
    if (!checkbox) return;
    supportWritePreparation(supportReadPreparation().map(item => supportTaskKey(item) === checkbox.dataset.supportTask ? { ...item, done: checkbox.checked } : item));
    checkbox.closest(".support-task")?.classList.toggle("is-done", checkbox.checked);
    supportUpdateProgress(root);
  });
  root.addEventListener("submit", event => {
    if (!event.target.matches("[data-support-source-search]")) return;
    event.preventDefault();
    event.stopPropagation();
    const route = typeof readRoute === "function" ? readRoute() : { params: new URLSearchParams() };
    const selection = supportSelections(route.params, root.dataset.supportStaff === "true");
    const q = String(new FormData(event.target).get("q") || "").trim().slice(0, 160);
    if (typeof go === "function") go(supportRoute(selection, { view: "sources", q }));
  });
}
