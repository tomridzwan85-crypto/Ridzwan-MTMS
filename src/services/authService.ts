import type { AuthSession, MtmsDatabase, StaffUser, UserRole } from '../types';
import { evaluatePasswordPolicy } from '../utils/passwordPolicy';
import { apiClient } from './apiClient';
import { appendAuditLog } from './auditService';
import { generateId } from './storageService';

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
  const pwCheck = evaluatePasswordPolicy(payload.password.trim());
  if (!pwCheck.isValid) {
    throw new Error(pwCheck.errorMessage || 'Kata laluan tidak mematuhi polisi.');
  }
  if (cleanUsername.toLowerCase() === 'admin') {
    throw new Error(
      'Nama pengguna "admin" dikhaskan secara kekal untuk Pentadbir Utama.',
    );
  }
  if (
    db.users.some(
      (u) => u.username.toLowerCase() === cleanUsername.toLowerCase(),
    )
  ) {
    throw new Error(`Nama pengguna "${cleanUsername}" telah wujud.`);
  }

  const now = new Date().toISOString();
  const cleanReg = payload.mmcOrRegistrationNo?.trim() || '';
  const newUser: StaffUser = {
    id: generateId('usr'),
    username: cleanUsername,
    fullName: payload.fullName.trim(),
    role: payload.role,
    mmcOrRegistrationNo: cleanReg,
    medicalOfficerRegNo:
      payload.role === 'Pegawai Perubatan' ? cleanReg : undefined,
    pharmacistRegNo: payload.role === 'Pegawai Farmasi' ? cleanReg : undefined,
    assistantMedicalOfficerRegNo:
      payload.role === 'PPP / Jururawat' ? cleanReg : undefined,
    passwordHash: '',
    pendingPassword: payload.password.trim(),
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

  const isPrimaryLockedAdmin =
    target.id === 'usr_admin_primary' ||
    target.username.toLowerCase() === 'admin' ||
    Boolean(target.credentialsLocked);

  if (isPrimaryLockedAdmin) {
    if (updates.newPassword && updates.newPassword.trim().length > 0) {
      throw new Error(
        'Username dan kata laluan akaun Admin utama dikunci secara kekal dan tidak boleh diubah.',
      );
    }
    if (updates.role !== 'Admin' || !updates.active) {
      throw new Error(
        'Peranan dan status aktif akaun Admin utama tidak boleh diubah.',
      );
    }
  }
  if (updates.newPassword && updates.newPassword.trim().length > 0) {
    const pwCheck = evaluatePasswordPolicy(updates.newPassword.trim());
    if (!pwCheck.isValid) {
      throw new Error(
        pwCheck.errorMessage || 'Kata laluan baru tidak mematuhi polisi.',
      );
    }
  }

  const now = new Date().toISOString();
  const cleanReg = updates.mmcOrRegistrationNo?.trim() || '';
  const updatedUsers = db.users.map((u) => {
    if (u.id !== userId) return u;
    return {
      ...u,
      fullName: updates.fullName.trim(),
      role: updates.role,
      mmcOrRegistrationNo: cleanReg,
      medicalOfficerRegNo:
        updates.role === 'Pegawai Perubatan' ? cleanReg : u.medicalOfficerRegNo,
      pharmacistRegNo:
        updates.role === 'Pegawai Farmasi' ? cleanReg : u.pharmacistRegNo,
      assistantMedicalOfficerRegNo:
        updates.role === 'PPP / Jururawat'
          ? cleanReg
          : u.assistantMedicalOfficerRegNo,
      active: updates.active,
      pendingPassword: updates.newPassword?.trim() || undefined,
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

export async function verifyStaffCredentialsViaServer(
  userIdOrUsername: string,
  password: string,
  requiredRoles?: UserRole[],
): Promise<{
  id: string;
  username: string;
  fullName: string;
  role: UserRole;
  mmcOrRegistrationNo?: string;
}> {
  const res = await apiClient.post<{
    verified: boolean;
    staff: {
      id: string;
      username: string;
      fullName: string;
      role: UserRole;
      mmcOrRegistrationNo?: string;
    };
  }>('/auth/verify-staff', {
    userIdOrUsername,
    password,
    requiredRoles,
  });

  if (!res.verified || !res.staff) {
    throw new Error('Pengesahan kelayakan staf gagal.');
  }
  return res.staff;
}
