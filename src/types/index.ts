import type { StaffAccountRequest, StaffUser, AuthSession } from './auth';
import type {
  FacilitySettings,
  SopConfig,
  AuditLogEntry,
  AdminReferralTicket,
} from './settings';
import type { Patient } from './patient';
import type { DispensingRecord } from './dispensing';
import type {
  PsychotropicLedgerEntry,
  DailyReconciliation,
  PsychotropicIndentRecord,
} from './ledger';
import type {
  UrineTestRecord,
  LabScreeningRecord,
  EkgRecord,
  ClinicalAssessment,
} from './screening';
import type {
  IncidentReport,
  MonthlyRetenSubmission,
  OfficialDocumentLog,
} from './reports';

export * from './auth';
export * from './settings';
export * from './patient';
export * from './dispensing';
export * from './dbb';
export * from './ledger';
export * from './screening';
export * from './reports';

export interface MtmsDatabase {
  version: number;
  facilitySettings: FacilitySettings;
  sopConfig: SopConfig;
  users: StaffUser[];
  staffAccountRequests?: StaffAccountRequest[];
  patients: Patient[];
  dispensingRecords: DispensingRecord[];
  psychotropicLedger: PsychotropicLedgerEntry[];
  psychotropicIndents: PsychotropicIndentRecord[];
  dailyReconciliations: DailyReconciliation[];
  urineTests: UrineTestRecord[];
  labScreenings: LabScreeningRecord[];
  ekgRecords: EkgRecord[];
  clinicalAssessments: ClinicalAssessment[];
  incidentReports: IncidentReport[];
  officialDocumentLogs: OfficialDocumentLog[];
  monthlyRetenSubmissions?: MonthlyRetenSubmission[];
  adminReferrals: AdminReferralTicket[];
  auditLogs: AuditLogEntry[];
  serverRevision?: number;
  lastSyncedAt?: string;
}

export type AppPageId =
  | 'dashboard'
  | 'dispensi'
  | 'patients'
  | 'screening'
  | 'ledger'
  | 'reports'
  | 'settings'
  | 'reference';

export type ToastType = 'success' | 'warning' | 'error' | 'info';

export interface ToastItem {
  id: string;
  type: ToastType;
  title: string;
  message?: string;
}

export type ActiveSession = AuthSession | null;
