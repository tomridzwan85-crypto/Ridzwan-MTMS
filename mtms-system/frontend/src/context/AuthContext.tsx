import React, { createContext, useCallback, useState } from 'react';
import { ROLE_PERMISSIONS, type RolePermissions } from '../constants/rolesAndPermissions';
import type { AuthSession } from '../types';
import { appendAuditLog } from '../services/auditService';
import { authenticateUser } from '../services/authService';
import {
  loadActiveSession,
  saveActiveSession,
} from '../services/storageService';
import { useAppContext } from './AppContext';

interface AuthContextValue {
  session: AuthSession | null;
  permissions: RolePermissions;
  login: (username: string, password: string) => AuthSession;
  logout: () => void;
}

const GUEST_PERMISSIONS: RolePermissions = {
  canAccessSettings: false,
  canManageUsers: false,
  canRegisterPatient: false,
  canDeletePatient: false,
  canDispenseDot: false,
  canOverrideMissedDose: false,
  canApproveDbb: false,
  canApproveDbbBypass: false,
  canDispenseDbb: false,
  canAddLedgerStockIn: false,
  canAmendLedger: false,
  canDoDailyReconciliation: false,
  canRecordClinicalScreening: false,
  canOverrideLftStatus: false,
  canManageReportsAndIncidents: false,
};

export const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const { db, updateDb, setActivePage } = useAppContext();
  const [session, setSession] = useState<AuthSession | null>(() =>
    loadActiveSession(),
  );

  const login = useCallback(
    (username: string, password: string) => {
      const { db: nextDb, session: newSession } = authenticateUser(
        db,
        username,
        password,
      );
      updateDb(() => nextDb);
      saveActiveSession(newSession);
      setSession(newSession);
      setActivePage('dashboard');
      return newSession;
    },
    [db, updateDb, setActivePage],
  );

  const logout = useCallback(() => {
    const current = session;
    if (current) {
      updateDb((prev) =>
        appendAuditLog(
          prev,
          current,
          'Auth',
          'LOG_KELUAR',
          `${current.fullName} telah log keluar daripada sistem.`,
        ),
      );
    }
    saveActiveSession(null);
    setSession(null);
    setActivePage('dashboard');
  }, [session, updateDb, setActivePage]);

  const permissions = session
    ? ROLE_PERMISSIONS[session.role]
    : GUEST_PERMISSIONS;

  return (
    <AuthContext.Provider value={{ session, permissions, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
};
