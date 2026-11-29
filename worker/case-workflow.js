const CASE_COMMANDS = {
  "add-referral": "referralAdded",
  "update-referral": "referralUpdated",
  "confirm-intake": "intakeConfirmed",
  "select-housing": "housingSelected",
  "finish-ai-review": "aiReviewed",
  "prepare-visit": "docsPrepared",
  "schedule-visit": "visit",
  "confirm-contract": "contract",
  "record-submission": "submitted",
  "confirm-move": "complete",
  "save-move-follow-up": "moveFollowUpSaved",
};
const CASE_HISTORY_WORKSPACE_EDITS = new Set(["draftSaved", "checked", "requested", "aftercareUpdated"]);

function caseHistoryAdminActor(user) {
  return user?.email || user?.id || "관리자";
}

function compareRecordValue(first, second) {
  return JSON.stringify(first) === JSON.stringify(second);
}

// The bulk workspace save may edit details, but only case commands can advance a case.
function preservesCaseWorkflow(before, after) {
  if (before.length !== after.length) return false;
  const previous = new Map(before.map((item) => [item.id, item]));
  return after.every((item) => {
    const old = previous.get(item.id);
    if (!old || !item.docs) return false;
    if (!compareRecordValue(old.referrals ?? [], item.referrals ?? [])) return false;
    if (!compareRecordValue(old.contactLog ?? [], item.contactLog ?? [])) return false;
    if (!compareRecordValue(old.moveFollowUp ?? null, item.moveFollowUp ?? null)) return false;
    if (!["assigned", "due", "priority", "nextAction"].every(key =>
      managementCommandValue(old, key) === managementCommandValue(item, key))) return false;
    if (!["managementReceipts", "managementHistory"].every(key =>
      compareRecordValue(old[key] ?? [], item[key] ?? []))) return false;
    if (!compareRecordValue(old.intakeAnalysis ?? null, item.intakeAnalysis ?? null)) return false;
    if (!compareRecordValue(old.intakeApplications ?? [], item.intakeApplications ?? [])) return false;
    if (!["budget", "depositBudget", "people", "workFrom", "workTo", "moveIn", "moveOut", "maxCommuteMinutes"].every(key =>
      compareRecordValue(old[key] ?? null, item[key] ?? null))) return false;
    const serverHistory = record => (Array.isArray(record.history) ? record.history : []).filter(event =>
      [...Object.values(CASE_COMMANDS), "operationsUpdated", "analysisCreated", "analysisConfirmed", "analysisApplied", "contactRecorded"].includes(event?.kind));
    if (!compareRecordValue(serverHistory(old), serverHistory(item))) return false;
    if (!["channel", "stage", "homeId", "transitId", "visitDate", "visitTime", "offers"].every((key) =>
      compareRecordValue(old[key], item[key]))) return false;
    if (old.docs.result !== item.docs.result) return false;
    if (!canEditCaseDocuments(old) && !compareRecordValue(old.docs, item.docs)) return false;
    return old.stage === "reviewing" || old.matchPreference === item.matchPreference;
  });
}

function stampWorkspaceCaseHistory(before, after, actor) {
  const histories = new Map(before.map(record => [record.id, record.history ?? []]));
  return after.every(record => {
    const previous = histories.get(record.id);
    const proposed = record.history ?? [];
    if (!Array.isArray(previous) || !Array.isArray(proposed) || proposed.length < previous.length) return false;
    // A queued draft may still carry its optimistic actor. Keep the stored
    // authenticated actor and compare the underlying events.
    const sameEvent = (event, index) => {
      const incoming = proposed[index];
      if (!event || !incoming) return event === incoming;
      const { actor: previousActor, ...storedEvent } = event;
      const { actor: incomingActor, ...proposedEvent } = incoming;
      return compareRecordValue(storedEvent, proposedEvent);
    };
    if (!previous.every(sameEvent)) return false;
    const appended = proposed.slice(previous.length);
    if (!appended.every(event => CASE_HISTORY_WORKSPACE_EDITS.has(event?.kind)
      && typeof event.at === "string" && Number.isFinite(Date.parse(event.at))
      && (event.detail === undefined || typeof event.detail === "string"))) return false;
    record.history = [...previous, ...appended.map(({ kind, at, detail }) => ({ kind, ...(detail === undefined ? {} : { detail }), at, actor }))];
    return true;
  });
}

function validatedChecks(values) {
  if (!Array.isArray(values) || values.length > Object.keys(DOC_ITEMS).length
    || values.some((key) => typeof key !== "string" || !Object.hasOwn(DOC_ITEMS, key))) return [];
  return [...new Set(values)];
}

function hasCaseDraft(item) {
  const draft = item.docs.draft;
  return typeof draft?.housingText === "string" && Boolean(draft.housingText.trim())
    && typeof draft.terms === "string" && Boolean(draft.terms.trim()) && isoDate(draft.plannedDate);
}

function validatedMoveFollowUp(body) {
  const { checkedOn, residence, returnTrip } = body;
  const movedInOn = body.movedInOn ?? null;
  const housingCost = body.housingCost ?? null;
  const commuteCost = body.commuteCost ?? null;
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" }).format(new Date());
  if (!isoDate(checkedOn) || checkedOn > today || (movedInOn !== null && (!isoDate(movedInOn) || movedInOn > checkedOn))
    || !["staying", "moved-out", "unconfirmed"].includes(residence)
    || !["available", "limited", "unavailable", "unconfirmed"].includes(returnTrip)
    || ![housingCost, commuteCost].every((value) => value === null || (Number.isSafeInteger(value) && value >= 0))) return null;
  return { checkedOn, movedInOn, residence, returnTrip, housingCost, commuteCost };
}

function moveFollowUpReplay(item, body) {
  if (item.stage !== "complete" || !item.moveFollowUp) return false;
  const fields = validatedMoveFollowUp(body);
  return Boolean(fields && Object.entries(fields).every(([key, value]) => item.moveFollowUp[key] === value));
}

function registerVisit(item, database, date, slot, actor) {
  if (item.stage !== "visitReady") return "입주 서류 준비를 확인한 뒤 방문을 접수할 수 있습니다.";
  if (!isoDate(date) || !Object.hasOwn(VISIT_SLOTS, slot)) return "방문 날짜와 시간대를 확인해 주세요.";
  const placement = eligiblePlacement(item, database);
  if (!placement) return "선택한 주택 또는 통근 조건을 대장에서 다시 확인해 주세요.";
  Object.assign(item, { visitDate: date, visitTime: slot, stage: "visit" });
  item.history.push({ kind: "visit", detail: `${placement.home.name} · ${date} · ${VISIT_SLOTS[slot].ko}`, at: new Date().toISOString(), actor });
  return "";
}

function applyCaseCommand(item, database, body, actor) {
  const outOfOrder = "상담의 현재 단계를 확인하고 앞 단계를 먼저 완료해 주세요.";
  const at = new Date().toISOString();
  let detail = "";
  switch (body.action) {
    case "add-referral":
    case "update-referral": {
      const error = applyReferralCommand(item, body, actor);
      if (error) return error;
      const referral = body.action === "add-referral" ? item.referrals.at(-1)
        : item.referrals.find((entry) => entry.id === body.referralId);
      detail = referral?.organization || "";
      break;
    }
    case "confirm-intake":
      if (item.stage !== "received") return outOfOrder;
      item.stage = "waiting";
      break;
    case "select-housing": {
      if (!canChooseHousing(item)) return outOfOrder;
      if (typeof body.homeId !== "string" || typeof body.transitId !== "string") return "선택할 주택과 통근편을 확인해 주세요.";
      const placement = eligiblePlacement(item, database, body.homeId, body.transitId);
      if (!placement) return "임대 조건과 왕복 운행을 확인한 조합만 선택할 수 있습니다.";
      const snapshot = housingSnapshot(placement);
      item.offers = [snapshot, ...item.offers.filter((offer) =>
        offer.homeId !== snapshot.homeId || offer.transitId !== snapshot.transitId)];
      Object.assign(item, { homeId: snapshot.homeId, transitId: snapshot.transitId, stage: "reviewing", waitReason: "" });
      detail = placement.home.name;
      break;
    }
    case "finish-ai-review":
      if (item.stage !== "reviewing") return outOfOrder;
      if (!eligiblePlacement(item, database)) return "주택·통근 조건이 바뀌었습니다. 비교에서 조합을 다시 확인해 주세요.";
      item.stage = "preparing";
      break;
    case "prepare-visit": {
      if (item.stage !== "preparing") return outOfOrder;
      const checked = validatedChecks(body.checked);
      if (!hasCaseDraft(item) || checked.length !== Object.keys(DOC_ITEMS).length) {
        return "입주 서류 초안을 저장하고 모든 준비 항목을 확인해 주세요.";
      }
      if (!eligiblePlacement(item, database)) return "선택한 주택 또는 통근 조건을 대장에서 다시 확인해 주세요.";
      item.docs.checked = checked;
      item.docs.requested = [];
      item.stage = "visitReady";
      break;
    }
    case "schedule-visit":
      return registerVisit(item, database, body.date, body.slot, caseHistoryAdminActor(actor));
    case "confirm-contract":
      if (item.stage !== "visit") return outOfOrder;
      if (!eligiblePlacement(item, database)) return "계약을 확인하기 전에 주택·통근 조건을 다시 확인해 주세요.";
      item.stage = "docs";
      break;
    case "record-submission": {
      if (item.stage !== "docs") return outOfOrder;
      const checked = validatedChecks(body.checked);
      const result = typeof body.outcome === "string" ? body.outcome.trim() : "";
      if (!hasCaseDraft(item) || checked.length !== Object.keys(DOC_ITEMS).length || !result || result.length > 200) {
        return "서류 초안과 체크리스트를 확인하고 실제 제출 결과를 입력해 주세요.";
      }
      Object.assign(item.docs, { checked, requested: [], result });
      item.stage = "submitted";
      detail = result;
      break;
    }
    case "confirm-move":
      if (item.stage !== "submitted") return outOfOrder;
      item.stage = "complete";
      break;
    case "save-move-follow-up": {
      if (item.stage !== "complete") return "입주 확인을 완료한 뒤 실제 거주 결과를 기록해 주세요.";
      const fields = validatedMoveFollowUp(body);
      if (!fields) return "확인일, 실제 입주일, 거주·귀가 상태와 월 비용을 확인해 주세요.";
      item.moveFollowUp = { ...fields, recordedAt: at };
      break;
    }
    default:
      return "지원하지 않는 상담 작업입니다.";
  }
  item.history.push({ kind: CASE_COMMANDS[body.action], ...(detail && { detail }), at, actor: caseHistoryAdminActor(actor) });
  return "";
}

async function runAdminCaseCommand(body, request, env) {
  if (!Object.hasOwn(CASE_COMMANDS, body.action) || typeof body.id !== "string" || !Number.isSafeInteger(body.revision)) {
    return json({ error: "상담 처리 요청을 확인해 주세요." }, 400);
  }
  const saved = await readOperations(env.DB);
  if (!saved) return json({ error: "상담이 변경됐습니다. 최신 기록을 다시 열어 주세요." }, 409);
  const item = saved.database.cases.find(({ id }) => id === body.id);
  if (!item) return json({ error: "상담을 찾을 수 없습니다." }, 404);
  // A response may have been lost after a successful save. Replaying the same
  // request must not create another history entry or revision.
  if ((body.action === "add-referral" && referralReplay(item, body))
    || (body.action === "save-move-follow-up" && moveFollowUpReplay(item, body))) {
    return json({ record: item, revision: saved.revision, replayed: true });
  }
  if (saved.revision !== body.revision) return json({ error: "상담이 변경됐습니다. 최신 기록을 다시 열어 주세요." }, 409);
  const error = applyCaseCommand(item, saved.database, body, identity(request));
  if (error) return json({ error }, 422);
  const status = await storeOperations(env.DB, saved.revision, saved.database,
    [identity(request), "case." + body.action, item.id, "success", ""]);
  if (status === 409) return json({ error: "상담이 변경됐습니다. 최신 기록을 다시 열어 주세요." }, 409);
  if (status !== 200) return json({ error: "상담 저장 용량을 확인해 주세요." }, status);
  return json({ record: item, revision: saved.revision + 1 });
}
