import React, { useEffect, useState } from 'react';
import { PackagePlus, X } from 'lucide-react';
import type { PsychotropicIndentRecord } from '../../types';
import { getTodayIsoDate } from '../../utils/dateFormatters';

interface StockInModalProps {
  open: boolean;
  initialIndent?: PsychotropicIndentRecord | null;
  onClose: () => void;
  onSubmit: (payload: {
    volumeMl: number;
    referenceNo: string;
    batchNo: string;
    expiryDate: string;
    entryDate: string;
    notes: string;
    indentId?: string;
  }) => void;
}

export const StockInModal: React.FC<StockInModalProps> = ({
  open,
  initialIndent,
  onClose,
  onSubmit,
}) => {
  const [volumeMl, setVolumeMl] = useState(1000);
  const [referenceNo, setReferenceNo] = useState('');
  const [batchNo, setBatchNo] = useState('');
  const [expiryDate, setExpiryDate] = useState('2027-12-31');
  const [entryDate, setEntryDate] = useState(getTodayIsoDate());
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!open) return;
    setEntryDate(getTodayIsoDate());
    if (initialIndent) {
      setVolumeMl(initialIndent.requestedVolumeMl);
      setReferenceNo(initialIndent.indentNo);
      setNotes(
        `Penerimaan daripada Inden ${initialIndent.indentNo} (${initialIndent.supplierName})`,
      );
    } else {
      setVolumeMl(1000);
      setReferenceNo('');
      setNotes('');
    }
    setBatchNo('');
  }, [open, initialIndent]);

  if (!open) return null;

  const calculatedMg = Number((volumeMl * 5).toFixed(2));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit({
      volumeMl: Number(volumeMl),
      referenceNo,
      batchNo,
      expiryDate,
      entryDate,
      notes,
      indentId: initialIndent?.id,
    });
    setReferenceNo('');
    setBatchNo('');
    setNotes('');
  };

  return (
    <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="w-full max-w-lg rounded-xl border border-[#E2E8F0] bg-white p-6 shadow-lg">
        <div className="flex items-start justify-between border-b border-[#E2E8F0] pb-4">
          <div className="flex items-center gap-2.5">
            <div className="rounded-lg bg-[#FFF1F2] p-2 text-red-600">
              <PackagePlus className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Rekod Stok Masuk Psikotropik (Dakwat Merah)
              </h3>
              <p className="text-xs text-slate-500">
                Penerimaan Sirap Methadone HCl 5mg/ml ke dalam Lejar Lampiran 22
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Isipadu Masuk (ml) *
              </label>
              <input
                type="number"
                min={1}
                step={1}
                required
                value={volumeMl}
                onChange={(e) => setVolumeMl(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono-tabular"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Kekuatan Automatik (5 mg/ml)
              </label>
              <input
                type="text"
                readOnly
                value={`${calculatedMg.toLocaleString()} mg`}
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-slate-50 px-3 py-2 text-sm font-mono-tabular text-red-600 font-semibold"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700">
                No. Rujukan Invois / Inden *
              </label>
              <input
                type="text"
                required
                value={referenceNo}
                onChange={(e) => setReferenceNo(e.target.value)}
                placeholder="cth: INV-KKM-2026-102"
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono-tabular"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">
                No. Kelompok (Batch) *
              </label>
              <input
                type="text"
                required
                value={batchNo}
                onChange={(e) => setBatchNo(e.target.value)}
                placeholder="cth: KKM-2026-MTD09"
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono-tabular"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Tarikh Terima
              </label>
              <input
                type="date"
                required
                value={entryDate}
                onChange={(e) => setEntryDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono-tabular"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Tarikh Luput Stok *
              </label>
              <input
                type="date"
                required
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono-tabular"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">
              Catatan Tambahan
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="cth: Diterima daripada Stor Perubatan Negeri"
              className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2.5 border-t border-[#E2E8F0] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[#E2E8F0] px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="submit"
              className="rounded-lg bg-red-600 px-4 py-2 text-xs font-medium text-white hover:bg-red-700"
            >
              Rekod Stok Masuk (Merah)
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
