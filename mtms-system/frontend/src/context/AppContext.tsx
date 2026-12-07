import React, { createContext, useCallback, useContext, useState } from 'react';
import type { AppPageId, AuthSession, MtmsDatabase } from '../types';
import {
  loadDatabase,
  saveDatabase,
} from '../services/storageService';

export type DispensiTabId = 'kaunter' | 'dbb_khas' | 'kelayakan' | 'bypass';

interface AppContextValue {
  db: MtmsDatabase;
  activePage: AppPageId;
  setActivePage: (page: AppPageId) => void;
  dispensiTab: DispensiTabId;
  setDispensiTab: (tab: DispensiTabId) => void;
  dispensiPatientId: string | null;
  setDispensiPatientId: (patientId: string | null) => void;
  openDispensi: (tab?: DispensiTabId, patientId?: string) => void;
  updateDb: (updater: (prev: MtmsDatabase) => MtmsDatabase) => void;
  replaceDb: (nextDb: MtmsDatabase) => void;
}

export const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [db, setDb] = useState<MtmsDatabase>(() => loadDatabase());
  const [activePage, setActivePage] = useState<AppPageId>('dashboard');
  const [dispensiTab, setDispensiTab] = useState<DispensiTabId>('kaunter');
  const [dispensiPatientId, setDispensiPatientId] = useState<string | null>(
    null,
  );

  const openDispensi = useCallback(
    (tab: DispensiTabId = 'kaunter', patientId?: string) => {
      setDispensiTab(tab);
      if (patientId) {
        setDispensiPatientId(patientId);
      }
      setActivePage('dispensi');
    },
    [],
  );

  const updateDb = useCallback(
    (updater: (prev: MtmsDatabase) => MtmsDatabase) => {
      setDb((prev) => {
        const next = updater(prev);
        saveDatabase(next);
        return next;
      });
    },
    [],
  );

  const replaceDb = useCallback((nextDb: MtmsDatabase) => {
    saveDatabase(nextDb);
    setDb(nextDb);
  }, []);

  return (
    <AppContext.Provider
      value={{
        db,
        activePage,
        setActivePage,
        dispensiTab,
        setDispensiTab,
        dispensiPatientId,
        setDispensiPatientId,
        openDispensi,
        updateDb,
        replaceDb,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useAppContext(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useAppContext mesti digunakan dalam AppProvider.');
  }
  return ctx;
}

export type SessionRef = AuthSession | null;
