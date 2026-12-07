import React, { useMemo, useState } from 'react';
import { Check, FileDown, Layers, Printer, X } from 'lucide-react';
import { MALAY_MONTHS } from '../../constants/sopDefaults';
import type {
  BatchRetenIncludeOptions,
  MtmsDatabase,
} from '../../types';
import { getMonthlyRetenActivityPreview } from '../../utils/reportCompiler';

interface BatchRetenModalProps {
  isOpen: boolean;
  onClose: () => void;
  db: MtmsDatabase;
  availableYears: number[];
  initialYear: number;
  initialMonth: number;
  onDownloadUnifiedPdf: (
    selections: Array<{ year: number; month: number }>,
    options: BatchRetenIncludeOptions,
  ) => void;
  onOpenUnifiedPreview: (
    selections: Array<{ year: number; month: number }>,
    options: BatchRetenIncludeOptions,
  ) => void;
}

function toMonthKey(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, '0')}`;
}

function parseMonthKey(key: string): { year: number; month: number } {
  const [yStr, mStr] = key.split('-');
  return { year: Number(yStr), month: Number(mStr) };
}

export const BatchRetenModal: React.FC<BatchRetenModalProps> = ({
  isOpen,
  onClose,
  db,
  availableYears,
  initialYear,
  initialMonth,
  onDownloadUnifiedPdf,
  onOpenUnifiedPreview,
}) => {
  const [browseYear, setBrowseYear] = useState<number>(initialYear);
  const [selectedKeys, setSelectedKeys] = useState<string[]>(() => {
    const startMonth = Math.max(1, initialMonth - 2);
    const keys: string[] = [];
    for (let m = startMonth; m <= initialMonth; m += 1) {
      keys.push(toMonthKey(initialYear, m));
    }
    return keys;
  });

  const [includeOptions, setIncludeOptions] =
    useState<BatchRetenIncludeOptions>({
      includeComparisonSummary: true,
      includeLampiran24AB: true,
      includePppWorkloadSummary: false,
      includeMoWorkloadSummary: false,
    });

  const yearMonthPreviews = useMemo(
    () =>
      MALAY_MONTHS.map((name, idx) => {
        const monthNum = idx + 1;
        return {
          name,
          preview: getMonthlyRetenActivityPreview(db, browseYear, monthNum),
        };
      }),
    [db, browseYear],
  );

  const sortedSelections = useMemo(() => {
    return [...selectedKeys]
      .sort((a, b) => a.localeCompare(b))
      .map(parseMonthKey);
  }, [selectedKeys]);

  const selectedLabels = useMemo(
    () =>
      sortedSelections.map(
        ({ year, month }) => `${MALAY_MONTHS[month - 1] ?? month} ${year}`,
      ),
    [sortedSelections],
  );

  const hasAnySectionSelected =
    includeOptions.includeComparisonSummary ||
    includeOptions.includeLampiran24AB ||
    includeOptions.includePppWorkloadSummary ||
    includeOptions.includeMoWorkloadSummary;

  const canSubmit = sortedSelections.length > 0 && hasAnySectionSelected;

  if (!isOpen) return null;

  const toggleMonthKey = (key: string) => {
    setSelectedKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
    );
  };

  const selectAllInBrowseYear = () => {
    const yearKeys = Array.from({ length: 12 }, (_, idx) =>
      toMonthKey(browseYear, idx + 1),
    );
    setSelectedKeys((prev) => {
      const merged = new Set([...prev, ...yearKeys]);
      return Array.from(merged).sort();
    });
  };

  const selectMonthsWithRecordsInBrowseYear = () => {
    const activeKeys = yearMonthPreviews
      .filter((m) => m.preview.hasActivity)
      .map((m) => m.preview.key);
    setSelectedKeys((prev) => {
      const merged = new Set([...prev, ...activeKeys]);
      return Array.from(merged).sort();
    });
  };

  const selectQuarterOfCurrentMonth = () => {
    const quarterStart = Math.floor((initialMonth - 1) / 3) * 3 + 1;
    const qKeys = [0, 1, 2].map((offset) =>
      toMonthKey(initialYear, quarterStart + offset),
    );
    setBrowseYear(initialYear);
    setSelectedKeys(qKeys);
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label="Cetak Kelompok Reten Bulanan"
    >
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-xl">
        {/* Header Modal */}
        <div className="flex items-center justify-between gap-4 border-b border-[#E2E8F0] px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-teal-50 text-[#0F766E]">
              <Layers className="h-4 w-4" />
            </div>
            <div>
              <h3 className="font-display text-base font-semibold text-slate-900">
                Cetak Kelompok Reten Bulanan (PDF Bersepadu)
              </h3>
              <p className="text-xs text-slate-500">
                Pilih beberapa bulan laporan reten (Lampiran 24A &amp; 24B) untuk digabungkan dalam satu dokumen PDF rasmi KKM.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal cetakan kelompok"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Kandungan Boleh Tatal */}
        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          {/* Bar Pemilihan Tahun & Pintasan Pantas */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-slate-700">
                Tahun Paparan:
              </span>
              <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
                {availableYears.map((y) => (
                  <button
                    key={y}
                    type="button"
                    onClick={() => setBrowseYear(y)}
                    className={`whitespace-nowrap rounded-md px-3 py-1 font-mono-tabular text-xs font-medium transition-colors ${
                      browseYear === y
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {y}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={selectQuarterOfCurrentMonth}
                className="whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Suku Tahun Semasa
              </button>
              <button
                type="button"
                onClick={selectMonthsWithRecordsInBrowseYear}
                className="whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Bulan Berdata ({browseYear})
              </button>
              <button
                type="button"
                onClick={selectAllInBrowseYear}
                className="whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Semua 12 Bulan ({browseYear})
              </button>
              <button
                type="button"
                onClick={() => setSelectedKeys([])}
                className="whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50"
              >
                Kosongkan
              </button>
            </div>
          </div>

          {/* Grid 12 Bulan untuk Tahun Dipilih */}
          <div>
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-slate-800">
                Pilih Bulan Laporan ({browseYear})
              </p>
              <p className="font-mono-tabular text-xs text-slate-500">
                {sortedSelections.length} bulan dipilih merentasi semua tahun
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
              {yearMonthPreviews.map(({ name, preview }) => {
                const isSelected = selectedKeys.includes(preview.key);
                return (
                  <button
                    key={preview.key}
                    type="button"
                    onClick={() => toggleMonthKey(preview.key)}
                    className={`flex flex-col items-start justify-between rounded-lg border p-3 text-left transition-colors ${
                      isSelected
                        ? 'border-[#0F766E] bg-teal-50/60'
                        : 'border-[#E2E8F0] bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-900">
                        {name} {browseYear}
                      </span>
                      <span
                        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                          isSelected
                            ? 'border-[#0F766E] bg-[#0F766E] text-white'
                            : 'border-slate-300 bg-white'
                        }`}
                      >
                        {isSelected && <Check className="h-3 w-3" />}
                      </span>
                    </div>
                    <p className="mt-1.5 font-mono-tabular text-[11px] text-slate-500">
                      {preview.hasActivity
                        ? `${preview.dispensingCount} dos · ${preview.urineCount} urin · ${preview.clinicalCount} MO`
                        : 'Tiada rekod aktif'}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Ringkasan Pilihan Semasa */}
          <div className="border-t border-[#E2E8F0] pt-4">
            <p className="text-xs font-semibold text-slate-800">
              Susunan Bulan Dalam Dokumen PDF Bersepadu
            </p>
            {selectedLabels.length === 0 ? (
              <p className="mt-1.5 text-xs text-amber-700">
                Tiada bulan dipilih. Sila pilih sekurang-kurangnya satu bulan di atas.
              </p>
            ) : (
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                <span className="font-mono-tabular font-semibold text-[#0F766E]">
                  {selectedLabels.length} bulan:
                </span>{' '}
                {selectedLabels.join(' · ')}
              </p>
            )}
          </div>

          {/* Pilihan Kandungan Dokumen */}
          <div className="border-t border-[#E2E8F0] pt-4">
            <p className="mb-2.5 text-xs font-semibold text-slate-800">
              Kandungan Reten Yang Disertakan
            </p>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {[
                {
                  key: 'includeComparisonSummary' as const,
                  title: 'Ringkasan Perbandingan Antara Bulan',
                  desc: 'Jadual perbandingan eksekutif merentasi semua bulan yang dipilih.',
                },
                {
                  key: 'includeLampiran24AB' as const,
                  title: 'Lampiran 24A & 24B (Reten Utama)',
                  desc: 'Data pendaftaran, kehadiran klinikal, saringan & stok farmasi setiap bulan.',
                },
                {
                  key: 'includePppWorkloadSummary' as const,
                  title: 'Lampiran Beban Kerja PPP',
                  desc: 'Senarai ujian urin 5-strip, RTK HIV/Hep B/C & RPR bagi setiap bulan.',
                },
                {
                  key: 'includeMoWorkloadSummary' as const,
                  title: 'Lampiran Beban Kerja Pegawai Perubatan',
                  desc: 'Senarai rawatan susulan klinikal MO bagi setiap bulan.',
                },
              ].map((opt) => {
                const checked = includeOptions[opt.key];
                return (
                  <label
                    key={opt.key}
                    className={`flex cursor-pointer items-start gap-2.5 rounded-lg border p-3 transition-colors ${
                      checked
                        ? 'border-[#0F766E] bg-teal-50/40'
                        : 'border-[#E2E8F0] bg-white hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) =>
                        setIncludeOptions((prev) => ({
                          ...prev,
                          [opt.key]: e.target.checked,
                        }))
                      }
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#0F766E] focus:ring-[#0F766E]"
                    />
                    <div>
                      <p className="text-xs font-semibold text-slate-900">
                        {opt.title}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {opt.desc}
                      </p>
                    </div>
                  </label>
                );
              })}
            </div>
            {!hasAnySectionSelected && (
              <p className="mt-2 text-xs text-rose-700">
                Sila tandakan sekurang-kurangnya satu bahagian kandungan reten.
              </p>
            )}
          </div>
        </div>

        {/* Footer Tindakan */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] bg-slate-50 px-6 py-3.5">
          <span className="font-mono-tabular text-xs text-slate-600">
            {sortedSelections.length} bulan dipilih
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={!canSubmit}
              onClick={() =>
                onOpenUnifiedPreview(sortedSelections, includeOptions)
              }
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#0F766E] bg-white px-4 py-2 text-xs font-semibold text-[#0F766E] hover:bg-teal-50 disabled:opacity-50"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Pratonton &amp; Cetak Bersepadu</span>
            </button>
            <button
              type="button"
              disabled={!canSubmit}
              onClick={() =>
                onDownloadUnifiedPdf(sortedSelections, includeOptions)
              }
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#0F766E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#115E59] disabled:opacity-50"
            >
              <FileDown className="h-3.5 w-3.5" />
              <span>Muat Turun PDF Bersepadu</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
