/**
 * Start the real launcher against a prepared runtime and read the library.
 *
 *   RETROPRISM_RUNTIME=/path/to/retroprism node tests/app.mjs [--shot FILE]
 *
 * Without a runtime the launcher must still open and say so, which is what the
 * test asserts when RETROPRISM_RUNTIME is not set.
 */
import { _electron as electron } from 'playwright';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const argv = process.argv.slice(2);
const shot = argv.includes('--shot') ? resolve(argv[argv.indexOf('--shot') + 1]) : undefined;
const data = mkdtempSync(join(tmpdir(), 'retroprism-launcher-'));
// Preparing a game needs a disc image, and the picker is a native dialog: the
// choice is seeded the way the launcher itself would have stored it.
const preparing = argv.includes('--prepare') ? argv[argv.indexOf('--prepare') + 1] : undefined;
const playing = argv.includes('--play') ? argv[argv.indexOf('--play') + 1] : undefined;
/** With a disc the game cannot accept, the refusal itself is what is checked. */
const refusal = argv.includes('--expect-refusal');
if (preparing) {
  if (!process.env.RETROPRISM_DISC) throw new Error('Set RETROPRISM_DISC to the disc image to prepare from');
  mkdirSync(join(data, 'state'), { recursive: true, mode: 0o700 });
  writeFileSync(join(data, 'state', 'settings.v1.json'),
    JSON.stringify({ discs: { [preparing]: process.env.RETROPRISM_DISC }, options: {}, schema: 1 }, null, 2) + '\n', { mode: 0o600 });
}
const home = process.env.RETROPRISM_HOME ?? join(data, 'games');
const report = { result: 'FAIL', steps: [] };
const step = (name, detail) => report.steps.push({ name, ...detail });

const logs = [];
const app = await electron.launch({
  args: [resolve('out/main/index.js')],
  env: {
    ...process.env,
    RETROPRISM_DATA_DIR: data,
    RETROPRISM_HOME: home,
    ...(process.env.RETROPRISM_TEST_VISIBLE ? {} : { RETROPRISM_E2E: '1' }),
    ELECTRON_DISABLE_SANDBOX: '1',
  },
});
const noise = [];
app.process().stderr?.on('data', chunk => logs.push(String(chunk).trimEnd()));
try {
  const page = await app.firstWindow();
  // Kept for the report: a blank window is almost always a renderer error.
  page.on('console', message => noise.push(`${message.type()}: ${message.text()}`));
  page.on('pageerror', error => noise.push(`pageerror: ${String(error).split('\n')[0]}`));
  await page.waitForSelector('.shell .main', { timeout: 30_000 });
  // Notices fade after a few seconds; keep every one for the report.
  await page.evaluate(() => {
    window.__notices = [];
    new MutationObserver(() => {
      const notice = document.querySelector('#toast');
      const text = notice?.textContent?.trim();
      if (text && window.__notices.at(-1) !== text) window.__notices.push(text);
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
  });
  const brand = await page.textContent('.wordmark');
  if (!brand?.includes('RETROPRISM')) throw new Error(`Unexpected heading: ${brand}`);
  step('window', { brand: brand.trim() });

  const runtimeMissing = await page.locator('.notice strong').count();
  const games = page.locator('.game-card');
  await page.waitForFunction(() => document.querySelectorAll('.game-card').length > 0 || document.querySelectorAll('.notice').length > 0, null, { timeout: 30_000 });
  const found = [];
  for (let index = 0; index < await games.count(); index++) {
    const card = games.nth(index);
    found.push({
      id: await card.getAttribute('data-game'),
      title: (await card.locator('h3').textContent())?.trim(),
      state: (await card.locator('.status').textContent())?.trim(),
      actions: await card.locator('.actions .btn').allTextContents(),
    });
  }
  step('library', { games: found, runtimeNotice: runtimeMissing > 0 });

  if (process.env.RETROPRISM_RUNTIME) {
    if (!found.length) throw new Error('A runtime was given but no game was listed');
    if (runtimeMissing) throw new Error('A runtime was given but the launcher reported it missing');
  } else if (!runtimeMissing) {
    throw new Error('Without a runtime the launcher must say the runtime is missing');
  }

  // A game has a page of its own, reached from its cover.
  if (found.length) {
    const first = found[0].id;
    await page.locator(`.game-card[data-game="${first}"] .cover-button`).click();
    await page.waitForSelector(`.game-profile[data-game-profile="${first}"]`, { timeout: 10_000 });
    if (shot) await page.screenshot({ path: shot.replace(/\.png$/, '-profile.png'), fullPage: true });
    step('profile', { title: (await page.textContent('.profile-heading .game-title'))?.trim(), facts: await page.locator('.profile-specs dt').allTextContents() });
    await page.getByRole('button', { name: /Volver a la biblioteca|Back to the library/ }).click();
    await page.waitForSelector('.game-card', { timeout: 10_000 });
  }

  // The interface is served with its policy, which a custom scheme does not get for free.
  const policy = await page.evaluate(async () => (await fetch('/index.html')).headers.get('content-security-policy'));
  if (!policy?.includes("default-src 'self'")) throw new Error(`The interface was served without its policy: ${policy}`);
  if (policy.includes("script-src 'self' 'unsafe-inline'")) throw new Error('A packaged interface must not allow inline scripts');
  step('policy', { policy });

  // The language choice reaches the interface.
  await page.getByRole('button', { name: /Ajustes|Settings/ }).first().click();
  await page.waitForSelector('#language', { timeout: 10_000 });
  await page.selectOption('#language', 'en');
  await page.waitForFunction(() => document.querySelector('.nav button span')?.textContent === 'Library', null, { timeout: 10_000 });
  step('language', { firstTab: await page.textContent('.nav button span') });
  await page.selectOption('#language', 'es-419');
  await page.getByRole('button', { name: /Biblioteca|Library/ }).first().click();
  await page.waitForSelector('.game-card', { timeout: 10_000 });

  if (preparing) {
    const card = page.locator(`.game-card[data-game="${preparing}"]`);
    if (!(await card.count())) throw new Error(`The launcher does not offer ${preparing}`);
    if ((await card.locator('.status').textContent())?.includes('Listo')) throw new Error('That game is already prepared; use an empty games folder');
    await card.getByRole('button', { name: /^Preparar$|^Prepare$/ }).click();
    await card.locator('.progress-group').waitFor({ timeout: 30_000 });
    step('preparing', { first: (await card.locator('.progress-group .metrics').textContent())?.trim() });
    if (refusal) {
      await card.locator('.progress-group.failed').waitFor({ timeout: 120_000 });
      const said = (await card.locator('.progress-group .metrics').textContent())?.trim();
      step('refused', { said });
      // A refusal must not hold the game: the picker and the button come back.
      await card.getByRole('button', { name: /Entendido|Got it/ }).click();
      await card.locator('.disc').waitFor({ timeout: 10_000 });
      if (await card.getByRole('button', { name: /^Preparar$|^Prepare$/ }).isDisabled()) throw new Error('The game stayed blocked after a refusal');
      step('recovered', { state: (await card.locator('.status').textContent())?.trim() });
      report.result = 'PASS';
      await app.close().catch(() => undefined);
      console.log(JSON.stringify(report, null, 2));
      process.exit(0);
    }
    if (shot) await page.screenshot({ path: shot.replace(/\.png$/, '-preparing.png') });
    const stages = new Set();
    const deadline = Date.now() + 15 * 60_000;
    for (;;) {
      if (Date.now() > deadline) throw new Error('The preparation did not finish in fifteen minutes');
      const state = (await card.locator('.status').textContent())?.trim() ?? '';
      const operation = await card.locator('.progress-group .metrics').textContent().catch(() => null);
      if (operation) stages.add(operation.trim().replace(/\d+%$/, '').trim());
      if (/Listo para jugar|Ready to play/.test(state)) break;
      if (/error|Error/.test(operation ?? '')) throw new Error(`The preparation was refused: ${operation}`);
      await page.waitForTimeout(2000);
    }
    step('prepared', { stages: [...stages] });
  }
  if (playing) {
    // Everything a game offers lives on its own page, so the run happens there.
    await page.locator(`.game-card[data-game="${playing}"] .cover-button`).click();
    const profile = page.locator(`.game-profile[data-game-profile="${playing}"]`);
    await profile.waitFor({ timeout: 10_000 });
    const state = () => profile.locator('.profile-status .status').textContent().then(text => text?.trim() ?? '');
    if (!/Listo para jugar|Ready to play/.test(await state())) throw new Error(`${playing} is not prepared`);
    const settled = expected => page.waitForFunction(pattern => {
      const text = document.querySelector('.game-profile .profile-status .status')?.textContent ?? '';
      return new RegExp(pattern).test(text);
    }, expected, { timeout: 60_000 });
    for (const [action, label] of [['play', 'Jugar|Play'], ['view', 'Visor 3D|3D viewer']]) {
      await profile.getByRole('button', { name: new RegExp(`^(${label})$`) }).click();
      await settled('En ejecución|Running');
      if (shot) await page.screenshot({ path: shot.replace(/\.png$/, `-${action}.png`) });
      step(action, { state: await state() });
      await profile.getByRole('button', { name: /Cerrar el juego|Close the game/ }).click();
      await settled('Listo para jugar|Ready to play');
      step(`${action} closed`, { state: await state() });
    }
    await page.getByRole('button', { name: /Volver a la biblioteca|Back to the library/ }).click();
    await page.waitForSelector('.game-card', { timeout: 10_000 });
  }
  if (shot) { await page.screenshot({ path: shot, fullPage: true }); step('screenshot', { path: shot }); }
  report.result = 'PASS';
} catch (error) {
  report.error = String(error && error.stack ? error.stack.split('\n')[0] : error);
  report.console = noise.slice(-12);
  report.logs = logs.slice(-12);
  try { report.notices = await (await app.firstWindow()).evaluate(() => window.__notices ?? []); } catch { /* the window is gone */ }
} finally {
  await app.close().catch(() => undefined);
}
console.log(JSON.stringify(report, null, 2));
process.exit(report.result === 'PASS' ? 0 : 1);
