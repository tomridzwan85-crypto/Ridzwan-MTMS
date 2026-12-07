import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Info,
  X,
  XCircle,
} from 'lucide-react';
import { useToast } from '../../hooks/useToast';
import type { ToastType } from '../../types';

const STYLE_MAP: Record<
  ToastType,
  { container: string; icon: React.ReactNode }
> = {
  success: {
    container: 'bg-[#ECFDF5] border-[#A7F3D0] text-emerald-900',
    icon: <CheckCircle2 className="h-5 w-5 text-[#10B981] shrink-0" />,
  },
  warning: {
    container: 'bg-[#FFFBEB] border-[#FDE68A] text-amber-950',
    icon: <AlertTriangle className="h-5 w-5 text-[#F59E0B] shrink-0" />,
  },
  error: {
    container: 'bg-[#FFF1F2] border-[#FECDD3] text-rose-950',
    icon: <XCircle className="h-5 w-5 text-[#E11D48] shrink-0" />,
  },
  info: {
    container: 'bg-[#EEF2FF] border-[#C7D2FE] text-indigo-950',
    icon: <Info className="h-5 w-5 text-[#4F46E5] shrink-0" />,
  },
};

export const ToastContainer: React.FC = () => {
  const { toasts, dismissToast } = useToast();

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="no-print fixed bottom-5 right-5 z-50 flex w-full max-w-sm flex-col gap-2.5 px-4 sm:px-0"
    >
      {toasts.map((toast) => {
        const cfg = STYLE_MAP[toast.type];
        return (
          <div
            key={toast.id}
            className={`flex items-start gap-3 rounded-lg border p-3.5 shadow-sm transition-all ${cfg.container}`}
          >
            <div className="mt-0.5">{cfg.icon}</div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold leading-snug">{toast.title}</p>
              {toast.message && (
                <p className="mt-0.5 text-xs leading-relaxed opacity-90">
                  {toast.message}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Tutup notifikasi"
              className="rounded p-1 opacity-70 transition-opacity hover:opacity-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
