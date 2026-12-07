import React from 'react';
import { CheckCircle2, ShieldCheck, X, XCircle } from 'lucide-react';
import type { IntegrityCheckItem } from '../../services/backupService';

interface SystemIntegrityModalProps {
  open: boolean;
  checks: IntegrityCheckItem[];
  onClose: () => void;
}

export const SystemIntegrityModal: React.FC<SystemIntegrityModalProps> = ({
  open,
  checks,
  onClose,
}) => {
  if (!open) return null;

  const allPassed = checks.every((c) => c.passed);

  return (
    <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-lg rounded-xl border border-[#E2E8F0] bg-white p-6 shadow-lg"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="rounded-lg bg-[#ECFDF5] p-2 text-[#0F766E]">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Semakan Integriti Sistem (Pelayan Berpusat)
              </h3>
              <p className="text-xs text-slate-500">
                {allPassed
                  ? 'Semua semakan struktur dan keseimbangan lejar lulus.'
                  : 'Terdapat isu integriti yang memerlukan perhatian.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 divide-y divide-slate-100 rounded-lg border border-[#E2E8F0]">
          {checks.map((item) => (
            <div
              key={item.name}
              className="flex items-start justify-between gap-3 p-3.5"
            >
              <div className="flex items-start gap-2.5">
                {item.passed ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#10B981]" />
                ) : (
                  <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#E11D48]" />
                )}
                <div>
                  <p className="text-sm font-medium text-slate-900">
                    {item.name}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                    {item.detail}
                  </p>
                </div>
              </div>
              <span
                className={`whitespace-nowrap text-xs font-semibold ${
                  item.passed ? 'text-emerald-700' : 'text-rose-700'
                }`}
              >
                {item.passed ? 'LULUS' : 'GAGAL'}
              </span>
            </div>
          ))}
        </div>

        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="whitespace-nowrap rounded-lg bg-[#0F766E] px-4 py-2 text-sm font-medium text-white hover:bg-[#115E59]"
          >
            Tutup Semakan
          </button>
        </div>
      </div>
    </div>
  );
};
