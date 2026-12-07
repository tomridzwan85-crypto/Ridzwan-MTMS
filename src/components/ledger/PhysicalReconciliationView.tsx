import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  FileDown,
  PackageCheck,
  Scale,
  ShieldAlert,
} from 'lucide-react';
import { useAppContext } from '../../context/AppContext';
import { useAuth } from '../../hooks/useAuth';
import { useFacilitySettings } from '../../hooks/useFacilitySettings';
import { useToast } from '../../hooks/useToast';
import { appendAuditLog } from '../../services/auditService';
import {
  getDailyLedgerUsageSummary,
  recalculateLedgerBalances,
  recordDailyCheckAndFound,
  recordStockShortfallAdjustment,
} from '../../services/ledgerService';
import { formatShortDate, formatTimestampMY, getTodayIsoDate } from '../../utils/dateFormatters';
import { exportDailyPsychotropicAuditPdf } from '../../utils/pdfExporter';
import { compileDailyPsychotropicAuditReport } from '../../utils/reportCompiler';
import { StatusBadge } from '../common/StatusBadge';

export const PhysicalReconciliationView: React.FC = () => {
  const { db, updateDb } = useAppContext();
  const { session, permissions } = useAuth();
  const { facility, sopConfig } = useFacilitySettings();
  const { showToast } = useToast();

  const today = getTodayIsoDate();
  const [targetDate, setTargetDate] = useState(today);
  const strengthPerMl = sopConfig.methadoneStrengthMgPerMl || 5;

  const daySummary = useMemo(
    () => getDailyLedgerUsageSummary(db, targetDate),
    [db, targetDate],
  );

  // Target system balance at end of selected date (or live system balance for today)
  const expectedSystemBalanceMl =
    targetDate === today
      ? daySummary.liveBalanceMl
      : daySummary.closingBalanceMl;

  // Physical bottle counter: Sealed 1L (1,000 ml) bottles + opened/partial bottles
  const [fullBottles1L, setFullBottles1L] = useState<number>(() =>
    Math.floor(expectedSystemBalanceMl / 1000),
  );
  const [openedBottleMl, setOpenedBottleMl] = useState<number>(() =>
    Number((expectedSystemBalanceMl % 1000).toFixed(2)),
  );
  const [secondaryOpenedMl, setSecondaryOpenedMl] = useState<number>(0);
  const [varianceReason, setVarianceReason] = useState('');
  const [postShortfallAdjustment, setPostShortfallAdjustment] = useState(false);
  const [historyFilter, setHistoryFilter] = useState<'all' | 'discrepancies'>(
    'all',
  );

  // Sync default counts when targetDate or expected balance resets
  useEffect(() => {
    const existingRecon = db.dailyReconciliations.find(
      (r) => r.date === targetDate,
    );
    const seedMl = existingRecon
      ? existingRecon.physicalBalanceMl
      : expectedSystemBalanceMl;
    setFullBottles1L(Math.floor(Math.max(0, seedMl) / 1000));
    setOpenedBottleMl(Number((Math.max(0, seedMl) % 1000).toFixed(2)));
    setSecondaryOpenedMl(0);
    setVarianceReason(existingRecon?.varianceReason || '');
    setPostShortfallAdjustment(false);
  }, [targetDate, expectedSystemBalanceMl, db.dailyReconciliations]);

  const physicalTotalMl = Number(
    (
      Math.max(0, fullBottles1L) * 1000 +
      Math.max(0, openedBottleMl) +
      Math.max(0, secondaryOpenedMl)
    ).toFixed(2),
  );

  const varianceMl = Number(
    (physicalTotalMl - expectedSystemBalanceMl).toFixed(2),
  );
  const hasDiscrepancy = Math.abs(varianceMl) > 0.01;
  const isShortfall = varianceMl < -0.01;
  const isSurplus = varianceMl > 0.01;

  // Cross-check every dispensing record on targetDate vs ledger KELUAR & PELARASAN_BATAL entries
  const dailyCrossCheckRows = useMemo(() => {
    const liveLedger = recalculateLedgerBalances(
      db.psychotropicLedger,
      strengthPerMl,
    );
    const dispensesOnDate = db.dispensingRecords
      .filter((d) => d.dispensedDate === targetDate)
      .sort((a, b) => b.dispensedAt.localeCompare(a.dispensedAt));

    return dispensesOnDate.map((disp) => {
      const ledgerOut = liveLedger.find(
        (l) => l.dispensingRecordId === disp.id && l.entryType === 'KELUAR',
      );
      const ledgerReversal = liveLedger.find(
        (l) =>
          l.voidedDispensingId === disp.id &&
          l.entryType === 'PELARASAN_BATAL',
      );

      let status: 'Padan' | 'Void Padan' | 'Ralat Padanan' = 'Padan';
      let issueNote = 'Rekod keluar lejar sepadan';

      if (disp.voided) {
        if (ledgerOut && ledgerReversal) {
          status = 'Void Padan';
          issueNote = `Dibatalkan & dipulangkan (+${ledgerReversal.volumeMl.toFixed(2)} ml)`;
        } else {
          status = 'Ralat Padanan';
          issueNote = 'Rekod dibatalkan tetapi entri pulangan lejar tiada!';
        }
      } else if (!ledgerOut) {
        status = 'Ralat Padanan';
        issueNote = 'Tiada tolakan KELUAR dalam Lejar Psikotropik!';
      } else if (Math.abs(ledgerOut.volumeMl - disp.volumeMl) > 0.01) {
        status = 'Ralat Padanan';
        issueNote = `Selisih isipadu: Dispensi ${disp.volumeMl.toFixed(2)} ml vs Lejar ${ledgerOut.volumeMl.toFixed(2)} ml`;
      }

      return {
        disp,
        ledgerOut,
        ledgerReversal,
        status,
        issueNote,
      };
    });
  }, [db.dispensingRecords, db.psychotropicLedger, targetDate, strengthPerMl]);

  const mismatchCount = dailyCrossCheckRows.filter(
    (r) => r.status === 'Ralat Padanan',
  ).length;
  const activeDispensesCount = dailyCrossCheckRows.filter(
    (r) => !r.disp.voided,
  ).length;

  const existingReconForDate = db.dailyReconciliations.find(
    (r) => r.date === targetDate,
  );

  const filteredReconHistory = useMemo(() => {
    const sorted = [...db.dailyReconciliations].sort((a, b) =>
      b.date.localeCompare(a.date),
    );
    if (historyFilter === 'discrepancies') {
      return sorted.filter((r) => Math.abs(r.varianceMl) > 0.01);
    }
    return sorted;
  }, [db.dailyReconciliations, historyFilter]);

  const handleSubmitReconciliation = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (isShortfall && postShortfallAdjustment) {
        updateDb((prev) =>
          recordStockShortfallAdjustment(prev, session, {
            shortfallMl: Math.abs(varianceMl),
            reason:
              varianceReason.trim() ||
              `Pelarasan fizikal-ke-sistem pada ${targetDate}`,
            date: targetDate,
          }),
        );
        showToast(
          'warning',
          'Rekonsiliasi & Pelarasan Stok Kurang Direkodkan',
          `Pengurangan -${Math.abs(varianceMl).toFixed(2)} ml telah diselaraskan dan direkod dalam Lejar Lampiran 22.`,
        );
      } else {
        updateDb((prev) =>
          recordDailyCheckAndFound(prev, session, {
            physicalBalanceMl: physicalTotalMl,
            varianceReason: hasDiscrepancy ? varianceReason : undefined,
            date: targetDate,
          }),
        );
        showToast(
          hasDiscrepancy ? 'warning' : 'success',
          hasDiscrepancy
            ? 'Rekonsiliasi Direkodkan Dengan Amaran Selisih'
            : 'Rekonsiliasi Fizikal & Sistem Seimbang',
          `${formatShortDate(targetDate)}: Sistem ${expectedSystemBalanceMl.toFixed(2)} ml · Fizikal ${physicalTotalMl.toFixed(2)} ml · Selisih ${varianceMl > 0 ? `+${varianceMl.toFixed(2)}` : varianceMl.toFixed(2)} ml.`,
        );
      }
    } catch (err) {
      showToast(
        'error',
        'Rekonsiliasi Gagal Disimpan',
        err instanceof Error ? err.message : 'Sila semak input kiraan fizikal.',
      );
    }
  };

  const handleExportAuditPdf = () => {
    try {
      const report = compileDailyPsychotropicAuditReport(db, targetDate);
      const filename = exportDailyPsychotropicAuditPdf(
        report,
        facility,
        session,
      );
      updateDb((prev) =>
        appendAuditLog(
          prev,
          session,
          'Lejar',
          'EKSPORT_PDF_REKONSILIASI_HARIAN',
          `PDF Audit & Rekonsiliasi Fizikal (${formatShortDate(targetDate)}) dieksport: ${filename}.`,
        ),
      );
      showToast(
        'success',
        'PDF Rekonsiliasi & Audit Harian Dijana',
        `Fail ${filename} berjaya dimuat turun.`,
      );
    } catch (err) {
      showToast(
        'error',
        'Gagal Menjana PDF',
        err instanceof Error ? err.message : 'Ralat eksport PDF.',
      );
    }
  };

  return (
    <div className="no-print space-y-5">
      {/* Bar Kawalan Tarikh & Ringkasan Status */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-white p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <label className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500">
              Tarikh Rekonsiliasi Fizikal
            </label>
            <input
              type="date"
              value={targetDate}
              onChange={(e) => setTargetDate(e.target.value)}
              className="mt-0.5 rounded-lg border border-[#E2E8F0] px-3 py-1.5 font-mono-tabular text-xs font-semibold text-slate-900"
            />
          </div>
          <div className="h-8 w-px bg-slate-200 hidden sm:block" />
          <div className="space-y-0.5 text-xs">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-slate-900">
                Status Semakan Tarikh Ini:
              </span>
              {existingReconForDate ? (
                Math.abs(existingReconForDate.varianceMl) > 0.01 ? (
                  <StatusBadge
                    tone="danger"
                    label={`Disahkan Dengan Selisih (${existingReconForDate.varianceMl > 0 ? `+${existingReconForDate.varianceMl.toFixed(2)}` : existingReconForDate.varianceMl.toFixed(2)} ml)`}
                  />
                ) : (
                  <StatusBadge tone="success" label="Disahkan & Seimbang (0.00 ml)" />
                )
              ) : (
                <StatusBadge tone="warning" label="Belum Direkonsiliasi" />
              )}
            </div>
            {existingReconForDate && (
              <p className="text-[11px] text-slate-500">
                Disahkan oleh <strong>{existingReconForDate.verifiedBy}</strong> pada{' '}
                <span className="font-mono-tabular">
                  {formatTimestampMY(existingReconForDate.verifiedAt)}
                </span>
              </p>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={handleExportAuditPdf}
          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
        >
          <FileDown className="h-4 w-4 text-[#0F766E]" />
          <span>Muat Turun PDF Rekonsiliasi Harian</span>
        </button>
      </div>

      {/* Grid Utama: Kalkulator Kiraan Botol Fizikal vs Baki Sistem */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <form
          onSubmit={handleSubmitReconciliation}
          className="lg:col-span-7 rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4"
        >
          <div className="flex items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
            <div className="flex items-center gap-2">
              <Scale className="h-5 w-5 text-[#0F766E]" />
              <div>
                <h3 className="font-display text-base font-semibold text-slate-900">
                  Kiraan Fizikal Botol Methadone vs Baki Sistem
                </h3>
                <p className="text-xs text-slate-500">
                  Kira bilangan botol penuh (1,000 ml) dan isipadu botol dibuka di kabinet psikotropik.
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Botol Penuh Berkedap (1,000 ml / btl)
              </label>
              <input
                type="number"
                min={0}
                step={1}
                value={fullBottles1L}
                onChange={(e) =>
                  setFullBottles1L(Math.max(0, Math.floor(Number(e.target.value))))
                }
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 font-mono-tabular text-base font-bold text-slate-900"
              />
              <p className="mt-1 font-mono-tabular text-[11px] text-slate-500">
                = {(Math.max(0, fullBottles1L) * 1000).toLocaleString()} ml
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Baki Botol Dibuka #1 (ml)
              </label>
              <input
                type="number"
                min={0}
                max={1000}
                step="0.5"
                value={openedBottleMl}
                onChange={(e) =>
                  setOpenedBottleMl(Math.max(0, Number(e.target.value)))
                }
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 font-mono-tabular text-base font-bold text-slate-900"
              />
              <p className="mt-1 text-[11px] text-slate-500">
                Sukat menggunakan silinder penyukat / picagari
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Baki Botol Dibuka #2 / Tambahan (ml)
              </label>
              <input
                type="number"
                min={0}
                max={1000}
                step="0.5"
                value={secondaryOpenedMl}
                onChange={(e) =>
                  setSecondaryOpenedMl(Math.max(0, Number(e.target.value)))
                }
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 font-mono-tabular text-base font-bold text-slate-900"
              />
              <p className="mt-1 text-[11px] text-slate-500">
                Biarkan 0 jika hanya satu botol dibuka
              </p>
            </div>
          </div>

          {/* Perbandingan 3 Lajur + Banner Discrepancy */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 rounded-xl border border-[#E2E8F0] bg-slate-50 p-4">
            <div>
              <span className="text-[11px] text-slate-500">
                Baki Sistem ({formatShortDate(targetDate)})
              </span>
              <p className="mt-0.5 font-mono-tabular text-xl font-bold text-slate-900">
                {expectedSystemBalanceMl.toFixed(2)} ml
              </p>
              <p className="font-mono-tabular text-[11px] text-slate-500">
                {(expectedSystemBalanceMl * strengthPerMl).toLocaleString()} mg
              </p>
            </div>
            <div>
              <span className="text-[11px] text-slate-500">
                Jumlah Kiraan Fizikal
              </span>
              <p className="mt-0.5 font-mono-tabular text-xl font-bold text-[#0F766E]">
                {physicalTotalMl.toFixed(2)} ml
              </p>
              <p className="font-mono-tabular text-[11px] text-slate-500">
                {fullBottles1L} btl penuh + {(openedBottleMl + secondaryOpenedMl).toFixed(2)} ml
              </p>
            </div>
            <div>
              <span className="text-[11px] text-slate-500">
                Selisih (Fizikal − Sistem)
              </span>
              <p
                className={`mt-0.5 font-mono-tabular text-xl font-bold ${
                  isShortfall
                    ? 'text-[#E11D48]'
                    : isSurplus
                      ? 'text-amber-700'
                      : 'text-emerald-700'
                }`}
              >
                {varianceMl > 0
                  ? `+${varianceMl.toFixed(2)}`
                  : varianceMl.toFixed(2)}{' '}
                ml
              </p>
              <p className="text-[11px] font-medium text-slate-600">
                {!hasDiscrepancy
                  ? 'Seimbang Sempurna'
                  : isShortfall
                    ? 'Kekurangan Fizikal (Shortfall)'
                    : 'Lebihan Fizikal (Surplus)'}
              </p>
            </div>
          </div>

          {/* Sorotan Discrepancy */}
          {hasDiscrepancy ? (
            <div
              className={`rounded-xl border p-4 space-y-3 ${
                isShortfall
                  ? 'border-rose-300 bg-[#FFF1F2] text-rose-950'
                  : 'border-amber-300 bg-[#FFFBEB] text-amber-950'
              }`}
            >
              <div className="flex items-start gap-2.5">
                <ShieldAlert
                  className={`mt-0.5 h-5 w-5 shrink-0 ${
                    isShortfall ? 'text-[#E11D48]' : 'text-amber-700'
                  }`}
                />
                <div className="text-xs">
                  <p className="font-bold uppercase tracking-wide">
                    {isShortfall
                      ? `Amaran Discrepancy: Kekurangan Fizikal Sebanyak ${Math.abs(varianceMl).toFixed(2)} ml`
                      : `Amaran Discrepancy: Lebihan Fizikal Sebanyak +${varianceMl.toFixed(2)} ml`}
                  </p>
                  <p className="mt-0.5">
                    {isShortfall
                      ? 'Kuantiti fizikal kurang daripada baki sistem. Sila siasat punca (tumpahan, residu pam/picagari, atau kesilapan catat) dan rekodkan justifikasi wajib.'
                      : 'Kuantiti fizikal melebihi baki sistem. Semak sekiranya terdapat transaksi pendispensan belum ditolak atau pesakit gagal menghabiskan dos.'}
                  </p>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold">
                  Justifikasi / Alasan Discrepancy (Wajib) *
                </label>
                <textarea
                  rows={2}
                  required
                  value={varianceReason}
                  onChange={(e) => setVarianceReason(e.target.value)}
                  placeholder="cth: Kehilangan residu pengukuran picagari 2.5 ml sepanjang sesi pagi / tumpahan minor di kaunter."
                  className="mt-1 w-full rounded-lg border border-rose-300 bg-white px-3 py-2 text-xs text-slate-900"
                />
              </div>

              {isShortfall && (
                <label className="flex items-start gap-2 text-xs font-medium">
                  <input
                    type="checkbox"
                    checked={postShortfallAdjustment}
                    onChange={(e) =>
                      setPostShortfallAdjustment(e.target.checked)
                    }
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#E11D48]"
                  />
                  <span>
                    Selaraskan baki sistem kepada baki fizikal ({physicalTotalMl.toFixed(2)} ml) dengan merekod entri{' '}
                    <span className="font-mono-tabular font-bold">
                      PELARASAN STOK KURANG (-{Math.abs(varianceMl).toFixed(2)} ml)
                    </span>{' '}
                    ke dalam Lejar Lampiran 22.
                  </span>
                </label>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-[#ECFDF5] p-3.5 text-xs text-emerald-950">
              <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-700" />
              <span>
                <strong>Rekonsiliasi Padan:</strong> Kiraan fizikal botol Methadone (
                <span className="font-mono-tabular font-semibold">
                  {physicalTotalMl.toFixed(2)} ml
                </span>
                ) sepadan sepenuhnya dengan baki sistem dan semua rekod pendispensan pada{' '}
                {formatShortDate(targetDate)}.
              </span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] pt-3">
            <span className="text-[11px] text-slate-500">
              Pengesah bertugas: <strong>{session?.fullName || '—'}</strong> ({session?.role})
            </span>
            <button
              type="submit"
              disabled={!permissions.canDoDailyReconciliation}
              className={`inline-flex items-center gap-2 whitespace-nowrap rounded-lg px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-50 ${
                hasDiscrepancy
                  ? 'bg-[#E11D48] hover:bg-rose-700'
                  : 'bg-[#0F766E] hover:bg-[#115E59]'
              }`}
            >
              <ClipboardCheck className="h-4 w-4" />
              <span>
                {isShortfall && postShortfallAdjustment
                  ? 'Sahkan & Rekod Pelarasan Stok Kurang'
                  : 'Sahkan Rekonsiliasi Fizikal Harian'}
              </span>
            </button>
          </div>
        </form>

        {/* Kad Kanan: Aliran Baki Tarikh & Semakan Padanan Pendispensan */}
        <div className="lg:col-span-5 space-y-4">
          <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-3">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-2.5">
              <h3 className="font-display text-sm font-semibold text-slate-900">
                Ringkasan Pergerakan Stok ({formatShortDate(targetDate)})
              </h3>
              <PackageCheck className="h-4 w-4 text-[#0F766E]" />
            </div>
            <div className="space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-600">Baki Pembukaan Hari</span>
                <span className="font-mono-tabular font-semibold">
                  {daySummary.openingBalanceMl.toFixed(2)} ml
                </span>
              </div>
              <div className="flex justify-between text-red-700">
                <span>Stok Masuk (Dakwat Merah)</span>
                <span className="font-mono-tabular font-bold">
                  +{daySummary.stockInMl.toFixed(2)} ml
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">
                  Pendispensan Aktif ({activeDispensesCount} rekod)
                </span>
                <span className="font-mono-tabular font-semibold">
                  -{daySummary.dispensingOutMl.toFixed(2)} ml
                </span>
              </div>
              {(daySummary.voidReversalInMl || 0) > 0 && (
                <div className="flex justify-between text-[#0F766E]">
                  <span>Pulangan Void (PELARASAN_BATAL)</span>
                  <span className="font-mono-tabular font-semibold">
                    +{(daySummary.voidReversalInMl || 0).toFixed(2)} ml
                  </span>
                </div>
              )}
              {daySummary.adjustmentOutMl > 0 && (
                <div className="flex justify-between text-amber-800">
                  <span>Pelarasan Stok Kurang</span>
                  <span className="font-mono-tabular font-semibold">
                    -{daySummary.adjustmentOutMl.toFixed(2)} ml
                  </span>
                </div>
              )}
              <div className="flex justify-between border-t border-[#E2E8F0] pt-2 font-bold text-slate-900">
                <span>Baki Penutup Sistem</span>
                <span className="font-mono-tabular text-[#0F766E]">
                  {expectedSystemBalanceMl.toFixed(2)} ml
                </span>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-3">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-2.5">
              <h3 className="font-display text-sm font-semibold text-slate-900">
                Semakan Padanan Pendispensan vs Lejar ({dailyCrossCheckRows.length})
              </h3>
              {mismatchCount > 0 ? (
                <StatusBadge
                  tone="danger"
                  label={`${mismatchCount} Ralat Padanan`}
                />
              ) : (
                <StatusBadge tone="success" label="Semua Sepadan" />
              )}
            </div>

            {dailyCrossCheckRows.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500">
                Tiada rekod pendispensan pada {formatShortDate(targetDate)}.
              </p>
            ) : (
              <div className="max-h-[300px] space-y-2 overflow-y-auto pr-1">
                {dailyCrossCheckRows.map(({ disp, status, issueNote }) => (
                  <div
                    key={disp.id}
                    className={`rounded-lg border p-2.5 text-xs ${
                      status === 'Ralat Padanan'
                        ? 'border-rose-300 bg-[#FFF1F2] text-rose-950'
                        : status === 'Void Padan'
                          ? 'border-slate-200 bg-slate-50 text-slate-600'
                          : 'border-[#E2E8F0] bg-white text-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold truncate">
                        {disp.patientName} ({disp.methadoneId})
                      </span>
                      <span className="font-mono-tabular font-bold shrink-0">
                        {disp.volumeMl.toFixed(2)} ml
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between gap-2 text-[11px]">
                      <span>
                        {disp.dispensingType} · {disp.doseMg} mg
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 font-medium ${
                          status === 'Ralat Padanan'
                            ? 'text-[#E11D48]'
                            : status === 'Void Padan'
                              ? 'text-[#0F766E]'
                              : 'text-emerald-700'
                        }`}
                      >
                        {status === 'Ralat Padanan' && (
                          <AlertTriangle className="h-3 w-3" />
                        )}
                        {issueNote}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Sejarah Log Rekonsiliasi Fizikal Harian */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-3">
          <div>
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Sejarah Log Rekonsiliasi Fizikal Harian ({filteredReconHistory.length})
            </h3>
            <p className="text-xs text-slate-500">
              Rekod perbandingan kiraan fizikal botol berbanding baki sistem; tarikh berselisih diserlahkan untuk tindakan susulan.
            </p>
          </div>
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 text-xs">
            {[
              { id: 'all', label: 'Semua Rekod' },
              { id: 'discrepancies', label: 'Ada Selisih Sahaja' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() =>
                  setHistoryFilter(item.id as 'all' | 'discrepancies')
                }
                className={`whitespace-nowrap rounded-md px-3 py-1 font-medium ${
                  historyFilter === item.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E2E8F0] bg-slate-50 text-slate-600">
              <tr>
                <th className="px-3 py-2.5 font-medium">Tarikh</th>
                <th className="px-3 py-2.5 font-medium text-right">
                  Baki Sistem (ml)
                </th>
                <th className="px-3 py-2.5 font-medium text-right">
                  Kiraan Fizikal (ml)
                </th>
                <th className="px-3 py-2.5 font-medium text-right">
                  Selisih (ml)
                </th>
                <th className="px-3 py-2.5 font-medium">Status</th>
                <th className="px-3 py-2.5 font-medium">
                  Catatan / Alasan Selisih
                </th>
                <th className="px-3 py-2.5 font-medium">Disahkan Oleh</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredReconHistory.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-3 py-8 text-center text-slate-500"
                  >
                    Tiada rekod rekonsiliasi fizikal ditemui.
                  </td>
                </tr>
              ) : (
                filteredReconHistory.map((r) => {
                  const hasVar = Math.abs(r.varianceMl) > 0.01;
                  return (
                    <tr
                      key={r.id}
                      onClick={() => setTargetDate(r.date)}
                      className={`cursor-pointer ${
                        hasVar
                          ? 'bg-rose-50/60 hover:bg-rose-50'
                          : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="px-3 py-2.5 font-mono-tabular font-semibold text-slate-900 whitespace-nowrap">
                        {formatShortDate(r.date)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono-tabular">
                        {r.systemBalanceMl.toFixed(2)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono-tabular font-semibold text-[#0F766E]">
                        {r.physicalBalanceMl.toFixed(2)}
                      </td>
                      <td
                        className={`px-3 py-2.5 text-right font-mono-tabular font-bold ${
                          r.varianceMl < -0.01
                            ? 'text-[#E11D48]'
                            : r.varianceMl > 0.01
                              ? 'text-amber-700'
                              : 'text-emerald-700'
                        }`}
                      >
                        {r.varianceMl > 0
                          ? `+${r.varianceMl.toFixed(2)}`
                          : r.varianceMl.toFixed(2)}
                      </td>
                      <td className="px-3 py-2.5">
                        <StatusBadge
                          tone={hasVar ? 'danger' : 'success'}
                          label={hasVar ? 'Ada Selisih' : 'Seimbang'}
                        />
                      </td>
                      <td className="px-3 py-2.5 text-slate-700">
                        {r.varianceReason || 'Seimbang (Tiada selisih)'}
                      </td>
                      <td className="px-3 py-2.5 text-slate-600 whitespace-nowrap">
                        {r.verifiedBy}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
