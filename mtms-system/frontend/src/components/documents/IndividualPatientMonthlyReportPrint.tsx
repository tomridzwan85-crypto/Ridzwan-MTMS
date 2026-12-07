import React from 'react';
import { StatusBadge } from '../common/StatusBadge';
import { useAuth } from '../../hooks/useAuth';
import type { IndividualPatientMonthlyReport } from '../../types';
import {
  formatMalayDate,
  formatShortDate,
  formatTimestampMY,
  getTodayIsoDate,
} from '../../utils/dateFormatters';
import { OfficialLetterhead } from './OfficialLetterhead';

interface IndividualPatientMonthlyReportPrintProps {
  report: IndividualPatientMonthlyReport;
  hideHeader?: boolean;
}

export const IndividualPatientMonthlyReportPrint: React.FC<
  IndividualPatientMonthlyReportPrintProps
> = ({ report, hideHeader = false }) => {
  const { session } = useAuth();
  const { patient, summary } = report;

  const statusTone =
    patient.status === 'Aktif'
      ? 'success'
      : patient.status === 'Digantung'
        ? 'warning'
        : 'danger';

  return (
    <div className="print-area space-y-5 rounded-xl border border-[#E2E8F0] bg-white p-6 text-xs text-slate-900">
      {!hideHeader && (
        <OfficialLetterhead
          documentCode="REKOD KLINIKAL INDIVIDU"
          documentTitle={`LAPORAN KESELURUHAN INDIVIDU PESAKIT — ${report.monthLabel.toUpperCase()}`}
          referenceNumber={patient.methadoneId}
        />
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E2E8F0] bg-slate-50 px-3 py-2">
        <span className="font-mono-tabular text-xs font-bold text-[#0F766E]">
          ID Methadone: {patient.methadoneId} · {patient.fullName}
        </span>
        <div className="flex items-center gap-1.5">
          <StatusBadge tone={statusTone} label={patient.status} />
          <StatusBadge tone="info" label={`Fasa ${patient.phase}`} />
        </div>
      </div>

      {/* Profil & Preskripsi Aktif Pesakit */}
      <div className="print-break-inside-avoid">
        <h3 className="mb-2 text-[11px] font-bold uppercase tracking-wide text-[#0F766E]">
          Maklumat Asas &amp; Preskripsi Aktif
        </h3>
        <table className="w-full border-collapse border border-[#E2E8F0] text-xs">
          <tbody className="divide-y divide-slate-200">
            <tr>
              <td className="w-1/6 bg-slate-50 px-3 py-1.5 font-medium text-slate-600">
                Nama Penuh
              </td>
              <td className="w-2/6 px-3 py-1.5 font-semibold text-slate-900">
                {patient.fullName}
              </td>
              <td className="w-1/6 bg-slate-50 px-3 py-1.5 font-medium text-slate-600">
                No. K/P
              </td>
              <td className="w-2/6 px-3 py-1.5 font-mono-tabular text-slate-900">
                {patient.icNumber}
              </td>
            </tr>
            <tr>
              <td className="bg-slate-50 px-3 py-1.5 font-medium text-slate-600">
                Tarikh Mula
              </td>
              <td className="px-3 py-1.5 font-mono-tabular">
                {formatShortDate(patient.startDate)}
              </td>
              <td className="bg-slate-50 px-3 py-1.5 font-medium text-slate-600">
                Telefon
              </td>
              <td className="px-3 py-1.5 font-mono-tabular">
                {patient.phone || '—'}
              </td>
            </tr>
            <tr>
              <td className="bg-slate-50 px-3 py-1.5 font-medium text-slate-600">
                Dos Semasa
              </td>
              <td className="px-3 py-1.5 font-mono-tabular font-bold text-slate-900">
                {patient.activePrescription.doseMg} mg (
                {(patient.activePrescription.doseMg / 5).toFixed(1)} ml) ·{' '}
                {patient.defaultRegimen || 'DOT'}
              </td>
              <td className="bg-slate-50 px-3 py-1.5 font-medium text-slate-600">
                Preskripsi
              </td>
              <td className="px-3 py-1.5 font-mono-tabular">
                Sah hingga {formatShortDate(patient.activePrescription.expiryDate)} (
                {patient.activePrescription.prescribedBy})
              </td>
            </tr>
            <tr>
              <td className="bg-slate-50 px-3 py-1.5 font-medium text-slate-600">
                Kelayakan DBB
              </td>
              <td className="px-3 py-1.5" colSpan={3}>
                {patient.dbbAssessment
                  ? `${patient.dbbAssessment.eligible ? 'Layak DBB' : 'Tidak Layak / Ditarik Balik DBB'} (${patient.dbbAssessment.category}) · Maks ${Math.min(6, patient.dbbAssessment.maxDaysAllowed)} botol${patient.dbbAssessment.revokedReason ? ` · ${patient.dbbAssessment.revokedReason}` : ''}${patient.dbbAssessment.approvedBy ? ` · Diluluskan oleh ${patient.dbbAssessment.approvedBy}` : ''}${patient.dbbAssessment.approvedAt ? ` (${formatShortDate(patient.dbbAssessment.approvedAt)})` : ''}`
                  : 'Belum dinilai'}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* Ringkasan KPI Bulanan */}
      <div className="print-break-inside-avoid grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <div className="rounded-lg border border-[#E2E8F0] bg-slate-50 px-3 py-2.5">
          <p className="text-[11px] font-medium text-slate-500">Kedatangan DOT</p>
          <p className="mt-0.5 font-mono-tabular text-lg font-bold text-slate-900">
            {summary.dotSessions}
          </p>
        </div>
        <div className="rounded-lg border border-[#E2E8F0] bg-slate-50 px-3 py-2.5">
          <p className="text-[11px] font-medium text-slate-500">Sesi / Botol DBB</p>
          <p className="mt-0.5 font-mono-tabular text-lg font-bold text-slate-900">
            {summary.dbbSessions}{' '}
            <span className="text-xs font-normal text-slate-500">
              ({summary.dbbBottlesTotal} btl)
            </span>
          </p>
        </div>
        <div className="rounded-lg border border-[#E2E8F0] bg-slate-50 px-3 py-2.5">
          <p className="text-[11px] font-medium text-slate-500">Jumlah Sirap</p>
          <p className="mt-0.5 font-mono-tabular text-lg font-bold text-[#0F766E]">
            {summary.totalSyrupMl} ml
          </p>
        </div>
        <div className="rounded-lg border border-[#E2E8F0] bg-slate-50 px-3 py-2.5">
          <p className="text-[11px] font-medium text-slate-500">Susulan Klinikal</p>
          <p className="mt-0.5 font-mono-tabular text-lg font-bold text-slate-900">
            {summary.followUpCount}
          </p>
        </div>
        <div className="rounded-lg border border-[#E2E8F0] bg-slate-50 px-3 py-2.5">
          <p className="text-[11px] font-medium text-slate-500">Ujian Urin (Positif)</p>
          <p className="mt-0.5 font-mono-tabular text-lg font-bold text-slate-900">
            {summary.urineCount}{' '}
            <span
              className={`text-xs font-semibold ${
                summary.urinePositiveCount > 0 ? 'text-[#E11D48]' : 'text-emerald-700'
              }`}
            >
              ({summary.urinePositiveCount} +ve)
            </span>
          </p>
        </div>
        <div className="rounded-lg border border-[#E2E8F0] bg-slate-50 px-3 py-2.5">
          <p className="text-[11px] font-medium text-slate-500">Makmal / EKG</p>
          <p className="mt-0.5 font-mono-tabular text-lg font-bold text-slate-900">
            {summary.labCount} / {summary.ekgCount}
          </p>
        </div>
      </div>

      {/* Bahagian A: Kedatangan & Pendispensan */}
      <div className="space-y-2">
        <h3 className="text-[11px] font-bold uppercase tracking-wide text-[#0F766E]">
          Bahagian A — Rekod Kedatangan &amp; Pendispensan ({report.dispensingRecords.length} rekod)
        </h3>
        {report.dispensingRecords.length === 0 ? (
          <p className="rounded-lg border border-dashed border-[#E2E8F0] px-3 py-2.5 text-slate-500">
            Tiada rekod kedatangan atau pendispensan direkodkan untuk bulan {report.monthLabel}.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse border border-[#E2E8F0] text-xs">
              <thead className="bg-slate-50 text-left text-[11px] text-slate-600">
                <tr>
                  <th className="border border-[#E2E8F0] px-2.5 py-1.5 font-semibold">Tarikh &amp; Masa</th>
                  <th className="border border-[#E2E8F0] px-2.5 py-1.5 font-semibold">Regimen / Jenis</th>
                  <th className="border border-[#E2E8F0] px-2.5 py-1.5 font-semibold text-right">Dos (mg / ml)</th>
                  <th className="border border-[#E2E8F0] px-2.5 py-1.5 font-semibold">Bekalan &amp; Botol</th>
                  <th className="border border-[#E2E8F0] px-2.5 py-1.5 font-semibold">Catatan / TCA / Override</th>
                  <th className="border border-[#E2E8F0] px-2.5 py-1.5 font-semibold">Staf</th>
                </tr>
              </thead>
              <tbody>
                {report.dispensingRecords.map((rec) => (
                  <tr key={rec.id} className="hover:bg-slate-50">
                    <td className="border border-[#E2E8F0] px-2.5 py-1.5 font-mono-tabular whitespace-nowrap">
                      {formatTimestampMY(rec.dispensedAt)}
                    </td>
                    <td className="border border-[#E2E8F0] px-2.5 py-1.5">
                      <span className="font-semibold text-slate-900">
                        {rec.regimenCategory || rec.dispensingType}
                      </span>
                      <span className="ml-1 text-[11px] text-slate-500">
                        ({rec.dispensingType})
                      </span>
                    </td>
                    <td className="border border-[#E2E8F0] px-2.5 py-1.5 text-right font-mono-tabular whitespace-nowrap">
                      <strong>{rec.doseMg} mg</strong> ({rec.volumeMl} ml)
                    </td>
                    <td className="border border-[#E2E8F0] px-2.5 py-1.5 font-mono-tabular">
                      {rec.bottleCount} btl · {rec.daysSupply} hari (
                      {formatShortDate(rec.coverageStartDate)} –{' '}
                      {formatShortDate(rec.coverageEndDate)})
                    </td>
                    <td className="border border-[#E2E8F0] px-2.5 py-1.5 text-[11px] text-slate-700">
                      {[
                        rec.missedDaysAtDispense > 0
                          ? `Terlepas ${rec.missedDaysAtDispense}h`
                          : '',
                        rec.splitMorningDoseMg !== undefined
                          ? `Pagi ${rec.splitMorningDoseMg}mg / Petang ${rec.splitEveningDoseMg ?? 0}mg`
                          : '',
                        rec.tcaAgencyName
                          ? `TCA: ${rec.tcaAgencyName} (${formatShortDate(rec.tcaAppointmentDate)})`
                          : '',
                        rec.overrideUsed
                          ? `Override ${rec.overrideBy || 'MO'}: ${rec.overrideReason || ''}`
                          : '',
                        rec.notes || '',
                      ]
                        .filter(Boolean)
                        .join(' · ') || '—'}
                    </td>
                    <td className="border border-[#E2E8F0] px-2.5 py-1.5 whitespace-nowrap">
                      {rec.dispensedBy}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Bahagian B: Susulan Klinikal */}
      <div className="print-break-inside-avoid space-y-2">
        <h3 className="text-[11px] font-bold uppercase tracking-wide text-[#0F766E]">
          Bahagian B — Rekod Susulan Klinikal &amp; Penilaian ({report.clinicalAssessments.length} rekod)
        </h3>
        {report.clinicalAssessments.length === 0 ? (
          <p className="rounded-lg border border-dashed border-[#E2E8F0] px-3 py-2.5 text-slate-500">
            Tiada lawatan susulan klinikal direkodkan dalam bulan {report.monthLabel}.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse border border-[#E2E8F0] text-xs">
              <thead className="bg-slate-50 text-left text-[11px] text-slate-600">
                <tr>
                  <th className="border border-[#E2E8F0] px-2.5 py-1.5 font-semibold">Tarikh</th>
                  <th className="border border-[#E2E8F0] px-2.5 py-1.5 font-semibold">Minggu / Fasa</th>
                  <th className="border border-[#E2E8F0] px-2.5 py-1.5 font-semibold">Skor OTI &amp; WHOQOL</th>
                  <th className="border border-[#E2E8F0] px-2.5 py-1.5 font-semibold">Catatan Klinikal</th>
                  <th className="border border-[#E2E8F0] px-2.5 py-1.5 font-semibold">Susulan Seterusnya</th>
                  <th className="border border-[#E2E8F0] px-2.5 py-1.5 font-semibold">Pegawai Perubatan</th>
                </tr>
              </thead>
              <tbody>
                {report.clinicalAssessments.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td className="border border-[#E2E8F0] px-2.5 py-1.5 font-mono-tabular whitespace-nowrap">
                      {formatShortDate(c.visitDate)}
                    </td>
                    <td className="border border-[#E2E8F0] px-2.5 py-1.5 font-mono-tabular">
                      Minggu {c.treatmentWeek} · {c.currentPhase}
                      {c.suggestedPhase !== c.currentPhase
                        ? ` (Cadangan: ${c.suggestedPhase})`
                        : ''}
                    </td>
                    <td className="border border-[#E2E8F0] px-2.5 py-1.5 font-mono-tabular whitespace-nowrap">
                      OTI: {c.otiScore ?? '—'} · WHOQOL: {c.whoqolScore ?? '—'}
                    </td>
                    <td className="border border-[#E2E8F0] px-2.5 py-1.5 text-slate-700">
                      {c.clinicalNotes || '—'}
                    </td>
                    <td className="border border-[#E2E8F0] px-2.5 py-1.5 font-mono-tabular whitespace-nowrap">
                      <span>Klinik: {formatShortDate(c.nextDoctorFollowUpDate)}</span>
                      <span className="block text-[11px] text-slate-500">
                        Urin: {formatShortDate(c.nextUrineDueDate)}
                      </span>
                    </td>
                    <td className="border border-[#E2E8F0] px-2.5 py-1.5 whitespace-nowrap">
                      {c.clinicianName}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Bahagian C: Ujian Urin 5-Strip */}
      <div className="print-break-inside-avoid space-y-2">
        <h3 className="text-[11px] font-bold uppercase tracking-wide text-[#0F766E]">
          Bahagian C — Rekod Ujian Urin 5-Strip (Lampiran 11) ({report.urineTests.length} rekod)
        </h3>
        {report.urineTests.length === 0 ? (
          <p className="rounded-lg border border-dashed border-[#E2E8F0] px-3 py-2.5 text-slate-500">
            Tiada ujian urin direkodkan dalam bulan {report.monthLabel}.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse border border-[#E2E8F0] text-xs">
              <thead className="bg-slate-50 text-left text-[11px] text-slate-600">
                <tr>
                  <th className="border border-[#E2E8F0] px-2.5 py-1.5 font-semibold">Tarikh</th>
                  <th className="border border-[#E2E8F0] px-2.5 py-1.5 font-semibold">Jadual</th>
                  <th className="border border-[#E2E8F0] px-2.5 py-1.5 font-semibold">Heroin</th>
                  <th className="border border-[#E2E8F0] px-2.5 py-1.5 font-semibold">THC</th>
                  <th className="border border-[#E2E8F0] px-2.5 py-1.5 font-semibold">Benzo</th>
                  <th className="border border-[#E2E8F0] px-2.5 py-1.5 font-semibold">Meth</th>
                  <th className="border border-[#E2E8F0] px-2.5 py-1.5 font-semibold">Amp</th>
                  <th className="border border-[#E2E8F0] px-2.5 py-1.5 font-semibold">Ringkasan &amp; Catatan</th>
                  <th className="border border-[#E2E8F0] px-2.5 py-1.5 font-semibold">Staf</th>
                </tr>
              </thead>
              <tbody>
                {report.urineTests.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50">
                    <td className="border border-[#E2E8F0] px-2.5 py-1.5 font-mono-tabular whitespace-nowrap">
                      {formatShortDate(u.testDate)}
                    </td>
                    <td className="border border-[#E2E8F0] px-2.5 py-1.5 whitespace-nowrap">
                      {u.scheduleType}
                    </td>
                    {(
                      ['heroin', 'thc', 'benzo', 'meth', 'amp'] as const
                    ).map((key) => (
                      <td
                        key={key}
                        className={`border border-[#E2E8F0] px-2 py-1.5 font-medium whitespace-nowrap ${
                          u.strips[key] === 'Positif'
                            ? 'bg-rose-50 font-bold text-[#E11D48]'
                            : 'text-emerald-700'
                        }`}
                      >
                        {u.strips[key]}
                      </td>
                    ))}
                    <td className="border border-[#E2E8F0] px-2.5 py-1.5">
                      <span className="font-medium text-slate-900">{u.summary}</span>
                      {u.notes ? (
                        <span className="block text-[11px] text-slate-500">
                          {u.notes}
                        </span>
                      ) : null}
                    </td>
                    <td className="border border-[#E2E8F0] px-2.5 py-1.5 whitespace-nowrap">
                      {u.staffName}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Bahagian D: Saringan Makmal & EKG */}
      <div className="print-break-inside-avoid space-y-2">
        <h3 className="text-[11px] font-bold uppercase tracking-wide text-[#0F766E]">
          Bahagian D — Saringan Makmal (LFT, Penyakit Berjangkit, TB) &amp; EKG (QTc)
        </h3>
        {report.labScreeningsInMonth.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse border border-[#E2E8F0] text-xs">
              <thead className="bg-slate-50 text-left text-[11px] text-slate-600">
                <tr>
                  <th className="border border-[#E2E8F0] px-2.5 py-1.5 font-semibold">Tarikh Makmal</th>
                  <th className="border border-[#E2E8F0] px-2.5 py-1.5 font-semibold">Status LFT</th>
                  <th className="border border-[#E2E8F0] px-2.5 py-1.5 font-semibold">ALT / AST / ALP / Bilirubin</th>
                  <th className="border border-[#E2E8F0] px-2.5 py-1.5 font-semibold">HIV</th>
                  <th className="border border-[#E2E8F0] px-2.5 py-1.5 font-semibold">Hep B</th>
                  <th className="border border-[#E2E8F0] px-2.5 py-1.5 font-semibold">Hep C</th>
                  <th className="border border-[#E2E8F0] px-2.5 py-1.5 font-semibold">RPR</th>
                  <th className="border border-[#E2E8F0] px-2.5 py-1.5 font-semibold">TB X-Ray &amp; Gejala</th>
                  <th className="border border-[#E2E8F0] px-2.5 py-1.5 font-semibold">Direkod Oleh</th>
                </tr>
              </thead>
              <tbody>
                {report.labScreeningsInMonth.map((l) => (
                  <tr key={l.id}>
                    <td className="border border-[#E2E8F0] px-2.5 py-1.5 font-mono-tabular whitespace-nowrap">
                      {formatShortDate(l.testDate)}
                    </td>
                    <td
                      className={`border border-[#E2E8F0] px-2.5 py-1.5 font-semibold ${
                        l.lftStatus === 'Abnormal'
                          ? 'text-[#E11D48]'
                          : l.lftStatus === 'Normal' ||
                              l.lftStatus === 'Done Screening Yearly'
                            ? 'text-emerald-700'
                            : 'text-amber-700'
                      }`}
                    >
                      {l.lftStatus}
                      {l.lftManualOverride && l.lftOverrideReason ? (
                        <span className="block text-[10px] font-normal text-slate-500">
                          Override: {l.lftOverrideReason}
                        </span>
                      ) : null}
                    </td>
                    <td className="border border-[#E2E8F0] px-2.5 py-1.5 font-mono-tabular">
                      {l.lft.alt ?? '—'} / {l.lft.ast ?? '—'} / {l.lft.alp ?? '—'} /{' '}
                      {l.lft.totalBilirubin ?? '—'}
                    </td>
                    <td className="border border-[#E2E8F0] px-2.5 py-1.5">{l.hivStatus}</td>
                    <td className="border border-[#E2E8F0] px-2.5 py-1.5">{l.hepBStatus}</td>
                    <td className="border border-[#E2E8F0] px-2.5 py-1.5">{l.hepCStatus}</td>
                    <td className="border border-[#E2E8F0] px-2.5 py-1.5">{l.rprStatus || 'Pending'}</td>
                    <td
                      className={`border border-[#E2E8F0] px-2.5 py-1.5 ${
                        l.tbXrayStatus === 'Abnormal / Suspicious TB' ||
                        l.tbSymptoms.length > 0
                          ? 'font-semibold text-[#E11D48]'
                          : ''
                      }`}
                    >
                      {l.tbXrayStatus}
                      {l.tbSymptoms.length > 0
                        ? ` (${l.tbSymptoms.join(', ')})`
                        : ''}
                      {l.infectiousMonitoringNote ? (
                        <span className="block text-[10px] font-normal text-slate-500">
                          {l.infectiousMonitoringNote}
                        </span>
                      ) : null}
                    </td>
                    <td className="border border-[#E2E8F0] px-2.5 py-1.5 whitespace-nowrap">
                      {l.recordedBy}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : report.latestLabReference ? (
          <div className="rounded-lg border border-[#E2E8F0] bg-slate-50 px-3 py-2 text-[11px] text-slate-700">
            Tiada ujian makmal baharu dalam bulan {report.monthLabel}.{' '}
            <strong>Rujukan Terkini ({formatShortDate(report.latestLabReference.testDate)}):</strong>{' '}
            LFT: <strong>{report.latestLabReference.lftStatus}</strong> · HIV:{' '}
            {report.latestLabReference.hivStatus} · Hep B:{' '}
            {report.latestLabReference.hepBStatus} · Hep C:{' '}
            {report.latestLabReference.hepCStatus} · RPR:{' '}
            {report.latestLabReference.rprStatus || 'Pending'} · TB:{' '}
            {report.latestLabReference.tbXrayStatus}
          </div>
        ) : (
          <p className="rounded-lg border border-dashed border-[#E2E8F0] px-3 py-2 text-slate-500">
            Tiada rekod saringan makmal direkodkan setakat {report.monthLabel}.
          </p>
        )}

        {report.ekgRecordsInMonth.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse border border-[#E2E8F0] text-xs">
              <thead className="bg-slate-50 text-left text-[11px] text-slate-600">
                <tr>
                  <th className="border border-[#E2E8F0] px-2.5 py-1.5 font-semibold">Tarikh EKG</th>
                  <th className="border border-[#E2E8F0] px-2.5 py-1.5 font-semibold">QTc (ms)</th>
                  <th className="border border-[#E2E8F0] px-2.5 py-1.5 font-semibold">Interpretasi</th>
                  <th className="border border-[#E2E8F0] px-2.5 py-1.5 font-semibold">Catatan</th>
                  <th className="border border-[#E2E8F0] px-2.5 py-1.5 font-semibold">Direkod Oleh</th>
                </tr>
              </thead>
              <tbody>
                {report.ekgRecordsInMonth.map((ekg) => (
                  <tr key={ekg.id}>
                    <td className="border border-[#E2E8F0] px-2.5 py-1.5 font-mono-tabular whitespace-nowrap">
                      {formatShortDate(ekg.testDate)}
                    </td>
                    <td className="border border-[#E2E8F0] px-2.5 py-1.5 font-mono-tabular font-bold">
                      {ekg.qtcMs} ms
                    </td>
                    <td className="border border-[#E2E8F0] px-2.5 py-1.5 font-semibold">
                      {ekg.interpretation}
                    </td>
                    <td className="border border-[#E2E8F0] px-2.5 py-1.5">
                      {ekg.notes || '—'}
                    </td>
                    <td className="border border-[#E2E8F0] px-2.5 py-1.5 whitespace-nowrap">
                      {ekg.recordedBy}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : report.latestEkgReference ? (
          <div className="rounded-lg border border-[#E2E8F0] bg-slate-50 px-3 py-2 text-[11px] text-slate-700">
            Tiada rekod EKG baharu dalam bulan {report.monthLabel}.{' '}
            <strong>Rujukan EKG Terkini ({formatShortDate(report.latestEkgReference.testDate)}):</strong>{' '}
            QTc{' '}
            <span className="font-mono-tabular font-semibold">
              {report.latestEkgReference.qtcMs} ms
            </span>{' '}
            ({report.latestEkgReference.interpretation})
          </div>
        ) : null}
      </div>

      {/* Bahagian E: Rekod Insiden & Pengeluaran Dokumen Rasmi */}
      <div className="print-break-inside-avoid space-y-2">
        <h3 className="text-[11px] font-bold uppercase tracking-wide text-[#0F766E]">
          Bahagian E — Rekod Insiden (Lampiran 26) &amp; Dokumen Rasmi Dikeluarkan
        </h3>
        {report.incidentReports.length === 0 &&
        report.officialDocumentLogs.length === 0 ? (
          <p className="rounded-lg border border-dashed border-[#E2E8F0] px-3 py-2 text-slate-500">
            Tiada laporan insiden atau dokumen rasmi dikeluarkan dalam bulan {report.monthLabel}.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse border border-[#E2E8F0] text-xs">
              <thead className="bg-slate-50 text-left text-[11px] text-slate-600">
                <tr>
                  <th className="border border-[#E2E8F0] px-2.5 py-1.5 font-semibold">Tarikh</th>
                  <th className="border border-[#E2E8F0] px-2.5 py-1.5 font-semibold">Jenis Rekod</th>
                  <th className="border border-[#E2E8F0] px-2.5 py-1.5 font-semibold">Butiran</th>
                  <th className="border border-[#E2E8F0] px-2.5 py-1.5 font-semibold">Status / Staf</th>
                </tr>
              </thead>
              <tbody>
                {report.incidentReports.map((inc) => (
                  <tr key={inc.id}>
                    <td className="border border-[#E2E8F0] px-2.5 py-1.5 font-mono-tabular whitespace-nowrap">
                      {formatShortDate(inc.incidentDate)} {inc.incidentTime}
                    </td>
                    <td className="border border-[#E2E8F0] px-2.5 py-1.5 font-semibold text-[#E11D48]">
                      Insiden: {inc.category}
                    </td>
                    <td className="border border-[#E2E8F0] px-2.5 py-1.5">
                      {inc.description} (Tindakan: {inc.immediateAction})
                    </td>
                    <td className="border border-[#E2E8F0] px-2.5 py-1.5 whitespace-nowrap">
                      {inc.status} · {inc.reportedBy}
                    </td>
                  </tr>
                ))}
                {report.officialDocumentLogs.map((doc) => (
                  <tr key={doc.id}>
                    <td className="border border-[#E2E8F0] px-2.5 py-1.5 font-mono-tabular whitespace-nowrap">
                      {formatTimestampMY(doc.issuedAt)}
                    </td>
                    <td className="border border-[#E2E8F0] px-2.5 py-1.5 font-semibold text-slate-900">
                      {doc.docType}
                    </td>
                    <td className="border border-[#E2E8F0] px-2.5 py-1.5">
                      {doc.details}
                    </td>
                    <td className="border border-[#E2E8F0] px-2.5 py-1.5 whitespace-nowrap">
                      {doc.issuedBy}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Tandatangan Cetak */}
      <div className="print-only grid grid-cols-2 gap-10 pt-8 text-xs">
        <div className="border-t border-slate-500 pt-2">
          <p className="font-semibold">Disediakan Oleh:</p>
          <p className="mt-1 text-slate-600">
            Nama &amp; Jawatan: {session?.fullName || 'Staf Klinikal'}
          </p>
          <p className="text-slate-600">
            Tarikh Cetakan: {formatMalayDate(getTodayIsoDate())}
          </p>
        </div>
        <div className="border-t border-slate-500 pt-2">
          <p className="font-semibold">Disahkan Oleh (Pegawai Perubatan / FMS):</p>
          <p className="mt-1 text-slate-600">Cop Rasmi &amp; Tarikh:</p>
        </div>
      </div>
    </div>
  );
};
