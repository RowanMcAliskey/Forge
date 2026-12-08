import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH ??
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
});
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
});
const page = await context.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const url = "http://127.0.0.1:4173/v2/";
const legacy = {
  version: 1,
  current: {
    id: "legacy-session",
    day: 0,
    cycle: 2,
    started: "2026-01-01T12:00:00Z",
    note: "Existing notes",
    entries: {
      goblet: {
        exerciseId: "goblet",
        done: true,
        load: "24 kg",
        sets: "4",
        reps: "8",
        rpe: "7",
        notes: "Keep me",
      },
    },
  },
  history: [],
};
await context.addInitScript((value) => {
  if (!localStorage.getItem("forge.training.v1"))
    localStorage.setItem("forge.training.v1", JSON.stringify(value));
}, legacy);
try {
  await page.goto(url);
  await page.waitForSelector("nav");
  const migrated = await page.evaluate(async () => {
    const st = await import("./storage.js");
    const d = await st.read();
    return {
      legacy: d.legacy,
      key: JSON.parse(localStorage.getItem("forge.training.v1")),
    };
  });
  assert.deepEqual(migrated.legacy, [legacy]);
  assert.deepEqual(migrated.key, legacy);
  const atomic = await page.evaluate(async () => {
    const st = await import("./storage.js");
    const first = await st.read(),
      stale = await st.read();
    first.settings.restSec = 45;
    await st.save(first, first.revision);
    try {
      await st.save(stale, stale.revision);
      return false;
    } catch {
      return (await st.read()).settings.restSec === 45;
    }
  });
  assert.equal(atomic, true);
  await page.reload();
  await page.waitForSelector("nav");
  // Deterministic historical fixture: actual completion, quality and next-day evidence.
  await page.evaluate(async () => {
    const st = await import("./storage.js");
    const domain = await import("./domain.js");
    const seed = await import("./seed.js");
    const d = await st.read();
    const t = {
      id: "evidence-workout",
      name: "Mastery test fixture",
      version: 1,
      blocks: [
        {
          kind: "group",
          id: "evidence-block",
          name: "MASTERY",
          rounds: 1,
          items: [{ ...seed.item("hollow", 20, 3, "countdown"), prepSec: 0 }],
        },
      ],
    };
    const base = Date.now() - 3 * 86400000;
    for (let n = 0; n < 2; n++) {
      let s = domain.newSession(
        "evidence-" + n,
        t,
        domain.compile(t, d.catalog),
        base + n * 86400000,
        d.settings.safety,
      );
      for (let i = 0; i < 3; i++) {
        const now = base + n * 86400000 + i * 21000;
        s = domain.reduce(s, {
          type: "START_STEP",
          eventId: crypto.randomUUID(),
          now,
        });
        s = domain.reduce(s, {
          type: "COMPLETE_STEP",
          eventId: crypto.randomUUID(),
          now: now + 20000,
          quality: true,
          rom: true,
          actual: { seconds: 20 },
        });
      }
      s = domain.reduce(s, {
        type: "END_SESSION",
        eventId: crypto.randomUUID(),
        now: base + n * 86400000 + 65000,
      });
      s.nextDay = true;
      d.sessions.push(s);
    }
    await st.save(d, d.revision);
  });
  await page.goto(url + "#mastery");
  await page.reload();
  await page.waitForSelector("nav");
  const core = page
    .locator(".card")
    .filter({
      has: page.getByRole("heading", {
        name: "Front lever / anterior core",
        exact: true,
      }),
    });
  assert.equal(
    await core
      .getByRole("button", { name: "Confirm progression", exact: true })
      .isEnabled(),
    true,
  );
  page.once("dialog", (d) => d.accept());
  await core
    .getByRole("button", { name: "Confirm progression", exact: true })
    .click();
  await page.waitForFunction(() =>
    document.body.textContent.includes("3 × 30 seconds"),
  );
  assert.equal(
    await core
      .getByRole("button", { name: "Confirm progression", exact: true })
      .isDisabled(),
    true,
  );
  page.on("dialog", (d) => d.accept());
  await core
    .getByRole("button", { name: "Apply target to workouts", exact: true })
    .click();
  await page.waitForTimeout(150);
  const applied = await page.evaluate(async () => {
    const d = await (await import("./storage.js")).read();
    return d.templates[0].blocks
      .flatMap((b) => b.items)
      .find((i) => i.exerciseId === "hollow").target;
  });
  assert.equal(applied, 30);
  await page.goto(url + "#history");
  await page
    .locator("#import")
    .setInputFiles({
      name: "broken.json",
      mimeType: "application/json",
      buffer: Buffer.from('{"schemaVersion":2}'),
    });
  await page
    .getByRole("alert")
    .filter({ hasText: "Unrecognized or incomplete" })
    .waitFor();
  // Corrupt schema must remain available for export, not be silently replaced.
  await page.evaluate(async () => {
    await new Promise((resolve, reject) => {
      const req = indexedDB.open("forge.midnight.v2");
      req.onsuccess = () => {
        const tx = req.result.transaction("state", "readwrite");
        tx.objectStore("state").put(
          { schemaVersion: 999, keep: "private recovery fixture" },
          "owner",
        );
        tx.oncomplete = resolve;
        tx.onerror = reject;
      };
    });
  });
  await page.reload();
  await page
    .getByRole("heading", { name: "Local data needs attention.", exact: true })
    .waitFor();
  const raw = await page.evaluate(async () => {
    const s = await import("./storage.js");
    return s.rawRead();
  });
  assert.deepEqual(raw, {
    schemaVersion: 999,
    keep: "private recovery fixture",
  });
  assert.deepEqual(errors, []);
  console.log(
    "Persistence browser PASS: v1 preservation, atomic revision conflict, durable mastery evidence, explicit target application, invalid import rejection, corrupt-state recovery.",
  );
} finally {
  await browser.close();
}
