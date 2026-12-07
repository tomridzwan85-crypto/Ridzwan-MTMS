import React, { useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  RefreshCw,
  User,
} from 'lucide-react';
import { apiClient } from '../../services/apiClient';
import {
  CLINICAL_USER_ROLES,
  type AccountRequestType,
  type ClinicalUserRole,
} from '../../types/auth';
import {
  evaluatePasswordPolicy,
  validateUsernameFormat,
} from '../../utils/passwordPolicy';
import { PasswordPolicyChecklist } from './PasswordPolicyChecklist';
import { ProfessionalRegistrationField } from './ProfessionalRegistrationField';

interface ResetAccessFormProps {
  onBackToLogin: () => void;
}

type ResetMode = Exclude<AccountRequestType, 'registration'>;

export const ResetAccessForm: React.FC<ResetAccessFormProps> = ({
  onBackToLogin,
}) => {
  const [resetMode, setResetMode] = useState<ResetMode>('reset_password');
  const [role, setRole] = useState<ClinicalUserRole>('Pegawai Perubatan');
  const [identifier, setIdentifier] = useState('');
  const [registrationNo, setRegistrationNo] = useState('');
  const [proposedUsername, setProposedUsername] = useState('');
  const [proposedPassword, setProposedPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [reasonNotes, setReasonNotes] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [submittedCode, setSubmittedCode] = useState<string | null>(null);
  const [submittedSummary, setSubmittedSummary] = useState('');

  const needsUsername =
    resetMode === 'reset_username' || resetMode === 'reset_both';
  const needsPassword =
    resetMode === 'reset_password' || resetMode === 'reset_both';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!identifier.trim() || registrationNo.trim().length < 3) {
      setErrorMsg(
        'Sila masukkan Nama Pengguna / Nama Penuh serta Nombor Pendaftaran Profesional untuk pengesahan identiti.',
      );
      return;
    }

    if (needsUsername) {
      const uErr = validateUsernameFormat(proposedUsername);
      if (uErr) {
        setErrorMsg(uErr);
        return;
      }
    }

    if (needsPassword) {
      const pwCheck = evaluatePasswordPolicy(proposedPassword);
      if (!pwCheck.isValid) {
        setErrorMsg(
          pwCheck.errorMessage ||
            'Kata laluan baharu tidak mematuhi syarat keselamatan.',
        );
        return;
      }
      if (proposedPassword !== confirmPassword) {
        setErrorMsg('Pengesahan kata laluan baharu tidak sepadan.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const res = await apiClient.post<{
        ok: boolean;
        requestCode: string;
        message: string;
      }>('/auth/reset-request', {
        requestType: resetMode,
        role,
        identifier: identifier.trim(),
        registrationNo: registrationNo.trim(),
        proposedUsername: needsUsername ? proposedUsername.trim() : undefined,
        proposedPassword: needsPassword ? proposedPassword : undefined,
        reasonNotes: reasonNotes.trim() || undefined,
      });

      setSubmittedCode(res.requestCode);
      setSubmittedSummary(res.message);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Gagal menghantar permohonan tetap semula akses.',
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
                Permohonan Tetap Semula Dihantar ke Administrator Task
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
          Nilai kata laluan baharu anda disulitkan terus di pelayan. Sebaik sahaja Admin meluluskan tugasan ini, anda boleh terus log masuk menggunakan maklumat baharu tersebut.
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
          <RefreshCw className="h-4 w-4 text-[#0F766E]" />
          <div>
            <h2 className="font-display text-sm font-bold text-slate-900">
              Reset Kata Laluan atau Nama Pengguna
            </h2>
            <p className="text-[11px] text-slate-500">
              Cadangkan akses baharu anda untuk kelulusan Admin klinik.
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
        <span className="block text-xs font-medium text-slate-700">
          Jenis Permohonan Reset *
        </span>
        <div className="mt-1.5 grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1">
          {(
            [
              { id: 'reset_password', label: 'Kata Laluan' },
              { id: 'reset_username', label: 'Nama Pengguna' },
              { id: 'reset_both', label: 'Kedua-duanya' },
            ] as const
          ).map((mode) => (
            <button
              key={mode.id}
              type="button"
              onClick={() => {
                setResetMode(mode.id);
                setErrorMsg('');
              }}
              className={`whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                resetMode === mode.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {mode.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
        <div>
          <label className="block text-xs font-medium text-slate-700">
            Peranan Akaun Semasa *
          </label>
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as ClinicalUserRole)}
            className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
          >
            {CLINICAL_USER_ROLES.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </div>

        <ProfessionalRegistrationField
          role={role}
          value={registrationNo}
          onChange={setRegistrationNo}
          compact
          showHelperText={false}
        />
      </div>

      <div>
        <label className="block text-xs font-medium text-slate-700">
          Nama Pengguna Semasa atau Nama Penuh Berdaftar *
        </label>
        <div className="relative mt-1">
          <User className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            required
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            placeholder="cth: dr.farah atau Dr. Farah Nadia binti Razak"
            className="w-full rounded-lg border border-[#E2E8F0] py-2 pl-9 pr-3 text-sm focus:border-[#0F766E] focus:outline-none"
          />
        </div>
      </div>

      {needsUsername && (
        <div>
          <label className="block text-xs font-medium text-slate-700">
            Cadangan Nama Pengguna (Username) Baharu *
          </label>
          <div className="relative mt-1">
            <User className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              required
              value={proposedUsername}
              onChange={(e) => setProposedUsername(e.target.value)}
              placeholder="cth: dr.farah.nadia"
              className="w-full rounded-lg border border-[#E2E8F0] py-2 pl-9 pr-3 text-sm font-mono-tabular focus:border-[#0F766E] focus:outline-none"
            />
          </div>
        </div>
      )}

      {needsPassword && (
        <>
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Kata Laluan Baharu (6–12 Aksara) *
              </label>
              <div className="relative mt-1">
                <KeyRound className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  maxLength={12}
                  value={proposedPassword}
                  onChange={(e) => setProposedPassword(e.target.value)}
                  placeholder="6–12 aksara"
                  className="w-full rounded-lg border border-[#E2E8F0] py-2 pl-9 pr-9 text-sm focus:border-[#0F766E] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={
                    showPassword
                      ? 'Sembunyikan kata laluan'
                      : 'Tunjuk kata laluan'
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
                Sahkan Kata Laluan Baharu *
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

          <PasswordPolicyChecklist password={proposedPassword} />
        </>
      )}

      <div>
        <label className="block text-xs font-medium text-slate-700">
          Catatan Tambahan untuk Admin (Pilihan)
        </label>
        <input
          type="text"
          value={reasonNotes}
          onChange={(e) => setReasonNotes(e.target.value)}
          placeholder="cth: Lupa kata laluan selepas pertukaran unit"
          className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
        />
      </div>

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
          <RefreshCw className="h-4 w-4" />
          <span>
            {submitting
              ? 'Menghantar Permohonan...'
              : 'Hantar Reset ke Administrator Task'}
          </span>
        </button>
      </div>
    </form>
  );
};
