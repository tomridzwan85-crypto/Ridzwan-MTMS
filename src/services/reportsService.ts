import { isPharmacyOrAdmin } from '../constants/rolesAndPermissions';
import { MALAY_MONTHS } from '../constants/sopDefaults';
import type {
  AuthSession,
  IncidentCategory,
  IncidentReport,
  IncidentStatus,
  MonthlyRetenSubmission,
  MtmsDatabase,
  OfficialDocumentLog,
  OfficialDocumentType,
  RetenTier,
} from '../types';
import { appendAuditLog } from './auditService';
import { generateId } from './storageService';

export function createIncidentReport(
  db: MtmsDatabase,
  session: AuthSession | null,
  payload: {
    incidentDate: string;
    incidentTime: string;
    category: IncidentCategory;
    patientId?: string;
    location: string;
    description: string;
    immediateAction: string;
    policeReportFiled: boolean;
    policeReportNo?: string;
    status: IncidentStatus;
  },
): { db: MtmsDatabase; report: IncidentReport } {
  const patient = payload.patientId
    ? db.patients.find((p) => p.id === payload.patientId)
    : undefined;
  const nowIso = new Date().toISOString();

  const report: IncidentReport = {
    id: generateId('inc'),
    incidentDate: payload.incidentDate,
    incidentTime: payload.incidentTime,
    category: payload.category,
    patientId: patient?.id,
    patientName: patient?.fullName,
    methadoneId: patient?.methadoneId,
    location: payload.location.trim(),
    description: payload.description.trim(),
    immediateAction: payload.immediateAction.trim(),
    policeReportFiled: payload.policeReportFiled,
    policeReportNo: payload.policeReportFiled
      ? payload.policeReportNo?.trim()
      : undefined,
    status: payload.status,
    reportedBy: session?.fullName || 'Staf Bertugas',
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const nextDb = appendAuditLog(
    { ...db, incidentReports: [report, ...db.incidentReports] },
    session,
    'Laporan',
    'NOTIFIKASI_INSIDEN_LAMPIRAN_26',
    `Notifikasi insiden (${report.category}) pada ${report.incidentDate} di ${report.location} direkodkan (${report.status}).`,
  );

  return { db: nextDb, report };
}

export function updateIncidentStatus(
  db: MtmsDatabase,
  session: AuthSession | null,
  incidentId: string,
  status: IncidentStatus,
): MtmsDatabase {
  const target = db.incidentReports.find((r) => r.id === incidentId);
  if (!target) throw new Error('Laporan insiden tidak ditemui.');

  const updated = db.incidentReports.map((r) =>
    r.id === incidentId
      ? { ...r, status, updatedAt: new Date().toISOString() }
      : r,
  );

  return appendAuditLog(
    { ...db, incidentReports: updated },
    session,
    'Laporan',
    'KEMASKINI_STATUS_INSIDEN',
    `Status insiden ${target.category} (${target.incidentDate}) dikemaskini kepada "${status}".`,
  );
}

export function recordOfficialDocumentIssued(
  db: MtmsDatabase,
  session: AuthSession | null,
  payload: {
    docType: OfficialDocumentType;
    patientId: string;
    details: string;
  },
): MtmsDatabase {
  const patient = db.patients.find((p) => p.id === payload.patientId);
  if (!patient) throw new Error('Pesakit tidak ditemui.');

  const log: OfficialDocumentLog = {
    id: generateId('doc'),
    docType: payload.docType,
    patientId: patient.id,
    patientName: patient.fullName,
    methadoneId: patient.methadoneId,
    details: payload.details.trim(),
    issuedBy: session?.fullName || 'Staf Bertugas',
    issuedAt: new Date().toISOString(),
  };

  return appendAuditLog(
    { ...db, officialDocumentLogs: [log, ...db.officialDocumentLogs] },
    session,
    'Laporan',
    'JANA_DOKUMEN_RASMI',
    `${log.docType} dijana untuk ${patient.fullName} (${patient.methadoneId}) — ${log.details}.`,
  );
}

export function markMonthlyRetenSubmitted(
  db: MtmsDatabase,
  session: AuthSession | null,
  payload: {
    year: number;
    month: number;
    tier: RetenTier;
    submitted?: boolean;
    notes?: string;
  },
): MtmsDatabase {
  if (!isPharmacyOrAdmin(session?.role)) {
    throw new Error(
      'Hanya Admin atau Pegawai Farmasi boleh mengesahkan status penghantaran reten bulanan.',
    );
  }

  const periodKey = `${payload.year}-${String(payload.month).padStart(2, '0')}`;
  const periodLabel = `${MALAY_MONTHS[payload.month - 1] || payload.month} ${payload.year}`;
  const nowIso = new Date().toISOString();
  const staffName = session?.fullName || 'Admin / Pegawai Farmasi';
  const markAsDone = payload.submitted !== false;

  const existingList = db.monthlyRetenSubmissions || [];
  const existing = existingList.find((s) => s.periodKey === periodKey);

  const base: MonthlyRetenSubmission = existing || {
    id: generateId('ret'),
    periodKey,
    year: payload.year,
    month: payload.month,
    updatedAt: nowIso,
  };

  const updatedRecord: MonthlyRetenSubmission = {
    ...base,
    notes: payload.notes?.trim() || base.notes,
    updatedAt: nowIso,
  };

  if (payload.tier === 'PKD') {
    updatedRecord.pkdSubmittedAt = markAsDone ? nowIso : undefined;
    updatedRecord.pkdSubmittedBy = markAsDone ? staffName : undefined;
  } else if (payload.tier === 'JKN') {
    updatedRecord.jknSubmittedAt = markAsDone ? nowIso : undefined;
    updatedRecord.jknSubmittedBy = markAsDone ? staffName : undefined;
  } else {
    updatedRecord.kkmSubmittedAt = markAsDone ? nowIso : undefined;
    updatedRecord.kkmSubmittedBy = markAsDone ? staffName : undefined;
  }

  const nextList = [
    updatedRecord,
    ...existingList.filter((s) => s.periodKey !== periodKey),
  ];

  return appendAuditLog(
    { ...db, monthlyRetenSubmissions: nextList },
    session,
    'Laporan',
    markAsDone ? 'SAHKAN_HANTAR_RETEN_BULANAN' : 'BATAL_STATUS_HANTAR_RETEN',
    `${markAsDone ? 'Mengesahkan penghantaran' : 'Menetapkan semula status'} Reten Bulanan ${periodLabel} (Lampiran 24A & 24B) peringkat ${payload.tier} oleh ${staffName}.`,
  );
}

