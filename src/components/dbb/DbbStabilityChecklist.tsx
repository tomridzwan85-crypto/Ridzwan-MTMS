import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  FileSignature,
  KeyRound,
  Lock,
  Printer,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { isDoctorOrAdmin, isPharmacyOrAdmin } from '../../constants/rolesAndPermissions';
import { DBB_MAX_BOTTLES, DBB_MIN_BOTTLES } from '../../constants/sopDefaults';
import { useAppContext } from '../../context/AppContext';
import { useAuth } from '../../hooks/useAuth';
import { useFacilitySettings } from '../../hooks/useFacilitySettings';
import { useToast } from '../../hooks/useToast';
import { verifyStaffCredentialsViaServer } from '../../services/authService';
import { approveDbbBypass, revokeDbbBypass } from '../../services/dbbService';
import { recordOfficialDocumentIssued } from '../../services/reportsService';
import type {
  DbbAssessment,
  DbbBypassApproval,
  DbbBypassReasonType,
  Patient,
} from '../../types';
import { calculateDbbDispensing } from '../../utils/dbbCalculator';
import {
  evaluatePatientDbbEligibility,
  getDbbCategoryForBottles,
} from '../../utils/dbbEligibility';
import {
  addDaysToIsoDate,
  formatShortDate,
  getTodayIsoDate,
  isPrescriptionExpired,
} from '../../utils/dateFormatters';
import { StatusBadge } from '../common/StatusBadge';
import { PrintPreviewModal } from '../documents/PrintPreviewModal';
import { BottleReturnConsentSlipPrint } from './BottleReturnConsentSlipPrint';

interface DbbStabilityChecklistProps {
  patient: Patient;
  onSaveAssessment: (assessment: DbbAssessment) => void;
  onOpenContractModal: () => void;
}

export const DbbStabilityChecklist: React.FC<DbbStabilityChecklistProps> = ({
  patient,
  onSaveAssessment,
  onOpenContractModal,
}) => {
  const { db, updateDb, setActivePage } = useAppContext();
  const { session } = useAuth();
  const { facility, sopConfig } = useFacilitySettings();
  const { showToast } = useToast();

  const canApprove = isDoctorOrAdmin(session?.role);
  const currentUserIsPharmacist = isPharmacyOrAdmin(session?.role);

  const today = getTodayIsoDate();
  const expired = isPrescriptionExpired(patient.activePrescription.expiryDate, today);

  const evalResult = useMemo(
    () =>
      evaluatePatientDbbEligibility(
        patient,
        db.dispensingRecords,
        db.urineTests,
        today,
      ),
    [patient, db.dispensingRecords, db.urineTests, today],
  );

  const latestUrine = db.urineTests
    .filter((u) => u.patientId === patient.id)
    .sort((a, b) => b.testDate.localeCompare(a.testDate))[0];

  const existing = patient.dbbAssessment;

  const [attendanceCompliant, setAttendanceCompliant] = useState(
    existing?.checklist.attendanceCompliant ??
      (evalResult.currentMissedDays === 0 && evalResult.streakDays >= 90),
  );
  const [stableDose, setStableDose] = useState(
    existing?.checklist.stableDose ?? false,
  );
  const [safeStorageConfirmed, setSafeStorageConfirmed] = useState(
    existing?.checklist.safeStorageConfirmed ?? false,
  );
  const [noRecentIntoxication, setNoRecentIntoxication] = useState(
    existing?.checklist.noRecentIntoxication ?? false,
  );
  const [urineClean, setUrineClean] = useState(
    existing?.checklist.urineClean ??
      (latestUrine ? latestUrine.summary === '5/5 Negatif' : false),
  );
  const [maxBottlesAllowed, setMaxBottlesAllowed] = useState(
    evalResult.maxEligibleBottles > 0
      ? Math.min(
          DBB_MAX_BOTTLES,
          Math.max(
            DBB_MIN_BOTTLES,
            existing?.maxDaysAllowed || evalResult.maxEligibleBottles,
          ),
          evalResult.maxEligibleBottles,
        )
      : DBB_MIN_BOTTLES,
  );
  const [contractSigned, setContractSigned] = useState(
    existing?.contractSigned ?? false,
  );
  const [eligible, setEligible] = useState(
    Boolean(existing?.eligible) && evalResult.isEligibleByLaw,
  );

  // Flag DBB Bypass (Pengesahan Pegawai Farmasi / Admin)
  const activePharmacists = useMemo(
    () => db.users.filter((u) => u.active && isPharmacyOrAdmin(u.role)),
    [db.users],
  );

  const [dbbBypassFlag, setDbbBypassFlag] = useState(
    Boolean(evalResult.isBypassActive),
  );
  const [bypassReasonType, setBypassReasonType] =
    useState<DbbBypassReasonType>(
      evalResult.activeBypass?.reasonType || 'TCA',
    );
  const [amalanReason, setAmalanReason] = useState(
    evalResult.activeBypass?.amalanReason || '',
  );
  const [bypassEvidenceSummary, setBypassEvidenceSummary] = useState(
    evalResult.activeBypass?.evidenceSummary || '',
  );
  const [bypassEvidenceRefNo, setBypassEvidenceRefNo] = useState(
    evalResult.activeBypass?.evidenceReferenceNo || '',
  );
  const [bypassBottles, setBypassBottles] = useState<number>(
    evalResult.activeBypass?.requestedBottles || 2,
  );
  const [bypassStartDate, setBypassStartDate] = useState<string>(
    evalResult.activeBypass?.startDate || addDaysToIsoDate(today, 1),
  );
  const [bypassSlipAgreed, setBypassSlipAgreed] = useState<boolean>(
    evalResult.activeBypass?.bottleReturnSlipAgreed ?? false,
  );
  const [pharmacistUserId, setPharmacistUserId] = useState<string>(
    activePharmacists[0]?.id || '',
  );
  const [pharmacistPassword, setPharmacistPassword] = useState('');
  const [verifyingBypass, setVerifyingBypass] = useState(false);
  const [generatedSlipApproval, setGeneratedSlipApproval] =
    useState<DbbBypassApproval | null>(null);

  useEffect(() => {
    if (
      activePharmacists.length > 0 &&
      !activePharmacists.some((u) => u.id === pharmacistUserId)
    ) {
      setPharmacistUserId(activePharmacists[0].id);
    }
  }, [activePharmacists, pharmacistUserId]);

  useEffect(() => {
    const cur = patient.dbbAssessment;
    setAttendanceCompliant(
      cur?.checklist.attendanceCompliant ??
        (evalResult.currentMissedDays === 0 && evalResult.streakDays >= 90),
    );
    setStableDose(cur?.checklist.stableDose ?? false);
    setSafeStorageConfirmed(cur?.checklist.safeStorageConfirmed ?? false);
    setNoRecentIntoxication(cur?.checklist.noRecentIntoxication ?? false);
    setUrineClean(
      cur?.checklist.urineClean ??
        (latestUrine ? latestUrine.summary === '5/5 Negatif' : false),
    );
    setMaxBottlesAllowed(
      evalResult.maxEligibleBottles > 0
        ? Math.min(
            DBB_MAX_BOTTLES,
            Math.max(
              DBB_MIN_BOTTLES,
              cur?.maxDaysAllowed || evalResult.maxEligibleBottles,
            ),
            evalResult.maxEligibleBottles,
          )
        : DBB_MIN_BOTTLES,
    );
    setContractSigned(cur?.contractSigned ?? false);
    setEligible(Boolean(cur?.eligible) && evalResult.isEligibleByLaw);

    setDbbBypassFlag(Boolean(evalResult.isBypassActive));
    setBypassReasonType(evalResult.activeBypass?.reasonType || 'TCA');
    setAmalanReason(evalResult.activeBypass?.amalanReason || '');
    setBypassEvidenceSummary(evalResult.activeBypass?.evidenceSummary || '');
    setBypassEvidenceRefNo(evalResult.activeBypass?.evidenceReferenceNo || '');
    setBypassBottles(evalResult.activeBypass?.requestedBottles || 2);
    setBypassStartDate(
      evalResult.activeBypass?.startDate || addDaysToIsoDate(today, 1),
    );
    setBypassSlipAgreed(
      evalResult.activeBypass?.bottleReturnSlipAgreed ?? false,
    );
    setPharmacistPassword('');
  }, [
    patient,
    latestUrine,
    evalResult.isEligibleByLaw,
    evalResult.maxEligibleBottles,
    evalResult.isBypassActive,
    evalResult.activeBypass,
    today,
  ]);

  const allChecklistChecked =
    attendanceCompliant &&
    stableDose &&
    safeStorageConfirmed &&
    noRecentIntoxication &&
    urineClean;

  const canApproveByLaw = evalResult.isEligibleByLaw && !expired;
  const effectiveCategory = getDbbCategoryForBottles(maxBottlesAllowed);

  const bypassEndDate = addDaysToIsoDate(
    bypassStartDate || addDaysToIsoDate(today, 1),
    Math.min(DBB_MAX_BOTTLES, Math.max(DBB_MIN_BOTTLES, bypassBottles)) - 1,
  );
  const bypassReturnDueDate = addDaysToIsoDate(bypassEndDate, 1);

  const handleAuthorizeBypass = async () => {
    setVerifyingBypass(true);
    try {
      let verifiedPharmacist:
        | { id: string; fullName: string; mmcOrRegistrationNo?: string }
        | undefined;

      if (!currentUserIsPharmacist) {
        if (!pharmacistUserId || !pharmacistPassword) {
          throw new Error(
            'Sila pilih akaun Pegawai Farmasi bertugas dan masukkan kata laluan pengesahan.',
          );
        }
        const verified = await verifyStaffCredentialsViaServer(
          pharmacistUserId,
          pharmacistPassword,
          ['Pegawai Farmasi', 'Admin'],
        );
        verifiedPharmacist = {
          id: verified.id,
          fullName: verified.fullName,
          mmcOrRegistrationNo: verified.mmcOrRegistrationNo,
        };
      }

      const res = approveDbbBypass(db, session, {
        patientId: patient.id,
        reasonType: bypassReasonType,
        amalanReason,
        evidenceSummary: bypassEvidenceSummary,
        evidenceReferenceNo: bypassEvidenceRefNo,
        evidenceVerifiedByStaff: session?.fullName || 'Pegawai Farmasi Bertugas',
        requestedBottles: bypassBottles,
        startDate: bypassStartDate,
        bottleReturnSlipAgreed: bypassSlipAgreed,
        verifiedPharmacist,
      });
      updateDb(() => res.db);
      setPharmacistPassword('');
      setGeneratedSlipApproval(res.bypassApproval);
      showToast(
        'success',
        'DBB Bypass Diluluskan & Slip Dijana',
        `Bypass DBB (${res.bypassApproval.requestedBottles} botol · ${res.bypassApproval.reasonType}) diluluskan oleh ${res.bypassApproval.approvedByPharmacistName} & direkodkan dalam AuditLog.`,
      );
    } catch (err) {
      showToast(
        'error',
        'Kelulusan DBB Bypass Disekat',
        err instanceof Error ? err.message : 'Gagal meluluskan DBB Bypass.',
      );
    } finally {
      setVerifyingBypass(false);
    }
  };

  const handleRevokeBypass = () => {
    updateDb((prev) => revokeDbbBypass(prev, session, patient.id));
    setDbbBypassFlag(false);
    showToast(
      'info',
      'DBB Bypass Dibatalkan',
      `Status DBB Bypass bagi ${patient.fullName} telah dibatalkan.`,
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (dbbBypassFlag) {
      void handleAuthorizeBypass();
      return;
    }

    const finalEligible = canApproveByLaw ? eligible : false;
    onSaveAssessment({
      eligible: finalEligible,
      maxDaysAllowed: finalEligible
        ? Math.min(
            DBB_MAX_BOTTLES,
            Math.max(DBB_MIN_BOTTLES, maxBottlesAllowed),
            evalResult.maxEligibleBottles,
          )
        : 0,
      category: effectiveCategory,
      contractSigned,
      contractSignedDate: contractSigned
        ? existing?.contractSignedDate || today
        : undefined,
      checklist: {
        attendanceCompliant,
        stableDose,
        safeStorageConfirmed,
        noRecentIntoxication,
        urineClean,
      },
      approvedBy: existing?.approvedBy,
      approvedAt: existing?.approvedAt,
      revokedReason: finalEligible ? undefined : existing?.revokedReason,
      revokedAt: finalEligible ? undefined : existing?.revokedAt,
      cycleResetDate: existing?.cycleResetDate,
      bypassApproval: existing?.bypassApproval,
    });
  };

  const slipCalc = calculateDbbDispensing(
    patient.activePrescription.doseMg,
    generatedSlipApproval?.requestedBottles || bypassBottles,
    'Standard',
    sopConfig.methadoneStrengthMgPerMl || 5,
  );

  return (
    <>
      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E2E8F0] pb-4">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-900">
              Kelayakan &amp; Kestabilan DBB (Lampiran 12)
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Had bekalan 1–6 botol ·{' '}
              <button
                type="button"
                onClick={() => setActivePage('reference')}
                className="font-medium text-[#0F766E] hover:underline"
              >
                Rujuk SOP DBB
              </button>
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenContractModal}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <FileSignature className="h-3.5 w-3.5 text-[#0F766E]" />
            <span>Kontrak DBB (Lamp. 13)</span>
          </button>
        </div>

        {expired && (
          <div className="rounded-xl border border-rose-200 bg-[#FFF1F2] p-4 text-rose-950">
            <div className="flex items-start gap-3">
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-[#E11D48]" />
              <div>
                <p className="text-sm font-semibold">
                  Pemberian DBB terbatal secara automatik — Preskripsi telah tamat tempoh.
                </p>
                <p className="mt-1 text-xs text-rose-800">
                  Tarikh tamat preskripsi:{' '}
                  <span className="font-mono-tabular font-semibold">
                    {formatShortDate(patient.activePrescription.expiryDate)}
                  </span>
                  . Kelulusan dan pendispensan DBB dikunci sehingga preskripsi diperbaharui.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Amaran Penarikan Balik DBB akibat Urin Positif atau Kegagalan Syarat */}
        {(existing?.revokedReason || evalResult.blockingReasons.length > 0) && (
          <div className="rounded-xl border border-rose-200 bg-[#FFF1F2] p-4 text-xs text-rose-950 space-y-2">
            <div className="flex items-start gap-2.5">
              <RotateCcw className="mt-0.5 h-4 w-4 shrink-0 text-[#E11D48]" />
              <div className="space-y-1">
                <p className="font-semibold text-rose-900">
                  Status Sekatan / Penarikan Balik Kelayakan DBB
                </p>
                {existing?.revokedReason && (
                  <p className="text-rose-800">{existing.revokedReason}</p>
                )}
                {evalResult.blockingReasons.map((reason) => (
                  <p key={reason} className="text-rose-800">
                    • {reason}
                  </p>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Ringkasan Kemajuan Kitaran 90 Hari & Saringan Urin */}
        <div className="rounded-xl border border-[#E2E8F0] bg-slate-50 p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-slate-900">
                Penilaian Automatik Kelayakan DBB (1–6 Botol)
              </p>
              <p className="text-[11px] text-slate-500">
                Mula kitaran bersih:{' '}
                <span className="font-mono-tabular font-semibold text-slate-700">
                  {formatShortDate(evalResult.effectiveStreakStartDate)}
                </span>
              </p>
            </div>
            <StatusBadge
              tone={evalResult.isEligibleByLaw ? 'success' : 'warning'}
              label={
                evalResult.isEligibleByLaw
                  ? `Layak: Maks ${evalResult.maxEligibleBottles} Botol`
                  : 'Belum Memenuhi Syarat'
              }
            />
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 text-xs">
            <div className="rounded-lg border border-[#E2E8F0] bg-white p-3">
              <span className="text-[11px] text-slate-500">
                Kehadiran Tanpa Gagal
              </span>
              <p className="mt-0.5 font-mono-tabular text-base font-bold text-slate-900">
                {evalResult.streakDays} hari
              </p>
              <p className="text-[10px] text-slate-500">
                {evalResult.currentMissedDays > 0
                  ? `Gagal hadir: ${evalResult.currentMissedDays} hari`
                  : 'Min awal: 90 hari'}
              </p>
            </div>
            <div className="rounded-lg border border-[#E2E8F0] bg-white p-3">
              <span className="text-[11px] text-slate-500">
                Urin Negatif (0–90 Hari)
              </span>
              <p className="mt-0.5 font-mono-tabular text-base font-bold text-slate-900">
                {evalResult.cleanUrineInFirst90Days} / 3 kali
              </p>
              <p className="text-[10px] text-slate-500">
                Semua 5-strip negatif
              </p>
            </div>
            <div className="rounded-lg border border-[#E2E8F0] bg-white p-3">
              <span className="text-[11px] text-slate-500">
                Urin Negatif (+30h Seterusnya)
              </span>
              <p className="mt-0.5 font-mono-tabular text-base font-bold text-slate-900">
                {evalResult.cleanUrinePost90Days} kali
              </p>
              <p className="text-[10px] text-slate-500">
                Jumlah kitaran: {evalResult.totalCleanUrineInCycle} kali
              </p>
            </div>
            <div className="rounded-lg border border-[#E2E8F0] bg-white p-3">
              <span className="text-[11px] text-slate-500">
                Kelayakan Maks Semasa
              </span>
              <p className="mt-0.5 font-mono-tabular text-base font-bold text-[#0F766E]">
                {evalResult.maxEligibleBottles} / 6 Botol
              </p>
              <p className="text-[10px] text-slate-500">
                {evalResult.nextTierBottles
                  ? `Seterusnya (${evalResult.nextTierBottles} btl): +${evalResult.daysRemainingForNextTier}h, +${evalResult.urinesRemainingForNextTier} urin`
                  : 'Peringkat Maksimum 6 Botol Dicapai'}
              </p>
            </div>
          </div>

          {/* Jadual Tangga Progresif 1 hingga 6 Botol */}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
            {evalResult.tiers.map((tier) => (
              <div
                key={tier.bottles}
                className={`rounded-lg border p-2.5 text-[11px] ${
                  tier.achieved
                    ? 'border-emerald-300 bg-emerald-50/70 text-emerald-950'
                    : 'border-[#E2E8F0] bg-white text-slate-600'
                }`}
              >
                <div className="flex items-center justify-between gap-1 font-semibold">
                  <span className="font-mono-tabular">{tier.bottles} Botol</span>
                  {tier.achieved ? (
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <Lock className="h-3 w-3 text-slate-400" />
                  )}
                </div>
                <p className="mt-1 font-mono-tabular text-[10px]">
                  ≥ {tier.requiredDays} hari tanpa gagal
                </p>
                <p className="font-mono-tabular text-[10px]">
                  {tier.bottles === 1
                    ? 'Min 3 urin negatif (90h)'
                    : `+1 urin negatif (+30h · Jml ≥${tier.requiredTotalNegativeUrines})`}
                </p>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-lg border border-[#E2E8F0] bg-slate-50 p-3.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-medium text-slate-700">
              Status Saringan Urin 5-Strip Terkini (Lampiran 11):
            </span>
            {latestUrine ? (
              <div className="flex items-center gap-2">
                <span className="font-mono-tabular text-slate-500">
                  {formatShortDate(latestUrine.testDate)}
                </span>
                <StatusBadge
                  tone={latestUrine.summary === '5/5 Negatif' ? 'success' : 'danger'}
                  label={latestUrine.summary}
                />
              </div>
            ) : (
              <StatusBadge tone="neutral" label="Tiada Rekod Urin" />
            )}
          </div>
        </div>

        <div className="space-y-2.5">
          {[
            {
              checked: attendanceCompliant,
              set: setAttendanceCompliant,
              label: 'Kehadiran penuh ≥90 hari pertama (+30 hari setiap penambahan botol).',
            },
            {
              checked: stableDose,
              set: setStableDose,
              label: 'Dos Methadone stabil tanpa pelarasan terkini.',
            },
            {
              checked: safeStorageConfirmed,
              set: setSafeStorageConfirmed,
              label: 'Penyimpanan selamat di rumah (peti berkunci / jauh dari kanak-kanak).',
            },
            {
              checked: noRecentIntoxication,
              set: setNoRecentIntoxication,
              label: 'Tiada tanda intoksikasi akut atau penyalahgunaan bahan.',
            },
            {
              checked: urineClean,
              set: setUrineClean,
              label: 'Urin 5-Strip semua negatif (≥3 kali dalam 90 hari, +1 kali setiap 30 hari).',
            },
          ].map((item) => (
            <label
              key={item.label}
              className="flex items-start gap-2.5 rounded-lg border border-[#E2E8F0] p-3 text-xs font-medium text-slate-800 hover:bg-slate-50"
            >
              <input
                type="checkbox"
                disabled={!canApprove || expired}
                checked={item.checked}
                onChange={(e) => item.set(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#0F766E]"
              />
              <span>{item.label}</span>
            </label>
          ))}
        </div>

        {/* Pilihan Had Bilangan Botol DBB (Min 1 Botol - Maks 6 Botol) */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="block text-xs font-medium text-slate-700">
              Had Bilangan Botol DBB Diluluskan (Min 1 Botol – Maks 6 Botol)
            </label>
            <span className="text-[11px] font-medium text-[#0F766E]">
              {effectiveCategory}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
            {[1, 2, 3, 4, 5, 6].map((cnt) => {
              const lockedByLaw = cnt > evalResult.maxEligibleBottles;
              const selected = maxBottlesAllowed === cnt && !lockedByLaw;
              return (
                <button
                  key={cnt}
                  type="button"
                  disabled={!canApprove || expired || lockedByLaw}
                  onClick={() => setMaxBottlesAllowed(cnt)}
                  className={`rounded-lg border px-3 py-2.5 text-center text-xs font-mono-tabular font-semibold transition-colors ${
                    selected
                      ? 'border-[#0F766E] bg-[#0F766E] text-white'
                      : 'border-[#E2E8F0] bg-white text-slate-800 hover:bg-slate-50'
                  } disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400`}
                >
                  {cnt} Botol
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2 rounded-lg border border-[#E2E8F0] bg-slate-50 p-3.5">
          <label className="flex items-center gap-2.5 text-xs font-medium text-slate-800">
            <input
              type="checkbox"
              disabled={!canApprove || expired}
              checked={contractSigned}
              onChange={(e) => setContractSigned(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-[#0F766E]"
            />
            <span>
              Kontrak Perjanjian DBB (Lampiran 13) telah difahami dan ditandatangani oleh pesakit.
            </span>
          </label>

          <label className="flex items-center gap-2.5 text-xs font-semibold text-slate-900">
            <input
              type="checkbox"
              disabled={!canApprove || !canApproveByLaw}
              checked={eligible && canApproveByLaw}
              onChange={(e) => setEligible(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-[#0F766E]"
            />
            <span>
              Luluskan Kelayakan DBB ({maxBottlesAllowed} Botol) untuk Pesakit Ini{' '}
              {!canApproveByLaw
                ? '(Dikunci sehingga syarat 90 hari & min 3 urin negatif dipenuhi)'
                : !allChecklistChecked
                  ? '(Sila pastikan 5 kriteria kestabilan disemak)'
                  : ''}
            </span>
          </label>
        </div>

        {/* Bendera DBB Bypass (Keizinan Pegawai Farmasi Bertugas Sahaja) */}
        <div className="rounded-xl border border-teal-200 bg-teal-50/40 p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="flex items-center gap-2.5 text-xs font-semibold text-slate-900">
              <input
                type="checkbox"
                disabled={expired}
                checked={dbbBypassFlag}
                onChange={(e) => setDbbBypassFlag(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-[#0F766E]"
              />
              <span>
                Bendera DBB Bypass (Override Pegawai Farmasi · TCA / Perjalanan Mendesak)
              </span>
            </label>
            <StatusBadge
              tone={evalResult.isBypassActive ? 'success' : 'info'}
              label={
                evalResult.isBypassActive
                  ? `Bypass Aktif (${evalResult.activeBypass?.requestedBottles} Botol · ${evalResult.activeBypass?.reasonType})`
                  : 'Keizinan Pegawai Farmasi Sahaja'
              }
            />
          </div>

          {evalResult.activeBypass && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-white p-3 text-xs">
              <div className="space-y-0.5">
                <p className="font-semibold text-emerald-900">
                  DBB Bypass Aktif · Diluluskan oleh {evalResult.activeBypass.approvedByPharmacistName}
                </p>
                <p className="text-slate-600">
                  Alasan Amalan: <strong>{evalResult.activeBypass.amalanReason}</strong> · Wajib pulang{' '}
                  <span className="font-mono-tabular font-semibold">
                    {evalResult.activeBypass.requestedBottles} botol
                  </span>{' '}
                  pada{' '}
                  <span className="font-mono-tabular font-semibold">
                    {formatShortDate(evalResult.activeBypass.bottleReturnDueDate)}
                  </span>.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setGeneratedSlipApproval(evalResult.activeBypass)}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50"
                >
                  <Printer className="h-3.5 w-3.5 text-[#0F766E]" />
                  <span>Cetak Slip Sementara</span>
                </button>
                <button
                  type="button"
                  onClick={handleRevokeBypass}
                  className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50"
                >
                  <XCircle className="h-3.5 w-3.5" />
                  <span>Batal Bypass</span>
                </button>
              </div>
            </div>
          )}

          {dbbBypassFlag && (
            <div className="space-y-3 rounded-lg border border-[#E2E8F0] bg-white p-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Kategori Sebab Didokumenkan *
                  </label>
                  <select
                    disabled={expired}
                    value={bypassReasonType}
                    onChange={(e) =>
                      setBypassReasonType(e.target.value as DbbBypassReasonType)
                    }
                    className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-medium"
                  >
                    <option value="TCA">TCA (Temujanji Rasmi / Hospital / Agensi)</option>
                    <option value="Perjalanan Mendesak">
                      Perjalanan Mendesak (Urgent Travel / Kecemasan)
                    </option>
                    <option value="Perkara Peribadi">Perkara Peribadi</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Bilangan Botol DBB Bypass (1–6 Botol) *
                  </label>
                  <div className="mt-1 grid grid-cols-6 gap-1.5">
                    {[1, 2, 3, 4, 5, 6].map((cnt) => (
                      <button
                        key={cnt}
                        type="button"
                        disabled={expired}
                        onClick={() => setBypassBottles(cnt)}
                        className={`rounded-lg border py-1.5 text-center font-mono-tabular text-xs font-semibold transition-colors ${
                          bypassBottles === cnt
                            ? 'border-[#0F766E] bg-[#0F766E] text-white'
                            : 'border-[#E2E8F0] bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {cnt}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Input Alasan &ldquo;Amalan&rdquo; (Wajib) *
                </label>
                <input
                  type="text"
                  required={dbbBypassFlag}
                  disabled={expired}
                  value={amalanReason}
                  onChange={(e) => setAmalanReason(e.target.value)}
                  placeholder="cth: Amalan klinikal farmasi — pesakit stabil, tiada risiko salah guna & menunjukkan dokumen perjalanan/TCA sah."
                  className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-xs"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700">
                    Bukti Dokumen TCA / Perjalanan Mendesak *
                  </label>
                  <input
                    type="text"
                    required={dbbBypassFlag}
                    disabled={expired}
                    value={bypassEvidenceSummary}
                    onChange={(e) => setBypassEvidenceSummary(e.target.value)}
                    placeholder="cth: Kad TCA Klinik Pakar Hospital / Tiket perjalanan kecemasan bertarikh..."
                    className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    No. Rujukan Dokumen
                  </label>
                  <input
                    type="text"
                    disabled={expired}
                    value={bypassEvidenceRefNo}
                    onChange={(e) => setBypassEvidenceRefNo(e.target.value)}
                    placeholder="cth: TCA-2026-089"
                    className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-xs font-mono-tabular"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Tarikh Mula Bekalan Bypass
                  </label>
                  <input
                    type="date"
                    disabled={expired}
                    value={bypassStartDate}
                    onChange={(e) => setBypassStartDate(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-xs font-mono-tabular"
                  />
                </div>
                <div className="flex items-end text-[11px] text-slate-600 font-mono-tabular">
                  <span>
                    Tempoh: {formatShortDate(bypassStartDate)} – {formatShortDate(bypassEndDate)} · Wajib pulang botol:{' '}
                    <strong className="text-rose-700">
                      {formatShortDate(bypassReturnDueDate)}
                    </strong>
                  </span>
                </div>
              </div>

              <label className="flex items-start gap-2 rounded-lg border border-[#E2E8F0] bg-slate-50 p-2.5 text-xs font-medium text-slate-800">
                <input
                  type="checkbox"
                  disabled={expired}
                  checked={bypassSlipAgreed}
                  onChange={(e) => setBypassSlipAgreed(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#0F766E]"
                />
                <span>
                  Jana automatik Slip Persetujuan Mengembalikan Botol Kosong DBB sementara ({bypassBottles} botol · pulang pada {formatShortDate(bypassReturnDueDate)}).
                </span>
              </label>

              {currentUserIsPharmacist ? (
                <p className="text-[11px] font-medium text-emerald-800">
                  Disahkan terus oleh {session?.role} Bertugas: <strong>{session?.fullName}</strong>.
                </p>
              ) : activePharmacists.length === 0 ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rose-200 bg-[#FFF1F2] p-2.5 text-xs text-rose-900">
                  <span>
                    Tiada akaun aktif Pegawai Farmasi ditemui. Daftar Pegawai Farmasi di Tetapan Sistem dahulu.
                  </span>
                  <button
                    type="button"
                    onClick={() => setActivePage('settings')}
                    className="rounded-lg bg-[#E11D48] px-2.5 py-1 text-[11px] font-medium text-white"
                  >
                    Tetapan Sistem
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 rounded-lg border border-[#E2E8F0] bg-slate-50 p-3 sm:grid-cols-2">
                  <div>
                    <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700">
                      <KeyRound className="h-3.5 w-3.5 text-[#0F766E]" />
                      <span>Keizinan Pegawai Farmasi Bertugas *</span>
                    </label>
                    <select
                      disabled={expired}
                      value={pharmacistUserId}
                      onChange={(e) => setPharmacistUserId(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs"
                    >
                      {activePharmacists.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.fullName} ({u.username})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700">
                      Kata Laluan Pegawai Farmasi *
                    </label>
                    <input
                      type="password"
                      required={dbbBypassFlag}
                      disabled={expired}
                      value={pharmacistPassword}
                      onChange={(e) => setPharmacistPassword(e.target.value)}
                      placeholder="Masukkan kata laluan Pegawai Farmasi"
                      className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs"
                    />
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] pt-4">
          <button
            type="button"
            onClick={() => setActivePage('reference')}
            className="text-xs font-medium text-[#0F766E] hover:underline"
          >
            Rujuk SOP DBB &amp; Bypass
          </button>
          {(canApprove || dbbBypassFlag) && (
            <button
              type="submit"
              disabled={
                verifyingBypass ||
                expired ||
                (dbbBypassFlag &&
                  !currentUserIsPharmacist &&
                  activePharmacists.length === 0)
              }
              className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-[#0F766E] px-4 py-2 text-xs font-medium text-white hover:bg-[#115E59] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <ShieldCheck className="h-4 w-4" />
              <span>
                {verifyingBypass
                  ? 'Mengesahkan Pegawai Farmasi...'
                  : dbbBypassFlag
                    ? 'Luluskan Bypass & Jana Slip'
                    : 'Simpan Lampiran 12'}
              </span>
            </button>
          )}
        </div>
      </form>

      <PrintPreviewModal
        isOpen={generatedSlipApproval !== null}
        onClose={() => setGeneratedSlipApproval(null)}
        onConfirmPrint={() => {
          if (generatedSlipApproval) {
            updateDb((prev) =>
              recordOfficialDocumentIssued(prev, session, {
                docType: 'Slip Pemulangan Botol DBB',
                patientId: patient.id,
                details: `Slip sementara Bypass DBB (${generatedSlipApproval.reasonType} · ${generatedSlipApproval.requestedBottles} botol) · Alasan Amalan: ${generatedSlipApproval.amalanReason}.`,
              }),
            );
          }
          setTimeout(() => {
            window.print();
          }, 80);
        }}
        title="SLIP PERSETUJUAN MENGEMBALIKAN BOTOL DOS BAWA BALIK (DBB) YANG TELAH DIBEKALKAN"
        documentCode="SLIP PEMULANGAN BOTOL DBB (SEMENTARA)"
        referenceNumber={`${facility.facilityCode || 'KKM'}/DBB-BYP/${today.slice(0, 7).replace('-', '')}/${patient.methadoneId}`}
        includeLetterhead
        confirmLabel="Sahkan & Cetak / Simpan PDF"
      >
        {generatedSlipApproval && (
          <BottleReturnConsentSlipPrint
            hideHeader
            patient={patient}
            bottleCount={generatedSlipApproval.requestedBottles}
            doseMg={slipCalc.doseMg}
            syrupPerBottleMl={slipCalc.syrupPerUnitMl}
            dilutionPerBottleMl={
              slipCalc.isDilutionExempt
                ? 0
                : slipCalc.recommendedDilutionPerBottleMl
            }
            startDate={generatedSlipApproval.startDate}
            endDate={generatedSlipApproval.endDate}
            returnDueDate={generatedSlipApproval.bottleReturnDueDate}
            isBypass
            bypassReasonType={generatedSlipApproval.reasonType}
            amalanReason={generatedSlipApproval.amalanReason}
            evidenceSummary={generatedSlipApproval.evidenceSummary}
            evidenceRefNo={generatedSlipApproval.evidenceReferenceNo}
            pharmacistName={generatedSlipApproval.approvedByPharmacistName}
            pharmacistRegNo={generatedSlipApproval.approvedByPharmacistRegNo}
            verifiedByStaff={generatedSlipApproval.evidenceVerifiedByStaff}
          />
        )}
      </PrintPreviewModal>
    </>
  );
};
