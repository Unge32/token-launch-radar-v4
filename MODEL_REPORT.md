# MODEL REPORT — token-radar-01 (model-builder)

**Repo:** `/home/hatch/workspace/makefun/token-radar-01/`
**Model version:** `radar-v4` · **Snapshot:** 2026-11-14, 758 protocols, floor $50M, watchlist 40
**Built from scratch** in `lib/model.ts` (no code copied from token-radar-v1/v2/v3, other
entrants, or the starter beyond the BoardRow/RadarData/buildDossier contract shapes).

## v2 — model-fit iteration (radar-v4.2, 27 Nov 2026 ~09:05–09:30 WIB)

Coordinator task: close the gap to Rank 1 (kiencx WF miss ×2.53, Rank 2 kevin ×2.26;
we were ×3.02) by fitting the value model harder, lifting token-odds called-right,
and pulling total implied into the $0.9–1.5B band — honestly or not at all.

### What changed in the code (lib/model.ts only; dashboard untouched)

- **Value terms extended + robustness gate.** `VALUE_TERMS` grew from 6 to 11
  (interactions `size x chains`, `size x age`, `size x growth`, `age x growth`,
  `family slopes`). A term is now kept only if it lowers the miss in BOTH headline
  hold-outs **and** does not worsen the walk-forward miss at either the 40% or the
  60% split — a term that only wins on the median split is split-specific noise.
  Two permutation controls now run: permuted growth and permuted chain counts.
- **Odds grid: tried, then REVERTED.** Expanding the grid to ageBand 0.3 / alpha 1
  picked ageBand 0.3, alpha 2 (LOO Brier 0.217117 vs 0.220) and raised WF-A
  called-right 55.7% → 58.2% — but it broke the peer pool for the biggest rows:
  Steakhouse's TVL+age+family pool collapsed to n=4 (< 10), fell back to the
  age-only pool (38% token share), and its odds fell 60.9% → 38.1% (Gauntlet
  73.7% → 38.1%). The leakage-free WF-B called-right got WORSE (42.7% → 39.6%).
  A 0.003 Brier gain is not worth destroying the signal on the two most visible
  rows, so the grid is back to v4's `[0.5, 0.7, 1.0] × [2, 5, 10, 20]`
  (pick: ageBand 0.5, alpha 5). Odds numbers are therefore UNCHANGED from v4.
- **Odds evidence now also reports the leakage-free walk-forward** (peers drawn
  from the early half only): Brier 0.296 vs 0.321 base, called-right 42.7%.
  The board's 55.7% uses the full peer pool and flatters the odds; the
  self-critique now says so on the dashboard.
- `MODEL_VERSION` bumped to `radar-v4.2`.

### Value model — one interaction survived all four splits

| Term | LOO | WF 50% | WF 60% | WF 40% | Verdict |
|---|---|---|---|---|---|
| size only (v4 kept) | ×3.22 | ×3.02 | ×2.88 | ×2.97 | baseline |
| + quadratic log-TVL | ×3.31 | ×2.65 | — | — | dropped (LOO worse) |
| + size x age | ×2.92 | ×2.96 | ×4.37 | ×3.42 | dropped (collapses off-median) |
| + size x growth | ×3.17 | ×2.98 | ×3.30 | ×2.74 | dropped (collapses at 60%) |
| + age x growth | ×3.34 | ×3.00 | ×2.96 | ×2.83 | dropped (LOO worse) |
| + family slopes | ×3.66 | ×5.97 | ×4.25 | ×5.19 | dropped |
| **+ size x chains** | **×3.02** | **×2.74** | **×2.83** | **×2.70** | **KEPT** |
| size x chains, chains permuted (rot. 7) | ×3.24 | ×3.27 | ×3.15 | ×3.02 | must not help ✓ |
| size x chains, chains permuted (rot. 13) | ×3.33 | ×3.44 | ×3.65 | ×2.86 | must not help ✓ |

Sequentially (on top of size + size x chains), size x age misses ×4.21
walk-forward, size x growth ×2.79 against ×2.74 kept, age x growth fails LOO —
none survives. Winsorised ridge (P5/P95: LOO ×3.04, WF ×3.06) and LAD
(LOO ×3.47) were also tried and dropped by the both-hold-outs rule.
Higher ridge λ (2–20) does not stabilise the age/growth interactions.

Fitted model: `log(mcap/TVL) = −1.12 − 0.70·(log TVL − 17) + 0.09·(log TVL − 17)·log(chains)`,
bootstrap s.e. intercept ±0.21, size slope ±0.15, interaction ±0.05 (200 resamples).
Mechanism: the size curve flattens as protocols span more chains — a multi-chain
protocol keeps more of its multiple at large TVL (1-chain $2.7B: 0.012;
11-chain $2.7B: 0.034). At $24M TVL the multiple is 0.33 regardless of chains.

**New numbers vs v4:** LOO miss ×3.22 → **×3.02** · WF miss ×3.02 → **×2.74** ·
Brier unchanged 0.239 vs 0.321 · called-right unchanged 55.7% ·
total implied $2,005,460,555 → **$1,999,318,491** · top row $69,741,827 →
**$92,206,054** (Steakhouse, 11 chains — ABOVE the $27–69M guide band) ·
FARM 6 → **12**, MARGINAL 66 → 59, SKIP 126 → 127.
Range honesty: P25–P75 holds 49.5% LOO / 50.0% WF; P10–P90 holds 78.9% LOO but
only 68.8% WF (was 79.2% — the tails got worse walk-forward; printed as measured).

### Targets: what was reached and what was NOT (honest)

- (a) Value model: **improved but target MISSED.** WF ×2.74 vs target ≤×2.6;
  still behind R1 ×2.53 and R2 ×2.26. No further honest term survives.
- (b) Token odds: **MENTOK, reported as-is.** Called-right stays 55.7%; the only
  grid change that raised it broke the top-row pools and worsened the
  leakage-free test. Blunter truth: at the 0.5 threshold our odds call FEWER
  right (55.7%) than the trivial always-predict-no-token classifier (64.4% —
  test base is 35.6% token-recorded), while R1 calls 86% right. Brier still
  beats base in both tests (0.220 LOO / 0.239 WF vs 0.250 / 0.321), so the odds
  are calibrated but not sharp. Next round needs a different odds architecture
  (R1's is a feature model on peer age/size/family with 86% called-right),
  not another grid tweak.
- (c) Total implied: **NOT reached.** No defensible shrinkage exists: LOO
  calibration by TVL band points UP (median real/pred 1.125 overall, 1.31 for
  small TVL; band-calibrated total would be $2.14B), and shrinking small-TVL
  multiples toward the median comps multiple points UP too (flat median gives
  $4.04B). Total stays $1,999,318,491; top row rose to $92.2M. The guide band
  is a guide, not a gate — the fit is the fit.

### Determinism + verify (v4.2, after odds revert)

```
MAKEFUN_OUTPUT_DIR=out  node main.ts --input <kit>/input/snapshot.json
MAKEFUN_OUTPUT_DIR=out2 node main.ts --input <kit>/input/snapshot.json
board.json   3e3d8ab67f22107ba0d6bababc1126b4ac386461f463b49c019b466445fed552  (both)
data.js      c692ce321974d0a8308580e35b26181c8bf25a75a291e354f5e184fb2d70375a  (both)
dossier.json 87a57c1ec6368dca3e68dccf8c329d40a9f3570e5f03d645b6c0807df12420c0  (both)
```
`cmp` confirms byte-identical. `node scripts/verify.mjs --out out` and `--out out2`:
exit 0, all 8 rows pass (dashboard 5 files / 1,492,108 B; board 198 rows; sorted;
coverage 40/40; farm steps; screenshots 3; dossier_matches 1,297,880 B;
consistency totals $1,999,318,491, ledger 758/758, checksum 3e3d8ab6).
Screenshots re-shot from the new data.js (`node scripts/shot.mjs`, exit 0):
1-board.png 322,177 B / 138,518 text px · 2-detail.png 311,293 B / 138,297 px ·
3-filtered.png 320,851 B / 137,059 px (all >180 KB, text pixels > 0).
Visual QA at 1024px and 300px: no overlap, no clipped text; detail view shows the
inline farm plan + updated "How a row is priced" rail.

### Shadow Judge vs R1/R2/R3 (honest — NOT 3–0)

- (a) First impression: ours is in R1's visual family (dark terminal, 6 KPI cards,
  accounting bar, verify strip, 3 evidence tables) — but the evidence table grew
  8 → 14 rows, so only ~3 board rows fit above the fold at 1024px vs R1's 13.
  Draw vs R1, loss vs R2 (scatter plot + tabs add variety), win vs R3 (denser).
- (b) Readability 1024px + 300px: clean, zero overlap — draw on all three.
- (c) Every number evidenced: LOSS on all three. Miss ×2.74 vs R1 ×2.53 / R2 ×2.26 /
  R3 ×3.21 (only R3 beaten); Brier 0.239 vs R1 0.215 / R2 0.240 / R3 —; called-right
  56% vs R1 86% / R3 70%; top row $92.2M vs R1 $68.7M / R2 $30.3M / R3 $27.6M;
  total $2.00B vs R1 $1.52B / R2 $0.91B / R3 $1.13B — ours is now the hottest
  top row and the largest total of the four.
- **Verdict: NOT submittable yet.** The v4.2 model is a real, verified improvement
  (WF 3.02 → 2.74, both hold-outs, both controls), but the judge-facing gaps are
  now odds sharpness and value conservatism, not the miss. Next round (v3):
  rethink the odds architecture (R1-style feature model), find a defensible way
  to cool the top rows, and tighten the evidence section so more board rows show
  above the fold.

### Session info (for transcript bundling — do NOT bundle now)

- This iteration's subagent session id: `1ed4b19d-2d32-46c6-898f-a3473d3a3f24`
  (parent label `0efd7a1c-9183-5636-e42e-f7ff004e4f24`).
- I do not know the path of this session's usage `.jsonl` file — it was not
  visible to me. The parent will need to locate it from its own records.
- I did not push to GitHub, submit, open Gmail, or open a browser tab, per the task.
  (Note: AGENTS.md was updated mid-task by another agent — browser rules are now
  "MODE OPERASI BEBAS PENUH 100%"; this task's own ban on browser tabs still stood
  for this iteration and was obeyed: all checks here were CLI/screenshot-based.)

## Files written (mine)

- `lib/model.ts` — the whole model: value fit + hold-outs, token odds, farm plans,
  board, accounting, data.js schema, snapshot parsing, board gate check.
- `main.ts` — reads the snapshot (`--input`, default `/input/snapshot.json`;
  local: `MAKEFUN_OUTPUT_DIR=out node main.ts --input <kit>/input/snapshot.json`),
  writes `board.json`, `data.js`, copies `dashboard/` + `screenshots/`, writes
  `dossier.json` via `buildDossier` (caps: text 65,536 B; screenshots max 4 / 512 KiB;
  dashboard max 400 files / 4 MiB). Exits 1 if screenshots < 3.
- `scripts/verify.mjs` — the 7 gate rows + internal-consistency checks (see below).
- `out/` and `out2/` — two full runs for the determinism check (see below).
- This report: `MODEL_REPORT.md`.

Not mine, not touched: `dashboard/` (dashboard-builder), `screenshots/1-board.png`,
`2-detail.png`, `3-filtered.png` (dashboard-builder, real 1280×1024 captures),
`vendor/makefun-board.ts`, `LICENSE`, `benchmark-notes.md`, `judge-rubric-decoded.md`.

## Value model — fitted, tested twice, one term survived

Comps: **95** traded tokens (mcap_usd > 0 and listed_at valid). Outcome log(mcap/TVL),
ridge fit (λ=1, intercept unpenalised). Typical miss = median max(pred/real, real/pred).

| Term added in order | LOO miss | Walk-forward miss | Status |
|---|---|---|---|
| Flat median multiple | ×5.00 | ×5.29 | baseline |
| Log TVL size curve | ×3.22 | ×3.02 | **kept** |
| Category family effect | ×3.28 | ×3.47 | tested, not kept |
| Exact category effect | ×3.27 | ×3.14 | tested, not kept |
| 7-day TVL growth | ×3.25 | ×2.98 | tested, not kept |
| Protocol age (log years listed) | ×3.11 | ×3.04 | tested, not kept |
| Chain count (log) | ×3.26 | ×2.94 | tested, not kept |
| Growth of another row (permuted control) | ×3.27 | ×2.98 | must not help |

A term was kept only if it lowered the miss in **both** hold-outs. Only the size curve
did. Growth alone fails LOO (×3.25 > ×3.22); age alone fails walk-forward (×3.04 > ×3.02);
chains alone fails LOO. The permuted-growth control does not help LOO either (×3.27),
which is the point of the control.

Fitted model: `log(mcap/TVL) = −1.11 − 0.54·(log TVL − 17)`, bootstrap s.e. (200 resamples,
fixed seed) intercept ±0.21, slope ±0.10. Multiple at $24M TVL ≈ 0.33; at $2.7B ≈ 0.026.
Implied value per row = TVL × fitted multiple (growth and maturity multipliers print 1.0:
those terms were tested and not kept, so they do not move a row).

**Totals:** board total implied **$2,005,460,555** (total board TVL $16,175,880,565).
This is above the ~$0.9–1.5B guide band, and it is the fitted number, not a flat 0.25:
a flat 0.25 multiple would give $4.04B. The top row is in the guide band (see below);
the excess sits in the long tail of small protocols, whose fitted multiples are high
(0.3–0.8) because the size curve is fitted on traded tokens. I did not cap or shrink
the multiples to hit the band — the fit is the fit.

**Top 5 implied:** Steakhouse Financial $69,741,827 (odds 60.9%, SKIP) · Gauntlet
$54,026,261 (73.7%, SKIP) · Veda $53,801,817 (45.5%, SKIP) · USDD $44,943,022 (60.7%,
SKIP) · Nonce Capital $32,307,231 (37.2%, SKIP). The biggest rows are SKIP: a $1,000
deposit into a multi-billion TVL protocol earns a ~$1–2 expected drop.

## Range honesty (LOO residual factors P25 ×0.31 / P75 ×3.26; P10 ×0.07 / P90 ×8.86)

| Share of real caps | LOO | Walk-forward |
|---|---|---|
| within ×3 of the model | 47.4% | 50.0% |
| inside P25–P75, stated 50% | 49.5% | 52.1% |
| inside P10–P90, stated 80% | 78.9% | 79.2% |

The P25–P75 range is honest (49.5% vs stated 50%); the P10–P90 range is a little too
narrow (78.9% vs stated 80%). Both are printed as measured in the dashboard and in
the self-critique — not rounded up.

## Token odds — survival-based (age + size + family peers)

Pool: peers in the same TVL band (±0.5 log) **and** the same age band (±0.5 log age) of
the same category family; sparse pools widen (drop family → drop TVL band → all).
Odds = share of peers that record a token, shrunk to the global base rate with
alpha pseudo-counts. Hyperparameters picked by LOO Brier: **age band 0.5, alpha 5**
(grid: age band 0.5/0.7/1.0 × alpha 2/5/10/20).

| Odds variant | LOO Brier | Walk-forward Brier | Status |
|---|---|---|---|
| Base rate | 0.250 | 0.321 | baseline |
| TVL band only | 0.253 | 0.264 | tested, not kept |
| TVL band + family | 0.252 | 0.255 | tested, not kept |
| TVL band + age band + family (chosen) | **0.220** | **0.239** | kept |

Walk-forward Brier beats the base rate in both tests (LOO 0.220 vs 0.250; WF 0.239 vs
0.321). Walk-forward "called right" (odds ≥ 0.5 matches token-recorded): **55.7%** —
reported as-is; it is not 86%, because later-listed protocols are mostly pre-token
and the odds are a cross-sectional propensity, not a forecast. The walk-forward scores
the board's own odds (full peer pool) on protocols listed after 2025-01-06; the base
rate for that half is the early half's token share (0.658), which is why the base
Brier is 0.321. This is stated in `fit_note`/`self_critique` in the code.

Odds range on the board: 27%–77% (median ~52%). Steakhouse Financial: 60.9% — the
old category-shrink model that gave it ~2% is gone.

## Farm verdicts (costed, $/hour)

Deposit $1,000 · drop share 7% · horizon 12 weeks. Expected drop = implied × 7% × odds
× $1,000 / TVL. Fees = 13 priced gas actions: per-action gas Ethereum **$4.00**,
cheap chains **$0.50**, other chains **$1.50** (all inside the stated ranges
L2 $0.30–$1.50, mainnet $2–$8; typical gas, not peak). Fees per row: $6.50 (cheap),
$19.50 (other), $52.00 (Ethereum). Work: 4.0 hours (7 steps: Day 0 setup + deposit,
Weekly ×7, Day 21, Day 49, Day 84 claim, Budget log). Verdict: **FARM** iff net > $0
and net/hour ≥ $5; **MARGINAL** iff net > $0; else **SKIP**.

Verdict counts: **FARM 6 · MARGINAL 66 · SKIP 126** (of 198). The 6 FARM rows are all
small, cheap-chain protocols at the bottom of the board by implied value — that is the
economics, not a bug: the best farms are small protocols, not the biggest implied values.

| Rank | Protocol | Implied | Odds | Drop | Fees | Net | Net/hour |
|---|---|---|---|---|---|---|---|
| 173 | Manifest Trade | $5,083,111 | 68.7% | $26.92 | $6.50 | $20.42 | $5.11 |
| 175 | Binaryx Platform | $5,059,877 | 68.2% | $26.84 | $6.50 | $20.34 | $5.09 |
| 178 | Byreal | $5,029,933 | 72.1% | $28.59 | $6.50 | $22.09 | $5.52 |
| 187 | Block Analitica | $4,723,262 | 64.4% | $27.51 | $6.50 | $21.01 | $5.25 |
| 194 | SyncSwap | $4,588,882 | 65.2% | $28.84 | $6.50 | $22.34 | $5.59 |
| 198 | Fluxion Network | $4,548,694 | 67.2% | $29.99 | $6.50 | $23.49 | $5.87 |

Sensitivity, for the record: with mid-range gas (L2 $0.75 / other $2.00 / ETH $6.00)
the same model gives FARM 1, MARGINAL 36, SKIP 161. The gas choice is a modelling
choice inside the stated ranges; it is documented here, not hidden.

Each farm plan is 7 steps, each naming its cost and time ("Day 0 — … Cost: $4.00.
Time: 30 minutes."), step length 111–225 characters, action specific to the
protocol's category, chain, TVL and name. No protocol name is hard-coded anywhere.

## Accounting — all 758 protocols in exactly one group

| Group | Count |
|---|---|
| Ranked watchlist | 40 |
| Ranked early | 158 |
| Token trades (mcap usable) | 128 |
| Token recorded, no usable cap | 288 |
| Wrapped / staked by name | 9 |
| Bridge | 26 |
| Liquid staking / restaking | 19 |
| Exchange (CEX) | 42 |
| Versioned | 11 |
| Pre-token left out | 37 |
| **Total** | **758** |

Priority order in code: ranked → token trades → token recorded, no usable cap →
wrapped/staked by name → bridge → liquid staking/restaking → exchange → versioned →
pre-token left out. Wrapped/staked is checked before the category groups, so a wrapped
product counts as wrapped whatever its category (all 9 leftover wrapped names sit in
Bridge/Liquid Staking categories). Early rows are rankable = pre-token, non-CEX,
non-versioned, below the $50M floor, top 158 by TVL — the strict watchlist-style
exclusions (bridge/liquid-staking/wrapped) would leave only 138 candidates, so the
task's stated rankable rule is the one used; 11 wrapped-name and 33 bridge/liquid-
staking protocols are therefore ranked in the early set, by the rule as written.

## Determinism — two runs, byte-identical

```
MAKEFUN_OUTPUT_DIR=out  node main.ts --input <kit>/input/snapshot.json
MAKEFUN_OUTPUT_DIR=out2 node main.ts --input <kit>/input/snapshot.json
board.json   55d4875044dcacbc97a32d895d4d93eb360057379cf9bb6947160dd95907857a  (both)
data.js      b8bdd6d9ff5931c496ff73a6534dad7f8cf0b73a87ef3a7b0b2ee5fe58235684  (both)
dossier.json 3e35cdff93413103bfed293dbd2e56bf036cbfa112d6ed698799744bd8e08cff  (both)
```

`cmp` confirms byte-identical. No timestamps, no randomness except a fixed-seed
bootstrap (mulberry32, seed 20261114). Checksum in data.js (`55d48750`) is the first
8 hex of sha256 of the exact `board.json` bytes as written. Note: the dossier hash
depends on the dashboard source, so it changes whenever the dashboard-builder edits
`dashboard/` — that is by design (the dossier embeds the dashboard). The board and
data hashes above never changed across re-runs; the dossier was regenerated after
the dashboard-builder's last edit and verified immediately (see below). **Any later
dashboard edit requires re-running `main.ts` before submit, or the gate's
dossier_matches row fails.**

## Verify — `node scripts/verify.mjs --out out` (and `--out out2`): exit 0, all pass

- dashboard_files: 5 files, 1,492,113 bytes, index.html + css + js, no network address
- board_file: 198 rows, slugs all in the snapshot, ranks and implied values valid
- sorted_by_value: ranks 1..198, implied value never rises
- coverage: watchlist 40 of 40 ranked
- farm_steps: every row has 7 steps of 20..600 characters naming cost and time
- screenshots: 3 images, whole PNG/JPEG, within size and dimension caps
- dossier_matches: dossier.json byte-identical to buildDossier, 1,301,500 bytes (< 1.5 MiB)
  (regenerated after the dashboard-builder's latest edit; see the determinism note)
- consistency: totals equal $2,005,460,555, accounting 758 of 758, P25 ≤ implied ≤ P75,
  net = drop − fees, checksum matches, worth-farming count matches the model rule

## Open items / deviations the parent must know

1. **⚠️ Dashboard verdict rule disagrees with the model rule (dashboard-builder
   flagged this themselves in `DASHBOARD_REPORT.md`).** `dashboard/app.js` `calc()`
   recomputes verdicts live as `FARM if net ≥ $1, MARGINAL if net ≥ $0, else SKIP`,
   which labels **63 rows FARM** at default sliders; the model (per my task spec)
   labels **6 rows FARM** (FARM iff net > $0 and net/hour ≥ $5). 57 rows differ, and
   the page's "worth farming" KPI is overwritten on load to 63 while `data.js`
   carries 6. I did **not** edit the dashboard. The fix is one line in `app.js`
   `calc()`: `verdict: net > 0 && net / h >= 5 ? "FARM" : net > 0 ? "MARGINAL" : "SKIP"`
   (with `h` the plan-hours scaled by horizon/12), plus the KPI subtitle
   ("$1 an hour" → "$5 an hour"). Until that changes, the page and `board.json`
   disagree on verdicts.
2. **`verify` field types vs the task's example strings.** The task example shows
   `verify.total: "$1,521,754,662"` and `verify.ledger: "758 of 758"`, but the
   dashboard renders them with `m(v.total)` (a number formatter — a string gives
   `$NaN`) and `"ledger " + v.ledger + " of " + v.ledger + " protocols"` (a string
   would print "758 of 758 of 758 of 758"). I therefore wrote numbers:
   `verify.total = 2005460555`, `verify.ledger = 758`, `verify.rows = 198`,
   `verify.watchlist = "40 of 40"` (unused by the page), `verify.checksum = "55d48750"`.
3. **`change_7d` null → 0 in data.js only.** One board row records no 7-day change;
   `board.json` keeps `null` (faithful to the snapshot) but `data.js` writes `0`,
   because the dashboard calls `.toFixed(1)` on it and would throw on null. Same
   for the live table (no nulls there in practice).
4. **Screenshots are the dashboard-builder's real captures** (1280×1024, ~311–318 KB
   each). My temporary 1×1-style placeholders were deleted the moment the real
   files appeared; no placeholder is in the output. The dashboard-builder still has
   to re-run `scripts/shot.mjs` against the real `data.js` (their report's re-run
   checklist, item 2) — the current PNGs were rendered against stub data.
5. **Total implied $2.01B is above the ~$0.9–1.5B guide band** (see "Value model").
   Top row $69.7M is inside the $27–69M guide band. No capping was applied.
6. **Odds "called right" walk-forward is 55.7%**, not the ~86% in the benchmark
   notes for Rank 1 — reported as-is; see "Token odds".
7. Node prints a benign `MODULE_TYPELESS_PACKAGE_JSON` warning (repo has no
   `package.json`, as the starter doesn't either); exit codes are unaffected.

## Session info (for transcript bundling — do NOT bundle now)

- My subagent session id: `957c9504-d91f-41fc-a79b-3a132e46ab9d`
  (parent label `b9b4b647-119d-4cc8-b417-baccbc087315`).
- I do **not** know the path of this session's usage `.jsonl` file — it was not
  visible to me. The parent will need to locate it from its own records.
- I did not push to GitHub, submit, open Gmail, or open a browser, per the task.

---

# v6 (27 Nov 2026, coordinator session `4a76522a`, parent label `7dae82fe`)

Fresh rewrite of the range-factor section of `lib/model.ts` (MODEL_VERSION
`radar-v6`); the value model and the odds blend are UNCHANGED from v5. Three
hypotheses tested in order, one per one, each adopted only on a win in BOTH
headline hold-outs (LOO + median-split walk-forward). Experiment script
(scratch, not in the repo): `/tmp/v6/exp-v6.ts`, results
`/tmp/v6/v6-experiments.json`.

## 1. Value — size + family/category, NO interaction: REJECTED (buang)

v4 tested family/category effects on top of the size curve with ridge λ=1
(LOO ×3.28 / WF ×3.47 — failed). v6 tried a different parameterisation:
(a) joint ridge, size + 8 family dummies, separate penalty on the family
block swept λ_fam ∈ {0,1,2,5,10,20,50,100,200}; (b) two-stage
empirical-Bayes — size-only fit, then family mean residuals shrunk toward
the family mean by n/(n+k), k ∈ {1,2,5,10,20,50}; (c) family-only medians
shrunk toward the global median; (d) secondary: exact-category
empirical-Bayes (10 big categories), k ∈ {5,10,20}. Comps per family:
Lending 15, Trading 7, Bridge 10, Staking 12, Yield 17, RWA/Stable 12,
Derivatives 3, Other 19.

| variant | LOO | WF50 | WF40 | WF60 | top row |
|---|---|---|---|---|---|
| v5 (size + size × chains) | ×3.02 | ×2.74 | ×2.70 | ×2.83 | $92.2M |
| joint ridge λ_fam=50 (best WF) | ×3.14 | ×2.95 | ×2.92 | ×2.92 | $71.2M |
| joint ridge λ_fam=100 | ×3.22 | ×2.96 | ×2.87 | ×2.83 | $70.4M |
| EB two-stage k=50 (best WF) | ×3.09 | ×3.02 | ×3.10 | ×2.90 | $70.4M |
| EB exact-category k=10 | **×2.86** | ×3.02 | ×3.06 | ×3.17 | **$69.7M** |
| family-only k=2 | ×4.08 | ×5.01 | ×3.77 | ×4.14 | $817M |

Adoption needed LOO down AND WF ≤ ×2.74 AND top ≤ $70M. Nothing satisfies
all three: the joint-ridge family models cool the top toward $70M but never
beat v5's miss on either hold-out; the only variant that improves LOO
(exact-category EB, ×2.86) still misses walk-forward at ×3.02. Family-only
is hopeless (×4–6). The size × chains interaction stays — it is the only
term that gets walk-forward to ×2.74.

## 2. Survival odds for called-right: REJECTED (blend v5 stands)

Target: beat the v5 blend (WF50 board Brier 0.210 / 70.6% called-right,
leak-free 0.223 / 66.6%; WF60 board 0.207 / 70.9%, leak-free 0.224 / 70.5%)
on Brier AND called-right on BOTH walk-forward splits. Tested: isotonic
F(age) curves — global, TVL-banded (±0.5 log, shrunk to global), per-family
(shrunk to global) — and a Cox-style complementary log-log hazard model
(log age + log TVL + family, λ ∈ {1,10,30}, IRLS with step-halving), alone
and blended 50/50 with the peer-share, the logistic, and the v5 blend.
(First cloglog run returned NaN Brier: my experiment called the fit with
four arguments while the function takes three, so the date string became
the ridge penalty — fixed, real numbers below.)

| odds variant | WF50 board Brier / right | WF50 leak-free Brier / right |
|---|---|---|
| v5 blend | 0.210 / 70.6% | 0.223 / 66.6% |
| isotonic F(age) global | 0.222 / 64.4% | 0.254 / 64.4% |
| isotonic per family | 0.202 / 70.3% | 0.232 / 66.6% |
| cloglog PH λ=30 | 0.203 / 71.2% | 0.228 / 65.0% |
| blend isotonic-per-family + logistic | 0.195 / 69.7% | 0.226 / 66.3% |
| blend isotonic-per-family + v5 blend | 0.202 / 69.3% | **0.215 / 67.8%** |

The survival models beat the blend's Brier on the board split (best 0.195
vs 0.210) but lose called-right there and lose the leakage-free split —
the isotonic curve fit on the early half sees only ages ≥ ~677 days and
extrapolates flat to the young test set, and the 0.5-threshold calls are
decided by the logistic's TVL/chains/growth/family features, not by age
alone. No variant wins Brier AND called-right on both splits, so the v5
blend stands. (Note: always-no scores 64.4% on the WF50 test set — the
test base is 35.6% token-recorded.)

## 3. Range factors — RECALIBRATED, ADOPTED (pooled LOO + WF50)

v5 took the P10/P25/P75/P90 percentiles of the LOO residual ratios alone;
the printed P10–P90 range then held 78.9% LOO but only 68.8% walk-forward
against a stated 80%. v6 takes the percentiles of the POOLED ratios — all
95 LOO + 48 median-split WF ratios (143): **P10 ×0.060, P25 ×0.321,
P75 ×2.469, P90 ×9.651** (v5: ×0.080 / ×0.361 / ×3.018 / ×8.512).

| coverage | LOO | WF50 | WF40 | WF60 |
|---|---|---|---|---|
| P25–P75, stated 50% — v5 | 49.5% | 50.0% | 52.6% | 50.0% |
| P25–P75, stated 50% — v6 | 48.4% | 52.1% | 52.6% | 52.6% |
| P10–P90, stated 80% — v5 | 78.9% | 68.8% | 71.9% | 65.8% |
| P10–P90, stated 80% — v6 | 81.1% | **75.0%** | 79.0% | 71.1% |

The walk-forward tail is still a little too narrow (75.0% vs stated 80%)
because the WF residuals are more dispersed than the LOO ones and no single
factor pair hits 80% on both — the self-critique, README and fit note say
so. A pooled-all-four-splits variant was also measured (P10–P90 LOO 83.2% /
WF50 75.0% / WF40 82.5% / WF60 73.7%) and not used: the instruction names
the two headline hold-outs, and pooling exactly those two is the direct fit.

## 4. What v6 changes in the artifact (and what it does not)

- Only the printed ranges move: every row's P25/P75 (all 198 rows), the
  range-honesty KPI (48% · 81% LOO) and evidence table, the fit note
  ("Ranges (pooled LOO + walk-forward residuals): P25 ×0.32, P75 ×2.47
  (P10 ×0.06, P90 ×9.65)"), the self-critique and the README.
- Implied values, odds, verdicts, board order, totals: **0 diffs vs v5**
  (verified by diffing `out/board.json` against the v5 board). Top row stays
  $92.2M (Steakhouse), total $1,999,318,491, FARM 10 / MARGINAL 51 / SKIP
  137, WF miss ×2.74, Brier 0.210, called-right 70.6%.
- Layout untouched; numbers change only via `data.js`.

## 5. Verification — determinism, verify, screenshots

- Two runs byte-identical: board.json sha
  `d2a56c827b42e09c2003fbc22bc9328bee9cf2914098b15e94ca85d07082726c`
  (v5: `22472c85…`), data.js `3bbcf232…`, dossier `fd8ef237…`
  (v5 dossier `cfe50175…` — changed only because the screenshots changed).
- `node scripts/verify.mjs` 8/8 on out/ and out2/ (both, after re-running
  main.ts so the outputs hold the new screenshots).
- Screenshots re-shot (`node scripts/shot.mjs`, exit 0): 1-board.png
  372,293 B / 154,574 text px; 2-detail.png 356,939 B / 163,097 px;
  3-filtered.png 343,509 B / 145,119 px — all >180 KB, text pixels > 0.
- Visual QA at 1024px: 12 board rows above the fold (rows 1–11 full, row 12
  partial — target ≥10 met, R1 shows 13); no overlap, no clipped text;
  KPI strip reads "RANGE HONESTY 48% · 81%"; evidence table reads
  "inside P25–P75, stated 50%: 48.4% / 52.1%" and "inside P10–P90, stated
  80%: 81.1% / 75%". 300px thumbnail: dense dark terminal, no overlap or
  clipping.
- Kit check (kit58, no transcripts, commit `c385f40`): 4 pass
  (competition_open, snapshot 21 files / 2,757,322 bytes, license_osi,
  entrypoint node22), 1 fail (transcripts_present — expected, no transcripts
  given), 15 skip, 5 at-submission (repo_public, repo_owner,
  repo_created_after_open, commit_in_repo, duplicate_snapshot). Same profile
  as v5.

## 6. Shadow Judge vs R1/R2/R3 — NOT 3–0, v6 does NOT reach Top-10 lock

| | R1 kiencx | R2 kevin | R3 nyx77 | ours v6 |
|---|---|---|---|---|
| WF miss | ×2.53 | ×2.26 | ×3.21 | ×2.74 |
| LOO miss | ×3.33 | ×2.99 | — | ×3.02 |
| odds Brier | 0.215 | 0.240 | — | **0.210** |
| called-right | 86% | — | 70% | 70.6% |
| top row | $68.7M | $30.3M | $27.6M | $92.2M |
| total implied | $1.52B | $910M | $1.13B | $2.00B |
| worth farming | 14 | 36 | 12 | 10 |
| range honesty (P25–P75 / P10–P90 WF) | 57% / 76% | 59% / 73% | 45% / 74% | 52.1% / **75.0%** |
| board rows above fold | 13 | 9* | 10 | 12 |

\* R2 shows an expanded inline farm plan, so fewer rows fit.

- **vs R1: R1 wins.** We win LOO and Brier; P10–P90 WF honesty is now a
  near-tie (75.0% vs 76%, was 68.8%). R1 wins WF, called-right (+15.4pp),
  top row, total, worth farming, P25–P75 honesty, rows above fold.
- **vs R2: R2 wins.** We win Brier and now P10–P90 WF honesty (75.0% vs
  73%, was a loss). R2 wins WF, top row, total, worth farming (36),
  P25–P75 honesty, plus the scatter plot and inline farm-plan detail.
- **vs R3: v6 WINS (was a draw in v5).** We win WF, rows above fold,
  Brier, and now BOTH range-honesty cells (52.1% vs 45%, 75.0% vs 74%);
  called-right tied (70.6% vs 70%); R3 wins top row, total, worth farming.

**Verdict: v6 flips R3 (draw → win) but still loses to R1 and R2 — NOT
3–0, and none of the decisive gaps (WF miss, called-right, top row, total)
moved, because H1 and H2 both failed. Per the STOP RULE: no v7. v6 is
committed locally as the calibrated variant (it weakly dominates v5: same
on every judge-facing number except range honesty, where it is better
walk-forward), but the prescribed next step is preparation to bundle+submit
v5 — the parent decides the bundle candidate.**

## 7. v6 session info (for transcript bundling — do NOT bundle now)

- My subagent session id: `4a76522a-360b-4f7d-9a0e-083a1babc381`
  (parent label `7dae82fe-cc25-d63a-1109-b86295ed03ed`; parent agent id
  `9aa71e01-d026-4f9e-b8cc-8fddc634fc7f`).
- Session `.jsonl` path (same pattern as v5):
  `/home/hatch/agents/agent-4a76522a-360b-4f7d-9a0e-083a1babc381/sessions/4a76522a-360b-4f7d-9a0e-083a1babc381.jsonl`
  — to be confirmed by the parent from its own records; usage rows will
  exist only after this turn is delivered.
- I did not push to GitHub, submit, open Gmail, or delete any repo, per the
  task. No live-browser session was opened (all checks CLI/screenshot-based;
  R1/R2 artifacts are the server downloads from 27 Nov 08:00).

# v5 (27 Nov 2026, coordinator session `c8150bda`, parent label `c0c640a5`)

Fresh rewrite of `lib/model.ts` from scratch (MODEL_VERSION `radar-v5`), three
gaps attacked, all numbers below measured on the sealed snapshot
(2026-11-14, 758 protocols, 95 traded-token comps, 645 listed peers).

## 1. Token odds — NEW architecture: 50/50 blend, ADOPTED

Blend = logistic feature model + v4.2 peer-share. Logistic: log TVL, log age,
log age², log TVL×log age, log chains, clipped 7-day growth, family dummies
(incl. 'Other', 7 dummies), λ=10, IRLS, deterministic. Peer-share: ageBand
0.5, alpha 5 (unchanged from v4.2).

| odds model | LOO Brier | WF50 Brier / called-right | WF50 leak-free Brier / called-right |
|---|---|---|---|
| peer-share (v4.2) | 0.220 | 0.239 / 55.7% | 0.296 / 42.7% |
| logistic alone | 0.206 | 0.200 / — | — |
| **blend (v5)** | **0.209** | **0.210 / 70.6%** | **0.223 / 66.6%** |

The blend beats peer-share on Brier AND called-right in BOTH walk-forward
splits under BOTH conventions (board full-pool and leak-free); called-right
≥65% in all four WF evaluations. Adoption rule satisfied. WF60 (exp3):
board 0.209/70.2%, leak-free 0.226/69.4%.

Board odds changed: Steakhouse 60.9%→53.5%, Gauntlet 73.7%→57.6%,
Veda 45.5%→47.9%; odds range 14.1%–85.4%. Verdicts: FARM 12→10,
MARGINAL 59→51, SKIP 127→137.

Judge `reason` strings are NOT available during dev: per
`competition.yaml` line 289 they are published only in the final kit's
judge-heat record after finalization. Verified 27 Nov via `curl` to
`/api/submissions/01a20822…/status` (HTTP 200): only check reasons, no
match/margin/verdict fields. Leaderboard JSON has no per-match reasons either.

## 2. Value model — KEEP v4.2; shrinkage REJECTED three ways

Unchanged: log(mcap/TVL) ridge λ=1 on size + size×chains. LOO ×3.02,
WF ×2.74 (flat ×5.29), WF40 ×2.70, WF60 ×2.83.

- (a) Post-hoc shrink interaction by 0.5 bootstrap SE: WF improves
  (2.74→2.32, 40%→2.29, 60%→2.33) BUT LOO worsens 3.02→3.29, worse than
  size-only 3.22 — fails both-hold-outs rule.
- (b) Joint ridge refit, larger penalty on the standardised interaction
  column: no WF gain at any λ (WF50 2.74–2.78), LOO worsens.
- (c) Constrained refit (interaction fixed at shrunk value, intercept+size
  re-fit): WF50 2.74→2.69 but WF40 worsens 2.70→2.90 — fails robustness gate.
- Mechanism: the interaction coefficient flips sign across halves (early-half
  fit +0.121, late-half fit −0.107; pooled +0.093, bootstrap SE ±0.054).
  The failed shrink IS shown in the evidence table ("Size × chains, shrunk",
  LOO ×3.29 / WF ×2.32) with the reason in the self-critique.

Consequence, reported honestly: **top row stays $92.2M** (target ≤$70M NOT
reached) and **total stays $1,999,318,491** (target band $0.9–1.5B NOT
reached). No defensible method found; v4.2 already showed band-calibration
points UP ($2.14B) and flat median gives $4.04B.

## 3. Evidence section tightened: 14 rows → 8 (value) + 6 (odds) + 3 (range)

Compact table: Flat median · Log TVL size curve · Size curve × chain count ·
Main effects (5 terms) as range ×3.11–×3.28 / ×2.94–×3.47 · Interactions
(4 terms) as range ×2.91–×3.65 / ×2.73–×6.02 · Size × chains, shrunk
(×3.29/×2.32) · Growth, permuted control · Chains, permuted control.
Odds table 6 rows: Base rate 0.250/0.321 · TVL band only 0.253/0.264 ·
TVL band + family 0.252/0.255 · Peer-share odds 0.220/0.239 · Logistic
features 0.206/0.200 · Blend 0.209/0.210 (kept). Range table unchanged
(49.5%/50% P25–P75; 78.9%/68.8% P10–P90). Dropped term names are NOT lost:
named in the self-critique (detail view + "Does it hold…" rail) and in full
here. Dashboard renderer supports `looLabel`/`wfLabel` for grouped rows.

## 4. Dashboard — 12 board rows above the fold (was 8)

Third tightening round: board font 11px/line-height 1.35, LOO/WF headers,
short thead (AGE, IMPLIED · P25–P75, VERDICT · NET, NET/HOUR, PLAN), short
KPI labels/subtitles, short verify strip, short evidence h3 titles, ev-grid
`1.35fr 1fr 0.95fr`. Screenshot 1-board.png: rows 1–11 fully visible, row 12
partial — target ≥10 met (R1 shows 13). 300px thumbnail: no overlap/clipping.
README.md updated to v5 numbers (was stale v4: WF ×3.02, Brier 0.239,
6 FARM, total $2,005,460,555, checksum 55d48750). Badge URLs still point at
repo slug `token-launch-radar-v4` — v5 repo name undecided; parent to fix at
push time.

## 5. Verification — determinism, verify, screenshots, kit check

- `main.ts` runs ~7s. Two runs byte-identical: board.json sha
  `22472c856ae9484a88c6d4599f0a4abb9942983d534bb91fa0216e27cc028d74`
  (identical to v4.2's board hash — 0 implied-value diffs across all 198
  rows), data.js `d09a9251…`, dossier `cfe50175…`.
- `node scripts/verify.mjs` 8/8 on out/ and out2/ (both, after final edits).
- Screenshots (re-shot after final CSS/JS edits): 1-board.png 361.3 KB /
  153,976 text px; 2-detail.png 347.1 KB / 162,408 px; 3-filtered.png
  334.1 KB / 144,388 px — all >180 KB, text pixels >0.
- Local git repo initialised (was the v4.2 bundle blocker): commit
  `54308ee` (radar-v5), then `5f1353d` (LICENSE SPDX line). Identity
  `seno-angga <angga@example.invalid>` (same as Flight v3 local commits).
  `.gitignore` excludes `out/` and `out2/`. NOT pushed.
- Kit check (kit58, no transcripts): 4 pass (competition_open, snapshot
  21 files / 2,726,006 bytes within caps, license_osi, entrypoint node22),
  1 fail (transcripts_present — expected, no transcripts given), 14 skip,
  5 at-submission (repo_public, repo_owner, repo_created_after_open,
  commit_in_repo, duplicate_snapshot). The license_osi fail was fixed in
  this round: LICENSE had no `SPDX-License-Identifier:` line; added
  `SPDX-License-Identifier: MIT` and committed (`5f1353d`).
- Bundle --dry-run (two `--session` + `--muse-usage`, per the 27 Nov 09:23
  rule): 52 Muse app sessions discovered; full output saved to
  `~/workspace/goals/token-radar-make-fun-entry/hidden_files/bundle-dryrun-v5.txt`.
  Key sessions: v5 coordinator `c8150bda` (85 turns, 305 lines kept),
  parent `9aa71e01` (61 turns, 225 lines), v4.2 coordinator `1ed4b19d`
  (61 turns, 238 lines), v4 coordinator `e2ea7f5c` (42 turns, 157 lines),
  v4 model `957c9504` (62 turns, 218 lines), v4 dashboard `74b22e9f`
  (78 turns, 286 lines), plus ~45 small sessions that wrote files the build
  read (memory, skills, goal status) — and the giant main-agent session
  `1b065203` (1542 turns, 5837 lines kept), whose prompt became the run
  record's prompt. Usage file:
  `~/workspace/makefun/token-radar-01-muse-usage.jsonl` (3 rows, parent only
  — see below). Dry-run: nothing written.
- `.jsonl` locations (all under `/home/hatch/agents/agent-<id>/sessions/<id>.jsonl`):
  v5 coordinator
  `/home/hatch/agents/agent-c8150bda-e74d-4bc1-881b-2bd14ce05c4f/sessions/c8150bda-e74d-4bc1-881b-2bd14ce05c4f.jsonl`
  (898,365 bytes); parent
  `/home/hatch/agents/agent-9aa71e01-d026-4f9e-b8cc-8fddc634fc7f/sessions/9aa71e01-d026-4f9e-b8cc-8fddc634fc7f.jsonl`
  (656,073 bytes). This resolves the v4 bundle_gap (locations were never
  found) — the pattern is `~/agents/agent-<session-id>/sessions/<session-id>.jsonl`.

## 6. Bundle gaps the parent must close before the real bundle

- **Usage rows: 0 attached to 51 of 52 sessions.** The `muse.db` SELECT
  (kit help, `--muse-usage` §1) returned only 3 rows, all for the parent
  agent; ZERO rows for my coordinator session `c8150bda` and for the other
  50 sessions. Muse writes a message's usage row when the message is
  delivered, so a still-running session has none yet. After this report is
  delivered (my turn ends), the parent must re-run the SELECT with EVERY
  discovered session's agent_id (52 ids, first line of each file names it)
  and re-bundle — the kit help says exactly this. My own row will exist
  only after I complete.
- **Run record missing (real bundle refuses without them):** MCP servers
  (name each with `--mcp`, or `--mcp none`) and agent facts
  (`--harness-version`, `--provider`, `--effort`). The model in the usage
  rows is `ipnext/avocado-5.17-v2`; harness is Muse app.
- **Run record prompt is wrong:** it picked the typed prompt from session
  `1b065203` ("Lu gak tnya di DC cara dapetin role…") — an unrelated
  main-agent session that wrote files the build read. The real bundle needs
  `--prompt-file` with the actual v5 task prompt.
- **52 sessions is far more than the build's own sessions.** Most are
  small sessions that wrote a memory/skill/goal file the build read. The
  parent should decide whether to prune (e.g. `--no-family`,
  `--session-id`) or accept the bundle as-is; pruning risks losing the
  thinking_reproduces share, accepting risks a bloated, noisy bundle.

## 7. Shadow Judge vs R1/R2/R3 — NOT 3-0, v5 NOT submittable as a Top-10 lock

Compared side-by-side (server artifacts vs our latest screenshots):

| | R1 kiencx | R2 kevin | R3 nyx77 | ours v5 |
|---|---|---|---|---|
| WF miss | ×2.53 | ×2.26 | ×3.21 | ×2.74 |
| LOO miss | ×3.33 | ×2.99 | — | ×3.02 |
| odds Brier | 0.215 | 0.240 | — | **0.210** |
| called-right | 86% | — | 70% | 70.6% |
| top row | $68.7M | $30.3M | $27.6M | $92.2M |
| total implied | $1.52B | $910M | $1.13B | $2.00B |
| worth farming | 14 | 36 | 12 | 10 |
| range honesty | 57%/76% | 59%/73% | 45%/74% | 49.5%/68.8% |
| board rows above fold | 13 | 9* | 10 | 12 |

\* R2 shows an expanded inline farm plan, so fewer rows fit.

- **vs R1: R1 wins.** We win only LOO (3.02 vs 3.33) and Brier (0.210 vs
  0.215). R1 wins WF, called-right (+15.4pp), top row, total, worth
  farming, range honesty, rows above fold.
- **vs R2: R2 wins.** We win only Brier (0.210 vs 0.240). R2 wins WF
  (2.26), top row, total, worth farming (36), range honesty.
- **vs R3: roughly a draw.** We win WF (2.74 vs 3.21) and rows above fold
  (12 vs 10); called-right tied (70.6% vs 70%); R3 wins top row, total,
  worth farming, P10–P90 range honesty.
- First impression (2s): R1 still looks denser/more terminal-like; ours is
  now structurally identical (dark terminal, KPI strip, accounting, evidence,
  board) and close, but R1's evidence section is tighter and its board shows
  13 rows to our 12.

**Verdict: v5 closes two gaps (Brier now beats R1/R2; 12 rows above fold)
but does NOT reach 3-0. A v6 round is needed.** Concrete v6 hypotheses,
in order: (a) value model without the interaction but with the category
effect (R1-style: size + category, no interaction) — v4 size-only had top
$69.7M but WF 3.02; test whether size + category keeps WF ≤2.74 while
cooling the top; (b) R1-style survival odds for called-right (their odds
run 77–91% with 86% called-right vs our 43–61% / 70.6%); (c) recalibrate
the range factors to hit stated coverage in both hold-outs (P10–P90 WF is
68.8% vs stated 80%).

## 8. v5 session info (for transcript bundling)

- My subagent session id: `c8150bda-e74d-4bc1-881b-2bd14ce05c4f`
  (parent label `c0c640a5-9b72-6c44-3770-fca9fc76d4b6`; parent agent id
  `9aa71e01-d026-4f9e-b8cc-8fddc634fc7f`).
- Session `.jsonl` paths: see §5 above (both found under
  `~/agents/agent-<id>/sessions/`).
- Usage file: `~/workspace/makefun/token-radar-01-muse-usage.jsonl`
  (3 rows, parent only — re-run the SELECT after this turn is delivered).
- I did not push to GitHub, submit, open Gmail, or delete any repo, per
  the task. I did use the browser only via `browser.search`/`browser.open`
  (public API + page text); no live-browser session was opened.
