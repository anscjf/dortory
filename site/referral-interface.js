// Staff-entered agency contacts are part of a case, not a live provider status.
const REFERRAL_STATUSES = Object.freeze({
  planned: "연계 준비", contacted: "연락 완료 · 회신 대기", in_progress: "지원 진행",
  resolved: "연계 완료", unavailable: "이용 불가",
});
const referralDrafts = new Map();
const referralBoundRoots = new WeakSet();

function referralEscape(value) {
  return String(value ?? "").replace(/[&<>"']/g, (token) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[token]);
}

function referralText(value) {
  return typeof value === "string" ? value : String(value?.ko || value?.en || "");
}

function referralCatalog() {
  return typeof supportCatalogState === "undefined" ? null : supportCatalogState.data;
}

function referralToday() {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const part = (type) => parts.find((item) => item.type === type)?.value || "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

function referralValidDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ""))) return false;
  const date = new Date(value + "T12:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function referralDate(value, withTime = false) {
  if (!value) return "미정";
  const date = new Date(withTime ? value : value + "T12:00:00+09:00");
  if (!Number.isFinite(date.getTime())) return "기록일 확인 필요";
  return new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul", year: "numeric", month: "short", day: "numeric",
    ...(withTime ? { hour: "2-digit", minute: "2-digit", hourCycle: "h23" } : {}),
  }).format(date);
}

function referralSafeUrl(value) {
  try {
    const url = new URL(String(value || ""));
    return ["https:", "http:"].includes(url.protocol) && !url.username && !url.password ? url.href : "";
  } catch { return ""; }
}

function referralPhone(phone) {
  const value = String(phone || "").trim();
  if (!/^\+?[\d() .-]{3,35}$/.test(value)) return "";
  const number = value.replace(/[^\d+]/g, "");
  return /^\+?\d{3,18}$/.test(number) ? number : "";
}

function referralPhoneMarkup(phone) {
  const number = referralPhone(phone);
  return number ? `<a class="referral-phone" href="tel:${referralEscape(number)}">${referralEscape(phone)}</a>` : '<span class="referral-muted">연락처는 공식 안내에서 확인</span>';
}

function referralIsOpen(item) {
  return !["resolved", "unavailable"].includes(item.status);
}

function referralDue(item) {
  if (!referralIsOpen(item) || !referralValidDate(item.nextContactDate)) return "";
  return item.nextContactDate < referralToday() ? "overdue" : item.nextContactDate === referralToday() ? "today" : "scheduled";
}

function referralRows(record) {
  return (Array.isArray(record?.referrals) ? record.referrals : []).filter((item) => item && typeof item.id === "string").slice(0, 200);
}

function referralInboxSummary(record) {
  const rows = referralRows(record).filter(referralIsOpen);
  if (!rows.length) return "";
  const overdue = rows.filter((item) => referralDue(item) === "overdue").length;
  const today = rows.filter((item) => referralDue(item) === "today").length;
  return `<span class="referral-inbox-summary${overdue ? " has-overdue" : today ? " has-today" : ""}">기관 연계 ${rows.length}건${overdue ? ` · 지연 ${overdue}` : ""}${today ? ` · 오늘 ${today}` : ""}</span>`;
}

function referralAvailableServices() {
  const today = referralToday();
  return (referralCatalog()?.services || []).filter((service) => service && typeof service.id === "string"
    && !["closed", "expired"].includes(service.status)
    && !(referralValidDate(service.validUntil) && service.validUntil < today)
    && !(referralValidDate(service.applicationUntil) && service.applicationUntil < today));
}

function referralServiceLabel(service) {
  const kinds = (service.sourceIds || []).map((id) => referralCatalog()?.sources?.find((source) => source.id === id)?.kind);
  if (service.status === "reference") return "계획·안내 근거 · 운영 확인";
  if (referralValidDate(service.validFrom) && service.validFrom > referralToday()) return "안내된 운영 시작 전 · 기관 확인";
  return kinds.some((kind) => ["plan", "ordinance"].includes(kind)) ? "계획·제도 근거 · 이용 조건 확인" : "기관 안내 · 이용 조건 확인";
}

function referralFormId(caseId, referralId = "new") {
  const safe = (value) => Array.from(String(value)).map((char) => /[a-zA-Z0-9-]/.test(char) ? char : `_${char.codePointAt(0).toString(16)}_`).join("");
  return `case-referral-${safe(caseId)}-${safe(referralId)}`;
}

function referralValues(item) {
  return {
    ...(item ? { status: Object.hasOwn(REFERRAL_STATUSES, item.status) ? item.status : "planned" } : { serviceId: "" }),
    contactPerson: String(item?.contactPerson || ""), nextContactDate: referralValidDate(item?.nextContactDate) ? item.nextContactDate : "", note: String(item?.note || ""),
  };
}

function referralDraftSaved(record, draft) {
  if (!draft?.submitted) return false;
  const rows = referralRows(record);
  const matches = (row) => Object.entries(draft.submitted).filter(([key]) => !["requestId", "referralId"].includes(key))
    .every(([key, value]) => String(row[key] ?? "").trim() === String(value ?? "").trim());
  if (draft.referralId) {
    const row = rows.find((item) => item.id === draft.referralId);
    return !!row && matches(row) && (row.updatedAt !== draft.beforeUpdatedAt || (row.history?.length || 0) > draft.beforeHistoryLength);
  }
  return rows.some((row) => !draft.beforeIds.includes(row.id) && matches(row));
}

function referralDraft(record, item) {
  const id = referralFormId(record.id, item?.id);
  const draft = referralDrafts.get(id);
  if (draft && (referralDraftSaved(record, draft) || (typeof dirtyForms !== "undefined" && !dirtyForms.has(id) && !draft.submitting))) {
    referralDrafts.delete(id);
    if (typeof dirtyForms !== "undefined") dirtyForms.delete(id);
    return null;
  }
  return draft || null;
}

function referralSourceMarkup(service) {
  const sources = (service?.sourceIds || []).map((id) => referralCatalog()?.sources?.find((source) => source.id === id)).filter(Boolean);
  return sources.length ? `<div class="referral-sources"><span>안내 근거</span>${sources.map((source) => {
    const url = referralSafeUrl(source.url);
    return url ? `<a href="${referralEscape(url)}" target="_blank" rel="noopener noreferrer">${referralEscape(source.title)} ↗</a>` : `<span>${referralEscape(source.title)}</span>`;
  }).join("")}</div>` : '<p class="referral-muted">연결된 공식 자료 없음</p>';
}

function referralServicePreview(serviceId) {
  const service = referralCatalog()?.services?.find((item) => item.id === serviceId);
  if (!service) return "";
  const available = referralAvailableServices().some((item) => item.id === service.id);
  return `<div class="referral-service-preview"><p class="referral-service-kind">${referralEscape(available ? referralServiceLabel(service) : "종료된 안내 · 다른 안내를 선택하세요")}</p><div class="referral-service-contact"><strong>${referralEscape(referralText(service.organization))}</strong>${referralPhoneMarkup(service.phone)}</div>${service.hours ? `<p>${referralEscape(referralText(service.hours))}</p>` : ""}${service.eligibility ? `<p class="referral-service-eligibility">${referralEscape(referralText(service.eligibility))}</p>` : ""}${referralSourceMarkup(service)}</div>`;
}

function referralCatalogSlot(selected = "") {
  const status = typeof supportCatalogState === "undefined" ? "error" : supportCatalogState.status;
  const services = referralAvailableServices();
  if (status !== "loaded") {
    const failed = status === "error" || typeof loadSupportCatalog !== "function";
    return `<div class="referral-catalog-state" ${failed ? 'role="alert"' : 'role="status"'}><p>${failed ? "기관 안내를 불러오지 못했습니다. 입력한 내용은 유지됩니다." : "연계할 기관 안내를 불러오는 중입니다."}</p>${failed ? '<button class="referral-retry" type="button" data-referral-retry>기관 안내 다시 불러오기</button>' : '<span class="referral-loading" aria-hidden="true"></span>'}</div><select name="serviceId" data-referral-service required disabled aria-label="연계할 지원 안내"><option value="">기관 안내를 불러온 후 선택</option></select>`;
  }
  if (!services.length) return '<div class="referral-catalog-state"><p>현재 선택할 수 있는 안내가 없습니다. 종료된 모집·행사 안내는 제외했습니다.</p><a href="#/staff/support?view=sources">공식 자료에서 확인하기 ↗</a></div><select name="serviceId" data-referral-service required disabled aria-label="연계할 지원 안내"><option value="">선택할 안내 없음</option></select>';
  const expiredSelection = selected && !services.some((item) => item.id === selected);
  return `<select name="serviceId" data-referral-service required aria-label="연계할 지원 안내"><option value="">지원 안내를 선택하세요</option>${expiredSelection ? `<option value="${referralEscape(selected)}" selected disabled>종료된 안내 · 다른 안내를 선택하세요</option>` : ""}${services.map((service) => `<option value="${referralEscape(service.id)}"${selected === service.id ? " selected" : ""}>${referralEscape(referralText(service.title))}${service.status === "reference" ? " (계획·안내)" : ""}</option>`).join("")}</select>`;
}

function referralFields(formId, values, edit = false) {
  return `<div class="referral-form-grid">${edit ? `<label class="referral-field"><span>연계 상태</span><select name="status" id="${referralEscape(formId)}-status" required>${Object.entries(REFERRAL_STATUSES).map(([value, text]) => `<option value="${value}"${values.status === value ? " selected" : ""}>${text}</option>`).join("")}</select></label>` : ""}<label class="referral-field"><span>기관 연락 담당자 <small>선택</small></span><input name="contactPerson" id="${referralEscape(formId)}-person" type="text" maxlength="80" autocomplete="off" value="${referralEscape(values.contactPerson)}"></label><label class="referral-field"><span>다음 연락일 <small>선택</small></span><input name="nextContactDate" id="${referralEscape(formId)}-date" type="date" value="${referralEscape(values.nextContactDate)}"></label></div><label class="referral-field referral-note-field"><span>${edit ? "연락·회신 내용" : "전달할 내용과 확인할 질문"} <small>선택</small></span><textarea name="note" id="${referralEscape(formId)}-note" rows="3" maxlength="800">${referralEscape(values.note)}</textarea></label><p class="referral-error" data-error role="alert" tabindex="-1"></p><div class="referral-form-actions"><span class="referral-unsaved" data-referral-unsaved aria-live="polite"></span><button class="referral-cancel" type="button" data-referral-discard>${edit ? "변경 취소" : "입력 지우기"}</button><button class="button referral-save" type="submit">${edit ? "연락·회신 기록 저장" : "기관 연계 추가"}</button></div>`;
}

function referralHistory(item) {
  const history = Array.isArray(item.history) ? item.history.filter((row) => row && typeof row === "object").slice(-50).reverse() : [];
  if (!history.length) return "";
  return `<details class="referral-history"><summary>변경 기록 <span>${history.length}건</span></summary><ol>${history.map((row) => `<li><div><strong>${referralEscape(REFERRAL_STATUSES[row.status] || "기록 변경")}</strong><span>${referralEscape(referralDate(row.at, true))}</span></div>${row.note ? `<p>${referralEscape(row.note)}</p>` : ""}</li>`).join("")}</ol></details>`;
}

function referralCard(record, item) {
  const service = referralCatalog()?.services?.find((row) => row.id === item.serviceId);
  const formId = referralFormId(record.id, item.id);
  const draft = referralDraft(record, item);
  const values = draft?.values || referralValues(item);
  const due = referralDue(item);
  const status = Object.hasOwn(REFERRAL_STATUSES, item.status) ? item.status : "unknown";
  return `<article class="referral-card${due === "overdue" ? " has-overdue" : ""}" id="referral-card-${referralEscape(item.id)}" data-referral-card="${referralEscape(item.id)}"><div class="referral-card-heading"><div><p class="referral-organization">${referralEscape(referralText(item.organization) || "지원기관 연계")}</p><h3 tabindex="-1">${referralEscape(referralText(service?.title) || "기관 연락·회신 기록")}</h3></div><span class="referral-status referral-status-${status}">${referralEscape(REFERRAL_STATUSES[item.status] || "상태 확인 필요")}</span></div><dl class="referral-card-meta"><div><dt>연락처</dt><dd>${referralPhoneMarkup(item.phone)}</dd></div><div><dt>기관 담당자</dt><dd>${referralEscape(item.contactPerson || "미기록")}</dd></div><div><dt>다음 연락</dt><dd class="referral-due${due ? ` is-${due}` : ""}">${referralEscape(item.nextContactDate ? referralDate(item.nextContactDate) : "미정")}${due === "overdue" ? '<span>연락일 지남</span>' : due === "today" ? '<span>오늘 연락</span>' : !referralIsOpen(item) && item.nextContactDate ? '<span class="referral-muted">종료된 연계</span>' : ""}</dd></div></dl>${item.note ? `<p class="referral-current-note">${referralEscape(item.note)}</p>` : ""}<p class="referral-updated">최근 기록 · ${referralEscape(referralDate(item.updatedAt || item.createdAt, true))}</p><details class="referral-editor"${draft ? " open" : ""}><summary>연락·회신 기록하기 <span aria-hidden="true">＋</span></summary><form id="${referralEscape(formId)}" data-referral-form="update" data-referral-id="${referralEscape(item.id)}" data-referral-case="${referralEscape(record.id)}">${referralFields(formId, values, true)}</form></details>${referralHistory(item)}${service ? `<details class="referral-card-evidence"><summary>연계 안내의 공식 근거</summary>${referralSourceMarkup(service)}</details>` : ""}</article>`;
}

function renderCaseReferrals(record) {
  if (!record || typeof context === "undefined" || !context.isStaff) return "";
  const rows = referralRows(record).sort((a, b) => Number(referralIsOpen(b)) - Number(referralIsOpen(a))
    || (referralIsOpen(a) && referralIsOpen(b) ? String(a.nextContactDate || "9999").localeCompare(String(b.nextContactDate || "9999")) : 0)
    || String(b.updatedAt || "").localeCompare(String(a.updatedAt || "")));
  const active = rows.filter(referralIsOpen).length;
  const overdue = rows.filter((row) => referralDue(row) === "overdue").length;
  const today = rows.filter((row) => referralDue(row) === "today").length;
  const formId = referralFormId(record.id);
  const draft = referralDraft(record, null);
  const values = draft?.values || referralValues(null);
  const headingId = `${formId}-heading`;
  return `<section class="case-referrals" data-case-referrals="${referralEscape(record.id)}" aria-labelledby="${referralEscape(headingId)}"><div class="referral-section-heading"><div><h2 id="${referralEscape(headingId)}" tabindex="-1">기관 연계·회신 기록${rows.length ? ` <span>${rows.length}건</span>` : ""}</h2></div><a class="referral-source-directory" href="#/staff/support?view=sources">공식 지원 자료실 ↗</a></div>${rows.length ? `<div class="referral-overview"><span>진행 중 <strong>${active}</strong></span><span${today ? ' class="is-today"' : ""}>오늘 연락 <strong>${today}</strong></span><span${overdue ? ' class="is-overdue"' : ""}>연락일 지남 <strong>${overdue}</strong></span></div><div class="referral-record-list">${rows.map((item) => referralCard(record, item)).join("")}</div>` : ""}<details class="referral-add"${!rows.length || draft ? " open" : ""}><summary><span><b aria-hidden="true">＋</b> 지원기관 연계 추가</span></summary><form id="${referralEscape(formId)}" data-referral-form="add" data-referral-case="${referralEscape(record.id)}"${draft?.requestId ? ` data-request-id="${referralEscape(draft.requestId)}"` : ""}><div class="referral-field"><label for="${referralEscape(formId)}-service">연계할 지원 안내</label><div data-referral-catalog-slot>${referralCatalogSlot(values.serviceId)}</div></div><div data-referral-preview>${referralServicePreview(values.serviceId)}</div>${referralFields(formId, values)}</form></details></section>`;
}

function referralDirty(form) {
  return typeof dirtyForms !== "undefined" && dirtyForms.has(form.id);
}

function referralStoreDraft(form) {
  const prior = referralDrafts.get(form.id) || {};
  const values = {};
  for (const name of ["serviceId", "status", "contactPerson", "nextContactDate", "note"]) {
    const control = form.elements.namedItem(name);
    if (control) values[name] = String(control.value || "");
  }
  referralDrafts.set(form.id, { ...prior, values, requestId: form.dataset.requestId || prior.requestId || "", referralId: form.dataset.referralId || "" });
  if (typeof dirtyForms !== "undefined") dirtyForms.add(form.id);
  const marker = form.querySelector("[data-referral-unsaved]");
  if (marker) marker.textContent = "저장하지 않은 변경";
  return referralDrafts.get(form.id);
}

function referralFormError(form, message, fieldName = "") {
  const box = form.querySelector("[data-error]");
  if (box) { box.textContent = message; box.focus({ preventScroll: true }); }
  const control = fieldName && form.elements.namedItem(fieldName);
  if (control instanceof HTMLElement) { control.setAttribute("aria-invalid", "true"); control.focus(); }
}

function referralHydrate(root) {
  const form = root.querySelector('[data-referral-form="add"]');
  if (!form || form.dataset.referralSaving === "1") return;
  const slot = form.querySelector("[data-referral-catalog-slot]");
  const select = form.querySelector("[data-referral-service]");
  const selected = select?.value || referralDrafts.get(form.id)?.values?.serviceId || "";
  const active = document.activeElement;
  const refocus = !!active?.matches?.("[data-referral-retry], [data-referral-service]") && form.contains(active);
  if (slot) slot.innerHTML = referralCatalogSlot(selected);
  const current = form.querySelector("[data-referral-service]");
  if (current) current.id = `${form.id}-service`;
  const preview = form.querySelector("[data-referral-preview]");
  if (preview) preview.innerHTML = referralServicePreview(selected);
  const submit = form.querySelector('button[type="submit"]');
  if (submit) submit.disabled = !referralAvailableServices().length || !referralCatalog();
  if (refocus) (current?.disabled ? form.querySelector("[data-referral-retry]") : current)?.focus();
}

function referralLoad(root, retry = false) {
  if (typeof loadSupportCatalog !== "function") { referralHydrate(root); return; }
  if (root.dataset.referralLoading === "1") return;
  root.dataset.referralLoading = "1";
  const caseId = root.dataset.caseReferrals;
  const path = typeof context === "undefined" ? "" : context.path;
  const focusAfterLoad = retry && !!document.activeElement?.matches?.("[data-referral-retry]");
  Promise.resolve(loadSupportCatalog({ retry })).then(() => {
    if (!root.isConnected || typeof context === "undefined" || !context.isStaff || context.caseId !== caseId || context.path !== path) return;
    // Unrelated inputs may be dirty. Update the catalog area without replacing them.
    const anyDirty = typeof dirtyForms !== "undefined" && dirtyForms.size;
    const focusedForm = document.activeElement?.closest?.("form");
    if (!anyDirty && !focusedForm && !focusAfterLoad && typeof render === "function") render(false);
    else {
      referralHydrate(root);
      if (focusAfterLoad) {
        const select = root.querySelector("[data-referral-service]");
        (select && !select.disabled ? select : root.querySelector("[data-referral-retry]"))?.focus();
      }
    }
  }).catch(() => {
    if (root.isConnected) referralHydrate(root);
  }).finally(() => { delete root.dataset.referralLoading; });
  referralHydrate(root);
}

async function referralSubmit(form, button) {
  if (form.dataset.referralSaving === "1") return;
  if (typeof context === "undefined" || !context.isStaff || form.dataset.referralCase !== context.caseId || typeof currentRecord !== "function" || typeof advanceCase !== "function") {
    referralFormError(form, "담당자 로그인과 현재 상담을 확인한 후 다시 시도해 주세요."); return;
  }
  const record = currentRecord();
  if (!record || record.id !== form.dataset.referralCase) return;
  if (!form.reportValidity()) return;
  const data = Object.fromEntries(new FormData(form));
  const isAdd = form.dataset.referralForm === "add";
  const fields = { contactPerson: String(data.contactPerson || "").trim(), nextContactDate: String(data.nextContactDate || ""), note: String(data.note || "").trim() };
  if (Array.from(fields.contactPerson).length > 80) { referralFormError(form, "기관 담당자 이름은 80자 이내로 입력해 주세요.", "contactPerson"); return; }
  if (Array.from(fields.note).length > 800) { referralFormError(form, "연락·회신 내용은 800자 이내로 입력해 주세요.", "note"); return; }
  if (fields.nextContactDate && !referralValidDate(fields.nextContactDate)) { referralFormError(form, "다음 연락일을 올바른 날짜로 입력해 주세요.", "nextContactDate"); return; }
  if (isAdd) {
    const service = referralAvailableServices().find((item) => item.id === data.serviceId);
    if (!service) { referralFormError(form, "종료되지 않은 지원 안내를 선택해 주세요.", "serviceId"); return; }
    if (!form.dataset.requestId) {
      try { form.dataset.requestId = crypto.randomUUID(); }
      catch { referralFormError(form, "요청 식별자를 만들지 못했습니다. 페이지를 다시 열어 주세요."); return; }
    }
    fields.serviceId = service.id; fields.requestId = form.dataset.requestId;
  } else {
    if (!Object.hasOwn(REFERRAL_STATUSES, data.status) || !referralRows(record).some((item) => item.id === form.dataset.referralId)) { referralFormError(form, "연계 기록과 상태를 확인한 후 다시 시도해 주세요."); return; }
    fields.status = data.status; fields.referralId = form.dataset.referralId;
    if (["resolved", "unavailable"].includes(fields.status)) fields.nextContactDate = "";
  }
  const draft = referralStoreDraft(form);
  const before = referralRows(record).find((item) => item.id === form.dataset.referralId);
  Object.assign(draft, { submitting: true, submitted: { ...fields }, beforeIds: referralRows(record).map((item) => item.id), beforeUpdatedAt: before?.updatedAt, beforeHistoryLength: before?.history?.length || 0 });
  const controls = [...form.querySelectorAll("input,select,textarea,button")].map((control) => [control, control.disabled]);
  const originalButtonText = button.textContent;
  controls.forEach(([control]) => { control.disabled = true; });
  form.dataset.referralSaving = "1"; form.setAttribute("aria-busy", "true"); button.textContent = "저장 중…";
  const error = form.querySelector("[data-error]"); if (error) error.textContent = "";
  try {
    await advanceCase(isAdd ? "add-referral" : "update-referral", button, fields, form);
    if (typeof context !== "undefined" && context.isStaff && context.caseId === record.id && referralDraftSaved(currentRecord(), draft)) {
      referralDrafts.delete(form.id);
      if (typeof dirtyForms !== "undefined") dirtyForms.delete(form.id);
    }
  } catch (error) {
    if (form.isConnected) referralFormError(form, error?.message || "연계 기록을 저장하지 못했습니다. 입력을 확인하고 다시 저장해 주세요.");
  } finally {
    draft.submitting = false;
    if (form.isConnected) {
      delete form.dataset.referralSaving; form.removeAttribute("aria-busy");
      controls.forEach(([control, disabled]) => { control.disabled = disabled; }); button.textContent = originalButtonText;
      if (isAdd) referralHydrate(form.closest("[data-case-referrals]"));
      if (error?.textContent) error.focus({ preventScroll: true });
    }
  }
}

function initReferralExperience() {
  if (typeof context === "undefined" || !context.isStaff) return;
  for (const root of document.querySelectorAll("[data-case-referrals]")) {
    if (root.dataset.caseReferrals !== context.caseId) continue;
    for (const form of root.querySelectorAll("[data-referral-form]")) {
      if (typeof trackedForms !== "undefined") trackedForms.add(form.id);
      const marker = form.querySelector("[data-referral-unsaved]");
      if (marker && referralDirty(form)) marker.textContent = "저장하지 않은 변경";
      const select = form.querySelector("[data-referral-service]"); if (select) select.id = `${form.id}-service`;
    }
    if (!referralBoundRoots.has(root)) {
      referralBoundRoots.add(root);
      root.addEventListener("submit", (event) => {
        const form = event.target.closest?.("[data-referral-form]");
        if (!(form instanceof HTMLFormElement) || !root.contains(form)) return;
        event.preventDefault(); event.stopPropagation();
        const button = event.submitter || form.querySelector('button[type="submit"]');
        if (button) void referralSubmit(form, button);
      });
      const remember = (event) => {
        const field = event.target; const form = field.form;
        if (!form?.matches("[data-referral-form]") || form.dataset.referralSaving === "1") return;
        if (field.name === "status" && ["resolved", "unavailable"].includes(field.value)) {
          const date = form.elements.namedItem("nextContactDate"); if (date) date.value = "";
        }
        referralStoreDraft(form);
        const box = form.querySelector("[data-error]"); if (box) box.textContent = "";
        field.removeAttribute?.("aria-invalid");
        if (field.matches("[data-referral-service]")) form.querySelector("[data-referral-preview]").innerHTML = referralServicePreview(field.value);
      };
      root.addEventListener("input", remember); root.addEventListener("change", remember);
      root.addEventListener("click", (event) => {
        const retry = event.target.closest?.("[data-referral-retry]");
        if (retry) { event.preventDefault(); event.stopPropagation(); referralLoad(root, true); return; }
        const cancel = event.target.closest?.("[data-referral-discard]");
        const form = cancel?.closest("[data-referral-form]");
        if (!form || form.dataset.referralSaving === "1") return;
        event.preventDefault(); event.stopPropagation();
        referralDrafts.delete(form.id); if (typeof dirtyForms !== "undefined") dirtyForms.delete(form.id);
        form.reset();
        const saved = form.dataset.referralForm === "update" && typeof currentRecord === "function"
          ? referralRows(currentRecord()).find((row) => row.id === form.dataset.referralId) : null;
        for (const [name, value] of Object.entries(referralValues(saved))) {
          const control = form.elements.namedItem(name); if (control) control.value = value;
        }
        const box = form.querySelector("[data-error]"); if (box) box.textContent = "";
        for (const field of form.querySelectorAll("[aria-invalid]")) field.removeAttribute("aria-invalid");
        const marker = form.querySelector("[data-referral-unsaved]"); if (marker) marker.textContent = "";
        if (form.dataset.referralForm === "add") {
          delete form.dataset.requestId; referralHydrate(root); form.querySelector("[data-referral-service]")?.focus();
        } else {
          const details = form.closest("details"); if (details) { details.open = false; details.querySelector("summary")?.focus(); }
        }
      });
    }
    const targetId = typeof readRoute === "function" ? readRoute().params?.get("referral") : "";
    if (targetId && root.dataset.referralFocused !== targetId && root.dataset.referralFocusPending !== targetId) {
      root.dataset.referralFocusPending = targetId;
      // The app focuses h1 at the end of a navigation render. Apply the specific
      // referral target afterwards so keyboard focus stays with the linked task.
      requestAnimationFrame(() => {
        delete root.dataset.referralFocusPending;
        if (!root.isConnected || root.dataset.referralFocused === targetId
          || typeof context === "undefined" || !context.isStaff || context.caseId !== root.dataset.caseReferrals) return;
        const card = document.getElementById("referral-card-" + targetId);
        if (card && root.contains(card)) {
          root.dataset.referralFocused = targetId;
          card.scrollIntoView({ block: "center", behavior: "auto" });
          card.querySelector("h3")?.focus({ preventScroll: true });
        }
      });
    }
    const state = typeof supportCatalogState === "undefined" ? null : supportCatalogState;
    if (!state || ["idle", "loading"].includes(state.status)) referralLoad(root);
    else referralHydrate(root);
  }
}
