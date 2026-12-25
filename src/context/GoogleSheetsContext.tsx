import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  clearSheetsAccessToken,
  getSheetsAccessToken,
  initGoogleAuth,
  signInWithGoogleSheets,
  signOutGoogleSheets,
} from '../services/googleAuth';
import { mapSheetsSnapshot, type MappedSheetsData } from '../services/sheetsMapper';
import type {
  ParsedDatabaseResult,
  SheetsConfigResponse,
  SheetsOperationLog,
  SheetsSyncSnapshot,
} from '../types/sheets';

interface GoogleSheetsContextValue {
  config: SheetsConfigResponse | null;
  isCheckingAuth: boolean;
  isSignedIn: boolean;
  isSigningIn: boolean;
  user: User | null;
  authError: string | null;
  syncing: boolean;
  syncingDbId: string | null;
  syncError: string | null;
  snapshot: SheetsSyncSnapshot | null;
  mapped: MappedSheetsData | null;
  logs: SheetsOperationLog[];
  lastSyncedAt: string | null;
  signIn: () => Promise<void>;
  signOut: () => Promise<void>;
  syncAll: (tokenOverride?: string) => Promise<SheetsSyncSnapshot | null>;
  syncDatabase: (databaseId: string) => Promise<ParsedDatabaseResult | null>;
  testWriteGuard: () => Promise<string>;
}

const GoogleSheetsContext = createContext<GoogleSheetsContextValue | null>(null);

export const GoogleSheetsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [config, setConfig] = useState<SheetsConfigResponse | null>(null);
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [isSignedIn, setIsSignedIn] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const [syncing, setSyncing] = useState(false);
  const [syncingDbId, setSyncingDbId] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<SheetsSyncSnapshot | null>(null);
  const [logs, setLogs] = useState<SheetsOperationLog[]>([]);

  // Fetch non-secret server registry metadata on mount
  useEffect(() => {
    let active = true;
    fetch('/api/sheets/config')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: SheetsConfigResponse | null) => {
        if (active && data) setConfig(data);
      })
      .catch(() => {
        // Leave config null until server responds
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const unsubscribe = initGoogleAuth(
      (signedInUser) => {
        setUser(signedInUser);
        setIsSignedIn(true);
        setIsCheckingAuth(false);
      },
      () => {
        setUser(null);
        setIsSignedIn(false);
        setIsCheckingAuth(false);
      }
    );
    return unsubscribe;
  }, []);

  const syncAll = useCallback(async (tokenOverride?: string): Promise<SheetsSyncSnapshot | null> => {
    const token = tokenOverride ?? getSheetsAccessToken();
    if (!token) {
      setIsSignedIn(false);
      setAuthError('Sesja Google wygasła lub nie została nawiązana. Zaloguj się przez Google.');
      return null;
    }

    setSyncing(true);
    setSyncError(null);
    try {
      const res = await fetch('/api/sheets/sync', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({}),
      });

      if (res.status === 401) {
        clearSheetsAccessToken();
        setIsSignedIn(false);
        setAuthError('Token Google wygasł (401). Zaloguj się ponownie przez Google.');
        return null;
      }

      if (!res.ok) {
        const errBody = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errBody.error || `Błąd serwera (${res.status}).`);
      }

      const data = (await res.json()) as SheetsSyncSnapshot;
      setSnapshot(data);
      setLogs(data.logs ?? []);
      return data;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Nieznany błąd podczas odczytu Google Sheets.';
      setSyncError(msg);
      return null;
    } finally {
      setSyncing(false);
    }
  }, []);

  const syncDatabase = useCallback(
    async (databaseId: string): Promise<ParsedDatabaseResult | null> => {
      const token = getSheetsAccessToken();
      if (!token) {
        setIsSignedIn(false);
        setAuthError('Zaloguj się przez Google, aby odświeżyć bazę.');
        return null;
      }

      setSyncingDbId(databaseId);
      setSyncError(null);
      try {
        const res = await fetch(`/api/sheets/database/${encodeURIComponent(databaseId)}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.status === 401) {
          clearSheetsAccessToken();
          setIsSignedIn(false);
          setAuthError('Token Google wygasł (401). Zaloguj się ponownie.');
          return null;
        }
        if (!res.ok) {
          const errBody = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(errBody.error || `Błąd odczytu bazy (${res.status}).`);
        }
        const updated = (await res.json()) as ParsedDatabaseResult;
        setSnapshot((prev) => {
          if (!prev) {
            return {
              syncedAt: updated.lastReadAt,
              readOnlyMode: config?.readOnlyMode ?? true,
              writeEnabled: config?.writeEnabled ?? false,
              totalDatabases: 1,
              connectedDatabases: updated.errorMessage ? 0 : 1,
              totalTables: updated.tablesCount,
              totalRecords: updated.recordsCount,
              totalDuplicates: updated.duplicatesCount,
              totalErrors: updated.errorMessage ? 1 : 0,
              databases: [updated],
              logs: [],
            };
          }
          const exists = prev.databases.some((d) => d.id === updated.id);
          const nextDbs = exists
            ? prev.databases.map((d) => (d.id === updated.id ? updated : d))
            : [...prev.databases, updated].sort((a, b) => a.order - b.order);
          return {
            ...prev,
            syncedAt: updated.lastReadAt,
            databases: nextDbs,
            totalDatabases: nextDbs.length,
            connectedDatabases: nextDbs.filter((d) => d.status === 'CONNECTED' || d.status === 'EMPTY').length,
            totalTables: nextDbs.reduce((s, d) => s + d.tablesCount, 0),
            totalRecords: nextDbs.reduce((s, d) => s + d.recordsCount, 0),
            totalDuplicates: nextDbs.reduce((s, d) => s + d.duplicatesCount, 0),
            totalErrors: nextDbs.filter((d) => d.errorMessage !== null).length,
          };
        });

        // Refresh sanitized logs from server
        const logsRes = await fetch('/api/sheets/logs', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (logsRes.ok) {
          const logData = (await logsRes.json()) as { logs?: SheetsOperationLog[] };
          if (logData.logs) setLogs(logData.logs);
        }
        return updated;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Błąd odczytu bazy Google Sheets.';
        setSyncError(msg);
        return null;
      } finally {
        setSyncingDbId(null);
      }
    },
    [config]
  );

  const signIn = useCallback(async () => {
    setIsSigningIn(true);
    setAuthError(null);
    setSyncError(null);
    try {
      const { user: signedInUser, accessToken } = await signInWithGoogleSheets();
      setUser(signedInUser);
      setIsSignedIn(true);
      await syncAll(accessToken);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Logowanie zostało anulowane lub zablokowane przez przeglądarkę.';
      setAuthError(msg);
    } finally {
      setIsSigningIn(false);
    }
  }, [syncAll]);

  const signOut = useCallback(async () => {
    await signOutGoogleSheets();
    setUser(null);
    setIsSignedIn(false);
    setSnapshot(null);
    setLogs([]);
    setSyncError(null);
  }, []);

  const testWriteGuard = useCallback(async (): Promise<string> => {
    const token = getSheetsAccessToken();
    if (!token) return 'Wymagane logowanie przez Google.';
    const res = await fetch('/api/sheets/write/propose', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ test: true }),
    });
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    return `HTTP ${res.status}: ${body.error ?? 'Operacja zablokowana'}`;
  }, []);

  const mapped = useMemo(() => (snapshot ? mapSheetsSnapshot(snapshot) : null), [snapshot]);

  const value = useMemo<GoogleSheetsContextValue>(
    () => ({
      config,
      isCheckingAuth,
      isSignedIn,
      isSigningIn,
      user,
      authError,
      syncing,
      syncingDbId,
      syncError,
      snapshot,
      mapped,
      logs,
      lastSyncedAt: snapshot?.syncedAt ?? null,
      signIn,
      signOut,
      syncAll,
      syncDatabase,
      testWriteGuard,
    }),
    [
      config,
      isCheckingAuth,
      isSignedIn,
      isSigningIn,
      user,
      authError,
      syncing,
      syncingDbId,
      syncError,
      snapshot,
      mapped,
      logs,
      signIn,
      signOut,
      syncAll,
      syncDatabase,
      testWriteGuard,
    ]
  );

  return React.createElement(GoogleSheetsContext.Provider, { value }, children);
};

export function useGoogleSheets(): GoogleSheetsContextValue {
  const ctx = useContext(GoogleSheetsContext);
  if (!ctx) {
    throw new Error('useGoogleSheets must be used within GoogleSheetsProvider');
  }
  return ctx;
}
