import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckSquare,
  ClipboardCheck,
  FileDown,
  FileEdit,
  FileSpreadsheet,
  PackagePlus,
  Printer,
  RotateCcw,
  Scale,
  Search,
  XCircle,
} from 'lucide-react';
import { StatusBadge } from '../components/common/StatusBadge';
import { VoidDispensingModal } from '../components/dispensing/VoidDispensingModal';
import { PrintPreviewModal } from '../components/documents/PrintPreviewModal';
import { DailyCheckAndFoundModal } from '../components/ledger/DailyCheckAndFoundModal';
import { DailyPsychotropicAuditPrint } from '../components/ledger/DailyPsychotropicAuditPrint';
import { LedgerAmendmentModal } from '../components/ledger/LedgerAmendmentModal';
import { PharmacistWorkloadPrint } from '../components/ledger/PharmacistWorkloadPrint';
import { PhysicalReconciliationView } from '../components/ledger/PhysicalReconciliationView';
import { PsychotropicIndentPrint } from '../components/ledger/PsychotropicIndentPrint';
import { StockInModal } from '../components/ledger/StockInModal';
import { MALAY_MONTHS } from '../constants/sopDefaults';
import { useAppContext } from '../context/AppContext';
import { useAuth } from '../hooks/useAuth';
import { useFacilitySettings } from '../hooks/useFacilitySettings';
import { useToast } from '../hooks/useToast';
import { appendAuditLog } from '../services/auditService';
import {
  addLedgerAmendmentNote,
  cancelPsychotropicIndent,
  computeBatchLotsInventory,
  createPsychotropicIndent,
  getActiveFefoBatch,
  getCurrentLedgerBalanceMl,
  getDailyLedgerUsageSummary,
  recalculateLedgerBalances,
  recordDailyCheckAndFound,
  recordLedgerStockIn,
} from '../services/ledgerService';
import type {
  DispensingRecord,
  PsychotropicIndentRecord,
  PsychotropicLedgerEntry,
} from '../types';
import {
  formatShortDate,
  formatTimestampMY,
  getTodayIsoDate,
} from '../utils/dateFormatters';
import { exportPharmacistWorkloadExcel } from '../utils/excelExporter';
import {
  exportDailyPsychotropicAuditPdf,
  exportOfficialPsychotropicLedgerPdf,
} from '../utils/pdfExporter';
import {
  compileDailyPsychotropicAuditReport,
  compilePharmacistWorkloadReport,
} from '../utils/reportCompiler';

type LedgerTab = 'lejar' | 'rekonsiliasi' | 'inden_terima' | 'beban_kerja';

export const PsychotropicLedgerPage: React.FC = () => {
  const { db, updateDb } = useAppContext();
  const { session, permissions } = useAuth();
  const { facility, sopConfig } = useFacilitySettings();
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState<LedgerTab>('lejar');

  const [stockInOpen, setStockInOpen] = useState(false);
  const [receivingIndent, setReceivingIndent] =
    useState<PsychotropicIndentRecord | null>(null);
  const [checkFoundOpen, setCheckFoundOpen] = useState(false);
  const [amendEntry, setAmendEntry] = useState<PsychotropicLedgerEntry | null>(
    null,
  );

  // Borang Inden form state
  const today = getTodayIsoDate();
  const [indentDate, setIndentDate] = useState(today);
  const [indentNo, setIndentNo] = useState('');
  const [supplierName, setSupplierName] = useState(
    'Stor Perubatan Negeri / Farmasi Logistik',
  );
  const [requestedBottles1L, setRequestedBottles1L] = useState(2);
  const [reasonNotes, setReasonNotes] = useState(
    'Penambahan stok operasi bulanan untuk bekalan DOT dan DBB pesakit aktif.',
  );
  const [printIndentTarget, setPrintIndentTarget] =
    useState<PsychotropicIndentRecord | null>(null);

  // Tab 3: Penggunaan Harian & Beban Kerja Pegawai Farmasi
  const [initialNow] = useState(() => new Date());
  const [targetDailyDate, setTargetDailyDate] = useState(today);
  const [selectedMonth, setSelectedMonth] = useState(initialNow.getMonth() + 1);
  const [selectedYear, setSelectedYear] = useState(initialNow.getFullYear());
  const [workloadSearch, setWorkloadSearch] = useState('');
  const [workloadPrintOpen, setWorkloadPrintOpen] = useState(false);

  // Eksport PDF Audit Lejar Psikotropik Harian & Buku Daftar Rasmi (Lampiran 22)
  const [auditPdfDate, setAuditPdfDate] = useState(today);
  const [ledgerPdfStart, setLedgerPdfStart] = useState('');
  const [ledgerPdfEnd, setLedgerPdfEnd] = useState('');
  const [dailyAuditPrintOpen, setDailyAuditPrintOpen] = useState(false);
  const [voidTargetRecord, setVoidTargetRecord] =
    useState<DispensingRecord | null>(null);

  const availableYears = useMemo(() => {
    const baseYear = initialNow.getFullYear();
    const startYear = Math.min(2024, baseYear - 2);
    const endYear = Math.max(2027, baseYear + 1);
    const years: number[] = [];
    for (let y = startYear; y <= endYear; y += 1) years.push(y);
    return years;
  }, [initialNow]);

  const strengthPerMl = sopConfig.methadoneStrengthMgPerMl || 5;
  const liveLedgerEntries = useMemo(
    () => recalculateLedgerBalances(db.psychotropicLedger, strengthPerMl),
    [db.psychotropicLedger, strengthPerMl],
  );
  const currentBalanceMl = getCurrentLedgerBalanceMl(liveLedgerEntries);
  const currentBalanceMg = Number(
    (currentBalanceMl * strengthPerMl).toFixed(2),
  );
  const isLowStock = currentBalanceMl < 500;

  const batchLots = useMemo(
    () => computeBatchLotsInventory(db, today),
    [db, today],
  );
  const activeFefoLot = useMemo(
    () => getActiveFefoBatch(db, today),
    [db, today],
  );
  const expiringOrExpiredLots = useMemo(
    () =>
      batchLots.filter(
        (l) => l.remainingMl > 0.01 && (l.isExpired || l.isNearExpiry30 || l.isNearExpiry60),
      ),
    [batchLots],
  );

  const filteredLedgerForPdf = useMemo(() => {
    return liveLedgerEntries.filter((e) => {
      if (ledgerPdfStart && e.entryDate < ledgerPdfStart) return false;
      if (ledgerPdfEnd && e.entryDate > ledgerPdfEnd) return false;
      return true;
    });
  }, [liveLedgerEntries, ledgerPdfStart, ledgerPdfEnd]);

  const activeDispensingMap = useMemo(() => {
    const map = new Map<string, DispensingRecord>();
    for (const d of db.dispensingRecords) {
      map.set(d.id, d);
    }
    return map;
  }, [db.dispensingRecords]);

  const todayUsage = useMemo(
    () => getDailyLedgerUsageSummary(db, today),
    [db, today],
  );

  const todayReconciliation = db.dailyReconciliations.find(
    (r) => r.date === today,
  );

  const stockInEntries = useMemo(
    () =>
      [...liveLedgerEntries]
        .filter((e) => e.entryType === 'MASUK')
        .reverse(),
    [liveLedgerEntries],
  );

  const pharmacistWorkloadReport = useMemo(
    () =>
      compilePharmacistWorkloadReport(
        db,
        selectedYear,
        selectedMonth,
        targetDailyDate,
      ),
    [db, selectedYear, selectedMonth, targetDailyDate],
  );

  const dailyAuditReport = useMemo(
    () => compileDailyPsychotropicAuditReport(db, auditPdfDate),
    [db, auditPdfDate],
  );

  const filteredWorkloadItems = useMemo(() => {
    const q = workloadSearch.trim().toLowerCase();
    if (!q) return pharmacistWorkloadReport.items;
    return pharmacistWorkloadReport.items.filter(
      (item) =>
        item.patientOrTarget.toLowerCase().includes(q) ||
        item.referenceNo.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.performedBy.toLowerCase().includes(q) ||
        item.details.toLowerCase().includes(q),
    );
  }, [pharmacistWorkloadReport.items, workloadSearch]);

  const filteredDispensingLines = useMemo(() => {
    const q = workloadSearch.trim().toLowerCase();
    if (!q) return pharmacistWorkloadReport.dispensingLineListing;
    return pharmacistWorkloadReport.dispensingLineListing.filter(
      (item) =>
        item.fileNo.toLowerCase().includes(q) ||
        item.patientName.toLowerCase().includes(q) ||
        item.address.toLowerCase().includes(q) ||
        item.prescriptionSerialNo.toLowerCase().includes(q) ||
        item.doseMgMlLabel.toLowerCase().includes(q) ||
        item.verifiedBy.toLowerCase().includes(q) ||
        item.dispensedBy.toLowerCase().includes(q),
    );
  }, [pharmacistWorkloadReport.dispensingLineListing, workloadSearch]);

  const handleOpenStockIn = (indent?: PsychotropicIndentRecord) => {
    setReceivingIndent(indent || null);
    setStockInOpen(true);
  };

  const handleStockIn = (
    payload: Parameters<typeof recordLedgerStockIn>[2],
  ) => {
    try {
      updateDb((prev) => recordLedgerStockIn(prev, session, payload));
      setStockInOpen(false);
      setReceivingIndent(null);
      showToast(
        'success',
        'Penerimaan Stok Direkodkan (Merah)',
        `+${payload.volumeMl} ml telah ditambah ke dalam Lejar Psikotropik dan baki live dikemaskini.`,
      );
    } catch (err) {
      showToast(
        'error',
        'Ralat Penerimaan Stok',
        err instanceof Error ? err.message : 'Gagal merekod stok masuk.',
      );
    }
  };

  const handleCreateIndent = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = createPsychotropicIndent(db, session, {
        indentNo: indentNo || undefined,
        indentDate,
        supplierName,
        requestedBottles1L,
        reasonNotes,
      });
      updateDb(() => res.db);
      setIndentNo('');
      showToast(
        'success',
        `Borang Inden ${res.indent.indentNo} Dicipta`,
        `${res.indent.requestedBottles1L} botol 1L (${res.indent.requestedVolumeMl.toLocaleString()} ml) telah direkodkan.`,
      );
    } catch (err) {
      showToast(
        'error',
        'Gagal Mencipta Inden',
        err instanceof Error ? err.message : 'Sila semak maklumat inden.',
      );
    }
  };

  const handleCancelIndent = (indentId: string) => {
    try {
      updateDb((prev) => cancelPsychotropicIndent(prev, session, indentId));
      showToast(
        'info',
        'Inden Dibatalkan',
        'Status borang inden dikemaskini kepada Dibatalkan.',
      );
    } catch (err) {
      showToast(
        'error',
        'Tidak Dapat Membatalkan Inden',
        err instanceof Error ? err.message : 'Ralat pembatalan.',
      );
    }
  };

  const handleAmend = (entryId: string, note: string) => {
    try {
      updateDb((prev) => addLedgerAmendmentNote(prev, session, entryId, note));
      setAmendEntry(null);
      showToast(
        'success',
        'Catatan Pindaan Disimpan',
        'Nota pindaan bertarikh telah direkodkan tanpa memadam entri asal.',
      );
    } catch (err) {
      showToast(
        'error',
        'Gagal Menyimpan Pindaan',
        err instanceof Error ? err.message : 'Ralat pindaan.',
      );
    }
  };

  const handleCheckAndFound = (
    physicalBalanceMl: number,
    varianceReason?: string,
  ) => {
    try {
      updateDb((prev) =>
        recordDailyCheckAndFound(prev, session, {
          physicalBalanceMl,
          varianceReason,
          date: today,
        }),
      );
      setCheckFoundOpen(false);
      showToast(
        'success',
        'Tutup Kaunter Disahkan',
        `Semakan Check & Found pada ${formatShortDate(today)} telah direkodkan.`,
      );
    } catch (err) {
      showToast(
        'error',
        'Pengesahan Gagal',
        err instanceof Error ? err.message : 'Sila semak input selisih.',
      );
    }
  };

  const handleExportDailyAuditPdf = (targetDateIso: string) => {
    try {
      const auditReport = compileDailyPsychotropicAuditReport(db, targetDateIso);
      const fileName = exportDailyPsychotropicAuditPdf(
        auditReport,
        facility,
        session,
      );
      updateDb((prev) =>
        appendAuditLog(
          prev,
          session,
          'Lejar',
          'EKSPORT_PDF_AUDIT_LEJAR',
          `PDF Jejak Audit Lejar Psikotropik (${formatShortDate(targetDateIso)}) dieksport: ${fileName} (Baki tutup: ${auditReport.summary.closingBalanceMl.toFixed(2)} ml).`,
        ),
      );
      showToast(
        'success',
        'PDF Audit Lejar Psikotropik Dijana',
        `Fail ${fileName} mengikut format KKM Lampiran 22 berjaya dimuat turun.`,
      );
    } catch (err) {
      showToast(
        'error',
        'Gagal Menjana PDF Audit',
        err instanceof Error
          ? err.message
          : 'Ralat semasa menjana dokumen PDF.',
      );
    }
  };

  const handleExportOfficialLedgerPdf = () => {
    try {
      const entries = filteredLedgerForPdf;
      const beforeEntries = ledgerPdfStart
        ? liveLedgerEntries.filter((e) => e.entryDate < ledgerPdfStart)
        : [];
      const openingBalanceMl =
        beforeEntries.length > 0
          ? beforeEntries[beforeEntries.length - 1].balanceAfterMl
          : 0;
      const closingBalanceMl =
        entries.length > 0
          ? entries[entries.length - 1].balanceAfterMl
          : openingBalanceMl;

      const filename = exportOfficialPsychotropicLedgerPdf(
        entries,
        facility,
        session,
        {
          startDate: ledgerPdfStart || undefined,
          endDate: ledgerPdfEnd || undefined,
          openingBalanceMl,
          closingBalanceMl,
          strengthPerMl,
          batchLots,
          latestReconciliation: todayReconciliation || db.dailyReconciliations[0] || null,
        },
      );

      updateDb((prev) =>
        appendAuditLog(
          prev,
          session,
          'Lejar',
          'EKSPORT_PDF_LEJAR_RASMI_KKM',
          `Buku Daftar Lejar Psikotropik (Lampiran 22) dieksport ke PDF rasmi KKM: ${filename} (${entries.length} transaksi).`,
        ),
      );

      showToast(
        'success',
        'PDF Lejar Rasmi KKM (Lampiran 22) Dieksport',
        `Fail ${filename} (${entries.length} entri) telah dimuat turun untuk rekod fizikal klinik.`,
      );
    } catch (err) {
      showToast(
        'error',
        'Gagal Mengeksport PDF Lejar KKM',
        err instanceof Error ? err.message : 'Ralat menjana PDF lejar.',
      );
    }
  };

  return (
    <div className="space-y-5">
      {/* KPI LIVE LEJAR PSIKOTROPIK */}
      <div className="no-print grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div
          className={`rounded-xl border p-5 ${
            isLowStock
              ? 'border-rose-200 bg-[#FFF1F2]'
              : 'border-[#E2E8F0] bg-white'
          }`}
        >
          <p className="text-xs font-medium text-slate-500">
            Baki Kuantiti Live (5mg/ml)
          </p>
          <p
            className={`mt-2 font-mono-tabular text-2xl font-bold ${
              isLowStock ? 'text-[#E11D48]' : 'text-slate-900'
            }`}
          >
            {currentBalanceMl.toFixed(2)} ml
          </p>
          <p className="mt-1 font-mono-tabular text-xs text-slate-600">
            {currentBalanceMg.toLocaleString()} mg ·{' '}
            {isLowStock ? 'Stok Rendah (<500ml)' : 'Stok Mencukupi'}
          </p>
        </div>

        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
          <p className="text-xs font-medium text-slate-500">
            Penggunaan DOT Hari Ini
          </p>
          <p className="mt-2 font-mono-tabular text-2xl font-bold text-slate-900">
            {todayUsage.dotVolumeMl.toFixed(2)} ml
          </p>
          <p className="mt-1 font-mono-tabular text-xs text-slate-500">
            {todayUsage.dotCount} sesi kaunter · Split {todayUsage.splitVolumeMl.toFixed(2)} ml
          </p>
        </div>

        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
          <p className="text-xs font-medium text-slate-500">
            Bekalan DBB &amp; TCA Hari Ini
          </p>
          <p className="mt-2 font-mono-tabular text-2xl font-bold text-[#0F766E]">
            {(todayUsage.dbbVolumeMl + todayUsage.tcaVolumeMl).toFixed(2)} ml
          </p>
          <p className="mt-1 font-mono-tabular text-xs text-slate-500">
            {todayUsage.dbbBottles + todayUsage.tcaBottles} botol bawa balik
          </p>
        </div>

        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
          <p className="text-xs font-medium text-slate-500">
            Check &amp; Found Harian
          </p>
          <div className="mt-2">
            {todayReconciliation ? (
              <StatusBadge tone="success" label="Disahkan" />
            ) : (
              <StatusBadge tone="warning" label="Belum Disahkan" />
            )}
          </div>
          <p className="mt-2 font-mono-tabular text-xs text-slate-500">
            {todayReconciliation
              ? `Fizikal: ${todayReconciliation.physicalBalanceMl.toFixed(2)} ml (Selisih: ${todayReconciliation.varianceMl.toFixed(2)} ml)`
              : 'Belum direkodkan hari ini'}
          </p>
        </div>
      </div>

      {/* BAR KAWALAN TAB LEJAR */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-white p-3.5">
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
          {[
            { id: 'lejar', label: 'Lejar Lampiran 22 (Live)' },
            {
              id: 'rekonsiliasi',
              label:
                todayReconciliation &&
                Math.abs(todayReconciliation.varianceMl) <= 0.01
                  ? 'Rekonsiliasi Fizikal (Seimbang)'
                  : todayReconciliation
                    ? 'Rekonsiliasi Fizikal (Selisih!)'
                    : 'Rekonsiliasi Fizikal & Sistem',
            },
            {
              id: 'inden_terima',
              label: `Borang Inden & Penerimaan (${(db.psychotropicIndents || []).length})`,
            },
            {
              id: 'beban_kerja',
              label: 'Penggunaan Harian & Beban Kerja Farmasi',
            },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as LedgerTab)}
              className={`whitespace-nowrap rounded-md px-3.5 py-2 text-xs font-medium transition-colors ${
                activeTab === tab.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {permissions.canAddLedgerStockIn && (
            <button
              type="button"
              onClick={() => handleOpenStockIn()}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-red-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-700"
            >
              <PackagePlus className="h-4 w-4" />
              <span>Rekod Penerimaan (Merah)</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setActiveTab('rekonsiliasi')}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
          >
            <Scale className="h-4 w-4 text-[#0F766E]" />
            <span>Kiraan Fizikal</span>
          </button>
          {permissions.canDoDailyReconciliation && (
            <button
              type="button"
              onClick={() => setCheckFoundOpen(true)}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#0F766E] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#115E59]"
            >
              <CheckSquare className="h-4 w-4" />
              <span>Check &amp; Found</span>
            </button>
          )}
        </div>
      </div>

      {/* TAB 1: LEJAR LAMPIRAN 22 LIVE */}
      {activeTab === 'lejar' && (
        <div className="space-y-5">
          {/* Kawalan Lot Kelompok (FEFO) & Amaran Luput */}
          <div className="no-print rounded-xl border border-[#E2E8F0] bg-white p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-sm font-semibold text-slate-900">
                  Kawalan Lot Kelompok (FEFO — First Expiry, First Out) &amp; Amaran Luput
                </h3>
                <p className="text-[11px] text-slate-500">
                  Pendispensan automatik menolak daripada lot aktif terhampir luput terlebih dahulu.
                </p>
              </div>
              {activeFefoLot && (
                <StatusBadge
                  tone="info"
                  label={`Lot FEFO Aktif: ${activeFefoLot.batchNo} (${activeFefoLot.remainingMl.toFixed(0)} ml)`}
                />
              )}
            </div>

            {expiringOrExpiredLots.length > 0 && (
              <div className="rounded-lg border border-amber-300 bg-[#FFFBEB] px-3 py-2 text-xs text-amber-950 flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" />
                <span>
                  Amaran Luput Stok:{' '}
                  {expiringOrExpiredLots
                    .map(
                      (l) =>
                        `${l.batchNo} (${l.isExpired ? 'TAMAT LUPUT' : l.isNearExpiry30 ? '≤30 hari' : '≤60 hari'} · ${formatShortDate(l.expiryDate)})`,
                    )
                    .join(', ')}
                  .
                </span>
              </div>
            )}

            {batchLots.length > 0 && (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4 text-xs">
                {batchLots.map((lot) => (
                  <div
                    key={lot.batchNo}
                    className={`rounded-lg border p-3 ${
                      lot.isExpired
                        ? 'border-rose-300 bg-[#FFF1F2]'
                        : lot.isNearExpiry30
                          ? 'border-amber-300 bg-[#FFFBEB]'
                          : lot.isActiveFefoLot
                            ? 'border-teal-300 bg-teal-50/50'
                            : 'border-[#E2E8F0] bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono-tabular font-bold text-slate-900">
                        {lot.batchNo}
                      </span>
                      {lot.isExpired ? (
                        <StatusBadge tone="danger" label="Tamat Luput" />
                      ) : lot.isNearExpiry30 ? (
                        <StatusBadge tone="warning" label="Luput ≤30h" />
                      ) : lot.isNearExpiry60 ? (
                        <StatusBadge tone="warning" label="Luput ≤60h" />
                      ) : lot.isActiveFefoLot ? (
                        <StatusBadge tone="success" label="FEFO Aktif" />
                      ) : (
                        <StatusBadge
                          tone="neutral"
                          label={lot.remainingMl > 0.01 ? 'Simpanan' : 'Habis'}
                        />
                      )}
                    </div>
                    <p className="mt-1 font-mono-tabular text-sm font-bold text-[#0F766E]">
                      Baki: {lot.remainingMl.toFixed(2)} ml
                    </p>
                    <p className="mt-0.5 font-mono-tabular text-[11px] text-slate-600">
                      Luput: {lot.expiryDate ? formatShortDate(lot.expiryDate) : '—'} · Masuk{' '}
                      {lot.totalInMl.toFixed(0)} / Keluar {lot.totalOutMl.toFixed(0)} ml
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="print-area rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
            <div className="no-print flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-3">
              <div className="text-xs text-slate-600">
                <span className="font-semibold text-slate-900">
                  Lampiran 22 (Baki Live Automatik)
                </span>
                {' · '}
                <span className="font-semibold text-red-600">
                  MASUK: Dakwat Merah
                </span>
                {' · '}
                <span className="font-semibold text-slate-900">
                  KELUAR: Dakwat Hitam
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-slate-50 px-2.5 py-1">
                  <span className="text-[11px] font-medium text-slate-600">
                    Julat Lejar PDF:
                  </span>
                  <input
                    type="date"
                    aria-label="Tarikh mula lejar PDF"
                    value={ledgerPdfStart}
                    onChange={(e) => setLedgerPdfStart(e.target.value)}
                    className="bg-transparent text-[11px] font-mono-tabular text-slate-900 focus:outline-none"
                  />
                  <span className="text-slate-400">–</span>
                  <input
                    type="date"
                    aria-label="Tarikh akhir lejar PDF"
                    value={ledgerPdfEnd}
                    onChange={(e) => setLedgerPdfEnd(e.target.value)}
                    className="bg-transparent text-[11px] font-mono-tabular text-slate-900 focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleExportOfficialLedgerPdf}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#0F766E] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#115E59]"
                >
                  <FileDown className="h-3.5 w-3.5" />
                  <span>Eksport PDF Lejar KKM (Lamp. 22)</span>
                </button>
                <div className="flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-slate-50 px-2.5 py-1">
                  <span className="text-[11px] font-medium text-slate-600">
                    Audit Harian:
                  </span>
                  <input
                    type="date"
                    value={auditPdfDate}
                    onChange={(e) => setAuditPdfDate(e.target.value)}
                    className="bg-transparent text-xs font-mono-tabular font-medium text-slate-900 focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => handleExportDailyAuditPdf(auditPdfDate)}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                >
                  <FileDown className="h-3.5 w-3.5 text-[#0F766E]" />
                  <span>PDF Audit Harian</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDailyAuditPrintOpen(true)}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Printer className="h-3.5 w-3.5 text-[#0F766E]" />
                  <span>Pratonton Audit</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span>Cetak Lamp. 22</span>
                </button>
              </div>
            </div>

            <div className="print-only mb-4 border-b border-slate-300 pb-3">
              <p className="text-xs font-bold uppercase">
                KEMENTERIAN KESIHATAN MALAYSIA · LAMPIRAN 22 (AKTA RACUN 1952)
              </p>
              <p className="text-sm font-bold">
                BUKU DAFTAR / LEJAR BAHAN PSIKOTROPIK (SIRAP METHADONE HCl 5mg/ml)
              </p>
              <p className="text-xs">
                {facility.facilityName} ({facility.facilityCode})
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E2E8F0] bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-3 py-3 font-medium">Tarikh &amp; Masa</th>
                    <th className="px-3 py-3 font-medium">Jenis</th>
                    <th className="px-3 py-3 font-medium">
                      Butiran Pesakit (DOT / DBB) / Rujukan &amp; Kelompok
                    </th>
                    <th className="px-3 py-3 font-medium text-right">Dos (mg)</th>
                    <th className="px-3 py-3 font-medium text-right">
                      Masuk (ml)
                    </th>
                    <th className="px-3 py-3 font-medium text-right">
                      Keluar (ml)
                    </th>
                    <th className="px-3 py-3 font-medium text-right">
                      Baki Live (ml)
                    </th>
                    <th className="px-3 py-3 font-medium">Pegawai</th>
                    <th className="no-print px-3 py-3 font-medium text-right">
                      Tindakan
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {liveLedgerEntries.map((entry) => {
                    const isMasuk = entry.entryType === 'MASUK';
                    const isReversal = entry.entryType === 'PELARASAN_BATAL';
                    const isInflow = isMasuk || isReversal;
                    const linkedDisp = entry.dispensingRecordId
                      ? activeDispensingMap.get(entry.dispensingRecordId)
                      : undefined;
                    const canVoidEntry = Boolean(
                      entry.entryType === 'KELUAR' &&
                        linkedDisp &&
                        !linkedDisp.voided,
                    );
                    const rowColor = isMasuk
                      ? 'text-red-600'
                      : isReversal
                        ? 'bg-teal-50/40 text-[#0F766E]'
                        : 'text-slate-900';

                    return (
                      <tr key={entry.id} className={rowColor}>
                        <td className="px-3 py-3 font-mono-tabular whitespace-nowrap">
                          {formatShortDate(entry.entryDate)} {entry.entryTime}
                        </td>
                        <td className="px-3 py-3">
                          <span
                            className={`inline-block rounded border px-2 py-0.5 text-[11px] font-bold ${
                              isMasuk
                                ? 'border-red-300 bg-red-50 text-red-700'
                                : isReversal
                                  ? 'border-teal-300 bg-teal-50 text-[#0F766E]'
                                  : entry.isStockAdjustment
                                    ? 'border-amber-300 bg-amber-50 text-amber-900'
                                    : 'border-slate-300 bg-slate-100 text-slate-900'
                            }`}
                          >
                            {isReversal
                              ? 'PELARASAN BATAL'
                              : entry.isStockAdjustment
                                ? 'PELARASAN'
                                : entry.entryType}
                          </span>
                        </td>
                        <td className="px-3 py-3">
                          <p className="font-medium">
                            {isMasuk
                              ? `Ruj: ${entry.referenceNo} · Kelompok: ${entry.batchNo || '—'} · Luput: ${formatShortDate(entry.expiryDate)}`
                              : entry.isStockAdjustment
                                ? `${entry.referenceNo} · Pelarasan Stok`
                                : `${entry.patientName || '—'} (${entry.methadoneId || entry.referenceNo})${entry.batchNo ? ` · Lot: ${entry.batchNo}` : ''}`}
                          </p>
                          {entry.notes && (
                            <p className="mt-0.5 text-[11px] opacity-80">
                              {entry.notes}
                            </p>
                          )}
                          {linkedDisp?.voided && (
                            <p className="mt-1 rounded border border-rose-200 bg-[#FFF1F2] px-2 py-0.5 text-[11px] text-rose-800">
                              Transaksi Asal Dibatalkan (Void): {linkedDisp.voidReason}
                            </p>
                          )}
                          {entry.amendmentNote && (
                            <p className="mt-1 rounded border border-amber-200 bg-[#FFFBEB] px-2 py-1 text-[11px] text-amber-950">
                              <strong>Catatan Pindaan</strong> (
                              {formatTimestampMY(entry.amendmentNote.amendedAt)}{' '}
                              oleh {entry.amendmentNote.amendedBy}):{' '}
                              {entry.amendmentNote.note}
                            </p>
                          )}
                        </td>
                        <td className="px-3 py-3 text-right font-mono-tabular text-slate-600">
                          {entry.strengthMg.toLocaleString()}
                        </td>
                        <td className="px-3 py-3 text-right font-mono-tabular font-semibold">
                          {isInflow ? `+${entry.volumeMl.toFixed(2)}` : '—'}
                        </td>
                        <td className="px-3 py-3 text-right font-mono-tabular font-semibold">
                          {!isInflow ? `-${entry.volumeMl.toFixed(2)}` : '—'}
                        </td>
                        <td className="px-3 py-3 text-right font-mono-tabular font-bold">
                          {entry.balanceAfterMl.toFixed(2)}
                        </td>
                        <td className="px-3 py-3">{entry.recordedBy}</td>
                        <td className="no-print px-3 py-3 text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {canVoidEntry && linkedDisp && (
                              <button
                                type="button"
                                onClick={() => setVoidTargetRecord(linkedDisp)}
                                className="inline-flex items-center gap-1 rounded border border-rose-200 bg-white px-2 py-1 text-[11px] font-medium text-rose-700 hover:bg-rose-50"
                              >
                                <RotateCcw className="h-3 w-3" />
                                <span>Void</span>
                              </button>
                            )}
                            {permissions.canAmendLedger && (
                              <button
                                type="button"
                                onClick={() => setAmendEntry(entry)}
                                className="inline-flex items-center gap-1 rounded border border-[#E2E8F0] bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                              >
                                <FileEdit className="h-3 w-3" />
                                <span>Pindaan</span>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB BARU: REKONSILIASI FIZIKAL & SISTEM HARIAN */}
      {activeTab === 'rekonsiliasi' && <PhysicalReconciliationView />}

      {/* TAB 2: BORANG INDEN & REKOD PENERIMAAN */}
      {activeTab === 'inden_terima' && (
        <div className="no-print space-y-5">
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Borang Inden Baharu */}
            <form
              onSubmit={handleCreateIndent}
              className="lg:col-span-5 rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4"
            >
              <div className="border-b border-[#E2E8F0] pb-3">
                <h3 className="font-display text-base font-semibold text-slate-900">
                  Borang Inden Bahan Psikotropik
                </h3>
                <p className="text-xs text-slate-500">
                  Permohonan pesanan Sirap Methadone HCl 5mg/ml (Botol 1,000 ml).
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Tarikh Inden *
                  </label>
                  <input
                    type="date"
                    required
                    value={indentDate}
                    onChange={(e) => setIndentDate(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-xs font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    No. Inden (Auto jika kosong)
                  </label>
                  <input
                    type="text"
                    value={indentNo}
                    onChange={(e) => setIndentNo(e.target.value)}
                    placeholder="cth: IND-202612-003"
                    className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-xs font-mono-tabular"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Stor / Pembekal Farmasi *
                </label>
                <input
                  type="text"
                  required
                  value={supplierName}
                  onChange={(e) => setSupplierName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Kuantiti Botol 1L *
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    required
                    value={requestedBottles1L}
                    onChange={(e) =>
                      setRequestedBottles1L(Number(e.target.value))
                    }
                    className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono-tabular font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Isipadu &amp; Kekuatan
                  </label>
                  <div className="mt-1 rounded-lg border border-[#E2E8F0] bg-slate-50 px-3 py-2 font-mono-tabular text-xs font-semibold text-[#0F766E]">
                    {(requestedBottles1L * 1000).toLocaleString()} ml (
                    {(requestedBottles1L * 1000 * strengthPerMl).toLocaleString()}{' '}
                    mg)
                  </div>
                </div>
              </div>

              <div className="rounded-lg border border-[#E2E8F0] bg-slate-50 p-3 text-xs">
                <span className="text-slate-500">
                  Baki Stok Semasa Ketika Inden:
                </span>{' '}
                <strong className="font-mono-tabular text-slate-900">
                  {currentBalanceMl.toFixed(2)} ml
                </strong>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Justifikasi / Catatan Inden *
                </label>
                <textarea
                  rows={2}
                  required
                  value={reasonNotes}
                  onChange={(e) => setReasonNotes(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-xs"
                />
              </div>

              <button
                type="submit"
                disabled={!permissions.canAddLedgerStockIn}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#0F766E] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#115E59] disabled:opacity-50"
              >
                <ClipboardCheck className="h-4 w-4" />
                <span>Simpan &amp; Jana Borang Inden</span>
              </button>
            </form>

            {/* Senarai Borang Inden */}
            <div className="lg:col-span-7 rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
                <div>
                  <h3 className="font-display text-base font-semibold text-slate-900">
                    Daftar Borang Inden Stok
                  </h3>
                  <p className="text-xs text-slate-500">
                    Cetak borang inden rasmi atau terus rekod penerimaan apabila stok tiba.
                  </p>
                </div>
              </div>

              {(db.psychotropicIndents || []).length === 0 ? (
                <p className="py-10 text-center text-xs text-slate-500">
                  Belum ada borang inden direkodkan.
                </p>
              ) : (
                <div className="space-y-2.5 max-h-[520px] overflow-y-auto pr-1">
                  {(db.psychotropicIndents || []).map((ind) => (
                    <div
                      key={ind.id}
                      className="rounded-lg border border-[#E2E8F0] p-3.5 text-xs space-y-2"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono-tabular text-sm font-bold text-slate-900">
                              {ind.indentNo}
                            </span>
                            <StatusBadge
                              tone={
                                ind.status === 'Diterima'
                                  ? 'success'
                                  : ind.status === 'Dibatalkan'
                                    ? 'neutral'
                                    : 'warning'
                              }
                              label={ind.status}
                            />
                          </div>
                          <p className="mt-0.5 text-[11px] text-slate-500">
                            {formatShortDate(ind.indentDate)} · {ind.supplierName} · Dimohon oleh {ind.requestedBy}
                          </p>
                        </div>
                        <div className="text-right font-mono-tabular">
                          <p className="font-bold text-[#0F766E]">
                            {ind.requestedBottles1L} Botol ({ind.requestedVolumeMl.toLocaleString()} ml)
                          </p>
                          <p className="text-[11px] text-slate-500">
                            Baki ketika inden: {ind.stockBalanceAtIndentMl.toFixed(2)} ml
                          </p>
                        </div>
                      </div>

                      <p className="text-[11px] text-slate-700">
                        {ind.reasonNotes}
                      </p>

                      {ind.status === 'Diterima' && (
                        <p className="rounded bg-[#ECFDF5] px-2.5 py-1.5 font-mono-tabular text-[11px] text-emerald-900">
                          Diterima pada {formatShortDate(ind.receivedDate)}: +
                          {ind.receivedVolumeMl?.toLocaleString()} ml · Invois{' '}
                          {ind.receivedReferenceNo} · Kelompok{' '}
                          {ind.receivedBatchNo}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setPrintIndentTarget(ind)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <Printer className="h-3.5 w-3.5 text-[#0F766E]" />
                          <span>Cetak Borang Inden</span>
                        </button>
                        {ind.status === 'Menunggu Penerimaan' &&
                          permissions.canAddLedgerStockIn && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleOpenStockIn(ind)}
                                className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-red-700"
                              >
                                <PackagePlus className="h-3.5 w-3.5" />
                                <span>Rekod Penerimaan</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleCancelIndent(ind.id)}
                                className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-rose-700 hover:bg-rose-50"
                              >
                                <XCircle className="h-3.5 w-3.5" />
                                <span>Batal</span>
                              </button>
                            </>
                          )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Jadual Rekod Penerimaan Stok (Dakwat Merah) */}
          <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
              <div>
                <h3 className="font-display text-base font-semibold text-slate-900">
                  Rekod Penerimaan Stok Psikotropik (Dakwat Merah)
                </h3>
                <p className="text-xs text-slate-500">
                  Senarai semua penerimaan stok yang telah dikreditkan ke Lejar Lampiran 22.
                </p>
              </div>
              {permissions.canAddLedgerStockIn && (
                <button
                  type="button"
                  onClick={() => handleOpenStockIn()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
                >
                  <PackagePlus className="h-3.5 w-3.5" />
                  <span>Penerimaan Baharu</span>
                </button>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E2E8F0] bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-3 py-2.5 font-medium">Tarikh Terima</th>
                    <th className="px-3 py-2.5 font-medium">No. Invois / Inden</th>
                    <th className="px-3 py-2.5 font-medium">No. Kelompok &amp; Luput</th>
                    <th className="px-3 py-2.5 font-medium text-right">Masuk (ml)</th>
                    <th className="px-3 py-2.5 font-medium text-right">Kekuatan (mg)</th>
                    <th className="px-3 py-2.5 font-medium text-right">Baki Selepas (ml)</th>
                    <th className="px-3 py-2.5 font-medium">Pegawai Penerima</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {stockInEntries.map((e) => (
                    <tr key={e.id} className="text-red-700">
                      <td className="px-3 py-2.5 font-mono-tabular whitespace-nowrap">
                        {formatShortDate(e.entryDate)} {e.entryTime}
                      </td>
                      <td className="px-3 py-2.5 font-mono-tabular font-semibold">
                        {e.referenceNo}
                      </td>
                      <td className="px-3 py-2.5">
                        <span className="font-mono-tabular">{e.batchNo || '—'}</span> · Luput{' '}
                        <span className="font-mono-tabular">
                          {formatShortDate(e.expiryDate)}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono-tabular font-bold">
                        +{e.volumeMl.toFixed(2)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono-tabular">
                        {e.strengthMg.toLocaleString()}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono-tabular font-bold text-slate-900">
                        {e.balanceAfterMl.toFixed(2)}
                      </td>
                      <td className="px-3 py-2.5 text-slate-800">{e.recordedBy}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: PENGGUNAAN HARIAN & LAPORAN BEBAN KERJA PEGAWAI FARMASI */}
      {activeTab === 'beban_kerja' && (
        <div className="no-print space-y-5">
          {/* Bar Kawalan Tarikh & Bulan */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-white p-4">
            <div className="flex flex-wrap items-center gap-2.5">
              <div>
                <label className="block text-[10px] font-medium text-slate-500">
                  Tarikh Penggunaan Harian
                </label>
                <input
                  type="date"
                  value={targetDailyDate}
                  onChange={(e) => setTargetDailyDate(e.target.value)}
                  className="mt-0.5 rounded-lg border border-[#E2E8F0] px-2.5 py-1.5 text-xs font-mono-tabular"
                />
              </div>
              <div>
                <label className="block text-[10px] font-medium text-slate-500">
                  Bulan Beban Kerja Farmasi
                </label>
                <div className="mt-0.5 flex items-center gap-1.5">
                  <select
                    value={selectedMonth}
                    onChange={(e) => setSelectedMonth(Number(e.target.value))}
                    className="rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-medium"
                  >
                    {MALAY_MONTHS.map((m, idx) => (
                      <option key={m} value={idx + 1}>
                        {m}
                      </option>
                    ))}
                  </select>
                  <select
                    value={selectedYear}
                    onChange={(e) => setSelectedYear(Number(e.target.value))}
                    className="rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-mono-tabular font-medium"
                  >
                    {availableYears.map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleExportDailyAuditPdf(targetDailyDate)}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
              >
                <FileDown className="h-4 w-4 text-[#0F766E]" />
                <span>PDF Audit Harian</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  exportPharmacistWorkloadExcel(
                    pharmacistWorkloadReport,
                    facility,
                  );
                  showToast(
                    'success',
                    'Excel Beban Kerja Farmasi Dieksport',
                    `Rekod penggunaan harian & beban kerja ${pharmacistWorkloadReport.monthLabel} dimuat turun.`,
                  );
                }}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-emerald-300 bg-[#ECFDF5] px-3.5 py-2 text-xs font-semibold text-emerald-900 hover:bg-emerald-100"
              >
                <FileSpreadsheet className="h-4 w-4 text-emerald-700" />
                <span>Eksport Excel (.xlsx)</span>
              </button>
              <button
                type="button"
                onClick={() => setWorkloadPrintOpen(true)}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#0F766E] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#115E59]"
              >
                <Printer className="h-4 w-4" />
                <span>Pratonton &amp; Cetak PDF</span>
              </button>
            </div>
          </div>

          {/* Ringkasan Penggunaan Harian pada Tarikh Dipilih */}
          <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-2.5">
              <h3 className="font-display text-sm font-semibold text-slate-900">
                Penggunaan Harian Sirap Methadone —{' '}
                <span className="font-mono-tabular text-[#0F766E]">
                  {formatShortDate(targetDailyDate)}
                </span>
              </h3>
              <span className="font-mono-tabular text-xs font-semibold text-slate-700">
                Baki Live Semasa: {pharmacistWorkloadReport.dailyUsage.liveBalanceMl.toFixed(2)} ml (
                {pharmacistWorkloadReport.dailyUsage.liveBalanceMg.toLocaleString()} mg)
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7 text-xs">
              {[
                [
                  'Baki Awal',
                  `${pharmacistWorkloadReport.dailyUsage.openingBalanceMl.toFixed(2)} ml`,
                ],
                [
                  'Masuk (Merah)',
                  `+${pharmacistWorkloadReport.dailyUsage.stockInMl.toFixed(2)} ml`,
                ],
                [
                  `DOT (${pharmacistWorkloadReport.dailyUsage.dotCount})`,
                  `${pharmacistWorkloadReport.dailyUsage.dotVolumeMl.toFixed(2)} ml`,
                ],
                [
                  `DBB (${pharmacistWorkloadReport.dailyUsage.dbbBottles} btl)`,
                  `${pharmacistWorkloadReport.dailyUsage.dbbVolumeMl.toFixed(2)} ml`,
                ],
                [
                  'Split & TCA',
                  `${(pharmacistWorkloadReport.dailyUsage.splitVolumeMl + pharmacistWorkloadReport.dailyUsage.tcaVolumeMl).toFixed(2)} ml`,
                ],
                [
                  'Pelarasan',
                  `-${pharmacistWorkloadReport.dailyUsage.adjustmentOutMl.toFixed(2)} ml`,
                ],
                [
                  'Baki Tutup Tarikh',
                  `${pharmacistWorkloadReport.dailyUsage.closingBalanceMl.toFixed(2)} ml`,
                ],
              ].map(([label, val]) => (
                <div
                  key={label}
                  className="rounded-lg border border-[#E2E8F0] bg-slate-50 p-3"
                >
                  <p className="text-[11px] text-slate-500">{label}</p>
                  <p className="mt-1 font-mono-tabular text-sm font-bold text-slate-900">
                    {val}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Beban Kerja Pegawai Farmasi (Line Listing Bulanan) */}
          <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-3">
              <div>
                <h3 className="font-display text-base font-semibold text-slate-900">
                  Laporan Beban Kerja Pegawai Farmasi — {pharmacistWorkloadReport.monthLabel}
                </h3>
                <p className="text-xs text-slate-500">
                  Menghimpunkan semua pendispensan DOT, DBB, kelulusan Bypass, borang inden, penerimaan stok &amp; semakan fizikal bertanda masa.
                </p>
              </div>
              <div className="relative min-w-[220px]">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  value={workloadSearch}
                  onChange={(e) => setWorkloadSearch(e.target.value)}
                  placeholder="Cari pegawai, pesakit atau rujukan..."
                  className="w-full rounded-lg border border-[#E2E8F0] py-1.5 pl-8 pr-3 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6 text-xs">
              {[
                ['Sesi Pendispensan', pharmacistWorkloadReport.counts.dispensingEvents],
                ['Pesakit Unik', pharmacistWorkloadReport.counts.uniquePatientsDispensed],
                ['Botol DBB Dibekal', pharmacistWorkloadReport.counts.dbbBottlesIssued],
                [
                  'Sirap Didispens',
                  `${pharmacistWorkloadReport.counts.totalDispensedMl.toFixed(1)} ml`,
                ],
                ['Bypass DBB Dilulus', pharmacistWorkloadReport.counts.bypassApprovals],
                ['Inden & Stok Masuk', pharmacistWorkloadReport.counts.indentCount + pharmacistWorkloadReport.counts.stockInCount],
              ].map(([label, val]) => (
                <div
                  key={String(label)}
                  className="rounded-lg border border-[#E2E8F0] bg-slate-50 p-3"
                >
                  <p className="text-[11px] text-slate-500">{label}</p>
                  <p className="mt-1 font-mono-tabular text-base font-bold text-slate-900">
                    {val}
                  </p>
                </div>
              ))}
            </div>

            <div className="space-y-2 border-t border-[#E2E8F0] pt-4">
              <h4 className="text-xs font-semibold uppercase tracking-wide text-[#0F766E]">
                Reten Line Listing Pendispensan Pegawai Farmasi ({filteredDispensingLines.length})
              </h4>
              <div className="overflow-x-auto rounded-lg border border-[#E2E8F0]">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#E2E8F0] bg-slate-50 text-[11px] text-slate-600">
                    <tr>
                      <th className="px-3 py-2 font-medium">Bil</th>
                      <th className="px-3 py-2 font-medium">No File</th>
                      <th className="px-3 py-2 font-medium">TimeStamping Dispensing</th>
                      <th className="px-3 py-2 font-medium">Nama</th>
                      <th className="px-3 py-2 font-medium">Alamat</th>
                      <th className="px-3 py-2 font-medium">No Siri Perscription</th>
                      <th className="px-3 py-2 font-medium">Dose MG / ML (5mg/ml)</th>
                      <th className="px-3 py-2 font-medium">Disahkan Oleh</th>
                      <th className="px-3 py-2 font-medium">Dispen Oleh</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredDispensingLines.length === 0 ? (
                      <tr>
                        <td
                          colSpan={9}
                          className="px-3 py-6 text-center text-xs text-slate-500"
                        >
                          Tiada rekod pendispensan sepadan bagi tempoh ini.
                        </td>
                      </tr>
                    ) : (
                      filteredDispensingLines.map((row, idx) => (
                        <tr key={row.id} className="hover:bg-slate-50">
                          <td className="px-3 py-2 font-mono-tabular text-slate-500">
                            {idx + 1}
                          </td>
                          <td className="px-3 py-2 font-mono-tabular font-semibold text-[#0F766E] whitespace-nowrap">
                            {row.fileNo}
                          </td>
                          <td className="px-3 py-2 font-mono-tabular whitespace-nowrap text-slate-700">
                            {row.dispensedTimestampLabel}
                          </td>
                          <td className="px-3 py-2 font-medium text-slate-900 whitespace-nowrap">
                            {row.patientName}
                          </td>
                          <td className="px-3 py-2 text-[11px] text-slate-600 max-w-[200px]">
                            {row.address}
                          </td>
                          <td className="px-3 py-2 font-mono-tabular font-semibold text-slate-900 whitespace-nowrap">
                            {row.prescriptionSerialNo}
                          </td>
                          <td className="px-3 py-2 font-mono-tabular whitespace-nowrap">
                            <p className="font-semibold text-slate-900">
                              {row.doseMgMlLabel}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {row.regimenLabel}
                            </p>
                          </td>
                          <td className="px-3 py-2 text-slate-700 whitespace-nowrap">
                            {row.verifiedBy}
                          </td>
                          <td className="px-3 py-2 font-medium text-slate-900 whitespace-nowrap">
                            {row.dispensedBy}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="space-y-2 border-t border-[#E2E8F0] pt-4">
              <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                Log Transaksi Lejar Psikotropik, Inden &amp; Pelarasan ({filteredWorkloadItems.length})
              </h4>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E2E8F0] bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-3 py-2.5 font-medium">Cap Masa</th>
                    <th className="px-3 py-2.5 font-medium">Kategori Tugas</th>
                    <th className="px-3 py-2.5 font-medium">Pesakit / Rujukan</th>
                    <th className="px-3 py-2.5 font-medium text-right">Isipadu (ml)</th>
                    <th className="px-3 py-2.5 font-medium text-right">Baki Selepas (ml)</th>
                    <th className="px-3 py-2.5 font-medium">Pegawai</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredWorkloadItems.length === 0 ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-3 py-8 text-center text-xs text-slate-500"
                      >
                        Tiada transaksi farmasi sepadan bagi tempoh ini.
                      </td>
                    </tr>
                  ) : (
                    filteredWorkloadItems.map((item) => (
                      <tr key={item.id} className="hover:bg-slate-50">
                        <td className="px-3 py-2.5 font-mono-tabular whitespace-nowrap text-slate-600">
                          {formatTimestampMY(item.recordedAtTimestamp)}
                        </td>
                        <td className="px-3 py-2.5 font-medium text-[#0F766E]">
                          {item.category}
                        </td>
                        <td className="px-3 py-2.5">
                          <p className="font-medium text-slate-900">
                            {item.patientOrTarget}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {item.referenceNo} · {item.details}
                          </p>
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono-tabular font-semibold">
                          {item.volumeMl.toFixed(2)}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono-tabular font-bold">
                          {item.balanceAfterMl !== undefined
                            ? item.balanceAfterMl.toFixed(2)
                            : '—'}
                        </td>
                        <td className="px-3 py-2.5 text-slate-700">
                          {item.performedBy}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Modals & Print Previews */}
      <StockInModal
        open={stockInOpen}
        initialIndent={receivingIndent}
        onClose={() => {
          setStockInOpen(false);
          setReceivingIndent(null);
        }}
        onSubmit={handleStockIn}
      />

      <LedgerAmendmentModal
        entry={amendEntry}
        onClose={() => setAmendEntry(null)}
        onSubmit={handleAmend}
      />

      <DailyCheckAndFoundModal
        open={checkFoundOpen}
        systemBalanceMl={currentBalanceMl}
        onClose={() => setCheckFoundOpen(false)}
        onSubmit={handleCheckAndFound}
      />

      <PrintPreviewModal
        isOpen={printIndentTarget !== null}
        onClose={() => setPrintIndentTarget(null)}
        onConfirmPrint={() => setTimeout(() => window.print(), 80)}
        title="BORANG INDEN / PESANAN BAHAN PSIKOTROPIK (SIRAP METHADONE HCl 5mg/ml)"
        documentCode="BORANG INDEN PSIKOTROPIK"
        referenceNumber={
          printIndentTarget
            ? `${facility.facilityCode}/${printIndentTarget.indentNo}`
            : ''
        }
        includeLetterhead
        confirmLabel="Sahkan & Cetak / Simpan PDF"
      >
        {printIndentTarget && (
          <PsychotropicIndentPrint indent={printIndentTarget} hideHeader />
        )}
      </PrintPreviewModal>

      <PrintPreviewModal
        isOpen={workloadPrintOpen}
        onClose={() => setWorkloadPrintOpen(false)}
        onConfirmPrint={() => setTimeout(() => window.print(), 80)}
        title={`LAPORAN PENGGUNAAN HARIAN & BEBAN KERJA PEGAWAI FARMASI — ${pharmacistWorkloadReport.monthLabel.toUpperCase()}`}
        documentCode="BEBAN KERJA PEGAWAI FARMASI"
        referenceNumber={`${facility.facilityCode}/FARMASI/${selectedYear}${String(selectedMonth).padStart(2, '0')}`}
        includeLetterhead
        confirmLabel="Sahkan & Cetak / Simpan PDF"
      >
        <PharmacistWorkloadPrint report={pharmacistWorkloadReport} />
      </PrintPreviewModal>

      <PrintPreviewModal
        isOpen={dailyAuditPrintOpen}
        onClose={() => setDailyAuditPrintOpen(false)}
        onConfirmPrint={() => setTimeout(() => window.print(), 80)}
        title={`LAPORAN AUDIT PENGGUNAAN HARIAN & LEJAR PSIKOTROPIK — ${dailyAuditReport.dateLabel.toUpperCase()}`}
        documentCode="LAMPIRAN 22 · JEJAK AUDIT FARMASI"
        referenceNumber={`${facility.facilityCode}/AUDIT-L22/${dailyAuditReport.dateIso.replace(/-/g, '')}`}
        includeLetterhead
        confirmLabel="Sahkan & Cetak / Simpan PDF"
      >
        <DailyPsychotropicAuditPrint report={dailyAuditReport} />
      </PrintPreviewModal>

      <VoidDispensingModal
        record={voidTargetRecord}
        onClose={() => setVoidTargetRecord(null)}
      />
    </div>
  );
};
