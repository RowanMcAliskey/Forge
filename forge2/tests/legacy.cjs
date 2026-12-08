const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');

(async () => {
  const browser = await chromium.launch({
    executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    headless: true,
  });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const url = 'http://127.0.0.1:4173/index.html';
  await page.goto(url);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  if(await page.locator('[data-action="exit-workout"]').count()) await page.locator('[data-action="exit-workout"]').click();

  assert.equal(await page.locator('h1').textContent(), 'Strength A');
  assert.equal(await page.locator('.exercise h3').textContent(), 'Six-point rocking');
  assert.equal(await page.locator('.role').textContent(), 'PRIME');
  assert.equal(await page.locator('.exercise').count(), 1);

  for (let i = 0; i < 5; i++) await page.getByRole('button', { name: /Complete step/ }).click();
  assert.equal(await page.locator('.exercise h3').textContent(), 'Goblet squat');
  assert.equal(await page.locator('.role').textContent(), 'LIFT');

  await page.locator('[data-experiment="goblet"]').check();
  assert((await page.locator('.wave').textContent()).includes('1 × 20–25'));
  const advance = page.locator('[data-action="wave-next"]');
  assert(await advance.isDisabled());
  await page.locator('[data-field="sets"]').fill('1');
  await page.locator('[data-field="reps"]').fill('22');
  await page.locator('[data-field="rpe"]').fill('6.5');
  await page.locator('.check').check();
  assert(!(await advance.isDisabled()));
  await advance.click();
  assert((await page.locator('.wave').textContent()).includes('2 × 12–15'));
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('forge.training.v1')).experiments.goblet.stage), 1);

  await page.reload();
  if(await page.locator('[data-action="exit-workout"]').count()) await page.locator('[data-action="exit-workout"]').click();
  assert((await page.locator('.wave').textContent()).includes('2 × 12–15'));
  assert.equal(await page.locator('[data-field="reps"]').inputValue(), '22');

  await page.getByRole('button', { name: 'Rotation', exact: true }).click();
  assert.equal(await page.locator('.day-row').count(), 10);
  await page.locator('[data-preview="3"]').click();
  assert((await page.locator('body').textContent()).includes('Trap-bar deadlift'));
  assert((await page.locator('body').textContent()).includes('4 × 4–6'));
  assert((await page.locator('body').textContent()).includes('Waiter carry'));
  assert((await page.locator('body').textContent()).includes('Dead-hang progression'));

  await page.getByRole('button', { name: 'Today', exact: true }).click();
  if(await page.locator('[data-action="exit-workout"]').count()) await page.locator('[data-action="exit-workout"]').click();
  await page.getByRole('button', { name: /Next Rotation Day/ }).click();
  await page.locator('#confirm-ok').click();
  assert.equal(await page.locator('h1').textContent(), 'Hike');
  assert.equal(await page.locator('.cards').count(), 2);

  const compatible = {
    version: 1,
    current: { id: 'old', day: 0, cycle: 2, started: new Date().toISOString(), entries: {
      d0s1i0: { exerciseId: 'goblet', done: true, load: '24 kg', sets: '4', reps: '8', rpe: '7', notes: 'old v1 entry' }
    }, note: 'legacy session' },
    history: []
  };
  await page.evaluate(value => localStorage.setItem('forge.training.v1', JSON.stringify(value)), compatible);
  await page.reload();
  if(await page.locator('[data-action="exit-workout"]').count()) await page.locator('[data-action="exit-workout"]').click();
  for (let i = 0; i < 5; i++) await page.getByRole('button', { name: /Complete step/ }).click();
  assert.equal(await page.locator('.exercise h3').textContent(), 'Goblet squat');
  assert.equal(await page.locator('[data-field="load"]').inputValue(), '24 kg');
  assert.equal(await page.locator('[data-field="notes"]').inputValue(), 'old v1 entry');

  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await page.setViewportSize({ width: 1280, height: 900 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await page.screenshot({ path: 'test-results/legacy-desktop.png', fullPage: false });
  await page.evaluate(() => localStorage.clear());
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  if(await page.locator('[data-action="exit-workout"]').count()) await page.locator('[data-action="exit-workout"]').click();
  await page.screenshot({ path: 'test-results/legacy-mobile.png', fullPage: false });
  assert.deepEqual(errors, []);
  console.log('PASS: guided Strength A, progression gating/persistence, Strength B low-rep preview, unchanged Day 2 rendering, legacy v1 active-entry compatibility, responsive layout, no JS errors.');
  await browser.close();
})().catch(error => { console.error(error); process.exit(1); });
