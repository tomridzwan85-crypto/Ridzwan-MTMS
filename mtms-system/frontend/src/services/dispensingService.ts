import type {
  AuthSession,
  DispensingRecord,
  MtmsDatabase,
  RegimenCategory,
} from '../types';
import {
  addDaysToIsoDate,
  getTodayIsoDate,
  isPrescriptionExpired,
} from '../utils/dateFormatters';
import { calculateDbbDispensing } from '../utils/dbbCalculator';
import { evaluatePatientDbbEligibility } from '../utils/dbbEligibility';
import {
  calculateMissedDays,
  evaluateMissedDoseGuardrail,
  hasDispensedDotToday,
} from '../utils/sopGuardrails';
import { appendAuditLog } from './auditService';
import { appendLedgerStockOut, getCurrentLedgerBalanceMl } from './ledgerService';
import {
  resolvePatientFileNo,
  resolvePrescriptionSerialNo,
} from './patientService';
import { generateId } from './storageService';

export interface UnifiedDispensePayload {
  patientId: string;
  regimenCategory: RegimenCategory;
  doseMg: number;
  dilutionMl: number;
  verifiedBy?: string;
  notes?: string;
  overrideReason?: string;
  // DOT & DBB (1-6 Botol)
  dbbBottles?: number; // min 1, max 6
  dbbDilutionMl?: number;
  // Split Dose
  splitMorningDoseMg?: number;
  splitEveningDoseMg?: number;
  // Request Due to TCA other agency
  tcaAgencyName?: string;
  tcaAppointmentDate?: string;
  tcaReferenceNo?: string;
  tcaBottlesCount?: number;
  includeDotToday?: boolean;
}

export function dispenseDotDose(
  db: MtmsDatabase,
  session: AuthSession | null,
  payload: {
    patientId: string;
    doseMg: number;
    dilutionMl: number;
    notes?: string;
    overrideReason?: string;
  },
): { db: MtmsDatabase; record: DispensingRecord } {
  const res = dispenseRegimen(db, session, {
    ...payload,
    regimenCategory: 'DOT',
  });
  return { db: res.db, record: res.records[0] };
}

export function dispenseRegimen(
  db: MtmsDatabase,
  session: AuthSession | null,
  payload: UnifiedDispensePayload,
): { db: MtmsDatabase; records: DispensingRecord[]; totalVolumeMl: number } {
  const patient = db.patients.find((p) => p.id === payload.patientId);
  if (!patient) throw new Error('Pesakit tidak ditemui.');
  if (patient.status !== 'Aktif') {
    throw new Error(
      `Pesakit berstatus "${patient.status}". Pendispensan hanya dibenarkan untuk pesakit Aktif.`,
    );
  }

  const today = getTodayIsoDate();
  if (isPrescriptionExpired(patient.activePrescription.expiryDate, today)) {
    throw new Error(
      'Preskripsi aktif telah tamat tempoh. Sila perbaharui preskripsi sebelum mendispens.',
    );
  }

  const strength = db.sopConfig.methadoneStrengthMgPerMl || 5;
  const minDilution = db.sopConfig.minDotDilutionMl || 30;
  const missedDays = calculateMissedDays(patient.id, db.dispensingRecords, today);
  const evaluation = evaluateMissedDoseGuardrail(
    missedDays,
    patient.activePrescription.doseMg,
    session?.role,
  );
  const overrideUsed = Boolean(payload.overrideReason?.trim());

  const needsTodayDot =
    payload.regimenCategory === 'DOT' ||
    payload.regimenCategory === 'DOT & DBB (1-6 Botol)' ||
    payload.regimenCategory === 'Split Dose' ||
    (payload.regimenCategory === 'Request Due to TCA other agency' &&
      payload.includeDotToday !== false);

  if (needsTodayDot) {
    if (hasDispensedDotToday(patient.id, db.dispensingRecords, today)) {
      throw new Error(
        'Pendispensan berganda disekat: Dos harian (DOT) untuk pesakit ini telah pun diberikan pada hari ini.',
      );
    }

    if (payload.dilutionMl < minDilution) {
      throw new Error(
        `Isipadu pencairan DOT mestilah sekurang-kurangnya ${minDilution} ml mengikut SOP KKM.`,
      );
    }

    if (evaluation.severity === 'blocked_non_doctor') {
      if (evaluation.blockedForCurrentRole) {
        throw new Error(
          'Sekatan SOP (4 Hari Tertinggal): Hanya Pegawai Perubatan atau Admin boleh memberi kelulusan override.',
        );
      }
      if (!overrideUsed) {
        throw new Error(
          'Alasan klinikal wajib diisi untuk kelulusan dos tertinggal 4 hari.',
        );
      }
    }

    if (evaluation.severity === 'blocked_full') {
      if (
        session?.role !== 'Pegawai Perubatan' &&
        session?.role !== 'Admin'
      ) {
        throw new Error(
          'Sekatan Penuh SOP (≥ 5 Hari Tertinggal): Wajib penilaian dan kelulusan Pegawai Perubatan / Admin.',
        );
      }
      if (!overrideUsed) {
        throw new Error(
          'Alasan re-induksi klinikal oleh Pegawai Perubatan wajib diisi untuk tertinggal ≥ 5 hari.',
        );
      }
    }
  }

  const nowIso = new Date().toISOString();
  const createdRecords: DispensingRecord[] = [];
  let nextDb: MtmsDatabase = { ...db };

  const snapshotFileNo = resolvePatientFileNo(patient);
  const snapshotAddress = patient.address?.trim() || '—';
  const snapshotRxSerial = resolvePrescriptionSerialNo(patient);
  const baseVerifiedBy =
    payload.verifiedBy?.trim() ||
    (overrideUsed && session?.fullName ? session.fullName : '') ||
    patient.activePrescription.prescribedBy ||
    session?.fullName ||
    'Pegawai Perubatan';

  if (payload.regimenCategory === 'DOT') {
    const volumeMl = Number((payload.doseMg / strength).toFixed(2));
    const currentBal = getCurrentLedgerBalanceMl(nextDb.psychotropicLedger);
    if (currentBal < volumeMl) {
      throw new Error(
        `Baki stok Methadone (${currentBal} ml) tidak mencukupi untuk pengeluaran ${volumeMl} ml.`,
      );
    }

    const record: DispensingRecord = {
      id: generateId('dsp'),
      patientId: patient.id,
      patientName: patient.fullName,
      methadoneId: patient.methadoneId,
      fileNo: snapshotFileNo,
      patientAddress: snapshotAddress,
      prescriptionSerialNo: snapshotRxSerial,
      verifiedBy: baseVerifiedBy,
      dispensingType: 'DOT',
      regimenCategory: 'DOT',
      doseMg: Number(payload.doseMg),
      volumeMl,
      dilutionMl: Number(payload.dilutionMl),
      bottleCount: 1,
      daysSupply: 1,
      coverageStartDate: today,
      coverageEndDate: today,
      dispensedDate: today,
      dispensedAt: nowIso,
      dispensedBy: session?.fullName || 'Staf Kaunter',
      notes: payload.notes?.trim() || undefined,
      missedDaysAtDispense: missedDays,
      overrideUsed,
      overrideBy: overrideUsed ? session?.fullName : undefined,
      overrideReason: overrideUsed ? payload.overrideReason?.trim() : undefined,
    };

    createdRecords.push(record);
    nextDb = {
      ...nextDb,
      dispensingRecords: [record, ...nextDb.dispensingRecords],
    };

    nextDb = appendLedgerStockOut(nextDb, session, {
      volumeMl,
      referenceNo: `DOT-${today}-${patient.methadoneId}`,
      patientId: patient.id,
      patientName: patient.fullName,
      methadoneId: patient.methadoneId,
      dispensingRecordId: record.id,
      entryDate: today,
      notes: `Regimen DOT: ${record.doseMg} mg (${volumeMl} ml dicairkan kepada ${record.dilutionMl} ml)`,
    });

    nextDb = appendAuditLog(
      nextDb,
      session,
      'DOT',
      overrideUsed ? 'DISPENS_DOT_DENGAN_OVERRIDE' : 'DISPENS_DOT',
      `DOT diberikan kepada ${patient.fullName} (${patient.methadoneId}): ${record.doseMg} mg (${volumeMl} ml, pencairan ${record.dilutionMl} ml).${overrideUsed ? ` Override: ${record.overrideReason}` : ''}`,
    );

    return { db: nextDb, records: createdRecords, totalVolumeMl: volumeMl };
  }

  if (payload.regimenCategory === 'DOT & DBB (1-6 Botol)') {
    const assessment = patient.dbbAssessment;
    const dbbEval = evaluatePatientDbbEligibility(
      patient,
      db.dispensingRecords,
      db.urineTests,
      today,
    );

    const standardEligible =
      Boolean(assessment?.eligible) &&
      dbbEval.isEligibleByLaw &&
      dbbEval.maxEligibleBottles >= 1;
    const activeBypass = dbbEval.activeBypass;
    const usingBypass = !standardEligible && Boolean(activeBypass);

    if (!standardEligible && !usingBypass) {
      throw new Error(
        assessment?.revokedReason ||
          dbbEval.blockingReasons[0] ||
          'Pesakit belum diluluskan untuk DBB (Lampiran 12) dan tiada kelulusan Bypass Pegawai Farmasi.',
      );
    }

    const bottles = Math.floor(Number(payload.dbbBottles || 0));
    if (bottles < 1 || bottles > 6) {
      throw new Error(
        'Bilangan botol DBB bagi regimen DOT & DBB mestilah antara minimum 1 botol hingga maksimum 6 botol.',
      );
    }
    const effectiveCap = usingBypass
      ? Math.min(6, activeBypass!.requestedBottles)
      : Math.min(6, assessment!.maxDaysAllowed, dbbEval.maxEligibleBottles);
    if (bottles > effectiveCap) {
      throw new Error(
        `Bilangan botol DBB (${bottles} botol) melebihi had kelayakan semasa (${effectiveCap} botol).`,
      );
    }

    const dotVolumeMl = Number((payload.doseMg / strength).toFixed(2));
    const dbbCalc = calculateDbbDispensing(
      patient.activePrescription.doseMg,
      bottles,
      'Standard',
      strength,
    );
    const dbbDilutionMl =
      payload.dbbDilutionMl !== undefined
        ? Number(payload.dbbDilutionMl)
        : dbbCalc.recommendedDilutionPerBottleMl;

    if (dbbDilutionMl < dbbCalc.recommendedDilutionPerBottleMl) {
      throw new Error(
        `Isipadu pencairan setiap botol DBB mestilah sekurang-kurangnya ${dbbCalc.recommendedDilutionPerBottleMl} ml.`,
      );
    }

    const totalVolumeMl = Number((dotVolumeMl + dbbCalc.totalSyrupMl).toFixed(2));
    const currentBal = getCurrentLedgerBalanceMl(nextDb.psychotropicLedger);
    if (currentBal < totalVolumeMl) {
      throw new Error(
        `Baki stok Methadone (${currentBal} ml) tidak mencukupi untuk jumlah pengeluaran DOT + DBB (${totalVolumeMl} ml).`,
      );
    }

    const dotRecord: DispensingRecord = {
      id: generateId('dsp'),
      patientId: patient.id,
      patientName: patient.fullName,
      methadoneId: patient.methadoneId,
      fileNo: snapshotFileNo,
      patientAddress: snapshotAddress,
      prescriptionSerialNo: snapshotRxSerial,
      verifiedBy: baseVerifiedBy,
      dispensingType: 'DOT',
      regimenCategory: 'DOT & DBB (1-6 Botol)',
      doseMg: Number(payload.doseMg),
      volumeMl: dotVolumeMl,
      dilutionMl: Number(payload.dilutionMl),
      bottleCount: 1,
      daysSupply: 1,
      coverageStartDate: today,
      coverageEndDate: today,
      dispensedDate: today,
      dispensedAt: nowIso,
      dispensedBy: session?.fullName || 'Staf Kaunter',
      notes: payload.notes?.trim() || undefined,
      missedDaysAtDispense: missedDays,
      overrideUsed,
      overrideBy: overrideUsed ? session?.fullName : undefined,
      overrideReason: overrideUsed ? payload.overrideReason?.trim() : undefined,
    };

    const dbbStart = usingBypass
      ? activeBypass!.startDate
      : addDaysToIsoDate(today, 1);
    const dbbEnd = addDaysToIsoDate(dbbStart, bottles - 1);
    const bottleReturnDueDate = addDaysToIsoDate(dbbEnd, 1);
    const dbbVerifiedBy = usingBypass
      ? activeBypass!.approvedByPharmacistName
      : baseVerifiedBy;
    const dbbRecord: DispensingRecord = {
      id: generateId('dbb'),
      patientId: patient.id,
      patientName: patient.fullName,
      methadoneId: patient.methadoneId,
      fileNo: snapshotFileNo,
      patientAddress: snapshotAddress,
      prescriptionSerialNo: snapshotRxSerial,
      verifiedBy: dbbVerifiedBy,
      dispensingType: 'DBB',
      regimenCategory: 'DOT & DBB (1-6 Botol)',
      mode: 'Standard',
      doseMg: dbbCalc.doseMg,
      volumeMl: dbbCalc.totalSyrupMl,
      dilutionMl: dbbDilutionMl,
      isDilutionExempt: false,
      bottleCount: bottles,
      daysSupply: bottles,
      coverageStartDate: dbbStart,
      coverageEndDate: dbbEnd,
      dispensedDate: today,
      dispensedAt: nowIso,
      dispensedBy: session?.fullName || 'Pegawai Farmasi',
      notes: payload.notes?.trim()
        ? `${usingBypass ? 'Bypass DBB' : 'DOT & DBB'} (${bottles} btl): ${payload.notes.trim()}`
        : `${usingBypass ? `Bypass DBB (${activeBypass!.reasonType})` : 'DOT & DBB'} (${bottles} botol: ${dbbStart} hingga ${dbbEnd})`,
      missedDaysAtDispense: 0,
      overrideUsed: false,
      isBypassDbb: usingBypass || undefined,
      bypassReasonType: usingBypass ? activeBypass!.reasonType : undefined,
      bypassAmalanReason: usingBypass ? activeBypass!.amalanReason : undefined,
      bypassEvidenceSummary: usingBypass
        ? activeBypass!.evidenceSummary
        : undefined,
      bypassEvidenceRefNo: usingBypass
        ? activeBypass!.evidenceReferenceNo
        : undefined,
      bypassApprovedByPharmacist: usingBypass
        ? activeBypass!.approvedByPharmacistName
        : undefined,
      bottleReturnAgreed: true,
      bottleReturnDueDate,
    };

    createdRecords.push(dotRecord, dbbRecord);
    const nextPatients =
      usingBypass && assessment?.bypassApproval
        ? nextDb.patients.map((p) =>
            p.id === patient.id && p.dbbAssessment?.bypassApproval
              ? {
                  ...p,
                  dbbAssessment: {
                    ...p.dbbAssessment,
                    bypassApproval: {
                      ...p.dbbAssessment.bypassApproval,
                      active: false,
                      usedForDispensingId: dbbRecord.id,
                    },
                  },
                  updatedAt: nowIso,
                }
              : p,
          )
        : nextDb.patients;

    nextDb = {
      ...nextDb,
      patients: nextPatients,
      dispensingRecords: [dbbRecord, dotRecord, ...nextDb.dispensingRecords],
    };

    nextDb = appendLedgerStockOut(nextDb, session, {
      volumeMl: dotVolumeMl,
      referenceNo: `DOT-${today}-${patient.methadoneId}`,
      patientId: patient.id,
      patientName: patient.fullName,
      methadoneId: patient.methadoneId,
      dispensingRecordId: dotRecord.id,
      entryDate: today,
      notes: `DOT (Regimen DOT & DBB): ${dotRecord.doseMg} mg (${dotVolumeMl} ml)`,
    });

    nextDb = appendLedgerStockOut(nextDb, session, {
      volumeMl: dbbCalc.totalSyrupMl,
      referenceNo: `DBB-${today}-${patient.methadoneId}`,
      patientId: patient.id,
      patientName: patient.fullName,
      methadoneId: patient.methadoneId,
      dispensingRecordId: dbbRecord.id,
      entryDate: today,
      notes: `DBB ${bottles} botol (${dbbStart}–${dbbEnd}) · ${dbbCalc.doseMg} mg/botol (${dbbCalc.totalSyrupMl} ml)`,
    });

    nextDb = appendAuditLog(
      nextDb,
      session,
      'DOT',
      'DISPENS_DOT_DAN_DBB',
      `Regimen DOT & DBB diberikan kepada ${patient.fullName} (${patient.methadoneId}): DOT ${dotRecord.doseMg} mg + DBB ${bottles} botol (${dbbStart} hingga ${dbbEnd}), jumlah ${totalVolumeMl} ml.`,
    );

    return { db: nextDb, records: createdRecords, totalVolumeMl };
  }

  if (payload.regimenCategory === 'Split Dose') {
    const morningMg = Number(payload.splitMorningDoseMg || 0);
    const eveningMg = Number(payload.splitEveningDoseMg || 0);
    const totalDoseMg = Number(payload.doseMg);

    if (morningMg < 5 || eveningMg < 5) {
      throw new Error(
        'Setiap bahagian Split Dose (Pagi & Petang/Malam) mestilah sekurang-kurangnya 5 mg.',
      );
    }
    if (Math.abs(morningMg + eveningMg - totalDoseMg) > 0.01) {
      throw new Error(
        `Jumlah Split Dose (${morningMg} + ${eveningMg} mg) mestilah bersamaan dengan Dos Harian (${totalDoseMg} mg).`,
      );
    }

    const volumeMl = Number((totalDoseMg / strength).toFixed(2));
    const currentBal = getCurrentLedgerBalanceMl(nextDb.psychotropicLedger);
    if (currentBal < volumeMl) {
      throw new Error(
        `Baki stok Methadone (${currentBal} ml) tidak mencukupi untuk pengeluaran Split Dose (${volumeMl} ml).`,
      );
    }

    const record: DispensingRecord = {
      id: generateId('dsp'),
      patientId: patient.id,
      patientName: patient.fullName,
      methadoneId: patient.methadoneId,
      fileNo: snapshotFileNo,
      patientAddress: snapshotAddress,
      prescriptionSerialNo: snapshotRxSerial,
      verifiedBy: baseVerifiedBy,
      dispensingType: 'DOT',
      regimenCategory: 'Split Dose',
      mode: 'Split-Dose',
      doseMg: totalDoseMg,
      volumeMl,
      dilutionMl: Number(payload.dilutionMl),
      bottleCount: 2,
      daysSupply: 1,
      coverageStartDate: today,
      coverageEndDate: today,
      dispensedDate: today,
      dispensedAt: nowIso,
      dispensedBy: session?.fullName || 'Staf Kaunter',
      notes:
        payload.notes?.trim() ||
        `Split Dose: Pagi ${morningMg} mg (DOT) + Petang/Malam ${eveningMg} mg`,
      missedDaysAtDispense: missedDays,
      overrideUsed,
      overrideBy: overrideUsed ? session?.fullName : undefined,
      overrideReason: overrideUsed ? payload.overrideReason?.trim() : undefined,
      splitMorningDoseMg: morningMg,
      splitEveningDoseMg: eveningMg,
    };

    createdRecords.push(record);
    nextDb = {
      ...nextDb,
      dispensingRecords: [record, ...nextDb.dispensingRecords],
    };

    nextDb = appendLedgerStockOut(nextDb, session, {
      volumeMl,
      referenceNo: `SPLIT-${today}-${patient.methadoneId}`,
      patientId: patient.id,
      patientName: patient.fullName,
      methadoneId: patient.methadoneId,
      dispensingRecordId: record.id,
      entryDate: today,
      notes: `Split Dose (2 bahagian): Pagi ${morningMg} mg + Petang ${eveningMg} mg = ${totalDoseMg} mg (${volumeMl} ml)`,
    });

    nextDb = appendAuditLog(
      nextDb,
      session,
      'DOT',
      'DISPENS_SPLIT_DOSE',
      `Split Dose diberikan kepada ${patient.fullName} (${patient.methadoneId}): Pagi ${morningMg} mg + Petang/Malam ${eveningMg} mg (${volumeMl} ml, 2 bahagian).`,
    );

    return { db: nextDb, records: createdRecords, totalVolumeMl: volumeMl };
  }

  // 4. Request Due to TCA other agency
  const agencyName = payload.tcaAgencyName?.trim() || '';
  const appointmentDate = payload.tcaAppointmentDate?.trim() || '';
  const referenceNo = payload.tcaReferenceNo?.trim() || '';
  const tcaBottles = Math.floor(Number(payload.tcaBottlesCount || 0));

  if (!agencyName || !appointmentDate || !referenceNo) {
    throw new Error(
      'Nama Agensi/Hospital TCA, Tarikh Temujanji, dan No. Rujukan Surat TCA wajib diisi.',
    );
  }
  if (tcaBottles < 1 || tcaBottles > 14) {
    throw new Error(
      'Bilangan botol bekalan TCA agensi lain mestilah antara 1 hingga 14 botol.',
    );
  }

  const includeDot = payload.includeDotToday !== false;
  const dotVolumeMl = includeDot
    ? Number((payload.doseMg / strength).toFixed(2))
    : 0;
  const tcaCalc = calculateDbbDispensing(
    patient.activePrescription.doseMg,
    tcaBottles,
    'Standard',
    strength,
  );
  const tcaDilutionMl = tcaCalc.isDilutionExempt
    ? 0
    : payload.dbbDilutionMl !== undefined
      ? Number(payload.dbbDilutionMl)
      : tcaCalc.recommendedDilutionPerBottleMl;

  if (!tcaCalc.isDilutionExempt && tcaDilutionMl < tcaCalc.recommendedDilutionPerBottleMl) {
    throw new Error(
      `Isipadu pencairan setiap botol bekalan TCA mestilah sekurang-kurangnya ${tcaCalc.recommendedDilutionPerBottleMl} ml.`,
    );
  }

  const totalVolumeMl = Number((dotVolumeMl + tcaCalc.totalSyrupMl).toFixed(2));
  const currentBal = getCurrentLedgerBalanceMl(nextDb.psychotropicLedger);
  if (currentBal < totalVolumeMl) {
    throw new Error(
      `Baki stok Methadone (${currentBal} ml) tidak mencukupi untuk pengeluaran TCA (${totalVolumeMl} ml).`,
    );
  }

  if (includeDot) {
    const dotRecord: DispensingRecord = {
      id: generateId('dsp'),
      patientId: patient.id,
      patientName: patient.fullName,
      methadoneId: patient.methadoneId,
      fileNo: snapshotFileNo,
      patientAddress: snapshotAddress,
      prescriptionSerialNo: snapshotRxSerial,
      verifiedBy: baseVerifiedBy,
      dispensingType: 'DOT',
      regimenCategory: 'Request Due to TCA other agency',
      doseMg: Number(payload.doseMg),
      volumeMl: dotVolumeMl,
      dilutionMl: Number(payload.dilutionMl),
      bottleCount: 1,
      daysSupply: 1,
      coverageStartDate: today,
      coverageEndDate: today,
      dispensedDate: today,
      dispensedAt: nowIso,
      dispensedBy: session?.fullName || 'Staf Kaunter',
      notes: `DOT sebelum TCA (${agencyName}) · Ruj: ${referenceNo}`,
      missedDaysAtDispense: missedDays,
      overrideUsed,
      overrideBy: overrideUsed ? session?.fullName : undefined,
      overrideReason: overrideUsed ? payload.overrideReason?.trim() : undefined,
      tcaAgencyName: agencyName,
      tcaAppointmentDate: appointmentDate,
      tcaReferenceNo: referenceNo,
    };
    createdRecords.push(dotRecord);
    nextDb = {
      ...nextDb,
      dispensingRecords: [dotRecord, ...nextDb.dispensingRecords],
    };
    nextDb = appendLedgerStockOut(nextDb, session, {
      volumeMl: dotVolumeMl,
      referenceNo: `DOT-TCA-${today}-${patient.methadoneId}`,
      patientId: patient.id,
      patientName: patient.fullName,
      methadoneId: patient.methadoneId,
      dispensingRecordId: dotRecord.id,
      entryDate: today,
      notes: `DOT (TCA ${agencyName}): ${dotRecord.doseMg} mg (${dotVolumeMl} ml)`,
    });
  }

  const tcaStart = includeDot ? addDaysToIsoDate(today, 1) : appointmentDate;
  const tcaEnd = addDaysToIsoDate(tcaStart, tcaBottles - 1);
  const tcaRecord: DispensingRecord = {
    id: generateId('tca'),
    patientId: patient.id,
    patientName: patient.fullName,
    methadoneId: patient.methadoneId,
    fileNo: snapshotFileNo,
    patientAddress: snapshotAddress,
    prescriptionSerialNo: snapshotRxSerial,
    verifiedBy: baseVerifiedBy,
    dispensingType: 'DBB',
    regimenCategory: 'Request Due to TCA other agency',
    mode: 'Standard',
    doseMg: tcaCalc.doseMg,
    volumeMl: tcaCalc.totalSyrupMl,
    dilutionMl: tcaDilutionMl,
    isDilutionExempt: tcaCalc.isDilutionExempt,
    bottleCount: tcaBottles,
    daysSupply: tcaBottles,
    coverageStartDate: tcaStart,
    coverageEndDate: tcaEnd,
    dispensedDate: today,
    dispensedAt: nowIso,
    dispensedBy: session?.fullName || 'Pegawai Farmasi',
    notes:
      payload.notes?.trim() ||
      `Bekalan TCA Agensi Lain: ${agencyName} (Tarikh TCA: ${appointmentDate}, Ruj: ${referenceNo})`,
    missedDaysAtDispense: 0,
    overrideUsed: false,
    tcaAgencyName: agencyName,
    tcaAppointmentDate: appointmentDate,
    tcaReferenceNo: referenceNo,
  };

  createdRecords.push(tcaRecord);
  nextDb = {
    ...nextDb,
    dispensingRecords: [tcaRecord, ...nextDb.dispensingRecords],
    officialDocumentLogs: [
      {
        id: generateId('doc'),
        docType: 'Surat Perjalanan (Lamp. 15/16/18)',
        patientId: patient.id,
        patientName: patient.fullName,
        methadoneId: patient.methadoneId,
        details: `Permohonan Bekalan TCA Agensi Lain (${agencyName}) · Tarikh TCA ${appointmentDate} · ${tcaBottles} botol · Ruj: ${referenceNo}`,
        issuedBy: session?.fullName || 'Staf Bertugas',
        issuedAt: nowIso,
      },
      ...nextDb.officialDocumentLogs,
    ],
  };

  nextDb = appendLedgerStockOut(nextDb, session, {
    volumeMl: tcaCalc.totalSyrupMl,
    referenceNo: `TCA-${referenceNo}-${patient.methadoneId}`,
    patientId: patient.id,
    patientName: patient.fullName,
    methadoneId: patient.methadoneId,
    dispensingRecordId: tcaRecord.id,
    entryDate: today,
    notes: `Bekalan TCA (${agencyName}, ${tcaBottles} btl, ${tcaStart}–${tcaEnd}): ${tcaCalc.totalSyrupMl} ml`,
  });

  nextDb = appendAuditLog(
    nextDb,
    session,
    'DBB',
    'DISPENS_TCA_AGENSI_LAIN',
    `Bekalan Request Due to TCA Other Agency untuk ${patient.fullName} (${patient.methadoneId}): ${agencyName} pada ${appointmentDate} (Ruj: ${referenceNo}), ${tcaBottles} botol (${tcaCalc.totalSyrupMl} ml)${includeDot ? ` + DOT ${payload.doseMg} mg` : ''}.`,
  );

  return { db: nextDb, records: createdRecords, totalVolumeMl };
}
