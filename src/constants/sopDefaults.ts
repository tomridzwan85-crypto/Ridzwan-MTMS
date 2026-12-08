import type { FacilitySettings, SopConfig } from '../types/index.ts';

export const DB_STORAGE_KEY = 'mtms_db_v1';
export const SESSION_STORAGE_KEY = 'mtms_session_v1';

export const DBB_MIN_BOTTLES = 1;
export const DBB_MAX_BOTTLES = 6;
export const DBB_INITIAL_QUALIFYING_DAYS = 90;
export const DBB_INITIAL_MIN_NEGATIVE_URINES = 3;
export const DBB_STEP_DAYS = 30;
export const DBB_STEP_MIN_NEGATIVE_URINES = 1;

export const DEFAULT_FACILITY_SETTINGS: FacilitySettings = {
  facilityName: 'Klinik Kesihatan Bandar Melaka',
  facilityCode: 'KKM-MLK-001',
  address: 'Jalan Tun Sri Lanang, 75100 Melaka',
  phone: '06-282 1400',
  email: 'kkbmelaka@moh.gov.my',
  pkdName: 'Pejabat Kesihatan Daerah Melaka Tengah',
  jknName: 'Jabatan Kesihatan Negeri Melaka',
  headOfFacility: 'Dr. Noraini binti Mohd Daud (Pakar Perubatan Keluarga)',
  supervisingPharmacist: 'Khairul Anwar bin Salleh (Pegawai Farmasi U44)',
  supervisingMedicalOfficer: 'Dr. Ahmad Zikri bin Razak (Pegawai Perubatan UD52)',
  officialStampText: 'KLINIK RAWATAN TERAPI GANTIAN METHADONE · KK BANDAR MELAKA',
  operatingHours: 'Isnin – Ahad: 07:30 PG – 02:00 PTG (Termasuk Hari Kelepasan Am)',
  emergencyContact: 'Pusat Racun Negara: 1-800-88-8099 / 04-657 0099',
  updatedAt: new Date().toISOString(),
};

export const DEFAULT_SOP_CONFIG: SopConfig = {
  prescriptionValidityDays: 90,
  ekgThresholdMg: 100,
  maxWeeklyTitrationMg: 20,
  minDotDilutionMl: 30,
  methadoneStrengthMgPerMl: 5,
  lftUpperBounds: {
    alt: 40,
    ast: 40,
    alp: 120,
    totalBilirubin: 21,
  },
  updatedAt: new Date().toISOString(),
};

export const MALAY_MONTHS = [
  'Januari',
  'Februari',
  'Mac',
  'April',
  'Mei',
  'Jun',
  'Julai',
  'Ogos',
  'September',
  'Oktober',
  'November',
  'Disember',
];
