/**
 * Start the real launcher and use it the way a person would.
 *
 *   RETROPRISM_RUNTIME=/path/to/retroprism node tests/app.mjs [--shot DIR]
 *     --prepare ID          prepare from RETROPRISM_DISC
 *     --prepare ID --expect-refusal   the disc is wrong: check the way back
 *     --app FILE            test a packaged launcher instead of this build
 *     --prepare ID --cancel-hd         stop while the HD textures are built, then play
 *     --play ID             start and close the game and its viewer
 *
 * With no runtime the launcher must still open and say what is missing.
 */
import { _electron as electron } from 'playwright';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, readlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const argv = process.argv.slice(2);
const value = name => argv.includes(name) ? argv[argv.indexOf(name) + 1] : undefined;
const shots = value('--shot'), preparing = value('--prepare'), playing = value('--play');
if (shots) mkdirSync(shots, { recursive: true });
const data = mkdtempSync(join(tmpdir(), 'retroprism-launcher-'));
if (preparing) {
  // The picker is a native dialog, so the choice is stored as the launcher would store it.
  if (!process.env.RETROPRISM_DISC) throw new Error('Set RETROPRISM_DISC to the disc image to prepare from');
  mkdirSync(join(data, 'state'), { recursive: true, mode: 0o700 });
  writeFileSync(join(data, 'state', 'settings.v1.json'), JSON.stringify({ discs: { [preparing]: process.env.RETROPRISM_DISC }, options: argv.includes('--cancel-hd') ? { [preparing]: ['hd'] } : {}, schema: 1 }), { mode: 0o600 });
}
const report = { result: 'FAIL', steps: [] }, noise = [];
const step = (name, detail = {}) => report.steps.push({ name, ...detail });
const check = (truth, message) => { if (!truth) throw new Error(message); };
const env = { ...process.env, RETROPRISM_DATA_DIR: data, RETROPRISM_HOME: process.env.RETROPRISM_HOME ?? join(data, 'games'), RETROPRISM_E2E: '1' };
// With --app the packaged launcher is the one tested, with the runtime it carries.
const packaged = value('--app');
/** The programs working inside this test's own games folder. */
const working = () => readdirSync('/proc').filter(pid => /^\d+$/.test(pid)).flatMap(pid => {
  try { return readlinkSync(`/proc/${pid}/cwd`).startsWith(env.RETROPRISM_HOME) ? [readFileSync(`/proc/${pid}/cmdline`, 'utf8').replaceAll('\0', ' ')] : []; } catch { return []; }
});
const app = await electron.launch(packaged ? { executablePath: resolve(packaged), args: (process.env.RETROPRISM_E2E_ARGS ?? '').split(' ').filter(Boolean), env } : { args: [resolve('out/main/index.js')], env });
let page;
const shot = async name => { if (shots) { await page.waitForTimeout(800); await page.screenshot({ path: join(shots, name + '.png') }); } };
try {
  page = await app.firstWindow();
  await page.setViewportSize({ width: 1440, height: 900 }).catch(() => {});
  page.on('console', m => noise.push(m.text())); page.on('pageerror', e => noise.push(String(e)));
  await page.waitForSelector('.topbar');
  const tab = index => page.locator('.nav button').nth(index).click();
  if (!process.env.RETROPRISM_RUNTIME && !packaged) {
    await page.waitForSelector('.empty');
    check((await page.textContent('.empty p')).includes('RETROPRISM_RUNTIME'), 'The launcher does not say how to find the runtime');
    step('no runtime');
  } else {
    await page.waitForSelector('.game-card');
    step('library', { games: await page.locator('.game-card').evaluateAll(cards => cards.map(card => [card.dataset.game, card.querySelector('.status').textContent])) });
    for (const selector of ['.hero .eyebrow', '.filters', '.view-switch', '.search input', '.activity .panel']) check(await page.locator(selector).count(), `The library lost ${selector}`);
    const art = await page.locator('.game-card img').evaluateAll(images => Promise.all(images.map(async image => { await image.decode().catch(() => {}); return image.naturalWidth; })));
    check(art.every(Boolean), 'A cover did not load');
    await shot('library');
    await page.fill('#search', 'no such game'); check(await page.locator('.game-card').count() === 0 && await page.locator('.empty').count(), 'Search does not filter'); await page.fill('#search', '');
    await page.locator('.game-card .cover-button').first().click(); await page.waitForSelector('.game-profile .disc-details'); await shot('game'); step('game page');
    await tab(1); await page.waitForSelector('.heading'); await shot('preparations');
    await tab(2); await page.waitForSelector('.catalog [data-action=refresh-catalog]'); await shot('catalog'); step('catalog, without using the network');
  }
  const policy = await page.evaluate(async () => (await fetch('/index.html')).headers.get('content-security-policy'));
  check(policy?.includes("default-src 'self'") && !policy.includes("script-src 'self' 'unsafe-inline'"), `Unsafe policy: ${policy}`);
  check(await page.evaluate(async () => (await fetch('/game-art/../../../etc/passwd')).status) !== 200, 'A path outside the interface was served');
  await tab(3); await page.selectOption('#settings-language', 'en');
  await page.waitForFunction(() => document.querySelector('.nav button').textContent === 'Library'); await shot('settings');
  await page.selectOption('#settings-language', 'es-419'); step('language and policy'); await tab(0);

  if (preparing) {
    const card = page.locator(`.game-card[data-game="${preparing}"]`), row = page.locator(`[data-operation="${preparing}"]`);
    await card.locator('[data-action=install]').click(); await tab(1); await row.waitFor(); await shot('preparing');
    if (argv.includes('--expect-refusal')) {
      await page.waitForSelector(`[data-operation="${preparing}"][data-stage=error]`, { timeout: 120_000 }); await shot('refused');
      step('refused', { said: await row.locator('.error-message').textContent() });
      await row.locator('.actions button').last().click(); await row.waitFor({ state: 'detached' }); await tab(0);
      check(await card.locator('[data-action=install]').isEnabled(), 'The game stayed blocked after a refusal'); step('recovered');
    } else if (argv.includes('--cancel-hd')) {
      await page.waitForFunction(() => /(HD).*[1-9]\d?%/.test(document.querySelector('[data-operation] .status')?.textContent ?? ''), null, { timeout: 90_000 });
      await shot('building-hd'); step('building HD', { said: await row.locator('.status').textContent() });
      await row.locator('.actions button').last().click(); await row.waitFor({ state: 'detached' }); await tab(0);
      const started = Date.now(); await card.locator('[data-action=play]').click();
      while (!working().some(line => line.includes('./renderer'))) { check(Date.now() - started < 8000, `The game did not open: ${working().join(' | ')}`); await page.waitForTimeout(200); }
      check(!working().some(line => line.includes('--bake-materials')), 'HD textures were still being built behind the game');
      step('played at once', { ms: Date.now() - started }); await page.waitForTimeout(4000);
      check(working().some(line => line.includes('./renderer')), 'The game closed by itself'); await shot('played');
    } else {
      await row.waitFor({ state: 'detached', timeout: 15 * 60_000 }); await tab(0);
      await card.locator('[data-action=play]').waitFor(); step('prepared');
    }
  }
  if (playing) {
    await page.locator(`.game-card[data-game="${playing}"] .cover-button`).click();
    const profile = page.locator(`[data-game-profile="${playing}"]`);
    for (const action of ['play', 'view']) {
      await profile.locator(`.profile-hero [data-action=${action}]`).click();
      await profile.locator('[data-action=stop]').waitFor({ timeout: 30_000 }); await page.waitForTimeout(4000);
      check(await profile.locator('[data-action=stop]').count(), `${action} ended by itself`); await shot('running-' + action);
      await profile.locator('[data-action=stop]').click();
      await profile.locator('[data-action=stop]').waitFor({ state: 'detached', timeout: 30_000 });
      check(!await profile.locator('.disc-details .warn').count(), 'Closing a game was reported as a failure'); step(action + ' and close');
    }
  }
  report.result = 'PASS';
} catch (error) { report.error = String(error).split('\n').slice(0, 3).join(' '); report.console = noise.slice(-8); if (page) await shot('failure').catch(() => {}); }
finally { await app.close().catch(() => {}); }
console.log(JSON.stringify(report, null, 1)); process.exit(report.result === 'PASS' ? 0 : 1);
