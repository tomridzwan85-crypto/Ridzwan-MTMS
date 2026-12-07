import React, { createContext, useCallback, useEffect, useState } from 'react';
import {
  ROLE_PERMISSIONS,
  type RolePermissions,
} from '../constants/rolesAndPermissions';
import { apiClient } from '../services/apiClient';
import type { AuthSession, FacilitySettings, MtmsDatabase } from '../types';
import { useAppContext } from './AppContext';

interface AuthContextValue {
  session: AuthSession | null;
  permissions: RolePermissions;
  needsAdminSetup: boolean;
  authStatusLoading: boolean;
  serverFacilityPreview: FacilitySettings | null;
  login: (username: string, password: string) => Promise<AuthSession>;
  setupInitialAdmin: (payload: {
    fullName: string;
    password: string;
    mmcOrRegistrationNo?: string;
  }) => Promise<AuthSession>;
  logout: () => Promise<void>;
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
  const { setActivePage, connectLiveSync, disconnectLiveSync } = useAppContext();
  const [session, setSession] = useState<AuthSession | null>(null);
  const [needsAdminSetup, setNeedsAdminSetup] = useState<boolean>(false);
  const [authStatusLoading, setAuthStatusLoading] = useState<boolean>(true);
  const [serverFacilityPreview, setServerFacilityPreview] =
    useState<FacilitySettings | null>(null);

  useEffect(() => {
    apiClient.setOnUnauthorized(() => {
      disconnectLiveSync();
      setSession(null);
      setActivePage('dashboard');
    });
    return () => {
      apiClient.setOnUnauthorized(undefined);
    };
  }, [disconnectLiveSync, setActivePage]);

  useEffect(() => {
    let active = true;
    apiClient
      .get<{
        needsAdminSetup: boolean;
        facilitySettings?: FacilitySettings;
      }>('/auth/status')
      .then((res) => {
        if (!active) return;
        setNeedsAdminSetup(Boolean(res.needsAdminSetup));
        if (res.facilitySettings) {
          setServerFacilityPreview(res.facilitySettings);
        }
      })
      .catch(() => {
        // stay ready for login attempt
      })
      .finally(() => {
        if (active) setAuthStatusLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const setupInitialAdmin = useCallback(
    async (payload: {
      fullName: string;
      password: string;
      mmcOrRegistrationNo?: string;
    }) => {
      const res = await apiClient.post<{
        token: string;
        session: AuthSession;
        db: MtmsDatabase;
        serverRevision: number;
      }>('/auth/setup-admin', payload);

      connectLiveSync(res.token, {
        ...res.db,
        serverRevision: res.serverRevision,
      });
      setNeedsAdminSetup(false);
      setSession(res.session);
      setActivePage('dashboard');
      return res.session;
    },
    [connectLiveSync, setActivePage],
  );

  const login = useCallback(
    async (username: string, password: string) => {
      const res = await apiClient.post<{
        token: string;
        session: AuthSession;
        db: MtmsDatabase;
        serverRevision: number;
      }>('/auth/login', { username, password });

      connectLiveSync(res.token, {
        ...res.db,
        serverRevision: res.serverRevision,
      });
      setNeedsAdminSetup(false);
      setSession(res.session);
      setActivePage('dashboard');
      return res.session;
    },
    [connectLiveSync, setActivePage],
  );

  const logout = useCallback(async () => {
    try {
      if (apiClient.getToken()) {
        await apiClient.post('/auth/logout', {});
      }
    } catch {
      // ignore network failures during logout
    }
    disconnectLiveSync();
    setSession(null);
    setActivePage('dashboard');
    try {
      const status = await apiClient.get<{ needsAdminSetup: boolean }>(
        '/auth/status',
      );
      setNeedsAdminSetup(Boolean(status.needsAdminSetup));
    } catch {
      // ignore
    }
  }, [disconnectLiveSync, setActivePage]);

  const permissions = session
    ? ROLE_PERMISSIONS[session.role]
    : GUEST_PERMISSIONS;

  return (
    <AuthContext.Provider
      value={{
        session,
        permissions,
        needsAdminSetup,
        authStatusLoading,
        serverFacilityPreview,
        login,
        setupInitialAdmin,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};
