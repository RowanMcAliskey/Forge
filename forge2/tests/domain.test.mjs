import { test } from "node:test";
import assert from "node:assert/strict";
import {
  compile,
  newSession,
  reduce,
  elapsed,
  active,
  remaining,
  eligibility,
  advance,
  waves,
} from "../dist/domain.js";
import { catalog, item, tracks, templates } from "../dist/seed.js";
import { validate, parseBackup, fresh } from "../dist/storage.js";
globalThis.localStorage = { getItem: () => null };
const flags = {
  upper: true,
  overhead: true,
  hanging: true,
  neck: true,
  symptoms: false,
};
const template = (items) => ({
  id: "test",
  name: "Test",
  version: 1,
  blocks: [{ kind: "group", id: "block", name: "MASTERY", rounds: 1, items }],
});
const session = (i = item("hollow", 20, 1, "countdown")) => {
  i.prepSec = 0;
  const t = template([i]);
  return newSession("s", t, compile(t, catalog), 1000, flags);
};
let id = 0;
const act = (s, type, now, extra = {}) =>
  reduce(s, { type, now, eventId: String(++id), ...extra });
test("compiler: paired mobility, prep and no extra final rest", () => {
  const i = item("hollow", 20, 3, "countdown", "both", 30);
  i.pair = item("cat", 5, 1, "mobility_reps");
  const p = compile(template([i]), catalog);
  assert.equal(p.length, 11);
  assert.deepEqual(
    p.slice(0, 4).map((s) => s.mode),
    ["prep", "countdown", "mobility_reps", "rest"],
  );
  assert.equal(p.at(-1).mode, "mobility_reps");
  assert.equal(new Set(p.map((p) => p.id)).size, 11);
});
test("nested circuits and unilateral ordering", () => {
  const t = template([]);
  t.blocks[0].rounds = 2;
  t.blocks[0].items = [
    {
      kind: "group",
      id: "nested",
      name: "PRIME",
      rounds: 2,
      items: [item("cossack", 5, 1, "manual_reps", "left-right")],
    },
  ];
  const steps = compile(t, catalog);
  assert.equal(steps.length, 8);
  assert.deepEqual(
    steps.slice(0, 2).map((s) => s.side),
    ["left", "right"],
  );
});
test("invalid duration, cycles, expansion and depth rejected", () => {
  const i = item("hollow", -1);
  assert.throws(() => compile(template([i]), catalog));
  const t = template([]);
  t.blocks[0].items.push(t.blocks[0]);
  assert.throws(() => compile(t, catalog));
  const huge = template(
    Array.from({ length: 100 }, () => item("hollow", 20, 30, "countdown")),
  );
  assert.throws(() => compile(huge, catalog));
  const pair = item("cat");
  pair.pair = pair;
  assert.throws(() => compile(template([pair]), catalog));
});
test("safety omits restricted work and neurological flag blocks tagged work", () => {
  const t = template([item("row"), item("bike", 10, 1, "countdown")]);
  assert.equal(
    compile(t, catalog, { ...flags, upper: false }).some(
      (s) => s.exerciseId === "row",
    ),
    false,
  );
  assert.equal(
    compile(t, catalog, { ...flags, symptoms: true }).some(
      (s) => s.exerciseId === "row",
    ),
    false,
  );
});
test("20s deadline survives delayed tick without cascading or credit", () => {
  let s = act(session(), "START_STEP", 1000);
  s = act(s, "RECONCILE", 61000);
  assert.equal(s.status, "awaiting_confirmation");
  assert.equal(s.index, 0);
  assert.equal(s.results.length, 0);
  assert.equal(s.activeMs, 20000);
  assert.equal(remaining(s, 61000), 0);
  assert.equal(act(s, "RECONCILE", 62000), s);
});
test("pause excludes paused time and reestablishes deadline", () => {
  let s = act(session(), "START_STEP", 1000);
  s = act(s, "PAUSE", 6000);
  assert.equal(s.remainingMs, 15000);
  assert.equal(active(s, 100000), 5000);
  s = act(s, "RESUME", 101000);
  assert.equal(s.deadline, 116000);
  assert.equal(elapsed(s, 106000), 10000);
});
test("manual repetitions never expire and require actual input", () => {
  let s = act(session(item("bridge", 8)), "START_STEP", 1000);
  assert.equal(act(s, "TICK", 100000), s);
  assert.equal(s.deadline, null);
  assert.throws(() => act(s, "COMPLETE_STEP", 3000));
  s = act(s, "COMPLETE_STEP", 5000, { actual: { reps: 8 } });
  assert.equal(s.results[0].actual.reps, 8);
});
test("early completion is partial, restart produces no duplicate, undo removes result", () => {
  let s = act(session(), "START_STEP", 1000);
  s = act(s, "RESTART_STEP", 4000);
  assert.equal(s.results.length, 0);
  s = act(s, "START_STEP", 5000);
  s = act(s, "COMPLETE_STEP", 10000);
  assert.equal(s.results[0].status, "partial");
  assert.equal(s.results[0].actual.seconds, 5);
  s = act(s, "UNDO_TRANSITION", 11000);
  assert.equal(s.results.length, 0);
  assert.equal(s.index, 0);
  assert.equal(s.status, "paused");
  assert.equal(s.stepElapsedMs, 5000);
  assert.equal(s.remainingMs, 15000);
});
test("skip reason, duplicate events, invalid actions and revisions", () => {
  let s = session();
  s = act(s, "SKIP_STEP", 1000, {
    reason: "Equipment unavailable",
    eventId: "one",
  });
  assert.equal(s.results[0].reason, "Equipment unavailable");
  assert.equal(reduce(s, { type: "SKIP_STEP", eventId: "one", now: 1000 }), s);
  assert.equal(act(s, "NOT_REAL", 1000), s);
  assert.throws(() => act(s, "PAUSE", 1000, { expectedRevision: 99 }));
});
test("rest adjustment only affects rest, clamped, no negative timer", () => {
  let s = session();
  assert.equal(act(s, "ADJUST_REST", 1000, { seconds: 15 }), s);
  s = session(item("breath", 30, 1, "rest"));
  s = act(s, "START_STEP", 1000);
  s = act(s, "ADJUST_REST", 2000, { seconds: -100 });
  assert.equal(remaining(s, 2000), 0);
  s = act(s, "TICK", 2000);
  assert.equal(s.status, "awaiting_confirmation");
});
test("roundtrip restores exact paused and running state", () => {
  let s = act(session(), "START_STEP", 1000);
  assert.equal(remaining(JSON.parse(JSON.stringify(s)), 12000), 9000);
  s = act(s, "PAUSE", 3000);
  assert.equal(remaining(JSON.parse(JSON.stringify(s)), 12000), 18000);
});
test("clock jumps pause for review", () => {
  let s = act(session(), "START_STEP", 5000);
  s = act(s, "RECONCILE", 1000);
  assert.equal(s.status, "paused");
  assert.match(s.review, /Clock/);
});
test("finalization is idempotent and immutable; snapshots isolated", () => {
  const i = item("bridge");
  let s = session(i);
  i.target = 999;
  assert.equal(s.steps[0].target, 8);
  s = act(s, "END_SESSION", 2000, { notes: "Partial workout" });
  assert.equal(s.status, "completed");
  assert.equal(act(s, "END_SESSION", 3000), s);
  assert.equal(s.notes, "Partial workout");
});
test("exact rounded wave values and recovery weeks", () => {
  assert.deepEqual(waves["15"][7], [5, 5]);
  assert.deepEqual(waves["15"][11], [5, 8]);
  assert.deepEqual(waves["5"][7], [5, 2]);
  assert.deepEqual(waves["30"][10], [5, 30]);
  assert.equal(
    Object.values(waves).every((w) => w.length === 12),
    true,
  );
});
function evidence(sid) {
  const i = item("hollow", 20, 3, "countdown");
  i.prepSec = 0;
  let s = session(i);
  s.id = sid;
  for (let n = 0; n < 3; n++) {
    s = act(s, "START_STEP", 1000 + n * 21000);
    s = act(s, "COMPLETE_STEP", 21000 + n * 21000, {
      quality: true,
      rom: true,
      actual: { seconds: 20 },
    });
  }
  s = act(s, "END_SESSION", 65000);
  s.nextDay = true;
  return s;
}
test("mastery needs two distinct sessions, next-day, quality, no symptoms or deload", () => {
  const t = tracks[0];
  const e = catalog.find((e) => e.id === "hollow");
  const a = evidence("a"),
    b = evidence("b");
  assert.equal(eligibility(t, [a], e, flags).eligible, false);
  assert.equal(eligibility(t, [a, a], e, flags).eligible, false);
  assert.equal(eligibility(t, [a, b], e, flags).eligible, true);
  for (const changed of [
    { ...b, nextDay: false },
    { ...b, deload: true },
    { ...b, results: b.results.map((r) => ({ ...r, quality: false })) },
    { ...b, results: b.results.map((r) => ({ ...r, symptoms: true })) },
    { ...b, results: b.results.slice(1) },
  ])
    assert.equal(eligibility(t, [a, changed], e, flags).eligible, false);
  const next = advance(t, ["a", "b"], 70000);
  assert.equal(next.target, 30);
  assert.equal(eligibility(next, [a, b], e, flags).eligible, false);
  assert.throws(() => advance(next, ["a", "b"], 80000));
});
test("double progression requires weight and RIR, never mutates workout", () => {
  const t = {
    ...tracks[0],
    model: "double",
    unit: "reps",
    target: 12,
    weight: 50,
  };
  const a = evidence("a"),
    b = evidence("b");
  for (const s of [a, b])
    for (const r of s.results) {
      r.actual = { reps: 12, weight: 50, rir: 2 };
    }
  const e = catalog.find((e) => e.id === "hollow");
  assert.equal(eligibility(t, [a, b], e, flags).eligible, true);
  delete b.results[0].actual.weight;
  assert.equal(eligibility(t, [a, b], e, flags).eligible, false);
  assert.equal(advance(t, ["a", "b"], 1).weight, 55);
  assert.equal(t.weight, 50);
});
test("backup schema validates, rejects corruption, retains legacy archive", () => {
  const d = fresh();
  assert.equal(validate(d), d);
  assert.throws(() => parseBackup("{"));
  assert.throws(() => parseBackup(JSON.stringify({ schemaVersion: 99 })));
  assert.throws(() => parseBackup(" ".repeat(10_000_001)));
  const legacy = { version: 1, current: { id: "x", entries: {} }, history: [] };
  assert.deepEqual(parseBackup(JSON.stringify(legacy)), { legacy });
  assert.throws(() => validate({ ...d, sessions: [{ id: "bad" }] }));
});
test("all starter templates compile and remain unchanged by new session", () => {
  for (const t of templates) {
    const p = compile(t, catalog, flags);
    assert.ok(p.length > 0);
    const s = newSession("a", t, p, 1, flags);
    s.templateSnapshot.name = "edited";
    assert.notEqual(t.name, "edited");
  }
});
