let staffDemoWorkspace = null;
const staffDemoActor = "대회 시연";

function startStaffDemoWorkspace() {
  staffDemoWorkspace = { database: createStaffDemoWorkspace(), revision: 1 };
}

function endStaffDemoWorkspace() {
  staffDemoWorkspace = null;
}

function staffDemoError(message, status = 422) {
  const error = new Error(message);
  error.status = status;
  throw error;
}

function staffDemoHistory(record, kind, detail = "", extra = {}) {
  record.history.push({ kind, detail, ...extra, at: new Date().toISOString(), actor: staffDemoActor });
}

function staffDemoManage(database, body) {
  const keys = ["assigned", "due", "priority", "nextAction"];
  const changes = Object.entries(body.changes || {});
  if (!Array.isArray(body.caseIds) || !body.caseIds.length || !changes.length
    || changes.some(([key, value]) => !keys.includes(key) || typeof value !== "string")
    || (changes.some(([key]) => key === "due") && body.changes.due && !referralValidDate(body.changes.due))
    || (changes.some(([key]) => key === "priority") && !["high", "normal", "low"].includes(body.changes.priority))) {
    return staffDemoError("변경할 운영 정보를 확인해 주세요.");
  }
  const records = [...new Set(body.caseIds)].map(id => database.cases.find(record => record.id === id));
  if (records.some(record => !record)) return staffDemoError("선택한 상담을 찾을 수 없습니다.", 404);
  const changedIds = [];
  for (const record of records) {
    const updates = changes.filter(([key, value]) => (record[key] || (key === "priority" ? "normal" : "")) !== value.trim());
    if (!updates.length) continue;
    Object.assign(record, Object.fromEntries(updates.map(([key, value]) => [key, value.trim()])));
    staffDemoHistory(record, "operationsUpdated", "운영 정보 수정");
    changedIds.push(record.id);
  }
  return { records, changedIds, unchangedIds: records.map(({ id }) => id).filter(id => !changedIds.includes(id)) };
}

function staffDemoReferral(record, body) {
  const fields = { contactPerson: String(body.contactPerson ?? "").trim(),
    nextContactDate: body.nextContactDate || "", note: String(body.note ?? "").trim() };
  if (fields.nextContactDate && !referralValidDate(fields.nextContactDate)) {
    return staffDemoError("다음 연락일을 확인해 주세요.");
  }
  record.referrals ??= [];
  const at = new Date().toISOString();
  let entry;
  if (body.action === "add-referral") {
    const service = referralAvailableServices().find(({ id }) => id === body.serviceId);
    if (!service) return staffDemoError("연계할 기관을 선택해 주세요.");
    entry = { id: crypto.randomUUID(), serviceId: service.id, organization: referralText(service.organization),
      phone: "", clientRequest: body.requestId, createdAt: at, history: [], status: "planned" };
    record.referrals.push(entry);
  } else {
    entry = record.referrals.find(({ id }) => id === body.referralId);
    if (!entry) return staffDemoError("기관 연계 기록을 찾을 수 없습니다.", 404);
    if (!Object.hasOwn(REFERRAL_STATUSES, body.status)) return staffDemoError("기관 연계 상태를 확인해 주세요.");
    entry.status = body.status;
    if (!referralIsOpen(entry)) fields.nextContactDate = "";
  }
  Object.assign(entry, fields, { updatedAt: at });
  entry.history.push({ at, status: entry.status, note: fields.note, actor: staffDemoActor });
  staffDemoHistory(record, body.action === "add-referral" ? "referralAdded" : "referralUpdated", entry.organization);
}

function staffDemoContact(record, body) {
  const labels = { connected: "연결됨", no_answer: "연결 안 됨", waiting: "회신 대기" };
  const { outcome, requestId, nextCheckDate = "", referralId = "" } = body;
  if (!Object.hasOwn(labels, outcome) || typeof requestId !== "string"
    || (nextCheckDate ? !referralValidDate(nextCheckDate) || nextCheckDate < referralToday() : outcome !== "connected")) {
    return staffDemoError("연락 결과와 다음 확인일을 입력해 주세요.");
  }
  if (referralId) {
    const referral = referralRows(record).find(({ id }) => id === referralId);
    if (!referral || !referralIsOpen(referral)) return staffDemoError("진행 중인 기관 연계 기록을 선택해 주세요.");
    referral.nextContactDate = nextCheckDate;
  }
  record.contactLog ??= [];
  record.contactLog.push({ id: requestId, outcome, nextCheckDate, referralId, note: String(body.note ?? "").trim(),
    at: new Date().toISOString(), actor: staffDemoActor });
  staffDemoHistory(record, "contactRecorded", `${referralId ? "기관" : "이용자"} 연락 · ${labels[outcome]}`, { contactId: requestId });
}

function staffDemoMoveFollowUp(record, body) {
  const { checkedOn, movedInOn = null, residence, returnTrip, housingCost = null, commuteCost = null } = body;
  if (record.stage !== "complete" || !referralValidDate(checkedOn) || checkedOn > referralToday()
    || (movedInOn !== null && (!referralValidDate(movedInOn) || movedInOn > checkedOn))
    || !["staying", "moved-out", "unconfirmed"].includes(residence)
    || !["available", "limited", "unavailable", "unconfirmed"].includes(returnTrip)
    || ![housingCost, commuteCost].every(value => value === null || (Number.isSafeInteger(value) && value >= 0))) {
    return staffDemoError("확인일, 실제 입주일과 월 비용을 확인해 주세요.");
  }
  record.moveFollowUp = { checkedOn, movedInOn, residence, returnTrip, housingCost, commuteCost,
    recordedAt: new Date().toISOString() };
  staffDemoHistory(record, "moveFollowUpSaved");
}

const staffDemoStages = {
  "confirm-intake": ["received", "waiting", "intakeConfirmed"],
  "finish-ai-review": ["reviewing", "preparing", "aiReviewed"],
  "prepare-visit": ["preparing", "visitReady", "docsPrepared"],
  "schedule-visit": ["visitReady", "visit", "visit"],
  "confirm-contract": ["visit", "docs", "contract"],
  "record-submission": ["docs", "submitted", "submitted"],
  "confirm-move": ["submitted", "complete", "complete"],
};

function staffDemoAdvance(record, database, body) {
  const { action } = body;
  if (action === "select-housing") {
    const placement = canChooseHousing(record) && eligiblePlacement(record, database, body.homeId, body.transitId);
    if (!placement) return staffDemoError("임대와 왕복 통근 조건을 충족하는 조합을 선택해 주세요.");
    const offer = housingSnapshot(placement);
    record.offers = [offer, ...record.offers.filter(item => item.homeId !== offer.homeId || item.transitId !== offer.transitId)];
    Object.assign(record, { homeId: offer.homeId, transitId: offer.transitId, stage: "reviewing", waitReason: "" });
    staffDemoHistory(record, "housingSelected", placement.home.name);
    return;
  }
  if (!Object.hasOwn(staffDemoStages, action)) return staffDemoError("이 기능은 시연 업무함에서 제공하지 않습니다.", 403);
  const [from, to, kind] = staffDemoStages[action];
  if (record.stage !== from) return staffDemoError("상담의 현재 단계를 확인해 주세요.");
  if (["finish-ai-review", "prepare-visit", "schedule-visit", "confirm-contract"].includes(action)
    && !eligiblePlacement(record, database)) return staffDemoError("주택과 통근편을 확인해 주세요.");
  if (action === "prepare-visit" || action === "record-submission") {
    const checked = Array.isArray(body.checked) ? Object.keys(DOC_ITEMS).filter(key => body.checked.includes(key)) : [];
    const { draft } = record.docs;
    if (checked.length !== Object.keys(DOC_ITEMS).length || !draft?.housingText?.trim()
      || !draft?.terms?.trim() || !referralValidDate(draft.plannedDate)) return staffDemoError("서류 초안과 준비 항목을 확인해 주세요.");
    const result = typeof body.outcome === "string" ? body.outcome.trim() : "";
    if (action === "record-submission" && !result) return staffDemoError("제출 결과를 입력해 주세요.");
    Object.assign(record.docs, { checked, requested: [], ...(result && { result }) });
  }
  if (action === "schedule-visit") {
    if (!referralValidDate(body.date) || !Object.hasOwn(VISIT_SLOTS, body.slot)) return staffDemoError("방문 날짜와 시간대를 확인해 주세요.");
    Object.assign(record, { visitDate: body.date, visitTime: body.slot });
  }
  record.stage = to;
  staffDemoHistory(record, kind);
}

function staffDemoSave(session, database, fields = {}) {
  session.database = database;
  session.revision += 1;
  return structuredClone({ ...fields, revision: session.revision });
}

function staffDemoRegister(session, body) {
  const database = structuredClone(session.database);
  const matching = body.action === "start-matching-demo";
  const requestKey = matching ? "demoRequest" : "fieldRequest";
  if (typeof body.requestId !== "string" || !body.requestId) return staffDemoError("등록 요청을 다시 확인해 주세요.");
  const saved = database.cases.find(record => record[requestKey] === body.requestId);
  if (saved) return { id: saved.id };
  const dateIn = days => new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
  const fields = matching ? {
    alias: "장항산단 주간근무 2인", assigned: "매칭 시연", locale: "ko", area: "janghang",
    people: 2, budget: 450000, moveIn: dateIn(21), moveOut: dateIn(201),
    workFrom: "08:30", workTo: "17:30", notes: "월 부담 45만원 이하, 퇴근 후 빠른 귀가 희망",
  } : body.fields;
  const safeText = (value, limit) => typeof value === "string" ? value.trim().slice(0, limit) : "";
  if (!fields || !safeText(fields.alias, 30) || !Object.hasOwn(WORK_AREAS, fields.area)
    || !Object.hasOwn(DORTORY_LOCALES, fields.locale) || !referralValidDate(fields.moveIn) || !referralValidDate(fields.moveOut)
    || fields.moveIn >= fields.moveOut || ![fields.workFrom, fields.workTo].every(value => /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value))
    || fields.workFrom === fields.workTo || !Number.isInteger(Number(fields.people)) || Number(fields.people) < 1
    || Number(fields.people) > 12 || !Number.isInteger(Number(fields.budget)) || Number(fields.budget) < 1
    || (!matching && fields.consent !== "on")) return staffDemoError("현장 상담 입력 항목을 확인해 주세요.");
  const id = matching ? `DEMO-${database.cases.filter(record => record.channel === "demo").length + 1}`
    : `SC-${String(database.nextCase++).padStart(3, "0")}`;
  const record = newCase(id, {
    alias: safeText(fields.alias, 30), assigned: matching ? fields.assigned : "", locale: fields.locale, area: fields.area,
    people: Number(fields.people), budget: Number(fields.budget), moveIn: fields.moveIn, moveOut: fields.moveOut,
    workFrom: fields.workFrom, workTo: fields.workTo, notes: safeText(fields.notes, 280),
    contact: fields.contact === "message" ? "message" : "onsite", [requestKey]: body.requestId,
    ...(matching ? { channel: "demo", stage: "waiting" } : { channel: "field", pin: caseAccessCode() }),
  });
  record.history[0].actor = staffDemoActor;
  if (matching) staffDemoHistory(record, "intakeConfirmed");
  database.cases.unshift(record);
  return staffDemoSave(session, database, { id });
}

async function requestStaffDemo(path, options = {}) {
  const session = staffDemoWorkspace;
  if (!session) return staffDemoError("시연 업무함을 먼저 열어 주세요.", 403);
  const { method = "GET" } = options;
  const endpoint = new URL(path, "https://dortory-demo.invalid").pathname;
  if (method === "GET") {
    if (endpoint === "/api/admin/session") return { authenticated: false, allowed: true, active: true, email: staffDemoActor };
    if (endpoint === "/api/admin/google") return { enabled: false, configured: false, connected: false, canManage: false };
    if (endpoint === "/api/admin/mail") return { connected: false, email: "" };
    if (endpoint === "/api/admin/logs") return { rows: [], next: null };
    if (endpoint === "/api/workspace") return structuredClone(session);
  }
  if (endpoint !== "/api/workspace" || !["PUT", "POST"].includes(method)) {
    return staffDemoError("이 기능은 시연 업무함에서 제공하지 않습니다.", 403);
  }

  let body;
  try { body = JSON.parse(options.body || "{}"); }
  catch { return staffDemoError("시연 요청 형식을 확인해 주세요.", 400); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return staffDemoError("시연 요청을 확인해 주세요.", 400);
  if (method === "POST" && (!Object.hasOwn(body, "action") || body.action === "start-matching-demo")) {
    return staffDemoRegister(session, body);
  }
  if (body.revision !== session.revision) return staffDemoError("업무함을 새로 열고 다시 시도해 주세요.", 409);
  if (method === "PUT") {
    if (body.database?.nextCase !== session.database.nextCase
      || !["cases", "homes", "transits"].every(key => Array.isArray(body.database?.[key]))) return staffDemoError("저장할 대장을 확인해 주세요.");
    return staffDemoSave(session, body.database);
  }
  const database = structuredClone(session.database);
  if (body.action === "manage-cases") {
    const result = staffDemoManage(database, body);
    return result.changedIds.length ? staffDemoSave(session, database, result) : structuredClone({ ...result, revision: session.revision });
  }
  const record = database.cases.find(({ id }) => id === body.id);
  if (!record) return staffDemoError("시연 상담 상세에서 이 작업을 시작해 주세요.", 404);
  if (body.action === "record-contact" && record.contactLog?.some(entry => entry.id === body.requestId)) {
    return structuredClone({ record, revision: session.revision, replayed: true });
  }
  switch (body.action) {
    case "add-referral":
    case "update-referral":
      staffDemoReferral(record, body);
      break;
    case "record-contact":
      staffDemoContact(record, body);
      break;
    case "save-move-follow-up":
      staffDemoMoveFollowUp(record, body);
      break;
    default:
      staffDemoAdvance(record, database, body);
  }
  return staffDemoSave(session, database, { record });
}
