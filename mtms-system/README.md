# MTMS — Sistem Pengurusan Rawatan Methadone (KKM)

Sistem Pengurusan Rawatan Terapi Gantian Methadone (MTMS) berpandukan **SOP Rawatan Methadone Kementerian Kesihatan Malaysia (Edisi ke-2, Mei 2016)** dan **Akta Racun 1952**.

## Modul Teras (Fasa 1–4)
1. **Fasa 1 — Asas, RBAC, Pendaftaran Pesakit & Kaunter DOT:**
   - Pengesahan staf mengikut 4 peranan RBAC (`Admin`, `Pegawai Perubatan`, `Pegawai Farmasi`, `PPP / Jururawat`).
   - Penyegerakan profil klinik secara langsung (`FacilityContext` -> `LoginPage`, `TopHeader`, cetakan rasmi).
   - Kawalan SOP dos tertinggal (`0–2h` selamat, `3h` pengurangan dos automatik, `4h` sekatan bukan doktor + override, `≥ 5h` sekatan penuh re-induksi) & sekatan pendispensan berganda.
2. **Fasa 2 — Dos Bawa Balik (DBB) & Lejar Psikotropik (Lampiran 22):**
   - Senarai Semak Kestabilan (Lampiran 12), Kontrak DBB (Lampiran 13), sekatan automatik jika preskripsi tamat tempoh, Mod Ramadan & Split-Dose, serta Label Botol Akta Racun 1952.
   - Lejar Psikotropik Dakwat Merah (`MASUK`) & Dakwat Hitam (`KELUAR`), tiada pemadaman rekod (hanya Catatan Pindaan bertarikh), dan pengesahan harian *Check & Found*.
3. **Fasa 3 — Saringan & Makmal:**
   - Ujian Urin 5-Strip (Lampiran 11: Heroin, THC, Benzo, Meth, Amp) dengan peringatan bukan punitif.
   - Penilaian LFT automatik (`Normal`, `Abnormal`, `Pending`, `Done Screening Yearly`), saringan HIV/Hep B/Hep C/TB, pemantauan EKG QTc, dan penyegerakan jadual fasa rawatan (`Induksi`, `Pentitratan`, `Pengekalan`).
4. **Fasa 4 — Reten Bulanan, Insiden, Dokumen Rasmi & Log Audit:**
   - Reten Bulanan Lampiran 24A & 24B (Cetak/PDF & Eksport CSV) + peringatan 1–5 haribulan.
   - Borang Notifikasi Insiden (Lampiran 26), Kad ID (Lampiran 7), Surat Rujukan Perpindahan (Lampiran 27), Surat Perjalanan/Umrah/Haji (Lampiran 15, 16 & 18), serta Log Audit Sistem.

## Kelayakan Lalai Ujian Awal
- **Nama Pengguna:** `admin`
- **Kata Laluan:** `Admin@123`
