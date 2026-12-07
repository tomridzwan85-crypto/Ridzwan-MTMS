import type { TreatmentPhase } from './patient';

export type StripResult = 'Negatif' | 'Positif';

export type UrineScheduleType =
  | 'Baseline'
  | 'Mingguan'
  | 'Dwi-Mingguan'
  | 'Rawak Bulanan';

export interface FiveStripResults {
  heroin: StripResult;
  thc: StripResult;
  benzo: StripResult;
  meth: StripResult;
  amp: StripResult;
}

export interface UrineTestRecord {
  id: string;
  patientId: string;
  testDate: string; // YYYY-MM-DD
  scheduleType: UrineScheduleType;
  strips: FiveStripResults;
  summary: string;
  staffName: string;
  notes?: string;
  createdAt: string;
}

export type LftStatus =
  | 'Normal'
  | 'Abnormal'
  | 'Pending'
  | 'Done Screening Yearly';

export interface LftComponents {
  alt?: number;
  ast?: number;
  alp?: number;
  totalBilirubin?: number;
  albumin?: number;
  totalProtein?: number;
}

export interface LftEvaluationResult {
  autoStatus: LftStatus;
  abnormalFields: {
    field: string;
    label: string;
    value: number;
    upperBound: number;
    unit: string;
  }[];
  missingFields: string[];
  summary: string;
}

export type SerologyStatus = 'Negatif' | 'Positif' | 'Pending';
export type TbXrayStatus = 'Normal' | 'Abnormal / Suspicious TB' | 'Pending';

export interface LabScreeningRecord {
  id: string;
  patientId: string;
  testDate: string; // YYYY-MM-DD
  lft: LftComponents;
  lftStatus: LftStatus;
  lftAutoStatus: LftStatus;
  lftManualOverride?: boolean;
  lftOverrideReason?: string;
  lftOverrideBy?: string;
  isYearlyScreening: boolean;
  nextYearlyDueDate?: string; // YYYY-MM-DD
  hivStatus: SerologyStatus;
  hepBStatus: SerologyStatus;
  hepCStatus: SerologyStatus;
  rprStatus?: SerologyStatus;
  tbXrayStatus: TbXrayStatus;
  tbSymptoms: string[];
  infectiousMonitoringNote?: string;
  recordedBy: string;
  createdAt: string;
}

export type QtcInterpretation = 'Normal' | 'Amaran' | 'Kritikal';

export interface EkgRecord {
  id: string;
  patientId: string;
  testDate: string; // YYYY-MM-DD
  qtcMs: number;
  interpretation: QtcInterpretation;
  notes?: string;
  recordedBy: string;
  createdAt: string;
}

export interface ClinicalAssessment {
  id: string;
  patientId: string;
  visitDate: string; // YYYY-MM-DD
  clinicianName: string;
  treatmentWeek: number;
  currentPhase: TreatmentPhase;
  suggestedPhase: TreatmentPhase;
  otiScore?: number; // Lampiran 5
  whoqolScore?: number; // Lampiran 6
  clinicalNotes: string;
  nextDoctorFollowUpDate: string;
  nextUrineDueDate: string;
  createdAt: string;
}

export interface PhaseScheduleSyncInfo {
  elapsedDays: number;
  treatmentWeek: number;
  currentPhase: TreatmentPhase;
  suggestedPhase: TreatmentPhase;
  phaseMismatch: boolean;
  doctorCadenceLabel: string;
  doctorIntervalDays: number;
  urineCadenceLabel: string;
  urineScheduleType: UrineScheduleType;
  urineIntervalDays: number;
  nextDoctorDueDate: string;
  nextUrineDueDate: string;
}
