import React from 'react';
import { useFacilitySettings } from '../../hooks/useFacilitySettings';
import { formatMalayDate, formatTimestampMY, getTodayIsoDate } from '../../utils/dateFormatters';

interface OfficialLetterheadProps {
  documentCode?: string;
  documentTitle: string;
  referenceNumber?: string;
  compact?: boolean;
}

export const OfficialLetterhead: React.FC<OfficialLetterheadProps> = ({
  documentCode,
  documentTitle,
  referenceNumber,
  compact = false,
}) => {
  const { facility } = useFacilitySettings();
  const printedTimestamp = formatTimestampMY(new Date().toISOString());

  return (
    <div
      className={`border-b-2 border-slate-900 ${compact ? 'pb-2.5' : 'pb-3.5'} text-slate-900`}
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          {/* Lambang Rasmi Klinik / KKM */}
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-slate-300 bg-slate-50 text-[#0F766E]">
            <svg
              viewBox="0 0 40 40"
              className="h-8 w-8"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
            >
              <circle
                cx="20"
                cy="20"
                r="17"
                stroke="currentColor"
                strokeWidth="2"
              />
              <path
                d="M17 11H23V17H29V23H23V29H17V23H11V17H17V11Z"
                fill="currentColor"
              />
            </svg>
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-600">
              KEMENTERIAN KESIHATAN MALAYSIA · PROGRAM RAWATAN TERAPI GANTIAN METHADONE
            </p>
            <h1 className="font-display text-sm font-bold uppercase tracking-tight text-slate-900">
              {facility.facilityName}{' '}
              <span className="font-mono-tabular text-xs font-semibold text-[#0F766E]">
                ({facility.facilityCode})
              </span>
            </h1>
            <p className="text-[11px] text-slate-600">
              Tel: <span className="font-mono-tabular">{facility.phone}</span>
              {facility.email && (
                <>
                  {' '}· Emel: <span className="font-mono-tabular">{facility.email}</span>
                </>
              )} · PKD: {facility.pkdName || '—'} · JKN: {facility.jknName || '—'}
            </p>
            {facility.headOfFacility && (
              <p className="text-[10px] text-slate-500">
                Ketua Fasiliti: <span className="font-medium text-slate-700">{facility.headOfFacility}</span>
              </p>
            )}
          </div>
        </div>

        <div className="text-right text-[10px] text-slate-600">
          {documentCode && (
            <p className="font-bold uppercase tracking-wide text-slate-800">
              {documentCode}
            </p>
          )}
          {referenceNumber && (
            <p className="font-mono-tabular font-semibold text-slate-800">
              Ruj: {referenceNumber}
            </p>
          )}
          <p className="mt-0.5 font-mono-tabular">
            Tarikh: {formatMalayDate(getTodayIsoDate())}
          </p>
          <p className="font-mono-tabular">Cap Masa: {printedTimestamp}</p>
          <p className="mt-0.5 inline-block border border-slate-400 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-slate-700">
            SULIT · REKOD KLINIKAL
          </p>
        </div>
      </div>

      <div className="mt-2.5 rounded bg-slate-100 px-3 py-1.5">
        <h2 className="font-display text-xs font-bold uppercase tracking-wide text-slate-900 sm:text-sm">
          {documentTitle}
        </h2>
      </div>
    </div>
  );
};
