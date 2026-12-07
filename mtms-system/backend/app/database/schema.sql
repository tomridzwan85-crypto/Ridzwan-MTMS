PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('Admin', 'Pegawai Perubatan', 'Pegawai Farmasi', 'PPP / Jururawat')),
  mmc_or_reg_no TEXT,
  password_hash TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  last_login_at TEXT
);

CREATE TABLE IF NOT EXISTS facility_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  facility_name TEXT NOT NULL,
  facility_code TEXT NOT NULL,
  address TEXT NOT NULL,
  phone TEXT NOT NULL,
  pkd_name TEXT,
  jkn_name TEXT,
  sop_config_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS patients (
  id TEXT PRIMARY KEY,
  methadone_id TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  ic_number TEXT NOT NULL,
  dob TEXT NOT NULL,
  gender TEXT DEFAULT 'Lelaki',
  phone TEXT,
  address TEXT,
  emergency_contact_name TEXT,
  emergency_contact_phone TEXT,
  start_date TEXT NOT NULL,
  phase TEXT NOT NULL CHECK (phase IN ('Induksi', 'Pentitratan', 'Pengekalan')),
  status TEXT NOT NULL CHECK (status IN ('Aktif', 'Tamat', 'Digantung', 'Berpindah', 'Meninggal Dunia')),
  default_regimen TEXT NOT NULL DEFAULT 'DOT' CHECK (default_regimen IN ('DOT', 'DOT & DBB (1-6 Botol)', 'Split Dose', 'Request Due to TCA other agency')),
  split_morning_mg REAL,
  dsm5_confirmed INTEGER NOT NULL DEFAULT 1,
  consent_signed INTEGER NOT NULL DEFAULT 1,
  parent_guardian_consent INTEGER DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS prescriptions (
  id TEXT PRIMARY KEY,
  patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  dose_mg REAL NOT NULL CHECK (dose_mg > 0),
  prescribed_date TEXT NOT NULL,
  expiry_date TEXT NOT NULL,
  prescribed_by TEXT NOT NULL,
  notes TEXT,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at TEXT,
  updated_at TEXT
);

CREATE TABLE IF NOT EXISTS dbb_assessments (
  patient_id TEXT PRIMARY KEY REFERENCES patients(id) ON DELETE CASCADE,
  eligible INTEGER NOT NULL DEFAULT 0 CHECK (eligible IN (0, 1)),
  max_days_allowed INTEGER NOT NULL DEFAULT 3 CHECK (max_days_allowed >= 1),
  category TEXT NOT NULL,
  team_extension_note TEXT,
  supporting_doc_ref TEXT,
  contract_signed INTEGER NOT NULL DEFAULT 0 CHECK (contract_signed IN (0, 1)),
  contract_signed_date TEXT,
  checklist_json TEXT NOT NULL,
  approved_by TEXT,
  approved_at TEXT
);

CREATE TABLE IF NOT EXISTS dispensing_records (
  id TEXT PRIMARY KEY,
  patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  prescription_id TEXT REFERENCES prescriptions(id) ON DELETE SET NULL,
  dispensing_type TEXT NOT NULL CHECK (dispensing_type IN ('DOT', 'DBB')),
  regimen_category TEXT NOT NULL DEFAULT 'DOT' CHECK (regimen_category IN ('DOT', 'DOT & DBB (1-6 Botol)', 'Split Dose', 'Request Due to TCA other agency')),
  mode TEXT,
  dose_mg REAL NOT NULL CHECK (dose_mg > 0),
  volume_ml REAL NOT NULL CHECK (volume_ml > 0),
  dilution_ml REAL NOT NULL DEFAULT 0 CHECK (dilution_ml >= 0),
  is_dilution_exempt INTEGER NOT NULL DEFAULT 0 CHECK (is_dilution_exempt IN (0, 1)),
  bottle_count INTEGER NOT NULL DEFAULT 1 CHECK (bottle_count >= 1),
  days_supply INTEGER NOT NULL DEFAULT 1 CHECK (days_supply >= 1),
  coverage_start_date TEXT NOT NULL,
  coverage_end_date TEXT NOT NULL,
  dispensed_date TEXT NOT NULL,
  dispensed_at TEXT NOT NULL,
  dispensed_by TEXT NOT NULL,
  notes TEXT,
  missed_days_at_dispense INTEGER NOT NULL DEFAULT 0 CHECK (missed_days_at_dispense >= 0),
  override_used INTEGER NOT NULL DEFAULT 0 CHECK (override_used IN (0, 1)),
  override_by TEXT,
  override_reason TEXT,
  is_sahur_dbb INTEGER NOT NULL DEFAULT 0 CHECK (is_sahur_dbb IN (0, 1)),
  split_morning_dose_mg REAL,
  split_evening_dose_mg REAL,
  tca_agency_name TEXT,
  tca_appointment_date TEXT,
  tca_reference_no TEXT
);

CREATE TABLE IF NOT EXISTS psychotropic_ledger (
  id TEXT PRIMARY KEY,
  entry_type TEXT NOT NULL CHECK (entry_type IN ('MASUK', 'KELUAR')),
  entry_date TEXT NOT NULL,
  entry_time TEXT NOT NULL,
  volume_ml REAL NOT NULL,
  strength_mg REAL NOT NULL,
  balance_after_ml REAL NOT NULL,
  reference_no TEXT NOT NULL,
  batch_no TEXT,
  expiry_date TEXT,
  patient_id TEXT REFERENCES patients(id),
  dispensing_record_id TEXT REFERENCES dispensing_records(id),
  recorded_by TEXT NOT NULL,
  notes TEXT,
  amendment_note_json TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS daily_reconciliations (
  id TEXT PRIMARY KEY,
  reconciliation_date TEXT NOT NULL UNIQUE,
  system_balance_ml REAL NOT NULL,
  physical_balance_ml REAL NOT NULL,
  variance_ml REAL NOT NULL,
  variance_reason TEXT,
  verified_by TEXT NOT NULL,
  verified_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS urine_tests (
  id TEXT PRIMARY KEY,
  patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  test_date TEXT NOT NULL,
  schedule_type TEXT NOT NULL,
  strips_json TEXT NOT NULL,
  summary TEXT NOT NULL,
  staff_name TEXT NOT NULL,
  notes TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS lab_screenings (
  id TEXT PRIMARY KEY,
  patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  test_date TEXT NOT NULL,
  lft_json TEXT NOT NULL,
  lft_status TEXT NOT NULL,
  lft_auto_status TEXT NOT NULL,
  lft_manual_override INTEGER NOT NULL DEFAULT 0,
  lft_override_reason TEXT,
  lft_override_by TEXT,
  is_yearly_screening INTEGER NOT NULL DEFAULT 0,
  next_yearly_due_date TEXT,
  hiv_status TEXT NOT NULL,
  hep_b_status TEXT NOT NULL,
  hep_c_status TEXT NOT NULL,
  tb_xray_status TEXT NOT NULL,
  tb_symptoms_json TEXT NOT NULL,
  infectious_monitoring_note TEXT,
  recorded_by TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ekg_records (
  id TEXT PRIMARY KEY,
  patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  test_date TEXT NOT NULL,
  qtc_ms REAL NOT NULL,
  interpretation TEXT NOT NULL,
  notes TEXT,
  recorded_by TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS clinical_assessments (
  id TEXT PRIMARY KEY,
  patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  visit_date TEXT NOT NULL,
  clinician_name TEXT NOT NULL,
  treatment_week INTEGER NOT NULL,
  current_phase TEXT NOT NULL,
  suggested_phase TEXT NOT NULL,
  oti_score REAL,
  whoqol_score REAL,
  clinical_notes TEXT NOT NULL,
  next_doctor_follow_up_date TEXT NOT NULL,
  next_urine_due_date TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS incident_reports (
  id TEXT PRIMARY KEY,
  incident_date TEXT NOT NULL,
  incident_time TEXT NOT NULL,
  category TEXT NOT NULL,
  patient_id TEXT REFERENCES patients(id),
  location TEXT NOT NULL,
  description TEXT NOT NULL,
  immediate_action TEXT NOT NULL,
  police_report_filed INTEGER NOT NULL DEFAULT 0,
  police_report_no TEXT,
  status TEXT NOT NULL,
  reported_by TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS official_document_logs (
  id TEXT PRIMARY KEY,
  doc_type TEXT NOT NULL,
  patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  details TEXT NOT NULL,
  issued_by TEXT NOT NULL,
  issued_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  timestamp TEXT NOT NULL,
  user_id TEXT NOT NULL,
  user_name TEXT NOT NULL,
  role TEXT NOT NULL,
  action TEXT NOT NULL,
  module TEXT NOT NULL,
  details TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_patients_status ON patients(status);
CREATE INDEX IF NOT EXISTS idx_patients_ic ON patients(ic_number);
CREATE INDEX IF NOT EXISTS idx_prescriptions_patient_active ON prescriptions(patient_id, is_active);
CREATE INDEX IF NOT EXISTS idx_dispensing_patient_date ON dispensing_records(patient_id, dispensed_date);
CREATE INDEX IF NOT EXISTS idx_dispensing_date ON dispensing_records(dispensed_date);
CREATE INDEX IF NOT EXISTS idx_dispensing_regimen ON dispensing_records(regimen_category);
CREATE INDEX IF NOT EXISTS idx_ledger_date ON psychotropic_ledger(entry_date);
CREATE INDEX IF NOT EXISTS idx_urine_patient_date ON urine_tests(patient_id, test_date);
CREATE INDEX IF NOT EXISTS idx_lab_patient_date ON lab_screenings(patient_id, test_date);
CREATE INDEX IF NOT EXISTS idx_audit_timestamp ON audit_logs(timestamp);
