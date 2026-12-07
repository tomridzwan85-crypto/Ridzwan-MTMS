import React from 'react';
import { useAuth } from '../../hooks/useAuth';
import { useFacilitySettings } from '../../hooks/useFacilitySettings';
import type { Patient } from '../../types';
import {
  formatMalayDate,
  formatShortDate,
  getTodayIsoDate,
} from '../../utils/dateFormatters';
import { OfficialLetterhead } from './OfficialLetterhead';

interface EmployerVerificationLetterPrintProps {
  patient: Patient;
  employerName: string;
  employerAttention: string;
  employerAddress: string;
  treatmentTimeWindow: string;
  validFrom: string;
  validUntil: string;
  discloseProgramName: boolean;
  additionalNotes: string;
}

export const EmployerVerificationLetterPrint: React.FC<
  EmployerVerificationLetterPrintProps
> = ({
  patient,
  employerName,
  employerAttention,
  employerAddress,
  treatmentTimeWindow,
  validFrom,
  validUntil,
  discloseProgramName,
  additionalNotes,
}) => {
  const { facility } = useFacilitySettings();
  const { session } = useAuth();

  const todayIso = getTodayIsoDate();
  const refNo = `${facility.facilityCode || 'KKM'}/MTM/${todayIso.slice(0, 7).replace('-', '')}/${patient.methadoneId}`;

  return (
    <div className="space-y-4 border border-slate-300 bg-white p-7 text-xs leading-relaxed text-slate-900">
      <OfficialLetterhead
        documentCode="SURAT PENGESAHAN RASMI KLINIK"
        documentTitle="PENGESAHAN PENERIMAAN RAWATAN & PERMOHONAN PELEPASAN WAKTU BEKERJA"
        referenceNumber={refNo}
      />

      <div className="flex flex-wrap justify-between gap-4 pt-1">
        <div>
          <p className="font-semibold">Kepada:</p>
          <p className="font-bold uppercase">
            {employerAttention || 'Pengurus Sumber Manusia / Majikan'}
          </p>
          <p className="font-semibold">
            {employerName || '[Nama Majikan / Syarikat / Agensi]'}
          </p>
          <p className="whitespace-pre-line text-slate-700">
            {employerAddress || '[Alamat Lengkap Majikan]'}
          </p>
        </div>
        <div className="text-right">
          <p>
            Tarikh:{' '}
            <span className="font-mono-tabular font-semibold">
              {formatMalayDate(todayIso)}
            </span>
          </p>
          <p>
            No. Rujukan:{' '}
            <span className="font-mono-tabular font-semibold">{refNo}</span>
          </p>
        </div>
      </div>

      <p>Tuan / Puan,</p>
      <p className="font-bold uppercase underline">
        PER: PENGESAHAN KEHADIRAN RAWATAN KLINIKAL DAN PERMOHONAN PELEPASAN WAKTU BEKERJA
      </p>

      <p>
        Dengan segala hormatnya merujuk kepada perkara di atas, dimaklumkan bahawa penama di bawah merupakan pesakit berdaftar yang sedang menerima rawatan berkala di{' '}
        <strong>{facility.facilityName}</strong>:
      </p>

      <table className="w-full border-collapse border border-slate-300 text-xs">
        <tbody>
          <tr>
            <td className="w-1/3 border border-slate-300 bg-slate-50 px-3 py-2 font-medium">
              Nama Penuh Pekerja / Pesakit
            </td>
            <td className="border border-slate-300 px-3 py-2 font-semibold uppercase">
              {patient.fullName}
            </td>
          </tr>
          <tr>
            <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-medium">
              No. Kad Pengenalan / Pasport
            </td>
            <td className="border border-slate-300 px-3 py-2 font-mono-tabular">
              {patient.icNumber}
            </td>
          </tr>
          <tr>
            <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-medium">
              No. Pendaftaran Klinik
            </td>
            <td className="border border-slate-300 px-3 py-2 font-mono-tabular font-semibold">
              {patient.methadoneId}
            </td>
          </tr>
          <tr>
            <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-medium">
              Klasifikasi Rawatan
            </td>
            <td className="border border-slate-300 px-3 py-2">
              {discloseProgramName
                ? 'Program Rawatan Terapi Gantian Methadone (Kementerian Kesihatan Malaysia)'
                : 'Rawatan Perubatan Berjadual di Klinik Kesihatan (Kerahsiaan Klinikal)'}
            </td>
          </tr>
          <tr>
            <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-medium">
              Tarikh Mula Rawatan
            </td>
            <td className="border border-slate-300 px-3 py-2 font-mono-tabular">
              {formatShortDate(patient.startDate)} (Status Semasa: {patient.status})
            </td>
          </tr>
          <tr>
            <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-medium">
              Jadual Kehadiran / Pelepasan Dimohon
            </td>
            <td className="border border-slate-300 px-3 py-2 font-semibold">
              {treatmentTimeWindow || 'Setiap hari bekerja, 8:00 pagi – 9:30 pagi'}
            </td>
          </tr>
          <tr>
            <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-medium">
              Tempoh Pengesahan
            </td>
            <td className="border border-slate-300 px-3 py-2 font-mono-tabular">
              {formatShortDate(validFrom)} hingga {formatShortDate(validUntil)}
            </td>
          </tr>
        </tbody>
      </table>

      <p>
        Sehubungan itu, pihak klinik amat menghargai kerjasama dan budi bicara pihak tuan untuk memberikan pelepasan waktu bekerja kepada penama di atas bagi menghadiri sesi rawatan serta temu janji susulan mengikut jadual yang ditetapkan supaya pemulihan dan produktiviti kerja beliau kekal terpelihara.
      </p>

      {additionalNotes.trim() && (
        <div className="rounded border border-slate-300 bg-slate-50 px-3 py-2">
          <p className="font-semibold text-slate-800">Catatan Tambahan Klinik:</p>
          <p className="whitespace-pre-wrap text-slate-700">{additionalNotes}</p>
        </div>
      )}

      <p>
        Sekiranya pihak tuan memerlukan pengesahan lanjut berhubung kehadiran klinikal pekerja berkenaan, sila hubungi klinik ini di talian{' '}
        <span className="font-mono-tabular font-semibold">{facility.phone}</span>. Kerjasama dan keprihatinan pihak tuan didahului dengan ucapan terima kasih.
      </p>

      {/* Ruangan Tandatangan Pegawai & Akuan Persetujuan Pesakit */}
      <div className="grid grid-cols-1 gap-8 pt-6 sm:grid-cols-2">
        <div className="space-y-8">
          <p className="font-semibold">Disediakan &amp; Disahkan Oleh:</p>
          <div className="border-t border-slate-600 pt-2 text-[11px]">
            <p className="font-bold text-slate-900">
              {session?.fullName || 'Pegawai Perubatan / Ketua Klinik'}
            </p>
            <p className="text-slate-600">
              Jawatan / No. MMC / APC: {session?.role || 'Pegawai Perubatan'}
            </p>
            <p className="text-slate-600">{facility.facilityName}</p>
            <p className="mt-1 text-slate-600">Cop Rasmi &amp; Tarikh:</p>
          </div>
        </div>

        <div className="space-y-8">
          <p className="font-semibold">Akuan Persetujuan Pesakit:</p>
          <div className="border-t border-slate-600 pt-2 text-[11px]">
            <p className="text-slate-700">
              Saya bersetuju surat pengesahan penerimaan rawatan ini dikeluarkan kepada majikan saya.
            </p>
            <p className="mt-1 font-bold text-slate-900">{patient.fullName}</p>
            <p className="font-mono-tabular text-slate-600">
              No. K/P: {patient.icNumber} · Tarikh: ____________
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
