import { isPharmacyOrAdmin } from '../constants/rolesAndPermissions';
import { MALAY_MONTHS } from '../constants/sopDefaults';
import type {
  MonthlyRetenSubmission,
  MtmsDatabase,
  RetenTier,
  UserRole,
} from '../types';
import { diffCalendarDays, getTodayIsoDate } from './dateFormatters';

export interface RetenMilestoneStatus {
  tier: RetenTier;
  agencyLabel: string;
  deadlineDay: number;
  deadlineIso: string;
  daysRemaining: number;
  submitted: boolean;
  submittedAt?: string;
  submittedBy?: string;
}

export interface RetenDeadlineAlertEvaluation {
  periodKey: string; // e.g. '2026-11'
  targetYear: number;
  targetMonth: number; // 1-12
  periodLabel: string; // e.g. 'November 2026'
  submissionRecord: MonthlyRetenSubmission | null;
  milestones: RetenMilestoneStatus[];
  nextPendingMilestone: RetenMilestoneStatus | null;
  allSubmitted: boolean;
  shouldNotifyPopup: boolean;
  urgencyLevel: 'overdue' | 'due_today' | 'approaching' | 'completed' | 'upcoming';
  headline: string;
  summaryMessage: string;
}

export function getPreviousMonthPeriod(todayIso: string): {
  year: number;
  month: number;
  periodKey: string;
  periodLabel: string;
} {
  const curYear = Number(todayIso.slice(0, 4));
  const curMonth = Number(todayIso.slice(5, 7)); // 1-12
  const targetYear = curMonth === 1 ? curYear - 1 : curYear;
  const targetMonth = curMonth === 1 ? 12 : curMonth - 1;
  const periodKey = `${targetYear}-${String(targetMonth).padStart(2, '0')}`;
  const periodLabel = `${MALAY_MONTHS[targetMonth - 1]} ${targetYear}`;
  return { year: targetYear, month: targetMonth, periodKey, periodLabel };
}

export function evaluateMonthlyRetenDeadline(
  db: MtmsDatabase,
  userRole?: UserRole,
  todayIso = getTodayIsoDate(),
): RetenDeadlineAlertEvaluation {
  const { year, month, periodKey, periodLabel } =
    getPreviousMonthPeriod(todayIso);

  const curYear = Number(todayIso.slice(0, 4));
  const curMonth = Number(todayIso.slice(5, 7));
  const curYm = `${curYear}-${String(curMonth).padStart(2, '0')}`;
  const dayOfMonth = Number(todayIso.slice(8, 10));

  const submission =
    (db.monthlyRetenSubmissions || []).find(
      (s) => s.periodKey === periodKey,
    ) || null;

  const specs: Array<{
    tier: RetenTier;
    agencyLabel: string;
    deadlineDay: number;
    submittedAt?: string;
    submittedBy?: string;
  }> = [
    {
      tier: 'PKD',
      agencyLabel: 'Pejabat Kesihatan Daerah (PKD)',
      deadlineDay: 5,
      submittedAt: submission?.pkdSubmittedAt,
      submittedBy: submission?.pkdSubmittedBy,
    },
    {
      tier: 'JKN',
      agencyLabel: 'Jabatan Kesihatan Negeri (JKN)',
      deadlineDay: 10,
      submittedAt: submission?.jknSubmittedAt,
      submittedBy: submission?.jknSubmittedBy,
    },
    {
      tier: 'KKM',
      agencyLabel: 'Kementerian Kesihatan Malaysia (KKM)',
      deadlineDay: 15,
      submittedAt: submission?.kkmSubmittedAt,
      submittedBy: submission?.kkmSubmittedBy,
    },
  ];

  const milestones: RetenMilestoneStatus[] = specs.map((spec) => {
    const deadlineIso = `${curYm}-${String(spec.deadlineDay).padStart(2, '0')}`;
    const daysRemaining = diffCalendarDays(deadlineIso, todayIso);
    return {
      tier: spec.tier,
      agencyLabel: spec.agencyLabel,
      deadlineDay: spec.deadlineDay,
      deadlineIso,
      daysRemaining,
      submitted: Boolean(spec.submittedAt),
      submittedAt: spec.submittedAt,
      submittedBy: spec.submittedBy,
    };
  });

  const nextPendingMilestone = milestones.find((m) => !m.submitted) || null;
  const allSubmitted = nextPendingMilestone === null;

  const roleEligible = isPharmacyOrAdmin(userRole);

  if (allSubmitted) {
    return {
      periodKey,
      targetYear: year,
      targetMonth: month,
      periodLabel,
      submissionRecord: submission,
      milestones,
      nextPendingMilestone: null,
      allSubmitted: true,
      shouldNotifyPopup: false,
      urgencyLevel: 'completed',
      headline: `Reten Bulanan ${periodLabel} Lengkap Dihantar`,
      summaryMessage:
        'Semua peringkat penghantaran reten (PKD, JKN & KKM) bagi bulan tersebut telah direkodkan.',
    };
  }

  const daysLeft = nextPendingMilestone.daysRemaining;
  const inSubmissionWindow = dayOfMonth >= 1 && dayOfMonth <= 20;
  const isApproachingOrDue = daysLeft <= 4 && inSubmissionWindow;

  let urgencyLevel: RetenDeadlineAlertEvaluation['urgencyLevel'] = 'upcoming';
  let headline = `Reten Bulanan ${periodLabel} (${nextPendingMilestone.tier} <${nextPendingMilestone.deadlineDay}hb)`;
  let summaryMessage = `Tarikh akhir penghantaran reten ${periodLabel} ke ${nextPendingMilestone.agencyLabel} ialah pada ${nextPendingMilestone.deadlineDay} haribulan.`;

  if (daysLeft < 0) {
    urgencyLevel = 'overdue';
    headline = `TERTUNGGAK: Reten ${periodLabel} ke ${nextPendingMilestone.tier}`;
    summaryMessage = `Tarikh akhir ${nextPendingMilestone.tier} (${nextPendingMilestone.deadlineDay} haribulan) telah melepasi ${Math.abs(daysLeft)} hari. Sila jana Lampiran 24A & 24B dan sahkan penghantaran segera.`;
  } else if (daysLeft === 0) {
    urgencyLevel = 'due_today';
    headline = `HARI INI TAMAT TEMPOH: Reten ${periodLabel} (${nextPendingMilestone.tier})`;
    summaryMessage = `Hari ini adalah tarikh akhir penghantaran Reten Bulanan ${periodLabel} ke ${nextPendingMilestone.agencyLabel} (<${nextPendingMilestone.deadlineDay}hb).`;
  } else if (daysLeft <= 4) {
    urgencyLevel = 'approaching';
    headline = `Amaran Tarikh Akhir Reten ${periodLabel}: ${daysLeft} Hari Lagi (${nextPendingMilestone.tier})`;
    summaryMessage = `Tarikh akhir penghantaran Reten Bulanan ${periodLabel} ke ${nextPendingMilestone.agencyLabel} tinggal ${daysLeft} hari lagi (${nextPendingMilestone.deadlineDay}hb).`;
  }

  return {
    periodKey,
    targetYear: year,
    targetMonth: month,
    periodLabel,
    submissionRecord: submission,
    milestones,
    nextPendingMilestone,
    allSubmitted: false,
    shouldNotifyPopup: roleEligible && isApproachingOrDue,
    urgencyLevel,
    headline,
    summaryMessage,
  };
}
