import React from 'react';
import { useAuth } from '../../hooks/useAuth';
import type { MoWorkloadReport, PppWorkloadReport } from '../../types';
import {
  formatMalayDate,
  formatShortDate,
  formatTimestampMY,
  getTodayIsoDate,
} from '../../utils/dateFormatters';

interface PppWorkloadPrintProps {
  report: PppWorkloadReport;
}

export const PppWorkloadPrint: React.FC<PppWorkloadPrintProps> = ({
  report,
}) => {
  const { session } = useAuth();

  return (
    <div className="space-y-5 text-xs text-slate-900">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {[
          { label: 'Jumlah Dilaksanakan', value: report.counts.totalExecuted },
          { label: 'Ujian Urin 5-Strip', value: report.counts.urineTests },
          { label: 'RTK HIV', value: report.counts.rtkHiv },
          { label: 'RTK Hep B', value: report.counts.rtkHepB },
          { label: 'RTK Hep C', value: report.counts.rtkHepC },
          { label: 'RPR (Sifilis)', value: report.counts.rprTests },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="rounded-lg border border-[#E2E8F0] bg-slate-50 px-3 py-2"
          >
            <p className="text-[11px] font-medium text-slate-500">{kpi.label}</p>
            <p className="mt-0.5 font-mono-tabular text-base font-bold text-slate-900">
              {kpi.value}
            </p>
          </div>
        ))}
      </div>

      <table className="w-full border-collapse border border-[#E2E8F0] text-xs">
        <thead className="bg-slate-50 text-left text-[11px] text-slate-600">
          <tr>
            <th className="border border-[#E2E8F0] px-2 py-1.5 font-semibold">Bil</th>
            <th className="border border-[#E2E8F0] px-2 py-1.5 font-semibold">Cap Masa Rekod</th>
            <th className="border border-[#E2E8F0] px-2 py-1.5 font-semibold">ID &amp; Pesakit</th>
            <th className="border border-[#E2E8F0] px-2 py-1.5 font-semibold">Jenis Ujian</th>
            <th className="border border-[#E2E8F0] px-2 py-1.5 font-semibold">Keputusan</th>
            <th className="border border-[#E2E8F0] px-2 py-1.5 font-semibold">Butiran</th>
            <th className="border border-[#E2E8F0] px-2 py-1.5 font-semibold">Staf / PPP</th>
          </tr>
        </thead>
        <tbody>
          {report.items.map((item, idx) => (
            <tr key={item.id}>
              <td className="border border-[#E2E8F0] px-2 py-1.5 font-mono-tabular text-slate-600">
                {idx + 1}
              </td>
              <td className="border border-[#E2E8F0] px-2 py-1.5 font-mono-tabular whitespace-nowrap">
                <span>{formatShortDate(item.recordDate)}</span>
                <span className="block text-[10px] text-slate-500">
                  {formatTimestampMY(item.recordedAtTimestamp)}
                </span>
              </td>
              <td className="border border-[#E2E8F0] px-2 py-1.5">
                <span className="font-mono-tabular font-semibold text-[#0F766E]">
                  {item.methadoneId}
                </span>
                <span className="block font-medium text-slate-900">
                  {item.patientName}
                </span>
              </td>
              <td className="border border-[#E2E8F0] px-2 py-1.5 whitespace-nowrap">
                <span className="font-semibold">{item.testCategory}</span>
                <span className="block text-[10px] text-slate-500">
                  {item.scheduleOrContext}
                </span>
              </td>
              <td
                className={`border border-[#E2E8F0] px-2 py-1.5 font-semibold ${
                  item.result.includes('Positif')
                    ? 'text-[#E11D48]'
                    : 'text-emerald-700'
                }`}
              >
                {item.result}
              </td>
              <td className="border border-[#E2E8F0] px-2 py-1.5 text-[11px] text-slate-700">
                {item.details}
              </td>
              <td className="border border-[#E2E8F0] px-2 py-1.5 whitespace-nowrap">
                {item.performedBy}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="grid grid-cols-2 gap-10 pt-8 text-xs">
        <div className="border-t border-slate-500 pt-2">
          <p className="font-semibold">Disediakan Oleh (Penolong Pegawai Perubatan):</p>
          <p className="mt-1 text-slate-600">
            Nama: {session?.fullName || 'Penolong Pegawai Perubatan'}
          </p>
          <p className="text-slate-600">
            Tarikh: {formatMalayDate(getTodayIsoDate())}
          </p>
        </div>
        <div className="border-t border-slate-500 pt-2">
          <p className="font-semibold">Disemak &amp; Disahkan Oleh (Pegawai Perubatan / Ketua Klinik):</p>
          <p className="mt-1 text-slate-600">Cop Rasmi &amp; Tarikh:</p>
        </div>
      </div>
    </div>
  );
};

interface MoWorkloadPrintProps {
  report: MoWorkloadReport;
}

export const MoWorkloadPrint: React.FC<MoWorkloadPrintProps> = ({ report }) => {
  const { session } = useAuth();

  return (
    <div className="space-y-5 text-xs text-slate-900">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {[
          { label: 'Jumlah Susulan MO', value: report.counts.totalFollowUps },
          { label: 'Pesakit Unik', value: report.counts.uniquePatients },
          { label: 'Fasa Induksi', value: report.counts.phaseBreakdown.Induksi },
          {
            label: 'Fasa Pentitratan',
            value: report.counts.phaseBreakdown.Pentitratan,
          },
          {
            label: 'Fasa Pengekalan',
            value: report.counts.phaseBreakdown.Pengekalan,
          },
          {
            label: 'Purata OTI / WHOQOL',
            value: `${report.counts.avgOtiScore ?? '—'} / ${report.counts.avgWhoqolScore ?? '—'}`,
          },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="rounded-lg border border-[#E2E8F0] bg-slate-50 px-3 py-2"
          >
            <p className="text-[11px] font-medium text-slate-500">{kpi.label}</p>
            <p className="mt-0.5 font-mono-tabular text-base font-bold text-slate-900">
              {kpi.value}
            </p>
          </div>
        ))}
      </div>

      <table className="w-full border-collapse border border-[#E2E8F0] text-xs">
        <thead className="bg-slate-50 text-left text-[11px] text-slate-600">
          <tr>
            <th className="border border-[#E2E8F0] px-2 py-1.5 font-semibold">Bil</th>
            <th className="border border-[#E2E8F0] px-2 py-1.5 font-semibold">Tarikh &amp; Cap Masa</th>
            <th className="border border-[#E2E8F0] px-2 py-1.5 font-semibold">ID &amp; Nama Pesakit</th>
            <th className="border border-[#E2E8F0] px-2 py-1.5 font-semibold">Minggu / Fasa / Dos</th>
            <th className="border border-[#E2E8F0] px-2 py-1.5 font-semibold">Skor OTI / WHOQOL</th>
            <th className="border border-[#E2E8F0] px-2 py-1.5 font-semibold">Catatan Klinikal</th>
            <th className="border border-[#E2E8F0] px-2 py-1.5 font-semibold">Temu Janji Seterusnya</th>
            <th className="border border-[#E2E8F0] px-2 py-1.5 font-semibold">Pegawai Perubatan</th>
          </tr>
        </thead>
        <tbody>
          {report.items.map((item, idx) => (
            <tr key={item.id}>
              <td className="border border-[#E2E8F0] px-2 py-1.5 font-mono-tabular text-slate-600">
                {idx + 1}
              </td>
              <td className="border border-[#E2E8F0] px-2 py-1.5 font-mono-tabular whitespace-nowrap">
                <span>{formatShortDate(item.visitDate)}</span>
                <span className="block text-[10px] text-slate-500">
                  {formatTimestampMY(item.recordedAtTimestamp)}
                </span>
              </td>
              <td className="border border-[#E2E8F0] px-2 py-1.5">
                <span className="font-mono-tabular font-semibold text-[#0F766E]">
                  {item.methadoneId}
                </span>
                <span className="block font-medium text-slate-900">
                  {item.patientName}
                </span>
              </td>
              <td className="border border-[#E2E8F0] px-2 py-1.5 font-mono-tabular">
                M{item.treatmentWeek} · {item.currentPhase} ·{' '}
                <strong>{item.currentDoseMg} mg</strong>
              </td>
              <td className="border border-[#E2E8F0] px-2 py-1.5 font-mono-tabular whitespace-nowrap">
                OTI: {item.otiScore ?? '—'} · WHOQOL: {item.whoqolScore ?? '—'}
              </td>
              <td className="border border-[#E2E8F0] px-2 py-1.5 text-[11px] text-slate-700">
                {item.clinicalNotes || '—'}
              </td>
              <td className="border border-[#E2E8F0] px-2 py-1.5 font-mono-tabular whitespace-nowrap">
                <span>Klinik: {formatShortDate(item.nextDoctorFollowUpDate)}</span>
                <span className="block text-[10px] text-slate-500">
                  Urin: {formatShortDate(item.nextUrineDueDate)}
                </span>
              </td>
              <td className="border border-[#E2E8F0] px-2 py-1.5 whitespace-nowrap">
                {item.clinicianName}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="grid grid-cols-2 gap-10 pt-8 text-xs">
        <div className="border-t border-slate-500 pt-2">
          <p className="font-semibold">Disediakan Oleh (Pegawai Perubatan):</p>
          <p className="mt-1 text-slate-600">
            Nama: {session?.fullName || 'Pegawai Perubatan'}
          </p>
          <p className="text-slate-600">
            Tarikh: {formatMalayDate(getTodayIsoDate())}
          </p>
        </div>
        <div className="border-t border-slate-500 pt-2">
          <p className="font-semibold">Disahkan Oleh (Pakar Perubatan Keluarga / Ketua Klinik):</p>
          <p className="mt-1 text-slate-600">Cop Rasmi &amp; Tarikh:</p>
        </div>
      </div>
    </div>
  );
};
