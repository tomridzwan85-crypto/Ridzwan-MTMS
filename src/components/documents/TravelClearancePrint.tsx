import React from 'react';
import { useFacilitySettings } from '../../hooks/useFacilitySettings';
import type { Patient } from '../../types';
import {
  formatMalayDate,
  formatShortDate,
  getTodayIsoDate,
} from '../../utils/dateFormatters';
import { OfficialLetterhead } from './OfficialLetterhead';

interface TravelClearancePrintProps {
  patient: Patient;
  destination: string;
  purpose: string;
  startDate: string;
  endDate: string;
  approvedDays: number;
}

export const TravelClearancePrint: React.FC<TravelClearancePrintProps> = ({
  patient,
  destination,
  purpose,
  startDate,
  endDate,
  approvedDays,
}) => {
  const { facility } = useFacilitySettings();
  const doseMg = patient.activePrescription.doseMg;
  const totalMg = doseMg * approvedDays;
  const totalMl = Number(((doseMg / 5) * approvedDays).toFixed(2));

  return (
    <div className="space-y-4 border border-slate-300 bg-white p-7 text-xs leading-relaxed text-slate-900">
      <OfficialLetterhead
        documentCode="LAMPIRAN 15, 16 & 18"
        documentTitle="SURAT PENGESAHAN MEMBAWA UBAT SIRAP METHADONE HCl (PERJALANAN / UMRAH / HAJI)"
        referenceNumber={patient.methadoneId}
      />

      <p className="text-right">
        Tarikh:{' '}
        <span className="font-mono-tabular font-semibold">
          {formatMalayDate(getTodayIsoDate())}
        </span>
      </p>

      <p className="font-bold">KEPADA PIHAK BERKENAAN / IMIGRESEN / KASTAM,</p>
      <p>
        Dengan hormatnya mengesahkan bahawa individu yang butirannya tercatat di bawah merupakan pesakit berdaftar di bawah Program Rawatan Terapi Gantian Methadone Kementerian Kesihatan Malaysia dan dibenarkan membawa bekalan ubat psikotropik terkawal bagi kegunaan perubatan peribadi sepanjang tempoh perjalanan.
      </p>

      <table className="w-full border-collapse border border-slate-300 text-xs">
        <tbody>
          <tr>
            <td className="w-2/5 border border-slate-300 bg-slate-50 px-3 py-2 font-medium">
              Nama Penuh Pesakit
            </td>
            <td className="border border-slate-300 px-3 py-2 font-semibold">
              {patient.fullName}
            </td>
          </tr>
          <tr>
            <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-medium">
              No. KP / Pasport &amp; ID Methadone
            </td>
            <td className="border border-slate-300 px-3 py-2 font-mono-tabular">
              {patient.icNumber} · {patient.methadoneId}
            </td>
          </tr>
          <tr>
            <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-medium">
              Tujuan &amp; Destinasi Perjalanan
            </td>
            <td className="border border-slate-300 px-3 py-2">
              {purpose || 'Umrah / Perjalanan Rasmi'} —{' '}
              {destination || '[Destinasi]'}
            </td>
          </tr>
          <tr>
            <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-medium">
              Tempoh Perjalanan
            </td>
            <td className="border border-slate-300 px-3 py-2 font-mono-tabular">
              {formatShortDate(startDate)} hingga {formatShortDate(endDate)} (
              {approvedDays} hari)
            </td>
          </tr>
          <tr>
            <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-medium">
              Nama &amp; Kekuatan Ubat
            </td>
            <td className="border border-slate-300 px-3 py-2 font-semibold">
              Sirap Methadone HCl 5mg/ml
            </td>
          </tr>
          <tr>
            <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-medium">
              Dos Harian &amp; Jumlah Bekalan DBB
            </td>
            <td className="border border-slate-300 px-3 py-2 font-mono-tabular font-semibold">
              {doseMg} mg/hari · Jumlah {approvedDays} hari = {totalMg} mg (
              {totalMl} ml sirap)
            </td>
          </tr>
        </tbody>
      </table>

      <p className="text-[11px] text-slate-600">
        Bekalan ini dilabelkan mengikut Akta Racun 1952 untuk kegunaan perubatan pesakit sahaja dan tidak boleh dipindah milik.
      </p>

      <div className="grid grid-cols-2 gap-8 pt-8">
        <div className="border-t border-slate-500 pt-2">
          <p className="font-semibold">Pegawai Perubatan</p>
          <p className="text-[11px] text-slate-600">{facility.facilityName}</p>
        </div>
        <div className="border-t border-slate-500 pt-2">
          <p className="font-semibold">Pegawai Farmasi (Pengesahan Bekalan)</p>
          <p className="text-[11px] text-slate-600">{facility.facilityName}</p>
        </div>
      </div>
    </div>
  );
};
