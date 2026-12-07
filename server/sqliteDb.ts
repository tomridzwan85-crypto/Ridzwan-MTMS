import crypto from 'node:crypto';
import fs from 'node:fs';
import fsPromises from 'node:fs/promises';
import path from 'node:path';
import { backup as sqliteOnlineBackup, DatabaseSync } from 'node:sqlite';
import type {
  AdminReferralTicket,
  AuditLogEntry,
  AuthSession,
  ClinicalAssessment,
  DailyReconciliation,
  DispensingRecord,
  EkgRecord,
  FacilitySettings,
  IncidentReport,
  LabScreeningRecord,
  MonthlyRetenSubmission,
  MtmsDatabase,
  OfficialDocumentLog,
  Patient,
  PsychotropicIndentRecord,
  PsychotropicLedgerEntry,
  SopConfig,
  StaffAccountRequest,
  StaffUser,
  UrineTestRecord,
} from '../src/types/index.ts';

const WORKSPACE_ROOT = path.resolve(process.cwd());
const DEFAULT_SQLITE_FILENAME = 'mtms-clinic.db';
const DEFAULT_BACKUP_SUBDIR = path.join('data', 'backups');
const SQLITE_MAGIC_HEADER = Buffer.from('SQLite format 3\0', 'utf8');

const SQLITE_EXT_RE = /\.(db|sqlite|sqlite3)$/i;

function resolveConfinedPath(
  rawValue: string | undefined,
  fallbackRelative: string,
  allowExactRootFile = false,
): string {
  const candidate = (rawValue || '').trim() || fallbackRelative;
  const resolved = path.isAbsolute(candidate)
    ? path.resolve(candidate)
    : path.resolve(WORKSPACE_ROOT, candidate);

  if (
    resolved !== WORKSPACE_ROOT &&
    !resolved.startsWith(WORKSPACE_ROOT + path.sep)
  ) {
    throw new Error(
      `Laluan storan "${candidate}" berada di luar direktori projek yang dibenarkan.`,
    );
  }
  if (!allowExactRootFile && resolved === WORKSPACE_ROOT) {
    throw new Error('Laluan direktori tidak boleh menyamai direktori root.');
  }
  return resolved;
}

export function getSqliteDbPath(): string {
  const rawDb = (process.env.SQLITE_DB_PATH || '').trim();
  const rawBackup = (process.env.SQLITE_BACKUP_DIR || '').trim();
  const hasValidSqliteExt = SQLITE_EXT_RE.test(rawDb);
  const collidesWithBackupEnv = Boolean(rawDb && rawBackup && rawDb === rawBackup);
  const effectiveDbInput =
    rawDb && hasValidSqliteExt && !collidesWithBackupEnv
      ? rawDb
      : DEFAULT_SQLITE_FILENAME;

  const resolved = resolveConfinedPath(
    effectiveDbInput,
    DEFAULT_SQLITE_FILENAME,
    false,
  );
  try {
    if (fs.existsSync(resolved) && fs.statSync(resolved).isDirectory()) {
      return path.resolve(resolved, DEFAULT_SQLITE_FILENAME);
    }
  } catch {
    // ignore stat race
  }
  return resolved;
}

export function getSqliteBackupDir(): string {
  const rawDb = (process.env.SQLITE_DB_PATH || '').trim();
  const rawBackup = (process.env.SQLITE_BACKUP_DIR || '').trim();
  const collidesWithDbEnv = Boolean(rawDb && rawBackup && rawDb === rawBackup);
  const looksLikeDbFile = SQLITE_EXT_RE.test(rawBackup);
  const effectiveBackupInput =
    rawBackup && !collidesWithDbEnv && !looksLikeDbFile
      ? rawBackup
      : DEFAULT_BACKUP_SUBDIR;

  const resolved = resolveConfinedPath(
    effectiveBackupInput,
    DEFAULT_BACKUP_SUBDIR,
    false,
  );
  const dbPath = getSqliteDbPath();
  let isExistingNonDir = false;
  try {
    isExistingNonDir =
      fs.existsSync(resolved) && !fs.statSync(resolved).isDirectory();
  } catch {
    isExistingNonDir = false;
  }

  if (resolved === dbPath || isExistingNonDir) {
    const fallback = path.resolve(WORKSPACE_ROOT, DEFAULT_BACKUP_SUBDIR);
    if (fallback !== dbPath) {
      return fallback;
    }
    return path.resolve(WORKSPACE_ROOT, 'data', 'sqlite-backups');
  }
  return resolved;
}

const SCHEMA_SQL = `
PRAGMA journal_mode = WAL;
PRAGMA synchronous = FULL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS app_meta (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  version INTEGER NOT NULL DEFAULT 1,
  server_revision INTEGER NOT NULL DEFAULT 1,
  last_synced_at TEXT NOT NULL,
  facility_settings_json TEXT NOT NULL,
  sop_config_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  seq_order INTEGER NOT NULL,
  username TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL,
  reg_no TEXT,
  password_hash TEXT NOT NULL DEFAULT '',
  active INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL,
  data_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS auth_sessions (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  user_id TEXT NOT NULL,
  username TEXT NOT NULL,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL,
  revoked_at TEXT
);

CREATE TABLE IF NOT EXISTS staff_account_requests (
  id TEXT PRIMARY KEY,
  seq_order INTEGER NOT NULL,
  request_code TEXT NOT NULL,
  request_type TEXT NOT NULL,
  status TEXT NOT NULL,
  submitted_at TEXT NOT NULL,
  data_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS patients (
  id TEXT PRIMARY KEY,
  seq_order INTEGER NOT NULL,
  methadone_id TEXT NOT NULL,
  full_name TEXT NOT NULL,
  ic_number TEXT NOT NULL,
  phase TEXT NOT NULL,
  status TEXT NOT NULL,
  default_regimen TEXT,
  updated_at TEXT NOT NULL,
  data_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS dispensing_records (
  id TEXT PRIMARY KEY,
  seq_order INTEGER NOT NULL,
  patient_id TEXT NOT NULL,
  dispensing_type TEXT NOT NULL,
  dispensed_date TEXT NOT NULL,
  dispensed_at TEXT NOT NULL,
  dose_mg REAL NOT NULL,
  volume_ml REAL NOT NULL,
  voided INTEGER NOT NULL DEFAULT 0,
  data_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS psychotropic_ledger (
  id TEXT PRIMARY KEY,
  seq_order INTEGER NOT NULL,
  entry_type TEXT NOT NULL,
  entry_date TEXT NOT NULL,
  volume_ml REAL NOT NULL,
  balance_after_ml REAL NOT NULL,
  reference_no TEXT NOT NULL,
  batch_no TEXT,
  data_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS psychotropic_indents (
  id TEXT PRIMARY KEY,
  seq_order INTEGER NOT NULL,
  indent_date TEXT NOT NULL,
  reference_no TEXT NOT NULL,
  status TEXT NOT NULL,
  data_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS daily_reconciliations (
  id TEXT PRIMARY KEY,
  seq_order INTEGER NOT NULL,
  reconciliation_date TEXT NOT NULL,
  variance_ml REAL NOT NULL,
  verified_at TEXT NOT NULL,
  data_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS urine_tests (
  id TEXT PRIMARY KEY,
  seq_order INTEGER NOT NULL,
  patient_id TEXT NOT NULL,
  test_date TEXT NOT NULL,
  summary TEXT NOT NULL,
  data_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS lab_screenings (
  id TEXT PRIMARY KEY,
  seq_order INTEGER NOT NULL,
  patient_id TEXT NOT NULL,
  test_date TEXT NOT NULL,
  lft_status TEXT NOT NULL,
  data_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ekg_records (
  id TEXT PRIMARY KEY,
  seq_order INTEGER NOT NULL,
  patient_id TEXT NOT NULL,
  test_date TEXT NOT NULL,
  qtc_ms REAL NOT NULL,
  data_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS clinical_assessments (
  id TEXT PRIMARY KEY,
  seq_order INTEGER NOT NULL,
  patient_id TEXT NOT NULL,
  visit_date TEXT NOT NULL,
  current_phase TEXT NOT NULL,
  data_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS incident_reports (
  id TEXT PRIMARY KEY,
  seq_order INTEGER NOT NULL,
  incident_date TEXT NOT NULL,
  category TEXT NOT NULL,
  status TEXT NOT NULL,
  data_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS official_document_logs (
  id TEXT PRIMARY KEY,
  seq_order INTEGER NOT NULL,
  doc_type TEXT NOT NULL,
  patient_id TEXT NOT NULL,
  issued_at TEXT NOT NULL,
  data_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS monthly_reten_submissions (
  id TEXT PRIMARY KEY,
  seq_order INTEGER NOT NULL,
  year INTEGER NOT NULL,
  month INTEGER NOT NULL,
  period_key TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  data_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS admin_referrals (
  id TEXT PRIMARY KEY,
  seq_order INTEGER NOT NULL,
  category TEXT NOT NULL,
  status TEXT NOT NULL,
  created_at TEXT NOT NULL,
  data_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  seq_order INTEGER NOT NULL,
  timestamp TEXT NOT NULL,
  user_id TEXT NOT NULL,
  action TEXT NOT NULL,
  module TEXT NOT NULL,
  data_json TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_users_username ON users(username);
CREATE INDEX IF NOT EXISTS idx_auth_sessions_token_hash ON auth_sessions(token_hash);
CREATE INDEX IF NOT EXISTS idx_auth_sessions_user_id ON auth_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_patients_status ON patients(status);
CREATE INDEX IF NOT EXISTS idx_patients_methadone_id ON patients(methadone_id);
CREATE INDEX IF NOT EXISTS idx_dispensing_patient_date ON dispensing_records(patient_id, dispensed_date);
CREATE INDEX IF NOT EXISTS idx_dispensing_date ON dispensing_records(dispensed_date);
CREATE INDEX IF NOT EXISTS idx_ledger_date ON psychotropic_ledger(entry_date);
CREATE INDEX IF NOT EXISTS idx_urine_patient_date ON urine_tests(patient_id, test_date);
CREATE INDEX IF NOT EXISTS idx_lab_patient_date ON lab_screenings(patient_id, test_date);
CREATE INDEX IF NOT EXISTS idx_ekg_patient_date ON ekg_records(patient_id, test_date);
CREATE INDEX IF NOT EXISTS idx_audit_timestamp ON audit_logs(timestamp);
`;

let activeConnection: DatabaseSync | null = null;
let activeDbPath = '';

function ensureSchemaMigrations(conn: DatabaseSync): void {
  const userCols = conn.prepare('PRAGMA table_info(users);').all() as {
    name?: string;
  }[];
  if (!userCols.some((c) => c.name === 'password_hash')) {
    conn.exec(
      "ALTER TABLE users ADD COLUMN password_hash TEXT NOT NULL DEFAULT '';",
    );
    const existingRows = conn
      .prepare('SELECT id, data_json FROM users')
      .all() as { id: string; data_json: string }[];
    const updateHash = conn.prepare(
      'UPDATE users SET password_hash = ? WHERE id = ?',
    );
    for (const row of existingRows) {
      try {
        const parsed = JSON.parse(row.data_json) as { passwordHash?: string };
        if (parsed?.passwordHash) {
          updateHash.run(parsed.passwordHash, row.id);
        }
      } catch {
        // ignore malformed row
      }
    }
  }
}

function openConfiguredDatabase(filePath: string): DatabaseSync {
  const parentDir = path.dirname(filePath);
  fs.mkdirSync(parentDir, { recursive: true });
  const conn = new DatabaseSync(filePath, { timeout: 5000 });
  conn.exec(SCHEMA_SQL);
  ensureSchemaMigrations(conn);
  return conn;
}

function verifyConnectionIntegrity(conn: DatabaseSync): boolean {
  try {
    const rows = conn.prepare('PRAGMA integrity_check;').all() as {
      integrity_check?: string;
    }[];
    return rows.length === 1 && rows[0]?.integrity_check === 'ok';
  } catch {
    return false;
  }
}

function readJsonArrayRows<T>(conn: DatabaseSync, tableName: string): T[] {
  const rows = conn
    .prepare(`SELECT data_json FROM ${tableName} ORDER BY seq_order ASC`)
    .all() as { data_json: string }[];
  return rows.map((row) => JSON.parse(row.data_json) as T);
}

function writeFullSnapshotOnConnection(
  conn: DatabaseSync,
  db: MtmsDatabase,
): void {
  const nowIso = db.lastSyncedAt || new Date().toISOString();
  const rev = Number(db.serverRevision || 1);
  const ver = Number(db.version || 1);

  conn.exec('BEGIN IMMEDIATE;');
  try {
    conn
      .prepare(
        `INSERT INTO app_meta (
           id, version, server_revision, last_synced_at, facility_settings_json, sop_config_json
         ) VALUES (1, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           version = excluded.version,
           server_revision = excluded.server_revision,
           last_synced_at = excluded.last_synced_at,
           facility_settings_json = excluded.facility_settings_json,
           sop_config_json = excluded.sop_config_json`,
      )
      .run(
        ver,
        rev,
        nowIso,
        JSON.stringify(db.facilitySettings),
        JSON.stringify(db.sopConfig),
      );

    conn.exec(`
      DELETE FROM users;
      DELETE FROM staff_account_requests;
      DELETE FROM patients;
      DELETE FROM dispensing_records;
      DELETE FROM psychotropic_ledger;
      DELETE FROM psychotropic_indents;
      DELETE FROM daily_reconciliations;
      DELETE FROM urine_tests;
      DELETE FROM lab_screenings;
      DELETE FROM ekg_records;
      DELETE FROM clinical_assessments;
      DELETE FROM incident_reports;
      DELETE FROM official_document_logs;
      DELETE FROM monthly_reten_submissions;
      DELETE FROM admin_referrals;
      DELETE FROM audit_logs;
    `);

    const insertUser = conn.prepare(
      `INSERT INTO users (id, seq_order, username, full_name, role, reg_no, password_hash, active, updated_at, data_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    db.users.forEach((u, idx) => {
      insertUser.run(
        u.id,
        idx,
        u.username,
        u.fullName,
        u.role,
        u.mmcOrRegistrationNo || null,
        u.passwordHash || '',
        u.active ? 1 : 0,
        u.updatedAt || nowIso,
        JSON.stringify(u),
      );
    });

    const insertReq = conn.prepare(
      `INSERT INTO staff_account_requests (id, seq_order, request_code, request_type, status, submitted_at, data_json)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    );
    (db.staffAccountRequests || []).forEach((r, idx) => {
      insertReq.run(
        r.id,
        idx,
        r.requestCode,
        r.requestType,
        r.status,
        r.submittedAt,
        JSON.stringify(r),
      );
    });

    const insertPatient = conn.prepare(
      `INSERT INTO patients (id, seq_order, methadone_id, full_name, ic_number, phase, status, default_regimen, updated_at, data_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    db.patients.forEach((p, idx) => {
      insertPatient.run(
        p.id,
        idx,
        p.methadoneId,
        p.fullName,
        p.icNumber,
        p.phase,
        p.status,
        p.defaultRegimen || 'DOT',
        p.updatedAt || nowIso,
        JSON.stringify(p),
      );
    });

    const insertDispensing = conn.prepare(
      `INSERT INTO dispensing_records (id, seq_order, patient_id, dispensing_type, dispensed_date, dispensed_at, dose_mg, volume_ml, voided, data_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    db.dispensingRecords.forEach((d, idx) => {
      insertDispensing.run(
        d.id,
        idx,
        d.patientId,
        d.dispensingType,
        d.dispensedDate,
        d.dispensedAt,
        d.doseMg,
        d.volumeMl,
        d.voided ? 1 : 0,
        JSON.stringify(d),
      );
    });

    const insertLedger = conn.prepare(
      `INSERT INTO psychotropic_ledger (id, seq_order, entry_type, entry_date, volume_ml, balance_after_ml, reference_no, batch_no, data_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    db.psychotropicLedger.forEach((l, idx) => {
      insertLedger.run(
        l.id,
        idx,
        l.entryType,
        l.entryDate,
        l.volumeMl,
        l.balanceAfterMl,
        l.referenceNo,
        l.batchNo || null,
        JSON.stringify(l),
      );
    });

    const insertIndent = conn.prepare(
      `INSERT INTO psychotropic_indents (id, seq_order, indent_date, reference_no, status, data_json)
       VALUES (?, ?, ?, ?, ?, ?)`,
    );
    (db.psychotropicIndents || []).forEach((item, idx) => {
      insertIndent.run(
        item.id,
        idx,
        item.indentDate,
        item.indentNo,
        item.status,
        JSON.stringify(item),
      );
    });

    const insertRecon = conn.prepare(
      `INSERT INTO daily_reconciliations (id, seq_order, reconciliation_date, variance_ml, verified_at, data_json)
       VALUES (?, ?, ?, ?, ?, ?)`,
    );
    (db.dailyReconciliations || []).forEach((rec, idx) => {
      insertRecon.run(
        rec.id,
        idx,
        rec.date,
        rec.varianceMl,
        rec.verifiedAt,
        JSON.stringify(rec),
      );
    });

    const insertUrine = conn.prepare(
      `INSERT INTO urine_tests (id, seq_order, patient_id, test_date, summary, data_json)
       VALUES (?, ?, ?, ?, ?, ?)`,
    );
    (db.urineTests || []).forEach((u, idx) => {
      insertUrine.run(
        u.id,
        idx,
        u.patientId,
        u.testDate,
        u.summary,
        JSON.stringify(u),
      );
    });

    const insertLab = conn.prepare(
      `INSERT INTO lab_screenings (id, seq_order, patient_id, test_date, lft_status, data_json)
       VALUES (?, ?, ?, ?, ?, ?)`,
    );
    (db.labScreenings || []).forEach((l, idx) => {
      insertLab.run(
        l.id,
        idx,
        l.patientId,
        l.testDate,
        l.lftStatus,
        JSON.stringify(l),
      );
    });

    const insertEkg = conn.prepare(
      `INSERT INTO ekg_records (id, seq_order, patient_id, test_date, qtc_ms, data_json)
       VALUES (?, ?, ?, ?, ?, ?)`,
    );
    (db.ekgRecords || []).forEach((e, idx) => {
      insertEkg.run(
        e.id,
        idx,
        e.patientId,
        e.testDate,
        e.qtcMs,
        JSON.stringify(e),
      );
    });

    const insertAssess = conn.prepare(
      `INSERT INTO clinical_assessments (id, seq_order, patient_id, visit_date, current_phase, data_json)
       VALUES (?, ?, ?, ?, ?, ?)`,
    );
    (db.clinicalAssessments || []).forEach((c, idx) => {
      insertAssess.run(
        c.id,
        idx,
        c.patientId,
        c.visitDate,
        c.currentPhase,
        JSON.stringify(c),
      );
    });

    const insertIncident = conn.prepare(
      `INSERT INTO incident_reports (id, seq_order, incident_date, category, status, data_json)
       VALUES (?, ?, ?, ?, ?, ?)`,
    );
    (db.incidentReports || []).forEach((inc, idx) => {
      insertIncident.run(
        inc.id,
        idx,
        inc.incidentDate,
        inc.category,
        inc.status,
        JSON.stringify(inc),
      );
    });

    const insertDoc = conn.prepare(
      `INSERT INTO official_document_logs (id, seq_order, doc_type, patient_id, issued_at, data_json)
       VALUES (?, ?, ?, ?, ?, ?)`,
    );
    (db.officialDocumentLogs || []).forEach((doc, idx) => {
      insertDoc.run(
        doc.id,
        idx,
        doc.docType,
        doc.patientId,
        doc.issuedAt,
        JSON.stringify(doc),
      );
    });

    const insertReten = conn.prepare(
      `INSERT INTO monthly_reten_submissions (id, seq_order, year, month, period_key, updated_at, data_json)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    );
    (db.monthlyRetenSubmissions || []).forEach((ret, idx) => {
      insertReten.run(
        ret.id,
        idx,
        ret.year,
        ret.month,
        ret.periodKey,
        ret.updatedAt,
        JSON.stringify(ret),
      );
    });

    const insertReferral = conn.prepare(
      `INSERT INTO admin_referrals (id, seq_order, category, status, created_at, data_json)
       VALUES (?, ?, ?, ?, ?, ?)`,
    );
    (db.adminReferrals || []).forEach((ref, idx) => {
      insertReferral.run(
        ref.id,
        idx,
        ref.category,
        ref.status,
        ref.createdAt,
        JSON.stringify(ref),
      );
    });

    const insertAudit = conn.prepare(
      `INSERT INTO audit_logs (id, seq_order, timestamp, user_id, action, module, data_json)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    );
    (db.auditLogs || []).forEach((a, idx) => {
      insertAudit.run(
        a.id,
        idx,
        a.timestamp,
        a.userId,
        a.action,
        a.module,
        JSON.stringify(a),
      );
    });

    conn.exec('COMMIT;');
  } catch (err) {
    try {
      conn.exec('ROLLBACK;');
    } catch {
      // ignore rollback errors
    }
    throw err;
  }
}

export function readDbFromConnection(
  conn: DatabaseSync,
  seedFactory: () => MtmsDatabase,
): MtmsDatabase | null {
  const metaRow = conn
    .prepare(
      `SELECT version, server_revision, last_synced_at, facility_settings_json, sop_config_json
       FROM app_meta WHERE id = 1`,
    )
    .get() as
    | {
        version: number;
        server_revision: number;
        last_synced_at: string;
        facility_settings_json: string;
        sop_config_json: string;
      }
    | undefined;

  if (!metaRow) {
    return null;
  }

  const base = seedFactory();
  const parsedFacility = JSON.parse(
    metaRow.facility_settings_json,
  ) as Partial<FacilitySettings>;
  const parsedSop = JSON.parse(metaRow.sop_config_json) as Partial<SopConfig>;

  const users = readJsonArrayRows<StaffUser>(conn, 'users');
  const psychotropicLedger = readJsonArrayRows<PsychotropicLedgerEntry>(
    conn,
    'psychotropic_ledger',
  );

  return {
    ...base,
    version: Number(metaRow.version || 1),
    serverRevision: Number(metaRow.server_revision || 1),
    lastSyncedAt: metaRow.last_synced_at || new Date().toISOString(),
    facilitySettings: {
      ...base.facilitySettings,
      ...parsedFacility,
    },
    sopConfig: {
      ...base.sopConfig,
      ...parsedSop,
      lftUpperBounds: {
        ...base.sopConfig.lftUpperBounds,
        ...(parsedSop.lftUpperBounds || {}),
      },
    },
    users: users.length > 0 ? users : base.users,
    staffAccountRequests: readJsonArrayRows<StaffAccountRequest>(
      conn,
      'staff_account_requests',
    ),
    patients: readJsonArrayRows<Patient>(conn, 'patients'),
    dispensingRecords: readJsonArrayRows<DispensingRecord>(
      conn,
      'dispensing_records',
    ),
    psychotropicLedger:
      psychotropicLedger.length > 0
        ? psychotropicLedger
        : base.psychotropicLedger,
    psychotropicIndents: readJsonArrayRows<PsychotropicIndentRecord>(
      conn,
      'psychotropic_indents',
    ),
    dailyReconciliations: readJsonArrayRows<DailyReconciliation>(
      conn,
      'daily_reconciliations',
    ),
    urineTests: readJsonArrayRows<UrineTestRecord>(conn, 'urine_tests'),
    labScreenings: readJsonArrayRows<LabScreeningRecord>(conn, 'lab_screenings'),
    ekgRecords: readJsonArrayRows<EkgRecord>(conn, 'ekg_records'),
    clinicalAssessments: readJsonArrayRows<ClinicalAssessment>(
      conn,
      'clinical_assessments',
    ),
    incidentReports: readJsonArrayRows<IncidentReport>(
      conn,
      'incident_reports',
    ),
    officialDocumentLogs: readJsonArrayRows<OfficialDocumentLog>(
      conn,
      'official_document_logs',
    ),
    monthlyRetenSubmissions: readJsonArrayRows<MonthlyRetenSubmission>(
      conn,
      'monthly_reten_submissions',
    ),
    adminReferrals: readJsonArrayRows<AdminReferralTicket>(
      conn,
      'admin_referrals',
    ),
    auditLogs: readJsonArrayRows<AuditLogEntry>(conn, 'audit_logs'),
  };
}

function normalizeCandidateDb(
  parsed: Partial<MtmsDatabase>,
  seedFactory: () => MtmsDatabase,
): MtmsDatabase {
  const base = seedFactory();
  return {
    ...base,
    ...parsed,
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
    staffAccountRequests: Array.isArray(parsed.staffAccountRequests)
      ? parsed.staffAccountRequests
      : [],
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
    monthlyRetenSubmissions: Array.isArray(parsed.monthlyRetenSubmissions)
      ? parsed.monthlyRetenSubmissions
      : [],
    adminReferrals: Array.isArray(parsed.adminReferrals)
      ? parsed.adminReferrals
      : [],
    auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
    serverRevision: Number(parsed.serverRevision || 1),
    lastSyncedAt: parsed.lastSyncedAt || new Date().toISOString(),
  };
}

function tryLoadSeedFromLegacyOrBackups(
  seedFactory: () => MtmsDatabase,
  legacyJsonPath?: string,
): MtmsDatabase {
  // 1. Check newest valid SQLite snapshot in backup dir (useful for automatic crash recovery)
  const backupDir = getSqliteBackupDir();
  if (fs.existsSync(backupDir) && fs.statSync(backupDir).isDirectory()) {
    let entries: { full: string; mtimeMs: number }[] = [];
    try {
      entries = fs
        .readdirSync(backupDir)
        .filter((f) => f.endsWith('.db') || f.endsWith('.sqlite'))
        .map((f) => {
          const full = path.resolve(backupDir, f);
          return { full, mtimeMs: fs.statSync(full).mtimeMs };
        })
        .sort((a, b) => b.mtimeMs - a.mtimeMs);
    } catch {
      entries = [];
    }

    for (const item of entries) {
      let snapConn: DatabaseSync | null = null;
      try {
        snapConn = new DatabaseSync(item.full, { readOnly: true });
        if (verifyConnectionIntegrity(snapConn)) {
          const recovered = readDbFromConnection(snapConn, seedFactory);
          if (recovered) {
            return recovered;
          }
        }
      } catch {
        // try next backup
      } finally {
        try {
          snapConn?.close();
        } catch {
          // ignore
        }
      }
    }
  }

  // 2. Check legacy JSON store if present
  if (legacyJsonPath && fs.existsSync(legacyJsonPath)) {
    try {
      const raw = fs.readFileSync(legacyJsonPath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<MtmsDatabase>;
      return normalizeCandidateDb(parsed, seedFactory);
    } catch {
      // ignore corrupted legacy json
    }
  }

  // 3. Fallback to clean initial seed
  return seedFactory();
}

export function getSqliteConnection(
  seedFactory: () => MtmsDatabase,
  legacyJsonPath?: string,
): DatabaseSync {
  const targetPath = getSqliteDbPath();
  if (activeConnection && activeDbPath === targetPath) {
    return activeConnection;
  }

  if (activeConnection) {
    try {
      activeConnection.close();
    } catch {
      // ignore
    }
    activeConnection = null;
  }

  let conn: DatabaseSync | null = null;
  let needsCrashRecovery = false;

  try {
    conn = openConfiguredDatabase(targetPath);
    if (!verifyConnectionIntegrity(conn)) {
      needsCrashRecovery = true;
    }
  } catch {
    needsCrashRecovery = true;
  }

  if (needsCrashRecovery) {
    try {
      conn?.close();
    } catch {
      // ignore
    }
    conn = null;
    if (fs.existsSync(targetPath) && fs.statSync(targetPath).isFile()) {
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      const quarantinePath = `${targetPath}.corrupt.${stamp}`;
      fs.renameSync(targetPath, quarantinePath);
    }
    for (const suffix of ['-wal', '-shm']) {
      if (fs.existsSync(`${targetPath}${suffix}`)) {
        fs.rmSync(`${targetPath}${suffix}`, { force: true });
      }
    }
    conn = openConfiguredDatabase(targetPath);
  }

  const existing = readDbFromConnection(conn!, seedFactory);
  if (!existing) {
    const initialDb = tryLoadSeedFromLegacyOrBackups(
      seedFactory,
      legacyJsonPath,
    );
    writeFullSnapshotOnConnection(conn!, initialDb);
  }

  activeConnection = conn!;
  activeDbPath = targetPath;
  return activeConnection;
}

export function readDbFromSqlite(
  seedFactory: () => MtmsDatabase,
  legacyJsonPath?: string,
): MtmsDatabase {
  const conn = getSqliteConnection(seedFactory, legacyJsonPath);
  const loaded = readDbFromConnection(conn, seedFactory);
  if (loaded) return loaded;
  const fresh = seedFactory();
  writeFullSnapshotOnConnection(conn, fresh);
  return fresh;
}

export function writeDbToSqlite(
  db: MtmsDatabase,
  seedFactory: () => MtmsDatabase,
  legacyJsonPath?: string,
): MtmsDatabase {
  const conn = getSqliteConnection(seedFactory, legacyJsonPath);
  const nextDb: MtmsDatabase = {
    ...db,
    serverRevision: Number(db.serverRevision || 1),
    lastSyncedAt: new Date().toISOString(),
  };
  writeFullSnapshotOnConnection(conn, nextDb);
  return nextDb;
}

export async function createSqliteBackupFile(
  targetPath: string,
  seedFactory: () => MtmsDatabase,
  legacyJsonPath?: string,
): Promise<void> {
  const conn = getSqliteConnection(seedFactory, legacyJsonPath);
  const backupDir = getSqliteBackupDir();
  const resolved = path.resolve(targetPath);
  if (
    !resolved.startsWith(backupDir + path.sep) &&
    !resolved.startsWith(WORKSPACE_ROOT + path.sep)
  ) {
    throw new Error('Laluan sandaran SQLite3 tidak dibenarkan.');
  }
  await fsPromises.mkdir(path.dirname(resolved), { recursive: true });
  await sqliteOnlineBackup(conn, resolved);
}

export async function exportSqliteBinaryBuffer(
  seedFactory: () => MtmsDatabase,
  legacyJsonPath?: string,
): Promise<Buffer> {
  const backupDir = getSqliteBackupDir();
  await fsPromises.mkdir(backupDir, { recursive: true });
  const tempSnap = path.resolve(
    backupDir,
    `.export-${crypto.randomBytes(6).toString('hex')}.db`,
  );
  try {
    await createSqliteBackupFile(tempSnap, seedFactory, legacyJsonPath);
    return await fsPromises.readFile(tempSnap);
  } finally {
    await fsPromises.rm(tempSnap, { force: true }).catch(() => undefined);
  }
}

export function readMtmsDbFromSqliteSnapshotFile(
  snapshotPath: string,
  seedFactory: () => MtmsDatabase,
): MtmsDatabase {
  const cleanResolved = path.resolve(snapshotPath);
  let snapConn: DatabaseSync | null = null;
  try {
    snapConn = new DatabaseSync(cleanResolved, { readOnly: true });
    if (!verifyConnectionIntegrity(snapConn)) {
      throw new Error(
        'Fail pangkalan data SQLite3 gagal semakan integriti (korup).',
      );
    }
    const parsed = readDbFromConnection(snapConn, seedFactory);
    if (!parsed) {
      throw new Error(
        'Fail SQLite3 ini tidak mengandungi jadual atau metadata MTMS yang sah.',
      );
    }
    return parsed;
  } finally {
    try {
      snapConn?.close();
    } catch {
      // ignore
    }
  }
}

export async function validateAndParseSqliteBuffer(
  buf: Buffer,
  seedFactory: () => MtmsDatabase,
): Promise<MtmsDatabase> {
  if (!buf || buf.length < 100) {
    throw new Error('Fail SQLite3 terlalu kecil atau tidak sah.');
  }
  if (!buf.subarray(0, 16).equals(SQLITE_MAGIC_HEADER)) {
    throw new Error(
      'Tandatangan fail tidak sah. Sila muat naik fail pangkalan data SQLite3 (.db / .sqlite) yang sah.',
    );
  }

  const backupDir = getSqliteBackupDir();
  await fsPromises.mkdir(backupDir, { recursive: true });
  const tempPath = path.resolve(
    backupDir,
    `.restore-verify-${crypto.randomBytes(6).toString('hex')}.db`,
  );
  try {
    await fsPromises.writeFile(tempPath, buf);
    return readMtmsDbFromSqliteSnapshotFile(tempPath, seedFactory);
  } finally {
    await fsPromises.rm(tempPath, { force: true }).catch(() => undefined);
  }
}

function hashSessionTokenForStorage(token: string): string {
  return crypto.createHash('sha256').update(token, 'utf8').digest('hex');
}

export function findUserByUsernameSqlite(
  username: string,
  seedFactory: () => MtmsDatabase,
  legacyJsonPath?: string,
): StaffUser | null {
  const conn = getSqliteConnection(seedFactory, legacyJsonPath);
  const clean = username.trim().toLowerCase();
  if (!clean) return null;
  const row = conn
    .prepare(
      `SELECT data_json, password_hash FROM users WHERE lower(username) = ? LIMIT 1`,
    )
    .get(clean) as { data_json?: string; password_hash?: string } | undefined;
  if (!row?.data_json) return null;
  try {
    const parsed = JSON.parse(row.data_json) as StaffUser;
    return {
      ...parsed,
      passwordHash: row.password_hash || parsed.passwordHash || '',
    };
  } catch {
    return null;
  }
}

export function findUserByIdSqlite(
  userId: string,
  seedFactory: () => MtmsDatabase,
  legacyJsonPath?: string,
): StaffUser | null {
  const conn = getSqliteConnection(seedFactory, legacyJsonPath);
  if (!userId) return null;
  const row = conn
    .prepare(
      `SELECT data_json, password_hash FROM users WHERE id = ? LIMIT 1`,
    )
    .get(userId) as { data_json?: string; password_hash?: string } | undefined;
  if (!row?.data_json) return null;
  try {
    const parsed = JSON.parse(row.data_json) as StaffUser;
    return {
      ...parsed,
      passwordHash: row.password_hash || parsed.passwordHash || '',
    };
  } catch {
    return null;
  }
}

export function recordAuthSessionSqlite(
  token: string,
  session: AuthSession,
  ttlMs: number,
  seedFactory: () => MtmsDatabase,
  legacyJsonPath?: string,
): void {
  const conn = getSqliteConnection(seedFactory, legacyJsonPath);
  const now = Date.now();
  const nowIso = new Date(now).toISOString();
  const expiresAtIso = new Date(now + ttlMs).toISOString();
  const tokenHash = hashSessionTokenForStorage(token);
  const sessionId = `ses_${now.toString(36)}_${crypto.randomBytes(4).toString('hex')}`;

  conn
    .prepare(
      `INSERT INTO auth_sessions (
         id, token_hash, user_id, username, full_name, role, created_at, expires_at, last_seen_at, revoked_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)`,
    )
    .run(
      sessionId,
      tokenHash,
      session.userId,
      session.username,
      session.fullName,
      session.role,
      nowIso,
      expiresAtIso,
      nowIso,
    );

  // Prune stale expired/revoked sessions older than 7 days
  const cutoffIso = new Date(now - 7 * 24 * 60 * 60 * 1000).toISOString();
  conn
    .prepare(
      `DELETE FROM auth_sessions WHERE expires_at < ? OR (revoked_at IS NOT NULL AND revoked_at < ?)`,
    )
    .run(cutoffIso, cutoffIso);
}

export function verifyAuthSessionSqlite(
  token: string,
  seedFactory: () => MtmsDatabase,
  legacyJsonPath?: string,
): { valid: boolean; expiresAt?: string; user?: StaffUser } {
  if (!token) return { valid: false };
  const conn = getSqliteConnection(seedFactory, legacyJsonPath);
  const tokenHash = hashSessionTokenForStorage(token);
  const nowIso = new Date().toISOString();

  const sessionRow = conn
    .prepare(
      `SELECT id, user_id, expires_at, revoked_at
       FROM auth_sessions
       WHERE token_hash = ?
       LIMIT 1`,
    )
    .get(tokenHash) as
    | {
        id: string;
        user_id: string;
        expires_at: string;
        revoked_at: string | null;
      }
    | undefined;

  if (!sessionRow || sessionRow.revoked_at) {
    return { valid: false };
  }
  if (sessionRow.expires_at <= nowIso) {
    return { valid: false };
  }

  const user = findUserByIdSqlite(
    sessionRow.user_id,
    seedFactory,
    legacyJsonPath,
  );
  if (!user || !user.active) {
    return { valid: false };
  }

  conn
    .prepare(`UPDATE auth_sessions SET last_seen_at = ? WHERE id = ?`)
    .run(nowIso, sessionRow.id);

  return {
    valid: true,
    expiresAt: sessionRow.expires_at,
    user,
  };
}

export function revokeAuthSessionSqlite(
  token: string,
  seedFactory: () => MtmsDatabase,
  legacyJsonPath?: string,
): void {
  if (!token) return;
  const conn = getSqliteConnection(seedFactory, legacyJsonPath);
  const tokenHash = hashSessionTokenForStorage(token);
  const nowIso = new Date().toISOString();
  conn
    .prepare(
      `UPDATE auth_sessions SET revoked_at = ? WHERE token_hash = ? AND revoked_at IS NULL`,
    )
    .run(nowIso, tokenHash);
}

export function revokeUserAuthSessionsSqlite(
  userId: string,
  seedFactory: () => MtmsDatabase,
  legacyJsonPath?: string,
): void {
  if (!userId) return;
  const conn = getSqliteConnection(seedFactory, legacyJsonPath);
  const nowIso = new Date().toISOString();
  conn
    .prepare(
      `UPDATE auth_sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL`,
    )
    .run(nowIso, userId);
}

export function revokeOtherUsersAuthSessionsSqlite(
  keepUserId: string,
  seedFactory: () => MtmsDatabase,
  legacyJsonPath?: string,
): void {
  const conn = getSqliteConnection(seedFactory, legacyJsonPath);
  const nowIso = new Date().toISOString();
  conn
    .prepare(
      `UPDATE auth_sessions SET revoked_at = ? WHERE user_id != ? AND revoked_at IS NULL`,
    )
    .run(nowIso, keepUserId);
}

export interface SqliteStorageInfo {
  engine: 'SQLite3';
  relativePath: string;
  backupRelativeDir: string;
  journalMode: string;
  integrityOk: boolean;
  fileSizeBytes: number;
  serverRevision: number;
  counts: {
    users: number;
    activeSessions: number;
    patients: number;
    dispensingRecords: number;
    psychotropicLedger: number;
    auditLogs: number;
  };
}

export function getSqliteStorageInfo(
  seedFactory: () => MtmsDatabase,
  legacyJsonPath?: string,
): SqliteStorageInfo {
  const conn = getSqliteConnection(seedFactory, legacyJsonPath);
  const dbPath = getSqliteDbPath();
  const backupDir = getSqliteBackupDir();

  const journalRow = conn.prepare('PRAGMA journal_mode;').get() as
    | { journal_mode?: string }
    | undefined;
  const integrityOk = verifyConnectionIntegrity(conn);
  const stat = fs.existsSync(dbPath) ? fs.statSync(dbPath) : null;

  const metaRow = conn
    .prepare('SELECT server_revision FROM app_meta WHERE id = 1')
    .get() as { server_revision?: number } | undefined;

  const countTable = (table: string): number => {
    const row = conn
      .prepare(`SELECT COUNT(*) AS cnt FROM ${table}`)
      .get() as { cnt?: number } | undefined;
    return Number(row?.cnt || 0);
  };

  const nowIso = new Date().toISOString();
  const activeSessionRow = conn
    .prepare(
      `SELECT COUNT(*) AS cnt FROM auth_sessions WHERE revoked_at IS NULL AND expires_at > ?`,
    )
    .get(nowIso) as { cnt?: number } | undefined;

  return {
    engine: 'SQLite3',
    relativePath: path.relative(WORKSPACE_ROOT, dbPath) || DEFAULT_SQLITE_FILENAME,
    backupRelativeDir:
      path.relative(WORKSPACE_ROOT, backupDir) || DEFAULT_BACKUP_SUBDIR,
    journalMode: String(journalRow?.journal_mode || 'wal').toUpperCase(),
    integrityOk,
    fileSizeBytes: stat?.size || 0,
    serverRevision: Number(metaRow?.server_revision || 1),
    counts: {
      users: countTable('users'),
      activeSessions: Number(activeSessionRow?.cnt || 0),
      patients: countTable('patients'),
      dispensingRecords: countTable('dispensing_records'),
      psychotropicLedger: countTable('psychotropic_ledger'),
      auditLogs: countTable('audit_logs'),
    },
  };
}
