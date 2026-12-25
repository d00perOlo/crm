import React, { useEffect, useState } from 'react';
import { useCommander } from '../../context/CommanderContext';
import { useErp } from '../../context/ErpContext';
import { useGoogleSheets } from '../../context/GoogleSheetsContext';
import { PL_CONNECTION_LABELS } from '../../utils/labelsPl';

function formatPlDateTime(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export const ErpStatusBar: React.FC = () => {
  const { connections, knowledgeUser } = useCommander();
  const { statusMetrics, lastSavedAt, selectNode } = useErp();
  const { isSignedIn, syncing, snapshot } = useGoogleSheets();
  const [clock, setClock] = useState(() => formatPlDateTime(new Date()));

  useEffect(() => {
    const id = window.setInterval(() => setClock(formatPlDateTime(new Date())), 1000);
    return () => window.clearInterval(id);
  }, []);

  const saveLabel =
    statusMetrics.saveState === 'SAVING'
      ? 'Zapisywanie...'
      : statusMetrics.saveState === 'UNSAVED'
      ? 'Niezapisane'
      : 'Zapisano';

  return (
    <footer
      aria-label="Pasek statusu systemu"
      className="bg-[#C0C0C0] border-t border-[#FFFFFF] px-1.5 py-1 flex items-center gap-1.5 text-[11px] shrink-0 select-none overflow-x-auto"
    >
      <div className="win95-sunken-gray px-2 py-0.5 whitespace-nowrap">
        Baza: <strong>{PL_CONNECTION_LABELS[connections.system]} (Lokalna)</strong>
      </div>
      <button
        type="button"
        onClick={() => selectNode('14.00')}
        title="Otwórz DATA CENTER (Google Sheets)"
        className={`win95-sunken-gray px-2 py-0.5 whitespace-nowrap cursor-pointer hover:bg-[#E8F0F8] ${
          syncing
            ? 'text-[#7A5900]'
            : snapshot && snapshot.connectedDatabases > 0
            ? 'text-[#006000]'
            : 'text-[#404040]'
        }`}
      >
        Sheets:{' '}
        <strong>
          {syncing
            ? 'Synchronizacja...'
            : snapshot
            ? `${snapshot.connectedDatabases}/${snapshot.totalDatabases} RO`
            : isSignedIn
            ? 'Brak odczytu'
            : 'Rozłączono'}
        </strong>
      </button>
      <div className="win95-sunken-gray px-2 py-0.5 whitespace-nowrap hidden sm:block">
        Użytkownik: <strong>{knowledgeUser ? knowledgeUser.username : 'Operator'}</strong>
      </div>
      <div className="win95-sunken-gray px-2 py-0.5 font-mono tabular-nums whitespace-nowrap">
        Rekordy: {statusMetrics.totalRecords} | Widoczne: {statusMetrics.visibleRecords}
        {statusMetrics.selectedRecords > 0 ? ` | Zazn.: ${statusMetrics.selectedRecords}` : ''}
      </div>
      <div className="win95-sunken-gray px-2 py-0.5 hidden lg:block truncate max-w-[260px]">
        Widok: {statusMetrics.activeFilters || 'Domyślny'}
      </div>
      <div className="win95-sunken-gray px-2 py-0.5 hidden xl:block font-mono tabular-nums whitespace-nowrap">
        Synchr.: {lastSavedAt.slice(11, 19)}
      </div>
      <div
        className={`win95-sunken-gray px-2 py-0.5 whitespace-nowrap font-bold ${
          statusMetrics.saveState === 'UNSAVED' ? 'text-[#800000]' : 'text-[#006000]'
        }`}
      >
        {saveLabel}
      </div>
      <div className="win95-sunken-gray px-2 py-0.5 font-mono tabular-nums ml-auto whitespace-nowrap">
        {clock}
      </div>
    </footer>
  );
};
