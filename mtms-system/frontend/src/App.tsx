import React from 'react';
import { ToastContainer } from './components/common/ToastContainer';
import { AppShell } from './components/layout/AppShell';
import { AppProvider, useAppContext } from './context/AppContext';
import { AuthProvider } from './context/AuthContext';
import { FacilityProvider } from './context/FacilityContext';
import { ToastProvider } from './context/ToastContext';
import { useAuth } from './hooks/useAuth';
import { DashboardPage } from './pages/DashboardPage';
import { KaunterDispensiPage } from './pages/KaunterDispensiPage';
import { LoginPage } from './pages/LoginPage';
import { PatientRegistryPage } from './pages/PatientRegistryPage';
import { PsychotropicLedgerPage } from './pages/PsychotropicLedgerPage';
import { ReportsDocumentsPage } from './pages/ReportsDocumentsPage';
import { ScreeningLabPage } from './pages/ScreeningLabPage';
import { SystemReferencePage } from './pages/SystemReferencePage';
import { SystemSettingsPage } from './pages/SystemSettingsPage';

const MainRouter: React.FC = () => {
  const { session } = useAuth();
  const { activePage } = useAppContext();

  if (!session) {
    return <LoginPage />;
  }

  const renderPage = () => {
    switch (activePage) {
      case 'dashboard':
        return <DashboardPage />;
      case 'dispensi':
        return <KaunterDispensiPage />;
      case 'patients':
        return <PatientRegistryPage />;
      case 'screening':
        return <ScreeningLabPage />;
      case 'ledger':
        return <PsychotropicLedgerPage />;
      case 'reports':
        return <ReportsDocumentsPage />;
      case 'settings':
        return <SystemSettingsPage />;
      case 'reference':
        return <SystemReferencePage />;
      default:
        return <DashboardPage />;
    }
  };

  return <AppShell>{renderPage()}</AppShell>;
};

export default function App() {
  return (
    <ToastProvider>
      <AppProvider>
        <FacilityProvider>
          <AuthProvider>
            <MainRouter />
            <ToastContainer />
          </AuthProvider>
        </FacilityProvider>
      </AppProvider>
    </ToastProvider>
  );
}
