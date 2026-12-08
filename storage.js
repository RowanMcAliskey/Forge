import { compile, } from "./domain.js";
import { templates, tracks, catalog } from "./seed.js";
export function fresh() {
    return {
        schemaVersion: 2,
        revision: 0,
        templates: structuredClone(templates),
        tracks: structuredClone(tracks),
        catalog: structuredClone(catalog),
        sessions: [],
        active: null,
        legacy: [],
        draft: null,
        settings: {
            units: "lb",
            theme: localStorage.getItem("forge.theme") ?? "midnight-vice",
            audio: false,
            haptic: false,
            wakeLock: false,
            restSec: 30,
            safety: {
                upper: false,
                overhead: false,
                hanging: false,
                neck: false,
                symptoms: false,
            },
            week: 0,
            schedule: [
                "strength-a",
                "cardio-c",
                "",
                "strength-b",
                "",
                "cardio-d",
                "",
            ],
        },
    };
}
export function validate(value) {
    const d = value;
    const id = (x) => typeof x === "string" && /^[a-zA-Z0-9:_-]{1,160}$/.test(x);
    const finite = (n, min = 0, max = Number.MAX_SAFE_INTEGER) => typeof n === "number" && Number.isFinite(n) && n >= min && n <= max;
    const unique = (arr) => arr.every((x) => id(x.id)) &&
        new Set(arr.map((x) => x.id)).size === arr.length;
    if (!d ||
        d.schemaVersion !== 2 ||
        !Number.isInteger(d.revision) ||
        !Array.isArray(d.templates) ||
        !Array.isArray(d.catalog) ||
        !Array.isArray(d.tracks) ||
        !Array.isArray(d.sessions) ||
        !Array.isArray(d.legacy) ||
        !d.settings ||
        !d.settings.safety ||
        !Array.isArray(d.settings.schedule) ||
        d.settings.schedule.length !== 7)
        throw Error("Unrecognized or incomplete Forge backup");
    if (!unique(d.templates) || !unique(d.catalog) || !unique(d.tracks))
        throw Error("Invalid or duplicate identifiers");
    if (d.catalog.some((e) => !e ||
        typeof e.name !== "string" ||
        typeof e.cue !== "string" ||
        typeof e.equipment !== "string" ||
        typeof e.provenance !== "string" ||
        !Array.isArray(e.tags) ||
        e.tags.some((t) => !["upper", "overhead", "neck", "hanging"].includes(t))))
        throw Error("Invalid catalog");
    for (const f of ["upper", "overhead", "neck", "hanging", "symptoms"])
        if (typeof d.settings.safety[f] !== "boolean")
            throw Error("Invalid safety settings");
    if (!Number.isInteger(d.settings.week) ||
        d.settings.week < 0 ||
        d.settings.week > 11 ||
        !["lb", "kg"].includes(d.settings.units) ||
        typeof d.settings.theme !== "string" ||
        !finite(d.settings.restSec, 0, 900) ||
        d.settings.schedule.some((x) => typeof x !== "string"))
        throw Error("Invalid preferences");
    for (const t of d.templates)
        compile(t, d.catalog);
    if (d.draft)
        compile(d.draft, d.catalog);
    if (d.active?.undo) {
        if (d.active.undo.undo)
            throw Error("Nested undo snapshot");
        validate({ ...d, active: { ...d.active.undo, undo: undefined } });
    }
    const ids = new Set();
    for (const s of [...d.sessions, ...(d.active ? [d.active] : [])]) {
        if (!s ||
            !id(s.id) ||
            ids.has(s.id) ||
            !Array.isArray(s.steps) ||
            !s.steps.length ||
            s.steps.length > 2000 ||
            !Array.isArray(s.results) ||
            !Number.isInteger(s.index) ||
            s.index < 0 ||
            s.index > s.steps.length ||
            !Array.isArray(s.events) ||
            !Array.isArray(s.audit) ||
            !finite(s.activeMs) ||
            !finite(s.stepElapsedMs) ||
            !finite(s.lastNow) ||
            !finite(s.startedAt) ||
            !Number.isInteger(s.revision) ||
            typeof s.notes !== "string" ||
            !s.draft ||
            !s.safety ||
            ![
                "ready",
                "running",
                "preparing",
                "paused",
                "awaiting_confirmation",
                "completed",
                "abandoned",
            ].includes(s.status))
            throw Error("Invalid or duplicate session");
        compile(s.templateSnapshot, d.catalog);
        ids.add(s.id);
        if (new Set(s.steps.map((p) => p.id)).size !== s.steps.length)
            throw Error("Duplicate step IDs");
        for (const p of s.steps)
            if (!id(p.id) ||
                !d.catalog.some((e) => e.id === p.exerciseId) ||
                ![
                    "countdown",
                    "manual_reps",
                    "stopwatch",
                    "prep",
                    "rest",
                    "mobility_timed",
                    "mobility_reps",
                ].includes(p.mode) ||
                !finite(p.target, 0, 7200) ||
                !(p.durationMs === null || finite(p.durationMs, 0, 7200000)) ||
                typeof p.block !== "string" ||
                !["both", "left", "right"].includes(p.side) ||
                (p.unit !== undefined && !["lb", "kg"].includes(p.unit)) ||
                !Number.isInteger(p.set) ||
                !Number.isInteger(p.round))
                throw Error("Invalid atomic step");
        for (const key of ["deadline", "remainingMs", "segmentAt"])
            if (s[key] !== null && !finite(s[key]))
                throw Error("Invalid clock snapshot");
        if (s.index === s.steps.length &&
            !["awaiting_confirmation", "completed", "abandoned"].includes(s.status))
            throw Error("Invalid session cursor");
        const resultIds = new Set();
        for (const r of s.results) {
            if (!r ||
                !s.steps.some((p) => p.id === r.stepId) ||
                resultIds.has(r.stepId) ||
                !r.actual ||
                !r.planned ||
                (r.actual.unit !== undefined &&
                    !["lb", "kg"].includes(r.actual.unit)) ||
                !d.catalog.some((e) => e.id === r.exerciseId) ||
                !["completed", "partial", "skipped"].includes(r.status) ||
                typeof r.quality !== "boolean" ||
                typeof r.rom !== "boolean" ||
                typeof r.symptoms !== "boolean" ||
                typeof r.reason !== "string" ||
                !finite(r.endedAt))
                throw Error("Invalid step result");
            for (const key of ["reps", "seconds", "weight", "rir"])
                if (r.actual[key] !== undefined && !finite(r.actual[key], 0, 100000))
                    throw Error("Invalid actual performance");
            resultIds.add(r.stepId);
        }
    }
    for (const t of d.tracks)
        if (!t ||
            !d.catalog.some((e) => e.id === t.exerciseId) ||
            !Array.isArray(t.used) ||
            !t.used.every(id) ||
            !Array.isArray(t.events) ||
            !["adaptive", "wave", "double"].includes(t.model) ||
            !["reps", "seconds"].includes(t.unit) ||
            !Number.isInteger(t.sets) ||
            t.sets < 1 ||
            t.sets > 30 ||
            !finite(t.target, 1, 7200) ||
            !finite(t.stage) ||
            !finite(t.increment, 0.1, 1000) ||
            !["5", "10", "15", "30", "60"].includes(t.wave) ||
            !Number.isInteger(t.week) ||
            t.week < 0 ||
            t.week > 11)
            throw Error("Invalid mastery track");
    return d;
}
export function parseBackup(text) {
    if (text.length > 10_000_000)
        throw Error("Backup exceeds 10 MB");
    const v = JSON.parse(text);
    if (v.version === 1 &&
        v.current &&
        Array.isArray(v.history) &&
        [v.current, ...v.history].every((s) => s &&
            typeof s.id === "string" &&
            s.entries &&
            typeof s.entries === "object"))
        return { legacy: v };
    return validate(v);
}
let db;
export function openDB() {
    return new Promise((resolve, reject) => {
        const r = indexedDB.open("forge.midnight.v2", 1);
        r.onupgradeneeded = () => {
            r.result.createObjectStore("state");
        };
        r.onsuccess = () => {
            db = r.result;
            resolve();
        };
        r.onerror = () => reject(r.error);
    });
}
export function read() {
    return new Promise((resolve, reject) => {
        const tx = db.transaction("state", "readonly");
        const r = tx.objectStore("state").get("owner");
        r.onsuccess = () => {
            try {
                resolve(r.result ? validate(r.result) : null);
            }
            catch (e) {
                reject(e);
            }
        };
        r.onerror = () => reject(r.error);
    });
}
export function rawRead() {
    return new Promise((resolve, reject) => {
        const r = db
            .transaction("state", "readonly")
            .objectStore("state")
            .get("owner");
        r.onsuccess = () => resolve(r.result);
        r.onerror = () => reject(r.error);
    });
}
export function save(d, expected) {
    return new Promise((resolve, reject) => {
        const tx = db.transaction("state", "readwrite");
        const store = tx.objectStore("state");
        const r = store.get("owner");
        let conflict = false;
        r.onsuccess = () => {
            if ((r.result?.revision ?? 0) !== expected) {
                conflict = true;
                tx.abort();
                return;
            }
            store.put({ ...d, revision: expected + 1 }, "owner");
        };
        tx.oncomplete = () => {
            d.revision = expected + 1;
            resolve();
        };
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(Error(conflict
            ? "Another tab changed this data. Reload before continuing."
            : "Storage failed. Export a backup before leaving."));
    });
}
