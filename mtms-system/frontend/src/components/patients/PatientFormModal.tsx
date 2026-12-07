import React, { useEffect, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { useAppContext } from '../../context/AppContext';
import { useAuth } from '../../hooks/useAuth';
import { useFacilitySettings } from '../../hooks/useFacilitySettings';
import {
  generateNextMethadoneId,
  generateNextPrescriptionSerial,
  resolvePatientFileNo,
  resolvePrescriptionSerialNo,
} from '../../services/patientService';
import type {
  Patient,
  PatientStatus,
  RegimenCategory,
  TreatmentPhase,
} from '../../types';
import {
  addDaysToIsoDate,
  calculateAgeYears,
  getTodayIsoDate,
} from '../../utils/dateFormatters';

interface PatientFormModalProps {
  open: boolean;
  editingPatient?: Patient | null;
  onClose: () => void;
  onSubmit: (data: {
    id?: string;
    methadoneId: string;
    fileNo: string;
    fullName: string;
    icNumber: string;
    dob: string;
    gender: 'Lelaki' | 'Perempuan';
    phone: string;
    address: string;
    emergencyContactName: string;
    emergencyContactPhone: string;
    startDate: string;
    phase: TreatmentPhase;
    status: PatientStatus;
    defaultRegimen: RegimenCategory;
    splitMorningMg?: number;
    dbbCycleBottles?: number;
    dbbPickupAnchorDate?: string;
    dsm5Confirmed: boolean;
    consentSigned: boolean;
    parentGuardianConsent: boolean;
    prescriptionSerialNo: string;
    doseMg: number;
    prescribedDate: string;
    expiryDate: string;
    prescribedBy: string;
    prescriptionNotes?: string;
  }) => void;
}

export const PatientFormModal: React.FC<PatientFormModalProps> = ({
  open,
  editingPatient,
  onClose,
  onSubmit,
}) => {
  const { db } = useAppContext();
  const { session } = useAuth();
  const { sopConfig } = useFacilitySettings();

  const [methadoneId, setMethadoneId] = useState('');
  const [fileNo, setFileNo] = useState('');
  const [fullName, setFullName] = useState('');
  const [icNumber, setIcNumber] = useState('');
  const [dob, setDob] = useState('1985-01-01');
  const [gender, setGender] = useState<'Lelaki' | 'Perempuan'>('Lelaki');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [emergencyContactName, setEmergencyContactName] = useState('');
  const [emergencyContactPhone, setEmergencyContactPhone] = useState('');
  const [startDate, setStartDate] = useState(getTodayIsoDate());
  const [phase, setPhase] = useState<TreatmentPhase>('Induksi');
  const [status, setStatus] = useState<PatientStatus>('Aktif');
  const [defaultRegimen, setDefaultRegimen] = useState<RegimenCategory>('DOT');
  const [splitMorningMg, setSplitMorningMg] = useState<number>(15);
  const [dbbCycleBottles, setDbbCycleBottles] = useState<number>(2);
  const [dbbPickupAnchorDate, setDbbPickupAnchorDate] = useState<string>(
    getTodayIsoDate(),
  );
  const [dsm5Confirmed, setDsm5Confirmed] = useState(true);
  const [consentSigned, setConsentSigned] = useState(true);
  const [parentGuardianConsent, setParentGuardianConsent] = useState(false);
  const [prescriptionSerialNo, setPrescriptionSerialNo] = useState('');
  const [doseMg, setDoseMg] = useState(30);
  const [prescribedDate, setPrescribedDate] = useState(getTodayIsoDate());
  const [expiryDate, setExpiryDate] = useState(
    addDaysToIsoDate(getTodayIsoDate(), sopConfig.prescriptionValidityDays),
  );
  const [prescribedBy, setPrescribedBy] = useState('');
  const [prescriptionNotes, setPrescriptionNotes] = useState('');
  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (!open) return;
    setFormError('');
    if (editingPatient) {
      setMethadoneId(editingPatient.methadoneId);
      setFileNo(resolvePatientFileNo(editingPatient));
      setFullName(editingPatient.fullName);
      setIcNumber(editingPatient.icNumber);
      setDob(editingPatient.dob);
      setGender(editingPatient.gender || 'Lelaki');
      setPhone(editingPatient.phone);
      setAddress(editingPatient.address);
      setEmergencyContactName(editingPatient.emergencyContactName || '');
      setEmergencyContactPhone(editingPatient.emergencyContactPhone || '');
      setStartDate(editingPatient.startDate);
      setPhase(editingPatient.phase);
      setStatus(editingPatient.status);
      setDefaultRegimen(editingPatient.defaultRegimen || 'DOT');
      setSplitMorningMg(
        editingPatient.splitMorningMg ||
          Math.round(editingPatient.activePrescription.doseMg / 2),
      );
      setDbbCycleBottles(
        Math.min(
          6,
          Math.max(
            1,
            editingPatient.dbbCycleBottles ||
              editingPatient.dbbAssessment?.maxDaysAllowed ||
              2,
          ),
        ),
      );
      setDbbPickupAnchorDate(
        editingPatient.dbbPickupAnchorDate || editingPatient.startDate,
      );
      setDsm5Confirmed(editingPatient.dsm5Confirmed);
      setConsentSigned(editingPatient.consentSigned);
      setParentGuardianConsent(Boolean(editingPatient.parentGuardianConsent));
      setPrescriptionSerialNo(resolvePrescriptionSerialNo(editingPatient));
      setDoseMg(editingPatient.activePrescription.doseMg);
      setPrescribedDate(editingPatient.activePrescription.prescribedDate);
      setExpiryDate(editingPatient.activePrescription.expiryDate);
      setPrescribedBy(editingPatient.activePrescription.prescribedBy);
      setPrescriptionNotes(editingPatient.activePrescription.notes || '');
    } else {
      const today = getTodayIsoDate();
      const nextId = generateNextMethadoneId(db.patients);
      setMethadoneId(nextId);
      setFileNo(nextId);
      setFullName('');
      setIcNumber('');
      setDob('1988-01-01');
      setGender('Lelaki');
      setPhone('');
      setAddress('');
      setEmergencyContactName('');
      setEmergencyContactPhone('');
      setStartDate(today);
      setPhase('Induksi');
      setStatus('Aktif');
      setDefaultRegimen('DOT');
      setSplitMorningMg(15);
      setDbbCycleBottles(2);
      setDbbPickupAnchorDate(today);
      setDsm5Confirmed(true);
      setConsentSigned(true);
      setParentGuardianConsent(false);
      setPrescriptionSerialNo(generateNextPrescriptionSerial(db.patients));
      setDoseMg(30);
      setPrescribedDate(today);
      setExpiryDate(addDaysToIsoDate(today, sopConfig.prescriptionValidityDays));
      setPrescribedBy(session?.fullName || '');
      setPrescriptionNotes('');
    }
  }, [open, editingPatient, db.patients, sopConfig.prescriptionValidityDays, session?.fullName]);

  if (!open) return null;

  const age = calculateAgeYears(dob);
  const isMinor = age > 0 && age < 18;

  const handlePrescribedDateChange = (val: string) => {
    setPrescribedDate(val);
    if (val) {
      setExpiryDate(addDaysToIsoDate(val, sopConfig.prescriptionValidityDays));
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !icNumber.trim() || !dob) {
      setFormError('Sila lengkapkan Nama Penuh, No. KP/Pasport, dan Tarikh Lahir.');
      return;
    }
    if (!phone.trim() || !address.trim()) {
      setFormError('Sila lengkapkan No. Telefon dan Alamat Kediaman Semasa pesakit.');
      return;
    }
    if (!dsm5Confirmed || !consentSigned) {
      setFormError(
        'Pengesahan DSM-5 dan Kontrak Persetujuan (Lampiran 2) wajib ditandakan.',
      );
      return;
    }
    if (isMinor && !parentGuardianConsent) {
      setFormError(
        'Pesakit berumur < 18 tahun memerlukan pengesahan persetujuan ibu bapa/penjaga dan rujukan pakar.',
      );
      return;
    }
    if (!doseMg || doseMg <= 0) {
      setFormError('Dos preskripsi mestilah lebih daripada 0 mg.');
      return;
    }
    if (!prescribedBy.trim()) {
      setFormError('Sila nyatakan nama Pegawai Mempreskrib.');
      return;
    }

    if (defaultRegimen === 'Split Dose') {
      if (splitMorningMg < 5 || doseMg - splitMorningMg < 5) {
        setFormError(
          'Split Dose memerlukan sekurang-kurangnya 5 mg bagi dos pagi dan 5 mg bagi dos petang/malam.',
        );
        return;
      }
    }

    onSubmit({
      id: editingPatient?.id,
      methadoneId,
      fileNo: fileNo.trim() || methadoneId,
      fullName,
      icNumber,
      dob,
      gender,
      phone,
      address,
      emergencyContactName,
      emergencyContactPhone,
      startDate,
      phase,
      status,
      defaultRegimen,
      splitMorningMg:
        defaultRegimen === 'Split Dose' ? Number(splitMorningMg) : undefined,
      dbbCycleBottles:
        defaultRegimen === 'DOT & DBB (1-6 Botol)'
          ? Math.min(6, Math.max(1, Number(dbbCycleBottles || 2)))
          : undefined,
      dbbPickupAnchorDate:
        defaultRegimen === 'DOT & DBB (1-6 Botol)'
          ? dbbPickupAnchorDate || startDate
          : undefined,
      dsm5Confirmed,
      consentSigned,
      parentGuardianConsent,
      prescriptionSerialNo:
        prescriptionSerialNo.trim() ||
        generateNextPrescriptionSerial(db.patients),
      doseMg: Number(doseMg),
      prescribedDate,
      expiryDate,
      prescribedBy,
      prescriptionNotes,
    });
  };

  return (
    <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-xl border border-[#E2E8F0] bg-white p-6 shadow-lg">
        <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900">
              {editingPatient
                ? `Kemaskini Profil Pesakit · ${editingPatient.methadoneId}`
                : 'Daftar Pesakit Methadone Baru'}
            </h2>
            <p className="text-xs text-slate-500">
              Maklumat pendaftaran klinikal dan preskripsi aktif (SOP KKM Edisi ke-2)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup borang"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleFormSubmit} className="mt-5 space-y-5">
          {formError && (
            <div className="rounded-lg border border-rose-200 bg-[#FFF1F2] p-3 text-xs font-medium text-rose-800">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
            <div>
              <label className="block text-xs font-medium text-slate-700">
                No. ID Methadone
              </label>
              <input
                type="text"
                value={methadoneId}
                readOnly
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-slate-50 px-3 py-2 text-sm font-mono-tabular text-slate-700"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">
                No. Fail Klinik *
              </label>
              <input
                type="text"
                required
                value={fileNo}
                onChange={(e) => setFileNo(e.target.value)}
                placeholder="cth: MTM-2026-0001 / FAIL-01"
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono-tabular focus:border-[#0F766E] focus:outline-none"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700">
                Nama Penuh (Seperti dalam KP/Pasport) *
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="cth: Ahmad Faizal bin Yusof"
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-slate-700">
                No. KP / Pasport *
              </label>
              <input
                type="text"
                required
                value={icNumber}
                onChange={(e) => setIcNumber(e.target.value)}
                placeholder="cth: 840512-04-5123"
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono-tabular focus:border-[#0F766E] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Tarikh Lahir *{' '}
                <span className="font-mono-tabular text-slate-500">
                  ({age} tahun)
                </span>
              </label>
              <input
                type="date"
                required
                value={dob}
                onChange={(e) => setDob(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono-tabular focus:border-[#0F766E] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Jantina
              </label>
              <select
                value={gender}
                onChange={(e) =>
                  setGender(e.target.value as 'Lelaki' | 'Perempuan')
                }
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
              >
                <option value="Lelaki">Lelaki</option>
                <option value="Perempuan">Perempuan</option>
              </select>
            </div>
          </div>

          {isMinor && (
            <div className="rounded-lg border border-amber-200 bg-[#FFFBEB] p-3.5 text-xs text-amber-950">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#F59E0B]" />
                <div className="space-y-2">
                  <p className="font-semibold">
                    Amaran Umur &lt; 18 Tahun ({age} tahun): Memerlukan Rujukan Pakar &amp; Keizinan Penjaga
                  </p>
                  <label className="flex items-center gap-2 font-medium">
                    <input
                      type="checkbox"
                      checked={parentGuardianConsent}
                      onChange={(e) => setParentGuardianConsent(e.target.checked)}
                      className="h-4 w-4 rounded border-amber-400 text-[#0F766E]"
                    />
                    <span>
                      Persetujuan bertulis ibu bapa/penjaga sah &amp; pengesahan Pakar telah diperoleh.
                    </span>
                  </label>
                </div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">
                No. Telefon Pesakit *
              </label>
              <input
                type="text"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="cth: 012-345 6789"
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono-tabular focus:border-[#0F766E] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Alamat Kediaman Semasa *
              </label>
              <input
                type="text"
                required
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Alamat penuh kediaman"
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Nama Waris / Kenalan Kecemasan
              </label>
              <input
                type="text"
                value={emergencyContactName}
                onChange={(e) => setEmergencyContactName(e.target.value)}
                placeholder="cth: Siti Aminah binti Yusof (Isteri)"
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">
                No. Telefon Waris / Kecemasan
              </label>
              <input
                type="text"
                value={emergencyContactPhone}
                onChange={(e) => setEmergencyContactPhone(e.target.value)}
                placeholder="cth: 019-612 3340"
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono-tabular focus:border-[#0F766E] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Tarikh Mula Rawatan *
              </label>
              <input
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono-tabular focus:border-[#0F766E] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Fasa Rawatan *
              </label>
              <select
                value={phase}
                onChange={(e) => setPhase(e.target.value as TreatmentPhase)}
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
              >
                <option value="Induksi">Induksi</option>
                <option value="Pentitratan">Pentitratan</option>
                <option value="Pengekalan">Pengekalan</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Status Pendaftaran *
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as PatientStatus)}
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
              >
                <option value="Aktif">Aktif</option>
                <option value="Digantung">Digantung</option>
                <option value="Berpindah">Berpindah</option>
                <option value="Tamat">Tamat</option>
                <option value="Meninggal Dunia">Meninggal Dunia</option>
              </select>
            </div>
          </div>

          <div className="rounded-lg border border-[#E2E8F0] bg-slate-50 p-4 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-700">
              Preskripsi Methadone Aktif
            </h3>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-5">
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  No. Siri Preskripsi *
                </label>
                <input
                  type="text"
                  required
                  value={prescriptionSerialNo}
                  onChange={(e) => setPrescriptionSerialNo(e.target.value)}
                  placeholder="cth: RX-2026-0001"
                  className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm font-mono-tabular focus:border-[#0F766E] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Dos Harian (mg) *
                </label>
                <input
                  type="number"
                  min={5}
                  max={300}
                  step={5}
                  required
                  value={doseMg}
                  onChange={(e) => setDoseMg(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm font-mono-tabular focus:border-[#0F766E] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Tarikh Preskripsi *
                </label>
                <input
                  type="date"
                  required
                  value={prescribedDate}
                  onChange={(e) => handlePrescribedDateChange(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm font-mono-tabular focus:border-[#0F766E] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Tarikh Tamat (+{sopConfig.prescriptionValidityDays}h) *
                </label>
                <input
                  type="date"
                  required
                  value={expiryDate}
                  onChange={(e) => setExpiryDate(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm font-mono-tabular focus:border-[#0F766E] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Disahkan / Preskrib Oleh *
                </label>
                <input
                  type="text"
                  required
                  value={prescribedBy}
                  onChange={(e) => setPrescribedBy(e.target.value)}
                  placeholder="Nama Doktor"
                  className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Kategori Regimen Ditetapkan *
                </label>
                <select
                  value={defaultRegimen}
                  onChange={(e) => {
                    const next = e.target.value as RegimenCategory;
                    setDefaultRegimen(next);
                    if (next === 'Split Dose') {
                      setSplitMorningMg(Math.round(doseMg / 2));
                    } else if (next === 'DOT & DBB (1-6 Botol)') {
                      setDbbCycleBottles((prev) =>
                        Math.min(6, Math.max(1, prev || 2)),
                      );
                      setDbbPickupAnchorDate((prev) => prev || startDate);
                    }
                  }}
                  className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
                >
                  <option value="DOT">1. DOT (Hadir Setiap Hari di Kaunter)</option>
                  <option value="DOT & DBB (1-6 Botol)">
                    2. DOT &amp; DBB (Min 1 Botol &amp; Maks 6 Botol)
                  </option>
                  <option value="Split Dose">
                    3. Split Dose (Pagi &amp; Petang/Malam)
                  </option>
                  <option value="Request Due to TCA other agency">
                    4. Request Due to TCA Other Agency
                  </option>
                </select>
                <p className="mt-1 text-[11px] text-slate-500">
                  {defaultRegimen === 'DOT'
                    ? 'Kiraan kedatangan harian: Hadir setiap hari di kaunter.'
                    : defaultRegimen === 'DOT & DBB (1-6 Botol)'
                      ? 'Kiraan kedatangan harian: Hari DOT sahaja dikira; hari liputan DBB tidak dikira.'
                      : defaultRegimen === 'Split Dose'
                        ? 'Kiraan kedatangan harian: Hadir setiap hari untuk dos pagi & petang.'
                        : 'Kiraan kedatangan mengikut tarikh hadir/permohonan TCA agensi lain.'}
                </p>
              </div>
              {defaultRegimen === 'Split Dose' ? (
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Pembahagian Split Dose (Pagi / Petang-Malam)
                  </label>
                  <div className="mt-1 flex items-center gap-2">
                    <input
                      type="number"
                      min={5}
                      max={Math.max(5, doseMg - 5)}
                      step={5}
                      value={splitMorningMg}
                      onChange={(e) => setSplitMorningMg(Number(e.target.value))}
                      className="w-28 rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm font-mono-tabular focus:border-[#0F766E] focus:outline-none"
                    />
                    <span className="text-xs text-slate-600 font-mono-tabular">
                      mg pagi + {Math.max(0, doseMg - splitMorningMg)} mg petang
                    </span>
                  </div>
                </div>
              ) : defaultRegimen === 'DOT & DBB (1-6 Botol)' ? (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Bil. Botol DBB / Kitaran *
                    </label>
                    <select
                      value={dbbCycleBottles}
                      onChange={(e) => setDbbCycleBottles(Number(e.target.value))}
                      className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm font-mono-tabular focus:border-[#0F766E] focus:outline-none"
                    >
                      {[1, 2, 3, 4, 5, 6].map((n) => (
                        <option key={n} value={n}>
                          {n} Botol DBB (DOT setiap {n + 1}h)
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Tarikh Mula Kitaran DOT *
                    </label>
                    <input
                      type="date"
                      value={dbbPickupAnchorDate}
                      onChange={(e) => setDbbPickupAnchorDate(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm font-mono-tabular focus:border-[#0F766E] focus:outline-none"
                    />
                  </div>
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Catatan Preskripsi (Pilihan)
                  </label>
                  <input
                    type="text"
                    value={prescriptionNotes}
                    onChange={(e) => setPrescriptionNotes(e.target.value)}
                    placeholder="cth: Pentitratan berperingkat mengikut toleransi klinikal"
                    className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
                  />
                </div>
              )}
            </div>
            {(defaultRegimen === 'Split Dose' ||
              defaultRegimen === 'DOT & DBB (1-6 Botol)') && (
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Catatan Preskripsi (Pilihan)
                </label>
                <input
                  type="text"
                  value={prescriptionNotes}
                  onChange={(e) => setPrescriptionNotes(e.target.value)}
                  placeholder={
                    defaultRegimen === 'Split Dose'
                      ? 'cth: Split dose pagi di kaunter + petang bawa balik'
                      : 'cth: Regimen DOT + DBB mengikut kitaran botol diluluskan'
                  }
                  className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
                />
              </div>
            )}
            {doseMg > sopConfig.ekgThresholdMg && (
              <p className="text-xs font-medium text-indigo-700">
                Nota Klinikal: Dos melebihi {sopConfig.ekgThresholdMg} mg — Pesakit ini ditandakan sebagai Wajib EKG Tahunan.
              </p>
            )}
          </div>

          <div className="space-y-2 rounded-lg border border-[#E2E8F0] p-4">
            <label className="flex items-center gap-2.5 text-xs font-medium text-slate-800">
              <input
                type="checkbox"
                checked={dsm5Confirmed}
                onChange={(e) => setDsm5Confirmed(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-[#0F766E]"
              />
              <span>
                Pengesahan Kriteria DSM-5 Opioid Use Disorder telah disahkan oleh Pegawai Perubatan.
              </span>
            </label>
            <label className="flex items-center gap-2.5 text-xs font-medium text-slate-800">
              <input
                type="checkbox"
                checked={consentSigned}
                onChange={(e) => setConsentSigned(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-[#0F766E]"
              />
              <span>
                Kontrak Persetujuan Rawatan (Lampiran 2) telah ditandatangani oleh pesakit.
              </span>
            </label>
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-[#E2E8F0] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="submit"
              className="whitespace-nowrap rounded-lg bg-[#0F766E] px-5 py-2 text-sm font-medium text-white hover:bg-[#115E59]"
            >
              {editingPatient ? 'Simpan Perubahan' : 'Daftar Pesakit'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
