import type {
  AuthSession,
  DispensingRecord,
  MtmsDatabase,
  PsychotropicLedgerEntry,
  RegimenCategory,
} from '../types';
import {
  evaluatePatientClinicalSafety,
  evaluatePendingDbbBottleReturns,
} from '../utils/clinicalGuardrails';
import {
  addDaysToIsoDate,
  getNowTimeHHMM,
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
import {
  appendLedgerStockOut,
  getActiveFefoBatch,
  getCurrentLedgerBalanceMl,
  recalculateLedgerBalances,
} from './ledgerService';
import {
  resolvePatientFileNo,
  resolvePrescriptionSerialNo,
} from './patientService';
import { generateId } from './storageService';

export interface UnifiedDispensePayload {
  patientId: string;
  regimenCategory: RegimenCategory;
  doseMg: number;
  dilutionMl?: number;
  verifiedBy?: string;
  notes?: string;
  overrideReason?: string;
  clinicalOverrideApprovedBy?: string;
  clinicalOverrideReason?: string;
  batchNo?: string;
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
    dilutionMl?: number;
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

  const clinicalEval = evaluatePatientClinicalSafety(
    patient,
    db.labScreenings,
    db.ekgRecords,
    db.sopConfig,
    today,
  );
  const clinicalOverrideUsed = Boolean(
    payload.clinicalOverrideApprovedBy?.trim() &&
      payload.clinicalOverrideReason?.trim(),
  );
  if (clinicalEval.requiresClinicalOverride && !clinicalOverrideUsed) {
    throw new Error(
      `Sekatan Keselamatan Klinikal (${clinicalEval.alerts.find((a) => a.severity === 'critical')?.title || 'LFT / EKG QTc'}): Memerlukan kelulusan klinikal Pegawai Perubatan / Admin sebelum mendispens.`,
    );
  }

  const nowIso = new Date().toISOString();
  const createdRecords: DispensingRecord[] = [];
  let nextDb: MtmsDatabase = { ...db };

  const activeFefoLot = getActiveFefoBatch(db, today);
  const chosenBatchNo = payload.batchNo?.trim() || activeFefoLot?.batchNo;
  const chosenExpiryDate = activeFefoLot?.expiryDate || undefined;

  const snapshotFileNo = resolvePatientFileNo(patient);
  const snapshotAddress = patient.address?.trim() || '—';
  const snapshotRxSerial = resolvePrescriptionSerialNo(patient);
  const baseVerifiedBy =
    payload.clinicalOverrideApprovedBy?.trim() ||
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
      dilutionMl: Number(payload.dilutionMl || 0),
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
      batchNo: chosenBatchNo,
      clinicalOverrideApprovedBy: clinicalOverrideUsed
        ? payload.clinicalOverrideApprovedBy?.trim()
        : undefined,
      clinicalOverrideReason: clinicalOverrideUsed
        ? payload.clinicalOverrideReason?.trim()
        : undefined,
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
      batchNo: chosenBatchNo,
      expiryDate: chosenExpiryDate,
      notes: `Regimen DOT: ${record.doseMg} mg (${volumeMl} ml @ ${strength} mg/ml)`,
    });

    nextDb = appendAuditLog(
      nextDb,
      session,
      'DOT',
      overrideUsed ? 'DISPENS_DOT_DENGAN_OVERRIDE' : 'DISPENS_DOT',
      `DOT diberikan kepada ${patient.fullName} (${patient.methadoneId}): ${record.doseMg} mg (${volumeMl} ml @ ${strength} mg/ml).${overrideUsed ? ` Override: ${record.overrideReason}` : ''}`,
    );

    return { db: nextDb, records: createdRecords, totalVolumeMl: volumeMl };
  }

  if (payload.regimenCategory === 'DOT & DBB (1-6 Botol)') {
    const returnEval = evaluatePendingDbbBottleReturns(
      patient.id,
      db.dispensingRecords,
      today,
    );
    if (returnEval.hasPendingReturn) {
      throw new Error(
        `Sekatan DBB: Pesakit masih mempunyai ${returnEval.totalUnreturnedBottles} botol kosong DBB terdahulu yang belum disahkan pemulangannya. Sila sahkan pemulangan botol terlebih dahulu sebelum membekalkan DBB baharu.`,
      );
    }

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
      payload.dbbDilutionMl !== undefined ? Number(payload.dbbDilutionMl) : 0;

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
      dilutionMl: Number(payload.dilutionMl || 0),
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
      batchNo: chosenBatchNo,
      clinicalOverrideApprovedBy: clinicalOverrideUsed
        ? payload.clinicalOverrideApprovedBy?.trim()
        : undefined,
      clinicalOverrideReason: clinicalOverrideUsed
        ? payload.clinicalOverrideReason?.trim()
        : undefined,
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
      isDilutionExempt: dbbDilutionMl <= 0,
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
      bottleReturnStatus: 'Menunggu Pulangan',
      batchNo: chosenBatchNo,
      clinicalOverrideApprovedBy: clinicalOverrideUsed
        ? payload.clinicalOverrideApprovedBy?.trim()
        : undefined,
      clinicalOverrideReason: clinicalOverrideUsed
        ? payload.clinicalOverrideReason?.trim()
        : undefined,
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
      batchNo: chosenBatchNo,
      expiryDate: chosenExpiryDate,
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
      batchNo: chosenBatchNo,
      expiryDate: chosenExpiryDate,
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
      dilutionMl: Number(payload.dilutionMl || 0),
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
      splitEveningBottleStatus: 'Dibekalkan',
      batchNo: chosenBatchNo,
      clinicalOverrideApprovedBy: clinicalOverrideUsed
        ? payload.clinicalOverrideApprovedBy?.trim()
        : undefined,
      clinicalOverrideReason: clinicalOverrideUsed
        ? payload.clinicalOverrideReason?.trim()
        : undefined,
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
      batchNo: chosenBatchNo,
      expiryDate: chosenExpiryDate,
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
  const tcaDilutionMl =
    payload.dbbDilutionMl !== undefined ? Number(payload.dbbDilutionMl) : 0;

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
      dilutionMl: Number(payload.dilutionMl || 0),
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
      batchNo: chosenBatchNo,
      clinicalOverrideApprovedBy: clinicalOverrideUsed
        ? payload.clinicalOverrideApprovedBy?.trim()
        : undefined,
      clinicalOverrideReason: clinicalOverrideUsed
        ? payload.clinicalOverrideReason?.trim()
        : undefined,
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
      batchNo: chosenBatchNo,
      expiryDate: chosenExpiryDate,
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
    isDilutionExempt: tcaCalc.isDilutionExempt || tcaDilutionMl <= 0,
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
    bottleReturnAgreed: true,
    bottleReturnDueDate: addDaysToIsoDate(tcaEnd, 1),
    bottleReturnStatus: 'Menunggu Pulangan',
    batchNo: chosenBatchNo,
    clinicalOverrideApprovedBy: clinicalOverrideUsed
      ? payload.clinicalOverrideApprovedBy?.trim()
      : undefined,
    clinicalOverrideReason: clinicalOverrideUsed
      ? payload.clinicalOverrideReason?.trim()
      : undefined,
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
    batchNo: chosenBatchNo,
    expiryDate: chosenExpiryDate,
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

/**
 * Pembatalan Transaksi Tersilap Beraudit (Void / Reversal):
 * Tidak memadam rekod asal. Menandakan rekod sebagai voided dan mencipta entri PELARASAN_BATAL
 * untuk memulangkan semula baki stok ke Lejar Psikotropik Lampiran 22 secara langsung.
 */
export function voidDispensingRecord(
  db: MtmsDatabase,
  session: AuthSession | null,
  payload: {
    dispensingRecordId: string;
    reason: string;
    approvedByPharmacist?: string;
  },
): { db: MtmsDatabase; voidedRecord: DispensingRecord; reversalEntry: PsychotropicLedgerEntry } {
  const target = db.dispensingRecords.find(
    (d) => d.id === payload.dispensingRecordId,
  );
  if (!target) {
    throw new Error('Rekod pendispensan tidak ditemui.');
  }
  if (target.voided) {
    throw new Error('Transaksi ini telah pun dibatalkan (Void) sebelum ini.');
  }

  const cleanReason = payload.reason.trim();
  if (cleanReason.length < 5) {
    throw new Error(
      'Sebab pembatalan transaksi mestilah sekurang-kurangnya 5 aksara untuk jejak audit.',
    );
  }

  const approverName =
    payload.approvedByPharmacist?.trim() ||
    (session?.role === 'Pegawai Farmasi' || session?.role === 'Admin'
      ? session.fullName
      : '');
  if (!approverName) {
    throw new Error(
      'Pengesahan Pegawai Farmasi / Admin diperlukan untuk membatalkan transaksi pendispensan.',
    );
  }

  const today = getTodayIsoDate();
  const nowIso = new Date().toISOString();
  const strength = db.sopConfig.methadoneStrengthMgPerMl || 5;

  const originalLedger = db.psychotropicLedger.find(
    (e) => e.dispensingRecordId === target.id && e.entryType === 'KELUAR',
  );

  const reversalEntry: PsychotropicLedgerEntry = {
    id: generateId('bat'),
    entryType: 'PELARASAN_BATAL',
    entryDate: today,
    entryTime: getNowTimeHHMM(),
    volumeMl: Number(target.volumeMl.toFixed(2)),
    strengthMg: Number((target.volumeMl * strength).toFixed(2)),
    balanceAfterMl: 0,
    referenceNo: `BATAL-${originalLedger?.referenceNo || target.id.slice(-8).toUpperCase()}`,
    batchNo: originalLedger?.batchNo || target.batchNo,
    expiryDate: originalLedger?.expiryDate,
    patientId: target.patientId,
    patientName: target.patientName,
    methadoneId: target.methadoneId,
    voidedDispensingId: target.id,
    reversedEntryId: originalLedger?.id,
    isVoidReversal: true,
    recordedBy: session?.fullName || approverName,
    notes: `Pembatalan Transaksi (${target.dispensingType} ${target.dispensedDate}): ${cleanReason} · Disahkan PF/Admin: ${approverName}`,
    createdAt: nowIso,
  };

  const recalculatedLedger = recalculateLedgerBalances(
    [...db.psychotropicLedger, reversalEntry],
    strength,
  );
  const finalizedReversal =
    recalculatedLedger.find((e) => e.id === reversalEntry.id) || reversalEntry;

  const voidedRecord: DispensingRecord = {
    ...target,
    voided: true,
    voidedAt: nowIso,
    voidedBy: session?.fullName || approverName,
    voidReason: cleanReason,
    voidApprovedByPharmacist: approverName,
    voidLedgerEntryId: finalizedReversal.id,
  };

  const nextRecords = db.dispensingRecords.map((r) =>
    r.id === target.id ? voidedRecord : r,
  );

  const nextDb = appendAuditLog(
    {
      ...db,
      dispensingRecords: nextRecords,
      psychotropicLedger: recalculatedLedger,
    },
    session,
    target.dispensingType === 'DBB' ? 'DBB' : 'DOT',
    'BATAL_TRANSAKSI_DISPENSI',
    `Transaksi ${target.dispensingType} (${target.doseMg} mg / ${target.volumeMl} ml pada ${target.dispensedDate}) untuk ${target.patientName} (${target.methadoneId}) dibatalkan (Void). Stok +${target.volumeMl} ml dipulangkan ke Lejar (Disahkan: ${approverName}). Sebab: ${cleanReason}`,
  );

  return { db: nextDb, voidedRecord, reversalEntry: finalizedReversal };
}

export function updateSplitEveningBottleStatus(
  db: MtmsDatabase,
  session: AuthSession | null,
  dispensingRecordId: string,
  status: 'Dibekalkan' | 'Dimaklumkan Selesai',
): MtmsDatabase {
  const target = db.dispensingRecords.find((d) => d.id === dispensingRecordId);
  if (!target || target.voided) {
    throw new Error('Rekod Split Dose aktif tidak ditemui.');
  }

  const nextRecords = db.dispensingRecords.map((r) =>
    r.id === dispensingRecordId ? { ...r, splitEveningBottleStatus: status } : r,
  );

  return appendAuditLog(
    { ...db, dispensingRecords: nextRecords },
    session,
    'DOT',
    'KEMASKINI_STATUS_SPLIT_PETANG',
    `Status botol dos petang Split Dose (${target.splitEveningDoseMg ?? ''} mg) bagi ${target.patientName} (${target.methadoneId}) dikemaskini kepada "${status}".`,
  );
}
