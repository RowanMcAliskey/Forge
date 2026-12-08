export type Mode =
  | "countdown"
  | "manual_reps"
  | "stopwatch"
  | "prep"
  | "rest"
  | "mobility_timed"
  | "mobility_reps";
export type Flags = Record<
  "upper" | "overhead" | "hanging" | "neck",
  boolean
> & { symptoms: boolean };
export interface Exercise {
  id: string;
  name: string;
  cue: string;
  equipment: string;
  tags: (keyof Flags)[];
  provenance: string;
  substitution?: string;
}
export interface Item {
  kind: "exercise";
  exerciseId: string;
  mode: Mode;
  target: number;
  sets: number;
  prepSec: number;
  restSec: number;
  side: "both" | "left-right";
  weight?: number;
  unit?: "lb" | "kg";
  pair?: Item;
  notes?: string;
}
export interface Group {
  kind: "group";
  id: string;
  name: string;
  rounds: number;
  items: (Item | Group)[];
}
export interface Template {
  id: string;
  name: string;
  version: number;
  blocks: Group[];
}
export interface Step {
  id: string;
  block: string;
  exerciseId: string;
  mode: Mode;
  target: number;
  durationMs: number | null;
  set: number;
  round: number;
  side: string;
  weight?: number;
  unit?: "lb" | "kg";
  notes?: string;
}
export interface Result {
  stepId: string;
  exerciseId: string;
  planned: Step;
  actual: {
    reps?: number;
    seconds?: number;
    weight?: number;
    unit?: "lb" | "kg";
    weightKg?: number;
    rir?: number;
  };
  status: "completed" | "partial" | "skipped";
  quality: boolean;
  rom: boolean;
  symptoms: boolean;
  reason: string;
  endedAt: number;
}
export type Status =
  | "ready"
  | "running"
  | "preparing"
  | "paused"
  | "awaiting_confirmation"
  | "completed"
  | "abandoned";
export interface Session {
  id: string;
  templateSnapshot: Template;
  steps: Step[];
  index: number;
  status: Status;
  priorStatus?: Status;
  startedAt: number;
  endedAt?: number;
  activeMs: number;
  segmentAt: number | null;
  stepElapsedMs: number;
  deadline: number | null;
  remainingMs: number | null;
  lastNow: number;
  revision: number;
  results: Result[];
  events: string[];
  audit: { type: string; at: number }[];
  undo?: Session;
  notes: string;
  safety: Flags;
  draft: Partial<Result["actual"]>;
  nextDay?: boolean;
  effort?: number;
  deload: boolean;
  review?: string;
}
export interface Action {
  type: string;
  eventId: string;
  now: number;
  actual?: Result["actual"];
  quality?: boolean;
  rom?: boolean;
  symptoms?: boolean;
  reason?: string;
  seconds?: number;
  notes?: string;
  effort?: number;
  expectedRevision?: number;
}
const timed = (mode: Mode) =>
  ["countdown", "prep", "rest", "mobility_timed"].includes(mode);
const int = (n: number, min: number, max: number, label: string) => {
  if (!Number.isInteger(n) || n < min || n > max)
    throw Error(`Invalid ${label}: ${n}`);
};
export function allowed(e: Exercise, flags: Flags) {
  return (
    !e.tags.some((t) => !flags[t]) && !(flags.symptoms && e.tags.length > 0)
  );
}
export function compile(
  t: Template,
  catalog: Exercise[],
  flags?: Flags,
): Step[] {
  const steps: Step[] = [];
  const seen = new Set<object>();
  const ids = new Set<string>();
  if (
    !t ||
    !/^[a-zA-Z0-9:_-]{1,160}$/.test(t.id) ||
    typeof t.name !== "string" ||
    !t.name.trim() ||
    !Array.isArray(t.blocks) ||
    !t.blocks.length
  )
    throw Error("Workout needs a name and blocks");
  const push = (s: Omit<Step, "id">) => {
    if (steps.length >= 2000) throw Error("Plan exceeds 2,000 steps");
    steps.push({ ...s, id: `${t.id}:${steps.length}` });
  };
  function item(i: Item, block: string, round: number, depth: number) {
    if (depth > 6 || seen.has(i))
      throw Error("Cyclic or deeply nested mobility pair");
    seen.add(i);
    const e = catalog.find((e) => e.id === i.exerciseId);
    if (!e) throw Error("Unknown exercise");
    if (e.cue.startsWith("Reference name"))
      throw Error(
        "Reference-only movement needs verified technique; create a user movement first.",
      );
    if (
      ![
        "countdown",
        "manual_reps",
        "stopwatch",
        "prep",
        "rest",
        "mobility_timed",
        "mobility_reps",
      ].includes(i.mode)
    )
      throw Error("Invalid mode");
    int(i.sets, 1, 30, "sets");
    int(i.target, i.mode === "stopwatch" ? 0 : 1, 7200, "target");
    int(i.prepSec, 0, 300, "prep");
    int(i.restSec, 0, 900, "rest");
    if (!["both", "left-right"].includes(i.side)) throw Error("Invalid side");
    if (
      i.weight !== undefined &&
      (!Number.isFinite(i.weight) || i.weight < 0 || i.weight > 2000)
    )
      throw Error("Invalid weight");
    if (flags && !allowed(e, flags)) {
      seen.delete(i);
      return;
    }
    for (let set = 1; set <= i.sets; set++) {
      for (const side of i.side === "left-right"
        ? ["left", "right"]
        : ["both"]) {
        const base = {
          block,
          exerciseId: i.exerciseId,
          set,
          round,
          side,
          weight: i.weight,
          unit: i.unit,
          notes: i.notes,
        };
        if (i.prepSec)
          push({
            ...base,
            mode: "prep",
            target: i.prepSec,
            durationMs: i.prepSec * 1000,
          });
        push({
          ...base,
          mode: i.mode,
          target: i.target,
          durationMs: timed(i.mode) ? i.target * 1000 : null,
        });
      }
      if (i.pair) item(i.pair, block, round, depth + 1);
      if (i.restSec && set < i.sets)
        push({
          block,
          exerciseId: i.exerciseId,
          set,
          round,
          side: "both",
          mode: "rest",
          target: i.restSec,
          durationMs: i.restSec * 1000,
        });
    }
    seen.delete(i);
  }
  function group(g: Group, depth: number) {
    if (depth > 3 || seen.has(g))
      throw Error("Cyclic or deeply nested circuit");
    if (
      !g ||
      g.kind !== "group" ||
      typeof g.name !== "string" ||
      !/^[a-zA-Z0-9:_-]{1,160}$/.test(g.id) ||
      !Array.isArray(g.items)
    )
      throw Error("Invalid group");
    if (ids.has(g.id)) throw Error("Duplicate block ID");
    ids.add(g.id);
    int(g.rounds, 1, 20, "rounds");
    seen.add(g);
    for (let r = 1; r <= g.rounds; r++)
      for (const i of g.items) {
        if (i.kind === "group") {
          ids.delete(i.id);
          group(i, depth + 1);
        } else if (i.kind === "exercise") item(i, g.name, r, 0);
        else throw Error("Invalid item");
      }
    seen.delete(g);
  }
  t.blocks.forEach((g) => group(g, 1));
  return steps;
}
export function newSession(
  id: string,
  t: Template,
  steps: Step[],
  now: number,
  safety: Flags,
  deload = false,
): Session {
  if (!steps.length)
    throw Error(
      "No eligible exercises. Edit the workout or review restrictions.",
    );
  return {
    id,
    templateSnapshot: structuredClone(t),
    steps: structuredClone(steps),
    index: 0,
    status: "ready",
    startedAt: now,
    activeMs: 0,
    segmentAt: null,
    stepElapsedMs: 0,
    deadline: null,
    remainingMs: steps[0].durationMs,
    lastNow: now,
    revision: 0,
    results: [],
    events: [],
    audit: [],
    notes: "",
    safety: structuredClone(safety),
    draft: {},
    deload,
  };
}
export function elapsed(s: Session, now: number) {
  return (
    s.stepElapsedMs +
    (s.segmentAt === null
      ? 0
      : Math.max(0, Math.min(now, s.deadline ?? now) - s.segmentAt))
  );
}
export function active(s: Session, now: number) {
  return (
    s.activeMs +
    (s.segmentAt === null
      ? 0
      : Math.max(0, Math.min(now, s.deadline ?? now) - s.segmentAt))
  );
}
export function remaining(s: Session, now: number) {
  return s.deadline === null ? s.remainingMs : Math.max(0, s.deadline - now);
}
export function reduce(original: Session, a: Action): Session {
  if (
    original.events.includes(a.eventId) ||
    ["completed", "abandoned"].includes(original.status)
  )
    return original;
  if (
    a.expectedRevision !== undefined &&
    a.expectedRevision !== original.revision
  )
    throw Error("Stale session revision");
  if (!Number.isFinite(a.now)) throw Error("Invalid event time");
  const s = structuredClone(original);
  let changed = true;
  const step = s.steps[s.index];
  const settle = () => {
    s.stepElapsedMs = elapsed(s, a.now);
    s.activeMs = active(s, a.now);
    s.remainingMs = remaining(s, a.now);
    s.segmentAt = null;
    s.deadline = null;
  };
  if (
    a.now < s.lastNow - 2000 ||
    (a.now - s.lastNow > 86400000 && s.segmentAt !== null)
  ) {
    const reviewAt = s.lastNow;
    s.stepElapsedMs = elapsed(s, reviewAt);
    s.activeMs = active(s, reviewAt);
    s.remainingMs = remaining(s, reviewAt);
    s.segmentAt = null;
    s.deadline = null;
    s.status = "paused";
    s.priorStatus = "running";
    s.review =
      "Clock changed significantly. Review elapsed time before resuming.";
  } else
    switch (a.type) {
      case "START_STEP":
        if (!["ready"].includes(s.status)) return original;
        s.status = step.mode === "prep" ? "preparing" : "running";
        s.segmentAt = a.now;
        s.deadline = s.remainingMs === null ? null : a.now + s.remainingMs;
        break;
      case "RECONCILE":
      case "TICK":
        if (s.segmentAt === null || s.deadline === null || a.now < s.deadline)
          return original;
        settle();
        s.status = "awaiting_confirmation";
        s.review =
          "Interval ended. Confirm what you actually performed; the next exercise has not started.";
        break;
      case "PAUSE":
        if (s.segmentAt === null) return original;
        s.priorStatus = s.status;
        settle();
        s.status = "paused";
        break;
      case "RESUME":
        if (s.status !== "paused") return original;
        s.status = s.priorStatus ?? "running";
        s.segmentAt = a.now;
        s.deadline = s.remainingMs === null ? null : a.now + s.remainingMs;
        s.review = undefined;
        break;
      case "RESTART_STEP":
        if (s.status === "ready") return original;
        settle();
        s.stepElapsedMs = 0;
        s.remainingMs = step.durationMs;
        s.status = "ready";
        s.review = undefined;
        break;
      case "ADJUST_REST":
        if (step.mode !== "rest" || !Number.isFinite(a.seconds))
          return original;
        {
          const ms = Math.max(
            0,
            Math.min(900000, (remaining(s, a.now) ?? 0) + a.seconds! * 1000),
          );
          s.remainingMs = ms;
          if (s.deadline !== null) s.deadline = a.now + ms;
        }
        break;
      case "LOG_DRAFT":
        s.draft = { ...s.draft, ...a.actual };
        break;
      case "COMPLETE_STEP":
      case "SKIP_STEP": {
        if (a.type === "COMPLETE_STEP" && s.status === "ready") return original;
        const before = structuredClone(original);
        delete before.undo;
        before.stepElapsedMs = elapsed(original, a.now);
        before.activeMs = active(original, a.now);
        before.remainingMs = remaining(original, a.now);
        before.segmentAt = null;
        before.deadline = null;
        before.priorStatus = original.status;
        before.status =
          original.status === "running" || original.status === "preparing"
            ? "paused"
            : original.status;
        before.draft = { ...original.draft, ...a.actual };
        settle();
        const actual = { ...s.draft, ...a.actual };
        for (const n of Object.values(actual))
          if (typeof n === "number" && (!Number.isFinite(n) || n < 0))
            throw Error("Actual values must be nonnegative");
        if (
          a.type === "COMPLETE_STEP" &&
          ["manual_reps", "mobility_reps"].includes(step.mode) &&
          actual.reps === undefined
        )
          throw Error("Enter actual reps");
        if (timed(step.mode) && actual.seconds === undefined)
          actual.seconds = Math.floor(s.stepElapsedMs / 1000);
        if (step.mode === "stopwatch" && actual.seconds === undefined)
          actual.seconds = Math.floor(s.stepElapsedMs / 1000);
        if (actual.weight !== undefined)
          actual.weightKg =
            actual.unit === "kg" ? actual.weight : actual.weight * 0.45359237;
        const met =
          step.durationMs === null
            ? ["manual_reps", "mobility_reps"].includes(step.mode)
              ? (actual.reps ?? 0) >= step.target
              : true
            : (actual.seconds ?? 0) >= step.target;
        s.results.push({
          stepId: step.id,
          exerciseId: step.exerciseId,
          planned: structuredClone(step),
          actual,
          status:
            a.type === "SKIP_STEP" ? "skipped" : met ? "completed" : "partial",
          quality: a.quality === true,
          rom: a.rom === true,
          symptoms: a.symptoms === true,
          reason: a.reason ?? "",
          endedAt: a.now,
        });
        s.undo = before;
        s.index++;
        s.status =
          s.index === s.steps.length ? "awaiting_confirmation" : "ready";
        s.review = undefined;
        s.stepElapsedMs = 0;
        s.remainingMs = s.steps[s.index]?.durationMs ?? null;
        s.draft = {};
        break;
      }
      case "UNDO_TRANSITION":
        if (!s.undo) return original;
        {
          const restored = s.undo;
          restored.revision = s.revision;
          restored.events = s.events;
          restored.audit = s.audit;
          restored.segmentAt = null;
          restored.deadline = null;
          delete restored.undo;
          return finish(restored, a);
        }
      case "END_SESSION":
        settle();
        s.status = "completed";
        s.endedAt = a.now;
        s.notes = a.notes ?? s.notes;
        s.effort = a.effort;
        delete s.undo;
        break;
      default:
        changed = false;
    }
  return changed ? finish(s, a) : original;
}
function finish(s: Session, a: Action) {
  s.events.push(a.eventId);
  s.audit.push({ type: a.type, at: a.now });
  s.lastNow = a.now;
  s.revision++;
  return s;
}
export const waves: Record<string, number[][]> = {
  "60": [
    [3, 12],
    [5, 12],
    [3, 24],
    [3, 12],
    [4, 24],
    [4, 36],
    [5, 36],
    [5, 18],
    [4, 48],
    [4, 60],
    [5, 60],
    [5, 30],
  ],
  "30": [
    [3, 6],
    [5, 6],
    [3, 12],
    [3, 6],
    [4, 12],
    [4, 18],
    [5, 18],
    [5, 9],
    [4, 24],
    [4, 30],
    [5, 30],
    [5, 15],
  ],
  "10": [
    [3, 2],
    [5, 2],
    [3, 4],
    [3, 2],
    [4, 4],
    [4, 6],
    [5, 6],
    [5, 3],
    [4, 8],
    [4, 10],
    [5, 10],
    [5, 5],
  ],
  "15": [
    [3, 3],
    [5, 3],
    [3, 6],
    [3, 3],
    [4, 6],
    [4, 9],
    [5, 9],
    [5, 5],
    [4, 12],
    [4, 15],
    [5, 15],
    [5, 8],
  ],
  "5": [
    [3, 1],
    [5, 1],
    [3, 2],
    [3, 1],
    [4, 2],
    [4, 3],
    [5, 3],
    [5, 2],
    [4, 4],
    [4, 5],
    [5, 5],
    [5, 3],
  ],
};
export interface Track {
  id: string;
  name: string;
  exerciseId: string;
  stage: number;
  model: "adaptive" | "wave" | "double";
  unit: "reps" | "seconds";
  sets: number;
  target: number;
  held: boolean;
  used: string[];
  events: {
    at: number;
    before: number;
    after: number;
    reason: string;
    evidence: string[];
  }[];
  weight?: number;
  weightUnit?: "lb" | "kg";
  increment: number;
  wave: string;
  week: number;
}
export function eligibility(
  track: Track,
  sessions: Session[],
  e: Exercise,
  flags: Flags,
) {
  if (track.held || !allowed(e, flags))
    return {
      eligible: false,
      evidence: [] as string[],
      reason: "Held or restricted",
    };
  const evidence = [
    ...new Set(
      sessions
        .filter((s) => {
          if (
            s.status !== "completed" ||
            s.deload ||
            s.nextDay !== true ||
            track.used.includes(s.id)
          )
            return false;
          const planned = s.steps.filter(
            (p) =>
              p.exerciseId === track.exerciseId &&
              !["prep", "rest"].includes(p.mode),
          );
          const results = s.results.filter((r) =>
            planned.some((p) => p.id === r.stepId),
          );
          return (
            planned.length >= track.sets &&
            results.length === planned.length &&
            results.every(
              (r) =>
                r.status === "completed" &&
                r.quality &&
                r.rom &&
                !r.symptoms &&
                (track.unit === "seconds"
                  ? (r.actual.seconds ?? 0)
                  : (r.actual.reps ?? 0)) >= track.target &&
                (track.model !== "double" ||
                  (r.actual.weight !== undefined &&
                    track.weight !== undefined &&
                    (r.actual.unit === "kg"
                      ? r.actual.weight
                      : r.actual.weight * 0.45359237) >=
                      (track.weightUnit === "kg"
                        ? track.weight
                        : track.weight * 0.45359237) &&
                    (r.actual.rir ?? 0) >= 2)),
            )
          );
        })
        .map((s) => s.id),
    ),
  ];
  return {
    eligible: evidence.length >= 2,
    evidence,
    reason:
      evidence.length >= 2
        ? "Two qualifying sessions and next-day responses verified"
        : `${evidence.length}/2 qualifying sessions; quality, ROM and next-day response required`,
  };
}
export function advance(t: Track, evidence: string[], now: number): Track {
  if (new Set(evidence).size < 2 || evidence.some((id) => t.used.includes(id)))
    throw Error("Fresh evidence required");
  const next = structuredClone(t);
  next.stage++;
  next.used.push(...evidence);
  next.events.push({
    at: now,
    before: t.stage,
    after: next.stage,
    reason: "Confirmed progression",
    evidence,
  });
  if (t.model === "double") {
    if (t.weight === undefined) throw Error("Record weight first");
    next.weight = t.weight + t.increment;
  } else if (t.model === "wave") {
    if (t.week === 11)
      throw Error("Wave complete. Review the next block manually.");
    next.week = t.week + 1;
    [next.sets, next.target] = waves[t.wave][next.week];
  } else {
    const targets =
      t.id === "conditioning"
        ? [
            [1, 1200],
            [1, 2100],
            [1, 2700],
            [1, 3600],
          ]
        : t.unit === "seconds"
          ? [
              [3, 10],
              [3, 15],
              [3, 20],
              [3, 30],
              [3, 40],
            ]
          : [
              [2, 5],
              [3, 6],
              [3, 8],
              [3, 10],
              [3, 12],
            ];
    const nextTarget = targets.find(
      ([sets, target]) =>
        target > t.target || (target === t.target && sets > t.sets),
    );
    if (!nextTarget)
      throw Error(
        "Current variation complete. Review a harder variation manually.",
      );
    [next.sets, next.target] = nextTarget;
  }
  return next;
}
export function estimate(steps: Step[]) {
  return {
    knownSeconds: steps.reduce((n, s) => n + (s.durationMs ?? 0) / 1000, 0),
    manualSteps: steps.filter((s) => s.durationMs === null).length,
  };
}
