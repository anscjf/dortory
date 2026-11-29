// The authenticated workspace POST dispatcher owns authorization. This command
// only changes staff work allocation; case workflow and external referrals stay intact.
function managementCommandDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value + "T00:00:00.000Z");
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function managementCommandText(value, maximum) {
  return typeof value === "string" && value.length <= maximum * 2 && Array.from(value).length <= maximum;
}

function managementCommandAssigned(value) {
  const text = typeof value === "string" ? value.trim() : "";
  return /^(?:주거상담 담당|담당\s*미지정|미지정|미배정|없음|[-—])$/.test(text) ? "" : text;
}

function managementCommandValue(record, key) {
  if (key === "assigned") return managementCommandAssigned(record.assigned);
  if (key === "priority") return ["high", "normal", "low"].includes(record.priority) ? record.priority : "normal";
  return typeof record[key] === "string" ? record[key].trim() : "";
}

function managementCommandValidate(body) {
  if (!body || typeof body !== "object" || Array.isArray(body) || body.action !== "manage-cases"
    || !Number.isSafeInteger(body.revision) || body.revision < 0
    || typeof body.requestId !== "string"
    || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.requestId)) {
    return { error: "상담 관리 요청번호와 변경 기준을 확인해 주세요." };
  }
  if (!Array.isArray(body.caseIds) || body.caseIds.length < 1 || body.caseIds.length > 50
    || body.caseIds.some(id => typeof id !== "string" || !/^[a-zA-Z0-9_-]{1,100}$/.test(id))
    || new Set(body.caseIds).size !== body.caseIds.length) {
    return { error: "변경할 상담을 중복 없이 1개에서 50개까지 선택해 주세요." };
  }
  const allowed = ["assigned", "due", "priority", "nextAction"];
  if (!body.changes || typeof body.changes !== "object" || Array.isArray(body.changes)) {
    return { error: "변경할 담당자·처리 기한·우선순위·다음 할 일을 확인해 주세요." };
  }
  const keys = Object.keys(body.changes).sort();
  if (!keys.length || keys.some(key => !allowed.includes(key))) return { error: "지원하는 상담 관리 항목만 선택해 주세요." };
  const changes = {};
  for (const key of keys) {
    const value = body.changes[key];
    if (key === "priority") {
      if (!["high", "normal", "low"].includes(value)) return { error: "우선순위는 높음·보통·낮음 중에서 선택해 주세요." };
      changes[key] = value;
    } else if (key === "due") {
      if (value !== "" && !managementCommandDate(value)) return { error: "처리 기한을 실제 달력 날짜로 입력해 주세요." };
      changes[key] = value;
    } else {
      const maximum = key === "assigned" ? 80 : 240;
      if (!managementCommandText(value, maximum)) return { error: key === "assigned"
        ? "담당자 이름은 80자 이내로 입력해 주세요." : "다음 할 일은 240자 이내로 입력해 주세요." };
      changes[key] = key === "assigned" ? managementCommandAssigned(value) : value.trim();
    }
  }
  return { caseIds: body.caseIds, changes, requestId: body.requestId.toLowerCase() };
}

async function managementCommandSignature(caseIds, changes) {
  const input = JSON.stringify({ caseIds: [...caseIds].sort(), changes });
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}

function managementCommandReceipts(record) {
  return Array.isArray(record.managementReceipts) ? record.managementReceipts : [];
}

function managementCommandDetail(differences) {
  const labels = { assigned: "담당자", due: "처리 기한", priority: "우선순위", nextAction: "다음 할 일" };
  const priorityLabels = { high: "높음", normal: "보통", low: "낮음" };
  const text = (key, value) => key === "priority" ? priorityLabels[value] || value : value || "미지정";
  return Object.entries(differences).map(([key, { before, after }]) =>
    `${labels[key]}: ${text(key, before)} → ${text(key, after)}`).join(" · ");
}

function managementCommandTimestamp(records) {
  let latest = Date.now();
  for (const record of records) {
    for (const event of record.history || []) {
      const previous = typeof event?.at === "string" ? Date.parse(event.at) : NaN;
      if (Number.isFinite(previous) && previous > latest) latest = previous;
    }
  }
  return new Date(latest).toISOString();
}

async function runAdminManagementCommand(body, request, env) {
  const validated = managementCommandValidate(body);
  if (validated.error) return json({ error: validated.error }, 400);
  const { caseIds, changes, requestId } = validated;
  const saved = await readOperations(env.DB);
  if (!saved || !Array.isArray(saved.database?.cases)) return json({ error: "운영 대장을 열 수 없습니다." }, 503);
  const byId = new Map(saved.database.cases.map(record => [record.id, record]));
  if (caseIds.some(id => !byId.has(id))) return json({ error: "선택한 상담을 찾을 수 없습니다. 업무함을 새로 열어 주세요." }, 404);
  const records = caseIds.map(id => byId.get(id));
  const signature = await managementCommandSignature(caseIds, changes);

  // The request key is shared by the whole selection. Looking across cases also
  // rejects reuse for a disjoint selection while its bounded receipts remain.
  const previous = saved.database.cases.flatMap(record => managementCommandReceipts(record)
    .filter(receipt => receipt?.requestId === requestId));
  if (previous.some(receipt => receipt.signature !== signature)) {
    return json({ error: "같은 요청번호로 다른 관리 내용을 저장할 수 없습니다. 변경 내용을 확인하고 다시 시도해 주세요." }, 409);
  }
  const replayReceipts = records.map(record => managementCommandReceipts(record).find(receipt => receipt?.requestId === requestId));
  const replayCount = replayReceipts.filter(Boolean).length;
  if (replayCount === records.length) {
    return json({
      revision: saved.revision, records,
      changedIds: caseIds.filter((id, index) => replayReceipts[index].changed === true),
      unchangedIds: caseIds.filter((id, index) => replayReceipts[index].changed !== true), replayed: true,
    });
  }
  if (replayCount) return json({ error: "선택한 상담 일부에만 이전 요청 기록이 남아 있습니다. 최신 업무함에서 변경 내용을 다시 확인해 주세요." }, 409);
  if (saved.revision !== body.revision) return json({ error: "상담이 변경됐습니다. 최신 업무함을 다시 열어 주세요." }, 409);

  const differences = new Map(records.map(record => [record.id, Object.fromEntries(Object.entries(changes)
    .filter(([key, value]) => managementCommandValue(record, key) !== value)
    .map(([key, value]) => [key, { before: managementCommandValue(record, key), after: value }]))]));
  const changedIds = caseIds.filter(id => Object.keys(differences.get(id)).length > 0);
  const unchangedIds = caseIds.filter(id => !Object.keys(differences.get(id)).length);
  if (!changedIds.length) return json({ revision: saved.revision, records, changedIds, unchangedIds, replayed: false });
  if (records.some(record => record.history !== undefined && !Array.isArray(record.history))) {
    return json({ error: "상담 이력 형식을 확인하고 업무함을 다시 열어 주세요." }, 409);
  }

  // No live record is mutated before every field, ID and replay is validated.
  const database = structuredClone(saved.database);
  const selected = new Set(caseIds);
  const user = identity(request);
  const actor = user?.email || user?.id || "관리자";
  const at = managementCommandTimestamp(records);
  for (const record of database.cases) {
    if (!selected.has(record.id)) continue;
    const changed = differences.get(record.id);
    if (Object.keys(changed).length) {
      for (const [key, difference] of Object.entries(changed)) record[key] = difference.after;
      record.history = [...(record.history || []), { kind: "operationsUpdated", detail: managementCommandDetail(changed), actor, at }];
    }
    record.managementReceipts = [...managementCommandReceipts(record).slice(-4), { requestId, signature, changed: Object.keys(changed).length > 0 }];
  }
  if (new TextEncoder().encode(JSON.stringify(database)).length > MAX_WORKSPACE_BYTES) {
    return json({ error: "상담 기록 용량을 확인해 주세요. 이번 변경은 저장되지 않았습니다." }, 413);
  }
  const status = await storeOperations(env.DB, saved.revision, database,
    [user, "case.manage", caseIds.length === 1 ? caseIds[0] : "batch", "success",
      JSON.stringify({ selected: caseIds.length, changed: changedIds.length, unchanged: unchangedIds.length })]);
  if (status !== 200) return json({ error: status === 409 ? "다른 요청이 상담을 변경했습니다. 업무함을 새로 열고 다시 시도해 주세요."
    : "상담 기록 용량을 확인해 주세요. 이번 변경은 저장되지 않았습니다." }, status);
  const updated = new Map(database.cases.map(record => [record.id, record]));
  return json({ revision: saved.revision + 1, records: caseIds.map(id => updated.get(id)), changedIds, unchangedIds, replayed: false });
}
