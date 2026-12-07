import React, { useState } from 'react';
import { Activity } from 'lucide-react';
import { useAppContext } from '../../context/AppContext';
import { useAuth } from '../../hooks/useAuth';
import { useFacilitySettings } from '../../hooks/useFacilitySettings';
import { useToast } from '../../hooks/useToast';
import { recordEkgResult } from '../../services/screeningService';
import type { Patient } from '../../types';
import { formatShortDate, getTodayIsoDate } from '../../utils/dateFormatters';
import { StatusBadge } from '../common/StatusBadge';

interface InfectiousTbEkgPanelProps {
  patient: Patient;
}

export const InfectiousTbEkgPanel: React.FC<InfectiousTbEkgPanelProps> = ({
  patient,
}) => {
  const { db, updateDb } = useAppContext();
  const { session } = useAuth();
  const { sopConfig } = useFacilitySettings();
  const { showToast } = useToast();

  const [testDate, setTestDate] = useState(getTodayIsoDate());
  const [qtcMs, setQtcMs] = useState(430);
  const [notes, setNotes] = useState('');

  const latestLab = db.labScreenings
    .filter((l) => l.patientId === patient.id)
    .sort((a, b) => b.testDate.localeCompare(a.testDate))[0];

  const patientEkgs = db.ekgRecords
    .filter((e) => e.patientId === patient.id)
    .sort((a, b) => b.testDate.localeCompare(a.testDate));

  const requiresAnnualEkg =
    patient.activePrescription.doseMg > sopConfig.ekgThresholdMg;

  const qtcSeverity =
    qtcMs > 500 ? 'Kritikal' : qtcMs >= 450 ? 'Amaran' : 'Normal';

  const handleSaveEkg = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      updateDb(
        (prev) =>
          recordEkgResult(prev, session, {
            patientId: patient.id,
            testDate,
            qtcMs,
            notes,
          }).db,
      );
      showToast(
        qtcSeverity === 'Kritikal'
          ? 'error'
          : qtcSeverity === 'Amaran'
            ? 'warning'
            : 'success',
        'Rekod EKG Disimpan',
        `QTc ${qtcMs} ms (${qtcSeverity})`,
      );
      setNotes('');
    } catch (err) {
      showToast(
        'error',
        'Ralat EKG',
        err instanceof Error ? err.message : 'Gagal menyimpan EKG.',
      );
    }
  };

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-3">
        <h3 className="font-display text-sm font-semibold text-slate-900">
          Status Semasa Penyakit Berjangkit &amp; TB
        </h3>
        {latestLab ? (
          <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-5">
            {[
              { name: 'RTK HIV', status: latestLab.hivStatus },
              { name: 'RTK Hepatitis B', status: latestLab.hepBStatus },
              { name: 'RTK Hepatitis C', status: latestLab.hepCStatus },
              { name: 'RPR (Sifilis)', status: latestLab.rprStatus || 'Pending' },
              { name: 'TB X-Ray', status: latestLab.tbXrayStatus },
            ].map((item) => (
              <div
                key={item.name}
                className="rounded-lg border border-[#E2E8F0] p-3"
              >
                <p className="text-slate-500">{item.name}</p>
                <div className="mt-1.5">
                  <StatusBadge
                    tone={
                      item.status.includes('Positif') ||
                      item.status.includes('Abnormal')
                        ? 'info'
                        : item.status === 'Pending'
                          ? 'warning'
                          : 'success'
                    }
                    label={
                      item.status === 'Positif'
                        ? 'Positif · Pemantauan'
                        : item.status
                    }
                  />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-slate-500">
            Tiada rekod serologi atau TB direkodkan lagi.
          </p>
        )}
      </div>

      <form
        onSubmit={handleSaveEkg}
        className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-[#0F766E]" />
            <h3 className="font-display text-base font-semibold text-slate-900">
              Pemantauan EKG &amp; Selang QTc
            </h3>
          </div>
          {requiresAnnualEkg && (
            <StatusBadge
              tone="info"
              label={`Wajib EKG Tahunan (Dos ${patient.activePrescription.doseMg} mg > ${sopConfig.ekgThresholdMg} mg)`}
            />
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label className="block text-xs font-medium text-slate-700">
              Tarikh EKG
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
              Nilai QTc (ms) *
            </label>
            <input
              type="number"
              min={250}
              max={800}
              required
              value={qtcMs}
              onChange={(e) => setQtcMs(Number(e.target.value))}
              className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono-tabular"
            />
          </div>
          <div className="flex items-end">
            <div
              className={`w-full rounded-lg border px-3 py-2 text-xs font-medium ${
                qtcSeverity === 'Kritikal'
                  ? 'border-rose-300 bg-[#FFF1F2] text-rose-900'
                  : qtcSeverity === 'Amaran'
                    ? 'border-amber-300 bg-[#FFFBEB] text-amber-900'
                    : 'border-emerald-300 bg-[#ECFDF5] text-emerald-900'
              }`}
            >
              {qtcSeverity === 'Normal' && '< 450 ms · Normal'}
              {qtcSeverity === 'Amaran' &&
                '450–500 ms · Amaran: Nilai Semula & Pantau'}
              {qtcSeverity === 'Kritikal' &&
                '> 500 ms · Kritikal: Rujuk Pakar / Semak Dos'}
            </div>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700">
            Catatan Klinikal EKG
          </label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="cth: Ritma sinus normal / perlu ulangan EKG dalam 3 bulan."
            className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm"
          />
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            className="whitespace-nowrap rounded-lg bg-[#0F766E] px-4 py-2 text-xs font-medium text-white hover:bg-[#115E59]"
          >
            Simpan Keputusan EKG
          </button>
        </div>

        {patientEkgs.length > 0 && (
          <div className="border-t border-[#E2E8F0] pt-4">
            <p className="mb-2 text-xs font-semibold text-slate-700">
              Sejarah Rekod EKG
            </p>
            <div className="space-y-2">
              {patientEkgs.map((ekg) => (
                <div
                  key={ekg.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E2E8F0] px-3 py-2 text-xs"
                >
                  <span className="font-mono-tabular text-slate-700">
                    {formatShortDate(ekg.testDate)} ·{' '}
                    <strong>{ekg.qtcMs} ms</strong>
                  </span>
                  <StatusBadge
                    tone={
                      ekg.interpretation === 'Kritikal'
                        ? 'danger'
                        : ekg.interpretation === 'Amaran'
                          ? 'warning'
                          : 'success'
                    }
                    label={ekg.interpretation}
                  />
                  <span className="text-slate-500">{ekg.notes || '—'}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </form>
    </div>
  );
};
