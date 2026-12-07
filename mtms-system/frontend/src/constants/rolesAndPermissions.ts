import type { UserRole } from '../types';

export const USER_ROLES: UserRole[] = [
  'Admin',
  'Pegawai Perubatan',
  'Pegawai Farmasi',
  'PPP / Jururawat',
];

export interface RolePermissions {
  canAccessSettings: boolean;
  canManageUsers: boolean;
  canRegisterPatient: boolean;
  canDeletePatient: boolean;
  canDispenseDot: boolean;
  canOverrideMissedDose: boolean;
  canApproveDbb: boolean;
  canApproveDbbBypass: boolean;
  canDispenseDbb: boolean;
  canAddLedgerStockIn: boolean;
  canAmendLedger: boolean;
  canDoDailyReconciliation: boolean;
  canRecordClinicalScreening: boolean;
  canOverrideLftStatus: boolean;
  canManageReportsAndIncidents: boolean;
}

export const ROLE_PERMISSIONS: Record<UserRole, RolePermissions> = {
  Admin: {
    canAccessSettings: true,
    canManageUsers: true,
    canRegisterPatient: true,
    canDeletePatient: true,
    canDispenseDot: true,
    canOverrideMissedDose: true,
    canApproveDbb: true,
    canApproveDbbBypass: false,
    canDispenseDbb: true,
    canAddLedgerStockIn: true,
    canAmendLedger: true,
    canDoDailyReconciliation: true,
    canRecordClinicalScreening: true,
    canOverrideLftStatus: true,
    canManageReportsAndIncidents: true,
  },
  'Pegawai Perubatan': {
    canAccessSettings: false,
    canManageUsers: false,
    canRegisterPatient: true,
    canDeletePatient: true,
    canDispenseDot: true,
    canOverrideMissedDose: true,
    canApproveDbb: true,
    canApproveDbbBypass: false,
    canDispenseDbb: false,
    canAddLedgerStockIn: false,
    canAmendLedger: false,
    canDoDailyReconciliation: false,
    canRecordClinicalScreening: true,
    canOverrideLftStatus: true,
    canManageReportsAndIncidents: true,
  },
  'Pegawai Farmasi': {
    canAccessSettings: false,
    canManageUsers: false,
    canRegisterPatient: false,
    canDeletePatient: false,
    canDispenseDot: true,
    canOverrideMissedDose: false,
    canApproveDbb: false,
    canApproveDbbBypass: true,
    canDispenseDbb: true,
    canAddLedgerStockIn: true,
    canAmendLedger: true,
    canDoDailyReconciliation: true,
    canRecordClinicalScreening: false,
    canOverrideLftStatus: false,
    canManageReportsAndIncidents: true,
  },
  'PPP / Jururawat': {
    canAccessSettings: false,
    canManageUsers: false,
    canRegisterPatient: true,
    canDeletePatient: false,
    canDispenseDot: true,
    canOverrideMissedDose: false,
    canApproveDbb: false,
    canApproveDbbBypass: false,
    canDispenseDbb: true,
    canAddLedgerStockIn: false,
    canAmendLedger: false,
    canDoDailyReconciliation: true,
    canRecordClinicalScreening: true,
    canOverrideLftStatus: false,
    canManageReportsAndIncidents: true,
  },
};

export function isDoctorOrAdmin(role?: UserRole): boolean {
  return role === 'Pegawai Perubatan' || role === 'Admin';
}

export function isPharmacyOrAdmin(role?: UserRole): boolean {
  return role === 'Pegawai Farmasi' || role === 'Admin';
}

export function isPharmacist(role?: UserRole): boolean {
  return role === 'Pegawai Farmasi';
}
