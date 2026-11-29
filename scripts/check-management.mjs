import assert from "node:assert/strict";
import { randomUUID, webcrypto } from "node:crypto";
import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const source = await readFile(resolve(root, "worker/management.js"), "utf8");
const copy = value => JSON.parse(JSON.stringify(value));
const initial = () => ({
  revision: 7,
  database: {
    nextCase: 34, homes: [{ id: "home-1", ready: true }], transits: [{ id: "transit-1" }],
    cases: [
      { id: "SC-031", stage: "received", assigned: "담당 미지정", due: "", nextAction: "", docs: { checked: [] },
        history: [{ kind: "created", at: "2026-11-21T03:00:00.000Z" }], referrals: [{ id: "referral-1", status: "planned" }] },
      { id: "SC-032", stage: "preparing", assigned: "기존 담당", due: "2026-12-01", priority: "normal", nextAction: "서류 확인",
        history: [], docs: { draft: { text: "기존 초안" } }, homeId: "home-1", transitId: "transit-1", offers: [{ homeId: "home-1" }] },
      { id: "SC-033", stage: "complete", assigned: "미지정", history: [], docs: { result: "제출 완료" } },
    ],
  },
});

function harness(start = initial()) {
  let state = copy(start);
  let writes = 0;
  let forcedStatus = null;
  const audits = [];
  const context = vm.createContext({
    crypto: webcrypto, TextEncoder, Date, structuredClone, MAX_WORKSPACE_BYTES: 1_000_000,
    readOperations: async () => copy(state),
    identity: () => ({ id: "trusted-admin", email: "admin@example.test" }),
    json: (body, status = 200) => ({ status, body }),
    storeOperations: async (db, revision, database, audit) => {
      if (forcedStatus !== null) return forcedStatus;
      if (revision !== state.revision) return 409;
      if (new TextEncoder().encode(JSON.stringify(database)).length > 1_000_000) return 413;
      state = { revision: revision + 1, database: copy(database) };
      writes++;
      audits.push(copy(audit));
      return 200;
    },
  });
  vm.runInContext(source + "\nglobalThis.run = runAdminManagementCommand;", context);
  return {
    run: async body => copy(await context.run(body, {}, { DB: {} })),
    state: () => copy(state), writes: () => writes, audits,
    force: status => { forcedStatus = status; },
  };
}

const command = (changes = { assigned: "새 담당" }, more = {}) => ({
  action: "manage-cases", revision: 7, requestId: randomUUID(), caseIds: ["SC-031", "SC-032"], changes, ...more,
});
const failure = async (test, body, status) => {
  const before = JSON.stringify(test.state());
  const writes = test.writes();
  const result = await test.run(body);
  assert.equal(result.status, status, JSON.stringify(result));
  assert.ok(result.body.error);
  assert.equal(JSON.stringify(test.state()), before, "a failed bulk command must not change any case");
  assert.equal(test.writes(), writes, "a failed bulk command must not persist or audit partial results");
};

const test = harness();
const partial = command({ assigned: " 기존 담당 " });
let result = await test.run({ ...partial, actor: "forged actor", stage: "complete" });
assert.equal(result.status, 200);
assert.equal(result.body.revision, 8);
assert.deepEqual(result.body.changedIds, ["SC-031"]);
assert.deepEqual(result.body.unchangedIds, ["SC-032"]);
assert.equal(result.body.replayed, false);
assert.equal(test.writes(), 1);
assert.deepEqual(result.body.records.map(row => row.id), partial.caseIds);
const first = test.state().database.cases[0];
assert.equal(first.assigned, "기존 담당");
assert.equal(first.history.at(-1).kind, "operationsUpdated");
assert.equal(first.history.at(-1).actor, "admin@example.test");
assert.match(first.history.at(-1).detail, /담당자: 미지정 → 기존 담당/);
assert.equal(first.stage, "received");
assert.deepEqual(first.docs, initial().database.cases[0].docs);
assert.deepEqual(first.referrals, initial().database.cases[0].referrals);
assert.equal(test.state().database.cases[1].history.length, 0);
assert.equal(test.state().database.cases[1].managementReceipts[0].changed, false);
assert.deepEqual(test.state().database.homes, initial().database.homes);
assert.deepEqual(test.state().database.transits, initial().database.transits);
assert.equal(test.audits.length, 1);
assert.equal(test.audits[0][0].id, "trusted-admin");
assert.equal(test.audits[0][1], "case.manage");
assert.deepEqual(JSON.parse(test.audits[0][4]), { selected: 2, changed: 1, unchanged: 1 });
assert.match(first.managementReceipts[0].signature, /^[0-9a-f]{64}$/);

const beforeReplay = JSON.stringify(test.state());
result = await test.run({ ...partial, caseIds: ["SC-032", "SC-031"], requestId: partial.requestId.toUpperCase(), revision: 1 });
assert.equal(result.status, 200, "replay is accepted before stale revision rejection");
assert.equal(result.body.replayed, true);
assert.equal(result.body.revision, 8);
assert.deepEqual(result.body.changedIds, ["SC-031"]);
assert.deepEqual(result.body.unchangedIds, ["SC-032"]);
assert.equal(JSON.stringify(test.state()), beforeReplay);
assert.equal(test.writes(), 1);
await failure(test, { ...partial, changes: { assigned: "다른 담당" }, revision: 8 }, 409);
await failure(test, { ...partial, caseIds: ["SC-033"], revision: 8 }, 409);
await failure(test, command({ priority: "high" }, { revision: 7 }), 409);

const noops = harness();
result = await noops.run(command({ assigned: "", due: "", priority: "normal", nextAction: "" }, { caseIds: ["SC-031", "SC-033"] }));
assert.equal(result.status, 200);
assert.equal(result.body.revision, 7);
assert.deepEqual(result.body.changedIds, []);
assert.deepEqual(result.body.unchangedIds, ["SC-031", "SC-033"]);
assert.equal(noops.writes(), 0);
assert.equal(noops.audits.length, 0);
assert.deepEqual(noops.state(), initial(), "placeholder assignees and an absent priority are semantic no-ops");

const full = harness();
const allFields = command({ assigned: "🙂".repeat(80), due: "2028-02-29", priority: "high", nextAction: "가".repeat(240) });
result = await full.run(allFields);
assert.equal(result.status, 200);
assert.deepEqual(result.body.changedIds, ["SC-031", "SC-032"]);
assert.equal(result.body.records[0].priority, "high");
assert.equal(result.body.records[1].due, "2028-02-29");
assert.deepEqual(result.body.records[1].offers, initial().database.cases[1].offers);
assert.equal(Array.from(result.body.records[0].assigned).length, 80);
const canonicalReplay = await full.run({ ...allFields, changes: {
  nextAction: "가".repeat(240), priority: "high", due: "2028-02-29", assigned: "🙂".repeat(80),
} });
assert.equal(canonicalReplay.body.replayed, true, "field order is immaterial to the request signature");
const clear = await full.run(command({ assigned: "", due: "", nextAction: "", priority: "normal" }, { revision: 8 }));
assert.equal(clear.status, 200);
assert.equal(clear.body.records[0].assigned, "");
assert.equal(clear.body.records[0].due, "");
assert.equal(clear.body.records[0].priority, "normal");
assert.equal(clear.body.records[0].nextAction, "");

const invalid = harness();
for (const body of [
  null, [], {}, command({}, {}), command({ stage: "complete" }), command({ referrals: [] }),
  command({ assigned: null }), command({ assigned: "a".repeat(81) }), command({ assigned: "🙂".repeat(81) }),
  command({ nextAction: "🙂".repeat(241) }), command({ nextAction: 123 }),
  command({ due: "2026-02-30" }), command({ due: "2027-02-29" }), command({ due: "2026-2-01" }), command({ due: null }),
  command({ priority: "urgent" }), command({ priority: "" }), command({ priority: null }),
  command({}, { caseIds: [] }), command({ assigned: "직원" }, { caseIds: ["SC-031", "SC-031"] }),
  command({ assigned: "직원" }, { caseIds: ["SC-031", "bad/id"] }),
  command({ assigned: "직원" }, { caseIds: Array.from({ length: 51 }, (_, i) => `SC-${i}`) }),
  command({ assigned: "직원" }, { requestId: "not-uuid" }), command({ assigned: "직원" }, { requestId: undefined }),
  command({ assigned: "직원" }, { revision: -1 }), command({ assigned: "직원" }, { revision: "7" }),
]) await failure(invalid, body, 400);
await failure(invalid, command({ assigned: "직원" }, { caseIds: ["SC-031", "SC-999"] }), 404);
await failure(invalid, command({ assigned: "직원" }, { revision: 6 }), 409);
assert.equal(invalid.writes(), 0);

const fiftyInitial = initial();
fiftyInitial.database.cases = Array.from({ length: 50 }, (_, i) => ({ id: `SC-${100 + i}`, stage: "received", history: [], docs: {} }));
const fifty = harness(fiftyInitial);
result = await fifty.run(command({ priority: "high" }, { caseIds: fiftyInitial.database.cases.map(row => row.id) }));
assert.equal(result.status, 200);
assert.equal(result.body.changedIds.length, 50);
assert.equal(fifty.writes(), 1, "all selected cases are committed by one CAS operation");
assert.ok(fifty.state().database.cases.every(row => row.priority === "high" && row.history.length === 1));

const receipts = harness();
const original = command({ priority: "high" });
assert.equal((await receipts.run(original)).status, 200);
for (let i = 0; i < 6; i++) {
  assert.equal((await receipts.run(command({ nextAction: `다음 확인 ${i}` }, {
    caseIds: ["SC-032"], revision: receipts.state().revision,
  }))).status, 200);
}
assert.equal(receipts.state().database.cases[0].managementReceipts.length, 1);
assert.equal(receipts.state().database.cases[1].managementReceipts.length, 5);
await failure(receipts, { ...original, revision: receipts.state().revision }, 409);

const conflict = harness();
conflict.force(409);
await failure(conflict, command({ assigned: "저장 충돌" }), 409);
const storeLimit = harness();
storeLimit.force(413);
await failure(storeLimit, command({ assigned: "용량 제한" }), 413);
const oversizedInitial = initial();
oversizedInitial.database.cases[0].notes = "a".repeat(1_000_000);
const oversized = harness(oversizedInitial);
await failure(oversized, command({ assigned: "용량 제한" }), 413);

console.log("Management checks passed · atomic selection, actual changes, trusted history, SHA-256 replay, caps, Unicode, dates and CAS conflicts");
