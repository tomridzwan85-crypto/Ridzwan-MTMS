import React, { useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useFacilitySettings } from '../../hooks/useFacilitySettings';
import { useToast } from '../../hooks/useToast';

export const SopConfigTab: React.FC = () => {
  const { sopConfig, saveSopConfig } = useFacilitySettings();
  const { session } = useAuth();
  const { showToast } = useToast();

  const [validityDays, setValidityDays] = useState(
    sopConfig.prescriptionValidityDays,
  );
  const [ekgMg, setEkgMg] = useState(sopConfig.ekgThresholdMg);
  const [titrationMg, setTitrationMg] = useState(sopConfig.maxWeeklyTitrationMg);
  const [minDotMl, setMinDotMl] = useState(sopConfig.minDotDilutionMl);
  const [altMax, setAltMax] = useState(sopConfig.lftUpperBounds.alt);
  const [astMax, setAstMax] = useState(sopConfig.lftUpperBounds.ast);
  const [alpMax, setAlpMax] = useState(sopConfig.lftUpperBounds.alp);
  const [biliMax, setBiliMax] = useState(
    sopConfig.lftUpperBounds.totalBilirubin,
  );

  useEffect(() => {
    setValidityDays(sopConfig.prescriptionValidityDays);
    setEkgMg(sopConfig.ekgThresholdMg);
    setTitrationMg(sopConfig.maxWeeklyTitrationMg);
    setMinDotMl(sopConfig.minDotDilutionMl);
    setAltMax(sopConfig.lftUpperBounds.alt);
    setAstMax(sopConfig.lftUpperBounds.ast);
    setAlpMax(sopConfig.lftUpperBounds.alp);
    setBiliMax(sopConfig.lftUpperBounds.totalBilirubin);
  }, [sopConfig]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    saveSopConfig(
      {
        prescriptionValidityDays: Number(validityDays),
        ekgThresholdMg: Number(ekgMg),
        maxWeeklyTitrationMg: Number(titrationMg),
        minDotDilutionMl: Number(minDotMl),
        methadoneStrengthMgPerMl: 5,
        lftUpperBounds: {
          alt: Number(altMax),
          ast: Number(astMax),
          alp: Number(alpMax),
          totalBilirubin: Number(biliMax),
        },
      },
      session,
    );
    showToast(
      'success',
      'Parameter SOP Disimpan',
      'Ambang klinikal dan julat rujukan LFT telah dikemaskini.',
    );
  };

  return (
    <form
      onSubmit={handleSave}
      className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-6"
    >
      <div>
        <h3 className="font-display text-base font-semibold text-slate-900">
          Konfigurasi Parameter SOP KKM &amp; Julat Makmal
        </h3>
        <p className="mt-0.5 text-xs text-slate-500">
          Nilai lalai dipadankan dengan Garis Panduan Rawatan Methadone KKM Edisi ke-2 (Mei 2016).
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label className="block text-xs font-medium text-slate-700">
            Tempoh Sah Preskripsi (Hari)
          </label>
          <input
            type="number"
            min={30}
            max={180}
            value={validityDays}
            onChange={(e) => setValidityDays(Number(e.target.value))}
            className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono-tabular"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700">
            Ambang Wajib EKG Tahunan (mg)
          </label>
          <input
            type="number"
            min={60}
            max={200}
            value={ekgMg}
            onChange={(e) => setEkgMg(Number(e.target.value))}
            className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono-tabular"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700">
            Had Pentitratan Mingguan (mg)
          </label>
          <input
            type="number"
            min={5}
            max={40}
            value={titrationMg}
            onChange={(e) => setTitrationMg(Number(e.target.value))}
            className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono-tabular"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700">
            Pencairan Minimum DOT (ml)
          </label>
          <input
            type="number"
            min={20}
            max={100}
            value={minDotMl}
            onChange={(e) => setMinDotMl(Number(e.target.value))}
            className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono-tabular"
          />
        </div>
      </div>

      <div className="border-t border-[#E2E8F0] pt-5">
        <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
          Had Atas Normal Julat Rujukan LFT (Auto-Status Makmal)
        </h4>
        <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="block text-xs font-medium text-slate-700">
              ALT / SGPT Maks (U/L)
            </label>
            <input
              type="number"
              min={10}
              value={altMax}
              onChange={(e) => setAltMax(Number(e.target.value))}
              className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono-tabular"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">
              AST / SGOT Maks (U/L)
            </label>
            <input
              type="number"
              min={10}
              value={astMax}
              onChange={(e) => setAstMax(Number(e.target.value))}
              className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono-tabular"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">
              ALP Maks (U/L)
            </label>
            <input
              type="number"
              min={20}
              value={alpMax}
              onChange={(e) => setAlpMax(Number(e.target.value))}
              className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono-tabular"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">
              Total Bilirubin Maks (µmol/L)
            </label>
            <input
              type="number"
              min={5}
              value={biliMax}
              onChange={(e) => setBiliMax(Number(e.target.value))}
              className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono-tabular"
            />
          </div>
        </div>
      </div>

      <div className="flex justify-end border-t border-[#E2E8F0] pt-4">
        <button
          type="submit"
          className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-[#0F766E] px-4 py-2 text-sm font-medium text-white hover:bg-[#115E59]"
        >
          <Save className="h-4 w-4" />
          <span>Simpan Konfigurasi SOP</span>
        </button>
      </div>
    </form>
  );
};
