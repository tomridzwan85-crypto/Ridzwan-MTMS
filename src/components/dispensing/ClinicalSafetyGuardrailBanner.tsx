import React from 'react';
import { Activity, AlertTriangle, ShieldAlert, ShieldCheck } from 'lucide-react';
import type { ClinicalSafetyEvaluation } from '../../utils/clinicalGuardrails';

interface ClinicalSafetyGuardrailBannerProps {
  evaluation: ClinicalSafetyEvaluation;
  approvedOverrideBy?: string;
  approvedOverrideReason?: string;
  onOpenOverrideModal?: () => void;
  onlyBlocking?: boolean;
}

export const ClinicalSafetyGuardrailBanner: React.FC<
  ClinicalSafetyGuardrailBannerProps
> = ({
  evaluation,
  approvedOverrideBy,
  approvedOverrideReason,
  onOpenOverrideModal,
  onlyBlocking = false,
}) => {
  const isCritical = evaluation.hasCriticalBlock;
  const visibleAlerts = onlyBlocking
    ? evaluation.alerts.filter((a) => a.severity === 'critical')
    : evaluation.alerts;

  if (visibleAlerts.length === 0 || (onlyBlocking && !isCritical)) {
    return null;
  }

  const overrideAuthorized = Boolean(approvedOverrideBy && approvedOverrideReason);

  return (
    <div
      className={`no-print rounded-xl border p-4 space-y-2.5 ${
        overrideAuthorized
          ? 'border-emerald-300 bg-[#ECFDF5] text-emerald-950'
          : isCritical
            ? 'border-rose-300 bg-[#FFF1F2] text-rose-950'
            : 'border-amber-300 bg-[#FFFBEB] text-amber-950'
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-start gap-2.5">
          {overrideAuthorized ? (
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
          ) : isCritical ? (
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-[#E11D48]" />
          ) : (
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
          )}
          <div>
            <p className="text-xs font-bold uppercase tracking-wide">
              {overrideAuthorized
                ? `Pengesahan Klinikal MO Diterima (${approvedOverrideBy})`
                : isCritical
                  ? 'Sekatan Keselamatan Klinikal (LFT / EKG QTc) — Perlu Pengesahan MO'
                  : 'Amaran Pemantauan Klinikal (LFT / EKG QTc)'}
            </p>
            {overrideAuthorized && (
              <p className="mt-0.5 text-xs text-emerald-900">
                Justifikasi klinikal direkodkan: <strong>{approvedOverrideReason}</strong>
              </p>
            )}
          </div>
        </div>

        {isCritical && !overrideAuthorized && onOpenOverrideModal && (
          <button
            type="button"
            onClick={onOpenOverrideModal}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#E11D48] px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
          >
            <Activity className="h-3.5 w-3.5" />
            <span>Pengesahan Klinikal MO</span>
          </button>
        )}
      </div>

      <div className="space-y-1.5">
        {visibleAlerts.map((alert) => (
          <div
            key={alert.id}
            className="rounded-lg border border-slate-200/80 bg-white/90 px-3 py-2 text-xs text-slate-800"
          >
            <p
              className={`font-semibold ${
                alert.severity === 'critical' ? 'text-[#E11D48]' : 'text-amber-800'
              }`}
            >
              [{alert.category}] {alert.title}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-600">{alert.message}</p>
          </div>
        ))}
      </div>
    </div>
  );
};
