import React, { useEffect, useState } from 'react';
import { CheckCircle2, Edit3, Info, X } from 'lucide-react';
import { useAppContext } from '../../context/AppContext';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import {
  recordFiveStripUrineTest,
  updateFiveStripUrineTest,
} from '../../services/screeningService';
import type {
  FiveStripResults,
  Patient,
  StripResult,
  UrineScheduleType,
  UrineTestRecord,
} from '../../types';
import { formatShortDate, getTodayIsoDate } from '../../utils/dateFormatters';
import { computePhaseScheduleSync } from '../../utils/phaseScheduleSync';
import { StatusBadge } from '../common/StatusBadge';

interface FiveStripUrineFormProps {
  patient: Patient;
}

const STRIP_ITEMS: { key: keyof FiveStripResults; label: string }[] = [
  { key: 'heroin', label: 'Heroin (Opiat / Morphine)' },
  { key: 'thc', label: 'THC (Kanabis)' },
  { key: 'benzo', label: 'Benzo (Benzodiazepine)' },
  { key: 'meth', label: 'Meth (Methamphetamine)' },
  { key: 'amp', label: 'Amp (Amphetamine)' },
];

export const FiveStripUrineForm: React.FC<FiveStripUrineFormProps> = ({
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

  const [editingTestId, setEditingTestId] = useState<string | null>(null);
  const [testDate, setTestDate] = useState(getTodayIsoDate());
  const [scheduleType, setScheduleType] = useState<UrineScheduleType>(
    syncInfo.urineScheduleType,
  );
  const [strips, setStrips] = useState<FiveStripResults>({
    heroin: 'Negatif',
    thc: 'Negatif',
    benzo: 'Negatif',
    meth: 'Negatif',
    amp: 'Negatif',
  });
  const [notes, setNotes] = useState('');

  useEffect(() => {
    setEditingTestId(null);
    setScheduleType(syncInfo.urineScheduleType);
    setTestDate(getTodayIsoDate());
    setStrips({
      heroin: 'Negatif',
      thc: 'Negatif',
      benzo: 'Negatif',
      meth: 'Negatif',
      amp: 'Negatif',
    });
    setNotes('');
  }, [patient.id, syncInfo.urineScheduleType]);

  const setStripValue = (key: keyof FiveStripResults, val: StripResult) => {
    setStrips((prev) => ({ ...prev, [key]: val }));
  };

  const setAllNegative = () => {
    setStrips({
      heroin: 'Negatif',
      thc: 'Negatif',
      benzo: 'Negatif',
      meth: 'Negatif',
      amp: 'Negatif',
    });
  };

  const startEditTest = (record: UrineTestRecord) => {
    setEditingTestId(record.id);
    setTestDate(record.testDate);
    setScheduleType(record.scheduleType);
    setStrips({ ...record.strips });
    setNotes(record.notes || '');
  };

  const cancelEdit = () => {
    setEditingTestId(null);
    setTestDate(getTodayIsoDate());
    setScheduleType(syncInfo.urineScheduleType);
    setAllNegative();
    setNotes('');
  };

  const positiveLabels = STRIP_ITEMS.filter(
    (s) => strips[s.key] === 'Positif',
  ).map((s) => s.key.toUpperCase());
  const summaryPreview =
    positiveLabels.length === 0
      ? '5/5 Negatif'
      : `Positif: ${positiveLabels.join(', ')}`;

  const patientTests = db.urineTests
    .filter((u) => u.patientId === patient.id)
    .sort((a, b) => b.testDate.localeCompare(a.testDate));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      let revocationNotice = false;
      if (editingTestId) {
        updateDb((prev) => {
          const res = updateFiveStripUrineTest(prev, session, {
            testId: editingTestId,
            testDate,
            scheduleType,
            strips,
            notes,
          });
          revocationNotice = res.dbbCycleReset;
          return res.db;
        });
        if (revocationNotice) {
          showToast(
            'warning',
            'Keputusan Urin Dikemaskini ke Positif — DBB Ditarik Balik',
            `${patient.fullName}: ${summaryPreview}. Pencetus tetapan semula diaktifkan — semua kelayakan DBB dibatalkan & mula semula 90 hari pertama.`,
          );
        } else {
          showToast(
            'success',
            'Rekod Ujian Urin Dikemaskini',
            `${patient.fullName}: ${summaryPreview}`,
          );
        }
        cancelEdit();
        return;
      }

      updateDb((prev) => {
        const res = recordFiveStripUrineTest(prev, session, {
          patientId: patient.id,
          testDate,
          scheduleType,
          strips,
          notes,
        });
        revocationNotice = res.dbbCycleReset;
        return res.db;
      });
      if (revocationNotice) {
        showToast(
          'warning',
          'Urin Positif — Kelayakan DBB Ditarik Balik',
          `${patient.fullName}: ${summaryPreview}. Semua kelayakan DBB ditarik balik & kitaran 90 hari pertama dimulakan semula.`,
        );
      } else {
        showToast(
          'success',
          'Saringan Urin 5-Strip Direkodkan',
          `${patient.fullName}: ${summaryPreview}`,
        );
      }
      setNotes('');
    } catch (err) {
      showToast(
        'error',
        'Gagal Merekod Urin',
        err instanceof Error ? err.message : 'Ralat sistem.',
      );
    }
  };

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-indigo-200 bg-[#EEF2FF] p-4 text-xs text-indigo-950">
        <div className="flex items-start gap-2.5">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#4F46E5]" />
          <p className="leading-relaxed">
            <strong>Peringatan SOP KKM &amp; Polisi DBB:</strong> Keputusan urin positif <strong>bukanlah alasan untuk menamatkan atau menggantung rawatan Methadone DOT</strong>, namun <strong>semua kelayakan Dos Bawa Balik (DBB) akan ditarik balik serta-merta</strong> dan pesakit perlu memulakan semula tempoh <strong>90 hari pertama tanpa gagal</strong> sebelum layak semula (1–6 botol).
          </p>
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-4">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-900">
              {editingTestId
                ? 'Kemaskini Keputusan Ujian Urin 5-Strip (Lampiran 11)'
                : 'Borang Ujian Urin Dadah 5-Strip (Lampiran 11)'}
            </h3>
            <p className="text-xs text-slate-500">
              Cadangan jadual semasa ({patient.phase} · Minggu {syncInfo.treatmentWeek}):{' '}
              <strong className="text-slate-800">{syncInfo.urineCadenceLabel}</strong>
            </p>
          </div>
          <div className="flex items-center gap-2">
            {editingTestId && (
              <button
                type="button"
                onClick={cancelEdit}
                className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <X className="h-3.5 w-3.5" />
                <span>Batal Kemaskini</span>
              </button>
            )}
            <button
              type="button"
              onClick={setAllNegative}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-emerald-200 bg-[#ECFDF5] px-3 py-1.5 text-xs font-medium text-emerald-800 hover:bg-emerald-100"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>Set Semua Negatif</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label className="block text-xs font-medium text-slate-700">
              Tarikh Ujian
            </label>
            <input
              type="date"
              required
              value={testDate}
              onChange={(e) => setTestDate(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono-tabular"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">
              Jenis Jadual Saringan
            </label>
            <select
              value={scheduleType}
              onChange={(e) =>
                setScheduleType(e.target.value as UrineScheduleType)
              }
              className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm"
            >
              <option value="Baseline">Baseline</option>
              <option value="Mingguan">Mingguan</option>
              <option value="Dwi-Mingguan">Dwi-Mingguan</option>
              <option value="Rawak Bulanan">Rawak Bulanan</option>
            </select>
          </div>
          <div className="flex flex-col justify-end">
            <div className="rounded-lg border border-[#E2E8F0] bg-slate-50 px-3 py-2 text-xs">
              <span className="text-slate-500">Ringkasan Keputusan: </span>
              <strong
                className={
                  positiveLabels.length === 0
                    ? 'text-emerald-700'
                    : 'text-rose-700'
                }
              >
                {summaryPreview}
              </strong>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {STRIP_ITEMS.map((item) => {
            const val = strips[item.key];
            return (
              <div
                key={item.key}
                className="rounded-xl border border-[#E2E8F0] p-3 space-y-2.5"
              >
                <p className="text-xs font-semibold text-slate-900">
                  {item.label}
                </p>
                <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-slate-100 p-1">
                  <button
                    type="button"
                    onClick={() => setStripValue(item.key, 'Negatif')}
                    className={`rounded-md py-1.5 text-xs font-medium transition-colors ${
                      val === 'Negatif'
                        ? 'bg-[#10B981] text-white shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Negatif
                  </button>
                  <button
                    type="button"
                    onClick={() => setStripValue(item.key, 'Positif')}
                    className={`rounded-md py-1.5 text-xs font-medium transition-colors ${
                      val === 'Positif'
                        ? 'bg-[#E11D48] text-white shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Positif
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700">
            Catatan Klinikal / Kaunseling
          </label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="cth: Sesi kaunseling sokongan diberikan jika terdapat keputusan positif."
            className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm"
          />
        </div>

        <div className="flex justify-end border-t border-[#E2E8F0] pt-4">
          <button
            type="submit"
            className="whitespace-nowrap rounded-lg bg-[#0F766E] px-5 py-2 text-xs font-medium text-white hover:bg-[#115E59]"
          >
            {editingTestId
              ? 'Kemaskini Keputusan Urin 5-Strip'
              : 'Simpan Keputusan Urin 5-Strip'}
          </button>
        </div>
      </form>

      <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
        <h4 className="text-sm font-semibold text-slate-900">
          Sejarah Saringan Urin Pesakit ({patientTests.length})
        </h4>
        {patientTests.length === 0 ? (
          <p className="mt-3 text-xs text-slate-500">
            Tiada rekod ujian urin direkodkan lagi.
          </p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E2E8F0] bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-3 py-2 font-medium">Tarikh</th>
                  <th className="px-3 py-2 font-medium">Jadual</th>
                  <th className="px-3 py-2 font-medium">Keputusan</th>
                  <th className="px-3 py-2 font-medium">Staf</th>
                  <th className="px-3 py-2 font-medium">Catatan</th>
                  <th className="px-3 py-2 font-medium text-right">Tindakan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {patientTests.map((t) => (
                  <tr
                    key={t.id}
                    className={editingTestId === t.id ? 'bg-teal-50/50' : ''}
                  >
                    <td className="px-3 py-2 font-mono-tabular">
                      {formatShortDate(t.testDate)}
                    </td>
                    <td className="px-3 py-2">{t.scheduleType}</td>
                    <td className="px-3 py-2">
                      <StatusBadge
                        tone={t.summary === '5/5 Negatif' ? 'success' : 'danger'}
                        label={t.summary}
                      />
                    </td>
                    <td className="px-3 py-2 text-slate-600">{t.staffName}</td>
                    <td className="px-3 py-2 text-slate-500">
                      {t.notes || '—'}
                    </td>
                    <td className="px-3 py-2 text-right">
                      <button
                        type="button"
                        onClick={() => startEditTest(t)}
                        className="inline-flex items-center gap-1 whitespace-nowrap rounded border border-[#E2E8F0] bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <Edit3 className="h-3 w-3 text-[#0F766E]" />
                        <span>Kemaskini</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
