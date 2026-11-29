// These are staff-maintained follow-up records. A recorded status does not
// claim that an outside organization has received or accepted a referral.
const REFERRAL_TRACKING_STATUSES = new Set(["planned", "contacted", "in_progress", "resolved", "unavailable"]);

function referralTrackingDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + "T00:00:00.000Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function referralTrackingText(value, maximum) {
  return typeof value === "string" && value.length <= maximum * 2 && Array.from(value).length <= maximum;
}

function referralTrackingFields(body) {
  const fields = {};
  for (const [key, maximum] of [["contactPerson", 80], ["note", 800]]) {
    if (!Object.hasOwn(body, key)) continue;
    if (!referralTrackingText(body[key], maximum)) return { error: key === "note"
      ? "상담 기록은 800자 이내로 입력해 주세요."
      : "기관 담당자 이름은 80자 이내로 입력해 주세요." };
    fields[key] = body[key].trim();
  }
  if (Object.hasOwn(body, "nextContactDate")) {
    if (body.nextContactDate !== "" && !referralTrackingDate(body.nextContactDate)) {
      return { error: "다음 확인일을 실제 달력 날짜로 입력해 주세요." };
    }
    // Past dates are intentional: an overdue follow-up must remain visible.
    fields.nextContactDate = body.nextContactDate;
  }
  return { fields };
}

function referralTrackingActor(actor) {
  const value = typeof actor === "string" ? actor : actor?.label || actor?.name || actor?.email || actor?.id;
  return referralTrackingText(value, 200) && value.trim() ? value.trim() : "";
}

function referralTrackingTime(previous) {
  const priorTimes = [previous?.updatedAt, ...(Array.isArray(previous?.history) ? previous.history.map(event => event?.at) : [])]
    .map(value => typeof value === "string" ? Date.parse(value) : NaN).filter(Number.isFinite);
  return new Date(Math.max(Date.now(), ...priorTimes)).toISOString();
}

function referralTrackingServices() {
  if (typeof SUPPORT_SERVICES === "undefined") return [];
  return Array.isArray(SUPPORT_SERVICES) ? SUPPORT_SERVICES : Array.isArray(SUPPORT_SERVICES?.services) ? SUPPORT_SERVICES.services : [];
}

function referralTrackingRequestId(body) {
  if (!Object.hasOwn(body, "requestId")) return "";
  return typeof body.requestId === "string"
    && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.requestId)
    ? body.requestId.toLowerCase() : null;
}

function referralTrackingRequestSignature(body, fields) {
  return JSON.stringify({
    serviceId: body.serviceId, contactPerson: fields.contactPerson || "",
    nextContactDate: fields.nextContactDate || "", note: fields.note || "",
  });
}

// This can be checked by the authenticated caller before incrementing the
// workspace revision or appending a case-level event on an add retry.
function referralReplay(record, body) {
  if (!body || typeof body !== "object" || Array.isArray(body) || body.action !== "add-referral"
    || !Array.isArray(record?.referrals)) return false;
  const requestId = referralTrackingRequestId(body);
  if (!requestId || typeof body.serviceId !== "string") return false;
  const validated = referralTrackingFields(body);
  if (validated.error) return false;
  const previous = record.referrals.find(item => item?.clientRequest === requestId);
  return Boolean(previous && previous.requestSignature === referralTrackingRequestSignature(body, validated.fields));
}

function applyReferralCommand(record, body, actor) {
  if (!record || typeof record !== "object" || Array.isArray(record)
    || !body || typeof body !== "object" || Array.isArray(body)) return "기관 연계 기록 요청을 확인해 주세요.";
  if (!["add-referral", "update-referral"].includes(body.action)) return "지원하지 않는 기관 연계 작업입니다.";
  const referrals = record.referrals == null ? [] : record.referrals;
  if (!Array.isArray(referrals)) return "기관 연계 기록 형식을 확인해 주세요.";
  const validated = referralTrackingFields(body);
  if (validated.error) return validated.error;
  const actorLabel = referralTrackingActor(actor);

  if (body.action === "add-referral") {
    const requestId = referralTrackingRequestId(body);
    if (requestId === null) return "기관 연계 요청번호를 확인해 주세요.";
    if (typeof body.serviceId !== "string" || !/^[a-zA-Z0-9_-]{1,100}$/.test(body.serviceId)) {
      return "공식 안내에서 연계할 기관을 선택해 주세요.";
    }
    const requestSignature = referralTrackingRequestSignature(body, validated.fields);
    const previousRequest = requestId && referrals.find(item => item?.clientRequest === requestId);
    if (previousRequest) return previousRequest.requestSignature === requestSignature ? ""
      : "같은 요청번호로 다른 내용을 저장할 수 없습니다. 내용을 확인하고 새 요청으로 등록해 주세요.";
    if (referrals.length >= 30) return "기관 연계 기록은 상담별 최대 30개까지 등록할 수 있습니다.";
    const service = referralTrackingServices().find(entry => entry?.id === body.serviceId);
    if (!service) return "선택한 기관 안내를 찾을 수 없습니다. 공식 안내를 다시 확인해 주세요.";
    const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" }).format(new Date());
    if (service.status === "closed" || [service.validUntil, service.applicationUntil]
      .some(date => referralTrackingDate(date) && date < today)) {
      return "종료된 안내에는 새 연계 기록을 만들 수 없습니다. 현재 운영기관이나 새 안내를 확인해 주세요.";
    }
    const organization = typeof service.organization === "string" ? service.organization
      : service.organization?.ko || service.organization?.en;
    if (typeof organization !== "string" || !organization.trim()) return "공식 안내의 기관명을 확인해 주세요.";
    const at = referralTrackingTime();
    const note = validated.fields.note || "";
    const item = {
      id: crypto.randomUUID(), serviceId: service.id, organization: organization.trim(),
      phone: typeof service.phone === "string" ? service.phone : "", status: "planned",
      contactPerson: validated.fields.contactPerson || "", nextContactDate: validated.fields.nextContactDate || "",
      note, createdAt: at, updatedAt: at,
      history: [{ at, status: "planned", note, ...(actorLabel ? { actor: actorLabel } : {}) }],
      ...(requestId ? { clientRequest: requestId, requestSignature } : {}),
    };
    // Do not read organization, phone, status, IDs, timestamps or history from
    // the request. Only reviewed catalog data and server values are authoritative.
    record.referrals = [...referrals, item];
    return "";
  }

  if (typeof body.referralId !== "string" || !body.referralId) return "변경할 기관 연계 기록을 선택해 주세요.";
  const index = referrals.findIndex(item => item?.id === body.referralId);
  if (index < 0) return "기관 연계 기록을 찾을 수 없습니다. 최신 상담 기록을 다시 열어 주세요.";
  const previous = referrals[index];
  if (Object.hasOwn(body, "status")) {
    if (typeof body.status !== "string" || !REFERRAL_TRACKING_STATUSES.has(body.status)) return "기관 연계 처리 상태를 확인해 주세요.";
    validated.fields.status = body.status;
  }
  if (!Object.keys(validated.fields).length) return "변경할 상태나 상담 기록을 입력해 주세요.";
  const status = validated.fields.status || previous.status;
  if (!REFERRAL_TRACKING_STATUSES.has(status)) return "기존 기관 연계 처리 상태를 확인해 주세요.";
  if (Object.hasOwn(previous, "history") && !Array.isArray(previous.history)) return "기관 연계 이력 형식을 확인해 주세요.";
  if (["resolved", "unavailable"].includes(status)) validated.fields.nextContactDate = "";
  const at = referralTrackingTime(previous);
  const item = { ...previous, ...validated.fields, updatedAt: at };
  item.history = [...(previous.history || []).slice(-49), {
    at, status, note: item.note || "", ...(actorLabel ? { actor: actorLabel } : {}),
  }];
  record.referrals = referrals.map((entry, position) => position === index ? item : entry);
  return "";
}
