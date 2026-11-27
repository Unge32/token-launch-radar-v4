# Judge Rubric — Decoded (token-radar-01)
**Ditulis:** 27 Nov 2026 ~08:15 WIB · **Sumber:** `competition.yaml` kit (mekanik juri +
kalibrasi anchor/ladder) + artefak server Rank 1–3 + status entri kita.
**Juri:** superbot, reasoning effort high, pairwise dua-dua, margin 1–5, tiap pasangan di
kedua urutan; peringkat by win rate. Juri membaca **screenshots dulu, lalu teks sumber
dashboard (cap 65.536 byte)**. Screenshot = permukaan penjurian utama.

## Kalibrasi resmi (competition.yaml) — seberapa jauh jurang kita
Fitted strengths, weakest first: **1-weak 0,014 · 2-plain 0,593 · 3-mid 0,782 ·
4-strong 1,081 · r1 1,565 · r2 2,310 · r3 3,253**. Adjacent win prob ~0,57–0,60.
Starter kit = 2-plain (0,593). Poised Echo kita (rate 0,897, rank 5602) secara visual
masih satu keluarga dengan 2-plain. Target build baru: **setara r3 (3,253)** — bukan
sekadar "lebih baik dari v3".

## Urutan bobot juri (competition.yaml, "The winner's use")
1. **Coverage + stated value model** — board lengkap (watchlist 40/40, 758 ter-accounting),
   model dinyatakan + difit dari snapshot, BUKAN tabel TVL.
2. **Concrete farm plans** — langkah farm berbiaya, konkret, per protokol.
3. **The page itself** — dashboard yang enak dipakai: board, detail tiap protokol, filter.
4. **Kejujuran angka** — implied value adalah klaim entri sendiri; "records no token",
   bukan "has none". Range & odds harus terukur, bukan klaim.

## Kriteria Wajib Lolos Juri (yang selalu dipuji di Top 3)
1. **KPI strip 6 kartu di atas:** out-of-sample miss (LOO + walk-forward) vs baseline flat ·
   range honesty % · token odds Brier vs base rate · terms survived (kept/dropped) ·
   worth farming X of N · watchlist 40/40.
2. **Protocol accounting 758/758:** setiap protokol snapshot tepat satu grup; bar + legenda.
3. **Strip verifikasi:** board.json = tabel yang tampil; ranks 1–N berurutan; total = jumlah;
   checksum; watchlist 40/40 — semua dengan centang.
4. **3 tabel evidence out-of-sample:** (a) value model LOO + walk-forward per term
   (kept / tested, not kept / must not help); (b) token odds Brier per term;
   (c) range honesty (share of real caps di dalam P25–P75 / P10–P90 yang tercetak).
5. **Board 10–11 kolom:** TVL, 7D, no-token age, token odds (bar), if-launched,
   implied + P25–P75, verdict net-of-fees $, net/hour, farm plan.
6. **Farm verdicts berbiaya:** $ net of fees + $/jam; bukan bucket tanpa angka.
7. **Detail view per protokol:** farm plan inline (WHEN / STEP / COST / TIME + Budget)
   atau rail penjelasan "how a row is priced".
8. **Filter nyata:** chips tier + watchlist/off-list/early + slider deposit/drop-share/horizon
   + search + dropdown + CSV/JSON.
9. **Self-critique tertulis:** kelemahan model diakui di dashboard (range terlalu sempit,
   term yang dibuang, odds = propensity cross-section bukan ramalan).
10. **Determinisme + integritas:** 2 run byte-identik; checksum tercetak; dossier cocok.

## Pemicu Kalah Instan (Auto-Lose Triggers)
- **Tabel putih polos / mirip starter (2-plain).** Itulah Poised Echo — dan ia rank 5602.
- Implied value tanpa bukti fit (multiple tanpa LOO/walk-forward, tanpa baseline).
- Odds tanpa Brier / tanpa hold-out — apalagi odds kategori yang menghukum satu kategori
  sampai ~2% sementara peers-nya 85% (Steakhouse Financial).
- Farm plan tanpa biaya/waktu — langkah generik "buat wallet, deposit, tunggu".
- Tanpa P25–P75 / tanpa range honesty — juri tidak bisa menilai kejujuran angka.
- Tanpa accounting 758 — juri tidak tahu protokol yang dibuang ke mana.
- Klaim absolut ("has no token", "will launch") — yang benar "records no token".
- Screenshot blank / tipis / teks terpotong di 300px thumbnail.
- Judul generik tanpa angka fit ("Token Launch Radar" doang — bandingkan judul R1/R2
  yang memuat hasil fit di judulnya).

## Shadow Judge Gate (sebelum submit — WAJIB)
Bandingkan screenshot board baru vs artefak server R1/R2/R3 (tersimpan di
`~/workspace/goals/token-radar-make-fun-entry/hidden_files/intel-artifacts/`):
a) First impression 2 detik: apakah lebih profesional & lebih kaya informasi dari R1?
b) Semua teks/angka/label terbaca tanpa 1 piksel bertabrakan, di 1024px DAN 300px?
c) Apakah setiap angka di dashboard punya bukti (fit/hold-out/Brier) di halaman yang sama?
**Submit hanya kalau 3–0 vs R1.** Kalau masih kalah kelas → rombak, jangan bakar kuota.
Kuota saat ini: day 5/5 tersisa, hard 36/40 tersisa, can_submit true (cek 27 Nov 08:00).

## Fakta live (27 Nov 08:00 WIB, via API)
- Rank 1 kiencx 0,966767 · Rank 2 kevin 0,966767 · Rank 3 nyx77 0,964424 (semua 20-0-0).
- Rank 100: 0,953929. Garis screen top-40 ≈ 0,956.
- Kita (Poised Echo): rank 5602, 0,897299, 12-0-0. Gate 7/7 lolos — kekalahan kita BUKAN
  gate, melainkan duel juri: visual + bukti model + verdict berbiaya.
- Wallet Solana 599Lxwa… TERHUBUNG (account_wallet pass) — tidak ada aksi dari Angga.
- Escrow terbuka, program sHC7T46CaBxEdRZjZCVX5D1o9cyomsr4oUA1bHH2MDd.
