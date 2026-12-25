import React, { useEffect } from 'react';
import { useErp } from '../../context/ErpContext';

export const ErpNotConfiguredView: React.FC = () => {
  const { activeNode, activeSectionLabel, selectNode, setStatusMetrics, registerToolbar } = useErp();

  useEffect(() => {
    setStatusMetrics({
      totalRecords: 0,
      visibleRecords: 0,
      selectedRecords: 0,
      activeFilters: 'Wymaga konfiguracji',
      saveState: 'SAVED',
    });
    return registerToolbar({});
  }, [setStatusMetrics, registerToolbar]);

  return (
    <div className="h-full overflow-y-auto p-3 bg-[#C0C0C0]">
      <div className="win95-window bg-[#C0C0C0] max-w-[680px]">
        <div className="win95-titlebar px-2 py-1 text-[12px] font-bold">
          {activeNode.code} {activeNode.label} — Wymaga konfiguracji
        </div>
        <div className="p-4 space-y-3 text-[12px]">
          <div className="win95-sunken bg-[#FCF8E3] border border-[#B8860B] p-3 space-y-1">
            <div className="font-bold text-[#7A5900]">Status modułu: Wymaga konfiguracji</div>
            <div className="text-black">
              Sekcja: <strong>{activeSectionLabel}</strong>
            </div>
            <div className="text-[#404040]">
              {activeNode.integrationNote ||
                'Ten moduł wymaga podłączenia zewnętrznej bazy danych lub integracji API.'}
            </div>
          </div>

          <p className="text-[#404040]">
            Aplikacja nie podstawia fikcyjnych danych w miejsce niepodłączonych integracji. Aby uruchomić ten obszar, skonfiguruj wymagane połączenie w panelu integracji lub wykonaj migracje SQL Supabase.
          </p>

          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={() => selectNode('14.04')}
              className="win95-btn-primary px-3 py-1 text-[11px]"
            >
              Otwórz diagnostykę Supabase (14.04)
            </button>
            <button
              type="button"
              onClick={() => selectNode('14.03')}
              className="win95-btn px-3 py-1 text-[11px]"
            >
              Połączenia i integracje (14.03)
            </button>
            <button
              type="button"
              onClick={() => selectNode('00.01')}
              className="win95-btn px-3 py-1 text-[11px]"
            >
              Wróć do Pulpitu operacyjnego
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
