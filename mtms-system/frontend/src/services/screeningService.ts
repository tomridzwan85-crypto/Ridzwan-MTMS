import type {
  AuthSession,
  ClinicalAssessment,
  EkgRecord,
  FiveStripResults,
  LabScreeningRecord,
  LftComponents,
  LftStatus,
  MtmsDatabase,
  QtcInterpretation,
  SerologyStatus,
  TbXrayStatus,
  UrineScheduleType,
  UrineTestRecord,
} from '../types';
import { addDaysToIsoDate, getTodayIsoDate } from '../utils/dateFormatters';
import { triggerDbbResetOnPositiveUrine } from '../utils/dbbCalculator';
import { evaluateLftStatus } from '../utils/lftEvaluator';
import { computePhaseScheduleSync } from '../utils/phaseScheduleSync';
import { appendAuditLog } from './auditService';
import { generateId } from './storageService';

function getPositiveUrineLabels(strips: FiveStripResults): string[] {
  const positiveLabels: string[] = [];
  if (strips.heroin === 'Positif') positiveLabels.push('Heroin');
  if (strips.thc === 'Positif') positiveLabels.push('THC');
  if (strips.benzo === 'Positif') positiveLabels.push('Benzo');
  if (strips.meth === 'Positif') positiveLabels.push('Meth');
  if (strips.amp === 'Positif') positiveLabels.push('Amp');
  return positiveLabels;
}

export function recordFiveStripUrineTest(
  db: MtmsDatabase,
  session: AuthSession | null,
  payload: {
    patientId: string;
    testDate: string;
    scheduleType: UrineScheduleType;
    strips: FiveStripResults;
    staffName?: string;
    notes?: string;
  },
): {
  db: MtmsDatabase;
  record: UrineTestRecord;
  dbbRevoked: boolean;
  dbbCycleReset: boolean;
} {
  const patient = db.patients.find((p) => p.id === payload.patientId);
  if (!patient) throw new Error('Pesakit tidak ditemui.');

  const positiveLabels = getPositiveUrineLabels(payload.strips);
  const hasPositive = positiveLabels.length > 0;
  const summary = !hasPositive
    ? '5/5 Negatif'
    : `Positif: ${positiveLabels.join(', ')}`;

  const testDate = payload.testDate || getTodayIsoDate();
  const nowIso = new Date().toISOString();

  const record: UrineTestRecord = {
    id: generateId('urn'),
    patientId: patient.id,
    testDate,
    scheduleType: payload.scheduleType,
    strips: payload.strips,
    summary,
    staffName: payload.staffName?.trim() || session?.fullName || 'Staf Bertugas',
    notes: payload.notes?.trim() || undefined,
    createdAt: nowIso,
  };

  let dbbRevoked = false;
  let nextPatients = db.patients;

  if (hasPositive) {
    const resetResult = triggerDbbResetOnPositiveUrine(
      patient,
      positiveLabels,
      testDate,
      nowIso,
    );
    dbbRevoked = resetResult.dbbRevoked;
    nextPatients = db.patients.map((p) =>
      p.id === patient.id ? resetResult.patient : p,
    );
  }

  let nextDb = appendAuditLog(
    {
      ...db,
      patients: nextPatients,
      urineTests: [record, ...db.urineTests],
    },
    session,
    'Saringan',
    'REKOD_SARINGAN_URIN_5_STRIP',
    `Ujian urin 5-Strip (${record.scheduleType}) bagi ${patient.fullName} (${patient.methadoneId}) pada ${record.testDate}: ${summary}.`,
  );

  if (hasPositive) {
    nextDb = appendAuditLog(
      nextDb,
      session,
      'DBB',
      'TARIK_BALIK_KELAYAKAN_DBB_URIN_POSITIF',
      `Semua kelayakan DBB bagi ${patient.fullName} (${patient.methadoneId}) ditarik balik serta-merta kerana urin positif (${positiveLabels.join(', ')}). Kitaran 90 hari pertama dimulakan semula dari ${testDate}.`,
    );
  }

  return {
    db: nextDb,
    record,
    dbbRevoked,
    dbbCycleReset: hasPositive,
  };
}

export function updateFiveStripUrineTest(
  db: MtmsDatabase,
  session: AuthSession | null,
  payload: {
    testId: string;
    testDate?: string;
    scheduleType?: UrineScheduleType;
    strips: FiveStripResults;
    notes?: string;
  },
): {
  db: MtmsDatabase;
  record: UrineTestRecord;
  dbbRevoked: boolean;
  dbbCycleReset: boolean;
} {
  const existing = db.urineTests.find((u) => u.id === payload.testId);
  if (!existing) throw new Error('Rekod ujian urin tidak ditemui.');

  const patient = db.patients.find((p) => p.id === existing.patientId);
  if (!patient) throw new Error('Pesakit tidak ditemui.');

  const positiveLabels = getPositiveUrineLabels(payload.strips);
  const hasPositive = positiveLabels.length > 0;
  const summary = !hasPositive
    ? '5/5 Negatif'
    : `Positif: ${positiveLabels.join(', ')}`;

  const finalTestDate = payload.testDate || existing.testDate;
  const nowIso = new Date().toISOString();

  const updatedRecord: UrineTestRecord = {
    ...existing,
    testDate: finalTestDate,
    scheduleType: payload.scheduleType || existing.scheduleType,
    strips: payload.strips,
    summary,
    notes:
      payload.notes !== undefined
        ? payload.notes.trim() || undefined
        : existing.notes,
  };

  let dbbRevoked = false;
  let nextPatients = db.patients;

  if (hasPositive) {
    const resetResult = triggerDbbResetOnPositiveUrine(
      patient,
      positiveLabels,
      finalTestDate,
      nowIso,
    );
    dbbRevoked = resetResult.dbbRevoked;
    nextPatients = db.patients.map((p) =>
      p.id === patient.id ? resetResult.patient : p,
    );
  }

  let nextDb = appendAuditLog(
    {
      ...db,
      patients: nextPatients,
      urineTests: db.urineTests.map((u) =>
        u.id === existing.id ? updatedRecord : u,
      ),
    },
    session,
    'Saringan',
    'KEMASKINI_SARINGAN_URIN_5_STRIP',
    `Keputusan ujian urin (${finalTestDate}) bagi ${patient.fullName} (${patient.methadoneId}) dikemaskini daripada "${existing.summary}" kepada "${summary}".`,
  );

  if (hasPositive) {
    nextDb = appendAuditLog(
      nextDb,
      session,
      'DBB',
      'TARIK_BALIK_KELAYAKAN_DBB_URIN_POSITIF',
      `Reset Trigger DBB diaktifkan: Keputusan urin dikemaskini kepada Positif (${positiveLabels.join(', ')}) pada ${finalTestDate}. Semua kelayakan DBB bagi ${patient.fullName} (${patient.methadoneId}) dibatalkan & kitaran 90 hari pertama dimulakan semula.`,
    );
  }

  return {
    db: nextDb,
    record: updatedRecord,
    dbbRevoked,
    dbbCycleReset: hasPositive,
  };
}

export function recordLabScreening(
  db: MtmsDatabase,
  session: AuthSession | null,
  payload: {
    patientId: string;
    testDate: string;
    lft: LftComponents;
    isYearlyScreening: boolean;
    markLftPending?: boolean;
    manualLftStatus?: LftStatus;
    overrideReason?: string;
    hivStatus: SerologyStatus;
    hepBStatus: SerologyStatus;
    hepCStatus: SerologyStatus;
    rprStatus?: SerologyStatus;
    tbXrayStatus: TbXrayStatus;
    tbSymptoms: string[];
    infectiousMonitoringNote?: string;
  },
): { db: MtmsDatabase; record: LabScreeningRecord } {
  const patient = db.patients.find((p) => p.id === payload.patientId);
  if (!patient) throw new Error('Pesakit tidak ditemui.');

  const evalResult = evaluateLftStatus(payload.lft, db.sopConfig.lftUpperBounds, {
    isYearlyScreening: payload.isYearlyScreening,
    markPending: payload.markLftPending,
  });

  const isManualOverride =
    Boolean(payload.manualLftStatus) &&
    payload.manualLftStatus !== evalResult.autoStatus;

  if (isManualOverride && !payload.overrideReason?.trim()) {
    throw new Error(
      'Catatan sebab perubahan status LFT wajib diisi apabila membuat pindaan manual.',
    );
  }

  const finalStatus = payload.manualLftStatus || evalResult.autoStatus;
  const testDate = payload.testDate || getTodayIsoDate();
  const nextYearlyDueDate =
    finalStatus === 'Done Screening Yearly' || payload.isYearlyScreening
      ? addDaysToIsoDate(testDate, 365)
      : undefined;

  const record: LabScreeningRecord = {
    id: generateId('lab'),
    patientId: patient.id,
    testDate,
    lft: payload.lft,
    lftStatus: finalStatus,
    lftAutoStatus: evalResult.autoStatus,
    lftManualOverride: isManualOverride,
    lftOverrideReason: isManualOverride ? payload.overrideReason?.trim() : undefined,
    lftOverrideBy: isManualOverride ? session?.fullName : undefined,
    isYearlyScreening: payload.isYearlyScreening,
    nextYearlyDueDate,
    hivStatus: payload.hivStatus,
    hepBStatus: payload.hepBStatus,
    hepCStatus: payload.hepCStatus,
    rprStatus: payload.rprStatus || 'Pending',
    tbXrayStatus: payload.tbXrayStatus,
    tbSymptoms: payload.tbSymptoms,
    infectiousMonitoringNote: payload.infectiousMonitoringNote?.trim(),
    recordedBy: session?.fullName || 'Staf Klinikal',
    createdAt: new Date().toISOString(),
  };

  const nextDb = appendAuditLog(
    { ...db, labScreenings: [record, ...db.labScreenings] },
    session,
    'Saringan',
    isManualOverride ? 'PINDAAN_STATUS_LFT_MANUAL' : 'REKOD_MAKMAL_LFT_TB',
    `Saringan makmal ${patient.fullName} (${patient.methadoneId}): LFT ${finalStatus} (Auto: ${evalResult.autoStatus})${isManualOverride ? ` · Sebab: ${record.lftOverrideReason}` : ''} · HIV ${record.hivStatus} · Hep B ${record.hepBStatus} · Hep C ${record.hepCStatus} · RPR ${record.rprStatus || 'Pending'} · TB ${record.tbXrayStatus}.`,
  );

  return { db: nextDb, record };
}

export function recordEkgResult(
  db: MtmsDatabase,
  session: AuthSession | null,
  payload: {
    patientId: string;
    testDate: string;
    qtcMs: number;
    notes?: string;
  },
): { db: MtmsDatabase; record: EkgRecord } {
  const patient = db.patients.find((p) => p.id === payload.patientId);
  if (!patient) throw new Error('Pesakit tidak ditemui.');

  const qtc = Number(payload.qtcMs);
  if (!qtc || qtc < 200 || qtc > 900) {
    throw new Error('Nilai QTc (ms) mestilah di antara 200 hingga 900 ms.');
  }

  let interpretation: QtcInterpretation = 'Normal';
  if (qtc > 500) {
    interpretation = 'Kritikal';
  } else if (qtc >= 450) {
    interpretation = 'Amaran';
  }

  const record: EkgRecord = {
    id: generateId('ekg'),
    patientId: patient.id,
    testDate: payload.testDate || getTodayIsoDate(),
    qtcMs: qtc,
    interpretation,
    notes: payload.notes?.trim(),
    recordedBy: session?.fullName || 'Pegawai Perubatan',
    createdAt: new Date().toISOString(),
  };

  const nextDb = appendAuditLog(
    { ...db, ekgRecords: [record, ...db.ekgRecords] },
    session,
    'Saringan',
    'REKOD_EKG_QTC',
    `EKG direkodkan bagi ${patient.fullName} (${patient.methadoneId}): QTc ${qtc} ms (${interpretation}).`,
  );

  return { db: nextDb, record };
}

export function recordClinicalAssessment(
  db: MtmsDatabase,
  session: AuthSession | null,
  payload: {
    patientId: string;
    visitDate: string;
    otiScore?: number;
    whoqolScore?: number;
    clinicalNotes: string;
    nextDoctorFollowUpDate?: string;
    nextUrineDueDate?: string;
    syncPhaseToSuggested?: boolean;
  },
): { db: MtmsDatabase; record: ClinicalAssessment } {
  const patient = db.patients.find((p) => p.id === payload.patientId);
  if (!patient) throw new Error('Pesakit tidak ditemui.');

  const visitDate = payload.visitDate || getTodayIsoDate();
  const syncInfo = computePhaseScheduleSync(
    patient,
    db.clinicalAssessments,
    db.urineTests,
    visitDate,
  );

  const nextDoctorDate =
    payload.nextDoctorFollowUpDate ||
    addDaysToIsoDate(visitDate, syncInfo.doctorIntervalDays);
  const nextUrineDate =
    payload.nextUrineDueDate ||
    addDaysToIsoDate(visitDate, syncInfo.urineIntervalDays);

  const record: ClinicalAssessment = {
    id: generateId('cln'),
    patientId: patient.id,
    visitDate,
    clinicianName: session?.fullName || 'Pegawai Perubatan',
    treatmentWeek: syncInfo.treatmentWeek,
    currentPhase: payload.syncPhaseToSuggested
      ? syncInfo.suggestedPhase
      : patient.phase,
    suggestedPhase: syncInfo.suggestedPhase,
    otiScore: payload.otiScore,
    whoqolScore: payload.whoqolScore,
    clinicalNotes: payload.clinicalNotes.trim(),
    nextDoctorFollowUpDate: nextDoctorDate,
    nextUrineDueDate: nextUrineDate,
    createdAt: new Date().toISOString(),
  };

  const nextPatients = payload.syncPhaseToSuggested
    ? db.patients.map((p) =>
        p.id === patient.id
          ? {
              ...p,
              phase: syncInfo.suggestedPhase,
              updatedAt: new Date().toISOString(),
            }
          : p,
      )
    : db.patients;

  const nextDb = appendAuditLog(
    {
      ...db,
      patients: nextPatients,
      clinicalAssessments: [record, ...db.clinicalAssessments],
    },
    session,
    'Saringan',
    'REKOD_SUSULAN_KLINIKAL',
    `Susulan klinikal Minggu ${syncInfo.treatmentWeek} direkodkan untuk ${patient.fullName} (${patient.methadoneId}). Temu janji doktor seterusnya: ${nextDoctorDate}.`,
  );

  return { db: nextDb, record };
}
