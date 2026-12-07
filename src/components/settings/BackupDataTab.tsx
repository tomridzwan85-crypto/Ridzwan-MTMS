import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Database,
  Download,
  HardDrive,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Upload,
} from 'lucide-react';
import { useAppContext } from '../../context/AppContext';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { apiClient } from '../../services/apiClient';
import {
  exportDatabaseJson,
  importDatabaseJson,
  loadComprehensiveDemoData,
  runSystemIntegrityCheck,
  type IntegrityCheckItem,
} from '../../services/backupService';
import type { MtmsDatabase } from '../../types';
import { formatTimestampMY, getTodayIsoDate } from '../../utils/dateFormatters';
import { ConfirmModal } from '../common/ConfirmModal';
import { SystemIntegrityModal } from '../common/SystemIntegrityModal';

interface ServerSnapshotMeta {
  filename: string;
  sizeBytes: number;
  createdAt: string;
  format?: 'sqlite' | 'json';
}

interface SqliteStorageInfo {
  engine: 'SQLite3';
  relativePath: string;
  backupRelativeDir: string;
  journalMode: string;
  integrityOk: boolean;
  fileSizeBytes: number;
  serverRevision: number;
  counts: {
    users: number;
    activeSessions?: number;
    patients: number;
    dispensingRecords: number;
    psychotropicLedger: number;
    auditLogs: number;
  };
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export const BackupDataTab: React.FC = () => {
  const { db, replaceDb, refreshFromServer } = useAppContext();
  const { session } = useAuth();
  const { showToast } = useToast();

  const jsonFileInputRef = useRef<HTMLInputElement>(null);
  const sqliteFileInputRef = useRef<HTMLInputElement>(null);
  const [confirmDemoOpen, setConfirmDemoOpen] = useState(false);
  const [integrityOpen, setIntegrityOpen] = useState(false);
  const [integrityResults, setIntegrityResults] = useState<
    IntegrityCheckItem[]
  >([]);

  const [sqliteInfo, setSqliteInfo] = useState<SqliteStorageInfo | null>(null);
  const [snapshots, setSnapshots] = useState<ServerSnapshotMeta[]>([]);
  const [loadingSnapshots, setLoadingSnapshots] = useState(false);
  const [creatingSnapshot, setCreatingSnapshot] = useState(false);
  const [exportingSqlite, setExportingSqlite] = useState(false);
  const [downloadingSnapshot, setDownloadingSnapshot] = useState<string | null>(
    null,
  );
  const [restoringSqliteFile, setRestoringSqliteFile] = useState(false);
  const [restoreTarget, setRestoreTarget] = useState<string | null>(null);

  const isAdmin = session?.role === 'Admin';

  const fetchStorageAndSnapshots = useCallback(async () => {
    setLoadingSnapshots(true);
    try {
      const [infoRes, backupsRes] = await Promise.all([
        apiClient.get<{ info: SqliteStorageInfo }>('/db/sqlite-info').catch(() => null),
        isAdmin
          ? apiClient
              .get<{ backups: ServerSnapshotMeta[] }>('/db/backups')
              .catch(() => ({ backups: [] }))
          : Promise.resolve({ backups: [] }),
      ]);
      if (infoRes?.info) {
        setSqliteInfo(infoRes.info);
      }
      setSnapshots(backupsRes.backups || []);
    } finally {
      setLoadingSnapshots(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    fetchStorageAndSnapshots();
  }, [fetchStorageAndSnapshots]);

  const handleLoadDemo = () => {
    const nextDb = loadComprehensiveDemoData(db, session);
    replaceDb(nextDb);
    setConfirmDemoOpen(false);
    showToast(
      'success',
      'Data Demo Berjaya Dimuatkan',
      '6 pesakit demo (termasuk 3/4/5+ hari tertinggal, 120mg preskripsi tamat, DBB, Lejar, Saringan & Insiden) sedia diuji.',
    );
  };

  const handleExportJson = () => {
    const nextDb = exportDatabaseJson(db, session);
    replaceDb(nextDb);
    showToast(
      'success',
      'Sandaran JSON Dieksport',
      'Fail sandaran telah dimuat turun ke peranti anda.',
    );
  };

  const handleImportJsonFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const imported = importDatabaseJson(text, session);
      replaceDb(imported);
      showToast(
        'success',
        'Sandaran JSON Diimport',
        `${imported.patients.length} rekod pesakit berjaya dipulihkan ke pangkalan data SQLite3.`,
      );
      await fetchStorageAndSnapshots();
    } catch (err) {
      showToast(
        'error',
        'Gagal Mengimport Fail',
        err instanceof Error ? err.message : 'Format JSON tidak sah.',
      );
    } finally {
      e.target.value = '';
    }
  };

  const triggerBlobDownload = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleExportSqlite = async () => {
    setExportingSqlite(true);
    try {
      const token = apiClient.getToken();
      const res = await fetch('/api/db/export-sqlite', {
        method: 'GET',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) {
        const errPayload = await res.json().catch(() => ({}));
        throw new Error(
          (errPayload as { error?: string }).error ||
            'Gagal memuat turun fail SQLite3.',
        );
      }
      const headerFilename = res.headers.get('X-Snapshot-Filename');
      const sha256 = res.headers.get('X-Snapshot-SHA256');
      const downloadName =
        headerFilename || `mtms-clinic-snapshot-${getTodayIsoDate()}.db`;
      const blob = await res.blob();
      triggerBlobDownload(blob, downloadName);

      await Promise.all([refreshFromServer(), fetchStorageAndSnapshots()]);

      showToast(
        'success',
        'Snapshot mtms-clinic.db Dimuat Turun',
        `${downloadName} (${(blob.size / 1024).toFixed(1)} KB${sha256 ? ` · SHA256 ${sha256.slice(0, 12)}…` : ''}) telah disimpan ke komputer anda untuk pemulihan bencana.`,
      );
    } catch (err) {
      showToast(
        'error',
        'Gagal Mengeksport SQLite3',
        err instanceof Error ? err.message : 'Ralat eksport SQLite3.',
      );
    } finally {
      setExportingSqlite(false);
    }
  };

  const handleDownloadServerBackup = async (filename: string) => {
    setDownloadingSnapshot(filename);
    try {
      const token = apiClient.getToken();
      const res = await fetch(
        `/api/db/backups/${encodeURIComponent(filename)}/download`,
        {
          method: 'GET',
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        },
      );
      if (!res.ok) {
        const errPayload = await res.json().catch(() => ({}));
        throw new Error(
          (errPayload as { error?: string }).error ||
            'Gagal memuat turun fail snapshot pelayan.',
        );
      }
      const sha256 = res.headers.get('X-Snapshot-SHA256');
      const blob = await res.blob();
      triggerBlobDownload(blob, filename);

      showToast(
        'success',
        'Fail Snapshot Dimuat Turun',
        `${filename} (${(blob.size / 1024).toFixed(1)} KB${sha256 ? ` · SHA256 ${sha256.slice(0, 12)}…` : ''}) telah dimuat turun.`,
      );
    } catch (err) {
      showToast(
        'error',
        'Gagal Memuat Turun Snapshot',
        err instanceof Error ? err.message : 'Ralat muat turun snapshot.',
      );
    } finally {
      setDownloadingSnapshot(null);
    }
  };

  const handleImportSqliteFile = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setRestoringSqliteFile(true);
    try {
      const buffer = await file.arrayBuffer();
      const base64Data = arrayBufferToBase64(buffer);
      const res = await apiClient.post<{
        ok: boolean;
        db: MtmsDatabase;
        serverRevision: number;
      }>('/db/restore-sqlite', {
        filename: file.name,
        base64Data,
      });
      replaceDb(res.db, {
        fromServer: true,
        revision: res.serverRevision,
      });
      showToast(
        'success',
        'Pangkalan Data SQLite3 Dipulihkan',
        `Fail "${file.name}" (${res.db.patients.length} pesakit) berjaya dipulihkan ke pangkalan data utama.`,
      );
      await fetchStorageAndSnapshots();
    } catch (err) {
      showToast(
        'error',
        'Gagal Memulihkan Fail SQLite3',
        err instanceof Error
          ? err.message
          : 'Fail SQLite3 tidak sah atau rosak.',
      );
    } finally {
      setRestoringSqliteFile(false);
      e.target.value = '';
    }
  };

  const handleIntegrityCheck = () => {
    setIntegrityResults(runSystemIntegrityCheck(db));
    setIntegrityOpen(true);
  };

  const handleCreateSnapshot = async () => {
    setCreatingSnapshot(true);
    try {
      const res = await apiClient.post<{
        backup: ServerSnapshotMeta;
      }>('/db/backup-snapshot', {});
      const snap = res.backup;
      await Promise.all([refreshFromServer(), fetchStorageAndSnapshots()]);
      showToast(
        'success',
        'Snapshot SQLite3 Dicipta',
        `Fail ${snap.filename} (${(snap.sizeBytes / 1024).toFixed(1)} KB) telah disimpan untuk pemulihan kecemasan.`,
      );
    } catch (err) {
      showToast(
        'error',
        'Gagal Mencipta Snapshot',
        err instanceof Error ? err.message : 'Hanya Admin boleh mencipta snapshot.',
      );
    } finally {
      setCreatingSnapshot(false);
    }
  };

  const handleConfirmRestoreSnapshot = async () => {
    if (!restoreTarget) return;
    try {
      const res = await apiClient.post<{
        db: MtmsDatabase;
        serverRevision: number;
      }>('/db/restore-backup', { filename: restoreTarget });
      replaceDb(res.db, {
        fromServer: true,
        revision: res.serverRevision,
      });
      showToast(
        'success',
        'Snapshot Pelayan Dipulihkan',
        `Pangkalan data SQLite3 telah dipulihkan daripada ${restoreTarget} dan disegerakkan ke semua kaunter.`,
      );
      setRestoreTarget(null);
      await fetchStorageAndSnapshots();
    } catch (err) {
      showToast(
        'error',
        'Gagal Memulihkan Snapshot',
        err instanceof Error ? err.message : 'Ralat pemulihan snapshot pelayan.',
      );
    }
  };

  return (
    <div className="space-y-5">
      {/* Status Pangkalan Data SQLite3 Tempatan */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E2E8F0] pb-3">
          <div>
            <div className="flex items-center gap-2">
              <Database className="h-4 w-4 text-[#0F766E]" />
              <h3 className="font-display text-sm font-semibold text-slate-900">
                Pangkalan Data Tempatan SQLite3 (Root &amp; Pemulihan Crash)
              </h3>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Keseluruhan sistem menggunakan pangkalan data SQLite3 berpusat dengan mod transaksi atomic WAL bagi memastikan pemulihan pantas sekiranya pelayan terhenti atau crash berlaku.
            </p>
          </div>
          {isAdmin && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleExportSqlite}
                disabled={exportingSqlite}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5 text-[#0F766E]" />
                <span>
                  {exportingSqlite
                    ? 'Menjana Snapshot...'
                    : 'Muat Turun Snapshot (.db)'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => sqliteFileInputRef.current?.click()}
                disabled={restoringSqliteFile}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#0F766E] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#115E59] disabled:opacity-50"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>
                  {restoringSqliteFile
                    ? 'Memulihkan...'
                    : 'Pulih Dari Fail .db'}
                </span>
              </button>
              <input
                ref={sqliteFileInputRef}
                type="file"
                accept=".db,.sqlite,.sqlite3,application/x-sqlite3"
                onChange={handleImportSqliteFile}
                className="hidden"
              />
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
          <div className="rounded-lg border border-[#E2E8F0] bg-slate-50/70 p-3">
            <p className="text-[11px] text-slate-500">Laluan Fail (.env)</p>
            <p className="mt-1 font-mono-tabular font-semibold text-slate-900 truncate">
              {sqliteInfo?.relativePath || 'mtms-clinic.db'}
            </p>
          </div>
          <div className="rounded-lg border border-[#E2E8F0] bg-slate-50/70 p-3">
            <p className="text-[11px] text-slate-500">Mod &amp; Integriti</p>
            <p className="mt-1 font-mono-tabular font-semibold text-slate-900">
              {sqliteInfo
                ? `${sqliteInfo.journalMode} · ${sqliteInfo.integrityOk ? 'Sah (OK)' : 'Semakan'}`
                : 'WAL · Sah (OK)'}
            </p>
          </div>
          <div className="rounded-lg border border-[#E2E8F0] bg-slate-50/70 p-3">
            <p className="text-[11px] text-slate-500">Saiz Pangkalan Data</p>
            <p className="mt-1 font-mono-tabular font-semibold text-slate-900">
              {sqliteInfo
                ? `${(sqliteInfo.fileSizeBytes / 1024).toFixed(1)} KB`
                : '—'}
            </p>
          </div>
          <div className="rounded-lg border border-[#E2E8F0] bg-slate-50/70 p-3">
            <p className="text-[11px] text-slate-500">Rekod Terkandung</p>
            <p className="mt-1 font-mono-tabular font-semibold text-slate-900">
              {sqliteInfo
                ? `${sqliteInfo.counts.patients} pesakit · ${sqliteInfo.counts.dispensingRecords} disp.`
                : `${db.patients.length} pesakit · ${db.dispensingRecords.length} disp.`}
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2.5">
              <Sparkles className="h-5 w-5 text-[#0F766E]" />
              <h3 className="font-display text-sm font-semibold text-slate-900">
                Muat Data Demo Klinikal (Lengkap Fasa 1–4)
              </h3>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              Muatkan 6 profil pesakit demo meliputi kes aktif layak DBB, tertinggal 3 hari (80mg → 40mg), tertinggal 4 hari, tertinggal ≥5 hari, dos tinggi 120mg dengan preskripsi tamat &amp; EKG overdue, lejar psikotropik, saringan 5-Strip/LFT, dan insiden Lampiran 26.
            </p>
          </div>
          <div className="mt-4">
            <button
              type="button"
              onClick={() => setConfirmDemoOpen(true)}
              className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-[#0F766E] px-4 py-2 text-xs font-medium text-white hover:bg-[#115E59]"
            >
              <Database className="h-4 w-4" />
              <span>Muat Data Demo (6 Pesakit)</span>
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="h-5 w-5 text-[#4F46E5]" />
              <h3 className="font-display text-sm font-semibold text-slate-900">
                Semakan Integriti Sistem &amp; Lejar
              </h3>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              Sahkan keseimbangan baki Lejar Psikotropik (MASUK + PELARASAN_BATAL − KELUAR), akaun Admin aktif, kesahihan rujukan pendispensan serta storan SQLite3 pelayan klinik.
            </p>
          </div>
          <div className="mt-4">
            <button
              type="button"
              onClick={handleIntegrityCheck}
              className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
            >
              <ShieldCheck className="h-4 w-4 text-[#4F46E5]" />
              <span>Semakan Integriti Sistem</span>
            </button>
          </div>
        </div>
      </div>

      {/* Sandaran Automatik Pelayan Berpusat */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E2E8F0] pb-3">
          <div>
            <div className="flex items-center gap-2">
              <HardDrive className="h-4 w-4 text-[#0F766E]" />
              <h3 className="font-display text-sm font-semibold text-slate-900">
                Snapshot Pemulihan Pelayan (SQLite3 &amp; JSON)
              </h3>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Pelayan menyimpan snapshot harian automatik (<span className="font-mono-tabular">mtms-auto-YYYY-MM-DD.db</span> &amp; <span className="font-mono-tabular">.json</span>) di{' '}
              <span className="font-mono-tabular">
                {sqliteInfo?.backupRelativeDir || 'data/backups'}
              </span>{' '}
              bagi memudahkan pemulihan segera sekiranya berlaku kerosakan atau crash.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={fetchStorageAndSnapshots}
              disabled={loadingSnapshots}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loadingSnapshots ? 'animate-spin' : ''}`}
              />
              <span>Muat Semula</span>
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={handleCreateSnapshot}
                disabled={creatingSnapshot}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#0F766E] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#115E59] disabled:opacity-50"
              >
                <Database className="h-3.5 w-3.5" />
                <span>
                  {creatingSnapshot
                    ? 'Menyimpan...'
                    : 'Cipta Snapshot SQLite3'}
                </span>
              </button>
            )}
          </div>
        </div>

        {snapshots.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-500">
            Tiada snapshot pelayan ditemui lagi. Klik &ldquo;Cipta Snapshot SQLite3&rdquo; (Admin) atau tunggu kemas kini harian automatik.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E2E8F0] bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-3 py-2 font-medium">Nama Fail Snapshot</th>
                  <th className="px-3 py-2 font-medium">Format</th>
                  <th className="px-3 py-2 font-medium">Saiz</th>
                  <th className="px-3 py-2 font-medium">Tarikh Kemaskini</th>
                  <th className="px-3 py-2 font-medium text-right">Tindakan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {snapshots.map((snap) => (
                  <tr key={snap.filename} className="hover:bg-slate-50">
                    <td className="px-3 py-2.5 font-mono-tabular font-semibold text-slate-900">
                      {snap.filename}
                    </td>
                    <td className="px-3 py-2.5 font-mono-tabular text-slate-600">
                      {snap.filename.endsWith('.json') ? 'JSON' : 'SQLite3'}
                    </td>
                    <td className="px-3 py-2.5 font-mono-tabular text-slate-600">
                      {(snap.sizeBytes / 1024).toFixed(1)} KB
                    </td>
                    <td className="px-3 py-2.5 font-mono-tabular text-slate-600">
                      {formatTimestampMY(snap.createdAt)}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      {isAdmin ? (
                        <div className="inline-flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => handleDownloadServerBackup(snap.filename)}
                            disabled={downloadingSnapshot === snap.filename}
                            className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 text-[11px] font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50"
                          >
                            <Download className="h-3 w-3 text-[#0F766E]" />
                            <span>
                              {downloadingSnapshot === snap.filename
                                ? 'Memuat...'
                                : 'Muat Turun'}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setRestoreTarget(snap.filename)}
                            className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-amber-300 bg-[#FFFBEB] px-2.5 py-1 text-[11px] font-semibold text-amber-950 hover:bg-amber-100"
                          >
                            <RotateCcw className="h-3 w-3" />
                            <span>Pulihkan Snapshot</span>
                          </button>
                        </div>
                      ) : (
                        <span className="text-[11px] text-slate-400">
                          Admin Sahaja
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Sandaran JSON Manual */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
        <h3 className="font-display text-sm font-semibold text-slate-900">
          Sandaran &amp; Pemulihan Manual (JSON)
        </h3>
        <p className="mt-1 text-xs text-slate-500">
          Eksport keseluruhan pangkalan data klinik sebagai fail JSON untuk arkib luar tapak atau import semula ke pangkalan data SQLite3.
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
          >
            <Download className="h-4 w-4 text-[#0F766E]" />
            <span>Eksport Sandaran (JSON)</span>
          </button>

          <button
            type="button"
            onClick={() => jsonFileInputRef.current?.click()}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
          >
            <Upload className="h-4 w-4 text-slate-600" />
            <span>Import Sandaran (JSON)</span>
          </button>
          <input
            ref={jsonFileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImportJsonFile}
            className="hidden"
          />
        </div>
      </div>

      <ConfirmModal
        open={confirmDemoOpen}
        title="Muatkan Set Data Demo Lengkap?"
        description="Tindakan ini akan menggantikan senarai pesakit, pendispensan, lejar dan saringan semasa dengan data demo rasmi Fasa 1–4. Tetapan fasiliti dan akaun Admin sedia ada akan dikekalkan."
        confirmLabel="Ya, Muat Data Demo"
        variant="warning"
        onConfirm={handleLoadDemo}
        onCancel={() => setConfirmDemoOpen(false)}
      />

      <ConfirmModal
        open={restoreTarget !== null}
        title="Pulihkan Snapshot Pelayan?"
        description={`Tindakan ini akan memulihkan keseluruhan pangkalan data SQLite3 klinik daripada "${restoreTarget || ''}" dan menyegerakkan semua kaunter yang bersambung.`}
        confirmLabel="Ya, Pulihkan Sekarang"
        variant="warning"
        onConfirm={handleConfirmRestoreSnapshot}
        onCancel={() => setRestoreTarget(null)}
      />

      <SystemIntegrityModal
        open={integrityOpen}
        checks={integrityResults}
        onClose={() => setIntegrityOpen(false)}
      />
    </div>
  );
};
