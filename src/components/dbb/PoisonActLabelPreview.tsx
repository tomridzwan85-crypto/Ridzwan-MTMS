import React, { useMemo } from 'react';
import { Printer } from 'lucide-react';
import { POISON_ACT_WARNING_TEXT } from '../../constants/kkmForms';
import { useAppContext } from '../../context/AppContext';
import { useFacilitySettings } from '../../hooks/useFacilitySettings';
import { getActiveFefoBatch } from '../../services/ledgerService';
import { resolvePrescriptionSerialNo } from '../../services/patientService';
import type { DispensingRecord, Patient } from '../../types';
import {
  addDaysToIsoDate,
  formatShortDate,
  getTodayIsoDate,
} from '../../utils/dateFormatters';

interface PoisonActLabelPreviewProps {
  patient: Patient;
  record?: DispensingRecord | null;
  previewDoseMg: number;
  previewSyrupMl: number;
  previewDilutionMl: number;
  previewIsExempt: boolean;
  previewMode: string;
  previewDays: number;
  previewBottleCount: number;
  previewStartDate?: string;
}

interface SerializedBottleLabel {
  bottleIndex: number;
  totalBottles: number;
  serialCode: string;
  targetDate: string;
  doseLabel: string;
  syrupMl: number;
  windowLabel: string;
  instructionText: string;
}

export const PoisonActLabelPreview: React.FC<PoisonActLabelPreviewProps> = ({
  patient,
  record,
  previewDoseMg,
  previewSyrupMl,
  previewDilutionMl,
  previewIsExempt,
  previewMode,
  previewDays,
  previewBottleCount,
  previewStartDate,
}) => {
  const { db } = useAppContext();
  const { facility } = useFacilitySettings();

  const today = getTodayIsoDate();
  const activeFefo = useMemo(() => getActiveFefoBatch(db, today), [db, today]);

  const doseMg = record?.doseMg ?? previewDoseMg;
  const syrupPerBottle = record
    ? Number((record.volumeMl / Math.max(1, record.bottleCount)).toFixed(2))
    : previewSyrupMl;
  const dilutionMl = record?.dilutionMl ?? previewDilutionMl;
  const isExempt = record?.isDilutionExempt ?? previewIsExempt;
  const mode = record?.mode ?? (record?.regimenCategory === 'Split Dose' ? 'Split-Dose' : previewMode);
  const days = Math.max(1, record?.daysSupply ?? previewDays);
  const bottles = Math.max(1, record?.bottleCount ?? previewBottleCount);
  const dispensedDate = record?.dispensedDate ?? today;
  const coverageStart =
    record?.coverageStartDate ?? previewStartDate ?? addDaysToIsoDate(today, 1);
  const rxSerial =
    record?.prescriptionSerialNo || resolvePrescriptionSerialNo(patient);
  const batchNo = record?.batchNo || activeFefo?.batchNo || '—';

  const bottleLabels = useMemo<SerializedBottleLabel[]>(() => {
    const list: SerializedBottleLabel[] = [];
    const basePrefix = record
      ? record.id.slice(-5).toUpperCase()
      : dispensedDate.replace(/-/g, '').slice(2);

    if (mode === 'Split-Dose' || record?.regimenCategory === 'Split Dose') {
      const morningMg = record?.splitMorningDoseMg ?? Number((doseMg / 2).toFixed(1));
      const eveningMg = record?.splitEveningDoseMg ?? Number((doseMg - morningMg).toFixed(1));
      const strength = db.sopConfig.methadoneStrengthMgPerMl || 5;

      for (let idx = 0; idx < bottles; idx += 1) {
        const dayOffset = Math.floor(idx / 2);
        const isMorning = idx % 2 === 0;
        const targetDate = addDaysToIsoDate(coverageStart, dayOffset);
        const splitMg = isMorning ? morningMg : eveningMg;
        const splitSyrup = Number((splitMg / strength).toFixed(2));
        list.push({
          bottleIndex: idx + 1,
          totalBottles: bottles,
          serialCode: `${patient.methadoneId}-${basePrefix}-B${String(idx + 1).padStart(2, '0')}`,
          targetDate,
          doseLabel: `${splitMg} mg (${splitSyrup} ml)`,
          syrupMl: splitSyrup,
          windowLabel: isMorning ? 'DOS PAGI' : 'DOS PETANG / MALAM',
          instructionText: isMorning
            ? 'Arahan: Minum 1 botol pada waktu PAGI (atau DOT kaunter mengikut jadual).'
            : 'Arahan: Minum 1 botol pada waktu PETANG / MALAM mengikut tarikh pada label.',
        });
      }
      return list;
    }

    const isRamadan = mode === 'Mod Ramadan' || Boolean(record?.isSahurDbb);
    for (let idx = 0; idx < bottles; idx += 1) {
      const targetDate = addDaysToIsoDate(coverageStart, idx);
      list.push({
        bottleIndex: idx + 1,
        totalBottles: bottles,
        serialCode: `${patient.methadoneId}-${basePrefix}-B${String(idx + 1).padStart(2, '0')}`,
        targetDate,
        doseLabel: `${doseMg} mg (${syrupPerBottle} ml)`,
        syrupMl: syrupPerBottle,
        windowLabel: isRamadan ? 'SAHUR (MOD RAMADAN)' : 'DOS HARIAN (PAGI)',
        instructionText: isRamadan
          ? `Arahan: Minum kandungan 1 botol ketika SAHUR pada ${formatShortDate(targetDate)}.`
          : `Arahan: Minum kandungan 1 botol sekali sehari pada waktu pagi (${formatShortDate(targetDate)}).`,
      });
    }
    return list;
  }, [
    record,
    dispensedDate,
    mode,
    bottles,
    coverageStart,
    doseMg,
    syrupPerBottle,
    patient.methadoneId,
    db.sopConfig.methadoneStrengthMgPerMl,
  ]);

  return (
    <div className="space-y-3">
      <div className="no-print flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-sm font-semibold text-slate-900">
            Label Bersiri Akta Racun 1952 ({bottleLabels.length} Botol)
          </h3>
          <p className="text-[11px] text-slate-500">
            Setiap botol mempunyai no. siri unik, tarikh minum tepat &amp; amaran keselamatan kanak-kanak.
          </p>
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#0F766E] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#115E59]"
        >
          <Printer className="h-3.5 w-3.5" />
          <span>Cetak Semua Label ({bottleLabels.length} Botol)</span>
        </button>
      </div>

      <div className="print-area space-y-3">
        {bottleLabels.map((lbl) => (
          <div
            key={lbl.serialCode}
            className="break-inside-avoid rounded-xl border-2 border-slate-900 bg-white p-3.5 text-slate-900 shadow-sm"
          >
            <div className="flex items-start justify-between gap-2 border-b border-slate-300 pb-2">
              <div className="min-w-0">
                <p className="truncate text-[11px] font-bold uppercase tracking-wide">
                  {facility.facilityName} ({facility.facilityCode})
                </p>
                <p className="truncate text-[10px] text-slate-600">
                  {facility.address} · Tel: {facility.phone}
                </p>
              </div>
              <div className="shrink-0 text-right">
                <span className="inline-block rounded border border-slate-800 bg-slate-900 px-2 py-0.5 font-mono-tabular text-[10px] font-bold text-white">
                  Botol {lbl.bottleIndex} daripada {lbl.totalBottles}
                </span>
                <p className="mt-0.5 font-mono-tabular text-[10px] font-semibold text-slate-700">
                  {lbl.serialCode}
                </p>
              </div>
            </div>

            <div className="mt-2 space-y-1.5 text-xs">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="font-bold text-sm text-slate-900">
                  {patient.fullName}
                </span>
                <span className="font-mono-tabular text-[11px] font-semibold text-slate-700">
                  {patient.icNumber} · {patient.methadoneId}
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-200 bg-slate-50 px-2.5 py-2">
                <div>
                  <p className="font-bold text-slate-900">
                    Sirap Methadone HCl {db.sopConfig.methadoneStrengthMgPerMl || 5}mg/ml
                  </p>
                  <p className="mt-0.5 font-mono-tabular text-[11px] text-slate-800">
                    {lbl.doseLabel}
                    {dilutionMl > 0 && !isExempt
                      ? ` dicairkan kepada ${dilutionMl} ml`
                      : ` · 1 ml = ${db.sopConfig.methadoneStrengthMgPerMl || 5} mg`}
                  </p>
                </div>
                <div className="text-right">
                  <span className="inline-block rounded border border-teal-700 bg-teal-50 px-2 py-0.5 text-[10px] font-bold text-[#0F766E]">
                    {lbl.windowLabel}
                  </span>
                  <p className="mt-0.5 font-mono-tabular text-[11px] font-bold text-slate-900">
                    Minum: {formatShortDate(lbl.targetDate)}
                  </p>
                </div>
              </div>

              <p className="text-[11px] font-medium text-slate-800">
                {lbl.instructionText}
              </p>

              <p className="font-mono-tabular text-[10px] text-slate-600">
                Rx: {rxSerial} · Lot Kelompok: {batchNo} · Tarikh Dispens:{' '}
                {formatShortDate(dispensedDate)} · Bekalan: {days} hari
              </p>
            </div>

            <div className="mt-2.5 rounded border border-rose-700 bg-[#FFF1F2] px-2.5 py-1 text-center text-[11px] font-bold tracking-wide text-rose-800">
              {POISON_ACT_WARNING_TEXT}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
