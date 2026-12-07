import React, { useState } from 'react';
import { Lock, ShieldCheck, User, X } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useFacilitySettings } from '../hooks/useFacilitySettings';
import { useToast } from '../hooks/useToast';

export const LoginPage: React.FC = () => {
  const { facility } = useFacilitySettings();
  const { login } = useAuth();
  const { showToast } = useToast();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [showHint, setShowHint] = useState(true);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      const session = login(username, password);
      showToast(
        'success',
        'Log Masuk Berjaya',
        `Selamat datang, ${session.fullName} (${session.role}).`,
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Pengesahan gagal. Sila cuba lagi.',
      );
    }
  };

  const fillDemoAdmin = () => {
    setUsername('admin');
    setPassword('Admin@123');
    setErrorMsg('');
  };

  return (
    <div className="flex min-h-screen flex-col justify-center bg-[#F8FAFC] px-4 py-12">
      <div className="mx-auto w-full max-w-md space-y-6">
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

        <div className="rounded-xl border border-[#E2E8F0] bg-white p-6 shadow-sm">
          <form onSubmit={handleSubmit} className="space-y-4">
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
                  placeholder="cth: admin"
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
              className="w-full whitespace-nowrap rounded-lg bg-[#0F766E] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#115E59]"
            >
              Log Masuk
            </button>
          </form>

          {showHint && (
            <div className="mt-4 flex items-start justify-between gap-2 rounded-lg border border-[#E2E8F0] bg-slate-50 p-3 text-xs text-slate-600">
              <div className="flex items-start gap-2">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#0F766E]" />
                <div>
                  <p className="font-medium text-slate-800">
                    Akses Pentadbir Lalai
                  </p>
                  <p className="mt-0.5 font-mono-tabular">
                    Pengguna: <strong>admin</strong> · Kata Laluan:{' '}
                    <strong>Admin@123</strong>
                  </p>
                  <button
                    type="button"
                    onClick={fillDemoAdmin}
                    className="mt-1.5 font-medium text-[#0F766E] underline hover:text-[#115E59]"
                  >
                    Isi kelayakan lalai
                  </button>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowHint(false)}
                aria-label="Tutup petunjuk"
                className="rounded p-1 text-slate-400 hover:bg-slate-200/60"
              >
                <X className="h-3.5 w-3.5" />
              </button>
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
