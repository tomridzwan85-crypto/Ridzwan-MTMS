import type {
  AuthSession,
  MtmsDatabase,
  Patient,
  PatientStatus,
  RegimenCategory,
  TreatmentPhase,
} from '../types';
import { addDaysToIsoDate, getTodayIsoDate } from '../utils/dateFormatters';
import { appendAuditLog } from './auditService';
import { generateId } from './storageService';

export function generateNextMethadoneId(
  patients: Patient[],
  year = new Date().getFullYear(),
): string {
  const prefix = `MTM-${year}-`;
  let maxSeq = 0;
  for (const p of patients) {
    if (p.methadoneId.startsWith(prefix)) {
      const seq = Number(p.methadoneId.slice(prefix.length));
      if (!Number.isNaN(seq) && seq > maxSeq) maxSeq = seq;
    }
  }
  return `${prefix}${String(maxSeq + 1).padStart(4, '0')}`;
}

export function generateNextPrescriptionSerial(
  patients: Patient[],
  year = new Date().getFullYear(),
): string {
  const prefix = `RX-${year}-`;
  let maxSeq = 0;
  for (const p of patients) {
    const serial = p.activePrescription?.prescriptionSerialNo || '';
    if (serial.startsWith(prefix)) {
      const seq = Number(serial.slice(prefix.length));
      if (!Number.isNaN(seq) && seq > maxSeq) maxSeq = seq;
    }
  }
  const nextSeq = Math.max(maxSeq + 1, patients.length + 1);
  return `${prefix}${String(nextSeq).padStart(4, '0')}`;
}

export function resolvePatientFileNo(
  patient: Pick<Patient, 'fileNo' | 'methadoneId'>,
): string {
  return patient.fileNo?.trim() || patient.methadoneId;
}

export function resolvePrescriptionSerialNo(
  patient: Pick<Patient, 'methadoneId' | 'activePrescription'>,
): string {
  if (patient.activePrescription?.prescriptionSerialNo?.trim()) {
    return patient.activePrescription.prescriptionSerialNo.trim();
  }
  const year =
    patient.activePrescription?.prescribedDate?.slice(0, 4) ||
    String(new Date().getFullYear());
  const tail = patient.methadoneId.split('-').pop() || '0001';
  return `RX-${year}-${tail.padStart(4, '0')}`;
}

export interface UpsertPatientInput {
  id?: string;
  methadoneId?: string;
  fileNo?: string;
  fullName: string;
  icNumber: string;
  dob: string;
  gender?: 'Lelaki' | 'Perempuan';
  phone: string;
  address: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  startDate: string;
  phase: TreatmentPhase;
  status: PatientStatus;
  defaultRegimen?: RegimenCategory;
  splitMorningMg?: number;
  dbbCycleBottles?: number;
  dbbPickupAnchorDate?: string;
  dsm5Confirmed: boolean;
  consentSigned: boolean;
  parentGuardianConsent?: boolean;
  prescriptionSerialNo?: string;
  doseMg: number;
  prescribedDate: string;
  expiryDate?: string;
  prescribedBy?: string;
  prescriptionNotes?: string;
}

export function upsertPatient(
  db: MtmsDatabase,
  session: AuthSession | null,
  input: UpsertPatientInput,
): { db: MtmsDatabase; patient: Patient } {
  const now = new Date().toISOString();
  const validityDays = db.sopConfig.prescriptionValidityDays || 90;
  const prescribedDate = input.prescribedDate || getTodayIsoDate();
  const expiryDate =
    input.expiryDate || addDaysToIsoDate(prescribedDate, validityDays);

  const normalizedIc = input.icNumber.trim().replace(/[-\s]+/g, '').toLowerCase();
  const duplicateIc = db.patients.find(
    (p) =>
      p.id !== input.id &&
      p.icNumber.trim().replace(/[-\s]+/g, '').toLowerCase() === normalizedIc,
  );
  if (duplicateIc) {
    throw new Error(
      `No. KP/Pasport telah didaftarkan untuk ${duplicateIc.fullName} (${duplicateIc.methadoneId}).`,
    );
  }

  if (input.id) {
    const existing = db.patients.find((p) => p.id === input.id);
    if (!existing) throw new Error('Rekod pesakit tidak ditemui.');

    const resolvedSerial =
      input.prescriptionSerialNo?.trim() ||
      existing.activePrescription.prescriptionSerialNo ||
      generateNextPrescriptionSerial(db.patients, Number(prescribedDate.slice(0, 4)) || new Date().getFullYear());

    const updated: Patient = {
      ...existing,
      fileNo: input.fileNo?.trim() || existing.fileNo || existing.methadoneId,
      fullName: input.fullName.trim(),
      icNumber: input.icNumber.trim(),
      dob: input.dob,
      gender: input.gender || existing.gender,
      phone: input.phone.trim(),
      address: input.address.trim(),
      emergencyContactName: input.emergencyContactName?.trim(),
      emergencyContactPhone: input.emergencyContactPhone?.trim(),
      startDate: input.startDate,
      phase: input.phase,
      status: input.status,
      defaultRegimen: input.defaultRegimen || existing.defaultRegimen || 'DOT',
      splitMorningMg:
        input.defaultRegimen === 'Split Dose'
          ? input.splitMorningMg
          : undefined,
      dbbCycleBottles:
        (input.defaultRegimen || existing.defaultRegimen) === 'DOT & DBB (1-6 Botol)'
          ? Math.min(
              6,
              Math.max(
                1,
                Math.floor(
                  input.dbbCycleBottles ??
                    existing.dbbCycleBottles ??
                    existing.dbbAssessment?.maxDaysAllowed ??
                    2,
                ),
              ),
            )
          : undefined,
      dbbPickupAnchorDate:
        (input.defaultRegimen || existing.defaultRegimen) === 'DOT & DBB (1-6 Botol)'
          ? input.dbbPickupAnchorDate ||
            existing.dbbPickupAnchorDate ||
            input.startDate ||
            existing.startDate
          : undefined,
      dsm5Confirmed: input.dsm5Confirmed,
      consentSigned: input.consentSigned,
      parentGuardianConsent: input.parentGuardianConsent,
      activePrescription: {
        prescriptionSerialNo: resolvedSerial,
        doseMg: Number(input.doseMg),
        prescribedDate,
        expiryDate,
        prescribedBy:
          input.prescribedBy?.trim() ||
          existing.activePrescription.prescribedBy ||
          session?.fullName ||
          'Pegawai Perubatan',
        notes: input.prescriptionNotes?.trim(),
      },
      updatedAt: now,
    };

    const nextPatients = db.patients.map((p) =>
      p.id === updated.id ? updated : p,
    );
    const nextDb = appendAuditLog(
      { ...db, patients: nextPatients },
      session,
      'Pesakit',
      'KEMASKINI_PESAKIT',
      `Rekod pesakit dikemaskini: ${updated.fullName} (Fail: ${updated.fileNo || updated.methadoneId}, Rx: ${resolvedSerial}) · Dos ${updated.activePrescription.doseMg} mg · Regimen ${updated.defaultRegimen} · Fasa ${updated.phase} · Status ${updated.status}.`,
    );
    return { db: nextDb, patient: updated };
  }

  const methadoneId =
    input.methadoneId?.trim() || generateNextMethadoneId(db.patients);
  const fileNo = input.fileNo?.trim() || methadoneId;
  const rxSerial =
    input.prescriptionSerialNo?.trim() ||
    generateNextPrescriptionSerial(
      db.patients,
      Number(prescribedDate.slice(0, 4)) || new Date().getFullYear(),
    );

  const created: Patient = {
    id: generateId('pat'),
    methadoneId,
    fileNo,
    fullName: input.fullName.trim(),
    icNumber: input.icNumber.trim(),
    dob: input.dob,
    gender: input.gender || 'Lelaki',
    phone: input.phone.trim(),
    address: input.address.trim(),
    emergencyContactName: input.emergencyContactName?.trim(),
    emergencyContactPhone: input.emergencyContactPhone?.trim(),
    startDate: input.startDate || getTodayIsoDate(),
    phase: input.phase,
    status: input.status,
    defaultRegimen: input.defaultRegimen || 'DOT',
    splitMorningMg:
      input.defaultRegimen === 'Split Dose' ? input.splitMorningMg : undefined,
    dbbCycleBottles:
      input.defaultRegimen === 'DOT & DBB (1-6 Botol)'
        ? Math.min(6, Math.max(1, Math.floor(input.dbbCycleBottles ?? 2)))
        : undefined,
    dbbPickupAnchorDate:
      input.defaultRegimen === 'DOT & DBB (1-6 Botol)'
        ? input.dbbPickupAnchorDate || input.startDate || getTodayIsoDate()
        : undefined,
    dsm5Confirmed: input.dsm5Confirmed,
    consentSigned: input.consentSigned,
    parentGuardianConsent: input.parentGuardianConsent,
    activePrescription: {
      prescriptionSerialNo: rxSerial,
      doseMg: Number(input.doseMg),
      prescribedDate,
      expiryDate,
      prescribedBy:
        input.prescribedBy?.trim() || session?.fullName || 'Pegawai Perubatan',
      notes: input.prescriptionNotes?.trim(),
    },
    createdAt: now,
    updatedAt: now,
  };

  const nextDb = appendAuditLog(
    { ...db, patients: [created, ...db.patients] },
    session,
    'Pesakit',
    'DAFTAR_PESAKIT',
    `Pesakit baru didaftarkan: ${created.fullName} (Fail: ${fileNo}, Rx: ${rxSerial}) · Dos ${created.activePrescription.doseMg} mg · Regimen ${created.defaultRegimen} · Fasa ${created.phase}.`,
  );
  return { db: nextDb, patient: created };
}

export function deletePatient(
  db: MtmsDatabase,
  session: AuthSession | null,
  patientId: string,
): { db: MtmsDatabase; deletedPatient: Patient } {
  const patient = db.patients.find((p) => p.id === patientId);
  if (!patient) throw new Error('Rekod pesakit tidak ditemui.');

  const hasDispensing = db.dispensingRecords.some(
    (d) => d.patientId === patientId,
  );
  const hasLedger = db.psychotropicLedger.some(
    (l) => l.patientId === patientId,
  );
  const hasIncidents = db.incidentReports.some(
    (r) => r.patientId === patientId,
  );

  if (hasDispensing || hasLedger || hasIncidents) {
    throw new Error(
      'Rekod pesakit yang mempunyai sejarah pendispensan DOT/DBB, lejar psikotropik, atau laporan insiden tidak boleh dipadam demi pematuhan Akta Racun 1952. Sila kemaskini status kepada Tamat atau Berpindah.',
    );
  }

  const nextDbBase: MtmsDatabase = {
    ...db,
    patients: db.patients.filter((p) => p.id !== patientId),
    urineTests: db.urineTests.filter((u) => u.patientId !== patientId),
    labScreenings: db.labScreenings.filter((l) => l.patientId !== patientId),
    ekgRecords: db.ekgRecords.filter((e) => e.patientId !== patientId),
    clinicalAssessments: db.clinicalAssessments.filter(
      (c) => c.patientId !== patientId,
    ),
    officialDocumentLogs: db.officialDocumentLogs.filter(
      (o) => o.patientId !== patientId,
    ),
  };

  const nextDb = appendAuditLog(
    nextDbBase,
    session,
    'Pesakit',
    'PADAM_PESAKIT',
    `Rekod pendaftaran pesakit dipadam: ${patient.fullName} (${patient.methadoneId}, KP: ${patient.icNumber}).`,
  );

  return { db: nextDb, deletedPatient: patient };
}

export function updatePatientPhase(
  db: MtmsDatabase,
  session: AuthSession | null,
  patientId: string,
  newPhase: TreatmentPhase,
): MtmsDatabase {
  const patient = db.patients.find((p) => p.id === patientId);
  if (!patient) throw new Error('Pesakit tidak ditemui.');

  const oldPhase = patient.phase;
  const nextPatients = db.patients.map((p) =>
    p.id === patientId
      ? { ...p, phase: newPhase, updatedAt: new Date().toISOString() }
      : p,
  );

  return appendAuditLog(
    { ...db, patients: nextPatients },
    session,
    'Saringan',
    'SEGERAK_FASA_RAWATAN',
    `Fasa rawatan ${patient.fullName} (${patient.methadoneId}) disegerakkan daripada ${oldPhase} kepada ${newPhase}.`,
  );
}
