import React from 'react';
import { AlertTriangle, CheckCircle2, ShieldAlert } from 'lucide-react';
import type { MissedDoseEvaluation } from '../../types';

interface MissedDoseGuardrailBannerProps {
  evaluation: MissedDoseEvaluation;
  alreadyDispensedToday: boolean;
  prescriptionExpired: boolean;
  onlyBlocking?: boolean;
}

export const MissedDoseGuardrailBanner: React.FC<
  MissedDoseGuardrailBannerProps
> = ({
  evaluation,
  alreadyDispensedToday,
  prescriptionExpired,
  onlyBlocking = false,
}) => {
  if (prescriptionExpired) {
    return (
      <div className="rounded-xl border border-rose-200 bg-[#FFF1F2] p-4 text-rose-950">
        <div className="flex items-start gap-3">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-[#E11D48]" />
          <div>
            <p className="text-sm font-semibold">
              Sekatan Preskripsi: Preskripsi Aktif Telah Tamat Tempoh
            </p>
            <p className="mt-1 text-xs leading-relaxed text-rose-800">
              Pendispensan DOT dikunci sehingga Pegawai Perubatan memperbaharui preskripsi di modul Daftar Pesakit.
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (alreadyDispensedToday) {
    return (
      <div className="rounded-xl border border-indigo-200 bg-[#EEF2FF] p-4 text-indigo-950">
        <div className="flex items-start gap-3">
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#4F46E5]" />
          <div>
            <p className="text-sm font-semibold">
              Dos DOT Hari Ini Telah Didispens
            </p>
            <p className="mt-1 text-xs leading-relaxed text-indigo-800">
              Pendispensan berganda pada hari kalendar yang sama disekat secara automatik bagi mengelakkan kesilapan dos.
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (evaluation.severity === 'safe') {
    if (onlyBlocking) return null;
    return (
      <div className="rounded-xl border border-emerald-200 bg-[#ECFDF5] p-4 text-emerald-950">
        <div className="flex items-start gap-3">
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#10B981]" />
          <div>
            <p className="text-sm font-semibold">{evaluation.title}</p>
            <p className="mt-1 text-xs leading-relaxed text-emerald-800">
              {evaluation.message}
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (evaluation.severity === 'warning') {
    return (
      <div className="rounded-xl border border-amber-200 bg-[#FFFBEB] p-4 text-amber-950">
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#F59E0B]" />
          <div>
            <p className="text-sm font-semibold">{evaluation.title}</p>
            <p className="mt-1 text-xs leading-relaxed text-amber-900">
              {evaluation.message}
            </p>
            <p className="mt-1.5 text-[11px] font-medium text-amber-800">
              {evaluation.sopReference}
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-rose-200 bg-[#FFF1F2] p-4 text-rose-950">
      <div className="flex items-start gap-3">
        <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-[#E11D48]" />
        <div>
          <p className="text-sm font-semibold">{evaluation.title}</p>
          <p className="mt-1 text-xs leading-relaxed text-rose-900">
            {evaluation.message}
          </p>
          <p className="mt-1.5 text-[11px] font-medium text-rose-800">
            {evaluation.sopReference}
          </p>
        </div>
      </div>
    </div>
  );
};
