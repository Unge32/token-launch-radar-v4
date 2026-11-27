#!/usr/bin/env node
// Screenshot the dashboard with headless Chromium (stdlib only, no Playwright).
// Usage: node scripts/shot.mjs [baseDir] [shotDir]
//   baseDir: dir containing dashboard/index.html + data.js (default: repo out/)
//   shotDir: where PNGs go (default: repo screenshots/)
import { spawnSync } from 'node:child_process';
import { readFileSync, existsSync, mkdirSync, rmSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const base = resolve(process.argv[2] || join(ROOT, 'out'));
const shotDir = resolve(process.argv[3] || join(ROOT, 'screenshots'));
const CHROME = '/home/hatch/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome';
const dataPath = join(base, 'data.js');
const pagePath = join(base, 'dashboard', 'index.html');
if (!existsSync(dataPath)) { console.error('MISSING data.js: ' + dataPath); process.exit(2); }
if (!existsSync(pagePath)) { console.error('MISSING page: ' + pagePath); process.exit(2); }
// rank-1 slug for the detail shot
const raw = readFileSync(dataPath, 'utf8').replace(/^window\.RADAR\s*=\s*/, '').replace(/;\s*$/, '');
let slug = '';
try { slug = JSON.parse(raw).rows[0].slug; } catch (e) { console.error('cannot parse data.js', e.message); process.exit(2); }
mkdirSync(shotDir, { recursive: true });
const views = [
  ['1-board.png', '?view=board'],
  ['2-detail.png', '?detail=' + encodeURIComponent(slug) + '&view=board'],
  ['3-filtered.png', '?filter=farm&view=board'],
];
let fail = 0;
for (const [name, qs] of views) {
  const out = join(shotDir, name);
  try { rmSync(out, { force: true }); } catch {}
  const url = 'file://' + pagePath + qs;
  const args = ['--headless', '--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu',
    '--hide-scrollbars', '--allow-file-access-from-files',
    '--window-size=1280,1024', '--virtual-time-budget=8000',
    '--run-all-compositor-stages-before-draw', '--screenshot=' + out, url];
  const r = spawnSync(CHROME, args, { encoding: 'utf8', timeout: 120000 });
  const ok = existsSync(out) && statSync(out).size > 10000;
  console.log(name, ok ? 'OK' : 'FAIL', 'chrome_exit=' + r.status, ok ? '' : (r.stderr || r.stdout || '').slice(0, 400));
  if (!ok) fail++;
}
process.exit(fail ? 1 : 0);
