export type UserRole =
  | 'Admin'
  | 'Pegawai Perubatan'
  | 'Pegawai Farmasi'
  | 'PPP / Jururawat';

export interface StaffUser {
  id: string;
  username: string;
  fullName: string;
  role: UserRole;
  mmcOrRegistrationNo?: string;
  passwordHash: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
  lastLoginAt?: string;
}

export interface AuthSession {
  userId: string;
  username: string;
  fullName: string;
  role: UserRole;
  loggedInAt: string;
}
