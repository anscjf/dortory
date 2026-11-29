import { createServer } from "node:http";
import { mkdirSync, watch } from "node:fs";
import { importCatalog } from "./import-catalog.mjs";
import { extendSupportKnowledge } from "./support-knowledge.mjs";
import { readFile, readdir } from "node:fs/promises";
import { resolve, dirname, extname, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";
import vm from "node:vm";
import assert from "node:assert/strict";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const siteRoot = resolve(root, "site");
const requestedPort = process.argv.indexOf("--port");
const port = Number(requestedPort >= 0 ? process.argv[requestedPort + 1] : process.env.PORT || 4173);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("포트는 1~65535 사이의 정수로 지정해 주세요.");
const origin = `http://127.0.0.1:${port}`;
const previewUser = { id: "google:local-preview", email: "preview@dortory.invalid" };
const checking = process.argv.includes("--check");
if (!checking) {
  try { process.loadEnvFile(resolve(root, ".env.local")); }
  catch (error) { if (error.code !== "ENOENT") throw error; }
}
mkdirSync(resolve(root, ".local"), { recursive: true });
const connection = new DatabaseSync(checking || process.argv.includes("--memory") ? ":memory:" : resolve(root, ".local/dortory.sqlite"));
connection.exec("PRAGMA busy_timeout=5000");
connection.exec("CREATE TABLE IF NOT EXISTS dortory_local_migrations(name TEXT PRIMARY KEY)");

// D1-style methods keep local preview requests on the production workflow handlers.
function prepared(sql, values = []) {
  return {
    sql,
    values,
    bind(...parameters) { return prepared(sql, parameters); },
    async first(column) {
      const row = connection.prepare(sql).get(...values);
      return row ? column ? row[column] : { ...row } : null;
    },
    async all() {
      return { success: true, results: connection.prepare(sql).all(...values).map((row) => ({ ...row })) };
    },
    async run() { return executeStatement(this); },
  };
}

function executeStatement(statement) {
  const query = connection.prepare(statement.sql);
  if (query.columns().length) return { success: true, results: query.all(...statement.values).map((row) => ({ ...row })), meta: { changes: 0 } };
  const result = query.run(...statement.values);
  return { success: true, results: [], meta: { changes: Number(result.changes), last_row_id: Number(result.lastInsertRowid) } };
}

const database = {
  prepare: prepared,
  async batch(statements) {
    connection.exec("BEGIN IMMEDIATE");
    try {
      const results = statements.map(executeStatement);
      connection.exec("COMMIT");
      return results;
    } catch (error) {
      connection.exec("ROLLBACK");
      throw error;
    }
  },
};

for (const name of (await readdir(resolve(root, "drizzle"))).filter((file) => file.endsWith(".sql")).sort()) {
  if (connection.prepare("SELECT name FROM dortory_local_migrations WHERE name=?").get(name)) continue;
  connection.exec("BEGIN IMMEDIATE");
  try {
    connection.exec(await readFile(resolve(root, "drizzle", name), "utf8"));
    connection.prepare("INSERT INTO dortory_local_migrations(name) VALUES(?)").run(name);
    connection.exec("COMMIT");
  } catch (error) { connection.exec("ROLLBACK"); throw error; }
}
console.log("Catalog database", importCatalog(connection));

const domain = vm.createContext({ Date, Intl, Math, crypto: globalThis.crypto, URLSearchParams, structuredClone });
vm.runInContext(await readFile(resolve(siteRoot, "data.js"), "utf8"), domain, { filename: "site/data.js" });
const makeRecord = vm.runInContext("newCase", domain);
const snapshot = vm.runInContext("housingSnapshot", domain);
const dateIn = (days) => new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
const now = new Date().toISOString();
const previewLocations = JSON.parse(await readFile(resolve(siteRoot, "catalog-locations.json"), "utf8"));
const homes = [
  { id: "preview-home-1", name: "예시 · 장항 2인 주택", area: "janghang", address: "서천군 장항읍 (로컬 예시 주소)", rent: 310000, bills: 40000, deposit: 2000000 },
  { id: "preview-home-2", name: "예시 · 마서 가족 주택", area: "maseo", address: "서천군 마서면 (로컬 예시 주소)", rent: 360000, bills: 45000, deposit: 3000000 },
  { id: "preview-home-3", name: "예시 · 서면 일터 인근 주택", area: "seomyeon", address: "서천군 서면 (로컬 예시 주소)", rent: 270000, bills: 35000, deposit: 1500000 },
].map((home) => ({ ...home, coordinate: previewLocations.areas.find((area) => area.id === home.area)?.point,
  origin: "registered", ready: true, published: true, checked: now, from: dateIn(-45), until: dateIn(400), places: 4 }));
const transits = homes.map((home, index) => ({
  id: `preview-transit-${index + 1}`, origin: "registered", name: index === 2 ? "예시 · 일터까지 도보" : "예시 · 사업장 왕복 차량",
  homeId: home.id, home: home.area, work: index === 2 ? "seomyeon" : "janghang", ready: true,
  mode: index === 2 ? "walk" : "shuttle", cost: index === 2 ? 0 : 25000,
  outbound: "08:00", arrival: "08:20", inbound: "17:40", rideHome: index === 2 ? 12 : 25,
  walk: index === 2 ? 12 : 4, transfers: 0, seats: 4, owner: "로컬 미리보기 운행 예시",
}));
const profile = { channel: "mobile", accountId: previewUser.id, assigned: "예시 담당자", locale: "vi", people: 2,
  budget: 480000, contact: "email", contactEmail: "preview@dortory.invalid", area: "janghang", moveIn: dateIn(10), moveOut: dateIn(190),
  workFrom: "08:30", workTo: "17:30", notes: "로컬 미리보기용 예시 상담입니다." };
const cases = [
  makeRecord("SC-031", { ...profile, alias: "예시 · 민", due: dateIn(1) }),
  makeRecord("SC-032", { ...profile, alias: "예시 · 아리", locale: "en", people: 1, area: "jongcheon", stage: "waiting", moveIn: dateIn(5) }),
  makeRecord("SC-033", { ...profile, alias: "예시 · 린", stage: "preparing", due: dateIn(2), moveIn: dateIn(12), homeId: homes[0].id, transitId: transits[0].id }),
  makeRecord("SC-034", { ...profile, alias: "예시 · 라비", locale: "ne", stage: "visitReady", moveIn: dateIn(14), homeId: homes[1].id, transitId: transits[1].id }),
  makeRecord("SC-035", { ...profile, alias: "예시 · 사라", locale: "id", area: "seomyeon", stage: "complete", people: 1, moveIn: dateIn(-10), homeId: homes[2].id, transitId: transits[2].id }),
];
for (const [index, record] of cases.entries()) {
  record.history[0].at = new Date(Date.now() - (5 - index) * 86400000).toISOString();
  if (record.homeId) {
    const home = homes.find((item) => item.id === record.homeId);
    const route = transits.find((item) => item.id === record.transitId);
    record.offers = [snapshot({ home, route, monthly: home.rent + home.bills + route.cost })];
    record.docs.draft = { housingText: home.address, plannedDate: record.moveIn, terms: "로컬 미리보기용 제공 조건" };
    record.docs.checked = ["contract", "occupancy"];
  }
}
cases[2].docs.requested = ["contract"];
cases[2].docs.checked = ["occupancy"];
cases[4].docs.result = "로컬 미리보기 입주 확인 예시";
cases[4].aftercare = [{ id: "9f5d9bf7-0a7e-4ff8-96af-ab992a8464c1", category: "housing", message: "예시 · 창문 잠금 장치 점검을 요청합니다.", status: "received", createdAt: now, updates: [] }];
const initialWorkspace = { nextCase: 36, cases, homes, transits };
connection.prepare("INSERT OR IGNORE INTO dortory_workspace(user_id, revision, contents, updated_at) VALUES (?, 1, ?, ?)")
  .run("dortory-site-operations", JSON.stringify(initialWorkspace), Date.now());

const housingKnowledge = JSON.parse(await readFile(resolve(root, "worker/knowledge.json"), "utf8"));
const supportCatalog = await readFile(resolve(root, "site/support-data.json"), "utf8")
  .then(JSON.parse).catch((error) => { if (error.code === "ENOENT") return null; throw error; });
const knowledge = supportCatalog ? extendSupportKnowledge(housingKnowledge, supportCatalog) : housingKnowledge;
const apartments = JSON.parse(await readFile(resolve(root, "worker/apartments.json"), "utf8"));
const greenSource = JSON.parse(await readFile(resolve(root, "worker/green.json"), "utf8"));
const green = greenSource.map((row) => ({ id: `green-${row.vacantSn}`, name: row.pstTtlNm, address: row.addr,
  region: row.addr.match(/서천군\s+(\S+[읍면])\s/)?.[1] || "", type: ({ "01": "매매", "02": "전세", "03": "월세", "04": "연세" })[row.estateDlingTypeCd],
  date: row.lastMdfcnDt, source: `https://www.greendaero.go.kr/svc/rfph/cpif/front/vacantdetail.do?vacantSn=${row.vacantSn}` }));
const cacheStatement = connection.prepare("INSERT INTO dortory_source_cache(source,contents,fetched_at) VALUES(?,?,?) ON CONFLICT(source) DO UPDATE SET contents=excluded.contents,fetched_at=excluded.fetched_at");
cacheStatement.run("apartments", JSON.stringify({ apartments, apartmentSource: knowledge.sources.apartments.url }), Date.parse(knowledge.sources.apartments.date));
cacheStatement.run("green-baseline", JSON.stringify({ listings: green, total: green.length }), Date.parse(knowledge.as_of));
cacheStatement.run("green", JSON.stringify({ listings: green, total: green.length }), Date.now());

// The HTTP server serves fresh static files. Load the same backend sources used by
// build.mjs without embedding fonts and images in a local Worker bundle.
const backendFiles = ["site/data.js", "site/housing-terms.js", "worker/audit.js", "worker/gmail.js", "worker/receipts.js", "worker/referrals.js", "worker/management.js", "worker/intake-analysis.js", "worker/contact-followups.js", "worker/case-workflow.js", "worker/operations.js", "worker/vercel-bridge.js", "worker/catalog.js", "worker/chat.js", "worker/google-sites.js", "worker/index.js"];
const backendSource = [
  "const SITE_FILES = {};",
  `const SUPPORT_SERVICES = ${JSON.stringify(supportCatalog?.services || [])};`,
  `const KNOWLEDGE = ${JSON.stringify(knowledge)};`,
  `const APARTMENTS = ${JSON.stringify(apartments)};`,
  `const GREEN_SNAPSHOT = ${JSON.stringify(greenSource)};`,
  ...await Promise.all(backendFiles.map((name) => readFile(resolve(root, name), "utf8"))),
].join("\n");
const { default: worker } = await import("data:text/javascript;base64," + Buffer.from(backendSource).toString("base64"));
const environment = { DB: database, DORTORY_ADMIN_EMAIL: previewUser.email, DORTORY_SITE_ORIGIN: origin,
  KAKAO_MAPS_JAVASCRIPT_KEY: process.env.KAKAO_MAPS_JAVASCRIPT_KEY,
  ...(!checking && { ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY, ANTHROPIC_INTAKE_API_KEY: process.env.ANTHROPIC_INTAKE_API_KEY, ANTHROPIC_MODEL: process.env.ANTHROPIC_MODEL,
    ANTHROPIC_WORKSPACE_ID: process.env.ANTHROPIC_WORKSPACE_ID }) };
let adminCookie = "";

async function handleApi(path, { method = "GET", headers = {}, body } = {}) {
  const forwarded = new Headers(headers);
  forwarded.set("oai-authenticated-user-id", previewUser.id);
  forwarded.set("oai-authenticated-user-email", previewUser.email);
  if (!forwarded.has("Origin")) forwarded.set("Origin", origin);
  // The secure admin token is local to this process and never reaches an external server.
  if (adminCookie) forwarded.set("Cookie", adminCookie);
  const response = await worker.fetch(new Request(new URL(path, origin), { method, headers: forwarded, ...(body && { body }) }), environment);
  const cookie = response.headers.get("Set-Cookie");
  if (cookie) adminCookie = cookie.split(";")[0];
  return response;
}

const login = await handleApi("/api/admin/session", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
if (!login.ok) throw new Error(`로컬 관리자 세션을 시작하지 못했습니다 (${login.status}).`);

if (process.argv.includes("--check")) {
  const session = await (await handleApi("/api/admin/session")).json();
  assert.equal(session.active, true);
  {
    const delegates = [
      { id: "staff:one", email: "first-staff@example.test" },
      { id: "staff:two", email: "second-staff@example.test" },
    ];
    const testOrigin = "https://dortory.example.test";
    const env = { ...environment, DORTORY_SITE_ORIGIN: testOrigin, DORTORY_GOOGLE_KEY: "test".repeat(8),
      DORTORY_ADMIN_ADDITIONAL_EMAILS: " FIRST-STAFF@example.test,\n second-staff@example.test " };
    const staffRequest = (path, { user, method = "GET", cookie, environment = env, payload = {} } = {}) => {
      const headers = new Headers({ Origin: testOrigin, "Content-Type": "application/json" });
      if (user) {
        headers.set("oai-authenticated-user-id", user.id);
        headers.set("oai-authenticated-user-email", user.email);
      }
      if (cookie) headers.set("Cookie", cookie);
      return worker.fetch(new Request(testOrigin + path, { method, headers,
        ...(method !== "GET" && { body: JSON.stringify(payload) }) }), environment);
    };
    const path = "/api/admin/session";
    const owner = await staffRequest("/api/admin/google", { user: previewUser, cookie: adminCookie });
    assert.equal((await owner.json()).canManage, true);
    const missingIdentity = await staffRequest(path, { method: "POST", payload: { email: delegates[0].email } });
    assert.equal(missingIdentity.status, 401, "an email in a form does not authenticate an admin");
    const stranger = await staffRequest(path, { method: "POST", user: { id: "other", email: "other@example.test" } });
    assert.equal(stranger.status, 403);
    for (const user of delegates) {
      const login = await staffRequest(path, { user, method: "POST" });
      assert.equal(login.status, 200);
      const cookie = login.headers.get("Set-Cookie").split(";")[0];
      assert.ok((await (await staffRequest(path, { user, cookie })).json()).active);
      assert.equal((await staffRequest("/api/workspace", { user, cookie })).status, 200);
      assert.equal((await staffRequest("/api/workspace", { user: previewUser, cookie })).status, 403);
      assert.equal((await staffRequest("/api/workspace", { user, cookie, environment })).status, 403,
        "removing an email from the allowlist revokes an existing session");
      const config = await staffRequest("/api/admin/google", { user, method: "DELETE", cookie });
      assert.equal(config.status, 403, "delegated staff cannot remove the primary Google connection");
      assert.equal((await staffRequest(path, { user, method: "DELETE", cookie })).status, 200);
    }
  }
  const saved = await (await handleApi("/api/workspace")).json();
  assert.equal(saved.database.cases.length, 5);
  const catalog = await (await handleApi("/api/catalog")).json();
  assert.equal(catalog.homes.length, 3);
  assert.equal(catalog.apartments.length, apartments.length);
  const userCases = await (await handleApi("/api/user/cases")).json();
  assert.equal(userCases.cases.length, 5);
  const forbidden = await handleApi("/api/workspace", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "confirm-contract", id: "SC-031", revision: saved.revision }) });
  assert.equal(forbidden.status, 422);
  const advanced = await handleApi("/api/workspace", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "confirm-intake", id: "SC-031", revision: saved.revision }) });
  assert.equal(advanced.status, 200);
  const confirmedIntake = (await advanced.json()).record;
  assert.equal(confirmedIntake.stage, "waiting");
  assert.equal(confirmedIntake.history.at(-1).actor, previewUser.email);
  const fresh = await (await handleApi("/api/workspace")).json();
  const command = { action: "add-referral", id: "SC-031", serviceId: "immigration-help", requestId: crypto.randomUUID(),
    revision: fresh.revision, contactPerson: "담당자 확인", nextContactDate: dateIn(1), note: "기관 연결 전 질문 확인" };
  const options = (body) => ({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const denied = await worker.fetch(new Request(new URL("/api/workspace", origin), {
    ...options(command), headers: { "Content-Type": "application/json", Origin: origin,
      "oai-authenticated-user-id": previewUser.id, "oai-authenticated-user-email": previewUser.email },
  }), environment);
  assert.equal(denied.status, 403, "staff login is required for agency tracking");
  const addResponse = await handleApi("/api/workspace", options(command));
  assert.equal(addResponse.status, 200);
  const added = await addResponse.json();
  assert.equal(added.record.stage, "waiting", "a referral must not advance the housing workflow");
  assert.equal(added.record.referrals.length, 1);
  assert.equal(added.record.referrals[0].status, "planned");
  const repeated = await handleApi("/api/workspace", options(command));
  assert.equal(repeated.status, 200, "retry the same request even with its old revision");
  const replayed = await repeated.json();
  assert.equal(replayed.revision, added.revision);
  assert.equal(replayed.record.history.length, added.record.history.length);
  const stale = await handleApi("/api/workspace", options({ ...command, requestId: crypto.randomUUID() }));
  assert.equal(stale.status, 409, "an unrelated stale write must still conflict");
  const updateResponse = await handleApi("/api/workspace", options({ action: "update-referral", id: command.id,
    revision: added.revision, referralId: added.record.referrals[0].id, status: "in_progress",
    nextContactDate: dateIn(2), contactPerson: "상담 담당자", note: "기관에 연락했고 회신을 기다립니다" }));
  assert.equal(updateResponse.status, 200);
  const updated = await updateResponse.json();
  const persisted = await (await handleApi("/api/workspace")).json();
  const persistedCase = persisted.database.cases.find((item) => item.id === command.id);
  assert.equal(persistedCase.referrals[0].status, "in_progress");
  assert.equal(persistedCase.referrals[0].history.length, 2);
  assert.equal(persisted.revision, updated.revision);
  const altered = structuredClone(persisted.database);
  altered.cases.find((item) => item.id === command.id).referrals[0].status = "resolved";
  const bypass = await handleApi("/api/workspace", { ...options({ revision: persisted.revision, database: altered }), method: "PUT" });
  assert.equal(bypass.status, 422, "bulk saves must not overwrite tracked agency history");
  const publicCases = await (await handleApi("/api/user/cases")).json();
  assert.ok(publicCases.cases.every((item) => !Object.hasOwn(item, "referrals") && !Object.hasOwn(item, "history")),
    "staff contact notes and staff history stay outside public case payloads");
  const managementRequest = { action: "manage-cases", caseIds: ["SC-031", "SC-032"], revision: persisted.revision,
    requestId: crypto.randomUUID(), changes: { assigned: "운영 확인 담당", due: dateIn(3), priority: "high", nextAction: "기관 회신 확인" } };
  const managementDenied = await worker.fetch(new Request(new URL("/api/workspace", origin), {
    ...options(managementRequest), headers: { "Content-Type": "application/json", Origin: origin,
      "oai-authenticated-user-id": previewUser.id, "oai-authenticated-user-email": previewUser.email },
  }), environment);
  assert.equal(managementDenied.status, 403, "management commands require the staff session");
  const invalidBatch = await handleApi("/api/workspace", options({ ...managementRequest, caseIds: ["SC-031", "SC-999"] }));
  assert.equal(invalidBatch.status, 404);
  assert.equal((await (await handleApi("/api/workspace")).json()).revision, persisted.revision, "an unknown selected case must not partially update another");
  const managedResponse = await handleApi("/api/workspace", options(managementRequest));
  assert.equal(managedResponse.status, 200);
  const managed = await managedResponse.json();
  assert.deepEqual(managed.changedIds, ["SC-031", "SC-032"]);
  assert.ok(managed.records.every(item => item.assigned === "운영 확인 담당" && item.priority === "high"));
  assert.ok(managed.records.every(item => item.history.at(-1).kind === "operationsUpdated"));
  assert.ok(managed.records.every(item => item.history.at(-1).actor === previewUser.email));
  assert.equal(managed.records[0].stage, "waiting");
  const managedReplay = await (await handleApi("/api/workspace", options(managementRequest))).json();
  assert.equal(managedReplay.replayed, true);
  assert.equal(managedReplay.revision, managed.revision);
  const noChange = await (await handleApi("/api/workspace", options({ ...managementRequest,
    requestId: crypto.randomUUID(), revision: managed.revision }))).json();
  assert.deepEqual(noChange.changedIds, []);
  assert.equal(noChange.revision, managed.revision, "saving unchanged management fields does not increment the revision");
  const managementSnapshot = await (await handleApi("/api/workspace")).json();
  const forgedValues = { assigned: "위조 담당자", due: "2099-01-01", priority: "low", nextAction: "우회 변경",
    managementReceipts: [], intakeAnalysis: { id: crypto.randomUUID(), result: { summary: "위조 분석" } } };
  for (const [key, value] of Object.entries(forgedValues)) {
    const tampered = structuredClone(managementSnapshot.database);
    tampered.cases[0][key] = value;
    const response = await handleApi("/api/workspace", { ...options({ revision: managementSnapshot.revision, database: tampered }), method: "PUT" });
    assert.equal(response.status, 422, `generic workspace PUT cannot overwrite ${key}`);
  }
  const forgedHistory = structuredClone(managementSnapshot.database);
  forgedHistory.cases[0].history.push({ kind: "analysisConfirmed", at: now, actor: "forged" });
  assert.equal((await handleApi("/api/workspace", { ...options({ revision: managementSnapshot.revision, database: forgedHistory }), method: "PUT" })).status, 422);
  const legitimateDraft = structuredClone(managementSnapshot.database);
  const draftCase = legitimateDraft.cases.find(item => item.id === "SC-033");
  draftCase.docs.draft.terms = "로컬 검증 · 서류 초안 변경";
  draftCase.history.push({ kind: "draftSaved", at: new Date().toISOString(), detail: "", actor: "client-supplied actor" });
  assert.equal((await handleApi("/api/workspace", { ...options({ revision: managementSnapshot.revision, database: legitimateDraft }), method: "PUT" })).status, 200,
    "existing editable document drafts can still be saved");

  const analysisStart = await (await handleApi("/api/workspace")).json();
  assert.equal(analysisStart.database.cases.find(item => item.id === draftCase.id).history.at(-1).actor,
    previewUser.email, "workspace history uses authenticated staff identity");
  const analysisRequest = { action: "analyze-case", id: "SC-031", revision: analysisStart.revision, requestId: crypto.randomUUID(),
    text: "월 예산은 46만원입니다. 2명이 거주합니다. 근무는 22:00~06:00입니다. 통역이 필요합니다. 연락처 010-1234-5678, test@example.invalid" };
  const notConfigured = await handleApi("/api/workspace", options(analysisRequest));
  assert.equal(notConfigured.status, 503);
  assert.equal((await notConfigured.json()).code, "analysis_unconfigured");
  let analysisProviderCalls = 0;
  let analysisProviderMode = "ok";
  const originalFetch = globalThis.fetch;
  environment.ANTHROPIC_INTAKE_API_KEY = "sk-ant-local-check-fake-key-never-real-123456789";
  environment.ANTHROPIC_MODEL = "claude-local-check";
  assert.equal((await (await handleApi("/api/chat/status")).json()).mode, "guide", "an intake-only key does not enable the public paid chatbot");
  globalThis.fetch = async (url, init) => {
    assert.equal(url, "https://api.anthropic.com/v1/messages", "the isolated check must not contact any external service");
    assert.equal(init.headers["x-api-key"], environment.ANTHROPIC_INTAKE_API_KEY);
    analysisProviderCalls++;
    const sent = JSON.parse(init.body);
    const text = JSON.parse(sent.messages[0].content).sourceText;
    assert.ok(!text.includes("010-1234-5678") && !text.includes("test@example.invalid"), "direct identifiers are redacted before the provider call");
    assert.ok(!JSON.stringify(sent).includes(previewUser.email), "login identity is not part of the analysis prompt");
    if (analysisProviderMode === "unauthorized") return Response.json({ error: { message: environment.ANTHROPIC_INTAKE_API_KEY } }, { status: 401 });
    const facts = Object.fromEntries(["budgetMonthly", "depositBudget", "people", "workFrom", "workTo", "moveIn", "moveOut", "maxCommuteMinutes"]
      .map(key => [key, { value: null, evidence: "" }]));
    facts.budgetMonthly = { value: 460000, evidence: "월 예산은 46만원입니다." };
    facts.people = { value: 2, evidence: "2명이 거주합니다." };
    facts.workFrom = { value: "22:00", evidence: "근무는 22:00~06:00입니다." };
    facts.workTo = { value: "06:00", evidence: "근무는 22:00~06:00입니다." };
    return Response.json({ stop_reason: "end_turn", content: [{ type: "text", text: JSON.stringify({
      summary: "주거·야간 통근 조건 확인과 통역이 필요한 상담입니다.", facts,
      needs: [{ category: "language", detail: "통역 요청", evidence: "통역이 필요합니다." }], questions: [],
    }) }] });
  };
  try {
    const response = await handleApi("/api/workspace", options(analysisRequest));
    assert.equal(response.status, 200);
    const analyzed = await response.json();
    const beforeAnalysis = analysisStart.database.cases.find(item => item.id === analysisRequest.id);
    assert.equal(analyzed.record.intakeAnalysis.result.facts.budgetMonthly.value, 460000);
    assert.equal(analyzed.record.intakeAnalysis.result.calculated.shiftSpanMinutes, 480);
    assert.equal(analyzed.record.intakeAnalysis.reviewedAt, null);
    for (const key of ["budget", "people", "workFrom", "workTo", "moveIn", "moveOut", "priority", "stage"]) {
      assert.equal(analyzed.record[key], beforeAnalysis[key], `analysis must not automatically overwrite ${key}`);
    }
    const retry = await (await handleApi("/api/workspace", options(analysisRequest))).json();
    assert.equal(retry.replayed, true);
    assert.equal(retry.revision, analyzed.revision);
    assert.equal(analysisProviderCalls, 1);
    const applyRequest = { action: "apply-case-analysis", id: analysisRequest.id, revision: analyzed.revision,
      analysisId: analyzed.record.intakeAnalysis.id, requestId: crypto.randomUUID(), fields: ["budgetMonthly", "workFrom", "workTo"],
      values: { budget: 1 }, actor: "forged-client" };
    const applyDenied = await worker.fetch(new Request(new URL("/api/workspace", origin), {
      ...options(applyRequest), headers: { "Content-Type": "application/json", Origin: origin,
        "oai-authenticated-user-id": previewUser.id, "oai-authenticated-user-email": previewUser.email },
    }), environment);
    assert.equal(applyDenied.status, 403);
    assert.equal((await handleApi("/api/workspace", { ...options(applyRequest),
      headers: { "Content-Type": "application/json", Origin: "https://other.invalid" } })).status, 403);
    const applyResponse = await handleApi("/api/workspace", options(applyRequest));
    assert.equal(applyResponse.status, 200);
    const applied = await applyResponse.json();
    assert.equal(applied.record.budget, 460000, "only the stored quoted value is trusted");
    assert.equal(applied.record.workFrom, "22:00");
    assert.equal(applied.record.workTo, "06:00");
    assert.equal(applied.record.intakeAnalysis.reviewedAt, null);
    assert.equal(applied.record.history.at(-1).applicationId, applyRequest.requestId);
    assert.equal(applied.record.intakeApplications[0].actor, previewUser.email);
    assert.deepEqual(applied.record.intakeApplications[0].fields, applyRequest.fields);
    assert.equal(applied.record.stage, analyzed.record.stage);
    assert.equal(analysisProviderCalls, 1, "applying selected values does not call the provider");
    const applyRetry = await (await handleApi("/api/workspace", options(applyRequest))).json();
    assert.equal(applyRetry.replayed, true);
    assert.equal(applyRetry.revision, applied.revision);
    assert.equal(applyRetry.record.intakeApplications.length, 1);
    const noOpApply = await (await handleApi("/api/workspace", options({ ...applyRequest,
      revision: applied.revision, requestId: crypto.randomUUID() }))).json();
    assert.equal(noOpApply.revision, applied.revision);
    assert.equal(noOpApply.record.history.length, applied.record.history.length);
    for (const [extra, status] of [
      [{ fields: ["moveIn"] }, 422], [{ fields: ["budgetMonthly", "budgetMonthly"] }, 400], [{ fields: ["stage"] }, 400],
      [{ analysisId: crypto.randomUUID() }, 409], [{ revision: analyzed.revision }, 409],
    ]) {
      assert.equal((await handleApi("/api/workspace", options({ ...applyRequest, requestId: crypto.randomUUID(),
        revision: applied.revision, ...extra }))).status, status);
    }
    const applySnapshot = await (await handleApi("/api/workspace")).json();
    assert.equal(applySnapshot.revision, applied.revision);
    for (const [key, value] of Object.entries({ budget: 1, depositBudget: 0, people: 12, workFrom: "00:00", workTo: "00:01",
      moveIn: "2099-01-01", moveOut: "2099-12-31", maxCommuteMinutes: 0, intakeApplications: [] })) {
      const tampered = structuredClone(applySnapshot.database);
      tampered.cases.find(item => item.id === applyRequest.id)[key] = value;
      assert.equal((await handleApi("/api/workspace", { ...options({ revision: applySnapshot.revision, database: tampered }), method: "PUT" })).status,
        422, `generic PUT cannot bypass selected analysis application for ${key}`);
    }
    const forgedApplication = structuredClone(applySnapshot.database);
    forgedApplication.cases[0].history.push({ kind: "analysisApplied", applicationId: crypto.randomUUID(), actor: "forged", at: now });
    assert.equal((await handleApi("/api/workspace", { ...options({ revision: applySnapshot.revision, database: forgedApplication }), method: "PUT" })).status, 422);
    const confirm = { action: "confirm-case-analysis", id: analysisRequest.id, revision: applied.revision, analysisId: analyzed.record.intakeAnalysis.id };
    const reviewed = await (await handleApi("/api/workspace", options(confirm))).json();
    assert.equal(reviewed.record.intakeAnalysis.reviewedBy, previewUser.email);
    assert.ok(reviewed.record.intakeAnalysis.reviewedAt);
    const repeatedConfirm = await (await handleApi("/api/workspace", options(confirm))).json();
    assert.equal(repeatedConfirm.replayed, true);
    assert.equal(repeatedConfirm.revision, reviewed.revision);
    analysisProviderMode = "unauthorized";
    const rejected = await handleApi("/api/workspace", options({ ...analysisRequest, revision: reviewed.revision, requestId: crypto.randomUUID() }));
    assert.equal(rejected.status, 503);
    assert.ok(!(await rejected.text()).includes(environment.ANTHROPIC_INTAKE_API_KEY));
    assert.equal((await (await handleApi("/api/workspace")).json()).revision, reviewed.revision, "failed provider requests leave persisted records untouched");
  } finally {
    globalThis.fetch = originalFetch;
    delete environment.ANTHROPIC_INTAKE_API_KEY;
    delete environment.ANTHROPIC_MODEL;
  }
  const contactStart = await (await handleApi("/api/workspace")).json();
  const contactToday = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" }).format(new Date());
  const contactDay = days => new Date(Date.parse(contactToday + "T00:00:00Z") + days * 86400000).toISOString().slice(0, 10);
  const contactRequest = { action: "record-contact", id: "SC-031", revision: contactStart.revision,
    requestId: crypto.randomUUID(), outcome: "no_answer", nextCheckDate: contactToday,
    note: "PRIVATE_CONTACT_NOTE · 이용자에게 연락을 시도했습니다", actor: "forged-client-actor" };
  const contactDenied = await worker.fetch(new Request(new URL("/api/workspace", origin), {
    ...options(contactRequest), headers: { "Content-Type": "application/json", Origin: origin,
      "oai-authenticated-user-id": previewUser.id, "oai-authenticated-user-email": previewUser.email },
  }), environment);
  assert.equal(contactDenied.status, 403, "contact results require a staff session");
  assert.equal((await handleApi("/api/workspace", { ...options(contactRequest),
    headers: { "Content-Type": "application/json", Origin: "https://other.invalid" } })).status, 403);
  const contactResponse = await handleApi("/api/workspace", options(contactRequest));
  assert.equal(contactResponse.status, 200);
  const contacted = await contactResponse.json();
  const contactBefore = contactStart.database.cases.find(item => item.id === contactRequest.id);
  const firstContact = contacted.record.contactLog.at(-1);
  assert.equal(firstContact.id, contactRequest.requestId);
  assert.equal(firstContact.referralId, "");
  assert.equal(firstContact.actor, previewUser.email);
  assert.equal(firstContact.nextCheckDate, contactToday, "today is a valid KST calendar follow-up date");
  for (const key of ["due", "visitDate", "visitTime", "stage", "homeId", "transitId", "referrals"]) {
    assert.deepEqual(contacted.record[key], contactBefore[key], `a general contact must preserve ${key}`);
  }
  assert.equal(contacted.record.history.at(-1).kind, "contactRecorded");
  assert.equal(contacted.record.history.at(-1).contactId, contactRequest.requestId);
  assert.ok(!contacted.record.history.at(-1).detail.includes("PRIVATE_CONTACT_NOTE"));
  const contactRetry = await (await handleApi("/api/workspace", options({ ...contactRequest,
    requestId: contactRequest.requestId.toUpperCase(), revision: 0 }))).json();
  assert.equal(contactRetry.replayed, true);
  assert.equal(contactRetry.revision, contacted.revision);
  assert.deepEqual(contactRetry.record.contactLog, contacted.record.contactLog);
  assert.equal((await handleApi("/api/workspace", options({ ...contactRequest,
    revision: contacted.revision, note: "different payload" }))).status, 409);
  assert.equal((await handleApi("/api/workspace", options({ ...contactRequest,
    id: "SC-032", revision: contacted.revision }))).status, 409, "the request UUID cannot be reused for another case");
  assert.equal((await handleApi("/api/workspace", options({ ...contactRequest, requestId: crypto.randomUUID() }))).status, 409);
  for (const invalid of [
    { outcome: "resolved" }, { nextCheckDate: contactDay(-1) }, { nextCheckDate: "2026-02-30" },
    { nextCheckDate: "" }, { outcome: "waiting", nextCheckDate: "" }, { nextCheckDate: undefined },
    { note: "😀".repeat(501) }, { note: 42 }, { requestId: "invalid" }, { referralId: "bad/id" },
  ]) {
    assert.equal((await handleApi("/api/workspace", options({ ...contactRequest, revision: contacted.revision,
      requestId: crypto.randomUUID(), ...invalid }))).status, 400, `invalid contact is rejected: ${JSON.stringify(invalid).slice(0, 120)}`);
  }
  assert.equal((await (await handleApi("/api/workspace")).json()).revision, contacted.revision,
    "invalid and stale contact attempts do not mutate the workspace");
  assert.equal((await handleApi("/api/workspace", options({ ...contactRequest, id: "SC-999", requestId: crypto.randomUUID(),
    revision: contacted.revision }))).status, 404);
  assert.equal((await handleApi("/api/workspace", options({ ...contactRequest, referralId: "missing-referral", requestId: crypto.randomUUID(),
    revision: contacted.revision }))).status, 404);
  const referralBeforeContact = contacted.record.referrals[0];
  const agencyContactRequest = { ...contactRequest, revision: contacted.revision, requestId: crypto.randomUUID(),
    referralId: referralBeforeContact.id, outcome: "waiting", nextCheckDate: contactDay(2), note: "PRIVATE_AGENCY_CONTACT_NOTE · 기관 회신 대기" };
  const agencyContactResponse = await handleApi("/api/workspace", options(agencyContactRequest));
  assert.equal(agencyContactResponse.status, 200);
  const agencyContact = await agencyContactResponse.json();
  assert.equal(agencyContact.record.referrals[0].nextContactDate, contactDay(2));
  for (const key of ["status", "note", "organization", "phone", "contactPerson"]) {
    assert.equal(agencyContact.record.referrals[0][key], referralBeforeContact[key], `contact attempts do not replace agency ${key}`);
  }
  assert.equal(agencyContact.record.referrals[0].history.length, referralBeforeContact.history.length + 1);
  assert.equal(agencyContact.record.contactLog.at(-1).referralId, referralBeforeContact.id);
  assert.equal(agencyContact.record.contactLog.filter(item => !item.referralId).at(-1).id, contactRequest.requestId,
    "an agency contact does not supersede the latest general applicant reminder");
  const agencyConnected = await (await handleApi("/api/workspace", options({ ...agencyContactRequest,
    revision: agencyContact.revision, requestId: crypto.randomUUID(), outcome: "connected", nextCheckDate: "" }))).json();
  assert.equal(agencyConnected.record.referrals[0].nextContactDate, "");
  assert.equal(agencyConnected.record.referrals[0].status, referralBeforeContact.status, "connected does not resolve or change agency status");
  const closedAgency = await (await handleApi("/api/workspace", options({ action: "update-referral", id: contactRequest.id,
    revision: agencyConnected.revision, referralId: referralBeforeContact.id, status: "resolved" }))).json();
  const closedReplay = await (await handleApi("/api/workspace", options(agencyContactRequest))).json();
  assert.equal(closedReplay.replayed, true);
  assert.equal(closedReplay.revision, closedAgency.revision, "saved contact retries are valid after the agency record closes");
  assert.equal((await handleApi("/api/workspace", options({ ...agencyContactRequest,
    revision: closedAgency.revision, requestId: crypto.randomUUID() }))).status, 409);
  const generalConnected = await (await handleApi("/api/workspace", options({ ...contactRequest,
    revision: closedAgency.revision, requestId: crypto.randomUUID(), outcome: "connected", nextCheckDate: "", note: "😀".repeat(500) }))).json();
  assert.equal(generalConnected.record.contactLog.filter(item => !item.referralId).at(-1).nextCheckDate, "",
    "a connected applicant contact can clear its own pending reminder");
  const contactSnapshot = await (await handleApi("/api/workspace")).json();
  for (const tamper of ["contactLog", "contactRecorded"]) {
    const changed = structuredClone(contactSnapshot.database);
    const target = changed.cases.find(item => item.id === contactRequest.id);
    if (tamper === "contactLog") target.contactLog = [];
    else target.history.push({ kind: "contactRecorded", contactId: crypto.randomUUID(), at: now, actor: "forged" });
    assert.equal((await handleApi("/api/workspace", { ...options({ revision: contactSnapshot.revision, database: changed }), method: "PUT" })).status,
      422, `bulk PUT must protect ${tamper}`);
  }
  // Seed one historical saved attempt in this isolated in-memory database to
  // cover retry after midnight without altering the system clock.
  const historicalId = crypto.randomUUID();
  const historical = structuredClone(contactSnapshot.database);
  historical.homes = historical.homes.filter(home => home.origin === "registered");
  historical.cases.find(item => item.id === "SC-032").contactLog = [{ id: historicalId, referralId: "", outcome: "waiting",
    nextCheckDate: contactDay(-1), note: "historical retry", at: contactDay(-2) + "T03:00:00Z", actor: previewUser.email }];
  connection.prepare("UPDATE dortory_workspace SET contents=?, revision=revision+1 WHERE user_id=?")
    .run(JSON.stringify(historical), "dortory-site-operations");
  const historicalReplay = await (await handleApi("/api/workspace", options({ action: "record-contact", id: "SC-032", revision: 0,
    requestId: historicalId, referralId: "", outcome: "waiting", nextCheckDate: contactDay(-1), note: "historical retry" }))).json();
  assert.equal(historicalReplay.replayed, true);
  assert.equal(historicalReplay.revision, contactSnapshot.revision + 1);
  assert.equal(historicalReplay.record.contactLog.length, 1);
  const contactAudit = connection.prepare("SELECT action,detail FROM dortory_audit_logs WHERE action='case.record-contact'").all();
  assert.equal(contactAudit.length, 4, "each new contact writes one audit entry; retries and failures write none");
  assert.ok(contactAudit.every(entry => entry.detail === ""), "private contact notes are absent from audit details");
  const privateFields = ["referrals", "contactLog", "intakeAnalysis", "intakeApplications", "managementReceipts", "managementHistory", "priority", "nextAction", "assigned"];
  const safeUserCases = await (await handleApi("/api/user/cases")).json();
  assert.ok(safeUserCases.cases.every(item => privateFields.every(key => !Object.hasOwn(item, key))), "private staff management and analysis fields are absent from public case responses");
  const termsSnapshot = await (await handleApi("/api/workspace")).json();
  const writeHousingTerms = (database) => handleApi("/api/workspace",
    { ...options({ revision: termsSnapshot.revision, database }), method: "PUT" });
  const invalidTerms = [
    { minStayDays: "7" }, { minStayDays: 0 }, { minStayDays: 30, maxStayDays: 7 },
    { cookingAnytime: "yes" }, { privateBedroom: 1 }, { homeType: "commercial" },
  ];
  for (const invalid of invalidTerms) {
    const alteredHomes = structuredClone(termsSnapshot.database);
    alteredHomes.homes.find(home => home.id === "preview-home-1").housingTerms = invalid;
    assert.equal((await writeHousingTerms(alteredHomes)).status, 422, "invalid housing terms cannot be persisted");
  }
  const unchangedTerms = await (await handleApi("/api/workspace")).json();
  assert.equal(unchangedTerms.revision, termsSnapshot.revision, "invalid housing terms cannot increment the revision");
  assert.ok(!Object.hasOwn(unchangedTerms.database.homes.find(home => home.id === "preview-home-1"), "housingTerms"));
  const terms = { homeType: "dorm", minStayDays: 7, maxStayDays: 240, family: true, privateKitchen: false,
    cookingAnytime: true, privateBedroom: false };
  const editedHomes = structuredClone(termsSnapshot.database);
  const publicHome = editedHomes.homes.find(home => home.origin === "public");
  assert.ok(publicHome);
  publicHome.housingTerms = { cookingAnytime: "yes" };
  const registeredHome = editedHomes.homes.find(home => home.id === "preview-home-1");
  registeredHome.housingTerms = { ...terms, stepFree: null, staffMemo: "관리용 확인 내용" };
  const unpublishedHome = editedHomes.homes.find(home => home.id === "preview-home-2");
  unpublishedHome.published = false;
  unpublishedHome.housingTerms = terms;
  const unverifiedHome = editedHomes.homes.find(home => home.id === "preview-home-3");
  unverifiedHome.ready = false;
  unverifiedHome.housingTerms = terms;
  assert.equal((await writeHousingTerms(editedHomes)).status, 200);
  const savedTerms = await (await handleApi("/api/workspace")).json();
  for (const id of ["preview-home-1", "preview-home-2", "preview-home-3"]) {
    assert.deepEqual(savedTerms.database.homes.find(home => home.id === id).housingTerms, terms);
  }
  assert.ok(!Object.hasOwn(savedTerms.database.homes.find(home => home.id === publicHome.id), "housingTerms"),
    "the imported public record cannot be annotated without registering it");
  const publicTerms = await (await worker.fetch(new Request(new URL("/api/catalog", origin)), environment)).json();
  assert.deepEqual(publicTerms.homes.map(home => [home.id, home.housingTerms]), [["preview-home-1", terms]],
    "only explicitly published and verified terms reach the public housing catalog");
  connection.close();
  console.log("Local preview verified: migrations, authentication, catalog, published housing terms, case workflow, agency tracking, atomic staff management, protected fields, redacted analysis, review, contact results, KST follow-ups, retries and provider failure isolation.");
  process.exit(0);
}

const mime = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8", ".png": "image/png", ".webp": "image/webp", ".woff": "font/woff", ".woff2": "font/woff2", ".ttf": "font/ttf", ".pdf": "application/pdf", ".txt": "text/plain; charset=utf-8", ".svg": "image/svg+xml" };
const previewHead = '<script>window.dortoryPreview=true;</script>';
let previewVersion = Date.now().toString();
const reloadWatcher = watch(siteRoot, {recursive:true}, () => { previewVersion = Date.now().toString(); });
const liveReloadScript = '<script>(()=>{let version;setInterval(async()=>{try{const current=await(await fetch("/__preview/version",{cache:"no-store"})).text();if(version&&version!==current){if(typeof dirtyForms!=="undefined"&&dirtyForms.size)return;location.reload()}version=current}catch{}},1500)})()</script>';
const server = createServer(async (request, response) => {
  try {
    const url = new URL(request.url || "/", origin);
    if (url.pathname === "/__preview/version") { response.writeHead(200, {"Content-Type":"text/plain","Cache-Control":"no-store"}); response.end(previewVersion); return; }
    if (url.pathname.startsWith("/api/")) {
      const chunks = [];
      let length = 0;
      for await (const chunk of request) {
        length += chunk.length;
        if (length > 2_000_000) { response.writeHead(413); response.end("요청 크기를 확인해 주세요."); return; }
        chunks.push(chunk);
      }
      const body = chunks.length ? Buffer.concat(chunks) : undefined;
      const result = await handleApi(url.pathname + url.search, { method: request.method, headers: request.headers, body });
      const headers = Object.fromEntries(result.headers);
      delete headers["set-cookie"];
      response.writeHead(result.status, headers);
      response.end(Buffer.from(await result.arrayBuffer()));
      return;
    }
    if (!["GET", "HEAD"].includes(request.method)) { response.writeHead(405); response.end(); return; }
    const path = resolve(siteRoot, "." + decodeURIComponent(url.pathname === "/" ? "/index.html" : url.pathname));
    if (!path.startsWith(siteRoot + sep)) { response.writeHead(403); response.end(); return; }
    let contents = await readFile(path);
    if (path.endsWith("index.html")) contents = Buffer.from(contents.toString("utf8").replace("</head>", previewHead + "</head>").replace("</body>", liveReloadScript + "</body>"));
    response.writeHead(200, { "Content-Type": mime[extname(path)] || "application/octet-stream", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
    response.end(request.method === "HEAD" ? undefined : contents);
  } catch (error) {
    if (error.code === "ENOENT") { response.writeHead(404); response.end("파일을 찾을 수 없습니다."); return; }
    console.error("Local preview request:", error.message);
    if (!response.headersSent) response.writeHead(500, { "Content-Type": "application/json; charset=utf-8" });
    response.end(JSON.stringify({ error: "로컬 미리보기 요청을 확인해 주세요." }));
  }
});
server.listen(port, "127.0.0.1", () => {
  console.log(`dortory local preview · ${origin}`);
  console.log(process.argv.includes("--memory")
    ? "Isolated in-memory preview. Example records reset when this process stops."
    : "Local SQLite records persist in .local/dortory.sqlite. Example cases are labelled in the preview.");
});
server.on("error", (error) => { console.error(error.message); connection.close(); process.exitCode = 1; });
process.on("SIGINT", () => server.close(() => { reloadWatcher.close(); connection.close(); process.exit(0); }));
