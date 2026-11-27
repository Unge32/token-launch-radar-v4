[![make.fun](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?ref=wrck3kk7)
[![rank](https://make.fun/badge/token-radar-01/Unge32/token-launch-radar-v4/rank.svg)](https://make.fun/bounty/token-radar-01?ref=wrck3kk7)
[![reward](https://make.fun/badge/token-radar-01/Unge32/token-launch-radar-v4/reward.svg)](https://make.fun/bounty/token-radar-01?ref=wrck3kk7)

# Launch Radar: value terms fitted and tested held-out twice — walk-forward miss ×2.74 vs ×5.29 flat, token odds Brier 0.210 vs 0.321, costed farm verdicts in $/hour

A token launch radar for make.fun's **token-radar-01** bounty ($1,325 in USDC on Solana).
It reads a sealed DefiLlama snapshot of 758 protocols, ranks the 198 pre-token
protocols by what their launch would be worth, and shows a reader how to farm
each one — with the cost and the hourly rate of every plan printed on the row.

## What it proves, on the page

- **Value model, fitted and tested twice.** `log(mcap/TVL)` is fitted on the
  95 traded tokens in the snapshot and tested leave-one-out **and**
  walk-forward (tokens listed earlier price those listed later). Only the
  log-TVL size curve and its interaction with chain count survived both tests:
  typical miss **×3.02 leave-one-out / ×2.74 walk-forward**, against a flat
  median multiple of ×5.00 / ×5.29. Family, category, 7-day growth, age and
  chain count were all tested and dropped in front of the reader, as were the
  size × age, size × growth and age × growth interactions; two permuted
  controls do not help. Fitted:
  `log(mcap/TVL) = −1.12 − 0.70·(log TVL − 17) + 0.09·(log TVL − 17)·log(chains)`.
  Shrinking the interaction half a bootstrap standard error toward zero was
  tried and rejected in front of the reader: it improves every walk-forward
  split but costs leave-one-out (×3.02 → ×3.29), so the unshrunk fit stands.
- **Token odds: a blend, not one view.** Odds are half a logistic feature
  model (log TVL, log age and its square, their interaction, log chains,
  7-day growth, family) and half the shrunk share of peers in the same TVL
  band, age band and category family that record a token. Brier **0.209
  leave-one-out / 0.210 walk-forward** vs a base rate of 0.250 / 0.321, on
  645 listed peers; **70.6% of later peers called right** (66.6% when scored
  leakage-free, peers and fit from the early half only). The peer-share model
  alone scores 0.220 / 0.239 and the logistic alone 0.206 / 0.200 — the blend
  beats the peer model on Brier and called-right in both walk-forward splits.
- **Ranges that say how honest they are.** Every row prints P25–P75
  (P10–P90 in the evidence table). The factors are the percentiles of the
  pooled leave-one-out and walk-forward residuals. The printed P25–P75 range
  holds 48.4% of real caps leave-one-out (52.1% walk-forward) against a
  stated 50%; P10–P90 holds 81.1% / 75.0% against a stated 80% — still a
  little too narrow at the tails walk-forward, printed as measured.
- **Farm verdicts in dollars, not buckets.** Each row's plan is costed:
  expected drop = implied value × 7% × token odds × $1,000 deposit / TVL,
  minus the gas of its 7 steps. Net of fees and net per hour are printed;
  **10 of 198** clear $5 an hour (FARM), 51 are MARGINAL, 137 SKIP.
- **Coverage, accounted.** All 758 snapshot protocols sit in exactly one
  group: 40 ranked watchlist + 158 ranked early + 128 token trades +
  288 token recorded with no usable cap + 9 wrapped/staked by name +
  26 bridge + 19 liquid staking/restaking + 42 exchange + 11 versioned +
  37 pre-token left out. The verification strip recomputes the board from
  `board.json` in the page: ranks 1–198 in order, values never rise, totals
  equal $1,999,318,491, checksum `d2a56c82`, watchlist 40 of 40.

A protocol is always said to **record no token**, never to have none: the
snapshot is DefiLlama's record, not proof.

## Run it

Node 22, standard library only, no install, no network:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <kit>/input/snapshot.json
```

That writes `out/board.json` (198 rows), `out/data.js` (the dashboard's
dataset), `out/dashboard/` (the static page), `out/screenshots/` (board,
detail, filtered) and `out/dossier.json`. Two runs produce byte-identical
output. `node scripts/verify.mjs --out out` checks the seven gate rows plus
internal consistency; `node scripts/shot.mjs` retakes the three screenshots
with headless Chromium; `node scripts/textpixels.mjs` fails hard when a
screenshot holds no text pixels.

## Layout

- `main.ts` — entrypoint: reads the snapshot, writes the board, data,
  dashboard, screenshots and dossier.
- `lib/model.ts` — the whole model: value fit + hold-outs, token odds
  (logistic + peer-share blend), farm plans, board, accounting, `data.js`.
- `dashboard/` — the static page (`index.html`, `app.css`, `app.js`) plus
  bundled DejaVu fonts in `fonts/`; it renders with no network.
- `vendor/makefun-board.ts` — make.fun's dossier library, vendored
  byte-for-byte from the kit.
- `scripts/` — `verify.mjs` (gate + consistency), `shot.mjs` (screenshots),
  `textpixels.mjs` (anti-blank check).

## Self-critique

The P25–P75 range holds 48.4% of real caps leave-one-out (52.1%
walk-forward) against a stated 50%, and the P10–P90 range holds 81.1%
(75.0% walk-forward) against a stated 80% — the printed range is still a
little too narrow at the tails walk-forward. The factors are the percentiles
of the pooled leave-one-out and walk-forward residuals. Family, category, growth, age and chain count did
not survive either hold-out, so they do not move a row. The value model's
top row ($92.2M) and total ($2.00B) sit above the guide band, and no honest
shrinkage moves them: shrinking the interaction costs leave-one-out, and its
coefficient flips sign across halves. Token odds are a propensity from the
peers' cross-section, not a forecast of when a token launches.

<sub>Entered on [make.fun](https://make.fun/?ref=wrck3kk7&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
