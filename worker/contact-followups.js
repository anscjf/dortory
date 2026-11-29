// Staff record their own contact attempts. This does not send a message or
// represent an outside agency's response, acceptance or service eligibility.
function contactFollowupValidate(body) {
  if (!body || typeof body !== "object" || Array.isArray(body) || body.action !== "record-contact"
    || typeof body.id !== "string" || !/^[a-zA-Z0-9_-]{1,100}$/.test(body.id)
    || !Number.isSafeInteger(body.revision) || body.revision < 0) {
    return { error: "연락을 기록할 상담과 변경 기준을 확인해 주세요." };
  }
  const requestId = referralTrackingRequestId(body);
  if (!requestId) return { error: "연락 기록 요청번호를 확인해 주세요." };
  if (!["connected", "no_answer", "waiting"].includes(body.outcome)) return { error: "연락 결과를 선택해 주세요." };
  if (body.nextCheckDate !== "" && !referralTrackingDate(body.nextCheckDate)) {
    return { error: "다음 확인일을 실제 달력 날짜로 입력해 주세요." };
  }
  if (body.nextCheckDate === "" && body.outcome !== "connected") {
    return { error: "연결되지 않았거나 회신을 기다릴 때는 다음 확인일을 입력해 주세요." };
  }
  const note = Object.hasOwn(body, "note") ? body.note : "";
  if (!referralTrackingText(note, 500)) return { error: "연락 메모는 500자 이내로 입력해 주세요." };
  const referralId = Object.hasOwn(body, "referralId") ? body.referralId : "";
  if (typeof referralId !== "string" || referralId && !/^[a-zA-Z0-9_-]{1,100}$/.test(referralId)) {
    return { error: "연락할 기관 연계 기록을 확인해 주세요." };
  }
  return { requestId, fields: { referralId, outcome: body.outcome, nextCheckDate: body.nextCheckDate, note: note.trim() } };
}

function contactFollowupMatches(entry, fields) {
  return ["referralId", "outcome", "nextCheckDate", "note"].every(key => (entry[key] ?? "") === fields[key]);
}

function contactFollowupTimestamp(record) {
  const previous = [...(record.history || []), ...(record.contactLog || [])]
    .map(entry => typeof entry?.at === "string" ? Date.parse(entry.at) : NaN).filter(Number.isFinite);
  return new Date(Math.max(Date.now(), ...previous)).toISOString();
}

async function runContactFollowupCommand(body, request, env) {
  const validated = contactFollowupValidate(body);
  if (validated.error) return json({ error: validated.error }, 400);
  const { requestId, fields } = validated;
  const saved = await readOperations(env.DB);
  if (!saved || !Array.isArray(saved.database?.cases)) return json({ error: "운영 대장을 열 수 없습니다." }, 503);
  const record = saved.database.cases.find(item => item.id === body.id);
  if (!record) return json({ error: "상담을 찾을 수 없습니다." }, 404);
  if (record.contactLog !== undefined && !Array.isArray(record.contactLog)) {
    return json({ error: "연락 기록 형식을 확인하고 최신 상담을 다시 열어 주세요." }, 409);
  }
  const duplicate = saved.database.cases.flatMap(item => (Array.isArray(item.contactLog) ? item.contactLog : [])
    .filter(entry => entry?.id === requestId).map(entry => ({ caseId: item.id, entry })));
  if (duplicate.length) {
    if (duplicate.length === 1 && duplicate[0].caseId === body.id && contactFollowupMatches(duplicate[0].entry, fields)) {
      // Replay before date, revision or agency-state checks: a saved attempt
      // remains the same request after midnight or after the agency closes.
      return json({ record, revision: saved.revision, replayed: true });
    }
    return json({ error: "같은 요청번호로 다른 연락 내용을 저장할 수 없습니다." }, 409);
  }
  if (saved.revision !== body.revision) return json({ error: "상담이 변경됐습니다. 최신 업무함을 다시 열어 주세요." }, 409);
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" }).format(new Date());
  if (fields.nextCheckDate && fields.nextCheckDate < today) return json({ error: "다음 확인일은 오늘 또는 이후 날짜로 입력해 주세요." }, 400);
  if (record.history !== undefined && !Array.isArray(record.history)) return json({ error: "상담 이력을 확인해 주세요." }, 409);
  if (fields.referralId) {
    const referral = Array.isArray(record.referrals) && record.referrals.find(entry => entry?.id === fields.referralId);
    if (!referral) return json({ error: "기관 연계 기록을 찾을 수 없습니다." }, 404);
    if (!["planned", "contacted", "in_progress"].includes(referral.status)) {
      return json({ error: "종료된 기관 연계에는 새 연락을 기록할 수 없습니다. 연계 상태를 먼저 확인해 주세요." }, 409);
    }
  }
  const database = structuredClone(saved.database);
  const target = database.cases.find(item => item.id === body.id);
  const user = identity(request);
  const actor = user?.email || user?.id || "관리자";
  if (fields.referralId) {
    const error = applyReferralCommand(target, { action: "update-referral", referralId: fields.referralId,
      nextContactDate: fields.nextCheckDate }, actor);
    if (error) return json({ error }, 409);
  }
  const at = contactFollowupTimestamp(record);
  target.contactLog = [...(target.contactLog || []), { id: requestId, ...fields, at, actor }];
  const labels = { connected: "연결됨", no_answer: "연결 안 됨", waiting: "회신 대기" };
  target.history = [...(target.history || []), { kind: "contactRecorded", contactId: requestId, actor, at,
    detail: `${fields.referralId ? "기관" : "이용자"} 연락 · ${labels[fields.outcome]} · 다음 확인 ${fields.nextCheckDate || "없음"}` }];
  if (new TextEncoder().encode(JSON.stringify(database)).length > MAX_WORKSPACE_BYTES) {
    return json({ error: "상담 기록 용량을 확인해 주세요. 연락 기록은 저장되지 않았습니다." }, 413);
  }
  const status = await storeOperations(env.DB, saved.revision, database,
    [user, "case.record-contact", target.id, "success", ""]);
  if (status !== 200) return json({ error: status === 409 ? "상담이 변경되어 연락 기록을 저장하지 않았습니다. 최신 상담을 확인해 주세요."
    : "상담 기록 용량을 확인해 주세요. 연락 기록은 저장되지 않았습니다." }, status);
  return json({ record: target, revision: saved.revision + 1, replayed: false });
}
