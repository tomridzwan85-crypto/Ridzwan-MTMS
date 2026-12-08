export interface FacilitySettings {
  facilityName: string;
  facilityCode: string;
  address: string;
  phone: string;
  email?: string;
  pkdName?: string;
  jknName?: string;
  headOfFacility?: string;
  supervisingPharmacist?: string;
  supervisingMedicalOfficer?: string;
  officialStampText?: string;
  operatingHours?: string;
  emergencyContact?: string;
  updatedAt: string;
}

export interface LftUpperBounds {
  alt: number;
  ast: number;
  alp: number;
  totalBilirubin: number;
}

export interface SopConfig {
  prescriptionValidityDays: number;
  ekgThresholdMg: number;
  maxWeeklyTitrationMg: number;
  minDotDilutionMl: number;
  methadoneStrengthMgPerMl: number;
  lftUpperBounds: LftUpperBounds;
  updatedAt: string;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  userId: string;
  userName: string;
  role: string;
  action: string;
  module:
    | 'Auth'
    | 'Tetapan'
    | 'Pesakit'
    | 'DOT'
    | 'DBB'
    | 'Lejar'
    | 'Saringan'
    | 'Laporan'
    | 'Rujukan'
    | 'Sistem';
  details: string;
}

export type AdminReferralCategory =
  | 'Akses & Kata Laluan'
  | 'Konfigurasi SOP & Had Dos'
  | 'Pembetulan Lejar & Stok'
  | 'Rekod Pesakit & DBB'
  | 'Teknikal & Sandaran';

export interface AdminReferralTicket {
  id: string;
  createdAt: string;
  reportedByName: string;
  reportedByRole: string;
  category: AdminReferralCategory;
  module: string;
  description: string;
  status: 'Menunggu Admin' | 'Selesai';
  adminAdjustmentNote?: string;
  resolvedBy?: string;
  resolvedAt?: string;
}

