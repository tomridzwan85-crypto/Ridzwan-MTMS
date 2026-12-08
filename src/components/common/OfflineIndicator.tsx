import React from 'react';
import { WifiOff, Database } from 'lucide-react';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';

interface OfflineIndicatorProps {
  className?: string;
}

export const OfflineIndicator: React.FC<OfflineIndicatorProps> = ({ className = '' }) => {
  const isOnline = useOnlineStatus();

  if (!isOnline) {
    return (
      <div
        className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-md bg-amber-500 text-white shadow-xs animate-pulse ${className}`}
        title="Tiada sambungan internet luar. Sistem berjalan 100% pada pangkalan data SQLite tempatan (WAL mode). Semua rekod selamat."
      >
        <WifiOff className="w-3.5 h-3.5" />
        <span className="hidden sm:inline">Luar Talian (SQLite Beroperasi)</span>
        <span className="sm:hidden">Offline</span>
      </div>
    );
  }

  return (
    <div
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200/60 ${className}`}
      title="Sistem bersambung terus dengan SQLite3 Tempatan (mtms-clinic.db) & Kaunter Klinik"
    >
      <Database className="w-3.5 h-3.5 text-emerald-600" />
      <span className="hidden md:inline">SQLite Tempatan Aktif</span>
      <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
    </div>
  );
};
