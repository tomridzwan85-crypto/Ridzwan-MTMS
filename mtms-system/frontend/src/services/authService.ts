import type { AuthSession, MtmsDatabase, StaffUser, UserRole } from '../types';
import { appendAuditLog } from './auditService';
import { generateId, hashPassword, verifyPasswordHash } from './storageService';

export function authenticateUser(
  db: MtmsDatabase,
  username: string,
  password: string,
): { db: MtmsDatabase; session: AuthSession } {
  const cleanUser = username.trim().toLowerCase();
  const user = db.users.find((u) => u.username.toLowerCase() === cleanUser);

  if (!user) {
    throw new Error('Nama pengguna atau kata laluan tidak sah.');
  }
  if (!user.active) {
    throw new Error('Akaun ini telah dinyahaktifkan. Sila hubungi Admin klinik.');
  }
  if (!verifyPasswordHash(password, user.passwordHash)) {
    throw new Error('Nama pengguna atau kata laluan tidak sah.');
  }

  const now = new Date().toISOString();
  const updatedUsers = db.users.map((u) =>
    u.id === user.id ? { ...u, lastLoginAt: now } : u,
  );

  const session: AuthSession = {
    userId: user.id,
    username: user.username,
    fullName: user.fullName,
    role: user.role,
    loggedInAt: now,
  };

  const nextDb = appendAuditLog(
    { ...db, users: updatedUsers },
    session,
    'Auth',
    'LOG_MASUK',
    `${user.fullName} (${user.role}) telah log masuk ke sistem.`,
  );

  return { db: nextDb, session };
}

export function createStaffUser(
  db: MtmsDatabase,
  session: AuthSession | null,
  payload: {
    username: string;
    fullName: string;
    role: UserRole;
    mmcOrRegistrationNo?: string;
    password: string;
  },
): MtmsDatabase {
  const cleanUsername = payload.username.trim();
  if (!cleanUsername || !payload.fullName.trim() || !payload.password) {
    throw new Error('Sila lengkapkan nama pengguna, nama penuh, dan kata laluan.');
  }
  if (
    db.users.some(
      (u) => u.username.toLowerCase() === cleanUsername.toLowerCase(),
    )
  ) {
    throw new Error(`Nama pengguna "${cleanUsername}" telah wujud.`);
  }

  const now = new Date().toISOString();
  const newUser: StaffUser = {
    id: generateId('usr'),
    username: cleanUsername,
    fullName: payload.fullName.trim(),
    role: payload.role,
    mmcOrRegistrationNo: payload.mmcOrRegistrationNo?.trim() || '',
    passwordHash: hashPassword(payload.password, generateId('slt')),
    active: true,
    createdAt: now,
    updatedAt: now,
  };

  return appendAuditLog(
    { ...db, users: [...db.users, newUser] },
    session,
    'Tetapan',
    'CIPTA_PENGGUNA',
    `Akaun staf baru didaftarkan: ${newUser.fullName} (${newUser.username} · ${newUser.role}).`,
  );
}

export function updateStaffUser(
  db: MtmsDatabase,
  session: AuthSession | null,
  userId: string,
  updates: {
    fullName: string;
    role: UserRole;
    mmcOrRegistrationNo?: string;
    active: boolean;
    newPassword?: string;
  },
): MtmsDatabase {
  const target = db.users.find((u) => u.id === userId);
  if (!target) throw new Error('Pengguna tidak ditemui.');

  if (target.username === 'admin' && !updates.active) {
    throw new Error('Akaun Admin utama tidak boleh dinyahaktifkan.');
  }

  const now = new Date().toISOString();
  const updatedUsers = db.users.map((u) => {
    if (u.id !== userId) return u;
    return {
      ...u,
      fullName: updates.fullName.trim(),
      role: updates.role,
      mmcOrRegistrationNo: updates.mmcOrRegistrationNo?.trim() || '',
      active: updates.active,
      passwordHash: updates.newPassword
        ? hashPassword(updates.newPassword, generateId('slt'))
        : u.passwordHash,
      updatedAt: now,
    };
  });

  return appendAuditLog(
    { ...db, users: updatedUsers },
    session,
    'Tetapan',
    'KEMASKINI_PENGGUNA',
    `Profil staf dikemaskini: ${updates.fullName} (${target.username} · ${updates.role} · ${updates.active ? 'Aktif' : 'Tidak Aktif'})${updates.newPassword ? ' + Kata laluan ditetapkan semula' : ''}.`,
  );
}
