import React from 'react';
import type { IncidentReport } from '../../types';
import { formatMalayDate, formatShortDate } from '../../utils/dateFormatters';
import { OfficialLetterhead } from './OfficialLetterhead';

interface IncidentFormPrintProps {
  incident: IncidentReport;
}

export const IncidentFormPrint: React.FC<IncidentFormPrintProps> = ({
  incident,
}) => {
  return (
    <div className="space-y-4 border border-slate-300 bg-white p-7 text-xs leading-relaxed text-slate-900">
      <OfficialLetterhead
        documentCode="LAMPIRAN 26"
        documentTitle="BORANG NOTIFIKASI INSIDEN PROGRAM RAWATAN METHADONE"
        referenceNumber={incident.id.toUpperCase()}
      />

      <table className="w-full border-collapse border border-slate-300 text-xs">
        <tbody>
          <tr>
            <td className="w-1/3 border border-slate-300 bg-slate-50 px-3 py-2 font-medium">
              Tarikh &amp; Masa Kejadian
            </td>
            <td className="border border-slate-300 px-3 py-2 font-mono-tabular">
              {formatShortDate(incident.incidentDate)} · {incident.incidentTime}
            </td>
          </tr>
          <tr>
            <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-medium">
              Kategori Insiden
            </td>
            <td className="border border-slate-300 px-3 py-2 font-semibold">
              {incident.category}
            </td>
          </tr>
          <tr>
            <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-medium">
              Lokasi Kejadian
            </td>
            <td className="border border-slate-300 px-3 py-2">
              {incident.location}
            </td>
          </tr>
          <tr>
            <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-medium">
              Pesakit Terlibat (Jika Berkaitan)
            </td>
            <td className="border border-slate-300 px-3 py-2">
              {incident.patientName
                ? `${incident.patientName} (${incident.methadoneId})`
                : 'Tidak melibatkan pesakit khusus'}
            </td>
          </tr>
          <tr>
            <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-medium">
              Kronologi &amp; Huraian Insiden
            </td>
            <td className="border border-slate-300 px-3 py-2 whitespace-pre-wrap">
              {incident.description}
            </td>
          </tr>
          <tr>
            <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-medium">
              Tindakan Segera Diambil
            </td>
            <td className="border border-slate-300 px-3 py-2 whitespace-pre-wrap">
              {incident.immediateAction}
            </td>
          </tr>
          <tr>
            <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-medium">
              Laporan Polis
            </td>
            <td className="border border-slate-300 px-3 py-2">
              {incident.policeReportFiled
                ? `Ya · No. Repot: ${incident.policeReportNo || '—'}`
                : 'Tidak berkaitan'}
            </td>
          </tr>
          <tr>
            <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-medium">
              Status Notifikasi
            </td>
            <td className="border border-slate-300 px-3 py-2 font-semibold">
              {incident.status}
            </td>
          </tr>
        </tbody>
      </table>

      <div className="grid grid-cols-2 gap-8 pt-8">
        <div className="border-t border-slate-500 pt-2">
          <p className="font-semibold">Disediakan Oleh: {incident.reportedBy}</p>
          <p className="text-[11px] text-slate-600">
            Tarikh: {formatMalayDate(incident.incidentDate)}
          </p>
        </div>
        <div className="border-t border-slate-500 pt-2">
          <p className="font-semibold">Disahkan Oleh (Ketua Klinik / FMS / MO)</p>
          <p className="text-[11px] text-slate-600">Cop Rasmi &amp; Tarikh:</p>
        </div>
      </div>
    </div>
  );
};
