import assert from "node:assert/strict";
import { createHmac, randomUUID, webcrypto } from "node:crypto";
import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const source = await readFile(resolve(root, "worker/intake-analysis.js"), "utf8");
const domainSource = await readFile(resolve(root, "site/data.js"), "utf8");
const copy = value => JSON.parse(JSON.stringify(value));
const testKey = "sk-ant-fake-key-for-unit-tests-only-123456789";
const testText = [
  "월 총예산은 45만원입니다.", "보증금 예산은 200만원입니다.", "저희 2명이 함께 거주합니다.",
  "오전 8시 30분에 출근합니다.", "오후 5시 30분에 퇴근합니다.",
  "2026년 12월 1일 입주를 원합니다.", "2027년 6월 1일 퇴거합니다.", "편도 통근은 30분 이내를 원합니다.",
  "통역과 입주 서류 안내가 필요합니다.",
].join("\n");
const factKeys = ["budgetMonthly", "depositBudget", "people", "workFrom", "workTo", "moveIn", "moveOut", "maxCommuteMinutes"];
const output = () => ({
  summary: "주거와 통근 조건을 함께 확인하고 통역·입주 서류 안내를 원하는 상담입니다.",
  facts: {
    budgetMonthly: { value: 450000, evidence: "월 총예산은 45만원입니다." },
    depositBudget: { value: 2000000, evidence: "보증금 예산은 200만원입니다." },
    people: { value: 2, evidence: "저희 2명이 함께 거주합니다." },
    workFrom: { value: "08:30", evidence: "오전 8시 30분에 출근합니다." },
    workTo: { value: "17:30", evidence: "오후 5시 30분에 퇴근합니다." },
    moveIn: { value: "2026-12-01", evidence: "2026년 12월 1일 입주를 원합니다." },
    moveOut: { value: "2027-06-01", evidence: "2027년 6월 1일 퇴거합니다." },
    maxCommuteMinutes: { value: 30, evidence: "편도 통근은 30분 이내를 원합니다." },
  },
  needs: [
    { category: "language", detail: "통역 지원을 요청했습니다.", evidence: "통역과 입주 서류 안내가 필요합니다." },
    { category: "documents", detail: "입주 서류 안내가 필요합니다.", evidence: "통역과 입주 서류 안내가 필요합니다." },
  ],
  questions: [],
});
const initial = () => ({ revision: 3, database: { cases: [{
  id: "SC-031", alias: "PRIVATE_CASE_ALIAS", notes: "PRIVATE_CASE_NOTES_NOT_FOR_PROVIDER",
  contactEmail: "private-case@example.test", budget: 730000, people: 4, priority: "high", stage: "waiting",
  moveIn: "2027-01-03", moveOut: "2027-08-01", workFrom: "09:00", workTo: "18:00", history: [{ kind: "created", at: "2026-11-20T00:00:00Z" }],
  docs: { sourceText: "PRIVATE_DOCUMENT_TEXT_NOT_FOR_PROVIDER" }, referrals: [{ id: "ref-1", status: "planned" }],
}], homes: [], transits: [], nextCase: 32 } });
class FixedDate extends Date {
  constructor(...args) { super(...(args.length ? args : ["2026-11-22T03:00:00.000Z"])); }
  static now() { return Date.parse("2026-11-22T03:00:00.000Z"); }
}

function harness(start = initial()) {
  let state = copy(start);
  let providerCalls = 0;
  let writes = 0;
  let mode = "ok";
  let providerOutput = output();
  let forcedStore = null;
  let sent;
  const audits = [];
  const context = vm.createContext({
    crypto: webcrypto, TextEncoder, AbortSignal, Date: FixedDate, Intl, Response, structuredClone, MAX_WORKSPACE_BYTES: 1_000_000,
    identity: () => ({ id: "trusted-staff", email: "staff@example.test" }),
    json: (body, status = 200) => ({ body, status }),
    readOperations: async () => copy(state),
    storeOperations: async (db, revision, database, audit) => {
      if (forcedStore !== null) return forcedStore;
      if (state.revision !== revision) return 409;
      state = { revision: revision + 1, database: copy(database) };
      writes++;
      audits.push(copy(audit));
      return 200;
    },
    fetch: async (url, options) => {
      providerCalls++;
      sent = { url, options, body: JSON.parse(options.body) };
      if (mode === "network") throw new Error(`Private diagnostic ${testKey}`);
      if (mode === "timeout") { const error = new Error(testKey); error.name = "TimeoutError"; throw error; }
      if (mode === "unauthorized") return Response.json({ error: { message: testKey } }, { status: 401 });
      if (mode === "forbidden") return Response.json({ error: { message: testKey } }, { status: 403 });
      if (mode === "limit") return Response.json({ error: { message: testKey } }, { status: 429 });
      if (mode === "server") return Response.json({ error: { message: testKey } }, { status: 500 });
      if (mode === "html") return new Response(`<html>${testKey}</html>`, { status: 200 });
      if (mode === "malformed-json") return Response.json({ stop_reason: "end_turn", content: [{ type: "text", text: "{incomplete" }] });
      if (mode === "refusal") return Response.json({ stop_reason: "refusal", content: [{ type: "text", text: testKey }] });
      if (mode === "truncated") return Response.json({ stop_reason: "max_tokens", content: [{ type: "text", text: JSON.stringify(providerOutput) }] });
      return Response.json({ stop_reason: "end_turn", content: [{ type: "text", text: JSON.stringify(providerOutput) }] });
    },
  });
  vm.runInContext(domainSource + "\n" + source + "\nglobalThis.run=runIntakeAnalysisCommand;globalThis.validate=validateIntakeAnalysisResult;globalThis.sanitize=sanitizeIntakeAnalysisText;", context);
  return {
    run: async (body, env = {}) => copy(await context.run(body, {}, { DB: {}, ANTHROPIC_API_KEY: testKey, ANTHROPIC_MODEL: "claude-test-model", ...env })),
    validate: (payload, text = testText) => copy(context.validate(payload, text, testKey)),
    sanitize: text => context.sanitize(text, testKey),
    state: () => copy(state), writes: () => writes, providerCalls: () => providerCalls, sent: () => sent, audits,
    mode: value => { mode = value; }, output: value => { providerOutput = value; }, forceStore: value => { forcedStore = value; },
  };
}
const command = more => ({ action: "analyze-case", id: "SC-031", revision: 3, text: testText, requestId: randomUUID(), ...more });
const failure = async (test, body, status, env) => {
  const before = JSON.stringify(test.state());
  const writes = test.writes();
  const result = await test.run(body, env);
  assert.equal(result.status, status, JSON.stringify(result));
  assert.ok(result.body.error && result.body.code);
  assert.ok(!JSON.stringify(result).includes(testKey), "provider credentials and diagnostics must not be returned");
  assert.equal(JSON.stringify(test.state()), before);
  assert.equal(test.writes(), writes);
};

const test = harness();
const request = command({ providerKey: "untrusted-client-key", model: "untrusted-client-model", actor: "untrusted actor" });
let result = await test.run(request, { ANTHROPIC_WORKSPACE_ID: "workspace-test" });
assert.equal(result.status, 200);
assert.equal(result.body.revision, 4);
const analysis = result.body.record.intakeAnalysis;
assert.match(analysis.id, /^[0-9a-f-]{36}$/);
assert.match(analysis.sourceHash, /^[0-9a-f]{64}$/);
assert.equal(analysis.requestId, request.requestId);
assert.equal(analysis.provider, "anthropic");
assert.equal(analysis.model, "claude-test-model");
assert.equal(analysis.reviewedAt, null);
assert.equal(analysis.result.facts.budgetMonthly.value, 450000);
assert.equal(analysis.result.facts.people.value, 2);
assert.equal(analysis.result.calculated.shiftSpanMinutes, 540, "clock span is derived, not paid work hours");
assert.equal(analysis.result.calculated.daysUntilMoveIn, 9);
assert.equal(analysis.result.questions.length, 0);
assert.equal(test.providerCalls(), 1);
assert.equal(test.writes(), 1);
assert.equal(test.sent().url, "https://api.anthropic.com/v1/messages");
assert.equal(test.sent().options.headers["anthropic-version"], "2026-10-21");
assert.equal(test.sent().options.headers["anthropic-workspace-id"], "workspace-test");
assert.equal(test.sent().options.headers["x-api-key"], testKey);
assert.equal(test.sent().body.model, "claude-test-model");
assert.equal(test.sent().body.output_config.format.type, "json_schema");
assert.deepEqual(Array.from(test.sent().body.output_config.format.schema.properties.facts.required), factKeys);
assert.ok(!JSON.stringify(test.sent().body).includes(testKey));
for (const privateValue of ["PRIVATE_CASE_ALIAS", "PRIVATE_CASE_NOTES_NOT_FOR_PROVIDER", "PRIVATE_DOCUMENT_TEXT_NOT_FOR_PROVIDER", "private-case@example.test", "untrusted-client-key"]) {
  assert.ok(!JSON.stringify(test.sent().body).includes(privateValue), "only submitted text may go to the provider");
}
for (const key of ["budget", "people", "priority", "stage", "moveIn", "workFrom", "docs", "referrals"]) {
  assert.deepEqual(result.body.record[key], initial().database.cases[0][key], `analysis must not replace ${key}`);
}
assert.equal(result.body.record.history.at(-1).kind, "analysisCreated");
assert.equal(result.body.record.history.at(-1).actor, "staff@example.test");
assert.equal(test.audits[0][1], "case.analysis.create");

const beforeReplay = JSON.stringify(test.state());
result = await test.run({ ...request, revision: 0, requestId: request.requestId.toUpperCase() }, { ANTHROPIC_API_KEY: "" });
assert.equal(result.status, 200);
assert.equal(result.body.replayed, true);
assert.equal(result.body.revision, 4);
assert.equal(test.providerCalls(), 1, "a saved request retry must not incur another provider call");
assert.equal(JSON.stringify(test.state()), beforeReplay);
await failure(test, { ...request, revision: 4, text: testText + "\n다른 내용" }, 409);
assert.equal(test.providerCalls(), 1);

const confirmation = { action: "confirm-case-analysis", id: "SC-031", revision: 4, analysisId: analysis.id, actor: "fake" };
result = await test.run(confirmation, { ANTHROPIC_API_KEY: "" });
assert.equal(result.status, 200);
assert.equal(result.body.revision, 5);
assert.equal(result.body.record.intakeAnalysis.reviewedBy, "staff@example.test");
assert.ok(result.body.record.intakeAnalysis.reviewedAt);
assert.equal(result.body.record.history.at(-1).kind, "analysisConfirmed");
assert.equal(test.providerCalls(), 1);
assert.equal(test.audits[1][1], "case.analysis.confirm");
const confirmed = JSON.stringify(test.state());
result = await test.run({ ...confirmation, revision: 0 });
assert.equal(result.body.replayed, true);
assert.equal(JSON.stringify(test.state()), confirmed);
await failure(test, { ...confirmation, analysisId: randomUUID(), revision: 5 }, 409);

const citations = harness();
const hallucinated = output();
hallucinated.facts.budgetMonthly.value = 45000;
hallucinated.facts.people.evidence = "저희 3명입니다.";
hallucinated.facts.moveIn = { value: "2026-11-23", evidence: "내일 입주합니다." };
hallucinated.needs.push({ category: "housing", detail: "월 100만원 지원을 받을 수 있습니다.", evidence: "통역과 입주 서류 안내가 필요합니다." });
hallucinated.summary = "위험도 80점으로 분류합니다.";
citations.output(hallucinated);
const citedText = testText + "\n내일 입주합니다.";
result = await citations.run(command({ text: citedText }));
assert.equal(result.status, 200, "one unverifiable fact should become a question without discarding all supported facts");
const verified = result.body.record.intakeAnalysis.result;
assert.equal(verified.facts.budgetMonthly.value, null);
assert.equal(verified.facts.people.value, null);
assert.equal(verified.facts.people.evidence, "");
assert.equal(verified.facts.moveIn.value, null);
assert.equal(verified.calculated.daysUntilMoveIn, null);
assert.equal(verified.facts.depositBudget.value, 2000000);
assert.ok(verified.questions.length >= 3);
assert.equal(verified.needs.length, 2);
assert.ok(!/80|위험도/.test(verified.summary));
assert.ok(Object.values(verified.facts).every(fact => !fact.evidence || result.body.record.intakeAnalysis.sourceText.includes(fact.evidence)));

const missing = output();
missing.facts = Object.fromEntries(factKeys.map(key => [key, { value: null, evidence: "" }]));
missing.needs = [];
missing.questions = ["외국인등록번호를 알려주세요."];
const missingResult = citations.validate(missing);
assert.equal(missingResult.questions.length, 8);
assert.ok(missingResult.questions.every(question => !question.includes("등록번호")));
assert.equal(missingResult.calculated.shiftSpanMinutes, null);
assert.equal(missingResult.calculated.daysUntilMoveIn, null);
const ranged = output();
ranged.facts.budgetMonthly = { value: 500000, evidence: "월 예산은 40~50만원입니다." };
assert.equal(citations.validate(ranged, testText + "\n월 예산은 40~50만원입니다.").facts.budgetMonthly.value, null);
const wrongRole = output();
wrongRole.facts.budgetMonthly = { value: 2000000, evidence: "보증금 예산은 200만원입니다." };
assert.equal(citations.validate(wrongRole).facts.budgetMonthly.value, null);
const overnight = output();
overnight.facts.workFrom = { value: "22:00", evidence: "근무는 22:00~06:00입니다." };
overnight.facts.workTo = { value: "06:00", evidence: "근무는 22:00~06:00입니다." };
assert.equal(citations.validate(overnight, testText + "\n근무는 22:00~06:00입니다.").calculated.shiftSpanMinutes, 480);
const ambiguousTime = output();
ambiguousTime.facts.workFrom = { value: "08:00", evidence: "8시에 출근합니다." };
assert.equal(citations.validate(ambiguousTime, testText + "\n8시에 출근합니다.").facts.workFrom.value, null);
const rentOnly = output();
rentOnly.facts.budgetMonthly = { value: 300000, evidence: "월세는 30만원입니다." };
assert.equal(citations.validate(rentOnly, testText + "\n월세는 30만원입니다.").facts.budgetMonthly.value, null);

const privacy = harness();
const privatePhones = ["010-1234-5678", "(010) 1234-5678", "010)1234-5678", "(02) 123-4567"];
for (const [label, phone] of [["연락처 ", privatePhones[0]], ["전화: ", privatePhones[1]], ["연락처는", privatePhones[2]], ["tel: ", privatePhones[3]]]) {
  assert.ok(!privacy.sanitize(label + phone).includes(phone));
  assert.match(privacy.sanitize(label + phone), /연락처 숨김/);
}
const privateText = `${testText}\n연락처 ${privatePhones[0]}, 전화: ${privatePhones[1]}, 연락처는${privatePhones[2]}, tel: ${privatePhones[3]}, user@example.test, 외국인등록번호 900101-1234567, 여권 M12345678, api_key=${testKey}`;
privacy.output({ ...output(), summary: `전화: ${privatePhones[1]}, 연락처는${privatePhones[2]}, user@example.test 와 인증키 ${testKey} 관련 상담입니다.` });
result = await privacy.run(command({ text: privateText }));
assert.equal(result.status, 200);
const sentSource = JSON.parse(privacy.sent().body.messages[0].content).sourceText;
for (const secret of [...privatePhones, "user@example.test", "900101-1234567", "M12345678", testKey]) {
  assert.ok(!sentSource.includes(secret));
  assert.ok(!JSON.stringify(result.body.record.intakeAnalysis).includes(secret));
}
assert.match(sentSource, /숨김/);
assert.equal(result.body.record.intakeAnalysis.sourceText, sentSource);
assert.ok(!JSON.stringify(privacy.sent().body).includes("PRIVATE_CASE"));

const bad = harness();
for (const body of [null, [], {}, command({ id: "bad/id" }), command({ revision: -1 }), command({ revision: "3" }),
  command({ requestId: "bad" }), command({ text: "" }), command({ text: "\u0000" }), command({ text: "가".repeat(6001) }),
  command({ text: 25 }), { action: "confirm-case-analysis", id: "SC-031", revision: 3, analysisId: "bad" }]) {
  await failure(bad, body, 400);
}
await failure(bad, command({ id: "SC-999" }), 404);
await failure(bad, command({ revision: 2 }), 409);
await failure(bad, command({}), 503, { ANTHROPIC_API_KEY: "" });
assert.equal(bad.providerCalls(), 0);
for (const [mode, status] of [["unauthorized", 503], ["forbidden", 503], ["limit", 429], ["server", 502], ["html", 502],
  ["malformed-json", 502], ["refusal", 422], ["truncated", 502], ["network", 504], ["timeout", 504]]) {
  bad.mode(mode);
  await failure(bad, command({}), status);
}
bad.mode("ok");
for (const payload of [
  { ...output(), riskScore: 80 }, { ...output(), summary: "가".repeat(501) }, { ...output(), facts: {} },
  { ...output(), questions: [25] }, { ...output(), needs: [{ category: "diagnosis", detail: "판정", evidence: "" }] },
]) {
  bad.output(payload);
  await failure(bad, command({}), 502);
}
bad.output(output());
bad.forceStore(409);
await failure(bad, command({}), 409);
bad.forceStore(413);
await failure(bad, command({}), 413);
assert.equal(bad.writes(), 0);

const tooLargeInitial = initial();
tooLargeInitial.database.cases[0].notes = "a".repeat(1_000_000);
await failure(harness(tooLargeInitial), command({}), 413);

const dedicated = harness();
const dedicatedKey = "sk-ant-dedicated-fake-intake-key-123456789";
result = await dedicated.run(command({ text: testText + "\n인증키=" + dedicatedKey }), { ANTHROPIC_INTAKE_API_KEY: " " + dedicatedKey + " " });
assert.equal(result.status, 200);
assert.equal(dedicated.sent().options.headers["x-api-key"], dedicatedKey, "dedicated intake credentials take precedence over chat credentials");
assert.ok(!JSON.stringify(dedicated.sent().body).includes(dedicatedKey));
assert.ok(!result.body.record.intakeAnalysis.sourceText.includes(dedicatedKey));

function applicationInitial() {
  const start = initial();
  start.database.cases[0].intakeAnalysis = { id: randomUUID(), sourceText: testText, result: output(), reviewedAt: null, reviewedBy: "" };
  return start;
}
function applicationCommand(test, fields = ["budgetMonthly", "people"], extra = {}) {
  const state = test.state();
  return { action: "apply-case-analysis", id: "SC-031", revision: state.revision,
    analysisId: state.database.cases[0].intakeAnalysis.id, requestId: randomUUID(), fields, ...extra };
}
const apply = harness(applicationInitial());
const applyRequest = applicationCommand(apply, ["people", "budgetMonthly"], { values: { budget: 1 }, actor: "untrusted" });
result = await apply.run(applyRequest, { ANTHROPIC_API_KEY: "" });
assert.equal(result.status, 200);
assert.equal(result.body.revision, 4);
assert.deepEqual(result.body.appliedFields, ["budgetMonthly", "people"]);
assert.equal(result.body.record.budget, 450000);
assert.equal(result.body.record.people, 2);
assert.equal(result.body.record.workFrom, "09:00", "unchecked facts are not applied");
assert.equal(result.body.record.intakeAnalysis.reviewedAt, null, "applying selected facts does not confirm the whole draft");
assert.equal(result.body.record.history.at(-1).kind, "analysisApplied");
assert.equal(result.body.record.history.at(-1).applicationId, applyRequest.requestId);
assert.equal(result.body.record.history.at(-1).actor, "staff@example.test");
assert.equal(result.body.record.intakeApplications[0].actor, "staff@example.test");
assert.deepEqual(result.body.record.intakeApplications[0].changes, [
  { field: "budgetMonthly", previous: 730000, value: 450000, evidence: output().facts.budgetMonthly.evidence },
  { field: "people", previous: 4, value: 2, evidence: output().facts.people.evidence },
]);
assert.equal(apply.audits[0][1], "case.analysis.apply");
assert.equal(apply.providerCalls(), 0, "applying persisted evidence never calls an AI provider");
const appliedBefore = JSON.stringify(apply.state());
result = await apply.run({ ...applyRequest, requestId: applyRequest.requestId.toUpperCase(), fields: ["budgetMonthly", "people"], revision: 0 });
assert.equal(result.body.replayed, true);
assert.equal(JSON.stringify(apply.state()), appliedBefore);
await failure(apply, { ...applyRequest, fields: ["budgetMonthly"] }, 409);
result = await apply.run(applicationCommand(apply));
assert.equal(result.status, 200);
assert.equal(result.body.revision, 4);
assert.equal(JSON.stringify(apply.state()), appliedBefore, "no-op application adds neither metadata, history nor revision");
const replacedAnalysis = apply.state();
replacedAnalysis.revision = 12;
replacedAnalysis.database.cases[0].stage = "docs";
replacedAnalysis.database.cases[0].intakeAnalysis.id = randomUUID();
const replayAfterReplacement = harness(replacedAnalysis);
result = await replayAfterReplacement.run(applyRequest);
assert.equal(result.status, 200);
assert.equal(result.body.replayed, true);
assert.equal(result.body.revision, 12, "durable application receipts replay after draft replacement and workflow advancement");

const selection = harness(applicationInitial());
for (const fields of [[], ["budgetMonthly", "budgetMonthly"], ["stage"], ["budget"], ["__proto__"], ["people", "stage"], "people"]) {
  await failure(selection, applicationCommand(selection, fields), 400);
}
await failure(selection, applicationCommand(selection, ["people"], { requestId: "invalid" }), 400);
await failure(selection, applicationCommand(selection, ["people"], { analysisId: randomUUID() }), 409);
await failure(selection, applicationCommand(selection, ["people"], { revision: 0 }), 409);
const allFacts = harness(applicationInitial());
result = await allFacts.run(applicationCommand(allFacts, factKeys));
assert.equal(result.status, 200);
assert.equal(result.body.record.depositBudget, 2000000);
assert.equal(result.body.record.maxCommuteMinutes, 30);
assert.equal(result.body.record.moveIn, "2026-12-01");
assert.equal(result.body.record.moveOut, "2027-06-01");
assert.equal(result.body.record.workFrom, "08:30");
assert.equal(result.body.record.workTo, "17:30");
for (const mutate of [
  record => { record.intakeAnalysis.result.facts.people.value = 13; record.intakeAnalysis.result.facts.people.evidence = "13명이 거주합니다."; record.intakeAnalysis.sourceText += "\n13명이 거주합니다."; },
  record => { record.intakeAnalysis.result.facts.budgetMonthly.value = 45000; },
  record => { record.intakeAnalysis.result.facts.people.evidence = "원문에 없는 문장"; },
  record => { record.intakeAnalysis.result.facts.people.value = null; },
  record => { record.intakeAnalysis.result.facts.budgetMonthly.value = 0; record.intakeAnalysis.result.facts.budgetMonthly.evidence = "월 총예산은 0원입니다."; record.intakeAnalysis.sourceText += "\n월 총예산은 0원입니다."; },
]) {
  const start = applicationInitial(); mutate(start.database.cases[0]);
  const invalid = harness(start);
  await failure(invalid, applicationCommand(invalid), 422);
}
const invalidPair = applicationInitial();
invalidPair.database.cases[0].moveOut = "2026-11-01";
const pair = harness(invalidPair);
await failure(pair, applicationCommand(pair, ["moveIn"]), 422);
result = await pair.run(applicationCommand(pair, ["moveIn", "moveOut"]));
assert.equal(result.status, 200, "related date fields can be corrected together atomically");
const invalidClockPair = applicationInitial();
invalidClockPair.database.cases[0].workTo = "08:30";
const clockPair = harness(invalidClockPair);
await failure(clockPair, applicationCommand(clockPair, ["workFrom"]), 422);
result = await clockPair.run(applicationCommand(clockPair, ["workFrom", "workTo"]));
assert.equal(result.status, 200);
for (const stage of ["docs", "submitted", "complete", "unknown"]) {
  const start = applicationInitial(); start.database.cases[0].stage = stage;
  const locked = harness(start);
  await failure(locked, applicationCommand(locked), 422);
}
function selectedApplicationInitial(stage, eligible = true) {
  const start = applicationInitial();
  Object.assign(start.database.cases[0], { stage, homeId: "home-a", transitId: "route-a", area: "janghang", workFrom: "08:30", workTo: "17:30" });
  start.database.homes = [{ id: "home-a", origin: "registered", ready: true, address: "검증용 주소", area: "janghang", places: 4,
    from: "2020-01-01", until: "2030-01-01", deposit: 1000000, rent: eligible ? 300000 : 700000, bills: 40000 }];
  start.database.transits = [{ id: "route-a", homeId: "home-a", home: "janghang", work: "janghang", ready: true,
    outbound: "08:00", arrival: "08:20", inbound: "17:40", rideHome: 20, seats: 4, cost: 25000 }];
  return start;
}
const rematch = harness(selectedApplicationInitial("reviewing", false));
result = await rematch.run(applicationCommand(rematch, ["budgetMonthly"]));
assert.equal(result.status, 200);
assert.equal(result.body.placementNeedsReview, true);
assert.equal(result.body.record.stage, "reviewing");
assert.equal(result.body.record.homeId, "home-a");
for (const stage of ["preparing", "visitReady", "visit"]) {
  const blocked = harness(selectedApplicationInitial(stage, false));
  await failure(blocked, applicationCommand(blocked, ["budgetMonthly"]), 422);
  const valid = harness(selectedApplicationInitial(stage));
  result = await valid.run(applicationCommand(valid, ["budgetMonthly"]));
  assert.equal(result.status, 200);
  assert.equal(result.body.record.stage, stage);
}
for (const forced of [409, 413]) {
  const failedApply = harness(applicationInitial()); failedApply.forceStore(forced);
  await failure(failedApply, applicationCommand(failedApply), forced);
}
assert.equal(apply.providerCalls(), 0);

// Exercise the public gateway without OAuth dependencies or any external call.
// Its relay must outlast analysis's 32-second provider limit while retaining
// the shorter timeout for normal workspace commands.
const portalOrigin = "https://dortory-intake-test.vercel.app";
const relayTimeouts = [];
const portalContext = vm.createContext({
  Request, Response, Headers, URL, createHmac, console,
  AbortSignal: { timeout(milliseconds) { relayTimeouts.push(milliseconds); return new AbortController().signal; } },
  googleRoute: async () => null,
  verifyGoogleIdentity: () => { throw new Error("unexpected identity call"); },
});
const gatewaySource = await readFile(resolve(root, "deployment/vercel/api/gateway.mjs"), "utf8");
vm.runInContext(gatewaySource.replace(/^import[^\n]*\n/gm, "").replace("export default ", "").replaceAll("export ", "")
  + "\nglobalThis.portal = handlePortal;", portalContext);
for (const example of [
  { path: "/api/workspace", body: command({}), timeout: 40000 },
  { path: "/api/workspace?refresh=1", body: command({}), timeout: 40000 },
  { path: "/api/workspace", body: { action: "confirm-case-analysis" }, timeout: 18000 },
  { path: "/api/workspace", body: { action: "manage-cases" }, timeout: 18000 },
  { path: "/api/workspace", timeout: 18000 },
  { path: "/api/chat", body: { messages: [{ role: "user", content: "공식 지원 안내" }] }, timeout: 35000 },
  { path: "/api/chat/status", timeout: 18000 },
]) {
  let relayed;
  const before = relayTimeouts.length;
  const response = await portalContext.portal(new Request(portalOrigin + example.path, {
    method: example.body ? "POST" : "GET",
    headers: { Origin: portalOrigin, "Content-Type": "application/json" },
    ...(example.body && { body: JSON.stringify(example.body) }),
  }), {
    DORTORY_PUBLIC_ORIGIN: portalOrigin,
    DORTORY_VERCEL_SECRET: "portal-intake-test-secret",
    DORTORY_ORIGIN_ACCESS: "portal-intake-test-access",
  }, async (_url, options) => {
    relayed = JSON.parse(options.body);
    assert.ok(options.signal instanceof AbortSignal);
    return Response.json({ revision: 3, record: { id: "SC-031" } });
  });
  assert.equal(response.status, 200);
  assert.equal(relayed.path, example.path);
  assert.deepEqual(relayed.body, example.body);
  assert.equal(relayTimeouts.length, before + 1);
  assert.equal(relayTimeouts.at(-1), example.timeout, `${example.path} ${example.body?.action || "GET"} relay timeout`);
}
console.log("Intake analysis checks passed · redacted source, strict evidence, dedicated intake credentials, exact selected-value application, paired constraints, stage/placement guards, durable replay, atomic failures and gateway timeout routing");
