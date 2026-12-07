import React, { useEffect } from 'react';
import { CheckCircle2, Printer, X } from 'lucide-react';
import { OfficialLetterhead } from './OfficialLetterhead';

interface PrintPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirmPrint: () => void;
  title: string;
  documentCode?: string;
  referenceNumber?: string;
  includeLetterhead?: boolean;
  confirmLabel?: string;
  children: React.ReactNode;
}

export const PrintPreviewModal: React.FC<PrintPreviewModalProps> = ({
  isOpen,
  onClose,
  onConfirmPrint,
  title,
  documentCode,
  referenceNumber,
  includeLetterhead = true,
  confirmLabel = 'Sahkan & Cetak / Simpan PDF',
  children,
}) => {
  useEffect(() => {
    if (!isOpen) return undefined;
    document.body.classList.add('print-preview-open');
    return () => {
      document.body.classList.remove('print-preview-open');
    };
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div
      className="print-preview-portal fixed inset-0 z-50 flex flex-col bg-slate-900/60 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label={`Pratonton Cetakan: ${title}`}
    >
      {/* Bar Kawalan Atas (Tidak Dicetak) */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] bg-white px-5 py-3 shadow-sm">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-50 text-[#0F766E]">
            <Printer className="h-4 w-4" />
          </div>
          <div>
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Pratonton Cetakan Rasmi (A4)
            </h3>
            <p className="text-[11px] text-slate-500">
              Semak kepala surat rasmi sistem dan butiran laporan sebelum mengesahkan cetakan atau simpanan PDF.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <X className="h-3.5 w-3.5" />
            <span>Batal / Tutup</span>
          </button>
          <button
            type="button"
            onClick={onConfirmPrint}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#0F766E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#115E59]"
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>{confirmLabel}</span>
          </button>
        </div>
      </div>

      {/* Kawasan Kertas Pratonton A4 */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6">
        <div className="print-preview-sheet mx-auto w-full max-w-[210mm] rounded-xl border border-[#E2E8F0] bg-white p-6 shadow-xl sm:p-8">
          {includeLetterhead && (
            <div className="mb-5">
              <OfficialLetterhead
                documentCode={documentCode}
                documentTitle={title}
                referenceNumber={referenceNumber}
              />
            </div>
          )}

          <div>{children}</div>

          {/* Nota Kaki Pengesahan Cetakan */}
          <div className="mt-6 border-t border-slate-200 pt-2 text-[10px] text-slate-500 flex flex-wrap items-center justify-between gap-2">
            <span>
              Dijana oleh Sistem Pengurusan Rawatan Methadone (MTMS · KKM)
            </span>
            <span className="font-mono-tabular">
              Dokumen Terkawal — Kegunaan Rasmi Sahaja
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
