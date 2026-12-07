import React, { useState } from 'react';
import { Edit3, Trash2, X } from 'lucide-react';
import { useAppContext } from '../../context/AppContext';
import { useFacilitySettings } from '../../hooks/useFacilitySettings';
import {
  resolvePatientFileNo,
  resolvePrescriptionSerialNo,
} from '../../services/patientService';
import type { Patient } from '../../types';
import {
  calculateAgeYears,
  formatShortDate,
  isPrescriptionExpired,
} from '../../utils/dateFormatters';
import { computePhaseScheduleSync } from '../../utils/phaseScheduleSync';
import { resolvePatientDbbCycleBottles } from '../../utils/treatmentCalendar';
import { StatusBadge } from '../common/StatusBadge';

interface PatientDetailDrawerProps {
  patient: Patient | null;
  onClose: () => void;
  onEditPatient?: (patient: Patient) => void;
  onDeletePatient?: (patient: Patient) => void;
}

export const PatientDetailDrawer: React.FC<PatientDetailDrawerProps> = ({
  patient,
  onClose,
  onEditPatient,
  onDeletePatient,
}) => {
  const { db } = useAppContext();
  const { sopConfig } = useFacilitySettings();
  const [tab, setTab] = useState<'ringkasan' | 'sejarah' | 'saringan'>('ringkasan');

  if (!patient) return null;

  const age = calculateAgeYears(patient.dob);
  const expired = isPrescriptionExpired(patient.activePrescription.expiryDate);
  const requiresEkg =
    patient.activePrescription.doseMg > sopConfig.ekgThresholdMg;

  const history = db.dispensingRecords
    .filter((d) => d.patientId === patient.id)
    .sort((a, b) => b.dispensedAt.localeCompare(a.dispensedAt));

  const latestUrine = db.urineTests
    .filter((u) => u.patientId === patient.id)
    .sort((a, b) => b.testDate.localeCompare(a.testDate))[0];

  const latestLab = db.labScreenings
    .filter((l) => l.patientId === patient.id)
    .sort((a, b) => b.testDate.localeCompare(a.testDate))[0];

  const latestEkg = db.ekgRecords
    .filter((e) => e.patientId === patient.id)
    .sort((a, b) => b.testDate.localeCompare(a.testDate))[0];

  const syncInfo = computePhaseScheduleSync(
    patient,
    db.clinicalAssessments,
    db.urineTests,
  );

  return (
    <div className="no-print fixed inset-0 z-50 flex justify-end bg-slate-900/40">
      <div className="flex h-full w-full max-w-2xl flex-col bg-white shadow-xl">
        <div className="flex items-start justify-between gap-4 border-b border-[#E2E8F0] px-6 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono-tabular text-xs font-semibold text-[#0F766E]">
                {patient.methadoneId}
              </span>
              <span className="text-slate-300">·</span>
              <span className="text-xs text-slate-600 font-mono-tabular">
                Fail: {resolvePatientFileNo(patient)}
              </span>
              <span className="text-slate-300">·</span>
              <span className="text-xs text-slate-600 font-mono-tabular">
                Rx: {resolvePrescriptionSerialNo(patient)}
              </span>
              <span className="text-slate-300">·</span>
              <span className="text-xs text-slate-500 font-mono-tabular">
                {patient.icNumber}
              </span>
            </div>
            <h2 className="mt-1 truncate font-display text-lg font-semibold text-slate-900">
              {patient.fullName}
            </h2>
            <div className="mt-2 flex flex-wrap gap-2">
              <StatusBadge
                tone={patient.status === 'Aktif' ? 'success' : 'neutral'}
                label={patient.status}
              />
              {requiresEkg && (
                <StatusBadge tone="info" label="Wajib EKG Tahunan" />
              )}
              {expired && (
                <StatusBadge tone="danger" label="Preskripsi Tamat" />
              )}
              {patient.dbbAssessment?.eligible && !expired && (
                <StatusBadge
                  tone="success"
                  label={`Layak DBB (${Math.min(6, patient.dbbAssessment.maxDaysAllowed)} Botol)`}
                />
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onEditPatient && (
              <button
                type="button"
                onClick={() => onEditPatient(patient)}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Edit3 className="h-3.5 w-3.5" />
                <span>Sunting</span>
              </button>
            )}
            {onDeletePatient && (
              <button
                type="button"
                onClick={() => onDeletePatient(patient)}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Padam</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup panel"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="flex border-b border-[#E2E8F0] bg-slate-50 px-6">
          {[
            { id: 'ringkasan', label: 'Ringkasan & Preskripsi' },
            { id: 'sejarah', label: `Sejarah DOT/DBB (${history.length})` },
            { id: 'saringan', label: 'Saringan & Makmal' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() =>
                setTab(item.id as 'ringkasan' | 'sejarah' | 'saringan')
              }
              className={`whitespace-nowrap border-b-2 px-4 py-3 text-xs font-medium transition-colors ${
                tab === item.id
                  ? 'border-[#0F766E] text-[#0F766E]'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {tab === 'ringkasan' && (
            <>
              <div className="grid grid-cols-2 gap-4 rounded-xl border border-[#E2E8F0] p-4 sm:grid-cols-3">
                <div>
                  <p className="text-xs text-slate-500">Dos Aktif</p>
                  <p className="mt-1 font-mono-tabular text-lg font-semibold text-slate-900">
                    {patient.activePrescription.doseMg} mg
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Fasa Rawatan</p>
                  <p className="mt-1 text-sm font-semibold text-slate-900">
                    {patient.phase} (Minggu {syncInfo.treatmentWeek})
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Tamat Preskripsi</p>
                  <p
                    className={`mt-1 font-mono-tabular text-sm font-semibold ${
                      expired ? 'text-rose-700' : 'text-slate-900'
                    }`}
                  >
                    {formatShortDate(patient.activePrescription.expiryDate)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Umur / Jantina</p>
                  <p className="mt-1 text-sm text-slate-800 tabular-nums">
                    {age} tahun · {patient.gender || 'Lelaki'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Tarikh Mula</p>
                  <p className="mt-1 font-mono-tabular text-sm text-slate-800">
                    {formatShortDate(patient.startDate)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Telefon</p>
                  <p className="mt-1 font-mono-tabular text-sm text-slate-800">
                    {patient.phone || '—'}
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-[#E2E8F0] p-4 space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Butiran Pendaftaran & Alamat
                </h3>
                <p className="text-sm text-slate-700">
                  <span className="font-medium text-slate-900">Alamat:</span>{' '}
                  {patient.address || '—'}
                </p>
                <p className="text-sm text-slate-700">
                  <span className="font-medium text-slate-900">
                    Waris / Kecemasan:
                  </span>{' '}
                  {patient.emergencyContactName || '—'}
                  {patient.emergencyContactPhone ? (
                    <span className="font-mono-tabular text-slate-600">
                      {' '}({patient.emergencyContactPhone})
                    </span>
                  ) : null}
                </p>
                <p className="text-sm text-slate-700">
                  <span className="font-medium text-slate-900">
                    Regimen Ditetapkan:
                  </span>{' '}
                  {patient.defaultRegimen || 'DOT'}
                  {patient.defaultRegimen === 'Split Dose' && patient.splitMorningMg
                    ? ` (${patient.splitMorningMg} mg pagi + ${Math.max(0, patient.activePrescription.doseMg - patient.splitMorningMg)} mg petang)`
                    : patient.defaultRegimen === 'DOT & DBB (1-6 Botol)'
                      ? ` (${resolvePatientDbbCycleBottles(patient)} btl DBB · Kedatangan hanya pada hari DOT setiap ${resolvePatientDbbCycleBottles(patient) + 1} hari)`
                      : patient.defaultRegimen === 'DOT' || !patient.defaultRegimen
                        ? ' (Hadir setiap hari di kaunter)'
                        : ''}
                </p>
                <p className="text-sm text-slate-700">
                  <span className="font-medium text-slate-900">
                    No. Fail Klinik:
                  </span>{' '}
                  <span className="font-mono-tabular">
                    {resolvePatientFileNo(patient)}
                  </span>{' '}
                  ·{' '}
                  <span className="font-medium text-slate-900">
                    No. Siri Preskripsi:
                  </span>{' '}
                  <span className="font-mono-tabular font-semibold text-[#0F766E]">
                    {resolvePrescriptionSerialNo(patient)}
                  </span>
                </p>
                <p className="text-sm text-slate-700">
                  <span className="font-medium text-slate-900">
                    Pegawai Mempreskrib / Pengesah:
                  </span>{' '}
                  {patient.activePrescription.prescribedBy} (Tarikh:{' '}
                  <span className="font-mono-tabular">
                    {formatShortDate(patient.activePrescription.prescribedDate)}
                  </span>
                  )
                </p>
                {patient.activePrescription.notes && (
                  <p className="text-sm text-slate-700">
                    <span className="font-medium text-slate-900">
                      Catatan Preskripsi:
                    </span>{' '}
                    {patient.activePrescription.notes}
                  </p>
                )}
                <p className="text-xs text-slate-500">
                  DSM-5 Disahkan: {patient.dsm5Confirmed ? 'Ya' : 'Tidak'} · Kontrak Lampiran 2:{' '}
                  {patient.consentSigned ? 'Ditandatangani' : 'Belum'}
                </p>
              </div>
            </>
          )}

          {tab === 'sejarah' && (
            <div className="space-y-3">
              {history.length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-500">
                  Tiada rekod pendispensan DOT atau DBB lagi.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-[#E2E8F0]">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#E2E8F0] bg-slate-50 text-slate-600">
                      <tr>
                        <th className="px-3 py-2.5 font-medium">Tarikh</th>
                        <th className="px-3 py-2.5 font-medium">Jenis</th>
                        <th className="px-3 py-2.5 font-medium text-right">Dos</th>
                        <th className="px-3 py-2.5 font-medium text-right">Sirap</th>
                        <th className="px-3 py-2.5 font-medium">Oleh</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {history.map((rec) => (
                        <tr
                          key={rec.id}
                          className={
                            rec.voided
                              ? 'bg-rose-50/40 text-slate-400'
                              : 'hover:bg-slate-50'
                          }
                        >
                          <td className="px-3 py-2.5 font-mono-tabular">
                            {formatShortDate(rec.dispensedDate)}
                          </td>
                          <td className="px-3 py-2.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <StatusBadge
                                tone={
                                  rec.voided
                                    ? 'danger'
                                    : rec.regimenCategory ===
                                        'Request Due to TCA other agency'
                                      ? 'warning'
                                      : rec.dispensingType === 'DBB'
                                        ? 'info'
                                        : 'success'
                                }
                                label={
                                  rec.voided
                                    ? `DIBATALKAN (${rec.dispensingType})`
                                    : rec.regimenCategory === 'Split Dose'
                                      ? 'Split Dose'
                                      : rec.regimenCategory ===
                                          'Request Due to TCA other agency'
                                        ? `TCA (${rec.bottleCount} btl)`
                                        : rec.dispensingType === 'DBB'
                                          ? `DBB (${rec.bottleCount} btl)`
                                          : 'DOT'
                                }
                              />
                              {rec.overrideUsed && (
                                <span className="text-[11px] font-medium text-amber-700">
                                  (Override)
                                </span>
                              )}
                            </div>
                            {rec.voided && rec.voidReason && (
                              <p className="mt-1 text-[11px] text-rose-700">
                                Void ({rec.voidApprovedByPharmacist || rec.voidedBy}):{' '}
                                {rec.voidReason}
                              </p>
                            )}
                            {rec.tcaAgencyName && (
                              <p className="mt-1 text-[11px] text-slate-500">
                                {rec.tcaAgencyName} · Ruj: {rec.tcaReferenceNo}
                              </p>
                            )}
                            {rec.splitMorningDoseMg !== undefined && (
                              <p className="mt-1 font-mono-tabular text-[11px] text-slate-500">
                                Pagi {rec.splitMorningDoseMg} mg + Petang{' '}
                                {rec.splitEveningDoseMg} mg
                              </p>
                            )}
                          </td>
                          <td
                            className={`px-3 py-2.5 text-right font-mono-tabular font-medium ${
                              rec.voided ? 'line-through text-slate-400' : 'text-slate-900'
                            }`}
                          >
                            {rec.doseMg} mg
                          </td>
                          <td
                            className={`px-3 py-2.5 text-right font-mono-tabular ${
                              rec.voided ? 'line-through text-slate-400' : 'text-slate-600'
                            }`}
                          >
                            {rec.volumeMl} ml
                          </td>
                          <td className="px-3 py-2.5 text-slate-600">
                            {rec.dispensedBy}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {tab === 'saringan' && (
            <div className="space-y-4">
              <div className="rounded-xl border border-[#E2E8F0] p-4 space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Penyegerakan Jadual Fasa Rawatan
                </h3>
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <span className="text-slate-500">Tempoh Rawatan:</span>
                    <p className="font-semibold text-slate-900 tabular-nums">
                      Minggu {syncInfo.treatmentWeek} ({syncInfo.elapsedDays} hari)
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-500">Cadangan Fasa SOP:</span>
                    <p className="font-semibold text-slate-900">
                      {syncInfo.suggestedPhase}
                      {syncInfo.phaseMismatch
                        ? ` (Semasa: ${syncInfo.currentPhase})`
                        : ''}
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-500">Kekerapan Susulan Doktor:</span>
                    <p className="font-medium text-slate-800">
                      {syncInfo.doctorCadenceLabel}
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-500">Kekerapan Urin 5-Strip:</span>
                    <p className="font-medium text-slate-800">
                      {syncInfo.urineCadenceLabel}
                    </p>
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-[#E2E8F0] p-4 space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Ujian Urin 5-Strip Terkini (Lampiran 11)
                </h3>
                {latestUrine ? (
                  <div className="text-xs text-slate-700 space-y-1">
                    <p>
                      <span className="font-medium">Tarikh:</span>{' '}
                      <span className="font-mono-tabular">
                        {formatShortDate(latestUrine.testDate)}
                      </span>{' '}
                      · {latestUrine.scheduleType}
                    </p>
                    <p className="font-semibold text-slate-900">
                      Keputusan: {latestUrine.summary}
                    </p>
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">
                    Belum ada rekod ujian urin 5-strip.
                  </p>
                )}
              </div>

              <div className="rounded-xl border border-[#E2E8F0] p-4 space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Makmal (LFT, HIV, Hep B/C, TB) &amp; EKG (QTc)
                </h3>
                {latestLab ? (
                  <div className="space-y-1.5 text-xs text-slate-700">
                    <div className="flex items-center gap-2">
                      <span>Status LFT ({formatShortDate(latestLab.testDate)}):</span>
                      <StatusBadge
                        tone={
                          latestLab.lftStatus === 'Abnormal'
                            ? 'danger'
                            : latestLab.lftStatus === 'Pending'
                              ? 'warning'
                              : 'success'
                        }
                        label={latestLab.lftStatus}
                      />
                    </div>
                    <p>
                      HIV: <strong>{latestLab.hivStatus}</strong> · Hep B:{' '}
                      <strong>{latestLab.hepBStatus}</strong> · Hep C:{' '}
                      <strong>{latestLab.hepCStatus}</strong> · TB X-Ray:{' '}
                      <strong>{latestLab.tbXrayStatus}</strong>
                    </p>
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">
                    Belum ada rekod saringan makmal.
                  </p>
                )}

                {latestEkg ? (
                  <div className="mt-2 pt-2 border-t border-slate-100 text-xs text-slate-700">
                    EKG Terkini ({formatShortDate(latestEkg.testDate)}): QTc{' '}
                    <span className="font-mono-tabular font-semibold">
                      {latestEkg.qtcMs} ms
                    </span>{' '}
                    ({latestEkg.interpretation})
                  </div>
                ) : requiresEkg ? (
                  <p className="mt-2 text-xs font-medium text-rose-700">
                    Amaran: Dos &gt; {sopConfig.ekgThresholdMg} mg tetapi tiada rekod EKG tahunan.
                  </p>
                ) : null}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
