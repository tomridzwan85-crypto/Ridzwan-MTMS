import {
  DB_STORAGE_KEY,
  DEFAULT_FACILITY_SETTINGS,
  DEFAULT_SOP_CONFIG,
  SESSION_STORAGE_KEY,
} from '../constants/sopDefaults';
import type {
  AuthSession,
  MtmsDatabase,
  PsychotropicLedgerEntry,
  StaffUser,
} from '../types';
import { getNowTimeHHMM, getTodayIsoDate } from '../utils/dateFormatters';

/**
 * Pure JS SHA-256 implementation so offline LocalStorage password hashing
 * works synchronously across both HTTP and HTTPS browser contexts.
 */
export function sha256Hex(input: string): string {
  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1,
    0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
    0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786,
    0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147,
    0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
    0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b,
    0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a,
    0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
    0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);
  const bytes = new TextEncoder().encode(input);
  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);
  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 =
        ((w[i - 15] >>> 7) | (w[i - 15] << 25)) ^
        ((w[i - 15] >>> 18) | (w[i - 15] << 14)) ^
        (w[i - 15] >>> 3);
      const s1 =
        ((w[i - 2] >>> 17) | (w[i - 2] << 15)) ^
        ((w[i - 2] >>> 19) | (w[i - 2] << 13)) ^
        (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i++) {
      const S1 =
        ((e >>> 6) | (e << 26)) ^
        ((e >>> 11) | (e << 21)) ^
        ((e >>> 25) | (e << 7));
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
      const S0 =
        ((a >>> 2) | (a << 30)) ^
        ((a >>> 13) | (a << 19)) ^
        ((a >>> 22) | (a << 10));
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((n) => n.toString(16).padStart(8, '0'))
    .join('');
}

export function hashPassword(password: string, salt = 'mtms_kkm_salt'): string {
  return `sha256:${salt}:${sha256Hex(`${salt}:${password}`)}`;
}

export function verifyPasswordHash(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length === 3 && parts[0] === 'sha256') {
    return hashPassword(password, parts[1]) === storedHash;
  }
  return password === storedHash;
}

export function generateId(prefix = 'id'): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function createSeedAdminUser(): StaffUser {
  const now = new Date().toISOString();
  return {
    id: 'usr_admin_seed',
    username: 'admin',
    fullName: 'Pentadbir Sistem MTMS',
    role: 'Admin',
    mmcOrRegistrationNo: 'KKM-ADMIN-001',
    passwordHash: hashPassword('Admin@123', 'seed_admin'),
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
  return {
    version: 1,
    facilitySettings: { ...DEFAULT_FACILITY_SETTINGS, updatedAt: new Date().toISOString() },
    sopConfig: {
      ...DEFAULT_SOP_CONFIG,
      lftUpperBounds: { ...DEFAULT_SOP_CONFIG.lftUpperBounds },
      updatedAt: new Date().toISOString(),
    },
    users: [createSeedAdminUser()],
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
    adminReferrals: [],
    auditLogs: [
      {
        id: generateId('aud'),
        timestamp: new Date().toISOString(),
        userId: 'system',
        userName: 'Sistem MTMS',
        role: 'Sistem',
        action: 'INISIALISASI_PANGKALAN_DATA',
        module: 'Sistem',
        details: 'Pangkalan data mtms_db_v1 dimulakan dengan akaun Admin lalai & baki pembukaan lejar 2000 ml.',
      },
    ],
  };
}

export function loadDatabase(): MtmsDatabase {
  try {
    const raw = localStorage.getItem(DB_STORAGE_KEY);
    if (!raw) {
      const initial = createInitialDatabase();
      saveDatabase(initial);
      return initial;
    }
    const parsed = JSON.parse(raw) as Partial<MtmsDatabase>;
    const base = createInitialDatabase();
    const merged: MtmsDatabase = {
      version: 1,
      facilitySettings: {
        ...base.facilitySettings,
        ...(parsed.facilitySettings || {}),
      },
      sopConfig: {
        ...base.sopConfig,
        ...(parsed.sopConfig || {}),
        lftUpperBounds: {
          ...base.sopConfig.lftUpperBounds,
          ...(parsed.sopConfig?.lftUpperBounds || {}),
        },
      },
      users:
        Array.isArray(parsed.users) && parsed.users.length > 0
          ? parsed.users
          : base.users,
      patients: Array.isArray(parsed.patients) ? parsed.patients : [],
      dispensingRecords: Array.isArray(parsed.dispensingRecords)
        ? parsed.dispensingRecords
        : [],
      psychotropicLedger:
        Array.isArray(parsed.psychotropicLedger) &&
        parsed.psychotropicLedger.length > 0
          ? parsed.psychotropicLedger
          : base.psychotropicLedger,
      psychotropicIndents: Array.isArray(parsed.psychotropicIndents)
        ? parsed.psychotropicIndents
        : [],
      dailyReconciliations: Array.isArray(parsed.dailyReconciliations)
        ? parsed.dailyReconciliations
        : [],
      urineTests: Array.isArray(parsed.urineTests) ? parsed.urineTests : [],
      labScreenings: Array.isArray(parsed.labScreenings)
        ? parsed.labScreenings
        : [],
      ekgRecords: Array.isArray(parsed.ekgRecords) ? parsed.ekgRecords : [],
      clinicalAssessments: Array.isArray(parsed.clinicalAssessments)
        ? parsed.clinicalAssessments
        : [],
      incidentReports: Array.isArray(parsed.incidentReports)
        ? parsed.incidentReports
        : [],
      officialDocumentLogs: Array.isArray(parsed.officialDocumentLogs)
        ? parsed.officialDocumentLogs
        : [],
      adminReferrals: Array.isArray(parsed.adminReferrals)
        ? parsed.adminReferrals
        : [],
      auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
    };
    return merged;
  } catch {
    const fallback = createInitialDatabase();
    saveDatabase(fallback);
    return fallback;
  }
}

export function saveDatabase(db: MtmsDatabase): void {
  localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(db));
}

export function loadActiveSession(): AuthSession | null {
  try {
    const raw = sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as AuthSession;
  } catch {
    return null;
  }
}

export function saveActiveSession(session: AuthSession | null): void {
  if (!session) {
    sessionStorage.removeItem(SESSION_STORAGE_KEY);
  } else {
    sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
  }
}
