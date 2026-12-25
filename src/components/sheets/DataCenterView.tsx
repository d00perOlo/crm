import React, { useEffect, useMemo, useState } from 'react';
import { RefreshCw, Shield, Database, LogOut, CheckCircle2, AlertTriangle, ExternalLink } from 'lucide-react';
import { useCommander } from '../../context/CommanderContext';
import { useErp } from '../../context/ErpContext';
import { useGoogleSheets } from '../../context/GoogleSheetsContext';
import { isSafeHttpUrl } from '../../services/sheetsMapper';
import {
  AIRTABLE_MIGRATION_INDEX,
  AIRTABLE_MIGRATION_INDEX_SUMMARY,
} from '../../data/airtableFolderData';
import type { ParsedDatabaseResult, ParsedSheetTable, SheetDbStatus } from '../../types/sheets';
import { GoogleSignInButton } from './GoogleSignInButton';

type DcTab = 'CONNECTIONS' | 'MAPPING' | 'QUALITY' | 'LOGS' | 'ERRORS_CONFIG' | 'MIGRATION_INDEX';

const DB_STATUS_META: Record<SheetDbStatus | 'PENDING', { label: string; cls: string }> = {
  CONNECTED: { label: 'POŁĄCZONO', cls: 'bg-[#DFF0D8] text-[#005000] border-[#008000]' },
  EMPTY: { label: 'PUSTY ARKUSZ', cls: 'bg-[#FCF8E3] text-[#7A5900] border-[#B8860B]' },
  FORBIDDEN: { label: 'BRAK DOSTĘPU (403)', cls: 'bg-[#F2DEDE] text-[#800000] border-[#800000]' },
  UNAUTHORIZED: { label: 'WYMAGANA AUTORYZACJA (401)', cls: 'bg-[#F2DEDE] text-[#800000] border-[#800000]' },
  NOT_FOUND: { label: 'NIE ZNALEZIONO (404)', cls: 'bg-[#F2DEDE] text-[#800000] border-[#800000]' },
  ERROR: { label: 'BŁĄD ODCZYTU', cls: 'bg-[#F2DEDE] text-[#800000] border-[#800000]' },
  PENDING: { label: 'NIEODCZYTANO', cls: 'bg-[#EFEFEF] text-[#404040] border-[#808080]' },
};

function fmtTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  return iso.replace('T', ' ').slice(0, 19);
}

export const DataCenterView: React.FC = () => {
  const {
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
    lastSyncedAt,
    signIn,
    signOut,
    syncAll,
    syncDatabase,
    testWriteGuard,
  } = useGoogleSheets();
  const { applyGoogleSheetsErpData, setStatusMetrics, registerToolbar } = useErp();
  const { applyGoogleSheetsSuppliers, applyGoogleSheetsTasks } = useCommander();

  const [tab, setTab] = useState<DcTab>('CONNECTIONS');
  const [selectedTableKey, setSelectedTableKey] = useState<string>('');
  const [applyNotice, setApplyNotice] = useState<string | null>(null);
  const [guardCheckResult, setGuardCheckResult] = useState<string | null>(null);

  const allTables = useMemo<ParsedSheetTable[]>(() => {
    if (!snapshot) return [];
    return snapshot.databases.flatMap((d) => d.tables);
  }, [snapshot]);

  const activeTable = useMemo(() => {
    if (allTables.length === 0) return null;
    return (
      allTables.find((t) => `${t.spreadsheetKey}::${t.title}` === selectedTableKey) ?? allTables[0]
    );
  }, [allTables, selectedTableKey]);

  const errorDatabases = useMemo<ParsedDatabaseResult[]>(
    () => (snapshot?.databases ?? []).filter((d) => d.errorMessage !== null),
    [snapshot]
  );

  useEffect(() => {
    setStatusMetrics({
      totalRecords: snapshot?.totalRecords ?? 0,
      visibleRecords: allTables.length,
      selectedRecords: 0,
      activeFilters: `DATA CENTER · ${isSignedIn ? 'Połączono z Google' : 'Rozłączono'} · READ-ONLY`,
      saveState: 'SAVED',
    });
    return registerToolbar({
      refresh: isSignedIn ? () => void syncAll() : undefined,
      print: () => window.print(),
    });
  }, [snapshot, allTables.length, isSignedIn, setStatusMetrics, registerToolbar, syncAll]);

  const handleApplyToModules = () => {
    if (!mapped) return;
    const parts: string[] = [];
    if (mapped.products.length > 0 || mapped.rations.length > 0) {
      applyGoogleSheetsErpData({
        products: mapped.products,
        rations: mapped.rations,
      });
      parts.push(`Produkty: ${mapped.products.length}, Racje: ${mapped.rations.length}`);
    }
    if (mapped.suppliers.length > 0) {
      applyGoogleSheetsSuppliers(mapped.suppliers);
      parts.push(`Dostawcy: ${mapped.suppliers.length}`);
    }
    if (mapped.tasks.length > 0) {
      applyGoogleSheetsTasks(mapped.tasks);
      parts.push(`Zadania: ${mapped.tasks.length}`);
    }
    if (mapped.purchasedProducts.length > 0) {
      parts.push(`Zakupy: ${mapped.purchasedProducts.length}`);
    }
    if (mapped.researchRows.length > 0) {
      parts.push(`Research: ${mapped.researchRows.length}`);
    }
    setApplyNotice(
      parts.length > 0
        ? `Zastosowano dane live z Google Sheets → ${parts.join(' · ')}.`
        : 'Brak rozpoznanych rekordów do zastosowania — sprawdź zakładkę „Tabele i mapowanie”.'
    );
    window.setTimeout(() => setApplyNotice(null), 6000);
  };

  const handleGuardTest = async () => {
    const res = await testWriteGuard();
    setGuardCheckResult(res);
  };

  const expectedTables = config?.expectedTotalTables ?? 37;
  const dbRows = config?.databases ?? [];

  return (
    <div className="h-full overflow-y-auto p-1.5 bg-[#C0C0C0] space-y-2 text-[11px]">
      {/* Header bar */}
      <div className="win95-raised px-2.5 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Database className="w-4 h-4 text-[#000080] shrink-0" />
          <div className="min-w-0">
            <h2 className="text-[13px] font-bold text-[#000080] truncate">
              DATA CENTER — Integracja Google Sheets API v4
            </h2>
            <div className="text-[11px] text-[#404040]">
              8 baz arkuszy (cel: {expectedTables} tabel) · Tryb:{' '}
              <strong className="text-[#006000]">READ-ONLY (bezpieczny odczyt)</strong>
              {lastSyncedAt && (
                <span className="ml-2 font-mono">Ostatni odczyt: {fmtTime(lastSyncedAt)}</span>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {isSignedIn ? (
            <>
              <span className="win95-sunken bg-white px-2 py-0.5 text-[10px] font-mono">
                {user?.email ?? 'Połączono z Google'}
              </span>
              <button
                type="button"
                disabled={syncing}
                onClick={() => void syncAll()}
                className="win95-btn-primary px-2.5 py-1 text-[11px]"
              >
                <RefreshCw className={`w-3 h-3 ${syncing ? 'animate-spin' : ''}`} />
                <span>{syncing ? 'Odczyt...' : 'Odśwież wszystkie bazy'}</span>
              </button>
              <button
                type="button"
                disabled={!mapped || syncing}
                onClick={handleApplyToModules}
                className="win95-btn px-2.5 py-1 text-[11px] font-bold"
                title="Zastosuj odczytane rekordy live do modułów Produkty, Racje, Dostawcy, Zadania"
              >
                Zastosuj do ERP
              </button>
              <button
                type="button"
                onClick={() => void signOut()}
                className="win95-btn px-2 py-1 text-[11px]"
              >
                <LogOut className="w-3 h-3" />
                <span>Wyloguj</span>
              </button>
            </>
          ) : (
            <GoogleSignInButton
              onClick={() => void signIn()}
              disabled={isSigningIn || isCheckingAuth}
              label={isSigningIn ? 'Łączenie...' : 'Zaloguj przez Google'}
            />
          )}
        </div>
      </div>

      {/* Notices & errors */}
      {authError && (
        <div className="bg-[#F2DEDE] border border-[#800000] text-[#800000] px-2.5 py-1.5 text-[11px]">
          <strong>Błąd autoryzacji:</strong> {authError}
        </div>
      )}
      {syncError && (
        <div className="bg-[#F2DEDE] border border-[#800000] text-[#800000] px-2.5 py-1.5 text-[11px]">
          <strong>Błąd synchronizacji:</strong> {syncError}
        </div>
      )}
      {applyNotice && (
        <div className="bg-[#DFF0D8] border border-[#008000] text-[#005000] px-2.5 py-1.5 text-[11px] flex items-center gap-1.5">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span>{applyNotice}</span>
        </div>
      )}

      {/* Signed-out connect screen (zero fake Workspace data) */}
      {!isSignedIn && (
        <div className="win95-raised p-3">
          <div className="win95-sunken bg-white p-4 space-y-3">
            <div className="flex items-start gap-3">
              <Shield className="w-6 h-6 text-[#000080] shrink-0 mt-0.5" />
              <div className="space-y-1.5">
                <div className="text-[13px] font-bold text-[#000080]">
                  Połącz aplikację z Google Sheets (tryb tylko do odczytu)
                </div>
                <p className="text-[11px] text-[#303030] leading-relaxed max-w-[780px]">
                  Aby wyświetlić rzeczywiste statusy połączeń, automatycznie wykryć wszystkie zakładki i nagłówki
                  w 8 arkuszach MILVITA (docelowo {expectedTables} tabel), zaloguj się swoim kontem Google posiadającym
                  dostęp do folderu{' '}
                  {config?.driveFolderUrl && isSafeHttpUrl(config.driveFolderUrl) ? (
                    <a
                      href={config.driveFolderUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[#000080] underline"
                    >
                      MILVITA na Google Drive
                    </a>
                  ) : (
                    <span>MILVITA na Google Drive</span>
                  )}
                  . Token dostępu jest przechowywany wyłącznie w pamięci bieżącej sesji (nie jest zapisywany w{' '}
                  <code>localStorage</code> ani w kodzie aplikacji).
                </p>
                <div className="pt-1 flex flex-wrap items-center gap-2">
                  <GoogleSignInButton
                    onClick={() => void signIn()}
                    disabled={isSigningIn || isCheckingAuth}
                    label={isSigningIn ? 'Otwieranie logowania...' : 'Zaloguj przez Google'}
                  />
                  <span className="text-[10px] text-[#606060]">
                    Zakres: wyłącznie odczyt arkuszy (<code>spreadsheets.readonly</code>) · Zapis (Etap 2) domyślnie wyłączony.
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* KPI summary cards (real values only; dashes when not yet synced) */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-1.5">
        <div className="win95-raised p-2">
          <div className="text-[10px] text-[#404040]">Połączone bazy</div>
          <div className="font-mono text-[16px] font-bold text-[#000080]">
            {snapshot ? `${snapshot.connectedDatabases}/${snapshot.totalDatabases}` : `—/${dbRows.length || 8}`}
          </div>
        </div>
        <div className="win95-raised p-2">
          <div className="text-[10px] text-[#404040]">Wykryte tabele</div>
          <div className="font-mono text-[16px] font-bold text-[#000080]">
            {snapshot ? `${snapshot.totalTables} / ${expectedTables}` : `— / ${expectedTables}`}
          </div>
        </div>
        <div className="win95-raised p-2">
          <div className="text-[10px] text-[#404040]">Odczytane rekordy</div>
          <div className="font-mono text-[16px] font-bold text-[#000080]">
            {snapshot ? snapshot.totalRecords : '—'}
          </div>
        </div>
        <div className="win95-raised p-2">
          <div className="text-[10px] text-[#404040]">Wykryte duplikaty</div>
          <div className={`font-mono text-[16px] font-bold ${snapshot && snapshot.totalDuplicates > 0 ? 'text-[#800000]' : 'text-[#006000]'}`}>
            {snapshot ? snapshot.totalDuplicates : '—'}
          </div>
        </div>
        <div className="win95-raised p-2 col-span-2 lg:col-span-1">
          <div className="text-[10px] text-[#404040]">Błędy połączenia</div>
          <div className={`font-mono text-[16px] font-bold ${snapshot && snapshot.totalErrors > 0 ? 'text-[#800000]' : 'text-[#006000]'}`}>
            {snapshot ? snapshot.totalErrors : '—'}
          </div>
        </div>
      </div>

      {/* Win95 Tabs */}
      <div className="flex flex-wrap gap-1 border-b border-[#808080] pb-0.5">
        {(
          [
            ['CONNECTIONS', `Połączenia i status (${dbRows.length || 8})`],
            ['MAPPING', `Tabele i mapowanie (${allTables.length})`],
            ['QUALITY', 'Jakość i duplikaty'],
            ['LOGS', `Logi (${logs.length})`],
            ['ERRORS_CONFIG', `Błędy i konfiguracja (${errorDatabases.length})`],
            ['MIGRATION_INDEX', 'Indeks migracji'],
          ] as [DcTab, string][]
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
              tab === id ? 'win95-tab-active' : 'win95-tab'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* TAB 1: Connections & Status */}
      {tab === 'CONNECTIONS' && (
        <div className="win95-raised p-2 space-y-2">
          <div className="overflow-x-auto win95-sunken bg-white">
            <table className="erp-table w-full text-[11px]">
              <thead>
                <tr>
                  <th className="text-left">#</th>
                  <th className="text-left">Baza danych</th>
                  <th className="text-left">ID arkusza</th>
                  <th className="text-left">Status</th>
                  <th className="text-right">Tabele</th>
                  <th className="text-right">Rekordy</th>
                  <th className="text-right">Duplikaty</th>
                  <th className="text-left">Ostatni odczyt</th>
                  <th className="text-left">Moduły docelowe</th>
                  <th className="text-center">Akcja</th>
                </tr>
              </thead>
              <tbody>
                {dbRows.map((meta) => {
                  const res = snapshot?.databases.find((d) => d.id === meta.id);
                  const statusKey = res?.status ?? 'PENDING';
                  const badge = DB_STATUS_META[statusKey];
                  const isBusy = syncing || syncingDbId === meta.id;
                  return (
                    <tr key={meta.id}>
                      <td className="font-mono">{meta.order}</td>
                      <td>
                        <div className="font-bold text-[#000080]">{meta.label}</div>
                        <div className="text-[10px] text-[#505050]">{meta.description}</div>
                        {res?.errorMessage && (
                          <div className="text-[10px] text-[#800000] mt-0.5">{res.errorMessage}</div>
                        )}
                      </td>
                      <td className="font-mono text-[10px] whitespace-nowrap">
                        <a
                          href={`https://docs.google.com/spreadsheets/d/${encodeURIComponent(meta.spreadsheetId)}`}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[#000080] underline inline-flex items-center gap-0.5"
                          title={meta.spreadsheetId}
                        >
                          {meta.spreadsheetId.slice(0, 12)}…
                          <ExternalLink className="w-2.5 h-2.5" />
                        </a>
                      </td>
                      <td className="whitespace-nowrap">
                        <span className={`inline-block px-1.5 py-0.5 border text-[10px] font-bold ${badge.cls}`}>
                          {badge.label}
                        </span>
                      </td>
                      <td className="text-right font-mono">{res ? res.tablesCount : '—'}</td>
                      <td className="text-right font-mono font-bold">{res ? res.recordsCount : '—'}</td>
                      <td className={`text-right font-mono ${res && res.duplicatesCount > 0 ? 'text-[#800000] font-bold' : ''}`}>
                        {res ? res.duplicatesCount : '—'}
                      </td>
                      <td className="font-mono text-[10px] whitespace-nowrap">
                        {res ? fmtTime(res.lastReadAt) : '—'}
                      </td>
                      <td className="text-[10px] text-[#404040]">{meta.targetModules.join(', ')}</td>
                      <td className="text-center">
                        <button
                          type="button"
                          disabled={!isSignedIn || isBusy}
                          onClick={() => void syncDatabase(meta.id)}
                          className="win95-btn px-2 py-0.5 text-[10px]"
                        >
                          {syncingDbId === meta.id ? '...' : 'Odśwież'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {mapped && (
            <div className="win95-sunken bg-[#F8FAFC] p-2 text-[11px] flex flex-wrap items-center justify-between gap-2">
              <div>
                <strong>Rozpoznane dane do modułów ERP:</strong>{' '}
                Produkty (<code>{mapped.productsSourceTable ?? 'brak'}</code>): <strong>{mapped.products.length}</strong> ·{' '}
                Dostawcy: <strong>{mapped.suppliers.length}</strong> ·{' '}
                Racje: <strong>{mapped.rations.reduce((s, r) => s + r.items.length, 0)} poz.</strong> ·{' '}
                Zakupy: <strong>{mapped.purchasedProducts.length}</strong> ·{' '}
                Research: <strong>{mapped.researchRows.length}</strong> ·{' '}
                Zadania: <strong>{mapped.tasks.length}</strong>
              </div>
              <button type="button" onClick={handleApplyToModules} className="win95-btn-primary px-2.5 py-0.5 text-[11px]">
                Zastosuj do modułów ERP
              </button>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: Tables & Column Mapping */}
      {tab === 'MAPPING' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-2">
          <div className="lg:col-span-4 win95-raised p-2 space-y-1.5">
            <div className="font-bold text-[#000080]">Wykryte arkusze / tabele ({allTables.length})</div>
            {allTables.length === 0 ? (
              <div className="win95-sunken bg-white p-3 text-[#606060]">
                Brak odczytanych tabel. Zaloguj się przez Google i uruchom „Odśwież wszystkie bazy”.
              </div>
            ) : (
              <div className="win95-sunken bg-white max-h-[440px] overflow-y-auto divide-y divide-[#EAEAEA]">
                {allTables.map((t) => {
                  const key = `${t.spreadsheetKey}::${t.title}`;
                  const active = activeTable && `${activeTable.spreadsheetKey}::${activeTable.title}` === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setSelectedTableKey(key)}
                      className={`w-full text-left px-2 py-1.5 cursor-pointer ${
                        active ? 'bg-[#000080] text-white' : 'hover:bg-[#EEF4FA] text-black'
                      }`}
                    >
                      <div className="font-bold text-[11px] truncate">{t.title}</div>
                      <div className={`text-[10px] font-mono ${active ? 'text-[#DFDFDF]' : 'text-[#606060]'}`}>
                        {t.spreadsheetLabel} · {t.rowCount} rek. · {t.columnCount} kol.
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="lg:col-span-8 win95-raised p-2 space-y-2">
            {!activeTable ? (
              <div className="win95-sunken bg-white p-4 text-[#606060]">
                Wybierz tabelę z listy po lewej, aby sprawdzić mapowanie kolumn i podgląd rekordów.
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#808080] pb-1">
                  <div>
                    <strong className="text-[12px] text-[#000080]">
                      {activeTable.spreadsheetLabel} / {activeTable.title}
                    </strong>
                    <div className="text-[10px] text-[#404040] font-mono">
                      Airtable ID: <strong>{activeTable.airtableIdColumn ?? '[brak]'}</strong> · Klucz:{' '}
                      <strong>{activeTable.keyColumn ?? '[brak]'}</strong> · Kompletność:{' '}
                      <strong>{activeTable.missingDataSummary.completenessPercent}%</strong>
                    </div>
                  </div>
                </div>

                <div className="overflow-x-auto win95-sunken bg-white max-h-[240px]">
                  <table className="erp-table w-full text-[11px]">
                    <thead>
                      <tr>
                        <th className="text-left">Nagłówek (Google Sheets)</th>
                        <th className="text-left">Mapowanie ERP</th>
                        <th className="text-right">Wypełnione</th>
                        <th className="text-right">Braki</th>
                        <th className="text-right">% braków</th>
                      </tr>
                    </thead>
                    <tbody>
                      {activeTable.headerMappings.map((hm) => (
                        <tr key={hm.header}>
                          <td className="font-mono font-bold">{hm.header}</td>
                          <td className="font-mono text-[#000080]">
                            {hm.mappedField ?? <span className="text-[#808080]">niezmapowane</span>}
                          </td>
                          <td className="text-right font-mono">{hm.nonEmptyCount}</td>
                          <td className={`text-right font-mono ${hm.missingCount > 0 ? 'text-[#7A5900]' : ''}`}>
                            {hm.missingCount}
                          </td>
                          <td className="text-right font-mono">{hm.missingPercent}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="font-bold text-[11px] text-[#000080]">
                  Podgląd pierwszych rekordów ({Math.min(5, activeTable.records.length)} z {activeTable.rowCount})
                </div>
                <div className="overflow-x-auto win95-sunken bg-white max-h-[200px]">
                  <table className="erp-table w-full text-[10px]">
                    <thead>
                      <tr>
                        {activeTable.headers.slice(0, 8).map((h) => (
                          <th key={h} className="text-left whitespace-nowrap">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {activeTable.records.slice(0, 5).map((rec, i) => (
                        <tr key={i}>
                          {activeTable.headers.slice(0, 8).map((h) => (
                            <td key={h} className="max-w-[180px] truncate" title={rec[h]}>
                              {rec[h] || <span className="text-[#999]">[puste]</span>}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: Quality & Duplicates */}
      {tab === 'QUALITY' && (
        <div className="win95-raised p-2 space-y-2">
          <div className="font-bold text-[#000080]">Wykrywanie duplikatów i brakujących danych</div>
          {allTables.length === 0 ? (
            <div className="win95-sunken bg-white p-3 text-[#606060]">
              Brak danych do analizy. Zaloguj się przez Google i odśwież bazy.
            </div>
          ) : (
            <div className="overflow-x-auto win95-sunken bg-white">
              <table className="erp-table w-full text-[11px]">
                <thead>
                  <tr>
                    <th className="text-left">Baza</th>
                    <th className="text-left">Tabela</th>
                    <th className="text-right">Rekordy</th>
                    <th className="text-right">Kompletność</th>
                    <th className="text-right">Puste komórki</th>
                    <th className="text-right">Wiersze bez klucza</th>
                    <th className="text-left">Duplikaty</th>
                  </tr>
                </thead>
                <tbody>
                  {allTables.map((t) => (
                    <tr key={`${t.spreadsheetKey}::${t.title}`}>
                      <td>{t.spreadsheetLabel}</td>
                      <td className="font-mono font-bold">{t.title}</td>
                      <td className="text-right font-mono">{t.rowCount}</td>
                      <td className="text-right font-mono">
                        <span
                          className={`px-1 border ${
                            t.missingDataSummary.completenessPercent >= 80
                              ? 'bg-[#DFF0D8] border-[#008000] text-[#005000]'
                              : t.missingDataSummary.completenessPercent >= 50
                              ? 'bg-[#FCF8E3] border-[#B8860B] text-[#7A5900]'
                              : 'bg-[#F2DEDE] border-[#800000] text-[#800000]'
                          }`}
                        >
                          {t.missingDataSummary.completenessPercent}%
                        </span>
                      </td>
                      <td className="text-right font-mono">{t.missingDataSummary.emptyCells}</td>
                      <td className="text-right font-mono">{t.missingKeyRows.length}</td>
                      <td className="text-[10px]">
                        {t.duplicates.length === 0 ? (
                          <span className="text-[#006000]">Brak</span>
                        ) : (
                          <span className="text-[#800000] font-bold">
                            {t.duplicates
                              .slice(0, 3)
                              .map((d) => `${d.column}="${d.value}" (w. ${d.rows.join(',')})`)
                              .join('; ')}
                            {t.duplicates.length > 3 ? ` (+${t.duplicates.length - 3})` : ''}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: Operational Logs */}
      {tab === 'LOGS' && (
        <div className="win95-raised p-2 space-y-1.5">
          <div className="font-bold text-[#000080]">Dziennik operacji Google Sheets (bez sekretów i tokenów)</div>
          <div className="win95-sunken bg-white max-h-[420px] overflow-y-auto">
            {logs.length === 0 ? (
              <div className="p-3 text-[#606060]">Brak wpisów. Uruchom synchronizację, aby zobaczyć logi operacyjne.</div>
            ) : (
              <table className="erp-table w-full text-[11px]">
                <thead>
                  <tr>
                    <th className="text-left">Czas</th>
                    <th className="text-left">Poziom</th>
                    <th className="text-left">Zakres</th>
                    <th className="text-left">Komunikat</th>
                    <th className="text-right">Czas ms</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.map((l) => (
                    <tr key={l.id}>
                      <td className="font-mono whitespace-nowrap">{fmtTime(l.timestamp)}</td>
                      <td className="font-mono font-bold">
                        <span
                          className={
                            l.level === 'ERROR'
                              ? 'text-[#800000]'
                              : l.level === 'WARN'
                              ? 'text-[#7A5900]'
                              : 'text-[#006000]'
                          }
                        >
                          {l.level}
                        </span>
                      </td>
                      <td className="font-mono">{l.scope}</td>
                      <td>{l.message}</td>
                      <td className="text-right font-mono">{l.durationMs ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* TAB 5: Error Report & Setup / Write-Guard */}
      {tab === 'ERRORS_CONFIG' && (
        <div className="space-y-2">
          <div className="win95-raised p-2 space-y-1.5">
            <div className="font-bold text-[#000080] flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 text-[#7A5900]" />
              <span>Raport błędów dostępu i połączeń</span>
            </div>
            {errorDatabases.length === 0 ? (
              <div className="win95-sunken bg-white p-2 text-[#404040]">
                {snapshot
                  ? 'Brak błędów w ostatnim odczycie.'
                  : 'Raport błędów będzie dostępny po uruchomieniu pierwszego odczytu z Google Sheets.'}
              </div>
            ) : (
              <div className="win95-sunken bg-white divide-y divide-[#EAEAEA]">
                {errorDatabases.map((d) => (
                  <div key={d.id} className="p-2 text-[11px] space-y-0.5">
                    <div className="font-bold text-[#800000]">
                      {d.label} ({d.status} / HTTP {d.httpStatus ?? '?'})
                    </div>
                    <div>{d.errorMessage}</div>
                    <div className="text-[10px] font-mono text-[#606060]">ID: {d.spreadsheetId}</div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="win95-raised p-2 space-y-2">
            <div className="font-bold text-[#000080]">Etap 2 — Mechanizm zapisu danych (DOMYŚLNIE WYŁĄCZONY)</div>
            <div className="win95-sunken bg-white p-2.5 space-y-2 text-[11px]">
              <div>
                Stan blokady zapisu: <strong className="text-[#006000]">READ-ONLY (GOOGLE_SHEETS_WRITE_ENABLED=false)</strong>.
                Wszystkie operacje modyfikujące w API zwracają <code>HTTP 403</code>, chroniąc arkusze Google Sheets przed przypadkowym nadpisaniem.
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={!isSignedIn}
                  onClick={() => void handleGuardTest()}
                  className="win95-btn px-2 py-0.5 text-[11px]"
                >
                  Przetestuj blokadę zapisu
                </button>
                {guardCheckResult && <span className="font-mono text-[10px] text-[#000080]">{guardCheckResult}</span>}
              </div>
            </div>
          </div>

          <div className="win95-raised p-2 space-y-1.5">
            <div className="font-bold text-[#000080]">Instrukcja konfiguracji i zmienne środowiskowe</div>
            <div className="win95-sunken bg-white p-2.5 space-y-1.5 text-[11px] leading-relaxed">
              <div>
                <strong>Tryb aktywny (OAuth 2.0 po stronie użytkownika):</strong> logowanie przez przycisk{' '}
                <em>Zaloguj przez Google</em> pobiera krótkotrwały token tylko do odczytu (<code>spreadsheets.readonly</code>),
                który jest przechowywany wyłącznie w pamięci karty przeglądarki i przekazywany do <code>/api/sheets/*</code>.
                Konto Google musi mieć uprawnienie przynajmniej „Przeglądający” do wszystkich 8 arkuszy.
              </div>
              <div>
                <strong>Opcjonalny tryb Service Account (na własnym serwerze):</strong> w Google Cloud Console utwórz konto usługi,
                pobierz klucz JSON, udostępnij mu 8 arkuszy (Viewer) i ustaw zmienne w środowisku serwera (bez prefiksu{' '}
                <code>VITE_</code>): <code>GOOGLE_SERVICE_ACCOUNT_EMAIL</code>, <code>GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY</code>,{' '}
                <code>GOOGLE_SHEETS_WRITE_ENABLED=false</code>.
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 6: Migration Index Cross-check */}
      {tab === 'MIGRATION_INDEX' && (
        <div className="win95-raised p-2 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-bold text-[#000080]">
              {mapped && mapped.migrationIndex.length > 0
                ? `Porównanie z arkuszem INDEKS MIGRACJI NA ŻYWO (${mapped.migrationIndex.length} pozycji)`
                : `Eksport 00_INDEKS — Migracja Airtable → Google Drive (${AIRTABLE_MIGRATION_INDEX_SUMMARY.snapshotDate})`}
            </div>
            <div className="font-mono text-[10px] text-[#404040]">
              Łącznie: <strong>{AIRTABLE_MIGRATION_INDEX_SUMMARY.totalBases} baz</strong> ·{' '}
              <strong>{AIRTABLE_MIGRATION_INDEX_SUMMARY.totalTables} tabel</strong> ·{' '}
              <strong>{AIRTABLE_MIGRATION_INDEX_SUMMARY.totalRecords} rekordów</strong>
            </div>
          </div>

          {mapped && mapped.migrationIndex.length > 0 ? (
            <div className="overflow-x-auto win95-sunken bg-white">
              <table className="erp-table w-full text-[11px]">
                <thead>
                  <tr>
                    <th className="text-left">Baza</th>
                    <th className="text-left">Tabela</th>
                    <th className="text-right">Rekordy (wg indeksu)</th>
                    <th className="text-left">Status</th>
                    <th className="text-left">Uwagi</th>
                  </tr>
                </thead>
                <tbody>
                  {mapped.migrationIndex.map((row) => (
                    <tr key={row.id}>
                      <td className="font-bold">{row.baseName}</td>
                      <td className="font-mono">{row.tableName}</td>
                      <td className="text-right font-mono">{row.expectedRows}</td>
                      <td className="font-mono">{row.status}</td>
                      <td>{row.notes || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="space-y-1.5">
              <div className="overflow-x-auto win95-sunken bg-white">
                <table className="erp-table w-full text-[11px]">
                  <thead>
                    <tr>
                      <th className="text-left">Baza Airtable</th>
                      <th className="text-left">ID bazy Airtable</th>
                      <th className="text-right">Tabele</th>
                      <th className="text-right">Rekordy</th>
                      <th className="text-left">Google Sheets</th>
                      <th className="text-left">Status</th>
                      <th className="text-left">Uwagi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {AIRTABLE_MIGRATION_INDEX.map((row) => (
                      <tr key={row.id}>
                        <td className="font-bold">{row.baseName}</td>
                        <td className="font-mono text-[10px] text-[#505050]">{row.airtableBaseId}</td>
                        <td className="text-right font-mono">{row.tablesCount}</td>
                        <td className="text-right font-mono font-bold">{row.recordsCount}</td>
                        <td className="whitespace-nowrap">
                          {isSafeHttpUrl(row.googleSheetsUrl) ? (
                            <a
                              href={row.googleSheetsUrl!}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[#000080] underline hover:text-[#008080]"
                            >
                              <span>Otwórz arkusz</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="font-mono text-[10px] text-[#006000] font-bold">{row.status}</td>
                        <td>{row.notes || '—'}</td>
                      </tr>
                    ))}
                    <tr className="bg-[#EFEFEF] font-bold">
                      <td>RAZEM</td>
                      <td className="font-mono text-[10px]">—</td>
                      <td className="text-right font-mono">{AIRTABLE_MIGRATION_INDEX_SUMMARY.totalTables}</td>
                      <td className="text-right font-mono">{AIRTABLE_MIGRATION_INDEX_SUMMARY.totalRecords}</td>
                      <td>—</td>
                      <td className="font-mono text-[10px]">{AIRTABLE_MIGRATION_INDEX_SUMMARY.status}</td>
                      <td className="text-[10px] font-normal">{AIRTABLE_MIGRATION_INDEX_SUMMARY.notes}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <div className="text-[10px] text-[#505050]">
                Pliki CSV wgrane z folderu Airtable zawierają główną wyeksportowaną tabelę z każdej bazy. Pełny zestaw 37 tabel / 925 rekordów jest dostępny po połączeniu z Google Sheets (tryb READ-ONLY).
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
