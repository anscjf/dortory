// One set of definitions for the management screen and its Excel snapshots.
// Dates represent calendar days in Asia/Seoul; no service-level deadline is inferred.
function managementToday() {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" }).format(new Date());
}

function managementValidDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + "T00:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function managementDate(value) {
  if (!value || typeof value !== "string") return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return managementValidDate(value) ? value : "";
  // Timestamps must carry an explicit time zone. Locale date strings and
  // normalized impossible dates must not create a plausible reporting date.
  const stamp = value.match(/^(\d{4}-\d{2}-\d{2})T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,9})?)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/);
  if (!stamp || !managementValidDate(stamp[1])) return "";
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" }).format(date) : "";
}

function managementAnalysisState(record) {
  const analysis = record?.intakeAnalysis;
  if (!analysis || typeof analysis !== "object" || Array.isArray(analysis)
    || !analysis.result || typeof analysis.result !== "object" || Array.isArray(analysis.result)) return "none";
  return managementDate(analysis.reviewedAt) ? "confirmed" : "draft";
}

function managementDays(from, to) {
  return managementValidDate(from) && managementValidDate(to)
    ? Math.round((Date.parse(to + "T00:00:00Z") - Date.parse(from + "T00:00:00Z")) / 86400000) : null;
}

function managementAssignee(record) {
  const name = typeof record?.assigned === "string" ? record.assigned.trim() : "";
  return /^(?:주거상담 담당|담당\s*미지정|미지정|미배정|없음|[-—])$/.test(name) ? "" : name;
}

function managementUnique(records) {
  const seen = new Set();
  return (Array.isArray(records) ? records : []).filter((record) => {
    if (!record || typeof record.id !== "string" || seen.has(record.id)) return false;
    seen.add(record.id); return true;
  });
}

function managementProfile(record, today = managementToday()) {
  const history = (Array.isArray(record.history) ? record.history : []).filter((entry) => entry && typeof entry === "object");
  const createdAt = history.find((entry) => entry.kind === "created" && managementDate(entry.at))?.at
    || (managementDate(record.submittedAt) ? record.submittedAt : "");
  const createdDate = managementDate(createdAt);
  const allReferrals = (Array.isArray(record.referrals) ? record.referrals : []).filter((entry) => entry && typeof entry === "object");
  const allAftercare = (Array.isArray(record.aftercare) ? record.aftercare : []).filter((entry) => entry && typeof entry === "object");
  const contactLog = (Array.isArray(record.contactLog) ? record.contactLog : []).filter((entry) => entry && typeof entry === "object" && !Array.isArray(entry));
  const latestContact = contactLog.filter((entry) => !entry.referralId).at(-1) || null;
  const contactCheckDate = managementDate(latestContact?.nextCheckDate);
  const referrals = allReferrals.filter((entry) => !["resolved", "unavailable"].includes(entry.status));
  const aftercare = allAftercare.filter((entry) => entry.status !== "resolved");
  const events = [createdAt, ...history.map((entry) => entry.at),
    ...allReferrals.flatMap((entry) => [entry.updatedAt, ...(Array.isArray(entry.history) ? entry.history : []).map((event) => event?.at)]),
    ...allAftercare.flatMap((entry) => [entry.createdAt, ...(Array.isArray(entry.updates) ? entry.updates : []).map((event) => event?.at)]),
    ...contactLog.map((entry) => entry.at),
  ].map(managementDate).filter(Boolean).sort();
  const lastActivityDate = events.at(-1) || "";
  const open = record.stage !== "complete";
  const workload = open || referrals.length > 0 || aftercare.length > 0 || Boolean(contactCheckDate);
  const assignee = managementAssignee(record);
  const priority = ["high", "normal", "low"].includes(record.priority) ? record.priority : "normal";
  const due = managementDate(record.due);
  const requested = [...new Set(Array.isArray(record.docs?.requested) ? record.docs.requested.filter((value) => typeof value === "string" && value) : [])];
  const docMissing = open ? requested.length : 0;
  const step = typeof currentCaseStep === "function" ? currentCaseStep(record)
    : typeof CASE_STEP_BY_STAGE !== "undefined" ? CASE_STEP_BY_STAGE[record.stage] || "info" : "info";
  const baseRoute = `/staff/cases/${encodeURIComponent(record.id)}`;
  const route = `${baseRoute}/${step}`;
  const nextAction = typeof record.nextAction === "string" ? record.nextAction.trim() : "";
  const tasks = [];
  const add = (id, type, label, dueDate, target = route, extra = {}) => {
    const date = managementDate(dueDate);
    tasks.push({ id: `${record.id}:${id}`, caseId: record.id, type, label, dueDate: date, overdue: Boolean(date && date < today), route: target, ...extra });
  };
  if (open && due) add("deadline", "deadline", nextAction || "상담 처리 기한 확인", due);
  if (record.stage === "received") add("intake", "intake", "신규 상담의 희망 조건·근무시간 확인", "");
  if (docMissing) add("documents", "documents", `서류 보완 ${docMissing}항목 확인`, due, `${baseRoute}/docs`);
  if (record.stage === "visit" && managementDate(record.visitDate)) add("visit", "visit", "현장 방문·계약 확인", record.visitDate, `${baseRoute}/visit`);
  if (open && managementDate(record.moveIn)) add("movein", "movein", "입주 희망일 전 준비 확인", record.moveIn);
  for (const entry of referrals) add(`referral-${entry.id}`, "referral", `${entry.organization || "연계 기관"} · 재연락`, entry.nextContactDate,
    `${route}?referral=${encodeURIComponent(entry.id || "")}`, { referralId: entry.id });
  if (contactCheckDate) add("contact", "contact", ({ waiting: "신청자 회신 확인", no_answer: "신청자 다시 연락", connected: "신청자 후속 확인" })[latestContact.outcome] || "신청자 후속 확인", contactCheckDate);
  for (const [index, entry] of aftercare.entries()) add(`aftercare-${entry.id || index}`, "aftercare", "입주 후 요청·답변 확인", entry.dueDate,
    `${baseRoute}/${typeof caseCanUseAftercare === "function" && caseCanUseAftercare(record) ? "aftercare" : step}`);
  if (open && nextAction && !due) add("action", "action", nextAction, "");
  const orderedTasks = [...tasks].sort((a, b) => (a.dueDate || "9999").localeCompare(b.dueDate || "9999") || a.id.localeCompare(b.id));
  const age = managementDays(createdDate, today);
  const idle = managementDays(lastActivityDate, today);
  return { record, id: record.id, assignee, priority, createdAt, createdDate, lastActivityDate,
    ageDays: age !== null && age >= 0 ? age : null, idleDays: idle !== null && idle >= 0 ? idle : null,
    overdue: tasks.some((task) => task.overdue), caseOverdue: Boolean(open && due && due < today),
    referralOverdue: referrals.filter((entry) => { const date = managementDate(entry.nextContactDate); return date && date < today; }).length,
    unassigned: Boolean(workload && !assignee), docMissing, aftercareOpen: aftercare.length, openReferrals: referrals.length,
    latestContact, contactCount: contactLog.length,
    nextTaskDate: orderedTasks.find((task) => task.dueDate)?.dueDate || "",
    nextTaskLabel: nextAction || orderedTasks[0]?.label || (open ? "다음 처리 내용 확인" : "입주 확인 완료"),
    open, workload, analysisState: managementAnalysisState(record), tasks: orderedTasks,
  };
}

function managementSelect(records, params = new URLSearchParams(), today = managementToday()) {
  const query = (params.get("q") || "").trim().toLocaleLowerCase();
  const filter = params.get("filter") || "all";
  const attention = params.get("attention") || "all";
  const from = managementValidDate(params.get("from")) ? params.get("from") : "";
  const to = managementValidDate(params.get("to")) ? params.get("to") : "";
  const profiles = managementUnique(records).filter((record) => params.get("showDemo") === "1" || record.channel !== "demo")
    .map((record) => managementProfile(record, today)).filter((profile) => {
      const record = profile.record;
      if (params.get("area") && record.area !== params.get("area")) return false;
      if (params.get("stage") && record.stage !== params.get("stage")) return false;
      if (params.get("locale") && record.locale !== params.get("locale")) return false;
      if (params.get("priority") && profile.priority !== params.get("priority")) return false;
      if (params.get("assignee") === "unassigned" && !profile.unassigned) return false;
      if (params.get("assignee") === "unassigned-all" && profile.assignee) return false;
      if (params.get("assignee") && !["unassigned", "unassigned-all"].includes(params.get("assignee")) && profile.assignee !== params.get("assignee")) return false;
      if (from && (!profile.createdDate || profile.createdDate < from)) return false;
      if (to && (!profile.createdDate || profile.createdDate > to)) return false;
      if (query) {
        const area = typeof WORK_AREAS !== "undefined" ? WORK_AREAS[record.area] : null;
        const language = typeof DORTORY_LOCALES !== "undefined" ? DORTORY_LOCALES[record.locale] : null;
        const haystack = [record.id, record.alias, record.assigned, record.contactEmail, record.workplaceName, record.workplaceAddress,
          area?.ko, area?.vi, language?.ko, language?.native, record.nextAction].join(" ").toLocaleLowerCase();
        if (!haystack.includes(query)) return false;
      }
      if (filter === "active" && !profile.open) return false;
      if (filter === "workload" && !profile.workload) return false;
      if (filter === "complete" && profile.open) return false;
      if (["received", "waiting"].includes(filter) && record.stage !== filter) return false;
      if (filter === "documents" && !profile.docMissing) return false;
      if (filter === "aftercare" && !profile.aftercareOpen) return false;
      if (filter === "due" && (!profile.open || !managementDate(record.due) || managementDays(today, managementDate(record.due)) > 3)) return false;
      if (attention === "overdue" && !profile.overdue) return false;
      if (attention === "today" && !profile.tasks.some((task) => task.dueDate === today)) return false;
      if (attention === "unassigned" && !profile.unassigned) return false;
      if (attention === "week" && (!profile.open || !managementDate(record.moveIn) || managementDays(today, managementDate(record.moveIn)) < 0 || managementDays(today, managementDate(record.moveIn)) > 7)) return false;
      if (attention === "documents" && !profile.docMissing) return false;
      if (attention === "referrals" && !profile.openReferrals) return false;
      if (attention === "aftercare" && !profile.aftercareOpen) return false;
      if (attention === "analysis" && profile.analysisState !== "draft") return false;
      if (attention === "idle" && (!profile.workload || profile.idleDays === null || profile.idleDays < 7)) return false;
      return true;
    });
  const order = params.get("order") || "priority";
  const levels = { high: 0, normal: 1, low: 2 };
  profiles.sort((a, b) => {
    let difference = 0;
    if (order === "recent") difference = b.createdDate.localeCompare(a.createdDate);
    else if (order === "oldest") difference = (a.createdDate || "9999").localeCompare(b.createdDate || "9999");
    else if (order === "idle") difference = (b.idleDays ?? -1) - (a.idleDays ?? -1);
    else if (order === "moveIn") difference = (managementDate(a.record.moveIn) || "9999").localeCompare(managementDate(b.record.moveIn) || "9999");
    else if (order === "due") difference = (a.nextTaskDate || "9999").localeCompare(b.nextTaskDate || "9999");
    else difference = Number(b.overdue) - Number(a.overdue) || levels[a.priority] - levels[b.priority]
      || (a.nextTaskDate || "9999").localeCompare(b.nextTaskDate || "9999") || Number(b.unassigned) - Number(a.unassigned);
    return difference || a.id.localeCompare(b.id);
  });
  return profiles.map((profile) => profile.record);
}

function managementSummary(records, today = managementToday()) {
  const profiles = managementUnique(records).map((record) => managementProfile(record, today));
  const tasks = profiles.flatMap((profile) => profile.tasks).sort((a, b) =>
    (a.dueDate || "9999").localeCompare(b.dueDate || "9999") || a.caseId.localeCompare(b.caseId) || a.id.localeCompare(b.id));
  const complete = profiles.filter((profile) => !profile.open).length;
  const leadTimes = profiles.filter((profile) => !profile.open).flatMap((profile) => {
    const completedAt = (Array.isArray(profile.record.history) ? profile.record.history : []).filter((entry) => entry?.kind === "complete" && managementDate(entry.at)).at(-1)?.at;
    const elapsed = completedAt && profile.createdAt ? (Date.parse(completedAt) - Date.parse(profile.createdAt)) / 86400000 : NaN;
    return Number.isFinite(elapsed) && elapsed >= 0 ? [elapsed] : [];
  }).sort((a, b) => a - b);
  const middle = Math.floor(leadTimes.length / 2);
  const medianLeadDays = leadTimes.length ? leadTimes.length % 2 ? leadTimes[middle] : (leadTimes[middle - 1] + leadTimes[middle]) / 2 : null;
  const moveSoon = (profile) => profile.open && managementDate(profile.record.moveIn)
    && managementDays(today, managementDate(profile.record.moveIn)) >= 0 && managementDays(today, managementDate(profile.record.moveIn)) <= 7;
  const names = [...new Set(profiles.map((profile) => profile.assignee))].sort((a, b) => Number(!a) - Number(!b) || a.localeCompare(b, "ko"));
  const assignees = names.map((name) => {
    const group = profiles.filter((profile) => profile.assignee === name);
    return { name, active: group.filter((profile) => profile.open).length, complete: group.filter((profile) => !profile.open).length,
      workload: group.filter((profile) => profile.workload).length, overdue: group.filter((profile) => profile.overdue).length,
      unassigned: group.filter((profile) => profile.unassigned).length, weekMoveIns: group.filter(moveSoon).length,
      tasks: group.reduce((sum, profile) => sum + profile.tasks.length, 0) };
  });
  const stages = [...new Set(profiles.map((profile) => profile.record.stage))].map((stage) => ({ stage, count: profiles.filter((profile) => profile.record.stage === stage).length }));
  return { total: profiles.length, active: profiles.filter((profile) => profile.open).length, complete,
    workloadCases: profiles.filter((profile) => profile.workload).length, overdue: profiles.filter((profile) => profile.overdue).length,
    unassigned: profiles.filter((profile) => profile.unassigned).length,
    todayCases: profiles.filter((profile) => profile.tasks.some((task) => task.dueDate === today)).length,
    todayTasks: tasks.filter((task) => task.dueDate === today).length, weekMoveIns: profiles.filter(moveSoon).length,
    openReferrals: profiles.reduce((sum, profile) => sum + profile.openReferrals, 0),
    referralOverdue: profiles.reduce((sum, profile) => sum + profile.referralOverdue, 0),
    docMissingCases: profiles.filter((profile) => profile.docMissing > 0).length,
    aftercareOpen: profiles.reduce((sum, profile) => sum + profile.aftercareOpen, 0),
    pendingAnalyses: profiles.filter((profile) => profile.analysisState === "draft").length,
    confirmedAnalyses: profiles.filter((profile) => profile.analysisState === "confirmed").length,
    completionRate: profiles.length ? complete / profiles.length : 0, medianLeadDays, leadSampleSize: leadTimes.length,
    assignees, stages, tasks, profiles };
}
