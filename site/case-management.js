// Compact per-case operations; only changed fields are sent to manage-cases.
const caseManagementStates = new Map();
const caseManagementBoundRoots = new WeakSet();
const CASE_MANAGEMENT_PRIORITIES = { high: "높음", normal: "보통", low: "낮음" };

function caseManagementEscape(value) {
  return String(value ?? "").replace(/[&<>"']/g, token => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[token]);
}

function caseManagementFormId(id) {
  return "case-operations-" + Array.from(String(id)).map(char => /[a-zA-Z0-9-]/.test(char) ? char : "_" + char.codePointAt(0).toString(16) + "_").join("");
}

function caseManagementMe() {
  const email = typeof adminState !== "undefined" && typeof adminState.email === "string" ? adminState.email.trim() : "";
  return email && Array.from(email).length <= 80 ? email : "";
}

function caseManagementFields(record) {
  return {
    assigned: typeof managementAssignee === "function" ? managementAssignee(record) : String(record.assigned || "").trim(),
    due: typeof managementValidDate === "function" && managementValidDate(record.due) ? record.due : "",
    priority: Object.hasOwn(CASE_MANAGEMENT_PRIORITIES, record.priority) ? record.priority : "normal",
    nextAction: typeof record.nextAction === "string" ? record.nextAction.trim() : "",
  };
}

function caseManagementValues(values) {
  return { assigned: String(values.assigned || "").trim(), due: String(values.due || ""), priority: String(values.priority || "normal"), nextAction: String(values.nextAction || "").trim() };
}

function caseManagementChanges(state) {
  const values = caseManagementValues(state.values);
  return Object.fromEntries(["assigned", "due", "priority", "nextAction"].filter(key => values[key] !== state.base[key]).map(key => [key, values[key]]));
}

function caseManagementState(record) {
  const formId = caseManagementFormId(record.id); const base = caseManagementFields(record);
  let state = caseManagementStates.get(record.id);
  const dirty = typeof dirtyForms !== "undefined" && dirtyForms.has(formId);
  if (!state || (!state.saving && !state.reloading && !dirty && Object.keys(caseManagementChanges(state)).length)) {
    state = { id: record.id, base, values: { ...base }, saving: false, reloading: false, error: "", conflict: false, notice: "", success: "", requestId: "", signature: "" };
    caseManagementStates.set(record.id, state);
  }
  if (!state.saving && JSON.stringify(state.base) !== JSON.stringify(base)) {
    const changes = caseManagementChanges(state);
    state.base = base; state.values = { ...base, ...changes };
    if (Object.keys(changes).length) state.notice = "최신 기록을 반영했습니다. 변경할 항목을 확인한 뒤 저장하세요.";
  }
  if (typeof dirtyForms !== "undefined" && !state.saving) {
    if (Object.keys(caseManagementChanges(state)).length) dirtyForms.add(formId); else dirtyForms.delete(formId);
  }
  return state;
}

function caseManagementInboxRoute() {
  const value = typeof stored === "function" ? stored("finder-inbox-route", "/staff", true) : "/staff";
  return typeof value === "string" && /^\/staff(?:\?|$)/.test(value) ? value : "/staff";
}

function caseManagementNext(record) {
  const route = caseManagementInboxRoute();
  const params = new URLSearchParams(route.includes("?") ? route.slice(route.indexOf("?") + 1) : "");
  const records = typeof managementSelect === "function" ? managementSelect(adminDatabase.cases, params, managementToday()) : [];
  const current = records.findIndex(item => item.id === record.id);
  const next = (current < 0 ? records : records.slice(current + 1)).find(item => item.id !== record.id);
  return { record: next || null, route: next ? `/staff/cases/${encodeURIComponent(next.id)}/${currentCaseStep(next)}` : "" };
}

function caseManagementNextLink(record) {
  const next = caseManagementNext(record);
  return next.record ? `<a href="#${caseManagementEscape(next.route)}" class="text-link case-management-next"
    title="${caseManagementEscape(next.record.alias || next.record.id)}">다음 상담 →</a>` : "";
}

function renderCaseManagement(record) {
  if (!record || typeof context === "undefined" || !context.isStaff) return "";
  const state = caseManagementState(record); const formId = caseManagementFormId(record.id);
  const value = state.values; const me = caseManagementMe();
  const busy = state.saving || state.reloading;
  const disabled = busy ? " disabled" : "";
  return `<section class="case-management" data-case-management="${caseManagementEscape(record.id)}" aria-labelledby="${formId}-heading">
    <h2 id="${formId}-heading">담당·기한 관리</h2>
    <form id="${formId}" data-case-management-form${busy ? ' aria-busy="true"' : ""}>
      <div class="case-management-fields">
        <div class="case-management-field case-management-assigned">
          <div><label for="${formId}-assigned">담당자</label><button type="button" data-case-management-me${!me || busy ? " disabled" : ""}>내게 배정</button></div>
          <input id="${formId}-assigned" name="assigned" type="text" maxlength="80" autocomplete="off" value="${caseManagementEscape(value.assigned)}" placeholder="이름 또는 이메일"${disabled}>
        </div>
        <div class="case-management-field case-management-due">
          <label for="${formId}-due">처리 기한</label><input id="${formId}-due" name="due" type="date" value="${caseManagementEscape(value.due)}"${disabled}>
          <div class="case-management-date-shortcuts" role="group" aria-label="처리 기한 빠르게 채우기">
            ${[["0", "오늘"], ["1", "내일"], ["3", "3일 후"], ["clear", "해제"]].map(([days, title]) => `<button type="button" data-case-management-date="${days}"${disabled}>${title}</button>`).join("")}
          </div>
        </div>
        <div class="case-management-field case-management-priority">
          <label for="${formId}-priority">우선순위</label><select id="${formId}-priority" name="priority"${disabled}>
            ${Object.entries(CASE_MANAGEMENT_PRIORITIES).map(([key, title]) => `<option value="${key}"${value.priority === key ? " selected" : ""}>${title}</option>`).join("")}
          </select>
        </div>
        <div class="case-management-field case-management-action">
          <label for="${formId}-action">다음 할 일</label><input id="${formId}-action" name="nextAction" type="text" maxlength="240" value="${caseManagementEscape(value.nextAction)}"${disabled}>
        </div>
      </div>
      <div class="case-management-footer"><p data-case-management-change-status role="status" aria-live="polite">${busy ? state.saving ? "저장 중…" : "최신 기록을 불러오는 중…" : ""}</p>
        <div><button type="button" class="case-management-button" data-case-management-reset${disabled}>변경 취소</button>
          <button type="button" class="case-management-button" data-case-management-reload${state.conflict ? "" : " hidden"}${disabled}>최신 기록 확인</button>
          <button type="submit" class="case-management-button case-management-save"${busy || !Object.keys(caseManagementChanges(state)).length ? " disabled" : ""}>${state.saving ? "저장 중…" : "운영 설정 저장"}</button>
        </div>
      </div>
      <p class="case-management-notice" data-case-management-notice tabindex="-1">${caseManagementEscape(state.notice)}</p>
      <p class="case-management-error" data-case-management-error role="alert" tabindex="-1">${caseManagementEscape(state.error)}</p>
      <p class="case-management-result" data-case-management-result role="status" tabindex="-1">${caseManagementEscape(state.success)}</p>
    </form>
  </section>`;
}

function caseManagementCurrentRoot(id) {
  return [...document.querySelectorAll("[data-case-management]")].find(root => root.dataset.caseManagement === id) || null;
}

function caseManagementRefreshPanel(record, focusSelector = "") {
  if (!context.isStaff || context.caseId !== record.id) return;
  const root = caseManagementCurrentRoot(record.id); if (!root) return;
  const active = document.activeElement;
  const focusPanel = root.contains(active) || active === document.body || active === document.documentElement;
  const panel = document.getElementById("workspace-panel"); const scroll = panel?.scrollTop || 0;
  root.outerHTML = renderCaseManagement(record); initCaseManagement();
  refreshCaseHistory(record);
  const next = document.querySelector("[data-case-next]");
  if (next) next.innerHTML = caseManagementNextLink(record);
  if (panel) panel.scrollTop = scroll;
  if (focusPanel && focusSelector) caseManagementCurrentRoot(record.id)?.querySelector(focusSelector)?.focus({ preventScroll: true });
}

function caseManagementSync(root, state) {
  if (!root) return;
  const form = root.querySelector("[data-case-management-form]"); if (!form) return;
  const busy = state.saving || state.reloading;
  for (const control of form.querySelectorAll("input,select,button")) control.disabled = busy;
  const me = form.querySelector("[data-case-management-me]"); if (me) me.disabled = busy || !caseManagementMe();
  const changes = caseManagementChanges(state);
  const names = { assigned: "담당자", due: "처리 기한", priority: "우선순위", nextAction: "다음 할 일" };
  const changed = Object.keys(changes).map(key => names[key]);
  const status = form.querySelector("[data-case-management-change-status]");
  if (status) status.textContent = busy ? state.saving ? "저장 중…" : "최신 기록을 불러오는 중…" : changed.length ? changed.join(" · ") + " 변경 · 저장 전" : "";
  const save = form.querySelector('button[type="submit"]'); if (save) { save.disabled = busy || !changed.length; save.textContent = state.saving ? "저장 중…" : "운영 설정 저장"; }
  const reload = form.querySelector("[data-case-management-reload]"); if (reload) reload.hidden = !state.conflict;
  if (busy) form.setAttribute("aria-busy", "true"); else form.removeAttribute("aria-busy");
  form.querySelector("[data-case-management-error]").textContent = state.error;
  form.querySelector("[data-case-management-result]").textContent = state.success;
  form.querySelector("[data-case-management-notice]").textContent = state.notice;
}

function caseManagementRemember(form, state) {
  for (const key of ["assigned", "due", "priority", "nextAction"]) state.values[key] = String(form.elements.namedItem(key)?.value || "");
  state.error = ""; state.success = "";
  if (Object.keys(caseManagementChanges(state)).length) dirtyForms.add(form.id); else dirtyForms.delete(form.id);
  caseManagementSync(form.closest("[data-case-management]"), state);
}

function caseManagementError(state, message, conflict = false) {
  state.error = message; state.conflict = conflict;
  const root = caseManagementCurrentRoot(state.id);
  if (root) { caseManagementSync(root, state); root.querySelector("[data-case-management-error]")?.focus({ preventScroll: true }); }
}

function caseManagementCurrent(recordId) {
  return context.isStaff && context.caseId === recordId ? adminDatabase.cases.find(record => record.id === recordId) : null;
}

async function caseManagementSave(root, form, state) {
  if (state.saving || state.reloading) return;
  const record = caseManagementCurrent(state.id);
  if (!record || !adminState.active) { caseManagementError(state, "담당자 로그인과 현재 상담을 확인한 뒤 다시 시도하세요."); return; }
  if (writingCaseStep || writingWorkspace || pendingWorkspace) { caseManagementError(state, "앞서 변경한 내용의 저장이 끝난 뒤 다시 시도하세요."); return; }
  if ([...dirtyForms].some(id => id !== form.id)) { caseManagementError(state, "다른 입력란에서 변경한 내용을 먼저 저장하세요."); return; }
  caseManagementRemember(form, state);
  const changes = caseManagementChanges(state);
  if (!Object.keys(changes).length) return;
  if (changes.assigned && Array.from(changes.assigned).length > 80) { caseManagementError(state, "담당자는 80자 이내로 입력하세요."); return; }
  if (changes.nextAction && Array.from(changes.nextAction).length > 240) { caseManagementError(state, "다음 할 일은 240자 이내로 입력하세요."); return; }
  if (changes.due && !managementValidDate(changes.due)) { caseManagementError(state, "처리 기한을 올바른 달력 날짜로 입력하세요."); return; }
  if (Object.hasOwn(changes, "priority") && !Object.hasOwn(CASE_MANAGEMENT_PRIORITIES, changes.priority)) { caseManagementError(state, "우선순위를 높음·보통·낮음 중에서 선택하세요."); return; }
  const signature = JSON.stringify({ caseId: state.id, changes });
  if (!state.requestId || state.signature !== signature) {
    try { state.requestId = crypto.randomUUID(); } catch { caseManagementError(state, "요청번호를 만들지 못했습니다. 페이지를 다시 열어 주세요."); return; }
    state.signature = signature;
  }
  const revision = workspaceRevision;
  state.saving = true; state.error = ""; state.success = ""; writingCaseStep = true; dirtyForms.add(form.id); caseManagementSync(root, state);
  try {
    const result = await sendSite("/api/workspace", "POST", { action: "manage-cases", caseIds: [state.id], changes, requestId: state.requestId, revision });
    if (!Array.isArray(result.records) || !Number.isSafeInteger(result.revision) || result.records.length !== 1 || result.records[0]?.id !== state.id) throw new Error("저장 결과를 확인하지 못했습니다. 최신 기록을 다시 확인하세요.");
    if (!adminState.active) return;
    const needSnapshot = result.replayed === true || workspaceRevision !== revision || (result.revision !== revision && result.revision !== revision + 1);
    if (needSnapshot) {
      try { await loadWorkspace(); }
      catch (error) { const recovery = new Error("저장 결과를 받았지만 최신 전체 기록을 불러오지 못했습니다. 입력은 유지됩니다. 같은 내용으로 다시 저장해 결과를 확인하세요."); recovery.status = error?.status; throw recovery; }
      if (context.isStaff) database = adminDatabase;
    } else {
      adminDatabase = { ...adminDatabase, cases: adminDatabase.cases.map(item => item.id === state.id ? result.records[0] : item) };
      workspaceRevision = result.revision; if (context.isStaff) database = adminDatabase;
    }
    const saved = adminDatabase.cases.find(item => item.id === state.id);
    if (!saved) throw new Error("저장된 상담을 찾을 수 없습니다. 최신 업무 목록을 확인하세요.");
    state.base = caseManagementFields(saved); state.values = { ...state.base };
    state.requestId = ""; state.signature = ""; state.error = ""; state.conflict = false; state.notice = "";
    state.success = result.changedIds?.includes(state.id) ? "운영 설정을 저장했습니다." : "최신 기록과 동일한 설정입니다.";
    dirtyForms.delete(form.id); state.saving = false;
    if (context.isStaff && context.caseId === state.id) {
      caseManagementRefreshPanel(saved, "[data-case-management-result]");
      if (typeof announce === "function") announce(state.success);
    }
  } catch (error) {
    if (error.status === 409) { workspaceConflict = true; if (typeof showWorkspaceMessage === "function") showWorkspaceMessage(error.message); }
    caseManagementError(state, error?.message || "운영 설정을 저장하지 못했습니다. 입력은 유지됩니다.", error.status === 409);
  } finally { state.saving = false; writingCaseStep = false; caseManagementSync(caseManagementCurrentRoot(state.id), state); }
}

async function caseManagementReload(state) {
  if (state.saving || state.reloading || writingCaseStep || writingWorkspace || pendingWorkspace) return;
  const formId = caseManagementFormId(state.id);
  if ([...dirtyForms].some(id => id !== formId)) { caseManagementError(state, "다른 입력란의 변경을 먼저 저장하세요."); return; }
  state.reloading = true; caseManagementSync(caseManagementCurrentRoot(state.id), state);
  try {
    await loadWorkspace(); state.conflict = false; state.error = ""; state.notice = "최신 전체 기록을 불러왔습니다. 변경할 항목을 확인한 뒤 저장하세요.";
    if (context.isStaff && context.caseId === state.id) {
      const latest = adminDatabase.cases.find(record => record.id === state.id);
      if (latest) caseManagementRefreshPanel(latest, "[data-case-management-notice]");
    }
  } catch (error) { caseManagementError(state, error?.message || "최신 기록을 불러오지 못했습니다.", true); }
  finally { state.reloading = false; caseManagementSync(caseManagementCurrentRoot(state.id), state); }
}

function initCaseManagement() {
  if (typeof context === "undefined" || !context.isStaff) return;
  for (const root of document.querySelectorAll("[data-case-management]")) {
    const record = caseManagementCurrent(root.dataset.caseManagement); if (!record) continue;
    const state = caseManagementState(record); const form = root.querySelector("[data-case-management-form]"); if (!form) continue;
    trackedForms.add(form.id); caseManagementSync(root, state);
    if (caseManagementBoundRoots.has(root)) continue; caseManagementBoundRoots.add(root);
    root.addEventListener("submit", event => {
      if (event.target !== form) return; event.preventDefault(); event.stopPropagation(); void caseManagementSave(root, form, state);
    });
    const remember = event => { if (event.target.form !== form) return; event.stopPropagation(); if (!state.saving && !state.reloading) caseManagementRemember(form, state); };
    root.addEventListener("input", remember); root.addEventListener("change", remember);
    root.addEventListener("click", event => {
      const button = event.target.closest?.("button"); if (!button || !form.contains(button)) return;
      if (button.matches("[data-case-management-me]")) {
        if (!caseManagementMe() || state.saving || state.reloading) return;
        form.elements.namedItem("assigned").value = caseManagementMe(); caseManagementRemember(form, state); form.elements.namedItem("assigned").focus();
      } else if (button.matches("[data-case-management-date]")) {
        if (state.saving || state.reloading) return;
        const days = button.dataset.caseManagementDate;
        const value = days === "clear" ? "" : new Date(Date.parse(managementToday() + "T12:00:00Z") + Number(days) * 86400000).toISOString().slice(0, 10);
        form.elements.namedItem("due").value = value; caseManagementRemember(form, state);
      } else if (button.matches("[data-case-management-reset]")) {
        if (state.saving || state.reloading) return;
        const current = caseManagementCurrent(state.id); if (!current) return;
        state.base = caseManagementFields(current); state.values = { ...state.base }; state.error = ""; state.conflict = false; state.notice = ""; state.success = ""; state.requestId = ""; state.signature = "";
        for (const [key, value] of Object.entries(state.values)) form.elements.namedItem(key).value = value;
        dirtyForms.delete(form.id); caseManagementSync(root, state);
      } else if (button.matches("[data-case-management-reload]")) void caseManagementReload(state);
      else return;
      event.preventDefault(); event.stopPropagation();
    });
  }
}
