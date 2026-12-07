import React from 'react';
import { X } from 'lucide-react';
import { useFacilitySettings } from '../../hooks/useFacilitySettings';
import type { Patient } from '../../types';
import { formatMalayDate, getTodayIsoDate } from '../../utils/dateFormatters';
import { PrintWrapper } from '../layout/PrintWrapper';

interface DbbContractModalProps {
  open: boolean;
  patient: Patient | null;
  onClose: () => void;
}

export const DbbContractModal: React.FC<DbbContractModalProps> = ({
  open,
  patient,
  onClose,
}) => {
  const { facility } = useFacilitySettings();

  if (!open || !patient) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-xl border border-[#E2E8F0] bg-white p-6 shadow-xl">
        <div className="no-print mb-4 flex items-center justify-between border-b border-[#E2E8F0] pb-3">
          <h3 className="font-display text-base font-semibold text-slate-900">
            Pratonton &amp; Cetakan Kontrak Perjanjian DBB (Lampiran 13)
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <PrintWrapper title="Lampiran 13 — Kontrak Perjanjian Dos Bawa Balik (DBB)">
          <div className="space-y-4 border border-slate-300 bg-white p-6 text-xs leading-relaxed text-slate-900">
            <div className="border-b border-slate-300 pb-3 text-center">
              <p className="font-bold uppercase">
                KEMENTERIAN KESIHATAN MALAYSIA · LAMPIRAN 13
              </p>
              <p className="mt-1 text-sm font-bold">
                KONTRAK PERJANJIAN DOS BAWA BALIK (DBB) PROGRAM RAWATAN METHADONE
              </p>
              <p className="mt-1 font-medium">
                {facility.facilityName} ({facility.facilityCode})
              </p>
              <p className="text-[11px] text-slate-600">{facility.address}</p>
            </div>

            <div className="grid grid-cols-2 gap-3 rounded border border-slate-200 p-3">
              <div>
                <span className="text-slate-500">Nama Pesakit:</span>
                <p className="font-semibold">{patient.fullName}</p>
              </div>
              <div>
                <span className="text-slate-500">No. ID Methadone:</span>
                <p className="font-mono-tabular font-semibold">
                  {patient.methadoneId}
                </p>
              </div>
              <div>
                <span className="text-slate-500">No. KP / Pasport:</span>
                <p className="font-mono-tabular">{patient.icNumber}</p>
              </div>
              <div>
                <span className="text-slate-500">Dos Aktif / Had Kelayakan DBB:</span>
                <p className="font-mono-tabular">
                  {patient.activePrescription.doseMg} mg ·{' '}
                  {patient.dbbAssessment?.category ||
                    'Peringkat 1 (1 Botol · 90 Hari)'}{' '}
                  (Min 1 – Maks 6 Botol)
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <p className="font-semibold">
                Saya seperti nama di atas berjanji dan bersetuju mematuhi syarat-syarat berikut sepanjang menerima Dos Bawa Balik (DBB):
              </p>
              <ol className="list-decimal space-y-1.5 pl-5">
                <li>
                  Menyimpan botol ubat Methadone di tempat yang selamat, berkunci, bersuhu bilik dan jauh daripada capaian kanak-kanak atau individu lain.
                </li>
                <li>
                  Mengambil dos ubat mengikut tarikh, waktu dan arahan yang tertera pada label botol Akta Racun 1952 tanpa menggandakan atau berkongsi dos.
                </li>
                <li>
                  Memulangkan semua botol DBB kosong kepada anggota kesihatan di kaunter farmasi pada lawatan berikutnya.
                </li>
                <li>
                  Hadir tanpa gagal ke klinik untuk sesi DOT serta saringan urin berkala mengikut kelayakan progresif (1 botol selepas 90 hari pertama dengan min. 3 ujian urin negatif, dan +1 botol setiap 30 hari berikutnya dengan 1 ujian urin negatif sehingga maksimum 6 botol).
                </li>
                <li>
                  Memahami bahawa sekiranya ujian saringan urin didapati positif (+), atau berlaku pelanggaran syarat dan penyelewengan, semua kelayakan DBB akan ditarik balik serta-merta dan saya perlu memulakan semula tempoh 90 hari pertama.
                </li>
              </ol>
            </div>

            <div className="grid grid-cols-2 gap-8 pt-8">
              <div className="border-t border-slate-400 pt-2">
                <p className="font-semibold">Tandatangan Pesakit</p>
                <p className="mt-1 text-[11px] text-slate-600">
                  Nama: {patient.fullName}
                </p>
                <p className="text-[11px] text-slate-600">
                  Tarikh: {formatMalayDate(getTodayIsoDate())}
                </p>
              </div>
              <div className="border-t border-slate-400 pt-2">
                <p className="font-semibold">
                  Tandatangan Saksi / Pegawai Perubatan
                </p>
                <p className="mt-1 text-[11px] text-slate-600">
                  Fasiliti: {facility.facilityName}
                </p>
                <p className="text-[11px] text-slate-600">
                  Tarikh: {formatMalayDate(getTodayIsoDate())}
                </p>
              </div>
            </div>
          </div>
        </PrintWrapper>
      </div>
    </div>
  );
};
