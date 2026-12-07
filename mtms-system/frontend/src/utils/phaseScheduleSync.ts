import type {
  ClinicalAssessment,
  Patient,
  PhaseScheduleSyncInfo,
  TreatmentPhase,
  UrineScheduleType,
  UrineTestRecord,
} from '../types';
import {
  addDaysToIsoDate,
  diffCalendarDays,
  getTodayIsoDate,
} from './dateFormatters';

/**
 * Synchronizes treatment week, suggested KKM phase, Doctor follow-up cadence, and 5-Strip Urine schedule
 * from patient.startDate:
 * - Minggu 1 (Hari 1–7): Induksi | Susulan Doktor 2x/minggu (setiap 3 hari) | Urin Mingguan (7 hari)
 * - Minggu 2 (Hari 8–14): Pentitratan | Susulan Doktor 2x/minggu (setiap 3 hari) | Urin Mingguan (7 hari)
 * - Minggu 3–4 (Hari 15–28): Pentitratan | Susulan Doktor 1x/minggu (setiap 7 hari) | Urin Mingguan (7 hari)
 * - Minggu 5–8 (Hari 29–56): Pengekalan | Susulan Doktor 2x/bulan (setiap 14 hari) | Urin Dwi-Mingguan (14 hari)
 * - Minggu 9+ (Hari 57+): Pengekalan | Susulan Doktor sekurang-kurangnya setiap 3 bulan (90 hari) | Urin Rawak Bulanan (30 hari)
 */
export function computePhaseScheduleSync(
  patient: Patient,
  clinicalAssessments: ClinicalAssessment[],
  urineTests: UrineTestRecord[],
  refDateIso = getTodayIsoDate(),
): PhaseScheduleSyncInfo {
  const rawDiff = diffCalendarDays(refDateIso, patient.startDate);
  const elapsedDays = Math.max(1, rawDiff + 1);
  const treatmentWeek = Math.max(1, Math.ceil(elapsedDays / 7));

  let suggestedPhase: TreatmentPhase = 'Pengekalan';
  if (treatmentWeek === 1) {
    suggestedPhase = 'Induksi';
  } else if (treatmentWeek <= 4) {
    suggestedPhase = 'Pentitratan';
  }

  let doctorCadenceLabel = 'Sekurang-kurangnya setiap 3 bulan';
  let doctorIntervalDays = 90;
  if (treatmentWeek <= 2) {
    doctorCadenceLabel = '2x / minggu (setiap 3–4 hari)';
    doctorIntervalDays = 3;
  } else if (treatmentWeek <= 4) {
    doctorCadenceLabel = '1x / minggu (setiap 7 hari)';
    doctorIntervalDays = 7;
  } else if (treatmentWeek <= 8) {
    doctorCadenceLabel = '2x / bulan (setiap 14 hari)';
    doctorIntervalDays = 14;
  }

  let urineCadenceLabel = 'Rawak Bulanan (setiap 30 hari)';
  let urineScheduleType: UrineScheduleType = 'Rawak Bulanan';
  let urineIntervalDays = 30;
  if (treatmentWeek <= 4) {
    urineCadenceLabel = 'Mingguan (setiap 7 hari)';
    urineScheduleType = 'Mingguan';
    urineIntervalDays = 7;
  } else if (treatmentWeek <= 8) {
    urineCadenceLabel = 'Dwi-Mingguan (setiap 14 hari)';
    urineScheduleType = 'Dwi-Mingguan';
    urineIntervalDays = 14;
  }

  const latestAssessment = clinicalAssessments
    .filter((c) => c.patientId === patient.id)
    .sort((a, b) => b.visitDate.localeCompare(a.visitDate))[0];

  const latestUrine = urineTests
    .filter((u) => u.patientId === patient.id)
    .sort((a, b) => b.testDate.localeCompare(a.testDate))[0];

  const nextDoctorDueDate = latestAssessment
    ? latestAssessment.nextDoctorFollowUpDate ||
      addDaysToIsoDate(latestAssessment.visitDate, doctorIntervalDays)
    : addDaysToIsoDate(patient.startDate, doctorIntervalDays);

  const nextUrineDueDate = latestUrine
    ? addDaysToIsoDate(latestUrine.testDate, urineIntervalDays)
    : patient.startDate;

  return {
    elapsedDays,
    treatmentWeek,
    currentPhase: patient.phase,
    suggestedPhase,
    phaseMismatch: patient.phase !== suggestedPhase,
    doctorCadenceLabel,
    doctorIntervalDays,
    urineCadenceLabel,
    urineScheduleType,
    urineIntervalDays,
    nextDoctorDueDate,
    nextUrineDueDate,
  };
}
