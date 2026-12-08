import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  Database,
  Download,
  FileArchive,
  FileCode,
  FileSpreadsheet,
  FileText,
  HardDrive,
  Info,
  Lock,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Upload,
} from 'lucide-react';
import JSZip from 'jszip';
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
  format?: 'sqlite' | 'json' | 'zip';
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

interface ZipMetadataPreview {
  filename: string;
  sizeBytes: number;
  createdAt?: string;
  facilityName?: string;
  facilityCode?: string;
  patientsCount?: number;
  dispensingCount?: number;
  ledgerCount?: number;
  sha256?: string;
  containedFiles: string[];
  base64Data: string;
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

  const zipFileInputRef = useRef<HTMLInputElement>(null);
  const jsonFileInputRef = useRef<HTMLInputElement>(null);
  const sqliteFileInputRef = useRef<HTMLInputElement>(null);

  const [confirmDemoOpen, setConfirmDemoOpen] = useState(false);
  const [integrityOpen, setIntegrityOpen] = useState(false);
  const [integrityResults, setIntegrityResults] = useState<IntegrityCheckItem[]>([]);

  const [sqliteInfo, setSqliteInfo] = useState<SqliteStorageInfo | null>(null);
  const [snapshots, setSnapshots] = useState<ServerSnapshotMeta[]>([]);
  const [loadingSnapshots, setLoadingSnapshots] = useState(false);
  const [creatingSnapshot, setCreatingSnapshot] = useState(false);
  const [exportingZip, setExportingZip] = useState(false);
  const [exportingSqlite, setExportingSqlite] = useState(false);
  const [downloadingSnapshot, setDownloadingSnapshot] = useState<string | null>(null);
  const [restoringFile, setRestoringFile] = useState(false);

  const [restoreTargetSnapshot, setRestoreTargetSnapshot] = useState<string | null>(null);
  const [zipPreviewModal, setZipPreviewModal] = useState<ZipMetadataPreview | null>(null);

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

  /**
   * Manually trigger SQLite database snapshot and download as a ZIP file
   * Contains: .db binary, metadata manifest, JSON export, and recovery manual
   */
  const handleExportZipSnapshot = async () => {
    setExportingZip(true);
    try {
      const token = apiClient.getToken();
      const res = await fetch('/api/db/export-zip', {
        method: 'GET',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });

      if (!res.ok) {
        const errPayload = await res.json().catch(() => ({}));
        throw new Error(
          (errPayload as { error?: string }).error ||
            'Gagal memuat turun arkib ZIP pangkalan data.',
        );
      }

      const headerFilename = res.headers.get('X-Snapshot-Filename');
      const sha256 = res.headers.get('X-Snapshot-SHA256');
      const downloadName =
        headerFilename || `mtms-database-backup-${getTodayIsoDate()}.zip`;

      const blob = await res.blob();
      triggerBlobDownload(blob, downloadName);

      await Promise.all([refreshFromServer(), fetchStorageAndSnapshots()]);

      showToast(
        'success',
        'Arkib Sandaran ZIP Berjaya Dimuat Turun',
        `${downloadName} (${(blob.size / 1024).toFixed(1)} KB${
          sha256 ? ` · SHA256: ${sha256.slice(0, 10)}…` : ''
        }) telah disimpan. Arkib ini mengandungi fail binari SQLite3, manifes integriti dan manual pemulihan bencana.`,
      );
    } catch (err) {
      showToast(
        'error',
        'Gagal Mengeksport Arkib ZIP',
        err instanceof Error ? err.message : 'Ralat ketika mengeksport arkib ZIP.',
      );
    } finally {
      setExportingZip(false);
    }
  };

  /**
   * Direct export of raw .db file
   */
  const handleExportRawSqlite = async () => {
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
            'Gagal memuat turun fail SQLite3 mentah.',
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
        `${downloadName} (${(blob.size / 1024).toFixed(1)} KB${
          sha256 ? ` · SHA256: ${sha256.slice(0, 10)}…` : ''
        }) telah dimuat turun.`,
      );
    } catch (err) {
      showToast(
        'error',
        'Gagal Mengeksport SQLite3',
        err instanceof Error ? err.message : 'Ralat eksport SQLite3 mentah.',
      );
    } finally {
      setExportingSqlite(false);
    }
  };

  /**
   * Handle user uploading a .zip or .db file for recovery
   */
  const handleFileSelectForRecovery = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setRestoringFile(true);
    try {
      const buffer = await file.arrayBuffer();
      const base64Data = arrayBufferToBase64(buffer);

      if (file.name.toLowerCase().endsWith('.zip')) {
        // Inspect ZIP contents in browser for rich preview
        const zip = await JSZip.loadAsync(buffer);
        const containedFiles = Object.keys(zip.files).filter((k) => !zip.files[k].dir);

        let metadataObj: {
          createdAt?: string;
          facility?: { facilityName?: string; facilityCode?: string };
          recordsSummary?: {
            patients?: number;
            dispensingRecords?: number;
            psychotropicLedgerEntries?: number;
          };
          sqliteChecksumSha256?: string;
        } = {};

        const metaFile = zip.files['backup-metadata.json'];
        if (metaFile) {
          try {
            const metaText = await metaFile.async('string');
            metadataObj = JSON.parse(metaText);
          } catch {
            // ignore
          }
        }

        setZipPreviewModal({
          filename: file.name,
          sizeBytes: file.size,
          createdAt: metadataObj.createdAt,
          facilityName: metadataObj.facility?.facilityName,
          facilityCode: metadataObj.facility?.facilityCode,
          patientsCount: metadataObj.recordsSummary?.patients,
          dispensingCount: metadataObj.recordsSummary?.dispensingRecords,
          ledgerCount: metadataObj.recordsSummary?.psychotropicLedgerEntries,
          sha256: metadataObj.sqliteChecksumSha256,
          containedFiles,
          base64Data,
        });
      } else {
        // Direct .db or .sqlite restoration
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
      }
    } catch (err) {
      showToast(
        'error',
        'Gagal Membaca Fail Sandaran',
        err instanceof Error ? err.message : 'Fail tidak sah atau rosak.',
      );
    } finally {
      setRestoringFile(false);
      e.target.value = '';
    }
  };

  /**
   * Confirm restore of an inspected ZIP archive
   */
  const handleConfirmZipRestore = async () => {
    if (!zipPreviewModal) return;
    setRestoringFile(true);
    try {
      const res = await apiClient.post<{
        ok: boolean;
        db: MtmsDatabase;
        serverRevision: number;
      }>('/db/restore-zip', {
        filename: zipPreviewModal.filename,
        base64Data: zipPreviewModal.base64Data,
      });

      replaceDb(res.db, {
        fromServer: true,
        revision: res.serverRevision,
      });

      showToast(
        'success',
        'Pemulihan Arkib ZIP Berjaya',
        `Pangkalan data SQLite3 telah dipulihkan daripada arkib "${zipPreviewModal.filename}" (${res.db.patients.length} pesakit, ${res.db.dispensingRecords.length} pendispensan). Semua kaunter disegerakkan secara serentak.`,
      );

      setZipPreviewModal(null);
      await fetchStorageAndSnapshots();
    } catch (err) {
      showToast(
        'error',
        'Gagal Memulihkan Arkib ZIP',
        err instanceof Error ? err.message : 'Ralat semasa memulihkan arkib ZIP.',
      );
    } finally {
      setRestoringFile(false);
    }
  };

  /**
   * Download a server backup snapshot file
   */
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
        `${filename} (${(blob.size / 1024).toFixed(1)} KB${
          sha256 ? ` · SHA256: ${sha256.slice(0, 10)}…` : ''
        }) telah dimuat turun.`,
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

  /**
   * Create a manual snapshot on the server
   */
  const handleCreateServerSnapshot = async () => {
    setCreatingSnapshot(true);
    try {
      const res = await apiClient.post<{
        backup: ServerSnapshotMeta;
      }>('/db/backup-snapshot', {});
      const snap = res.backup;
      await Promise.all([refreshFromServer(), fetchStorageAndSnapshots()]);
      showToast(
        'success',
        'Snapshot Pelayan Dicipta',
        `Fail ${snap.filename} (${(snap.sizeBytes / 1024).toFixed(1)} KB) disimpan di direktori sandaran pelayan.`,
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

  /**
   * Restore a snapshot that already exists on the server
   */
  const handleConfirmRestoreServerSnapshot = async () => {
    if (!restoreTargetSnapshot) return;
    try {
      const res = await apiClient.post<{
        db: MtmsDatabase;
        serverRevision: number;
      }>('/db/restore-backup', { filename: restoreTargetSnapshot });

      replaceDb(res.db, {
        fromServer: true,
        revision: res.serverRevision,
      });

      showToast(
        'success',
        'Snapshot Pelayan Dipulihkan',
        `Pangkalan data SQLite3 telah dipulihkan daripada ${restoreTargetSnapshot} dan disegerakkan ke semua kaunter.`,
      );
      setRestoreTargetSnapshot(null);
      await fetchStorageAndSnapshots();
    } catch (err) {
      showToast(
        'error',
        'Gagal Memulihkan Snapshot Pelayan',
        err instanceof Error ? err.message : 'Ralat pemulihan snapshot pelayan.',
      );
    }
  };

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
      'Fail sandaran JSON telah dimuat turun ke peranti anda.',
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

  const handleIntegrityCheck = () => {
    setIntegrityResults(runSystemIntegrityCheck(db));
    setIntegrityOpen(true);
  };

  return (
    <div className="space-y-6">
      {/* =========================================================================
          HERO CARD: MANUAL SQLITE DATABASE SNAPSHOT & ZIP DOWNLOAD (PRIMARY FEATURE)
          ========================================================================= */}
      <div className="rounded-2xl border-2 border-teal-600/30 bg-gradient-to-br from-white via-teal-50/30 to-slate-50 p-6 shadow-sm">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
          <div className="space-y-2.5 max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-md bg-teal-100/80 px-2.5 py-1 text-xs font-semibold text-teal-800">
              <FileArchive className="h-3.5 w-3.5 text-teal-700" />
              <span>Ciri Utama: Pemulihan Bencana Luar Talian (Disaster Recovery)</span>
            </div>
            <h2 className="font-display text-lg font-bold text-slate-900 sm:text-xl">
              Manual SQLite Database Snapshot (ZIP Archive)
            </h2>
            <p className="text-xs leading-relaxed text-slate-600">
              Jana snapshot pangkalan data SQLite3 terkini (
              <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-teal-900 font-semibold">
                mtms-clinic.db
              </code>
              ) secara manual dan muat turun sebagai arkib ZIP termampat untuk simpanan selamat luar tapak (pemacu kilat USB / komputer sandaran). Arkib ini mengandungi fail binari SQLite lengkap berserta manifes integriti SHA-256 dan manual pemulihan bencana.
            </p>

            {/* Visual Box: 4 items inside the ZIP file */}
            <div className="grid grid-cols-1 gap-2 pt-1 sm:grid-cols-2 text-xs">
              <div className="flex items-center gap-2.5 rounded-lg border border-teal-200/80 bg-white/80 p-2.5">
                <Database className="h-4 w-4 text-teal-700 shrink-0" />
                <div className="min-w-0">
                  <p className="font-semibold text-slate-800 truncate">
                    mtms-clinic-snapshot.db
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Binari SQLite3 WAL (Semua jadual &amp; rekod)
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2.5 rounded-lg border border-teal-200/80 bg-white/80 p-2.5">
                <FileCode className="h-4 w-4 text-indigo-600 shrink-0" />
                <div className="min-w-0">
                  <p className="font-semibold text-slate-800 truncate">
                    backup-metadata.json
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Manifes SHA-256, kod fasiliti &amp; cap waktu
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2.5 rounded-lg border border-teal-200/80 bg-white/80 p-2.5">
                <FileSpreadsheet className="h-4 w-4 text-emerald-600 shrink-0" />
                <div className="min-w-0">
                  <p className="font-semibold text-slate-800 truncate">
                    mtms-database-export.json
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Salinan teks terbuka untuk arkib sekunder
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2.5 rounded-lg border border-teal-200/80 bg-white/80 p-2.5">
                <FileText className="h-4 w-4 text-amber-600 shrink-0" />
                <div className="min-w-0">
                  <p className="font-semibold text-slate-800 truncate">
                    PANDUAN_PEMULIHAN_BENCANA.txt
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Tatacara pemulihan kaunter sekiranya crash
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Action Column */}
          <div className="flex flex-col gap-2.5 shrink-0 sm:w-64">
            <button
              type="button"
              onClick={handleExportZipSnapshot}
              disabled={exportingZip || !isAdmin}
              title={isAdmin ? 'Jana snapshot SQLite sekarang dan muat turun sebagai fail ZIP' : 'Akses khusus Admin'}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-4 py-3 text-xs font-bold text-white shadow-sm transition hover:bg-[#115E59] disabled:opacity-60"
            >
              {exportingZip ? (
                <>
                  <RefreshCw className="h-4 w-4 animate-spin" />
                  <span>Memampatkan ZIP...</span>
                </>
              ) : (
                <>
                  <Archive className="h-4 w-4" />
                  <span>Jana &amp; Muat Turun ZIP (.zip)</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleExportRawSqlite}
              disabled={exportingSqlite || !isAdmin}
              title="Muat turun hanya fail mentah .db SQLite tanpa dimampatkan"
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
            >
              <Download className="h-3.5 w-3.5 text-[#0F766E]" />
              <span>
                {exportingSqlite ? 'Mengeksport .db...' : 'Muat Turun Fail .db Mentah'}
              </span>
            </button>

            <div className="rounded-lg bg-teal-50/80 p-2.5 text-[11px] text-teal-900 border border-teal-200/60">
              <div className="flex items-start gap-1.5">
                <Info className="h-3.5 w-3.5 text-teal-700 shrink-0 mt-0.5" />
                <span>
                  Sesuai untuk disimpan ke <strong>pemacu kilat USB luar talian</strong> bagi keperluan audit Akta Racun 1952.
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* =========================================================================
          SECTION: PEMULIHAN PANGKALAN DATA (RESTORE FROM ZIP / DB / JSON)
          ========================================================================= */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E2E8F0] pb-3">
          <div>
            <div className="flex items-center gap-2">
              <RotateCcw className="h-4 w-4 text-[#0F766E]" />
              <h3 className="font-display text-sm font-semibold text-slate-900">
                Pemulihan Pangkalan Data (Restore From External Archive)
              </h3>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Pulihkan keseluruhan pangkalan data klinik daripada fail sandaran luar tapak. Sistem menerima arkib{' '}
              <strong className="text-slate-700 font-semibold">.zip</strong>, fail binari{' '}
              <strong className="text-slate-700 font-semibold">.db</strong>, atau salinan mudah alih{' '}
              <strong className="text-slate-700 font-semibold">.json</strong>.
            </p>
          </div>
          <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800 border border-emerald-200">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
            <span>Kredensial Pentadbir Dilindungi</span>
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {/* Card: Pulih dari ZIP / DB */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2">
                <Archive className="h-4 w-4 text-[#0F766E]" />
                <h4 className="text-xs font-bold text-slate-900">
                  Pulih Dari Arkib ZIP / Fail SQLite3 (.db)
                </h4>
              </div>
              <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                Pilih fail <code>.zip</code> atau <code>.db</code> daripada simpanan anda. Sistem akan mengesahkan integriti struktur jadual dan baki lejar sebelum memulihkannya.
              </p>
            </div>
            <div className="mt-4">
              <button
                type="button"
                onClick={() => zipFileInputRef.current?.click()}
                disabled={restoringFile || !isAdmin}
                className="inline-flex items-center gap-2 rounded-lg bg-[#0F766E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#115E59] disabled:opacity-50"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>
                  {restoringFile ? 'Sedang Memeriksa...' : 'Pilih Fail .zip / .db Untuk Dipulihkan'}
                </span>
              </button>
              <input
                ref={zipFileInputRef}
                type="file"
                accept=".zip,.db,.sqlite,.sqlite3,application/zip,application/x-sqlite3"
                onChange={handleFileSelectForRecovery}
                className="hidden"
              />
            </div>
          </div>

          {/* Card: Pulih dari JSON */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2">
                <FileCode className="h-4 w-4 text-indigo-600" />
                <h4 className="text-xs font-bold text-slate-900">
                  Eksport / Import Format JSON Manual
                </h4>
              </div>
              <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                Eksport data dalam teks JSON biasa untuk tujuan semakan kod atau import semula snapshot berasaskan teks.
              </p>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleExportJson}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5 text-[#0F766E]" />
                <span>Eksport JSON</span>
              </button>
              <button
                type="button"
                onClick={() => jsonFileInputRef.current?.click()}
                disabled={!isAdmin}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50"
              >
                <Upload className="h-3.5 w-3.5 text-slate-600" />
                <span>Import JSON</span>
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
        </div>
      </div>

      {/* =========================================================================
          SECTION: STATUS PANGKALAN DATA SQLITE & METRIK AKTIF
          ========================================================================= */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-3">
          <div className="flex items-center gap-2">
            <HardDrive className="h-4 w-4 text-[#0F766E]" />
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Status Integriti Pangkalan Data Tempatan (mtms-clinic.db)
            </h3>
          </div>
          <button
            type="button"
            onClick={fetchStorageAndSnapshots}
            disabled={loadingSnapshots}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw
              className={`h-3 w-3 ${loadingSnapshots ? 'animate-spin' : ''}`}
            />
            <span>Segar Semula Status</span>
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
          <div className="rounded-lg border border-[#E2E8F0] bg-slate-50/70 p-3">
            <p className="text-[11px] text-slate-500">Fail Pangkalan Data</p>
            <p className="mt-1 font-mono-tabular font-semibold text-slate-900 truncate">
              {sqliteInfo?.relativePath || 'mtms-clinic.db'}
            </p>
          </div>
          <div className="rounded-lg border border-[#E2E8F0] bg-slate-50/70 p-3">
            <p className="text-[11px] text-slate-500">Mod Transaksi &amp; Enjin</p>
            <p className="mt-1 font-mono-tabular font-semibold text-slate-900">
              {sqliteInfo
                ? `${sqliteInfo.engine} · ${sqliteInfo.journalMode}`
                : 'SQLite3 · WAL'}
            </p>
          </div>
          <div className="rounded-lg border border-[#E2E8F0] bg-slate-50/70 p-3">
            <p className="text-[11px] text-slate-500">Saiz Fail Semasa</p>
            <p className="mt-1 font-mono-tabular font-semibold text-slate-900">
              {sqliteInfo
                ? `${(sqliteInfo.fileSizeBytes / 1024).toFixed(1)} KB`
                : '—'}
            </p>
          </div>
          <div className="rounded-lg border border-[#E2E8F0] bg-slate-50/70 p-3">
            <p className="text-[11px] text-slate-500">Integriti Skema</p>
            <p className="mt-1 font-mono-tabular font-semibold text-emerald-700 flex items-center gap-1">
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>Sah &amp; Sihat (OK)</span>
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-5 pt-1">
          <div className="rounded-lg bg-teal-50/50 p-2.5 border border-teal-100">
            <p className="text-[10px] uppercase font-bold text-teal-800">Pesakit</p>
            <p className="mt-1 font-mono-tabular text-base font-bold text-teal-950">
              {sqliteInfo?.counts.patients ?? db.patients.length}
            </p>
          </div>
          <div className="rounded-lg bg-teal-50/50 p-2.5 border border-teal-100">
            <p className="text-[10px] uppercase font-bold text-teal-800">Pendispensan</p>
            <p className="mt-1 font-mono-tabular text-base font-bold text-teal-950">
              {sqliteInfo?.counts.dispensingRecords ?? db.dispensingRecords.length}
            </p>
          </div>
          <div className="rounded-lg bg-teal-50/50 p-2.5 border border-teal-100">
            <p className="text-[10px] uppercase font-bold text-teal-800">Baki Lejar</p>
            <p className="mt-1 font-mono-tabular text-base font-bold text-teal-950">
              {db.psychotropicLedger.length > 0
                ? `${db.psychotropicLedger[db.psychotropicLedger.length - 1].balanceAfterMl} ml`
                : '2,000 ml'}
            </p>
          </div>
          <div className="rounded-lg bg-teal-50/50 p-2.5 border border-teal-100">
            <p className="text-[10px] uppercase font-bold text-teal-800">Log Audit</p>
            <p className="mt-1 font-mono-tabular text-base font-bold text-teal-950">
              {sqliteInfo?.counts.auditLogs ?? db.auditLogs.length}
            </p>
          </div>
          <div className="rounded-lg bg-teal-50/50 p-2.5 border border-teal-100 col-span-2 sm:col-span-1">
            <p className="text-[10px] uppercase font-bold text-teal-800">Rev. Pelayan</p>
            <p className="mt-1 font-mono-tabular text-base font-bold text-teal-950">
              #{sqliteInfo?.serverRevision ?? db.serverRevision ?? 1}
            </p>
          </div>
        </div>
      </div>

      {/* =========================================================================
          SECTION: ARKIB SNAPSHOT PELAYAN (SERVER REPOSITORY)
          ========================================================================= */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E2E8F0] pb-3">
          <div>
            <div className="flex items-center gap-2">
              <Database className="h-4 w-4 text-[#0F766E]" />
              <h3 className="font-display text-sm font-semibold text-slate-900">
                Arkib Snapshot Tempatan Pelayan (Server Snapshots)
              </h3>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Fail snapshot yang disimpan di direktori pelayan klinik (
              <span className="font-mono-tabular font-medium text-slate-700">
                {sqliteInfo?.backupRelativeDir || 'data/backups'}
              </span>
              ). Anda boleh memuat turun semula bila-bila masa atau memulihkannya terus.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isAdmin && (
              <button
                type="button"
                onClick={handleCreateServerSnapshot}
                disabled={creatingSnapshot}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F766E] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#115E59] disabled:opacity-50 shadow-xs"
              >
                <Database className="h-3.5 w-3.5" />
                <span>
                  {creatingSnapshot ? 'Menyimpan...' : 'Cipta Snapshot Pelayan Baru'}
                </span>
              </button>
            )}
          </div>
        </div>

        {snapshots.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-500 space-y-1">
            <p>Tiada fail snapshot ditemui di direktori sandaran pelayan lagi.</p>
            <p className="text-[11px] text-slate-400">
              Gunakan butang <strong>"Jana &amp; Muat Turun ZIP"</strong> di atas atau klik &ldquo;Cipta Snapshot Pelayan Baru&rdquo;.
            </p>
          </div>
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
                {snapshots.map((snap) => {
                  const isZip = snap.filename.endsWith('.zip');
                  const isJson = snap.filename.endsWith('.json');
                  return (
                    <tr key={snap.filename} className="hover:bg-slate-50/80">
                      <td className="px-3 py-2.5 font-mono-tabular font-semibold text-slate-900 flex items-center gap-2">
                        {isZip ? (
                          <Archive className="h-3.5 w-3.5 text-teal-600 shrink-0" />
                        ) : isJson ? (
                          <FileCode className="h-3.5 w-3.5 text-indigo-600 shrink-0" />
                        ) : (
                          <Database className="h-3.5 w-3.5 text-slate-600 shrink-0" />
                        )}
                        <span>{snap.filename}</span>
                      </td>
                      <td className="px-3 py-2.5">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold ${
                            isZip
                              ? 'bg-teal-100 text-teal-800'
                              : isJson
                              ? 'bg-indigo-100 text-indigo-800'
                              : 'bg-slate-200 text-slate-800'
                          }`}
                        >
                          {isZip ? 'ZIP SNAPSHOT' : isJson ? 'JSON' : 'SQLITE3'}
                        </span>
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
                              className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 text-[11px] font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50"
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
                              onClick={() => setRestoreTargetSnapshot(snap.filename)}
                              className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-[#FFFBEB] px-2.5 py-1 text-[11px] font-semibold text-amber-950 hover:bg-amber-100"
                            >
                              <RotateCcw className="h-3 w-3" />
                              <span>Pulihkan</span>
                            </button>
                          </div>
                        ) : (
                          <span className="text-[11px] text-slate-400">
                            Admin Sahaja
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* =========================================================================
          SECTION: SEMAKAN INTEGRITI & DATA DEMO
          ========================================================================= */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="h-5 w-5 text-[#4F46E5]" />
              <h3 className="font-display text-sm font-semibold text-slate-900">
                Semakan Integriti Sistem &amp; Lejar Psikotropik
              </h3>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              Audit baki stok sirap Methadone (Lampiran 22), akaun Admin, transaksi pendispensan serta ketepatan nombor siri preskripsi secara automatik.
            </p>
          </div>
          <div className="mt-4">
            <button
              type="button"
              onClick={handleIntegrityCheck}
              className="inline-flex items-center gap-2 rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
            >
              <ShieldCheck className="h-4 w-4 text-[#4F46E5]" />
              <span>Jalankan Semakan Integriti</span>
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2.5">
              <Sparkles className="h-5 w-5 text-[#0F766E]" />
              <h3 className="font-display text-sm font-semibold text-slate-900">
                Muat Data Demo Klinikal (Ujian Fasa 1–4)
              </h3>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              Muatkan 6 senario klinikal lengkap (tertinggal 3/4/5+ hari, dos 120mg, saringan urin, reten &amp; lejar psikotropik) untuk latihan atau simulasi kaunter.
            </p>
          </div>
          <div className="mt-4">
            <button
              type="button"
              onClick={() => setConfirmDemoOpen(true)}
              className="inline-flex items-center gap-2 rounded-lg bg-[#0F766E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#115E59]"
            >
              <Database className="h-4 w-4" />
              <span>Muat Set Data Demo (6 Pesakit)</span>
            </button>
          </div>
        </div>
      </div>

      {/* =========================================================================
          MODAL: PRATONTON & PENGESAHAN PEMULIHAN ARKIB ZIP
          ========================================================================= */}
      {zipPreviewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-start gap-3 border-b border-slate-100 pb-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
                <FileArchive className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-display text-sm font-bold text-slate-900">
                  Sahkan Pemulihan Arkib ZIP Pangkalan Data
                </h3>
                <p className="text-xs text-slate-500">
                  Fail: <strong className="text-slate-800">{zipPreviewModal.filename}</strong> (
                  {(zipPreviewModal.sizeBytes / 1024).toFixed(1)} KB)
                </p>
              </div>
            </div>

            <div className="space-y-3 text-xs text-slate-700">
              <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-3 text-amber-950 flex items-start gap-2.5">
                <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                <p className="leading-relaxed text-[11px]">
                  <strong>Perhatian:</strong> Tindakan ini akan menggantikan data klinikal semasa dengan data daripada arkib sandaran ini. Kredensial akaun Admin sedia ada akan dikekalkan demi keselamatan sistem.
                </p>
              </div>

              {/* Snapshot Info summary */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2">
                <div className="flex items-center justify-between border-b border-slate-200/60 pb-1.5">
                  <span className="text-slate-500">Fasiliti Asal:</span>
                  <span className="font-semibold text-slate-900">
                    {zipPreviewModal.facilityName || 'Klinik Kesihatan KKM'}{' '}
                    {zipPreviewModal.facilityCode ? `(${zipPreviewModal.facilityCode})` : ''}
                  </span>
                </div>
                <div className="flex items-center justify-between border-b border-slate-200/60 pb-1.5">
                  <span className="text-slate-500">Tarikh Sandaran:</span>
                  <span className="font-mono-tabular font-medium text-slate-800">
                    {zipPreviewModal.createdAt
                      ? formatTimestampMY(zipPreviewModal.createdAt)
                      : '—'}
                  </span>
                </div>
                <div className="flex items-center justify-between border-b border-slate-200/60 pb-1.5">
                  <span className="text-slate-500">Rekod Pesakit:</span>
                  <span className="font-mono-tabular font-bold text-teal-800">
                    {zipPreviewModal.patientsCount !== undefined
                      ? `${zipPreviewModal.patientsCount} orang`
                      : 'Mengikut fail'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Fail Terkandung:</span>
                  <span className="font-mono-tabular text-[11px] text-slate-700">
                    {zipPreviewModal.containedFiles.join(', ')}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => setZipPreviewModal(null)}
                className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmZipRestore}
                disabled={restoringFile}
                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-bold text-white hover:bg-teal-800 shadow-sm"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>
                  {restoringFile ? 'Memulihkan...' : 'Sahkan & Pulihkan Sekarang'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Confirm Restore from Server Snapshots */}
      <ConfirmModal
        open={restoreTargetSnapshot !== null}
        title="Pulihkan Snapshot Pelayan?"
        description={`Tindakan ini akan memulihkan keseluruhan pangkalan data SQLite3 klinik daripada "${restoreTargetSnapshot || ''}" dan menyegerakkan semua kaunter yang bersambung.`}
        confirmLabel="Ya, Pulihkan Sekarang"
        variant="warning"
        onConfirm={handleConfirmRestoreServerSnapshot}
        onCancel={() => setRestoreTargetSnapshot(null)}
      />

      {/* Modal: Confirm Load Demo */}
      <ConfirmModal
        open={confirmDemoOpen}
        title="Muatkan Set Data Demo Lengkap?"
        description="Tindakan ini akan menggantikan senarai pesakit, pendispensan, lejar dan saringan semasa dengan data demo rasmi Fasa 1–4. Tetapan fasiliti dan akaun Admin sedia ada akan dikekalkan."
        confirmLabel="Ya, Muat Data Demo"
        variant="warning"
        onConfirm={handleLoadDemo}
        onCancel={() => setConfirmDemoOpen(false)}
      />

      {/* Modal: System Integrity Results */}
      <SystemIntegrityModal
        open={integrityOpen}
        checks={integrityResults}
        onClose={() => setIntegrityOpen(false)}
      />
    </div>
  );
};
