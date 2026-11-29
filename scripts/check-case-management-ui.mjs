// Local browser regression checks. Every API write is blocked at the browser
// network boundary; save/replay/conflict responses below are page-local mocks.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";

const option = name => { const index = process.argv.indexOf(name); return index < 0 ? "" : process.argv[index + 1]; };
const base = option("--base-url") || "http://127.0.0.1:4183";
assert(["127.0.0.1", "localhost"].includes(new URL(base).hostname), "Run only against a local preview.");
const require = createRequire(import.meta.url);
const { chromium } = require(option("--playwright-module") || process.env.PLAYWRIGHT_MODULE || "playwright");
const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || "msedge", headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1050 } });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.route("**/__preview/version", route => route.fulfill({ contentType: "application/json", body: '{"version":"case-management-qa"}' }));
  await page.route("**/api/**", route => ["GET", "HEAD"].includes(route.request().method()) ? route.continue() : route.abort("blockedbyclient"));
  await page.goto(base + "/#/staff/cases/SC-031/info");
  await page.waitForSelector("[data-case-management]");
  assert.equal(await page.locator("[data-case-management-reload]").isVisible(), false);
  await page.evaluate(() => {
    const originalFetch = window.fetch.bind(window);
    const q = window.__caseManagementQa = { base: { database: structuredClone(adminDatabase), revision: workspaceRevision, availability: registryAvailability }, posts: [], gets: 0, mode: "immediate", status: 200, getFail: false };
    q.id = context.caseId; q.otherId = q.base.database.cases.find(row => row.id !== q.id).id;
    window.fetch = async (input, options = {}) => {
      const url = new URL(typeof input === "string" ? input : input.url, location.href);
      const method = String(options.method || input?.method || "GET").toUpperCase();
      if (url.pathname === "/api/workspace") {
        if (method === "POST") {
          const body = JSON.parse(options.body);
          if (body.action !== "manage-cases") throw Error("Unexpected write blocked");
          q.posts.push(body);
          if (q.mode === "deferred") return await new Promise(resolve => { q.resolve = resolve; });
          return Response.json(q.response, { status: q.status });
        }
        if (method === "GET") { q.gets++; return q.getFail ? Response.json({ error: "Mock reload unavailable" }, { status: 503 }) : Response.json(q.workspace); }
      }
      if (!["GET", "HEAD"].includes(method)) throw Error("Unexpected write blocked");
      return originalFetch(input, options);
    };
    q.reset = () => {
      adminDatabase = structuredClone(q.base.database); database = adminDatabase; workspaceRevision = q.base.revision;
      dirtyForms.clear(); caseManagementStates.clear(); caseAnalysisDrafts.clear(); writingCaseStep = false; writingWorkspace = false; pendingWorkspace = null;
      q.posts = []; q.gets = 0; q.getFail = false; q.mode = "immediate"; q.status = 200;
      history.replaceState(null, "", "#/staff/cases/" + q.id + "/info"); context = readRoute(); render(false);
    };
    q.record = changes => ({ ...structuredClone(q.base.database.cases.find(row => row.id === q.id)), ...changes });
    q.prepare = changes => {
      const root = document.querySelector("[data-case-management]"); const form = root.querySelector("form");
      for (const [key, value] of Object.entries(changes)) { const input = form.elements.namedItem(key); input.value = value; input.dispatchEvent(new Event("input", { bubbles: true })); }
      q.pending = caseManagementSave(root, form, caseManagementStates.get(q.id));
    };
    q.reset();
  });

  const inFlight = await page.evaluate(() => {
    const q = __caseManagementQa; q.mode = "deferred";
    q.response = { records: [q.record({ assigned: "브라우저 모의 담당", nextAction: "브라우저 모의 다음 확인" })], revision: q.base.revision + 1, changedIds: [q.id] };
    q.prepare({ assigned: "브라우저 모의 담당", nextAction: "브라우저 모의 다음 확인" });
    const other = document.querySelector("[data-analysis-form] textarea"); other.value = "요청 중 입력한 상담 초안"; other.dispatchEvent(new Event("input", { bubbles: true }));
    history.replaceState(null, "", "#/staff/cases/" + q.id + "/history"); context = readRoute(); render(false);
    const root = document.querySelector("[data-case-management]");
    document.querySelector("[data-analysis-form] textarea").focus();
    return { busy: root.querySelector("form").getAttribute("aria-busy"), disabled: [...root.querySelectorAll("input,select,button")].every(control => control.disabled), other: document.querySelector("[data-analysis-form] textarea").value };
  });
  assert.deepEqual(inFlight, { busy: "true", disabled: true, other: "요청 중 입력한 상담 초안" });
  const completed = await page.evaluate(async () => {
    const q = __caseManagementQa; q.resolve(Response.json(q.response)); await q.pending;
    const root = document.querySelector("[data-case-management]"); const other = document.querySelector("[data-analysis-form] textarea");
    return { assigned: root.querySelector('[name="assigned"]').value, saved: root.querySelector("[data-case-management-result]").textContent.includes("저장했습니다"), other: other.value, focus: document.activeElement === other, stage: currentRecord().stage, originalStage: q.base.database.cases.find(row => row.id === q.id).stage, keys: Object.keys(q.posts[0].changes).sort(), heading: document.querySelector(".desk-case-workspace > .wrap.page > .page-heading > div > p").textContent, expectedHeading: currentRecord().channel === "demo" ? currentRecord().alias : "브라우저 모의 담당" };
  });
  assert.equal(completed.saved, true); assert.equal(completed.assigned, "브라우저 모의 담당");
  assert.equal(completed.other, "요청 중 입력한 상담 초안"); assert.equal(completed.focus, true);
  assert.equal(completed.stage, completed.originalStage); assert.deepEqual(completed.keys, ["assigned", "nextAction"]);

  const replayFailure = await page.evaluate(async () => {
    const q = __caseManagementQa; q.reset(); const record = q.record({ nextAction: "재시도 초안" });
    q.workspace = structuredClone(q.base); q.workspace.revision += 4;
    q.workspace.database.cases = q.workspace.database.cases.map(row => row.id === q.id ? record : row.id === q.otherId ? { ...row, assigned: "다른 담당자 최신 배정" } : row);
    q.response = { records: [record], revision: q.workspace.revision, replayed: true, changedIds: [q.id] }; q.getFail = true;
    q.prepare({ nextAction: "재시도 초안" }); await q.pending;
    return { gets: q.gets, revision: workspaceRevision, expected: q.base.revision, draft: document.querySelector('[data-case-management] [name="nextAction"]').value, dirty: dirtyForms.has(caseManagementFormId(q.id)), requestId: q.posts[0].requestId, error: document.querySelector("[data-case-management-error]").textContent };
  });
  assert.equal(replayFailure.gets, 1); assert.equal(replayFailure.revision, replayFailure.expected); assert.equal(replayFailure.draft, "재시도 초안"); assert.equal(replayFailure.dirty, true); assert(replayFailure.error.includes("최신 전체 기록"));
  const replaySuccess = await page.evaluate(async () => {
    const q = __caseManagementQa; q.getFail = false; q.prepare({ nextAction: "재시도 초안" }); await q.pending;
    return { gets: q.gets, revision: workspaceRevision, expected: q.workspace.revision, reused: q.posts[0].requestId === q.posts[1].requestId, dirty: dirtyForms.has(caseManagementFormId(q.id)), other: adminDatabase.cases.find(row => row.id === q.otherId).assigned };
  });
  assert.equal(replaySuccess.gets, 2); assert.equal(replaySuccess.revision, replaySuccess.expected); assert.equal(replaySuccess.reused, true); assert.equal(replaySuccess.dirty, false); assert.equal(replaySuccess.other, "다른 담당자 최신 배정");

  const conflict = await page.evaluate(async () => {
    const q = __caseManagementQa; q.reset(); q.status = 409; q.response = { error: "Mock revision conflict" }; q.prepare({ nextAction: "충돌 후 유지할 초안" }); await q.pending;
    const visible = !document.querySelector("[data-case-management-reload]").hidden;
    q.workspace = structuredClone(q.base); q.workspace.revision++;
    q.workspace.database.cases = q.workspace.database.cases.map(row => row.id === q.id ? { ...row, assigned: "다른 담당자", due: "2026-12-10" } : row);
    await caseManagementReload(caseManagementStates.get(q.id));
    const state = caseManagementStates.get(q.id);
    return { visible, changes: caseManagementChanges(state), assigned: state.values.assigned, due: state.values.due, dirty: dirtyForms.has(caseManagementFormId(q.id)) };
  });
  assert.equal(conflict.visible, true); assert.deepEqual(conflict.changes, { nextAction: "충돌 후 유지할 초안" }); assert.equal(conflict.assigned, "다른 담당자"); assert.equal(conflict.due, "2026-12-10"); assert.equal(conflict.dirty, true);

  await page.evaluate(() => __caseManagementQa.reset());
  await page.locator("[data-case-management-me]").click();
  assert.equal(await page.locator('[data-case-management] [name="assigned"]').inputValue(), await page.evaluate(() => adminState.email));
  for (const days of [0, 1, 3]) {
    await page.locator(`[data-case-management-date="${days}"]`).click();
    assert.equal(await page.locator('[data-case-management] [name="due"]').inputValue(), await page.evaluate(days => new Date(Date.parse(managementToday() + "T12:00:00Z") + days * 86400000).toISOString().slice(0, 10), days));
  }
  await page.locator('[data-case-management-date="clear"]').click();
  assert.equal(await page.locator('[data-case-management] [name="due"]').inputValue(), "");
  await page.locator("[data-case-management-reset]").click();
  const artifacts = option("--artifacts");
  if (artifacts) { await mkdir(artifacts, { recursive: true }); await page.screenshot({ path: join(artifacts, "case-management-desktop-qa.png") }); }
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  if (artifacts) await page.screenshot({ path: join(artifacts, "case-management-mobile-qa.png") });
  assert.deepEqual(errors, []);
  console.log("Case operations browser checks passed: only changed fields, unchanged stage, pending same-case route remount, other draft/focus preserved, replay snapshot reconciliation, failed snapshot retry ID, conflict rebase, account prefill, date shortcuts, and 390px layout. All API writes were mocked or blocked.");
} finally { await browser.close(); }
