/**
 * Add, update and remove a game in the real launcher, from a catalog served on this computer.
 *
 *   RETROPRISM_RUNTIME=/path/to/retroprism node tests/catalog.mjs [--shot DIR] [--app FILE]
 *
 * With --app it tests a packaged launcher, with the runtime it carries.
 * It needs a checkout of RetroPrism, for its demo game and the program that makes packages.
 */
import { _electron as electron } from 'playwright';
import { execFileSync } from 'node:child_process';
import { cpSync, createReadStream, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';

const argv = process.argv.slice(2), value = name => argv.includes(name) ? argv[argv.indexOf(name) + 1] : undefined;
const shots = value('--shot'), packaged = value('--app');
if (shots) mkdirSync(shots, { recursive: true });
const engine = resolve(process.env.RETROPRISM_RUNTIME ?? ''), work = mkdtempSync(join(tmpdir(), 'retroprism-catalog-'));
const [site, packages, data, home, made, disc] = ['site', 'packages', 'data', 'games', 'made', 'disc.bin'].map(name => join(work, name));
const report = { result: 'FAIL', steps: [] }, noise = [];
const step = (name, detail = {}) => report.steps.push({ name, ...detail });
const check = (truth, message) => { if (!truth) throw new Error(message); };
const ID = 'demo-game', index = join(site, 'index.json');

/** Publish one version of the demo game, among a thousand others that only fill the list. */
function publish(version) {
  cpSync(join(engine, 'tests/fixtures/demo-game'), made, { recursive: true });
  const profile = { ...JSON.parse(readFileSync(join(made, 'profile.json'), 'utf8')), version, art: { cover: 'cover.png' }, translations: { es: { about: 'Saluda y se va.' } } };
  writeFileSync(join(made, 'profile.json'), JSON.stringify(profile));
  cpSync('resources/icon.png', join(made, 'cover.png')); writeFileSync(join(made, 'cover.png'), version, { flag: 'a' });
  rmSync(packages, { recursive: true, force: true });
  const pack = (...rest) => execFileSync('python3', ['-B', join(engine, 'runtime/package/pack.py'), ...rest]);
  pack('pack', made, packages); pack('index', packages, site);
  cpSync(packages, site, { recursive: true });
  const written = JSON.parse(readFileSync(index, 'utf8'));
  for (let i = 0; i < 1000; i++) written.games.push({ ...written.games[0], id: `filler-${i}`, name: `Filler ${i}`, cover: undefined });
  writeFileSync(index, JSON.stringify(written));
}
let asked = 0, slow = false;
const server = createServer((request, response) => {
  asked++;
  const file = join(site, basename(request.url));
  if (!existsSync(file)) return void response.writeHead(404).end();
  if (!slow || !file.endsWith('.xz')) return void createReadStream(file).pipe(response);
  response.write(readFileSync(file).subarray(0, 200));
}).listen(0, '127.0.0.1');
await new Promise(done => server.once('listening', done));
publish('1.0.0');
writeFileSync(disc, 'demo\n');
mkdirSync(join(data, 'state'), { recursive: true, mode: 0o700 });
writeFileSync(join(data, 'state', 'settings.v1.json'), JSON.stringify({ schema: 1, locale: 'es-419', discs: { [ID]: disc }, options: {} }), { mode: 0o600 });

const env = { ...process.env, RETROPRISM_DATA_DIR: data, RETROPRISM_HOME: home, RETROPRISM_E2E: '1', RETROPRISM_INDEX: `http://127.0.0.1:${server.address().port}/index.json` };
if (packaged) delete env.RETROPRISM_RUNTIME; // It would win over the runtime inside.
const app = await electron.launch(packaged ? { executablePath: resolve(packaged), env } : { args: [resolve('out/main/index.js')], env });
let page;
const shot = async name => { if (shots) { await page.waitForTimeout(500); await page.screenshot({ path: join(shots, name + '.png') }); } };
try {
  page = await app.firstWindow(); page.setDefaultTimeout(15_000);
  await page.setViewportSize({ width: 1440, height: 900 }).catch(() => {});
  page.on('console', m => noise.push(m.text())); page.on('pageerror', e => noise.push(String(e)));
  await page.waitForSelector('.topbar');
  const tab = i => page.locator('.nav button').nth(i).click();
  const entry = page.locator(`[data-catalog-game="${ID}"]`), state = name => page.locator(`[data-catalog-game="${ID}"][data-state="${name}"]`).waitFor();
  const act = name => entry.locator(`[data-action=${name}]`).click(), refresh = () => page.locator('[data-action=refresh-catalog]').click();

  await tab(2); await page.waitForSelector('.catalog .empty'); await shot('catalog-first');
  check(asked === 0, 'The launcher used the network before anyone asked'); step('nothing fetched by itself');
  await refresh(); await state('absent');
  check((await entry.textContent()).includes('Saluda y se va.'), 'The game is not described in the language in use');
  check(await entry.locator('img').evaluate(async image => { await image.decode(); return image.naturalWidth; }), 'The cover did not load');
  let started = Date.now(); await page.fill('#catalog-search', 'demo'); await page.waitForFunction(() => document.querySelectorAll('.catalog-entry').length === 1);
  step('found among a thousand', { ms: Date.now() - started }); await shot('catalog-found');

  slow = true; await act('add'); await state('download'); await shot('catalog-adding'); await act('cancel-add'); await state('absent');
  check(!await entry.locator('.error-message').count(), 'Stopping was shown as a failure'); slow = false; step('stopped');
  const file = join(site, `${ID}-1.0.0.tar.xz`), good = readFileSync(file);
  const bad = Buffer.from(good); bad[bad.length >> 1] ^= 1; writeFileSync(file, bad); await act('add'); await entry.locator('.error-message').waitFor(); await shot('catalog-refused');
  step('refused', { said: await entry.locator('.error-message').textContent() }); writeFileSync(file, good);
  await act('add'); await state('here'); await shot('catalog-here'); step('added');

  await act('open'); await page.waitForSelector(`[data-game-profile="${ID}"]`);
  check((await page.textContent('.profile-description')).includes('Saluda y se va.'), 'The game page lost its description'); await shot('catalog-game');
  await page.locator('.profile-hero [data-action=install]').click(); await page.locator('.profile-hero [data-action=play]').waitFor(); step('prepared');
  const save = join(home, 'demo-game-test', 'my.sav'); writeFileSync(save, 'hours of play');

  publish('1.1.0'); await tab(2); await refresh(); await state('update'); await page.fill('#catalog-search', 'demo'); await shot('catalog-update');
  await act('add'); await state('here');
  check(JSON.parse(readFileSync(join(home, '.modules', ID, 'profile.json'), 'utf8')).version === '1.1.0', 'The update is not there'); step('updated');
  await tab(0); await page.locator(`.game-card[data-game="${ID}"] [data-action=play]`).waitFor();

  await tab(2); await page.fill('#catalog-search', 'demo'); await act('remove'); await state('absent');
  check(readFileSync(save, 'utf8') === 'hours of play', 'Removing a game touched its saved games');
  await tab(0); check(!await page.locator(`.game-card[data-game="${ID}"]`).count(), 'A removed game stayed in the library'); step('removed, saves kept');

  server.closeAllConnections(); await new Promise(done => server.close(done));
  await tab(2); await refresh(); await page.waitForSelector('.catalog .notice'); await shot('catalog-offline');
  check(await page.locator('.catalog-entry').count() > 1000, 'The catalog was lost without a connection'); step('offline', { said: await page.textContent('.catalog .notice p') });
  report.result = 'PASS';
} catch (error) { report.error = String(error).split('\n').slice(0, 3).join(' '); report.console = noise.slice(-8); if (page) await shot('failure').catch(() => {}); }
finally { await app.close().catch(() => {}); server.closeAllConnections(); server.close(); rmSync(work, { recursive: true, force: true }); }
console.log(JSON.stringify(report, null, 1)); process.exit(report.result === 'PASS' ? 0 : 1);
