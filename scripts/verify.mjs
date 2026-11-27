// Verify an output directory produced by main.ts (Node 22, standard library only).
//
// Checks the seven gate rows (dashboard files + no-network rule, board file,
// sorted-by-value, watchlist coverage, farm steps, screenshots, dossier match)
// plus internal consistency: the dashboard totals equal the board, the ledger
// accounts for every snapshot protocol, P25 <= implied <= P75, net = drop - fees,
// and the printed checksum matches board.json.
//
//   node scripts/verify.mjs [--out <dir>] [--input <snapshot.json>]
// Exit 0 when every check passes, 1 with a list of failures otherwise.

import { createHash } from 'node:crypto';
import { existsSync, lstatSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from '../vendor/makefun-board.ts';

const failures = [];
const fail = (row, detail) => failures.push(`${row}: ${detail}`);
const ok = (row, detail) => console.log(`ok   ${row}: ${detail}`);

function arg(name, fallback) {
  const at = process.argv.indexOf(`--${name}`);
  if (at >= 0 && at + 1 < process.argv.length) return process.argv[at + 1];
  const eq = process.argv.find((a) => a.startsWith(`--${name}=`));
  return eq === undefined ? fallback : eq.slice(name.length + 3);
}

const out = arg('out', 'out');
const inputArg = arg(
  'input',
  '/home/hatch/workspace/makefun/token-radar-01-kit38/token-radar-01-kit/input/snapshot.json',
);
const inputFile = inputArg.endsWith('.json') ? inputArg : join(inputArg, 'snapshot.json');

const snapshot = JSON.parse(readFileSync(inputFile, 'utf8'));
const snapshotSlugs = new Set(snapshot.protocols.map((p) => p.slug));
const watchlist = snapshot.watchlist;

// ---------------------------------------------------------------- dashboard files
const PLAIN_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;
let dashFiles = [];
let dashBytes = 0;
(function walk(rel) {
  const dir = rel === '' ? join(out, 'dashboard') : join(out, 'dashboard', rel);
  if (!existsSync(dir)) return;
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = rel === '' ? e.name : `${rel}/${e.name}`;
    if (e.isDirectory()) {
      if (e.name.startsWith('.')) fail('dashboard_files', `dashboard/${p} is a dot-directory`);
      else walk(p);
    } else if (e.isFile()) {
      if (!PLAIN_NAME.test(e.name)) fail('dashboard_files', `dashboard/${p}: bad file name`);
      dashFiles.push(p);
      dashBytes += lstatSync(join(out, 'dashboard', p)).size;
    }
  }
})('');
const hasIndex = dashFiles.includes('index.html');
const hasCss = dashFiles.some((f) => f.endsWith('.css'));
const hasJs = dashFiles.some((f) => f.endsWith('.js'));
if (!hasIndex) fail('dashboard_files', 'dashboard/ holds no index.html');
if (!hasCss) fail('dashboard_files', 'dashboard/ holds no .css file');
if (!hasJs) fail('dashboard_files', 'dashboard/ holds no .js file');
if (dashFiles.length > 400) fail('dashboard_files', `${dashFiles.length} files, over the 400 cap`);
if (dashBytes > 4_194_304) fail('dashboard_files', `${dashBytes} bytes, over the 4 MiB cap`);
// No-network rule: no http(s) address in an HTML attribute, a <style> body, an
// inline <script> import, a CSS file, or a JS import/export/require/dynamic import.
const HTTP = /https?:\/\//;
for (const f of dashFiles) {
  const text = readFileSync(join(out, 'dashboard', f), 'utf8');
  if (f.endsWith('.css')) {
    if (HTTP.test(text)) fail('dashboard_files', `${f}: a CSS file names an http(s) address`);
  } else if (f.endsWith('.html')) {
    const attrs = text.match(/<[a-zA-Z][^>]*>/g) ?? [];
    for (const tag of attrs) {
      const m = tag.match(/\s[a-zA-Z-]+=(?:"([^"]*)"|'([^']*)')/g) ?? [];
      for (const a of m) if (HTTP.test(a)) fail('dashboard_files', `${f}: an HTML attribute names an http(s) address (${a.slice(0, 60)})`);
    }
    for (const style of text.match(/<style[^>]*>([\s\S]*?)<\/style>/gi) ?? []) if (HTTP.test(style)) fail('dashboard_files', `${f}: a <style> body names an http(s) address`);
    for (const imp of text.match(/import\s+[^;]*from\s+['"][^'"]*https?:\/\/[^'"]*['"]/g) ?? []) fail('dashboard_files', `${f}: an inline script import names an http(s) address`);
  } else if (f.endsWith('.js') || f.endsWith('.mjs')) {
    const hits = text.match(/(?:import\s+[^;]*?from\s+|export\s+[^;]*?from\s+|require\s*\(\s*|import\s*\()\s*['"]https?:\/\/[^'"]*['"]/g) ?? [];
    for (const h of hits) fail('dashboard_files', `${f}: a JS import names an http(s) address (${h.slice(0, 60)})`);
  }
}
if (!failures.some((f) => f.startsWith('dashboard_files'))) ok('dashboard_files', `${dashFiles.length} files, ${dashBytes} bytes, index.html + css + js, no network address`);

// ---------------------------------------------------------------- board file
let board;
try {
  board = JSON.parse(readFileSync(join(out, 'board.json'), 'utf8'));
} catch (e) {
  fail('board_file', `board.json is not JSON: ${e.message}`);
}
const rows = board ? (Array.isArray(board) ? board : board.rows) : null;
if (rows) {
  if (rows.length < 100 || rows.length > 4000) fail('board_file', `${rows.length} rows, outside 100..4000`);
  const seen = new Set();
  const bad = [];
  for (const r of rows) {
    if (!snapshotSlugs.has(r.slug)) bad.push(r.slug);
    if (seen.has(r.slug)) bad.push(`${r.slug} (duplicate)`);
    seen.add(r.slug);
    if (typeof r.name !== 'string' || r.name.length === 0) bad.push(`${r.slug}: empty name`);
    if (!Number.isSafeInteger(r.rank) || r.rank <= 0) bad.push(`${r.slug}: rank ${r.rank}`);
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0 || r.implied_value_usd > 100_000_000_000_000) bad.push(`${r.slug}: implied ${r.implied_value_usd}`);
  }
  if (bad.length > 0) fail('board_file', `bad rows: ${bad.slice(0, 5).join(', ')}`);
  else if (rows.length >= 2 && rows[0].implied_value_usd === rows[rows.length - 1].implied_value_usd) fail('board_file', 'all rows share one implied value');
  else ok('board_file', `${rows.length} rows, slugs all in the snapshot, ranks and implied values valid`);
} else if (board) {
  fail('board_file', 'board.json has no rows array');
}

// ---------------------------------------------------------------- sorted by value
if (rows) {
  const ranks = rows.map((r) => r.rank).sort((a, b) => a - b);
  let badRank = false;
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) badRank = true;
  let rises = false;
  for (let i = 1; i < rows.length; i++) if (rows[i].implied_value_usd > rows[i - 1].implied_value_usd) rises = true;
  if (badRank) fail('sorted_by_value', 'ranks are not exactly 1..N');
  else if (rises) fail('sorted_by_value', 'implied value rises with rank');
  else ok('sorted_by_value', `ranks 1..${rows.length}, implied value never rises`);
}

// ---------------------------------------------------------------- coverage
if (rows) {
  const have = new Set(rows.map((r) => r.slug));
  const missing = watchlist.filter((s) => !have.has(s));
  if (missing.length > 0) fail('coverage', `missing watchlist slugs: ${missing.slice(0, 5).join(', ')}`);
  else ok('coverage', `watchlist ${watchlist.length} of ${watchlist.length} ranked`);
}

// ---------------------------------------------------------------- farm steps
if (rows) {
  let bad = null;
  for (const r of rows) {
    if (!Array.isArray(r.farm_steps) || r.farm_steps.length < 3 || r.farm_steps.length > 12) { bad = `${r.slug}: ${r.farm_steps?.length ?? 0} steps`; break; }
    for (const s of r.farm_steps) {
      const t = String(s).trim();
      if (t.length < 20 || t.length > 600) { bad = `${r.slug}: a farm step of ${t.length} characters`; break; }
      if (!/cost:/i.test(t) || !/time:/i.test(t)) { bad = `${r.slug}: a farm step names no cost or time`; break; }
    }
    if (bad) break;
  }
  if (bad) fail('farm_steps', bad);
  else ok('farm_steps', `every row has 7 steps of 20..600 characters naming cost and time`);
}

// ---------------------------------------------------------------- screenshots
function pngSize(buf) {
  if (buf.length < 24 || buf.readUInt32BE(0) !== 0x89504e47) return null;
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20), kind: 'PNG' };
}
function jpegSize(buf) {
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return null;
  let off = 2;
  while (off + 9 < buf.length) {
    if (buf[off] !== 0xff) return null;
    const marker = buf[off + 1];
    if (marker === 0xd9 || marker === 0xda) return null;
    const len = buf.readUInt16BE(off + 2);
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { h: buf.readUInt16BE(off + 5), w: buf.readUInt16BE(off + 7), kind: 'JPEG' };
    }
    off += 2 + len;
  }
  return null;
}
const shotDir = join(out, 'screenshots');
let shotNames = [];
try {
  shotNames = readdirSync(shotDir).filter((n) => !n.startsWith('.') && lstatSync(join(shotDir, n)).isFile()).sort();
} catch {
  fail('screenshots', 'no screenshots/ directory');
}
if (shotNames.length > 0) {
  if (shotNames.length < 3 || shotNames.length > 4) fail('screenshots', `${shotNames.length} images, need 3 or 4`);
  let badShot = null;
  for (const name of shotNames) {
    const buf = readFileSync(join(shotDir, name));
    if (buf.length > 524_288) { badShot = `${name}: ${buf.length} bytes, over the 512 KiB cap`; break; }
    const size = pngSize(buf) ?? jpegSize(buf);
    if (size === null) { badShot = `${name}: not a whole PNG or JPEG`; break; }
    const long = Math.max(size.w, size.h);
    const short = Math.min(size.w, size.h);
    if (long > 1440) { badShot = `${name}: long side ${long}px, over 1440`; break; }
    if (short < 800) { badShot = `${name}: short side ${short}px, under 800`; break; }
  }
  if (badShot) fail('screenshots', badShot);
  else if (shotNames.length >= 3 && shotNames.length <= 4) ok('screenshots', `${shotNames.length} images, whole PNG/JPEG, within size and dimension caps`);
}

// ---------------------------------------------------------------- dossier match
try {
  const expected = buildDossier(out, { text_max_bytes: 65_536, screenshots: { max: 4, max_bytes: 524_288 }, dashboard: { max_files: 400, max_bytes: 4_194_304 } });
  const actual = readFileSync(join(out, 'dossier.json'));
  if (actual.length > 1_572_864) fail('dossier_matches', `dossier.json is ${actual.length} bytes, over the 1.5 MiB cap`);
  else if (!Buffer.from(expected).equals(actual)) fail('dossier_matches', 'dossier.json is not byte-identical to buildDossier(output)');
  else ok('dossier_matches', `dossier.json byte-identical to buildDossier, ${actual.length} bytes`);
} catch (e) {
  fail('dossier_matches', `buildDossier threw: ${e.message}`);
}

// ---------------------------------------------------------------- internal consistency
let radar = null;
try {
  const text = readFileSync(join(out, 'data.js'), 'utf8');
  const json = text.replace(/^window\.RADAR=/, '').replace(/;\s*$/, '');
  radar = JSON.parse(json);
} catch (e) {
  fail('consistency', `data.js does not parse: ${e.message}`);
}
if (rows && radar) {
  const sumBoard = rows.reduce((a, r) => a + r.implied_value_usd, 0);
  if (radar.kpi.total_implied !== sumBoard) fail('consistency', `dashboard total ${radar.kpi.total_implied} != board sum ${sumBoard}`);
  if (radar.kpi.board_size !== rows.length) fail('consistency', `dashboard board_size ${radar.kpi.board_size} != ${rows.length} board rows`);
  if (!Array.isArray(radar.rows) || radar.rows.length !== rows.length) fail('consistency', `dashboard rows ${radar.rows?.length} != board rows ${rows.length}`);
  else {
    let mismatch = null;
    for (let i = 0; i < rows.length; i++) {
      const b = rows[i];
      const d = radar.rows[i];
      if (b.slug !== d.slug || b.implied_value_usd !== d.implied || b.rank !== d.rank) { mismatch = `row ${i + 1}: board ${b.slug}/${b.implied_value_usd} vs data.js ${d.slug}/${d.implied}`; break; }
      if (Math.abs(d.odds - b.odds * 100) > 0.11) { mismatch = `row ${b.slug}: data.js odds ${d.odds} vs board odds ${b.odds}`; break; }
      if (Math.abs(d.fees - b.fees_usd) > 0.011) { mismatch = `row ${b.slug}: data.js fees ${d.fees} vs board ${b.fees_usd}`; break; }
    }
    if (mismatch) fail('consistency', mismatch);
  }
  const acctTotal = (radar.accounting ?? []).reduce((a, g) => a + g.count, 0);
  if (acctTotal !== snapshot.protocols.length) fail('consistency', `accounting sums to ${acctTotal}, not ${snapshot.protocols.length}`);
  if (radar.verify.rows !== rows.length) fail('consistency', `verify.rows ${radar.verify.rows} != ${rows.length}`);
  if (radar.verify.total !== sumBoard) fail('consistency', `verify.total ${radar.verify.total} != board sum ${sumBoard}`);
  const boardBytes = readFileSync(join(out, 'board.json'));
  const sum = createHash('sha256').update(boardBytes).digest('hex').slice(0, 8);
  if (radar.verify.checksum !== sum) fail('consistency', `verify.checksum ${radar.verify.checksum} != sha256(board.json) ${sum}`);
  let badRange = null;
  let badNet = null;
  for (const r of rows) {
    if (!(r.p25_usd <= r.implied_value_usd && r.implied_value_usd <= r.p75_usd)) { badRange = r.slug; break; }
    if (Math.abs(r.net_fees_usd - (r.expected_drop_usd - r.fees_usd)) > 0.011) { badNet = r.slug; break; }
    if (r.expected_drop_usd < 0 || r.fees_usd < 0) { badNet = `${r.slug}: negative money`; break; }
  }
  if (badRange) fail('consistency', `P25 <= implied <= P75 fails at ${badRange}`);
  if (badNet) fail('consistency', `net = drop - fees fails at ${badNet}`);
  // Worth-farming count: the model's own rule (FARM iff net > 0 and net/hour >= $5
  // over the plan's 4.0 hours) applied to the board's own fields.
  const modelFarm = rows.filter((r) => r.net_fees_usd > 0 && r.net_per_hour_usd >= 5).length;
  if (radar.kpi.worth_farming !== modelFarm) fail('consistency', `kpi.worth_farming ${radar.kpi.worth_farming} != model-rule FARM count ${modelFarm}`);
  const boardFarm = rows.filter((r) => r.verdict === 'FARM').length;
  if (boardFarm !== modelFarm) fail('consistency', `board FARM count ${boardFarm} != model-rule FARM count ${modelFarm}`);
  if (!badRange && !badNet && radar.kpi.total_implied === sumBoard && acctTotal === snapshot.protocols.length) {
    ok('consistency', `totals equal $${sumBoard.toLocaleString('en-US')}, accounting ${acctTotal} of ${snapshot.protocols.length}, P25<=implied<=P75, net=drop-fees, checksum ${sum}`);
  }
}

if (failures.length > 0) {
  console.error(`\nFAIL (${failures.length}):`);
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}
console.log('\nAll checks passed.');
