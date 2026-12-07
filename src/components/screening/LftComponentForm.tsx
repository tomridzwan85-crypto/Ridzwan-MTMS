import React, { useState } from 'react';
import { DEFAULT_LFT_REFERENCE_RANGES } from '../../constants/lftReferenceRanges';
import { isDoctorOrAdmin } from '../../constants/rolesAndPermissions';
import { useAppContext } from '../../context/AppContext';
import { useAuth } from '../../hooks/useAuth';
import { useFacilitySettings } from '../../hooks/useFacilitySettings';
import { useToast } from '../../hooks/useToast';
import { recordLabScreening } from '../../services/screeningService';
import type {
  LftComponents,
  LftStatus,
  Patient,
  SerologyStatus,
  TbXrayStatus,
} from '../../types';
import { getTodayIsoDate } from '../../utils/dateFormatters';
import { evaluateLftStatus } from '../../utils/lftEvaluator';
import { StatusBadge } from '../common/StatusBadge';

interface LftComponentFormProps {
  patient: Patient;
}

const TB_SYMPTOM_OPTIONS = [
  'Batuk ≥ 2 minggu',
  'Demam berpanjangan',
  'Berpeluh malam',
  'Susut berat badan ketara',
];

export const LftComponentForm: React.FC<LftComponentFormProps> = ({
  patient,
}) => {
  const { updateDb } = useAppContext();
  const { session } = useAuth();
  const { sopConfig } = useFacilitySettings();
  const { showToast } = useToast();

  const canOverride = isDoctorOrAdmin(session?.role);

  const [testDate, setTestDate] = useState(getTodayIsoDate());
  const [alt, setAlt] = useState<string>('');
  const [ast, setAst] = useState<string>('');
  const [alp, setAlp] = useState<string>('');
  const [totalBilirubin, setTotalBilirubin] = useState<string>('');
  const [albumin, setAlbumin] = useState<string>('');
  const [totalProtein, setTotalProtein] = useState<string>('');
  const [isYearlyScreening, setIsYearlyScreening] = useState(false);
  const [markLftPending, setMarkLftPending] = useState(false);

  const [useManualOverride, setUseManualOverride] = useState(false);
  const [manualStatus, setManualStatus] = useState<LftStatus>('Normal');
  const [overrideReason, setOverrideReason] = useState('');

  const [hivStatus, setHivStatus] = useState<SerologyStatus>('Negatif');
  const [hepBStatus, setHepBStatus] = useState<SerologyStatus>('Negatif');
  const [hepCStatus, setHepCStatus] = useState<SerologyStatus>('Negatif');
  const [rprStatus, setRprStatus] = useState<SerologyStatus>('Negatif');
  const [tbXrayStatus, setTbXrayStatus] = useState<TbXrayStatus>('Normal');
  const [tbSymptoms, setTbSymptoms] = useState<string[]>([]);
  const [infectiousNote, setInfectiousNote] = useState('');

  const parsedComponents: LftComponents = {
    alt: alt !== '' ? Number(alt) : undefined,
    ast: ast !== '' ? Number(ast) : undefined,
    alp: alp !== '' ? Number(alp) : undefined,
    totalBilirubin: totalBilirubin !== '' ? Number(totalBilirubin) : undefined,
    albumin: albumin !== '' ? Number(albumin) : undefined,
    totalProtein: totalProtein !== '' ? Number(totalProtein) : undefined,
  };

  const evaluation = evaluateLftStatus(
    parsedComponents,
    sopConfig.lftUpperBounds,
    {
      isYearlyScreening,
      markPending: markLftPending,
    },
  );

  const abnormalKeys = new Set(evaluation.abnormalFields.map((a) => a.field));

  const toggleSymptom = (sym: string) => {
    setTbSymptoms((prev) =>
      prev.includes(sym) ? prev.filter((s) => s !== sym) : [...prev, sym],
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      updateDb(
        (prev) =>
          recordLabScreening(prev, session, {
            patientId: patient.id,
            testDate,
            lft: parsedComponents,
            isYearlyScreening,
            markLftPending,
            manualLftStatus: useManualOverride ? manualStatus : undefined,
            overrideReason: useManualOverride ? overrideReason : undefined,
            hivStatus,
            hepBStatus,
            hepCStatus,
            rprStatus,
            tbXrayStatus,
            tbSymptoms,
            infectiousMonitoringNote: infectiousNote,
          }).db,
      );
      showToast(
        'success',
        'Keputusan Makmal Disimpan',
        `Status LFT: ${useManualOverride ? manualStatus : evaluation.autoStatus}`,
      );
      setOverrideReason('');
      setUseManualOverride(false);
    } catch (err) {
      showToast(
        'error',
        'Gagal Menyimpan Makmal',
        err instanceof Error ? err.message : 'Sila semak input.',
      );
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-4">
        <div>
          <h3 className="font-display text-base font-semibold text-slate-900">
            Ujian Fungsi Hati (LFT Auto-Status) &amp; Penyakit Berjangkit / TB
          </h3>
          <p className="text-xs text-slate-500">
            Sistem memilih status secara automatik: Pending, Abnormal, Normal, atau Done Screening Yearly.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-500">Auto-Status LFT:</span>
          <StatusBadge
            tone={
              evaluation.autoStatus === 'Abnormal'
                ? 'danger'
                : evaluation.autoStatus === 'Pending'
                  ? 'warning'
                  : 'success'
            }
            label={evaluation.autoStatus}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div>
          <label className="block text-xs font-medium text-slate-700">
            Tarikh Saringan / Sampel
          </label>
          <input
            type="date"
            required
            value={testDate}
            onChange={(e) => setTestDate(e.target.value)}
            className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono-tabular"
          />
        </div>
        <div className="flex items-end pb-2">
          <label className="flex items-center gap-2 text-xs font-medium text-slate-800">
            <input
              type="checkbox"
              checked={isYearlyScreening}
              onChange={(e) => setIsYearlyScreening(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-[#0F766E]"
            />
            <span>Saringan Tahunan Selesai (Done Screening Yearly)</span>
          </label>
        </div>
        <div className="flex items-end pb-2">
          <label className="flex items-center gap-2 text-xs font-medium text-slate-800">
            <input
              type="checkbox"
              checked={markLftPending}
              onChange={(e) => setMarkLftPending(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-[#0F766E]"
            />
            <span>Tandakan LFT Sebagai Pending</span>
          </label>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {DEFAULT_LFT_REFERENCE_RANGES.map((field) => {
          const upper = sopConfig.lftUpperBounds[field.key];
          const isAbnormal = abnormalKeys.has(field.key);
          const value =
            field.key === 'alt'
              ? alt
              : field.key === 'ast'
                ? ast
                : field.key === 'alp'
                  ? alp
                  : totalBilirubin;
          const setter =
            field.key === 'alt'
              ? setAlt
              : field.key === 'ast'
                ? setAst
                : field.key === 'alp'
                  ? setAlp
                  : setTotalBilirubin;

          return (
            <div key={field.key}>
              <label className="flex items-center justify-between text-xs font-medium text-slate-700">
                <span>
                  {field.label} ({field.unit})
                </span>
                <span className="font-mono-tabular text-[11px] text-slate-400">
                  Normal ≤ {upper}
                </span>
              </label>
              <input
                type="number"
                step="0.1"
                value={value}
                onChange={(e) => setter(e.target.value)}
                placeholder="Kosong jika pending"
                className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm font-mono-tabular ${
                  isAbnormal
                    ? 'border-rose-400 bg-[#FFF1F2] text-rose-900 font-semibold'
                    : 'border-[#E2E8F0]'
                }`}
              />
            </div>
          );
        })}

        <div>
          <label className="block text-xs font-medium text-slate-700">
            Albumin (g/L · Opsyenal)
          </label>
          <input
            type="number"
            step="0.1"
            value={albumin}
            onChange={(e) => setAlbumin(e.target.value)}
            className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono-tabular"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700">
            Total Protein (g/L · Opsyenal)
          </label>
          <input
            type="number"
            step="0.1"
            value={totalProtein}
            onChange={(e) => setTotalProtein(e.target.value)}
            className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono-tabular"
          />
        </div>
      </div>

      <div
        className={`rounded-lg border p-3 text-xs ${
          evaluation.autoStatus === 'Abnormal'
            ? 'border-rose-200 bg-[#FFF1F2] text-rose-900'
            : evaluation.autoStatus === 'Pending'
              ? 'border-amber-200 bg-[#FFFBEB] text-amber-900'
              : 'border-emerald-200 bg-[#ECFDF5] text-emerald-900'
        }`}
      >
        <strong>Penilaian Automatik:</strong> {evaluation.summary}
      </div>

      {canOverride && (
        <div className="rounded-lg border border-[#E2E8F0] bg-slate-50 p-3.5 space-y-3">
          <label className="flex items-center gap-2 text-xs font-medium text-slate-800">
            <input
              type="checkbox"
              checked={useManualOverride}
              onChange={(e) => setUseManualOverride(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-[#0F766E]"
            />
            <span>Pindaan Status LFT Secara Manual (Jika Perlu Sahaja)</span>
          </label>
          {useManualOverride && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <select
                value={manualStatus}
                onChange={(e) => setManualStatus(e.target.value as LftStatus)}
                className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs"
              >
                <option value="Normal">Normal</option>
                <option value="Abnormal">Abnormal</option>
                <option value="Pending">Pending</option>
                <option value="Done Screening Yearly">Done Screening Yearly</option>
              </select>
              <input
                type="text"
                required
                value={overrideReason}
                onChange={(e) => setOverrideReason(e.target.value)}
                placeholder="Catatan sebab perubahan status (Wajib)..."
                className="sm:col-span-2 rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs"
              />
            </div>
          )}
        </div>
      )}

      <div className="border-t border-[#E2E8F0] pt-4 space-y-4">
        <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
          Saringan Penyakit Berjangkit &amp; Tuberkulosis (TB)
        </h4>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-5">
          {[
            { label: 'RTK HIV', val: hivStatus, set: setHivStatus },
            { label: 'RTK Hepatitis B', val: hepBStatus, set: setHepBStatus },
            { label: 'RTK Hepatitis C', val: hepCStatus, set: setHepCStatus },
            { label: 'RPR (Sifilis)', val: rprStatus, set: setRprStatus },
          ].map((s) => (
            <div key={s.label}>
              <label className="block text-xs font-medium text-slate-700">
                {s.label}
              </label>
              <select
                value={s.val}
                onChange={(e) => s.set(e.target.value as SerologyStatus)}
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm"
              >
                <option value="Negatif">Negatif</option>
                <option value="Positif">Positif (Pemantauan/Rujukan)</option>
                <option value="Pending">Pending</option>
              </select>
            </div>
          ))}
          <div>
            <label className="block text-xs font-medium text-slate-700">
              X-Ray Dada (TB)
            </label>
            <select
              value={tbXrayStatus}
              onChange={(e) => setTbXrayStatus(e.target.value as TbXrayStatus)}
              className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm"
            >
              <option value="Normal">Normal</option>
              <option value="Abnormal / Suspicious TB">
                Abnormal / Suspicious TB
              </option>
              <option value="Pending">Pending</option>
            </select>
          </div>
        </div>

        <div>
          <p className="mb-2 text-xs font-medium text-slate-700">
            Saringan Simptom TB (Tandakan jika ada):
          </p>
          <div className="flex flex-wrap gap-3">
            {TB_SYMPTOM_OPTIONS.map((sym) => (
              <label
                key={sym}
                className="inline-flex items-center gap-2 rounded-lg border border-[#E2E8F0] px-3 py-1.5 text-xs text-slate-700"
              >
                <input
                  type="checkbox"
                  checked={tbSymptoms.includes(sym)}
                  onChange={() => toggleSymptom(sym)}
                  className="h-3.5 w-3.5 rounded border-slate-300 text-[#0F766E]"
                />
                <span>{sym}</span>
              </label>
            ))}
          </div>
        </div>

        {(hivStatus === 'Positif' ||
          hepBStatus === 'Positif' ||
          hepCStatus === 'Positif' ||
          rprStatus === 'Positif') && (
          <div>
            <label className="block text-xs font-medium text-indigo-800">
              Catatan Pemantauan / Rujukan Penyakit Berjangkit
            </label>
            <input
              type="text"
              value={infectiousNote}
              onChange={(e) => setInfectiousNote(e.target.value)}
              placeholder="cth: Pesakit dalam pemantauan Klinik ID / Gastroenterologi."
              className="mt-1 w-full rounded-lg border border-indigo-200 px-3 py-2 text-sm"
            />
          </div>
        )}
      </div>

      <div className="flex justify-end border-t border-[#E2E8F0] pt-4">
        <button
          type="submit"
          className="whitespace-nowrap rounded-lg bg-[#0F766E] px-5 py-2 text-xs font-medium text-white hover:bg-[#115E59]"
        >
          Simpan Rekod LFT, Serologi &amp; TB
        </button>
      </div>
    </form>
  );
};
