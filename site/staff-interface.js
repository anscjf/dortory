STAFF_FILTERS.complete = { title: "입주 확인", show: (record) => record.stage === "complete" };

function staffToday() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

function staffDaysUntil(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value ?? "")) return Infinity;
  return Math.round((Date.parse(`${value}T00:00:00+09:00`) - Date.parse(`${staffToday()}T00:00:00+09:00`)) / 86400000);
}

function staffAttention(record) {
  if ((record.referrals || []).some((entry) => !["resolved", "unavailable"].includes(entry.status)
    && entry.nextContactDate && staffDaysUntil(entry.nextContactDate) < 0)) return { label: "기관 재연락 지연", style: "overdue", rank: 0 };
  if (record.stage !== "complete" && staffDaysUntil(record.due) < 0) return { label: "처리 기한 지남", style: "overdue", rank: 0 };
  if (openAftercareCount(record)) return { label: `입주 후 요청 ${openAftercareCount(record)}건`, style: "attention", rank: 1 };
  if (canEditCaseDocuments(record) && record.docs?.requested?.length) return { label: "서류 보완 필요", style: "attention", rank: 2 };
  if (record.stage !== "complete" && staffDaysUntil(record.moveIn) >= 0 && staffDaysUntil(record.moveIn) <= 7) return { label: "7일 내 입주 희망", style: "soon", rank: 3 };
  if (record.stage === "received") return { label: "접수 내용 확인", style: "new", rank: 4 };
  return { label: "", style: "", rank: record.stage === "complete" ? 9 : 5 };
}

function staffInboxRoute(params, changes = {}) {
  const query = new URLSearchParams(params);
  for (const [key, value] of Object.entries(changes)) {
    if (!value || value === "all") query.delete(key);
    else query.set(key, value);
  }
  return "/staff" + (query.size ? `?${query}` : "");
}

function selectStaffInboxRows(data, filter = "all", area = "", params = new URLSearchParams()) {
  const query = (params.get("q") || "").trim().toLocaleLowerCase();
  const attention = params.get("attention") || "all";
  const rows = staffCaseRows(data, filter, area).filter((record) => {
    const search = [record.id, record.alias, record.assigned, record.contactEmail,
      WORK_AREAS[record.area]?.ko, WORK_AREAS[record.area]?.vi,
      DORTORY_LOCALES[record.locale]?.native, DORTORY_LOCALES[record.locale]?.ko].join(" ").toLocaleLowerCase();
    if (query && !search.includes(query)) return false;
    if (attention === "overdue") return record.stage !== "complete" && staffDaysUntil(record.due) < 0;
    if (attention === "week") return record.stage !== "complete" && staffDaysUntil(record.moveIn) >= 0 && staffDaysUntil(record.moveIn) <= 7;
    if (attention === "aftercare") return openAftercareCount(record) > 0;
    return true;
  });
  const created = (record) => record.history?.find((event) => event.kind === "created")?.at || "";
  const order = params.get("order") || "priority";
  return rows.sort((a, b) => {
    if (order === "recent") return created(b).localeCompare(created(a)) || a.id.localeCompare(b.id);
    if (order === "moveIn") return (a.moveIn || "9999").localeCompare(b.moveIn || "9999") || a.id.localeCompare(b.id);
    return staffAttention(a).rank - staffAttention(b).rank
      || (a.due || a.moveIn || "9999").localeCompare(b.due || b.moveIn || "9999")
      || created(b).localeCompare(created(a)) || a.id.localeCompare(b.id);
  });
}

function staffInboxRow(record) {
  const attention = staffAttention(record);
  const destination = openAftercareCount(record) && caseCanUseAftercare(record) ? "aftercare" : currentCaseStep(record);
  return `<a class="desk-case-row" href="#/staff/cases/${escapeHtml(record.id)}/${destination}">
    <div class="desk-person"><span class="desk-avatar" aria-hidden="true">${escapeHtml((record.alias || "상담").slice(0, 1))}</span>
      <div><strong>${escapeHtml(record.alias || record.id)}</strong><span>${escapeHtml(record.id)} <span class="desk-language" title="${escapeHtml(DORTORY_LOCALES[record.locale]?.native || record.locale || "")}">${escapeHtml((record.locale || "ko").toUpperCase())}</span></span></div>
    </div>
    <div class="desk-cell"><strong>${displayDate(record.moveIn)}</strong><span>${localize(WORK_AREAS[record.area])}</span></div>
    <div class="desk-cell desk-next"><strong>${escapeHtml(nextStep(record))}</strong>${attention.label ? `<span class="desk-attention desk-attention-${attention.style}">${attention.label}</span>` : ""}${referralInboxSummary(record)}</div>
    <div class="desk-row-stage">${statusTag(stageLabel(record), stageStyle(record))}<span>${escapeHtml(record.assigned || "담당 미지정")}</span></div>
    <span class="desk-row-arrow" aria-hidden="true">↗</span>
  </a>`;
}

function staffUpcomingTasks(records) {
  const tasks = records.flatMap((record) => {
    const base = `/staff/cases/${encodeURIComponent(record.id)}`;
    const result = [];
    for (const referral of record.referrals || []) {
      const days = staffDaysUntil(referral.nextContactDate);
      if (!["resolved", "unavailable"].includes(referral.status) && referral.nextContactDate && days <= 7) {
        result.push({ record, date: referral.nextContactDate, kind: days < 0 ? "기관 재연락 지연" : "기관 재연락",
          text: referral.organization || "연계 기관 확인", route: `${base}/${currentCaseStep(record)}?referral=${encodeURIComponent(referral.id)}`, overdue: days < 0 });
      }
    }
    const dueDays = staffDaysUntil(record.due);
    if (record.stage !== "complete" && dueDays <= 7) result.push({ record, date: record.due, kind: dueDays < 0 ? "기한 경과" : dueDays === 0 ? "오늘 마감" : "처리 기한", text: nextStep(record), route: `${base}/${currentCaseStep(record)}`, overdue: dueDays < 0 });
    const visitDays = staffDaysUntil(record.visitDate);
    if (record.stage === "visit" && visitDays >= 0 && visitDays <= 7) result.push({ record, date: record.visitDate, kind: "현장 방문", text: localize(VISIT_SLOTS[record.visitTime]) || "일정 확인", route: `${base}/visit`, overdue: false });
    const moveDays = staffDaysUntil(record.moveIn);
    if (record.stage !== "complete" && moveDays >= 0 && moveDays <= 7) result.push({ record, date: record.moveIn, kind: "입주 희망", text: "주택·서류 진행 확인", route: `${base}/${currentCaseStep(record)}`, overdue: false });
    return result;
  }).sort((a, b) => a.date.localeCompare(b.date) || a.record.id.localeCompare(b.record.id)).slice(0, 5);
  return `<section class="desk-upcoming" aria-labelledby="desk-upcoming-title">
    <div class="desk-section-heading"><h2 id="desk-upcoming-title">다가오는 일정</h2></div>
    ${tasks.length ? `<ul>${tasks.map((task) => `<li><a href="#${escapeHtml(task.route)}"><time datetime="${escapeHtml(task.date)}" class="${task.overdue ? "is-overdue" : ""}">${displayDate(task.date)}</time><div><span>${escapeHtml(task.kind)}</span><strong>${escapeHtml(task.record.alias || task.record.id)}</strong><p>${escapeHtml(task.text)}</p></div><span aria-hidden="true">↗</span></a></li>`).join("")}</ul>`
      : '<div class="desk-calendar-empty"><span aria-hidden="true">▦</span><strong>예정된 일정이 없습니다</strong></div>'}
  </section>`;
}

function renderStaffInbox(data, filter = "all", area = "", intakeOpen = false, params = new URLSearchParams()) {
  const scope = staffCaseRows(data, "all", area);
  const records = selectStaffInboxRows(data, filter, area, params);
  const demo = data.cases.find((record) => record.channel === "demo");
  const query = params.get("q") || "";
  const stats = [
    ["진행 중인 상담", scope.filter((record) => record.stage !== "complete").length, { filter: "all", attention: "all" }],
    ["신규 접수", scope.filter(STAFF_FILTERS.received.show).length, { filter: "received", attention: "all" }],
    ["서류 보완", scope.filter(STAFF_FILTERS.documents.show).length, { filter: "documents", attention: "all" }],
    ["7일 내 입주 희망", scope.filter((record) => record.stage !== "complete" && staffDaysUntil(record.moveIn) >= 0 && staffDaysUntil(record.moveIn) <= 7).length, { filter: "all", attention: "week" }],
  ];
  return `<div class="desk-inbox wrap page">
    <div class="desk-page-heading"><div><h1>상담 업무함</h1><p>${area ? localize(WORK_AREAS[area]) : "서천군 전체"} · 상담 ${scope.length}건</p></div>
      <div class="actions"><button class="button button-soft desk-refresh" data-action="workspace-latest" type="button"><span aria-hidden="true">↻</span> 새로고침</button><a class="button" href="#${escapeHtml(staffInboxRoute(params, { intake: "open" }))}"><span aria-hidden="true">＋</span> 현장 상담 등록</a></div>
    </div>
    <section class="desk-stats" aria-label="상담 현황">${stats.map(([title, count, changes], index) => `<a class="desk-stat${index === 0 ? " desk-stat-primary" : ""}" href="#${escapeHtml(staffInboxRoute(params, { ...changes, q: "" }))}"><span>${title}</span><strong>${count}<small>건</small></strong></a>`).join("")}</section>
    <div class="desk-work-grid"><section class="desk-inbox-main" aria-labelledby="desk-cases-heading">
      <nav class="desk-filter-tabs" aria-label="상담 상태">${Object.entries(STAFF_FILTERS).map(([key, rule]) => `<a href="#${escapeHtml(staffInboxRoute(params, { filter: key, attention: "all" }))}"${filter === key ? ' aria-current="page"' : ""}>${rule.title}<span>${staffCaseRows(data, key, area).length}</span></a>`).join("")}</nav>
      <form id="staff-search-form" class="desk-search-form" role="search">
        <input type="hidden" name="filter" value="${escapeHtml(filter)}"><input type="hidden" name="attention" value="${escapeHtml(params.get("attention") || "all")}">
        <label class="desk-search-input"><span aria-hidden="true">⌕</span><span class="sr-only">상담번호, 이름, 이메일, 담당자 검색</span><input type="search" name="q" value="${escapeHtml(query)}" placeholder="상담번호, 이름, 담당자 검색" maxlength="160"></label>
        <label class="sr-only" for="staff-search-area">근무 권역</label><select id="staff-search-area" name="area"><option value="">전체 권역</option>${Object.entries(WORK_AREAS).map(([key, value]) => `<option value="${key}"${area === key ? " selected" : ""}>${value.ko}</option>`).join("")}</select>
        <label class="sr-only" for="staff-search-order">정렬</label><select id="staff-search-order" name="order">${[["priority", "확인 필요순"], ["moveIn", "입주일순"], ["recent", "최근 접수순"]].map(([key, title]) => `<option value="${key}"${(params.get("order") || "priority") === key ? " selected" : ""}>${title}</option>`).join("")}</select>
        <button class="button button-soft" type="submit">검색</button>
      </form>
      <div class="desk-list-heading"><h2 id="desk-cases-heading">상담 목록 <span>${records.length}</span></h2><div class="actions">${query || params.has("attention") ? `<a class="desk-clear" href="#${escapeHtml(staffInboxRoute(params, { q: "", attention: "all" }))}">검색 초기화</a>` : ""}<button type="button" class="desk-export" data-action="export-staff-workbook"${records.length ? "" : " disabled"}><span aria-hidden="true">↓</span> 엑셀 다운로드</button></div></div>
      <details class="desk-intake field-intake-disclosure"${intakeOpen ? " open" : ""}><summary>현장 상담 등록</summary><div class="field-intake-body">${applicationForm(true, area)}</div></details>
      ${records.length ? `<div class="desk-column-labels" aria-hidden="true"><span>이용자</span><span>희망 입주 · 근무지</span><span>다음 할 일</span><span>진행 상태 · 담당자</span><span></span></div><div class="desk-case-rows">${records.map(staffInboxRow).join("")}</div>`
        : `<div class="desk-empty"><span class="desk-empty-icon" aria-hidden="true">⌕</span><h3>${scope.length ? "조건에 맞는 상담이 없습니다" : "아직 접수된 상담이 없습니다"}</h3><a class="button button-soft" href="#${escapeHtml(scope.length ? "/staff" : staffInboxRoute(params, { intake: "open" }))}">${scope.length ? "전체 상담 보기" : "현장 상담 등록"}</a></div>`}
      <div class="desk-demo-actions"><button class="text-button" type="button" data-action="start-matching-demo">매칭 시연 시작 <span aria-hidden="true">↗</span></button>${demo ? `<a href="#/staff/cases/${escapeHtml(demo.id)}/${currentCaseStep(demo)}">최근 시연 열기</a>` : ""}</div>
    </section><aside class="desk-context">${staffUpcomingTasks(scope)}<details class="desk-evidence"><summary><span>공식 자료 검색</span><span aria-hidden="true">＋</span></summary>${ragSearchPanel()}</details></aside></div>
  </div>`;
}

function renderStaffCaseWorkspace(record, data, step, back = "/staff", historyOpen = false) {
  return `<div class="desk-case-workspace">${staffCase(record, data, step, back, historyOpen)}${renderCaseManagement(record)}${renderCaseIntakeAnalysis(record)}${renderCaseReferrals(record)}</div>`;
}
