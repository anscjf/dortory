import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import vm from "node:vm";
import { brotliDecompressSync } from "node:zlib";
import { extendSupportKnowledge } from "./support-knowledge.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const read = (name) => readFile(resolve(root, name), "utf8");
const data = JSON.parse(await read("site/support-data.json"));
const ids = (rows) => new Set(rows.map((row) => row.id));
const sourceIds = ids(data.sources);
const profiles = ids(data.profiles);
const topics = ids(data.topics);
assert.equal(data.version, 1);
for (const key of ["sources", "services", "profiles", "topics", "checklists"]) {
  assert.equal(ids(data[key]).size, data[key].length, `${key}: duplicate ID`);
}
for (const source of data.sources) {
  const sourceUrl = new URL(source.url);
  assert.ok(["https:", "http:"].includes(sourceUrl.protocol));
  assert.ok(!sourceUrl.username && !sourceUrl.password);
  assert.ok(source.publisher && source.checkedAt, source.id);
  for (const lang of ["ko", "vi", "en"]) assert.ok(source.summary[lang], `${source.id}: ${lang}`);
}
for (const item of [...data.services, ...data.checklists]) {
  assert.ok(item.profiles.every((id) => id === "all" || profiles.has(id)), item.id);
  assert.ok(item.topics.every((id) => topics.has(id)), item.id);
  assert.ok(item.sourceIds.length && item.sourceIds.every((id) => sourceIds.has(id)), item.id);
  for (const task of item.steps || item.tasks || []) {
    assert.ok(task.id && task.text.ko && task.text.vi && task.text.en, item.id);
    assert.ok((task.sourceIds || []).every((id) => sourceIds.has(id)), task.id);
  }
}
assert.equal(data.sources.find((row) => row.id === "dorm-law").kind, "law");
assert.equal(data.sources.find((row) => row.id === "dorm-law").publishedAt, null, "an effective date is not a publication date");
assert.ok(data.checklists.find((row) => row.id === "housing-visit").note.ko.includes("인증이 아닙니다"));

const base = JSON.parse(await read("worker/knowledge.json"));
const baseCount = base.chunks.length;
const extended = extendSupportKnowledge(base, data);
assert.equal(base.chunks.length, baseCount, "do not mutate the housing corpus");
assert.equal(extended.chunks.length, baseCount + data.sources.length);
assert.equal(extendSupportKnowledge(extended, data).chunks.length, extended.chunks.length, "merging must be idempotent");

const storage = new Map();
const context = vm.createContext({
  URL, URLSearchParams, Intl, Date, AbortSignal, structuredClone,
  uiLanguage: "ko", fixture: data,
  localStorage: { getItem: (key) => storage.get(key) || null, setItem: (key, value) => storage.set(key, value) },
  readRoute: () => ({ path: "/", params: new URLSearchParams() }),
});
vm.runInContext(await read("site/support-interface.js"), context);
const run = (code) => vm.runInContext(code, context);
run('supportCatalogState = {status:"loaded", data:fixture, error:""}; supportToday = () => "2026-11-22";');
assert.ok(run("supportValidCatalog(fixture)"));
assert.equal(run('supportMatches(fixture.services.find(s => s.id === "marriage-korean-2026"), {profile:"worker",topic:"all"})'), false);
assert.equal(run('supportMatches(fixture.services.find(s => s.id === "family-help"), {profile:"worker",topic:"family"})'), true);
assert.equal(run('supportMatches(fixture.services.find(s => s.id === "shelter-inquiry"), {profile:"seasonal",topic:"housing"})'), false);
assert.equal(run('supportStatus(fixture.services.find(s => s.id === "marriage-korean-2026")).ended'), true);
assert.equal(run('supportStatus({status:"open",validUntil:"2026-11-21",applicationUntil:"2026-11-30"}).ended'), true);
assert.equal(run('supportStatus({validFrom:"2027-01-01"}).text'), "운영·행사 시작 전");
assert.equal(run('supportSafeUrl("javascript:alert(1)")'), "");
assert.equal(run('supportSafeUrl("https://user:password@example.com")'), "");
assert.ok(!run('supportEscape("<img src=x onerror=alert(1)>")').includes("<img"));
assert.ok(!run('renderSupportPage(new URLSearchParams("view=find&profile=worker"))').includes('data-support-owner="marriage-korean-2026"'));

run('supportWritePreparation([{kind:"checklist",ownerId:"housing-visit",taskId:"fire",done:false,inspectionStatus:"needs-fix"},{kind:"service",ownerId:"immigration-help",taskId:"call",done:true}]); supportPreparation = null;');
assert.equal(run('supportResolvedPreparation().find(item => item.taskId === "fire").inspectionStatus'), "needs-fix");
const printable = run("supportPrintReport()");
assert.match(printable, /보완 필요/);
assert.match(printable, /인증이 아닙니다/);
assert.match(printable, /1345/);
assert.match(printable, /moel\.go\.kr/);
assert.ok(run('renderSupportPage(new URLSearchParams("view=prep"))').includes("이 기기에만 저장"));
context.uiLanguage = "zh";
assert.ok(run('renderSupportPage(new URLSearchParams("view=find"))').includes("English is shown"));
assert.equal(run("supportLocale()"), "en");
context.uiLanguage = "vi";
assert.ok(run('renderSupportPage(new URLSearchParams("view=prep"))').includes("Chỉ lưu trên thiết bị"));
context.uiLanguage = "ko";

context.fetch = async () => ({ ok: false });
assert.equal(await run("loadSupportCatalog({retry:true})"), null);
assert.ok(run('renderSupportPage(new URLSearchParams())').includes("data-support-retry"));
context.fetch = async () => ({ ok: true, json: async () => data });
await run("loadSupportCatalog({retry:true})");
assert.equal(run("supportCatalogState.status"), "loaded");

const { default: worker } = await import(pathToFileURL(resolve(root, "dist/server/index.js")).href);
const request = (path, init) => worker.fetch(new Request(`https://dortory.invalid${path}`, init), {});
const assetResponse = await request("/support-data.json");
assert.equal(assetResponse.status, 200);
assert.match(assetResponse.headers.get("Content-Type"), /application\/json/);
assert.deepEqual(await assetResponse.json(), data, "compact production JSON must preserve the source data");
for (const name of ["maplibre-gl-5.19.0.js", "fontkit.umd.min.js", "pdf-lib.min.js"]) {
  const response = await request(`/vendor/${name}`);
  assert.equal(response.headers.get("Content-Encoding"), "br");
  const decoded = brotliDecompressSync(Buffer.from(await response.arrayBuffer()));
  assert.deepEqual(decoded, await readFile(resolve(root, "site/vendor", name)), `${name}: transport compression must preserve the library`);
  const head = await request(`/vendor/${name}`, { method: "HEAD" });
  assert.equal(head.headers.get("Content-Encoding"), "br");
  assert.equal((await head.arrayBuffer()).byteLength, 0);
}
const status = await (await request("/api/rag/status")).json();
assert.equal(status.support_sources, data.sources.length);
assert.equal(status.units, baseCount + data.sources.length);
const checks = [
  ["숙소 소화기와 화재감지기 점검", "support-dorm-facility-2026"],
  ["서천 한국어 교실 문의", "support-family-programs"],
  ["어업 계절근로자 사전교육", "support-seasonal-ordinance"],
  ["1345 베트남어 상담시간", "support-1345"],
  ["1577 일터 고용허가 상담", "support-foreign-worker-helpline"],
  ["임금체불 여권압수 인권침해", "support-1345-rights"],
];
for (const [question, id] of checks) {
  const response = await request("/api/rag/query", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ question }) });
  assert.equal(response.status, 200, question);
  const result = await response.json();
  const expected = extended.sources[id];
  assert.ok(result.evidence.some((item) => item.url === expected.url), `${question}: missing ${id}`);
}
console.log(`Support verified: ${data.sources.length} sources, ${data.services.length} guides, ${data.checklists.length} checklists; eligibility, dates, inspection persistence, printing, locales, retry, production JSON and 6 evidence queries.`);
