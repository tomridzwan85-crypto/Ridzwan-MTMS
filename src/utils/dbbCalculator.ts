import {
  DBB_INITIAL_MIN_NEGATIVE_URINES,
  DBB_INITIAL_QUALIFYING_DAYS,
  DBB_MAX_BOTTLES,
  DBB_STEP_DAYS,
  DBB_STEP_MIN_NEGATIVE_URINES,
} from '../constants/sopDefaults';
import type {
  DbbCalculationResult,
  DbbCategory,
  DbbEligibilityEvaluation,
  DbbMode,
  DbbProgressionTier,
  DispensingRecord,
  Patient,
  UrineTestRecord,
} from '../types';
import {
  addDaysToIsoDate,
  diffCalendarDays,
  formatShortDate,
  getTodayIsoDate,
  isPrescriptionExpired,
} from './dateFormatters';
import { calculateMissedDays } from './sopGuardrails';

/**
 * Calculates DBB syrup volume, dilution volume, and bottle count per KKM SOP & Akta Racun 1952.
 * Standard concentration: 5 mg / ml.
 */
export function calculateDbbDispensing(
  doseMg: number,
  days: number,
  mode: DbbMode,
  strengthMgPerMl = 5,
): DbbCalculationResult {
  const safeDays = Math.max(1, Math.floor(days));
  const safeDose = Math.max(5, doseMg);

  const isDilutionExempt = safeDays > 6;
  const recommendedDilutionPerBottleMl = isDilutionExempt
    ? 0
    : safeDose <= 25
      ? 30
      : 50;

  let totalDoseUnits = safeDays;
  let bottleCount = safeDays;
  let dosePerBottleMg = safeDose;

  if (mode === 'Split-Dose') {
    // Daily prescribed dose split into 2 bottles per day (Pagi & Petang/Malam)
    totalDoseUnits = safeDays * 2;
    bottleCount = safeDays * 2;
    dosePerBottleMg = safeDose / 2;
  } else if (mode === 'Mod Ramadan') {
    // 1 bottle DBB per day specifically packed for Sahur (alongside 1 DOT session if applicable)
    totalDoseUnits = safeDays;
    bottleCount = safeDays;
    dosePerBottleMg = safeDose;
  }

  const syrupPerUnitMl = Number((dosePerBottleMg / strengthMgPerMl).toFixed(2));
  const totalSyrupMl = Number(((safeDose / strengthMgPerMl) * safeDays).toFixed(2));

  let ruleExplanation = '';
  if (isDilutionExempt) {
    ruleExplanation =
      'Pengecualian pencairan DBB > 6 hari terpakai (sirap pekat dengan sukatan tepat / picagari berkalibrasi).';
  } else if (safeDose <= 25) {
    ruleExplanation = 'Dos ≤ 25 mg: Pencairan wajib 30 ml bagi setiap botol DBB.';
  } else {
    ruleExplanation = 'Dos > 25 mg: Pencairan minimum ≥ 50 ml bagi setiap botol DBB.';
  }

  return {
    doseMg: safeDose,
    days: safeDays,
    mode,
    totalDoseUnits,
    bottleCount,
    syrupPerUnitMl,
    totalSyrupMl,
    recommendedDilutionPerBottleMl,
    isDilutionExempt,
    ruleExplanation,
  };
}

export function getDbbCategoryForBottles(bottles: number): DbbCategory {
  const clamped = Math.min(DBB_MAX_BOTTLES, Math.max(1, Math.floor(bottles)));
  switch (clamped) {
    case 1:
      return 'Peringkat 1 (1 Botol · 90 Hari)';
    case 2:
      return 'Peringkat 2 (2 Botol · 120 Hari)';
    case 3:
      return 'Peringkat 3 (3 Botol · 150 Hari)';
    case 4:
      return 'Peringkat 4 (4 Botol · 180 Hari)';
    case 5:
      return 'Peringkat 5 (5 Botol · 210 Hari)';
    default:
      return 'Peringkat 6 (6 Botol · 240 Hari)';
  }
}

/**
 * Pencetus Tetapan Semula (Reset Trigger) apabila sebarang ujian urin direkodkan atau dikemaskini kepada 'Positif'.
 * Menarik balik kesemua kelayakan DBB (termasuk Bypass sementara) dan memulakan semula tempoh 90 hari pertama.
 */
export function triggerDbbResetOnPositiveUrine(
  patient: Patient,
  positiveLabels: string[],
  testDate: string,
  nowIso = new Date().toISOString(),
): { patient: Patient; dbbRevoked: boolean; revokedReason: string } {
  const wasDbbEligible = Boolean(
    patient.dbbAssessment?.eligible || patient.dbbAssessment?.bypassApproval?.active,
  );
  const labelText = positiveLabels.length > 0 ? positiveLabels.join(', ') : 'Positif';
  const revokedReason = `Kelayakan DBB ditarik balik secara automatik pada ${testDate} kerana keputusan saringan urin positif (${labelText}). Pesakit perlu memulakan semula tempoh 90 hari pertama.`;

  const updatedPatient: Patient = {
    ...patient,
    defaultRegimen:
      patient.defaultRegimen === 'DOT & DBB (1-6 Botol)'
        ? 'DOT'
        : patient.defaultRegimen,
    dbbCycleBottles: undefined,
    dbbPickupAnchorDate: undefined,
    dbbAssessment: {
      eligible: false,
      maxDaysAllowed: 0,
      category: 'Peringkat 1 (1 Botol · 90 Hari)',
      contractSigned: false,
      checklist: {
        ...(patient.dbbAssessment?.checklist ?? {
          attendanceCompliant: false,
          stableDose: false,
          safeStorageConfirmed: false,
          noRecentIntoxication: false,
          urineClean: false,
        }),
        urineClean: false,
      },
      approvedBy: patient.dbbAssessment?.approvedBy,
      approvedAt: patient.dbbAssessment?.approvedAt,
      revokedReason,
      revokedAt: nowIso,
      cycleResetDate: testDate,
      bypassApproval: undefined,
    },
    updatedAt: nowIso,
  };

  return {
    patient: updatedPatient,
    dbbRevoked: wasDbbEligible,
    revokedReason,
  };
}

/**
 * Enjin Kelayakan DBB Progresif (KKM):
 * - Minimum 1 Botol & Maksimum 6 Botol.
 * - Botol 1: 90 hari kehadiran tanpa gagal + min 3 kali ujian urin (5/5 Negatif).
 * - Botol 2–6: Setiap 30 hari berikutnya tanpa gagal + 1 ujian urin (5/5 Negatif) -> +1 Botol (maks 6 Botol).
 * - Reset Trigger: Sebarang keputusan ujian urin 'Positif' membatalkan semua kelayakan DBB & memulakan semula kitaran 90 hari.
 */
export function evaluatePatientDbbEligibility(
  patient: Patient,
  dispensingRecords: DispensingRecord[],
  urineTests: UrineTestRecord[],
  refDateIso = getTodayIsoDate(),
): DbbEligibilityEvaluation {
  const baseStart = patient.startDate || refDateIso;
  const resetStart = patient.dbbAssessment?.cycleResetDate;

  const patientUrines = urineTests
    .filter((u) => u.patientId === patient.id && u.testDate <= refDateIso)
    .sort((a, b) => a.testDate.localeCompare(b.testDate));

  const positiveUrines = patientUrines.filter(
    (u) => u.summary !== '5/5 Negatif',
  );
  const latestPositiveUrine =
    positiveUrines.length > 0
      ? positiveUrines[positiveUrines.length - 1]
      : undefined;

  let cycleStartDate = baseStart;
  if (resetStart && resetStart > cycleStartDate) {
    cycleStartDate = resetStart;
  }
  if (latestPositiveUrine && latestPositiveUrine.testDate > cycleStartDate) {
    cycleStartDate = latestPositiveUrine.testDate;
  }

  // Semak rekod kehadiran gagal dalam kitaran aktif
  const missedRecordsInCycle = dispensingRecords
    .filter(
      (r) =>
        !r.voided &&
        r.patientId === patient.id &&
        r.dispensedDate > cycleStartDate &&
        r.dispensedDate <= refDateIso &&
        (r.missedDaysAtDispense || 0) > 0,
    )
    .sort((a, b) => a.dispensedDate.localeCompare(b.dispensedDate));

  const latestMissedRecord =
    missedRecordsInCycle.length > 0
      ? missedRecordsInCycle[missedRecordsInCycle.length - 1]
      : undefined;

  const effectiveStreakStartDate =
    latestMissedRecord && latestMissedRecord.dispensedDate > cycleStartDate
      ? latestMissedRecord.dispensedDate
      : cycleStartDate;

  const currentMissedDays = calculateMissedDays(
    patient.id,
    dispensingRecords,
    refDateIso,
  );
  const hasMissedAttendanceInCycle =
    currentMissedDays > 0 || Boolean(latestMissedRecord);

  const streakDays =
    currentMissedDays > 0
      ? 0
      : Math.max(0, diffCalendarDays(refDateIso, effectiveStreakStartDate));

  // Ujian urin negatif dalam kitaran bersih semasa (selepas tarikh urin positif terkini)
  const cleanUrinesInCycle = patientUrines.filter((u) => {
    if (u.summary !== '5/5 Negatif') return false;
    if (latestPositiveUrine && u.testDate <= latestPositiveUrine.testDate) {
      return false;
    }
    return u.testDate >= effectiveStreakStartDate;
  });

  const day90Cutoff = addDaysToIsoDate(
    effectiveStreakStartDate,
    DBB_INITIAL_QUALIFYING_DAYS,
  );
  const cleanUrineInFirst90Days = cleanUrinesInCycle.filter(
    (u) => u.testDate <= day90Cutoff,
  ).length;
  const cleanUrinePost90Days = cleanUrinesInCycle.filter(
    (u) => u.testDate > day90Cutoff,
  ).length;
  const totalCleanUrineInCycle = cleanUrinesInCycle.length;

  // Kira pencapaian setiap peringkat 1..6 botol
  const tiers: DbbProgressionTier[] = [];
  let maxEligibleBottles = 0;

  for (let bottles = 1; bottles <= DBB_MAX_BOTTLES; bottles += 1) {
    const postSteps = bottles - 1;
    const requiredDays =
      DBB_INITIAL_QUALIFYING_DAYS + postSteps * DBB_STEP_DAYS;
    const requiredPost90NegativeUrines =
      postSteps * DBB_STEP_MIN_NEGATIVE_URINES;
    const requiredTotalNegativeUrines =
      DBB_INITIAL_MIN_NEGATIVE_URINES + requiredPost90NegativeUrines;

    const achieved =
      currentMissedDays === 0 &&
      streakDays >= requiredDays &&
      totalCleanUrineInCycle >= requiredTotalNegativeUrines &&
      cleanUrinePost90Days >= requiredPost90NegativeUrines;

    tiers.push({
      bottles,
      requiredDays,
      requiredTotalNegativeUrines,
      requiredPost90NegativeUrines,
      achieved,
    });

    if (achieved && maxEligibleBottles === bottles - 1) {
      maxEligibleBottles = bottles;
    }
  }

  const blockingReasons: string[] = [];
  if (patient.status !== 'Aktif') {
    blockingReasons.push(
      `Status pesakit ialah "${patient.status}". Hanya pesakit Aktif layak menerima DBB.`,
    );
  }
  if (isPrescriptionExpired(patient.activePrescription.expiryDate, refDateIso)) {
    blockingReasons.push(
      `Preskripsi aktif telah tamat tempoh (${formatShortDate(patient.activePrescription.expiryDate)}).`,
    );
  }
  if (latestPositiveUrine && maxEligibleBottles === 0) {
    blockingReasons.push(
      `Saringan urin positif (${latestPositiveUrine.summary}) direkodkan pada ${formatShortDate(latestPositiveUrine.testDate)}. Semua kelayakan DBB ditarik balik dan kitaran 90 hari pertama dimulakan semula.`,
    );
  }
  if (currentMissedDays > 0) {
    blockingReasons.push(
      `Pesakit gagal hadir ${currentMissedDays} hari berturut-turut. Kehadiran tanpa gagal selama 90 hari diperlukan.`,
    );
  } else if (latestMissedRecord && streakDays < DBB_INITIAL_QUALIFYING_DAYS) {
    blockingReasons.push(
      `Rekod gagal hadir dikesan pada ${formatShortDate(latestMissedRecord.dispensedDate)}. Kitaran 90 hari tanpa gagal dikira semula mulai tarikh tersebut (${streakDays}/90 hari).`,
    );
  }

  if (currentMissedDays === 0) {
    if (streakDays < DBB_INITIAL_QUALIFYING_DAYS) {
      blockingReasons.push(
        `Tempoh kehadiran tanpa gagal semasa ialah ${streakDays} hari daripada minimum ${DBB_INITIAL_QUALIFYING_DAYS} hari untuk kelayakan 1 Botol pertama.`,
      );
    }
    if (totalCleanUrineInCycle < DBB_INITIAL_MIN_NEGATIVE_URINES) {
      blockingReasons.push(
        `Saringan urin (semua negatif) sepanjang tempoh 90 hari baru ${totalCleanUrineInCycle}/${DBB_INITIAL_MIN_NEGATIVE_URINES} kali.`,
      );
    }
  }

  const nextTier = tiers.find((t) => !t.achieved) || null;
  const daysRemainingForNextTier = nextTier
    ? Math.max(0, nextTier.requiredDays - streakDays)
    : 0;
  const urinesRemainingForNextTier = nextTier
    ? Math.max(
        0,
        Math.max(
          nextTier.requiredTotalNegativeUrines - totalCleanUrineInCycle,
          nextTier.requiredPost90NegativeUrines - cleanUrinePost90Days,
        ),
      )
    : 0;

  const prescriptionOk =
    patient.status === 'Aktif' &&
    !isPrescriptionExpired(patient.activePrescription.expiryDate, refDateIso);

  const isEligibleByLaw =
    prescriptionOk && currentMissedDays === 0 && maxEligibleBottles >= 1;

  const rawBypass = patient.dbbAssessment?.bypassApproval;
  const bypassInvalidatedByUrine = Boolean(
    rawBypass &&
      latestPositiveUrine &&
      latestPositiveUrine.testDate >= rawBypass.approvedAt.slice(0, 10),
  );
  const activeBypass =
    prescriptionOk &&
    !bypassInvalidatedByUrine &&
    rawBypass &&
    rawBypass.active &&
    rawBypass.bottleReturnSlipAgreed &&
    rawBypass.requestedBottles >= 1 &&
    rawBypass.requestedBottles <= DBB_MAX_BOTTLES
      ? rawBypass
      : null;

  const isBypassActive = Boolean(activeBypass);
  const effectiveMaxBottlesWithBypass = activeBypass
    ? Math.max(
        isEligibleByLaw ? maxEligibleBottles : 0,
        Math.min(DBB_MAX_BOTTLES, activeBypass.requestedBottles),
      )
    : isEligibleByLaw
      ? maxEligibleBottles
      : 0;

  return {
    isEligibleByLaw,
    isBypassActive,
    activeBypass,
    effectiveMaxBottlesWithBypass,
    maxEligibleBottles: isEligibleByLaw ? maxEligibleBottles : 0,
    cycleStartDate,
    effectiveStreakStartDate,
    streakDays,
    currentMissedDays,
    hasMissedAttendanceInCycle,
    lastMissedDate: latestMissedRecord?.dispensedDate,
    latestPositiveUrineDate: latestPositiveUrine?.testDate,
    latestPositiveUrineSummary: latestPositiveUrine?.summary,
    cleanUrineInFirst90Days,
    cleanUrinePost90Days,
    totalCleanUrineInCycle,
    nextTierBottles: nextTier ? nextTier.bottles : null,
    nextTierRequiredDays: nextTier ? nextTier.requiredDays : null,
    daysRemainingForNextTier,
    urinesRemainingForNextTier,
    blockingReasons,
    tiers,
    recommendedCategory: getDbbCategoryForBottles(
      Math.max(1, maxEligibleBottles),
    ),
  };
}

export const evaluateDbbEligibility = evaluatePatientDbbEligibility;
