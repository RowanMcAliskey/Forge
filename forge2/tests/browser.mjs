import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
const browser = await chromium.launch({
  executablePath:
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
await mkdir("test-results", { recursive: true });
async function nav(route) {
  await page.goto(url + "#" + route);
  await page.waitForSelector("nav");
}
async function noOverflow() {
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    true,
  );
}
try {
  await nav("today");
  await page.screenshot({ path: "test-results/today-390.png", fullPage: true });
  for (const width of [320, 375, 390, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    for (const route of [
      "today",
      "mastery",
      "builder",
      "history",
      "settings",
      "plan",
      "library",
    ]) {
      await nav(route);
      await noOverflow();
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await nav("builder");
  await page
    .getByRole("button", { name: "Create workout", exact: true })
    .click();
  await page.getByLabel("Workout name").fill("Browser workout");
  await page.locator('[name="exercise-0-0"]').selectOption("bridge");
  await page.locator('[name="mode-0-0"]').selectOption("manual_reps");
  await page.locator('[name="target-0-0"]').fill("8");
  await page.locator('[name="sets-0-0"]').fill("1");
  await page.locator('[name="prepSec-0-0"]').fill("0");
  await page.getByRole("button", { name: "+ Exercise", exact: true }).click();
  await page.locator('[name="exercise-0-1"]').selectOption("hollow");
  await page.locator('[name="mode-0-1"]').selectOption("countdown");
  await page.locator('[name="target-0-1"]').fill("2");
  await page.locator('[name="sets-0-1"]').fill("2");
  await page.locator('[name="restSec-0-1"]').fill("10");
  await page.getByRole("button", { name: "Save workout", exact: true }).click();
  await page.waitForSelector('[data-action="new-template"]');
  await page.reload();
  await page.waitForSelector("nav");
  assert.ok(
    await page
      .getByRole("heading", { name: "Browser workout", exact: true })
      .count(),
  );
  const card = page
    .locator(".card")
    .filter({
      has: page.getByRole("heading", { name: "Browser workout", exact: true }),
    });
  await card.getByRole("button", { name: "Duplicate", exact: true }).click();
  await page
    .getByRole("heading", { name: "Browser workout — copy", exact: true })
    .waitFor();
  await nav("today");
  await page
    .locator(".row")
    .filter({ has: page.getByText("Browser workout", { exact: true }) })
    .getByRole("button", { name: "Start", exact: true })
    .click();
  await page.waitForURL(/#train/);
  await page.getByRole("button", { name: "▶ Start", exact: true }).click();
  await page.getByLabel("Actual reps", { exact: true }).fill("8");
  await page.getByLabel("Actual reps", { exact: true }).blur();
  await page.waitForTimeout(150);
  await page.reload();
  await page.waitForSelector("#log");
  assert.equal(
    await page.getByLabel("Actual reps", { exact: true }).inputValue(),
    "8",
  );
  await page.getByLabel("Controlled technique").check();
  await page.getByLabel("Intended range of motion").check();
  await page
    .getByRole("button", { name: "Complete step & continue", exact: true })
    .click();
  await page
    .getByRole("heading", { name: "Bent hollow hold", exact: true })
    .waitFor();
  await page.screenshot({ path: "test-results/train-390.png", fullPage: true });
  await noOverflow();
  await page.getByRole("button", { name: "▶ Start", exact: true }).click();
  await page.getByRole("button", { name: "Ⅱ Pause", exact: true }).click();
  await page.waitForFunction(
    () => document.querySelector("#timer-state")?.textContent === "paused",
  );
  await page.reload();
  await page.getByRole("button", { name: "▶ Resume", exact: true }).waitFor();
  await page.getByRole("button", { name: "▶ Resume", exact: true }).click();
  await page.waitForTimeout(2300);
  await page
    .getByRole("button", { name: "Confirm actual & continue", exact: true })
    .waitFor();
  await page.getByLabel("Controlled technique").check();
  await page.getByLabel("Intended range of motion").check();
  await page
    .getByRole("button", { name: "Confirm actual & continue", exact: true })
    .click();
  await page.getByText("rest", { exact: true }).waitFor();
  await page.getByRole("button", { name: "+15 sec", exact: true }).click();
  await page.getByRole("button", { name: "▶ Start", exact: true }).click();
  await page
    .getByRole("button", { name: "Complete step & continue", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Finish / save partial", exact: true })
    .click();
  await page.getByLabel("Session notes").fill("Browser-tested partial session");
  await page
    .getByRole("button", { name: "Save session to history", exact: true })
    .click();
  await page.waitForURL(/#history/);
  await page
    .getByText("Browser-tested partial session", { exact: true })
    .waitFor();
  await page.reload();
  await page
    .getByText("Browser-tested partial session", { exact: true })
    .waitFor();
  await nav("mastery");
  await page.screenshot({
    path: "test-results/mastery-390.png",
    fullPage: true,
  });
  assert.equal(
    await page
      .getByRole("button", { name: "Confirm progression", exact: true })
      .first()
      .isDisabled(),
    true,
  );
  // Atomic revision conflict and independent-tab ownership.
  const second = await context.newPage();
  await second.goto(url);
  await second.getByText(/Read-only: another Forge tab/).waitFor();
  await second.close();
  // Warmed app shell is actually usable offline.
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await page.waitForSelector("nav");
  await context.setOffline(true);
  await page.reload();
  await page.waitForSelector("nav");
  await page.getByText(/Offline · your work/).waitFor();
  await page.getByRole("link", { name: "Today", exact: true }).click();
  await page
    .getByRole("heading", { name: /Foundation|Make room/, level: 1 })
    .waitFor();
  await context.setOffline(false);
  assert.deepEqual(errors, []);
  console.log(
    "Browser PASS: widths 320/375/390/1280, navigation, builder CRUD, reload, manual logging, timed expiry, rest, pause/resume, partial history, mastery lock, tab ownership, offline shell.",
  );
} finally {
  await browser.close();
}
