import React, { useEffect, useState } from 'react';
import { ArrowRight, CalendarCheck2 } from 'lucide-react';
import { EmptyState } from '../components/common/EmptyState';
import { StatusBadge } from '../components/common/StatusBadge';
import { ClinicalFollowUpForm } from '../components/screening/ClinicalFollowUpForm';
import { FiveStripUrineForm } from '../components/screening/FiveStripUrineForm';
import { InfectiousTbEkgPanel } from '../components/screening/InfectiousTbEkgPanel';
import { LftComponentForm } from '../components/screening/LftComponentForm';
import { useAppContext } from '../context/AppContext';
import { useFacilitySettings } from '../hooks/useFacilitySettings';
import {
  diffCalendarDays,
  formatShortDate,
  getTodayIsoDate,
} from '../utils/dateFormatters';
import { computePhaseScheduleSync } from '../utils/phaseScheduleSync';

type ScreeningTab = 'tugas' | 'urin' | 'makmal' | 'ekg';

export const ScreeningLabPage: React.FC = () => {
  const { db, setActivePage } = useAppContext();
  const { sopConfig } = useFacilitySettings();

  const activePatients = db.patients.filter((p) => p.status === 'Aktif');
  const [selectedPatientId, setSelectedPatientId] = useState(
    activePatients[0]?.id || '',
  );
  const [activeTab, setActiveTab] = useState<ScreeningTab>('tugas');

  useEffect(() => {
    if (
      activePatients.length > 0 &&
      !activePatients.some((p) => p.id === selectedPatientId)
    ) {
      setSelectedPatientId(activePatients[0].id);
    }
  }, [activePatients, selectedPatientId]);

  if (activePatients.length === 0) {
    return (
      <EmptyState
        title="Tiada Pesakit Aktif untuk Saringan & Makmal"
        description="Daftar pesakit atau muatkan Data Demo di Tetapan Sistem untuk menggunakan modul saringan 5-Strip, LFT, TB, EKG dan penyegerakan fasa."
        actionLabel="Pergi ke Daftar Pesakit"
        onAction={() => setActivePage('patients')}
      />
    );
  }

  const patient =
    activePatients.find((p) => p.id === selectedPatientId) || activePatients[0];
  const today = getTodayIsoDate();

  // Build dynamic task list across all active patients
  const dynamicTasks = activePatients.flatMap((p) => {
    const sync = computePhaseScheduleSync(
      p,
      db.clinicalAssessments,
      db.urineTests,
      today,
    );
    const items: {
      id: string;
      patientId: string;
      patientName: string;
      methadoneId: string;
      category: string;
      detail: string;
      targetTab: ScreeningTab;
      tone: 'warning' | 'danger' | 'info';
    }[] = [];

    if (sync.nextUrineDueDate <= today) {
      items.push({
        id: `t_urn_${p.id}`,
        patientId: p.id,
        patientName: p.fullName,
        methadoneId: p.methadoneId,
        category: `Urin 5-Strip (${sync.urineScheduleType})`,
        detail: `Perlu sejak ${formatShortDate(sync.nextUrineDueDate)}`,
        targetTab: 'urin',
        tone: 'warning',
      });
    }

    if (sync.nextDoctorDueDate <= today || sync.phaseMismatch) {
      items.push({
        id: `t_cln_${p.id}`,
        patientId: p.id,
        patientName: p.fullName,
        methadoneId: p.methadoneId,
        category: sync.phaseMismatch
          ? `Segerak Fasa (${sync.currentPhase} → ${sync.suggestedPhase})`
          : 'Susulan Klinikal Doktor',
        detail: `Minggu ${sync.treatmentWeek} · ${sync.doctorCadenceLabel}`,
        targetTab: 'ekg',
        tone: 'info',
      });
    }

    if (p.activePrescription.doseMg > sopConfig.ekgThresholdMg) {
      const latestEkg = db.ekgRecords
        .filter((e) => e.patientId === p.id)
        .sort((a, b) => b.testDate.localeCompare(a.testDate))[0];
      if (!latestEkg || diffCalendarDays(today, latestEkg.testDate) > 365) {
        items.push({
          id: `t_ekg_${p.id}`,
          patientId: p.id,
          patientName: p.fullName,
          methadoneId: p.methadoneId,
          category: `Wajib EKG Tahunan (${p.activePrescription.doseMg} mg)`,
          detail: latestEkg
            ? `EKG terakhir: ${formatShortDate(latestEkg.testDate)}`
            : 'Belum pernah direkodkan',
          targetTab: 'ekg',
          tone: 'danger',
        });
      }
    }

    const latestLab = db.labScreenings
      .filter((l) => l.patientId === p.id)
      .sort((a, b) => b.testDate.localeCompare(a.testDate))[0];
    if (
      !latestLab ||
      latestLab.lftStatus === 'Pending' ||
      latestLab.lftStatus === 'Abnormal'
    ) {
      items.push({
        id: `t_lab_${p.id}`,
        patientId: p.id,
        patientName: p.fullName,
        methadoneId: p.methadoneId,
        category: !latestLab
          ? 'Saringan Makmal Awal (LFT/HIV/Hep/TB)'
          : `LFT: ${latestLab.lftStatus}`,
        detail: latestLab
          ? `Tarikh ujian: ${formatShortDate(latestLab.testDate)}`
          : 'Tiada rekod makmal',
        targetTab: 'makmal',
        tone: latestLab?.lftStatus === 'Abnormal' ? 'danger' : 'warning',
      });
    }

    return items;
  });

  const jumpToTask = (patientId: string, tab: ScreeningTab) => {
    setSelectedPatientId(patientId);
    setActiveTab(tab);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#E2E8F0] bg-white p-4">
        <div className="flex flex-wrap items-center gap-3">
          <label className="text-xs font-semibold text-slate-700">
            Pesakit Dipilih:
          </label>
          <select
            value={patient.id}
            onChange={(e) => setSelectedPatientId(e.target.value)}
            className="min-w-[260px] rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm font-medium"
          >
            {activePatients.map((p) => (
              <option key={p.id} value={p.id}>
                {p.methadoneId} — {p.fullName} (Fasa {p.phase} ·{' '}
                {p.activePrescription.doseMg} mg)
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
          {[
            { id: 'tugas', label: `Tugasan (${dynamicTasks.length})` },
            { id: 'urin', label: 'Urin 5-Strip' },
            { id: 'makmal', label: 'Makmal & TB' },
            { id: 'ekg', label: 'EKG & Susulan MO' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as ScreeningTab)}
              className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                activeTab === tab.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {activeTab === 'tugas' && (
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Senarai Tugasan Saringan
            </h2>
            <CalendarCheck2 className="h-5 w-5 text-[#0F766E]" />
          </div>

          {dynamicTasks.length === 0 ? (
            <p className="py-10 text-center text-xs text-slate-500">
              Tiada tugasan tertunggak hari ini.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E2E8F0] bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-4 py-3 font-medium">Pesakit</th>
                    <th className="px-4 py-3 font-medium">Tugasan / Amaran</th>
                    <th className="px-4 py-3 font-medium">Butiran Jadual</th>
                    <th className="px-4 py-3 font-medium text-right">Tindakan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {dynamicTasks.map((t) => (
                    <tr key={t.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">
                          {t.patientName}
                        </p>
                        <p className="font-mono-tabular text-[11px] text-slate-500">
                          {t.methadoneId}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge tone={t.tone} label={t.category} />
                      </td>
                      <td className="px-4 py-3 font-mono-tabular text-slate-600">
                        {t.detail}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => jumpToTask(t.patientId, t.targetTab)}
                          className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg bg-[#0F766E] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#115E59]"
                        >
                          <span>Tindakan</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeTab === 'urin' && <FiveStripUrineForm patient={patient} />}
      {activeTab === 'makmal' && <LftComponentForm patient={patient} />}
      {activeTab === 'ekg' && (
        <div className="space-y-6">
          <InfectiousTbEkgPanel patient={patient} />
          <ClinicalFollowUpForm patient={patient} />
        </div>
      )}
    </div>
  );
};
