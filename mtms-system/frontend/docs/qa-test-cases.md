# Kes Ujian QA MTMS (Fasa 1–4)

1. **Auth & Facility Sync:** Log masuk sebagai `admin` / `Admin@123`, tukar nama klinik di Tetapan Sistem → Profil Fasiliti, log keluar dan sahkan `LoginPage` memaparkan nama klinik terkini.
2. **DOT Missed-Dose Guardrails:** Muat Data Demo; uji pesakit tertinggal 3 hari (`80mg -> 40mg`), tertinggal 4 hari (disekat untuk bukan doktor, override oleh MO/Admin), tertinggal ≥ 5 hari (sekatan penuh), dan sekatan pendispensan berganda pada hari yang sama.
3. **DBB & Akta Racun 1952:** Uji pesakit preskripsi tamat (`120mg`) dikunci secara automatik daripada DBB; uji Mod Ramadan & Split-Dose serta label botol dengan amaran `RACUN TERKAWAL — JAUHI DARI KANAK-KANAK`.
4. **Lejar Psikotropik (Lamp. 22):** Sahkan entri `MASUK` berwarna merah dan `KELUAR` berwarna hitam, tiada butang padam, dan ujian *Check & Found* memerlukan alasan apabila terdapat selisih.
5. **Saringan & Reten:** Sahkan LFT auto-status (`Pending`, `Abnormal`, `Normal`, `Done Screening Yearly`), 5-Strip urin, dan eksport CSV/Cetak PDF Lampiran 24A & 24B.
