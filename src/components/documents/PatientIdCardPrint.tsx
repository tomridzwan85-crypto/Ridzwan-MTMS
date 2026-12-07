import React from 'react';
import { useFacilitySettings } from '../../hooks/useFacilitySettings';
import type { Patient } from '../../types';
import { formatShortDate } from '../../utils/dateFormatters';

interface PatientIdCardPrintProps {
  patient: Patient;
}

export const PatientIdCardPrint: React.FC<PatientIdCardPrintProps> = ({
  patient,
}) => {
  const { facility } = useFacilitySettings();

  return (
    <div className="mx-auto max-w-md rounded-xl border-2 border-[#0F766E] bg-white p-5 text-slate-900">
      <div className="border-b border-[#0F766E] pb-2.5 text-center">
        <p className="text-[11px] font-bold uppercase tracking-wide text-[#0F766E]">
          KEMENTERIAN KESIHATAN MALAYSIA · LAMPIRAN 7
        </p>
        <p className="mt-0.5 text-sm font-bold">
          KAD PENGENALAN DIRI PESAKIT METHADONE
        </p>
        <p className="text-xs font-medium text-slate-700">
          {facility.facilityName} ({facility.facilityCode})
        </p>
      </div>

      <div className="mt-4 space-y-2 text-xs">
        <div className="flex justify-between border-b border-slate-100 pb-1">
          <span className="text-slate-500">No. ID Methadone:</span>
          <span className="font-mono-tabular font-bold text-[#0F766E]">
            {patient.methadoneId}
          </span>
        </div>
        <div className="flex justify-between border-b border-slate-100 pb-1">
          <span className="text-slate-500">Nama Penuh:</span>
          <span className="font-semibold text-right">{patient.fullName}</span>
        </div>
        <div className="flex justify-between border-b border-slate-100 pb-1">
          <span className="text-slate-500">No. KP / Pasport:</span>
          <span className="font-mono-tabular">{patient.icNumber}</span>
        </div>
        <div className="flex justify-between border-b border-slate-100 pb-1">
          <span className="text-slate-500">Tarikh Mula Rawatan:</span>
          <span className="font-mono-tabular">
            {formatShortDate(patient.startDate)}
          </span>
        </div>
        <div className="flex justify-between border-b border-slate-100 pb-1">
          <span className="text-slate-500">Fasa Semasa:</span>
          <span>{patient.phase}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-slate-500">Telefon Klinik:</span>
          <span className="font-mono-tabular">{facility.phone}</span>
        </div>
      </div>

      <div className="mt-4 rounded bg-slate-50 p-2.5 text-[11px] leading-relaxed text-slate-600">
        Sila bawa kad ini setiap kali hadir ke kaunter DOT/DBB atau ketika kecemasan perubatan. Hubungi klinik di atas bagi pengesahan rawatan.
      </div>
    </div>
  );
};
