import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const source = await readFile(resolve(root, "worker/referrals.js"), "utf8");
const catalog = JSON.parse(await readFile(resolve(root, "site/support-data.json"), "utf8"));
let now = Date.parse("2026-11-22T03:00:00.000Z");
class FixedDate extends Date {
  constructor(...args) { super(...(args.length ? args : [now])); }
  static now() { return now; }
}
const fixtureServices = [
  ...catalog.services,
  { id: "expired-fixture", organization: { ko: "종료 기관" }, status: "inquiry", validUntil: "2026-11-21" },
  { id: "deadline-fixture", organization: { ko: "접수 종료 기관" }, status: "open", applicationUntil: "2026-11-21" },
  { id: "same-day-fixture", organization: { ko: "당일 기관" }, status: "open", validUntil: "2026-11-22" },
  { id: "closed-fixture", organization: { ko: "마감 기관" }, status: "closed" },
];
const context = vm.createContext({ SUPPORT_SERVICES: fixtureServices, crypto: { randomUUID }, Date: FixedDate, Intl });
vm.runInContext(source + "\nglobalThis.apply = applyReferralCommand; globalThis.replay = referralReplay;", context);
const apply = (record, command, actor) => context.apply(record, command, actor);
const copy = value => JSON.parse(JSON.stringify(value));
const addCommand = fields => ({ action: "add-referral", serviceId: "immigration-help", ...fields });
const updateCommand = (id, fields) => ({ action: "update-referral", referralId: id, ...fields });
const unchangedError = (record, body, pattern) => {
  const before = JSON.stringify(record);
  const error = apply(record, body);
  assert.equal(typeof error, "string");
  assert.ok(error, "an invalid command must return an error");
  if (pattern) assert.match(error, pattern);
  assert.equal(JSON.stringify(record), before, "invalid requests must not mutate a case");
};

const record = { id: "case-1", stage: "received", history: [] };
assert.equal(apply(record, addCommand({
  id: "client-id", organization: "fake agency", phone: "999", status: "resolved",
  createdAt: "1900-01-01", history: [], actor: "forged actor",
  contactPerson: " 담당자 ", nextContactDate: "2026-11-20", note: " 상담 준비 ",
}), { email: "staff@example.test" }), "");
const referral = record.referrals[0];
assert.match(referral.id, /^[0-9a-f-]{36}$/);
assert.notEqual(referral.id, "client-id");
assert.equal(referral.organization, catalog.services.find(row => row.id === "immigration-help").organization.ko);
assert.equal(referral.phone, "1345");
assert.equal(referral.status, "planned", "new records start as a staff plan, not an external acceptance");
assert.equal(referral.contactPerson, "담당자");
assert.equal(referral.note, "상담 준비");
assert.equal(referral.nextContactDate, "2026-11-20", "overdue follow-ups remain representable");
assert.equal(referral.createdAt, "2026-11-22T03:00:00.000Z");
assert.equal(referral.history.length, 1);
assert.equal(referral.history[0].actor, "staff@example.test");
assert.equal(record.history.length, 0, "the caller owns the case-level workflow history");

for (const status of ["contacted", "in_progress", "resolved"]) {
  now += 60_000;
  assert.equal(apply(record, updateCommand(referral.id, {
    status, note: `${status} 기록`, contactPerson: "기관 담당자", nextContactDate: "2026-12-01",
    organization: "untrusted overwrite", phone: "123", serviceId: "other", createdAt: "1900-01-01",
  }), { label: "담당 직원" }), "");
}
const completed = record.referrals[0];
assert.equal(completed.status, "resolved");
assert.equal(completed.nextContactDate, "", "terminal records must not leave an active follow-up date");
assert.equal(completed.createdAt, referral.createdAt);
assert.equal(completed.organization, referral.organization);
assert.equal(completed.phone, referral.phone);
assert.equal(completed.serviceId, referral.serviceId);
assert.deepEqual(Array.from(completed.history, row => row.status), ["planned", "contacted", "in_progress", "resolved"]);
assert.ok(completed.history.every((entry, i, entries) => !i || entry.at >= entries[i - 1].at));

now -= 600_000;
assert.equal(apply(record, updateCommand(referral.id, { status: "contacted", nextContactDate: "2026-12-03", note: "추가 확인" })), "");
assert.equal(record.referrals[0].status, "contacted", "staff may reopen a completed record");
assert.equal(record.referrals[0].updatedAt, completed.updatedAt, "server clock changes do not reorder history");
assert.equal(apply(record, updateCommand(referral.id, { status: "unavailable", nextContactDate: "2026-12-03" })), "");
assert.equal(record.referrals[0].nextContactDate, "");

unchangedError(record, { action: "remove-referral" });
unchangedError(record, addCommand({ serviceId: "unknown-service" }));
unchangedError(record, addCommand({ serviceId: "__proto__" }));
unchangedError(record, addCommand({ serviceId: "closed-fixture" }));
unchangedError(record, addCommand({ serviceId: "expired-fixture" }));
unchangedError(record, addCommand({ serviceId: "deadline-fixture" }));
unchangedError(record, addCommand({ serviceId: "marriage-korean-2026" }));
unchangedError(record, addCommand({ note: "a".repeat(801) }));
unchangedError(record, addCommand({ contactPerson: "가".repeat(81) }));
unchangedError(record, addCommand({ contactPerson: 12 }));
unchangedError(record, addCommand({ nextContactDate: null }));
unchangedError(record, addCommand({ nextContactDate: "2026-02-30" }));
unchangedError(record, addCommand({ nextContactDate: "2026-2-03" }));
unchangedError(record, updateCommand("missing", { status: "contacted" }));
unchangedError(record, { action: "update-referral", status: "contacted" });
unchangedError(record, updateCommand(referral.id, { status: "sent-to-agency" }));
unchangedError(record, updateCommand(referral.id, { status: null }));
unchangedError(record, updateCommand(referral.id, { status: "resolved", nextContactDate: "2026-04-31" }));
unchangedError(record, updateCommand(referral.id, { note: "🙂".repeat(801) }));
unchangedError(record, updateCommand(referral.id, { organization: "overwrite only" }));

const unicode = { id: "unicode" };
assert.equal(apply(unicode, addCommand({ contactPerson: "🙂".repeat(80), note: "🙂".repeat(800), nextContactDate: "2028-02-29" })), "");
assert.equal(Array.from(unicode.referrals[0].note).length, 800);
unchangedError(unicode, addCommand({ nextContactDate: "2027-02-29" }));
const sameDay = {};
assert.equal(apply(sameDay, addCommand({ serviceId: "same-day-fixture" })), "", "end dates are inclusive in Korea time");

const many = { id: "many" };
for (let i = 0; i < 30; i++) assert.equal(apply(many, addCommand({})), "");
assert.equal(new Set(many.referrals.map(row => row.id)).size, 30);
unchangedError(many, addCommand({}), /30/);
const manyId = many.referrals[0].id;
for (let i = 0; i < 60; i++) {
  now += 1000;
  assert.equal(apply(many, updateCommand(manyId, { status: "in_progress", note: `확인 ${i}` })), "");
}
assert.equal(many.referrals.length, 30);
assert.equal(many.referrals[0].history.length, 50);
assert.equal(many.referrals[0].history[0].note, "확인 10");
assert.equal(many.referrals[0].history.at(-1).note, "확인 59");
assert.equal(many.referrals[0].createdAt, "2026-11-22T02:53:00.000Z");
assert.ok(many.referrals[0].history.every((entry, i, entries) => !i || entry.at >= entries[i - 1].at));

const invalidHistory = copy(record);
invalidHistory.referrals[0].history = {};
unchangedError(invalidHistory, updateCommand(referral.id, { note: "기록" }));
unchangedError({ referrals: {} }, addCommand({}));
assert.ok(apply(null, addCommand({})));
assert.ok(apply({}, null));
assert.ok(apply({}, []));

const replayRecord = {};
const requestId = randomUUID();
const replayCommand = addCommand({ requestId, note: "원래 상담 요청", nextContactDate: "2026-12-01" });
assert.equal(context.replay(replayRecord, replayCommand), false);
assert.equal(apply(replayRecord, replayCommand), "");
assert.equal(replayRecord.referrals[0].clientRequest, requestId);
assert.equal(context.replay(replayRecord, replayCommand), true);
const replayBefore = JSON.stringify(replayRecord);
assert.equal(apply(replayRecord, replayCommand), "");
assert.equal(JSON.stringify(replayRecord), replayBefore, "an identical retry must not append or rewrite a record");
assert.equal(apply(replayRecord, updateCommand(replayRecord.referrals[0].id, { status: "resolved", note: "회신 완료" })), "");
assert.equal(context.replay(replayRecord, replayCommand), true, "a retry still matches its original payload after subsequent edits");
const afterResolution = JSON.stringify(replayRecord);
assert.equal(apply(replayRecord, { ...replayCommand, requestId: requestId.toUpperCase() }), "");
assert.equal(JSON.stringify(replayRecord), afterResolution);
assert.equal(context.replay(replayRecord, { ...replayCommand, note: "다른 요청" }), false);
unchangedError(replayRecord, { ...replayCommand, note: "다른 요청" });
unchangedError(replayRecord, { ...replayCommand, serviceId: "rights-help" });
unchangedError(replayRecord, { ...replayCommand, requestId: "not-a-uuid" });
unchangedError(replayRecord, { ...replayCommand, requestId: null });
unchangedError(replayRecord, { ...replayCommand, requestId: "" });
assert.equal(context.replay(null, null), false);
assert.equal(context.replay({}, []), false);
assert.equal(context.replay(replayRecord, { ...replayCommand, requestId: "" }), false);
assert.equal(context.replay(replayRecord, { ...replayCommand, note: "a".repeat(801) }), false);
const atLimitReplay = { referrals: [copy(replayRecord.referrals[0]), ...many.referrals.slice(1)] };
assert.equal(atLimitReplay.referrals.length, 30);
assert.equal(apply(atLimitReplay, replayCommand), "", "retries remain harmless when the case has reached its cap");
assert.equal(atLimitReplay.referrals.length, 30);

console.log("Referral checks passed · catalog identity, atomic validation, statuses, dates, Unicode, history, limits and idempotent add retries");
