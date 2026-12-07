import React from 'react';
import {
  Activity,
  BookOpen,
  CalendarDays,
  ClipboardCheck,
  FileBarChart2,
  HelpCircle,
  LogOut,
  Settings,
  Users,
  X,
} from 'lucide-react';
import { useAppContext } from '../../context/AppContext';
import { useAuth } from '../../hooks/useAuth';
import { useFacilitySettings } from '../../hooks/useFacilitySettings';
import type { AppPageId } from '../../types';

interface SidebarProps {
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

interface NavItem {
  id: AppPageId;
  subCode: string;
  label: string;
  subtitle: string;
  icon: React.ReactNode;
  adminOnly?: boolean;
}

interface NavFilingGroup {
  groupCode: string;
  groupTitle: string;
  items: NavItem[];
}

const NAV_FILING_GROUPS: NavFilingGroup[] = [
  {
    groupCode: '01',
    groupTitle: 'Operasi Klinikal',
    items: [
      {
        id: 'dashboard',
        subCode: '1.1',
        label: 'Papan Pemuka',
        subtitle: 'Kalendar rawatan bulanan',
        icon: <CalendarDays className="h-4 w-4 shrink-0" />,
      },
      {
        id: 'dispensi',
        subCode: '1.2',
        label: 'Kaunter Dispensi',
        subtitle: 'DOT, DBB (1–6 Btl), Split & TCA',
        icon: <ClipboardCheck className="h-4 w-4 shrink-0" />,
      },
    ],
  },
  {
    groupCode: '02',
    groupTitle: 'Pesakit & Klinikal',
    items: [
      {
        id: 'patients',
        subCode: '2.1',
        label: 'Daftar Pesakit',
        subtitle: 'Profil & preskripsi',
        icon: <Users className="h-4 w-4 shrink-0" />,
      },
      {
        id: 'screening',
        subCode: '2.2',
        label: 'Saringan & Makmal',
        subtitle: 'Urin, LFT, TB, EKG & MO',
        icon: <Activity className="h-4 w-4 shrink-0" />,
      },
    ],
  },
  {
    groupCode: '03',
    groupTitle: 'Kawalan Stok',
    items: [
      {
        id: 'ledger',
        subCode: '3.1',
        label: 'Lejar Psikotropik',
        subtitle: 'Lampiran 22 & imbangan',
        icon: <BookOpen className="h-4 w-4 shrink-0" />,
      },
    ],
  },
  {
    groupCode: '04',
    groupTitle: 'Pelaporan & Pentadbiran',
    items: [
      {
        id: 'reports',
        subCode: '4.1',
        label: 'Laporan & Dokumen',
        subtitle: 'Harian, Reten & Rasmi',
        icon: <FileBarChart2 className="h-4 w-4 shrink-0" />,
      },
      {
        id: 'settings',
        subCode: '4.2',
        label: 'Tetapan Sistem',
        subtitle: 'Fasiliti, staf & SOP',
        icon: <Settings className="h-4 w-4 shrink-0" />,
        adminOnly: true,
      },
    ],
  },
  {
    groupCode: '05',
    groupTitle: 'Rujukan & Bantuan',
    items: [
      {
        id: 'reference',
        subCode: '5.1',
        label: 'Rujukan & Workflow',
        subtitle: 'Panduan, SOP & Admin',
        icon: <HelpCircle className="h-4 w-4 shrink-0" />,
      },
    ],
  },
];

export const Sidebar: React.FC<SidebarProps> = ({
  mobileOpen,
  onCloseMobile,
}) => {
  const { db, activePage, setActivePage, openSettings, openReference } =
    useAppContext();
  const { session, permissions, logout } = useAuth();
  const { facility } = useFacilitySettings();

  const pendingAccountTasks = permissions.canAccessSettings
    ? (db.staffAccountRequests || []).filter(
        (r) => r.status === 'Menunggu Kelulusan',
      ).length
    : 0;

  const pendingReferralTasks = permissions.canAccessSettings
    ? (db.adminReferrals || []).filter(
        (r) => r.status === 'Menunggu Admin',
      ).length
    : 0;

  const handleSelect = (page: AppPageId) => {
    if (page === 'settings' && pendingAccountTasks > 0) {
      openSettings('staf');
    } else if (page === 'reference' && pendingReferralTasks > 0) {
      openReference('admin');
    } else {
      setActivePage(page);
    }
    onCloseMobile();
  };

  const navContent = (
    <div className="flex h-full flex-col bg-white border-r border-[#E2E8F0]">
      <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#0F766E] text-sm font-bold text-white">
              M
            </span>
            <div className="min-w-0">
              <p className="truncate font-display text-base font-bold tracking-tight text-slate-900">
                MTMS KKM
              </p>
              <p className="truncate text-[11px] text-slate-500 font-mono-tabular">
                {facility.facilityCode}
              </p>
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Tutup menu"
          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Hierarchical Filing Navigation: Kategori Besar -> Sub-Kategori */}
      <nav className="flex-1 space-y-4 overflow-y-auto px-3 py-4">
        {NAV_FILING_GROUPS.map((group) => {
          const visibleItems = group.items.filter(
            (item) => !item.adminOnly || permissions.canAccessSettings,
          );
          if (visibleItems.length === 0) return null;

          return (
            <div key={group.groupCode} className="space-y-1">
              <div className="flex items-center gap-1.5 px-2.5 pb-1">
                <span className="font-mono-tabular text-[11px] font-bold text-[#0F766E]">
                  {group.groupCode}.
                </span>
                <span className="truncate text-[11px] font-bold tracking-wide text-slate-500">
                  {group.groupTitle}
                </span>
              </div>

              {visibleItems.map((item) => {
                const isActive = activePage === item.id;
                const hasPendingAlert =
                  (item.id === 'settings' && pendingAccountTasks > 0) ||
                  (item.id === 'reference' && pendingReferralTasks > 0);
                const displaySubtitle =
                  item.id === 'settings' && pendingAccountTasks > 0
                    ? `${pendingAccountTasks} tugasan kelulusan menunggu`
                    : item.id === 'reference' && pendingReferralTasks > 0
                      ? `${pendingReferralTasks} rujukan admin menunggu`
                      : item.subtitle;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelect(item.id)}
                    className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors ${
                      isActive
                        ? 'bg-[#0F766E] text-white'
                        : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <span className={isActive ? 'text-white' : 'text-slate-500'}>
                      {item.icon}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold leading-tight whitespace-nowrap">
                        <span
                          className={`mr-1 font-mono-tabular ${
                            isActive ? 'text-teal-100' : 'text-slate-400'
                          }`}
                        >
                          {item.subCode}
                        </span>
                        {item.label}
                      </p>
                      <p
                        className={`mt-0.5 truncate text-[10px] ${
                          isActive
                            ? 'text-teal-100'
                            : hasPendingAlert
                              ? 'font-semibold text-[#D97706]'
                              : 'text-slate-400'
                        }`}
                      >
                        {displaySubtitle}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          );
        })}
      </nav>

      <div className="border-t border-[#E2E8F0] p-4">
        <div className="mb-3 min-w-0">
          <p className="truncate text-sm font-semibold text-slate-900">
            {session?.fullName}
          </p>
          <p className="truncate text-xs text-slate-500">{session?.role}</p>
        </div>
        <button
          type="button"
          onClick={logout}
          className="flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-rose-700"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span>Log Keluar</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside className="no-print hidden w-[272px] shrink-0 lg:block">
        <div className="sticky top-0 h-screen">{navContent}</div>
      </aside>

      {mobileOpen && (
        <div className="no-print fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={onCloseMobile}
          />
          <aside className="relative z-50 h-full w-[276px] max-w-[85vw]">
            {navContent}
          </aside>
        </div>
      )}
    </>
  );
};
