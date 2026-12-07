import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Info,
  ShieldAlert,
} from 'lucide-react';

export type StatusTone = 'success' | 'warning' | 'danger' | 'info' | 'neutral';

interface StatusBadgeProps {
  tone: StatusTone;
  label: string;
  showIcon?: boolean;
}

const TONE_STYLES: Record<StatusTone, string> = {
  success: 'bg-[#ECFDF5] text-emerald-800 border-emerald-200',
  warning: 'bg-[#FFFBEB] text-amber-800 border-amber-200',
  danger: 'bg-[#FFF1F2] text-rose-800 border-rose-200',
  info: 'bg-[#EEF2FF] text-indigo-800 border-indigo-200',
  neutral: 'bg-slate-100 text-slate-700 border-slate-200',
};

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  tone,
  label,
  showIcon = true,
}) => {
  const icon =
    tone === 'success' ? (
      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#10B981]" />
    ) : tone === 'warning' ? (
      <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#F59E0B]" />
    ) : tone === 'danger' ? (
      <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-[#E11D48]" />
    ) : tone === 'info' ? (
      <Info className="h-3.5 w-3.5 shrink-0 text-[#4F46E5]" />
    ) : (
      <Clock className="h-3.5 w-3.5 shrink-0 text-slate-500" />
    );

  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border px-2 py-0.5 text-xs font-medium ${TONE_STYLES[tone]}`}
    >
      {showIcon && icon}
      <span>{label}</span>
    </span>
  );
};
