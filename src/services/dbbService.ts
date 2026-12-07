import { isDoctorOrAdmin, isPharmacyOrAdmin } from '../constants/rolesAndPermissions';
import { DBB_MAX_BOTTLES, DBB_MIN_BOTTLES } from '../constants/sopDefaults';
import type {
  AuthSession,
  DbbAssessment,
  DbbBypassApproval,
  DbbBypassReasonType,
  DbbMode,
  DispensingRecord,
  IncidentReport,
  MtmsDatabase,
} from '../types';
import { evaluatePendingDbbBottleReturns } from '../utils/clinicalGuardrails';
import { calculateDbbDispensing } from '../utils/dbbCalculator';
import {
  evaluatePatientDbbEligibility,
  getDbbCategoryForBottles,
} from '../utils/dbbEligibility';
import {
  addDaysToIsoDate,
  getNowTimeHHMM,
  getTodayIsoDate,
  isPrescriptionExpired,
} from '../utils/dateFormatters';
import { appendAuditLog } from './auditService';
import { appendLedgerStockOut, getActiveFefoBatch } from './ledgerService';
import {
  resolvePatientFileNo,
  resolvePrescriptionSerialNo,
} from './patientService';
import { generateId } from './storageService';

export function saveDbbAssessment(
  db: MtmsDatabase,
  session: AuthSession | null,
  patientId: string,
  assessment: DbbAssessment,
): MtmsDatabase {
  if (!isDoctorOrAdmin(session?.role)) {
    throw new Error(
      'Hanya Pegawai Perubatan atau Admin boleh meluluskan atau meminda kelayakan DBB.',
    );
  }

  const patient = db.patients.find((p) => p.id === patientId);
  if (!patient) throw new Error('Pesakit tidak ditemui.');

  const today = getTodayIsoDate();
  if (
    assessment.eligible &&
    isPrescriptionExpired(patient.activePrescription.expiryDate, today)
  ) {
    throw new Error(
      'Pemberian DBB terbatal secara automatik — Preskripsi telah tamat tempoh.',
    );
  }

  const evalResult = evaluatePatientDbbEligibility(
    patient,
    db.dispensingRecords,
    db.urineTests,
    today,
  );

  const requestedBottles = Math.floor(Number(assessment.maxDaysAllowed || 0));

  if (assessment.eligible) {
    if (!evalResult.isEligibleByLaw || evalResult.maxEligibleBottles < DBB_MIN_BOTTLES) {
      throw new Error(
        evalResult.blockingReasons[0] ||
          'Pesakit belum memenuhi syarat kelayakan DBB (90 hari tanpa gagal + min 3 kali ujian urin semua negatif).',
      );
    }
    if (requestedBottles < DBB_MIN_BOTTLES || requestedBottles > DBB_MAX_BOTTLES) {
      throw new Error(
        `Bilangan botol DBB mestilah antara minimum ${DBB_MIN_BOTTLES} botol hingga maksimum ${DBB_MAX_BOTTLES} botol.`,
      );
    }
    if (requestedBottles > evalResult.maxEligibleBottles) {
      throw new Error(
        `Had botol dimohon (${requestedBottles} botol) melebihi kelayakan progresif semasa pesakit (${evalResult.maxEligibleBottles} botol berdasarkan ${evalResult.streakDays} hari tanpa gagal & ${evalResult.totalCleanUrineInCycle} urin negatif).`,
      );
    }
  }

  const finalMaxBottles = assessment.eligible
    ? Math.min(DBB_MAX_BOTTLES, Math.max(DBB_MIN_BOTTLES, requestedBottles))
    : 0;

  const nowIso = new Date().toISOString();
  const finalized: DbbAssessment = {
    ...assessment,
    maxDaysAllowed: finalMaxBottles,
    category: assessment.eligible
      ? getDbbCategoryForBottles(finalMaxBottles)
      : assessment.category,
    approvedBy: assessment.eligible
      ? session?.fullName || 'Pegawai Perubatan'
      : assessment.approvedBy,
    approvedAt: assessment.eligible ? nowIso : assessment.approvedAt,
    revokedReason: assessment.eligible ? undefined : assessment.revokedReason,
    revokedAt: assessment.eligible ? undefined : assessment.revokedAt,
    cycleResetDate: patient.dbbAssessment?.cycleResetDate,
    bypassApproval: patient.dbbAssessment?.bypassApproval,
  };

  const nextPatients = db.patients.map((p) =>
    p.id === patientId
      ? {
          ...p,
          defaultRegimen:
            !finalized.eligible && p.defaultRegimen === 'DOT & DBB (1-6 Botol)'
              ? 'DOT'
              : p.defaultRegimen,
          dbbCycleBottles: finalized.eligible
            ? finalMaxBottles
            : undefined,
          dbbPickupAnchorDate: finalized.eligible
            ? p.dbbPickupAnchorDate || today
            : undefined,
          dbbAssessment: finalized,
          updatedAt: nowIso,
        }
      : p,
  );

  let nextDb: MtmsDatabase = {
    ...db,
    patients: nextPatients,
  };

  if (finalized.contractSigned && finalized.eligible) {
    nextDb = {
      ...nextDb,
      officialDocumentLogs: [
        {
          id: generateId('doc'),
          docType: 'Kontrak DBB (Lamp. 13)',
          patientId: patient.id,
          patientName: patient.fullName,
          methadoneId: patient.methadoneId,
          details: `Kelayakan DBB (${finalized.category}, maks ${finalized.maxDaysAllowed} botol) & Kontrak Lampiran 13 direkodkan.`,
          issuedBy: session?.fullName || 'Pegawai Perubatan',
          issuedAt: nowIso,
        },
        ...nextDb.officialDocumentLogs,
      ],
    };
  }

  return appendAuditLog(
    nextDb,
    session,
    'DBB',
    finalized.eligible ? 'LULUS_KELAYAKAN_DBB' : 'BATAL_KELAYAKAN_DBB',
    `${finalized.eligible ? 'Meluluskan' : 'Menyahaktifkan'} kelayakan DBB untuk ${patient.fullName} (${patient.methadoneId}) · ${finalized.eligible ? `Maks ${finalized.maxDaysAllowed} botol (${finalized.category})` : '0 botol / Ditarik Balik'}.`,
  );
}

/**
 * Meluluskan Bypass Kelulusan DBB (1–6 Botol) bagi pesakit yang menunjukkan bukti sah TCA, Perjalanan Mendesak, atau Perkara Peribadi.
 * UNDANG-UNDANG SISTEM: Hanya boleh diluluskan dengan keizinan Pegawai Farmasi bertugas & wajib menyertakan alasan Amalan.
 */
export function approveDbbBypass(
  db: MtmsDatabase,
  session: AuthSession | null,
  payload: {
    patientId: string;
    reasonType: DbbBypassReasonType;
    amalanReason: string;
    evidenceSummary: string;
    evidenceReferenceNo?: string;
    evidenceVerifiedByStaff?: string;
    requestedBottles: number;
    startDate: string;
    notes?: string;
    bottleReturnSlipAgreed: boolean;
    verifiedPharmacist?: {
      id: string;
      fullName: string;
      mmcOrRegistrationNo?: string;
    };
  },
): { db: MtmsDatabase; bypassApproval: DbbBypassApproval } {
  const patient = db.patients.find((p) => p.id === payload.patientId);
  if (!patient) throw new Error('Pesakit tidak ditemui.');

  if (patient.status !== 'Aktif') {
    throw new Error('Hanya pesakit berstatus Aktif boleh memohon Bypass DBB.');
  }

  const today = getTodayIsoDate();
  if (isPrescriptionExpired(patient.activePrescription.expiryDate, today)) {
    throw new Error(
      'Bypass DBB disekat — Preskripsi aktif pesakit telah tamat tempoh.',
    );
  }

  if (
    payload.reasonType !== 'TCA' &&
    payload.reasonType !== 'Perjalanan Mendesak' &&
    payload.reasonType !== 'Perkara Peribadi'
  ) {
    throw new Error(
      'Sebab Bypass DBB mestilah TCA, Perjalanan Mendesak, atau Perkara Peribadi.',
    );
  }

  if (!payload.amalanReason?.trim()) {
    throw new Error(
      'Input alasan "Amalan" wajib diisi bagi meluluskan Bypass DBB.',
    );
  }

  if (!payload.evidenceSummary?.trim()) {
    throw new Error(
      'Bukti sah yang ditunjukkan kepada petugas wajib direkodkan sebelum Bypass DBB diluluskan.',
    );
  }

  const bottles = Math.floor(Number(payload.requestedBottles || 0));
  if (bottles < DBB_MIN_BOTTLES || bottles > DBB_MAX_BOTTLES) {
    throw new Error(
      `Bilangan botol Bypass DBB mestilah antara minimum ${DBB_MIN_BOTTLES} botol hingga maksimum ${DBB_MAX_BOTTLES} botol.`,
    );
  }

  if (!payload.bottleReturnSlipAgreed) {
    throw new Error(
      'Pesakit wajib bersetuju dengan Slip Persetujuan Mengembalikan Botol Yang Telah Dibekalkan.',
    );
  }

  // Pengesahan mandatori: Pegawai Farmasi bertugas atau Admin boleh meluluskan Bypass DBB
  let pharmacistId = '';
  let pharmacistName = '';
  let pharmacistRegNo = '';

  if (isPharmacyOrAdmin(session?.role)) {
    const activeUser = db.users.find((u) => u.id === session?.userId);
    pharmacistId = session?.userId || 'pharmacist';
    pharmacistName = session?.fullName || 'Pegawai Farmasi / Admin Bertugas';
    pharmacistRegNo = activeUser?.mmcOrRegistrationNo || '';
  } else {
    const verified = payload.verifiedPharmacist;
    if (!verified?.id) {
      throw new Error(
        'Keizinan Pegawai Farmasi / Admin bertugas wajib disahkan oleh pelayan (pilih akaun Pegawai Farmasi / Admin dan masukkan kata laluan pengesahan).',
      );
    }
    const pharmacistUser = db.users.find((u) => u.id === verified.id);
    if (!pharmacistUser || !pharmacistUser.active) {
      throw new Error('Akaun Pegawai Farmasi / Admin tidak ditemui atau tidak aktif.');
    }
    if (!isPharmacyOrAdmin(pharmacistUser.role)) {
      throw new Error(
        'Sekatan Undang-Undang: Hanya Pegawai Farmasi bertugas atau Admin dibenarkan memberi keizinan Bypass DBB.',
      );
    }
    pharmacistId = pharmacistUser.id;
    pharmacistName = verified.fullName || pharmacistUser.fullName;
    pharmacistRegNo =
      verified.mmcOrRegistrationNo || pharmacistUser.mmcOrRegistrationNo || '';
  }

  const startDate = payload.startDate || addDaysToIsoDate(today, 1);
  const endDate = addDaysToIsoDate(startDate, bottles - 1);
  const bottleReturnDueDate = addDaysToIsoDate(endDate, 1);
  const nowIso = new Date().toISOString();

  const bypassApproval: DbbBypassApproval = {
    active: true,
    reasonType: payload.reasonType,
    amalanReason: payload.amalanReason.trim(),
    evidenceSummary: payload.evidenceSummary.trim(),
    evidenceReferenceNo: payload.evidenceReferenceNo?.trim() || undefined,
    evidenceVerifiedByStaff:
      payload.evidenceVerifiedByStaff?.trim() ||
      session?.fullName ||
      pharmacistName,
    requestedBottles: bottles,
    startDate,
    endDate,
    notes: payload.notes?.trim() || undefined,
    approvedByPharmacistId: pharmacistId,
    approvedByPharmacistName: pharmacistName,
    approvedByPharmacistRegNo: pharmacistRegNo || undefined,
    approvedAt: nowIso,
    bottleReturnSlipAgreed: true,
    bottleReturnDueDate,
  };

  const existingAssessment = patient.dbbAssessment;
  const nextAssessment: DbbAssessment = existingAssessment
    ? {
        ...existingAssessment,
        bypassApproval,
      }
    : {
        eligible: false,
        maxDaysAllowed: 0,
        category: 'Bypass Pegawai Farmasi (1-6 Botol)',
        contractSigned: false,
        checklist: {
          attendanceCompliant: false,
          stableDose: true,
          safeStorageConfirmed: true,
          noRecentIntoxication: true,
          urineClean: false,
        },
        bypassApproval,
      };

  const nextPatients = db.patients.map((p) =>
    p.id === patient.id
      ? { ...p, dbbAssessment: nextAssessment, updatedAt: nowIso }
      : p,
  );

  let nextDb: MtmsDatabase = {
    ...db,
    patients: nextPatients,
    officialDocumentLogs: [
      {
        id: generateId('doc'),
        docType: 'Slip Pemulangan Botol DBB',
        patientId: patient.id,
        patientName: patient.fullName,
        methadoneId: patient.methadoneId,
        details: `Bypass DBB (${payload.reasonType}) ${bottles} botol (${startDate}–${endDate}) diluluskan oleh Pegawai Farmasi ${pharmacistName}. Alasan Amalan: ${bypassApproval.amalanReason}. Bukti: ${bypassApproval.evidenceSummary}. Wajib pulang botol pada ${bottleReturnDueDate}.`,
        issuedBy: pharmacistName,
        issuedAt: nowIso,
      },
      ...db.officialDocumentLogs,
    ],
  };

  nextDb = appendAuditLog(
    nextDb,
    session,
    'DBB',
    'LULUS_BYPASS_DBB_FARMASI',
    `Bypass DBB (${payload.reasonType}, ${bottles} botol) diluluskan untuk ${patient.fullName} (${patient.methadoneId}) dengan keizinan Pegawai Farmasi ${pharmacistName}. Alasan Amalan: ${bypassApproval.amalanReason}. Bukti ditunjukkan kepada ${bypassApproval.evidenceVerifiedByStaff}: ${bypassApproval.evidenceSummary}${bypassApproval.evidenceReferenceNo ? ` (Ruj: ${bypassApproval.evidenceReferenceNo})` : ''}.`,
  );

  return { db: nextDb, bypassApproval };
}

export function revokeDbbBypass(
  db: MtmsDatabase,
  session: AuthSession | null,
  patientId: string,
): MtmsDatabase {
  const patient = db.patients.find((p) => p.id === patientId);
  if (!patient || !patient.dbbAssessment?.bypassApproval) return db;

  const nowIso = new Date().toISOString();
  const nextPatients = db.patients.map((p) =>
    p.id === patientId && p.dbbAssessment
      ? {
          ...p,
          dbbAssessment: {
            ...p.dbbAssessment,
            bypassApproval: {
              ...p.dbbAssessment.bypassApproval!,
              active: false,
            },
          },
          updatedAt: nowIso,
        }
      : p,
  );

  return appendAuditLog(
    { ...db, patients: nextPatients },
    session,
    'DBB',
    'BATAL_BYPASS_DBB',
    `Kelulusan Bypass DBB bagi ${patient.fullName} (${patient.methadoneId}) dibatalkan oleh ${session?.fullName || 'Staf'}.`,
  );
}

export function dispenseDbbSupply(
  db: MtmsDatabase,
  session: AuthSession | null,
  payload: {
    patientId: string;
    days: number;
    mode: DbbMode;
    dilutionPerBottleMl?: number;
    startDate?: string;
    notes?: string;
    useBypass?: boolean;
    bottleReturnAgreed?: boolean;
    clinicalOverrideApprovedBy?: string;
    clinicalOverrideReason?: string;
  },
): { db: MtmsDatabase; record: DispensingRecord } {
  const patient = db.patients.find((p) => p.id === payload.patientId);
  if (!patient) throw new Error('Pesakit tidak ditemui.');

  if (patient.status !== 'Aktif') {
    throw new Error('Hanya pesakit berstatus Aktif dibenarkan menerima DBB.');
  }

  const today = getTodayIsoDate();
  if (isPrescriptionExpired(patient.activePrescription.expiryDate, today)) {
    throw new Error(
      'Pemberian DBB terbatal secara automatik — Preskripsi telah tamat tempoh.',
    );
  }

  const returnEval = evaluatePendingDbbBottleReturns(
    patient.id,
    db.dispensingRecords,
    today,
  );
  if (returnEval.hasPendingReturn) {
    throw new Error(
      `Sekatan DBB: Pesakit masih mempunyai ${returnEval.totalUnreturnedBottles} botol kosong DBB terdahulu yang belum disahkan pemulangannya. Sila sahkan pemulangan botol terlebih dahulu.`,
    );
  }

  const evalResult = evaluatePatientDbbEligibility(
    patient,
    db.dispensingRecords,
    db.urineTests,
    today,
  );

  const assessment = patient.dbbAssessment;
  const standardEligible =
    Boolean(assessment?.eligible) &&
    evalResult.isEligibleByLaw &&
    evalResult.maxEligibleBottles >= DBB_MIN_BOTTLES;
  const activeBypass = evalResult.activeBypass;

  const usingBypass =
    Boolean(payload.useBypass && activeBypass) ||
    (!standardEligible && Boolean(activeBypass));

  if (!standardEligible && !usingBypass) {
    throw new Error(
      assessment?.revokedReason ||
        evalResult.blockingReasons[0] ||
        'Pesakit belum diluluskan untuk Dos Bawa Balik (Lampiran 12) dan tiada kelulusan Bypass Pegawai Farmasi.',
    );
  }

  if (usingBypass && !activeBypass) {
    throw new Error(
      'Tiada kelulusan Bypass DBB aktif daripada Pegawai Farmasi bertugas.',
    );
  }

  const calc = calculateDbbDispensing(
    patient.activePrescription.doseMg,
    payload.days,
    payload.mode,
    db.sopConfig.methadoneStrengthMgPerMl || 5,
  );

  if (calc.bottleCount < DBB_MIN_BOTTLES || calc.bottleCount > DBB_MAX_BOTTLES) {
    throw new Error(
      `Bilangan botol DBB (${calc.bottleCount} botol) mestilah antara minimum ${DBB_MIN_BOTTLES} botol hingga maksimum ${DBB_MAX_BOTTLES} botol.`,
    );
  }

  const effectiveMaxBottles = usingBypass
    ? Math.min(DBB_MAX_BOTTLES, activeBypass!.requestedBottles)
    : Math.min(
        DBB_MAX_BOTTLES,
        assessment!.maxDaysAllowed,
        evalResult.maxEligibleBottles,
      );

  if (calc.bottleCount > effectiveMaxBottles) {
    throw new Error(
      `Bilangan botol DBB (${calc.bottleCount} botol) melebihi had kelayakan semasa pesakit (${effectiveMaxBottles} botol).`,
    );
  }

  const finalDilutionMl =
    payload.dilutionPerBottleMl !== undefined
      ? Number(payload.dilutionPerBottleMl)
      : 0;

  const coverageStartDate =
    payload.startDate ||
    (usingBypass ? activeBypass!.startDate : addDaysToIsoDate(today, 1));
  const coverageEndDate = addDaysToIsoDate(coverageStartDate, calc.days - 1);
  const bottleReturnDueDate = addDaysToIsoDate(coverageEndDate, 1);
  const nowIso = new Date().toISOString();
  const activeFefoLot = getActiveFefoBatch(db, today);

  const record: DispensingRecord = {
    id: generateId('dbb'),
    patientId: patient.id,
    patientName: patient.fullName,
    methadoneId: patient.methadoneId,
    fileNo: resolvePatientFileNo(patient),
    patientAddress: patient.address?.trim() || '—',
    prescriptionSerialNo: resolvePrescriptionSerialNo(patient),
    verifiedBy: usingBypass
      ? activeBypass!.approvedByPharmacistName
      : patient.activePrescription.prescribedBy ||
        assessment?.approvedBy ||
        'Pegawai Perubatan',
    dispensingType: 'DBB',
    mode: payload.mode,
    doseMg: calc.doseMg,
    volumeMl: calc.totalSyrupMl,
    dilutionMl: finalDilutionMl,
    isDilutionExempt: calc.isDilutionExempt || finalDilutionMl <= 0,
    bottleCount: calc.bottleCount,
    daysSupply: calc.days,
    coverageStartDate,
    coverageEndDate,
    dispensedDate: today,
    dispensedAt: nowIso,
    dispensedBy: session?.fullName || 'Pegawai Farmasi',
    notes: payload.notes?.trim() || undefined,
    missedDaysAtDispense: 0,
    overrideUsed: false,
    isSahurDbb: payload.mode === 'Mod Ramadan',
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
    bottleReturnAgreed:
      payload.bottleReturnAgreed ?? (usingBypass ? true : true),
    bottleReturnDueDate,
    bottleReturnStatus: 'Menunggu Pulangan',
    batchNo: activeFefoLot?.batchNo,
    clinicalOverrideApprovedBy: payload.clinicalOverrideApprovedBy,
    clinicalOverrideReason: payload.clinicalOverrideReason,
  };

  let nextPatients = db.patients;
  if (usingBypass && assessment?.bypassApproval) {
    nextPatients = db.patients.map((p) =>
      p.id === patient.id && p.dbbAssessment?.bypassApproval
        ? {
            ...p,
            dbbAssessment: {
              ...p.dbbAssessment,
              bypassApproval: {
                ...p.dbbAssessment.bypassApproval,
                active: false,
                usedForDispensingId: record.id,
              },
            },
            updatedAt: nowIso,
          }
        : p,
    );
  }

  let nextDb: MtmsDatabase = {
    ...db,
    patients: nextPatients,
    dispensingRecords: [record, ...db.dispensingRecords],
  };

  nextDb = appendLedgerStockOut(nextDb, session, {
    volumeMl: calc.totalSyrupMl,
    referenceNo: `${usingBypass ? 'BYP-DBB' : 'DBB'}-${today}-${patient.methadoneId}`,
    patientId: patient.id,
    patientName: patient.fullName,
    methadoneId: patient.methadoneId,
    dispensingRecordId: record.id,
    entryDate: today,
    batchNo: activeFefoLot?.batchNo,
    expiryDate: activeFefoLot?.expiryDate || undefined,
    notes: `${usingBypass ? `Bypass DBB (${activeBypass!.reasonType}, PF: ${activeBypass!.approvedByPharmacistName}) ` : 'DBB '}${calc.bottleCount} botol (${calc.days} hari, ${payload.mode}) · ${calc.doseMg} mg/hari (${calc.totalSyrupMl} ml sirap)`,
  });

  nextDb = appendAuditLog(
    nextDb,
    session,
    'DBB',
    usingBypass ? 'DISPENS_BYPASS_DBB' : 'DISPENS_DBB',
    `${usingBypass ? `Bypass DBB (${activeBypass!.reasonType} · Keizinan PF: ${activeBypass!.approvedByPharmacistName})` : 'DBB'} diberikan kepada ${patient.fullName} (${patient.methadoneId}): ${calc.bottleCount} botol (${calc.days} hari, ${payload.mode}), jumlah sirap ${calc.totalSyrupMl} ml (${calc.syrupPerUnitMl} ml/botol @ ${db.sopConfig.methadoneStrengthMgPerMl || 5} mg/ml). Wajib pulang botol pada ${bottleReturnDueDate}.${payload.clinicalOverrideApprovedBy ? ` Override Klinikal LFT/EKG oleh ${payload.clinicalOverrideApprovedBy}: ${payload.clinicalOverrideReason}.` : ''}`,
  );

  return { db: nextDb, record };
}

export function confirmDbbBottleReturn(
  db: MtmsDatabase,
  session: AuthSession | null,
  payload: {
    dispensingRecordId: string;
    returnedCount: number;
    status: 'Selesai Dipulangkan' | 'Separa / Tertunggak' | 'Hilang dengan Laporan';
    notes?: string;
    createIncidentIfMissing?: boolean;
  },
): MtmsDatabase {
  const target = db.dispensingRecords.find(
    (r) => r.id === payload.dispensingRecordId,
  );
  if (!target || target.dispensingType !== 'DBB') {
    throw new Error('Rekod bekalan DBB tidak ditemui.');
  }
  if (target.voided) {
    throw new Error('Rekod ini telah dibatalkan (Void) dan tidak memerlukan pulangan botol.');
  }

  const returnedCount = Math.max(
    0,
    Math.min(target.bottleCount, Math.floor(Number(payload.returnedCount || 0))),
  );
  const nowIso = new Date().toISOString();
  const verifierName = session?.fullName || 'Staf Farmasi';

  const updatedRecords = db.dispensingRecords.map((r) =>
    r.id === target.id
      ? {
          ...r,
          bottleReturnStatus: payload.status,
          bottlesReturnedCount: returnedCount,
          bottlesReturnedAt: nowIso,
          bottleReturnVerifiedBy: verifierName,
          bottleReturnNotes: payload.notes?.trim() || r.bottleReturnNotes,
        }
      : r,
  );

  let nextIncidents = db.incidentReports;
  if (
    payload.createIncidentIfMissing &&
    (payload.status === 'Hilang dengan Laporan' ||
      returnedCount < target.bottleCount)
  ) {
    const missingCount = Math.max(0, target.bottleCount - returnedCount);
    const incident: IncidentReport = {
      id: generateId('inc'),
      incidentDate: getTodayIsoDate(),
      incidentTime: getNowTimeHHMM(),
      category: 'Penyelewengan DBB',
      patientId: target.patientId,
      patientName: target.patientName,
      methadoneId: target.methadoneId,
      location: 'Kaunter Dispensi Farmasi Methadone',
      description: `Pesakit hanya memulangkan ${returnedCount} daripada ${target.bottleCount} botol DBB kosong (kurang ${missingCount} botol) bagi bekalan ${target.coverageStartDate}–${target.coverageEndDate}. Status: ${payload.status}.${payload.notes?.trim() ? ` Catatan: ${payload.notes.trim()}` : ''}`,
      immediateAction:
        'Kaunseling pematuhan DBB diberikan dan insiden direkodkan untuk penilaian Pegawai Perubatan / Farmasi.',
      policeReportFiled: false,
      status: 'Draf',
      reportedBy: verifierName,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    nextIncidents = [incident, ...db.incidentReports];
  }

  return appendAuditLog(
    {
      ...db,
      dispensingRecords: updatedRecords,
      incidentReports: nextIncidents,
    },
    session,
    'DBB',
    'SAHKAN_PULANGAN_BOTOL_DBB',
    `Pulangan botol kosong DBB bagi ${target.patientName} (${target.methadoneId}) disahkan: ${returnedCount}/${target.bottleCount} botol · Status: ${payload.status}${payload.createIncidentIfMissing ? ' + Insiden Lamp. 26 dicatat' : ''}.`,
  );
}
