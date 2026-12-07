export type UserRole =
  | 'Admin'
  | 'Pegawai Perubatan'
  | 'Pegawai Farmasi'
  | 'PPP / Jururawat';

export type ClinicalUserRole = Exclude<UserRole, 'Admin'>;

export const CLINICAL_USER_ROLES: ClinicalUserRole[] = [
  'Pegawai Perubatan',
  'Pegawai Farmasi',
  'PPP / Jururawat',
];

export interface StaffUser {
  id: string;
  username: string;
  fullName: string;
  role: UserRole;
  mmcOrRegistrationNo?: string;
  medicalOfficerRegNo?: string;
  pharmacistRegNo?: string;
  assistantMedicalOfficerRegNo?: string;
  passwordHash: string;
  pendingPassword?: string;
  credentialsLocked?: boolean;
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

export type AccountRequestType =
  | 'registration'
  | 'reset_password'
  | 'reset_username'
  | 'reset_both';

export type AccountRequestStatus =
  | 'Menunggu Kelulusan'
  | 'Diluluskan'
  | 'Ditolak';

export interface StaffAccountRequest {
  id: string;
  requestCode: string;
  requestType: AccountRequestType;
  status: AccountRequestStatus;
  submittedAt: string;
  fullName: string;
  role: ClinicalUserRole;
  registrationNo: string;
  registrationLabel: string;
  medicalOfficerRegNo?: string;
  pharmacistRegNo?: string;
  assistantMedicalOfficerRegNo?: string;
  requestedUsername?: string;
  targetUserId?: string;
  currentUsername?: string;
  proposedUsername?: string;
  pendingPasswordHash?: string;
  hasProposedPassword?: boolean;
  reasonNotes?: string;
  resolvedAt?: string;
  resolvedBy?: string;
  adminNote?: string;
}
