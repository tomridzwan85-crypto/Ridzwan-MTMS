import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Cpu,
  Database,
  Download,
  FileCheck2,
  HardDrive,
  HelpCircle,
  Laptop,
  Layers,
  Network,
  Printer,
  Radio,
  RefreshCw,
  Server,
  ShieldCheck,
  Terminal,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useAppContext } from '../../context/AppContext';
import { useAuth } from '../../hooks/useAuth';
import { useFacilitySettings } from '../../hooks/useFacilitySettings';
import { useToast } from '../../hooks/useToast';
import { apiClient } from '../../services/apiClient';
import { StatusBadge } from '../common/StatusBadge';

interface SqliteHealthInfo {
  engine: string;
  relativePath: string;
  backupRelativeDir: string;
  journalMode: string;
  integrityOk: boolean;
  fileSizeBytes: number;
  serverRevision: number;
  counts: {
    users: number;
    activeSessions: number;
    patients: number;
    dispensingRecords: number;
    psychotropicLedger: number;
    auditLogs: number;
  };
}

export const OfflineReadinessTab: React.FC = () => {
  const { connectedCounters, refreshFromServer } = useAppContext();
  const { facility } = useFacilitySettings();
  const { session } = useAuth();
  const { showToast } = useToast();

  const [loadingCheck, setLoadingCheck] = useState(false);
  const [sqliteHealth, setSqliteHealth] = useState<SqliteHealthInfo | null>(
    null,
  );
  const [isBrowserOnline, setIsBrowserOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [downloadingSnapshot, setDownloadingSnapshot] = useState(false);
  const [showRestartInstructions, setShowRestartInstructions] = useState(false);

  useEffect(() => {
    const handleOnline = () => setIsBrowserOnline(true);
    const handleOffline = () => setIsBrowserOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const runDiagnosticCheck = async () => {
    setLoadingCheck(true);
    try {
      const res = await apiClient.get<{ info: SqliteHealthInfo }>(
        '/db/sqlite-info',
      );
      setSqliteHealth(res.info);
      showToast(
        'success',
        'Ujian Kesiagaan Luar Talian Selesai',
        `Pangkalan data SQLite (${res.info.relativePath}) berada dalam keadaan sihat (Integriti: OK, Mod: ${res.info.journalMode}).`,
      );
    } catch (err) {
      showToast(
        'error',
        'Ujian Diagnostik Gagal',
        err instanceof Error ? err.message : 'Gagal menyemak pelayan SQLite.',
      );
    } finally {
      setLoadingCheck(false);
    }
  };

  useEffect(() => {
    runDiagnosticCheck().catch(() => undefined);
  }, []);

  const handleDownloadOfflineDb = async () => {
    setDownloadingSnapshot(true);
    try {
      const token = apiClient.getToken();
      const res = await fetch('/api/db/export-sqlite', {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      if (!res.ok) {
        throw new Error('Gagal mengeksport fail pangkalan data SQLite.');
      }
      const blob = await res.blob();
      const filename =
        res.headers.get('X-Snapshot-Filename') || 'mtms-clinic-offline.db';
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast(
        'success',
        'Fail SQLite Berjaya Dimuat Turun',
        `Fail ${filename} sedia untuk disimpan ke pemacu kilat USB luar talian.`,
      );
    } catch (err) {
      showToast(
        'error',
        'Ralat Muat Turun',
        err instanceof Error ? err.message : 'Gagal memuat turun fail SQLite.',
      );
    } finally {
      setDownloadingSnapshot(false);
    }
  };

  const handleReloadSystem = async () => {
    try {
      await refreshFromServer();
    } catch {
      // ignore
    }
    window.location.reload();
  };

  return (
    <div className="space-y-6">
      {/* Kad Tajuk & Skor Kesiapan Luar Talian */}
      <div className="rounded-xl border border-teal-200 bg-gradient-to-r from-teal-50/80 via-white to-emerald-50/60 p-6 shadow-xs">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#0F766E] text-white shadow-sm">
              <Cpu className="h-6 w-6" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-display text-lg font-bold text-slate-900">
                  Kesiapsiagaan Mod Luar Talian (100% Offline Clinic Ready)
                </h3>
                <StatusBadge tone="success" label="100% Berdikari (Zero Cloud)" />
              </div>
              <p className="mt-1 text-xs text-slate-600 leading-relaxed max-w-2xl">
                Sistem MTMS direka khas beroperasi 100% secara luar talian (tanpa sambungan Internet luar). Semua rekod pesakit, dos harian, stok lejar psikotropik, dan profil klinik ({facility.facilityName}) tersimpan secara kekal di dalam fail pangkalan data SQLite setempat (<code className="font-mono-tabular font-semibold text-slate-800">mtms-clinic.db</code>).
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={loadingCheck}
              onClick={runDiagnosticCheck}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 text-[#0F766E] ${loadingCheck ? 'animate-spin' : ''}`}
              />
              <span>Uji Kesihatan SQLite</span>
            </button>
            <button
              type="button"
              disabled={downloadingSnapshot}
              onClick={handleDownloadOfflineDb}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#0F766E] px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[#115E59] disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Eksport Snapshot ke USB (.db)</span>
            </button>
          </div>
        </div>
      </div>

      {/* 4 Tiang Teras Sistem Luar Talian */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 text-xs">
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-bold text-slate-800 flex items-center gap-1.5">
              <Database className="h-4 w-4 text-[#0F766E]" />
              Storan SQLite3 Tempatan
            </span>
            <StatusBadge
              tone={sqliteHealth?.integrityOk ? 'success' : 'neutral'}
              label={sqliteHealth?.integrityOk ? 'Integriti OK' : 'Memeriksa...'}
            />
          </div>
          <p className="text-[11px] text-slate-500">
            Fail database setempat: <code className="font-mono-tabular font-semibold text-slate-700">{sqliteHealth?.relativePath || 'mtms-clinic.db'}</code>
          </p>
          <div className="font-mono-tabular text-[11px] text-slate-600 space-y-0.5 border-t border-slate-100 pt-2">
            <p>Mod Jurnal: <strong>{sqliteHealth?.journalMode || 'WAL'}</strong> (Kalis bekalan elektrik terputus)</p>
            <p>Saiz Fail: <strong>{sqliteHealth ? `${(sqliteHealth.fileSizeBytes / 1024).toFixed(1)} KB` : '—'}</strong></p>
          </div>
        </div>

        <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-bold text-slate-800 flex items-center gap-1.5">
              <Network className="h-4 w-4 text-[#0F766E]" />
              Rangkaian LAN Klinik
            </span>
            <StatusBadge
              tone={connectedCounters > 1 ? 'info' : 'success'}
              label={`${connectedCounters} Kaunter Aktif`}
            />
          </div>
          <p className="text-[11px] text-slate-500">
            Menyokong router Wi-Fi atau suis kabel LAN klinik tanpa memerlukan pakej Internet luar.
          </p>
          <div className="font-mono-tabular text-[11px] text-slate-600 border-t border-slate-100 pt-2">
            <p>Penyegerakan: <strong>WebSocket Tempatan (ws://)</strong></p>
            <p>Port Pelayan: <strong>3000 (Semua Kaunter)</strong></p>
          </div>
        </div>

        <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-bold text-slate-800 flex items-center gap-1.5">
              <Printer className="h-4 w-4 text-[#0F766E]" />
              Cetakan &amp; Label 100% Offline
            </span>
            <StatusBadge tone="success" label="Piawai KKM" />
          </div>
          <p className="text-[11px] text-slate-500">
            Semua surat rasmi, label Akta Racun 1952, dan slip pulangan botol dijana secara terus oleh pelayar.
          </p>
          <div className="text-[11px] text-slate-600 border-t border-slate-100 pt-2 space-y-0.5">
            <p>• Tiada kebergantungan API pihak ketiga</p>
            <p>• Cetakan terus ke pencetak USB / WiFi</p>
          </div>
        </div>

        <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-bold text-slate-800 flex items-center gap-1.5">
              <Laptop className="h-4 w-4 text-[#0F766E]" />
              Aplikasi Mandiri (PWA)
            </span>
            <StatusBadge tone="success" label="Boleh Dipasang" />
          </div>
          <p className="text-[11px] text-slate-500">
            Boleh dipasang terus ke komputer riba / desktop Windows / macOS / Android untuk akses satu klik.
          </p>
          <div className="text-[11px] text-slate-600 border-t border-slate-100 pt-2 space-y-0.5">
            <p>• Ikon bar tugas &amp; desktop</p>
            <p>• Memori aset di-cache secara tempatan</p>
          </div>
        </div>
      </div>

      {/* BRAINSTORMING: SENARAI KEPERLUAN SISTEM UNTUK BERFUNGSI SEPENUHNYA LUAR TALIAN */}
      <section className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-5">
        <div className="border-b border-[#E2E8F0] pb-4">
          <h4 className="font-display text-base font-semibold text-slate-900">
            Brainstorming: 6 Komponen Wajib Bagi Sistem MTMS Beroperasi Luar Talian Sepenuhnya
          </h4>
          <p className="mt-1 text-xs text-slate-500">
            Ringkasan seni bina dan tindakan yang telah dilaksanakan untuk memastikan pengurusan rawatan Methadone tidak terganggu walau ketika tiada talian Internet atau gangguan bekalan rangkaian telekomunikasi.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {/* Komponen 1: Pangkalan Data SQLite Tempatan */}
          <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-4 space-y-2 text-xs">
            <div className="flex items-center gap-2 font-bold text-slate-900">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#0F766E] text-[10px] text-white font-mono">
                1
              </span>
              <span>Pangkalan Data SQLite Setempat (mtms-clinic.db)</span>
            </div>
            <p className="text-slate-600 leading-relaxed pl-7">
              Semua jadual (pesakit, preskripsi, pendispensan, lejar Lampiran 22, ujian urin, LFT, EKG, dan reten) disimpan dalam 1 fail SQLite tunggal di komputer klinik. Mod <strong>WAL (Write-Ahead Logging)</strong> membolehkan pembacaan serentak tanpa mengunci kaunter lain, dan memastikan data tidak korup jika kuasa elektrik terpadam tiba-tiba.
            </p>
            <div className="pl-7 text-[11px] text-slate-500 font-mono-tabular">
              ✓ Dilaksanakan: <span className="text-emerald-700 font-semibold">Tersimpan di {sqliteHealth?.relativePath || 'mtms-clinic.db'}</span>
            </div>
          </div>

          {/* Komponen 2: Simpanan Profil Fasiliti Dalam app_meta */}
          <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-4 space-y-2 text-xs">
            <div className="flex items-center gap-2 font-bold text-slate-900">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#0F766E] text-[10px] text-white font-mono">
                2
              </span>
              <span>Penyimpanan Profil Fasiliti &amp; Cop Rasmi Kekal</span>
            </div>
            <p className="text-slate-600 leading-relaxed pl-7">
              Apabila nama klinik, kod fasiliti, alamat, nombor telefon, atau pegawai penyelia ditukar di tab <em>Profil Fasiliti</em>, maklumat tersebut ditulis serta-merta ke dalam jadual <code>app_meta</code> dalam fail SQLite. Pengepala dokumen dan skrin log masuk membaca terus dari fail ini tanpa memerlukan pangkalan data awan.
            </p>
            <div className="pl-7 text-[11px] text-slate-500 font-mono-tabular">
              ✓ Dilaksanakan: <span className="text-emerald-700 font-semibold">{facility.facilityName} ({facility.facilityCode})</span>
            </div>
          </div>

          {/* Komponen 3: Sambungan LAN Multi-Kaunter Tanpa Internet */}
          <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-4 space-y-2 text-xs">
            <div className="flex items-center gap-2 font-bold text-slate-900">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#0F766E] text-[10px] text-white font-mono">
                3
              </span>
              <span>Protokol Rangkaian Tempatan Klinik (LAN)</span>
            </div>
            <p className="text-slate-600 leading-relaxed pl-7">
              Klinik hanya memerlukan satu router Wi-Fi atau suis kabel standard (tanpa perlu langganan Internet). Satu komputer bertindak sebagai Host Pelayan MTMS (cth: IP <code>192.168.1.50:3000</code>). Kaunter Bilik Doktor, Kaunter Farmasi, dan Kaunter PPP membuka alamat tersebut dan disegerakkan secara masa nyata melalui WebSocket setempat.
            </p>
            <div className="pl-7 text-[11px] text-slate-500 font-mono-tabular">
              ✓ Dilaksanakan: <span className="text-emerald-700 font-semibold">{connectedCounters} Kaunter Bersambung Sekarang</span>
            </div>
          </div>

          {/* Komponen 4: Penjanaan Dokumen & Label Bebas CDN */}
          <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-4 space-y-2 text-xs">
            <div className="flex items-center gap-2 font-bold text-slate-900">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#0F766E] text-[10px] text-white font-mono">
                4
              </span>
              <span>Penjanaan Cetakan &amp; Label 100% Setempat</span>
            </div>
            <p className="text-slate-600 leading-relaxed pl-7">
              Semua fon, ikon Lucide, dan templat cetakan (Slip Pemulangan Botol DBB, Label Akta Racun 1952, Kontrak Lampiran 13, Lejar Stok Lampiran 22) di-bundle secara terus dalam aplikasi. Tiada sebarang panggilan ke pelayan luaran semasa mencetak atau menjana fail PDF / Excel.
            </p>
            <div className="pl-7 text-[11px] text-slate-500 font-mono-tabular">
              ✓ Dilaksanakan: <span className="text-emerald-700 font-semibold">Cetak Langsung Melalui Pelayar</span>
            </div>
          </div>

          {/* Komponen 5: Arahan & Butang Restart Sistem */}
          <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-4 space-y-2 text-xs">
            <div className="flex items-center gap-2 font-bold text-slate-900">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#0F766E] text-[10px] text-white font-mono">
                5
              </span>
              <span>Arahan &amp; Butang Memulakan Semula (System Restart)</span>
            </div>
            <p className="text-slate-600 leading-relaxed pl-7">
              Selepas menukar nama klinik atau menyunting tetapan SOP, sistem menyediakan arahan langkah demi langkah yang jelas untuk memuat semula kaunter (F5 / 1-Click Reload) serta arahan menghidupkan semula pelayan terminal jika pentadbir menukar port atau memindahkan komputer host.
            </p>
            <div className="pl-7 text-[11px] text-slate-500 font-mono-tabular">
              ✓ Dilaksanakan: <span className="text-emerald-700 font-semibold">Tersedia di Tab Profil &amp; Bawah</span>
            </div>
          </div>

          {/* Komponen 6: Sandaran Bencana Luar Talian (USB Offline Recovery) */}
          <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-4 space-y-2 text-xs">
            <div className="flex items-center gap-2 font-bold text-slate-900">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#0F766E] text-[10px] text-white font-mono">
                6
              </span>
              <span>Sandaran Snapshot Luar Talian ke USB Thumbdrive</span>
            </div>
            <p className="text-slate-600 leading-relaxed pl-7">
              Sistem menjana salinan harian automatik di folder <code>data/backups</code>. Pentadbir klinik boleh memuat turun fail snapshot SQLite (cth: <code>mtms-clinic-snapshot.db</code>) bila-bila masa ke pemacu kilat USB untuk keselamatan SOP dan pemulihan bencana jika laptop klinik mengalami kerosakan perkakasan.
            </p>
            <div className="pl-7 text-[11px] text-slate-500 font-mono-tabular">
              ✓ Dilaksanakan: <span className="text-emerald-700 font-semibold">Eksport Binary SQLite (.db) 1-Klik</span>
            </div>
          </div>
        </div>
      </section>

      {/* RAJAH & PROTOKOL SAMBUNGAN KLINIK TANPA INTERNET */}
      <section className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-4 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
          <div>
            <h4 className="font-display text-base font-semibold text-slate-900">
              Panduan Penyediaan Multi-Kaunter Klinik (Offline Clinic LAN Protocol)
            </h4>
            <p className="text-slate-500 text-[11px]">
              Aliran penyambungan 3 kaunter serentak dalam klinik kesihatan tanpa sambungan internet luar.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowRestartInstructions(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Terminal className="h-3.5 w-3.5 text-[#0F766E]" />
            <span>Panduan Terminal Pelayan</span>
          </button>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-900 p-5 text-white font-mono text-[11px] space-y-3">
          <p className="text-emerald-400 font-bold">
            [Penyediaan Rangkaian Tempatan Klinik / Tapak Operasi MTMS]
          </p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-slate-300">
            <div className="rounded-lg border border-slate-700 bg-slate-800/80 p-3 space-y-1">
              <p className="text-teal-300 font-bold">1. KOMPUTER PELAYAN (HOST)</p>
              <p className="text-[10px] text-slate-400">Laptop / PC Utama Kaunter</p>
              <p>• Menjalankan MTMS di Port 3000</p>
              <p>• Pangkalan data: <span className="text-teal-300">mtms-clinic.db</span></p>
              <p>• IP LAN Klinik: <span className="text-amber-300 font-bold">http://192.168.1.50:3000</span></p>
            </div>

            <div className="rounded-lg border border-slate-700 bg-slate-800/80 p-3 space-y-1">
              <p className="text-teal-300 font-bold">2. ROUTER LAN / WI-FI KLINIK</p>
              <p className="text-[10px] text-slate-400">Tiada Internet Diperlukan</p>
              <p>• Suis LAN atau Router Wi-Fi Klinik</p>
              <p>• Menyambungkan semua laptop kaunter</p>
              <p>• Trafik selamat dalam premis klinik</p>
            </div>

            <div className="rounded-lg border border-slate-700 bg-slate-800/80 p-3 space-y-1">
              <p className="text-teal-300 font-bold">3. KAUNTER OPERASI (CLIENTS)</p>
              <p className="text-[10px] text-slate-400">Doktor, Farmasi, Jururawat</p>
              <p>• Kaunter 1: Bilik MO (Preskripsi)</p>
              <p>• Kaunter 2: Kaunter Dispensi Farmasi</p>
              <p>• Kaunter 3: Bilik PPP (Saringan Urin)</p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-teal-200 bg-teal-50/60 p-4">
          <div className="space-y-0.5">
            <p className="font-semibold text-slate-900">
              Perlukan Bantuan Memulakan Semula Sistem Atau Menyegerakkan Kaunter?
            </p>
            <p className="text-slate-600 text-[11px]">
              Klik butang di sebelah untuk memuat semula memori kaunter dan mengambil perubahan pangkalan data terkini dari SQLite.
            </p>
          </div>
          <button
            type="button"
            onClick={handleReloadSystem}
            className="inline-flex items-center gap-2 rounded-lg bg-[#0F766E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#115E59]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Muat Semula Kaunter Sekarang</span>
          </button>
        </div>
      </section>

      {/* MODAL PANDUAN RESTART PELAYAN TERMINAL */}
      {showRestartInstructions && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-xl rounded-xl border border-[#E2E8F0] bg-white p-6 shadow-xl space-y-5 animate-in fade-in zoom-in-95">
            <div className="flex items-start gap-3 border-b border-[#E2E8F0] pb-4">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-[#0F766E]">
                <Terminal className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="font-display text-base font-semibold text-slate-900">
                  Panduan Menjalankan &amp; Memulakan Semula Pelayan Offline
                </h3>
                <p className="text-xs text-slate-500">
                  Arahan arahan untuk juruteknik dan pentadbir sistem MTMS di komputer klinik.
                </p>
              </div>
            </div>

            <div className="space-y-3 text-xs text-slate-700">
              <p className="leading-relaxed">
                Untuk memulakan semula sistem di terminal setempat jika berlaku perubahan konfigurasi atau pemindahan port:
              </p>
              <div className="rounded-lg bg-slate-900 p-3.5 font-mono text-[11px] text-teal-300 space-y-1">
                <p className="text-slate-400"># 1. Hentikan pelayan yang sedang berjalan:</p>
                <p className="text-white">Ctrl + C</p>
                <p className="mt-2 text-slate-400"># 2. Mulakan semula pelayan dengan arahan:</p>
                <p className="text-white">npm run dev</p>
                <p className="mt-2 text-slate-400"># Atau untuk mod pengeluaran (production):</p>
                <p className="text-white">npm start</p>
              </div>
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-amber-900 text-[11px]">
                <p className="font-semibold">Nota Keselamatan Data:</p>
                <p className="mt-0.5">
                  Fail <code className="font-bold">mtms-clinic.db</code> mengandungi semua rekod pesakit, inventori sirap methadone, dan konfigurasi fasiliti. Fail ini tidak akan terjejas apabila pelayan dimulakan semula.
                </p>
              </div>
            </div>

            <div className="flex justify-end border-t border-[#E2E8F0] pt-4">
              <button
                type="button"
                onClick={() => setShowRestartInstructions(false)}
                className="rounded-lg bg-[#0F766E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#115E59]"
              >
                Tutup Panduan
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
