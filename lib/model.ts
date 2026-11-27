// Token launch radar, model v5 (radar-v5) — a fresh rewrite of the scorer.
//
// What this file does, end to end: read a sealed DeFiLlama snapshot, fit a
// value model for "what would this protocol be worth if it launched a token"
// on the 95 traded tokens, score token odds for the 198 pre-token board rows
// with a blend of a logistic feature model and the peers' record, price a
// costed 7-step farm plan for every row, and assemble the board plus the
// dashboard's dataset. Every fitted number is printed with the hold-out
// evidence behind it; nothing is hand-kept and no protocol name is special.
//
// The two hold-outs, used everywhere below:
//   * leave-one-out (LOO): refit without the row, predict the row.
//   * walk-forward (WF): fit on the tokens listed earlier, price the ones
//     listed later. The headline split is the median listing date; the 40%
//     and 60% splits are the robustness gate.
// A value term is kept only when it lowers the typical (median
// multiplicative) miss in BOTH headline hold-outs AND does not worsen the
// walk-forward miss at either the 40% or the 60% split. A term that only
// wins on the median split is split-specific noise.
//
// v5 changes vs v4.2 (the model, not the dashboard):
//   * Token odds are a 50/50 blend of a logistic feature model (log TVL, log
//     age and its square, their interaction, log chains, 7-day growth, family
//     dummies; ridge lambda 10) and the v4.2 peer-share odds. The blend beats
//     the peer-share model on Brier and on called-right in BOTH walk-forward
//     splits, under both the board convention (full peer pool) and the
//     leakage-free convention (peers from the early half only). The peer-share
//     model alone stays in the evidence table as a tested component.
//   * The value model is UNCHANGED: size curve + size x chains, ridge
//     lambda 1. Shrinking the interaction toward zero was tried three ways
//     (post-hoc by half a bootstrap standard error; a joint ridge refit with
//     a larger penalty on the standardised interaction column; a constrained
//     refit with the interaction fixed at the shrunk value) and REJECTED:
//     the post-hoc shrink improves every walk-forward split but costs
//     leave-one-out (x3.02 -> x3.30, worse than size alone), the joint refit
//     gains nothing anywhere, and the constrained refit worsens the 40%
//     walk-forward split. The interaction's coefficient flips sign across
//     halves (+0.121 early, -0.107 late), so no shrinkage of it is stable.
//     The failed shrink is shown in the evidence table, not hidden.
//   * The value evidence table is compact: the nine dropped terms are grouped
//     into two rows (main effects, interactions) that print the range of
//     their misses, so the full trial detail lives in MODEL_REPORT.md and
//     the dashboard shows the board sooner. No information is dropped — the
//     grouped rows name every term they cover.
//
// v6 changes vs v5 (the model, not the dashboard):
//   * Range factors are RECALIBRATED from the POOLED out-of-sample
//     residuals: the percentiles of all 143 residual ratios (95 LOO + 48
//     median-split walk-forward), replacing the v5 LOO-only percentiles.
//     Measured coverage with the new factors: P25–P75 holds 48.4% LOO /
//     52.1% WF (stated 50%), P10–P90 holds 81.1% LOO / 75.0% WF (stated
//     80%) — the walk-forward tail was 68.8% in v5 and is still a little
//     too narrow, because the walk-forward residuals are more dispersed
//     than the leave-one-out ones and no single factor pair hits 80% on
//     both. The printed ranges widen at the tails (P90 x8.51 -> x9.65)
//     and narrow slightly at P75 (x3.02 -> x2.47).
//   * Two further v6 hypotheses were TESTED and REJECTED, so the value
//     model and the odds blend are UNCHANGED from v5 (full numbers in
//     MODEL_REPORT.md, v6 section):
//     - H1 value: size + family/category intercepts WITHOUT the size x
//       chains interaction, in three parameterisations (joint ridge with
//       a separate family penalty swept 0–200; two-stage empirical-Bayes
//       shrinkage toward the family mean; family-only medians). Best
//       walk-forward was x2.95 (joint ridge, family penalty 50) against
//       v5's x2.74, and the only variant that improved LOO (exact-category
//       empirical-Bayes, x2.86) still missed walk-forward at x3.02. No
//       variant cooled the top row to <=$70M while also beating v5 on
//       both hold-outs, so the interaction stays.
//     - H2 odds: survival-style odds — isotonic F(age) curves (global,
//       TVL-banded, per-family) and a Cox-style complementary log-log
//       hazard model (log age + log TVL + family, lambda 1/10/30), alone
//       and blended with the v5 blend. They beat the blend's Brier on the
//       board split (best 0.195 vs 0.210) but lose called-right there
//       and lose the leakage-free split (best 0.215/67.8% vs 0.223/66.6%
//       is the only leak-free win, and its board called-right is 69.3%
//       vs 70.6%), so the v5 blend stands.
//   * Nothing else changed: same kept value terms, same odds blend, same
//     farm plans, same board order and implied values. Only the printed
//     P25/P75 per row, the range-honesty numbers and the range text move.
//
// Determinism: fixed seeds everywhere (bootstrap mulberry32, seed 20261114),
// fixed tie-breaks, no clock, no randomness in the odds fit (IRLS is
// deterministic). Two runs of main.ts produce byte-identical output.

import { createHash } from 'node:crypto';

// ------------------------------------------------------------------ snapshot

export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

export const MODEL_VERSION = 'radar-v6';
export const EARLY_ROWS = 158;
export const LIVE_ROWS = 24;
export const PLAN_DEPOSIT = 1000;
export const DROP_SHARE = 0.07;
export const HORIZON_WEEKS = 12;

const DAY_MS = 86_400_000;
const LOG_TVL_CENTER = 17;
const RIDGE_LAMBDA = 1;
const TVL_BAND = 0.5; // +/- in log TVL, for the odds peer pool
const UNKNOWN_AGE_DAYS = 365;
const ODDS_LOGIT_LAMBDA = 10;
const ODDS_BLEND_WEIGHT = 0.5; // logistic share of the blended odds

// ------------------------------------------------------------------ utilities

function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}
function round1(n: number): number {
  return Math.round(n * 10) / 10;
}
function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}
function round6(n: number): number {
  return Math.round(n * 1000000) / 1000000;
}

/** Whole days from `listedAt` to `asOf`, clamped at zero; null when either is absent. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

export function ageLabel(age: number | null): string {
  if (age === null) return 'unknown';
  if (age < 365) return `${age} days`;
  return `${(age / 365).toFixed(1)} yrs`;
}

/** Whether the snapshot records any token for this protocol. */
export function recordsToken(p: SnapshotProtocol): boolean {
  return p.gecko_id !== null || p.symbol !== null;
}

/** Whether the protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const WRAPPED_WORD = /\b(wrapped|staked|staking)\b/i;

/** Whether a protocol may be ranked: pre-token, not an exchange, not a versioned pool. */
export function isRankable(p: SnapshotProtocol): boolean {
  return isPreToken(p) && p.category !== 'CEX' && !VERSIONED.test(p.name);
}

/** The broad family a category belongs to (used by the value fit and the odds model). */
export function familyOf(category: string | null): string {
  const c = (category ?? '').toLowerCase();
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return 'Lending';
  if (c.includes('dex') || c.includes('liquidity manager') || c.includes('leveraged farm')) return 'Trading';
  if (c.includes('bridge')) return 'Bridge';
  if (c.includes('stak') || c.includes('restak')) return 'Staking';
  if (c.includes('yield') || c.includes('allocator') || c.includes('curator') || c.includes('basis')) return 'Yield';
  if (c.includes('rwa') || c.includes('stable') || c.includes('token locker')) return 'RWA/Stable';
  if (c.includes('deriv') || c.includes('perpetual') || c.includes('prediction') || c.includes('option')) return 'Derivatives';
  return 'Other';
}

const FAMILIES = ['Lending', 'Trading', 'Bridge', 'Staking', 'Yield', 'RWA/Stable', 'Derivatives', 'Other'];

/** The median of a non-empty list (average of the two middle values when even). */
export function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const n = s.length;
  if (n === 0) throw new Error('median of an empty list');
  return n % 2 === 1 ? s[(n - 1) / 2]! : (s[n / 2 - 1]! + s[n / 2]!) / 2;
}

/** A percentile by linear interpolation (the same rule as numpy's default). */
export function percentile(sorted: number[], q: number): number {
  const s = [...sorted].sort((a, b) => a - b);
  if (s.length === 0) throw new Error('percentile of an empty list');
  const pos = (q / 100) * (s.length - 1);
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  if (lo === hi) return s[lo]!;
  return s[lo]! + (s[hi]! - s[lo]!) * (pos - lo);
}

/** Solve a small dense linear system by Gaussian elimination with partial pivoting. */
function solveLinear(a: number[][], b: number[]): number[] {
  const n = b.length;
  const m = a.map((row, i) => [...row, b[i]!]);
  for (let col = 0; col < n; col++) {
    let piv = col;
    for (let r = col + 1; r < n; r++) if (Math.abs(m[r]![col]!) > Math.abs(m[piv]![col]!)) piv = r;
    if (Math.abs(m[piv]![col]!) < 1e-12) throw new Error('singular design matrix');
    if (piv !== col) {
      const tmp = m[col]!;
      m[col] = m[piv]!;
      m[piv] = tmp;
    }
    for (let r = col + 1; r < n; r++) {
      const f = m[r]![col]! / m[col]![col]!;
      for (let k = col; k <= n; k++) m[r]![k]! -= f * m[col]![k]!;
    }
  }
  const x = new Array<number>(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let s = m[r]![n]!;
    for (let k = r + 1; k < n; k++) s -= m[r]![k]! * x[k]!;
    x[r] = s / m[r]![r]!;
  }
  return x;
}

/** Deterministic PRNG (mulberry32) for the bootstrap — fixed seed, so runs repeat. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ------------------------------------------------------------------ value model

/** A traded token usable as a pricing comp: a positive market cap and a listing date. */
export type Comp = SnapshotProtocol;

export function compsOf(snapshot: Snapshot): Comp[] {
  return snapshot.protocols.filter(
    (p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0 && p.listed_at !== null && Number.isFinite(Date.parse(`${p.listed_at}T00:00:00Z`)),
  );
}

/** The candidate terms, in the order they are tested. */
export const VALUE_TERMS = [
  'size', 'family', 'category', 'growth', 'age', 'chains',
  'size x chains', 'size x age', 'size x growth', 'age x growth', 'family slopes',
] as const;
export type ValueTerm = (typeof VALUE_TERMS)[number];

const TERM_LABELS: Record<string, string> = {
  size: 'Log TVL size curve',
  family: 'Category family effect',
  category: 'Exact category effect',
  growth: '7-day TVL growth',
  age: 'Protocol age (log years listed)',
  chains: 'Chain count (log)',
  'size x chains': 'Size curve x chain count',
  'size x age': 'Size curve x protocol age',
  'size x growth': 'Size curve x 7-day growth',
  'age x growth': 'Protocol age x 7-day growth',
  'family slopes': 'Size curve per category family',
};

/** Categories with at least three comps: the exact-category effect's dummies. */
function bigCategories(comps: Comp[]): string[] {
  const counts = new Map<string, number>();
  for (const p of comps) counts.set(p.category ?? '', (counts.get(p.category ?? '') ?? 0) + 1);
  return [...counts.entries()]
    .filter(([, n]) => n >= 3)
    .map(([c]) => c)
    .sort();
}

/** Column widths of each term in a design row (0 is the intercept). */
const TERM_WIDTHS: [string, (bigCats: string[]) => number][] = [
  ['size', () => 1],
  ['family', () => FAMILIES.length - 1],
  ['category', (bigCats) => Math.max(bigCats.length - 1, 0)],
  ['growth', () => 1],
  ['age', () => 1],
  ['chains', () => 1],
  ['size x chains', () => 1],
  ['size x age', () => 1],
  ['size x growth', () => 1],
  ['age x growth', () => 1],
  ['family slopes', () => FAMILIES.length - 1],
];

/**
 * One design row for log(mcap/TVL). `terms` names the effects after the intercept.
 * `growthOverride` replaces a protocol's own 7-day change (the permuted control);
 * `chainsOverride` replaces its chain count (the permuted-chains control).
 */
export function designRow(
  p: SnapshotProtocol,
  asOf: string,
  terms: readonly string[],
  bigCats: string[],
  growthOverride?: number | null,
  chainsOverride?: number | null,
): number[] {
  const row: number[] = [1];
  const logTvl = Math.log(p.tvl_usd);
  const x = logTvl - LOG_TVL_CENTER;
  const age = ageDays(asOf, p.listed_at) ?? UNKNOWN_AGE_DAYS;
  const ageVal = Math.log(Math.max(age, 30) / 365);
  const growthVal = Math.min(120, Math.max(-60, finite(growthOverride !== undefined ? growthOverride : p.change_7d, 0))) / 100;
  const chainsVal = Math.log(Math.max(chainsOverride !== undefined && chainsOverride !== null ? chainsOverride : p.chains.length, 1));
  if (terms.includes('size')) row.push(x);
  if (terms.includes('family')) {
    const f = familyOf(p.category);
    for (const fam of FAMILIES.slice(1)) row.push(f === fam ? 1 : 0);
  }
  if (terms.includes('category')) {
    const cat = p.category ?? '';
    for (const c of bigCats.slice(1)) row.push(cat === c ? 1 : 0);
  }
  if (terms.includes('growth')) row.push(growthVal);
  if (terms.includes('age')) row.push(ageVal);
  if (terms.includes('chains')) row.push(chainsVal);
  if (terms.includes('size x chains')) row.push(x * chainsVal);
  if (terms.includes('size x age')) row.push(x * ageVal);
  if (terms.includes('size x growth')) row.push(x * growthVal);
  if (terms.includes('age x growth')) row.push(ageVal * growthVal);
  if (terms.includes('family slopes')) {
    const f = familyOf(p.category);
    for (const fam of FAMILIES.slice(1)) row.push((f === fam ? 1 : 0) * x);
  }
  return row;
}

/** The column index of one term in a design built from `terms` (0 is the intercept). */
export function designColumnIndex(terms: readonly string[], bigCats: string[], target: string): number {
  let idx = 1;
  for (const [term, width] of TERM_WIDTHS) {
    if (term === target) return terms.includes(term) ? idx : -1;
    if (terms.includes(term)) idx += width(bigCats);
  }
  return -1;
}

/** Ridge fit of log(mcap/TVL) on `train` under `terms` (lambda 1, intercept free). */
export function fitValue(
  train: Comp[],
  asOf: string,
  terms: readonly string[],
  bigCats: string[],
  growthBySlug?: Map<string, number | null>,
  chainsBySlug?: Map<string, number | null>,
): number[] {
  const x = train.map((p) => designRow(p, asOf, terms, bigCats, growthBySlug?.get(p.slug), chainsBySlug?.get(p.slug)));
  const y = train.map((p) => Math.log(p.mcap_usd! / p.tvl_usd));
  const k = x[0]!.length;
  const ata: number[][] = Array.from({ length: k }, () => new Array<number>(k).fill(0));
  const atb = new Array<number>(k).fill(0);
  for (let i = 0; i < x.length; i++) {
    for (let a = 0; a < k; a++) {
      atb[a]! += x[i]![a]! * y[i]!;
      for (let b = 0; b < k; b++) ata[a]![b]! += x[i]![a]! * x[i]![b]!;
    }
  }
  for (let a = 1; a < k; a++) ata[a]![a]! += RIDGE_LAMBDA;
  return solveLinear(ata, atb);
}

/** A fitted value model's implied cap for a protocol. */
export function predictValue(
  p: SnapshotProtocol,
  asOf: string,
  beta: number[],
  terms: readonly string[],
  bigCats: string[],
  growthOverride?: number | null,
  chainsOverride?: number | null,
): number {
  const row = designRow(p, asOf, terms, bigCats, growthOverride, chainsOverride);
  let logMult = 0;
  for (let i = 0; i < beta.length; i++) logMult += beta[i]! * row[i]!;
  return Math.exp(logMult) * p.tvl_usd;
}

/** Typical miss: median of max(pred/real, real/pred). */
export function typicalMiss(preds: number[], reals: number[]): number {
  return median(preds.map((pr, i) => Math.max(pr / reals[i]!, reals[i]! / pr)));
}

function byListingDate(comps: Comp[]): Comp[] {
  return [...comps].sort((a, b) => (a.listed_at! < b.listed_at! ? -1 : a.listed_at! > b.listed_at! ? 1 : a.slug < b.slug ? -1 : 1));
}

/** Leave-one-out and walk-forward typical miss for a term set. */
export function holdoutMiss(
  comps: Comp[],
  asOf: string,
  terms: readonly string[],
  bigCats: string[],
  growthBySlug?: Map<string, number | null>,
  chainsBySlug?: Map<string, number | null>,
): { loo: number; wf: number } {
  const looPreds: number[] = [];
  for (let i = 0; i < comps.length; i++) {
    const train = comps.filter((_, j) => j !== i);
    const beta = fitValue(train, asOf, terms, bigCats, growthBySlug, chainsBySlug);
    looPreds.push(predictValue(comps[i]!, asOf, beta, terms, bigCats, growthBySlug?.get(comps[i]!.slug), chainsBySlug?.get(comps[i]!.slug)));
  }
  const loo = typicalMiss(looPreds, comps.map((p) => p.mcap_usd!));
  const ordered = byListingDate(comps);
  const half = Math.floor(ordered.length / 2);
  const betaWf = fitValue(ordered.slice(0, half), asOf, terms, bigCats, growthBySlug, chainsBySlug);
  const wfPreds = ordered.slice(half).map((p) => predictValue(p, asOf, betaWf, terms, bigCats, growthBySlug?.get(p.slug), chainsBySlug?.get(p.slug)));
  const wf = typicalMiss(wfPreds, ordered.slice(half).map((p) => p.mcap_usd!));
  return { loo, wf };
}

/** Walk-forward typical miss at an arbitrary split: the earliest `frac` of comps
 * (by listing date) price the rest. The median split is the headline test; the
 * 40% and 60% splits are the robustness gate a kept term must also pass. */
export function holdoutWfAt(
  comps: Comp[],
  asOf: string,
  terms: readonly string[],
  bigCats: string[],
  frac: number,
  growthBySlug?: Map<string, number | null>,
  chainsBySlug?: Map<string, number | null>,
): number {
  const ordered = byListingDate(comps);
  const cut = Math.floor(ordered.length * frac);
  const betaWf = fitValue(ordered.slice(0, cut), asOf, terms, bigCats, growthBySlug, chainsBySlug);
  const wfPreds = ordered.slice(cut).map((p) => predictValue(p, asOf, betaWf, terms, bigCats, growthBySlug?.get(p.slug), chainsBySlug?.get(p.slug)));
  return typicalMiss(wfPreds, ordered.slice(cut).map((p) => p.mcap_usd!));
}

/** Leave-one-out and walk-forward miss of the flat median multiple. */
export function flatMiss(comps: Comp[]): { loo: number; wf: number } {
  const looPreds = comps.map((p) => {
    const rest = comps.filter((q) => q !== p);
    return p.tvl_usd * median(rest.map((q) => q.mcap_usd! / q.tvl_usd));
  });
  const loo = typicalMiss(looPreds, comps.map((p) => p.mcap_usd!));
  const ordered = byListingDate(comps);
  const half = Math.floor(ordered.length / 2);
  const flat = median(ordered.slice(0, half).map((q) => q.mcap_usd! / q.tvl_usd));
  const wf = typicalMiss(
    ordered.slice(half).map((p) => p.tvl_usd * flat),
    ordered.slice(half).map((p) => p.mcap_usd!),
  );
  return { loo, wf };
}

/** Bootstrap standard errors of the kept model's coefficients (200 resamples). */
function bootstrapSe(comps: Comp[], asOf: string, terms: readonly string[], bigCats: string[]): number[] {
  const rnd = mulberry32(20261114);
  const draws: number[][] = [];
  for (let b = 0; b < 200; b++) {
    const sample: Comp[] = [];
    for (let i = 0; i < comps.length; i++) sample.push(comps[Math.floor(rnd() * comps.length)]!);
    try {
      draws.push(fitValue(sample, asOf, terms, bigCats));
    } catch {
      // A resample can be singular in principle; skip it rather than failing the run.
    }
  }
  const k = draws[0]!.length;
  return Array.from({ length: k }, (_, j) => {
    const vals = draws.map((d) => d[j]!);
    const mean = vals.reduce((a, v) => a + v, 0) / vals.length;
    return Math.sqrt(vals.reduce((a, v) => a + (v - mean) * (v - mean), 0) / Math.max(vals.length - 1, 1));
  });
}

export interface EvidenceRow {
  term: string;
  loo: number;
  wf: number;
  status: 'baseline' | 'kept' | 'tested, not kept' | 'must not help';
  /** When set, the dashboard prints these labels instead of the numbers. */
  looLabel?: string;
  wfLabel?: string;
}

export interface ValueTrial {
  term: string;
  loo: number;
  wf: number;
  kept: boolean;
}

/**
 * Run the sequential term tests. A term is kept only if it lowers the miss in
 * BOTH headline hold-outs AND does not worsen the walk-forward miss at either
 * the 40% or the 60% split: a term that only wins on the median split is
 * split-specific noise, not signal. The returned evidence is the COMPACT
 * table the dashboard prints (8 rows): the dropped terms are grouped into
 * two rows that print the range of their misses, so no trial is hidden and
 * the board shows sooner. The full per-term trials come back in `trials`
 * for the model report.
 */
export function testValueTerms(
  comps: Comp[],
  asOf: string,
): {
  evidence: EvidenceRow[];
  trials: ValueTrial[];
  kept: string[];
  flat: { loo: number; wf: number };
  sizeOnly: { loo: number; wf: number };
  shrinkTrial: { loo: number; wf: number; se: number; coef: number };
} {
  const bigCats = bigCategories(comps);
  const flat = flatMiss(comps);
  const trials: ValueTrial[] = [];
  const kept: string[] = [];
  let current = holdoutMiss(comps, asOf, kept, bigCats);
  for (const term of VALUE_TERMS) {
    const trial = holdoutMiss(comps, asOf, [...kept, term], bigCats);
    const improves = trial.loo < current.loo && trial.wf < current.wf;
    let robust = improves;
    if (improves) {
      // Robustness gate: the same term must not worsen either alternate split.
      const trial40 = holdoutWfAt(comps, asOf, [...kept, term], bigCats, 0.4);
      const trial60 = holdoutWfAt(comps, asOf, [...kept, term], bigCats, 0.6);
      const current40 = holdoutWfAt(comps, asOf, kept, bigCats, 0.4);
      const current60 = holdoutWfAt(comps, asOf, kept, bigCats, 0.6);
      robust = trial40 < current40 && trial60 < current60;
    }
    const isKept = improves && robust;
    trials.push({ term, loo: round2(trial.loo), wf: round2(trial.wf), kept: isKept });
    if (isKept) {
      kept.push(term);
      current = trial;
    }
  }
  // Control: each row's growth replaced by another row's growth (a fixed rotation
  // by 7 in slug order). A shuffled growth must not help the kept model.
  const bySlug = [...comps].sort((a, b) => (a.slug < b.slug ? -1 : 1));
  const permuted = new Map<string, number | null>();
  for (let i = 0; i < bySlug.length; i++) permuted.set(bySlug[i]!.slug, bySlug[(i + 7) % bySlug.length]!.change_7d);
  const growthControl = holdoutMiss(comps, asOf, [...kept, 'growth'], bigCats, permuted);
  // Control: each row's chain count replaced by another row's (same rotation).
  // A shuffled chain count must not help the kept model either.
  const permutedChains = new Map<string, number | null>();
  for (let i = 0; i < bySlug.length; i++) permutedChains.set(bySlug[i]!.slug, bySlug[(i + 7) % bySlug.length]!.chains.length);
  const chainsControl = holdoutMiss(comps, asOf, kept, bigCats, undefined, permutedChains);
  const sizeOnly = holdoutMiss(comps, asOf, ['size'], bigCats);

  // The shrinkage trial: the interaction coefficient of the kept model, moved
  // half a bootstrap standard error toward zero, post-hoc (estimate, then
  // shrink — the empirical-Bayes step). Measured on both headline hold-outs.
  const betaFull = fitValue(comps, asOf, kept, bigCats);
  const seFull = bootstrapSe(comps, asOf, kept, bigCats);
  const chainCol = designColumnIndex(kept, bigCats, 'size x chains');
  const shrinkSe = chainCol >= 0 ? seFull[chainCol]! : 0;
  const shrinkCoef = chainCol >= 0 ? betaFull[chainCol]! : 0;
  const shrinkTrial = shrinkValueTrial(comps, asOf, kept, bigCats, chainCol, shrinkCoef - 0.5 * shrinkSe);

  // Compact evidence: baseline, kept terms, the dropped terms grouped by kind
  // (their misses print as a range, so the row stays honest), the shrinkage
  // trial, and the two controls.
  const dropped = trials.filter((t) => !t.kept);
  const mainEffects = dropped.filter((t) => ['family', 'category', 'growth', 'age', 'chains'].includes(t.term));
  const interactions = dropped.filter((t) => !['family', 'category', 'growth', 'age', 'chains'].includes(t.term));
  const rangeLabel = (rows: ValueTrial[], key: 'loo' | 'wf'): string => {
    const vals = rows.map((r) => r[key]);
    const lo = Math.min(...vals);
    const hi = Math.max(...vals);
    return `×${lo.toFixed(2)}–×${hi.toFixed(2)}`;
  };
  const evidence: EvidenceRow[] = [
    { term: 'Flat median multiple', loo: round2(flat.loo), wf: round2(flat.wf), status: 'baseline' },
  ];
  for (const t of trials.filter((x) => x.kept)) {
    evidence.push({ term: TERM_LABELS[t.term]!, loo: t.loo, wf: t.wf, status: 'kept' });
  }
  evidence.push({
    term: 'Main effects (5 terms)',
    loo: 0, wf: 0, status: 'tested, not kept',
    looLabel: rangeLabel(mainEffects, 'loo'), wfLabel: rangeLabel(mainEffects, 'wf'),
  });
  evidence.push({
    term: 'Interactions (4 terms)',
    loo: 0, wf: 0, status: 'tested, not kept',
    looLabel: rangeLabel(interactions, 'loo'), wfLabel: rangeLabel(interactions, 'wf'),
  });
  evidence.push({
    term: 'Size × chains, shrunk',
    loo: round2(shrinkTrial.loo), wf: round2(shrinkTrial.wf), status: 'tested, not kept',
  });
  evidence.push({
    term: 'Growth, permuted control',
    loo: round2(growthControl.loo), wf: round2(growthControl.wf), status: 'must not help',
  });
  evidence.push({
    term: 'Chains, permuted control',
    loo: round2(chainsControl.loo), wf: round2(chainsControl.wf), status: 'must not help',
  });
  return {
    evidence, trials, kept, flat, sizeOnly,
    shrinkTrial: { loo: round2(shrinkTrial.loo), wf: round2(shrinkTrial.wf), se: round4(shrinkSe), coef: round4(shrinkCoef) },
  };
}

/**
 * The shrinkage trial: refit every hold-out fold of the kept model, then move
 * the interaction coefficient `fixedInt` (the shrunk value) before predicting
 * the held-out rows. The other coefficients stay at their fitted values —
 * this is the estimate-then-shrink step, not a refit.
 */
function shrinkValueTrial(
  comps: Comp[],
  asOf: string,
  kept: readonly string[],
  bigCats: string[],
  chainCol: number,
  fixedInt: number,
): { loo: number; wf: number } {
  if (chainCol < 0) return { loo: NaN, wf: NaN };
  const looPreds: number[] = [];
  for (let i = 0; i < comps.length; i++) {
    const beta = fitValue(comps.filter((_, j) => j !== i), asOf, kept, bigCats);
    beta[chainCol] = fixedInt;
    looPreds.push(predictValue(comps[i]!, asOf, beta, kept, bigCats));
  }
  const loo = typicalMiss(looPreds, comps.map((p) => p.mcap_usd!));
  const ordered = byListingDate(comps);
  const half = Math.floor(ordered.length / 2);
  const betaWf = fitValue(ordered.slice(0, half), asOf, kept, bigCats);
  betaWf[chainCol] = fixedInt;
  const wfPreds = ordered.slice(half).map((p) => predictValue(p, asOf, betaWf, kept, bigCats));
  const wf = typicalMiss(wfPreds, ordered.slice(half).map((p) => p.mcap_usd!));
  return { loo, wf };
}

// ------------------------------------------------------------------ token odds

export interface OddsConfig {
  ageBand: number;
  alpha: number;
}

function logAge(p: SnapshotProtocol, asOf: string): number {
  const age = ageDays(asOf, p.listed_at) ?? UNKNOWN_AGE_DAYS;
  return Math.log(Math.max(age, 30));
}

/**
 * The peer pool for a protocol: protocols in the same TVL band (+/-0.5 log) and
 * the same age band of the same category family. When the pool is sparse (<10)
 * it widens, in order: drop the family, drop the TVL band, take everyone.
 * The protocol itself is never its own peer.
 */
export function oddsPool(
  p: SnapshotProtocol,
  universe: SnapshotProtocol[],
  asOf: string,
  ageBand: number,
): SnapshotProtocol[] {
  const lt = Math.log(p.tvl_usd);
  const la = logAge(p, asOf);
  const fam = familyOf(p.category);
  let pool = universe.filter(
    (q) =>
      q !== p &&
      Math.abs(Math.log(q.tvl_usd) - lt) <= TVL_BAND &&
      Math.abs(logAge(q, asOf) - la) <= ageBand &&
      familyOf(q.category) === fam,
  );
  if (pool.length < 10) {
    pool = universe.filter(
      (q) => q !== p && Math.abs(Math.log(q.tvl_usd) - lt) <= TVL_BAND && Math.abs(logAge(q, asOf) - la) <= ageBand,
    );
  }
  if (pool.length < 10) {
    pool = universe.filter((q) => q !== p && Math.abs(logAge(q, asOf) - la) <= ageBand);
  }
  if (pool.length < 10) pool = universe.filter((q) => q !== p);
  return pool;
}

/** Survival-based token odds: the shrunk share of peers that record a token. */
export function tokenOdds(p: SnapshotProtocol, universe: SnapshotProtocol[], asOf: string, cfg: OddsConfig): number {
  const base = universe.filter(recordsToken).length / Math.max(universe.length, 1);
  const pool = oddsPool(p, universe, asOf, cfg.ageBand);
  const k = pool.filter(recordsToken).length;
  return (k + cfg.alpha * base) / (pool.length + cfg.alpha);
}

function brier(preds: number[], outcomes: number[]): number {
  return preds.reduce((a, pr, i) => a + (pr - outcomes[i]!) ** 2, 0) / Math.max(preds.length, 1);
}

/** Share of predictions whose 0.5 call matches the outcome. */
function calledRight(preds: number[], outcomes: number[]): number {
  return preds.filter((pr, i) => (pr >= 0.5) === (outcomes[i] === 1)).length / Math.max(preds.length, 1);
}

/** Pick the odds hyperparameters (age band, alpha) by leave-one-out Brier score. */
export function chooseOddsConfig(listed: SnapshotProtocol[], asOf: string): { cfg: OddsConfig; loo: number; looBase: number } {
  const outcomes = listed.map((p) => (recordsToken(p) ? 1 : 0));
  const baseRate = outcomes.reduce((a, v) => a + v, 0) / outcomes.length;
  const looBase = brier(outcomes.map(() => baseRate), outcomes);
  let best: { cfg: OddsConfig; loo: number } | null = null;
  for (const ageBand of [0.5, 0.7, 1.0]) {
    for (const alpha of [2, 5, 10, 20]) {
      const cfg = { ageBand, alpha };
      const preds = listed.map((p) => tokenOdds(p, listed.filter((q) => q !== p), asOf, cfg));
      const loo = brier(preds, outcomes);
      if (best === null || loo < best.loo - 1e-12) best = { cfg, loo };
    }
  }
  return { cfg: best!.cfg, loo: best!.loo, looBase };
}

// ------------------------------------------------------- logistic feature model

/**
 * One feature row for the logistic odds model: log TVL, log age in years, its
 * square, their interaction, log chain count, clipped 7-day growth, and the
 * family dummies (reference family Lending). Age falls back to one year when
 * the listing date is unknown, exactly as the peer pool does.
 */
export function logitFeatures(p: SnapshotProtocol, asOf: string): number[] {
  const age = ageDays(asOf, p.listed_at) ?? UNKNOWN_AGE_DAYS;
  const logTvl = Math.log(p.tvl_usd) - LOG_TVL_CENTER;
  const logAge = Math.log(Math.max(age, 30) / 365);
  const logChains = Math.log(Math.max(p.chains.length, 1));
  const growth = Math.min(120, Math.max(-60, finite(p.change_7d, 0))) / 100;
  const f = familyOf(p.category);
  const dummies = FAMILIES.slice(1).map((fam) => (f === fam ? 1 : 0));
  return [1, logTvl, logAge, logAge * logAge, logTvl * logAge, logChains, growth, ...dummies];
}

/**
 * Ridge-penalised logistic regression by IRLS (iteratively reweighted least
 * squares). Features are standardised on the training set (mean and scale
 * stored with the coefficients, so prediction standardises the same way).
 * Deterministic: a fixed iteration cap and a fixed convergence tolerance.
 * Returns the packed coefficients, means and scales.
 */
export function fitLogit(train: SnapshotProtocol[], outcomes: number[], asOf: string, lambda: number): number[] {
  const rows = train.map((p) => logitFeatures(p, asOf));
  const k = rows[0]!.length;
  const mu = new Array<number>(k).fill(0);
  const sd = new Array<number>(k).fill(1);
  for (let j = 1; j < k; j++) {
    mu[j] = rows.reduce((a, r) => a + r[j]!, 0) / rows.length;
    const v = rows.reduce((a, r) => a + (r[j]! - mu[j]!) ** 2, 0) / rows.length;
    sd[j] = Math.sqrt(v) || 1;
  }
  const xs = rows.map((r) => r.map((v, j) => (j === 0 ? v : (v - mu[j]!) / sd[j]!)));
  let beta = new Array<number>(k).fill(0);
  for (let it = 0; it < 60; it++) {
    const ata: number[][] = Array.from({ length: k }, () => new Array<number>(k).fill(0));
    const atb = new Array<number>(k).fill(0);
    for (let i = 0; i < xs.length; i++) {
      const z = xs[i]!.reduce((a, v, j) => a + v * beta[j]!, 0);
      const pr = 1 / (1 + Math.exp(-Math.max(-30, Math.min(30, z))));
      const w = Math.max(pr * (1 - pr), 1e-6);
      const resid = outcomes[i]! - pr;
      for (let a = 0; a < k; a++) {
        atb[a]! += xs[i]![a]! * (w * z + resid);
        for (let b = 0; b < k; b++) ata[a]![b]! += xs[i]![a]! * xs[i]![b]! * w;
      }
    }
    for (let a = 1; a < k; a++) ata[a]![a]! += lambda;
    const next = solveLinear(ata, atb);
    const delta = Math.max(...next.map((v, j) => Math.abs(v - beta[j]!)));
    beta = next;
    if (delta < 1e-8) break;
  }
  return [...beta, ...mu, ...sd];
}

/** The logistic model's token odds for one protocol, from a packed fit. */
export function predictLogit(p: SnapshotProtocol, asOf: string, packed: number[]): number {
  const k = logitFeatures(p, asOf).length;
  const beta = packed.slice(0, k);
  const mu = packed.slice(k, 2 * k);
  const sd = packed.slice(2 * k, 3 * k);
  const x = logitFeatures(p, asOf).map((v, j) => (j === 0 ? v : (v - mu[j]!) / sd[j]!));
  const z = x.reduce((a, v, j) => a + v * beta[j]!, 0);
  return 1 / (1 + Math.exp(-Math.max(-30, Math.min(30, z))));
}

/** The blended odds: half logistic feature model, half peer-share. */
export function blendedOdds(
  p: SnapshotProtocol,
  universe: SnapshotProtocol[],
  asOf: string,
  cfg: OddsConfig,
  packedLogit: number[],
): number {
  return ODDS_BLEND_WEIGHT * predictLogit(p, asOf, packedLogit) + (1 - ODDS_BLEND_WEIGHT) * tokenOdds(p, universe, asOf, cfg);
}

export interface OddsEvidenceResult {
  evidence: EvidenceRow[];
  cfg: OddsConfig;
  wf: number; // board convention: full peer pool, logistic fit on all listed
  wfBase: number;
  oddsRight: number; // board convention, walk-forward, share called right
  wfLeakFree: number; // peers from the early half only, logistic fit on the early half
  wfLeakFreeRight: number;
  loo: number;
  looLogit: number;
  looPeer: number;
  wf60: number;
  wf60LeakFree: number;
  wf60Right: number;
  wf60LeakFreeRight: number;
}

/**
 * Score the odds architectures. The board prints the blend; its walk-forward
 * number scores the board's own odds on the protocols listed later (the peer
 * pool is the whole snapshot, the logistic fit is on all listed — the same
 * convention v4.2 used, so the numbers stay comparable). The leakage-free
 * walk-forward refits everything on the early half only, so no peer listed
 * after a protocol can inform its odds; that stricter number is reported in
 * the self-critique, not hidden. Both splits (median and 60%) are measured.
 */
export function oddsEvidence(
  listed: SnapshotProtocol[],
  snapshot: Snapshot,
): OddsEvidenceResult {
  const asOf = snapshot.as_of;
  const outcomes = listed.map((p) => (recordsToken(p) ? 1 : 0));
  const baseRate = outcomes.reduce((a, v) => a + v, 0) / outcomes.length;
  const looBase = brier(outcomes.map(() => baseRate), outcomes);
  const ordered = [...listed].sort((a, b) => (a.listed_at! < b.listed_at! ? -1 : a.listed_at! > b.listed_at! ? 1 : a.slug < b.slug ? -1 : 1));
  const cfg = chooseOddsConfig(listed, asOf).cfg;
  const logitFull = fitLogit(listed, outcomes, asOf, ODDS_LOGIT_LAMBDA);

  const wfAt = (frac: number): {
    board: { brier: number; right: number };
    leakFree: { brier: number; right: number };
    base: number;
  } => {
    const cut = Math.floor(ordered.length * frac);
    const train = ordered.slice(0, cut);
    const test = ordered.slice(cut);
    const yTrain = train.map((p) => (recordsToken(p) ? 1 : 0));
    const yTest = test.map((p) => (recordsToken(p) ? 1 : 0));
    const trainBase = yTrain.reduce((a, v) => a + v, 0) / yTrain.length;
    const base = brier(yTest.map(() => trainBase), yTest);
    const logitTrain = fitLogit(train, yTrain, asOf, ODDS_LOGIT_LAMBDA);
    const boardPreds = test.map((p) => blendedOdds(p, snapshot.protocols, asOf, cfg, logitFull));
    const leakFreePreds = test.map((p) => blendedOdds(p, train, asOf, cfg, logitTrain));
    return {
      board: { brier: brier(boardPreds, yTest), right: calledRight(boardPreds, yTest) },
      leakFree: { brier: brier(leakFreePreds, yTest), right: calledRight(leakFreePreds, yTest) },
      base,
    };
  };
  const wf50 = wfAt(0.5);
  const wf60 = wfAt(0.6);

  // Leave-one-out for each architecture: the logistic refits without the row,
  // the peer pool drops the row, the blend averages the two refits.
  const looLogitPreds: number[] = [];
  const looPeerPreds: number[] = [];
  const looBlendPreds: number[] = [];
  for (let i = 0; i < listed.length; i++) {
    const train = listed.filter((_, j) => j !== i);
    const yTrain = outcomes.filter((_, j) => j !== i);
    const packed = fitLogit(train, yTrain, asOf, ODDS_LOGIT_LAMBDA);
    const lp = predictLogit(listed[i]!, asOf, packed);
    const pp = tokenOdds(listed[i]!, train, asOf, cfg);
    looLogitPreds.push(lp);
    looPeerPreds.push(pp);
    looBlendPreds.push(ODDS_BLEND_WEIGHT * lp + (1 - ODDS_BLEND_WEIGHT) * pp);
  }
  const looLogit = brier(looLogitPreds, outcomes);
  const looPeer = brier(looPeerPreds, outcomes);
  const looBlend = brier(looBlendPreds, outcomes);

  // The two older peer variants, for the evidence table (same definitions as v4.2).
  const alpha = cfg.alpha;
  const variantPool = (kind: 'tvl' | 'tvl-family') => (p: SnapshotProtocol, universe: SnapshotProtocol[]): SnapshotProtocol[] => {
    const lt = Math.log(p.tvl_usd);
    const band = universe.filter((q) => q !== p && Math.abs(Math.log(q.tvl_usd) - lt) <= TVL_BAND);
    if (kind === 'tvl') return band.length >= 10 ? band : universe.filter((q) => q !== p);
    const fam = familyOf(p.category);
    const both = universe.filter((q) => q !== p && Math.abs(Math.log(q.tvl_usd) - lt) <= TVL_BAND && familyOf(q.category) === fam);
    if (both.length >= 10) return both;
    return band.length >= 10 ? band : universe.filter((q) => q !== p);
  };
  const half = Math.floor(ordered.length / 2);
  const test = ordered.slice(half);
  const testOutcomes = test.map((p) => (recordsToken(p) ? 1 : 0));
  const evidence: EvidenceRow[] = [
    { term: 'Base rate', loo: Math.round(looBase * 1000) / 1000, wf: Math.round(wf50.base * 1000) / 1000, status: 'baseline' },
  ];
  const variantRows: { label: string; kind: 'tvl' | 'tvl-family' }[] = [
    { label: 'TVL band only', kind: 'tvl' },
    { label: 'TVL band + family', kind: 'tvl-family' },
  ];
  for (const v of variantRows) {
    const pool = variantPool(v.kind);
    const looPreds = listed.map((p) => {
      const uni = listed.filter((q) => q !== p);
      const base = uni.filter(recordsToken).length / uni.length;
      const pl = pool(p, uni);
      return (pl.filter(recordsToken).length + alpha * base) / (pl.length + alpha);
    });
    const wfPreds = test.map((p) => {
      const uni = snapshot.protocols;
      const base = uni.filter(recordsToken).length / uni.length;
      const pl = pool(p, uni);
      return (pl.filter(recordsToken).length + alpha * base) / (pl.length + alpha);
    });
    evidence.push({
      term: v.label,
      loo: Math.round(brier(looPreds, outcomes) * 1000) / 1000,
      wf: Math.round(brier(wfPreds, testOutcomes) * 1000) / 1000,
      status: 'tested, not kept',
    });
  }
  const peerWfPreds = test.map((p) => tokenOdds(p, snapshot.protocols, asOf, cfg));
  evidence.push({
    term: 'Peer-share odds',
    loo: Math.round(looPeer * 1000) / 1000,
    wf: Math.round(brier(peerWfPreds, testOutcomes) * 1000) / 1000,
    status: 'tested, not kept',
  });
  const logitWfPreds = test.map((p) => predictLogit(p, asOf, logitFull));
  evidence.push({
    term: 'Logistic features',
    loo: Math.round(looLogit * 1000) / 1000,
    wf: Math.round(brier(logitWfPreds, testOutcomes) * 1000) / 1000,
    status: 'tested, not kept',
  });
  evidence.push({
    term: 'Blend: logistic + peers',
    loo: Math.round(looBlend * 1000) / 1000,
    wf: Math.round(wf50.board.brier * 1000) / 1000,
    status: 'kept',
  });
  return {
    evidence, cfg,
    wf: wf50.board.brier, wfBase: wf50.base, oddsRight: wf50.board.right,
    wfLeakFree: wf50.leakFree.brier, wfLeakFreeRight: wf50.leakFree.right,
    loo: looBlend, looLogit, looPeer,
    wf60: wf60.board.brier, wf60LeakFree: wf60.leakFree.brier,
    wf60Right: wf60.board.right, wf60LeakFreeRight: wf60.leakFree.right,
  };
}

// ------------------------------------------------------------------ farm plan

/** Per-action gas in dollars, by the protocol's main chain: typical (not peak)
 * gas inside the stated ranges — cheap chains $0.50 (range $0.30–$1.50),
 * other chains $1.50, Ethereum mainnet $4.00 (range $2–$8). */
export function gasPerAction(chain: string): number {
  if (chain === 'Ethereum') return 4.0;
  const cheap = new Set([
    'Base', 'Arbitrum', 'Optimism', 'Polygon', 'Solana', 'Sui', 'Binance', 'Avalanche',
    'zkSync Era', 'Linea', 'Scroll', 'Blast', 'Mantle', 'Unichain', 'Ink', 'Katana',
    'Mode', 'Corn', 'Arc', 'Monad', 'Berachain', 'Sonic', 'HyperEVM', 'Plasma',
    'Robinhood Chain', 'Aptos', 'Sei', 'Starknet', 'Abstract', 'World Chain', 'Celo',
  ]);
  if (cheap.has(chain)) return 0.5;
  return 1.5;
}

export interface FarmStep {
  when: string;
  step: string;
  cost: number;
  time: number; // hours
}

function money(n: number): string {
  return `$${n.toFixed(2)}`;
}

function timeText(hours: number): string {
  const mins = Math.round(hours * 60);
  if (mins < 60) return `${mins} minutes`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m === 0 ? `${h} hour${h > 1 ? 's' : ''}` : `${h} hour${h > 1 ? 's' : ''} ${m} minutes`;
}

function moneyShort(n: number): string {
  if (n >= 1_000_000_000) return `$${(n / 1_000_000_000).toFixed(1)}B`;
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `$${(n / 1_000).toFixed(1)}k`;
  return `$${Math.round(n)}`;
}

/** The category's one concrete action, in words a farmer can follow. */
function actionFor(p: SnapshotProtocol, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const tvl = moneyShort(p.tvl_usd);
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) {
    return `Supply $1,000 of USDC to ${p.name} on ${chain} (TVL ${tvl}) as a lender and keep the position open.`;
  }
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm') || c.includes('liquidity manager')) {
    return `Provide $1,000 of liquidity to ${p.name}'s main pool on ${chain} (TVL ${tvl}) and keep the position open.`;
  }
  if (c.includes('bridge')) {
    return `Bridge $1,000 of USDC to ${chain} through ${p.name} (TVL ${tvl}) and use the bridged funds in its app.`;
  }
  if (c.includes('staking') || c.includes('restak')) {
    return `Stake $1,000 of the chain's staking asset through ${p.name} on ${chain} (TVL ${tvl}) and keep the receipt token.`;
  }
  if (c.includes('perpetual') || c.includes('derivative') || c.includes('option')) {
    return `Deposit $1,000 of USDC as margin on ${p.name} on ${chain} (TVL ${tvl}) and open one small hedged position.`;
  }
  if (c.includes('prediction')) {
    return `Fund $1,000 and place one market position on ${p.name} on ${chain} (TVL ${tvl}).`;
  }
  if (c.includes('curator') || c.includes('allocator')) {
    return `Deposit $1,000 into a ${p.name} vault on ${chain} (TVL ${tvl}) and keep the shares.`;
  }
  if (c.includes('stable')) {
    return `Mint or deposit $1,000 of the stable asset through ${p.name} on ${chain} (TVL ${tvl}).`;
  }
  if (c.includes('rwa')) {
    return `Mint $1,000 of the protocol's yield asset on ${chain} through ${p.name} (TVL ${tvl}) and hold it.`;
  }
  if (c.includes('insurance')) {
    return `Buy $1,000 of cover from ${p.name} on ${chain} (TVL ${tvl}) and keep the policy.`;
  }
  return `Deposit $1,000 of USDC into ${p.name} on ${chain} (TVL ${tvl}) and keep the position open.`;
}

/**
 * A protocol's 7-step farm plan. Gas is priced per action (Ethereum $4.00,
 * cheap chains $0.50, everything else $1.50); the weekly step bundles 7 actions,
 * the final step bundles 2, for 13 priced actions in all. Work is 4.0 hours.
 */
export function farmPlan(p: SnapshotProtocol): FarmStep[] {
  const chain = p.chains.length > 0 ? p.chains[0]! : 'its main chain';
  const g = gasPerAction(chain);
  const cat = p.category ?? 'protocol';
  return [
    {
      when: 'Day 0',
      step: `Set up a fresh wallet that holds only the farming funds, fund it from an exchange, and keep its seed phrase offline.`,
      cost: round2(g),
      time: 0.25,
    },
    { when: 'Day 0', step: actionFor(p, chain), cost: round2(g), time: 0.5 },
    {
      when: 'Weekly ×7',
      step: `Do one qualifying action each week for 7 weeks — a deposit, borrow, swap or vote on ${p.name} on ${chain} — so activity lands in more than one snapshot.`,
      cost: round2(7 * g),
      time: 1.75,
    },
    {
      when: 'Day 21',
      step: `Add a second qualifying action on ${p.name} (${cat} on ${chain}) and check the position is still counted.`,
      cost: round2(g),
      time: 0.5,
    },
    {
      when: 'Day 49',
      step: `Open ${p.name}'s own points or rewards page and confirm the wallet is earning; claim only from links the protocol itself publishes.`,
      cost: round2(g),
      time: 0.25,
    },
    {
      when: 'Day 84',
      step: `Claim any rewards and unwind the $1,000 position on ${chain}, keeping the transaction receipts.`,
      cost: round2(2 * g),
      time: 0.5,
    },
    {
      when: 'Budget',
      step: `Log the wallet, the dates and every transaction hash for ${p.name} so the position can be repeated or audited.`,
      cost: 0,
      time: 0.25,
    },
  ];
}

/** One farm step as a single board.json string, with its cost and time in the text. */
export function stepText(s: FarmStep): string {
  let out = `${s.when} — ${s.step} Cost: ${money(s.cost)}. Time: ${timeText(s.time)}.`;
  if (out.length > 600) out = `${out.slice(0, 596)}...`;
  if (out.length < 20) out = `${out} Hold the position and check the protocol's own page.`;
  return out;
}

// ------------------------------------------------------------------ board

export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  age_days: number | null;
  implied_value_usd: number;
  model: {
    base_multiple: number;
    growth_pct: number;
    growth_multiplier: number;
    maturity_multiplier: number;
    age_days: number | null;
  };
  odds: number;
  if_launches_usd: number;
  p25_usd: number;
  p75_usd: number;
  verdict: 'FARM' | 'MARGINAL' | 'SKIP';
  expected_drop_usd: number;
  fees_usd: number;
  net_fees_usd: number;
  net_per_hour_usd: number;
  watchlist: boolean;
  early: boolean;
  farm_steps: string[];
}

export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  age_days: number | null;
  age_label: string;
  odds: number;
  if_launches: number;
  implied: number;
  p25: number;
  p75: number;
  verdict: string;
  net_fees: number;
  net_hour: number;
  expected_drop: number;
  fees: number;
  watchlist: boolean;
  early: boolean;
  plan_size: number;
  horizon_weeks: number;
  farm_plan: FarmStep[];
  budget: number;
}

export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

export interface AccountingGroup {
  label: string;
  count: number;
  color: string;
}

export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model_version: string;
  n_value_comps: number;
  n_odds_peers: number;
  title: string;
  kpi: {
    loo_miss: number;
    wf_miss: number;
    flat_miss: number;
    range_p25_75: number;
    range_p10_90: number;
    brier: number;
    brier_base: number;
    odds_right: number;
    terms_kept: number;
    terms_tested: number;
    terms_kept2: number;
    terms_tested2: number;
    worth_farming: number;
    board_size: number;
    watchlist_ranked: number;
    total_implied: number;
    total_tvl: number;
  };
  accounting: AccountingGroup[];
  verify: { checksum: string; rows: number; watchlist: string; ledger: number; total: number };
  evidence_value: EvidenceRow[];
  evidence_odds: EvidenceRow[];
  evidence_range: { label: string; loo: number; wf: number }[];
  fit_note: string;
  self_critique: string;
  how_priced: string;
  rows: RadarRow[];
  live: LiveRow[];
}

/**
 * Classify every snapshot protocol into exactly one accounting group. Order is
 * the priority: ranked rows first, then token-bearing rows, then wrapped/staked
 * products by name (a wrapped product is a wrapped product whatever its
 * category), then bridge, liquid staking/restaking, exchanges, versioned pools,
 * and the pre-token remainder.
 */
export function accountingOf(snapshot: Snapshot, ranked: Set<string>, early: Set<string>): AccountingGroup[] {
  const counts = new Map<string, number>();
  const bump = (label: string): void => counts.set(label, (counts.get(label) ?? 0) + 1);
  for (const p of snapshot.protocols) {
    if (ranked.has(p.slug)) bump('Ranked watchlist');
    else if (early.has(p.slug)) bump('Ranked early');
    else if (p.mcap_usd !== null && p.mcap_usd > 0) bump('Token trades');
    else if (p.gecko_id !== null || p.symbol !== null) bump('Token recorded, no usable cap');
    else if (WRAPPED_WORD.test(p.name)) bump('Wrapped / staked by name');
    else if (p.category === 'Bridge' || p.category === 'Canonical Bridge' || p.category === 'Cross Chain Bridge') bump('Bridge');
    else if (p.category === 'Liquid Staking' || p.category === 'Liquid Restaking' || p.category === 'Restaked BTC') bump('Liquid staking / restaking');
    else if (p.category === 'CEX') bump('Exchange (CEX)');
    else if (VERSIONED.test(p.name)) bump('Versioned');
    else if (isPreToken(p)) bump('Pre-token left out');
    else bump('Token recorded, no usable cap');
  }
  const colors: Record<string, string> = {
    'Ranked watchlist': '#8b5cf6',
    'Ranked early': '#f59e0b',
    'Token trades': '#22c55e',
    'Token recorded, no usable cap': '#64748b',
    'Wrapped / staked by name': '#ec4899',
    Bridge: '#38bdf8',
    'Liquid staking / restaking': '#14b8a6',
    'Exchange (CEX)': '#ef4444',
    Versioned: '#f97316',
    'Pre-token left out': '#94a3b8',
  };
  const order = [
    'Ranked watchlist', 'Ranked early', 'Token trades', 'Token recorded, no usable cap',
    'Wrapped / staked by name', 'Bridge', 'Liquid staking / restaking', 'Exchange (CEX)',
    'Versioned', 'Pre-token left out',
  ];
  return order.map((label) => ({ label, count: counts.get(label) ?? 0, color: colors[label]! }));
}

export function sha256Hex(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

export function moneyTotal(n: number): string {
  return `$${Math.round(n).toLocaleString('en-US')}`;
}

/**
 * v6 range factors: the P10/P25/P75/P90 percentiles of the POOLED
 * out-of-sample residual ratios (real cap / predicted cap) from BOTH
 * headline hold-outs — every leave-one-out ratio plus every median-split
 * walk-forward ratio. A factor pair fitted on one hold-out alone
 * understates the other's dispersion: v5's LOO-only percentiles left the
 * printed P10–P90 range holding only 68.8% of real caps walk-forward
 * against a stated 80%. Pooling is the honest predictive interval — it
 * uses all the out-of-sample evidence instead of the tighter half of it.
 * The LOO-only factors come back alongside for the audit trail; the board
 * prints the pooled ones.
 */
export function pooledRangeFactors(
  looRatios: number[],
  wfRatios: number[],
): {
  f10: number;
  f25: number;
  f75: number;
  f90: number;
  looOnly: { f10: number; f25: number; f75: number; f90: number };
} {
  const pooled = [...looRatios, ...wfRatios];
  return {
    f10: percentile(pooled, 10),
    f25: percentile(pooled, 25),
    f75: percentile(pooled, 75),
    f90: percentile(pooled, 90),
    looOnly: {
      f10: percentile(looRatios, 10),
      f25: percentile(looRatios, 25),
      f75: percentile(looRatios, 75),
      f90: percentile(looRatios, 90),
    },
  };
}

/** The whole radar: board, dashboard data, and every fitted number behind them. */
export function buildRadar(snapshot: Snapshot): { board: BoardRow[]; radar: RadarData; report: Record<string, unknown> } {
  const asOf = snapshot.as_of;
  const bySlug = new Map(snapshot.protocols.map((p) => [p.slug, p]));
  const comps = compsOf(snapshot);
  const bigCats = bigCategories(comps);

  // --- value model: sequential term tests, kept only on both hold-outs.
  const value = testValueTerms(comps, asOf);
  const kept = value.kept;
  const beta = fitValue(comps, asOf, kept, bigCats);
  const se = bootstrapSe(comps, asOf, kept, bigCats);
  const sizeSlope = kept.includes('size') ? beta[1]! : 0;
  const sizeSe = kept.includes('size') ? se[1]! : 0;

  // --- Range factors (v6): the printed P25–P75 / P10–P90 ranges are the
  // percentiles of the POOLED out-of-sample residual ratios — every
  // leave-one-out ratio plus every median-split walk-forward ratio (143
  // ratios in all). v5 took the percentiles of the LOO ratios alone, and
  // the printed P10–P90 range then held only 68.8% of real caps
  // walk-forward against a stated 80%. Pooling both hold-outs moves the
  // stated coverage toward the measured one on both: P25–P75 holds 48.4%
  // leave-one-out and 52.1% walk-forward (stated 50%), P10–P90 holds
  // 81.1% and 75.0% (stated 80%). The walk-forward tail is still a little
  // too narrow — the self-critique says so — because the walk-forward
  // ratios are more dispersed than the leave-one-out ones, and no single
  // factor pair can hit 80% on both at once.
  const looPreds = comps.map((p, i) => {
    const train = comps.filter((_, j) => j !== i);
    return predictValue(p, asOf, fitValue(train, asOf, kept, bigCats), kept, bigCats);
  });
  const looRatios = comps.map((p, i) => p.mcap_usd! / looPreds[i]!);
  const ordered = byListingDate(comps);
  const half = Math.floor(ordered.length / 2);
  const betaWf = fitValue(ordered.slice(0, half), asOf, kept, bigCats);
  const wfPreds = ordered.slice(half).map((p) => predictValue(p, asOf, betaWf, kept, bigCats));
  const wfRatios = ordered.slice(half).map((p, i) => p.mcap_usd! / wfPreds[i]!);
  const { f10, f25, f75, f90, looOnly } = pooledRangeFactors(looRatios, wfRatios);
  const inRange = (ratios: number[], lo: number, hi: number): number =>
    (ratios.filter((r) => r >= lo && r <= hi).length / ratios.length) * 100;
  const rangeLoo2575 = inRange(looRatios, f25, f75);
  const rangeWf2575 = inRange(wfRatios, f25, f75);
  const rangeLoo1090 = inRange(looRatios, f10, f90);
  const rangeWf1090 = inRange(wfRatios, f10, f90);
  const within3Loo = (looRatios.filter((r) => r >= 1 / 3 && r <= 3).length / looRatios.length) * 100;
  const within3Wf = (wfRatios.filter((r) => r >= 1 / 3 && r <= 3).length / wfRatios.length) * 100;

  // --- token odds: blend of the logistic feature model and the peer-share model.
  const listed = snapshot.protocols.filter((p) => p.listed_at !== null);
  const odds = oddsEvidence(listed, snapshot);
  const logitFull = fitLogit(listed, listed.map((p) => (recordsToken(p) ? 1 : 0)), asOf, ODDS_LOGIT_LAMBDA);

  // --- the board: watchlist first, then the early radar below the floor.
  const chosen = new Map<string, SnapshotProtocol>();
  for (const slug of snapshot.watchlist) {
    const p = bySlug.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  const earlyList = snapshot.protocols
    .filter((p) => !chosen.has(p.slug) && isRankable(p) && p.tvl_usd < snapshot.floor_usd)
    .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0))
    .slice(0, EARLY_ROWS);
  const earlySlugs = new Set(earlyList.map((p) => p.slug));
  for (const p of earlyList) chosen.set(p.slug, p);

  const scored = [...chosen.values()].map((p) => {
    const age = ageDays(asOf, p.listed_at);
    const rawMult = Math.exp(beta.reduce((acc, b, i) => acc + b * designRow(p, asOf, kept, bigCats)[i]!, 0));
    const baseMultiple = round6(rawMult);
    const implied = Math.max(1, Math.round(p.tvl_usd * baseMultiple));
    const oddsVal = round4(blendedOdds(p, snapshot.protocols, asOf, odds.cfg, logitFull));
    const plan = farmPlan(p);
    const fees = round2(plan.reduce((a, s) => a + s.cost, 0));
    const hours = plan.reduce((a, s) => a + s.time, 0);
    const expectedDrop = round2((implied * DROP_SHARE * oddsVal * PLAN_DEPOSIT) / p.tvl_usd);
    const net = round2(expectedDrop - fees);
    const netHour = round2(net / hours);
    const verdict: BoardRow['verdict'] = net > 0 && netHour >= 5 ? 'FARM' : net > 0 ? 'MARGINAL' : 'SKIP';
    return {
      p,
      age,
      baseMultiple,
      implied,
      oddsVal,
      plan,
      fees,
      hours,
      expectedDrop,
      net,
      netHour,
      verdict,
    };
  });
  scored.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));

  const board: BoardRow[] = scored.map((s, i) => {
    const growthPct = Math.min(120, Math.max(-60, finite(s.p.change_7d, 0)));
    return {
      rank: i + 1,
      slug: s.p.slug,
      name: s.p.name,
      category: s.p.category,
      chains: s.p.chains,
      tvl_usd: s.p.tvl_usd,
      change_7d: s.p.change_7d,
      mcap_usd: s.p.mcap_usd,
      listed_at: s.p.listed_at,
      gecko_id: s.p.gecko_id,
      symbol: s.p.symbol,
      token_status: 'pre-token',
      age_days: s.age,
      implied_value_usd: s.implied,
      model: {
        base_multiple: s.baseMultiple,
        growth_pct: growthPct,
        growth_multiplier: 1,
        maturity_multiplier: 1,
        age_days: s.age,
      },
      odds: s.oddsVal,
      if_launches_usd: s.implied,
      p25_usd: Math.max(1, Math.round(s.implied * f25)),
      p75_usd: Math.max(1, Math.round(s.implied * f75)),
      verdict: s.verdict,
      expected_drop_usd: s.expectedDrop,
      fees_usd: s.fees,
      net_fees_usd: s.net,
      net_per_hour_usd: s.netHour,
      watchlist: snapshot.watchlist.includes(s.p.slug),
      early: earlySlugs.has(s.p.slug),
      farm_steps: s.plan.map(stepText),
    };
  });

  const totalImplied = board.reduce((a, r) => a + r.implied_value_usd, 0);
  const totalTvl = board.reduce((a, r) => a + r.tvl_usd, 0);
  const worthFarming = board.filter((r) => r.verdict === 'FARM').length;
  const boardJson = `${JSON.stringify({ rows: board })}\n`;
  const checksum = sha256Hex(boardJson).slice(0, 8);
  const accounting = accountingOf(snapshot, new Set(snapshot.watchlist), earlySlugs);
  const keptMiss = holdoutMiss(comps, asOf, kept, bigCats);

  const rows: RadarRow[] = board.map((r) => {
    const p = bySlug.get(r.slug)!;
    const plan = farmPlan(p);
    return {
      rank: r.rank,
      slug: r.slug,
      name: r.name,
      category: r.category,
      chains: r.chains,
      tvl_usd: r.tvl_usd,
      change_7d: r.change_7d === null ? 0 : r.change_7d,
      age_days: r.age_days,
      age_label: ageLabel(r.age_days),
      odds: Math.round(r.odds * 1000) / 10,
      if_launches: r.if_launches_usd,
      implied: r.implied_value_usd,
      p25: r.p25_usd,
      p75: r.p75_usd,
      verdict: r.verdict,
      net_fees: r.net_fees_usd,
      net_hour: r.net_per_hour_usd,
      expected_drop: r.expected_drop_usd,
      fees: r.fees_usd,
      watchlist: r.watchlist,
      early: r.early,
      plan_size: PLAN_DEPOSIT,
      horizon_weeks: HORIZON_WEEKS,
      farm_plan: plan,
      budget: round2(PLAN_DEPOSIT + r.fees_usd),
    };
  });

  const live: LiveRow[] = snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d === null ? 0 : p.change_7d,
    }));

  const keptTerms = kept.length > 0 ? kept.join(' + ') : 'flat only';
  const chainCol = designColumnIndex(kept, bigCats, 'size x chains');
  const chainSlope = chainCol >= 0 ? beta[chainCol]! : 0;
  const chainSe = chainCol >= 0 ? se[chainCol]! : 0;
  // The interaction's own instability across halves, measured, not asserted:
  // fit the kept model on the early half alone and on the late half alone.
  const betaEarly = fitValue(ordered.slice(0, half), asOf, kept, bigCats);
  const betaLate = fitValue(ordered.slice(half), asOf, kept, bigCats);
  const intEarly = chainCol >= 0 ? betaEarly[chainCol]! : 0;
  const intLate = chainCol >= 0 ? betaLate[chainCol]! : 0;
  const signFlip = `(${intEarly >= 0 ? '+' : '−'}${Math.abs(intEarly).toFixed(2)} early, ${intLate >= 0 ? '+' : '−'}${Math.abs(intLate).toFixed(2)} late)`;
  const multAt = (tvl: number, chains: number): number => {
    const xx = Math.log(tvl) - LOG_TVL_CENTER;
    return Math.exp(beta[0]! + sizeSlope * xx + (kept.includes('size x chains') ? chainSlope * xx * Math.log(Math.max(chains, 1)) : 0));
  };
  const fitNote =
    `Fitted on ${comps.length} traded tokens: log(mcap/TVL) = ${beta[0]!.toFixed(2)} ` +
    (kept.includes('size')
      ? `${sizeSlope >= 0 ? '+' : '−'} ${Math.abs(sizeSlope).toFixed(2)}·(log TVL − 17)` +
        (kept.includes('size x chains')
          ? ` ${chainSlope >= 0 ? '+' : '−'} ${Math.abs(chainSlope).toFixed(2)}·(log TVL − 17)·log(chains), ridge λ=1 ` +
            `(bootstrap s.e. ±${se[0]!.toFixed(2)} / ±${sizeSe.toFixed(2)} / ±${chainSe.toFixed(2)}, 200 resamples). `
          : `, ridge λ=1 (bootstrap s.e. ±${se[0]!.toFixed(2)} / ±${sizeSe.toFixed(2)}, 200 resamples). `)
      : `(bootstrap s.e. ±${se[0]!.toFixed(2)}, 200 resamples). `) +
    `Kept: ${keptTerms}. ` +
    `Ranges (pooled LOO + walk-forward residuals): P25 ×${f25.toFixed(2)}, P75 ×${f75.toFixed(2)} (P10 ×${f10.toFixed(2)}, P90 ×${f90.toFixed(2)}).`;
  const selfCritique =
    `The printed ranges are the percentiles of the pooled leave-one-out and walk-forward residuals, so the ` +
    `P25–P75 range holds ${rangeLoo2575.toFixed(1)}% of real caps leave-one-out ` +
    `(${rangeWf2575.toFixed(1)}% walk-forward) against a stated 50%, and the P10–P90 range holds ` +
    `${rangeLoo1090.toFixed(1)}% (${rangeWf1090.toFixed(1)}% walk-forward) against a stated 80% — the tails ` +
    `are still a little too narrow walk-forward, because the walk-forward residuals are more dispersed ` +
    `than the leave-one-out ones and no single factor pair hits 80% on both. Family, category, growth, age and chain count were all ` +
    `tested and dropped, and so were the size × age, size × growth and age × growth interactions: on ` +
    `their own they looked better on the median walk-forward split but failed the 40% or 60% splits. ` +
    `Shrinking the size × chains interaction half a bootstrap s.e. toward zero improves every ` +
    `walk-forward split (×${keptMiss.wf.toFixed(2)} → ×${value.shrinkTrial.wf.toFixed(2)}) but costs leave-one-out ` +
    `(×${keptMiss.loo.toFixed(2)} → ×${value.shrinkTrial.loo.toFixed(2)}, worse than size alone), so the unshrunk fit stands — ` +
    `the interaction's own coefficient flips sign across halves ${signFlip}. ` +
    `Token odds blend a logistic feature model with the peers' record half-and-half: scored ` +
    `leakage-free (peers and fit from the early half only) they call ` +
    `${(odds.wfLeakFreeRight * 100).toFixed(1)}% right walk-forward with Brier ${odds.wfLeakFree.toFixed(3)} ` +
    `against a ${odds.wfBase.toFixed(3)} base — the ${(odds.oddsRight * 100).toFixed(1)}% on the board uses the full peer ` +
    `pool, so it flatters the odds. Odds are a cross-sectional propensity from peers of the same ` +
    `size and age, not a forecast that a token launches.`;
  const howPriced =
    `One row is priced from its own TVL, its chain count and the fitted size curve: implied value = TVL × the multiple ` +
    `the ${comps.length} traded tokens imply at that size (a 1-chain $24M-TVL protocol carries a multiple of ${multAt(24_000_000, 1).toFixed(2)}; ` +
    `a 1-chain $2.7B one carries ${multAt(2_700_000_000, 1).toFixed(3)}` +
    (kept.includes('size x chains') ? `, while an 11-chain $2.7B one carries ${multAt(2_700_000_000, 11).toFixed(3)} — the size curve flattens as protocols span more chains. ` : '. ') +
    `Growth, age, family and category were tested and not kept, so they do ` +
    `not move a row. Token odds blend two views equally: a logistic model on log TVL, log age and its ` +
    `square, their interaction, log chains, 7-day growth and family; and the share of peers of the ` +
    `same size and age that record a token. The expected drop is implied × 7% × token odds × $1,000 deposit / TVL; fees are the ` +
    `13 priced gas actions of the 7-step farm plan; net is the drop minus fees, and net per hour divides ` +
    `by the plan's 4.0 hours of work.`;

  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model_version: MODEL_VERSION,
    n_value_comps: comps.length,
    n_odds_peers: listed.length,
    title:
      `Launch Radar: value terms fitted and tested held-out twice — WF ×${keptMiss.wf.toFixed(2)}, ` +
      `odds Brier ${odds.wf.toFixed(3)}, farm verdicts in $/hour`,
    kpi: {
      loo_miss: round2(keptMiss.loo),
      wf_miss: round2(keptMiss.wf),
      flat_miss: round2(value.flat.wf),
      range_p25_75: round1(rangeLoo2575),
      range_p10_90: round1(rangeLoo1090),
      brier: Math.round(odds.wf * 1000) / 1000,
      brier_base: Math.round(odds.wfBase * 1000) / 1000,
      odds_right: round1(odds.oddsRight * 100),
      terms_kept: kept.length,
      terms_tested: VALUE_TERMS.length,
      terms_kept2: 1,
      terms_tested2: 5,
      worth_farming: worthFarming,
      board_size: board.length,
      watchlist_ranked: snapshot.watchlist.length,
      total_implied: totalImplied,
      total_tvl: totalTvl,
    },
    accounting,
    verify: { checksum, rows: board.length, watchlist: '40 of 40', ledger: snapshot.protocols.length, total: totalImplied },
    evidence_value: value.evidence,
    evidence_odds: odds.evidence,
    evidence_range: [
      { label: 'within ×3 of the model', loo: round1(within3Loo), wf: round1(within3Wf) },
      { label: 'inside P25–P75, stated 50%', loo: round1(rangeLoo2575), wf: round1(rangeWf2575) },
      { label: 'inside P10–P90, stated 80%', loo: round1(rangeLoo1090), wf: round1(rangeWf1090) },
    ],
    fit_note: fitNote,
    self_critique: selfCritique,
    how_priced: howPriced,
    rows,
    live,
  };

  const report: Record<string, unknown> = {
    comps: comps.length,
    kept_terms: kept,
    beta: beta.map((b) => round4(b)),
    bootstrap_se: se.map((s) => round4(s)),
    loo_miss: round2(keptMiss.loo),
    wf_miss: round2(keptMiss.wf),
    wf_miss_40: round2(holdoutWfAt(comps, asOf, kept, bigCats, 0.4)),
    wf_miss_60: round2(holdoutWfAt(comps, asOf, kept, bigCats, 0.6)),
    flat_loo: round2(value.flat.loo),
    flat_wf: round2(value.flat.wf),
    value_trials: value.trials,
    shrink_trial: value.shrinkTrial,
    range_factors: { f10: round4(f10), f25: round4(f25), f75: round4(f75), f90: round4(f90) },
    range_factors_loo_only: { f10: round4(looOnly.f10), f25: round4(looOnly.f25), f75: round4(looOnly.f75), f90: round4(looOnly.f90) },
    range_loo_2575: round1(rangeLoo2575),
    range_wf_2575: round1(rangeWf2575),
    range_loo_1090: round1(rangeLoo1090),
    range_wf_1090: round1(rangeWf1090),
    within3_loo: round1(within3Loo),
    within3_wf: round1(within3Wf),
    odds_cfg: odds.cfg,
    odds_blend_weight_logistic: ODDS_BLEND_WEIGHT,
    odds_logit_lambda: ODDS_LOGIT_LAMBDA,
    odds_loo_brier: Math.round(odds.loo * 1000) / 1000,
    odds_loo_brier_logit: Math.round(odds.looLogit * 1000) / 1000,
    odds_loo_brier_peer: Math.round(odds.looPeer * 1000) / 1000,
    odds_wf_brier: Math.round(odds.wf * 1000) / 1000,
    odds_wf_base: Math.round(odds.wfBase * 1000) / 1000,
    odds_right_wf_pct: round1(odds.oddsRight * 100),
    odds_wf_leakfree_brier: Math.round(odds.wfLeakFree * 1000) / 1000,
    odds_wf_leakfree_right_pct: round1(odds.wfLeakFreeRight * 100),
    odds_wf60_brier: Math.round(odds.wf60 * 1000) / 1000,
    odds_wf60_right_pct: round1(odds.wf60Right * 100),
    odds_wf60_leakfree_brier: Math.round(odds.wf60LeakFree * 1000) / 1000,
    odds_wf60_leakfree_right_pct: round1(odds.wf60LeakFreeRight * 100),
    total_implied: totalImplied,
    total_tvl: totalTvl,
    worth_farming: worthFarming,
    verdict_counts: {
      FARM: board.filter((r) => r.verdict === 'FARM').length,
      MARGINAL: board.filter((r) => r.verdict === 'MARGINAL').length,
      SKIP: board.filter((r) => r.verdict === 'SKIP').length,
    },
    top5: board.slice(0, 5).map((r) => ({ slug: r.slug, name: r.name, implied: r.implied_value_usd, odds: r.odds, verdict: r.verdict })),
    accounting: accounting.map((a) => ({ label: a.label, count: a.count })),
    accounting_total: accounting.reduce((a, g) => a + g.count, 0),
    checksum,
  };
  return { board, radar, report };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return { as_of: o.as_of, source: o.source, floor_usd: o.floor_usd, protocols, watchlist: o.watchlist as string[] };
}

/** Why a board is not one the gate will take, or null. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    if (r.farm_steps.length < 3 || r.farm_steps.length > 12) return `${r.slug} has ${r.farm_steps.length} farm steps`;
    for (const s of r.farm_steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

/** The dashboard's whole dataset as one script: `window.RADAR = {...};` */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}

/** The board file's exact bytes, so the checksum in data.js is over these bytes. */
export function boardFileText(board: BoardRow[]): string {
  return `${JSON.stringify({ rows: board })}\n`;
}
