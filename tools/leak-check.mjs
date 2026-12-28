/**
 * Refuse to publish anything that belongs to the private launcher.
 *
 *   node tools/leak-check.mjs [--json] [--strict]
 *
 * Some of this code grew up elsewhere, and nothing from elsewhere should arrive
 * with it. Naming what must not appear would itself give it away, so the list
 * lives outside this repository: point RETROPRISM_LEAK_PATTERNS at a JSON file,
 * or keep one at tools/leak-patterns.local.json, which is never committed. With
 * --strict the check refuses to run without it, which is what to use before
 * pushing. tools/leak-patterns.json is the published half, and is empty until
 * there is something safe to put in it.
 */
import { existsSync, readFileSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { extname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const self = relative(root, fileURLToPath(import.meta.url)).split(sep).join('/');
/** The pattern files spell out what must not appear, so they are not searched. */
const skip = new Set([self, 'tools/leak-patterns.json', 'tools/leak-patterns.local.json']);
const strict = process.argv.includes('--strict');

function load(path, required) {
  if (!existsSync(path)) {
    if (required) throw new Error(`No pattern file at ${path}`);
    return [];
  }
  const parsed = JSON.parse(readFileSync(path, 'utf8'));
  return parsed.groups ?? [];
}

const published = load(join(root, 'tools', 'leak-patterns.json'), true);
const privatePath = process.env.RETROPRISM_LEAK_PATTERNS ?? join(root, 'tools', 'leak-patterns.local.json');
const privately = load(privatePath, false);
skip.add(relative(root, privatePath).split(sep).join('/'));
if (strict && !privately.length) {
  console.error(`Strict check needs the private patterns. Point RETROPRISM_LEAK_PATTERNS at them, or keep them at tools/leak-patterns.local.json.`);
  process.exit(2);
}
const forbidden = [...published, ...privately];

const binary = new Set(['.png', '.jpg', '.jpeg', '.webp', '.ttf', '.woff', '.woff2', '.ico', '.gz', '.zip', '.pdf']);
// NUL separated: a file name may contain anything, including a newline.
const tracked = () => execFileSync('git', ['-C', root, 'ls-files', '-co', '--exclude-standard', '-z'], { encoding: 'utf8' }).split('\0').filter(Boolean);

const findings = [];
const files = tracked();
for (const name of files) {
  if (skip.has(name) || name.includes('node_modules/')) continue;
  const path = join(root, name);
  let info;
  // Anything listed but unreadable is reported: a check that quietly skips is no check.
  try { info = statSync(path); }
  catch (error) {
    if (error.code !== 'ENOENT') findings.push({ file: name, line: 0, pattern: '(unreadable)', why: 'this file could not be examined' });
    continue;
  }
  if (!info.isFile()) continue;
  if (binary.has(extname(name).toLowerCase())) continue;
  if (info.size > 8 * 1024 * 1024) {
    findings.push({ file: name, line: 0, pattern: '(too large)', why: 'this file is too large to examine' });
    continue;
  }
  let text;
  try { text = readFileSync(path, 'utf8'); }
  catch { findings.push({ file: name, line: 0, pattern: '(unreadable)', why: 'this file could not be examined' }); continue; }
  const lower = text.toLowerCase();
  for (const group of forbidden) {
    for (const pattern of group.patterns) {
      const at = lower.indexOf(String(pattern).toLowerCase());
      if (at < 0) continue;
      findings.push({ file: name, line: text.slice(0, at).split('\n').length, pattern, why: group.why });
    }
  }
}

const report = {
  result: findings.length ? 'FAIL' : 'PASS',
  checked: files.length,
  patterns: forbidden.reduce((total, group) => total + group.patterns.length, 0),
  privatePatterns: privately.length > 0,
  findings,
};
if (process.argv.includes('--json')) console.log(JSON.stringify(report, null, 2));
else {
  for (const finding of findings) console.error(`${finding.file}:${finding.line}: ${finding.pattern} — ${finding.why}`);
  console.log(`${report.result}: ${findings.length} finding(s) in ${report.checked} files, ${report.patterns} patterns${privately.length ? ' including the private ones' : ' (published ones only)'}`);
}
process.exit(findings.length ? 1 : 0);
