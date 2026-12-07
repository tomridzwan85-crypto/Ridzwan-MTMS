import React, { useState } from 'react';
import {
  KeyRound,
  Lock,
  RefreshCw,
  ShieldCheck,
  User,
  UserPlus,
} from 'lucide-react';
import { ResetAccessForm } from '../components/auth/ResetAccessForm';
import { StaffRegistrationForm } from '../components/auth/StaffRegistrationForm';
import { useAuth } from '../hooks/useAuth';
import { useFacilitySettings } from '../hooks/useFacilitySettings';
import { useToast } from '../hooks/useToast';

type LoginPanelMode = 'login' | 'register' | 'reset';

export const LoginPage: React.FC = () => {
  const { facility: localFacility } = useFacilitySettings();
  const {
    login,
    setupInitialAdmin,
    needsAdminSetup,
    authStatusLoading,
    serverFacilityPreview,
  } = useAuth();
  const { showToast } = useToast();

  const facility = serverFacilityPreview || localFacility;

  const [panelMode, setPanelMode] = useState<LoginPanelMode>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [adminFullName, setAdminFullName] = useState('Pentadbir Sistem MTMS');
  const [adminRegNo, setAdminRegNo] = useState('KKM-ADMIN-001');
  const [adminPassword, setAdminPassword] = useState('');
  const [adminConfirmPassword, setAdminConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const switchMode = (nextMode: LoginPanelMode) => {
    setErrorMsg('');
    setPanelMode(nextMode);
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSubmitting(true);
    try {
      const session = await login(username, password);
      showToast(
        'success',
        'Log Masuk Berjaya',
        `Selamat datang, ${session.fullName} (${session.role}).`,
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Pengesahan gagal. Sila cuba lagi.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSetupAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (adminPassword.trim().length < 6) {
      setErrorMsg('Kata laluan pentadbir mestilah sekurang-kurangnya 6 aksara.');
      return;
    }
    if (adminPassword !== adminConfirmPassword) {
      setErrorMsg('Pengesahan kata laluan tidak sepadan.');
      return;
    }
    setSubmitting(true);
    try {
      const session = await setupInitialAdmin({
        fullName: adminFullName,
        password: adminPassword,
        mmcOrRegistrationNo: adminRegNo,
      });
      showToast(
        'success',
        'Akaun Pentadbir Diaktifkan',
        `Selamat datang, ${session.fullName}. Pelayan berpusat klinik sedia digunakan.`,
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Gagal melengkapkan persediaan pentadbir.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const cardWidthClass =
    panelMode === 'login' && !needsAdminSetup ? 'max-w-md' : 'max-w-xl';

  return (
    <div className="flex min-h-screen flex-col justify-center bg-[#F8FAFC] px-4 py-10">
      <div className={`mx-auto w-full space-y-6 transition-all ${cardWidthClass}`}>
        <div className="text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#0F766E] text-lg font-bold text-white">
            M
          </div>
          <p className="mt-4 text-xs font-semibold uppercase tracking-wider text-[#0F766E]">
            Kementerian Kesihatan Malaysia
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-900">
            Sistem Pengurusan Rawatan Methadone (MTMS)
          </h1>
          <div className="mt-2 text-sm text-slate-600">
            <p className="font-semibold text-slate-800">{facility.facilityName}</p>
            <p className="mt-0.5 text-xs text-slate-500">
              <span className="font-mono-tabular">{facility.facilityCode}</span>
              {facility.address && (
                <>
                  <span className="mx-1.5">·</span>
                  <span>{facility.address}</span>
                </>
              )}
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-[#E2E8F0] bg-white p-6">
          {authStatusLoading ? (
            <div className="py-8 text-center text-xs text-slate-500">
              Menyambung ke pelayan berpusat klinik...
            </div>
          ) : needsAdminSetup ? (
            <form onSubmit={handleSetupAdminSubmit} className="space-y-4">
              <div className="rounded-lg border border-teal-200 bg-teal-50/60 p-3 text-xs text-slate-800">
                <div className="flex items-start gap-2">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#0F766E]" />
                  <div>
                    <p className="font-semibold text-[#0F766E]">
                      Persediaan Awal Akaun Pentadbir (Admin)
                    </p>
                    <p className="mt-0.5 text-slate-600">
                      Tetapkan kata laluan akaun pentadbir utama (
                      <span className="font-mono-tabular font-semibold">admin</span>
                      ) untuk mengaktifkan akses pelbagai kaunter.
                    </p>
                  </div>
                </div>
              </div>

              {errorMsg && (
                <div className="rounded-lg border border-rose-200 bg-[#FFF1F2] p-3 text-xs font-medium text-rose-800">
                  {errorMsg}
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Nama Penuh Pentadbir *
                </label>
                <input
                  type="text"
                  required
                  value={adminFullName}
                  onChange={(e) => setAdminFullName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  No. Pendaftaran / Kod Staf
                </label>
                <input
                  type="text"
                  value={adminRegNo}
                  onChange={(e) => setAdminRegNo(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono-tabular focus:border-[#0F766E] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Kata Laluan Pentadbir Baru (Min. 6 Aksara) *
                </label>
                <div className="relative mt-1">
                  <KeyRound className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={adminPassword}
                    onChange={(e) => setAdminPassword(e.target.value)}
                    placeholder="Minimum 6 aksara"
                    className="w-full rounded-lg border border-[#E2E8F0] py-2 pl-9 pr-3 text-sm focus:border-[#0F766E] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Sahkan Kata Laluan *
                </label>
                <div className="relative mt-1">
                  <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={adminConfirmPassword}
                    onChange={(e) => setAdminConfirmPassword(e.target.value)}
                    placeholder="Ulang kata laluan"
                    className="w-full rounded-lg border border-[#E2E8F0] py-2 pl-9 pr-3 text-sm focus:border-[#0F766E] focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full whitespace-nowrap rounded-lg bg-[#0F766E] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#115E59] disabled:opacity-60"
              >
                {submitting
                  ? 'Mengaktifkan...'
                  : 'Aktifkan Akaun Admin & Masuk'}
              </button>
            </form>
          ) : panelMode === 'register' ? (
            <StaffRegistrationForm onBackToLogin={() => switchMode('login')} />
          ) : panelMode === 'reset' ? (
            <ResetAccessForm onBackToLogin={() => switchMode('login')} />
          ) : (
            <div className="space-y-5">
              <form onSubmit={handleLoginSubmit} className="space-y-4">
                {errorMsg && (
                  <div className="rounded-lg border border-rose-200 bg-[#FFF1F2] p-3 text-xs font-medium text-rose-800">
                    {errorMsg}
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Nama Pengguna
                  </label>
                  <div className="relative mt-1">
                    <User className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                    <input
                      type="text"
                      required
                      autoFocus
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="Masukkan ID pengguna staf"
                      className="w-full rounded-lg border border-[#E2E8F0] py-2 pl-9 pr-3 text-sm focus:border-[#0F766E] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Kata Laluan
                  </label>
                  <div className="relative mt-1">
                    <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                    <input
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full rounded-lg border border-[#E2E8F0] py-2 pl-9 pr-3 text-sm focus:border-[#0F766E] focus:outline-none"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full whitespace-nowrap rounded-lg bg-[#0F766E] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#115E59] disabled:opacity-60"
                >
                  {submitting ? 'Mengesahkan...' : 'Log Masuk'}
                </button>
              </form>

              <div className="border-t border-[#E2E8F0] pt-4">
                <p className="mb-2.5 text-center text-[11px] font-medium text-slate-500">
                  Akses Staf &amp; Sokongan Akaun Klinik
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => switchMode('register')}
                    className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 transition-colors hover:border-[#0F766E] hover:bg-teal-50/50 hover:text-[#0F766E]"
                  >
                    <UserPlus className="h-3.5 w-3.5 shrink-0" />
                    <span>Daftar Pengguna Baru</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => switchMode('reset')}
                    className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900"
                  >
                    <RefreshCw className="h-3.5 w-3.5 shrink-0" />
                    <span>Reset Password / Username</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        <p className="text-center text-[11px] text-slate-500">
          Kementerian Kesihatan Malaysia · SOP Rawatan Methadone (Edisi ke-2) &amp; Akta Racun 1952
        </p>
      </div>
    </div>
  );
};
