import type {
  AuthSession,
  IncidentCategory,
  IncidentReport,
  IncidentStatus,
  MtmsDatabase,
  OfficialDocumentLog,
  OfficialDocumentType,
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
