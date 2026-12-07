import React, { useMemo, useState } from 'react';
import { useAppContext } from '../../context/AppContext';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { markMonthlyRetenSubmitted } from '../../services/reportsService';
import type { RetenTier } from '../../types';
import { getTodayIsoDate } from '../../utils/dateFormatters';
import { evaluateMonthlyRetenDeadline } from '../../utils/retenDeadline';
import { RetenDeadlineAlertModal } from '../common/RetenDeadlineAlertModal';
import { Sidebar } from './Sidebar';
import { TopHeader } from './TopHeader';

export const AppShell: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const { db, updateDb, activePage, openReports } = useAppContext();
  const { session } = useAuth();
  const { showToast } = useToast();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [manualModalOpen, setManualModalOpen] = useState(false);

  const todayIso = getTodayIsoDate();
  const retenAlert = useMemo(
    () => evaluateMonthlyRetenDeadline(db, session?.role, todayIso),
    [db, session?.role, todayIso],
  );

  const isModalOpen = manualModalOpen;

  const handleCloseModal = () => {
    setManualModalOpen(false);
  };

  const handleOpenReportsFromModal = () => {
    setManualModalOpen(false);
    openReports('reten', {
      year: retenAlert.targetYear,
      month: retenAlert.targetMonth,
    });
  };

  const handleConfirmTierSubmitted = (tier: RetenTier) => {
    try {
      updateDb((prev) =>
        markMonthlyRetenSubmitted(prev, session, {
          year: retenAlert.targetYear,
          month: retenAlert.targetMonth,
          tier,
          submitted: true,
        }),
      );
      setManualModalOpen(false);
    } catch (err) {
      showToast(
        'error',
        'Gagal Mengesahkan Reten',
        err instanceof Error ? err.message : 'Sila cuba lagi.',
      );
    }
  };

  return (
    <div className="flex min-h-screen bg-[#F8FAFC] text-slate-900">
      <Sidebar
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <TopHeader onOpenMobileMenu={() => setMobileOpen(true)} />
        <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 sm:p-6">
          {children}
        </main>
      </div>

      <RetenDeadlineAlertModal
        open={isModalOpen}
        alert={retenAlert}
        onClose={handleCloseModal}
        onOpenReports={handleOpenReportsFromModal}
        onConfirmTierSubmitted={handleConfirmTierSubmitted}
      />
    </div>
  );
};
