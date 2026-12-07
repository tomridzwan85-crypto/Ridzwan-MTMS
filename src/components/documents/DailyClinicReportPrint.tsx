import React from 'react';
import { useAuth } from '../../hooks/useAuth';
import { useFacilitySettings } from '../../hooks/useFacilitySettings';
import type { DailyClinicReport } from '../../types';
import {
  formatMalayDate,
  formatShortDate,
  formatTimestampMY,
  getTodayIsoDate,
} from '../../utils/dateFormatters';
import { OfficialLetterhead } from './OfficialLetterhead';

interface DailyClinicReportPrintProps {
  report: DailyClinicReport;
  operationNotes?: string;
  stockBalanceNote?: string;
  hideHeader?: boolean;
}

export const DailyClinicReportPrint: React.FC<DailyClinicReportPrintProps> = ({
  report,
  operationNotes,
  stockBalanceNote,
  hideHeader = false,
}) => {
  const { facility } = useFacilitySettings();
  const { session } = useAuth();
  const recon = report.ledgerAndStock.reconciliation;

  return (
    <div className="space-y-5 rounded-xl border border-[#E2E8F0] bg-white p-6 text-slate-900">
      {!hideHeader && (
        <OfficialLetterhead
          documentCode="LAPORAN HARIAN OPERASI"
          documentTitle={`LAPORAN LENGKAP HARIAN OPERASI KLINIK METHADONE — ${report.dateLabel.toUpperCase()}`}
          referenceNumber={`${facility.facilityCode}/HARIAN/${report.dateIso.replace(/-/g, '')}`}
        />
      )}

      {/* SEKSYEN A: KEDATANGAN HARIAN */}
      <section className="space-y-3">
        <div className="border-b border-[#E2E8F0] pb-1.5">
          <h3 className="text-xs font-bold uppercase tracking-wide text-[#0F766E]">
            Seksyen A — Ringkasan &amp; Perincian Kedatangan Pesakit Harian
          </h3>
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
          <div className="rounded-lg border border-[#E2E8F0] bg-slate-50 p-3">
            <p className="text-[11px] text-slate-500">Sepatutnya Hadir</p>
            <p className="mt-0.5 font-mono-tabular text-xl font-bold text-slate-900">
              {report.attendance.expectedCount}
            </p>
            <p className="text-[10px] text-slate-500">
              Drpd {report.attendance.totalActivePatients} aktif
            </p>
          </div>
          <div className="rounded-lg border border-emerald-200 bg-[#ECFDF5] p-3">
            <p className="text-[11px] text-emerald-800">Jumlah Hadir</p>
            <p className="mt-0.5 font-mono-tabular text-xl font-bold text-emerald-900">
              {report.attendance.attendedCount}
            </p>
            <p className="font-mono-tabular text-[10px] text-emerald-700">
              Kadar: {report.attendance.attendanceRatePct}%
            </p>
          </div>
          <div className="rounded-lg border border-rose-200 bg-[#FFF1F2] p-3">
            <p className="text-[11px] text-rose-800">Jumlah Tidak Hadir</p>
            <p className="mt-0.5 font-mono-tabular text-xl font-bold text-[#E11D48]">
              {report.attendance.absentCount}
            </p>
            <p className="text-[10px] text-rose-700">Perlu semakan / jejak</p>
          </div>
          <div className="rounded-lg border border-blue-200 bg-[#EFF6FF] p-3">
            <p className="text-[11px] text-blue-800">Liputan DBB Aktif</p>
            <p className="mt-0.5 font-mono-tabular text-xl font-bold text-[#1D4ED8]">
              {report.attendance.coveredByPriorDbbCount}
            </p>
            <p className="text-[10px] text-blue-700">Bekalan terdahulu sah</p>
          </div>
          <div className="rounded-lg border border-[#E2E8F0] bg-white p-3">
            <p className="text-[11px] text-slate-500">Pecahan Hadir</p>
            <p className="mt-1 font-mono-tabular text-[11px] leading-snug text-slate-800">
              DOT: <strong>{report.attendance.byCategory.dot}</strong> · DBB:{' '}
              <strong>{report.attendance.byCategory.dotDbb}</strong>
              <br />
              Split: <strong>{report.attendance.byCategory.splitDose}</strong> ·
              TCA/Byp:{' '}
              <strong>{report.attendance.byCategory.tcaOrBypass}</strong>
            </p>
          </div>
        </div>

        {/* Jadual Pesakit Hadir */}
        <div className="space-y-1.5">
          <p className="text-[11px] font-semibold text-slate-700">
            A.1 Senarai Pesakit Hadir &amp; Menerima Pendispensan ({report.attendance.attendedList.length})
          </p>
          {report.attendance.attendedList.length === 0 ? (
            <p className="rounded-lg border border-dashed border-[#E2E8F0] p-3 text-xs text-slate-500">
              Tiada rekod kehadiran/pendispensan pada {report.dateLabel}.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse border border-[#E2E8F0] text-[11px]">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="border border-[#E2E8F0] px-2 py-1.5 text-left">
                      Bil
                    </th>
                    <th className="border border-[#E2E8F0] px-2 py-1.5 text-left">
                      ID &amp; Nama Pesakit
                    </th>
                    <th className="border border-[#E2E8F0] px-2 py-1.5 text-left">
                      Fasa
                    </th>
                    <th className="border border-[#E2E8F0] px-2 py-1.5 text-right">
                      Dos (mg)
                    </th>
                    <th className="border border-[#E2E8F0] px-2 py-1.5 text-left">
                      Butiran Pendispensan
                    </th>
                    <th className="border border-[#E2E8F0] px-2 py-1.5 text-right">
                      Sirap (ml)
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {report.attendance.attendedList.map((a, idx) => (
                    <tr key={a.patientId}>
                      <td className="border border-[#E2E8F0] px-2 py-1 font-mono-tabular">
                        {idx + 1}
                      </td>
                      <td className="border border-[#E2E8F0] px-2 py-1">
                        <span className="font-mono-tabular font-semibold text-[#0F766E]">
                          {a.methadoneId}
                        </span>{' '}
                        — {a.fullName}
                      </td>
                      <td className="border border-[#E2E8F0] px-2 py-1">
                        {a.phase}
                      </td>
                      <td className="border border-[#E2E8F0] px-2 py-1 text-right font-mono-tabular font-semibold">
                        {a.doseMg}
                      </td>
                      <td className="border border-[#E2E8F0] px-2 py-1">
                        {a.dispensingSummary}
                      </td>
                      <td className="border border-[#E2E8F0] px-2 py-1 text-right font-mono-tabular font-semibold">
                        {a.volumeMl.toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Jadual Pesakit Tidak Hadir */}
        <div className="space-y-1.5">
          <p className="text-[11px] font-semibold text-[#E11D48]">
            A.2 Senarai Pesakit Tidak Hadir / Belum Hadir ({report.attendance.absentList.length})
          </p>
          {report.attendance.absentList.length === 0 ? (
            <p className="rounded-lg border border-dashed border-[#E2E8F0] p-3 text-xs text-slate-500">
              Semua pesakit yang dijadualkan telah hadir pada {report.dateLabel}.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse border border-[#E2E8F0] text-[11px]">
                <thead className="bg-rose-50/70 text-rose-900">
                  <tr>
                    <th className="border border-[#E2E8F0] px-2 py-1.5 text-left">
                      Bil
                    </th>
                    <th className="border border-[#E2E8F0] px-2 py-1.5 text-left">
                      ID &amp; Nama Pesakit
                    </th>
                    <th className="border border-[#E2E8F0] px-2 py-1.5 text-left">
                      No. Telefon
                    </th>
                    <th className="border border-[#E2E8F0] px-2 py-1.5 text-right">
                      Dos (mg)
                    </th>
                    <th className="border border-[#E2E8F0] px-2 py-1.5 text-right">
                      Hari Tertinggal
                    </th>
                    <th className="border border-[#E2E8F0] px-2 py-1.5 text-left">
                      Catatan / Tindakan Susulan
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {report.attendance.absentList.map((a, idx) => (
                    <tr key={a.patientId}>
                      <td className="border border-[#E2E8F0] px-2 py-1 font-mono-tabular">
                        {idx + 1}
                      </td>
                      <td className="border border-[#E2E8F0] px-2 py-1">
                        <span className="font-mono-tabular font-semibold">
                          {a.methadoneId}
                        </span>{' '}
                        — {a.fullName}
                      </td>
                      <td className="border border-[#E2E8F0] px-2 py-1 font-mono-tabular">
                        {a.phone}
                      </td>
                      <td className="border border-[#E2E8F0] px-2 py-1 text-right font-mono-tabular">
                        {a.doseMg}
                      </td>
                      <td className="border border-[#E2E8F0] px-2 py-1 text-right font-mono-tabular font-semibold text-[#E11D48]">
                        {a.missedDays} hari
                      </td>
                      <td className="border border-[#E2E8F0] px-2 py-1">
                        {a.dispensingSummary}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      {/* SEKSYEN B: LEJAR PSIKOTROPIK, STOK BEKALAN & PELARASAN KURANG */}
      <section className="space-y-3">
        <div className="border-b border-[#E2E8F0] pb-1.5">
          <h3 className="text-xs font-bold uppercase tracking-wide text-[#0F766E]">
            Seksyen B — Laporan Lejar Psikotropik (Lamp. 22), Dispensing Harian &amp; Pelarasan Stok
          </h3>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <table className="w-full border-collapse border border-[#E2E8F0] text-xs">
            <tbody className="divide-y divide-slate-200">
              <tr>
                <td className="bg-slate-50 px-3 py-1.5 font-medium text-slate-700">
                  Baki Pembukaan Hari
                </td>
                <td className="px-3 py-1.5 text-right font-mono-tabular font-bold">
                  {report.ledgerAndStock.openingBalanceMl.toFixed(2)} ml
                </td>
              </tr>
              <tr>
                <td className="bg-slate-50 px-3 py-1.5 font-medium text-red-700">
                  Stok Masuk Hari Ini (Dakwat Merah)
                </td>
                <td className="px-3 py-1.5 text-right font-mono-tabular font-bold text-red-700">
                  +{report.ledgerAndStock.stockInMl.toFixed(2)} ml
                </td>
              </tr>
              <tr>
                <td className="bg-slate-50 px-3 py-1.5 font-medium text-slate-700">
                  Pengeluaran Pendispensan Harian (DOT / DBB / Split / TCA)
                </td>
                <td className="px-3 py-1.5 text-right font-mono-tabular font-bold">
                  -{report.ledgerAndStock.dispensingOutMl.toFixed(2)} ml
                </td>
              </tr>
              <tr>
                <td className="bg-slate-50 px-3 py-1.5 font-medium text-slate-700">
                  Pecahan: DOT ({report.ledgerAndStock.dotVolumeMl.toFixed(2)} ml) · DBB ({report.ledgerAndStock.dbbVolumeMl.toFixed(2)} ml / {report.ledgerAndStock.dbbBottlesIssued} btl) · Split ({report.ledgerAndStock.splitDoseVolumeMl.toFixed(2)} ml) · TCA ({report.ledgerAndStock.tcaVolumeMl.toFixed(2)} ml)
                </td>
                <td className="px-3 py-1.5 text-right font-mono-tabular text-[11px] text-slate-600">
                  {report.ledgerAndStock.dispensingOutStrengthMg.toFixed(0)} mg
                </td>
              </tr>
              <tr>
                <td className="bg-slate-50 px-3 py-1.5 font-medium text-amber-900">
                  Pelarasan Stok Kurang (Stock Adjustment)
                </td>
                <td className="px-3 py-1.5 text-right font-mono-tabular font-bold text-amber-900">
                  -{report.ledgerAndStock.stockAdjustmentOutMl.toFixed(2)} ml
                </td>
              </tr>
              <tr>
                <td className="bg-slate-100 px-3 py-2 font-bold text-slate-900">
                  Baki Akhir Tarikh Laporan (Lamp. 22)
                </td>
                <td className="bg-slate-100 px-3 py-2 text-right font-mono-tabular font-extrabold text-[#0F766E]">
                  {report.ledgerAndStock.closingSystemBalanceMl.toFixed(2)} ml
                </td>
              </tr>
              <tr>
                <td className="bg-teal-50 px-3 py-2 font-bold text-[#0F766E]">
                  Baki Stok Semasa Live Sistem
                </td>
                <td className="bg-teal-50 px-3 py-2 text-right font-mono-tabular font-extrabold text-[#0F766E]">
                  {report.ledgerAndStock.liveCurrentBalanceMl.toFixed(2)} ml (
                  {report.ledgerAndStock.liveCurrentBalanceStrengthMg.toLocaleString()}{' '}
                  mg)
                </td>
              </tr>
            </tbody>
          </table>

          <div className="rounded-lg border border-[#E2E8F0] p-3.5 text-xs space-y-2">
            <p className="font-bold text-slate-900">
              Semakan Fizikal (Check &amp; Found) &amp; Alasan Kuantiti Kurang
            </p>
            {recon ? (
              <div className="space-y-1.5">
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded border border-[#E2E8F0] bg-slate-50 p-2">
                    <span className="block text-[10px] text-slate-500">
                      Baki Sistem
                    </span>
                    <span className="font-mono-tabular font-bold">
                      {recon.systemBalanceMl.toFixed(2)} ml
                    </span>
                  </div>
                  <div className="rounded border border-[#E2E8F0] bg-slate-50 p-2">
                    <span className="block text-[10px] text-slate-500">
                      Baki Fizikal
                    </span>
                    <span className="font-mono-tabular font-bold">
                      {recon.physicalBalanceMl.toFixed(2)} ml
                    </span>
                  </div>
                  <div
                    className={`rounded border p-2 ${
                      recon.hasShortfall
                        ? 'border-rose-200 bg-[#FFF1F2] text-[#E11D48]'
                        : 'border-emerald-200 bg-[#ECFDF5] text-emerald-800'
                    }`}
                  >
                    <span className="block text-[10px]">
                      Selisih / Kurang
                    </span>
                    <span className="font-mono-tabular font-bold">
                      {recon.varianceMl > 0
                        ? `+${recon.varianceMl.toFixed(2)}`
                        : recon.varianceMl.toFixed(2)}{' '}
                      ml
                    </span>
                  </div>
                </div>
                <p className="rounded border border-slate-200 bg-slate-50 px-2.5 py-2 text-[11px]">
                  <strong>Alasan Kurang / Pelarasan:</strong>{' '}
                  {recon.varianceReason}
                </p>
                <p className="text-[11px] text-slate-500">
                  Disahkan oleh: <strong>{recon.verifiedBy}</strong> pada{' '}
                  <span className="font-mono-tabular">
                    {formatTimestampMY(recon.verifiedAt)}
                  </span>
                </p>
              </div>
            ) : (
              <p className="rounded border border-dashed border-amber-300 bg-[#FFFBEB] p-3 text-[11px] text-amber-950">
                Semakan fizikal (Check &amp; Found) atau pelarasan stok bagi tarikh ini belum direkodkan lagi.
              </p>
            )}
          </div>
        </div>

        {/* Catatan Baki Stok Semasa & Ringkasan Penggunaan Hari Berkenaan */}
        <div
          className={`rounded-lg border p-3.5 text-xs ${
            report.ledgerAndStock.liveCurrentBalanceMl < 500
              ? 'border-rose-200 bg-[#FFF1F2] text-rose-950'
              : 'border-teal-200 bg-teal-50/50 text-slate-900'
          }`}
        >
          <p className="font-bold">
            Catatan Baki Stok Semasa &amp; Penggunaan Hari Berkenaan ({formatShortDate(report.dateIso)})
          </p>
          <p className="mt-1 whitespace-pre-wrap text-[11px] leading-relaxed">
            {stockBalanceNote?.trim() ||
              report.ledgerAndStock.defaultStockStatusNote}
          </p>
        </div>

        {/* Jadual Transaksi Lejar Hari Ini */}
        {report.ledgerAndStock.ledgerEntries.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse border border-[#E2E8F0] text-[11px]">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="border border-[#E2E8F0] px-2 py-1.5 text-left">
                    Masa
                  </th>
                  <th className="border border-[#E2E8F0] px-2 py-1.5 text-left">
                    Jenis
                  </th>
                  <th className="border border-[#E2E8F0] px-2 py-1.5 text-left">
                    No. Rujukan &amp; Butiran / Alasan Pelarasan
                  </th>
                  <th className="border border-[#E2E8F0] px-2 py-1.5 text-right">
                    Isipadu (ml)
                  </th>
                  <th className="border border-[#E2E8F0] px-2 py-1.5 text-right">
                    Baki (ml)
                  </th>
                  <th className="border border-[#E2E8F0] px-2 py-1.5 text-left">
                    Pegawai
                  </th>
                </tr>
              </thead>
              <tbody>
                {report.ledgerAndStock.ledgerEntries.map((e) => {
                  const isMasuk = e.entryType === 'MASUK';
                  const isReversal = e.entryType === 'PELARASAN_BATAL';
                  return (
                    <tr
                      key={e.id}
                      className={
                        isMasuk
                          ? 'text-red-700'
                          : isReversal
                            ? 'text-[#0F766E]'
                            : 'text-slate-900'
                      }
                    >
                      <td className="border border-[#E2E8F0] px-2 py-1 font-mono-tabular">
                        {e.entryTime}
                      </td>
                      <td className="border border-[#E2E8F0] px-2 py-1 font-semibold">
                        {isReversal
                          ? 'PELARASAN BATAL'
                          : e.isStockAdjustment
                            ? 'PELARASAN'
                            : e.entryType}
                      </td>
                      <td className="border border-[#E2E8F0] px-2 py-1">
                        <span className="font-mono-tabular font-medium">
                          {e.referenceNo}
                        </span>{' '}
                        · {e.adjustmentReason || e.notes || e.patientName || '—'}
                      </td>
                      <td className="border border-[#E2E8F0] px-2 py-1 text-right font-mono-tabular font-semibold">
                        {isMasuk || isReversal
                          ? `+${e.volumeMl.toFixed(2)}`
                          : `-${e.volumeMl.toFixed(2)}`}
                      </td>
                      <td className="border border-[#E2E8F0] px-2 py-1 text-right font-mono-tabular font-bold">
                        {e.balanceAfterMl.toFixed(2)}
                      </td>
                      <td className="border border-[#E2E8F0] px-2 py-1">
                        {e.recordedBy}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* SEKSYEN C: PROSEDUR, SARINGAN & DOKUMEN RASMI */}
      <section className="space-y-2.5">
        <div className="border-b border-[#E2E8F0] pb-1.5">
          <h3 className="text-xs font-bold uppercase tracking-wide text-[#0F766E]">
            Seksyen C — Rekod Prosedur Klinikal, Saringan Makmal &amp; Pengeluaran Dokumen ({report.proceduresAndScreening.totalProcedures})
          </h3>
        </div>

        <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
          {[
            ['Pendaftaran Baru', report.proceduresAndScreening.newRegistrations.length],
            ['Ujian Urin 5-Strip', report.proceduresAndScreening.urineTests.length],
            ['Saringan Makmal / TB', report.proceduresAndScreening.labScreenings.length],
            ['Rekod EKG (QTc)', report.proceduresAndScreening.ekgRecords.length],
            ['Susulan Klinikal MO', report.proceduresAndScreening.clinicalAssessments.length],
            ['Override Doktor', report.proceduresAndScreening.doctorOverrides.length],
            ['Bypass DBB Farmasi', report.proceduresAndScreening.dbbBypassApprovals.length],
            ['Dokumen Rasmi', report.proceduresAndScreening.officialDocuments.length],
          ].map(([label, val]) => (
            <div
              key={String(label)}
              className="flex items-center justify-between rounded-lg border border-[#E2E8F0] bg-slate-50 px-3 py-2"
            >
              <span className="text-[11px] text-slate-600">{label}</span>
              <span className="font-mono-tabular text-sm font-bold text-slate-900">
                {val}
              </span>
            </div>
          ))}
        </div>

        {report.proceduresAndScreening.totalProcedures > 0 && (
          <div className="space-y-1.5 text-[11px]">
            {report.proceduresAndScreening.urineTests.map((u) => (
              <div
                key={u.id}
                className="rounded border border-[#E2E8F0] px-3 py-1.5"
              >
                <strong>Ujian Urin 5-Strip ({u.scheduleType}):</strong>{' '}
                {u.summary} · Staf: {u.staffName}
              </div>
            ))}
            {report.proceduresAndScreening.labScreenings.map((l) => (
              <div
                key={l.id}
                className="rounded border border-[#E2E8F0] px-3 py-1.5"
              >
                <strong>Saringan Makmal / Serologi:</strong> LFT {l.lftStatus} ·
                HIV {l.hivStatus} · Hep B {l.hepBStatus} · Hep C {l.hepCStatus} ·
                TB {l.tbXrayStatus} ({l.recordedBy})
              </div>
            ))}
            {report.proceduresAndScreening.ekgRecords.map((e) => (
              <div
                key={e.id}
                className="rounded border border-[#E2E8F0] px-3 py-1.5"
              >
                <strong>Prosedur EKG:</strong> QTc {e.qtcMs} ms (
                {e.interpretation}) · {e.recordedBy}
              </div>
            ))}
            {report.proceduresAndScreening.clinicalAssessments.map((c) => (
              <div
                key={c.id}
                className="rounded border border-[#E2E8F0] px-3 py-1.5"
              >
                <strong>Susulan Pegawai Perubatan:</strong> Fasa {c.currentPhase}{' '}
                · OTI {c.otiScore ?? '—'} · WHOQOL {c.whoqolScore ?? '—'} ·{' '}
                {c.clinicalNotes} ({c.clinicianName})
              </div>
            ))}
            {report.proceduresAndScreening.dbbBypassApprovals.map((b) => (
              <div
                key={`${b.patientId}_${b.approvedAt}`}
                className="rounded border border-teal-200 bg-teal-50/50 px-3 py-1.5"
              >
                <strong>Bypass DBB Farmasi:</strong> {b.methadoneId} —{' '}
                {b.patientName} ({b.reasonType}, {b.requestedBottles} btl) ·
                Amalan: {b.amalanReason} · Oleh {b.pharmacistName}
              </div>
            ))}
            {report.proceduresAndScreening.doctorOverrides.map((o) => (
              <div
                key={o.id}
                className="rounded border border-amber-200 bg-[#FFFBEB] px-3 py-1.5"
              >
                <strong>Override Dos Tertinggal ({o.missedDaysAtDispense}h):</strong>{' '}
                {o.methadoneId} — {o.patientName} · Alasan: {o.overrideReason} (
                {o.overrideBy})
              </div>
            ))}
            {report.proceduresAndScreening.officialDocuments.map((d) => (
              <div
                key={d.id}
                className="rounded border border-[#E2E8F0] px-3 py-1.5"
              >
                <strong>{d.docType}:</strong> {d.methadoneId} — {d.patientName}{' '}
                · {d.details} ({d.issuedBy})
              </div>
            ))}
          </div>
        )}
      </section>

      {/* SEKSYEN D: INSIDEN (LAMP. 26) & CATATAN OPERASI */}
      <section className="space-y-2.5">
        <div className="border-b border-[#E2E8F0] pb-1.5">
          <h3 className="text-xs font-bold uppercase tracking-wide text-[#0F766E]">
            Seksyen D — Rekod Insiden (Lampiran 26) &amp; Ringkasan Operasi Klinik
          </h3>
        </div>

        {report.incidentsAndAudit.incidentReports.length === 0 ? (
          <p className="rounded-lg border border-dashed border-[#E2E8F0] p-3 text-xs text-slate-600">
            Tiada insiden klinikal atau keselamatan dilaporkan pada{' '}
            {formatShortDate(report.dateIso)}. Sebanyak{' '}
            <strong className="font-mono-tabular">
              {report.incidentsAndAudit.auditLogsCount}
            </strong>{' '}
            rekod aktiviti audit sistem dicatat sepanjang operasi hari ini.
          </p>
        ) : (
          <div className="space-y-2">
            {report.incidentsAndAudit.incidentReports.map((inc) => (
              <div
                key={inc.id}
                className="rounded-lg border border-rose-200 bg-[#FFF1F2] p-3 text-xs text-rose-950"
              >
                <div className="flex items-center justify-between gap-2 font-semibold">
                  <span>
                    {inc.incidentTime} · {inc.category} ({inc.location})
                  </span>
                  <span>{inc.status}</span>
                </div>
                <p className="mt-1">
                  <strong>Kronologi:</strong> {inc.description}
                </p>
                <p className="mt-0.5">
                  <strong>Tindakan Segera:</strong> {inc.immediateAction} ·
                  Dilapor oleh: {inc.reportedBy}
                </p>
              </div>
            ))}
          </div>
        )}

        <div className="rounded-lg border border-[#E2E8F0] bg-slate-50 p-3 text-xs">
          <p className="font-semibold text-slate-800">
            Catatan Tambahan Operasi Sepanjang Masa Klinik:
          </p>
          <p className="mt-1 text-slate-700 whitespace-pre-wrap">
            {operationNotes?.trim() ||
              'Operasi klinik dan pendispensan harian berjalan lancar mengikut SOP Rawatan Methadone KKM.'}
          </p>
        </div>
      </section>

      {/* BLOK TANDATANGAN PENGESAHAN */}
      <div className="grid grid-cols-2 gap-10 pt-6 text-xs">
        <div className="border-t border-slate-500 pt-2">
          <p className="font-semibold">Disediakan Oleh (Staf Bertugas):</p>
          <p className="mt-1 text-slate-600">
            Nama &amp; Jawatan: {session?.fullName || '—'} ({session?.role || '—'})
          </p>
          <p className="text-slate-600">
            Tarikh: {formatMalayDate(getTodayIsoDate())}
          </p>
        </div>
        <div className="border-t border-slate-500 pt-2">
          <p className="font-semibold">
            Disemak &amp; Disahkan Oleh (Pegawai Farmasi / Pegawai Perubatan):
          </p>
          <p className="mt-1 text-slate-600">Nama, Cop Rasmi &amp; Tarikh:</p>
        </div>
      </div>
    </div>
  );
};
