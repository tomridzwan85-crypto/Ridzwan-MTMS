import React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Clock,
  FileBarChart2,
  X,
} from 'lucide-react';
import type { RetenTier } from '../../types';
import { formatShortDate, formatTimestampMY } from '../../utils/dateFormatters';
import type { RetenDeadlineAlertEvaluation } from '../../utils/retenDeadline';

interface RetenDeadlineAlertModalProps {
  open: boolean;
  alert: RetenDeadlineAlertEvaluation;
  onClose: () => void;
  onOpenReports: () => void;
  onConfirmTierSubmitted?: (tier: RetenTier) => void;
}

export const RetenDeadlineAlertModal: React.FC<RetenDeadlineAlertModalProps> = ({
  open,
  alert,
  onClose,
  onOpenReports,
  onConfirmTierSubmitted,
}) => {
  if (!open) return null;

  const isOverdue = alert.urgencyLevel === 'overdue';
  const isDueToday = alert.urgencyLevel === 'due_today';

  const headerAccentClass = isOverdue
    ? 'border-rose-200 bg-rose-50 text-rose-900'
    : 'border-amber-200 bg-amber-50 text-amber-950';

  const iconWrapClass = isOverdue
    ? 'bg-rose-100 text-[#E11D48]'
    : 'bg-amber-100 text-[#D97706]';

  const statusTagLabel = isOverdue
    ? 'TERTUNGGAK'
    : isDueToday
      ? 'TARIKH AKHIR HARI INI'
      : 'MENDEKATI TARIKH AKHIR';

  const statusTagClass = isOverdue
    ? 'border-rose-300 bg-white text-[#E11D48]'
    : 'border-amber-300 bg-white text-[#B45309]';

  return (
    <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="reten-alert-modal-title"
        className="w-full max-w-xl overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-xl"
      >
        <div
          className={`flex items-start justify-between gap-3 border-b px-6 py-4 ${headerAccentClass}`}
        >
          <div className="flex items-start gap-3">
            <div className={`rounded-lg p-2.5 shrink-0 ${iconWrapClass}`}>
              {isOverdue ? (
                <AlertTriangle className="h-5 w-5" />
              ) : (
                <CalendarClock className="h-5 w-5" />
              )}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center rounded border px-2 py-0.5 text-[10px] font-bold tracking-wide uppercase ${statusTagClass}`}
                >
                  {statusTagLabel}
                </span>
                <span className="font-mono-tabular text-xs font-semibold opacity-80">
                  Lampiran 24A &amp; 24B · {alert.periodLabel}
                </span>
              </div>
              <h2
                id="reten-alert-modal-title"
                className="mt-1.5 font-display text-base font-bold text-slate-900"
              >
                {alert.headline}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup amaran reten"
            className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-white/80 hover:text-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-6">
          <p className="text-sm leading-relaxed text-slate-700">
            {alert.summaryMessage}
          </p>

          <div className="rounded-lg border border-[#E2E8F0] bg-slate-50/70">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-4 py-2.5">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                Jadual Penghantaran Reten ({alert.periodLabel})
              </span>
              <span className="text-[11px] font-medium text-slate-500">
                SOP Methadone KKM
              </span>
            </div>

            <div className="divide-y divide-[#E2E8F0]">
              {alert.milestones.map((m) => {
                const isNext =
                  alert.nextPendingMilestone?.tier === m.tier && !m.submitted;
                const rowOverdue = !m.submitted && m.daysRemaining < 0;
                const rowDueToday = !m.submitted && m.daysRemaining === 0;

                return (
                  <div
                    key={m.tier}
                    className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3 ${
                      isNext ? 'bg-white' : ''
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {m.submitted ? (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-[#16A34A]" />
                      ) : rowOverdue ? (
                        <AlertTriangle className="h-4 w-4 shrink-0 text-[#E11D48]" />
                      ) : (
                        <Clock
                          className={`h-4 w-4 shrink-0 ${
                            rowDueToday || m.daysRemaining <= 4
                              ? 'text-[#D97706]'
                              : 'text-slate-400'
                          }`}
                        />
                      )}
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900">
                          {m.tier} — {m.agencyLabel}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-500 font-mono-tabular">
                          Tarikh Akhir: {formatShortDate(m.deadlineIso)} (&lt;
                          {m.deadlineDay}hb)
                          {m.submitted && m.submittedAt
                            ? ` · Disahkan ${formatTimestampMY(m.submittedAt)}${
                                m.submittedBy ? ` (${m.submittedBy})` : ''
                              }`
                            : ''}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {m.submitted ? (
                        <span className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-[#16A34A]">
                          Selesai Dihantar
                        </span>
                      ) : rowOverdue ? (
                        <span className="inline-flex items-center rounded border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-mono-tabular font-semibold text-[#E11D48]">
                          Tertunggak {Math.abs(m.daysRemaining)} hari
                        </span>
                      ) : rowDueToday ? (
                        <span className="inline-flex items-center rounded border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-[#B45309]">
                          Hari Ini
                        </span>
                      ) : (
                        <span className="inline-flex items-center rounded border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-mono-tabular font-medium text-slate-700">
                          {m.daysRemaining} hari lagi
                        </span>
                      )}

                      {!m.submitted && isNext && onConfirmTierSubmitted && (
                        <button
                          type="button"
                          onClick={() => onConfirmTierSubmitted(m.tier)}
                          className="whitespace-nowrap rounded-md border border-emerald-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0F766E] transition-colors hover:bg-emerald-50"
                        >
                          Tanda Dihantar
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-4 py-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
            >
              Ingatkan Nanti
            </button>

            <button
              type="button"
              onClick={onOpenReports}
              className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-[#0F766E] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#115E59]"
            >
              <FileBarChart2 className="h-4 w-4" />
              <span>Buka Modul Laporan (Reten 24A/24B)</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
