import { isDoctorOrAdmin } from '../constants/rolesAndPermissions';
import type {
  DispensingRecord,
  MissedDoseEvaluation,
  Patient,
  UserRole,
} from '../types';
import {
  daysUntilExpiry,
  diffCalendarDays,
  getTodayIsoDate,
  isPrescriptionExpired,
} from './dateFormatters';

/**
 * Calculates consecutive missed days based on the latest DOT or DBB coverage end date.
 * If last coverage ended yesterday (diff === 1), missed days is 0 (patient is on time today).
 */
export function calculateMissedDays(
  patientId: string,
  dispensingRecords: DispensingRecord[],
  refDateIso = getTodayIsoDate(),
): number {
  const patientRecords = dispensingRecords
    .filter((r) => r.patientId === patientId && !r.voided)
    .sort((a, b) => {
      const endCompare = (b.coverageEndDate || b.dispensedDate).localeCompare(
        a.coverageEndDate || a.dispensedDate,
      );
      if (endCompare !== 0) return endCompare;
      return b.dispensedAt.localeCompare(a.dispensedAt);
    });

  if (patientRecords.length === 0) {
    return 0;
  }

  const latest = patientRecords[0];
  const lastCovered = latest.coverageEndDate || latest.dispensedDate;
  if (lastCovered >= refDateIso) {
    return 0;
  }

  const diff = diffCalendarDays(refDateIso, lastCovered);
  return Math.max(0, diff - 1);
}

/**
 * Checks whether a DOT dose has already been dispensed for the patient today.
 */
export function hasDispensedDotToday(
  patientId: string,
  dispensingRecords: DispensingRecord[],
  todayIso = getTodayIsoDate(),
): boolean {
  return dispensingRecords.some(
    (r) =>
      !r.voided &&
      r.patientId === patientId &&
      r.dispensedDate === todayIso &&
      r.dispensingType === 'DOT',
  );
}

/**
 * KKM Methadone SOP (2nd Edition, May 2016) Missed-Dose Guardrails:
 * - 0–2 hari: Selamat, dos asal dikekalkan.
 * - 3 hari: Amaran, pengurangan dos automatik (50% jika > 60mg; 30mg jika 30-60mg; dos asal jika < 30mg).
 * - 4 hari: Disekat untuk bukan doktor, cadang min(40mg, 50% dos asal), perlu pengesahan Pegawai Perubatan/Admin.
 * - >= 5 hari: Sekatan penuh, wajib penilaian semula / re-induksi oleh Pegawai Perubatan/Admin.
 */
export function evaluateMissedDoseGuardrail(
  missedDays: number,
  originalDoseMg: number,
  userRole?: UserRole,
): MissedDoseEvaluation {
  const doctorOrAdmin = isDoctorOrAdmin(userRole);

  if (missedDays <= 2) {
    return {
      missedDays,
      severity: 'safe',
      originalDoseMg,
      suggestedDoseMg: originalDoseMg,
      requiresDoctorOverride: false,
      blockedForCurrentRole: false,
      title: 'Kehadiran Mematuhi SOP (0–2 Hari Tertinggal)',
      message: 'Tiada pengurangan dos diperlukan. Teruskan pendispensan mengikut dos preskripsi aktif.',
      sopReference: 'SOP KKM Edisi ke-2 · Jadual Pengendalian Dos Tertinggal',
    };
  }

  if (missedDays === 3) {
    let suggested = originalDoseMg;
    if (originalDoseMg > 60) {
      suggested = Math.round(originalDoseMg * 0.5);
    } else if (originalDoseMg >= 30) {
      suggested = 30;
    }

    return {
      missedDays,
      severity: 'warning',
      originalDoseMg,
      suggestedDoseMg: suggested,
      requiresDoctorOverride: false,
      blockedForCurrentRole: false,
      title: 'Amaran Dos Tertinggal (3 Hari)',
      message: `Pesakit tertinggal 3 hari berturut-turut. Dos disyorkan dikurangkan daripada ${originalDoseMg} mg kepada ${suggested} mg mengikut garis panduan KKM.`,
      sopReference: 'SOP KKM Edisi ke-2 · Tertinggal 3 Hari',
    };
  }

  if (missedDays === 4) {
    const suggested = Math.min(40, Math.round(originalDoseMg * 0.5));
    return {
      missedDays,
      severity: 'blocked_non_doctor',
      originalDoseMg,
      suggestedDoseMg: suggested,
      requiresDoctorOverride: true,
      blockedForCurrentRole: !doctorOrAdmin,
      title: 'Sekatan SOP: Tertinggal 4 Hari Berturut-Turut',
      message: `Toleransi opioid mungkin menurun. Cadangan dos: ${suggested} mg (maksimum 40 mg atau 50% dos asal). Memerlukan kebenaran Pegawai Perubatan / Admin dengan alasan bertulis.`,
      sopReference: 'SOP KKM Edisi ke-2 · Tertinggal 4 Hari',
    };
  }

  const reinductionDose = Math.min(30, Math.max(20, Math.round(originalDoseMg * 0.4)));
  return {
    missedDays,
    severity: 'blocked_full',
    originalDoseMg,
    suggestedDoseMg: reinductionDose,
    requiresDoctorOverride: true,
    blockedForCurrentRole: true,
    title: `Sekatan Penuh SOP: Tertinggal ${missedDays} Hari (≥ 5 Hari)`,
    message:
      'Toleransi opioid dianggap hilang. Pemberian dos asal dilarang. Wajib penilaian semula klinikal dan pengesahan re-induksi oleh Pegawai Perubatan / Admin.',
    sopReference: 'SOP KKM Edisi ke-2 · Tertinggal ≥ 5 Hari (Re-Induksi)',
  };
}

export function getPatientAttentionFlags(
  patient: Patient,
  dispensingRecords: DispensingRecord[],
  ekgThresholdMg = 100,
  refDateIso = getTodayIsoDate(),
) {
  const missedDays = calculateMissedDays(patient.id, dispensingRecords, refDateIso);
  const expired = isPrescriptionExpired(patient.activePrescription.expiryDate, refDateIso);
  const daysLeft = daysUntilExpiry(patient.activePrescription.expiryDate, refDateIso);
  const expiringSoon = !expired && daysLeft <= 7;
  const requiresAnnualEkg = patient.activePrescription.doseMg > ekgThresholdMg;

  return {
    missedDays,
    expired,
    expiringSoon,
    daysLeft,
    requiresAnnualEkg,
    needsAttention:
      patient.status === 'Aktif' &&
      (missedDays >= 3 || expired || expiringSoon || requiresAnnualEkg),
  };
}
