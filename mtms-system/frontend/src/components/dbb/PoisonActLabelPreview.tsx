import React from 'react';
import { Printer } from 'lucide-react';
import { POISON_ACT_WARNING_TEXT } from '../../constants/kkmForms';
import { useFacilitySettings } from '../../hooks/useFacilitySettings';
import type { DispensingRecord, Patient } from '../../types';
import { formatShortDate, getTodayIsoDate } from '../../utils/dateFormatters';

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
}) => {
  const { facility } = useFacilitySettings();

  const doseMg = record?.doseMg ?? previewDoseMg;
  const syrupPerBottle = record
    ? Number((record.volumeMl / Math.max(1, record.bottleCount)).toFixed(2))
    : previewSyrupMl;
  const dilutionMl = record?.dilutionMl ?? previewDilutionMl;
  const isExempt = record?.isDilutionExempt ?? previewIsExempt;
  const mode = record?.mode ?? previewMode;
  const days = record?.daysSupply ?? previewDays;
  const bottles = record?.bottleCount ?? previewBottleCount;
  const dispensedDate = record?.dispensedDate ?? getTodayIsoDate();

  const instructionText =
    mode === 'Mod Ramadan'
      ? 'Arahan: Minum 1 botol ketika SAHUR mengikut tarikh pada botol.'
      : mode === 'Split-Dose'
        ? 'Arahan: Dos terbahagi (2 botol/hari — Pagi & Petang). Minum ikut label waktu.'
        : 'Arahan: Minum kandungan 1 botol sekali sehari pada waktu pagi.';

  return (
    <div className="space-y-3">
      <div className="no-print flex items-center justify-between">
        <h3 className="font-display text-sm font-semibold text-slate-900">
          Pratonton Label Botol (Akta Racun 1952)
        </h3>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <Printer className="h-3.5 w-3.5 text-[#0F766E]" />
          <span>Cetak Label</span>
        </button>
      </div>

      <div className="print-area rounded-xl border-2 border-slate-900 bg-white p-4 text-slate-900 shadow-sm">
        <div className="border-b border-slate-300 pb-2 text-center">
          <p className="text-xs font-bold uppercase tracking-wide">
            {facility.facilityName} ({facility.facilityCode})
          </p>
          <p className="text-[11px] text-slate-600">
            {facility.address} · Tel: {facility.phone}
          </p>
        </div>

        <div className="mt-2.5 space-y-1.5 text-xs">
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-bold text-sm">{patient.fullName}</span>
            <span className="font-mono-tabular font-bold text-slate-800">
              {patient.methadoneId}
            </span>
          </div>

          <div className="rounded border border-slate-200 bg-slate-50 px-2.5 py-2">
            <p className="font-bold text-slate-900">
              Sirap Methadone HCl 5mg/ml
            </p>
            <p className="mt-0.5 font-mono-tabular text-slate-800">
              {mode === 'Split-Dose'
                ? `${doseMg / 2} mg/botol (${syrupPerBottle} ml)`
                : `${doseMg} mg (${syrupPerBottle} ml)`}{' '}
              {isExempt
                ? '— Pengecualian pencairan (>6 hari)'
                : `dicairkan kepada ${dilutionMl} ml`}
            </p>
          </div>

          <p className="font-medium text-slate-800">{instructionText}</p>
          <p className="font-mono-tabular text-[11px] text-slate-600">
            Tarikh Dispens: {formatShortDate(dispensedDate)} · Bekalan:{' '}
            {days} hari ({bottles} botol) · Mod: {mode}
          </p>
        </div>

        <div className="mt-3 rounded border border-rose-700 bg-[#FFF1F2] px-2.5 py-1.5 text-center text-xs font-bold tracking-wide text-rose-800">
          {POISON_ACT_WARNING_TEXT}
        </div>
      </div>
    </div>
  );
};
