import type {
  AuthSession,
  FacilitySettings,
  MtmsDatabase,
  SopConfig,
} from '../types';
import { appendAuditLog } from './auditService';

export function updateFacilitySettings(
  db: MtmsDatabase,
  session: AuthSession | null,
  updates: Omit<FacilitySettings, 'updatedAt'>,
): MtmsDatabase {
  const nextSettings: FacilitySettings = {
    ...updates,
    facilityName: updates.facilityName.trim(),
    facilityCode: updates.facilityCode.trim(),
    address: updates.address.trim(),
    phone: updates.phone.trim(),
    email: updates.email?.trim() || undefined,
    pkdName: updates.pkdName?.trim() || undefined,
    jknName: updates.jknName?.trim() || undefined,
    headOfFacility: updates.headOfFacility?.trim() || undefined,
    supervisingPharmacist: updates.supervisingPharmacist?.trim() || undefined,
    supervisingMedicalOfficer: updates.supervisingMedicalOfficer?.trim() || undefined,
    officialStampText: updates.officialStampText?.trim() || undefined,
    operatingHours: updates.operatingHours?.trim() || undefined,
    emergencyContact: updates.emergencyContact?.trim() || undefined,
    updatedAt: new Date().toISOString(),
  };

  return appendAuditLog(
    { ...db, facilitySettings: nextSettings },
    session,
    'Tetapan',
    'KEMASKINI_PROFIL_FASILITI',
    `Profil fasiliti dikemaskini: ${nextSettings.facilityName} (${nextSettings.facilityCode}).`,
  );
}

export function updateSopConfig(
  db: MtmsDatabase,
  session: AuthSession | null,
  updates: Omit<SopConfig, 'updatedAt'>,
): MtmsDatabase {
  const nextSop: SopConfig = {
    ...updates,
    updatedAt: new Date().toISOString(),
  };

  return appendAuditLog(
    { ...db, sopConfig: nextSop },
    session,
    'Tetapan',
    'KEMASKINI_KONFIGURASI_SOP',
    `Parameter SOP dikemaskini: Sah Preskripsi ${nextSop.prescriptionValidityDays}h, Ambang EKG ${nextSop.ekgThresholdMg}mg, Pencairan Min DOT ${nextSop.minDotDilutionMl}ml.`,
  );
}
