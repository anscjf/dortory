// Analysis is an explicit staff action. Credentials and provider calls stay on the server.
const caseAnalysisDrafts = new Map();
const caseAnalysisBound = new WeakSet();
const caseAnalysisRequests = new Map();
const caseAnalysisApplyStates = new Map();
const CASE_ANALYSIS_FIELDS = {
  budgetMonthly: ["월 총예산", "원", "budget"], depositBudget: ["보증금 예산", "원", "depositBudget"],
  people: ["거주 인원", "명", "people"], maxCommuteMinutes: ["최대 편도 통근", "분", "maxCommuteMinutes"],
  workFrom: ["근무 시작", "", "workFrom"], workTo: ["근무 종료", "", "workTo"],
  moveIn: ["입주 희망일", "", "moveIn"], moveOut: ["거주 종료일", "", "moveOut"],
};
const CASE_ANALYSIS_NEEDS = { housing: "주거", commute: "통근", documents: "서류", work: "근로", language: "언어", family: "가족" };

function caseAnalysisEscape(value) { return escapeHtml(String(value ?? "")); }
function caseAnalysisFormId(id) { return "case-analysis-" + String(id).replace(/[^a-zA-Z0-9_-]/g, "_"); }
function caseAnalysisSource(record) { return String(record.intakeAnalysis?.sourceText || record.notes || "").slice(0, 6000); }
function caseAnalysisDate(value) {
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", dateStyle: "medium", timeStyle: "short" }).format(date) : "기록일 확인 필요";
}
function caseAnalysisValue(value, unit = "") {
  if (value === null || value === undefined || value === "") return "미확인";
  return `${typeof value === "number" ? value.toLocaleString("ko-KR") : String(value)}${unit ? ` ${unit}` : ""}`;
}
function caseAnalysisApplyFormId(id) { return caseAnalysisFormId(id) + "-apply"; }
function caseAnalysisApplyLocked(record) { return ["docs", "submitted", "complete"].includes(record.stage); }
function caseAnalysisCurrentValue(value, unit = "") { return value === null || value === undefined || value === "" ? "미등록" : caseAnalysisValue(value, unit); }
function caseAnalysisApplicableValue(field, value) {
  if (["budgetMonthly", "depositBudget", "people", "maxCommuteMinutes"].includes(field)) {
    if (!Number.isSafeInteger(value)) return false;
    if (field === "budgetMonthly") return value >= 1 && value <= 10000000;
    if (field === "people") return value >= 1 && value <= 12;
    if (field === "maxCommuteMinutes") return value >= 0 && value <= 1440;
    return value >= 0;
  }
  if (typeof value !== "string") return false;
  if (field === "workFrom" || field === "workTo") return /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
  const date = new Date(value + "T12:00:00Z");
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
function caseAnalysisCompareRows(record) {
  const analysis = record.intakeAnalysis;
  return Object.entries(CASE_ANALYSIS_FIELDS).map(([field, [label, unit, currentKey]]) => {
    const fact = analysis?.result?.facts?.[field] || {};
    const present = fact.value !== null && fact.value !== undefined && fact.value !== "";
    const evidence = typeof fact.evidence === "string" ? fact.evidence : "";
    const verified = present && evidence.trim() !== "" && typeof analysis?.sourceText === "string" && analysis.sourceText.includes(evidence) && fact.verified !== false;
    const same = present && record[currentKey] !== null && record[currentKey] !== undefined && record[currentKey] !== "" && String(record[currentKey]) === String(fact.value);
    const applied = (record.intakeApplications || []).some(entry => entry.analysisId === analysis?.id && (entry.fields || []).includes(field));
    const applicable = present && caseAnalysisApplicableValue(field, fact.value);
    return { field, label, unit, current: record[currentKey], value: fact.value, evidence, present, verified, applicable, same, applied, eligible: verified && applicable && !same && !caseAnalysisApplyLocked(record) };
  });
}
function caseAnalysisApplyState(record) {
  const analysisId = record.intakeAnalysis?.id || ""; let state = caseAnalysisApplyStates.get(record.id);
  if (!state || state.analysisId !== analysisId) {
    const changed = !!state?.selected.size;
    state = { analysisId, selected: new Set(), busy: false, reloading: false, requestId: "", signature: "", error: "", conflict: false, message: changed ? "분석이 바뀌어 이전 선택을 해제했습니다. 새 인용문을 확인하세요." : "", placementNeedsReview: false, refreshNeeded: false };
    caseAnalysisApplyStates.set(record.id, state); dirtyForms.delete(caseAnalysisApplyFormId(record.id));
  }
  if (!state.busy && !state.reloading && state.selected.size && !dirtyForms.has(caseAnalysisApplyFormId(record.id))) state.selected.clear();
  const eligible = new Set(caseAnalysisCompareRows(record).filter(row => row.eligible).map(row => row.field));
  if (!state.busy) for (const field of state.selected) if (!eligible.has(field)) state.selected.delete(field);
  if (state.selected.size) dirtyForms.add(caseAnalysisApplyFormId(record.id)); else dirtyForms.delete(caseAnalysisApplyFormId(record.id));
  return state;
}
function caseAnalysisApplicationHistory(record) {
  const entries = Array.isArray(record.intakeApplications) ? record.intakeApplications : [];
  if (!entries.length) return "";
  return `<details class="analysis-application-history"><summary>상담 조건 반영 이력 ${entries.length}건</summary><ol>${[...entries].reverse().map(entry => `<li><p>${caseAnalysisEscape(caseAnalysisDate(entry.at))} · ${caseAnalysisEscape(entry.actor || "담당자")}${entry.analysisId === record.intakeAnalysis?.id ? " · 현재 분석" : " · 이전 분석"}</p><ul>${(entry.changes || []).map(change => {
    const [label, unit] = CASE_ANALYSIS_FIELDS[change.field] || [change.field, ""];
    return `<li><strong>${caseAnalysisEscape(label)}</strong><span>${caseAnalysisEscape(caseAnalysisCurrentValue(change.previous, unit))} → ${caseAnalysisEscape(caseAnalysisValue(change.value, unit))}</span>${change.evidence ? `<blockquote>${caseAnalysisEscape(change.evidence)}</blockquote>` : ""}</li>`;
  }).join("")}</ul></li>`).join("")}</ol></details>`;
}
function caseAnalysisFacts(record, analysis) {
  const state = caseAnalysisApplyState(record); const locked = caseAnalysisApplyLocked(record);
  const busy = state.busy || state.reloading || caseAnalysisRequests.has(record.id);
  const formId = caseAnalysisApplyFormId(record.id);
  return `<section class="analysis-compare" id="${formId}-compare" aria-labelledby="${formId}-heading"><div class="analysis-compare-heading"><h3 id="${formId}-heading" tabindex="-1">현재 상담 조건과 비교</h3><p>선택한 값만 상담 조건에 반영합니다. 전체 분석의 검토 완료와는 별개입니다.</p></div>
    <form id="${formId}" data-analysis-apply-form data-analysis-id="${caseAnalysisEscape(analysis.id)}"${busy ? ' aria-busy="true"' : ""}><div class="analysis-compare-table"><table><thead><tr><th scope="col">선택</th><th scope="col">항목</th><th scope="col">현재 상담 조건</th><th scope="col">AI 추출값</th><th scope="col">원문 정확한 인용</th></tr></thead><tbody>${caseAnalysisCompareRows(record).map(row => {
    const status = !row.present ? "추출값 없음" : !row.verified ? "인용문 확인 필요" : !row.applicable ? "상담 입력 범위 확인 필요" : row.same ? row.applied ? "반영됨" : "현재값과 같음" : locked ? "계약 이후 적용 제한" : "선택 가능";
    return `<tr class="${row.eligible ? "is-changeable" : "is-readonly"}${row.same && row.applied ? " is-applied" : ""}"><td class="analysis-compare-select"><input type="checkbox" name="fields" value="${row.field}" data-analysis-apply-field="${row.field}" aria-label="${caseAnalysisEscape(row.label + ' AI 추출값 반영 선택')}"${state.selected.has(row.field) ? " checked" : ""}${!row.eligible || busy ? " disabled" : ""}></td><th scope="row">${caseAnalysisEscape(row.label)}<small>${status}</small></th><td data-label="현재 상담 조건">${caseAnalysisEscape(caseAnalysisCurrentValue(row.current, row.unit))}</td><td class="analysis-compare-ai" data-label="AI 추출값">${caseAnalysisEscape(caseAnalysisValue(row.value, row.unit))}</td><td class="analysis-compare-evidence" data-label="원문 정확한 인용">${row.evidence ? `<blockquote>${caseAnalysisEscape(row.evidence)}</blockquote>` : '<span class="analysis-compare-empty">인용문 없음</span>'}</td></tr>`;
  }).join("")}</tbody></table></div>
    ${locked ? '<p class="analysis-apply-locked">계약서 작성·제출·입주 확인 이후에는 상담 조건을 여기서 바꿀 수 없습니다.</p>' : `<div class="analysis-apply-actions"><span data-analysis-apply-count>${state.selected.size}개 선택 · 저장 전</span><button type="button" class="button button-soft" data-analysis-apply-clear${busy || !state.selected.size ? " disabled" : ""}>선택 해제</button><button type="submit" class="button"${busy || !state.selected.size ? " disabled" : ""}>${state.busy ? "반영 중…" : `선택한 ${state.selected.size}개 조건 반영`}</button></div>`}
    <p class="analysis-apply-error" data-analysis-apply-error role="alert" tabindex="-1">${caseAnalysisEscape(state.error)}</p><button type="button" class="analysis-reload" data-analysis-apply-reload${state.conflict ? "" : " hidden"}${busy ? " disabled" : ""}>최신 상담 불러오기 · 같은 분석의 선택 유지</button>
    <p class="analysis-apply-message" data-analysis-apply-message role="status" tabindex="-1">${caseAnalysisEscape(state.message)}</p>${state.refreshNeeded ? '<button type="button" class="analysis-reload" data-analysis-refresh-conditions>상담 조건·추천 화면 갱신</button>' : ""}${state.placementNeedsReview ? `<p class="analysis-placement-review">조건이 바뀌었습니다. 기존 주택 후보와 추천 결과를 다시 확인하세요. <a href="#/staff/cases/${encodeURIComponent(record.id)}/compare">주택·통근 비교 다시 확인</a></p>` : ""}
    </form>${caseAnalysisApplicationHistory(record)}</section>`;
}
function caseAnalysisCalculated(analysis) {
  const values = analysis.result?.calculated || {};
  const rows = [];
  if (typeof values.shiftSpanMinutes === "number") {
    const hours = Math.floor(values.shiftSpanMinutes / 60), minutes = values.shiftSpanMinutes % 60;
    rows.push(`<div><span>시작부터 종료까지</span><strong>${hours}시간${minutes ? ` ${minutes}분` : ""}</strong><small>휴게시간 포함 가능</small></div>`);
  }
  const moveIn = analysis.result?.facts?.moveIn?.value;
  // A saved snapshot's relative date ages; recalculate against the visible KST day.
  const days = moveIn && typeof managementDays === "function" ? managementDays(managementToday(), moveIn) : null;
  if (days !== null) rows.push(`<div><span>입주 희망일까지</span><strong>${days < 0 ? `${Math.abs(days)}일 지남` : days === 0 ? "오늘" : `${days}일`}</strong></div>`);
  return rows.length ? `<div class="analysis-calculated">${rows.join("")}</div>` : "";
}
function caseAnalysisResult(record) {
  const analysis = record.intakeAnalysis;
  if (!analysis?.result) return "";
  const result = analysis.result;
  const fields = Object.keys(CASE_ANALYSIS_FIELDS);
  const known = fields.filter(key => result.facts?.[key]?.value !== null && result.facts?.[key]?.value !== undefined).length;
  return `<div class="analysis-result">
    <div class="analysis-result-heading">
      <div>
        <span class="analysis-status${analysis.reviewedAt ? " is-reviewed" : ""}">${analysis.reviewedAt ? "담당자 검토 완료" : "AI 초안 · 검토 필요"}</span>
        <p>${caseAnalysisEscape(caseAnalysisDate(analysis.createdAt))} · ${caseAnalysisEscape(analysis.model)} · 조건 ${known}/${fields.length}</p>
      </div>
      <button class="analysis-copy" type="button" data-analysis-copy="summary">상담 정리 복사</button>
    </div>
    ${result.summary ? `<p class="analysis-summary">${caseAnalysisEscape(result.summary)}</p>` : ""}
    ${caseAnalysisFacts(record, analysis)}
    ${caseAnalysisCalculated(analysis)}
    ${result.needs?.length ? `<div class="analysis-needs"><h3>요청한 지원</h3><ul>${result.needs.map(need => `<li><span>${caseAnalysisEscape(CASE_ANALYSIS_NEEDS[need.category] || "기타")}</span><div><strong>${caseAnalysisEscape(need.detail)}</strong><blockquote>${caseAnalysisEscape(need.evidence)}</blockquote></div></li>`).join("")}</ul></div>` : ""}
    ${result.questions?.length ? `<div class="analysis-questions"><div class="analysis-question-heading"><h3>다음 상담에서 확인할 질문</h3><button class="analysis-copy" type="button" data-analysis-copy="questions">질문 복사</button></div><ol>${result.questions.map(question => `<li>${caseAnalysisEscape(question)}</li>`).join("")}</ol></div>` : ""}
    <div class="analysis-review">
      <details class="analysis-source"><summary>분석 원문</summary><pre>${caseAnalysisEscape(analysis.sourceText)}</pre></details>
      ${analysis.reviewedAt ? `<p>${caseAnalysisEscape(caseAnalysisDate(analysis.reviewedAt))} · ${caseAnalysisEscape(analysis.reviewedBy || "담당자")} 검토</p>` : `<button type="button" class="button" data-analysis-confirm="${caseAnalysisEscape(analysis.id)}">검토 완료</button>`}
    </div>
  </div>`;
}

function renderCaseIntakeAnalysis(record) {
  if (!record || typeof context === "undefined" || !context.isStaff || context.staffDemo) return "";
  const formId = caseAnalysisFormId(record.id);
  let draft = caseAnalysisDrafts.get(formId);
  if (draft && !draft.busy && !dirtyForms.has(formId)) { caseAnalysisDrafts.delete(formId); draft = null; }
  const text = draft?.text ?? caseAnalysisSource(record);
  return `<section class="case-intake-analysis" data-case-analysis="${caseAnalysisEscape(record.id)}" aria-labelledby="${formId}-heading">
    <h2 id="${formId}-heading" tabindex="-1">상담 내용 분석</h2>
    <div data-analysis-result>${caseAnalysisResult(record)}</div>
    <details class="analysis-input"${!record.intakeAnalysis || draft ? " open" : ""}>
      <summary>${record.intakeAnalysis ? "다시 분석" : "상담 메모·메시지"}</summary>
      <form id="${formId}" data-analysis-form>
        <label class="sr-only" for="${formId}-text">상담 메모·메시지</label>
        <textarea id="${formId}-text" name="text" rows="5" maxlength="6000" required>${caseAnalysisEscape(text)}</textarea>
        <div class="analysis-input-meta"><span data-analysis-unsaved>${draft ? "저장하지 않은 입력" : ""}</span><span data-analysis-count>${Array.from(text).length.toLocaleString()} / 6,000자</span></div>
        <p class="analysis-transmission">분석을 요청하면 Anthropic에 내용이 전송됩니다. 이메일·전화번호·신분번호는 가려지며 이름과 상세 사정은 전송될 수 있습니다.</p>
        <div class="analysis-form-actions"><button type="button" class="button button-soft" data-analysis-reset>입력 되돌리기</button><button type="submit" class="button">분석 초안 만들기</button></div>
      </form>
    </details>
    <p class="analysis-error" data-analysis-error role="alert" tabindex="-1"></p>
    <button type="button" class="analysis-reload" data-analysis-reload hidden>최신 상담 불러오기 · 입력 유지</button>
    <p class="analysis-message" data-analysis-message role="status" tabindex="-1"></p>
  </section>`;
}

function caseAnalysisError(root, message, conflict = false) {
  const box = root.querySelector("[data-analysis-error]"); box.textContent = message; box.focus({ preventScroll: true });
  root.querySelector("[data-analysis-reload]").hidden = !conflict;
}
function caseAnalysisCopyText(record, kind) {
  const analysis = record?.intakeAnalysis;
  if (!analysis?.result) return "";
  const questions = (analysis.result.questions || []).map((question, index) => `${index + 1}. ${question}`);
  if (kind === "questions") return questions.join("\n");
  const rows = Object.entries(CASE_ANALYSIS_FIELDS).filter(([key]) => analysis.result.facts?.[key]?.value !== null && analysis.result.facts?.[key]?.value !== undefined)
    .map(([key, [label, unit]]) => {
      const fact = analysis.result.facts[key];
      return `${label}: ${caseAnalysisValue(fact.value, unit)}\n  원문: ${fact.evidence}`;
    });
  return [`${record.id} · ${analysis.reviewedAt ? "담당자 검토 완료" : "AI 초안 · 검토 필요"}`, analysis.result.summary, ...rows,
    ...((analysis.result.needs || []).length ? ["요청한 지원", ...analysis.result.needs.map(need => `- ${need.detail}`)] : []),
    ...(questions.length ? ["확인할 질문", ...questions] : [])].filter(Boolean).join("\n\n");
}
function caseAnalysisLiveRoot(id) {
  return context.isStaff && context.caseId === id ? [...document.querySelectorAll("[data-case-analysis]")].find(root => root.dataset.caseAnalysis === id) : null;
}
function caseAnalysisBusy(root, busy) {
  if (!root) return;
  if (busy) root.setAttribute("aria-busy", "true"); else root.removeAttribute("aria-busy");
  for (const control of root.querySelectorAll("button,input,textarea,select")) {
    if (busy) { if (!Object.hasOwn(control.dataset, "analysisDisabled")) control.dataset.analysisDisabled = String(control.disabled); control.disabled = true; }
    else if (Object.hasOwn(control.dataset, "analysisDisabled")) { control.disabled = control.dataset.analysisDisabled === "true"; delete control.dataset.analysisDisabled; }
  }
}
function caseAnalysisRemember(form) {
  const prior = caseAnalysisDrafts.get(form.id) || {};
  const text = form.elements.namedItem("text").value;
  const draft = { ...prior, text, ...(prior.text !== text ? { requestId: "" } : {}) };
  caseAnalysisDrafts.set(form.id, draft); dirtyForms.add(form.id);
  form.querySelector("[data-analysis-count]").textContent = `${Array.from(text).length.toLocaleString()} / 6,000자`;
  form.querySelector("[data-analysis-unsaved]").textContent = "저장하지 않은 입력";
  return draft;
}
function caseAnalysisApplySync(root) {
  if (!root) return;
  const record = adminDatabase.cases.find(item => item.id === root.dataset.caseAnalysis);
  const form = root.querySelector("[data-analysis-apply-form]"); if (!record?.intakeAnalysis || !form) return;
  const state = caseAnalysisApplyState(record); const busy = state.busy || state.reloading || caseAnalysisRequests.has(record.id);
  trackedForms.add(form.id);
  const eligible = new Set(caseAnalysisCompareRows(record).filter(row => row.eligible).map(row => row.field));
  for (const checkbox of form.querySelectorAll("[data-analysis-apply-field]")) { checkbox.checked = state.selected.has(checkbox.value); checkbox.disabled = busy || !eligible.has(checkbox.value); }
  const count = form.querySelector("[data-analysis-apply-count]"); if (count) count.textContent = `${state.selected.size}개 선택 · 저장 전`;
  const submit = form.querySelector('[type="submit"]'); if (submit) { submit.disabled = busy || !state.selected.size || caseAnalysisApplyLocked(record); submit.textContent = state.busy ? "반영 중…" : `선택한 ${state.selected.size}개 조건 반영`; }
  const clear = form.querySelector("[data-analysis-apply-clear]"); if (clear) clear.disabled = busy || !state.selected.size;
  const reload = form.querySelector("[data-analysis-apply-reload]"); reload.hidden = !state.conflict; reload.disabled = busy;
  form.querySelector("[data-analysis-apply-error]").textContent = state.error;
  form.querySelector("[data-analysis-apply-message]").textContent = state.message;
  if (busy) form.setAttribute("aria-busy", "true"); else form.removeAttribute("aria-busy");
}
function caseAnalysisApplyError(id, message, conflict = false) {
  const state = caseAnalysisApplyStates.get(id); if (state) { state.error = message; state.conflict = conflict; }
  const root = caseAnalysisLiveRoot(id); if (root) { caseAnalysisApplySync(root); root.querySelector("[data-analysis-apply-error]")?.focus({ preventScroll: true }); }
}
function caseAnalysisApplyRender(record, full = false) {
  const root = caseAnalysisLiveRoot(record.id); if (!root) return;
  const panel = document.getElementById("workspace-panel"); const scroll = panel?.scrollTop || 0;
  if (full) { render(false); const currentPanel = document.getElementById("workspace-panel"); if (currentPanel) currentPanel.scrollTop = scroll; }
  else { root.querySelector("[data-analysis-result]").innerHTML = caseAnalysisResult(record); caseAnalysisApplySync(root); refreshCaseHistory(record); }
}
async function caseAnalysisApplySubmit(root, form) {
  const id = root.dataset.caseAnalysis;
  const record = adminDatabase.cases.find(item => item.id === id); if (!record?.intakeAnalysis) return;
  const state = caseAnalysisApplyState(record);
  if (!context.isStaff || !adminState.active || context.caseId !== id || state.busy || state.reloading) return;
  if (writingCaseStep || writingWorkspace || pendingWorkspace) return caseAnalysisApplyError(id, "앞서 변경한 내용을 저장한 뒤 진행하세요.");
  if ([...dirtyForms].some(key => key !== form.id)) return caseAnalysisApplyError(id, "다른 입력란의 변경 내용을 먼저 저장하거나 되돌리세요.");
  if (caseAnalysisApplyLocked(record)) return caseAnalysisApplyError(id, "계약·제출·입주 확인 이후에는 분석으로 상담 조건을 바꿀 수 없습니다.");
  if (form.dataset.analysisId !== record.intakeAnalysis.id) return caseAnalysisApplyError(id, "분석이 변경됐습니다. 최신 상담을 불러와 다시 선택하세요.", true);
  const fields = Object.keys(CASE_ANALYSIS_FIELDS).filter(field => state.selected.has(field));
  const eligible = new Set(caseAnalysisCompareRows(record).filter(row => row.eligible).map(row => row.field));
  if (!fields.length || fields.some(field => !eligible.has(field))) return caseAnalysisApplyError(id, "현재값과 다른, 원문이 확인되는 항목을 선택하세요.");
  const signature = JSON.stringify({ analysisId: state.analysisId, fields });
  if (!state.requestId || state.signature !== signature) { try { state.requestId = crypto.randomUUID(); } catch { return caseAnalysisApplyError(id, "요청번호를 만들지 못했습니다. 페이지를 다시 열어 주세요."); } state.signature = signature; }
  const revision = workspaceRevision; const analysisId = state.analysisId; const requestId = state.requestId;
  state.busy = true; state.error = ""; state.message = ""; caseAnalysisRequests.set(id, { apply: true }); writingCaseStep = true; dirtyForms.add(form.id); caseAnalysisBusy(root, true); caseAnalysisApplySync(root);
  try {
    const result = await requestSite("/api/workspace", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "apply-case-analysis", id, analysisId, revision, requestId, fields }), signal: AbortSignal.timeout(50000) });
    if (!result.record || result.record.id !== id || !Number.isSafeInteger(result.revision) || !Array.isArray(result.appliedFields) || result.appliedFields.some(field => !fields.includes(field))) throw new Error("조건 반영 결과를 확인하지 못했습니다. 선택은 유지됩니다.");
    if (!adminState.active) return;
    if (result.replayed || workspaceRevision !== revision || (result.revision !== revision && result.revision !== revision + 1)) {
      try { await loadWorkspace(); }
      catch (error) { const recovery = new Error("반영 결과를 받았지만 최신 전체 상담을 불러오지 못했습니다. 같은 선택으로 다시 반영해 결과를 확인하세요. 선택은 유지됩니다."); recovery.status = error?.status; throw recovery; }
    } else { workspaceRevision = result.revision; adminDatabase.cases = adminDatabase.cases.map(item => item.id === id ? result.record : item); }
    if (context.isStaff) database = adminDatabase;
    const updated = adminDatabase.cases.find(item => item.id === id); if (!updated) throw new Error("최신 상담을 찾을 수 없습니다. 목록을 확인하세요.");
    state.selected.clear(); dirtyForms.delete(form.id); state.busy = false; caseAnalysisRequests.delete(id);
    const currentState = caseAnalysisApplyState(updated);
    const receipt = (updated.intakeApplications || []).find(entry => entry.requestId === requestId);
    const changed = receipt ? (receipt.changes || []).map(change => change.field) : result.appliedFields.filter(field => String(record[CASE_ANALYSIS_FIELDS[field][2]]) !== String(updated[CASE_ANALYSIS_FIELDS[field][2]]));
    currentState.error = ""; currentState.conflict = false; currentState.requestId = ""; currentState.signature = "";
    currentState.message = changed.length ? "반영한 조건: " + changed.map(field => CASE_ANALYSIS_FIELDS[field]?.[0] || field).join(" · ") : "선택한 조건이 이미 현재 상담 값과 같아 추가로 바뀐 값은 없습니다.";
    currentState.placementNeedsReview = result.placementNeedsReview === true;
    const otherDrafts = [...dirtyForms].some(key => key !== form.id);
    currentState.refreshNeeded = otherDrafts;
    const live = caseAnalysisLiveRoot(id); const focusOwn = live?.querySelector("[data-analysis-apply-form]")?.contains(document.activeElement);
    caseAnalysisApplyRender(updated, !otherDrafts);
    if (focusOwn) caseAnalysisLiveRoot(id)?.querySelector("[data-analysis-apply-message]")?.focus({ preventScroll: true });
    if (typeof announce === "function") announce(currentState.message);
  } catch (error) {
    if (error.status === 409) { workspaceConflict = true; if (typeof showWorkspaceMessage === "function") showWorkspaceMessage(error.message); }
    caseAnalysisApplyError(id, error?.message || "조건을 반영하지 못했습니다. 선택은 유지됩니다.", error.status === 409);
  } finally { state.busy = false; writingCaseStep = false; caseAnalysisRequests.delete(id); caseAnalysisBusy(root, false); caseAnalysisBusy(caseAnalysisLiveRoot(id), false); caseAnalysisApplySync(caseAnalysisLiveRoot(id)); }
}
async function caseAnalysisApplyReload(root) {
  const id = root.dataset.caseAnalysis; const state = caseAnalysisApplyStates.get(id); if (!state || state.busy || state.reloading || writingCaseStep || writingWorkspace || pendingWorkspace) return;
  if ([...dirtyForms].some(key => key !== caseAnalysisApplyFormId(id))) return caseAnalysisApplyError(id, "다른 입력란의 변경 내용을 먼저 저장하거나 되돌리세요.");
  state.reloading = true; writingCaseStep = true; caseAnalysisRequests.set(id, { apply: true }); caseAnalysisBusy(root, true); caseAnalysisApplySync(root);
  try {
    await loadWorkspace(); if (context.isStaff) database = adminDatabase;
    const record = adminDatabase.cases.find(item => item.id === id); if (!record) throw new Error("상담을 찾을 수 없습니다.");
    const current = caseAnalysisApplyState(record); current.conflict = false; current.error = "";
    current.message = current.analysisId === state.analysisId ? "최신 상담을 불러왔습니다. 같은 분석의 선택 항목을 확인한 후 다시 반영하세요." : "분석이 바뀌어 이전 선택을 해제했습니다. 새 원문을 확인하고 다시 선택하세요.";
    const otherDrafts = [...dirtyForms].some(key => key !== caseAnalysisApplyFormId(id));
    current.refreshNeeded = otherDrafts;
    state.reloading = false; caseAnalysisRequests.delete(id); caseAnalysisApplyRender(record, !otherDrafts);
  } catch (error) { caseAnalysisApplyError(id, error?.message || "최신 상담을 불러오지 못했습니다.", true); }
  finally { state.reloading = false; writingCaseStep = false; caseAnalysisRequests.delete(id); caseAnalysisBusy(root, false); caseAnalysisBusy(caseAnalysisLiveRoot(id), false); caseAnalysisApplySync(caseAnalysisLiveRoot(id)); }
}
async function caseAnalysisSubmit(root, button, confirmId = "") {
  let form = root.querySelector("[data-analysis-form]");
  if (!context.isStaff || !adminState.active || context.caseId !== root.dataset.caseAnalysis) return;
  if (writingCaseStep || writingWorkspace || pendingWorkspace) return caseAnalysisError(root, "앞서 변경한 내용을 저장한 뒤 진행해 주세요.");
  if ([...dirtyForms].some(id => id !== form.id)) return caseAnalysisError(root, "다른 입력란의 변경 내용을 먼저 저장해 주세요.");
  if (confirmId && dirtyForms.has(form.id)) return caseAnalysisError(root, "입력한 새 내용을 분석하거나 되돌린 후 기존 초안을 검토해 주세요.");
  if (!confirmId && !form.reportValidity()) return;
  const draft = confirmId ? null : caseAnalysisRemember(form);
  if (draft && Array.from(draft.text).length > 6000) return caseAnalysisError(root, "분석할 내용은 6,000자 이내로 입력해 주세요.");
  if (draft && !draft.requestId) draft.requestId = crypto.randomUUID();
  const id = root.dataset.caseAnalysis, revision = workspaceRevision;
  const payload = confirmId ? { action: "confirm-case-analysis", id, revision, analysisId: confirmId }
    : { action: "analyze-case", id, revision, text: draft.text, requestId: draft.requestId };
  const previous = button.textContent;
  caseAnalysisRequests.set(id, { confirmId });
  caseAnalysisBusy(root, true);
  button.textContent = confirmId ? "검토 저장 중…" : "상담 내용을 정리하는 중…";
  root.setAttribute("aria-busy", "true"); writingCaseStep = true;
  if (draft) draft.busy = true;
  root.querySelector("[data-analysis-error]").textContent = "";
  root.querySelector("[data-analysis-message]").textContent = confirmId ? "" : "원문과 수치의 일치 여부를 확인하고 있습니다. 잠시 기다려 주세요.";
  try {
    const result = await requestSite("/api/workspace", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload), signal: AbortSignal.timeout(50000) });
    if (!result.record || result.record.id !== id || !Number.isSafeInteger(result.revision)) throw new Error("분석 저장 결과를 확인할 수 없습니다. 최신 상담을 불러와 확인해 주세요.");
    if (!adminState.active) return;
    // A replay reports the current global revision, which may include other
    // staff members' changes. Refresh every case before accepting that version.
    if (result.replayed || workspaceRevision !== revision || result.revision !== revision + 1) await loadWorkspace();
    else {
      workspaceRevision = result.revision;
      adminDatabase.cases = adminDatabase.cases.map(record => record.id === id ? result.record : record);
    }
    if (context.isStaff) database = adminDatabase;
    const updatedRecord = adminDatabase.cases.find(record => record.id === id);
    if (!updatedRecord) throw new Error("최신 상담을 찾을 수 없습니다. 목록에서 다시 확인해 주세요.");
    caseAnalysisDrafts.delete(form.id); dirtyForms.delete(form.id);
    root = caseAnalysisLiveRoot(id) || root;
    if (root.isConnected && context.caseId === id) {
      form = root.querySelector("[data-analysis-form]");
      root.querySelector("[data-analysis-result]").innerHTML = caseAnalysisResult(updatedRecord);
      form.elements.namedItem("text").value = caseAnalysisSource(updatedRecord);
      form.querySelector("[data-analysis-unsaved]").textContent = "";
      form.querySelector("[data-analysis-count]").textContent = `${Array.from(form.elements.namedItem("text").value).length.toLocaleString()} / 6,000자`;
      const input = root.querySelector(".analysis-input");
      input.open = false;
      input.querySelector("summary").textContent = "다시 분석";
      root.querySelector("[data-analysis-reload]").hidden = true;
      const status = root.querySelector("[data-analysis-message]"); status.textContent = confirmId ? "검토 완료를 기록했습니다." : "분석 초안을 저장했습니다. 수치와 인용문을 확인해 주세요.";
      if (confirmId && caseAnalysisCompareRows(updatedRecord).some(row => row.eligible)) {
        const link = document.createElement("a"); link.href = `#/staff/cases/${encodeURIComponent(id)}/info?analysisCompare=1`; link.dataset.analysisOpenCompare = ""; link.textContent = "현재 조건과 비교하고 선택 반영하기"; status.append(" ", link);
      }
      status.focus({ preventScroll: true });
      refreshCaseHistory(updatedRecord);
    }
  } catch (error) {
    root = caseAnalysisLiveRoot(id) || root;
    if (root.isConnected) { root.querySelector("[data-analysis-message]").textContent = ""; caseAnalysisError(root, error?.message || "분석하지 못했습니다. 입력한 내용은 유지됩니다.", error.status === 409); }
  } finally {
    caseAnalysisRequests.delete(id); writingCaseStep = false; if (draft) draft.busy = false;
    caseAnalysisBusy(root, false); caseAnalysisBusy(caseAnalysisLiveRoot(id), false);
    caseAnalysisApplySync(caseAnalysisLiveRoot(id));
    button.textContent = previous;
  }
}
function initCaseIntakeAnalysis() {
  if (!context.isStaff) return;
  for (const root of document.querySelectorAll("[data-case-analysis]")) {
    caseAnalysisApplySync(root);
    if (caseAnalysisBound.has(root)) continue;
    caseAnalysisBound.add(root);
    const form = root.querySelector("[data-analysis-form]"); trackedForms.add(form.id);
    const pending = caseAnalysisRequests.get(root.dataset.caseAnalysis);
    if (pending) {
      caseAnalysisBusy(root, true);
      root.querySelector("[data-analysis-message]").textContent = pending.apply ? "선택한 상담 조건을 반영하고 있습니다." : pending.confirmId ? "검토 내용을 저장하는 중입니다." : "상담 내용을 분석하고 있습니다. 입력은 완료 후 수정할 수 있습니다.";
    }
    root.addEventListener("change", event => {
      const checkbox = event.target; if (!checkbox.matches("[data-analysis-apply-field]")) return;
      event.stopPropagation(); const record = currentRecord(); const state = caseAnalysisApplyState(record);
      if (state.busy || state.reloading || caseAnalysisRequests.has(record.id)) return;
      if (checkbox.checked) state.selected.add(checkbox.value); else state.selected.delete(checkbox.value);
      state.error = ""; state.message = "";
      if (state.selected.size) dirtyForms.add(caseAnalysisApplyFormId(record.id)); else dirtyForms.delete(caseAnalysisApplyFormId(record.id));
      caseAnalysisApplySync(root);
    });
    root.addEventListener("input", event => { if (event.target.matches("[data-analysis-apply-field]")) event.stopPropagation(); });
    root.addEventListener("submit", event => {
      if (!event.target.matches("[data-analysis-apply-form]")) return;
      event.preventDefault(); event.stopPropagation(); void caseAnalysisApplySubmit(root, event.target);
    });
    if (context.params?.get("analysisCompare") === "1") queueMicrotask(() => root.querySelector(".analysis-compare-heading h3")?.focus({ preventScroll: false }));
    form.addEventListener("input", () => { caseAnalysisRemember(form); root.querySelector("[data-analysis-error]").textContent = ""; });
    form.addEventListener("submit", event => { event.preventDefault(); event.stopPropagation(); void caseAnalysisSubmit(root, event.submitter || form.querySelector('[type="submit"]')); });
    root.addEventListener("click", async event => {
      const compareLink = event.target.closest("[data-analysis-open-compare]");
      if (compareLink) { event.preventDefault(); event.stopPropagation(); root.querySelector(".analysis-compare")?.scrollIntoView({ block: "start", behavior: "smooth" }); root.querySelector(".analysis-compare-heading h3")?.focus({ preventScroll: true }); return; }
      const button = event.target.closest("button");
      if (!button) return;
      if (button.matches("[data-analysis-apply-clear]")) {
        event.preventDefault(); event.stopPropagation(); const state = caseAnalysisApplyState(currentRecord()); if (state.busy || state.reloading) return;
        state.selected.clear(); state.requestId = ""; state.signature = ""; state.error = ""; state.conflict = false; state.message = ""; dirtyForms.delete(caseAnalysisApplyFormId(root.dataset.caseAnalysis)); caseAnalysisApplySync(root); return;
      }
      if (button.matches("[data-analysis-apply-reload]")) { event.preventDefault(); event.stopPropagation(); void caseAnalysisApplyReload(root); return; }
      if (button.matches("[data-analysis-refresh-conditions]")) {
        event.preventDefault(); event.stopPropagation(); if (writingCaseStep || writingWorkspace || pendingWorkspace) return;
        if (dirtyForms.size) return caseAnalysisApplyError(root.dataset.caseAnalysis, "다른 입력을 저장하거나 되돌린 후 상담 조건·추천 화면을 갱신하세요.");
        const record = currentRecord(); const state = caseAnalysisApplyState(record); state.refreshNeeded = false; caseAnalysisApplyRender(record, true); return;
      }
      if (button.matches("[data-analysis-copy]")) {
        event.preventDefault(); event.stopPropagation();
        const text = caseAnalysisCopyText(currentRecord(), button.dataset.analysisCopy);
        const status = root.querySelector("[data-analysis-message]");
        if (!text) { status.textContent = "복사할 확인 질문이 없습니다."; return; }
        try { await navigator.clipboard.writeText(text); status.textContent = button.dataset.analysisCopy === "questions" ? "확인 질문을 복사했습니다." : "수치·원문 근거·검토 상태를 포함한 상담 정리를 복사했습니다."; }
        catch { caseAnalysisError(root, "클립보드에 복사하지 못했습니다. 브라우저의 복사 권한을 확인해 주세요."); }
      }
      if (button.matches("[data-analysis-confirm]")) { event.preventDefault(); event.stopPropagation(); void caseAnalysisSubmit(root, button, button.dataset.analysisConfirm); }
      if (button.matches("[data-analysis-reset]")) {
        event.preventDefault(); event.stopPropagation(); if (writingCaseStep) return;
        caseAnalysisDrafts.delete(form.id); dirtyForms.delete(form.id); form.reset();
        form.elements.namedItem("text").value = caseAnalysisSource(currentRecord());
        form.querySelector("[data-analysis-unsaved]").textContent = "";
        form.querySelector("[data-analysis-count]").textContent = `${Array.from(form.elements.namedItem("text").value).length.toLocaleString()} / 6,000자`;
        root.querySelector("[data-analysis-error]").textContent = "";
      }
      if (button.matches("[data-analysis-reload]")) {
        event.preventDefault(); event.stopPropagation(); if (writingCaseStep || writingWorkspace || pendingWorkspace) return;
        if ([...dirtyForms].some(id => id !== form.id)) return caseAnalysisError(root, "다른 입력란의 변경을 먼저 저장해 주세요.");
        button.disabled = true;
        try { await loadWorkspace(); if (context.caseId === root.dataset.caseAnalysis) { render(false); document.querySelector("[data-analysis-error]").textContent = "최신 상담을 불러왔습니다. 입력과 초안을 확인한 후 다시 진행해 주세요."; } }
        catch (error) { caseAnalysisError(root, error.message || "최신 상담을 불러오지 못했습니다.", true); }
        finally { button.disabled = false; }
      }
    });
  }
}
