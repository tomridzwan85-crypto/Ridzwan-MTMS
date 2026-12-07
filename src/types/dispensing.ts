import type { DbbBypassReasonType } from './dbb';

export type DispensingType = 'DOT' | 'DBB';

export type DbbMode = 'Standard' | 'Mod Ramadan' | 'Split-Dose';

export type RegimenCategory =
  | 'DOT'
  | 'DOT & DBB (1-6 Botol)'
  | 'Split Dose'
  | 'Request Due to TCA other agency';

export interface DispensingRecord {
  id: string;
  patientId: string;
  patientName: string;
  methadoneId: string;
  fileNo?: string;
  patientAddress?: string;
  prescriptionSerialNo?: string;
  verifiedBy?: string;
  dispensingType: DispensingType;
  regimenCategory?: RegimenCategory;
  mode?: DbbMode;
  doseMg: number;
  volumeMl: number; // Undiluted syrup volume (doseMg / 5)
  dilutionMl: number; // Final diluted volume per bottle (0 if exempt > 6 days)
  isDilutionExempt?: boolean;
  bottleCount: number;
  daysSupply: number;
  coverageStartDate: string; // YYYY-MM-DD
  coverageEndDate: string; // YYYY-MM-DD
  dispensedDate: string; // YYYY-MM-DD
  dispensedAt: string; // ISO timestamp
  dispensedBy: string;
  notes?: string;
  missedDaysAtDispense: number;
  overrideUsed: boolean;
  overrideBy?: string;
  overrideReason?: string;
  isSahurDbb?: boolean;
  splitMorningDoseMg?: number;
  splitEveningDoseMg?: number;
  tcaAgencyName?: string;
  tcaAppointmentDate?: string;
  tcaReferenceNo?: string;
  isBypassDbb?: boolean;
  bypassReasonType?: DbbBypassReasonType;
  bypassAmalanReason?: string;
  bypassEvidenceSummary?: string;
  bypassEvidenceRefNo?: string;
  bypassApprovedByPharmacist?: string;
  bottleReturnAgreed?: boolean;
  bottleReturnDueDate?: string;
  bottleReturnStatus?:
    | 'Menunggu Pulangan'
    | 'Selesai Dipulangkan'
    | 'Separa / Tertunggak'
    | 'Hilang dengan Laporan';
  bottlesReturnedCount?: number;
  bottlesReturnedAt?: string;
  bottleReturnVerifiedBy?: string;
  bottleReturnNotes?: string;
  batchNo?: string;
  clinicalOverrideApprovedBy?: string;
  clinicalOverrideReason?: string;
  splitEveningBottleStatus?: 'Dibekalkan' | 'Dimaklumkan Selesai';
  voided?: boolean;
  voidedAt?: string;
  voidedBy?: string;
  voidReason?: string;
  voidApprovedByPharmacist?: string;
  voidLedgerEntryId?: string;
}

export type MissedDoseSeverity = 'safe' | 'warning' | 'blocked_non_doctor' | 'blocked_full';

export interface MissedDoseEvaluation {
  missedDays: number;
  severity: MissedDoseSeverity;
  originalDoseMg: number;
  suggestedDoseMg: number;
  requiresDoctorOverride: boolean;
  blockedForCurrentRole: boolean;
  title: string;
  message: string;
  sopReference: string;
}
