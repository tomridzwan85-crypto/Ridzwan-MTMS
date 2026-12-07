import {
  DEFAULT_FACILITY_SETTINGS,
  DEFAULT_SOP_CONFIG,
} from '../constants/sopDefaults.ts';
import type {
  MtmsDatabase,
  PsychotropicLedgerEntry,
  StaffUser,
} from '../types/index.ts';
import { getNowTimeHHMM, getTodayIsoDate } from '../utils/dateFormatters.ts';

export function generateId(prefix = 'id'): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function createSeedAdminUser(): StaffUser {
  const now = new Date().toISOString();
  return {
    id: 'usr_admin_primary',
    username: 'admin',
    fullName: 'Pentadbir Sistem MTMS',
    role: 'Admin',
    mmcOrRegistrationNo: 'KKM-ADMIN-001',
    passwordHash: '',
    credentialsLocked: true,
    active: true,
    createdAt: now,
    updatedAt: now,
  };
}

export function createOpeningLedgerEntry(): PsychotropicLedgerEntry {
  const nowIso = new Date().toISOString();
  return {
    id: 'ldg_opening_seed',
    entryType: 'MASUK',
    entryDate: getTodayIsoDate(),
    entryTime: getNowTimeHHMM(),
    volumeMl: 2000,
    strengthMg: 10000,
    balanceAfterMl: 2000,
    referenceNo: 'BAKI-AWAL-2026',
    batchNo: 'KKM-2026-MTD01',
    expiryDate: '2027-12-31',
    recordedBy: 'Pentadbir Sistem MTMS',
    notes: 'Baki pembukaan stok sirap Methadone HCl 5mg/ml (Lampiran 22).',
    createdAt: nowIso,
  };
}

export function createInitialDatabase(): MtmsDatabase {
  const now = new Date().toISOString();
  return {
    version: 1,
    serverRevision: 1,
    lastSyncedAt: now,
    facilitySettings: { ...DEFAULT_FACILITY_SETTINGS, updatedAt: now },
    sopConfig: {
      ...DEFAULT_SOP_CONFIG,
      lftUpperBounds: { ...DEFAULT_SOP_CONFIG.lftUpperBounds },
      updatedAt: now,
    },
    users: [createSeedAdminUser()],
    staffAccountRequests: [],
    patients: [],
    dispensingRecords: [],
    psychotropicLedger: [createOpeningLedgerEntry()],
    psychotropicIndents: [],
    dailyReconciliations: [],
    urineTests: [],
    labScreenings: [],
    ekgRecords: [],
    clinicalAssessments: [],
    incidentReports: [],
    officialDocumentLogs: [],
    monthlyRetenSubmissions: [],
    adminReferrals: [],
    auditLogs: [
      {
        id: generateId('aud'),
        timestamp: now,
        userId: 'system',
        userName: 'Pelayan MTMS',
        role: 'Sistem',
        action: 'INISIALISASI_PANGKALAN_DATA',
        module: 'Sistem',
        details:
          'Pangkalan data berpusat MTMS dimulakan dengan akaun Admin & baki pembukaan lejar 2,000 ml.',
      },
    ],
  };
}
