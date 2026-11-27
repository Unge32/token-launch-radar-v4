# DASHBOARD REPORT — token-radar-01

**Status: FINAL (real data).** Screenshots below were taken against the real
`out/data.js` (model radar-v4, md5 `e105b04f28575049d9082be7961420aa`, regenerated
twice by `main.ts` with byte-identical output). An earlier stub-data pass
(`/tmp/radar-stub-data.js`, generator `/tmp/make_stub.py`) was used only to build
and debug the dashboard while the model-builder was still fitting; no stub
screenshot is handed in as final.

## Files written (from scratch, no copied code)

| File | Bytes |
|---|---|
| `dashboard/index.html` | 3,555 |
| `dashboard/app.css` | 6,863 |
| `dashboard/app.js` | 13,159 |
| **Total source (cap 60,000)** | **23,577** |
| `dashboard/fonts/DejaVuSans.ttf` | 759,720 (bundled, libre) |
| `dashboard/fonts/DejaVuSans-Bold.ttf` | 708,920 (bundled, libre) |
| `scripts/shot.mjs` | ~2,400 |
| `scripts/textpixels.mjs` | 3,745 |

Zero `http://` / `https://` in any HTML attribute, CSS, or JS import (verified by grep).
Text is English; board rows say "records no token" (live-table note + footer), never
"has no token".

## What the dashboard contains

- Header: `data.title` + "DefiLlama snapshot {as_of} · model {model_version} · 758 protocols read · no network".
- 6 KPI cards (walk-forward miss vs flat + LOO; range honesty; Brier vs base; terms
  survived; worth farming — recomputed live from the sliders; watchlist 40/40).
- Protocol-accounting bar (10 groups, legend with counts, sums to 758) + green verify
  strip (rows recomputed, ranks in order, totals, checksum, watchlist 40/40, ledger 758/758).
- 3 evidence tables (value LOO+walk-forward per term; odds Brier per term; range honesty)
  + fit note. Evidence headers take the traded-token count from the accounting data.
- Filter bar: chips All / Farm / Marginal / Skip / Watchlist / Early / Off-list
  (off-list = not watchlist AND not early, from `rows[].watchlist` / `rows[].early`),
  sliders Deposit $100–$10,000 (default $1,000), Drop share 1–20% (default 7%),
  Horizon 4–52 wk (default 12), search name/chain/category, category + chain dropdowns,
  Reset / CSV / JSON (filtered download), counter "N of 198 rows · $X TVL · $Y implied".
- Board, 11 columns: #, Protocol (+WATCHLIST/EARLY/OFF-LIST badge, category · chains),
  TVL, 7D, No-token age, Token odds (bar %), If it launches, Implied value + P25–P75,
  Verdict + net of fees, Net/hour, Farm plan. Row click opens an inline detail:
  full farm plan (WHEN / STEP / COST / TIME) + Budget + expected drop + net + $/hour
  + "How a row is priced" + self-critique. Deep links: `?detail=<slug>`, `?filter=farm`.
- Bottom rails: "Does it hold on tokens it never saw?" / "How a row is priced" /
  "Size curve" + live-token table ("Token trades — priced comp, never mixed into the board").

## Live recompute (sliders) — verdict rule per model-builder, single source of truth

```
drop = implied × drop_share × odds/100 × deposit / TVL
net  = drop − fees            ($/hour = net / plan-hours, hours scaled by horizon/12)
FARM     iff net > 0 AND net/hour >= $5
MARGINAL iff net > 0 (but net/hour < $5)
SKIP     iff net <= 0
```

At defaults (deposit $1,000, drop share 7%, horizon 12 wk) the live recompute gives
**FARM 6 / MARGINAL 66 / SKIP 126 — exactly the stored verdicts in `data.js`
(198/198 agreement) and exactly `kpi.worth_farming` = 6.** The earlier `$1`-threshold
build (63 FARM) was wrong and is superseded; the `$20`-threshold build agreed with
the stored verdicts at defaults only because every plan is 4.0 h (net ≥ $20 ⟺
net/hour ≥ $5 at 4 h) — the new rule is the correct general form and also agrees
when the horizon slider changes plan hours.

## Schema notes (verified against real `data.js`)

- `verify.total` (2005460555) and `verify.ledger` (758) are NUMBERs; the formatter
  handles numbers (`m()` → "$2.01B", ledger via string concat) — no `$NaN` rendered.
- `verify.watchlist` is the string "40 of 40"; the strip prints its own literal
  "watchlist 40 of 40 ranked" and does not interpolate that field.
- One row has `change_7d: null` in `board.json`; `data.js` writes `0` for it, and
  `data.js` contains zero null `change_7d` values in `rows` and `live` — no
  `.toFixed` on null anywhere on the rendered path. KPI range/odds values arrive as
  floats (49.474 / 78.947 / 55.728) and are `Math.round`ed for display.
- Real model numbers shown: LOO miss ×3.22, walk-forward ×3.02 vs ×5.29 flat,
  Brier 0.239 vs 0.321 base, 56% called right, terms 1 of 6 · 1 of 3, range
  honesty 50% · 79%, total implied $2.01B, total TVL $16.18B, checksum `55d48750`.

## Regeneration (dossier embeds dashboard source)

`main.ts` was run twice after the final dashboard edits (deterministic: `data.js`
md5 `e105b04f…` identical on both runs; "worth farming 6 of 198"):

```
MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json>   # rebuilds out/data.js, out/dashboard, out/dossier.json
node scripts/shot.mjs                                        # out/ -> screenshots/ (board, detail, filtered)
node scripts/textpixels.mjs screenshots/*.png
MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json>   # 2nd run: dossier embeds the FINAL screenshots
```

`out/dossier.json` verified after the 2nd run: schema `makefun/dossier/v1`, images
1-board.png 316 KB / 2-detail.png 329 KB / 3-filtered.png 323 KB (identical md5
to `screenshots/`), text 23,925 bytes (cap 65,536), and the dossier text contains
the new verdict rule. `out/screenshots/` md5-identical to `screenshots/`.

## Screenshots (real data, 1280×1024, one Chromium instance at a time)

| File | Size | Text pixels (`textpixels.mjs`) |
|---|---|---|
| `screenshots/1-board.png` | 323,797 B (316.2 KB) | 141,216 |
| `screenshots/2-detail.png` | 337,352 B (329.4 KB) | 152,618 |
| `screenshots/3-filtered.png` | 331,123 B (323.4 KB) | 144,900 |

`textpixels.mjs` exit 0 for all three (each >180 KB, text pixels > 0).
Background detected as rgb(0,17,17) — the dark terminal base.

## Readability issues found & fixed

1. **7D values showed −899% / −1431% (stub only)** — the stub multiplied `change_7d`
   by 100, but the snapshot already stores it in percent units (median −8.23).
   Fixed in the stub generator; the dashboard displays `change_7d` as-is.
2. **Chain lists exploded row height** (up to 176 chains per protocol; Aave V3's row
   was ~90px tall, only 3 rows visible). Display now truncates to 3 chains + "+N".
   Search still matches the full chain list.
3. **Filter bar wrapped to two lines** (JSON button + counter orphaned). Counter moved
   to the chips row; slider/search/select widths trimmed. All controls now fit one row
   at 1280px (7 rows visible in 1024px height).
4. **Farm-plan cell wrapped mid-token** ("$0.37 · 3.0" / "h"). Now two clean lines:
   "7 steps" / "$6.50·4.0h".
5. **Self-critique sentence was self-contradictory (stub text).** Rewritten plainly;
   real `self_critique` from the model is used now.
6. **Evidence headers said "N traded tokens" literally.** Now filled from the
   accounting "Token trades" count (128 in real data).
7. **Detail-view CSS bug (found on real data):** a `.detail td:nth-child()` nowrap
   rule also matched the outer detail `<td>`, inheriting nowrap into the whole
   detail pane and pushing "How a row is priced" off-screen right. Scoped the rule
   to `.detail table td` — re-shot and verified.
8. **`shot.mjs` false-OK (found on real data):** it reported OK when Chrome failed
   because it only checked the old file still existed. It now deletes each target
   first and requires a fresh file >10 KB plus `chrome_exit=0`.

Verified below the fold with a 1280×12000 capture (stub pass): all 198 rows render,
rails (3 boxes) render, live-token table renders, footer renders, no horizontal
overflow at 1024px width. Final real-data board/detail/filtered shots eyeballed at
full size and at thumbnail scale: no clipped text, no overlapping pixels.
