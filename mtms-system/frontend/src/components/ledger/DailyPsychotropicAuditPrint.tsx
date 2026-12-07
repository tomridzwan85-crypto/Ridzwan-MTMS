import React from 'react';
import { useAuth } from '../../hooks/useAuth';
import type { DailyPsychotropicAuditReport } from '../../types';
import {
  formatMalayDate,
  formatShortDate,
  formatTimestampMY,
  getTodayIsoDate,
} from '../../utils/dateFormatters';

interface DailyPsychotropicAuditPrintProps {
  report: DailyPsychotropicAuditReport;
  customStockNote?: string;
}

export const DailyPsychotropicAuditPrint: React.FC<
  DailyPsychotropicAuditPrintProps
> = ({ report, customStockNote }) => {
  const { session } = useAuth();
  const s = report.summary;
  const recon = report.reconciliation;

  return (
    <div className="space-y-5 bg-white text-xs text-slate-900">
      {/* Seksyen 1: Ringkasan Stok & Penggunaan Harian */}
      <section className="space-y-2.5">
        <h4 className="border-b border-[#E2E8F0] pb-1 text-xs font-bold uppercase tracking-wide text-[#0F766E]">
          Seksyen 1 — Ringkasan Lejar Psikotropik (5mg/ml) &amp; Penggunaan{' '}
          {formatShortDate(report.dateIso)}
        </h4>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <table className="w-full border-collapse border border-[#E2E8F0] text-xs">
            <tbody className="divide-y divide-slate-200">
              <tr>
                <td className="bg-slate-50 px-3 py-1.5 font-medium text-slate-700">
                  Baki Pembukaan Hari
                </td>
                <td className="px-3 py-1.5 text-right font-mono-tabular font-bold">
                  {s.openingBalanceMl.toFixed(2)} ml
                </td>
              </tr>
              <tr>
                <td className="bg-slate-50 px-3 py-1.5 font-medium text-red-700">
                  Stok Masuk (Dakwat Merah)
                </td>
                <td className="px-3 py-1.5 text-right font-mono-tabular font-bold text-red-700">
                  +{s.stockInMl.toFixed(2)} ml
                </td>
              </tr>
              <tr>
                <td className="bg-slate-50 px-3 py-1.5 font-medium text-slate-700">
                  Pengeluaran DOT Kaunter ({s.dotCount} sesi)
                </td>
                <td className="px-3 py-1.5 text-right font-mono-tabular font-semibold">
                  -{s.dotVolumeMl.toFixed(2)} ml
                </td>
              </tr>
              <tr>
                <td className="bg-slate-50 px-3 py-1.5 font-medium text-slate-700">
                  Pengeluaran DBB ({s.dbbCount} sesi · {s.dbbBottles} botol)
                </td>
                <td className="px-3 py-1.5 text-right font-mono-tabular font-semibold">
                  -{s.dbbVolumeMl.toFixed(2)} ml
                </td>
              </tr>
              <tr>
                <td className="bg-slate-50 px-3 py-1.5 font-medium text-slate-700">
                  Split Dose &amp; TCA Agensi Lain
                </td>
                <td className="px-3 py-1.5 text-right font-mono-tabular font-semibold">
                  -{(s.splitVolumeMl + s.tcaVolumeMl).toFixed(2)} ml
                </td>
              </tr>
              <tr>
                <td className="bg-slate-50 px-3 py-1.5 font-medium text-amber-900">
                  Pelarasan Stok Kurang
                </td>
                <td className="px-3 py-1.5 text-right font-mono-tabular font-semibold text-amber-900">
                  -{s.adjustmentOutMl.toFixed(2)} ml
                </td>
              </tr>
              <tr>
                <td className="bg-slate-100 px-3 py-2 font-bold text-slate-900">
                  Baki Akhir Tarikh Laporan
                </td>
                <td className="bg-slate-100 px-3 py-2 text-right font-mono-tabular font-bold">
                  {s.closingBalanceMl.toFixed(2)} ml
                </td>
              </tr>
              <tr>
                <td className="bg-teal-50 px-3 py-2 font-bold text-[#0F766E]">
                  Baki Stok Semasa Live Sistem
                </td>
                <td className="bg-teal-50 px-3 py-2 text-right font-mono-tabular font-extrabold text-[#0F766E]">
                  {s.liveBalanceMl.toFixed(2)} ml ({s.liveBalanceMg.toLocaleString()} mg)
                </td>
              </tr>
            </tbody>
          </table>

          <div className="space-y-3">
            <div className="rounded-lg border border-[#E2E8F0] p-3.5 text-xs space-y-2">
              <p className="font-bold text-slate-900">
                Semakan Fizikal (Check &amp; Found)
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
                    <div className="rounded border border-[#E2E8F0] bg-slate-50 p-2">
                      <span className="block text-[10px] text-slate-500">
                        Selisih
                      </span>
                      <span className="font-mono-tabular font-bold">
                        {recon.varianceMl > 0
                          ? `+${recon.varianceMl.toFixed(2)}`
                          : recon.varianceMl.toFixed(2)}{' '}
                        ml
                      </span>
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-700">
                    <strong>Catatan:</strong>{' '}
                    {recon.varianceReason || 'Seimbang (Tiada selisih)'}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Disahkan oleh <strong>{recon.verifiedBy}</strong> pada{' '}
                    <span className="font-mono-tabular">
                      {formatTimestampMY(recon.verifiedAt)}
                    </span>
                  </p>
                </div>
              ) : (
                <p className="rounded border border-dashed border-amber-300 bg-[#FFFBEB] p-2.5 text-[11px] text-amber-950">
                  Semakan Check &amp; Found belum direkodkan bagi tarikh ini.
                </p>
              )}
            </div>

            <div className="rounded-lg border border-teal-200 bg-teal-50/50 p-3 text-xs">
              <p className="font-bold text-[#0F766E]">
                Catatan Baki Stok Semasa
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-800">
                {customStockNote?.trim() || report.stockStatusNote}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Seksyen 2: Log Transaksi Lejar Harian */}
      <section className="space-y-2">
        <h4 className="border-b border-[#E2E8F0] pb-1 text-xs font-bold uppercase tracking-wide text-[#0F766E]">
          Seksyen 2 — Log Transaksi Lejar Bahan Psikotropik ({report.ledgerEntries.length})
        </h4>
        {report.ledgerEntries.length === 0 ? (
          <p className="rounded border border-dashed border-[#E2E8F0] p-4 text-center text-slate-500">
            Tiada transaksi lejar direkodkan pada {formatShortDate(report.dateIso)}.
          </p>
        ) : (
          <table className="w-full border-collapse border border-[#E2E8F0] text-[11px]">
            <thead className="bg-slate-50 text-slate-700">
              <tr>
                <th className="border border-[#E2E8F0] px-2 py-1.5 text-left">Bil</th>
                <th className="border border-[#E2E8F0] px-2 py-1.5 text-left">Masa</th>
                <th className="border border-[#E2E8F0] px-2 py-1.5 text-left">Jenis</th>
                <th className="border border-[#E2E8F0] px-2 py-1.5 text-left">
                  Butiran Pesakit / Rujukan / Pindaan
                </th>
                <th className="border border-[#E2E8F0] px-2 py-1.5 text-right">Dos (mg)</th>
                <th className="border border-[#E2E8F0] px-2 py-1.5 text-right">Masuk (ml)</th>
                <th className="border border-[#E2E8F0] px-2 py-1.5 text-right">Keluar (ml)</th>
                <th className="border border-[#E2E8F0] px-2 py-1.5 text-right">Baki (ml)</th>
                <th className="border border-[#E2E8F0] px-2 py-1.5 text-left">Pegawai</th>
              </tr>
            </thead>
            <tbody>
              {report.ledgerEntries.map((e, idx) => {
                const isMasuk = e.entryType === 'MASUK';
                return (
                  <tr
                    key={e.id}
                    className={isMasuk ? 'text-red-700' : 'text-slate-900'}
                  >
                    <td className="border border-[#E2E8F0] px-2 py-1 font-mono-tabular">
                      {idx + 1}
                    </td>
                    <td className="border border-[#E2E8F0] px-2 py-1 font-mono-tabular">
                      {e.entryTime}
                    </td>
                    <td className="border border-[#E2E8F0] px-2 py-1 font-bold">
                      {e.isStockAdjustment ? 'PELARASAN' : e.entryType}
                    </td>
                    <td className="border border-[#E2E8F0] px-2 py-1">
                      <span className="font-mono-tabular font-medium">
                        {e.referenceNo}
                      </span>{' '}
                      ·{' '}
                      {isMasuk
                        ? `Kelompok ${e.batchNo || '—'} (Luput ${formatShortDate(e.expiryDate)})`
                        : e.adjustmentReason ||
                          `${e.patientName || '—'} (${e.methadoneId || '—'})`}
                      {e.notes ? ` · ${e.notes}` : ''}
                      {e.amendmentNote && (
                        <p className="mt-0.5 text-[10px] text-amber-900">
                          <strong>Pindaan:</strong> {e.amendmentNote.note} (
                          {e.amendmentNote.amendedBy})
                        </p>
                      )}
                    </td>
                    <td className="border border-[#E2E8F0] px-2 py-1 text-right font-mono-tabular">
                      {e.strengthMg.toFixed(0)}
                    </td>
                    <td className="border border-[#E2E8F0] px-2 py-1 text-right font-mono-tabular font-semibold">
                      {isMasuk ? `+${e.volumeMl.toFixed(2)}` : '—'}
                    </td>
                    <td className="border border-[#E2E8F0] px-2 py-1 text-right font-mono-tabular font-semibold">
                      {!isMasuk ? `-${e.volumeMl.toFixed(2)}` : '—'}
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
        )}
      </section>

      {/* Seksyen 3: Jejak Audit Pegawai Farmasi */}
      <section className="space-y-2">
        <h4 className="border-b border-[#E2E8F0] pb-1 text-xs font-bold uppercase tracking-wide text-[#0F766E]">
          Seksyen 3 — Jejak Audit Pegawai Farmasi &amp; Kawalan Psikotropik ({report.auditTrailEntries.length})
        </h4>
        {report.auditTrailEntries.length === 0 ? (
          <p className="rounded border border-dashed border-[#E2E8F0] p-3 text-center text-slate-500">
            Tiada aktiviti audit modul Lejar/DOT/DBB direkodkan pada tarikh ini.
          </p>
        ) : (
          <table className="w-full border-collapse border border-[#E2E8F0] text-[11px]">
            <thead className="bg-slate-50 text-slate-700">
              <tr>
                <th className="border border-[#E2E8F0] px-2 py-1.5 text-left">Bil</th>
                <th className="border border-[#E2E8F0] px-2 py-1.5 text-left">Cap Masa</th>
                <th className="border border-[#E2E8F0] px-2 py-1.5 text-left">Pengguna</th>
                <th className="border border-[#E2E8F0] px-2 py-1.5 text-left">Tindakan</th>
                <th className="border border-[#E2E8F0] px-2 py-1.5 text-left">Butiran Jejak Audit</th>
              </tr>
            </thead>
            <tbody>
              {report.auditTrailEntries.map((a, idx) => (
                <tr key={a.id}>
                  <td className="border border-[#E2E8F0] px-2 py-1 font-mono-tabular">
                    {idx + 1}
                  </td>
                  <td className="border border-[#E2E8F0] px-2 py-1 font-mono-tabular whitespace-nowrap">
                    {formatTimestampMY(a.timestamp)}
                  </td>
                  <td className="border border-[#E2E8F0] px-2 py-1">
                    {a.userName} ({a.role})
                  </td>
                  <td className="border border-[#E2E8F0] px-2 py-1 font-mono-tabular">
                    {a.module} · {a.action}
                  </td>
                  <td className="border border-[#E2E8F0] px-2 py-1">
                    {a.details}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {/* Seksyen 4: Tandatangan Rasmi */}
      <div className="grid grid-cols-2 gap-10 pt-6 text-xs">
        <div className="border-t border-slate-500 pt-2">
          <p className="font-semibold">
            Disediakan &amp; Disahkan Oleh (Pegawai Farmasi):
          </p>
          <p className="mt-1 text-slate-600">Nama: {session?.fullName || '—'}</p>
          <p className="text-slate-600">
            Tarikh: {formatMalayDate(getTodayIsoDate())}
          </p>
        </div>
        <div className="border-t border-slate-500 pt-2">
          <p className="font-semibold">
            Disemak Oleh (Pegawai Farmasi Y/M / Ketua Klinik):
          </p>
          <p className="mt-1 text-slate-600">Nama, Cop Rasmi &amp; Tarikh:</p>
        </div>
      </div>
    </div>
  );
};
