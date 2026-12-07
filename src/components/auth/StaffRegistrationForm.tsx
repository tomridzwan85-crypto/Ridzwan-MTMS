import React, { useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Pill,
  ShieldCheck,
  Stethoscope,
  User,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { apiClient } from '../../services/apiClient';
import { CLINICAL_USER_ROLES, type ClinicalUserRole } from '../../types/auth';
import {
  evaluatePasswordPolicy,
  getRegistrationFieldSpec,
  validateUsernameFormat,
} from '../../utils/passwordPolicy';
import { PasswordPolicyChecklist } from './PasswordPolicyChecklist';
import {
  ProfessionalRegistrationField,
  type RoleRegistrationNumbers,
} from './ProfessionalRegistrationField';

interface StaffRegistrationFormProps {
  onBackToLogin: () => void;
}

const ROLE_UI_META: Record<
  ClinicalUserRole,
  { shortTitle: string; description: string; icon: React.ReactNode }
> = {
  'Pegawai Perubatan': {
    shortTitle: 'Pegawai Perubatan (MO)',
    description:
      'Akses preskripsi dos, penilaian klinikal, kelulusan DBB, dan override LFT/EKG/dos tertinggal.',
    icon: <Stethoscope className="h-3.5 w-3.5 shrink-0" />,
  },
  'Pegawai Farmasi': {
    shortTitle: 'Pegawai Farmasi',
    description:
      'Akses kaunter pendispensan DOT/DBB, lejar psikotropik Lampiran 22, label bersiri, dan batal transaksi.',
    icon: <Pill className="h-3.5 w-3.5 shrink-0" />,
  },
  'PPP / Jururawat': {
    shortTitle: 'PPP / Jururawat',
    description:
      'Akses pendaftaran pesakit, saringan urin 5-strip/makmal, pembancuhan DOT/DBB, dan semakan stok harian.',
    icon: <UserCheck className="h-3.5 w-3.5 shrink-0" />,
  },
};

export const StaffRegistrationForm: React.FC<StaffRegistrationFormProps> = ({
  onBackToLogin,
}) => {
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState<ClinicalUserRole>('Pegawai Perubatan');
  const [regNumbersByRole, setRegNumbersByRole] =
    useState<RoleRegistrationNumbers>({
      'Pegawai Perubatan': '',
      'Pegawai Farmasi': '',
      'PPP / Jururawat': '',
    });
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [submittedCode, setSubmittedCode] = useState<string | null>(null);
  const [submittedSummary, setSubmittedSummary] = useState('');

  const activeRegistrationNo = regNumbersByRole[role] || '';
  const regSpec = getRegistrationFieldSpec(role);

  const handleRoleChange = (nextRole: ClinicalUserRole) => {
    setRole(nextRole);
    setErrorMsg('');
  };

  const handleRegistrationChange = (val: string) => {
    setRegNumbersByRole((prev) => ({
      ...prev,
      [role]: val,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (fullName.trim().length < 3) {
      setErrorMsg('Nama penuh mestilah sekurang-kurangnya 3 aksara.');
      return;
    }
    const uErr = validateUsernameFormat(username);
    if (uErr) {
      setErrorMsg(uErr);
      return;
    }
    if (activeRegistrationNo.trim().length < 3) {
      setErrorMsg(`${regSpec.label} wajib diisi dengan lengkap.`);
      return;
    }
    const pwCheck = evaluatePasswordPolicy(password);
    if (!pwCheck.isValid) {
      setErrorMsg(
        pwCheck.errorMessage || 'Kata laluan tidak mematuhi syarat keselamatan.',
      );
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg('Pengesahan kata laluan tidak sepadan.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiClient.post<{
        ok: boolean;
        requestCode: string;
        message: string;
      }>('/auth/register-request', {
        fullName: fullName.trim(),
        username: username.trim(),
        role,
        registrationNo: activeRegistrationNo.trim(),
        password,
      });

      setSubmittedCode(res.requestCode);
      setSubmittedSummary(res.message);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Gagal menghantar permohonan pendaftaran pengguna baru.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (submittedCode) {
    return (
      <div className="space-y-4">
        <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-4">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#16A34A]" />
            <div>
              <h2 className="font-display text-sm font-bold text-slate-900">
                Permohonan Pendaftaran Dihantar ke Administrator Task
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-700">
                {submittedSummary}
              </p>
              <p className="mt-2 font-mono-tabular text-xs font-semibold text-[#0F766E]">
                Kod Rujukan: {submittedCode} · Status: Menunggu Kelulusan Admin
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-lg border border-[#E2E8F0] bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
          Akaun anda (
          <span className="font-mono-tabular font-semibold text-slate-800">
            {username}
          </span>{' '}
          · {role} ·{' '}
          <span className="font-mono-tabular font-semibold text-slate-800">
            {activeRegistrationNo}
          </span>
          ) hanya boleh digunakan untuk log masuk setelah disahkan dan diluluskan oleh Pentadbir (Admin) klinik.
        </div>

        <button
          type="button"
          onClick={onBackToLogin}
          className="inline-flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-[#0F766E] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#115E59]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Kembali ke Halaman Log Masuk</span>
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
        <div className="flex items-center gap-2">
          <UserPlus className="h-4 w-4 text-[#0F766E]" />
          <div>
            <h2 className="font-display text-sm font-bold text-slate-900">
              Pendaftaran Pengguna Baru &amp; Peranan Staf
            </h2>
            <p className="text-[11px] text-slate-500">
              Permohonan akan dimasukkan ke Administrator Task untuk kelulusan.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onBackToLogin}
          className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Log Masuk</span>
        </button>
      </div>

      {errorMsg && (
        <div className="rounded-lg border border-rose-200 bg-[#FFF1F2] p-3 text-xs font-medium text-rose-800">
          {errorMsg}
        </div>
      )}

      <div>
        <label className="block text-xs font-medium text-slate-700">
          Peranan Pengguna (Pilih Peranan Klinikal) *
        </label>
        <div
          role="radiogroup"
          aria-label="Peranan Pengguna Klinikal"
          className="mt-1.5 grid grid-cols-1 gap-1.5 rounded-lg bg-slate-100 p-1 sm:grid-cols-3"
        >
          {CLINICAL_USER_ROLES.map((r) => {
            const selected = role === r;
            const ui = ROLE_UI_META[r];
            return (
              <button
                key={r}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => handleRoleChange(r)}
                className={`inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-2 text-xs font-medium transition-colors ${
                  selected
                    ? 'bg-white text-[#0F766E] shadow-sm font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {ui.icon}
                <span>{ui.shortTitle}</span>
              </button>
            );
          })}
        </div>
        <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500">
          <ShieldCheck className="mr-1 inline h-3.5 w-3.5 text-[#0F766E]" />
          {ROLE_UI_META[role].description}
        </p>
      </div>

      <ProfessionalRegistrationField
        role={role}
        value={activeRegistrationNo}
        onChange={handleRegistrationChange}
      />

      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
        <div>
          <label className="block text-xs font-medium text-slate-700">
            Nama Penuh Staf *
          </label>
          <input
            type="text"
            required
            autoFocus
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="cth: Dr. Ahmad Syazwan bin Razak"
            className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700">
            Nama Pengguna (Username Pilihan) *
          </label>
          <div className="relative mt-1">
            <User className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="cth: dr.syazwan"
              className="w-full rounded-lg border border-[#E2E8F0] py-2 pl-9 pr-3 text-sm font-mono-tabular focus:border-[#0F766E] focus:outline-none"
            />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
        <div>
          <label className="block text-xs font-medium text-slate-700">
            Kata Laluan (6–12 Aksara) *
          </label>
          <div className="relative mt-1">
            <KeyRound className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type={showPassword ? 'text' : 'password'}
              required
              minLength={6}
              maxLength={12}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="6–12 aksara"
              className="w-full rounded-lg border border-[#E2E8F0] py-2 pl-9 pr-9 text-sm focus:border-[#0F766E] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={
                showPassword ? 'Sembunyikan kata laluan' : 'Tunjuk kata laluan'
              }
              className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600"
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700">
            Sahkan Kata Laluan *
          </label>
          <div className="relative mt-1">
            <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type={showPassword ? 'text' : 'password'}
              required
              minLength={6}
              maxLength={12}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Ulang kata laluan"
              className="w-full rounded-lg border border-[#E2E8F0] py-2 pl-9 pr-3 text-sm focus:border-[#0F766E] focus:outline-none"
            />
          </div>
        </div>
      </div>

      <PasswordPolicyChecklist password={password} />

      <div className="flex items-center justify-end gap-2.5 pt-1">
        <button
          type="button"
          onClick={onBackToLogin}
          className="whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-4 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          Batal
        </button>
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-[#0F766E] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#115E59] disabled:opacity-60"
        >
          <UserPlus className="h-4 w-4" />
          <span>
            {submitting
              ? 'Menghantar Permohonan...'
              : 'Hantar Pendaftaran untuk Kelulusan Admin'}
          </span>
        </button>
      </div>
    </form>
  );
};
