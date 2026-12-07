import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  FileBarChart2,
  FolderOpen,
  HelpCircle,
  Settings,
  UserPlus,
  Wrench,
} from 'lucide-react';
import { StatusBadge } from '../components/common/StatusBadge';
import { MonthlyTreatmentCalendar } from '../components/dashboard/MonthlyTreatmentCalendar';
import { TodaysDispensingQueue } from '../components/dashboard/TodaysDispensingQueue';
import { isPharmacyOrAdmin } from '../constants/rolesAndPermissions';
import { useAppContext, type DispensiTabId } from '../context/AppContext';
import { useAuth } from '../hooks/useAuth';
import { useFacilitySettings } from '../hooks/useFacilitySettings';
import { useToast } from '../hooks/useToast';
import { loadComprehensiveDemoData } from '../services/backupService';
import { getCurrentLedgerBalanceMl } from '../services/ledgerService';
import { markMonthlyRetenSubmitted } from '../services/reportsService';
import type { AppPageId, RetenTier } from '../types';
import {
  diffCalendarDays,
  formatShortDate,
  getTodayIsoDate,
} from '../utils/dateFormatters';
import { evaluatePatientDbbEligibility } from '../utils/dbbEligibility';
import { computePhaseScheduleSync } from '../utils/phaseScheduleSync';
import { evaluateMonthlyRetenDeadline } from '../utils/retenDeadline';
import {
  getPatientAttentionFlags,
  hasDispensedDotToday,
} from '../utils/sopGuardrails';
import {
  getDailyAttendanceOverview,
  resolvePatientDbbCycleBottles,
} from '../utils/treatmentCalendar';

type FilingFolderId = 'fail_01' | 'fail_02' | 'fail_03' | 'fail_04';

interface SubCategoryItem {
  code: string;
  label: string;
  meta: string;
  actionPage?: AppPageId;
  dispensiTab?: DispensiTabId;
  targetFolder?: FilingFolderId;
}

export const DashboardPage: React.FC = () => {
  const {
    db,
    updateDb,
    setActivePage,
    openDispensi,
    openReports,
    openSettings,
    openReference,
  } = useAppContext();
  const { session, permissions } = useAuth();
  const { sopConfig } = useFacilitySettings();
  const { showToast } = useToast();

  const [activeFolder, setActiveFolder] = useState<FilingFolderId>('fail_01');

  const pendingAdminAccountTasks = useMemo(
    () =>
      permissions.canAccessSettings
        ? (db.staffAccountRequests || []).filter(
            (r) => r.status === 'Menunggu Kelulusan',
          )
        : [],
    [db.staffAccountRequests, permissions.canAccessSettings],
  );

  const pendingAdminReferrals = useMemo(
    () =>
      permissions.canAccessSettings
        ? (db.adminReferrals || []).filter(
            (r) => r.status === 'Menunggu Admin',
          )
        : [],
    [db.adminReferrals, permissions.canAccessSettings],
  );

  const totalPendingAdminTasks =
    pendingAdminAccountTasks.length + pendingAdminReferrals.length;

  const today = getTodayIsoDate();
  const dayOfMonth = Number(today.slice(8, 10));
  const retenEval = useMemo(
    () => evaluateMonthlyRetenDeadline(db, session?.role, today),
    [db, session?.role, today],
  );
  const showMonthlyReportReminder =
    !retenEval.allSubmitted &&
    dayOfMonth >= 1 &&
    dayOfMonth <= 20 &&
    ((retenEval.nextPendingMilestone &&
      retenEval.nextPendingMilestone.daysRemaining <= 4) ||
      dayOfMonth <= 5);

  const canQuickConfirmReten = isPharmacyOrAdmin(session?.role);
  const hasImmediateTasks =
    pendingAdminAccountTasks.length > 0 ||
    pendingAdminReferrals.length > 0 ||
    showMonthlyReportReminder;

  const handleQuickMarkRetenSubmitted = (tier: RetenTier) => {
    try {
      updateDb((prev) =>
        markMonthlyRetenSubmitted(prev, session, {
          year: retenEval.targetYear,
          month: retenEval.targetMonth,
          tier,
          submitted: true,
        }),
      );
    } catch (err) {
      showToast(
        'error',
        'Gagal Mengesahkan Reten',
        err instanceof Error
          ? err.message
          : 'Tidak dapat mengesahkan penghantaran reten.',
      );
    }
  };

  const activePatients = useMemo(
    () => db.patients.filter((p) => p.status === 'Aktif'),
    [db.patients],
  );

  const dailyOverview = useMemo(
    () => getDailyAttendanceOverview(db, today, today),
    [db, today],
  );

  const dotTodayCount = dailyOverview.attendedCount;
  const expectedTodayCount = dailyOverview.expectedCount;
  const dbbCoveredTodayCount = dailyOverview.dbbTakeHomeCount;
  const pendingDotPatients = useMemo(
    () =>
      activePatients.filter(
        (p) =>
          dailyOverview.expectedPatientIds.has(p.id) &&
          !dailyOverview.attendedPatientIds.has(p.id),
      ),
    [activePatients, dailyOverview],
  );

  const attentionList = useMemo(
    () =>
      activePatients
        .map((patient) => ({
          patient,
          flags: getPatientAttentionFlags(
            patient,
            db.dispensingRecords,
            sopConfig.ekgThresholdMg,
            today,
          ),
        }))
        .filter((item) => item.flags.needsAttention),
    [activePatients, db.dispensingRecords, sopConfig.ekgThresholdMg, today],
  );

  const missed3PlusCount = attentionList.filter(
    (a) => a.flags.missedDays >= 3,
  ).length;

  const expiringOrExpiredCount = attentionList.filter(
    (a) => a.flags.expired || a.flags.expiringSoon,
  ).length;

  const currentLedgerMl = useMemo(
    () => getCurrentLedgerBalanceMl(db.psychotropicLedger),
    [db.psychotropicLedger],
  );

  const dbbSummaryRows = useMemo(
    () =>
      activePatients.map((patient) => ({
        patient,
        eval: evaluatePatientDbbEligibility(
          patient,
          db.dispensingRecords,
          db.urineTests,
          today,
        ),
      })),
    [activePatients, db.dispensingRecords, db.urineTests, today],
  );

  const dbbEligibleCount = dbbSummaryRows.filter(
    (r) =>
      (r.patient.dbbAssessment?.eligible && r.eval.isEligibleByLaw) ||
      Boolean(r.eval.activeBypass),
  ).length;

  const splitAndTcaPatients = useMemo(
    () =>
      activePatients.filter(
        (p) =>
          p.defaultRegimen === 'Split Dose' ||
          p.defaultRegimen === 'Request Due to TCA other agency' ||
          Boolean(p.splitMorningMg),
      ),
    [activePatients],
  );

  // Screening & follow-up due tasks today
  const screeningTasks = useMemo(
    () =>
      activePatients.flatMap((patient) => {
        const tasks: {
          id: string;
          patientName: string;
          methadoneId: string;
          taskLabel: string;
          dueInfo: string;
          tone: 'warning' | 'danger' | 'info';
        }[] = [];

        const sync = computePhaseScheduleSync(
          patient,
          db.clinicalAssessments,
          db.urineTests,
          today,
        );

        if (sync.nextUrineDueDate <= today) {
          tasks.push({
            id: `urn_${patient.id}`,
            patientName: patient.fullName,
            methadoneId: patient.methadoneId,
            taskLabel: `Ujian Urin 5-Strip (${sync.urineScheduleType})`,
            dueInfo: `Tarikh perlu: ${formatShortDate(sync.nextUrineDueDate)}`,
            tone: 'warning',
          });
        }

        if (sync.nextDoctorDueDate <= today) {
          tasks.push({
            id: `doc_${patient.id}`,
            patientName: patient.fullName,
            methadoneId: patient.methadoneId,
            taskLabel: 'Susulan Klinikal Pegawai Perubatan',
            dueInfo: `Jadual: ${sync.doctorCadenceLabel}`,
            tone: 'info',
          });
        }

        if (sync.phaseMismatch) {
          tasks.push({
            id: `phs_${patient.id}`,
            patientName: patient.fullName,
            methadoneId: patient.methadoneId,
            taskLabel: `Segerak Fasa (${sync.currentPhase} → ${sync.suggestedPhase})`,
            dueInfo: `Minggu ${sync.treatmentWeek}`,
            tone: 'info',
          });
        }

        if (patient.activePrescription.doseMg > sopConfig.ekgThresholdMg) {
          const latestEkg = db.ekgRecords
            .filter((e) => e.patientId === patient.id)
            .sort((a, b) => b.testDate.localeCompare(a.testDate))[0];
          const ekgOverdue =
            !latestEkg || diffCalendarDays(today, latestEkg.testDate) > 365;
          if (ekgOverdue) {
            tasks.push({
              id: `ekg_${patient.id}`,
              patientName: patient.fullName,
              methadoneId: patient.methadoneId,
              taskLabel: `Wajib EKG Tahunan (Dos ${patient.activePrescription.doseMg} mg)`,
              dueInfo: latestEkg
                ? `Terakhir: ${formatShortDate(latestEkg.testDate)}`
                : 'Tiada rekod EKG',
              tone: 'danger',
            });
          }
        }

        return tasks;
      }),
    [
      activePatients,
      db.clinicalAssessments,
      db.urineTests,
      db.ekgRecords,
      sopConfig.ekgThresholdMg,
      today,
    ],
  );

  const phaseCounts = useMemo(() => {
    const counts = { Induksi: 0, Pentitratan: 0, Pengekalan: 0 };
    for (const p of activePatients) {
      counts[p.phase] += 1;
    }
    return counts;
  }, [activePatients]);

  const handleLoadDemo = () => {
    updateDb((prev) => loadComprehensiveDemoData(prev, session));
    showToast(
      'success',
      'Data Demo KKM Dimuatkan',
      '6 pesakit aktif, jadual rawatan, rekod saringan dan lejar psikotropik telah tersedia.',
    );
  };

  const filingFolders: {
    id: FilingFolderId;
    code: string;
    title: string;
    subtitle: string;
    badgeCount: string;
    subCategories: SubCategoryItem[];
  }[] = [
    {
      id: 'fail_01',
      code: 'Fail 01',
      title: 'Kalendar Rawatan',
      subtitle: 'Jadual Bulanan',
      badgeCount: `${activePatients.length} aktif`,
      subCategories: [
        {
          code: '1.1',
          label: 'Kalendar Rawatan Bulanan',
          meta: 'DOT, DBB & Split Dose',
        },
        {
          code: '1.2',
          label: 'Senarai Harian',
          meta: 'Panel tarikh dipilih',
        },
        {
          code: '1.3',
          label: 'Rujukan & Aliran Kerja',
          meta: 'Panduan sistem',
          actionPage: 'reference',
        },
      ],
    },
    {
      id: 'fail_02',
      code: 'Fail 02',
      title: 'Pendispensan',
      subtitle: 'DOT, DBB & Split Dose',
      badgeCount: `${dotTodayCount}/${expectedTodayCount}`,
      subCategories: [
        {
          code: '2.1',
          label: 'Kaunter Dispensi Harian',
          meta: `${pendingDotPatients.length} menunggu`,
          actionPage: 'dispensi',
          dispensiTab: 'kaunter',
        },
        {
          code: '2.2',
          label: 'Bekalan DBB, Label & Lamp. 12',
          meta: `${dbbEligibleCount} layak`,
          actionPage: 'dispensi',
          dispensiTab: 'kelayakan',
        },
        {
          code: '2.3',
          label: 'Split Dose & TCA',
          meta: `${splitAndTcaPatients.length} kes`,
          actionPage: 'dispensi',
          dispensiTab: 'kaunter',
        },
      ],
    },
    {
      id: 'fail_03',
      code: 'Fail 03',
      title: 'Pesakit & Saringan',
      subtitle: 'Amaran & Makmal',
      badgeCount: `${attentionList.length + screeningTasks.length} kes`,
      subCategories: [
        {
          code: '3.1',
          label: 'Amaran Dos',
          meta: `${attentionList.length} semakan`,
          actionPage: 'dispensi',
          dispensiTab: 'kaunter',
        },
        {
          code: '3.2',
          label: 'Saringan & Susulan MO',
          meta: `${screeningTasks.length} tugasan`,
          actionPage: 'screening',
        },
        {
          code: '3.3',
          label: 'Daftar Pesakit',
          meta: `${db.patients.length} berdaftar`,
          actionPage: 'patients',
        },
      ],
    },
    {
      id: 'fail_04',
      code: 'Fail 04',
      title: 'Lejar & Pelaporan',
      subtitle: 'Stok & Reten KKM',
      badgeCount: `${currentLedgerMl} ml`,
      subCategories: [
        {
          code: '4.1',
          label: 'Lejar Psikotropik',
          meta: `${currentLedgerMl} ml`,
          actionPage: 'ledger',
        },
        {
          code: '4.2',
          label: 'Laporan Harian & Reten',
          meta: 'PDF & Excel',
          actionPage: 'reports',
        },
        {
          code: '4.3',
          label: 'Dokumen & Insiden',
          meta: `${db.officialDocumentLogs.length} dokumen`,
          actionPage: 'reports',
        },
        ...(permissions.canAccessSettings
          ? [
              {
                code: '4.4',
                label: 'Tetapan Sistem & Task Admin',
                meta:
                  totalPendingAdminTasks > 0
                    ? `${totalPendingAdminTasks} tugasan baru`
                    : 'Admin',
                actionPage: 'settings' as AppPageId,
              },
            ]
          : []),
      ],
    },
  ];

  const currentFolderObj =
    filingFolders.find((f) => f.id === activeFolder) || filingFolders[0];

  return (
    <div className="space-y-5">
      {/* TINDAKAN & TUGASAN SEGERA (HANYA DIPAPARKAN JIKA ADA TUGASAN AKTIF) */}
      {hasImmediateTasks && (
        <section className="rounded-xl border border-[#E2E8F0] bg-white">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] bg-slate-50/70 px-5 py-2.5">
            <span className="font-display text-xs font-bold uppercase tracking-wide text-slate-700">
              Tindakan &amp; Tugasan Segera
            </span>
            <span className="text-[11px] text-slate-500">
              Hilang automatik selepas tugasan diselesaikan
            </span>
          </div>

          <div className="divide-y divide-[#E2E8F0]">
            {pendingAdminAccountTasks.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                <div className="flex items-center gap-3 min-w-0">
                  <ClipboardCheck className="h-4 w-4 shrink-0 text-[#D97706]" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900">
                      Kelulusan Akaun &amp; Reset Staf (
                      <span className="font-mono-tabular">
                        {pendingAdminAccountTasks.length}
                      </span>
                      )
                    </p>
                    <p className="truncate text-[11px] text-slate-500">
                      {pendingAdminAccountTasks
                        .slice(0, 3)
                        .map((r) => `${r.fullName} (${r.role})`)
                        .join(' · ')}
                      {pendingAdminAccountTasks.length > 3
                        ? ` · +${pendingAdminAccountTasks.length - 3} lagi`
                        : ''}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => openSettings('staf')}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#0F766E] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#115E59]"
                >
                  <ClipboardCheck className="h-3.5 w-3.5" />
                  <span>Semak Task</span>
                </button>
              </div>
            )}

            {pendingAdminReferrals.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                <div className="flex items-center gap-3 min-w-0">
                  <Wrench className="h-4 w-4 shrink-0 text-[#B45309]" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900">
                      Rujukan Penyesuaian Admin (
                      <span className="font-mono-tabular">
                        {pendingAdminReferrals.length}
                      </span>
                      )
                    </p>
                    <p className="truncate text-[11px] text-slate-500">
                      {pendingAdminReferrals
                        .slice(0, 2)
                        .map((r) => `${r.category} · ${r.reportedByName}`)
                        .join(' · ')}
                      {pendingAdminReferrals.length > 2
                        ? ` · +${pendingAdminReferrals.length - 2} lagi`
                        : ''}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => openReference('admin')}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F766E] hover:bg-slate-50"
                >
                  <Wrench className="h-3.5 w-3.5" />
                  <span>Semak Rujukan</span>
                </button>
              </div>
            )}

            {showMonthlyReportReminder && retenEval.nextPendingMilestone && (
              <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                <div className="flex items-center gap-3 min-w-0">
                  {retenEval.urgencyLevel === 'overdue' ? (
                    <AlertTriangle className="h-4 w-4 shrink-0 text-[#E11D48]" />
                  ) : (
                    <CalendarClock className="h-4 w-4 shrink-0 text-[#D97706]" />
                  )}
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900">
                      {retenEval.headline}
                    </p>
                    <p className="truncate text-[11px] text-slate-500">
                      {retenEval.summaryMessage}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      openReports('reten', {
                        year: retenEval.targetYear,
                        month: retenEval.targetMonth,
                      })
                    }
                    className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <FileBarChart2 className="h-3.5 w-3.5 text-[#0F766E]" />
                    <span>Buka Reten</span>
                  </button>
                  {canQuickConfirmReten && (
                    <button
                      type="button"
                      onClick={() =>
                        handleQuickMarkRetenSubmitted(
                          retenEval.nextPendingMilestone!.tier,
                        )
                      }
                      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#0F766E] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#115E59]"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>
                        Tanda {retenEval.nextPendingMilestone.tier} Dihantar
                      </span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* STRUKTUR FAIL INDUK */}
      <section className="rounded-xl border border-[#E2E8F0] bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] px-5 py-3.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <FolderOpen className="h-5 w-5 shrink-0 text-[#0F766E]" />
            <h2 className="font-display text-sm font-bold text-slate-900">
              Struktur Fail Klinikal
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => openDispensi('kaunter')}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#0F766E] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#115E59]"
            >
              <ClipboardCheck className="h-3.5 w-3.5" />
              <span>Kaunter Dispensi</span>
            </button>
            {permissions.canRegisterPatient && (
              <button
                type="button"
                onClick={() => setActivePage('patients')}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
              >
                <UserPlus className="h-3.5 w-3.5 text-[#0F766E]" />
                <span>Daftar Pesakit</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setActivePage('reference')}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <HelpCircle className="h-3.5 w-3.5 text-[#0F766E]" />
              <span>Rujukan &amp; Workflow</span>
            </button>
          </div>
        </div>

        {/* Bar 4 KPI Ringkas */}
        <div className="grid grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-[#E2E8F0] border-b border-[#E2E8F0] lg:grid-cols-4">
          <div className="px-5 py-3">
            <p className="text-[11px] font-medium text-slate-500">
              Pesakit Aktif
            </p>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-mono-tabular text-2xl font-bold text-slate-900">
                {activePatients.length}
              </span>
              <span className="font-mono-tabular text-[11px] text-slate-500">
                / {db.patients.length} berdaftar
              </span>
            </div>
          </div>

          <div className="px-5 py-3">
            <p className="text-[11px] font-medium text-slate-500">
              Selesai DOT Hari Ini
            </p>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-mono-tabular text-2xl font-bold text-[#0F766E]">
                {dotTodayCount}
              </span>
              <span className="font-mono-tabular text-[11px] text-slate-500">
                / {expectedTodayCount} dijadualkan
                {dbbCoveredTodayCount > 0
                  ? ` · ${dbbCoveredTodayCount} liputan DBB`
                  : ''}
              </span>
            </div>
          </div>

          <div className="px-5 py-3">
            <p className="text-[11px] font-medium text-slate-500">
              Amaran Dos (≥ 3 Hari)
            </p>
            <div className="mt-1 flex items-baseline gap-2">
              <span
                className={`font-mono-tabular text-2xl font-bold ${
                  missed3PlusCount > 0 ? 'text-[#E11D48]' : 'text-slate-900'
                }`}
              >
                {missed3PlusCount}
              </span>
              <span className="text-[11px] text-slate-500">
                · {expiringOrExpiredCount} preskripsi semak
              </span>
            </div>
          </div>

          <div className="px-5 py-3">
            <p className="text-[11px] font-medium text-slate-500">
              Baki Lejar Sirap
            </p>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-mono-tabular text-2xl font-bold text-slate-900">
                {currentLedgerMl}
              </span>
              <span className="text-[11px] text-slate-500">
                ml · {screeningTasks.length} tugasan
              </span>
            </div>
          </div>
        </div>

        {/* Folder Tabs: 4 KATEGORI BESAR */}
        <div className="grid grid-cols-1 gap-2 bg-slate-50/70 p-3 sm:grid-cols-2 xl:grid-cols-4 border-b border-[#E2E8F0]">
          {filingFolders.map((folder) => {
            const isActive = activeFolder === folder.id;
            return (
              <button
                key={folder.id}
                type="button"
                onClick={() => setActiveFolder(folder.id)}
                className={`flex flex-col justify-between rounded-lg border px-3.5 py-2.5 text-left transition-colors ${
                  isActive
                    ? 'border-[#0F766E] bg-white ring-1 ring-[#0F766E]'
                    : 'border-[#E2E8F0] bg-slate-50 text-slate-700 hover:bg-white'
                }`}
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span
                    className={`text-[11px] font-bold uppercase tracking-wide ${
                      isActive ? 'text-[#0F766E]' : 'text-slate-500'
                    }`}
                  >
                    {folder.code}
                  </span>
                  <span className="font-mono-tabular text-[11px] font-semibold text-slate-600">
                    {folder.badgeCount}
                  </span>
                </div>
                <p className="mt-1 truncate text-xs font-bold text-slate-900">
                  {folder.title}
                </p>
                <p className="truncate text-[11px] text-slate-500">
                  {folder.subtitle}
                </p>
              </button>
            );
          })}
        </div>

        {/* Index Bar: SUB-KATEGORI DALAM KATEGORI BESAR DIPILIH */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-semibold text-slate-700">
              Sub-Kategori ({currentFolderObj.code}):
            </span>
            {currentFolderObj.subCategories.map((sub) =>
              sub.actionPage ? (
                <button
                  key={sub.code}
                  type="button"
                  onClick={() =>
                    sub.actionPage === 'dispensi'
                      ? openDispensi(sub.dispensiTab || 'kaunter')
                      : setActivePage(sub.actionPage!)
                  }
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-[#E2E8F0] bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-800 hover:border-[#0F766E] hover:text-[#0F766E]"
                >
                  <span className="font-mono-tabular font-bold text-[#0F766E]">
                    {sub.code}
                  </span>
                  <span>{sub.label}</span>
                  <span className="text-[11px] text-slate-500">
                    ({sub.meta})
                  </span>
                </button>
              ) : (
                <span
                  key={sub.code}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-teal-200 bg-teal-50/50 px-2.5 py-1 text-xs font-medium text-slate-800"
                >
                  <span className="font-mono-tabular font-bold text-[#0F766E]">
                    {sub.code}
                  </span>
                  <span>{sub.label}</span>
                </span>
              ),
            )}
          </div>
        </div>
      </section>

      {/* TODAY'S DISPENSING QUEUE: SELESAI DOT VS MENUNGGU SYIF SEMASA */}
      <TodaysDispensingQueue
        db={db}
        todayIso={today}
        onOpenDispensi={openDispensi}
        onNavigate={setActivePage}
        canRegisterPatient={permissions.canRegisterPatient}
        canLoadDemo={permissions.canAccessSettings}
        onLoadDemoData={handleLoadDemo}
      />

      {/* FAIL 01 (PAPARAN UTAMA): KALENDAR BULANAN */}
      {activeFolder === 'fail_01' && (
        <div className="space-y-4">
          <MonthlyTreatmentCalendar
            db={db}
            todayIso={today}
            onNavigate={setActivePage}
            onOpenDispensi={openDispensi}
            canLoadDemo={permissions.canAccessSettings}
            onLoadDemoData={handleLoadDemo}
            canRegisterPatient={permissions.canRegisterPatient}
          />

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-white px-5 py-3 text-xs">
            <span className="text-slate-600">
              Aliran kerja lengkap, panduan penggunaan, legenda &amp; rujukan Admin tersedia di modul khusus.
            </span>
            <div className="flex items-center gap-2">
              {attentionList.length > 0 && (
                <button
                  type="button"
                  onClick={() => setActiveFolder('fail_03')}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-rose-200 bg-[#FFF1F2] px-3 py-1.5 font-semibold text-[#E11D48] hover:bg-rose-100"
                >
                  <AlertTriangle className="h-3.5 w-3.5" />
                  <span>{attentionList.length} Amaran Klinikal</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setActivePage('reference')}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-slate-50 px-3 py-1.5 font-semibold text-[#0F766E] hover:bg-teal-50"
              >
                <HelpCircle className="h-3.5 w-3.5" />
                <span>Buka Rujukan &amp; Workflow</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* FAIL 02: OPERASI PENDISPENSAN (DOT, DBB & SPLIT DOSE) */}
      {activeFolder === 'fail_02' && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          {/* Sub-Kategori 2.1: Senarai Giliran Kaunter DOT Hari Ini */}
          <section className="xl:col-span-7 rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-3">
              <div>
                <p className="text-[11px] font-semibold text-[#0F766E]">
                  Fail 02 · Sub-Kategori 2.1: Kaunter Dispensi Harian
                </p>
                <h3 className="font-display text-base font-bold text-slate-900">
                  Status Pendispensan Dijadualkan Hari Ini ({dotTodayCount}/
                  {expectedTodayCount} Hadir
                  {dbbCoveredTodayCount > 0
                    ? ` · ${dbbCoveredTodayCount} Liputan DBB`
                    : ''}
                  )
                </h3>
              </div>
              <button
                type="button"
                onClick={() => openDispensi('kaunter')}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#0F766E] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#115E59]"
              >
                <ClipboardCheck className="h-3.5 w-3.5" />
                <span>Buka Kaunter Dispensi</span>
              </button>
            </div>

            {activePatients.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[#E2E8F0] p-8 text-center text-xs text-slate-500">
                Tiada pesakit aktif berdaftar. Daftar pesakit atau muatkan Data Demo.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#E2E8F0] bg-slate-50 text-slate-600">
                    <tr>
                      <th className="px-3 py-2.5 font-medium">Pesakit</th>
                      <th className="px-3 py-2.5 font-medium">Regimen Lalai</th>
                      <th className="px-3 py-2.5 font-medium text-right">Dos</th>
                      <th className="px-3 py-2.5 font-medium">Status Hari Ini</th>
                      <th className="px-3 py-2.5 font-medium text-right">Tindakan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {activePatients.map((patient) => {
                      const done =
                        dailyOverview.attendedPatientIds.has(patient.id) ||
                        hasDispensedDotToday(
                          patient.id,
                          db.dispensingRecords,
                          today,
                        );
                      const onDbbTakeHome =
                        !done &&
                        dailyOverview.dbbTakeHomePatientIds.has(patient.id);
                      return (
                        <tr key={patient.id} className="hover:bg-slate-50">
                          <td className="px-3 py-2.5">
                            <p className="font-semibold text-slate-900">
                              {patient.fullName}
                            </p>
                            <p className="font-mono-tabular text-[11px] text-slate-500">
                              {patient.methadoneId} · Fasa {patient.phase}
                            </p>
                          </td>
                          <td className="px-3 py-2.5 text-slate-700">
                            {patient.defaultRegimen === 'DOT & DBB (1-6 Botol)'
                              ? `DOT & DBB (${resolvePatientDbbCycleBottles(patient)} btl)`
                              : patient.defaultRegimen || 'DOT'}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono-tabular font-semibold text-slate-900">
                            {patient.activePrescription.doseMg} mg
                          </td>
                          <td className="px-3 py-2.5">
                            <StatusBadge
                              tone={
                                done
                                  ? 'success'
                                  : onDbbTakeHome
                                    ? 'info'
                                    : 'warning'
                              }
                              label={
                                done
                                  ? 'Sudah Dispens'
                                  : onDbbTakeHome
                                    ? 'Liputan DBB (Tak Dikira)'
                                    : 'Menunggu DOT'
                              }
                            />
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            <button
                              type="button"
                              onClick={() => openDispensi('kaunter', patient.id)}
                              className="inline-flex items-center gap-1 whitespace-nowrap font-semibold text-[#0F766E] hover:underline"
                            >
                              <span>
                                {done || onDbbTakeHome ? 'Semak' : 'Dispens'}
                              </span>
                              <ArrowRight className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Sub-Kategori 2.2 & 2.3: Ringkasan DBB & Split Dose / TCA */}
          <div className="xl:col-span-5 space-y-5">
            <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-3">
              <div className="flex items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
                <div>
                  <p className="text-[11px] font-semibold text-[#1D4ED8]">
                    Sub-Kategori 2.2 · Dos Bawa Balik (DBB 1–6 Botol)
                  </p>
                  <h3 className="font-display text-sm font-bold text-slate-900">
                    Kelayakan DBB &amp; Bypass Farmasi ({dbbEligibleCount} Aktif)
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => openDispensi('kelayakan')}
                  className="whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F766E] hover:bg-slate-50"
                >
                  Urus DBB di Kaunter
                </button>
              </div>

              {dbbSummaryRows.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Tiada pesakit aktif untuk semakan kelayakan DBB.
                </p>
              ) : (
                <div className="space-y-2 max-h-[260px] overflow-y-auto pr-1">
                  {dbbSummaryRows.map(({ patient, eval: dbbEval }) => (
                    <div
                      key={patient.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-[#E2E8F0] p-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-slate-900">
                          {patient.fullName}
                        </p>
                        <p className="font-mono-tabular text-[11px] text-slate-500">
                          {patient.methadoneId} · {dbbEval.streakDays}/90h ·{' '}
                          {dbbEval.totalCleanUrineInCycle}/3 urin bersih
                        </p>
                      </div>
                      <StatusBadge
                        tone={
                          dbbEval.activeBypass
                            ? 'info'
                            : dbbEval.isEligibleByLaw &&
                                patient.dbbAssessment?.eligible
                              ? 'success'
                              : dbbEval.latestPositiveUrineDate
                                ? 'danger'
                                : 'warning'
                        }
                        label={
                          dbbEval.activeBypass
                            ? `Bypass (${dbbEval.activeBypass.requestedBottles} btl)`
                            : dbbEval.isEligibleByLaw &&
                                patient.dbbAssessment?.eligible
                              ? `Layak ${Math.min(6, dbbEval.maxEligibleBottles)} btl`
                              : 'DOT Sahaja'
                        }
                      />
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-3">
              <div className="flex items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
                <div>
                  <p className="text-[11px] font-semibold text-[#B45309]">
                    Sub-Kategori 2.3 · Split Dose &amp; TCA Agensi Lain
                  </p>
                  <h3 className="font-display text-sm font-bold text-slate-900">
                    Kes Regimen Khas ({splitAndTcaPatients.length})
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => openDispensi('kaunter')}
                  className="text-xs font-semibold text-[#0F766E] hover:underline"
                >
                  Urus di Kaunter Dispensi
                </button>
              </div>
              {splitAndTcaPatients.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Tiada pesakit ditetapkan kepada regimen Split Dose atau TCA Agensi Lain buat masa ini. Pilih regimen khas ini secara langsung di Kaunter Dispensi apabila diperlukan.
                </p>
              ) : (
                <div className="space-y-2">
                  {splitAndTcaPatients.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between rounded-lg border border-[#E2E8F0] p-2.5 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-slate-900">
                          {p.fullName}
                        </p>
                        <p className="font-mono-tabular text-[11px] text-slate-500">
                          {p.methadoneId} · {p.defaultRegimen}
                        </p>
                      </div>
                      <span className="font-mono-tabular font-semibold text-slate-900">
                        {p.activePrescription.doseMg} mg
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {/* FAIL 03: PESAKIT, AMARAN KLINIKAL & SARINGAN */}
      {activeFolder === 'fail_03' && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          {/* Sub-Kategori 3.1: Pesakit Perlu Perhatian Segera */}
          <section className="xl:col-span-7 rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
            <div className="flex items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
              <div>
                <p className="text-[11px] font-semibold text-[#E11D48]">
                  Fail 03 · Sub-Kategori 3.1: Amaran Keselamatan Klinikal
                </p>
                <h3 className="font-display text-base font-bold text-slate-900">
                  Pesakit Perlu Perhatian Segera ({attentionList.length})
                </h3>
                <p className="text-xs text-slate-500">
                  Dos tertinggal ≥ 3 hari, preskripsi tamat/hampir tamat, dan dos &gt; {sopConfig.ekgThresholdMg} mg (Wajib EKG Tahunan).
                </p>
              </div>
              <AlertTriangle className="h-5 w-5 shrink-0 text-[#F59E0B]" />
            </div>

            {attentionList.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[#E2E8F0] py-10 text-center text-xs text-slate-500">
                Tiada pesakit memerlukan perhatian segera buat masa ini.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#E2E8F0] bg-slate-50 text-slate-600">
                    <tr>
                      <th className="px-3 py-2.5 font-medium">Pesakit</th>
                      <th className="px-3 py-2.5 font-medium text-right">Dos</th>
                      <th className="px-3 py-2.5 font-medium">Amaran Klinikal</th>
                      <th className="px-3 py-2.5 font-medium text-right">Tindakan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {attentionList.map(({ patient, flags }) => (
                      <tr key={patient.id} className="hover:bg-slate-50">
                        <td className="px-3 py-3">
                          <p className="font-semibold text-slate-900">
                            {patient.fullName}
                          </p>
                          <p className="font-mono-tabular text-[11px] text-slate-500">
                            {patient.methadoneId} · Fasa {patient.phase}
                          </p>
                        </td>
                        <td className="px-3 py-3 text-right font-mono-tabular font-semibold text-slate-900">
                          {patient.activePrescription.doseMg} mg
                        </td>
                        <td className="px-3 py-3">
                          <div className="flex flex-wrap gap-1.5">
                            {flags.missedDays >= 5 && (
                              <StatusBadge
                                tone="danger"
                                label={`Tertinggal ${flags.missedDays}h (Re-Induksi)`}
                              />
                            )}
                            {flags.missedDays === 4 && (
                              <StatusBadge
                                tone="danger"
                                label="Tertinggal 4h (Override Doktor)"
                              />
                            )}
                            {flags.missedDays === 3 && (
                              <StatusBadge
                                tone="warning"
                                label="Tertinggal 3h (Kurang Dos)"
                              />
                            )}
                            {flags.expired && (
                              <StatusBadge
                                tone="danger"
                                label="Preskripsi Tamat"
                              />
                            )}
                            {flags.expiringSoon && (
                              <StatusBadge
                                tone="warning"
                                label={`Tamat dlm ${flags.daysLeft}h`}
                              />
                            )}
                            {flags.requiresAnnualEkg && (
                              <StatusBadge
                                tone="info"
                                label="Wajib EKG Tahunan"
                              />
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => openDispensi('kaunter', patient.id)}
                            className="inline-flex items-center gap-1 whitespace-nowrap font-medium text-[#0F766E] hover:text-[#115E59]"
                          >
                            <span>Semak</span>
                            <ArrowRight className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Sub-Kategori 3.2 & 3.3: Tugasan Saringan & Pecahan Fasa */}
          <div className="xl:col-span-5 space-y-5">
            <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-3">
              <div className="flex items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
                <div>
                  <p className="text-[11px] font-semibold text-[#0F766E]">
                    Sub-Kategori 3.2 · Saringan &amp; Susulan Klinikal
                  </p>
                  <h3 className="font-display text-sm font-bold text-slate-900">
                    Tugasan Saringan &amp; Susulan MO ({screeningTasks.length})
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setActivePage('screening')}
                  className="whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F766E] hover:bg-slate-50"
                >
                  Buka Saringan
                </button>
              </div>

              {screeningTasks.length === 0 ? (
                <div className="rounded-lg border border-dashed border-[#E2E8F0] py-8 text-center text-xs text-slate-500">
                  Semua tugasan saringan dan susulan klinikal berada dalam jadual.
                </div>
              ) : (
                <div className="space-y-2.5 max-h-[340px] overflow-y-auto pr-1">
                  {screeningTasks.map((t) => (
                    <div
                      key={t.id}
                      className="rounded-lg border border-[#E2E8F0] p-3 text-xs space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900 truncate">
                          {t.patientName}
                        </span>
                        <span className="font-mono-tabular text-[11px] text-slate-500">
                          {t.methadoneId}
                        </span>
                      </div>
                      <StatusBadge tone={t.tone} label={t.taskLabel} />
                      <div className="flex items-center justify-between text-[11px] text-slate-500">
                        <span className="font-mono-tabular">{t.dueInfo}</span>
                        <button
                          type="button"
                          onClick={() => setActivePage('screening')}
                          className="font-medium text-[#0F766E] hover:underline"
                        >
                          Buka Modul
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-3">
              <div className="flex items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
                <div>
                  <p className="text-[11px] font-semibold text-slate-600">
                    Sub-Kategori 3.3 · Kohort Mengikut Fasa Rawatan
                  </p>
                  <h3 className="font-display text-sm font-bold text-slate-900">
                    Taburan Pesakit Aktif ({activePatients.length})
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setActivePage('patients')}
                  className="text-xs font-semibold text-[#0F766E] hover:underline"
                >
                  Daftar Pesakit
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2 text-center">
                {[
                  { label: 'Induksi', count: phaseCounts.Induksi },
                  { label: 'Pentitratan', count: phaseCounts.Pentitratan },
                  { label: 'Pengekalan', count: phaseCounts.Pengekalan },
                ].map((item) => (
                  <div
                    key={item.label}
                    className="rounded-lg border border-[#E2E8F0] bg-slate-50 p-3"
                  >
                    <p className="text-[11px] font-medium text-slate-600">
                      {item.label}
                    </p>
                    <p className="mt-1 font-mono-tabular text-xl font-bold text-slate-900">
                      {item.count}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* FAIL 04: LEJAR PSIKOTROPIK, RETEN KKM & PENTADBIRAN */}
      {activeFolder === 'fail_04' && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          {/* Sub-Kategori 4.1: Lejar Psikotropik (Lampiran 22) */}
          <section className="xl:col-span-7 rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-3">
              <div>
                <p className="text-[11px] font-semibold text-[#B45309]">
                  Fail 04 · Sub-Kategori 4.1: Lejar Bahan Psikotropik (Lampiran 22)
                </p>
                <h3 className="font-display text-base font-bold text-slate-900">
                  Baki Semasa Sirap Methadone:{' '}
                  <span className="font-mono-tabular text-[#0F766E]">
                    {currentLedgerMl} ml
                  </span>
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActivePage('ledger')}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#0F766E] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#115E59]"
              >
                <BookOpen className="h-3.5 w-3.5" />
                <span>Buka Lejar Penuh</span>
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E2E8F0] bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-3 py-2 font-medium">Tarikh &amp; Masa</th>
                    <th className="px-3 py-2 font-medium">Jenis</th>
                    <th className="px-3 py-2 font-medium">Rujukan / Catatan</th>
                    <th className="px-3 py-2 font-medium text-right">Isipadu</th>
                    <th className="px-3 py-2 font-medium text-right">Baki</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {db.psychotropicLedger.slice(0, 8).map((entry) => {
                    const isIn = entry.entryType === 'MASUK';
                    return (
                      <tr
                        key={entry.id}
                        className={isIn ? 'text-[#B91C1C]' : 'text-slate-900'}
                      >
                        <td className="px-3 py-2 font-mono-tabular whitespace-nowrap">
                          {formatShortDate(entry.entryDate)} {entry.entryTime}
                        </td>
                        <td className="px-3 py-2 font-semibold">
                          {entry.entryType}
                        </td>
                        <td className="px-3 py-2 text-xs">
                          {entry.referenceNo} · {entry.notes || entry.patientName || '—'}
                        </td>
                        <td className="px-3 py-2 text-right font-mono-tabular font-semibold">
                          {isIn ? '+' : '-'}
                          {entry.volumeMl} ml
                        </td>
                        <td className="px-3 py-2 text-right font-mono-tabular font-bold">
                          {entry.balanceAfterMl} ml
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* Sub-Kategori 4.2 & 4.3: Reten KKM, Dokumen Rasmi & Pentadbiran */}
          <div className="xl:col-span-5 space-y-4">
            <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-3">
              <div className="flex items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
                <div>
                  <p className="text-[11px] font-semibold text-[#0F766E]">
                    Sub-Kategori 4.2 · Pelaporan KKM
                  </p>
                  <h3 className="font-display text-sm font-bold text-slate-900">
                    Laporan Harian, Reten 24A/24B &amp; PPP/MO
                  </h3>
                </div>
                <CalendarDays className="h-4 w-4 text-[#0F766E]" />
              </div>
              <button
                type="button"
                onClick={() => setActivePage('reports')}
                className="inline-flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-[#0F766E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#115E59]"
              >
                <FileBarChart2 className="h-4 w-4" />
                <span>Buka Modul Laporan</span>
              </button>
            </section>

            <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-3">
              <p className="text-[11px] font-semibold text-slate-600">
                Sub-Kategori 4.3 · Rekod Dokumen, Insiden &amp; Pentadbiran
              </p>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-lg border border-[#E2E8F0] bg-slate-50 p-2.5">
                  <p className="text-[11px] text-slate-500">Dokumen Rasmi</p>
                  <p className="mt-0.5 font-mono-tabular text-lg font-bold text-slate-900">
                    {db.officialDocumentLogs.length}
                  </p>
                </div>
                <div className="rounded-lg border border-[#E2E8F0] bg-slate-50 p-2.5">
                  <p className="text-[11px] text-slate-500">Insiden (L.26)</p>
                  <p className="mt-0.5 font-mono-tabular text-lg font-bold text-slate-900">
                    {db.incidentReports.length}
                  </p>
                </div>
                <div className="rounded-lg border border-[#E2E8F0] bg-slate-50 p-2.5">
                  <p className="text-[11px] text-slate-500">Log Audit</p>
                  <p className="mt-0.5 font-mono-tabular text-lg font-bold text-slate-900">
                    {db.auditLogs.length}
                  </p>
                </div>
              </div>

              {permissions.canAccessSettings && (
                <button
                  type="button"
                  onClick={() => setActivePage('settings')}
                  className="inline-flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                >
                  <Settings className="h-4 w-4 text-[#0F766E]" />
                  <span>Tetapan Fasiliti, Staf &amp; Sandaran JSON</span>
                </button>
              )}
            </section>
          </div>
        </div>
      )}
    </div>
  );
};
