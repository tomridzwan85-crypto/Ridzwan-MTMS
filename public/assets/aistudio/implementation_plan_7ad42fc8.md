# Pelan Penambahbaikan Menyeluruh Sistem Pengurusan Rawatan Methadone (MTMS KKM)

Analisis mendalam terhadap keseluruhan sistem sedia ada mengenal pasti empat jurang utama merangkumi kebergantungan simpanan pelayar tunggal tanpa penyegerakan pelbagai kaunter, ketiadaan sekatan wajib pemulangan botol kosong DBB serta amaran klinikal LFT/EKG di titik pendispensan, label Akta Racun 1952 yang belum bersiri bagi setiap botol, dan ketiadaan aliran pembatalan transaksi beraudit serta penjejakan lot batch FEFO pada Lejar Psikotropik. Pelan ini menyusun penambahbaikan secara berfasa mengikut keutamaan klinikal, keselamatan ubat terkawal, dan kesiapsiagaan operasi klinik KKM sebenar.

## Semakan Pengguna & Keputusan Kritikal

> [!IMPORTANT]
> Pelan ini dibina berdasarkan empat keputusan utama yang telah anda sahkan serta pematuhan SOP MTMS KKM Edisi ke-2 dan Akta Racun 1952:

- **Keputusan Disahkan 1 — Pendekatan Pelaksanaan:** Pelaksanaan dibahagikan kepada **4 Fasa Keutamaan** (bermula dengan infrastruktur pelayan berpusat & keselamatan, diikuti kawalan klinikal wajib di kaunter, pematuhan label bersiri & audit farmasi, dan ketahanan operasi).
- **Keputusan Disahkan 2 — Seni Bina Simpanan & Pelbagai Kaunter:** Peralihan penuh daripada simpanan pelayar tunggal kepada **pelayan berpusat untuk pelbagai kaunter klinik** dengan pangkalan data berterusan di pelayan dan penyegerakan masa nyata (`WebSocket`) supaya Bilik Pendaftaran, Bilik Pegawai Perubatan, Makmal Saringan, dan Kaunter Dispensi melihat keadaan yang sama serta-merta.
- **Keputusan Disahkan 3 — Penguatkuasaan Klinikal & DBB Wajib:** Kaunter Dispensi akan mewajibkan **pengesahan fizikal pemulangan botol kosong DBB** sebelum bekalan seterusnya dikeluarkan, serta memaparkan **amaran sekatan LFT abnormal teruk dan EKG QTc kritikal/luput** dengan keperluan pelepasan atau *override* beraudit oleh Pegawai Perubatan.
- **Keputusan Disahkan 4 — Label & Pembatalan Beraudit:** Sistem akan menjana **label bersiri individu bagi setiap botol DBB/Split Dose** dan menyediakan aliran **pembatalan transaksi (*void*) beraudit** yang melaras semula baki Lejar Psikotropik secara automatik tanpa memadam jejak sejarah.

---

## 1. Gambaran Keseluruhan & Dapatan Audit Sistem

### Ringkasan Audit Jurang Sedia Ada

1. **Infrastruktur Simpanan Tunggal & Kekurangan Keselamatan Akses:** Keseluruhan pangkalan data operasi masih tersimpan di dalam storan tempatan pelayar pada satu komputer sahaja. Keadaan ini mendedahkan rekod kepada had kapasiti pelayar, risiko kehilangan rekod jika cache pelayar dibersihkan, dan ketidakupayaan beberapa kaunter klinik berkongsi data serentak. Selain itu, pengesahan log masuk berlaku pada pihak klien berserta paparan kata laluan lalai pada skrin masuk.
2. **Lompong Kawalan Pemulangan Botol Kosong DBB:** Slip persetujuan dan tarikh jangka pulang sudah direkodkan, namun sistem belum menjejak status pemulangan sebenar (bilangan botol kosong dipulangkan, botol tertunggak, atau kehilangan) mahupun menghalang pengeluaran DBB seterusnya apabila botol terdahulu belum dipulangkan.
3. **Amaran LFT & EKG Tidak Dikuatkuasakan di Titik Pendispensan:** Penilaian LFT (termasuk keabnormalan teruk) dan EKG (`QTc > 500 ms` kritikal atau luput melebihi 365 hari bagi dos `> 100 mg`) wujud pada modul Saringan dan Papan Pemuka, tetapi tidak disalurkan sebagai amaran pengesahan wajib di Kaunter Dispensi ketika pembancuhan dos berlaku.
4. **Penjejakan Split Dose, Label Akta Racun & Pembatalan Tersilap:** Transaksi *Split Dose* belum menjejak pengeluaran berasingan botol petang bawa balik, pratonton label hanya menghasilkan satu kad ringkasan berbanding label bersiri bagi setiap botol (`Botol 1 daripada N`), dan transaksi pendispensan yang tersilap belum boleh dibatalkan dengan pelarasan balik beraudit pada Lejar Psikotropik.
5. **Pengurusan Lot Batch & Tarikh Luput (FEFO) Belum Lengkap:** Rekod stok masuk menyimpan nombor batch dan tarikh luput, tetapi pengeluaran harian belum mengikat isipadu keluar kepada batch yang sedang dibuka atau memberi amaran awal stok hampir luput.

### Sasaran Pengguna & Nilai Utama

- **Pegawai Farmasi / Penolong Pegawai Farmasi (Kaunter Dispensi & Lejar):** Memperoleh kawalan stok masa nyata yang tepat hingga ke paras lot batch, cetakan label bersiri terus untuk setiap botol DBB, serta keupayaan pembatalan transaksi tersilap tanpa menjejaskan integriti audit KKM.
- **Pegawai Perubatan & Jururawat (Klinik & Saringan):** Mendapat perlindungan keselamatan pesakit melalui sekatan automatik QTc kritikal/LFT abnormal serta rekod elektronik pengesahan *override* klinikal yang jelas.
- **Pentadbir Klinik:** Mendapat kawalan keselamatan akaun staf berpusat, keupayaan pelarasan rujukan pentadbir, serta sandaran data automatik di pelayan.

---

## 2. Pengalaman Pengguna & Reka Bentuk Antara Muka (UX & Visual)

### Aliran Utama Penambahbaikan Mengikut Fasa

1. **Aliran Log Masuk & Penyegerakan Pelbagai Kaunter (Fasa 1):**
   - Staf log masuk melalui borang bersih tanpa sebarang kata laluan lalai yang dipaparkan secara terbuka. Pada pemasangan kali pertama tanpa akaun pentadbir, sistem memaparkan borang tuntutan pentadbir awal sekali sahaja untuk menetapkan kata laluan selamat sebelum sesi klinik dimulakan.
   - Sebaik sahaja satu kaunter merekodkan pesakit baharu, saringan urin/LFT/EKG, atau pendispensan harian, kaunter lain dikemas kini secara automatik melalui saluran masa nyata tanpa perlu memuat semula pelayar.
2. **Aliran Sekatan Klinikal & Pemulangan Botol DBB di Kaunter Dispensi (Fasa 2):**
   - Apabila pesakit dipilih di Kaunter Dispensi, sistem menyemak status botol DBB terdahulu serta keputusan LFT dan EKG terkini.
   - Jika terdapat botol kosong DBB yang belum disahkan pemulangannya, panel pengesahan pemulangan botol muncul terus di atas borang pendispensan bagi merekod bilangan botol dipulangkan dan sebab sekiranya ada kekurangan.
   - Jika pesakit mempunyai `QTc > 500 ms`, EKG luput pada dos `> 100 mg`, atau keputusan LFT teruk, amaran kritikal dipaparkan dengan pengesahan *override* Pegawai Perubatan sebelum butang pendispensan dibenarkan.
   - Bagi mod *Split Dose*, bahagian pagi (DOT) dan botol petang (DBB petang) direkod dan dilabel dengan jelas status pengambilannya.
3. **Aliran Label Bersiri, Pembatalan Beraudit & Lot Batch FEFO (Fasa 3):**
   - Selepas pengeluaran DBB atau *Split Dose*, panel label memaparkan grid kad label individu bagi setiap botol (`Botol 1 daripada N`, tarikh minum spesifik termasuk mod Ramadan/Sahur, siri preskripsi, nombor batch, dan amaran Akta Racun 1952) yang sedia dicetak atas pelekat klinik.
   - Di jadual rekod pendispensan dan Lejar Psikotropik, staf berautoriti boleh menekan tindakan **Batal Transaksi** pada rekod yang tersilap; modal pengesahan mewajibkan sebab pembatalan serta pengesahan Pegawai Farmasi sebelum menjana entri pelarasan balas automatik.
   - Di modul Lejar Psikotropik, bar pemilihan batch aktif memaparkan batch mengikut tarikh luput terawal (*First-Expired, First-Out*) bersama baki mililiter semasa batch berkenaan serta amaran 30/60 hari sebelum luput.

### Identiti Visual & Disiplin Antara Muka

- **Arah Estetik:** Papan pemuka klinikal berketumpatan tinggi yang tenang, tegas, dan profesional berteraskan garisan tipis serta hierarki tipografi yang jelas.
- **Sistem Warna (60-30-10):**
  - *Kanvas Dominan (60%):* Latar kelabu klinikal lembut (`#F8FAFC`) dan permukaan kad putih bersih (`#FFFFFF`).
  - *Struktur & Garis Pemisah (30%):* Sempadan halus seragam `1px` (`#E2E8F0`) pada ketinggian tunggal (*single-elevation*), tanpa kad bertindih di dalam kad dan tanpa bar aksen tebal di sisi kiri (`border-l-4`).
  - *Aksen & Status Semantik (10%):* Deep Clinical Teal (`#0F766E`) untuk tindakan utama, Hijau (`#16A34A`) untuk status patuh/normal, Amber (`#D97706`) untuk amaran/hampir luput, dan Merah Crimson (`#E11D48`) untuk sekatan klinikal kritikal—sentiasa digandingkan dengan teks label atau ikon jelas, bukan warna semata-mata.
- **Tipografi & Disiplin Angka:** Mengguna pakai `Plus Jakarta Sans` untuk tajuk/navigasi, `DM Sans` untuk teks badan yang mudah dibaca, serta `JetBrains Mono` dengan `tabular-nums` bagi semua dos `mg/ml`, nombor siri preskripsi, cap masa, QTc, dan baki lejar supaya lajur jadual sentiasa sejajar.
- **Kekemasan Metadata & Kawalan:** Tiada kapsul/pil hiasan pada metadata statik (gunakan teks bersih dipisahkan tanda `·` atau `/`), tiada titik status beranimasi hiasan, dan semua butang kawalan satu baris (`whitespace-nowrap`) dengan maklum balas peralihan pantas ($\le 200\text{ ms}$).

---

## 3. Pelan Fasa Keutamaan & Keputusan Produk

### Peta Jalan Mengikut Fasa Keutamaan

| Fasa | Fokus Utama | Skop Penambahbaikan Utama |
| :--- | :--- | :--- |
| **Fasa 1** | **Pelayan Berpusat & Keselamatan Akses** | Pelayan backend berpusat (port 3000) dengan simpanan kekal di pelayan, penyegerakan masa nyata pelbagai kaunter (`WebSocket`), pengesahan kata laluan di pelayan, token sesi selamat, serta kawalan akses berasaskan peranan pada setiap API. |
| **Fasa 2** | **Penguatkuasaan Klinikal Wajib di Kaunter** | Pengesahan wajib pemulangan botol kosong DBB (bilangan pulang, tertunggak, catatan kehilangan), sekatan & *override* Pegawai Perubatan bagi LFT abnormal teruk dan EKG QTc kritikal/luput terus di Kaunter Dispensi, serta penjejakan lengkap *Split Dose* pagi & petang. |
| **Fasa 3** | **Label Bersiri Akta Racun, Pembatalan Beraudit & FEFO** | Penjanaan label bersiri individu bagi setiap botol (`Botol 1..N` dengan tarikh minum tepat & lot batch), modul **Pembatalan Transaksi (*Void*) Beraudit** dengan pelarasan balas automatik pada Lejar Psikotropik, serta penjejakan baki mengikut nombor batch & amaran luput 30/60 hari. |
| **Fasa 4** | **Ketahanan Operasi & Pemantapan Reten** | Penyelarasan konflik serentak (kawalan versi rekod), sandaran automatik harian di pelayan bersama fungsi pemulihan berpandu untuk Admin, penapisan lanjutan & kebolehcapaian papan kekunci penuh merentasi modul. |

### Keputusan & Pertimbangan Reka Bentuk Utama

- **Keputusan 1 — Simpanan Berpusat di Pelayan vs Simpanan Pelayar Sahaja:**
  - *Pendekatan Dipilih:* Pelayan Express bersepadu di port 3000 dengan pangkalan data berterusan di pelayan dan saluran `WebSocket` untuk siaran kemas kini serta-merta kepada semua kaunter yang aktif.
  - *Mengapa:* Klinik KKM lazimnya beroperasi dengan stesen pendaftaran, bilik doktor, bilik saringan, dan kaunter farmasi yang berasingan; simpanan pelayar tunggal tidak membenarkan pengiraan baki stok dan senarai giliran pesakit disegerakkan secara langsung.
  - *Alternatif Dipertimbangkan:* Pengekalan storan pelayar dengan eksport/import fail JSON manual ditolak kerana berisiko mencipta konflik versi dan kehilangan data operasi harian.

- **Keputusan 2 — Sekatan Wajib vs Amaran Pasif untuk Pemulangan Botol & LFT/EKG:**
  - *Pendekatan Dipilih:* Sekatan keras pada butang pengesahan pendispensan sekiranya botol kosong DBB terdahulu belum disahkan pemulangannya atau wujud amaran kritikal LFT/EKG tanpa pengesahan *override* Pegawai Perubatan yang sah.
  - *Mengapa:* Mengelakkan penyalahgunaan botol bawa balik serta mencegah risiko aritmia jantung (`QTc` memanjang) atau ketoksikan hati terlepas pandang semasa waktu puncak di kaunter.
  - *Alternatif Dipertimbangkan:* Amaran berbentuk toast pasif ditolak kerana mudah diabaikan ketika kesibukan kaunter.

- **Keputusan 3 — Pembatalan Transaksi secara Pelarasan Balas vs Pemadaman Rekod:**
  - *Pendekatan Dipilih:* Rekod pendispensan dan entri lejar yang tersilap kekal wujud dengan status `Dibatalkan`, disertai entri lejar pemulangan kuantiti (`PELARASAN BATAL`) dan log audit lengkap (pelaku, pengesah, cap masa, sebab).
  - *Mengapa:* Memenuhi keperluan ketat audit Akta Racun 1952 yang melarang pemadaman kekal transaksi psikotropik yang telah direkodkan.

- **Keputusan 4 — Label Botol Bersiri Individu vs Label Kad Ringkasan Tunggal:**
  - *Pendekatan Dipilih:* Setiap botol DBB atau botol petang *Split Dose* dijana sebagai satu label tersendiri mengikut tarikh pengambilan sebenar (termasuk pelabelan khusus waktu Sahur bagi mod Ramadan).
  - *Mengapa:* Memudahkan semakan pesakit, pematuhan undang-undang pelabelan ubat terkawal, serta verifikasi pemulangan botol kosong bernombor siri pada lawatan berikutnya.

---

## 4. Seni Bina Teknikal & Strategi Data *(Rujukan Teknikal)*

### Rajah Seni Bina & Aliran Penyegerakan Pelbagai Kaunter

```
┌───────────────────────────────────────────────────────────────────────────┐
│                    Stesen Kerja Klinik (Pelayar Web)                      │
│  ┌─────────────────┐  ┌──────────────────┐  ┌──────────────────────────┐  │
│  │ Pendaftaran &   │  │ Kaunter Dispensi │  │ Lejar Psikotropik, Reten │  │
│  │ Saringan LFT/EKG│  │ (DOT/DBB/Label)  │  │ & Rujukan Pentadbir      │  └─┐
│  └────────┬────────┘  └─────────┬────────┘  └────────────┬─────────────┘  │ │
│           └─────────────────────┼────────────────────────┘                │ │
│                      Lapisan Klien & Kedai Keadaan Masa Nyata             │ │
│              (Pengurusan Token Memori + Soket Penyegerakan + Optimistik)  │ │
└─────────────────────────────────┬─────────────────────────────────────────┘ │
                                  │ HTTPS /api/* (Bearer Token) & WebSocket   │
┌─────────────────────────────────▼─────────────────────────────────────────┐ │
│             Pelayan Aplikasi Berpusat (Express + WebSocket, Port 3000)    │ │
│  ┌─────────────────────────────────────────────────────────────────────┐  │ │
│  │ Lapisan Keselamatan & Autoriti:                                     │  │ │
│  │ • Pengesahan Sesi & Semakan Peranan (Farmasi / MO / Jururawat/Admin)│  │ │
│  │ • Pengawal SOP Klinikal (Sekatan Botol DBB, LFT/EKG, Pembatalan)    │  │ │
│  │ • Penyiar Acara WebSocket (Delta Pesakit, Dispensi, Lejar, Saringan)│  │ │
│  └──────────────────────────────┬──────────────────────────────────────┘  │ │
│                                 │ Pertanyaan Berparameter & Transaksi     │ │
│  ┌──────────────────────────────▼──────────────────────────────────────┐  │ │
│  │ Pangkalan Data Klinik Berterusan + Jadual Sandaran Automatik Server │  │ │
│  └─────────────────────────────────────────────────────────────────────┘  │ │
└───────────────────────────────────────────────────────────────────────────┘ │
```

### Perlindungan Keselamatan Teras (Peringkat Pelayan)

- Kata laluan staf dihash dan disahkan sepenuhnya di pelayan menggunakan algoritma pengkriptan selamat (`scrypt`), tanpa sebarang petunjuk kata laluan terdedah di antara muka dan dengan borang tuntutan pentadbir awal sekali sahaja jika kata laluan pentadbir persekitaran belum ditetapkan.
- Sesi pengguna dikawal melalui `Bearer token` yang disimpan dalam memori pelayar dan disahkan pada setiap laluan mutasi API bersama semakan kebenaran peranan (*role-based access control*).
- Semua operasi baca dan tulis pangkalan data menggunakan pertanyaan berparameter dan transaksi atomik bagi mencegah suntikan data serta memastikan baki lejar stok psikotropik tidak bercanggah apabila beberapa kaunter beroperasi serentak.

### Peluasan Model Data & Hubungan Entiti

- **Kitaran Pemulangan Botol DBB (`DispensingRecord`):** Menambah medan status pemulangan botol (`Menunggu Pulangan`, `Selesai Dipulangkan`, `Separa / Tertunggak`, `Hilang dengan Laporan`), bilangan botol dipulangkan, tarikh pengesahan pemulangan, nama staf pengesah, dan catatan alasan kekurangan.
- **Pembatalan Beraudit (`DispensingRecord` & `PsychotropicLedgerEntry`):** Menambah status rekod (`Aktif` / `Dibatalkan`), rujukan identiti pembatalan, sebab pembatalan, pengesah Pegawai Farmasi, serta jenis entri lejar `PELARASAN BATAL` yang menambah semula baki isipadu tanpa memadam rekod asal.
- **Penjejakan Lot Batch & FEFO (`PsychotropicBatchLot`):** Entri stok masuk mewujudkan/mengemas kini rekod lot batch (`batchNo`, `expiryDate`, `initialMl`, `remainingMl`, `isActiveLot`). Setiap pendispensan mengurangkan baki lot batch aktif secara automatik dan menyertakan `batchNo` pada label botol.
- **Label Bersiri & Split Dose:** Penjana label membina senarai objek botol individu (`bottleIndex`, `totalBottles`, `targetConsumeDate`, `timeWindowLabel` seperti `Pagi` / `Petang` / `Sahur`, `batchNo`, `prescriptionSerialNo`) daripada setiap transaksi DBB atau *Split Dose*.

### Pemetaan Komponen Interaktif & Pengendali Keadaan

- **Penyelaras Sesi & Penyambut WebSocket Klien:** Mengurus log masuk/log keluar menerusi pelayan, menyimpan token dalam memori aplikasi, melanggan acara delta (`dispensing:created`, `dispensing:voided`, `dbb:bottles_returned`, `ledger:updated`, `screening:updated`, `patient:updated`), dan melaksanakan pemulihan keadaan penuh secara automatik apabila sambungan terputus dan bersambung semula.
- **Panel Sekatan Klinikal & Pemulangan Botol di Kaunter Dispensi:** Mengira tunggakan botol DBB dan risiko LFT/EKG secara langsung daripada data terkini pesakit; menyahaktifkan pengesahan pendispensan sehingga pengesahan botol disiapkan atau modal *override* Pegawai Perubatan dilengkapkan dengan pengesahan identiti doktor.
- **Grid Cetakan Label Bersiri Akta Racun 1952:** Menggantikan kad tunggal kepada susunan kad label mengikut bilangan botol sebenar dengan kawalan cetak CSS `@media print` yang tepat bagi setiap helaian pelekat botol.
- **Modal Pembatalan Beraudit & Pemilih Batch FEFO di Modul Lejar:** Mengesahkan kelayakan pengguna (Pegawai Farmasi/Admin), memproses transaksi pelarasan atomik di pelayan, mengira semula baki keseluruhan dan baki mengikut batch, serta menyiar kemas kini kepada semua kaunter.
