import { compile, newSession, reduce, elapsed, active, remaining, estimate, eligibility, advance, waves, allowed, } from "./domain.js";
import { openDB, read, save, fresh, parseBackup, rawRead, } from "./storage.js";
import { item } from "./seed.js";
const root = document.querySelector("#app");
let data;
let route = location.hash.slice(1) || "today";
let error = "";
let busy = false;
let readonly = false;
let draft = null;
let audio;
let wake;
let historyQuery = "";
const esc = (x) => String(x ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const uid = () => crypto.randomUUID();
const ex = (id) => data.catalog.find((e) => e.id === id);
const fmt = (ms) => `${Math.floor(Math.max(0, ms) / 60000)
    .toString()
    .padStart(2, "0")}:${Math.floor(Math.max(0, ms) / 1000) % 60 < 10 ? "0" : ""}${Math.floor(Math.max(0, ms) / 1000) % 60}`;
const button = (label, action, extra = "", cls = "") => `<button class="${cls}" data-action="${action}" ${extra}>${label}</button>`;
const input = (label, name, value, type = "number", extra = "") => `<label>${label}<input name="${name}" type="${type}" value="${esc(value)}" ${extra}></label>`;
const check = (label, name, value) => `<label class="check"><input type="checkbox" name="${name}" ${value ? "checked" : ""}>${label}</label>`;
const options = (values, current) => values
    .map(([v, l]) => `<option value="${esc(v)}" ${v === current ? "selected" : ""}>${esc(l)}</option>`)
    .join("");
const select = (label, name, values, current) => `<label>${label}<select name="${name}">${options(values, current)}</select></label>`;
const target = (s) => `${s.target} ${["manual_reps", "mobility_reps"].includes(s.mode) ? "reps" : s.mode === "stopwatch" ? "open timer" : "sec"}`;
function duration(t) {
    const e = estimate(compile(t, data.catalog, data.settings.safety));
    return `~${Math.ceil((e.knownSeconds + e.manualSteps * 40) / 60)} min estimated · ${e.manualSteps} manual steps`;
}
function hero(title, kicker, sub) {
    return `<section class="hero"><div class="hero-copy"><p class="eyebrow">${kicker}</p><h1>${title}</h1><p>${sub}</p></div></section>`;
}
function nav() {
    return `<nav aria-label="Main">${[
        ["today", "◈", "Today"],
        ["train", "▷", "Train"],
        ["mastery", "✧", "Mastery"],
        ["builder", "▦", "Builder"],
        ["history", "▥", "History"],
    ]
        .map(([r, i, l]) => `<a href="#${r}" ${route === r ? 'aria-current="page"' : ""}><span aria-hidden="true">${i}</span>${l}</a>`)
        .join("")}</nav>`;
}
function render() {
    if (!data)
        return;
    document.documentElement.dataset.route = route;
    document.documentElement.dataset.theme = data.settings.theme;
    root.innerHTML = `<header><a class="wordmark" href="#today">FORGE<span>PHYSICAL MASTERY SYSTEM</span></a><a class="settings" href="#settings" aria-label="Settings">⚙</a></header><main>${error ? `<aside role="alert" class="warning">${esc(error)} ${button("Export backup", "export")}</aside>` : ""}${readonly ? '<aside class="warning">Read-only: another Forge tab owns this workspace. Close it, then reload here.</aside>' : ""}${!navigator.onLine ? '<aside class="notice">Offline · your work stays on this device</aside>' : ""}${{ today, train, mastery, builder, history, settings, plan, library }[route]?.() ?? today()}</main>${nav()}<div id="announce" class="sr" aria-live="polite"></div><footer>LOCAL FIRST / NO ACCOUNT REQUIRED</footer>`;
    tickDisplay();
}
function today() {
    const day = (new Date().getDay() + 6) % 7;
    const t = data.templates.find((t) => t.id === data.settings.schedule[day]);
    const next = t ?? data.templates.find((t) => t.id === "recovery") ?? data.templates[0];
    const last = data.sessions.at(-1);
    return (hero(t ? "Foundation<br>in motion." : "Make room<br>to recover.", `WEEK ${String(data.settings.week + 1).padStart(2, "0")} / ${["RESTORE", "REBUILD", "INTEGRATE"][Math.floor(data.settings.week / 4)]}`, new Date().toLocaleDateString(undefined, {
        weekday: "long",
        month: "long",
        day: "numeric",
    })) +
        `<section class="card featured"><p class="eyebrow">${data.active ? "YOUR SESSION IS WAITING" : "TODAY’S SESSION"}</p><h2>${esc(data.active?.templateSnapshot.name ?? next?.name ?? "Build your first workout")}</h2><p>${next ? duration(next) : ""}</p>${data.active ? button("Resume workout →", "resume", "", "primary") : next ? button(t ? "Start workout →" : "Start optional movement →", "start", `data-id="${next.id}"`, "primary") : ""}${!t ? "<p>Recovery is part of the plan. Movement is optional.</p>" : ""}</section><div class="linkrow"><a href="#plan">Weekly plan ↗</a><a href="#library">Movement library ↗</a><a href="./legacy.html">Original Forge ↗</a></div><section class="card"><p class="eyebrow">THE SESSION FLOW</p><div class="phase-strip">${(next?.blocks ?? []).map((b, i) => `<span><b>${String(i + 1).padStart(2, "0")}</b>${esc(b.name)}</span>`).join("")}</div><p>Example targets. Adjust duration and load to your ability.</p></section><section class="card"><h2>Choose your session</h2>${data.templates.map((t) => `<div class="row"><div><strong>${esc(t.name)}</strong><small>${duration(t)}</small></div>${button("Start", "start", `data-id="${t.id}"`)}</div>`).join("")}</section><aside class="notice">${Object.values(data.settings.safety)
            .slice(0, 4)
            .some((v) => !v)
            ? "Some movements are restricted. They are omitted from your workout until you confirm appropriateness in Settings."
            : "Use only symptom-tolerant movement."} <a href="#settings">Review settings</a></aside><section class="card"><p class="eyebrow">LAST SESSION</p>${last ? `<h2>${esc(last.templateSnapshot.name)}</h2><p>${new Date(last.endedAt).toLocaleDateString()} · ${last.results.filter((r) => r.status === "completed").length} completed steps · ${fmt(last.activeMs)}</p>` : "<h2>Your story starts here.</h2><p>No completed sessions yet. Your actual work will appear here.</p>"}</section>`);
}
function train() {
    const s = data.active;
    if (!s)
        return (hero("Ready when<br>you are.", "TRAIN", "Choose a session from Today.") +
            `<a class="button primary" href="#today">Choose workout →</a>`);
    const p = s.steps[s.index];
    if (!p)
        return finishForm();
    const e = ex(p.exerciseId);
    const state = s.status.replaceAll("_", " ");
    return `<div class="train-heading"><p class="eyebrow">${esc(p.block)} / ${esc(s.templateSnapshot.name)}</p><h1>${esc(e.name)}</h1><p>Set ${p.set} · round ${p.round} · ${p.side === "both" ? "both sides" : p.side + " side"}</p></div><section class="card timer-card"><div class="row"><span class="chip">${esc(p.mode.replaceAll("_", " "))}</span><span id="timer-state">${state}</span></div><div class="timer-ring"><span id="timer">00:00</span><span>${target(p)}</span></div>${p.weight !== undefined ? `<p class="center">Planned load: ${p.weight} ${p.unit ?? "lb"}</p>` : ""}<p class="center">${s.index} / ${s.steps.length} steps recorded · active <span id="total">00:00</span></p><progress aria-label="Completed steps" value="${s.index}" max="${s.steps.length}"></progress>${s.review ? `<p class="notice">${esc(s.review)}</p>` : ""}<div class="controls">${button("↺ Restart", "timer", `data-type="RESTART_STEP"`)}${button(s.status === "ready" ? "▶ Start" : s.status === "paused" ? "▶ Resume" : s.status === "awaiting_confirmation" ? "Review below" : "Ⅱ Pause", "timer", `data-type="${s.status === "ready" ? "START_STEP" : s.status === "paused" ? "RESUME" : "PAUSE"}" ${s.status === "awaiting_confirmation" ? "disabled" : ""}`, "primary")}${button("Skip →", "skip")}</div><button class="primary quick-complete" form="log" ${s.status === "ready" ? "disabled" : ""}>${s.status === "awaiting_confirmation" ? "Confirm set ↓" : "Complete set ↓"}</button>${p.mode === "rest" ? `<div class="controls">${button("−15 sec", "adjust", 'data-seconds="-15"')}${button("+15 sec", "adjust", 'data-seconds="15"')}</div>` : ""}</section><form id="log" class="card"><p class="eyebrow">ACTUAL PERFORMANCE</p><div class="grid">${["manual_reps", "mobility_reps"].includes(p.mode) ? input("Actual reps", "reps", s.draft.reps ?? "", "number", 'min="0" max="10000" required') : ""}${!["rest", "prep"].includes(p.mode) ? input(`Actual weight (${data.settings.units})`, "weight", s.draft.weight ?? "", "number", 'min="0" max="2000" step="0.5"') : ""}${!["rest", "prep"].includes(p.mode) ? input("Reps in reserve", "rir", s.draft.rir ?? "", "number", 'min="0" max="10"') : ""}</div>${!["rest", "prep"].includes(p.mode) ? check("Controlled technique", "quality", false) + check("Intended range of motion", "rom", false) + check("Symptoms or aggravation", "symptoms", false) : ""}<button class="primary" ${s.status === "ready" ? "disabled" : ""}>${s.status === "awaiting_confirmation" ? "Confirm actual & continue" : "Complete step & continue"}</button><p class="muted">Early completion records actual elapsed time, not the full target.</p></form><section class="card"><p>${esc(e.cue)}</p><small>Equipment: ${esc(e.equipment)} · ${e.tags.length ? "Conditional movement" : "Use within tolerance"}</small>${button("Symptoms — pause workout", "symptoms", "", "danger")}${e.substitution ? button("Replace with gentle breathing", "replace") : ""}</section><section class="card"><p class="eyebrow">UP NEXT</p><h2>${s.steps[s.index + 1] ? esc(ex(s.steps[s.index + 1].exerciseId).name) : "Session review"}</h2><p>${s.steps[s.index + 1] ? target(s.steps[s.index + 1]) + " · " + s.steps[s.index + 1].mode.replaceAll("_", " ") : "Save your actual work."}</p></section><div class="controls">${button("Undo last transition", "timer", 'data-type="UNDO_TRANSITION" ' + (!s.undo ? "disabled" : ""))}${button("Finish / save partial", "finish")}</div><p class="muted">Screen-off cues are best-effort. Returning to the app never starts the next exercise automatically.</p>`;
}
function finishForm() {
    const s = data.active;
    return (hero("Work recorded.", "SESSION REVIEW", `${s.results.filter((r) => r.status === "completed").length} completed · ${s.results.filter((r) => r.status === "partial").length} partial · ${s.results.filter((r) => r.status === "skipped").length} skipped · ${fmt(active(s, Date.now()))} active`) +
        `<form id="finish" class="card">${input("Session effort (1–10)", "effort", "", "number", 'min="1" max="10"')}<label>Session notes<textarea name="notes">${esc(s.notes)}</textarea></label><p>Review actual reps/weight below. Missing quality checks never qualify for mastery.</p>${s.results
            .filter((r) => !["rest", "prep"].includes(r.planned.mode))
            .map((r) => `<div class="result-edit" data-step="${esc(r.stepId)}"><strong>${esc(ex(r.exerciseId).name)} · ${r.status}</strong><div class="grid">${input("Reps", "reps", r.actual.reps ?? "", "number", 'min="0"')}${input("Seconds", "seconds", r.actual.seconds ?? "", "number", 'min="0"')}${input("Weight", "weight", r.actual.weight ?? "", "number", 'min="0" step="0.5"')}</div></div>`)
            .join("")}<button class="primary">Save session to history</button></form>${button("Return to workout", "back-train")}${button("Undo last transition", "timer", 'data-type="UNDO_TRANSITION" ' + (!s.undo ? "disabled" : ""))}`);
}
function mastery() {
    return (hero("The long game.", "MOVEMENT MASTERY", "Earn progress through consistent, controlled practice.") +
        `<aside class="notice">Independent targets, not medical clearance. Advancement requires two qualifying sessions and next-day checks. Later variations remain locked for manual review.</aside>${data.tracks
            .map((t) => {
            const e = ex(t.exerciseId);
            const q = eligibility(t, data.sessions, e, data.settings.safety);
            return `<section class="card"><p class="eyebrow">${esc(t.model)} / STAGE ${t.stage + 1}</p><h2>${esc(t.name)}</h2><p>${esc(e.name)} · ${t.sets} × ${t.target} ${t.unit}</p><progress aria-label="Qualifying sessions" max="2" value="${Math.min(2, q.evidence.length)}"></progress><p>${q.reason}</p>${button("Confirm progression", "advance", `data-id="${t.id}" ${q.eligible ? "" : "disabled"}`, "primary")}${button("Apply target to workouts", "apply-target", `data-id="${t.id}"`)}${button(t.held ? "Resume track" : "Hold track", "hold", `data-id="${t.id}"`)}<details><summary>Criteria, wave & progression history</summary><form class="track-form" data-id="${t.id}">${select("Model", "model", [
                ["adaptive", "Forge adaptive"],
                ["wave", "Historical wave"],
                ["double", "Double progression"],
            ], t.model)}<div class="grid">${input("Target sets", "sets", t.sets, "number", 'min="1" max="30"')}${input(`Target ${t.unit}`, "target", t.target, "number", 'min="1" max="7200"')}${input(`Working weight (${data.settings.units})`, "weight", t.weight ?? "", "number", 'min="0" step="0.5"')}${input("Smallest load increment", "increment", t.increment, "number", 'min="0.5" step="0.5"')}</div>${select("Wave template", "wave", Object.keys(waves).map((k) => [k, k + " " + t.unit]), t.wave)}${input("Wave week (1–12)", "week", t.week + 1, "number", 'min="1" max="12"')}<button>Save criteria</button></form><div class="wave-chart">${waves[t.wave].map(([sets, n], i) => `<div style="--volume:${((sets * n) / 300) * 100}%" title="Week ${i + 1}: ${sets} × ${n}"><span>${sets}×${n}</span><i></i><small>${i + 1}${[3, 7, 11].includes(i) ? " R" : ""}</small></div>`).join("")}</div><p>Historical planned volume · R = recovery. ${esc(e.provenance)}</p>${t.events.map((e) => `<p>${new Date(e.at).toLocaleDateString()} · stage ${e.before + 1} → ${e.after + 1} · ${esc(e.reason)}</p>`).join("") || "<p>No progression events yet.</p>"}</details></section>`;
        })
            .join("")}`);
}
function builder() {
    if (!draft)
        return (hero("Built around you.", "WORKOUT BUILDER", "Edit the plan. Keep the session yours.") +
            `<div class="controls">${button("Create workout", "new-template", "", "primary")}${data.draft ? button("Restore saved draft", "restore-draft") : ""}</div>${data.templates.map((t) => `<section class="card"><h2>${esc(t.name)}</h2><p>${duration(t)}</p><div class="controls">${button("Edit", "edit-template", `data-id="${t.id}"`)}${button("Duplicate", "duplicate", `data-id="${t.id}"`)}${button("Delete", "delete-template", `data-id="${t.id}"`)}</div></section>`).join("")}`);
    return `<h1>Shape your session.</h1><form id="builder"><section class="card">${input("Workout name", "name", draft.name, "text", 'required maxlength="100"')}<p>Active sessions keep their original prescription snapshot.</p></section>${draft.blocks.map((b, bi) => `<section class="card block" data-block="${bi}"><div class="grid">${input("Block name", `block-${bi}`, b.name, "text", "required")}${input("Rounds", `rounds-${bi}`, b.rounds, "number", 'min="1" max="20"')}</div><div class="controls">${button("↑ Block", "move-block", `type="button" data-index="${bi}" data-dir="-1"`)}${button("↓ Block", "move-block", `type="button" data-index="${bi}" data-dir="1"`)}${button("Remove block", "remove-block", `type="button" data-index="${bi}"`)}</div>${b.items.map((it, ii) => (it.kind === "group" ? `<p>Nested group: ${esc(it.name)} (edit via JSON below)</p>` : editor(it, bi, ii))).join("")}${button("+ Exercise", "add-item", `type="button" data-index="${bi}"`)}</section>`).join("")}<div class="controls">${button("+ Block", "add-block", 'type="button"')}${button("Save draft", "save-draft", 'type="button"')}<button class="primary">Save workout</button>${button("Close editor", "close-builder", 'type="button"')}</div></form><details class="card"><summary>Nested circuit JSON editor / full plan preview</summary><p>Groups support up to three levels. Every save validates and caps expansion at 2,000 steps.</p><textarea id="template-json" rows="12">${esc(JSON.stringify(draft, null, 2))}</textarea>${button("Apply JSON", "apply-json")}<p>${duration(draft)}</p><ol>${compile(draft, data.catalog, data.settings.safety)
        .map((s) => `<li>${esc(s.block)} · ${esc(ex(s.exerciseId).name)} · ${target(s)} · ${s.side}</li>`)
        .join("")}</ol></details>`;
}
function editor(it, bi, ii) {
    const prefix = `${bi}-${ii}`;
    return `<fieldset data-item="${prefix}"><legend>Movement ${ii + 1}</legend>${select("Exercise", `exercise-${prefix}`, data.catalog
        .filter((e) => !e.cue.startsWith("Reference name"))
        .map((e) => [e.id, e.name]), it.exerciseId)}<div class="grid">${select("Mode", `mode-${prefix}`, [
        "countdown",
        "manual_reps",
        "stopwatch",
        "mobility_timed",
        "mobility_reps",
        "rest",
    ].map((x) => [x, x.replaceAll("_", " ")]), it.mode)}${input("Target reps / seconds", `target-${prefix}`, it.target, "number", 'min="0" max="7200"')}${input("Sets", `sets-${prefix}`, it.sets, "number", 'min="1" max="30"')}${input("Prep seconds", `prepSec-${prefix}`, it.prepSec, "number", 'min="0" max="300"')}${input("Rest seconds", `restSec-${prefix}`, it.restSec, "number", 'min="0" max="900"')}${input("Chosen weight", `weight-${prefix}`, it.weight ?? "", "number", 'min="0" step="0.5"')}${select("Sides", `side-${prefix}`, [
        ["both", "Both"],
        ["left-right", "Left then right"],
    ], it.side)}${select("Mobility pair (5 reps)", `pair-${prefix}`, [["", "None"], ...data.catalog.filter((e) => !e.cue.startsWith("Reference name")).map((e) => [e.id, e.name])], it.pair?.exerciseId ?? "")}</div>${input("Notes", `notes-${prefix}`, it.notes ?? "", "text")}<div class="controls">${button("↑ Move", "move-item", `type="button" data-block="${bi}" data-index="${ii}" data-dir="-1"`)}${button("↓ Move", "move-item", `type="button" data-block="${bi}" data-index="${ii}" data-dir="1"`)}${button("Remove", "remove-item", `type="button" data-block="${bi}" data-index="${ii}"`)}</div></fieldset>`;
}
function history() {
    const sessions = data.sessions.filter((s) => (s.templateSnapshot.name +
        " " +
        s.notes +
        " " +
        s.results.map((r) => ex(r.exerciseId)?.name ?? r.exerciseId).join(" "))
        .toLowerCase()
        .includes(historyQuery.toLowerCase()));
    return `<h1>The work, recorded.</h1><div class="controls">${button("Export all data", "export")}${button("Export sets CSV", "csv")}<label class="button">Import backup<input id="import" type="file" accept="application/json" hidden></label></div>${input("Filter sessions", "history-search", historyQuery, "search")}<p>${data.sessions.length} saved sessions · ${data.legacy.length} preserved legacy archives</p>${sessions.length
        ? sessions
            .slice()
            .reverse()
            .map((s) => `<section class="card"><p class="eyebrow">${new Date(s.endedAt).toLocaleString()}</p><h2>${esc(s.templateSnapshot.name)}</h2><p>${fmt(s.activeMs)} active · ${s.results.filter((r) => r.status === "completed").length} completed / ${s.steps.length} steps${s.deload ? " · Recovery week" : ""}</p><p>${esc(s.notes)}</p><p>Next-day response: ${s.nextDay === undefined ? "not recorded" : s.nextDay ? "acceptable" : "symptoms / not acceptable"}</p>${button("Next-day response", "next-day", `data-id="${s.id}" ${Date.now() - (s.endedAt ?? 0) < 20 * 3600000 ? "disabled" : ""}`)}<details><summary>Actual performance</summary>${s.results.map((r) => `<p><strong>${esc(ex(r.exerciseId)?.name ?? r.exerciseId)}</strong> · ${r.status} · ${r.actual.reps ?? r.actual.seconds ?? "—"} ${r.actual.reps !== undefined ? "reps" : "sec"}${r.actual.weight !== undefined ? " · " + r.actual.weight + " " + r.actual.unit : ""}<small>${esc(r.reason)} · Technique ${r.quality ? "confirmed" : "unconfirmed"} · ROM ${r.rom ? "confirmed" : "unconfirmed"}${r.symptoms ? " · Symptoms" : ""}</small></p>`).join("")}</details></section>`)
            .join("")
        : '<section class="card"><h2>No sessions to show.</h2><p>Finish or save a partial workout to start your history.</p></section>'}`;
}
function plan() {
    const names = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
    return (hero("A rhythm<br>that adapts.", "HYBRID ATHLETE", "Four sessions. Space to recover.") +
        `<form id="plan" class="card">${input("Planning week (manual advancement)", "week", data.settings.week + 1, "number", 'min="1" max="12"')}<p>Weeks 4, 8 and 12 are recovery weeks; mastery credit is held. Adjust volume in the builder. Week changes never grant clearance.</p>${names.map((day, i) => select(day, `day-${i}`, [["", "Recovery"], ...data.templates.map((t) => [t.id, t.name])], data.settings.schedule[i])).join("")}<button class="primary">Save weekly plan</button></form>`);
}
function library() {
    return `<h1>Movement library.</h1>${input("Search movements", "library-search", "", "search")}<details class="card"><summary>Create your own movement</summary><form id="exercise">${input("Name", "name", "", "text", "required")}<label>Original technique notes<textarea name="cue" required></textarea></label>${input("Equipment", "equipment", "", "text")}${check("Upper-body loading", "upper", true)}${check("Overhead / inversion", "overhead", false)}${check("Hanging", "hanging", false)}${check("Resisted neck", "neck", false)}<button>Create movement</button></form></details><div id="catalog">${data.catalog.map((e) => `<section class="card" data-search="${esc((e.name + " " + e.equipment).toLowerCase())}"><h2>${esc(e.name)}</h2><p>${esc(e.cue)}</p><p>${esc(e.equipment)} · ${allowed(e, data.settings.safety) ? "Use within tolerance" : "Restricted"}</p><small>${esc(e.provenance)}</small></section>`).join("")}</div>`;
}
function settings() {
    return `<h1>Your Forge.</h1><form id="settings" class="card"><h2>Movement appropriateness</h2><p>Confirm only what is appropriate for you after evaluation where needed. Forge does not grant medical clearance.</p>${check("Upper-body loading is appropriate", "upper", data.settings.safety.upper)}${check("Overhead / inversion is appropriate", "overhead", data.settings.safety.overhead)}${check("Hanging is appropriate", "hanging", data.settings.safety.hanging)}${check("Resisted neck work is appropriate", "neck", data.settings.safety.neck)}${check("Unresolved radiating pain, tingling, numbness or weakness", "symptoms", data.settings.safety.symptoms)}<h2>Workout preferences</h2>${select("Units", "units", [
        ["lb", "Pounds (lb)"],
        ["kg", "Kilograms (kg)"],
    ], data.settings.units)}${select("Theme", "theme", [
        ["midnight-vice", "Midnight Vice"],
        ["midnight", "Original Midnight"],
    ], data.settings.theme)}${input("Default builder rest seconds", "restSec", data.settings.restSec, "number", 'min="0" max="900"')}${check("Sound on transitions", "audio", data.settings.audio)}${check("Haptics where supported", "haptic", data.settings.haptic)}${check("Keep screen awake where supported", "wakeLock", data.settings.wakeLock)}<p>Sound needs a tap. Wake lock and vibration may be unavailable. Screen-off sound is not guaranteed.</p><button class="primary">Save preferences</button></form><section class="card"><h2>Local data</h2><p>Data stays in this browser. Export before moving devices or clearing storage.</p>${button("Export all data", "export")}${button("Reset Forge 2 data", "reset", "", "danger")}<p><a href="./legacy.html">Open preserved original Forge</a></p></section>`;
}
let saveQueue = Promise.resolve();
async function persist() {
    saveQueue = saveQueue.catch(() => { }).then(() => save(data, data.revision));
    return saveQueue;
}
async function act(a) {
    if (!data.active)
        return;
    const old = data.active;
    data.active = reduce(old, { ...a, eventId: uid(), now: Date.now() });
    if (data.active !== old) {
        await persist();
        render();
        if (a.type !== "LOG_DRAFT")
            cue();
        await wakeEffect();
    }
}
function captureBuilder() {
    const form = document.querySelector("#builder");
    if (!form || !draft)
        return;
    const f = new FormData(form);
    draft.name = String(f.get("name"));
    draft.blocks.forEach((b, bi) => {
        b.name = String(f.get(`block-${bi}`));
        b.rounds = Number(f.get(`rounds-${bi}`));
        b.items.forEach((it, ii) => {
            if (it.kind === "group")
                return;
            const k = `${bi}-${ii}`;
            it.exerciseId = String(f.get(`exercise-${k}`));
            it.mode = String(f.get(`mode-${k}`));
            for (const key of ["target", "sets", "prepSec", "restSec"])
                it[key] = Number(f.get(`${key}-${k}`));
            const w = f.get(`weight-${k}`);
            it.weight = w === "" ? undefined : Number(w);
            it.unit = data.settings.units;
            it.side = String(f.get(`side-${k}`));
            it.notes = String(f.get(`notes-${k}`));
            const pair = String(f.get(`pair-${k}`));
            if (pair !== it.pair?.exerciseId)
                it.pair = pair ? item(pair, 5, 1, "mobility_reps") : undefined;
        });
    });
}
async function start(id) {
    if (data.active) {
        location.hash = "train";
        return;
    }
    const t = data.templates.find((t) => t.id === id);
    const steps = compile(t, data.catalog, data.settings.safety);
    data.active = newSession(uid(), t, steps, Date.now(), data.settings.safety, [3, 7, 11].includes(data.settings.week));
    await persist();
    location.hash = "train";
    await wakeEffect();
}
function download(content, name, type = "application/json") {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}
async function handle(action, b) {
    switch (action) {
        case "start":
            await start(b.dataset.id);
            break;
        case "resume":
        case "back-train":
            location.hash = "train";
            render();
            break;
        case "timer": {
            const s = data.active;
            const p = s.steps[s.index];
            if (["START_STEP", "RESUME"].includes(b.dataset.type) &&
                p &&
                !allowed(ex(p.exerciseId), data.settings.safety))
                throw Error("Movement is now restricted. Skip this step or end the session.");
            await act({ type: b.dataset.type });
            break;
        }
        case "adjust":
            await act({ type: "ADJUST_REST", seconds: Number(b.dataset.seconds) });
            break;
        case "skip": {
            const reason = prompt("Reason for skipping (optional)");
            if (reason !== null)
                await act({ type: "SKIP_STEP", reason });
            break;
        }
        case "symptoms":
            await act({ type: "PAUSE" });
            data.settings.safety.symptoms = true;
            await persist();
            alert("Pause affected exercise. Persistent neurological symptoms warrant prompt clinician evaluation; new or progressive weakness warrants urgent assessment. Skip or end this session.");
            render();
            break;
        case "replace": {
            if (!confirm("Skip this step and add gentle breathing? Use only if nonprovoking."))
                break;
            await act({
                type: "SKIP_STEP",
                reason: "Replaced with gentle breathing",
            });
            const s = data.active;
            const original = s.steps[Math.max(0, s.index - 1)];
            s.steps.splice(s.index, 0, {
                ...original,
                id: uid(),
                exerciseId: "breath",
                mode: "mobility_timed",
                target: 60,
                durationMs: 60000,
                weight: undefined,
            });
            s.status = "ready";
            s.remainingMs = 60000;
            await persist();
            render();
            break;
        }
        case "finish":
            await act({ type: "PAUSE" });
            root.querySelector("main").innerHTML = finishForm();
            break;
        case "new-template":
            draft = {
                id: uid(),
                name: "My workout",
                version: 1,
                blocks: [
                    {
                        kind: "group",
                        id: uid(),
                        name: "MASTERY",
                        rounds: 1,
                        items: [
                            item("hollow", 20, 3, "countdown", "both", data.settings.restSec),
                        ],
                    },
                ],
            };
            render();
            break;
        case "edit-template":
            draft = structuredClone(data.templates.find((t) => t.id === b.dataset.id));
            render();
            break;
        case "duplicate": {
            const t = structuredClone(data.templates.find((t) => t.id === b.dataset.id));
            t.id = uid();
            t.name += " — copy";
            data.templates.push(t);
            await persist();
            render();
            break;
        }
        case "delete-template":
            if (confirm("Delete this template? Saved and active sessions remain intact.")) {
                data.templates = data.templates.filter((t) => t.id !== b.dataset.id);
                data.settings.schedule = data.settings.schedule.map((id) => id === b.dataset.id ? "" : id);
                await persist();
                render();
            }
            break;
        case "close-builder":
            draft = null;
            render();
            break;
        case "restore-draft":
            draft = structuredClone(data.draft);
            render();
            break;
        case "save-draft":
            captureBuilder();
            compile(draft, data.catalog);
            data.draft = structuredClone(draft);
            await persist();
            render();
            break;
        case "apply-json":
            draft = JSON.parse(document.querySelector("#template-json").value);
            compile(draft, data.catalog);
            render();
            break;
        case "add-block":
            captureBuilder();
            draft.blocks.push({
                kind: "group",
                id: uid(),
                name: "RESTORE",
                rounds: 1,
                items: [item("breath", 60, 1, "mobility_timed")],
            });
            render();
            break;
        case "add-item":
            captureBuilder();
            draft.blocks[Number(b.dataset.index)].items.push(item("bridge", 8, 1, "manual_reps", "both", data.settings.restSec));
            render();
            break;
        case "move-block":
        case "move-item":
        case "remove-block":
        case "remove-item": {
            captureBuilder();
            const arr = action.endsWith("block")
                ? draft.blocks
                : draft.blocks[Number(b.dataset.block)].items;
            const i = Number(b.dataset.index);
            const j = i + Number(b.dataset.dir);
            if (action.startsWith("remove"))
                arr.splice(i, 1);
            else if (j >= 0 && j < arr.length)
                [arr[i], arr[j]] = [arr[j], arr[i]];
            render();
            break;
        }
        case "advance": {
            const t = data.tracks.find((t) => t.id === b.dataset.id);
            const q = eligibility(t, data.sessions, ex(t.exerciseId), data.settings.safety);
            if (!q.eligible)
                throw Error(q.reason);
            if (confirm("Confirm this target progression? No workout load changes automatically.")) {
                data.tracks[data.tracks.indexOf(t)] = advance(t, q.evidence, Date.now());
                await persist();
                render();
            }
            break;
        }
        case "apply-target": {
            const t = data.tracks.find((t) => t.id === b.dataset.id);
            if (!allowed(ex(t.exerciseId), data.settings.safety))
                throw Error("Restricted track cannot be applied.");
            if (!confirm(`Apply ${t.sets} × ${t.target} ${t.unit}${t.weight !== undefined ? " at " + t.weight + " " + (t.weightUnit ?? "lb") : ""} to matching saved workout movements? Active sessions remain unchanged.`))
                break;
            let count = 0;
            const update = (items) => items.forEach((i) => {
                if (i.kind === "group")
                    update(i.items);
                else if (i.exerciseId === t.exerciseId) {
                    i.sets = t.sets;
                    i.target = t.target;
                    if (t.model === "double" && t.weight !== undefined) {
                        i.weight = t.weight;
                        i.unit = t.weightUnit ?? "lb";
                    }
                    count++;
                }
            });
            data.templates.forEach((w) => {
                update(w.blocks);
                w.version++;
            });
            await persist();
            alert(`Updated ${count} matching movements. Use Builder to add this movement if none matched.`);
            render();
            break;
        }
        case "hold": {
            const t = data.tracks.find((t) => t.id === b.dataset.id);
            const reason = prompt("Reason for this change");
            if (reason === null)
                break;
            t.held = !t.held;
            t.events.push({
                at: Date.now(),
                before: t.stage,
                after: t.stage,
                reason: (t.held ? "Hold: " : "Resume: ") + reason,
                evidence: [],
            });
            await persist();
            render();
            break;
        }
        case "next-day": {
            const s = data.sessions.find((s) => s.id === b.dataset.id);
            if (Date.now() - (s.endedAt ?? 0) < 20 * 3600000)
                throw Error("Check your response the following day.");
            const response = prompt("Next-day response: type OK for acceptable symptoms, or describe aggravation.");
            if (response === null)
                break;
            s.nextDay = response.trim().toUpperCase() === "OK";
            if (!s.nextDay)
                s.notes += "\nNext-day: " + response;
            await persist();
            render();
            break;
        }
        case "export":
            download(JSON.stringify(data, null, 2), "forge-2-backup.json");
            break;
        case "csv": {
            const rows = [
                [
                    "session",
                    "date",
                    "exercise",
                    "status",
                    "reps",
                    "seconds",
                    "weight",
                    "unit",
                ],
                ...data.sessions.flatMap((s) => s.results.map((r) => [
                    s.id,
                    new Date(r.endedAt).toISOString(),
                    ex(r.exerciseId)?.name,
                    r.status,
                    r.actual.reps,
                    r.actual.seconds,
                    r.actual.weight,
                    r.actual.unit,
                ])),
            ];
            download(rows
                .map((row) => row
                .map((v) => '"' + String(v ?? "").replaceAll('"', '""') + '"')
                .join(","))
                .join("\n"), "forge-sets.csv", "text/csv");
            break;
        }
        case "reset":
            if (confirm("Erase Forge 2 data? Export first. Original Forge data remains untouched.")) {
                const rev = data.revision;
                data = fresh();
                data.revision = rev;
                await persist();
                render();
            }
            break;
    }
}
root.addEventListener("click", (event) => {
    const b = event.target.closest("[data-action]");
    if (!b)
        return;
    event.preventDefault();
    if (b.dataset.action === "export") {
        download(JSON.stringify(data, null, 2), "forge-2-backup.json");
        return;
    }
    void guarded(() => handle(b.dataset.action, b));
});
let actionQueue = Promise.resolve();
function guarded(fn) {
    const run = async () => {
        if (readonly)
            return;
        busy = true;
        try {
            error = "";
            await unlockAudio();
            await fn();
        }
        catch (e) {
            error = String(e.message);
            if (error.includes("Another tab") || error.includes("Storage failed"))
                readonly = true;
            render();
        }
        finally {
            busy = false;
        }
    };
    actionQueue = actionQueue.then(run, run);
    return actionQueue;
}
root.addEventListener("submit", (event) => {
    event.preventDefault();
    const form = event.target;
    void guarded(async () => {
        const f = new FormData(form);
        const num = (key) => f.get(key) === "" || f.get(key) === null ? undefined : Number(f.get(key));
        const yes = (key) => f.has(key);
        if (form.id === "log") {
            const p = data.active.steps[data.active.index];
            if (!allowed(ex(p.exerciseId), data.settings.safety))
                throw Error("Affected movement paused. Skip or end the session.");
            if (yes("symptoms")) {
                await act({ type: "PAUSE" });
                data.settings.safety.symptoms = true;
                await persist();
                throw Error("Symptoms reported. Skip affected work and review your response before continuing.");
            }
            await act({
                type: "COMPLETE_STEP",
                actual: {
                    reps: num("reps"),
                    weight: num("weight"),
                    rir: num("rir"),
                    unit: data.settings.units,
                },
                quality: yes("quality"),
                rom: yes("rom"),
                symptoms: false,
            });
        }
        if (form.id === "finish") {
            form.querySelectorAll("[data-step]").forEach((row) => {
                const r = data.active.results.find((r) => r.stepId === row.dataset.step);
                for (const k of ["reps", "seconds", "weight"]) {
                    const value = row.querySelector(`[name=${k}]`).value;
                    r.actual[k] = value === "" ? undefined : Number(value);
                }
                r.actual.weightKg =
                    r.actual.weight === undefined
                        ? undefined
                        : r.actual.unit === "kg"
                            ? r.actual.weight
                            : r.actual.weight * 0.45359237;
                const achieved = ["manual_reps", "mobility_reps"].includes(r.planned.mode)
                    ? (r.actual.reps ?? 0) >= r.planned.target
                    : (r.actual.seconds ?? 0) >= r.planned.target;
                if (r.status !== "skipped")
                    r.status = achieved ? "completed" : "partial";
            });
            const s = reduce(data.active, {
                type: "END_SESSION",
                eventId: uid(),
                now: Date.now(),
                notes: String(f.get("notes")),
                effort: num("effort"),
            });
            data.sessions.push(s);
            data.active = null;
            await persist();
            await wakeEffect();
            location.hash = "history";
        }
        if (form.id === "builder") {
            captureBuilder();
            compile(draft, data.catalog);
            draft.version++;
            const i = data.templates.findIndex((t) => t.id === draft.id);
            if (i < 0)
                data.templates.push(structuredClone(draft));
            else
                data.templates[i] = structuredClone(draft);
            data.draft = null;
            draft = null;
            await persist();
            render();
        }
        if (form.id === "settings") {
            for (const key of [
                "upper",
                "overhead",
                "hanging",
                "neck",
                "symptoms",
            ])
                data.settings.safety[key] = yes(key);
            for (const key of ["audio", "haptic", "wakeLock"])
                data.settings[key] = yes(key);
            data.settings.units = String(f.get("units"));
            data.settings.theme = String(f.get("theme"));
            data.settings.restSec = num("restSec");
            await persist();
            await wakeEffect();
            render();
        }
        if (form.id === "plan") {
            data.settings.week = num("week") - 1;
            data.settings.schedule = Array.from({ length: 7 }, (_, i) => String(f.get(`day-${i}`)));
            await persist();
            render();
        }
        if (form.classList.contains("track-form")) {
            const t = data.tracks.find((t) => t.id === form.dataset.id);
            t.model = String(f.get("model"));
            t.sets = num("sets");
            t.target = num("target");
            t.weight = num("weight");
            t.weightUnit = data.settings.units;
            t.increment = num("increment");
            t.wave = String(f.get("wave"));
            t.week = num("week") - 1;
            if (t.model === "wave")
                [t.sets, t.target] = waves[t.wave][t.week];
            t.used = [...new Set([...t.used, ...data.sessions.map((s) => s.id)])];
            t.events.push({
                at: Date.now(),
                before: t.stage,
                after: t.stage,
                reason: "Criteria edited; new evidence required",
                evidence: [],
            });
            await persist();
            render();
        }
        if (form.id === "exercise") {
            data.catalog.push({
                id: uid(),
                name: String(f.get("name")),
                cue: String(f.get("cue")),
                equipment: String(f.get("equipment")),
                tags: ["upper", "overhead", "hanging", "neck"].filter(yes),
                provenance: "user_custom · owner supplied",
            });
            await persist();
            render();
        }
    });
});
root.addEventListener("input", (event) => {
    const el = event.target;
    if (el.closest("#log") &&
        ["reps", "weight", "rir"].includes(el.name) &&
        !readonly) {
        data.active.draft = {
            ...data.active.draft,
            [el.name]: el.value === "" ? undefined : Number(el.value),
        };
        void persist().catch((e) => {
            error = String(e.message);
            readonly = true;
            render();
        });
    }
    if (el.name === "library-search")
        root
            .querySelectorAll("[data-search]")
            .forEach((row) => (row.hidden = !row.dataset.search.includes(el.value.toLowerCase())));
    if (el.name === "history-search")
        historyQuery = el.value;
});
root.addEventListener("change", (event) => {
    const el = event.target;
    if (el.name === "history-search") {
        render();
        return;
    }
    if (el.id === "import" && el.files?.[0])
        void guarded(async () => {
            const parsed = parseBackup(await el.files[0].text());
            if ("legacy" in parsed && !("schemaVersion" in parsed)) {
                if (confirm("Import a preserved original Forge archive? No v2 sessions will be replaced."))
                    data.legacy.push(parsed.legacy);
            }
            else {
                const imported = parsed;
                const mode = prompt(`Backup contains ${imported.sessions.length} sessions and ${imported.templates.length} templates. Type MERGE or REPLACE.`);
                if (mode === "REPLACE") {
                    if (!confirm("Replace all Forge 2 data with this validated backup?"))
                        return;
                    imported.revision = data.revision;
                    data = imported;
                }
                else if (mode === "MERGE") {
                    if (imported.active)
                        throw Error("Finish or remove the backup’s active session before merging. Replace can restore it.");
                    for (const key of ["sessions", "templates", "catalog"]) {
                        const known = new Set(data[key].map((x) => x.id));
                        data[key].push(...imported[key].filter((x) => !known.has(x.id)));
                    }
                    data.legacy.push(...imported.legacy);
                }
                else
                    return;
            }
            await persist();
            render();
        });
});
function tickDisplay() {
    const s = data?.active;
    if (!s)
        return;
    const el = document.querySelector("#timer");
    if (el) {
        const rem = remaining(s, Date.now());
        el.textContent = fmt(rem === null ? elapsed(s, Date.now()) : Math.ceil(rem / 1000) * 1000);
    }
    const ring = document.querySelector(".timer-ring");
    const p = s.steps[s.index];
    if (ring && p)
        ring.style.setProperty("--sweep", `${p.durationMs ? Math.min(360, (elapsed(s, Date.now()) / p.durationMs) * 360) : 0}deg`);
    const total = document.querySelector("#total");
    if (total)
        total.textContent = fmt(active(s, Date.now()));
}
async function unlockAudio() {
    if (data?.settings.audio) {
        try {
            audio ??= new AudioContext();
            if (audio.state === "suspended")
                await audio.resume();
        }
        catch {
            /* Optional audio unavailable. */
        }
    }
}
function cue() {
    document.querySelector("#announce").textContent = data.active
        ? `${data.active.status.replaceAll("_", " ")}. ${data.active.steps[data.active.index] ? ex(data.active.steps[data.active.index].exerciseId).name : "Session review"}`
        : "Session saved";
    if (data.settings.audio && audio?.state === "running") {
        const o = audio.createOscillator();
        const gain = audio.createGain();
        o.frequency.value =
            data.active?.steps[data.active.index]?.mode === "rest" ? 440 : 660;
        gain.gain.value = 0.08;
        o.connect(gain).connect(audio.destination);
        o.start();
        o.stop(audio.currentTime + 0.12);
    }
    if (data.settings.haptic && navigator.vibrate)
        navigator.vibrate(40);
}
async function wakeEffect() {
    if (!data.settings.wakeLock || !data.active || document.hidden) {
        await wake?.release();
        wake = undefined;
        return;
    }
    if ("wakeLock" in navigator && !wake)
        try {
            wake = await navigator.wakeLock.request("screen");
            wake.addEventListener("release", () => (wake = undefined));
        }
        catch {
            /* Device may deny; foreground timer remains available. */
        }
}
window.addEventListener("hashchange", () => {
    route = location.hash.slice(1) || "today";
    render();
    window.scrollTo(0, 0);
});
for (const name of ["online", "offline"])
    window.addEventListener(name, render);
const reconcile = () => {
    if (!busy && !readonly && data?.active)
        void guarded(async () => {
            await act({ type: "RECONCILE" });
            await wakeEffect();
        });
};
document.addEventListener("visibilitychange", reconcile);
window.addEventListener("pageshow", reconcile);
setInterval(() => {
    tickDisplay();
    const s = data?.active;
    if (s?.deadline && Date.now() >= s.deadline)
        reconcile();
}, 200);
async function init() {
    try {
        await openDB();
        data = (await read()) ?? fresh();
        if (data.revision === 0) {
            const legacy = localStorage.getItem("forge.training.v1");
            if (legacy) {
                try {
                    const p = parseBackup(legacy);
                    if ("legacy" in p)
                        data.legacy.push(p.legacy);
                }
                catch {
                    error =
                        "Original Forge data was not recognized. It remains untouched in localStorage.";
                }
            }
            await persist();
        }
        if (navigator.locks) {
            let answered;
            const ready = new Promise((r) => (answered = r));
            void navigator.locks.request("forge-v2-writer", { ifAvailable: true }, async (lock) => {
                readonly = !lock;
                answered();
                if (lock)
                    await new Promise(() => { });
            });
            await ready;
        }
        render();
        reconcile();
        if ("serviceWorker" in navigator)
            await navigator.serviceWorker.register("./sw.js");
    }
    catch (e) {
        root.innerHTML = `<main><h1>Local data needs attention.</h1><p>${esc(e.message)}</p><p>Saved data has not been reset.</p><button id="recover">Export raw stored data</button><a href="./legacy.html">Original Forge</a></main>`;
        document
            .querySelector("#recover")
            ?.addEventListener("click", async () => download(JSON.stringify(await rawRead(), null, 2), "forge-recovery.json"));
    }
}
void init();
