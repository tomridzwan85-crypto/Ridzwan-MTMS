import type {
  AuthSession,
  MtmsDatabase,
  Patient,
  PsychotropicIndentRecord,
  PsychotropicLedgerEntry,
  StaffUser,
} from '../types';
import { addDaysToIsoDate, getTodayIsoDate } from '../utils/dateFormatters';
import { appendAuditLog } from './auditService';
import { createSeedAdminUser, generateId } from './storageService';

export interface IntegrityCheckItem {
  name: string;
  passed: boolean;
  detail: string;
}

export function runSystemIntegrityCheck(db: MtmsDatabase): IntegrityCheckItem[] {
  const checks: IntegrityCheckItem[] = [];

  const hasActiveAdmin = db.users.some(
    (u) => u.role === 'Admin' && u.active,
  );
  checks.push({
    name: 'Akaun Pentadbir (Admin) Aktif',
    passed: hasActiveAdmin,
    detail: hasActiveAdmin
      ? `${db.users.filter((u) => u.active).length} akaun staf aktif dikonfigurasikan.`
      : 'Tiada akaun Admin aktif ditemui.',
  });

  const hasFacility = Boolean(
    db.facilitySettings.facilityName && db.facilitySettings.facilityCode,
  );
  checks.push({
    name: 'Profil Fasiliti KKM Lengkap',
    passed: hasFacility,
    detail: `${db.facilitySettings.facilityName} (${db.facilitySettings.facilityCode})`,
  });

  const sortedLedger = [...db.psychotropicLedger].sort((a, b) => {
    const d = a.entryDate.localeCompare(b.entryDate);
    if (d !== 0) return d;
    const t = (a.entryTime || '').localeCompare(b.entryTime || '');
    if (t !== 0) return t;
    return a.createdAt.localeCompare(b.createdAt);
  });

  let runningBalance = 0;
  let ledgerBalanced = true;
  for (const e of sortedLedger) {
    const isInflow =
      e.entryType === 'MASUK' || e.entryType === 'PELARASAN_BATAL';
    runningBalance = isInflow
      ? Number((runningBalance + e.volumeMl).toFixed(2))
      : Number((runningBalance - e.volumeMl).toFixed(2));
    if (Math.abs(runningBalance - e.balanceAfterMl) > 0.05) {
      ledgerBalanced = false;
      break;
    }
  }
  checks.push({
    name: 'Integriti Baki Lejar Psikotropik (Lampiran 22)',
    passed: ledgerBalanced,
    detail: ledgerBalanced
      ? `${sortedLedger.length} entri seimbang · Baki akhir ${runningBalance} ml.`
      : 'Terdapat ketidakseimbangan pada turutan baki lejar.',
  });

  const patientIds = new Set(db.patients.map((p) => p.id));
  const orphanDispensing = db.dispensingRecords.filter(
    (d) => !patientIds.has(d.patientId),
  );
  checks.push({
    name: 'Integriti Rujukan Rekod Pendispensan',
    passed: orphanDispensing.length === 0,
    detail:
      orphanDispensing.length === 0
        ? `${db.dispensingRecords.filter((d) => !d.voided).length} rekod aktif (${db.dispensingRecords.filter((d) => d.voided).length} dibatalkan beraudit).`
        : `${orphanDispensing.length} rekod tanpa padanan ID pesakit.`,
  });

  const storageBytes = new Blob([JSON.stringify(db)]).size;
  checks.push({
    name: 'Pangkalan Data Tempatan SQLite3 & Segerak',
    passed: storageBytes < 25_000_000,
    detail: `Saiz logik data: ${(storageBytes / 1024).toFixed(1)} KB · Semakan pelayan #${db.serverRevision || 1}`,
  });

  return checks;
}

export function exportDatabaseJson(
  db: MtmsDatabase,
  session: AuthSession | null,
): MtmsDatabase {
  const payload = JSON.stringify(db, null, 2);
  const blob = new Blob([payload], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `MTMS_Backup_${db.facilitySettings.facilityCode}_${getTodayIsoDate()}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);

  return appendAuditLog(
    db,
    session,
    'Sistem',
    'EKSPORT_SANDARAN_JSON',
    `Sandaran pangkalan data JSON dieksport (${db.patients.length} pesakit, ${db.dispensingRecords.length} rekod pendispensan).`,
  );
}

export function importDatabaseJson(
  rawJson: string,
  session: AuthSession | null,
): MtmsDatabase {
  const parsed = JSON.parse(rawJson) as Partial<MtmsDatabase>;
  if (
    !parsed ||
    typeof parsed !== 'object' ||
    !Array.isArray(parsed.patients) ||
    !Array.isArray(parsed.users) ||
    !parsed.facilitySettings
  ) {
    throw new Error(
      'Fail JSON tidak sah atau tidak sepadan dengan skema pangkalan data MTMS.',
    );
  }

  const imported: MtmsDatabase = {
    version: 1,
    facilitySettings: parsed.facilitySettings,
    sopConfig: parsed.sopConfig || {
      prescriptionValidityDays: 90,
      ekgThresholdMg: 100,
      maxWeeklyTitrationMg: 20,
      minDotDilutionMl: 30,
      methadoneStrengthMgPerMl: 5,
      lftUpperBounds: { alt: 40, ast: 40, alp: 120, totalBilirubin: 21 },
      updatedAt: new Date().toISOString(),
    },
    users: parsed.users.length > 0 ? parsed.users : [createSeedAdminUser()],
    staffAccountRequests: parsed.staffAccountRequests || [],
    patients: parsed.patients,
    dispensingRecords: parsed.dispensingRecords || [],
    psychotropicLedger: parsed.psychotropicLedger || [],
    psychotropicIndents: parsed.psychotropicIndents || [],
    dailyReconciliations: parsed.dailyReconciliations || [],
    urineTests: parsed.urineTests || [],
    labScreenings: parsed.labScreenings || [],
    ekgRecords: parsed.ekgRecords || [],
    clinicalAssessments: parsed.clinicalAssessments || [],
    incidentReports: parsed.incidentReports || [],
    officialDocumentLogs: parsed.officialDocumentLogs || [],
    monthlyRetenSubmissions: parsed.monthlyRetenSubmissions || [],
    adminReferrals: parsed.adminReferrals || [],
    auditLogs: parsed.auditLogs || [],
  };

  return appendAuditLog(
    imported,
    session,
    'Sistem',
    'IMPORT_SANDARAN_JSON',
    `Sandaran JSON berjaya diimport (${imported.patients.length} pesakit, ${imported.psychotropicLedger.length} entri lejar).`,
  );
}

/**
 * Generates comprehensive Phase 1–4 demo dataset covering:
 * - Normal active DBB-eligible patient (Done Screening Yearly, 5/5 Negatif)
 * - 3-day missed patient (80 mg -> auto-suggests 40 mg)
 * - 4-day missed patient (requires Doctor/Admin override, Benzo positive)
 * - >= 5-day missed patient (full block re-induction)
 * - 120 mg high-dose patient with expired prescription (Wajib EKG, DBB locked, LFT Abnormal)
 * - Week 3 Pentitratan patient (phase sync suggestion + Hep C Positif monitoring)
 */
export function loadComprehensiveDemoData(
  currentDb: MtmsDatabase,
  session: AuthSession | null,
): MtmsDatabase {
  const today = getTodayIsoDate();
  const nowIso = new Date().toISOString();

  const baseAdmin =
    currentDb.users.find(
      (u) => u.id === 'usr_admin_primary' || u.username.toLowerCase() === 'admin',
    ) || createSeedAdminUser();

  const existingAdmin: StaffUser = {
    ...baseAdmin,
    username: 'admin',
    role: 'Admin',
    active: true,
    credentialsLocked: true,
  };

  const demoStaff: StaffUser[] = [
    existingAdmin,
    {
      id: 'usr_demo_dr',
      username: 'dr.farah',
      fullName: 'Dr. Farah Nadia binti Razak',
      role: 'Pegawai Perubatan',
      mmcOrRegistrationNo: 'MMC-64219',
      passwordHash: '',
      pendingPassword: 'Klinik@123',
      active: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'usr_demo_pharm',
      username: 'farmasi.hakim',
      fullName: 'Hakim bin Zulkifli (PF)',
      role: 'Pegawai Farmasi',
      mmcOrRegistrationNo: 'LFM-11842',
      passwordHash: '',
      pendingPassword: 'Klinik@123',
      active: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'usr_demo_ppp',
      username: 'ppp.aisyah',
      fullName: 'Nur Aisyah binti Salleh (PPP)',
      role: 'PPP / Jururawat',
      mmcOrRegistrationNo: 'PPP-39201',
      passwordHash: '',
      pendingPassword: 'Klinik@123',
      active: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];

  const demoPatients: Patient[] = [
    {
      id: 'pat_demo_1',
      methadoneId: 'MTM-2026-0001',
      fileNo: 'MTM-2026-0001',
      fullName: 'Ahmad Faizal bin Yusof',
      icNumber: '840512-04-5123',
      dob: '1984-05-12',
      gender: 'Lelaki',
      phone: '012-648 9102',
      address: 'No. 14, Taman Bukit Baru, 75150 Melaka',
      emergencyContactName: 'Siti Aminah binti Yusof',
      emergencyContactPhone: '019-612 3340',
      startDate: addDaysToIsoDate(today, -250),
      phase: 'Pengekalan',
      status: 'Aktif',
      defaultRegimen: 'DOT & DBB (1-6 Botol)',
      dbbCycleBottles: 6,
      dbbPickupAnchorDate: addDaysToIsoDate(today, -1),
      dsm5Confirmed: true,
      consentSigned: true,
      activePrescription: {
        prescriptionSerialNo: 'RX-2026-0001',
        doseMg: 60,
        prescribedDate: addDaysToIsoDate(today, -25),
        expiryDate: addDaysToIsoDate(today, 65),
        prescribedBy: 'Dr. Farah Nadia binti Razak',
      },
      dbbAssessment: {
        eligible: true,
        maxDaysAllowed: 6,
        category: 'Peringkat 6 (6 Botol · 240 Hari)',
        contractSigned: true,
        contractSignedDate: addDaysToIsoDate(today, -30),
        checklist: {
          attendanceCompliant: true,
          stableDose: true,
          safeStorageConfirmed: true,
          noRecentIntoxication: true,
          urineClean: true,
        },
        approvedBy: 'Dr. Farah Nadia binti Razak',
        approvedAt: nowIso,
      },
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'pat_demo_2',
      methadoneId: 'MTM-2026-0002',
      fileNo: 'MTM-2026-0002',
      fullName: 'Mohd Hafizuddin bin Omar',
      icNumber: '881103-04-5531',
      dob: '1988-11-03',
      gender: 'Lelaki',
      phone: '013-774 2019',
      address: 'Lot 88, Kampung Semabok, 75050 Melaka',
      startDate: addDaysToIsoDate(today, -95),
      phase: 'Pengekalan',
      status: 'Aktif',
      defaultRegimen: 'DOT',
      dsm5Confirmed: true,
      consentSigned: true,
      activePrescription: {
        prescriptionSerialNo: 'RX-2026-0002',
        doseMg: 80,
        prescribedDate: addDaysToIsoDate(today, -20),
        expiryDate: addDaysToIsoDate(today, 70),
        prescribedBy: 'Dr. Farah Nadia binti Razak',
      },
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'pat_demo_3',
      methadoneId: 'MTM-2026-0003',
      fileNo: 'MTM-2026-0003',
      fullName: 'Ravindran a/l Subramaniam',
      icNumber: '810219-04-5987',
      dob: '1981-02-19',
      gender: 'Lelaki',
      phone: '016-339 8411',
      address: 'No. 22, Jalan Ong Kim Wee, 75300 Melaka',
      startDate: addDaysToIsoDate(today, -140),
      phase: 'Pengekalan',
      status: 'Aktif',
      defaultRegimen: 'DOT',
      dsm5Confirmed: true,
      consentSigned: true,
      activePrescription: {
        prescriptionSerialNo: 'RX-2026-0003',
        doseMg: 70,
        prescribedDate: addDaysToIsoDate(today, -86),
        expiryDate: addDaysToIsoDate(today, 4), // Hampir tamat <= 7 hari
        prescribedBy: 'Dr. Farah Nadia binti Razak',
      },
      dbbAssessment: {
        eligible: false,
        maxDaysAllowed: 0,
        category: 'Peringkat 1 (1 Botol · 90 Hari)',
        contractSigned: false,
        checklist: {
          attendanceCompliant: false,
          stableDose: true,
          safeStorageConfirmed: true,
          noRecentIntoxication: false,
          urineClean: false,
        },
        revokedReason: `Kelayakan DBB ditarik balik pada ${addDaysToIsoDate(today, -10)} kerana saringan urin positif (Benzo). Pesakit perlu memulakan semula tempoh 90 hari pertama.`,
        revokedAt: nowIso,
        cycleResetDate: addDaysToIsoDate(today, -10),
      },
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'pat_demo_4',
      methadoneId: 'MTM-2026-0004',
      fileNo: 'MTM-2026-0004',
      fullName: 'Zulkhairi bin Mansor',
      icNumber: '790827-01-6125',
      dob: '1979-08-27',
      gender: 'Lelaki',
      phone: '017-205 4890',
      address: 'Batu Berendam, 75350 Melaka',
      startDate: addDaysToIsoDate(today, -45),
      phase: 'Pentitratan',
      status: 'Aktif',
      defaultRegimen: 'Split Dose',
      splitMorningMg: 30,
      dsm5Confirmed: true,
      consentSigned: true,
      activePrescription: {
        prescriptionSerialNo: 'RX-2026-0004',
        doseMg: 55,
        prescribedDate: addDaysToIsoDate(today, -15),
        expiryDate: addDaysToIsoDate(today, 75),
        prescribedBy: 'Dr. Farah Nadia binti Razak',
      },
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'pat_demo_5',
      methadoneId: 'MTM-2026-0005',
      fileNo: 'MTM-2026-0005',
      fullName: 'Suhaimi bin Abdul Karim',
      icNumber: '761214-04-5009',
      dob: '1976-12-14',
      gender: 'Lelaki',
      phone: '014-882 1193',
      address: 'Taman Cheng Baru, 75250 Melaka',
      startDate: addDaysToIsoDate(today, -390),
      phase: 'Pengekalan',
      status: 'Aktif',
      defaultRegimen: 'DOT',
      dsm5Confirmed: true,
      consentSigned: true,
      activePrescription: {
        prescriptionSerialNo: 'RX-2026-0005',
        doseMg: 120, // > 100mg Wajib EKG
        prescribedDate: addDaysToIsoDate(today, -98),
        expiryDate: addDaysToIsoDate(today, -8), // Tamat tempoh!
        prescribedBy: 'Dr. Farah Nadia binti Razak',
      },
      dbbAssessment: {
        eligible: true,
        maxDaysAllowed: 2,
        category: 'Peringkat 2 (2 Botol · 120 Hari)',
        contractSigned: true,
        contractSignedDate: addDaysToIsoDate(today, -100),
        checklist: {
          attendanceCompliant: true,
          stableDose: true,
          safeStorageConfirmed: true,
          noRecentIntoxication: true,
          urineClean: true,
        },
        approvedBy: 'Dr. Farah Nadia binti Razak',
        approvedAt: nowIso,
      },
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'pat_demo_6',
      methadoneId: 'MTM-2026-0006',
      fileNo: 'MTM-2026-0006',
      fullName: 'Tan Wei Ming',
      icNumber: '920408-04-5411',
      dob: '1992-04-08',
      gender: 'Lelaki',
      phone: '011-2345 6789',
      address: 'Taman Kota Laksamana, 75200 Melaka',
      startDate: addDaysToIsoDate(today, -16), // Minggu 3 -> Pentitratan
      phase: 'Induksi', // Intentionally lagging so Phase Sync suggests Pentitratan!
      status: 'Aktif',
      defaultRegimen: 'DOT',
      dsm5Confirmed: true,
      consentSigned: true,
      activePrescription: {
        prescriptionSerialNo: 'RX-2026-0006',
        doseMg: 45,
        prescribedDate: addDaysToIsoDate(today, -16),
        expiryDate: addDaysToIsoDate(today, 74),
        prescribedBy: 'Dr. Farah Nadia binti Razak',
      },
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];

  // Last DOT dates carefully tuned to trigger 0, 3, 4, and 5+ missed days today!
  const yesterday = addDaysToIsoDate(today, -1); // 0 missed days
  const fourDaysAgo = addDaysToIsoDate(today, -4); // 3 missed days
  const fiveDaysAgo = addDaysToIsoDate(today, -5); // 4 missed days
  const sevenDaysAgo = addDaysToIsoDate(today, -7); // 6 missed days

  const demoDispensing = [
    {
      id: 'dsp_demo_1',
      patientId: 'pat_demo_1',
      patientName: 'Ahmad Faizal bin Yusof',
      methadoneId: 'MTM-2026-0001',
      fileNo: 'MTM-2026-0001',
      patientAddress: 'No. 14, Taman Bukit Baru, 75150 Melaka',
      prescriptionSerialNo: 'RX-2026-0001',
      verifiedBy: 'Dr. Farah Nadia binti Razak',
      dispensingType: 'DOT' as const,
      regimenCategory: 'DOT & DBB (1-6 Botol)' as const,
      doseMg: 60,
      volumeMl: 12,
      dilutionMl: 30,
      bottleCount: 1,
      daysSupply: 1,
      coverageStartDate: yesterday,
      coverageEndDate: yesterday,
      dispensedDate: yesterday,
      dispensedAt: `${yesterday}T09:15:00.000Z`,
      dispensedBy: 'Hakim bin Zulkifli (PF)',
      missedDaysAtDispense: 0,
      overrideUsed: false,
    },
    {
      id: 'dsp_demo_1_dbb_curr',
      patientId: 'pat_demo_1',
      patientName: 'Ahmad Faizal bin Yusof',
      methadoneId: 'MTM-2026-0001',
      fileNo: 'MTM-2026-0001',
      patientAddress: 'No. 14, Taman Bukit Baru, 75150 Melaka',
      prescriptionSerialNo: 'RX-2026-0001',
      verifiedBy: 'Dr. Farah Nadia binti Razak',
      dispensingType: 'DBB' as const,
      regimenCategory: 'DOT & DBB (1-6 Botol)' as const,
      mode: 'Standard' as const,
      doseMg: 60,
      volumeMl: 48,
      dilutionMl: 50,
      bottleCount: 4,
      daysSupply: 4,
      coverageStartDate: today,
      coverageEndDate: addDaysToIsoDate(today, 3),
      dispensedDate: yesterday,
      dispensedAt: `${yesterday}T09:16:00.000Z`,
      dispensedBy: 'Hakim bin Zulkifli (PF)',
      missedDaysAtDispense: 0,
      overrideUsed: false,
      bottleReturnAgreed: true,
      bottleReturnDueDate: addDaysToIsoDate(today, 4),
      bottleReturnStatus: 'Menunggu Pulangan' as const,
    },
    {
      id: 'dsp_demo_1_dbb',
      patientId: 'pat_demo_1',
      patientName: 'Ahmad Faizal bin Yusof',
      methadoneId: 'MTM-2026-0001',
      fileNo: 'MTM-2026-0001',
      patientAddress: 'No. 14, Taman Bukit Baru, 75150 Melaka',
      prescriptionSerialNo: 'RX-2026-0001',
      verifiedBy: 'Dr. Farah Nadia binti Razak',
      dispensingType: 'DBB' as const,
      mode: 'Standard' as const,
      doseMg: 60,
      volumeMl: 24,
      dilutionMl: 50,
      bottleCount: 2,
      daysSupply: 2,
      coverageStartDate: addDaysToIsoDate(today, -10),
      coverageEndDate: addDaysToIsoDate(today, -9),
      dispensedDate: addDaysToIsoDate(today, -11),
      dispensedAt: `${addDaysToIsoDate(today, -11)}T10:20:00.000Z`,
      dispensedBy: 'Hakim bin Zulkifli (PF)',
      missedDaysAtDispense: 0,
      overrideUsed: false,
      bottleReturnAgreed: true,
      bottleReturnDueDate: addDaysToIsoDate(today, -8),
      bottleReturnStatus: 'Selesai Dipulangkan' as const,
      bottlesReturnedCount: 2,
      bottlesReturnedAt: `${addDaysToIsoDate(today, -8)}T08:45:00.000Z`,
      bottleReturnVerifiedBy: 'Hakim bin Zulkifli (PF)',
    },
    {
      id: 'dsp_demo_2',
      patientId: 'pat_demo_2',
      patientName: 'Mohd Hafizuddin bin Omar',
      methadoneId: 'MTM-2026-0002',
      fileNo: 'MTM-2026-0002',
      patientAddress: 'Lot 88, Kampung Semabok, 75050 Melaka',
      prescriptionSerialNo: 'RX-2026-0002',
      verifiedBy: 'Dr. Farah Nadia binti Razak',
      dispensingType: 'DOT' as const,
      doseMg: 80,
      volumeMl: 16,
      dilutionMl: 30,
      bottleCount: 1,
      daysSupply: 1,
      coverageStartDate: fourDaysAgo,
      coverageEndDate: fourDaysAgo,
      dispensedDate: fourDaysAgo,
      dispensedAt: `${fourDaysAgo}T09:40:00.000Z`,
      dispensedBy: 'Nur Aisyah binti Salleh (PPP)',
      missedDaysAtDispense: 0,
      overrideUsed: false,
    },
    {
      id: 'dsp_demo_3',
      patientId: 'pat_demo_3',
      patientName: 'Ravindran a/l Subramaniam',
      methadoneId: 'MTM-2026-0003',
      fileNo: 'MTM-2026-0003',
      patientAddress: 'No. 22, Jalan Ong Kim Wee, 75300 Melaka',
      prescriptionSerialNo: 'RX-2026-0003',
      verifiedBy: 'Dr. Farah Nadia binti Razak',
      dispensingType: 'DOT' as const,
      doseMg: 70,
      volumeMl: 14,
      dilutionMl: 30,
      bottleCount: 1,
      daysSupply: 1,
      coverageStartDate: fiveDaysAgo,
      coverageEndDate: fiveDaysAgo,
      dispensedDate: fiveDaysAgo,
      dispensedAt: `${fiveDaysAgo}T10:05:00.000Z`,
      dispensedBy: 'Hakim bin Zulkifli (PF)',
      missedDaysAtDispense: 0,
      overrideUsed: false,
    },
    {
      id: 'dsp_demo_4',
      patientId: 'pat_demo_4',
      patientName: 'Zulkhairi bin Mansor',
      methadoneId: 'MTM-2026-0004',
      fileNo: 'MTM-2026-0004',
      patientAddress: 'Batu Berendam, 75350 Melaka',
      prescriptionSerialNo: 'RX-2026-0004',
      verifiedBy: 'Dr. Farah Nadia binti Razak',
      dispensingType: 'DOT' as const,
      doseMg: 55,
      volumeMl: 11,
      dilutionMl: 30,
      bottleCount: 1,
      daysSupply: 1,
      coverageStartDate: sevenDaysAgo,
      coverageEndDate: sevenDaysAgo,
      dispensedDate: sevenDaysAgo,
      dispensedAt: `${sevenDaysAgo}T08:50:00.000Z`,
      dispensedBy: 'Nur Aisyah binti Salleh (PPP)',
      missedDaysAtDispense: 0,
      overrideUsed: false,
    },
    {
      id: 'dsp_demo_5',
      patientId: 'pat_demo_5',
      patientName: 'Suhaimi bin Abdul Karim',
      methadoneId: 'MTM-2026-0005',
      fileNo: 'MTM-2026-0005',
      patientAddress: 'Taman Cheng Baru, 75250 Melaka',
      prescriptionSerialNo: 'RX-2026-0005',
      verifiedBy: 'Dr. Farah Nadia binti Razak',
      dispensingType: 'DOT' as const,
      doseMg: 120,
      volumeMl: 24,
      dilutionMl: 40,
      bottleCount: 1,
      daysSupply: 1,
      coverageStartDate: yesterday,
      coverageEndDate: yesterday,
      dispensedDate: yesterday,
      dispensedAt: `${yesterday}T08:30:00.000Z`,
      dispensedBy: 'Hakim bin Zulkifli (PF)',
      missedDaysAtDispense: 0,
      overrideUsed: false,
    },
    {
      id: 'dsp_demo_6',
      patientId: 'pat_demo_6',
      patientName: 'Tan Wei Ming',
      methadoneId: 'MTM-2026-0006',
      fileNo: 'MTM-2026-0006',
      patientAddress: 'Taman Kota Laksamana, 75200 Melaka',
      prescriptionSerialNo: 'RX-2026-0006',
      verifiedBy: 'Dr. Farah Nadia binti Razak',
      dispensingType: 'DOT' as const,
      doseMg: 45,
      volumeMl: 9,
      dilutionMl: 30,
      bottleCount: 1,
      daysSupply: 1,
      coverageStartDate: yesterday,
      coverageEndDate: yesterday,
      dispensedDate: yesterday,
      dispensedAt: `${yesterday}T11:00:00.000Z`,
      dispensedBy: 'Nur Aisyah binti Salleh (PPP)',
      missedDaysAtDispense: 0,
      overrideUsed: false,
    },
  ];

  // Build consistent Psychotropic Ledger entries (MASUK in red ink, KELUAR in black ink)
  const demoLedger: PsychotropicLedgerEntry[] = [
    {
      id: 'ldg_demo_open',
      entryType: 'MASUK',
      entryDate: addDaysToIsoDate(today, -15),
      entryTime: '08:00',
      volumeMl: 2000,
      strengthMg: 10000,
      balanceAfterMl: 2000,
      referenceNo: 'INV-KKM-2026-081',
      batchNo: 'KKM-2026-MTD01',
      expiryDate: '2027-12-31',
      recordedBy: 'Hakim bin Zulkifli (PF)',
      notes: 'Penerimaan stok daripada Stor Perubatan Negeri Melaka.',
      createdAt: `${addDaysToIsoDate(today, -15)}T08:00:00.000Z`,
    },
    {
      id: 'ldg_demo_out_1',
      entryType: 'KELUAR',
      entryDate: addDaysToIsoDate(today, -11),
      entryTime: '10:20',
      volumeMl: 24,
      strengthMg: 120,
      balanceAfterMl: 1976,
      referenceNo: `DBB-${addDaysToIsoDate(today, -11)}-MTM-2026-0001`,
      patientId: 'pat_demo_1',
      patientName: 'Ahmad Faizal bin Yusof',
      methadoneId: 'MTM-2026-0001',
      dispensingRecordId: 'dsp_demo_1_dbb',
      recordedBy: 'Hakim bin Zulkifli (PF)',
      notes: 'DBB 2 hari (Standard) · 2 botol',
      createdAt: `${addDaysToIsoDate(today, -11)}T10:20:00.000Z`,
    },
    {
      id: 'ldg_demo_out_2',
      entryType: 'KELUAR',
      entryDate: yesterday,
      entryTime: '09:15',
      volumeMl: 45,
      strengthMg: 225,
      balanceAfterMl: 1931,
      referenceNo: `DOT-${yesterday}-HARIAN`,
      patientId: 'pat_demo_5',
      patientName: 'Suhaimi bin Abdul Karim (+2 pesakit)',
      methadoneId: 'MTM-2026-0005',
      dispensingRecordId: 'dsp_demo_5',
      recordedBy: 'Hakim bin Zulkifli (PF)',
      notes: 'Pendispensan DOT Harian (60+120+45 mg)',
      createdAt: `${yesterday}T09:15:00.000Z`,
    },
    {
      id: 'ldg_demo_out_3',
      entryType: 'KELUAR',
      entryDate: yesterday,
      entryTime: '09:16',
      volumeMl: 48,
      strengthMg: 240,
      balanceAfterMl: 1883,
      referenceNo: `DBB-${yesterday}-MTM-2026-0001`,
      patientId: 'pat_demo_1',
      patientName: 'Ahmad Faizal bin Yusof',
      methadoneId: 'MTM-2026-0001',
      dispensingRecordId: 'dsp_demo_1_dbb_curr',
      recordedBy: 'Hakim bin Zulkifli (PF)',
      notes: 'DBB 4 botol (Standard) bersama DOT',
      createdAt: `${yesterday}T09:16:00.000Z`,
    },
  ];

  const demoUrine = [
    {
      id: 'urn_demo_1',
      patientId: 'pat_demo_1',
      testDate: addDaysToIsoDate(today, -12),
      scheduleType: 'Rawak Bulanan' as const,
      strips: {
        heroin: 'Negatif' as const,
        thc: 'Negatif' as const,
        benzo: 'Negatif' as const,
        meth: 'Negatif' as const,
        amp: 'Negatif' as const,
      },
      summary: '5/5 Negatif',
      staffName: 'Nur Aisyah binti Salleh (PPP)',
      createdAt: nowIso,
    },
    ...[-42, -72, -102, -132, -170, -205, -235].map((offset, idx) => ({
      id: `urn_demo_1_hist_${idx + 1}`,
      patientId: 'pat_demo_1',
      testDate: addDaysToIsoDate(today, offset),
      scheduleType: 'Rawak Bulanan' as const,
      strips: {
        heroin: 'Negatif' as const,
        thc: 'Negatif' as const,
        benzo: 'Negatif' as const,
        meth: 'Negatif' as const,
        amp: 'Negatif' as const,
      },
      summary: '5/5 Negatif',
      staffName: 'Nur Aisyah binti Salleh (PPP)',
      createdAt: `${addDaysToIsoDate(today, offset)}T09:30:00.000Z`,
    })),
    {
      id: 'urn_demo_3',
      patientId: 'pat_demo_3',
      testDate: addDaysToIsoDate(today, -10),
      scheduleType: 'Rawak Bulanan' as const,
      strips: {
        heroin: 'Negatif' as const,
        thc: 'Negatif' as const,
        benzo: 'Positif' as const,
        meth: 'Negatif' as const,
        amp: 'Negatif' as const,
      },
      summary: 'Positif: Benzo',
      staffName: 'Nur Aisyah binti Salleh (PPP)',
      notes: 'Pesakit diberi kaunseling ringkas berkaitan penggunaan benzodiazepine.',
      createdAt: nowIso,
    },
  ];

  const demoLabs = [
    {
      id: 'lab_demo_1',
      patientId: 'pat_demo_1',
      testDate: addDaysToIsoDate(today, -60),
      lft: { alt: 28, ast: 26, alp: 84, totalBilirubin: 12, albumin: 42 },
      lftStatus: 'Done Screening Yearly' as const,
      lftAutoStatus: 'Done Screening Yearly' as const,
      isYearlyScreening: true,
      nextYearlyDueDate: addDaysToIsoDate(today, 305),
      hivStatus: 'Negatif' as const,
      hepBStatus: 'Negatif' as const,
      hepCStatus: 'Negatif' as const,
      rprStatus: 'Negatif' as const,
      tbXrayStatus: 'Normal' as const,
      tbSymptoms: [],
      recordedBy: 'Dr. Farah Nadia binti Razak',
      createdAt: nowIso,
    },
    {
      id: 'lab_demo_2',
      patientId: 'pat_demo_2',
      testDate: addDaysToIsoDate(today, -30),
      lft: { alt: 32, ast: 29, alp: 90, totalBilirubin: 14 },
      lftStatus: 'Normal' as const,
      lftAutoStatus: 'Normal' as const,
      isYearlyScreening: false,
      hivStatus: 'Negatif' as const,
      hepBStatus: 'Negatif' as const,
      hepCStatus: 'Negatif' as const,
      rprStatus: 'Negatif' as const,
      tbXrayStatus: 'Normal' as const,
      tbSymptoms: [],
      recordedBy: 'Dr. Farah Nadia binti Razak',
      createdAt: nowIso,
    },
    {
      id: 'lab_demo_3',
      patientId: 'pat_demo_3',
      testDate: addDaysToIsoDate(today, -5),
      lft: { alt: 35 },
      lftStatus: 'Pending' as const,
      lftAutoStatus: 'Pending' as const,
      isYearlyScreening: false,
      hivStatus: 'Pending' as const,
      hepBStatus: 'Negatif' as const,
      hepCStatus: 'Negatif' as const,
      rprStatus: 'Negatif' as const,
      tbXrayStatus: 'Pending' as const,
      tbSymptoms: [],
      recordedBy: 'Nur Aisyah binti Salleh (PPP)',
      createdAt: nowIso,
    },
    {
      id: 'lab_demo_5',
      patientId: 'pat_demo_5',
      testDate: addDaysToIsoDate(today, -14),
      lft: { alt: 68, ast: 54, alp: 132, totalBilirubin: 19 },
      lftStatus: 'Abnormal' as const,
      lftAutoStatus: 'Abnormal' as const,
      isYearlyScreening: false,
      hivStatus: 'Negatif' as const,
      hepBStatus: 'Negatif' as const,
      hepCStatus: 'Positif' as const,
      rprStatus: 'Negatif' as const,
      tbXrayStatus: 'Normal' as const,
      tbSymptoms: [],
      infectiousMonitoringNote: 'Hepatitis C positif — dalam pemantauan Klinik Gastroenterologi.',
      recordedBy: 'Dr. Farah Nadia binti Razak',
      createdAt: nowIso,
    },
    {
      id: 'lab_demo_6',
      patientId: 'pat_demo_6',
      testDate: addDaysToIsoDate(today, -15),
      lft: { alt: 24, ast: 22, alp: 78, totalBilirubin: 10 },
      lftStatus: 'Normal' as const,
      lftAutoStatus: 'Normal' as const,
      isYearlyScreening: false,
      hivStatus: 'Negatif' as const,
      hepBStatus: 'Negatif' as const,
      hepCStatus: 'Positif' as const,
      rprStatus: 'Negatif' as const,
      tbXrayStatus: 'Normal' as const,
      tbSymptoms: [],
      infectiousMonitoringNote: 'Hepatitis C positif — rujukan rawatan DAA telah dibuat.',
      recordedBy: 'Dr. Farah Nadia binti Razak',
      createdAt: nowIso,
    },
  ];

  // Patient 5 has 120mg (> 100mg) and an old EKG > 365 days ago -> overdue EKG!
  const demoEkgs = [
    {
      id: 'ekg_demo_5_old',
      patientId: 'pat_demo_5',
      testDate: addDaysToIsoDate(today, -380),
      qtcMs: 462,
      interpretation: 'Amaran' as const,
      notes: 'QTc borderline tahun lalu; perlu ulang EKG tahunan.',
      recordedBy: 'Dr. Farah Nadia binti Razak',
      createdAt: nowIso,
    },
  ];

  const demoIncidents = [
    {
      id: 'inc_demo_1',
      incidentDate: addDaysToIsoDate(today, -6),
      incidentTime: '11:25',
      category: 'Penyelewengan DBB' as const,
      patientId: 'pat_demo_3',
      patientName: 'Ravindran a/l Subramaniam',
      methadoneId: 'MTM-2026-0003',
      location: 'Kaunter Farmasi Methadone',
      description: 'Pesakit gagal memulangkan botol DBB kosong semasa hadir untuk sesi DOT.',
      immediateAction: 'Kaunseling pematuhan DBB diberikan dan kelayakan DBB ditangguhkan sementara.',
      policeReportFiled: false,
      status: 'Dihantar ke PKD/JKN' as const,
      reportedBy: 'Hakim bin Zulkifli (PF)',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];

  const demoDocLogs = [
    {
      id: 'doc_demo_1',
      docType: 'Kad ID (Lamp. 7)' as const,
      patientId: 'pat_demo_1',
      patientName: 'Ahmad Faizal bin Yusof',
      methadoneId: 'MTM-2026-0001',
      details: 'Kad pengenalan diri pesakit dicetak selepas semakan tahunan.',
      issuedBy: 'Nur Aisyah binti Salleh (PPP)',
      issuedAt: nowIso,
    },
  ];

  const demoIndents: PsychotropicIndentRecord[] = [
    {
      id: 'ind_demo_1',
      indentNo: 'IND-2026-001',
      indentDate: addDaysToIsoDate(today, -16),
      supplierName: 'Stor Perubatan Negeri Melaka',
      requestedBottles1L: 2,
      requestedVolumeMl: 2000,
      requestedStrengthMg: 10000,
      stockBalanceAtIndentMl: 420,
      reasonNotes: 'Tambahan stok bulanan klinik (2 botol 1000ml Sirap Methadone HCl 5mg/ml).',
      status: 'Diterima',
      requestedBy: 'Hakim bin Zulkifli (PF)',
      approvedBy: 'Hakim bin Zulkifli (PF)',
      receivedDate: addDaysToIsoDate(today, -15),
      receivedVolumeMl: 2000,
      receivedReferenceNo: 'INV-KKM-2026-081',
      receivedBatchNo: 'KKM-2026-MTD01',
      ledgerEntryId: 'ldg_demo_open',
      createdAt: `${addDaysToIsoDate(today, -16)}T09:00:00.000Z`,
      updatedAt: `${addDaysToIsoDate(today, -15)}T08:00:00.000Z`,
    },
    {
      id: 'ind_demo_2',
      indentNo: 'IND-2026-002',
      indentDate: today,
      supplierName: 'Stor Perubatan Negeri / Farmasi Logistik',
      requestedBottles1L: 2,
      requestedVolumeMl: 2000,
      requestedStrengthMg: 10000,
      stockBalanceAtIndentMl: 1931,
      reasonNotes: 'Stok penimbal bulanan untuk menampung keperluan DOT & DBB pesakit aktif.',
      status: 'Menunggu Penerimaan',
      requestedBy: 'Hakim bin Zulkifli (PF)',
      approvedBy: 'Hakim bin Zulkifli (PF)',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];

  const nextDb: MtmsDatabase = {
    ...currentDb,
    users: demoStaff,
    patients: demoPatients,
    dispensingRecords: demoDispensing,
    psychotropicLedger: demoLedger,
    psychotropicIndents: demoIndents,
    dailyReconciliations: [],
    urineTests: demoUrine,
    labScreenings: demoLabs,
    ekgRecords: demoEkgs,
    clinicalAssessments: [],
    incidentReports: demoIncidents,
    officialDocumentLogs: demoDocLogs,
  };

  return appendAuditLog(
    nextDb,
    session,
    'Sistem',
    'MUAT_DATA_DEMO',
    'Set data demo lengkap (6 pesakit merentasi Fasa Induksi/Pentitratan/Pengekalan, senario dos tertinggal 3/4/5+ hari, preskripsi tamat 120mg, saringan 5-Strip/LFT/EKG, lejar & insiden Lampiran 26) telah dimuatkan.',
  );
}
