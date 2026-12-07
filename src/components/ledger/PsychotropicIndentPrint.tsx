import React from 'react';
import { useFacilitySettings } from '../../hooks/useFacilitySettings';
import type { PsychotropicIndentRecord } from '../../types';
import { formatMalayDate, formatShortDate } from '../../utils/dateFormatters';
import { OfficialLetterhead } from '../documents/OfficialLetterhead';

interface PsychotropicIndentPrintProps {
  indent: PsychotropicIndentRecord;
  hideHeader?: boolean;
}

export const PsychotropicIndentPrint: React.FC<PsychotropicIndentPrintProps> = ({
  indent,
  hideHeader = false,
}) => {
  const { facility } = useFacilitySettings();

  return (
    <div className="space-y-5 bg-white text-xs text-slate-900">
      {!hideHeader && (
        <OfficialLetterhead
          documentCode="BORANG INDEN PSIKOTROPIK"
          documentTitle="BORANG INDEN / PESANAN BAHAN PSIKOTROPIK (SIRAP METHADONE HCl 5mg/ml)"
          referenceNumber={`${facility.facilityCode}/${indent.indentNo}`}
        />
      )}

      <div className="grid grid-cols-2 gap-4 rounded-lg border border-[#E2E8F0] bg-slate-50 p-4">
        <div className="space-y-1">
          <p className="text-[11px] text-slate-500">No. Rujukan Inden</p>
          <p className="font-mono-tabular text-sm font-bold text-slate-900">
            {indent.indentNo}
          </p>
          <p className="pt-1 text-[11px] text-slate-500">Stor / Pembekal</p>
          <p className="font-semibold text-slate-800">{indent.supplierName}</p>
        </div>
        <div className="space-y-1">
          <p className="text-[11px] text-slate-500">Tarikh Permohonan Inden</p>
          <p className="font-mono-tabular text-sm font-bold text-slate-900">
            {formatMalayDate(indent.indentDate)}
          </p>
          <p className="pt-1 text-[11px] text-slate-500">Status Inden</p>
          <p className="font-semibold text-[#0F766E]">{indent.status}</p>
        </div>
      </div>

      <table className="w-full border-collapse border border-[#E2E8F0] text-xs">
        <thead className="bg-slate-100 text-slate-700">
          <tr>
            <th className="border border-[#E2E8F0] px-3 py-2 text-left">Bil</th>
            <th className="border border-[#E2E8F0] px-3 py-2 text-left">
              Perihalan Bahan Psikotropik
            </th>
            <th className="border border-[#E2E8F0] px-3 py-2 text-right">
              Baki Semasa Inden (ml)
            </th>
            <th className="border border-[#E2E8F0] px-3 py-2 text-right">
              Kuantiti Dipohon (Botol 1L)
            </th>
            <th className="border border-[#E2E8F0] px-3 py-2 text-right">
              Isipadu (ml)
            </th>
            <th className="border border-[#E2E8F0] px-3 py-2 text-right">
              Kekuatan (mg)
            </th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td className="border border-[#E2E8F0] px-3 py-2 font-mono-tabular">1</td>
            <td className="border border-[#E2E8F0] px-3 py-2 font-medium">
              Sirap Methadone Hydrochloride 5 mg/ml (Botol 1,000 ml · Akta Racun 1952)
            </td>
            <td className="border border-[#E2E8F0] px-3 py-2 text-right font-mono-tabular">
              {indent.stockBalanceAtIndentMl.toFixed(2)}
            </td>
            <td className="border border-[#E2E8F0] px-3 py-2 text-right font-mono-tabular font-bold">
              {indent.requestedBottles1L} botol
            </td>
            <td className="border border-[#E2E8F0] px-3 py-2 text-right font-mono-tabular font-bold">
              {indent.requestedVolumeMl.toLocaleString()} ml
            </td>
            <td className="border border-[#E2E8F0] px-3 py-2 text-right font-mono-tabular">
              {indent.requestedStrengthMg.toLocaleString()} mg
            </td>
          </tr>
        </tbody>
      </table>

      <div className="rounded-lg border border-[#E2E8F0] p-3.5">
        <p className="font-semibold text-slate-800">Justifikasi / Catatan Permohonan:</p>
        <p className="mt-1 text-slate-700">{indent.reasonNotes}</p>
      </div>

      {indent.status === 'Diterima' && (
        <div className="rounded-lg border border-emerald-200 bg-[#ECFDF5] p-3.5">
          <p className="font-semibold text-emerald-900">Pengesahan Penerimaan Stok:</p>
          <p className="mt-1 text-emerald-800">
            Diterima pada{' '}
            <span className="font-mono-tabular font-semibold">
              {formatShortDate(indent.receivedDate)}
            </span>{' '}
            · Isipadu diterima:{' '}
            <span className="font-mono-tabular font-semibold">
              {indent.receivedVolumeMl?.toLocaleString()} ml
            </span>{' '}
            · No. Rujukan Invois: <span className="font-mono-tabular">{indent.receivedReferenceNo}</span> · Kelompok:{' '}
            <span className="font-mono-tabular">{indent.receivedBatchNo}</span>
          </p>
        </div>
      )}

      <div className="grid grid-cols-2 gap-10 pt-8 text-xs">
        <div className="border-t border-slate-500 pt-2">
          <p className="font-semibold">Disediakan &amp; Dimohon Oleh:</p>
          <p className="mt-1 text-slate-600">Nama: {indent.requestedBy}</p>
          <p className="text-slate-600">
            Tarikh: {formatMalayDate(indent.indentDate)}
          </p>
        </div>
        <div className="border-t border-slate-500 pt-2">
          <p className="font-semibold">Diluluskan / Disahkan Oleh (Pegawai Farmasi Y/M):</p>
          <p className="mt-1 text-slate-600">
            Nama &amp; Cop Rasmi: {indent.approvedBy || '............................................'}
          </p>
          <p className="text-slate-600">Tarikh:</p>
        </div>
      </div>
    </div>
  );
};
