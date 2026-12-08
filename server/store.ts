import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import JSZip from 'jszip';
import {
  DEFAULT_FACILITY_SETTINGS,
  DEFAULT_SOP_CONFIG,
} from '../src/constants/sopDefaults.ts';
import type {
  AccountRequestType,
  AuthSession,
  ClinicalUserRole,
  StaffAccountRequest,
  StaffUser,
} from '../src/types/auth.ts';
import { CLINICAL_USER_ROLES } from '../src/types/auth.ts';
import type { MtmsDatabase } from '../src/types/index.ts';
import type { PsychotropicLedgerEntry } from '../src/types/ledger.ts';
import { recalculateLedgerBalances } from '../src/services/ledgerService.ts';
import {
  evaluatePasswordPolicy,
  getRegistrationFieldSpec,
  validateUsernameFormat,
} from '../src/utils/passwordPolicy.ts';
import {
  getEffectiveAdminPasscode,
  hashPasswordScrypt,
  isAdminSetupRequired,
  SESSION_TTL_MS,
  timingSafeEqualStrings,
  verifyPasswordServer,
} from './auth.ts';
import {
  createSqliteBackupFile,
  exportSqliteBinaryBuffer,
  findUserByIdSqlite,
  findUserByUsernameSqlite,
  getSqliteBackupDir,
  getSqliteConnection,
  getSqliteStorageInfo,
  readDbFromSqlite,
  readMtmsDbFromSqliteSnapshotFile,
  recordAuthSessionSqlite,
  revokeAuthSessionSqlite,
  revokeOtherUsersAuthSessionsSqlite,
  revokeUserAuthSessionsSqlite,
  validateAndParseSqliteBuffer,
  verifyAuthSessionSqlite,
  writeDbToSqlite,
  type SqliteStorageInfo,
} from './sqliteDb.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const LEGACY_JSON_DB_PATH = path.resolve(DATA_DIR, 'mtms-clinic-db.json');
const getBackupsDir = () => getSqliteBackupDir();

let mutexQueue: Promise<unknown> = Promise.resolve();

export function withServerLock<T>(task: () => Promise<T>): Promise<T> {
  const next = mutexQueue.then(task, task);
  mutexQueue = next.then(
    () => undefined,
    () => undefined,
  );
  return next;
}

function getTodayIsoServer(): string {
  return new Date().toISOString().slice(0, 10);
}

function getNowTimeServer(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function createServerId(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
}

function isPrimaryAdminUser(
  u: Pick<StaffUser, 'id' | 'username' | 'credentialsLocked'>,
): boolean {
  return (
    u.id === 'usr_admin_primary' ||
    u.username.toLowerCase() === 'admin' ||
    Boolean(u.credentialsLocked)
  );
}

export function createInitialServerDb(): MtmsDatabase {
  const nowIso = new Date().toISOString();
  const adminUser: StaffUser = {
    id: 'usr_admin_primary',
    username: 'admin',
    fullName: 'Pentadbir Sistem MTMS',
    role: 'Admin',
    mmcOrRegistrationNo: 'KKM-ADMIN-001',
    passwordHash: hashPasswordScrypt(getEffectiveAdminPasscode()),
    credentialsLocked: true,
    active: true,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const openingLedger: PsychotropicLedgerEntry = {
    id: 'ldg_opening_seed',
    entryType: 'MASUK',
    entryDate: getTodayIsoServer(),
    entryTime: getNowTimeServer(),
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

  return {
    version: 1,
    serverRevision: 1,
    lastSyncedAt: nowIso,
    facilitySettings: {
      ...DEFAULT_FACILITY_SETTINGS,
      updatedAt: nowIso,
    },
    sopConfig: {
      ...DEFAULT_SOP_CONFIG,
      lftUpperBounds: { ...DEFAULT_SOP_CONFIG.lftUpperBounds },
      updatedAt: nowIso,
    },
    users: [adminUser],
    staffAccountRequests: [],
    patients: [],
    dispensingRecords: [],
    psychotropicLedger: [openingLedger],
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
        id: createServerId('aud'),
        timestamp: nowIso,
        userId: 'system',
        userName: 'Pelayan MTMS',
        role: 'Sistem',
        action: 'INISIALISASI_PELAYAN_BERPUSAT',
        module: 'Sistem',
        details:
          'Pangkalan data berpusat MTMS dimulakan dengan penyegerakan pelbagai kaunter & baki pembukaan lejar 2,000 ml.',
      },
    ],
  };
}

async function ensureDirectories(): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.mkdir(getBackupsDir(), { recursive: true });
}

async function writeAtomicJson(targetPath: string, data: unknown): Promise<void> {
  await ensureDirectories();
  const tmpPath = `${targetPath}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  await fs.writeFile(tmpPath, JSON.stringify(data, null, 2), 'utf8');
  await fs.rename(tmpPath, targetPath);
}

async function ensureDailyBackupSnapshot(db: MtmsDatabase): Promise<void> {
  const today = getTodayIsoServer();
  const backupsDir = getBackupsDir();
  const dailySqliteName = `mtms-auto-${today}.db`;
  const dailySqlitePath = path.resolve(backupsDir, dailySqliteName);
  const dailyJsonName = `mtms-auto-${today}.json`;
  const dailyJsonPath = path.resolve(backupsDir, dailyJsonName);

  try {
    await fs.access(dailySqlitePath);
    const stat = await fs.stat(dailySqlitePath);
    if (Date.now() - stat.mtimeMs < 10 * 60 * 1000) {
      return;
    }
  } catch {
    // does not exist yet
  }

  await createSqliteBackupFile(
    dailySqlitePath,
    createInitialServerDb,
    LEGACY_JSON_DB_PATH,
  );
  await writeAtomicJson(dailyJsonPath, sanitizeDbForClient(db));
}

export async function initializeServerSqlite(): Promise<SqliteStorageInfo> {
  await ensureDirectories();
  await withServerLock(async () => {
    getSqliteConnection(createInitialServerDb, LEGACY_JSON_DB_PATH);
    const db = readDbFromSqlite(createInitialServerDb, LEGACY_JSON_DB_PATH);
    const effectivePass = getEffectiveAdminPasscode();
    const existingAdmin = db.users.find((u) => isPrimaryAdminUser(u));

    const passwordMatchesDefault = existingAdmin
      ? verifyPasswordServer(effectivePass, existingAdmin.passwordHash).valid
      : false;
    const adminShapeValid = Boolean(
      existingAdmin &&
        existingAdmin.username === 'admin' &&
        existingAdmin.role === 'Admin' &&
        existingAdmin.active &&
        existingAdmin.credentialsLocked &&
        passwordMatchesDefault,
    );

    if (!adminShapeValid) {
      const nowIso = new Date().toISOString();
      const lockedHash = hashPasswordScrypt(effectivePass);
      const normalizedAdmin: StaffUser = existingAdmin
        ? {
            ...existingAdmin,
            id: existingAdmin.id || 'usr_admin_primary',
            username: 'admin',
            role: 'Admin',
            active: true,
            credentialsLocked: true,
            passwordHash: lockedHash,
            pendingPassword: undefined,
            updatedAt: nowIso,
          }
        : {
            id: 'usr_admin_primary',
            username: 'admin',
            fullName: 'Pentadbir Sistem MTMS',
            role: 'Admin',
            mmcOrRegistrationNo: 'KKM-ADMIN-001',
            passwordHash: lockedHash,
            credentialsLocked: true,
            active: true,
            createdAt: nowIso,
            updatedAt: nowIso,
          };

      const nextUsers = existingAdmin
        ? db.users.map((u) =>
            u.id === existingAdmin.id ? normalizedAdmin : u,
          )
        : [normalizedAdmin, ...db.users];

      writeDbToSqlite(
        {
          ...db,
          serverRevision: (db.serverRevision || 1) + 1,
          users: nextUsers,
          auditLogs: [
            {
              id: createServerId('aud'),
              timestamp: nowIso,
              userId: 'system',
              userName: 'Pelayan MTMS',
              role: 'Sistem',
              action: 'TETAP_SEMULA_ADMIN_KEKAL',
              module: 'Auth' as const,
              details:
                'Kata laluan dan akses penuh Pentadbir Utama (admin) ditetapkan semula mengikut polisi keselamatan kekal pelayan.',
            },
            ...(db.auditLogs || []),
          ].slice(0, 2000),
        },
        createInitialServerDb,
        LEGACY_JSON_DB_PATH,
      );

      if (!passwordMatchesDefault && normalizedAdmin.id) {
        revokeUserAuthSessionsSqlite(
          normalizedAdmin.id,
          createInitialServerDb,
          LEGACY_JSON_DB_PATH,
        );
      }
    }
  });
  return getSqliteStorageInfo(createInitialServerDb, LEGACY_JSON_DB_PATH);
}

export async function getServerSqliteInfo(): Promise<SqliteStorageInfo> {
  await ensureDirectories();
  return getSqliteStorageInfo(createInitialServerDb, LEGACY_JSON_DB_PATH);
}

export async function readServerDb(): Promise<MtmsDatabase> {
  await ensureDirectories();
  const db = readDbFromSqlite(createInitialServerDb, LEGACY_JSON_DB_PATH);
  return {
    ...db,
    staffAccountRequests: (db.staffAccountRequests || []).filter(
      (r) => r.status === 'Menunggu Kelulusan',
    ),
    adminReferrals: (db.adminReferrals || []).filter(
      (t) => t.status === 'Menunggu Admin',
    ),
  };
}

export async function writeServerDb(db: MtmsDatabase): Promise<MtmsDatabase> {
  await ensureDirectories();
  const nextDb = writeDbToSqlite(
    db,
    createInitialServerDb,
    LEGACY_JSON_DB_PATH,
  );
  await ensureDailyBackupSnapshot(nextDb);
  return nextDb;
}

export function sanitizeDbForClient(db: MtmsDatabase): MtmsDatabase {
  return {
    ...db,
    users: db.users.map((u) => ({
      ...u,
      passwordHash: '',
      pendingPassword: undefined,
    })),
    staffAccountRequests: (db.staffAccountRequests || []).map((req) => ({
      ...req,
      pendingPasswordHash: undefined,
      hasProposedPassword: Boolean(
        req.pendingPasswordHash || req.hasProposedPassword,
      ),
    })),
  };
}

export async function setupInitialAdminOnServer(payload: {
  fullName: string;
  password: string;
  mmcOrRegistrationNo?: string;
}): Promise<{ db: MtmsDatabase; session: AuthSession }> {
  return withServerLock(async () => {
    const db = await readServerDb();
    if (!isAdminSetupRequired(db.users)) {
      throw new Error(
        'Kata laluan akaun pentadbir utama (admin) dikunci secara kekal oleh pelayan dan tidak boleh diubah.',
      );
    }
    const cleanPass = payload.password.trim();
    if (cleanPass.length < 6) {
      throw new Error('Kata laluan pentadbir mestilah sekurang-kurangnya 6 aksara.');
    }

    const nowIso = new Date().toISOString();
    const hashed = hashPasswordScrypt(cleanPass);
    const existingAdmin = db.users.find(
      (u) => u.username.toLowerCase() === 'admin' || u.role === 'Admin',
    );

    const updatedAdmin: StaffUser = existingAdmin
      ? {
          ...existingAdmin,
          fullName: payload.fullName.trim() || existingAdmin.fullName,
          mmcOrRegistrationNo:
            payload.mmcOrRegistrationNo?.trim() ||
            existingAdmin.mmcOrRegistrationNo,
          passwordHash: hashed,
          active: true,
          lastLoginAt: nowIso,
          updatedAt: nowIso,
        }
      : {
          id: 'usr_admin_primary',
          username: 'admin',
          fullName: payload.fullName.trim() || 'Pentadbir Sistem MTMS',
          role: 'Admin',
          mmcOrRegistrationNo:
            payload.mmcOrRegistrationNo?.trim() || 'KKM-ADMIN-001',
          passwordHash: hashed,
          active: true,
          createdAt: nowIso,
          updatedAt: nowIso,
          lastLoginAt: nowIso,
        };

    const nextUsers = existingAdmin
      ? db.users.map((u) => (u.id === existingAdmin.id ? updatedAdmin : u))
      : [updatedAdmin, ...db.users];

    const session: AuthSession = {
      userId: updatedAdmin.id,
      username: updatedAdmin.username,
      fullName: updatedAdmin.fullName,
      role: updatedAdmin.role,
      loggedInAt: nowIso,
    };

    const nextDb = await writeServerDb({
      ...db,
      serverRevision: (db.serverRevision || 1) + 1,
      users: nextUsers,
      auditLogs: [
        {
          id: createServerId('aud'),
          timestamp: nowIso,
          userId: updatedAdmin.id,
          userName: updatedAdmin.fullName,
          role: updatedAdmin.role,
          action: 'PERSEDIAAN_PENTADBIR_AWAL',
          module: 'Auth' as const,
          details: `Kata laluan akaun pentadbir utama (${updatedAdmin.username}) ditetapkan pada pelayan.`,
        },
        ...db.auditLogs,
      ].slice(0, 2000),
    });

    return { db: nextDb, session };
  });
}

export async function authenticateOnServer(
  username: string,
  password: string,
): Promise<{ db: MtmsDatabase; session: AuthSession }> {
  return withServerLock(async () => {
    const db = await readServerDb();
    const cleanUser = username.trim().toLowerCase();
    const user =
      findUserByUsernameSqlite(
        cleanUser,
        createInitialServerDb,
        LEGACY_JSON_DB_PATH,
      ) || db.users.find((u) => u.username.toLowerCase() === cleanUser);

    if (!user) {
      throw new Error('Nama pengguna atau kata laluan tidak sah.');
    }
    if (!user.active) {
      throw new Error(
        'Akaun ini telah dinyahaktifkan. Sila hubungi Admin klinik.',
      );
    }

    const effectiveAdminPass = getEffectiveAdminPasscode();
    let authenticated = false;
    let upgradedHash = user.passwordHash;
    const isLockedPrimary =
      cleanUser === 'admin' || isPrimaryAdminUser(user);

    if (isLockedPrimary) {
      authenticated =
        timingSafeEqualStrings(password, effectiveAdminPass) &&
        verifyPasswordServer(password, user.passwordHash).valid;
    } else {
      const check = verifyPasswordServer(password, user.passwordHash);
      authenticated = check.valid;
      if (check.valid && check.needsUpgrade) {
        upgradedHash = hashPasswordScrypt(password);
      }
    }

    if (!authenticated) {
      throw new Error('Nama pengguna atau kata laluan tidak sah.');
    }

    const nowIso = new Date().toISOString();
    const updatedUsers = db.users.map((u) =>
      u.id === user.id
        ? { ...u, passwordHash: upgradedHash, lastLoginAt: nowIso }
        : u,
    );

    const session: AuthSession = {
      userId: user.id,
      username: user.username,
      fullName: user.fullName,
      role: user.role,
      loggedInAt: nowIso,
    };

    const nextDb = await writeServerDb({
      ...db,
      serverRevision: (db.serverRevision || 1) + 1,
      users: updatedUsers,
      auditLogs: [
        {
          id: createServerId('aud'),
          timestamp: nowIso,
          userId: user.id,
          userName: user.fullName,
          role: user.role,
          action: 'LOG_MASUK_PELAYAN',
          module: 'Auth' as const,
          details: `${user.fullName} (${user.role}) log masuk melalui sesi pelayan berpusat.`,
        },
        ...db.auditLogs,
      ].slice(0, 2000),
    });

    return { db: nextDb, session };
  });
}

export async function createPersistedAuthSession(
  token: string,
  session: AuthSession,
): Promise<void> {
  await ensureDirectories();
  recordAuthSessionSqlite(
    token,
    session,
    SESSION_TTL_MS,
    createInitialServerDb,
    LEGACY_JSON_DB_PATH,
  );
}

export async function validatePersistedAuthSession(token: string): Promise<{
  valid: boolean;
  expiresAt?: string;
  user?: Omit<StaffUser, 'passwordHash' | 'pendingPassword'>;
}> {
  await ensureDirectories();
  const result = verifyAuthSessionSqlite(
    token,
    createInitialServerDb,
    LEGACY_JSON_DB_PATH,
  );
  if (!result.valid || !result.user) {
    return { valid: false };
  }
  const { passwordHash: _ph, pendingPassword: _pp, ...safeUser } = result.user;
  return {
    valid: true,
    expiresAt: result.expiresAt,
    user: safeUser,
  };
}

export async function revokePersistedAuthSession(token: string): Promise<void> {
  await ensureDirectories();
  revokeAuthSessionSqlite(token, createInitialServerDb, LEGACY_JSON_DB_PATH);
}

export async function getAuthenticatedUserProfile(
  userId: string,
): Promise<Omit<StaffUser, 'passwordHash' | 'pendingPassword'> | null> {
  await ensureDirectories();
  const user = findUserByIdSqlite(
    userId,
    createInitialServerDb,
    LEGACY_JSON_DB_PATH,
  );
  if (!user) return null;
  const { passwordHash: _ph, pendingPassword: _pp, ...safeUser } = user;
  return safeUser;
}

export async function verifyStaffCredentialsOnServer(
  userIdOrUsername: string,
  password: string,
): Promise<{
  id: string;
  username: string;
  fullName: string;
  role: StaffUser['role'];
  mmcOrRegistrationNo?: string;
}> {
  const target =
    findUserByIdSqlite(
      userIdOrUsername,
      createInitialServerDb,
      LEGACY_JSON_DB_PATH,
    ) ||
    findUserByUsernameSqlite(
      userIdOrUsername,
      createInitialServerDb,
      LEGACY_JSON_DB_PATH,
    );

  if (!target || !target.active) {
    throw new Error('Akaun staf pengesah tidak ditemui atau tidak aktif.');
  }

  const effectiveAdminPass = getEffectiveAdminPasscode();
  const isLockedPrimary =
    target.username.toLowerCase() === 'admin' || isPrimaryAdminUser(target);
  const ok = isLockedPrimary
    ? timingSafeEqualStrings(password, effectiveAdminPass) &&
      verifyPasswordServer(password, target.passwordHash).valid
    : verifyPasswordServer(password, target.passwordHash).valid;

  if (!ok) {
    throw new Error('Kata laluan pengesahan staf tidak sah.');
  }

  return {
    id: target.id,
    username: target.username,
    fullName: target.fullName,
    role: target.role,
    mmcOrRegistrationNo: target.mmcOrRegistrationNo,
  };
}

export async function commitClientDatabaseUpdate(
  incomingDb: MtmsDatabase,
  session: AuthSession,
  expectedRevision?: number,
): Promise<{ db: MtmsDatabase; conflictRecovered: boolean }> {
  return withServerLock(async () => {
    const currentDb = await readServerDb();
    const currentRev = currentDb.serverRevision || 1;
    const isStale =
      typeof expectedRevision === 'number' && expectedRevision !== currentRev;

    if (isStale) {
      const err = new Error(
        `Konflik kemas kini serentak (Semakan kaunter #${expectedRevision} ketinggalan berbanding pelayan #${currentRev}). Data terkini daripada pelayan dimuat semula.`,
      ) as Error & { statusCode?: number; latestDb?: MtmsDatabase };
      err.statusCode = 409;
      err.latestDb = currentDb;
      throw err;
    }

    const existingUsersById = new Map(currentDb.users.map((u) => [u.id, u]));
    const existingPrimaryAdmin = currentDb.users.find(
      (u) => u.id === 'usr_admin_primary' || u.username.toLowerCase() === 'admin',
    );
    const isAdmin = session.role === 'Admin';

    // Preserve real server password hashes & process pendingPassword via scrypt (Admin only for user mutations)
    let nextUsers: StaffUser[] = isAdmin
      ? incomingDb.users.map((u) => {
          const existing = existingUsersById.get(u.id);
          const lockedPrimary =
            isPrimaryAdminUser(u) ||
            (existing ? isPrimaryAdminUser(existing) : false);

          if (lockedPrimary) {
            const lockedHash =
              existingPrimaryAdmin?.passwordHash ||
              existing?.passwordHash ||
              hashPasswordScrypt(getEffectiveAdminPasscode());
            const cleanLockedAdmin: StaffUser = {
              ...(existing || u),
              ...u,
              id: existing?.id || u.id || 'usr_admin_primary',
              username: 'admin',
              role: 'Admin',
              active: true,
              credentialsLocked: true,
              passwordHash: lockedHash,
            };
            delete cleanLockedAdmin.pendingPassword;
            return cleanLockedAdmin;
          }

          if (u.username.trim().toLowerCase() === 'admin') {
            throw new Error(
              'Nama pengguna "admin" dikhaskan secara kekal untuk Pentadbir Utama.',
            );
          }

          let nextHash = existing?.passwordHash || '';
          if (u.pendingPassword && u.pendingPassword.trim().length > 0) {
            nextHash = hashPasswordScrypt(u.pendingPassword.trim());
          } else if (
            !nextHash &&
            u.passwordHash &&
            (u.passwordHash.startsWith('scrypt:') ||
              u.passwordHash.startsWith('sha256:'))
          ) {
            nextHash = u.passwordHash;
          }
          const cleanUser: StaffUser = {
            ...u,
            passwordHash: nextHash,
          };
          delete cleanUser.pendingPassword;
          return cleanUser;
        })
      : currentDb.users;

    if (
      isAdmin &&
      existingPrimaryAdmin &&
      !nextUsers.some((u) => isPrimaryAdminUser(u))
    ) {
      nextUsers = [
        {
          ...existingPrimaryAdmin,
          username: 'admin',
          role: 'Admin',
          active: true,
          credentialsLocked: true,
        },
        ...nextUsers,
      ];
    }

    const strength =
      (isAdmin
        ? incomingDb.sopConfig?.methadoneStrengthMgPerMl
        : currentDb.sopConfig.methadoneStrengthMgPerMl) || 5;

    const recalculatedLedger = recalculateLedgerBalances(
      incomingDb.psychotropicLedger || currentDb.psychotropicLedger,
      strength,
    );

    const nextReferrals = (
      incomingDb.adminReferrals ??
      currentDb.adminReferrals ??
      []
    ).filter((t) => t.status === 'Menunggu Admin');

    const nextDb: MtmsDatabase = {
      ...currentDb,
      ...incomingDb,
      facilitySettings: isAdmin
        ? incomingDb.facilitySettings
        : currentDb.facilitySettings,
      sopConfig: isAdmin ? incomingDb.sopConfig : currentDb.sopConfig,
      users: nextUsers,
      staffAccountRequests: (currentDb.staffAccountRequests || []).filter(
        (r) => r.status === 'Menunggu Kelulusan',
      ),
      adminReferrals: nextReferrals,
      psychotropicLedger: recalculatedLedger,
      serverRevision: currentRev + 1,
      lastSyncedAt: new Date().toISOString(),
    };

    const persisted = await writeServerDb(nextDb);

    if (isAdmin) {
      const nextById = new Map(nextUsers.map((u) => [u.id, u]));
      for (const prevUser of currentDb.users) {
        const updatedUser = nextById.get(prevUser.id);
        if (
          !updatedUser ||
          !updatedUser.active ||
          updatedUser.passwordHash !== prevUser.passwordHash
        ) {
          revokeUserAuthSessionsSqlite(
            prevUser.id,
            createInitialServerDb,
            LEGACY_JSON_DB_PATH,
          );
        }
      }
    }

    return { db: persisted, conflictRecovered: false };
  });
}

function nextRequestCode(
  prefix: 'REG' | 'RST',
  existing: StaffAccountRequest[],
): string {
  const ym = new Date().toISOString().slice(0, 7).replace('-', '');
  const seq = String(existing.length + 1).padStart(3, '0');
  const suffix = crypto.randomBytes(1).toString('hex').toUpperCase();
  return `${prefix}-${ym}-${seq}${suffix}`;
}

export async function submitRegistrationRequestOnServer(payload: {
  fullName: string;
  username: string;
  role: ClinicalUserRole;
  registrationNo: string;
  password: string;
}): Promise<{ db: MtmsDatabase; request: StaffAccountRequest }> {
  return withServerLock(async () => {
    const db = await readServerDb();
    const cleanName = (payload.fullName || '').trim();
    const cleanUsername = (payload.username || '').trim();
    const cleanRegNo = (payload.registrationNo || '').trim();
    const cleanPassword = payload.password || '';

    if (cleanName.length < 3) {
      throw new Error('Nama penuh mestilah sekurang-kurangnya 3 aksara.');
    }
    if (!CLINICAL_USER_ROLES.includes(payload.role)) {
      throw new Error(
        'Hanya peranan klinikal (Pegawai Perubatan, Pegawai Farmasi, PPP / Jururawat) dibenarkan untuk pendaftaran kendiri.',
      );
    }
    const usernameErr = validateUsernameFormat(cleanUsername);
    if (usernameErr) {
      throw new Error(usernameErr);
    }
    if (cleanUsername.toLowerCase() === 'admin') {
      throw new Error(
        'Nama pengguna "admin" dikhaskan secara kekal untuk Pentadbir Utama.',
      );
    }
    if (cleanRegNo.length < 3) {
      throw new Error(
        'Nombor pendaftaran profesional wajib diisi (sekurang-kurangnya 3 aksara).',
      );
    }
    const pwCheck = evaluatePasswordPolicy(cleanPassword);
    if (!pwCheck.isValid) {
      throw new Error(
        pwCheck.errorMessage || 'Kata laluan tidak mematuhi polisi keselamatan.',
      );
    }

    const existingRequests = db.staffAccountRequests || [];
    const usernameTakenInUsers = db.users.some(
      (u) => u.username.toLowerCase() === cleanUsername.toLowerCase(),
    );
    const usernameTakenInPending = existingRequests.some(
      (r) =>
        r.status === 'Menunggu Kelulusan' &&
        (r.requestedUsername?.toLowerCase() === cleanUsername.toLowerCase() ||
          r.proposedUsername?.toLowerCase() === cleanUsername.toLowerCase()),
    );

    if (usernameTakenInUsers || usernameTakenInPending) {
      throw new Error(
        `Nama pengguna "${cleanUsername}" telah digunakan atau sedang menunggu kelulusan.`,
      );
    }

    const nowIso = new Date().toISOString();
    const regSpec = getRegistrationFieldSpec(payload.role);
    const newRequest: StaffAccountRequest = {
      id: createServerId('req'),
      requestCode: nextRequestCode('REG', existingRequests),
      requestType: 'registration',
      status: 'Menunggu Kelulusan',
      submittedAt: nowIso,
      fullName: cleanName,
      role: payload.role,
      registrationNo: cleanRegNo,
      registrationLabel: regSpec.shortLabel,
      medicalOfficerRegNo:
        payload.role === 'Pegawai Perubatan' ? cleanRegNo : undefined,
      pharmacistRegNo:
        payload.role === 'Pegawai Farmasi' ? cleanRegNo : undefined,
      assistantMedicalOfficerRegNo:
        payload.role === 'PPP / Jururawat' ? cleanRegNo : undefined,
      requestedUsername: cleanUsername,
      pendingPasswordHash: hashPasswordScrypt(cleanPassword),
      hasProposedPassword: true,
    };

    const nextDb = await writeServerDb({
      ...db,
      serverRevision: (db.serverRevision || 1) + 1,
      staffAccountRequests: [newRequest, ...existingRequests],
      auditLogs: [
        {
          id: createServerId('aud'),
          timestamp: nowIso,
          userId: 'public_auth',
          userName: cleanName,
          role: payload.role,
          action: 'PERMOHONAN_DAFTAR_STAF',
          module: 'Auth' as const,
          details: `Permohonan pendaftaran staf baru (${newRequest.requestCode}): ${cleanName} (${cleanUsername} · ${payload.role} · ${cleanRegNo}) dihantar ke Administrator Task.`,
        },
        ...db.auditLogs,
      ].slice(0, 2000),
    });

    return { db: nextDb, request: newRequest };
  });
}

export async function submitResetRequestOnServer(payload: {
  requestType: Exclude<AccountRequestType, 'registration'>;
  role: ClinicalUserRole;
  identifier: string;
  registrationNo: string;
  proposedUsername?: string;
  proposedPassword?: string;
  reasonNotes?: string;
}): Promise<{ db: MtmsDatabase; request: StaffAccountRequest }> {
  return withServerLock(async () => {
    const db = await readServerDb();
    const cleanIdentifier = (payload.identifier || '').trim().toLowerCase();
    const cleanRegNo = (payload.registrationNo || '').trim().toLowerCase();
    const needsUsername =
      payload.requestType === 'reset_username' ||
      payload.requestType === 'reset_both';
    const needsPassword =
      payload.requestType === 'reset_password' ||
      payload.requestType === 'reset_both';

    if (!CLINICAL_USER_ROLES.includes(payload.role)) {
      throw new Error('Peranan klinikal tidak sah untuk permohonan reset.');
    }
    if (!cleanIdentifier || cleanRegNo.length < 3) {
      throw new Error(
        'Sila masukkan Nama Pengguna / Nama Penuh serta Nombor Pendaftaran Profesional untuk pengesahan.',
      );
    }
    if (!needsUsername && !needsPassword) {
      throw new Error('Jenis permohonan reset tidak sah.');
    }

    if (cleanIdentifier === 'admin') {
      throw new Error(
        'Akaun Pentadbir Utama (admin) dikunci secara kekal dan kata laluannya tidak boleh diubah.',
      );
    }

    const cleanProposedUsername = (payload.proposedUsername || '').trim();
    if (needsUsername) {
      const uErr = validateUsernameFormat(cleanProposedUsername);
      if (uErr) throw new Error(uErr);
      if (cleanProposedUsername.toLowerCase() === 'admin') {
        throw new Error(
          'Nama pengguna "admin" dikhaskan secara kekal untuk Pentadbir Utama.',
        );
      }
    }

    const cleanProposedPassword = payload.proposedPassword || '';
    if (needsPassword) {
      const pwCheck = evaluatePasswordPolicy(cleanProposedPassword);
      if (!pwCheck.isValid) {
        throw new Error(
          pwCheck.errorMessage ||
            'Kata laluan baru tidak mematuhi polisi keselamatan.',
        );
      }
    }

    // Match active non-Admin clinical user by role + (username or fullName) + registration number
    const matchedUser = db.users.find((u) => {
      if (
        !u.active ||
        isPrimaryAdminUser(u) ||
        u.role === 'Admin' ||
        u.role !== payload.role
      ) {
        return false;
      }
      const idMatches =
        u.username.toLowerCase() === cleanIdentifier ||
        u.fullName.toLowerCase() === cleanIdentifier;
      if (!idMatches) return false;

      const knownRegs = [
        u.mmcOrRegistrationNo,
        u.medicalOfficerRegNo,
        u.pharmacistRegNo,
        u.assistantMedicalOfficerRegNo,
      ]
        .filter((v): v is string => Boolean(v && v.trim()))
        .map((v) => v.trim().toLowerCase());

      return knownRegs.includes(cleanRegNo);
    });

    if (!matchedUser) {
      throw new Error(
        'Maklumat pengesahan identiti tidak sepadan dengan mana-mana akaun staf aktif. Sila semak semula atau hubungi Admin klinik.',
      );
    }

    const existingRequests = db.staffAccountRequests || [];
    if (needsUsername) {
      const collisionInUsers = db.users.some(
        (u) =>
          u.id !== matchedUser.id &&
          u.username.toLowerCase() === cleanProposedUsername.toLowerCase(),
      );
      const collisionInPending = existingRequests.some(
        (r) =>
          r.status === 'Menunggu Kelulusan' &&
          (r.requestedUsername?.toLowerCase() ===
            cleanProposedUsername.toLowerCase() ||
            r.proposedUsername?.toLowerCase() ===
              cleanProposedUsername.toLowerCase()),
      );
      if (collisionInUsers || collisionInPending) {
        throw new Error(
          `Nama pengguna baharu "${cleanProposedUsername}" telah digunakan. Sila pilih nama pengguna lain.`,
        );
      }
    }

    const nowIso = new Date().toISOString();
    const regSpec = getRegistrationFieldSpec(payload.role);
    const displayReg =
      matchedUser.mmcOrRegistrationNo || payload.registrationNo.trim();

    const newRequest: StaffAccountRequest = {
      id: createServerId('req'),
      requestCode: nextRequestCode('RST', existingRequests),
      requestType: payload.requestType,
      status: 'Menunggu Kelulusan',
      submittedAt: nowIso,
      fullName: matchedUser.fullName,
      role: payload.role,
      registrationNo: displayReg,
      registrationLabel: regSpec.shortLabel,
      medicalOfficerRegNo: matchedUser.medicalOfficerRegNo,
      pharmacistRegNo: matchedUser.pharmacistRegNo,
      assistantMedicalOfficerRegNo: matchedUser.assistantMedicalOfficerRegNo,
      targetUserId: matchedUser.id,
      currentUsername: matchedUser.username,
      proposedUsername: needsUsername ? cleanProposedUsername : undefined,
      pendingPasswordHash: needsPassword
        ? hashPasswordScrypt(cleanProposedPassword)
        : undefined,
      hasProposedPassword: needsPassword,
      reasonNotes: payload.reasonNotes?.trim() || undefined,
    };

    const actionText =
      payload.requestType === 'reset_both'
        ? 'Reset Nama Pengguna & Kata Laluan'
        : payload.requestType === 'reset_username'
          ? 'Reset Nama Pengguna'
          : 'Reset Kata Laluan';

    const nextDb = await writeServerDb({
      ...db,
      serverRevision: (db.serverRevision || 1) + 1,
      staffAccountRequests: [newRequest, ...existingRequests],
      auditLogs: [
        {
          id: createServerId('aud'),
          timestamp: nowIso,
          userId: matchedUser.id,
          userName: matchedUser.fullName,
          role: matchedUser.role,
          action: 'PERMOHONAN_RESET_AKSES_STAF',
          module: 'Auth' as const,
          details: `Permohonan ${actionText} (${newRequest.requestCode}) untuk ${matchedUser.fullName} (${matchedUser.username}) dihantar ke Administrator Task.`,
        },
        ...db.auditLogs,
      ].slice(0, 2000),
    });

    return { db: nextDb, request: newRequest };
  });
}

export async function resolveStaffAccountRequestOnServer(
  requestId: string,
  decision: 'approve' | 'reject',
  adminNote: string | undefined,
  session: AuthSession,
): Promise<{ db: MtmsDatabase; resolvedRequest: StaffAccountRequest }> {
  if (session.role !== 'Admin') {
    throw new Error(
      'Hanya Pentadbir (Admin) dibenarkan meluluskan atau menolak permohonan akaun.',
    );
  }

  return withServerLock(async () => {
    const db = await readServerDb();
    const requests = db.staffAccountRequests || [];
    const targetReq = requests.find((r) => r.id === requestId);
    if (!targetReq) {
      throw new Error('Permohonan tidak ditemui dalam senarai Administrator Task.');
    }
    if (targetReq.status !== 'Menunggu Kelulusan') {
      throw new Error(
        `Permohonan ${targetReq.requestCode} telah pun diproses (${targetReq.status}).`,
      );
    }

    const nowIso = new Date().toISOString();
    const cleanAdminNote = adminNote?.trim() || undefined;

    if (decision === 'reject') {
      const updatedReq: StaffAccountRequest = {
        ...targetReq,
        status: 'Ditolak',
        resolvedAt: nowIso,
        resolvedBy: session.fullName,
        adminNote: cleanAdminNote || 'Ditolak oleh Admin klinik.',
        pendingPasswordHash: undefined,
      };
      const nextRequests = requests.filter(
        (r) => r.id !== requestId && r.status === 'Menunggu Kelulusan',
      );
      const nextDb = await writeServerDb({
        ...db,
        serverRevision: (db.serverRevision || 1) + 1,
        staffAccountRequests: nextRequests,
        auditLogs: [
          {
            id: createServerId('aud'),
            timestamp: nowIso,
            userId: session.userId,
            userName: session.fullName,
            role: session.role,
            action: 'TOLAK_PERMOHONAN_STAF',
            module: 'Auth' as const,
            details: `Permohonan ${updatedReq.requestCode} (${updatedReq.fullName} · ${updatedReq.role}) ditolak oleh ${session.fullName}${cleanAdminNote ? `: ${cleanAdminNote}` : '.'}`,
          },
          ...db.auditLogs,
        ].slice(0, 2000),
      });
      return { db: nextDb, resolvedRequest: updatedReq };
    }

    // decision === 'approve'
    let nextUsers = [...db.users];
    let auditAction = 'LULUS_PENDAFTARAN_STAF';
    let auditDetail = '';

    if (targetReq.requestType === 'registration') {
      const requestedUsername = (targetReq.requestedUsername || '').trim();
      if (!requestedUsername || !targetReq.pendingPasswordHash) {
        throw new Error(
          'Data kelayakan permohonan pendaftaran tidak lengkap pada pelayan.',
        );
      }
      if (requestedUsername.toLowerCase() === 'admin') {
        throw new Error(
          'Nama pengguna "admin" dikhaskan secara kekal untuk Pentadbir Utama.',
        );
      }
      if (
        nextUsers.some(
          (u) => u.username.toLowerCase() === requestedUsername.toLowerCase(),
        )
      ) {
        throw new Error(
          `Nama pengguna "${requestedUsername}" sudah wujud dalam senarai staf aktif.`,
        );
      }

      const newUser: StaffUser = {
        id: createServerId('usr'),
        username: requestedUsername,
        fullName: targetReq.fullName,
        role: targetReq.role,
        mmcOrRegistrationNo: targetReq.registrationNo,
        medicalOfficerRegNo: targetReq.medicalOfficerRegNo,
        pharmacistRegNo: targetReq.pharmacistRegNo,
        assistantMedicalOfficerRegNo: targetReq.assistantMedicalOfficerRegNo,
        passwordHash: targetReq.pendingPasswordHash,
        active: true,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      nextUsers = [...nextUsers, newUser];
      auditAction = 'LULUS_PENDAFTARAN_STAF';
      auditDetail = `Permohonan pendaftaran baru ${targetReq.requestCode} diluluskan oleh ${session.fullName}: ${newUser.fullName} (${newUser.username} · ${newUser.role} · ${targetReq.registrationNo}).`;
    } else {
      const targetUser = nextUsers.find(
        (u) =>
          u.id === targetReq.targetUserId ||
          (targetReq.currentUsername &&
            u.username.toLowerCase() ===
              targetReq.currentUsername.toLowerCase()),
      );
      if (!targetUser) {
        throw new Error('Akaun staf sasaran bagi permohonan reset tidak ditemui.');
      }
      if (isPrimaryAdminUser(targetUser)) {
        throw new Error(
          'Akaun Pentadbir Utama (admin) dikunci secara kekal dan tidak boleh direset.',
        );
      }

      const nextUsername = targetReq.proposedUsername?.trim() || targetUser.username;
      if (nextUsername.toLowerCase() === 'admin') {
        throw new Error(
          'Nama pengguna "admin" dikhaskan secara kekal untuk Pentadbir Utama.',
        );
      }
      if (
        nextUsername.toLowerCase() !== targetUser.username.toLowerCase() &&
        nextUsers.some(
          (u) =>
            u.id !== targetUser.id &&
            u.username.toLowerCase() === nextUsername.toLowerCase(),
        )
      ) {
        throw new Error(
          `Nama pengguna baharu "${nextUsername}" telah digunakan oleh staf lain.`,
        );
      }

      const nextPasswordHash =
        targetReq.pendingPasswordHash || targetUser.passwordHash;

      nextUsers = nextUsers.map((u) =>
        u.id === targetUser.id
          ? {
              ...u,
              username: nextUsername,
              passwordHash: nextPasswordHash,
              updatedAt: nowIso,
            }
          : u,
      );
      auditAction = 'LULUS_RESET_AKSES_STAF';
      auditDetail = `Permohonan reset ${targetReq.requestCode} untuk ${targetUser.fullName} diluluskan oleh ${session.fullName}${targetReq.proposedUsername ? ` (Username baharu: ${nextUsername})` : ''}${targetReq.pendingPasswordHash ? ' (Kata laluan baharu diaktifkan)' : ''}.`;
    }

    const resolvedReq: StaffAccountRequest = {
      ...targetReq,
      status: 'Diluluskan',
      resolvedAt: nowIso,
      resolvedBy: session.fullName,
      adminNote: cleanAdminNote,
      pendingPasswordHash: undefined,
    };

    const nextRequests = requests.filter(
      (r) => r.id !== requestId && r.status === 'Menunggu Kelulusan',
    );
    const noteSuffix = cleanAdminNote ? ` Catatan Admin: ${cleanAdminNote}.` : '';

    const nextDb = await writeServerDb({
      ...db,
      serverRevision: (db.serverRevision || 1) + 1,
      users: nextUsers,
      staffAccountRequests: nextRequests,
      auditLogs: [
        {
          id: createServerId('aud'),
          timestamp: nowIso,
          userId: session.userId,
          userName: session.fullName,
          role: session.role,
          action: auditAction,
          module: 'Auth' as const,
          details: `${auditDetail}${noteSuffix}`,
        },
        ...db.auditLogs,
      ].slice(0, 2000),
    });

    if (targetReq.requestType !== 'registration' && targetReq.targetUserId) {
      revokeUserAuthSessionsSqlite(
        targetReq.targetUserId,
        createInitialServerDb,
        LEGACY_JSON_DB_PATH,
      );
    }

    return { db: nextDb, resolvedRequest: resolvedReq };
  });
}

export interface ServerBackupInfo {
  filename: string;
  sizeBytes: number;
  createdAt: string;
  format: 'sqlite' | 'json' | 'zip';
}

export async function listServerBackups(): Promise<ServerBackupInfo[]> {
  await ensureDirectories();
  const backupsDir = getBackupsDir();
  try {
    const dirStat = await fs.stat(backupsDir);
    if (!dirStat.isDirectory()) return [];
  } catch {
    return [];
  }
  const entries = await fs.readdir(backupsDir);
  const files = entries.filter(
    (f) =>
      !f.startsWith('.') &&
      (f.endsWith('.db') ||
        f.endsWith('.sqlite') ||
        f.endsWith('.sqlite3') ||
        f.endsWith('.json') ||
        f.endsWith('.zip')),
  );
  const results: ServerBackupInfo[] = [];
  for (const filename of files) {
    const resolved = path.resolve(backupsDir, filename);
    if (!resolved.startsWith(backupsDir + path.sep)) continue;
    const stat = await fs.stat(resolved);
    results.push({
      filename,
      sizeBytes: stat.size,
      createdAt: stat.mtime.toISOString(),
      format: filename.endsWith('.json')
        ? 'json'
        : filename.endsWith('.zip')
        ? 'zip'
        : 'sqlite',
    });
  }
  return results.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function createManualServerBackup(
  session: AuthSession,
): Promise<{ backup: ServerBackupInfo; db: MtmsDatabase }> {
  return withServerLock(async () => {
    const backupsDir = getBackupsDir();
    const db = await readServerDb();
    const stamp = new Date()
      .toISOString()
      .replace(/[:.]/g, '-')
      .slice(0, 19);
    const filename = `mtms-manual-${stamp}.db`;
    const targetPath = path.resolve(backupsDir, filename);
    if (!targetPath.startsWith(backupsDir + path.sep)) {
      throw new Error('Nama fail sandaran tidak sah.');
    }

    const updatedDb = await writeServerDb({
      ...db,
      serverRevision: (db.serverRevision || 1) + 1,
      auditLogs: [
        {
          id: createServerId('aud'),
          timestamp: new Date().toISOString(),
          userId: session.userId,
          userName: session.fullName,
          role: session.role,
          action: 'CIPTA_SANDARAN_SQLITE',
          module: 'Sistem' as const,
          details: `Snapshot pangkalan data SQLite3 dicipta: ${filename}.`,
        },
        ...db.auditLogs,
      ].slice(0, 2000),
    });

    await createSqliteBackupFile(
      targetPath,
      createInitialServerDb,
      LEGACY_JSON_DB_PATH,
    );

    const stat = await fs.stat(targetPath);
    return {
      backup: {
        filename,
        sizeBytes: stat.size,
        createdAt: stat.mtime.toISOString(),
        format: 'sqlite',
      },
      db: updatedDb,
    };
  });
}

function mergeRestoredDatabaseWithLiveAdmin(
  parsed: MtmsDatabase,
  current: MtmsDatabase,
  session: AuthSession,
  sourceLabel: string,
): MtmsDatabase {
  const currentPrimaryAdmin = current.users.find(
    (cu) => cu.id === 'usr_admin_primary' || cu.username.toLowerCase() === 'admin',
  );

  let restoredUsers: StaffUser[] = (parsed.users || []).map((u) => {
    const currentMatch = current.users.find((cu) => cu.id === u.id);
    const lockedPrimary =
      isPrimaryAdminUser(u) ||
      (currentMatch ? isPrimaryAdminUser(currentMatch) : false);

    if (lockedPrimary) {
      return {
        ...u,
        id:
          currentPrimaryAdmin?.id ||
          currentMatch?.id ||
          u.id ||
          'usr_admin_primary',
        username: 'admin',
        role: 'Admin',
        active: true,
        credentialsLocked: true,
        passwordHash:
          currentPrimaryAdmin?.passwordHash ||
          hashPasswordScrypt(getEffectiveAdminPasscode()),
        pendingPassword: undefined,
      };
    }

    return {
      ...u,
      passwordHash: u.passwordHash || currentMatch?.passwordHash || '',
      pendingPassword: undefined,
    };
  });

  if (
    currentPrimaryAdmin &&
    !restoredUsers.some((u) => isPrimaryAdminUser(u))
  ) {
    restoredUsers = [
      {
        ...currentPrimaryAdmin,
        username: 'admin',
        role: 'Admin',
        active: true,
        credentialsLocked: true,
      },
      ...restoredUsers,
    ];
  }

  return {
    ...parsed,
    users: restoredUsers,
    serverRevision: (current.serverRevision || 1) + 1,
    auditLogs: [
      {
        id: createServerId('aud'),
        timestamp: new Date().toISOString(),
        userId: session.userId,
        userName: session.fullName,
        role: session.role,
        action: 'PULIH_SANDARAN_PELAYAN',
        module: 'Sistem' as const,
        details: `Pangkalan data SQLite3 dipulihkan daripada ${sourceLabel}.`,
      },
      ...(parsed.auditLogs || []),
    ].slice(0, 2000),
  };
}

export async function restoreServerBackupByName(
  filename: string,
  session: AuthSession,
): Promise<MtmsDatabase> {
  return withServerLock(async () => {
    const backupsDir = getBackupsDir();
    const cleanName = path.basename(filename);
    if (!/^[a-zA-Z0-9._-]+\.(db|sqlite|sqlite3|json|zip)$/.test(cleanName)) {
      throw new Error('Format nama fail sandaran tidak sah.');
    }
    const resolved = path.resolve(backupsDir, cleanName);
    if (!resolved.startsWith(backupsDir + path.sep)) {
      throw new Error('Laluan fail sandaran tidak dibenarkan.');
    }

    if (cleanName.endsWith('.zip')) {
      const zipBuf = await fs.readFile(resolved);
      return restoreDatabaseFromZipBuffer(zipBuf, session, cleanName);
    }

    const parsed = cleanName.endsWith('.json')
      ? (JSON.parse(await fs.readFile(resolved, 'utf8')) as MtmsDatabase)
      : readMtmsDbFromSqliteSnapshotFile(resolved, createInitialServerDb);

    const current = await readServerDb();
    const restored = mergeRestoredDatabaseWithLiveAdmin(
      parsed,
      current,
      session,
      `snapshot pelayan (${cleanName})`,
    );

    const persisted = await writeServerDb(restored);
    revokeOtherUsersAuthSessionsSqlite(
      session.userId,
      createInitialServerDb,
      LEGACY_JSON_DB_PATH,
    );
    return persisted;
  });
}

export async function exportSqliteDatabaseBuffer(
  session?: AuthSession,
): Promise<{
  buffer: Buffer;
  filename: string;
  sha256: string;
  db: MtmsDatabase;
}> {
  return withServerLock(async () => {
    await ensureDirectories();
    const stamp = new Date()
      .toISOString()
      .replace(/[:.]/g, '-')
      .slice(0, 19);
    const filename = `mtms-clinic-snapshot-${stamp}.db`;

    const currentDb = await readServerDb();
    const updatedDb = session
      ? await writeServerDb({
          ...currentDb,
          serverRevision: (currentDb.serverRevision || 1) + 1,
          auditLogs: [
            {
              id: createServerId('aud'),
              timestamp: new Date().toISOString(),
              userId: session.userId,
              userName: session.fullName,
              role: session.role,
              action: 'EKSPORT_SANDARAN_SQLITE',
              module: 'Sistem' as const,
              details: `Muat turun manual snapshot pemulihan bencana SQLite3 (${filename}) oleh ${session.fullName}.`,
            },
            ...currentDb.auditLogs,
          ].slice(0, 2000),
        })
      : currentDb;

    const buffer = await exportSqliteBinaryBuffer(
      createInitialServerDb,
      LEGACY_JSON_DB_PATH,
    );
    const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');

    return {
      buffer,
      filename,
      sha256,
      db: updatedDb,
    };
  });
}

export async function readServerBackupFileForDownload(
  filename: string,
): Promise<{
  buffer: Buffer;
  filename: string;
  contentType: string;
  sha256: string;
}> {
  await ensureDirectories();
  const backupsDir = getBackupsDir();
  const cleanName = path.basename(filename);
  if (!/^[a-zA-Z0-9._-]+\.(db|sqlite|sqlite3|json|zip)$/.test(cleanName)) {
    throw new Error('Format nama fail sandaran tidak sah.');
  }
  const resolved = path.resolve(backupsDir, cleanName);
  if (!resolved.startsWith(backupsDir + path.sep)) {
    throw new Error('Laluan fail sandaran tidak dibenarkan.');
  }

  const stat = await fs.stat(resolved).catch(() => null);
  if (!stat || !stat.isFile()) {
    throw new Error('Fail snapshot sandaran tidak ditemui pada pelayan.');
  }

  const buffer = await fs.readFile(resolved);
  const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');
  const contentType = cleanName.endsWith('.json')
    ? 'application/json; charset=utf-8'
    : cleanName.endsWith('.zip')
    ? 'application/zip'
    : 'application/x-sqlite3';

  return {
    buffer,
    filename: cleanName,
    contentType,
    sha256,
  };
}

export async function restoreSqliteDatabaseFromBuffer(
  buf: Buffer,
  session: AuthSession,
  filename = 'uploaded-sqlite.db',
): Promise<MtmsDatabase> {
  return withServerLock(async () => {
    await ensureDirectories();
    const parsed = await validateAndParseSqliteBuffer(buf, createInitialServerDb);
    const current = await readServerDb();
    const safeLabel = path.basename(filename).replace(/[^a-zA-Z0-9._-]/g, '_');
    const restored = mergeRestoredDatabaseWithLiveAdmin(
      parsed,
      current,
      session,
      `fail SQLite3 (${safeLabel})`,
    );
    const persisted = await writeServerDb(restored);
    revokeOtherUsersAuthSessionsSqlite(
      session.userId,
      createInitialServerDb,
      LEGACY_JSON_DB_PATH,
    );
    return persisted;
  });
}

export async function exportSqliteZipBuffer(
  session?: AuthSession,
): Promise<{
  buffer: Buffer;
  filename: string;
  sha256: string;
  db: MtmsDatabase;
  stats: {
    sqliteSizeBytes: number;
    patientsCount: number;
    dispensingCount: number;
    ledgerCount: number;
    auditLogCount: number;
  };
}> {
  return withServerLock(async () => {
    await ensureDirectories();
    const stamp = new Date()
      .toISOString()
      .replace(/[:.]/g, '-')
      .slice(0, 19);
    const zipFilename = `mtms-database-backup-${stamp}.zip`;
    const innerDbFilename = `mtms-clinic-snapshot-${stamp}.db`;

    const currentDb = await readServerDb();
    const updatedDb = session
      ? await writeServerDb({
          ...currentDb,
          serverRevision: (currentDb.serverRevision || 1) + 1,
          auditLogs: [
            {
              id: createServerId('aud'),
              timestamp: new Date().toISOString(),
              userId: session.userId,
              userName: session.fullName,
              role: session.role,
              action: 'EKSPORT_SANDARAN_ZIP',
              module: 'Sistem' as const,
              details: `Snapshot SQLite3 & arkib zip pemulihan bencana (${zipFilename}) dimuat turun oleh ${session.fullName}.`,
            },
            ...currentDb.auditLogs,
          ].slice(0, 2000),
        })
      : currentDb;

    const sqliteBuffer = await exportSqliteBinaryBuffer(
      createInitialServerDb,
      LEGACY_JSON_DB_PATH,
    );
    const sqliteSha256 = crypto
      .createHash('sha256')
      .update(sqliteBuffer)
      .digest('hex');

    const metadata = {
      system: 'MTMS — Sistem Pengurusan Rawatan Methadone (KKM)',
      sopEdition:
        'SOP Rawatan Methadone Edisi ke-2 (Mei 2016) & Akta Racun 1952',
      format: 'MTMS_SQLITE_ZIP_SNAPSHOT',
      version: updatedDb.version || 1,
      serverRevision: updatedDb.serverRevision || 1,
      createdAt: new Date().toISOString(),
      exportedBy: session
        ? `${session.fullName} (${session.role})`
        : 'Pentadbir Sistem MTMS',
      facility: {
        facilityName:
          updatedDb.facilitySettings?.facilityName || 'Klinik Kesihatan KKM',
        facilityCode: updatedDb.facilitySettings?.facilityCode || 'KKM-001',
        address: updatedDb.facilitySettings?.address || '',
        phone: updatedDb.facilitySettings?.phone || '',
        email: updatedDb.facilitySettings?.email || '',
        headOfFacility: updatedDb.facilitySettings?.headOfFacility || '',
      },
      sqliteChecksumSha256: sqliteSha256,
      sqliteFilename: innerDbFilename,
      sqliteSizeBytes: sqliteBuffer.length,
      recordsSummary: {
        patients: updatedDb.patients.length,
        dispensingRecords: updatedDb.dispensingRecords.length,
        psychotropicLedgerEntries: updatedDb.psychotropicLedger.length,
        urineTests: updatedDb.urineTests.length,
        labScreenings: updatedDb.labScreenings.length,
        ekgRecords: updatedDb.ekgRecords.length,
        clinicalAssessments: updatedDb.clinicalAssessments.length,
        incidentReports: updatedDb.incidentReports.length,
        staffUsers: updatedDb.users.length,
        auditLogs: updatedDb.auditLogs.length,
      },
    };

    const readmeText = `================================================================================
PANDUAN PEMULIHAN BENCANA PANGKALAN DATA MTMS (KKM)
Sistem Pengurusan Rawatan Methadone — Akta Racun 1952 & SOP Edisi ke-2
================================================================================

Tarikh Sandaran    : ${metadata.createdAt}
Fasiliti Kesihatan : ${metadata.facility.facilityName} (${metadata.facility.facilityCode})
Pegawai Pengeksport: ${metadata.exportedBy}
Checksum SHA-256   : ${sqliteSha256}
Fail Pangkalan Data: ${innerDbFilename} (${(sqliteBuffer.length / 1024).toFixed(1)} KB)

KANDUNGAN ARKIB SANDARAN ZIP INI:
1. ${innerDbFilename}
   Fail pangkalan data SQLite3 utama (skema penuh, mod transaksi WAL) yang sedia dipulihkan.
2. backup-metadata.json
   Ringkasan integriti, rekod klinikal, fasiliti dan cap waktu sandaran rasmi.
3. mtms-database-export.json
   Salinan data sandaran dalam format JSON terbuka untuk arkib sekunder luar talian.
4. PANDUAN_PEMULIHAN_BENCANA.txt
   Panduan prosedur kecemasan ini.

PROSEDUR PEMULIHAN PANGKALAN DATA (DISASTER RECOVERY):

KAEDAH A: Melalui Antaramuka MTMS (Disyorkan & Paling Pantas)
1. Buka aplikasi MTMS di kaunter atau pelayan utama.
2. Log masuk sebagai pentadbir (Admin).
3. Navigasi ke: Tetapan Sistem -> Database Backup & Recovery.
4. Pada bahagian "Pemulihan Pangkalan Data", klik butang "Pulih Dari Arkib .zip / Fail .db".
5. Pilih fail zip "${zipFilename}" ini.
6. Sahkan tindakan pada tetingkap pengesahan integriti.
7. Sistem akan mengekstrak fail SQLite3, mengesahkan integriti data, dan menyegerakkan semua kaunter secara serentak.

KAEDAH B: Pemulihan Manual Luar Talian (Terminal / Fail Sistem Kaunter)
1. Hentikan pelayan sekiranya sedang beroperasi (tekan Ctrl + C di terminal).
2. Ekstrak fail "${innerDbFilename}" daripada fail zip ini.
3. Salin fail tersebut dan namakannya semula sebagai "mtms-clinic.db" di folder aplikasi.
4. Mulakan semula pelayan:
     npm run dev
5. Buka pelayar web di http://localhost:3000 dan semak rekod pesakit serta lejar.

PENTING:
- Simpan fail arkib zip ini ke dalam storan luaran selamat (pendrive klinik berasingan atau pemacu luar talian).
- Berpandukan Akta Racun 1952, rekod buku lejar psikotropik (Lampiran 22) wajib disimpan sekurang-kurangnya 2 tahun.
================================================================================
`;

    const zip = new JSZip();
    zip.file(innerDbFilename, sqliteBuffer);
    zip.file('backup-metadata.json', JSON.stringify(metadata, null, 2));
    zip.file(
      'mtms-database-export.json',
      JSON.stringify(sanitizeDbForClient(updatedDb), null, 2),
    );
    zip.file('PANDUAN_PEMULIHAN_BENCANA.txt', readmeText);

    const zipBuffer = await zip.generateAsync({
      type: 'nodebuffer',
      compression: 'DEFLATE',
      compressionOptions: { level: 9 },
    });

    const zipSha256 = crypto
      .createHash('sha256')
      .update(zipBuffer)
      .digest('hex');

    // Also persist a snapshot copy into data/backups/ so it appears in the server snapshots list!
    try {
      const backupsDir = getBackupsDir();
      const serverSnapPath = path.resolve(backupsDir, zipFilename);
      await fs.writeFile(serverSnapPath, zipBuffer);
    } catch {
      // ignore
    }

    return {
      buffer: zipBuffer,
      filename: zipFilename,
      sha256: zipSha256,
      db: updatedDb,
      stats: {
        sqliteSizeBytes: sqliteBuffer.length,
        patientsCount: updatedDb.patients.length,
        dispensingCount: updatedDb.dispensingRecords.length,
        ledgerCount: updatedDb.psychotropicLedger.length,
        auditLogCount: updatedDb.auditLogs.length,
      },
    };
  });
}

export async function restoreDatabaseFromZipBuffer(
  zipBuf: Buffer,
  session: AuthSession,
  zipFilename = 'uploaded-backup.zip',
): Promise<MtmsDatabase> {
  const zip = await JSZip.loadAsync(zipBuf);

  // 1. Check for .db or .sqlite or .sqlite3 file in the archive
  const dbFileName = Object.keys(zip.files).find(
    (name) => /\.(db|sqlite|sqlite3)$/i.test(name) && !zip.files[name].dir,
  );

  if (dbFileName) {
    const dbBuf = await zip.files[dbFileName].async('nodebuffer');
    const restoredDb = await restoreSqliteDatabaseFromBuffer(
      dbBuf,
      session,
      dbFileName,
    );
    return restoredDb;
  }

  // 2. Check for fallback json database file
  const jsonFileName = Object.keys(zip.files).find(
    (name) =>
      (name === 'mtms-database-export.json' ||
        name === 'mtms-plaintext-export.json' ||
        name.endsWith('.json')) &&
      name !== 'backup-metadata.json' &&
      !zip.files[name].dir,
  );

  if (jsonFileName) {
    const jsonStr = await zip.files[jsonFileName].async('string');
    const parsed = JSON.parse(jsonStr) as MtmsDatabase;
    return withServerLock(async () => {
      const current = await readServerDb();
      const restored = mergeRestoredDatabaseWithLiveAdmin(
        parsed,
        current,
        session,
        `arkib zip (${path.basename(zipFilename)})`,
      );
      const persisted = await writeServerDb(restored);
      revokeOtherUsersAuthSessionsSqlite(
        session.userId,
        createInitialServerDb,
        LEGACY_JSON_DB_PATH,
      );
      return persisted;
    });
  }

  throw new Error(
    'Arkib zip tidak mengandungi fail pangkalan data (.db atau .json) yang sah.',
  );
}

