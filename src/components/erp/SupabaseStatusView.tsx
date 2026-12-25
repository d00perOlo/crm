import React, { useEffect, useRef, useState } from 'react';
import { Download, Upload } from 'lucide-react';
import { useErp } from '../../context/ErpContext';

interface OptionalIntegrationItem {
  configured: boolean;
  requiredForRationLab: boolean;
  activeDriver?: string;
  targetSchema?: string;
  note: string;
}

interface IntegrationsStatusPayload {
  checkedAt: string;
  rationLabMode: string;
  knowledgeMetadataDriver: string;
  optionalIntegrations: {
    googleCloudStorage: OptionalIntegrationItem;
    googleServiceAccount: OptionalIntegrationItem;
    geminiFileSearch: OptionalIntegrationItem;
    googleSheetsWrite: OptionalIntegrationItem;
    supabase: OptionalIntegrationItem;
  };
}

const SUPABASE_TABLES = [
  'product_categories',
  'manufacturers',
  'suppliers',
  'products',
  'product_nutrition',
  'supplier_offers',
  'price_history',
  'rations',
  'ration_requirements',
  'ration_items',
  'ration_versions',
  'purchases',
  'purchase_items',
  'inventory',
  'inventory_batches',
  'production_orders',
  'production_batches',
  'documents',
  'tasks',
  'expenses',
  'quality_checks',
  'audit_logs',
  'user_preferences',
];

export const SupabaseStatusView: React.FC = () => {
  const {
    products,
    rations,
    inventory,
    productionOrders,
    auditLogs,
    exportFullErpBackupJson,
    importFullErpBackupJson,
    setStatusMetrics,
    registerToolbar,
  } = useErp();
  const [statusData, setStatusData] = useState<IntegrationsStatusPayload | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [backupNotice, setBackupNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setStatusMetrics({
      totalRecords: SUPABASE_TABLES.length,
      visibleRecords: SUPABASE_TABLES.length,
      selectedRecords: 0,
      activeFilters: 'Diagnostyka / Supabase',
      saveState: 'SAVED',
    });
    return registerToolbar({});
  }, [setStatusMetrics, registerToolbar]);

  useEffect(() => {
    let active = true;
    fetch('/api/system/integrations-status')
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then((data: IntegrationsStatusPayload) => {
        if (active) setStatusData(data);
      })
      .catch(() => {
        if (active) setStatusError('Nie udało się odczytać statusu serwera. Aplikacja działa w trybie lokalnym.');
      });
    return () => {
      active = false;
    };
  }, []);

  const exportLocalBackup = () => {
    const content = exportFullErpBackupJson();
    const blob = new Blob([content], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `milvita_erp_backup_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setBackupNotice({ ok: true, text: 'Wyeksportowano pełną kopię zapasową JSON (SKU, racje, magazyn, zlecenia, dziennik).' });
  };

  const handleImportBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      const res = importFullErpBackupJson(content);
      setBackupNotice({ ok: res.ok, text: res.message });
    };
    reader.onerror = () => {
      setBackupNotice({ ok: false, text: 'Nie udało się odczytać wybranego pliku kopii JSON.' });
    };
    reader.readAsText(file, 'utf-8');
  };

  return (
    <div className="h-full overflow-y-auto p-1.5 bg-[#C0C0C0] space-y-2 text-[11px]">
      <div className="win95-raised px-2 py-1.5 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-[13px] font-bold text-[#000080]">
            14.04 / 14.08 Supabase i diagnostyka systemu
          </h2>
          <div className="text-[#404040]">
            Rzeczywisty stan połączeń bazodanowych, opcjonalnych integracji serwerowych i kopii JSON lokalnej bazy.
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <input
            ref={importInputRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={handleImportBackup}
          />
          <button type="button" onClick={() => importInputRef.current?.click()} className="win95-btn px-2.5 py-1 text-[11px]">
            <Upload className="w-3 h-3" />
            <span>Importuj kopię JSON</span>
          </button>
          <button type="button" onClick={exportLocalBackup} className="win95-btn-primary px-2.5 py-1 text-[11px]">
            <Download className="w-3 h-3" />
            <span>Eksportuj kopię JSON (lokalna baza)</span>
          </button>
        </div>
      </div>

      {backupNotice && (
        <div
          className={`px-2.5 py-1.5 border flex items-center justify-between gap-2 ${
            backupNotice.ok
              ? 'bg-[#DFF0D8] border-[#008000] text-[#005000]'
              : 'bg-[#F2DEDE] border-[#800000] text-[#800000]'
          }`}
        >
          <span>{backupNotice.text}</span>
          <button type="button" onClick={() => setBackupNotice(null)} className="win95-btn px-2 py-0.5 text-[10px]">
            OK
          </button>
        </div>
      )}

      {/* Honest integration status */}
      <div className="win95-raised p-2 space-y-1.5">
        <div className="font-bold text-[#000080] border-b border-[#808080] pb-0.5">
          Stan połączenia z Supabase (docelowa baza kreatora racji)
        </div>
        <div className="win95-sunken bg-white p-2 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <strong>Status:</strong>
            <span className="px-2 py-0.5 bg-[#FCF8E3] border border-[#B8860B] text-[#7A5900] font-bold">
              Tryb prototypu (localStorage) — wymaga konfiguracji
            </span>
          </div>
          <div>
            W repozytorium nie ma obecnie zainstalowanego klienta <code>@supabase/supabase-js</code> ani skonfigurowanych zmiennych środowiskowych <code>VITE_SUPABASE_URL</code> / <code>VITE_SUPABASE_ANON_KEY</code>.
          </div>
          <div>
            Moduł <strong>RATION LAB</strong> działa niezależnie w oparciu o trwałą pamięć lokalną przeglądarki (<code>localStorage</code>) oraz wyraźnie oznaczone dane demonstracyjne (<code>DEMO</code>) z możliwością eksportu JSON/CSV.
          </div>
        </div>
      </div>

      {/* Optional Integrations Matrix */}
      <div className="win95-raised p-2 space-y-1.5">
        <div className="font-bold text-[#000080] border-b border-[#808080] pb-0.5">
          Opcjonalne integracje chmurowe (niewymagane dla RATION LAB)
        </div>
        <div className="win95-sunken bg-white p-2">
          {statusError ? (
            <div className="text-[#800000]">{statusError}</div>
          ) : !statusData ? (
            <div className="text-[#606060]">Odczyt statusu konfiguracji serwera...</div>
          ) : (
            <table className="erp-table w-full text-[11px]">
              <thead>
                <tr>
                  <th className="text-left">Integracja</th>
                  <th className="text-left">Status</th>
                  <th className="text-left">Wymagana w RATION LAB</th>
                  <th className="text-left">Opis działania</th>
                </tr>
              </thead>
              <tbody>
                {[
                  { name: 'Google Cloud Storage (GCS)', item: statusData.optionalIntegrations.googleCloudStorage },
                  { name: 'Google Service Account', item: statusData.optionalIntegrations.googleServiceAccount },
                  { name: 'Gemini File Search (AI)', item: statusData.optionalIntegrations.geminiFileSearch },
                  { name: 'Google Sheets (Zapis)', item: statusData.optionalIntegrations.googleSheetsWrite },
                  { name: 'Supabase (Docelowy backend)', item: statusData.optionalIntegrations.supabase },
                ].map(({ name, item }) => (
                  <tr key={name}>
                    <td className="font-bold whitespace-nowrap">{name}</td>
                    <td className="whitespace-nowrap">
                      <span
                        className={`px-1.5 py-0.5 border font-mono text-[10px] font-bold ${
                          item.configured
                            ? 'bg-[#DFF0D8] text-[#005000] border-[#008000]'
                            : 'bg-[#EFEFEF] text-[#404040] border-[#808080]'
                        }`}
                      >
                        {item.configured ? 'SKONFIGUROWANO' : 'WYŁĄCZONE (OPCJONALNE)'}
                      </span>
                    </td>
                    <td className="font-mono text-[10px]">{item.requiredForRationLab ? 'TAK' : 'NIE'}</td>
                    <td>{item.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Local storage diagnostics */}
      <div className="win95-raised p-2 space-y-1.5">
        <div className="font-bold text-[#000080] border-b border-[#808080] pb-0.5">
          Diagnostyka lokalnej bazy roboczej
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
          <div className="win95-sunken bg-white p-2">
            <div className="text-[#404040]">Rekordy Master SKU</div>
            <div className="font-mono text-[16px] font-bold text-[#000080]">{products.length}</div>
          </div>
          <div className="win95-sunken bg-white p-2">
            <div className="text-[#404040]">Racje w Ration Lab</div>
            <div className="font-mono text-[16px] font-bold text-[#000080]">{rations.length}</div>
          </div>
          <div className="win95-sunken bg-white p-2">
            <div className="text-[#404040]">Pozycje magazynowe</div>
            <div className="font-mono text-[16px] font-bold text-[#000080]">{inventory.length}</div>
          </div>
          <div className="win95-sunken bg-white p-2">
            <div className="text-[#404040]">Zlecenia produkcyjne</div>
            <div className="font-mono text-[16px] font-bold text-[#000080]">{productionOrders.length}</div>
          </div>
          <div className="win95-sunken bg-white p-2">
            <div className="text-[#404040]">Wpisy dziennika (audyt)</div>
            <div className="font-mono text-[16px] font-bold text-[#000080]">{auditLogs.length}</div>
          </div>
        </div>
      </div>

      {/* SQL Migration summary */}
      <div className="win95-raised p-2 space-y-1.5">
        <div className="font-bold text-[#000080] border-b border-[#808080] pb-0.5">
          Przygotowane skrypty migracji SQL (schemat <code>milvita_erp</code> — 23 tabele)
        </div>
        <div className="win95-sunken bg-white p-2 space-y-2">
          <div>
            <strong>Migracja (niedestrukcyjna):</strong>{' '}
            <code>supabase/migrations/20261219_milvita_erp_v2.sql</code>
          </div>
          <div>
            <strong>Skrypt wycofania (rollback):</strong>{' '}
            <code>supabase/migrations/20261219_milvita_erp_v2_rollback.sql</code>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-1 pt-1">
            {SUPABASE_TABLES.map((t, idx) => (
              <div key={t} className="bg-[#EFEFEF] border border-[#C0C0C0] px-1.5 py-0.5 font-mono text-[10px]">
                {String(idx + 1).padStart(2, '0')}. {t}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
