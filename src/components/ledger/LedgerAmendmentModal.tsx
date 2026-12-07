import React, { useState } from 'react';
import { FileEdit, X } from 'lucide-react';
import type { PsychotropicLedgerEntry } from '../../types';

interface LedgerAmendmentModalProps {
  entry: PsychotropicLedgerEntry | null;
  onClose: () => void;
  onSubmit: (entryId: string, note: string) => void;
}

export const LedgerAmendmentModal: React.FC<LedgerAmendmentModalProps> = ({
  entry,
  onClose,
  onSubmit,
}) => {
  const [note, setNote] = useState('');

  if (!entry) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!note.trim()) return;
    onSubmit(entry.id, note.trim());
    setNote('');
  };

  return (
    <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="w-full max-w-md rounded-xl border border-[#E2E8F0] bg-white p-6 shadow-lg">
        <div className="flex items-start justify-between border-b border-[#E2E8F0] pb-3">
          <div className="flex items-center gap-2.5">
            <FileEdit className="h-5 w-5 text-[#0F766E]" />
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Catatan Pindaan Bertarikh (Lampiran 22)
              </h3>
              <p className="text-xs text-slate-500">
                Pemadaman rekod lejar dilarang oleh Akta Racun 1952.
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
          <div className="rounded-lg border border-[#E2E8F0] bg-slate-50 p-3 text-xs text-slate-700">
            <p className="font-mono-tabular font-semibold">
              {entry.entryType} · {entry.volumeMl} ml · {entry.referenceNo}
            </p>
            <p className="mt-0.5 text-slate-500">
              Tarikh Entri: {entry.entryDate} {entry.entryTime}
            </p>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">
              Catatan Pembetulan / Penjelasan Rasmi *
            </label>
            <textarea
              rows={3}
              required
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="cth: Pembetulan rujukan nombor invois kepada INV-KKM-2026-081B."
              className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[#E2E8F0] px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#0F766E] px-4 py-2 text-xs font-medium text-white hover:bg-[#115E59]"
            >
              Simpan Catatan Pindaan
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
