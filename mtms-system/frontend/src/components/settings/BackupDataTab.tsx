import React, { useRef, useState } from 'react';
import {
  Database,
  Download,
  ShieldCheck,
  Sparkles,
  Upload,
} from 'lucide-react';
import { useAppContext } from '../../context/AppContext';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import {
  exportDatabaseJson,
  importDatabaseJson,
  loadComprehensiveDemoData,
  runSystemIntegrityCheck,
  type IntegrityCheckItem,
} from '../../services/backupService';
import { ConfirmModal } from '../common/ConfirmModal';
import { SystemIntegrityModal } from '../common/SystemIntegrityModal';

export const BackupDataTab: React.FC = () => {
  const { db, replaceDb } = useAppContext();
  const { session } = useAuth();
  const { showToast } = useToast();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [confirmDemoOpen, setConfirmDemoOpen] = useState(false);
  const [integrityOpen, setIntegrityOpen] = useState(false);
  const [integrityResults, setIntegrityResults] = useState<
    IntegrityCheckItem[]
  >([]);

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

  const handleExport = () => {
    const nextDb = exportDatabaseJson(db, session);
    replaceDb(nextDb);
    showToast(
      'success',
      'Sandaran JSON Dieksport',
      'Fail sandaran telah dimuat turun ke peranti anda.',
    );
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const imported = importDatabaseJson(text, session);
      replaceDb(imported);
      showToast(
        'success',
        'Sandaran JSON Diimport',
        `${imported.patients.length} rekod pesakit berjaya dipulihkan.`,
      );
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
    <div className="space-y-5">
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
              Sahkan keseimbangan baki Lejar Psikotropik (MASUK − KELUAR), akaun Admin aktif, kesahihan rujukan pendispensan serta kapasiti storan luar talian <span className="font-mono-tabular">mtms_db_v1</span>.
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

      <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
        <h3 className="font-display text-sm font-semibold text-slate-900">
          Sandaran &amp; Pemulihan Luar Talian (JSON ↔ SQLite3)
        </h3>
        <p className="mt-1 text-xs text-slate-500">
          Fail sandaran JSON ini juga serasi dengan skrip pengimport SQLite3 (<span className="font-mono-tabular">backend/app/database/json_importer.py</span>).
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
          >
            <Download className="h-4 w-4 text-[#0F766E]" />
            <span>Eksport Sandaran (JSON)</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
          >
            <Upload className="h-4 w-4 text-slate-600" />
            <span>Import Sandaran (JSON)</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImportFile}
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

      <SystemIntegrityModal
        open={integrityOpen}
        checks={integrityResults}
        onClose={() => setIntegrityOpen(false)}
      />
    </div>
  );
};
