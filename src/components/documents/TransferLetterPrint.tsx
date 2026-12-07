import React from 'react';
import { useAppContext } from '../../context/AppContext';
import { useFacilitySettings } from '../../hooks/useFacilitySettings';
import type { Patient } from '../../types';
import {
  formatMalayDate,
  formatShortDate,
  getTodayIsoDate,
} from '../../utils/dateFormatters';
import { OfficialLetterhead } from './OfficialLetterhead';

interface TransferLetterPrintProps {
  patient: Patient;
  receivingFacility: string;
  transferReason: string;
}

export const TransferLetterPrint: React.FC<TransferLetterPrintProps> = ({
  patient,
  receivingFacility,
  transferReason,
}) => {
  const { db } = useAppContext();
  const { facility } = useFacilitySettings();

  const lastDot = db.dispensingRecords
    .filter((d) => d.patientId === patient.id)
    .sort((a, b) => b.dispensedAt.localeCompare(a.dispensedAt))[0];

  const latestUrine = db.urineTests
    .filter((u) => u.patientId === patient.id)
    .sort((a, b) => b.testDate.localeCompare(a.testDate))[0];

  const latestLab = db.labScreenings
    .filter((l) => l.patientId === patient.id)
    .sort((a, b) => b.testDate.localeCompare(a.testDate))[0];

  return (
    <div className="space-y-4 border border-slate-300 bg-white p-7 text-xs leading-relaxed text-slate-900">
      <OfficialLetterhead
        documentCode="LAMPIRAN 27"
        documentTitle="SURAT RUJUKAN PERPINDAHAN PESAKIT RAWATAN METHADONE"
        referenceNumber={patient.methadoneId}
      />

      <div className="flex justify-between">
        <div>
          <p className="font-semibold">Kepada:</p>
          <p className="font-bold">
            Pegawai Perubatan / Pegawai Farmasi Yang Menjaga
          </p>
          <p>{receivingFacility || '[Nyatakan Klinik / Hospital Penerima]'}</p>
        </div>
        <div className="text-right">
          <p>
            Tarikh:{' '}
            <span className="font-mono-tabular font-semibold">
              {formatMalayDate(getTodayIsoDate())}
            </span>
          </p>
          <p>
            No. ID:{' '}
            <span className="font-mono-tabular font-semibold">
              {patient.methadoneId}
            </span>
          </p>
        </div>
      </div>

      <p>Tuan / Puan,</p>
      <p className="font-bold underline">
        PER: RUJUKAN PERPINDAHAN PESAKIT PROGRAM TERAPI GANTIAN METHADONE
      </p>
      <p>
        Dengan segala hormatnya merujuk kepada perkara di atas, dimaklumkan bahawa pesakit berikut dipindahkan ke fasiliti pihak tuan untuk meneruskan rawatan terapi gantian Methadone:
      </p>

      <table className="w-full border-collapse border border-slate-300 text-xs">
        <tbody>
          <tr>
            <td className="w-1/3 border border-slate-300 bg-slate-50 px-3 py-2 font-medium">
              Nama Penuh Pesakit
            </td>
            <td className="border border-slate-300 px-3 py-2 font-semibold">
              {patient.fullName}
            </td>
          </tr>
          <tr>
            <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-medium">
              No. KP / Pasport
            </td>
            <td className="border border-slate-300 px-3 py-2 font-mono-tabular">
              {patient.icNumber}
            </td>
          </tr>
          <tr>
            <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-medium">
              Fasa &amp; Dos Semasa
            </td>
            <td className="border border-slate-300 px-3 py-2 font-mono-tabular">
              {patient.phase} · {patient.activePrescription.doseMg} mg/hari
            </td>
          </tr>
          <tr>
            <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-medium">
              Tarikh &amp; Dos Terakhir Diberi
            </td>
            <td className="border border-slate-300 px-3 py-2 font-mono-tabular">
              {lastDot
                ? `${formatShortDate(lastDot.dispensedDate)} (${lastDot.dispensingType} · ${lastDot.doseMg} mg)`
                : 'Tiada rekod pendispensan'}
            </td>
          </tr>
          <tr>
            <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-medium">
              Ujian Urin 5-Strip Terkini
            </td>
            <td className="border border-slate-300 px-3 py-2">
              {latestUrine
                ? `${formatShortDate(latestUrine.testDate)} — ${latestUrine.summary}`
                : 'Tiada rekod'}
            </td>
          </tr>
          <tr>
            <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-medium">
              Status HIV / Hep B / Hep C / TB
            </td>
            <td className="border border-slate-300 px-3 py-2">
              {latestLab
                ? `HIV: ${latestLab.hivStatus} | Hep B: ${latestLab.hepBStatus} | Hep C: ${latestLab.hepCStatus} | TB: ${latestLab.tbXrayStatus}`
                : 'Belum direkodkan'}
            </td>
          </tr>
          <tr>
            <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-medium">
              Sebab Perpindahan
            </td>
            <td className="border border-slate-300 px-3 py-2">
              {transferReason || 'Bertukar alamat tempat tinggal / kerja.'}
            </td>
          </tr>
        </tbody>
      </table>

      <p>
        Kerjasama pihak tuan dalam meneruskan rawatan pesakit ini amatlah dihargai. Sekian, terima kasih.
      </p>

      <div className="pt-8">
        <div className="w-64 border-t border-slate-500 pt-2">
          <p className="font-semibold">Pegawai Perubatan Yang Menjaga</p>
          <p className="text-[11px] text-slate-600">{facility.facilityName}</p>
          <p className="text-[11px] text-slate-600">Cop Rasmi &amp; Tarikh:</p>
        </div>
      </div>
    </div>
  );
};
