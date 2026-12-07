import type { DispensingRecord } from './dispensing';
import type { Patient, PatientStatus, TreatmentPhase } from './patient';
import type {
  ClinicalAssessment,
  EkgRecord,
  LabScreeningRecord,
  UrineTestRecord,
} from './screening';

export type IncidentCategory =
  | 'Kematian Pesakit'
  | 'Kecurian / Kehilangan Ubat'
  | 'Ancaman / Agresif Terhadap Staf'
  | 'Penyelewengan DBB'
  | 'Kesilapan Dos / Overdos'
  | 'Lain-lain';

export type IncidentStatus = 'Draf' | 'Dihantar ke PKD/JKN';

export interface IncidentReport {
  id: string;
  incidentDate: string; // YYYY-MM-DD
  incidentTime: string; // HH:mm
  category: IncidentCategory;
  patientId?: string;
  patientName?: string;
  methadoneId?: string;
  location: string;
  description: string;
  immediateAction: string;
  policeReportFiled: boolean;
  policeReportNo?: string;
  status: IncidentStatus;
  reportedBy: string;
  createdAt: string;
  updatedAt: string;
}

export type OfficialDocumentType =
  | 'Kad ID (Lamp. 7)'
  | 'Surat Perpindahan (Lamp. 27)'
  | 'Surat Perjalanan (Lamp. 15/16/18)'
  | 'Kontrak DBB (Lamp. 13)'
  | 'Slip Pemulangan Botol DBB'
  | 'Surat Pengesahan Majikan'
  | 'Borang Inden Psikotropik'
  | 'Laporan Beban Kerja Farmasi'
  | 'Laporan Audit Lejar Psikotropik'
  | 'Reten Bulanan Kelompok (Batch)';

export interface OfficialDocumentLog {
  id: string;
  docType: OfficialDocumentType;
  patientId: string;
  patientName: string;
  methadoneId: string;
  details: string;
  issuedBy: string;
  issuedAt: string;
}

export interface CompiledMonthlyReport {
  year: number;
  month: number; // 1-12
  monthLabel: string;
  lampiran24A: {
    cumulativeRegistered: number;
    activePatients: number;
    newRegistrations: number;
    exitedOrSuspendedOrTransferred: number;
    phaseCounts: {
      Induksi: number;
      Pentitratan: number;
      Pengekalan: number;
    };
    highDoseOver100MgCount: number;
    dotSessionsCount: number;
    dbbSessionsCount: number;
  };
  lampiran24B: {
    urineTotalTests: number;
    urinePositiveByStrip: {
      heroin: number;
      thc: number;
      benzo: number;
      meth: number;
      amp: number;
    };
    infectiousCounts: {
      hivScreened: number;
      hivPositive: number;
      hepBScreened: number;
      hepBPositive: number;
      hepCScreened: number;
      hepCPositive: number;
      tbScreened: number;
      tbAbnormal: number;
    };
    ledgerSummary: {
      openingBalanceMl: number;
      totalInMl: number;
      totalOutMl: number;
      closingBalanceMl: number;
    };
  };
}

export interface IndividualPatientMonthlySummaryRow {
  patientId: string;
  methadoneId: string;
  fullName: string;
  icNumber: string;
  phase: TreatmentPhase;
  status: PatientStatus;
  currentDoseMg: number;
  dotSessions: number;
  dbbSessions: number;
  dbbBottlesTotal: number;
  splitDoseSessions: number;
  tcaAgencySessions: number;
  totalDispensingSessions: number;
  totalSyrupMl: number;
  followUpCount: number;
  urineCount: number;
  urinePositiveCount: number;
  labCount: number;
  ekgCount: number;
  incidentCount: number;
  documentCount: number;
}

export interface IndividualPatientMonthlyReport {
  year: number;
  month: number;
  monthPrefix: string;
  monthLabel: string;
  patient: Patient;
  summary: IndividualPatientMonthlySummaryRow;
  dispensingRecords: DispensingRecord[];
  clinicalAssessments: ClinicalAssessment[];
  urineTests: UrineTestRecord[];
  labScreeningsInMonth: LabScreeningRecord[];
  latestLabReference: LabScreeningRecord | null;
  ekgRecordsInMonth: EkgRecord[];
  latestEkgReference: EkgRecord | null;
  incidentReports: IncidentReport[];
  officialDocumentLogs: OfficialDocumentLog[];
}

export type PppScreeningTestCategory =
  | 'Ujian Urin 5-Strip'
  | 'RTK HIV'
  | 'RTK Hepatitis B'
  | 'RTK Hepatitis C'
  | 'RPR (Sifilis)';

export interface PppWorkloadLineItem {
  id: string;
  recordDate: string; // YYYY-MM-DD
  recordedAtTimestamp: string; // ISO timestamp
  patientId: string;
  methadoneId: string;
  patientName: string;
  icNumber: string;
  testCategory: PppScreeningTestCategory;
  scheduleOrContext: string;
  result: string;
  details: string;
  performedBy: string;
}

export interface PppWorkloadReport {
  year: number;
  month: number;
  monthPrefix: string;
  monthLabel: string;
  generatedAt: string;
  counts: {
    totalExecuted: number;
    urineTests: number;
    rtkHiv: number;
    rtkHepB: number;
    rtkHepC: number;
    rprTests: number;
    positiveFindings: number;
  };
  items: PppWorkloadLineItem[];
  urineRecords: UrineTestRecord[];
}

export interface MoWorkloadLineItem {
  id: string;
  visitDate: string; // YYYY-MM-DD
  recordedAtTimestamp: string; // ISO timestamp
  patientId: string;
  methadoneId: string;
  patientName: string;
  icNumber: string;
  treatmentWeek: number;
  currentPhase: TreatmentPhase;
  suggestedPhase: TreatmentPhase;
  currentDoseMg: number;
  otiScore?: number;
  whoqolScore?: number;
  clinicalNotes: string;
  nextDoctorFollowUpDate: string;
  nextUrineDueDate: string;
  clinicianName: string;
}

export interface MoWorkloadReport {
  year: number;
  month: number;
  monthPrefix: string;
  monthLabel: string;
  generatedAt: string;
  counts: {
    totalFollowUps: number;
    uniquePatients: number;
    phaseBreakdown: {
      Induksi: number;
      Pentitratan: number;
      Pengekalan: number;
    };
    avgOtiScore: number | null;
    avgWhoqolScore: number | null;
  };
  items: MoWorkloadLineItem[];
}

export interface DailyAttendancePatientItem {
  patientId: string;
  methadoneId: string;
  fullName: string;
  icNumber: string;
  phase: TreatmentPhase;
  doseMg: number;
  phone: string;
  expectedCategory: string;
  attendanceStatus: 'Hadir' | 'Tidak Hadir' | 'Liputan DBB Aktif';
  dispensingSummary: string;
  volumeMl: number;
  bottleCount: number;
  missedDays: number;
}

export interface DailyClinicReport {
  dateIso: string;
  dateLabel: string;
  generatedAt: string;
  attendance: {
    totalActivePatients: number;
    expectedCount: number; // Sepatutnya hadir di kaunter pada tarikh ini
    attendedCount: number; // Hadir & direkodkan pendispensan
    absentCount: number; // Tidak hadir daripada senarai sepatutnya hadir
    coveredByPriorDbbCount: number; // Pesakit aktif sedang dalam tempoh DBB yang dibekalkan hari terdahulu
    attendanceRatePct: number;
    byCategory: {
      dot: number;
      dotDbb: number;
      splitDose: number;
      tcaOrBypass: number;
    };
    attendedList: DailyAttendancePatientItem[];
    absentList: DailyAttendancePatientItem[];
    coveredByPriorDbbList: DailyAttendancePatientItem[];
  };
  ledgerAndStock: {
    openingBalanceMl: number;
    stockInMl: number;
    dispensingOutMl: number;
    dispensingOutStrengthMg: number;
    stockAdjustmentOutMl: number;
    totalOutMl: number;
    closingSystemBalanceMl: number;
    liveCurrentBalanceMl: number;
    liveCurrentBalanceStrengthMg: number;
    defaultStockStatusNote: string;
    dotVolumeMl: number;
    dbbVolumeMl: number;
    dbbBottlesIssued: number;
    splitDoseVolumeMl: number;
    tcaVolumeMl: number;
    reconciliation: {
      recorded: boolean;
      systemBalanceMl: number;
      physicalBalanceMl: number;
      varianceMl: number; // < 0 means Kuantiti Kurang
      hasShortfall: boolean;
      varianceReason: string;
      verifiedBy: string;
      verifiedAt: string;
    } | null;
    ledgerEntries: import('./ledger').PsychotropicLedgerEntry[];
    dispensingRecords: DispensingRecord[];
    stockAdjustments: import('./ledger').PsychotropicLedgerEntry[];
  };
  proceduresAndScreening: {
    totalProcedures: number;
    newRegistrations: Patient[];
    urineTests: UrineTestRecord[];
    labScreenings: LabScreeningRecord[];
    ekgRecords: EkgRecord[];
    clinicalAssessments: ClinicalAssessment[];
    doctorOverrides: DispensingRecord[];
    dbbBypassApprovals: Array<{
      patientId: string;
      methadoneId: string;
      patientName: string;
      reasonType: string;
      amalanReason: string;
      requestedBottles: number;
      pharmacistName: string;
      approvedAt: string;
    }>;
    officialDocuments: OfficialDocumentLog[];
  };
  incidentsAndAudit: {
    incidentReports: IncidentReport[];
    auditLogsCount: number;
    keyAuditLogs: Array<{
      id: string;
      timestamp: string;
      userName: string;
      role: string;
      module: string;
      action: string;
      details: string;
    }>;
  };
}

export type PharmacistWorkloadCategory =
  | 'Pendispensan DOT'
  | 'Pendispensan DBB'
  | 'Split Dose / TCA'
  | 'Kelulusan Bypass DBB'
  | 'Penerimaan Stok (Masuk)'
  | 'Borang Inden Stok'
  | 'Check & Found / Pelarasan';

export interface PharmacistWorkloadLineItem {
  id: string;
  recordDate: string;
  recordTime: string;
  recordedAtTimestamp: string;
  category: PharmacistWorkloadCategory;
  referenceNo: string;
  patientOrTarget: string;
  doseMg?: number;
  bottlesCount?: number;
  volumeMl: number;
  balanceAfterMl?: number;
  details: string;
  performedBy: string;
}

export interface PharmacistDispensingLineItem {
  id: string;
  dispensingRecordId: string;
  fileNo: string;
  dispensedDate: string;
  dispensedAt: string;
  dispensedTimestampLabel: string;
  patientName: string;
  methadoneId: string;
  address: string;
  prescriptionSerialNo: string;
  regimenLabel: string;
  doseMg: number;
  totalDoseMg: number;
  volumeMl: number;
  strengthMgPerMl: number;
  doseMgMlLabel: string;
  bottleCount: number;
  verifiedBy: string;
  dispensedBy: string;
  notes?: string;
}

export interface PharmacistWorkloadReport {
  year: number;
  month: number;
  monthPrefix: string;
  monthLabel: string;
  targetDateIso: string;
  generatedAt: string;
  dailyUsage: import('./ledger').DailyLedgerUsageSummary;
  counts: {
    totalTransactions: number;
    dispensingEvents: number;
    uniquePatientsDispensed: number;
    dotCount: number;
    dbbCount: number;
    dbbBottlesIssued: number;
    totalDispensedMl: number;
    totalDispensedMg: number;
    bypassApprovals: number;
    stockInCount: number;
    stockInMl: number;
    indentCount: number;
    checkFoundAndAdjustments: number;
  };
  items: PharmacistWorkloadLineItem[];
  dispensingLineListing: PharmacistDispensingLineItem[];
}

export interface DailyPsychotropicAuditReport {
  dateIso: string;
  dateLabel: string;
  generatedAt: string;
  summary: import('./ledger').DailyLedgerUsageSummary;
  reconciliation: import('./ledger').DailyReconciliation | null;
  ledgerEntries: import('./ledger').PsychotropicLedgerEntry[];
  indentsOnDate: import('./ledger').PsychotropicIndentRecord[];
  auditTrailEntries: import('./settings').AuditLogEntry[];
  stockStatusNote: string;
}

export interface BatchRetenIncludeOptions {
  includeComparisonSummary: boolean;
  includeLampiran24AB: boolean;
  includePppWorkloadSummary: boolean;
  includeMoWorkloadSummary: boolean;
}

export interface BatchMonthlyRetenItem {
  year: number;
  month: number; // 1-12
  key: string; // YYYY-MM
  monthlyReport: CompiledMonthlyReport;
  pppWorkload?: PppWorkloadReport;
  moWorkload?: MoWorkloadReport;
}

export type RetenTier = 'PKD' | 'JKN' | 'KKM';

export interface MonthlyRetenSubmission {
  id: string;
  periodKey: string; // YYYY-MM
  year: number;
  month: number; // 1-12
  pkdSubmittedAt?: string;
  pkdSubmittedBy?: string;
  jknSubmittedAt?: string;
  jknSubmittedBy?: string;
  kkmSubmittedAt?: string;
  kkmSubmittedBy?: string;
  notes?: string;
  updatedAt: string;
}
