import React, { useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useFacilitySettings } from '../../hooks/useFacilitySettings';
import { useToast } from '../../hooks/useToast';

export const FacilityProfileTab: React.FC = () => {
  const { facility, saveFacility } = useFacilitySettings();
  const { session } = useAuth();
  const { showToast } = useToast();

  const [facilityName, setFacilityName] = useState(facility.facilityName);
  const [facilityCode, setFacilityCode] = useState(facility.facilityCode);
  const [address, setAddress] = useState(facility.address);
  const [phone, setPhone] = useState(facility.phone);
  const [pkdName, setPkdName] = useState(facility.pkdName || '');
  const [jknName, setJknName] = useState(facility.jknName || '');

  useEffect(() => {
    setFacilityName(facility.facilityName);
    setFacilityCode(facility.facilityCode);
    setAddress(facility.address);
    setPhone(facility.phone);
    setPkdName(facility.pkdName || '');
    setJknName(facility.jknName || '');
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
        pkdName,
        jknName,
      },
      session,
    );
    showToast(
      'success',
      'Profil Fasiliti Disimpan',
      'Nama klinik telah dikemaskini pada pengepala, skrin log masuk dan cetakan rasmi.',
    );
  };

  return (
    <form
      onSubmit={handleSave}
      className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-5"
    >
      <div>
        <h3 className="font-display text-base font-semibold text-slate-900">
          Profil Fasiliti Kesihatan (KKM)
        </h3>
        <p className="mt-0.5 text-xs text-slate-500">
          Maklumat ini disegerakkan secara langsung ke skrin Log Masuk, Pengepala Sistem, Label Akta Racun 1952 dan Surat Rasmi.
        </p>
      </div>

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
            className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono-tabular focus:border-[#0F766E] focus:outline-none"
          />
        </div>
      </div>

      <div>
        <label className="block text-xs font-medium text-slate-700">
          Alamat Penuh Fasiliti
        </label>
        <textarea
          rows={2}
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div>
          <label className="block text-xs font-medium text-slate-700">
            No. Telefon Klinik
          </label>
          <input
            type="text"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono-tabular focus:border-[#0F766E] focus:outline-none"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700">
            Pejabat Kesihatan Daerah (PKD)
          </label>
          <input
            type="text"
            value={pkdName}
            onChange={(e) => setPkdName(e.target.value)}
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
            className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
          />
        </div>
      </div>

      <div className="flex justify-end border-t border-[#E2E8F0] pt-4">
        <button
          type="submit"
          className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-[#0F766E] px-4 py-2 text-sm font-medium text-white hover:bg-[#115E59]"
        >
          <Save className="h-4 w-4" />
          <span>Simpan Profil Fasiliti</span>
        </button>
      </div>
    </form>
  );
};
