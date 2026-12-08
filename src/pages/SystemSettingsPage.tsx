import React from 'react';
import { ShieldAlert } from 'lucide-react';
import { BackupDataTab } from '../components/settings/BackupDataTab';
import { FacilityProfileTab } from '../components/settings/FacilityProfileTab';
import { OfflineReadinessTab } from '../components/settings/OfflineReadinessTab';
import { SopConfigTab } from '../components/settings/SopConfigTab';
import { UserManagementTab } from '../components/settings/UserManagementTab';
import { useAppContext, type SettingsTabId } from '../context/AppContext';
import { useAuth } from '../hooks/useAuth';

export const SystemSettingsPage: React.FC = () => {
  const { db, settingsTab: activeTab, setSettingsTab: setActiveTab } =
    useAppContext();
  const { permissions } = useAuth();

  if (!permissions.canAccessSettings) {
    return (
      <div className="rounded-xl border border-rose-200 bg-[#FFF1F2] p-6 text-rose-950">
        <div className="flex items-start gap-3">
          <ShieldAlert className="h-5 w-5 shrink-0 text-[#E11D48]" />
          <div>
            <h2 className="text-sm font-semibold">
              Akses Dihalang (Khusus Admin Sahaja)
            </h2>
            <p className="mt-1 text-xs text-rose-800">
              Hanya pengguna berperanan Admin dibenarkan mengubah profil fasiliti, akaun staf, konfigurasi SOP dan sandaran pangkalan data.
            </p>
          </div>
        </div>
      </div>
    );
  }

  const pendingTaskCount = (db.staffAccountRequests || []).filter(
    (r) => r.status === 'Menunggu Kelulusan',
  ).length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-1 rounded-xl border border-[#E2E8F0] bg-white p-2">
        {[
          { id: 'fasiliti', label: 'Profil Fasiliti & Pengepala' },
          {
            id: 'staf',
            label:
              pendingTaskCount > 0
                ? `Staf & Akses (${pendingTaskCount} Tugasan)`
                : 'Staf & Akses',
          },
          { id: 'sop', label: 'Konfigurasi SOP' },
          { id: 'offline', label: 'Kesiapsiagaan Luar Talian (Offline)' },
          { id: 'sandaran', label: 'Database Backup & Recovery' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id as SettingsTabId)}
            className={`whitespace-nowrap rounded-lg px-4 py-2 text-xs font-medium transition-colors ${
              activeTab === tab.id
                ? 'bg-[#0F766E] text-white'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'fasiliti' && <FacilityProfileTab />}
      {activeTab === 'staf' && <UserManagementTab />}
      {activeTab === 'sop' && <SopConfigTab />}
      {activeTab === 'offline' && <OfflineReadinessTab />}
      {activeTab === 'sandaran' && <BackupDataTab />}
    </div>
  );
};
