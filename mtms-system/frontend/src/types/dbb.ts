import type { DbbMode } from './dispensing';

export type DbbBypassReasonType = 'TCA' | 'Perjalanan Mendesak' | 'Perkara Peribadi';

export interface DbbBypassApproval {
  active: boolean;
  reasonType: DbbBypassReasonType;
  amalanReason: string;
  evidenceSummary: string;
  evidenceReferenceNo?: string;
  evidenceVerifiedByStaff: string;
  requestedBottles: number; // Min 1 & Max 6 botol
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  notes?: string;
  approvedByPharmacistId: string;
  approvedByPharmacistName: string;
  approvedByPharmacistRegNo?: string;
  approvedAt: string; // ISO timestamp
  bottleReturnSlipAgreed: boolean;
  bottleReturnDueDate: string; // YYYY-MM-DD
  usedForDispensingId?: string;
}

export type DbbCategory =
  | 'Peringkat 1 (1 Botol · 90 Hari)'
  | 'Peringkat 2 (2 Botol · 120 Hari)'
  | 'Peringkat 3 (3 Botol · 150 Hari)'
  | 'Peringkat 4 (4 Botol · 180 Hari)'
  | 'Peringkat 5 (5 Botol · 210 Hari)'
  | 'Peringkat 6 (6 Botol · 240 Hari)'
  | 'Bypass Pegawai Farmasi (1-6 Botol)'
  | 'Standard (1-3 Hari)'
  | 'Lanjutan Pasukan (4-6 Hari)';

export interface DbbStabilityChecklistState {
  attendanceCompliant: boolean;
  stableDose: boolean;
  safeStorageConfirmed: boolean;
  noRecentIntoxication: boolean;
  urineClean: boolean;
}

export interface DbbAssessment {
  eligible: boolean;
  maxDaysAllowed: number; // Had botol DBB dibenarkan (0 jika ditarik balik, atau 1 hingga 6 botol)
  category: DbbCategory;
  teamExtensionNote?: string;
  supportingDocRef?: string;
  contractSigned: boolean; // Lampiran 13
  contractSignedDate?: string;
  checklist: DbbStabilityChecklistState;
  approvedBy?: string;
  approvedAt?: string;
  revokedReason?: string;
  revokedAt?: string;
  cycleResetDate?: string;
  bypassApproval?: DbbBypassApproval;
  notes?: string;
}

export interface DbbProgressionTier {
  bottles: number;
  requiredDays: number;
  requiredTotalNegativeUrines: number;
  requiredPost90NegativeUrines: number;
  achieved: boolean;
}

export interface DbbEligibilityEvaluation {
  isEligibleByLaw: boolean;
  isBypassActive: boolean;
  activeBypass: DbbBypassApproval | null;
  effectiveMaxBottlesWithBypass: number;
  maxEligibleBottles: number;
  cycleStartDate: string;
  effectiveStreakStartDate: string;
  streakDays: number;
  currentMissedDays: number;
  hasMissedAttendanceInCycle: boolean;
  lastMissedDate?: string;
  latestPositiveUrineDate?: string;
  latestPositiveUrineSummary?: string;
  cleanUrineInFirst90Days: number;
  cleanUrinePost90Days: number;
  totalCleanUrineInCycle: number;
  nextTierBottles: number | null;
  nextTierRequiredDays: number | null;
  daysRemainingForNextTier: number;
  urinesRemainingForNextTier: number;
  blockingReasons: string[];
  tiers: DbbProgressionTier[];
  recommendedCategory: DbbCategory;
}

export interface DbbCalculationResult {
  doseMg: number;
  days: number;
  mode: DbbMode;
  totalDoseUnits: number;
  bottleCount: number;
  syrupPerUnitMl: number;
  totalSyrupMl: number;
  recommendedDilutionPerBottleMl: number;
  isDilutionExempt: boolean;
  ruleExplanation: string;
}
