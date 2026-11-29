// Shared metrics come from management-model.js; this file only renders and
// submits explicit staff changes through the revision-checked workspace API.
const STAFF_MANAGEMENT_BULK_FORM = "management-bulk-form";
const STAFF_MANAGEMENT_MAX_SELECTED = 50;
const STAFF_MANAGEMENT_PRIORITIES = { high: "높음", normal: "보통", low: "낮음" };
const STAFF_MANAGEMENT_CONTACT_FORM = "management-contact-form";
const STAFF_MANAGEMENT_CONTACT_OUTCOMES = { connected: "연결됨", no_answer: "부재", waiting: "회신 대기" };
const staffManagementState = {
  selected: new Set(), draft: null, saving: false, requestId: "", requestSignature: "",
  error: "", conflict: false, success: "", queueFilter: "all", queueLimit: 8, queueRoute: "",
};
const staffManagementContact = { editor: null, success: "", error: "" };
let staffManagementDayWatch = false;
let staffManagementView = null;
const staffManagementBoundRoots = new WeakSet();

function staffManagementMe() {
  const email = typeof adminState !== "undefined" && typeof adminState.email === "string" ? adminState.email.trim() : "";
  return email && Array.from(email).length <= 80 ? email : "";
}

function staffManagementEscape(value) {
  return String(value ?? "").replace(/[&<>"']/g, token => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[token]);
}

function staffManagementEmptyDraft() {
  return { applyAssigned: false, assigned: "", applyDue: false, due: "", applyPriority: false, priority: "normal", applyNextAction: false, nextAction: "" };
}

function staffManagementDate(value, fallback = "미정") {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ""))) return fallback;
  const date = new Date(value + "T12:00:00+09:00");
  return Number.isFinite(date.getTime()) ? new Intl.DateTimeFormat("ko-KR", { month: "short", day: "numeric", timeZone: "Asia/Seoul" }).format(date) : fallback;
}

function staffManagementValidDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ""))) return false;
  const date = new Date(value + "T12:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function staffManagementRoute(params, changes = {}) {
  const query = new URLSearchParams(params);
  for (const [key, value] of Object.entries(changes)) {
    if (value === "" || value === null || value === undefined || value === false || value === "all") query.delete(key);
    else query.set(key, String(value));
  }
  return "/staff" + (query.size ? "?" + query.toString() : "");
}

function staffManagementCaseRoute(record) {
  const step = typeof currentCaseStep === "function" ? currentCaseStep(record) : "info";
  return `/staff/cases/${encodeURIComponent(record.id)}/${step}`;
}

function staffManagementTaskRoute(task, record) {
  return typeof task.route === "string" && /^\/staff(?:\/|\?|$)/.test(task.route) ? task.route : staffManagementCaseRoute(record || { id: task.caseId });
}

function staffManagementOption(value, title, selected) {
  return `<option value="${staffManagementEscape(value)}"${String(value) === String(selected || "") ? " selected" : ""}>${staffManagementEscape(title)}</option>`;
}

function staffManagementContext(data, filter, area, params) {
  const today = managementToday();
  const query = new URLSearchParams(params);
  if (filter && filter !== "all" && !query.has("filter")) query.set("filter", filter);
  if (area && !query.has("area")) query.set("area", area);
  const queueRoute = query.toString();
  if (staffManagementState.queueRoute !== queueRoute) {
    staffManagementState.queueRoute = queueRoute;
    staffManagementState.queueFilter = ["today", "overdue"].includes(query.get("attention")) ? query.get("attention") : "all";
    staffManagementState.queueLimit = 8;
  }
  if (staffManagementContact.editor && !staffManagementContact.editor.saving && !staffManagementContact.editor.reloading && !dirtyForms.has(STAFF_MANAGEMENT_CONTACT_FORM)) staffManagementContact.editor = null;
  const allRecords = Array.isArray(data.cases) ? data.cases : [];
  const ids = new Set(allRecords.map(record => record.id));
  if (!staffManagementState.saving) for (const id of staffManagementState.selected) if (!ids.has(id)) staffManagementState.selected.delete(id);
  if (!staffManagementState.saving && typeof dirtyForms !== "undefined" && !dirtyForms.has(STAFF_MANAGEMENT_BULK_FORM)) {
    staffManagementState.draft = staffManagementEmptyDraft();
    staffManagementState.error = ""; staffManagementState.conflict = false;
    staffManagementState.requestId = ""; staffManagementState.requestSignature = "";
  }
  const scopeParams = new URLSearchParams(query);
  for (const key of ["filter", "stage", "attention", "order", "intake"]) scopeParams.delete(key);
  const scope = managementSelect(allRecords, scopeParams, today);
  const records = managementSelect(allRecords, query, today);
  const allParams = new URLSearchParams(); if (query.get("showDemo") === "1") allParams.set("showDemo", "1");
  return { data, params: query, today, records, scope, summary: managementSummary(scope, today), visibleSummary: managementSummary(records, today), allRecords: managementSelect(allRecords, allParams, today) };
}

function staffManagementScopeLabel(view) {
  const query = view.params; const parts = [];
  parts.push(typeof WORK_AREAS !== "undefined" && WORK_AREAS[query.get("area")] ? WORK_AREAS[query.get("area")].ko : "전체 권역");
  if (query.get("assignee")) parts.push(query.get("assignee") === "unassigned" ? "미배정" : query.get("assignee") === "unassigned-all" ? "담당 미지정 전체" : query.get("assignee"));
  if (query.get("locale")) parts.push(DORTORY_LOCALES?.[query.get("locale")]?.ko || query.get("locale"));
  if (query.get("priority")) parts.push("우선순위 " + (STAFF_MANAGEMENT_PRIORITIES[query.get("priority")] || query.get("priority")));
  if (query.get("q")) parts.push('검색 "' + query.get("q") + '"');
  if (query.get("from") || query.get("to")) parts.push(`접수 ${query.get("from") || "시작일 전체"} ~ ${query.get("to") || "종료일 전체"}`);
  parts.push(query.get("showDemo") === "1" ? "시연 포함" : "시연 제외");
  return parts.join(" · ");
}

function staffManagementKpis(view) {
  const sum = view.summary;
  const cards = [
    ["overdue", "지연된 상담", sum.overdue, { filter: "all", stage: "", attention: "overdue" }],
    ["unassigned", "담당 미배정", sum.unassigned, { filter: "all", stage: "", attention: "unassigned" }],
    ["today", "오늘 처리", sum.todayCases, { filter: "all", stage: "", attention: "today" }],
    ["week", "7일 내 입주 희망", sum.weekMoveIns, { filter: "all", stage: "", attention: "week" }],
    ["active", "진행 중", sum.active, { filter: "active", stage: "", attention: "all" }],

  ];
  return `<section class="management-kpis" aria-label="상담 현황">${cards.map(([key, label, value, changes]) => {
    const active = key === "active" ? view.params.get("filter") === key && !view.params.get("stage") && !view.params.get("attention") : view.params.get("attention") === key;
    return `<a class="management-kpi management-kpi-${key}${active ? " is-active" : ""}" href="#${staffManagementEscape(staffManagementRoute(view.params, changes))}"${active ? ' aria-current="true"' : ""}><span>${label}</span><strong>${Number(value) || 0}<small>건</small></strong></a>`;
  }).join("")}</section>`;
}

function staffManagementStageTabs(view) {
  const counts = new Map((view.summary.stages || []).map(row => [row.stage, row.count]));
  return `<nav class="management-stage-tabs" aria-label="상담 단계별 목록"><a href="#${staffManagementEscape(staffManagementRoute(view.params, { stage: "", filter: "all", attention: "all" }))}"${!view.params.get("stage") && !view.params.get("filter") && !view.params.get("attention") ? ' aria-current="page"' : ""}>전체<span>${view.scope.length}</span></a>${Object.entries(STAGES).map(([stage, info]) => `<a href="#${staffManagementEscape(staffManagementRoute(view.params, { stage, filter: "all", attention: "all" }))}"${view.params.get("stage") === stage ? ' aria-current="page"' : ""}>${staffManagementEscape(info.ko)}<span>${Number(counts.get(stage)) || 0}</span></a>`).join("")}</nav>`;
}

function staffManagementFilters(view) {
  const query = view.params;
  const assignees = [...new Set(view.data.cases.map(record => managementProfile(record, view.today).assignee).filter(Boolean))].sort((a, b) => a.localeCompare(b, "ko"));
  const legacy = query.get("filter") || "";
  const stage = query.get("stage") || "";
  const advanced = ["area", "assignee", "locale", "priority", "attention", "from", "to", "showDemo"].filter(key => query.get(key)).length
    + Number(Boolean(query.get("order") && query.get("order") !== "priority"));
  return `<form id="management-filter-form" class="management-filters" role="search" data-management-filter>
    <input type="hidden" name="filter" value="${staffManagementEscape(legacy)}">
    <input type="hidden" name="stage" value="${staffManagementEscape(stage)}">
    <div class="management-search-row">
      <label class="management-search">
        <span class="sr-only">상담번호, 이름, 담당자 검색</span>
        <input type="search" name="q" value="${staffManagementEscape(query.get("q"))}" placeholder="상담번호·이름·담당자" maxlength="160">
      </label>
      <button class="management-button management-button-primary" type="submit">조건 적용</button>
      ${advanced || stage || legacy || query.get("q") ? '<a class="management-reset" href="#/staff">초기화</a>' : ""}
    </div>
    <details class="management-filter-options">
      <summary>상세 조건${advanced ? `<span class="management-filter-count">${advanced}개 적용</span>` : ""}</summary>
      <div class="management-filter-fields">
        <label><span>권역</span><select name="area">${staffManagementOption("", "전체 권역", query.get("area"))}${Object.entries(WORK_AREAS).map(([id, info]) => staffManagementOption(id, info.ko, query.get("area"))).join("")}</select></label>
        <label><span>담당자</span><select name="assignee">${staffManagementOption("", "모든 담당자", query.get("assignee"))}${staffManagementOption("unassigned", "미배정 · 진행 상담", query.get("assignee"))}${staffManagementOption("unassigned-all", "담당 미지정 · 전체", query.get("assignee"))}${assignees.map(name => staffManagementOption(name, name, query.get("assignee"))).join("")}</select></label>
        <label><span>언어</span><select name="locale">${staffManagementOption("", "전체 언어", query.get("locale"))}${Object.entries(DORTORY_LOCALES).map(([id, info]) => staffManagementOption(id, info.ko, query.get("locale"))).join("")}</select></label>
        <label><span>우선순위</span><select name="priority">${staffManagementOption("", "모두", query.get("priority"))}${Object.entries(STAFF_MANAGEMENT_PRIORITIES).map(([id, name]) => staffManagementOption(id, name, query.get("priority"))).join("")}</select></label>
        <label><span>확인할 항목</span><select name="attention">${[["", "전체"], ["overdue", "기한 지연"], ["today", "오늘 할 일"], ["unassigned", "담당 미배정"], ["week", "7일 내 입주"], ["documents", "서류 확인"], ["referrals", "기관 연계"], ["aftercare", "입주 후 요청"], ["idle", "활동 확인 필요"], ["analysis", "상담 분석 확인"]].map(([id, title]) => staffManagementOption(id, title, query.get("attention"))).join("")}</select></label>
        <label><span>정렬</span><select name="order">${[["priority", "확인 필요순"], ["due", "기한순"], ["recent", "최근 접수순"], ["oldest", "접수 오래된순"], ["idle", "미활동 오래된순"], ["moveIn", "입주일순"]].map(([id, title]) => staffManagementOption(id, title, query.get("order") || "priority")).join("")}</select></label>
        <fieldset class="management-period">
          <legend>접수일 범위</legend>
          <label><span class="sr-only">접수 시작일</span><input type="date" name="from" value="${staffManagementEscape(query.get("from"))}"></label>
          <span aria-hidden="true">~</span>
          <label><span class="sr-only">접수 종료일</span><input type="date" name="to" value="${staffManagementEscape(query.get("to"))}"></label>
        </fieldset>
        <label class="management-demo-toggle"><input type="checkbox" name="showDemo" value="1"${query.get("showDemo") === "1" ? " checked" : ""}><span>시연 포함</span></label>
      </div>
    </details>
    ${legacy && legacy !== "all" ? `<p class="management-period-note"><span class="management-active-filter">${staffManagementEscape(STAFF_FILTERS[legacy]?.title || ({ active: "진행 중", workload: "진행·후속 업무" }[legacy] || legacy))} <a href="#${staffManagementEscape(staffManagementRoute(query, { filter: "all" }))}" aria-label="목록 구분 해제">×</a></span></p>` : ""}
    <p class="management-form-error" data-management-filter-error role="alert" tabindex="-1"></p>
  </form>`;
}

function staffManagementRow(profile) {
  const record = profile.record;
  const selected = staffManagementState.selected.has(record.id);
  const stage = STAGES[record.stage];
  const openReferrals = (profile.tasks || []).filter(task => task.type === "referral").length;
  const flags = [profile.analysisState === "draft" ? "분석 확인 대기" : "", profile.docMissing ? `서류 ${profile.docMissing}` : "", openReferrals ? `연계 ${openReferrals}` : "", profile.aftercareOpen ? `입주 후 ${profile.aftercareOpen}` : ""].filter(Boolean);
  const currentRoute = staffManagementCaseRoute(record);
  const caseRoute = profile.analysisState === "draft" ? `/staff/cases/${encodeURIComponent(record.id)}/info` : currentRoute;
  const nextAction = staffManagementEscape(record.nextAction || profile.nextTaskLabel || stage?.next || "진행 내용 확인");
  return `<tr data-management-row="${staffManagementEscape(record.id)}"${selected ? ' class="is-selected"' : ""}><td class="management-select-cell"><input type="checkbox" data-management-select="${staffManagementEscape(record.id)}" aria-label="${staffManagementEscape((record.alias || record.id) + ' (' + record.id + ') 선택')}"${selected ? " checked" : ""}${staffManagementState.saving ? " disabled" : ""}></td><td class="management-person-cell"><a href="#${staffManagementEscape(caseRoute)}"><strong>${staffManagementEscape(record.alias || record.id)}</strong><span>${staffManagementEscape(record.id)}<small>${staffManagementEscape(DORTORY_LOCALES[record.locale]?.ko || record.locale || "언어 미정")}</small></span></a>${record.channel === "demo" ? '<span class="management-demo-badge">시연</span>' : ""}</td><td class="management-next-cell">${caseRoute === currentRoute ? `<span class="management-next-action">${nextAction}</span>` : `<a class="management-next-action" href="#${staffManagementEscape(currentRoute)}">${nextAction}</a>`}<div class="management-next-dates">${profile.nextTaskDate ? `<span${profile.overdue ? ' class="is-overdue"' : profile.nextTaskDate === staffManagementView?.today ? ' class="is-today"' : ""}>${staffManagementEscape(staffManagementDate(profile.nextTaskDate))}${profile.overdue ? " · 기한 지남" : profile.nextTaskDate === staffManagementView?.today ? " · 오늘" : ""}</span>` : '<span class="management-muted">다음 일정 미정</span>'}${record.due ? `<span>처리 기한 ${staffManagementEscape(staffManagementDate(record.due))}</span>` : ""}</div></td><td><span class="management-stage-badge${record.stage === "complete" ? " is-complete" : record.stage === "received" ? " is-new" : ""}">${staffManagementEscape(stage?.ko || "단계 확인")}</span></td><td><span class="management-assignee${profile.unassigned ? " is-unassigned" : ""}">${staffManagementEscape(profile.assignee || "미배정")}</span></td><td><span class="management-priority management-priority-${Object.hasOwn(STAFF_MANAGEMENT_PRIORITIES, profile.priority) ? profile.priority : "normal"}">${staffManagementEscape(STAFF_MANAGEMENT_PRIORITIES[profile.priority] || "보통")}</span></td><td class="management-move-cell"><strong>${staffManagementEscape(staffManagementDate(record.moveIn))}</strong><span>${staffManagementEscape(WORK_AREAS[record.area]?.ko || "권역 미정")}</span></td><td><div class="management-record-flags">${flags.length ? flags.map(flag => `<span>${staffManagementEscape(flag)}</span>`).join("") : '<span class="management-muted">—</span>'}${profile.referralOverdue ? `<span class="is-overdue">연계 지연 ${profile.referralOverdue}</span>` : ""}</div></td><td class="management-activity-cell"><span>접수 ${staffManagementEscape(staffManagementDate(profile.createdDate, "미기록"))}</span><span>활동 ${staffManagementEscape(staffManagementDate(profile.lastActivityDate, "미기록"))}</span>${profile.idleDays !== null && profile.idleDays !== undefined ? `<small>${Number(profile.idleDays)}일째 활동 없음</small>` : ""}</td></tr>`;
}

function staffManagementTable(view) {
  const profiles = view.records.map(record => managementProfile(record, view.today));
  return `<section class="management-cases" aria-labelledby="management-cases-title"><div class="management-list-heading"><div><h2 id="management-cases-title" tabindex="-1">상담 목록 <span>${profiles.length}건</span></h2></div><div class="management-list-tools"><details class="management-export-menu"><summary>엑셀 내보내기</summary><div><button type="button" data-management-export="current"${!profiles.length ? " disabled" : ""}>현재 목록 ${profiles.length}건</button><button type="button" data-management-export="selected"${!staffManagementState.selected.size ? " disabled" : ""}>선택한 상담 <span data-management-export-count>${staffManagementState.selected.size}</span>건</button><button type="button" data-management-export="all"${!view.allRecords.length ? " disabled" : ""}>전체 ${view.allRecords.length}건${view.params.get("showDemo") === "1" ? " · 시연 포함" : " · 시연 제외"}</button><p>전체 다운로드는 검색·접수일 조건을 적용하지 않습니다.</p></div></details></div></div>${staffManagementBulk(view)}${profiles.length ? `<div class="management-table-scroll" role="region" aria-label="상담 관리 표, 좁은 화면에서는 가로로 이동" tabindex="0"><table class="management-table"><thead><tr><th class="management-select-cell"><input type="checkbox" data-management-select-visible aria-label="현재 목록 전체 선택, 최대 50건"${staffManagementState.saving ? " disabled" : ""}></th><th scope="col">이용자·상담번호</th><th scope="col">다음 할 일·기한</th><th scope="col">단계</th><th scope="col">담당</th><th scope="col">우선순위</th><th scope="col">입주 희망·권역</th><th scope="col">확인 항목</th><th scope="col">접수·최근 활동</th></tr></thead><tbody>${profiles.map(staffManagementRow).join("")}</tbody></table></div>` : `<p class="management-empty">${view.allRecords.length ? "현재 조건에 맞는 상담이 없습니다." : "아직 접수된 상담이 없습니다."}</p>`}<p class="management-bulk-result" data-management-save-result role="status" tabindex="-1">${staffManagementEscape(staffManagementState.success)}</p><p class="management-selection-notice" data-management-selection-notice role="status" aria-live="polite"></p></section>`;
}

function staffManagementBulk(view) {
  const draft = staffManagementState.draft || staffManagementEmptyDraft();
  const names = [...new Set(view.data.cases.map(record => managementProfile(record, view.today).assignee).filter(Boolean))];
  const frozen = staffManagementState.saving;
  const editing = frozen || staffManagementState.conflict || (typeof dirtyForms !== "undefined" && dirtyForms.has(STAFF_MANAGEMENT_BULK_FORM));
  return `<details class="management-bulk" data-management-bulk${!staffManagementState.selected.size && !editing ? " hidden" : ""}${editing ? " open" : ""}><summary><strong data-management-bulk-count>${staffManagementState.selected.size}</strong>건 일괄 수정</summary><div class="management-bulk-content"><div class="management-selection-bar"><details class="management-selected-details"><summary>선택한 상담</summary><div data-management-selected-list></div></details><span data-management-selection-scope></span><button type="button" data-management-clear-selection${!staffManagementState.selected.size || frozen ? " disabled" : ""}>선택 해제</button></div><form id="${STAFF_MANAGEMENT_BULK_FORM}" data-management-bulk-form${frozen ? ' aria-busy="true"' : ""}><div class="management-bulk-fields"><div class="management-bulk-field"><label class="management-change-toggle"><input type="checkbox" name="applyAssigned"${draft.applyAssigned ? " checked" : ""}${frozen ? " disabled" : ""}><span>담당자 변경</span></label>${staffManagementMe() ? `<button type="button" class="management-assign-me" data-management-assign-me${frozen ? " disabled" : ""}>내게 배정</button>` : ""}<label class="sr-only" for="management-bulk-assigned">새 담당자</label><input id="management-bulk-assigned" name="assigned" type="text" maxlength="80" list="management-assignees" value="${staffManagementEscape(draft.assigned)}" placeholder="이름 또는 담당 팀"${!draft.applyAssigned || frozen ? " disabled" : ""}><datalist id="management-assignees">${names.map(name => `<option value="${staffManagementEscape(name)}"></option>`).join("")}</datalist><small>체크 후 비워 두면 미배정</small></div><div class="management-bulk-field"><label class="management-change-toggle"><input type="checkbox" name="applyDue"${draft.applyDue ? " checked" : ""}${frozen ? " disabled" : ""}><span>처리 기한 변경</span></label><label class="sr-only" for="management-bulk-due">새 처리 기한</label><input id="management-bulk-due" name="due" type="date" value="${staffManagementEscape(draft.due)}"${!draft.applyDue || frozen ? " disabled" : ""}><small>체크 후 비워 두면 기한 해제</small></div><div class="management-bulk-field"><label class="management-change-toggle"><input type="checkbox" name="applyPriority"${draft.applyPriority ? " checked" : ""}${frozen ? " disabled" : ""}><span>우선순위 변경</span></label><label class="sr-only" for="management-bulk-priority">새 우선순위</label><select id="management-bulk-priority" name="priority"${!draft.applyPriority || frozen ? " disabled" : ""}>${Object.entries(STAFF_MANAGEMENT_PRIORITIES).map(([id, title]) => staffManagementOption(id, title, draft.priority)).join("")}</select></div><div class="management-bulk-field management-bulk-action"><label class="management-change-toggle"><input type="checkbox" name="applyNextAction"${draft.applyNextAction ? " checked" : ""}${frozen ? " disabled" : ""}><span>다음 할 일 변경</span></label><label class="sr-only" for="management-bulk-next-action">새 다음 할 일</label><input id="management-bulk-next-action" name="nextAction" type="text" maxlength="240" value="${staffManagementEscape(draft.nextAction)}" placeholder="예: 계약서 주소를 확인하고 다시 연락"${!draft.applyNextAction || frozen ? " disabled" : ""}><small>체크 후 비워 두면 직접 지정한 할 일 해제</small></div></div><p class="management-form-error" data-management-bulk-error role="alert" tabindex="-1">${staffManagementEscape(staffManagementState.error)}</p><div class="management-bulk-actions"><span data-management-change-summary></span><button type="button" class="management-button" data-management-cancel-bulk${frozen ? " disabled" : ""}>변경 입력 취소</button><button type="button" class="management-button" data-management-reload${staffManagementState.conflict ? "" : " hidden"}${frozen ? " disabled" : ""}>최신 기록 불러오기</button><button class="management-button management-button-primary" type="submit"${frozen || !staffManagementState.selected.size ? " disabled" : ""}>${frozen ? "저장 중…" : "선택 상담에 저장"}</button></div></form></div></details>`;
}

function staffManagementCountLink(count, params, changes, enabled = true) {
  return enabled ? `<a href="#${staffManagementEscape(staffManagementRoute(params, changes))}">${Number(count) || 0}</a>` : `<span>${Number(count) || 0}</span>`;
}

function staffManagementWorkload(view) {
  const sum = view.summary;
  return `<section class="management-workload" aria-labelledby="management-workload-title"><div class="management-section-heading"><h2 id="management-workload-title">담당자별 업무량</h2></div>${sum.assignees.length ? `<div class="management-workload-scroll"><table><thead><tr><th scope="col">담당자</th><th scope="col">업무량</th><th scope="col">지연</th><th scope="col">진행</th><th scope="col">완료</th></tr></thead><tbody>${sum.assignees.map(row => {
    const assignee = row.name || "unassigned-all";
    return `<tr${!row.name ? ' class="is-unassigned"' : ""}><th scope="row"><a href="#${staffManagementEscape(staffManagementRoute(view.params, { assignee, filter: "all", stage: "", attention: "all" }))}">${staffManagementEscape(row.name || "담당 미지정")}</a></th><td><strong>${staffManagementCountLink(row.workload, view.params, { assignee, filter: "workload", stage: "", attention: "all" })}</strong></td><td>${staffManagementCountLink(row.overdue, view.params, { assignee, filter: "all", stage: "", attention: "overdue" })}</td><td>${staffManagementCountLink(row.active, view.params, { assignee, filter: "active", stage: "", attention: "all" })}</td><td>${staffManagementCountLink(row.complete, view.params, { assignee, filter: "complete", stage: "", attention: "all" })}</td></tr>`;
  }).join("")}</tbody></table></div>` : '<p class="management-side-empty">이 조건에 해당하는 상담이 없습니다.</p>'}<div class="management-cohort-stats"><div><span>입주 확인 비율</span><strong>${(Number(sum.completionRate || 0) * 100).toFixed(0)}<small>%</small></strong></div><div><span>완료까지 중앙값</span><strong>${sum.medianLeadDays === null || sum.medianLeadDays === undefined ? "—" : Number(sum.medianLeadDays).toFixed(1)}<small>${sum.medianLeadDays === null || sum.medianLeadDays === undefined ? "" : "일"}</small></strong></div></div></section>`;
}

function staffManagementContactTarget(record, referralId = "") {
  if (referralId) return "기관 · " + ((record.referrals || []).find(item => item.id === referralId)?.organization || "연계 기관");
  return "신청자 · " + (record.alias || record.id);
}

function staffManagementContactLatest(record, referralId = "") {
  return [...(Array.isArray(record.contactLog) ? record.contactLog : [])].reverse().find(entry => entry && String(entry.referralId || "") === referralId) || null;
}

function staffManagementContactPayload(editor) {
  return { id: editor.caseId, outcome: editor.outcome, nextCheckDate: editor.nextCheckDate, note: editor.note.trim(), ...(editor.referralId ? { referralId: editor.referralId } : {}) };
}

function staffManagementContactExactRetry(editor) {
  return !!editor.requestId && !!editor.signature && editor.signature === JSON.stringify(staffManagementContactPayload(editor));
}

function staffManagementContactEditor(editor, record, today) {
  if (!editor || !record) return "";
  const busy = editor.saving || editor.reloading;
  return `<form id="${STAFF_MANAGEMENT_CONTACT_FORM}" class="management-contact-form" data-management-contact-form${busy ? ' aria-busy="true"' : ""}>
    <p class="management-contact-target">${staffManagementEscape(staffManagementContactTarget(record, editor.referralId))} · ${staffManagementEscape(record.id)}</p>
    <div class="management-contact-fields"><label><span>연락 결과</span><select name="outcome" required${busy ? " disabled" : ""}>${staffManagementOption("", "결과 선택", editor.outcome)}${Object.entries(STAFF_MANAGEMENT_CONTACT_OUTCOMES).map(([id, title]) => staffManagementOption(id, title, editor.outcome)).join("")}</select></label>
    <label><span>다음 확인일<span data-management-contact-required>${editor.outcome === "no_answer" || editor.outcome === "waiting" ? " · 필수" : " · 선택"}</span></span><input name="nextCheckDate" type="date" min="${staffManagementEscape(staffManagementContactExactRetry(editor) && editor.nextCheckDate && editor.nextCheckDate < today ? editor.nextCheckDate : today)}" value="${staffManagementEscape(editor.nextCheckDate)}"${editor.outcome === "no_answer" || editor.outcome === "waiting" ? " required" : ""}${busy ? " disabled" : ""}></label></div>
    <div class="management-contact-shortcuts" role="group" aria-label="다음 확인일 빠르게 채우기">${[["0", "오늘"], ["1", "내일"], ["3", "3일 후"], ["clear", "해제"]].map(([value, title]) => `<button type="button" data-management-contact-date="${value}"${busy ? " disabled" : ""}>${title}</button>`).join("")}</div>
    <label class="management-contact-note"><span>짧은 메모 · 선택</span><textarea name="note" maxlength="500" rows="2"${busy ? " disabled" : ""}>${staffManagementEscape(editor.note)}</textarea></label>
    <p class="management-contact-hint">다음 연락일을 기록합니다. 처리 기한과 방문 일정은 유지됩니다.</p>
    <p class="management-contact-error" data-management-contact-error role="alert" tabindex="-1">${staffManagementEscape(editor.error)}</p>
    <div class="management-contact-actions"><button type="button" class="management-button" data-management-contact-cancel${busy ? " disabled" : ""}>취소</button><button type="button" class="management-button" data-management-contact-reload${editor.conflict ? "" : " hidden"}${busy ? " disabled" : ""}>최신 기록 확인</button><button type="submit" class="management-button management-button-primary"${busy || !editor.outcome ? " disabled" : ""}>${editor.saving ? "저장 중…" : "연락 결과 저장"}</button></div>
  </form>`;
}

function staffManagementQueueTasks(view) {
  const today = view.today;
  return view.visibleSummary.tasks.filter(task => {
    if (staffManagementState.queueFilter === "overdue") return task.overdue;
    if (staffManagementState.queueFilter === "today") return task.dueDate === today;
    if (staffManagementState.queueFilter === "undated") return !task.dueDate;
    return true;
  });
}

function staffManagementQueueBody(view) {
  const tasks = staffManagementQueueTasks(view);
  const byId = new Map(view.records.map(record => [record.id, record]));
  const kinds = { deadline: "처리 기한", visit: "방문", movein: "입주 희망", referral: "기관 재연락", contact: "신청자 재연락", documents: "서류", aftercare: "입주 후 요청", intake: "신규 확인", action: "다음 할 일" };
  const editor = staffManagementContact.editor;
  const visibleTasks = tasks.slice(0, staffManagementState.queueLimit);
  const detached = editor && !visibleTasks.some(task => task.id === editor.taskId);
  const draftRecord = editor ? view.data.cases.find(record => record.id === editor.caseId) : null;
  return `${tasks.length ? `<ol class="management-task-list">${tasks.slice(0, staffManagementState.queueLimit).map(task => {
    const record = byId.get(task.caseId); const today = task.dueDate === view.today;
    const canContact = record && staffManagementValidDate(task.dueDate) && (task.type !== "referral" || task.referralId);
    const latest = record ? staffManagementContactLatest(record, String(task.referralId || "")) : null;
    const reminderDate = task.referralId ? task.dueDate : latest?.nextCheckDate;
    const opened = editor?.taskId === task.id;
    return `<li data-management-task-id="${staffManagementEscape(task.id)}"><a href="#${staffManagementEscape(staffManagementTaskRoute(task, record))}"><span class="management-task-date${task.overdue ? " is-overdue" : today ? " is-today" : ""}">${staffManagementEscape(task.dueDate ? staffManagementDate(task.dueDate) : "기한 미정")}<small>${task.overdue ? "기한 지남" : today ? "오늘" : ""}</small></span><div><p>${staffManagementEscape(kinds[task.type] || "확인할 일")} · ${staffManagementEscape(record?.alias || task.caseId)}</p><strong>${staffManagementEscape(task.label)}</strong><span>${staffManagementEscape(task.caseId)} · ${staffManagementEscape(record ? managementProfile(record, view.today).assignee || "미배정" : "")}</span></div><span class="management-task-arrow" aria-hidden="true">↗</span></a>${canContact ? `<div class="management-task-contact"><span>${latest && Object.hasOwn(STAFF_MANAGEMENT_CONTACT_OUTCOMES, latest.outcome) ? `최근 ${staffManagementEscape(STAFF_MANAGEMENT_CONTACT_OUTCOMES[latest.outcome])}${reminderDate ? " · 다음 확인 " + staffManagementEscape(staffManagementDate(reminderDate)) : ""}` : staffManagementEscape(task.referralId ? "기관 연락" : "신청자 연락")}</span><button type="button" data-management-contact-open="${staffManagementEscape(task.id)}" aria-expanded="${opened}"${editor?.saving || editor?.reloading ? " disabled" : ""}>${opened ? "작성 중" : "연락 결과"}</button></div>` : ""}${opened ? staffManagementContactEditor(editor, record, view.today) : ""}</li>`;
  }).join("")}</ol>${tasks.length > staffManagementState.queueLimit ? `<div class="management-task-footer"><span>${staffManagementState.queueLimit} / ${tasks.length}개 할 일</span><button type="button" data-management-more-tasks>더 보기</button></div>` : ""}` : '<p class="management-side-empty">이 조건에서 확인할 할 일이 없습니다.</p>'}${detached ? `<div class="management-contact-detached">${staffManagementContactEditor(editor, draftRecord, view.today)}</div>` : ""}`;
}

function staffManagementQueue(view) {
  const tasks = view.visibleSummary.tasks;
  const counts = { all: tasks.length, overdue: tasks.filter(task => task.overdue).length, today: tasks.filter(task => task.dueDate === view.today).length, undated: tasks.filter(task => !task.dueDate).length };
  return `<section class="management-queue" aria-labelledby="management-queue-title"><div class="management-section-heading"><h2 id="management-queue-title">확인할 할 일</h2></div><div class="management-queue-tabs" role="group" aria-label="할 일 보기">${[["all", "전체"], ["overdue", "지연"], ["today", "오늘"], ["undated", "기한 미정"]].map(([id, title]) => `<button type="button" data-management-queue="${id}" aria-pressed="${staffManagementState.queueFilter === id}">${title}<span>${counts[id]}</span></button>`).join("")}</div><p class="management-contact-success" data-management-contact-success role="status" tabindex="-1">${staffManagementEscape(staffManagementContact.success)}</p><p class="management-contact-error management-contact-queue-error" data-management-contact-queue-error role="alert" tabindex="-1">${staffManagementEscape(staffManagementContact.error)}</p><div data-management-task-body>${staffManagementQueueBody(view)}</div></section>`;
}

function renderStaffManagement(data, filter = "all", area = "", intakeOpen = false, params = new URLSearchParams()) {
  if (typeof context === "undefined" || !context.isStaff) return "";
  const view = staffManagementContext(data, filter, area, params);
  staffManagementView = view;
  const analysisNotice = Number(view.summary.pendingAnalyses) > 0 ? `<div class="management-analysis-notice"><span>자연어 상담 분석 <strong>${Number(view.summary.pendingAnalyses)}</strong>건이 담당자 확인을 기다립니다.</span><a href="#${staffManagementEscape(staffManagementRoute(view.params, { filter: "all", stage: "", attention: "analysis" }))}">분석 내용 확인하기 ↗</a></div>` : "";
  return `<div class="staff-management" data-staff-management><header class="management-page-heading"><h1>상담 관리</h1><div class="management-header-actions">${staffManagementMe() ? `<a class="management-button management-my-work" href="#${staffManagementEscape(staffManagementRoute(view.params, { assignee: staffManagementMe(), filter: "workload", stage: "", attention: "all" }))}">내 담당 업무</a>` : ""}<button type="button" class="management-button" data-management-refresh>↻ 새로고침</button>${intakeOpen ? "" : `<a class="management-button management-button-primary" href="#${staffManagementEscape(staffManagementRoute(view.params, { intake: "open" }))}">＋ 현장 상담 등록</a>`}</div></header><div class="management-scope-heading"><p>${staffManagementEscape(staffManagementScopeLabel(view))}</p><small>집계 ${view.scope.length}건</small></div>${staffManagementKpis(view)}${analysisNotice}<div class="management-layout${["today", "overdue"].includes(view.params.get("attention")) ? " is-task-focused" : ""}"><div class="management-primary">${staffManagementStageTabs(view)}${staffManagementFilters(view)}${intakeOpen ? `<details class="management-intake field-intake-disclosure" open><summary>현장 상담 등록 <a href="#${staffManagementEscape(staffManagementRoute(view.params, { intake: "" }))}">접기</a></summary><div class="field-intake-body">${applicationForm(true, view.params.get("area") || "")}</div></details>` : ""}${staffManagementTable(view)}</div><aside class="management-sidebar">${staffManagementQueue(view)}${staffManagementWorkload(view)}<div class="management-evidence">${typeof ragSearchPanel === "function" ? ragSearchPanel() : ""}</div></aside></div></div>`;
}

function staffManagementRefreshContactView(root = document.querySelector("[data-staff-management]")) {
  if (!root || !context.isStaff || context.path !== "/staff" || !staffManagementView) return;
  const panel = document.getElementById("workspace-panel"); const scroll = panel?.scrollTop || 0;
  const view = staffManagementContext(adminDatabase, "", "", context.params || staffManagementView.params);
  staffManagementView = view;
  for (const [selector, markup] of [[".management-kpis", staffManagementKpis(view)], [".management-stage-tabs", staffManagementStageTabs(view)], [".management-queue", staffManagementQueue(view)], [".management-workload", staffManagementWorkload(view)]]) {
    const element = root.querySelector(selector); if (element) element.outerHTML = markup;
  }
  // Keep the bulk form and any other editable nodes mounted during a contact
  // request. Only replace the table's read-only region and export controls.
  const template = document.createElement("template"); template.innerHTML = staffManagementTable(view);
  const oldRegion = root.querySelector(".management-cases .management-table-scroll, .management-cases .management-empty");
  const newRegion = template.content.querySelector(".management-table-scroll, .management-empty");
  if (oldRegion && newRegion) oldRegion.replaceWith(newRegion);
  const oldExport = root.querySelector(".management-export-menu"); const newExport = template.content.querySelector(".management-export-menu");
  if (oldExport && newExport) oldExport.replaceWith(newExport);
  const count = root.querySelector("#management-cases-title > span"); if (count) count.textContent = `${view.records.length}건`;
  const scope = root.querySelector(".management-scope-heading small"); if (scope) scope.textContent = `집계 ${view.scope.length}건`;
  staffManagementSyncSelection(root); staffManagementContactSync(root);
  if (panel) panel.scrollTop = scroll;
}

function staffManagementContactSync(root) {
  const editor = staffManagementContact.editor; const form = root?.querySelector("[data-management-contact-form]");
  if (!editor || !form) return;
  trackedForms.add(STAFF_MANAGEMENT_CONTACT_FORM);
  const busy = editor.saving || editor.reloading;
  for (const control of form.querySelectorAll("input,select,textarea,button")) control.disabled = busy;
  const submit = form.querySelector('[type="submit"]'); submit.disabled = busy || !editor.outcome; submit.textContent = editor.saving ? "저장 중…" : "연락 결과 저장";
  const required = editor.outcome === "no_answer" || editor.outcome === "waiting";
  form.elements.namedItem("nextCheckDate").required = required;
  const today = managementToday();
  form.elements.namedItem("nextCheckDate").min = staffManagementContactExactRetry(editor) && editor.nextCheckDate && editor.nextCheckDate < today ? editor.nextCheckDate : today;
  form.querySelector("[data-management-contact-required]").textContent = required ? " · 필수" : " · 선택";
  form.querySelector("[data-management-contact-error]").textContent = editor.error;
  form.querySelector("[data-management-contact-reload]").hidden = !editor.conflict;
  if (busy) form.setAttribute("aria-busy", "true"); else form.removeAttribute("aria-busy");
}

function staffManagementContactPaint(root) {
  const body = root?.querySelector("[data-management-task-body]"); if (!body || !staffManagementView) return;
  body.innerHTML = staffManagementQueueBody(staffManagementView); staffManagementContactSync(root);
}

function staffManagementContactRead(form) {
  const editor = staffManagementContact.editor; if (!editor || editor.saving || editor.reloading) return;
  for (const key of ["outcome", "nextCheckDate", "note"]) editor[key] = String(form.elements.namedItem(key)?.value || "");
  editor.error = "";
  if (editor.outcome || editor.nextCheckDate || editor.note) dirtyForms.add(STAFF_MANAGEMENT_CONTACT_FORM); else dirtyForms.delete(STAFF_MANAGEMENT_CONTACT_FORM);
  staffManagementContactSync(form.closest("[data-staff-management]"));
}

function staffManagementContactError(message, conflict = false) {
  const editor = staffManagementContact.editor; if (editor) { editor.error = message; editor.conflict = conflict; }
  const root = document.querySelector("[data-staff-management]");
  if (root) { staffManagementContactSync(root); root.querySelector("[data-management-contact-error]")?.focus({ preventScroll: true }); }
}

function staffManagementContactOpen(root, taskId) {
  const editor = staffManagementContact.editor;
  if (editor?.saving || editor?.reloading || writingCaseStep || writingWorkspace || pendingWorkspace) return;
  const reject = message => { staffManagementContact.error = message; const box = root.querySelector("[data-management-contact-queue-error]"); box.textContent = message; box.focus({ preventScroll: true }); };
  if ([...dirtyForms].some(id => id !== STAFF_MANAGEMENT_CONTACT_FORM)) { reject("다른 입력란의 변경을 먼저 저장하거나 취소하세요."); return; }
  if (editor && editor.taskId !== taskId && dirtyForms.has(STAFF_MANAGEMENT_CONTACT_FORM)) { reject("작성 중인 연락 결과를 먼저 저장하거나 취소하세요."); return; }
  if (editor?.taskId !== taskId) {
    const task = staffManagementView.visibleSummary.tasks.find(item => item.id === taskId);
    if (!task || !staffManagementValidDate(task.dueDate) || (task.type === "referral" && !task.referralId)) return;
    staffManagementContact.editor = { taskId, caseId: task.caseId, referralId: String(task.referralId || ""), outcome: "", nextCheckDate: "", note: "", saving: false, reloading: false, requestId: "", signature: "", error: "", conflict: false };
  }
  staffManagementContact.success = ""; staffManagementContact.error = "";
  const error = root.querySelector("[data-management-contact-queue-error]"); if (error) error.textContent = "";
  staffManagementContactPaint(root); root.querySelector('[data-management-contact-form] [name="outcome"]')?.focus();
}

async function staffManagementContactSave(root, form) {
  const editor = staffManagementContact.editor; if (!editor || editor.saving || editor.reloading) return;
  if (!context.isStaff || !adminState.active || context.path !== "/staff") { staffManagementContactError("담당자 로그인과 상담 관리 화면을 확인하세요."); return; }
  if (writingCaseStep || writingWorkspace || pendingWorkspace) { staffManagementContactError("앞서 변경한 내용의 저장이 끝난 뒤 다시 시도하세요."); return; }
  if ([...dirtyForms].some(id => id !== STAFF_MANAGEMENT_CONTACT_FORM)) { staffManagementContactError("다른 입력란의 변경을 먼저 저장하거나 취소하세요."); return; }
  staffManagementContactRead(form);
  if (!Object.hasOwn(STAFF_MANAGEMENT_CONTACT_OUTCOMES, editor.outcome)) { staffManagementContactError("연락 결과를 선택하세요."); return; }
  if ((editor.outcome === "no_answer" || editor.outcome === "waiting") && !editor.nextCheckDate) { staffManagementContactError("부재와 회신 대기에는 다음 확인일이 필요합니다."); return; }
  if (editor.nextCheckDate && (!staffManagementValidDate(editor.nextCheckDate) || (editor.nextCheckDate < managementToday() && !staffManagementContactExactRetry(editor)))) { staffManagementContactError("다음 확인일은 오늘 또는 이후 날짜로 입력하세요."); return; }
  const note = editor.note.trim();
  if (Array.from(note).length > 500) { staffManagementContactError("메모는 500자 이내로 입력하세요."); return; }
  const payload = staffManagementContactPayload(editor);
  const signature = JSON.stringify(payload);
  if (!editor.requestId || editor.signature !== signature) {
    try { editor.requestId = crypto.randomUUID(); } catch { staffManagementContactError("요청번호를 만들지 못했습니다. 페이지를 다시 열어 주세요."); return; }
    editor.signature = signature;
  }
  const revision = workspaceRevision;
  editor.saving = true; editor.error = ""; staffManagementContact.success = ""; writingCaseStep = true; dirtyForms.add(STAFF_MANAGEMENT_CONTACT_FORM); staffManagementContactSync(root);
  try {
    const result = await sendSite("/api/workspace", "POST", { action: "record-contact", ...payload, requestId: editor.requestId, revision });
    if (!result.record || result.record.id !== editor.caseId || !Number.isSafeInteger(result.revision)) throw new Error("연락 저장 결과를 확인하지 못했습니다. 입력은 유지됩니다.");
    if (!adminState.active) return;
    if (result.replayed === true || workspaceRevision !== revision || (result.revision !== revision && result.revision !== revision + 1)) {
      try { await loadWorkspace(); }
      catch (error) { const recovery = new Error("저장 결과를 받았지만 최신 전체 기록을 불러오지 못했습니다. 같은 내용으로 다시 저장해 확인하세요. 입력은 유지됩니다."); recovery.status = error?.status; throw recovery; }
      if (context.isStaff) database = adminDatabase;
    } else {
      adminDatabase = { ...adminDatabase, cases: adminDatabase.cases.map(record => record.id === editor.caseId ? result.record : record) };
      workspaceRevision = result.revision; if (context.isStaff) database = adminDatabase;
    }
    staffManagementContact.success = `${editor.caseId} · ${STAFF_MANAGEMENT_CONTACT_OUTCOMES[editor.outcome]} 저장${editor.nextCheckDate ? " · 다음 확인 " + staffManagementDate(editor.nextCheckDate) : " · 다음 연락 일정 없음"}`;
    dirtyForms.delete(STAFF_MANAGEMENT_CONTACT_FORM); editor.saving = false; staffManagementContact.editor = null; staffManagementContact.error = "";
    if (context.isStaff && context.path === "/staff") {
      const current = document.querySelector("[data-staff-management]"); const ownFocus = current?.querySelector("[data-management-contact-form]")?.contains(document.activeElement);
      staffManagementRefreshContactView(current);
      if (ownFocus) current?.querySelector("[data-management-contact-success]")?.focus({ preventScroll: true });
      if (typeof announce === "function") announce(staffManagementContact.success);
    }
  } catch (error) {
    if (error.status === 409) { workspaceConflict = true; if (typeof showWorkspaceMessage === "function") showWorkspaceMessage(error.message); }
    staffManagementContactError(error?.message || "연락 결과를 저장하지 못했습니다. 입력은 유지됩니다.", error.status === 409);
  } finally {
    editor.saving = false; writingCaseStep = false;
    staffManagementContactSync(document.querySelector("[data-staff-management]"));
  }
}

async function staffManagementContactReload(root) {
  const editor = staffManagementContact.editor;
  if (!editor || editor.saving || editor.reloading || writingCaseStep || writingWorkspace || pendingWorkspace) return;
  if ([...dirtyForms].some(id => id !== STAFF_MANAGEMENT_CONTACT_FORM)) { staffManagementContactError("다른 입력란의 변경을 먼저 저장하거나 취소하세요."); return; }
  editor.reloading = true; writingCaseStep = true; staffManagementContactSync(root);
  try {
    await loadWorkspace(); if (context.isStaff) database = adminDatabase;
    editor.error = "최신 기록을 불러왔습니다. 입력한 연락 결과를 확인하고 다시 저장하세요."; editor.conflict = false;
    staffManagementRefreshContactView();
  } catch (error) { staffManagementContactError(error?.message || "최신 기록을 불러오지 못했습니다.", true); }
  finally { editor.reloading = false; writingCaseStep = false; staffManagementContactSync(document.querySelector("[data-staff-management]")); }
}

function staffManagementReadDraft(form) {
  const value = name => String(form.elements.namedItem(name)?.value || "");
  const checked = name => !!form.elements.namedItem(name)?.checked;
  staffManagementState.draft = { applyAssigned: checked("applyAssigned"), assigned: value("assigned"), applyDue: checked("applyDue"), due: value("due"), applyPriority: checked("applyPriority"), priority: value("priority") || "normal", applyNextAction: checked("applyNextAction"), nextAction: value("nextAction") };
  return staffManagementState.draft;
}

function staffManagementSyncBulk(root) {
  const form = root.querySelector("[data-management-bulk-form]"); if (!form) return;
  const state = staffManagementState; const draft = state.draft || staffManagementEmptyDraft();
  for (const [toggle, field] of [["applyAssigned", "assigned"], ["applyDue", "due"], ["applyPriority", "priority"], ["applyNextAction", "nextAction"]]) {
    const checkbox = form.elements.namedItem(toggle), control = form.elements.namedItem(field);
    if (checkbox) checkbox.disabled = state.saving;
    if (control) control.disabled = state.saving || !draft[toggle];
  }
  const checked = [["applyAssigned", "담당자"], ["applyDue", "처리 기한"], ["applyPriority", "우선순위"], ["applyNextAction", "다음 할 일"]].filter(([key]) => draft[key]).map(([, label]) => label);
  const summary = form.querySelector("[data-management-change-summary]");
  if (summary) summary.textContent = checked.length ? checked.join(" · ") + " 변경" : "";
  const submit = form.querySelector('button[type="submit"]'); if (submit) { submit.disabled = state.saving || state.reloading || !state.selected.size; submit.textContent = state.saving ? "저장 중…" : "선택 상담에 저장"; }
  for (const button of form.querySelectorAll("[data-management-cancel-bulk], [data-management-reload]")) button.disabled = state.saving || state.reloading;
  const reload = form.querySelector("[data-management-reload]"); if (reload) reload.hidden = !state.conflict;
  const assignMe = form.querySelector("[data-management-assign-me]"); if (assignMe) assignMe.disabled = state.saving || state.reloading || !staffManagementMe();
  if (state.saving) form.setAttribute("aria-busy", "true"); else form.removeAttribute("aria-busy");
}

function staffManagementSyncSelection(root, notice = "") {
  if (!staffManagementView) return;
  const selected = staffManagementState.selected;
  const visibleIds = staffManagementView.records.map(record => record.id);
  const visible = visibleIds.filter(id => selected.has(id)).length;
  for (const checkbox of root.querySelectorAll("[data-management-select]")) {
    checkbox.checked = selected.has(checkbox.dataset.managementSelect); checkbox.disabled = staffManagementState.saving;
    checkbox.closest("tr")?.classList.toggle("is-selected", checkbox.checked);
  }
  const all = root.querySelector("[data-management-select-visible]");
  if (all) { all.checked = !!visibleIds.length && visible === visibleIds.length; all.indeterminate = visible > 0 && visible < visibleIds.length; all.disabled = staffManagementState.saving || !visibleIds.length; }
  for (const count of root.querySelectorAll("[data-management-bulk-count], [data-management-export-count]")) count.textContent = String(selected.size);
  const bulk = root.querySelector("[data-management-bulk]");
  if (bulk) {
    bulk.hidden = !selected.size && !staffManagementState.saving && !staffManagementState.conflict && !dirtyForms.has(STAFF_MANAGEMENT_BULK_FORM);
    if (bulk.hidden) bulk.open = false;
  }
  const scope = root.querySelector("[data-management-selection-scope]");
  if (scope) scope.textContent = selected.size > visible ? `다른 조건의 상담 ${selected.size - visible}건 포함` : "";
  const clear = root.querySelector("[data-management-clear-selection]"); if (clear) clear.disabled = !selected.size || staffManagementState.saving;
  const exportSelected = root.querySelector('[data-management-export="selected"]'); if (exportSelected) exportSelected.disabled = !selected.size;
  const list = root.querySelector("[data-management-selected-list]");
  if (list) { const byId = new Map(staffManagementView.data.cases.map(record => [record.id, record])); list.innerHTML = selected.size ? [...selected].map(id => `<span>${staffManagementEscape(byId.get(id)?.alias || id)} <small>${staffManagementEscape(id)}${byId.get(id)?.channel === "demo" ? " · 시연" : ""}</small></span>`).join("") : '<p>선택한 상담이 없습니다.</p>'; }
  const message = root.querySelector("[data-management-selection-notice]"); if (message) message.textContent = notice;
  staffManagementSyncBulk(root);
}

function staffManagementError(root, message, { conflict = false, filter = false } = {}) {
  if (!filter) { staffManagementState.error = message; staffManagementState.conflict = conflict; }
  const box = root.querySelector(filter ? "[data-management-filter-error]" : "[data-management-bulk-error]");
  if (box) { box.textContent = message; box.focus({ preventScroll: true }); }
  staffManagementSyncBulk(root);
}

function staffManagementApplyFilters(root, form) {
  const values = Object.fromEntries(new FormData(form));
  for (const key of ["from", "to"]) if (values[key] && !staffManagementValidDate(values[key])) { staffManagementError(root, "접수일을 올바른 날짜로 입력해 주세요.", { filter: true }); form.elements.namedItem(key)?.focus(); return; }
  if (values.from && values.to && values.from > values.to) { staffManagementError(root, "접수 시작일은 종료일보다 늦을 수 없습니다.", { filter: true }); form.elements.namedItem("from")?.focus(); return; }
  const changes = {};
  for (const key of ["filter", "q", "area", "assignee", "locale", "stage", "attention", "priority", "from", "to", "order"]) changes[key] = String(values[key] || "").trim();
  changes.showDemo = values.showDemo === "1" ? "1" : "";
  go(staffManagementRoute(staffManagementView.params, changes));
}

async function staffManagementSave(root, form) {
  const state = staffManagementState;
  if (state.saving || state.reloading) return;
  if (!context.isStaff || !adminState.active || context.path !== "/staff") { staffManagementError(root, "담당자 로그인과 상담 관리 화면을 확인해 주세요."); return; }
  if (pendingWorkspace || writingWorkspace || writingCaseStep) { staffManagementError(root, "앞서 변경한 내용의 저장이 끝난 뒤 다시 시도해 주세요."); return; }
  if ([...dirtyForms].some(id => id !== STAFF_MANAGEMENT_BULK_FORM)) { staffManagementError(root, "다른 입력란에서 변경한 내용을 먼저 저장해 주세요."); return; }
  const ids = [...state.selected].sort();
  if (!ids.length || ids.length > STAFF_MANAGEMENT_MAX_SELECTED) { staffManagementError(root, "변경할 상담을 1건에서 50건까지 선택해 주세요."); return; }
  if (ids.some(id => !adminDatabase.cases.some(record => record.id === id))) { staffManagementError(root, "선택한 상담을 찾을 수 없습니다. 최신 목록을 확인해 주세요.", { conflict: true }); return; }
  const draft = staffManagementReadDraft(form); const changes = {};
  if (draft.applyAssigned) changes.assigned = draft.assigned.trim();
  if (draft.applyDue) changes.due = draft.due;
  if (draft.applyPriority) changes.priority = draft.priority;
  if (draft.applyNextAction) changes.nextAction = draft.nextAction.trim();
  if (!Object.keys(changes).length) { staffManagementError(root, "변경할 항목을 하나 이상 체크해 주세요."); return; }
  if (Object.hasOwn(changes, "assigned") && Array.from(changes.assigned).length > 80) { staffManagementError(root, "담당자 이름은 80자 이내로 입력해 주세요."); return; }
  if (Object.hasOwn(changes, "nextAction") && Array.from(changes.nextAction).length > 240) { staffManagementError(root, "다음 할 일은 240자 이내로 입력해 주세요."); return; }
  if (changes.due && !staffManagementValidDate(changes.due)) { staffManagementError(root, "처리 기한을 실제 달력 날짜로 입력해 주세요."); return; }
  if (Object.hasOwn(changes, "priority") && !Object.hasOwn(STAFF_MANAGEMENT_PRIORITIES, changes.priority)) { staffManagementError(root, "우선순위를 높음·보통·낮음 중에서 선택해 주세요."); return; }
  const signature = JSON.stringify({ caseIds: ids, changes });
  if (!state.requestId || state.requestSignature !== signature) { try { state.requestId = crypto.randomUUID(); } catch { staffManagementError(root, "요청번호를 생성하지 못했습니다. 페이지를 다시 열어 주세요."); return; } state.requestSignature = signature; }
  const revision = workspaceRevision; const path = context.path;
  const scroll = document.getElementById("workspace-panel")?.scrollTop || 0;
  state.saving = true; state.error = ""; state.success = ""; writingCaseStep = true;
  dirtyForms.add(STAFF_MANAGEMENT_BULK_FORM);
  root.querySelector("[data-management-bulk-error]").textContent = "";
  staffManagementSyncSelection(root);
  try {
    const result = await sendSite("/api/workspace", "POST", { action: "manage-cases", caseIds: ids, changes, requestId: state.requestId, revision });
    if (!Array.isArray(result.records) || !Number.isSafeInteger(result.revision) || result.records.some(record => !ids.includes(record.id))) throw new Error("저장 결과를 확인하지 못했습니다. 최신 목록을 불러온 뒤 확인해 주세요.");
    if (!adminState.active) return;
    const needsFullSnapshot = result.replayed === true || workspaceRevision !== revision
      || (result.revision !== revision && result.revision !== revision + 1);
    if (needsFullSnapshot) {
      // A replay reports the current global revision but only selected records.
      // Never attach that revision to an otherwise older workspace snapshot.
      try { await loadWorkspace(); }
      catch (error) {
        const recovery = new Error("저장 결과를 받았지만 최신 전체 기록을 불러오지 못했습니다. 선택과 입력은 유지됩니다. 같은 내용으로 다시 저장해 결과를 확인해 주세요.");
        recovery.status = error?.status; throw recovery;
      }
      if (context.isStaff) database = adminDatabase;
    } else {
      const updated = new Map(result.records.map(record => [record.id, record]));
      adminDatabase = { ...adminDatabase, cases: adminDatabase.cases.map(record => updated.get(record.id) || record) };
      workspaceRevision = result.revision;
      if (context.isStaff) database = adminDatabase;
    }
    const changed = Array.isArray(result.changedIds) ? result.changedIds.length : 0;
    const unchanged = Array.isArray(result.unchangedIds) ? result.unchangedIds.length : 0;
    state.selected.clear(); state.draft = staffManagementEmptyDraft(); state.requestId = ""; state.requestSignature = "";
    state.error = ""; state.conflict = false; state.success = `${ids.length}건 확인 · ${changed}건 변경${unchanged ? ` · ${unchanged}건 기존 값 유지` : ""}`;
    dirtyForms.delete(STAFF_MANAGEMENT_BULK_FORM); state.saving = false;
    if (context.path === path) {
      render(false); const panel = document.getElementById("workspace-panel"); if (panel) panel.scrollTop = scroll;
      document.querySelector("[data-management-save-result]")?.focus({ preventScroll: true });
      if (typeof announce === "function") announce(state.success);
    }
  } catch (error) {
    state.error = error?.message || "저장하지 못했습니다. 선택한 상담과 입력은 유지됩니다."; state.conflict = error.status === 409;
    if (state.conflict) { workspaceConflict = true; if (typeof showWorkspaceMessage === "function") showWorkspaceMessage(state.error); }
    if (context.path === path) {
      const currentRoot = document.querySelector("[data-staff-management]"); if (currentRoot) staffManagementError(currentRoot, state.error, { conflict: state.conflict });
    }
  } finally {
    state.saving = false; writingCaseStep = false;
    const currentRoot = document.querySelector("[data-staff-management]"); if (currentRoot) staffManagementSyncSelection(currentRoot);
  }
}

async function staffManagementReload(root) {
  if (staffManagementState.saving || staffManagementState.reloading || writingCaseStep || writingWorkspace || pendingWorkspace) return;
  if ([...dirtyForms].some(id => id !== STAFF_MANAGEMENT_BULK_FORM)) { staffManagementError(root, "다른 입력란의 변경을 먼저 저장해 주세요."); return; }
  staffManagementState.reloading = true; staffManagementSyncBulk(root);
  try {
    await loadWorkspace(); staffManagementState.conflict = false;
    staffManagementState.error = "최신 기록을 불러왔습니다. 선택한 상담과 변경 항목을 확인한 뒤 다시 저장해 주세요.";
    if (context.isStaff && context.path === "/staff") { render(false); document.querySelector("[data-management-bulk-error]")?.focus({ preventScroll: true }); }
  } catch (error) { staffManagementError(root, error?.message || "최신 목록을 불러오지 못했습니다.", { conflict: true }); }
  finally { staffManagementState.reloading = false; const current = document.querySelector("[data-staff-management]"); if (current) staffManagementSyncBulk(current); }
}

async function staffManagementExport(root, button) {
  if (!context.isStaff || !adminState.active || !staffManagementView || context.path !== "/staff") return;
  const kind = button.dataset.managementExport;
  let records = kind === "all" ? staffManagementView.allRecords : kind === "selected" ? staffManagementView.data.cases.filter(record => staffManagementState.selected.has(record.id)) : staffManagementView.records;
  if (!records.length) { staffManagementSyncSelection(root, "내려받을 상담이 없습니다."); return; }
  if (typeof downloadManagementWorkbook !== "function") { staffManagementSyncSelection(root, "엑셀 다운로드 기능을 불러오지 못했습니다. 페이지를 다시 열어 주세요."); return; }
  const previous = button.innerHTML; button.disabled = true;
  const exportParams = kind === "current" ? new URLSearchParams(staffManagementView.params) : new URLSearchParams();
  const includeDemo = kind === "selected" ? records.some(record => record.channel === "demo") : staffManagementView.params.get("showDemo") === "1";
  if (includeDemo) exportParams.set("showDemo", "1");
  try { await downloadManagementWorkbook(records, staffManagementView.data, button, { scope: kind, params: exportParams, includeDemo, today: staffManagementView.today }); }
  catch (error) { staffManagementSyncSelection(root, error?.message || "엑셀 파일을 만들지 못했습니다."); }
  finally { if (button.isConnected) { button.innerHTML = previous; button.disabled = kind === "selected" ? !staffManagementState.selected.size : !records.length; } }
}

function initStaffManagementExperience() {
  if (typeof context === "undefined" || !context.isStaff || !staffManagementView) return;
  const root = document.querySelector("[data-staff-management]"); if (!root) return;
  const bulk = root.querySelector("[data-management-bulk-form]");
  if (bulk && typeof trackedForms !== "undefined") trackedForms.add(STAFF_MANAGEMENT_BULK_FORM);
  staffManagementSyncSelection(root); staffManagementContactSync(root);
  if (!staffManagementDayWatch) {
    staffManagementDayWatch = true;
    const refreshDay = () => {
      if (document.visibilityState !== "hidden" && context.isStaff && context.path === "/staff" && staffManagementView && staffManagementView.today !== managementToday()) staffManagementRefreshContactView();
    };
    window.addEventListener("focus", refreshDay); document.addEventListener("visibilitychange", refreshDay);
  }
  if (staffManagementBoundRoots.has(root)) return; staffManagementBoundRoots.add(root);
  root.addEventListener("submit", event => {
    const form = event.target;
    if (!(form instanceof HTMLFormElement) || (!form.matches("[data-management-bulk-form]") && !form.matches("[data-management-filter]") && !form.matches("[data-management-contact-form]"))) return;
    event.preventDefault(); event.stopPropagation();
    if (form.matches("[data-management-contact-form]")) void staffManagementContactSave(root, form);
    else if (form.matches("[data-management-filter]")) staffManagementApplyFilters(root, form); else void staffManagementSave(root, form);
  });
  const updateDraft = event => {
    const field = event.target;
    if (field.form?.matches("[data-management-contact-form]")) { event.stopPropagation(); staffManagementContactRead(field.form); return; }
    if (field.form?.matches("[data-management-bulk-form]") && !staffManagementState.saving) {
      staffManagementReadDraft(field.form); dirtyForms.add(STAFF_MANAGEMENT_BULK_FORM);
      staffManagementState.error = ""; staffManagementState.success = "";
      const error = root.querySelector("[data-management-bulk-error]"); if (error) error.textContent = "";
      const result = root.querySelector("[data-management-save-result]"); if (result) result.textContent = "";
      staffManagementSyncBulk(root);
    }
  };
  root.addEventListener("input", updateDraft);
  root.addEventListener("change", event => {
    const field = event.target;
    if (field.matches("[data-management-select], [data-management-select-visible]")) {
      if (staffManagementState.saving) { staffManagementSyncSelection(root); return; }
      const selected = staffManagementState.selected; let notice = "";
      if (field.matches("[data-management-select-visible]")) {
        if (!field.checked) for (const record of staffManagementView.records) selected.delete(record.id);
        else for (const record of staffManagementView.records) {
          if (selected.has(record.id)) continue;
          if (selected.size >= STAFF_MANAGEMENT_MAX_SELECTED) { notice = "최대 50건까지 선택할 수 있습니다. 현재 목록의 앞선 상담부터 선택했습니다."; break; }
          selected.add(record.id);
        }
      } else if (!field.checked) selected.delete(field.dataset.managementSelect);
      else if (selected.size >= STAFF_MANAGEMENT_MAX_SELECTED) notice = "최대 50건까지 선택할 수 있습니다. 기존 선택을 해제한 뒤 골라 주세요.";
      else selected.add(field.dataset.managementSelect);
      staffManagementSyncSelection(root, notice); return;
    }
    updateDraft(event);
  });
  root.addEventListener("click", event => {
    const target = event.target.closest?.("button"); if (!target || !root.contains(target)) return;
    if (target.matches("[data-management-contact-open]")) staffManagementContactOpen(root, target.dataset.managementContactOpen);
    else if (target.matches("[data-management-contact-cancel]")) {
      const editor = staffManagementContact.editor; if (editor?.saving || editor?.reloading) return;
      staffManagementContact.editor = null; staffManagementContact.error = ""; dirtyForms.delete(STAFF_MANAGEMENT_CONTACT_FORM);
      const box = root.querySelector("[data-management-contact-queue-error]"); if (box) box.textContent = "";
      staffManagementContactPaint(root);
      [...root.querySelectorAll("[data-management-contact-open]")].find(button => button.dataset.managementContactOpen === editor?.taskId)?.focus({ preventScroll: true });
    } else if (target.matches("[data-management-contact-date]")) {
      const editor = staffManagementContact.editor; if (!editor || editor.saving || editor.reloading) return;
      const form = target.closest("form"); const days = target.dataset.managementContactDate;
      form.elements.namedItem("nextCheckDate").value = days === "clear" ? "" : new Date(Date.parse(managementToday() + "T12:00:00Z") + Number(days) * 86400000).toISOString().slice(0, 10);
      staffManagementContactRead(form);
    } else if (target.matches("[data-management-contact-reload]")) void staffManagementContactReload(root);
    else if (target.matches("[data-management-assign-me]")) {
      if (staffManagementState.saving || staffManagementState.reloading || !staffManagementMe()) return;
      const form = root.querySelector("[data-management-bulk-form]");
      form.elements.namedItem("applyAssigned").checked = true; form.elements.namedItem("assigned").value = staffManagementMe();
      staffManagementReadDraft(form); dirtyForms.add(STAFF_MANAGEMENT_BULK_FORM); staffManagementState.error = ""; staffManagementState.success = "";
      form.querySelector("[data-management-bulk-error]").textContent = ""; root.querySelector("[data-management-save-result]").textContent = "";
      staffManagementSyncBulk(root); form.elements.namedItem("assigned").focus();
    } else if (target.matches("[data-management-clear-selection]")) { if (staffManagementState.saving) return; staffManagementState.selected.clear(); staffManagementSyncSelection(root, "선택을 해제했습니다."); }
    else if (target.matches("[data-management-cancel-bulk]")) {
      if (staffManagementState.saving) return;
      staffManagementState.draft = staffManagementEmptyDraft(); staffManagementState.requestId = ""; staffManagementState.requestSignature = ""; staffManagementState.error = ""; staffManagementState.conflict = false;
      dirtyForms.delete(STAFF_MANAGEMENT_BULK_FORM);
      const form = root.querySelector("[data-management-bulk-form]");
      for (const [name, value] of Object.entries(staffManagementState.draft)) { const control = form.elements.namedItem(name); if (!control) continue; if (control.type === "checkbox") control.checked = value; else control.value = value; }
      form.querySelector("[data-management-bulk-error]").textContent = ""; staffManagementSyncSelection(root);
    } else if (target.matches("[data-management-reload]")) void staffManagementReload(root);
    else if (target.matches("[data-management-refresh]")) { if (!staffManagementState.saving) void reloadWorkspace(false); }
    else if (target.matches("[data-management-export]")) void staffManagementExport(root, target);
    else if (target.matches("[data-management-queue]")) {
      staffManagementState.queueFilter = target.dataset.managementQueue; staffManagementState.queueLimit = 8;
      for (const button of root.querySelectorAll("[data-management-queue]")) button.setAttribute("aria-pressed", String(button === target));
      staffManagementContactPaint(root);
    } else if (target.matches("[data-management-more-tasks]")) { staffManagementState.queueLimit += 12; staffManagementContactPaint(root); }
    else return;
    event.preventDefault(); event.stopPropagation();
  });
}
