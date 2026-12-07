import React from 'react';
import { useAuth } from '../../hooks/useAuth';
import { useFacilitySettings } from '../../hooks/useFacilitySettings';
import type {
  BatchMonthlyRetenItem,
  BatchRetenIncludeOptions,
} from '../../types';
import {
  formatMalayDate,
  formatShortDate,
  getTodayIsoDate,
} from '../../utils/dateFormatters';
import { OfficialLetterhead } from './OfficialLetterhead';

interface BatchRetenPrintViewProps {
  items: BatchMonthlyRetenItem[];
  includeOptions: BatchRetenIncludeOptions;
}

export const BatchRetenPrintView: React.FC<BatchRetenPrintViewProps> = ({
  items,
  includeOptions,
}) => {
  const { facility } = useFacilitySettings();
  const { session } = useAuth();

  if (items.length === 0) {
    return (
      <p className="py-8 text-center text-xs text-slate-500">
        Tiada bulan reten dipilih untuk pratonton cetakan kelompok.
      </p>
    );
  }

  const firstKey = items[0].key;
  const lastKey = items[items.length - 1].key;
  const rangeLabel =
    items.length === 1
      ? items[0].monthlyReport.monthLabel
      : `${items[0].monthlyReport.monthLabel} — ${items[items.length - 1].monthlyReport.monthLabel}`;
  const batchRef = `${facility.facilityCode || 'KKM'}/RETEN-KELOMPOK/${firstKey.replace('-', '')}-${lastKey.replace('-', '')}`;

  const totalNew = items.reduce(
    (sum, it) => sum + it.monthlyReport.lampiran24A.newRegistrations,
    0,
  );
  const totalDot = items.reduce(
    (sum, it) => sum + it.monthlyReport.lampiran24A.dotSessionsCount,
    0,
  );
  const totalDbb = items.reduce(
    (sum, it) => sum + it.monthlyReport.lampiran24A.dbbSessionsCount,
    0,
  );
  const totalUrine = items.reduce(
    (sum, it) => sum + it.monthlyReport.lampiran24B.urineTotalTests,
    0,
  );
  const totalOutMl = items.reduce(
    (sum, it) => sum + it.monthlyReport.lampiran24B.ledgerSummary.totalOutMl,
    0,
  );

  let renderedFirstSection = false;

  return (
    <div className="space-y-8 text-xs text-slate-900">
      {includeOptions.includeComparisonSummary && (
        <section className="space-y-5">
          {(() => {
            renderedFirstSection = true;
            return null;
          })()}
          <OfficialLetterhead
            documentCode="LAMPIRAN 24A & 24B (KELOMPOK)"
            documentTitle={`RINGKASAN KELOMPOK RETEN BULANAN (${items.length} BULAN) — ${rangeLabel.toUpperCase()}`}
            referenceNumber={batchRef}
          />

          <div>
            <h3 className="mb-2.5 text-xs font-bold uppercase tracking-wide text-[#0F766E]">
              Ringkasan Perbandingan Antara Bulan ({items.length} Bulan Dipilih)
            </h3>
            <table className="w-full border-collapse border border-[#E2E8F0] text-xs">
              <thead className="bg-slate-50 text-[11px] text-slate-700">
                <tr>
                  <th className="border border-[#E2E8F0] px-2.5 py-2 text-center">
                    Bil
                  </th>
                  <th className="border border-[#E2E8F0] px-2.5 py-2 text-left">
                    Bulan Laporan
                  </th>
                  <th className="border border-[#E2E8F0] px-2.5 py-2 text-right">
                    Aktif
                  </th>
                  <th className="border border-[#E2E8F0] px-2.5 py-2 text-right">
                    Baharu
                  </th>
                  <th className="border border-[#E2E8F0] px-2.5 py-2 text-right">
                    Sesi DOT
                  </th>
                  <th className="border border-[#E2E8F0] px-2.5 py-2 text-right">
                    Sesi DBB
                  </th>
                  <th className="border border-[#E2E8F0] px-2.5 py-2 text-right">
                    Ujian Urin (+ve)
                  </th>
                  <th className="border border-[#E2E8F0] px-2.5 py-2 text-right">
                    Keluar (ml)
                  </th>
                  <th className="border border-[#E2E8F0] px-2.5 py-2 text-right">
                    Baki Akhir (ml)
                  </th>
                </tr>
              </thead>
              <tbody>
                {items.map((item, idx) => {
                  const a = item.monthlyReport.lampiran24A;
                  const b = item.monthlyReport.lampiran24B;
                  const totalPos =
                    b.urinePositiveByStrip.heroin +
                    b.urinePositiveByStrip.thc +
                    b.urinePositiveByStrip.benzo +
                    b.urinePositiveByStrip.meth +
                    b.urinePositiveByStrip.amp;

                  return (
                    <tr key={item.key}>
                      <td className="border border-[#E2E8F0] px-2.5 py-1.5 text-center font-mono-tabular">
                        {idx + 1}
                      </td>
                      <td className="border border-[#E2E8F0] px-2.5 py-1.5 font-semibold">
                        {item.monthlyReport.monthLabel}
                      </td>
                      <td className="border border-[#E2E8F0] px-2.5 py-1.5 text-right font-mono-tabular">
                        {a.activePatients}
                      </td>
                      <td className="border border-[#E2E8F0] px-2.5 py-1.5 text-right font-mono-tabular">
                        {a.newRegistrations}
                      </td>
                      <td className="border border-[#E2E8F0] px-2.5 py-1.5 text-right font-mono-tabular">
                        {a.dotSessionsCount}
                      </td>
                      <td className="border border-[#E2E8F0] px-2.5 py-1.5 text-right font-mono-tabular">
                        {a.dbbSessionsCount}
                      </td>
                      <td className="border border-[#E2E8F0] px-2.5 py-1.5 text-right font-mono-tabular">
                        {b.urineTotalTests} ({totalPos})
                      </td>
                      <td className="border border-[#E2E8F0] px-2.5 py-1.5 text-right font-mono-tabular">
                        {b.ledgerSummary.totalOutMl.toFixed(1)}
                      </td>
                      <td className="border border-[#E2E8F0] px-2.5 py-1.5 text-right font-mono-tabular font-bold">
                        {b.ledgerSummary.closingBalanceMl.toFixed(1)}
                      </td>
                    </tr>
                  );
                })}
                <tr className="bg-teal-50/70 font-bold text-[#0F766E]">
                  <td
                    colSpan={2}
                    className="border border-[#E2E8F0] px-2.5 py-2"
                  >
                    JUMLAH KELOMPOK ({items.length} BULAN)
                  </td>
                  <td className="border border-[#E2E8F0] px-2.5 py-2 text-right font-mono-tabular">
                    —
                  </td>
                  <td className="border border-[#E2E8F0] px-2.5 py-2 text-right font-mono-tabular">
                    {totalNew}
                  </td>
                  <td className="border border-[#E2E8F0] px-2.5 py-2 text-right font-mono-tabular">
                    {totalDot}
                  </td>
                  <td className="border border-[#E2E8F0] px-2.5 py-2 text-right font-mono-tabular">
                    {totalDbb}
                  </td>
                  <td className="border border-[#E2E8F0] px-2.5 py-2 text-right font-mono-tabular">
                    {totalUrine}
                  </td>
                  <td className="border border-[#E2E8F0] px-2.5 py-2 text-right font-mono-tabular">
                    {totalOutMl.toFixed(1)}
                  </td>
                  <td className="border border-[#E2E8F0] px-2.5 py-2 text-right font-mono-tabular">
                    {items[
                      items.length - 1
                    ].monthlyReport.lampiran24B.ledgerSummary.closingBalanceMl.toFixed(
                      1,
                    )}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="print-break-inside-avoid grid grid-cols-2 gap-10 pt-6 text-xs">
            <div className="border-t border-slate-500 pt-2">
              <p className="font-semibold">Disediakan Oleh:</p>
              <p className="mt-1 text-slate-600">
                Nama &amp; Jawatan: {session?.fullName}
              </p>
              <p className="text-slate-600">
                Tarikh: {formatMalayDate(getTodayIsoDate())}
              </p>
            </div>
            <div className="border-t border-slate-500 pt-2">
              <p className="font-semibold">Disahkan Oleh (Ketua Klinik / FMS):</p>
              <p className="mt-1 text-slate-600">Cop Rasmi &amp; Tarikh:</p>
            </div>
          </div>
        </section>
      )}

      {items.map((item, idx) => {
        const shouldBreakBefore = renderedFirstSection || idx > 0;
        const r = item.monthlyReport;
        const monthRef = `${facility.facilityCode || 'KKM'}/RETEN/${item.year}${String(item.month).padStart(2, '0')}`;

        return (
          <section
            key={item.key}
            className={`space-y-5 ${
              shouldBreakBefore
                ? 'print-page-break border-t-2 border-dashed border-slate-300 pt-8 print:border-t-0 print:pt-0'
                : ''
            }`}
          >
            <OfficialLetterhead
              documentCode="LAMPIRAN 24A & 24B"
              documentTitle={`RETEN BULANAN PROGRAM RAWATAN METHADONE — ${r.monthLabel.toUpperCase()}`}
              referenceNumber={monthRef}
            />

            {includeOptions.includeLampiran24AB && (
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                <div>
                  <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-[#0F766E]">
                    Lampiran 24A — Pendaftaran &amp; Kehadiran Klinikal
                  </h4>
                  <table className="w-full border-collapse border border-[#E2E8F0] text-xs">
                    <tbody className="divide-y divide-slate-200">
                      {[
                        [
                          'Pendaftaran Kumulatif',
                          r.lampiran24A.cumulativeRegistered,
                        ],
                        ['Pesakit Aktif Semasa', r.lampiran24A.activePatients],
                        [
                          'Pendaftaran Baru Bulan Ini',
                          r.lampiran24A.newRegistrations,
                        ],
                        [
                          'Tamat / Digantung / Berpindah / Meninggal',
                          r.lampiran24A.exitedOrSuspendedOrTransferred,
                        ],
                        [
                          'Fasa Induksi (Aktif)',
                          r.lampiran24A.phaseCounts.Induksi,
                        ],
                        [
                          'Fasa Pentitratan (Aktif)',
                          r.lampiran24A.phaseCounts.Pentitratan,
                        ],
                        [
                          'Fasa Pengekalan (Aktif)',
                          r.lampiran24A.phaseCounts.Pengekalan,
                        ],
                        [
                          'Pesakit Dos > 100 mg (Wajib EKG)',
                          r.lampiran24A.highDoseOver100MgCount,
                        ],
                        [
                          'Jumlah Sesi DOT Bulan Ini',
                          r.lampiran24A.dotSessionsCount,
                        ],
                        [
                          'Jumlah Sesi DBB Bulan Ini',
                          r.lampiran24A.dbbSessionsCount,
                        ],
                      ].map(([label, val]) => (
                        <tr key={String(label)}>
                          <td className="bg-slate-50 px-3 py-1.5 font-medium text-slate-700">
                            {label}
                          </td>
                          <td className="px-3 py-1.5 text-right font-mono-tabular font-bold text-slate-900">
                            {val}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div>
                  <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-[#0F766E]">
                    Lampiran 24B — Saringan, Makmal &amp; Stok Farmasi
                  </h4>
                  <table className="w-full border-collapse border border-[#E2E8F0] text-xs">
                    <tbody className="divide-y divide-slate-200">
                      {[
                        [
                          'Jumlah Ujian Urin 5-Strip Bulan Ini',
                          r.lampiran24B.urineTotalTests,
                        ],
                        [
                          'Positif (Heroin / THC / Benzo / Meth / Amp)',
                          `${r.lampiran24B.urinePositiveByStrip.heroin} / ${r.lampiran24B.urinePositiveByStrip.thc} / ${r.lampiran24B.urinePositiveByStrip.benzo} / ${r.lampiran24B.urinePositiveByStrip.meth} / ${r.lampiran24B.urinePositiveByStrip.amp}`,
                        ],
                        [
                          'HIV (Disaring / Positif)',
                          `${r.lampiran24B.infectiousCounts.hivScreened} / ${r.lampiran24B.infectiousCounts.hivPositive}`,
                        ],
                        [
                          'Hepatitis B (Disaring / Positif)',
                          `${r.lampiran24B.infectiousCounts.hepBScreened} / ${r.lampiran24B.infectiousCounts.hepBPositive}`,
                        ],
                        [
                          'Hepatitis C (Disaring / Positif)',
                          `${r.lampiran24B.infectiousCounts.hepCScreened} / ${r.lampiran24B.infectiousCounts.hepCPositive}`,
                        ],
                        [
                          'TB (Disaring / Abnormal)',
                          `${r.lampiran24B.infectiousCounts.tbScreened} / ${r.lampiran24B.infectiousCounts.tbAbnormal}`,
                        ],
                        [
                          'Baki Awal Sirap Methadone (ml)',
                          `${r.lampiran24B.ledgerSummary.openingBalanceMl} ml`,
                        ],
                        [
                          'Jumlah Stok Masuk (ml)',
                          `${r.lampiran24B.ledgerSummary.totalInMl} ml`,
                        ],
                        [
                          'Jumlah Stok Keluar DOT+DBB (ml)',
                          `${r.lampiran24B.ledgerSummary.totalOutMl} ml`,
                        ],
                        [
                          'Baki Akhir Sirap Methadone (ml)',
                          `${r.lampiran24B.ledgerSummary.closingBalanceMl} ml`,
                        ],
                      ].map(([label, val]) => (
                        <tr key={String(label)}>
                          <td className="bg-slate-50 px-3 py-1.5 font-medium text-slate-700">
                            {label}
                          </td>
                          <td className="px-3 py-1.5 text-right font-mono-tabular font-bold text-slate-900">
                            {val}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {includeOptions.includePppWorkloadSummary && item.pppWorkload && (
              <div>
                <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-[#0F766E]">
                  Lampiran Tambahan — Beban Kerja PPP ({item.pppWorkload.counts.totalExecuted} Ujian)
                </h4>
                <table className="w-full border-collapse border border-[#E2E8F0] text-[11px]">
                  <thead className="bg-slate-50 text-slate-700">
                    <tr>
                      <th className="border border-[#E2E8F0] px-2 py-1.5 text-center">
                        Bil
                      </th>
                      <th className="border border-[#E2E8F0] px-2 py-1.5 text-left">
                        Tarikh
                      </th>
                      <th className="border border-[#E2E8F0] px-2 py-1.5 text-left">
                        Pesakit
                      </th>
                      <th className="border border-[#E2E8F0] px-2 py-1.5 text-left">
                        Kategori &amp; Keputusan
                      </th>
                      <th className="border border-[#E2E8F0] px-2 py-1.5 text-left">
                        Dilaksana Oleh
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {item.pppWorkload.items.length === 0 ? (
                      <tr>
                        <td
                          colSpan={5}
                          className="border border-[#E2E8F0] px-3 py-3 text-center text-slate-500"
                        >
                          Tiada rekod saringan PPP pada bulan ini.
                        </td>
                      </tr>
                    ) : (
                      item.pppWorkload.items.map((row, rIdx) => (
                        <tr key={row.id}>
                          <td className="border border-[#E2E8F0] px-2 py-1 text-center font-mono-tabular">
                            {rIdx + 1}
                          </td>
                          <td className="border border-[#E2E8F0] px-2 py-1 font-mono-tabular">
                            {formatShortDate(row.recordDate)}
                          </td>
                          <td className="border border-[#E2E8F0] px-2 py-1">
                            {row.patientName} ({row.methadoneId})
                          </td>
                          <td className="border border-[#E2E8F0] px-2 py-1">
                            {row.testCategory}: <strong>{row.result}</strong>
                          </td>
                          <td className="border border-[#E2E8F0] px-2 py-1">
                            {row.performedBy}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {includeOptions.includeMoWorkloadSummary && item.moWorkload && (
              <div>
                <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-[#0F766E]">
                  Lampiran Tambahan — Beban Kerja Pegawai Perubatan (
                  {item.moWorkload.counts.totalFollowUps} Susulan)
                </h4>
                <table className="w-full border-collapse border border-[#E2E8F0] text-[11px]">
                  <thead className="bg-slate-50 text-slate-700">
                    <tr>
                      <th className="border border-[#E2E8F0] px-2 py-1.5 text-center">
                        Bil
                      </th>
                      <th className="border border-[#E2E8F0] px-2 py-1.5 text-left">
                        Tarikh
                      </th>
                      <th className="border border-[#E2E8F0] px-2 py-1.5 text-left">
                        Pesakit
                      </th>
                      <th className="border border-[#E2E8F0] px-2 py-1.5 text-left">
                        Fasa, Dos &amp; Catatan Klinikal
                      </th>
                      <th className="border border-[#E2E8F0] px-2 py-1.5 text-left">
                        Pegawai Perubatan
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {item.moWorkload.items.length === 0 ? (
                      <tr>
                        <td
                          colSpan={5}
                          className="border border-[#E2E8F0] px-3 py-3 text-center text-slate-500"
                        >
                          Tiada rekod rawatan susulan MO pada bulan ini.
                        </td>
                      </tr>
                    ) : (
                      item.moWorkload.items.map((row, rIdx) => (
                        <tr key={row.id}>
                          <td className="border border-[#E2E8F0] px-2 py-1 text-center font-mono-tabular">
                            {rIdx + 1}
                          </td>
                          <td className="border border-[#E2E8F0] px-2 py-1 font-mono-tabular">
                            {formatShortDate(row.visitDate)}
                          </td>
                          <td className="border border-[#E2E8F0] px-2 py-1">
                            {row.patientName} ({row.methadoneId})
                          </td>
                          <td className="border border-[#E2E8F0] px-2 py-1">
                            Fasa {row.currentPhase} ({row.currentDoseMg} mg) ·{' '}
                            {row.clinicalNotes || '—'}
                          </td>
                          <td className="border border-[#E2E8F0] px-2 py-1">
                            {row.clinicianName}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}

            <div className="print-break-inside-avoid grid grid-cols-2 gap-10 pt-5 text-xs">
              <div className="border-t border-slate-500 pt-2">
                <p className="font-semibold">Disediakan Oleh:</p>
                <p className="mt-1 text-slate-600">
                  Nama &amp; Jawatan: {session?.fullName}
                </p>
                <p className="text-slate-600">
                  Tarikh: {formatMalayDate(getTodayIsoDate())}
                </p>
              </div>
              <div className="border-t border-slate-500 pt-2">
                <p className="font-semibold">
                  Disahkan Oleh (Ketua Klinik / FMS):
                </p>
                <p className="mt-1 text-slate-600">Cop Rasmi &amp; Tarikh:</p>
              </div>
            </div>
          </section>
        );
      })}
    </div>
  );
};
