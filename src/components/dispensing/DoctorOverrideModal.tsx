import React, { useState } from 'react';
import { ShieldAlert, X } from 'lucide-react';
import type { MissedDoseEvaluation, Patient } from '../../types';

interface DoctorOverrideModalProps {
  open: boolean;
  patient: Patient | null;
  evaluation: MissedDoseEvaluation | null;
  proposedDoseMg: number;
  onConfirm: (doseMg: number, reason: string) => void;
  onCancel: () => void;
}

export const DoctorOverrideModal: React.FC<DoctorOverrideModalProps> = ({
  open,
  patient,
  evaluation,
  proposedDoseMg,
  onConfirm,
  onCancel,
}) => {
  const [doseMg, setDoseMg] = useState(proposedDoseMg);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');

  React.useEffect(() => {
    if (open) {
      setDoseMg(proposedDoseMg);
      setReason('');
      setError('');
    }
  }, [open, proposedDoseMg]);

  if (!open || !patient || !evaluation) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason.trim() || reason.trim().length < 5) {
      setError('Sila nyatakan alasan klinikal yang jelas (sekurang-kurangnya 5 aksara).');
      return;
    }
    onConfirm(doseMg, reason.trim());
  };

  return (
    <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="w-full max-w-lg rounded-xl border border-[#E2E8F0] bg-white p-6 shadow-lg">
        <div className="flex items-start justify-between gap-3 border-b border-[#E2E8F0] pb-4">
          <div className="flex items-start gap-3">
            <div className="rounded-lg bg-[#FFF1F2] p-2 text-[#E11D48]">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Pengesahan Override Pegawai Perubatan
              </h3>
              <p className="text-xs text-slate-500">
                {patient.fullName} ({patient.methadoneId}) · Tertinggal{' '}
                <span className="font-mono-tabular font-semibold">
                  {evaluation.missedDays} hari
                </span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="rounded-lg border border-amber-200 bg-[#FFFBEB] p-3 text-xs text-amber-950">
            Cadangan dos SOP KKM:{' '}
            <strong className="font-mono-tabular">
              {evaluation.suggestedDoseMg} mg
            </strong>{' '}
            (daripada dos asal{' '}
            <span className="font-mono-tabular">{evaluation.originalDoseMg} mg</span>
            ). Tindakan ini akan direkodkan dalam Log Audit Sistem.
          </div>

          {error && (
            <p className="rounded-lg bg-[#FFF1F2] p-2.5 text-xs font-medium text-rose-700">
              {error}
            </p>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700">
              Dos Diluluskan untuk Re-Induksi / Override (mg)
            </label>
            <input
              type="number"
              min={5}
              max={200}
              step={5}
              value={doseMg}
              onChange={(e) => setDoseMg(Number(e.target.value))}
              className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono-tabular focus:border-[#0F766E] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">
              Justifikasi &amp; Penilaian Klinikal Wajib *
            </label>
            <textarea
              rows={3}
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="cth: Tiada tanda intoksikasi atau gejala tarik diri teruk. Re-induksi dimulakan pada 30 mg selepas pemeriksaan fizikal."
              className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onCancel}
              className="whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="submit"
              className="whitespace-nowrap rounded-lg bg-[#E11D48] px-4 py-2 text-sm font-medium text-white hover:bg-rose-700"
            >
              Sahkan &amp; Dispens Dos
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
