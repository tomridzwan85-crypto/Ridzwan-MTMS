import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { useToast } from '../hooks/useToast';
import { apiClient, ApiConflictError } from '../services/apiClient';
import { createInitialDatabase } from '../services/storageService';
import type { AppPageId, AuthSession, MtmsDatabase } from '../types';

export type DispensiTabId = 'kaunter' | 'dbb_khas' | 'kelayakan' | 'bypass';
export type SettingsTabId =
  | 'fasiliti'
  | 'staf'
  | 'sop'
  | 'offline'
  | 'sandaran';
export type ReferenceTabId = 'workflow' | 'panduan' | 'sop' | 'admin';
export type ReportTabId =
  | 'harian'
  | 'reten'
  | 'individu'
  | 'beban_kerja'
  | 'insiden'
  | 'dokumen'
  | 'audit';
export type SyncConnectionState =
  | 'offline'
  | 'connected'
  | 'syncing'
  | 'reconnecting';

interface AppContextValue {
  db: MtmsDatabase;
  serverRevision: number;
  connectedCounters: number;
  syncState: SyncConnectionState;
  activePage: AppPageId;
  setActivePage: (page: AppPageId) => void;
  dispensiTab: DispensiTabId;
  setDispensiTab: (tab: DispensiTabId) => void;
  dispensiPatientId: string | null;
  setDispensiPatientId: (patientId: string | null) => void;
  openDispensi: (tab?: DispensiTabId, patientId?: string) => void;
  reportsTab: ReportTabId;
  setReportsTab: (tab: ReportTabId) => void;
  reportsTargetPeriod: { year: number; month: number } | null;
  setReportsTargetPeriod: (period: { year: number; month: number } | null) => void;
  openReports: (
    tab?: ReportTabId,
    period?: { year: number; month: number },
  ) => void;
  settingsTab: SettingsTabId;
  setSettingsTab: (tab: SettingsTabId) => void;
  openSettings: (tab?: SettingsTabId) => void;
  referenceTab: ReferenceTabId;
  setReferenceTab: (tab: ReferenceTabId) => void;
  openReference: (tab?: ReferenceTabId) => void;
  updateDb: (updater: (prev: MtmsDatabase) => MtmsDatabase) => void;
  replaceDb: (
    nextDb: MtmsDatabase,
    options?: { fromServer?: boolean; revision?: number },
  ) => void;
  connectLiveSync: (token: string, initialDb?: MtmsDatabase) => void;
  disconnectLiveSync: () => void;
  refreshFromServer: () => Promise<void>;
}

export const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const { showToast } = useToast();
  const [db, setDb] = useState<MtmsDatabase>(() => createInitialDatabase());
  const [serverRevision, setServerRevision] = useState<number>(1);
  const [connectedCounters, setConnectedCounters] = useState<number>(1);
  const [syncState, setSyncState] = useState<SyncConnectionState>('offline');
  const [activePage, setActivePageState] = useState<AppPageId>('dashboard');
  const [dispensiTab, setDispensiTab] = useState<DispensiTabId>('kaunter');
  const [dispensiPatientId, setDispensiPatientId] = useState<string | null>(
    null,
  );
  const [reportsTab, setReportsTab] = useState<ReportTabId>('harian');
  const [reportsTargetPeriod, setReportsTargetPeriod] = useState<{
    year: number;
    month: number;
  } | null>(null);
  const [settingsTab, setSettingsTab] = useState<SettingsTabId>('fasiliti');
  const [referenceTab, setReferenceTab] = useState<ReferenceTabId>('workflow');

  const dbRef = useRef<MtmsDatabase>(db);
  const revisionRef = useRef<number>(serverRevision);
  const syncQueueRef = useRef<Promise<void>>(Promise.resolve());
  const refreshInFlightRef = useRef<Promise<void> | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const activeTokenRef = useRef<string>('');
  const manualDisconnectRef = useRef<boolean>(false);

  const applyServerSnapshot = useCallback(
    (nextDb: MtmsDatabase, revision?: number, counters?: number) => {
      const rev = revision ?? nextDb.serverRevision ?? revisionRef.current;
      const normalized: MtmsDatabase = {
        ...nextDb,
        serverRevision: rev,
      };
      dbRef.current = normalized;
      revisionRef.current = rev;
      setDb(normalized);
      setServerRevision(rev);
      if (typeof counters === 'number') {
        setConnectedCounters(Math.max(1, counters));
      }
    },
    [],
  );

  const refreshFromServer = useCallback(async () => {
    const token = apiClient.getToken();
    if (!token) return;
    if (refreshInFlightRef.current) {
      return refreshInFlightRef.current;
    }
    const pending = apiClient
      .get<{
        db: MtmsDatabase;
        serverRevision: number;
        connectedCounters?: number;
      }>('/db', token)
      .then((res) => {
        applyServerSnapshot(res.db, res.serverRevision, res.connectedCounters);
      })
      .finally(() => {
        refreshInFlightRef.current = null;
      });
    refreshInFlightRef.current = pending;
    return pending;
  }, [applyServerSnapshot]);

  const setActivePage = useCallback(
    (page: AppPageId) => {
      setActivePageState(page);
      if (apiClient.getToken()) {
        refreshFromServer().catch(() => undefined);
      }
    },
    [refreshFromServer],
  );

  const queueServerCommit = useCallback(
    (candidateDb: MtmsDatabase, expectedRevision: number) => {
      const token = apiClient.getToken();
      if (!token) return;

      syncQueueRef.current = syncQueueRef.current
        .then(async () => {
          setSyncState('syncing');
          const res = await apiClient.put<{
            db: MtmsDatabase;
            serverRevision: number;
            connectedCounters?: number;
          }>(
            '/db',
            {
              db: candidateDb,
              expectedRevision: revisionRef.current || expectedRevision,
            },
            token,
          );
          applyServerSnapshot(
            res.db,
            res.serverRevision,
            res.connectedCounters,
          );
          setSyncState('connected');
        })
        .catch(async (err) => {
          if (err instanceof ApiConflictError) {
            const payload = err.latestPayload as {
              db?: MtmsDatabase;
              serverRevision?: number;
            };
            if (payload?.db) {
              applyServerSnapshot(payload.db, payload.serverRevision);
            } else {
              await refreshFromServer().catch(() => undefined);
            }
            showToast(
              'warning',
              'Data Disegerakkan Semula (Konflik Kaunter)',
              'Kaunter lain telah menyimpan perubahan lebih awal. Paparan terkini daripada pelayan telah dimuatkan — sila semak dan cuba tindakan anda semula jika perlu.',
            );
            setSyncState('connected');
            return;
          }
          showToast(
            'error',
            'Gagal Menyegerak ke Pelayan',
            err instanceof Error
              ? err.message
              : 'Sambungan ke pelayan klinik terganggu.',
          );
          setSyncState('reconnecting');
        });
    },
    [applyServerSnapshot, refreshFromServer, showToast],
  );

  const openWebSocket = useCallback(
    (token: string) => {
      if (!token) return;
      if (wsRef.current) {
        try {
          wsRef.current.close();
        } catch {
          // ignore
        }
        wsRef.current = null;
      }

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws?token=${encodeURIComponent(token)}`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        setSyncState('connected');
        refreshFromServer().catch(() => undefined);
      };

      ws.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data as string) as {
            type: string;
            db?: MtmsDatabase;
            serverRevision?: number;
            connectedCounters?: number;
          };
          if (payload.type === 'presence:update') {
            if (typeof payload.connectedCounters === 'number') {
              setConnectedCounters(Math.max(1, payload.connectedCounters));
            }
          } else if (payload.type === 'db:sync' && payload.db) {
            const incomingRev =
              payload.serverRevision ?? payload.db.serverRevision ?? 1;
            if (incomingRev >= revisionRef.current) {
              applyServerSnapshot(
                payload.db,
                incomingRev,
                payload.connectedCounters,
              );
            }
          }
        } catch {
          // ignore malformed messages
        }
      };

      ws.onclose = () => {
        if (manualDisconnectRef.current || !activeTokenRef.current) {
          setSyncState('offline');
          return;
        }
        setSyncState('reconnecting');
        if (reconnectTimerRef.current !== null) {
          window.clearTimeout(reconnectTimerRef.current);
        }
        reconnectTimerRef.current = window.setTimeout(() => {
          if (activeTokenRef.current && !manualDisconnectRef.current) {
            openWebSocket(activeTokenRef.current);
          }
        }, 2500);
      };
    },
    [applyServerSnapshot, refreshFromServer],
  );

  const connectLiveSync = useCallback(
    (token: string, initialDb?: MtmsDatabase) => {
      manualDisconnectRef.current = false;
      activeTokenRef.current = token;
      apiClient.setToken(token);
      if (initialDb) {
        applyServerSnapshot(initialDb, initialDb.serverRevision || 1);
      }
      openWebSocket(token);
    },
    [applyServerSnapshot, openWebSocket],
  );

  const disconnectLiveSync = useCallback(() => {
    manualDisconnectRef.current = true;
    activeTokenRef.current = '';
    apiClient.clearToken();
    if (reconnectTimerRef.current !== null) {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {
        // ignore
      }
      wsRef.current = null;
    }
    setSyncState('offline');
    setConnectedCounters(1);
    const cleanBlank = createInitialDatabase();
    dbRef.current = cleanBlank;
    setDb(cleanBlank);
  }, []);

  useEffect(() => {
    return () => {
      manualDisconnectRef.current = true;
      if (reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current);
      }
      if (wsRef.current) {
        try {
          wsRef.current.close();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  const openDispensi = useCallback(
    (tab: DispensiTabId = 'kaunter', patientId?: string) => {
      setDispensiTab(tab);
      if (patientId) {
        setDispensiPatientId(patientId);
      }
      setActivePage('dispensi');
    },
    [setActivePage],
  );

  const openReports = useCallback(
    (tab: ReportTabId = 'harian', period?: { year: number; month: number }) => {
      setReportsTab(tab);
      if (period) {
        setReportsTargetPeriod(period);
      }
      setActivePage('reports');
    },
    [setActivePage],
  );

  const openSettings = useCallback(
    (tab: SettingsTabId = 'fasiliti') => {
      setSettingsTab(tab);
      setActivePage('settings');
    },
    [setActivePage],
  );

  const openReference = useCallback(
    (tab: ReferenceTabId = 'workflow') => {
      setReferenceTab(tab);
      setActivePage('reference');
    },
    [setActivePage],
  );

  const updateDb = useCallback(
    (updater: (prev: MtmsDatabase) => MtmsDatabase) => {
      const prev = dbRef.current;
      const expectedRev = revisionRef.current;
      const next = updater(prev);
      const nextOptimistic: MtmsDatabase = {
        ...next,
        serverRevision: expectedRev,
      };
      dbRef.current = nextOptimistic;
      setDb(nextOptimistic);
      queueServerCommit(nextOptimistic, expectedRev);
    },
    [queueServerCommit],
  );

  const replaceDb = useCallback(
    (
      nextDb: MtmsDatabase,
      options?: { fromServer?: boolean; revision?: number },
    ) => {
      if (options?.fromServer) {
        applyServerSnapshot(nextDb, options.revision);
        return;
      }
      const expectedRev = revisionRef.current;
      dbRef.current = nextDb;
      setDb(nextDb);
      queueServerCommit(nextDb, expectedRev);
    },
    [applyServerSnapshot, queueServerCommit],
  );

  return (
    <AppContext.Provider
      value={{
        db,
        serverRevision,
        connectedCounters,
        syncState,
        activePage,
        setActivePage,
        dispensiTab,
        setDispensiTab,
        dispensiPatientId,
        setDispensiPatientId,
        openDispensi,
        reportsTab,
        setReportsTab,
        reportsTargetPeriod,
        setReportsTargetPeriod,
        openReports,
        settingsTab,
        setSettingsTab,
        openSettings,
        referenceTab,
        setReferenceTab,
        openReference,
        updateDb,
        replaceDb,
        connectLiveSync,
        disconnectLiveSync,
        refreshFromServer,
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
