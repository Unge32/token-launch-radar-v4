# Benchmark Notes — token-radar-01 (FASE 0, sebelum build)
**Ditulis:** 27 Nov 2026 ~08:10 WIB · **Sumber:** API publik make.fun (bukan asumsi)
**Kompetisi:** token-radar-01 · 35.262 submission · deadline 14 Des 2026 17:00 WIB
**Entri kita yang live:** v3 'Poised Echo' `01a20822` — **rank 5602, rate 0,897299** [0,866–0,928], 12-0-0, 12 match.
**Garis screen top-40:** ~0,956 · **Rank 1:** 0,966767 · **Gap kita ke Rank 1:** 0,0695.

## KOREKSI INTEL AWAL (verifikasi artefak server, bukan kata-kata)
Intel awal bilang "Rank 1 dark-mode, Rank 2 & 3 tabel putih polos" — **SALAH SEPARUH**.
Fakta dari `artifact.webp` server (diunduh 27 Nov 08:00, tersimpan di
`~/workspace/goals/token-radar-make-fun-entry/hidden_files/intel-artifacts/`):
- **Rank 1, 2, 3 SEMUANYA dark-mode institutional terminal super padat.**
- Yang bertabel putih polos justru **ENTRI KITA SENDIRI (Poised Echo)**.
- Jadi celah visualnya bukan "Rank 2/3 putih" — melainkan kita yang tertinggal satu kelas visual.

## Top 3 (semua source_withheld, semua 20-0-0, 20 match — klaster seri di puncak)

| Rank | Handle | Judul | Rate | Interval |
|---|---|---|---|---|
| 1 | kiencx | Launch Radar v4: every value term fitted and tested held-out twice, token odds from the peers' record, integrity strip, costed farm verdicts | 0,966767 | [0,955–0,978] |
| 2 | kevin | Firstlight v2: every value term kept or dropped on two blind tests (walk-forward x2.26, leave-one-out x2.99), range honesty, costed farm verdicts in $/hour | 0,966767 | [0,955–0,978] |
| 3 | nyx77 | Launch Radar | 0,964424 | [0,952–0,976] |

Rank 4–10: 0,964424–0,962052. Rank 100 sudah 0,953929. Puncak adalah klaster seri —
pemenang ditentukan margin head-to-head, bukan lolos gate.

## a) Struktur Visual & Kepadatan Data
- **Layout 3 lapis (ketiganya sama):** (1) baris 6 kartu KPI di atas; (2) protocol-accounting
  bar + strip verifikasi hijau; (3) 3 tabel evidence out-of-sample; (4) filter bar;
  (5) board padat; (6) detail inline / rail kanan.
- **6 kartu KPI (R1):** out-of-sample miss ×2,53 vs ×4,37 flat · range honesty 57%·76% ·
  token odds Brier 0,215 vs 0,320 · terms survived 2 of 6 · 4 of 5 · worth farming 14 of 198 ·
  watchlist 40/40. (R2: ×2,26 / 59%·73% / Brier 0,240 / 3 of 7 · 4 of 5 / 36 of 192.
  R3: ×3,21 / 45% / 70% held out / 12 worth farming.)
- **Accounting bar:** SEMUA 758 protokol snapshot masuk tepat satu grup (ranked 198,
  token trades, no usable cap, bridge, liquid staking, exchange, versioned, wrapped…).
  R1: "all 758 snapshot protocols in exactly one group". Ini jawaban atas "coverage" juri.
- **Strip verifikasi hijau:** "this table = board.json: 198 of 198 rows recomputed here ✓
  ranks 1–198 in order, values never rise ✓ totals equal $1.521.754.662 ✓ checksum ✓
  watchlist 40 of 40 ranked ✓ ledger 758 of 758 protocols".
- **Board 10–11 kolom:** #, RANGE, PROTOCOL (+badge Watchlist/Off-list + kategori/rantai),
  TVL, 7D, NO-TOKEN AGE, TOKEN ODDS (bar %), IF IT LAUNCHES, IMPLIED VALUE **+ P25–P75**,
  VERDICT **net-of-fees $**, **NET / HOUR**. R2 + kolom FARM PLAN + baris detail inline
  (WHEN / STEP / COST / TIME + Budget) saat baris dibuka.
- **Filter:** chips All / Farm / Marginal / Skip / Watchlist / Off-list / Early + slider
  DEPOSIT (plan size) + DROP SHARE + HORIZON + search + dropdown kategori/rantai + CSV/JSON.
- **Nilai implied KONSERVATIF:** top R1 $68,7M · R2 $30,3M · R3 $27,6M; total R1 $1,52B,
  R2 $910M, R3 $1,13B. Bandingkan kita: top $138,4M (2–5x lebih besar) — multiple kita
  kepanasan (flat ×4,37 vs fitted walk-forward ×2,53).

## b) Tipografi & Keterbacaan
- Font sans kecil-padat (≈11–13px) tapi kontras tinggi di latar gelap pekat; angka tabular,
  hijau/merah hanya untuk 7D & verdict; badge pill kecil (WATCHLIST ungu, OFF-LIST oranye).
- Hierarki keras: KPI besar tebal → judul seksi huruf kapital kecil → tabel rapat zebra gelap.
- Nol teks terpotong di 1024px; semua kolom muat tanpa scroll horizontal.
- Artefak server 1024×1024 (R1/R2) / 1024×711 (R3), 102–150 KB — padat tapi terbaca.

## c) Kelengkapan Fitur & Edge-Case
- **Model difit + diuji 2x hold-out:** leave-one-out DAN walk-forward (tokens listed earlier
  price those listed later). Tiap term: kept / tested, not kept / must not help — lengkap
  dengan angka miss kedua tes. Istilah yang gagal DIBUANG di depan juri, bukan disembunyikan.
- **Token odds dengan Brier vs base rate** (R1 0,215 vs 0,320; R2 0,240 vs 0,359) + share
  called right (R1 86% walk-forward). Odds R1 untuk Steakhouse Financial **85%** —
  bandingkan odds kita 2,2% untuk protokol yang sama. Odds mereka survival-based
  (umur/no-token age), bukan category base-rate — model odds kita (regresi logistik +
  shrinkage kategori) menghukum Risk Curators sampai 2,6% dan itu KELIHATAN salah di mata juri.
- **Range honesty:** % caps riil di dalam P25–P75/P10–P90 yang tercetak (R1 57%/76%,
  R2 59%/73%, R3 45%/74%). R3 JUJUR menulis "the P25–P75 range every row prints is a
  little too narrow" — kejujuran yang justru menaikkan kredibilitas.
- **Farm verdicts berbiaya ($/jam):** net of fees + $/hour (R1 MARGINAL $15 / $4,36 per jam;
  SKIP −$28 / −$8,27). Bukan bucket kasar HIGH/MODERATE/LOW seperti kita.
- **Detail view:** R2 membuka farm plan inline per protokol (7 langkah + kapan + biaya +
  waktu + budget + expected drop). R3 rail kanan "Does it hold on tokens it never saw?"
  + "How a row is priced" + "Size curve" — dokumentasi model DI DALAM dashboard.
- **Edge-case:** 0 live comps / TVL ekstrem ditangani model (fit fallback) — standar gate.

## d) Standar Dokumentasi (README + 3 live badge)
- **Tidak terverifikasi untuk Top 3:** ketiganya `source_withheld: true`, repo tidak publik.
  Tidak ada yang bisa ditiru dari README mereka — dan tidak perlu: `repo_readme` kita
  SUDAH lolos (3 live badge make.fun terverifikasi di status v3). Pertahankan badge itu
  di repo baru; jangan buang waktu meniru README yang tak terlihat.

## e) Celah Pembeda (yang bisa kita buat lebih tajam)
1. **Odds survival-based, bukan category-shrunk.** R1 membuktikan Risk Curators bisa 85%.
   Odds harus menjawab "berapa lama peers tanpa token sebelum mencatat token", bukan
   "kategori ini berapa % bertoken". Brier < base rate di KEDUA hold-out wajib tampil.
2. **Multiple konservatif + range jujur.** Turunkan implied top ke kisaran R1–R3
   ($27–69M, total ~$0,9–1,5B) dan cetak P25–P75 dengan honesty % yang diukur —
   jangan klaim range 50–80% kalau ukurannya 45%.
3. **Verdict $/jam, bukan bucket.** Net-of-fees $ + $/jam per baris; farm plan inline
   dengan WHEN/COST/TIME/Budget seperti R2 — ini yang TIDAK dimiliki Poised Echo sama sekali.
4. **KPI strip 6 kartu + accounting bar 758 + strip checksum** di atas board — R1/R2/R3
   semua punya; kita hanya punya satu strip hijau tipis. Ini pembeda first-impression 2 detik.
5. **Self-critique tertulis.** Satu-dua kalimat jujur soal kelemahan model (range terlalu
   sempit / term yang dibuang) — R3 membuktikan juri menghargai kejujuran di atas klaim sempurna.
6. **Judul menjual angka fit, bukan nama.** "Launch Radar v4: every value term fitted and
   tested held-out twice…" — judul Top 3 adalah abstrak hasil, bukan merek. Ikuti pola itu.

## 5 perbedaan tertajam vs entri kita (Poised Echo)
1. Tema: mereka dark terminal padat; kita tabel putih polos (mirip anchor 2-plain kalibrasi,
   strength 0,593 — jurang ke r3 3,253).
2. Bukti model: mereka 3 tabel hold-out + Brier + range honesty; kita 1 strip teks
   (MedAPE/AUC tanpa tabel, tanpa Brier).
3. Odds: mereka 85% Steakhouse (survival); kita 2,2% (category-shrink) — juri melihat
   angka kita tidak masuk akal.
4. Verdict: mereka $ net + $/jam; kita bucket HIGH/MODERATE/LOW/CAPITAL HEAVY tanpa $/jam.
5. Detail: mereka farm plan inline berbiaya + rail penjelasan model; kita detail standar
   tanpa biaya per langkah.

## Keputusan
Build baru dari nol di folder ini (`token-radar-01`), dark-mode institutional terminal,
mengikuti pola pemenang di atas dengan model fit-ulang kita sendiri dari snapshot.
JANGAN meniru starter kit (anchor 2-plain) dan JANGAN menyalin kode repo lama (v1/v2/v3).
