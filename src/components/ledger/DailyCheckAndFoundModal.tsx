import React, { useEffect, useState } from 'react';
import { CheckSquare, X } from 'lucide-react';

interface DailyCheckAndFoundModalProps {
  open: boolean;
  systemBalanceMl: number;
  onClose: () => void;
  onSubmit: (physicalBalanceMl: number, varianceReason?: string) => void;
}

export const DailyCheckAndFoundModal: React.FC<
  DailyCheckAndFoundModalProps
> = ({ open, systemBalanceMl, onClose, onSubmit }) => {
  const [physicalBalanceMl, setPhysicalBalanceMl] = useState(systemBalanceMl);
  const [varianceReason, setVarianceReason] = useState('');

  useEffect(() => {
    if (open) {
      setPhysicalBalanceMl(systemBalanceMl);
      setVarianceReason('');
    }
  }, [open, systemBalanceMl]);

  if (!open) return null;

  const varianceMl = Number((physicalBalanceMl - systemBalanceMl).toFixed(2));
  const hasVariance = Math.abs(varianceMl) > 0.01;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit(physicalBalanceMl, varianceReason);
  };

  return (
    <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="w-full max-w-md rounded-xl border border-[#E2E8F0] bg-white p-6 shadow-lg">
        <div className="flex items-start justify-between border-b border-[#E2E8F0] pb-3">
          <div className="flex items-center gap-2.5">
            <CheckSquare className="h-5 w-5 text-[#0F766E]" />
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Tutup Kaunter Harian (Check &amp; Found)
              </h3>
              <p className="text-xs text-slate-500">
                Pengesahan baki fizikal botol berbanding baki sistem (Lampiran 22)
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
          <div className="grid grid-cols-2 gap-3 rounded-lg border border-[#E2E8F0] bg-slate-50 p-3.5">
            <div>
              <p className="text-xs text-slate-500">Baki Sistem (ml)</p>
              <p className="mt-0.5 font-mono-tabular text-lg font-bold text-slate-900">
                {systemBalanceMl.toFixed(2)} ml
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Selisih Semasa</p>
              <p
                className={`mt-0.5 font-mono-tabular text-lg font-bold ${
                  hasVariance ? 'text-rose-700' : 'text-emerald-700'
                }`}
              >
                {varianceMl > 0 ? `+${varianceMl.toFixed(2)}` : varianceMl.toFixed(2)} ml
              </p>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">
              Baki Fizikal Botol Sebenar (ml) *
            </label>
            <input
              type="number"
              step="0.5"
              min={0}
              required
              value={physicalBalanceMl}
              onChange={(e) => setPhysicalBalanceMl(Number(e.target.value))}
              className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono-tabular"
            />
          </div>

          {hasVariance && (
            <div>
              <label className="block text-xs font-medium text-rose-700">
                Catatan Sebab Selisih (Wajib kerana terdapat perbezaan) *
              </label>
              <textarea
                rows={2}
                required
                value={varianceReason}
                onChange={(e) => setVarianceReason(e.target.value)}
                placeholder="cth: Tumpahan minor semasa pengukuran picagari / lebihan meniskus botol."
                className="mt-1 w-full rounded-lg border border-rose-300 px-3 py-2 text-sm"
              />
            </div>
          )}

          <div className="flex justify-end gap-2 border-t border-[#E2E8F0] pt-4">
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
              Sahkan Tutup Kaunter
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
