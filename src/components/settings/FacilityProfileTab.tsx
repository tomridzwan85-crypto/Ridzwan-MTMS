import React, { useEffect, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Clock,
  Eye,
  FileCheck2,
  HardDrive,
  HelpCircle,
  Phone,
  RefreshCw,
  Save,
  ShieldCheck,
  Terminal,
  UserCheck,
} from 'lucide-react';
import { useAppContext } from '../../context/AppContext';
import { useAuth } from '../../hooks/useAuth';
import { useFacilitySettings } from '../../hooks/useFacilitySettings';
import { useToast } from '../../hooks/useToast';

export const FacilityProfileTab: React.FC = () => {
  const { refreshFromServer } = useAppContext();
  const { facility, saveFacility } = useFacilitySettings();
  const { session } = useAuth();
  const { showToast } = useToast();

  const [facilityName, setFacilityName] = useState(facility.facilityName);
  const [facilityCode, setFacilityCode] = useState(facility.facilityCode);
  const [address, setAddress] = useState(facility.address);
  const [phone, setPhone] = useState(facility.phone);
  const [email, setEmail] = useState(facility.email || '');
  const [pkdName, setPkdName] = useState(facility.pkdName || '');
  const [jknName, setJknName] = useState(facility.jknName || '');
  const [headOfFacility, setHeadOfFacility] = useState(
    facility.headOfFacility || '',
  );
  const [supervisingPharmacist, setSupervisingPharmacist] = useState(
    facility.supervisingPharmacist || '',
  );
  const [supervisingMedicalOfficer, setSupervisingMedicalOfficer] = useState(
    facility.supervisingMedicalOfficer || '',
  );
  const [officialStampText, setOfficialStampText] = useState(
    facility.officialStampText || '',
  );
  const [operatingHours, setOperatingHours] = useState(
    facility.operatingHours || '',
  );
  const [emergencyContact, setEmergencyContact] = useState(
    facility.emergencyContact || '',
  );

  const [showRestartModal, setShowRestartModal] = useState(false);
  const [showLivePreview, setShowLivePreview] = useState(true);
  const [savedSuccessName, setSavedSuccessName] = useState<string | null>(null);

  useEffect(() => {
    setFacilityName(facility.facilityName);
    setFacilityCode(facility.facilityCode);
    setAddress(facility.address);
    setPhone(facility.phone);
    setEmail(facility.email || '');
    setPkdName(facility.pkdName || '');
    setJknName(facility.jknName || '');
    setHeadOfFacility(facility.headOfFacility || '');
    setSupervisingPharmacist(facility.supervisingPharmacist || '');
    setSupervisingMedicalOfficer(facility.supervisingMedicalOfficer || '');
    setOfficialStampText(facility.officialStampText || '');
    setOperatingHours(facility.operatingHours || '');
    setEmergencyContact(facility.emergencyContact || '');
  }, [facility]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!facilityName.trim() || !facilityCode.trim()) {
      showToast('error', 'Ralat Pengesahan', 'Nama dan Kod Fasiliti wajib diisi.');
      return;
    }

    saveFacility(
      {
        facilityName,
        facilityCode,
        address,
        phone,
        email,
        pkdName,
        jknName,
        headOfFacility,
        supervisingPharmacist,
        supervisingMedicalOfficer,
        officialStampText,
        operatingHours,
        emergencyContact,
      },
      session,
    );

    setSavedSuccessName(facilityName.trim());
    setShowRestartModal(true);
    showToast(
      'success',
      'Profil Fasiliti Disimpan ke SQLite',
      `Nama fasiliti "${facilityName.trim()}" telah disimpan kekal ke fail mtms-clinic.db. Sila muat semula sistem untuk melihat perubahan menyeluruh.`,
    );
  };

  const handleReloadSystem = async () => {
    try {
      await refreshFromServer();
    } catch {
      // ignore
    }
    window.location.reload();
  };

  return (
    <div className="space-y-6">
      {/* Banner Makluman Penyimpanan SQLite & Arahan Muat Semula */}
      {savedSuccessName && (
        <div className="rounded-xl border border-teal-200 bg-teal-50/70 p-4 shadow-xs">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#0F766E]" />
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  Perubahan Profil Telah Disimpan ke Pangkalan Data SQLite (mtms-clinic.db)
                </p>
                <p className="mt-0.5 text-xs text-slate-600">
                  Nama Fasiliti: <strong>{savedSuccessName}</strong> · Kod:{' '}
                  <span className="font-mono-tabular font-medium">{facilityCode}</span>.
                  Sila muat semula sistem sekarang untuk melihat perubahan pada semua skrin, kaunter dan kepala surat cetakan.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setShowRestartModal(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Terminal className="h-3.5 w-3.5 text-[#0F766E]" />
                <span>Arahan Restart Pelayan</span>
              </button>
              <button
                type="button"
                onClick={handleReloadSystem}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F766E] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#115E59]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Muat Semula Kaunter Sekarang</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Kad Gambaran Status SQLite Tempatan */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs">
        <div className="flex items-start gap-3 rounded-xl border border-[#E2E8F0] bg-white p-4">
          <HardDrive className="h-5 w-5 shrink-0 text-[#0F766E]" />
          <div>
            <p className="font-semibold text-slate-900">Storan SQLite3 Tempatan</p>
            <p className="text-[11px] text-slate-500">
              Fail: <code className="font-mono-tabular text-slate-700 font-semibold">mtms-clinic.db</code>
            </p>
            <p className="mt-1 text-[10px] text-emerald-700 font-medium">
              ✓ Beroperasi secara luar talian (Zero-Cloud)
            </p>
          </div>
        </div>

        <div className="flex items-start gap-3 rounded-xl border border-[#E2E8F0] bg-white p-4">
          <Building2 className="h-5 w-5 shrink-0 text-[#0F766E]" />
          <div>
            <p className="font-semibold text-slate-900">Penyegerakan Pelbagai Kaunter</p>
            <p className="text-[11px] text-slate-500">
              Pengepala, slip botol &amp; label dikemas kini serentak
            </p>
            <p className="mt-1 text-[10px] text-slate-600">
              Berkuat kuasa serta-merta pada sesi ini
            </p>
          </div>
        </div>

        <div className="flex items-start gap-3 rounded-xl border border-[#E2E8F0] bg-white p-4">
          <ShieldCheck className="h-5 w-5 shrink-0 text-[#0F766E]" />
          <div>
            <p className="font-semibold text-slate-900">Integriti SOP KKM</p>
            <p className="text-[11px] text-slate-500">
              Akta Racun 1952 &amp; SOP Rawatan Methadone (Edisi ke-2)
            </p>
            <p className="mt-1 text-[10px] text-slate-600">
              Cop rasmi &amp; nombor rujukan disahkan
            </p>
          </div>
        </div>
      </div>

      {/* Borang Kemas Kini Profil Fasiliti */}
      <form
        onSubmit={handleSave}
        className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-4">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-900">
              Maklumat Fasiliti Kesihatan &amp; Pengepala Rasmi
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Maklumat ini disimpan ke dalam pangkalan data SQLite dan dipaparkan pada skrin Log Masuk, Pengepala Sistem, Label Akta Racun 1952 dan Surat Rasmi Lampiran 12/13/22/26.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowLivePreview(!showLivePreview)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Eye className="h-3.5 w-3.5 text-[#0F766E]" />
            <span>{showLivePreview ? 'Sembunyi Pratonton' : 'Papar Pratonton'}</span>
          </button>
        </div>

        {/* Bahagian 1: Maklumat Asas & Pengepala Rasmi */}
        <div className="space-y-4">
          <h4 className="text-xs font-bold uppercase tracking-wider text-[#0F766E]">
            1. Maklumat Utama Fasiliti
          </h4>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Nama Klinik / Hospital *
              </label>
              <input
                type="text"
                required
                value={facilityName}
                onChange={(e) => setFacilityName(e.target.value)}
                placeholder="cth: Klinik Kesihatan Bandar Melaka"
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Kod Fasiliti KKM *
              </label>
              <input
                type="text"
                required
                value={facilityCode}
                onChange={(e) => setFacilityCode(e.target.value)}
                placeholder="cth: KKM-MLK-001"
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono-tabular focus:border-[#0F766E] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">
              Alamat Penuh Fasiliti *
            </label>
            <textarea
              rows={2}
              required
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="cth: Jalan Tun Sri Lanang, 75100 Melaka Bandaraya Bersejarah, Melaka"
              className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">
                No. Telefon Kaunter / Klinik *
              </label>
              <input
                type="text"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="cth: 06-282 1400"
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono-tabular focus:border-[#0F766E] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Emel Rasmi Klinik / Hospital
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="cth: kkbmelaka@moh.gov.my"
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono-tabular focus:border-[#0F766E] focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Bahagian 2: Pentadbiran & Zon Kesihatan */}
        <div className="space-y-4 border-t border-[#E2E8F0] pt-4">
          <h4 className="text-xs font-bold uppercase tracking-wider text-[#0F766E]">
            2. Pentadbiran Daerah &amp; Negeri
          </h4>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Pejabat Kesihatan Daerah (PKD)
              </label>
              <input
                type="text"
                value={pkdName}
                onChange={(e) => setPkdName(e.target.value)}
                placeholder="cth: Pejabat Kesihatan Daerah Melaka Tengah"
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Jabatan Kesihatan Negeri (JKN)
              </label>
              <input
                type="text"
                value={jknName}
                onChange={(e) => setJknName(e.target.value)}
                placeholder="cth: Jabatan Kesihatan Negeri Melaka"
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Waktu Operasi Kaunter Pendispensan Harian
              </label>
              <input
                type="text"
                value={operatingHours}
                onChange={(e) => setOperatingHours(e.target.value)}
                placeholder="cth: Isnin – Ahad: 07:30 PG – 02:00 PTG (Termasuk Cuti Am)"
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Talian Kecemasan / Pusat Racun Negara
              </label>
              <input
                type="text"
                value={emergencyContact}
                onChange={(e) => setEmergencyContact(e.target.value)}
                placeholder="cth: Pusat Racun Negara: 1-800-88-8099 / 04-657 0099"
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono-tabular focus:border-[#0F766E] focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Bahagian 3: Pegawai Penyelia & Cop Rasmi */}
        <div className="space-y-4 border-t border-[#E2E8F0] pt-4">
          <h4 className="text-xs font-bold uppercase tracking-wider text-[#0F766E]">
            3. Pegawai Bertanggungjawab &amp; Cop Rasmi Fasiliti
          </h4>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Ketua Fasiliti / Pakar Menjaga
              </label>
              <input
                type="text"
                value={headOfFacility}
                onChange={(e) => setHeadOfFacility(e.target.value)}
                placeholder="cth: Dr. Noraini binti Mohd Daud (FMS)"
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Pegawai Farmasi Penyelia MTMS
              </label>
              <input
                type="text"
                value={supervisingPharmacist}
                onChange={(e) => setSupervisingPharmacist(e.target.value)}
                placeholder="cth: Khairul Anwar bin Salleh (U44)"
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Pegawai Perubatan Penyelia MTMS
              </label>
              <input
                type="text"
                value={supervisingMedicalOfficer}
                onChange={(e) => setSupervisingMedicalOfficer(e.target.value)}
                placeholder="cth: Dr. Ahmad Zikri bin Razak (UD52)"
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">
              Teks Cop Rasmi Fasiliti (Untuk Surat Rasmi &amp; Slip Pulang Botol)
            </label>
            <input
              type="text"
              value={officialStampText}
              onChange={(e) => setOfficialStampText(e.target.value)}
              placeholder="cth: KLINIK RAWATAN TERAPI GANTIAN METHADONE · KK BANDAR MELAKA"
              className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono-tabular focus:border-[#0F766E] focus:outline-none uppercase"
            />
          </div>
        </div>

        {/* Live Header & Letterhead Preview */}
        {showLivePreview && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
            <div className="flex items-center justify-between text-xs text-slate-600 border-b border-slate-200 pb-2">
              <span className="font-semibold text-slate-800">
                Pratonton Langsung Kepala Surat &amp; Cop Rasmi KKM
              </span>
              <span className="font-mono-tabular text-[11px] text-[#0F766E]">
                Pra-cetak Automatik
              </span>
            </div>
            <div className="rounded-lg border border-slate-300 bg-white p-4 shadow-2xs">
              <div className="border-b-2 border-slate-800 pb-3">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-600">
                  KEMENTERIAN KESIHATAN MALAYSIA · PROGRAM TERAPI GANTIAN METHADONE
                </p>
                <h4 className="font-display text-sm font-bold uppercase text-slate-900">
                  {facilityName || 'NAMA KLINIK / HOSPITAL'}{' '}
                  <span className="font-mono-tabular text-xs font-semibold text-[#0F766E]">
                    ({facilityCode || 'KOD FASILITI'})
                  </span>
                </h4>
                <p className="text-[11px] text-slate-700">{address || 'Alamat fasiliti...'}</p>
                <p className="text-[11px] text-slate-600">
                  Tel: <span className="font-mono-tabular">{phone || '—'}</span>
                  {email ? ` · Emel: ${email}` : ''} · PKD: {pkdName || '—'} · JKN: {jknName || '—'}
                </p>
                {headOfFacility && (
                  <p className="text-[10px] text-slate-500">
                    Ketua Fasiliti: <span className="font-medium text-slate-700">{headOfFacility}</span>
                  </p>
                )}
              </div>
              {officialStampText && (
                <div className="mt-3 flex justify-end">
                  <div className="rounded border-2 border-dashed border-[#0F766E]/60 px-3 py-1.5 text-center font-mono-tabular text-[10px] font-bold uppercase text-[#0F766E]">
                    [COP RASMI]
                    <br />
                    {officialStampText}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] pt-4">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Clock className="h-4 w-4 text-slate-400" />
            <span>
              Kemaskini terakhir:{' '}
              <span className="font-mono-tabular font-medium text-slate-700">
                {facility.updatedAt ? new Date(facility.updatedAt).toLocaleString('ms-MY') : '—'}
              </span>
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowRestartModal(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <HelpCircle className="h-4 w-4 text-[#0F766E]" />
              <span>Panduan Restart</span>
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-[#0F766E] px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[#115E59]"
            >
              <Save className="h-4 w-4" />
              <span>Simpan ke SQLite &amp; Papar Arahan Restart</span>
            </button>
          </div>
        </div>
      </form>

      {/* MODAL ARAHAN RESTART SEMULA SISTEM */}
      {showRestartModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-xl rounded-xl border border-[#E2E8F0] bg-white p-6 shadow-xl space-y-5 animate-in fade-in zoom-in-95">
            <div className="flex items-start gap-3 border-b border-[#E2E8F0] pb-4">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-[#0F766E]">
                <RefreshCw className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="font-display text-base font-semibold text-slate-900">
                  Arahan Memulakan Semula Sistem (System Restart Guide)
                </h3>
                <p className="text-xs text-slate-500">
                  Maklumat fasiliti telah berjaya disimpan ke dalam pangkalan data SQLite (<code>mtms-clinic.db</code>).
                </p>
              </div>
            </div>

            <div className="space-y-3.5 text-xs text-slate-700">
              <div className="rounded-lg border border-[#E2E8F0] bg-slate-50 p-3.5 space-y-2">
                <div className="flex items-center gap-2 font-semibold text-slate-900">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#0F766E] text-[10px] font-bold text-white">
                    1
                  </span>
                  <span>Muat Semula Kaunter Ini Serta-Merta (Client Refresh)</span>
                </div>
                <p className="pl-7 text-slate-600 leading-relaxed">
                  Untuk melihat nama klinik baru pada skrin ini, klik butang <strong>"Muat Semula Kaunter Sekarang"</strong> di bawah atau tekan kekunci <kbd className="rounded border bg-white px-1.5 py-0.5 font-mono text-[11px] shadow-2xs">F5</kbd> / <kbd className="rounded border bg-white px-1.5 py-0.5 font-mono text-[11px] shadow-2xs">Ctrl + R</kbd>. Semua pengepala dan label akan disegarkan secara langsung daripada SQLite.
                </p>
              </div>

              <div className="rounded-lg border border-[#E2E8F0] bg-slate-50 p-3.5 space-y-2">
                <div className="flex items-center gap-2 font-semibold text-slate-900">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#0F766E] text-[10px] font-bold text-white">
                    2
                  </span>
                  <span>Kaunter Lain Dalam Rangkaian Tempatan Klinik (LAN Sync)</span>
                </div>
                <p className="pl-7 text-slate-600 leading-relaxed">
                  Jika klinik anda menggunakan beberapa komputer serentak (Kaunter Bilik Doktor, Kaunter Farmasi, dan Kaunter PPP), petugas di kaunter lain hanya perlu menekan <kbd className="rounded border bg-white px-1.5 py-0.5 font-mono text-[11px] shadow-2xs">F5</kbd> pada pelayar mereka.
                </p>
              </div>

              <div className="rounded-lg border border-[#E2E8F0] bg-slate-50 p-3.5 space-y-2">
                <div className="flex items-center gap-2 font-semibold text-slate-900">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#0F766E] text-[10px] font-bold text-white">
                    3
                  </span>
                  <span>Memulakan Semula Pelayan Tempatan (Offline Local Server Restart)</span>
                </div>
                <div className="pl-7 space-y-1.5 text-slate-600">
                  <p>Sekiranya anda mengendalikan pelayan terminal offline di PC klinik:</p>
                  <div className="rounded-lg bg-slate-900 p-2.5 font-mono text-[11px] text-teal-300">
                    <p className="text-slate-400"># 1. Hentikan pelayan di terminal:</p>
                    <p>Ctrl + C</p>
                    <p className="mt-1 text-slate-400"># 2. Mulakan semula pelayan setempat:</p>
                    <p>npm run dev</p>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Pangkalan data <code className="font-semibold text-slate-700">mtms-clinic.db</code> menyimpan semua profil dan rekod klinikal secara kekal tanpa memerlukan sambungan Internet.
                  </p>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[#E2E8F0] pt-4">
              <button
                type="button"
                onClick={() => setShowRestartModal(false)}
                className="rounded-lg border border-[#E2E8F0] px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Tutup Panduan
              </button>
              <button
                type="button"
                onClick={handleReloadSystem}
                className="inline-flex items-center gap-2 rounded-lg bg-[#0F766E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#115E59]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Muat Semula Kaunter Sekarang</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

