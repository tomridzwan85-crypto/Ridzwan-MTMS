import React from 'react';
import { Menu } from 'lucide-react';
import { useAppContext } from '../../context/AppContext';
import { useFacilitySettings } from '../../hooks/useFacilitySettings';
import { formatMalayDate, getTodayIsoDate } from '../../utils/dateFormatters';
import type { AppPageId } from '../../types';
import { OfflineIndicator } from '../common/OfflineIndicator';
import { PWAInstallButton } from '../common/PWAInstallButton';

const PAGE_META: Record<
  AppPageId,
  { category: string; subCode: string; title: string }
> = {
  dashboard: {
    category: '01. Operasi Klinikal',
    subCode: '1.1',
    title: 'Papan Pemuka & Kalendar Rawatan',
  },
  dispensi: {
    category: '01. Operasi Klinikal',
    subCode: '1.2',
    title: 'Kaunter Dispensi (DOT, DBB, Split & TCA)',
  },
  patients: {
    category: '02. Pesakit & Klinikal',
    subCode: '2.1',
    title: 'Daftar & Profil Pesakit',
  },
  screening: {
    category: '02. Pesakit & Klinikal',
    subCode: '2.2',
    title: 'Saringan Makmal, Urin & Susulan Klinikal',
  },
  ledger: {
    category: '03. Kawalan Stok',
    subCode: '3.1',
    title: 'Lejar Bahan Psikotropik (Lampiran 22)',
  },
  reports: {
    category: '04. Pelaporan & Pentadbiran',
    subCode: '4.1',
    title: 'Laporan Operasi, Reten & Dokumen Rasmi',
  },
  settings: {
    category: '04. Pelaporan & Pentadbiran',
    subCode: '4.2',
    title: 'Tetapan Sistem & Konfigurasi SOP',
  },
  reference: {
    category: '05. Rujukan & Bantuan',
    subCode: '5.1',
    title: 'Rujukan Penggunaan & Aliran Kerja Sistem',
  },
};

interface TopHeaderProps {
  onOpenMobileMenu: () => void;
}

export const TopHeader: React.FC<TopHeaderProps> = ({
  onOpenMobileMenu,
}) => {
  const { activePage, setActivePage, connectedCounters } = useAppContext();
  const { facility } = useFacilitySettings();
  const today = formatMalayDate(getTodayIsoDate());
  const meta = PAGE_META[activePage];

  return (
    <header
      data-app-header="true"
      className="no-print sticky top-0 z-20 flex items-center justify-between gap-4 border-b border-[#E2E8F0] bg-white px-4 py-3 sm:px-6"
    >
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Buka menu navigasi"
          className="rounded-lg border border-[#E2E8F0] p-2 text-slate-600 hover:bg-slate-50 lg:hidden"
        >
          <Menu className="h-4 w-4" />
        </button>
        <div className="min-w-0">
          <p className="truncate text-[11px] font-medium text-slate-500">
            <span className="font-semibold text-[#0F766E]">{meta.category}</span>
            <span className="mx-1.5" aria-hidden="true">
              /
            </span>
            <span className="font-mono-tabular">{meta.subCode}</span>
            <span className="mx-1.5" aria-hidden="true">
              ·
            </span>
            <span>{facility.facilityName}</span>
            <span className="mx-1.5" aria-hidden="true">
              ·
            </span>
            <span className="tabular-nums">{today}</span>
            {connectedCounters > 1 && (
              <>
                <span className="mx-1.5" aria-hidden="true">
                  ·
                </span>
                <span className="font-mono-tabular text-[#0F766E]">
                  {connectedCounters} Kaunter Aktif
                </span>
              </>
            )}
          </p>
          <h1 className="truncate font-display text-base font-semibold text-slate-900 sm:text-lg">
            {meta.title}
          </h1>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <OfflineIndicator />
        <PWAInstallButton variant="compact" />
        {activePage !== 'reference' && (
          <button
            type="button"
            onClick={() => setActivePage('reference')}
            className="whitespace-nowrap shrink-0 rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
          >
            Rujukan Sistem
          </button>
        )}
        {activePage !== 'dispensi' && (
          <button
            type="button"
            onClick={() => setActivePage('dispensi')}
            className="whitespace-nowrap shrink-0 rounded-lg bg-[#0F766E] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-[#115E59]"
          >
            Kaunter Dispensi
          </button>
        )}
      </div>
    </header>
  );
};
