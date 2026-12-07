import React from 'react';
import { useAuth } from '../../hooks/useAuth';
import { useFacilitySettings } from '../../hooks/useFacilitySettings';
import type { DbbBypassReasonType, Patient } from '../../types';
import {
  formatMalayDate,
  formatShortDate,
  getTodayIsoDate,
} from '../../utils/dateFormatters';
import { OfficialLetterhead } from '../documents/OfficialLetterhead';

interface BottleReturnConsentSlipPrintProps {
  patient: Patient;
  bottleCount: number;
  doseMg: number;
  syrupPerBottleMl: number;
  dilutionPerBottleMl: number;
  startDate: string;
  endDate: string;
  returnDueDate: string;
  isBypass?: boolean;
  bypassReasonType?: DbbBypassReasonType;
  amalanReason?: string;
  evidenceSummary?: string;
  evidenceRefNo?: string;
  pharmacistName?: string;
  pharmacistRegNo?: string;
  verifiedByStaff?: string;
  hideHeader?: boolean;
}

export const BottleReturnConsentSlipPrint: React.FC<
  BottleReturnConsentSlipPrintProps
> = ({
  patient,
  bottleCount,
  doseMg,
  syrupPerBottleMl,
  dilutionPerBottleMl,
  startDate,
  endDate,
  returnDueDate,
  isBypass = false,
  bypassReasonType,
  amalanReason,
  evidenceSummary,
  evidenceRefNo,
  pharmacistName,
  pharmacistRegNo,
  verifiedByStaff,
  hideHeader = false,
}) => {
  const { facility } = useFacilitySettings();
  const { session } = useAuth();

  const todayIso = getTodayIsoDate();
  const clampedBottles = Math.min(6, Math.max(1, Math.floor(bottleCount || 1)));
  const refNo = `${facility.facilityCode || 'KKM'}/DBB-SLIP/${todayIso.slice(0, 7).replace('-', '')}/${patient.methadoneId}`;

  return (
    <div
      className={
        hideHeader
          ? 'space-y-4 bg-white text-xs leading-relaxed text-slate-900'
          : 'space-y-4 border border-slate-300 bg-white p-7 text-xs leading-relaxed text-slate-900'
      }
    >
      {!hideHeader && (
        <OfficialLetterhead
          documentCode="SLIP PEMULANGAN BOTOL DBB"
          documentTitle="SLIP PERSETUJUAN MENGEMBALIKAN BOTOL DOS BAWA BALIK (DBB) YANG TELAH DIBEKALKAN"
          referenceNumber={refNo}
        />
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-300 bg-slate-50 px-3 py-2">
        <div>
          <span className="font-semibold text-slate-800">
            Jenis Kelulusan Bekalan:{' '}
          </span>
          <span className="font-bold text-[#0F766E]">
            {isBypass
              ? `Bypass Kelulusan DBB (${bypassReasonType || 'TCA / Perjalanan Mendesak'} · Keizinan Pegawai Farmasi)`
              : 'Kelayakan DBB Progresif (Min 1 – Maks 6 Botol)'}
          </span>
        </div>
        <div className="font-mono-tabular text-[11px] text-slate-600">
          Tarikh Cetakan: {formatMalayDate(todayIso)}
        </div>
      </div>

      <table className="w-full border-collapse border border-slate-300 text-xs">
        <tbody>
          <tr>
            <td className="w-1/3 border border-slate-300 bg-slate-50 px-3 py-2 font-medium">
              Nama Penuh Pesakit
            </td>
            <td className="border border-slate-300 px-3 py-2 font-semibold uppercase">
              {patient.fullName}
            </td>
          </tr>
          <tr>
            <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-medium">
              No. Kad Pengenalan / ID Methadone
            </td>
            <td className="border border-slate-300 px-3 py-2 font-mono-tabular">
              {patient.icNumber} ·{' '}
              <span className="font-semibold">{patient.methadoneId}</span>
            </td>
          </tr>
          <tr>
            <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-medium">
              Dos &amp; Formulasi Setiap Botol
            </td>
            <td className="border border-slate-300 px-3 py-2 font-mono-tabular">
              {doseMg} mg ({syrupPerBottleMl} ml sirap pekat
              {dilutionPerBottleMl > 0
                ? ` + pencairan sehingga ${dilutionPerBottleMl} ml/botol`
                : ' · dikecualikan pencairan'}
              )
            </td>
          </tr>
          <tr>
            <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-medium">
              Bilangan Botol DBB Dibekalkan
            </td>
            <td className="border border-slate-300 px-3 py-2 font-mono-tabular font-bold text-slate-900">
              {clampedBottles} Botol (Had Undang-Undang: Min 1 – Maks 6 Botol)
            </td>
          </tr>
          <tr>
            <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-medium">
              Tempoh Penggunaan Bekalan
            </td>
            <td className="border border-slate-300 px-3 py-2 font-mono-tabular">
              {formatShortDate(startDate)} hingga {formatShortDate(endDate)}
            </td>
          </tr>
          <tr>
            <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-medium">
              Tarikh Wajib Pulang Botol Kosong
            </td>
            <td className="border border-slate-300 px-3 py-2 font-mono-tabular font-bold text-rose-800">
              {formatMalayDate(returnDueDate)} (Semua {clampedBottles} botol)
            </td>
          </tr>
          {isBypass && (
            <>
              <tr>
                <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-medium">
                  Sebab &amp; Bukti Ditunjukkan Kepada Petugas
                </td>
                <td className="border border-slate-300 px-3 py-2">
                  <span className="font-semibold">
                    [{bypassReasonType || 'TCA / Perjalanan Mendesak'}]
                  </span>{' '}
                  {evidenceSummary || 'Bukti dokumen telah disemak dan disahkan oleh petugas.'}
                  {evidenceRefNo ? ` (No. Ruj: ${evidenceRefNo})` : ''}
                  {verifiedByStaff ? ` · Disemak oleh: ${verifiedByStaff}` : ''}
                </td>
              </tr>
              {amalanReason && (
                <tr>
                  <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-medium">
                    Alasan / Justifikasi Amalan (Farmasi)
                  </td>
                  <td className="border border-slate-300 px-3 py-2">
                    {amalanReason}
                  </td>
                </tr>
              )}
              <tr>
                <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-medium">
                  Keizinan Pegawai Farmasi Bertugas
                </td>
                <td className="border border-slate-300 px-3 py-2 font-semibold">
                  {pharmacistName || 'Pegawai Farmasi Bertugas'}
                  {pharmacistRegNo ? ` (${pharmacistRegNo})` : ''}
                </td>
              </tr>
            </>
          )}
        </tbody>
      </table>

      <div className="space-y-2 rounded border border-slate-300 bg-slate-50/70 p-3.5">
        <p className="font-bold uppercase tracking-wide text-slate-900">
          AKUAN &amp; PERSETUJUAN MENGEMBALIKAN BOTOL DBB
        </p>
        <ol className="list-decimal space-y-1.5 pl-4 text-slate-800">
          <li>
            Saya, <strong>{patient.fullName}</strong> (No. K/P:{' '}
            <span className="font-mono-tabular">{patient.icNumber}</span>), mengaku telah menerima sebanyak{' '}
            <strong className="font-mono-tabular">{clampedBottles} botol</strong> bekalan Dos Bawa Balik (DBB) Sirap Methadone dari{' '}
            <strong>{facility.facilityName}</strong> dalam keadaan bertutup kemas dan berlabel lengkap mengikut Akta Racun 1952.
          </li>
          <li>
            Saya bersetuju dan berjanji untuk{' '}
            <strong>
              mengembalikan kesemua {clampedBottles} botol kosong tersebut ke kaunter farmasi klinik ini
            </strong>{' '}
            pada atau sebelum{' '}
            <strong className="font-mono-tabular">
              {formatMalayDate(returnDueDate)}
            </strong>{' '}
            sebelum bekalan dos seterusnya dibenarkan.
          </li>
          <li>
            Saya bertanggungjawab menyimpan semua botol ini di tempat berkunci yang selamat, jauh daripada capaian kanak-kanak, dan tidak sekali-kali menjual, memberi atau berkongsi ubat ini dengan mana-mana individu lain.
          </li>
          <li>
            Saya memahami bahawa kegagalan memulangkan botol DBB yang telah dibekalkan tanpa alasan yang munasabah boleh mengakibatkan{' '}
            <strong>pembatalan / penarikan balik kelayakan DBB serta-merta</strong> dan direkodkan mengikut prosedur SOP KKM.
          </li>
        </ol>
      </div>

      <div className="grid grid-cols-1 gap-8 pt-4 sm:grid-cols-2">
        <div className="space-y-8">
          <p className="font-semibold">
            Akuan &amp; Tandatangan / Cap Ibu Jari Pesakit:
          </p>
          <div className="border-t border-slate-600 pt-2 text-[11px]">
            <p className="font-bold text-slate-900">{patient.fullName}</p>
            <p className="font-mono-tabular text-slate-600">
              No. K/P: {patient.icNumber} · ID: {patient.methadoneId}
            </p>
            <p className="mt-1 text-slate-600">
              Tandatangan / Cap Ibu Jari Kiri &amp; Tarikh: ________________
            </p>
          </div>
        </div>

        <div className="space-y-8">
          <p className="font-semibold">
            Pengesahan &amp; Keizinan Pegawai Farmasi Bertugas:
          </p>
          <div className="border-t border-slate-600 pt-2 text-[11px]">
            <p className="font-bold text-slate-900">
              {pharmacistName ||
                (session?.role === 'Pegawai Farmasi'
                  ? session.fullName
                  : 'Pegawai Farmasi Bertugas')}
            </p>
            <p className="text-slate-600">
              Jawatan: Pegawai Farmasi Bertugas
              {pharmacistRegNo ? ` · No. Daftar: ${pharmacistRegNo}` : ''}
            </p>
            <p className="text-slate-600">{facility.facilityName}</p>
            <p className="mt-1 text-slate-600">
              Cop Rasmi, Tandatangan &amp; Tarikh: ________________
            </p>
          </div>
        </div>
      </div>

      <div className="border-t border-dashed border-slate-300 pt-2 text-[11px] text-slate-600">
        <strong>Rekod Semakan Pemulangan di Kaunter Farmasi:</strong> [ &nbsp; ] Semua{' '}
        <span className="font-mono-tabular font-semibold">{clampedBottles}</span> botol telah dikembalikan pada Tarikh: ____________ · Disemak oleh: __________________
      </div>
    </div>
  );
};
