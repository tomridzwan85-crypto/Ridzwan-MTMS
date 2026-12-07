import React, { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { useAppContext } from '../../context/AppContext';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { updatePatientPhase } from '../../services/patientService';
import { recordClinicalAssessment } from '../../services/screeningService';
import type { Patient } from '../../types';
import {
  addDaysToIsoDate,
  formatShortDate,
  getTodayIsoDate,
} from '../../utils/dateFormatters';
import { computePhaseScheduleSync } from '../../utils/phaseScheduleSync';
import { StatusBadge } from '../common/StatusBadge';

interface ClinicalFollowUpFormProps {
  patient: Patient;
}

export const ClinicalFollowUpForm: React.FC<ClinicalFollowUpFormProps> = ({
  patient,
}) => {
  const { db, updateDb } = useAppContext();
  const { session } = useAuth();
  const { showToast } = useToast();

  const syncInfo = computePhaseScheduleSync(
    patient,
    db.clinicalAssessments,
    db.urineTests,
  );

  const [visitDate, setVisitDate] = useState(getTodayIsoDate());
  const [otiScore, setOtiScore] = useState<string>('');
  const [whoqolScore, setWhoqolScore] = useState<string>('');
  const [clinicalNotes, setClinicalNotes] = useState('');
  const [nextDoctorDate, setNextDoctorDate] = useState(
    addDaysToIsoDate(getTodayIsoDate(), syncInfo.doctorIntervalDays),
  );
  const [nextUrineDate, setNextUrineDate] = useState(
    addDaysToIsoDate(getTodayIsoDate(), syncInfo.urineIntervalDays),
  );
  const [syncPhase, setSyncPhase] = useState(syncInfo.phaseMismatch);

  useEffect(() => {
    setNextDoctorDate(
      addDaysToIsoDate(visitDate, syncInfo.doctorIntervalDays),
    );
    setNextUrineDate(addDaysToIsoDate(visitDate, syncInfo.urineIntervalDays));
    setSyncPhase(syncInfo.phaseMismatch);
  }, [
    patient.id,
    visitDate,
    syncInfo.doctorIntervalDays,
    syncInfo.urineIntervalDays,
    syncInfo.phaseMismatch,
  ]);

  const handleOneClickPhaseSync = () => {
    updateDb((prev) =>
      updatePatientPhase(prev, session, patient.id, syncInfo.suggestedPhase),
    );
    showToast(
      'success',
      'Fasa Rawatan Disegerakkan',
      `${patient.fullName} dikemaskini kepada Fasa ${syncInfo.suggestedPhase}.`,
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!clinicalNotes.trim()) {
      showToast('error', 'Catatan Diperlukan', 'Sila isi catatan susulan klinikal.');
      return;
    }

    updateDb(
      (prev) =>
        recordClinicalAssessment(prev, session, {
          patientId: patient.id,
          visitDate,
          otiScore: otiScore !== '' ? Number(otiScore) : undefined,
          whoqolScore: whoqolScore !== '' ? Number(whoqolScore) : undefined,
          clinicalNotes,
          nextDoctorFollowUpDate: nextDoctorDate,
          nextUrineDueDate: nextUrineDate,
          syncPhaseToSuggested: syncPhase,
        }).db,
    );
    showToast(
      'success',
      'Susulan Klinikal Direkodkan',
      `Temu janji doktor seterusnya: ${formatShortDate(nextDoctorDate)}`,
    );
    setClinicalNotes('');
    setOtiScore('');
    setWhoqolScore('');
  };

  const history = db.clinicalAssessments
    .filter((c) => c.patientId === patient.id)
    .sort((a, b) => b.visitDate.localeCompare(a.visitDate));

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Penyegerakan Fasa &amp; Jadual Rawatan Automatik
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Dikira daripada tarikh mula rawatan ({formatShortDate(patient.startDate)}) ·{' '}
              <span className="font-mono-tabular font-semibold text-slate-800">
                Minggu {syncInfo.treatmentWeek} ({syncInfo.elapsedDays} hari)
              </span>
            </p>
          </div>
          {syncInfo.phaseMismatch && (
            <button
              type="button"
              onClick={handleOneClickPhaseSync}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#0F766E] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#115E59]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Segerak Fasa ke {syncInfo.suggestedPhase}</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4 text-xs">
          <div className="rounded-lg border border-[#E2E8F0] p-3">
            <span className="text-slate-500">Fasa Semasa</span>
            <p className="mt-1 font-semibold text-slate-900">
              {syncInfo.currentPhase}
            </p>
          </div>
          <div className="rounded-lg border border-[#E2E8F0] p-3">
            <span className="text-slate-500">Cadangan Fasa SOP</span>
            <div className="mt-1 flex items-center gap-2">
              <span className="font-semibold text-slate-900">
                {syncInfo.suggestedPhase}
              </span>
              {syncInfo.phaseMismatch && (
                <StatusBadge tone="warning" label="Perlu Segerak" />
              )}
            </div>
          </div>
          <div className="rounded-lg border border-[#E2E8F0] p-3">
            <span className="text-slate-500">Kekerapan Susulan Doktor</span>
            <p className="mt-1 font-medium text-slate-800">
              {syncInfo.doctorCadenceLabel}
            </p>
          </div>
          <div className="rounded-lg border border-[#E2E8F0] p-3">
            <span className="text-slate-500">Kekerapan Urin 5-Strip</span>
            <p className="mt-1 font-medium text-slate-800">
              {syncInfo.urineCadenceLabel}
            </p>
          </div>
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4"
      >
        <h3 className="font-display text-base font-semibold text-slate-900">
          Rekod Susulan Klinikal, OTI (Lampiran 5) &amp; WHOQOL-Brief (Lampiran 6)
        </h3>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label className="block text-xs font-medium text-slate-700">
              Tarikh Lawatan
            </label>
            <input
              type="date"
              required
              value={visitDate}
              onChange={(e) => setVisitDate(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono-tabular"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">
              Skor OTI (Lampiran 5 · Opsyenal)
            </label>
            <input
              type="number"
              min={0}
              max={100}
              value={otiScore}
              onChange={(e) => setOtiScore(e.target.value)}
              placeholder="0–100"
              className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono-tabular"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">
              Skor WHOQOL-Brief (Lampiran 6 · Opsyenal)
            </label>
            <input
              type="number"
              min={0}
              max={100}
              value={whoqolScore}
              onChange={(e) => setWhoqolScore(e.target.value)}
              placeholder="0–100"
              className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono-tabular"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700">
            Catatan Penilaian Klinikal Pegawai Perubatan *
          </label>
          <textarea
            rows={3}
            required
            value={clinicalNotes}
            onChange={(e) => setClinicalNotes(e.target.value)}
            placeholder="cth: Pesakit stabil pada dos semasa, tiada gejala tarik diri atau kesan sampingan ubat."
            className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-slate-700">
              Tarikh Susulan Doktor Seterusnya (Auto-Cadangan)
            </label>
            <input
              type="date"
              required
              value={nextDoctorDate}
              onChange={(e) => setNextDoctorDate(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono-tabular"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">
              Tarikh Saringan Urin Seterusnya (Auto-Cadangan)
            </label>
            <input
              type="date"
              required
              value={nextUrineDate}
              onChange={(e) => setNextUrineDate(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono-tabular"
            />
          </div>
        </div>

        {syncInfo.phaseMismatch && (
          <label className="flex items-center gap-2 text-xs font-medium text-[#0F766E]">
            <input
              type="checkbox"
              checked={syncPhase}
              onChange={(e) => setSyncPhase(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-[#0F766E]"
            />
            <span>
              Kemas kini fasa rawatan pesakit kepada {syncInfo.suggestedPhase} bersama rekod ini.
            </span>
          </label>
        )}

        <div className="flex justify-end border-t border-[#E2E8F0] pt-4">
          <button
            type="submit"
            className="whitespace-nowrap rounded-lg bg-[#0F766E] px-5 py-2 text-xs font-medium text-white hover:bg-[#115E59]"
          >
            Simpan Susulan Klinikal
          </button>
        </div>
      </form>

      {history.length > 0 && (
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
          <h4 className="mb-3 text-sm font-semibold text-slate-900">
            Sejarah Susulan Klinikal ({history.length})
          </h4>
          <div className="space-y-2.5">
            {history.map((h) => (
              <div
                key={h.id}
                className="rounded-lg border border-[#E2E8F0] p-3 text-xs space-y-1"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono-tabular font-semibold text-slate-900">
                    {formatShortDate(h.visitDate)} · Minggu {h.treatmentWeek} ({h.currentPhase})
                  </span>
                  <span className="text-slate-500">{h.clinicianName}</span>
                </div>
                <p className="text-slate-700">{h.clinicalNotes}</p>
                <p className="font-mono-tabular text-[11px] text-slate-500">
                  OTI: {h.otiScore ?? '—'} · WHOQOL: {h.whoqolScore ?? '—'} · Temu Janji Seterusnya: {formatShortDate(h.nextDoctorFollowUpDate)}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
