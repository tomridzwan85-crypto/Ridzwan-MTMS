import React from 'react';
import { useAuth } from '../../hooks/useAuth';
import type { PharmacistWorkloadReport } from '../../types';
import {
  formatMalayDate,
  formatShortDate,
  formatTimestampMY,
  getTodayIsoDate,
} from '../../utils/dateFormatters';

interface PharmacistWorkloadPrintProps {
  report: PharmacistWorkloadReport;
}

export const PharmacistWorkloadPrint: React.FC<
  PharmacistWorkloadPrintProps
> = ({ report }) => {
  const { session } = useAuth();
  const d = report.dailyUsage;

  return (
    <div className="space-y-5 bg-white text-xs text-slate-900">
      <div>
        <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-[#0F766E]">
          1. Ringkasan Penggunaan Harian &amp; Baki Stok ({formatShortDate(d.dateIso)})
        </h4>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {[
            ['Baki Awal Hari', `${d.openingBalanceMl.toFixed(2)} ml`],
            ['Stok Masuk (Merah)', `+${d.stockInMl.toFixed(2)} ml`],
            ['DOT Kaunter', `${d.dotVolumeMl.toFixed(2)} ml (${d.dotCount} sesi)`],
            ['DBB (Bawa Balik)', `${d.dbbVolumeMl.toFixed(2)} ml (${d.dbbBottles} btl)`],
            ['Split Dose / TCA', `${(d.splitVolumeMl + d.tcaVolumeMl).toFixed(2)} ml`],
            ['Pelarasan Kurang', `-${d.adjustmentOutMl.toFixed(2)} ml`],
            ['Baki Akhir Tarikh', `${d.closingBalanceMl.toFixed(2)} ml`],
            ['Baki Live Semasa', `${d.liveBalanceMl.toFixed(2)} ml (${d.liveBalanceMg.toLocaleString()} mg)`],
          ].map(([label, val]) => (
            <div
              key={label}
              className="rounded border border-[#E2E8F0] bg-slate-50 p-2.5"
            >
              <p className="text-[10px] text-slate-500">{label}</p>
              <p className="mt-0.5 font-mono-tabular text-xs font-bold text-slate-900">
                {val}
              </p>
            </div>
          ))}
        </div>
      </div>

      <div>
        <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-[#0F766E]">
          2. Ringkasan Beban Kerja Pegawai Farmasi — {report.monthLabel}
        </h4>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {[
            ['Jumlah Transaksi', report.counts.totalTransactions],
            ['Sesi DOT / Split / TCA', report.counts.dispensingEvents - report.counts.dbbCount],
            ['Botol DBB Dibekalkan', `${report.counts.dbbBottlesIssued} botol`],
            ['Sirap Didispens', `${report.counts.totalDispensedMl.toFixed(2)} ml`],
            ['Bypass DBB Farmasi', report.counts.bypassApprovals],
            ['Borang Inden', report.counts.indentCount],
            ['Penerimaan Stok', `${report.counts.stockInCount} (+${report.counts.stockInMl.toFixed(0)} ml)`],
            ['Check & Found / Pelarasan', report.counts.checkFoundAndAdjustments],
          ].map(([label, val]) => (
            <div
              key={String(label)}
              className="rounded border border-[#E2E8F0] bg-white p-2.5"
            >
              <p className="text-[10px] text-slate-500">{label}</p>
              <p className="mt-0.5 font-mono-tabular text-xs font-bold text-slate-900">
                {val}
              </p>
            </div>
          ))}
        </div>
      </div>

      <div>
        <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-[#0F766E]">
          3. Reten Line Listing Pendispensan Pegawai Farmasi ({report.dispensingLineListing.length})
        </h4>
        {report.dispensingLineListing.length === 0 ? (
          <p className="rounded border border-dashed border-[#E2E8F0] p-4 text-center text-slate-500">
            Tiada rekod pendispensan bagi tempoh {report.monthLabel}.
          </p>
        ) : (
          <table className="w-full border-collapse border border-[#E2E8F0] text-[10px]">
            <thead className="bg-slate-50 text-slate-700">
              <tr>
                <th className="border border-[#E2E8F0] px-1.5 py-1.5 text-left">Bil</th>
                <th className="border border-[#E2E8F0] px-1.5 py-1.5 text-left">No. Fail</th>
                <th className="border border-[#E2E8F0] px-1.5 py-1.5 text-left">TimeStamping Dispensing</th>
                <th className="border border-[#E2E8F0] px-1.5 py-1.5 text-left">Nama &amp; Alamat</th>
                <th className="border border-[#E2E8F0] px-1.5 py-1.5 text-left">No. Siri Preskripsi</th>
                <th className="border border-[#E2E8F0] px-1.5 py-1.5 text-left">Dose MG / ML (5mg/ml)</th>
                <th className="border border-[#E2E8F0] px-1.5 py-1.5 text-left">Disahkan Oleh</th>
                <th className="border border-[#E2E8F0] px-1.5 py-1.5 text-left">Dispen Oleh</th>
              </tr>
            </thead>
            <tbody>
              {report.dispensingLineListing.map((row, idx) => (
                <tr key={row.id}>
                  <td className="border border-[#E2E8F0] px-1.5 py-1 font-mono-tabular">
                    {idx + 1}
                  </td>
                  <td className="border border-[#E2E8F0] px-1.5 py-1 font-mono-tabular font-semibold whitespace-nowrap">
                    {row.fileNo}
                  </td>
                  <td className="border border-[#E2E8F0] px-1.5 py-1 font-mono-tabular whitespace-nowrap">
                    {row.dispensedTimestampLabel}
                  </td>
                  <td className="border border-[#E2E8F0] px-1.5 py-1">
                    <p className="font-semibold">{row.patientName}</p>
                    <p className="text-[9px] text-slate-500">{row.address}</p>
                  </td>
                  <td className="border border-[#E2E8F0] px-1.5 py-1 font-mono-tabular whitespace-nowrap">
                    {row.prescriptionSerialNo}
                  </td>
                  <td className="border border-[#E2E8F0] px-1.5 py-1 font-mono-tabular">
                    <p className="font-semibold">{row.doseMgMlLabel}</p>
                    <p className="text-[9px] text-slate-500">{row.regimenLabel}</p>
                  </td>
                  <td className="border border-[#E2E8F0] px-1.5 py-1">
                    {row.verifiedBy}
                  </td>
                  <td className="border border-[#E2E8F0] px-1.5 py-1">
                    {row.dispensedBy}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div>
        <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-[#0F766E]">
          4. Log Transaksi Lejar Psikotropik, Inden &amp; Pelarasan ({report.items.length})
        </h4>
        {report.items.length === 0 ? (
          <p className="rounded border border-dashed border-[#E2E8F0] p-4 text-center text-slate-500">
            Tiada rekod aktiviti farmasi bagi tempoh {report.monthLabel}.
          </p>
        ) : (
          <table className="w-full border-collapse border border-[#E2E8F0] text-[11px]">
            <thead className="bg-slate-50 text-slate-700">
              <tr>
                <th className="border border-[#E2E8F0] px-2 py-1.5 text-left">Bil</th>
                <th className="border border-[#E2E8F0] px-2 py-1.5 text-left">Cap Masa</th>
                <th className="border border-[#E2E8F0] px-2 py-1.5 text-left">Kategori</th>
                <th className="border border-[#E2E8F0] px-2 py-1.5 text-left">Pesakit / Rujukan</th>
                <th className="border border-[#E2E8F0] px-2 py-1.5 text-right">Isipadu (ml)</th>
                <th className="border border-[#E2E8F0] px-2 py-1.5 text-right">Baki (ml)</th>
                <th className="border border-[#E2E8F0] px-2 py-1.5 text-left">Pegawai</th>
              </tr>
            </thead>
            <tbody>
              {report.items.map((item, idx) => (
                <tr key={item.id}>
                  <td className="border border-[#E2E8F0] px-2 py-1 font-mono-tabular">
                    {idx + 1}
                  </td>
                  <td className="border border-[#E2E8F0] px-2 py-1 font-mono-tabular whitespace-nowrap">
                    {formatTimestampMY(item.recordedAtTimestamp)}
                  </td>
                  <td className="border border-[#E2E8F0] px-2 py-1 font-medium">
                    {item.category}
                  </td>
                  <td className="border border-[#E2E8F0] px-2 py-1">
                    <p className="font-medium">{item.patientOrTarget}</p>
                    <p className="text-[10px] text-slate-500">{item.details}</p>
                  </td>
                  <td className="border border-[#E2E8F0] px-2 py-1 text-right font-mono-tabular font-semibold">
                    {item.volumeMl.toFixed(2)}
                  </td>
                  <td className="border border-[#E2E8F0] px-2 py-1 text-right font-mono-tabular">
                    {item.balanceAfterMl !== undefined
                      ? item.balanceAfterMl.toFixed(2)
                      : '—'}
                  </td>
                  <td className="border border-[#E2E8F0] px-2 py-1">
                    {item.performedBy}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="grid grid-cols-2 gap-10 pt-6 text-xs">
        <div className="border-t border-slate-500 pt-2">
          <p className="font-semibold">Disediakan Oleh (Pegawai Farmasi):</p>
          <p className="mt-1 text-slate-600">Nama: {session?.fullName || '—'}</p>
          <p className="text-slate-600">
            Tarikh: {formatMalayDate(getTodayIsoDate())}
          </p>
        </div>
        <div className="border-t border-slate-500 pt-2">
          <p className="font-semibold">Disemak Oleh (Pegawai Farmasi Y/M / Ketua Klinik):</p>
          <p className="mt-1 text-slate-600">Nama, Cop Rasmi &amp; Tarikh:</p>
        </div>
      </div>
    </div>
  );
};
