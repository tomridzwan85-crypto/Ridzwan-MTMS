import type { ClinicalUserRole, UserRole } from '../types/auth.ts';

export const PASSWORD_MIN_LENGTH = 6;
export const PASSWORD_MAX_LENGTH = 12;

export interface PasswordPolicyCheck {
  minLengthMet: boolean;
  maxLengthMet: boolean;
  lengthMet: boolean;
  hasUppercase: boolean;
  hasSpecialChar: boolean;
  hasNoSpaces: boolean;
  isValid: boolean;
  errorMessage: string | null;
}

export function evaluatePasswordPolicy(password: string): PasswordPolicyCheck {
  const len = password.length;
  const minLengthMet = len >= PASSWORD_MIN_LENGTH;
  const maxLengthMet = len > 0 && len <= PASSWORD_MAX_LENGTH;
  const lengthMet = minLengthMet && maxLengthMet;
  const hasUppercase = /[A-Z]/.test(password);
  const hasSpecialChar = /[^A-Za-z0-9\s]/.test(password);
  const hasNoSpaces = len > 0 && !/\s/.test(password);

  const isValid = lengthMet && hasUppercase && hasSpecialChar && hasNoSpaces;

  let errorMessage: string | null = null;
  if (!len) {
    errorMessage = 'Kata laluan wajib diisi.';
  } else if (!hasNoSpaces) {
    errorMessage = 'Kata laluan tidak boleh mengandungi ruang kosong.';
  } else if (!minLengthMet || !maxLengthMet) {
    errorMessage =
      'Kata laluan mestilah antara 6 hingga 12 aksara (minimum 6, maksimum 12).';
  } else if (!hasUppercase) {
    errorMessage =
      'Kata laluan mesti mengandungi sekurang-kurangnya 1 huruf besar (A–Z).';
  } else if (!hasSpecialChar) {
    errorMessage =
      'Kata laluan mesti mengandungi sekurang-kurangnya 1 aksara khas (cth: @, #, !, $).';
  }

  return {
    minLengthMet,
    maxLengthMet,
    lengthMet,
    hasUppercase,
    hasSpecialChar,
    hasNoSpaces,
    isValid,
    errorMessage,
  };
}

export interface RegistrationFieldSpec {
  label: string;
  shortLabel: string;
  placeholder: string;
  helperText: string;
}

export function getRegistrationFieldSpec(
  role: UserRole | ClinicalUserRole,
): RegistrationFieldSpec {
  switch (role) {
    case 'Pegawai Perubatan':
      return {
        label: 'Nombor Pendaftaran Pegawai Perubatan (MMC)',
        shortLabel: 'No. Pendaftaran Pegawai Perubatan',
        placeholder: 'cth: MMC-64219',
        helperText:
          'Masukkan nombor pendaftaran Majlis Perubatan Malaysia (MMC) atau no. daftar Pegawai Perubatan yang sah.',
      };
    case 'Pegawai Farmasi':
      return {
        label: 'No. Daftar Pegawai Farmasi (LFM)',
        shortLabel: 'No. Daftar Pegawai Farmasi',
        placeholder: 'cth: LFM-11842',
        helperText:
          'Masukkan nombor pendaftaran Lembaga Farmasi Malaysia (LFM) / lesen racun yang berdaftar.',
      };
    case 'PPP / Jururawat':
      return {
        label: 'No. Daftar Penolong Pegawai Perubatan (LPP / LJM)',
        shortLabel: 'No. Daftar Penolong Pegawai Perubatan',
        placeholder: 'cth: PPP-39201',
        helperText:
          'Masukkan nombor pendaftaran Lembaga Pembantu Perubatan Malaysia atau Lembaga Jururawat Malaysia.',
      };
    default:
      return {
        label: 'No. Pendaftaran / Kod Staf',
        shortLabel: 'No. Pendaftaran Staf',
        placeholder: 'cth: KKM-ADMIN-001',
        helperText: 'Kod pengesahan rasmi staf fasiliti kesihatan.',
      };
  }
}

export function normalizeUsername(username: string): string {
  return username.trim().toLowerCase();
}

export function validateUsernameFormat(username: string): string | null {
  const clean = username.trim();
  if (clean.length < 4 || clean.length > 32) {
    return 'Nama pengguna mestilah antara 4 hingga 32 aksara.';
  }
  if (!/^[a-zA-Z0-9._-]+$/.test(clean)) {
    return 'Nama pengguna hanya dibenarkan huruf, nombor, titik (.), garis bawah (_), atau sempang (-).';
  }
  return null;
}
