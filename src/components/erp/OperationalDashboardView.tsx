import React, { useEffect, useMemo, useState } from 'react';
import { useCommander } from '../../context/CommanderContext';
import { useErp } from '../../context/ErpContext';
import { useGoogleSheets } from '../../context/GoogleSheetsContext';
import type { SkuProduct } from '../../types/erp';
import {
  computeRationTotals,
  detectDuplicateGroups,
  evaluateProductQuality,
  evaluateRationQa,
  formatMoneyTbd,
  formatTbd,
} from '../../utils/erpCalculations';

type DashTab = 'OVERVIEW' | 'SKU_QUALITY' | 'RATIONS' | 'TASKS_BLOCKERS';

const QA_LABEL: Record<string, { txt: string; cls: string }> = {
  GREEN: { txt: 'OK', cls: 'bg-[#DFF0D8] text-[#005000] border-[#008000]' },
  YELLOW: { txt: 'UWAGA', cls: 'bg-[#FCF8E3] text-[#7A5900] border-[#B8860B]' },
  RED: { txt: 'BŁĄD', cls: 'bg-[#F2DEDE] text-[#800000] border-[#800000]' },
  GRAY: { txt: 'BRAKI', cls: 'bg-[#EFEFEF] text-[#404040] border-[#808080]' },
};

export const OperationalDashboardView: React.FC = () => {
  const {
    tasks,
    approvals,
    agents,
    executionHistory,
    suppliers,
    complianceDocs,
    reports,
    setSelectedReportId,
    toggleTaskStatus,
  } = useCommander();
  const {
    products,
    rations,
    selectNode,
    setActiveRationId,
    setStatusMetrics,
    registerToolbar,
    setInspectorRecord,
  } = useErp();
  const { isSignedIn, syncing, snapshot, lastSyncedAt } = useGoogleSheets();

  const [activeTab, setActiveTab] = useState<DashTab>('OVERVIEW');

  const productsById = useMemo(() => {
    const m = new Map<string, SkuProduct>();
    products.forEach((p) => m.set(p.id, p));
    return m;
  }, [products]);

  const activeProducts = useMemo(() => products.filter((p) => !p.isArchived), [products]);
  const dupMap = useMemo(() => detectDuplicateGroups(products), [products]);

  const kpis = useMemo(() => {
    let verified = 0;
    let missingPrice = 0;
    let missingWeight = 0;
    let missingKcal = 0;
    let missingShelf = 0;
    let needsReview = 0;

    for (const p of activeProducts) {
      const qa = evaluateProductQuality(p, dupMap);
      if (p.verificationStatus === 'VERIFIED' && qa.status === 'GREEN') verified += 1;
      else needsReview += 1;
      if (p.rationComponentPricePln === null && p.unitPricePln === null) missingPrice += 1;
      if (p.packWeightG === null) missingWeight += 1;
      if (p.kind === 'FOOD' && p.kcalPerPortion === null && p.kcalPer100g === null) missingKcal += 1;
      if (p.kind === 'FOOD' && p.shelfLifeMonths === null) missingShelf += 1;
    }

    return {
      totalSku: activeProducts.length,
      verified,
      missingPrice,
      missingWeight,
      missingKcal,
      missingShelf,
      duplicates: dupMap.size,
      needsReview,
    };
  }, [activeProducts, dupMap]);

  const rationRows = useMemo(() => {
    return rations.map((r) => {
      const totals = computeRationTotals(r, productsById);
      const qa = evaluateRationQa(r, totals, productsById);
      return { ration: r, totals, qa };
    });
  }, [rations, productsById]);

  const openTasks = useMemo(() => {
    const prioRank: Record<string, number> = { CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3 };
    return [...tasks]
      .filter((t) => t.status !== 'DONE')
      .sort((a, b) => (prioRank[a.priority] ?? 9) - (prioRank[b.priority] ?? 9));
  }, [tasks]);

  const blockers = useMemo(() => {
    const items: { id: string; severity: 'BŁĄD' | 'UWAGA'; source: string; text: string; targetNode: string }[] = [];
    approvals
      .filter((a) => a.status === 'PENDING')
      .forEach((a) =>
        items.push({
          id: `app-${a.id}`,
          severity: 'UWAGA',
          source: 'Akceptacje',
          text: `${a.title} (${a.targetRecord})`,
          targetNode: '00.06',
        })
      );
    complianceDocs
      .filter((d) => d.status === 'MISSING' || d.status === 'CONFLICT')
      .forEach((d) =>
        items.push({
          id: `cmp-${d.id}`,
          severity: 'BŁĄD',
          source: d.standard,
          text: `${d.code}: ${d.title}`,
          targetNode: '10.04',
        })
      );
    if (kpis.missingPrice > 0) {
      items.push({
        id: 'sku-price',
        severity: 'UWAGA',
        source: 'Baza SKU',
        text: `${kpis.missingPrice} produktów bez ceny jednostkowej ([TBD]).`,
        targetNode: '01.01',
      });
    }
    if (kpis.missingShelf > 0) {
      items.push({
        id: 'sku-shelf',
        severity: 'UWAGA',
        source: 'Trwałość',
        text: `${kpis.missingShelf} produktów spożywczych bez podanego terminu przydatności.`,
        targetNode: '05.05',
      });
    }
    if (kpis.duplicates > 0) {
      items.push({
        id: 'sku-dup',
        severity: 'UWAGA',
        source: 'Duplikaty',
        text: `Wykryto ${kpis.duplicates} rekordów podejrzanych o duplikację SKU/EAN/nazwy.`,
        targetNode: '01.09',
      });
    }
    return items;
  }, [approvals, complianceDocs, kpis]);

  useEffect(() => {
    setStatusMetrics({
      totalRecords: kpis.totalSku + rations.length + tasks.length,
      visibleRecords: kpis.totalSku,
      selectedRecords: 0,
      activeFilters: 'Pulpit operacyjny',
      saveState: 'SAVED',
    });
    setInspectorRecord({
      kind: 'INFO',
      id: 'ERP-2.0',
      title: 'MILVITA COMMANDER 2.0',
      subtitle: 'Podsumowanie bieżącego stanu operacyjnego',
      fields: [
        { label: 'Aktywne SKU', value: String(kpis.totalSku) },
        { label: 'Racje w Ration Lab', value: String(rations.length) },
        { label: 'Dostawcy', value: String(suppliers.length) },
        { label: 'Raporty archiwalne', value: String(reports.length) },
        { label: 'Otwarte zadania', value: String(openTasks.length) },
        { label: 'Oczekujące akceptacje', value: String(approvals.filter((a) => a.status === 'PENDING').length) },
        { label: 'Agenci AI', value: String(agents.length) },
        { label: 'Historia wykonań', value: String(executionHistory.length) },
      ],
      actionLabel: 'Otwórz Centrum automatyzacji',
      onAction: () => selectNode('13.01'),
    });
  }, [kpis, rations.length, tasks.length, suppliers.length, reports.length, openTasks.length, approvals, agents.length, executionHistory.length, setStatusMetrics, setInspectorRecord, selectNode]);

  useEffect(() => {
    return registerToolbar({
      print: () => window.print(),
    });
  }, [registerToolbar]);

  const detailedSkuTiles = [
    { label: 'Aktywne SKU', val: kpis.totalSku, desc: 'Wszystkie aktywne pozycje w katalogu', node: '01.01', preset: 'ALL', color: 'text-[#000080]' },
    { label: 'Zweryfikowane', val: kpis.verified, desc: 'Kompletne i zatwierdzone', node: '01.01', preset: 'ALL', color: 'text-[#006000]' },
    { label: 'Do weryfikacji', val: kpis.needsReview, desc: 'Wymagają sprawdzenia lub uzupełnienia', node: '01.08', preset: 'NEEDS_REVIEW', color: 'text-[#7A5900]' },
    { label: 'Brak ceny', val: kpis.missingPrice, desc: 'Oznaczone jako [TBD] w bazie', node: '01.01', preset: 'MISSING_PRICE', color: 'text-[#800000]' },
    { label: 'Brak gramatury', val: kpis.missingWeight, desc: 'Niepełna masa opakowania', node: '01.01', preset: 'MISSING_WEIGHT', color: 'text-[#800000]' },
    { label: 'Brak kcal', val: kpis.missingKcal, desc: 'Pozycje spożywcze bez wartości energet.', node: '01.01', preset: 'MISSING_KCAL', color: 'text-[#7A5900]' },
    { label: 'Brak trwałości', val: kpis.missingShelf, desc: 'Pozycje spożywcze bez terminu (mies.)', node: '05.05', preset: 'MISSING_SHELF_LIFE', color: 'text-[#7A5900]' },
    { label: 'Duplikaty', val: kpis.duplicates, desc: 'Zbieżne SKU, EAN lub nazwa', node: '01.09', preset: 'DUPLICATES', color: 'text-[#800000]' },
  ];

  return (
    <div className="h-full overflow-y-auto p-3 bg-[#C0C0C0]">
      <div className="max-w-[1280px] mx-auto space-y-3 text-[12px]">
        {/* Clean Header */}
        <div className="win95-raised px-3 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-[15px] font-bold text-[#000080]">Pulpit operacyjny</h2>
            <div className="text-[11px] text-[#404040] mt-0.5">
              Najważniejsze wskaźniki firmy MILVITA na żywo. Szczegółowe sekcje znajdziesz w zakładkach poniżej.
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button type="button" onClick={() => selectNode('01.01', 'ALL')} className="win95-btn px-3 py-1">
              Baza SKU
            </button>
            <button type="button" onClick={() => selectNode('02.01', 'ALL')} className="win95-btn px-3 py-1">
              Ration Lab
            </button>
            <button type="button" onClick={() => selectNode('06.07')} className="win95-btn px-3 py-1">
              Kalkulator produkcji
            </button>
            <button type="button" onClick={() => selectNode('13.01')} className="win95-btn-primary px-3 py-1">
              Orkiestrator AI
            </button>
          </div>
        </div>

        {/* Live Google Sheets Integration Strip (READ-ONLY) */}
        <div className="win95-sunken bg-[#F4F4F4] px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
            <span className="font-bold text-[#000080]">Google Sheets (READ-ONLY):</span>
            {syncing ? (
              <span className="text-[#7A5900] font-semibold">Trwa odczyt 8 baz danych...</span>
            ) : snapshot ? (
              <>
                <span className="font-mono tabular-nums">
                  Połączono: <strong>{snapshot.connectedDatabases}/{snapshot.totalDatabases}</strong> baz
                </span>
                <span className="font-mono tabular-nums">
                  Tabele: <strong>{snapshot.totalTables}</strong>
                </span>
                <span className="font-mono tabular-nums">
                  Rekordy: <strong>{snapshot.totalRecords}</strong>
                </span>
                <span className={`font-mono tabular-nums ${snapshot.totalDuplicates > 0 ? 'text-[#800000]' : 'text-[#006000]'}`}>
                  Duplikaty: <strong>{snapshot.totalDuplicates}</strong>
                </span>
                {lastSyncedAt && (
                  <span className="text-[#505050] font-mono tabular-nums">
                    Odczyt: {lastSyncedAt.replace('T', ' ').slice(0, 19)}
                  </span>
                )}
              </>
            ) : isSignedIn ? (
              <span className="text-[#505050]">Zalogowano — brak jeszcze wykonanego odczytu w tej sesji.</span>
            ) : (
              <span className="text-[#505050]">Niepołączono. Zaloguj się przez Google w DATA CENTER, aby pobrać rzeczywiste dane.</span>
            )}
          </div>
          <button
            type="button"
            onClick={() => selectNode('14.00')}
            className="win95-btn px-2.5 py-0.5 text-[11px] font-semibold"
          >
            DATA CENTER
          </button>
        </div>

        {/* Focused 4-Card Key Summary */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
          <button
            type="button"
            onClick={() => setActiveTab('SKU_QUALITY')}
            className="win95-sunken bg-white hover:bg-[#E8F0F8] p-3 text-left cursor-pointer"
          >
            <div className="text-[11px] text-[#404040]">Aktywne produkty SKU</div>
            <div className="text-[22px] font-mono font-bold text-[#000080] mt-1">{kpis.totalSku}</div>
            <div className="text-[10px] text-[#606060] mt-0.5">Zweryfikowane: {kpis.verified}</div>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('SKU_QUALITY')}
            className="win95-sunken bg-white hover:bg-[#E8F0F8] p-3 text-left cursor-pointer"
          >
            <div className="text-[11px] text-[#404040]">Pozycje do uzupełnienia</div>
            <div className="text-[22px] font-mono font-bold text-[#7A5900] mt-1">{kpis.needsReview}</div>
            <div className="text-[10px] text-[#606060] mt-0.5">Brak ceny: {kpis.missingPrice} · Duplikaty: {kpis.duplicates}</div>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('TASKS_BLOCKERS')}
            className="win95-sunken bg-white hover:bg-[#E8F0F8] p-3 text-left cursor-pointer"
          >
            <div className="text-[11px] text-[#404040]">Otwarte zadania</div>
            <div className="text-[22px] font-mono font-bold text-[#006000] mt-1">{openTasks.length}</div>
            <div className="text-[10px] text-[#606060] mt-0.5">Kliknij, aby zobaczyć listę</div>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('TASKS_BLOCKERS')}
            className="win95-sunken bg-white hover:bg-[#E8F0F8] p-3 text-left cursor-pointer"
          >
            <div className="text-[11px] text-[#404040]">Blokady i akceptacje</div>
            <div className={`text-[22px] font-mono font-bold mt-1 ${blockers.length > 0 ? 'text-[#800000]' : 'text-[#006000]'}`}>
              {blockers.length}
            </div>
            <div className="text-[10px] text-[#606060] mt-0.5">
              Akceptacje: {approvals.filter((a) => a.status === 'PENDING').length}
            </div>
          </button>
        </div>

        {/* Clean Tab Bar */}
        <div className="flex flex-wrap gap-0.5 border-b border-[#808080]">
          {[
            { id: 'OVERVIEW', label: 'Przegląd' },
            { id: 'SKU_QUALITY', label: `Jakość bazy SKU (${kpis.needsReview})` },
            { id: 'RATIONS', label: `Stan racji (${rationRows.length})` },
            { id: 'TASKS_BLOCKERS', label: `Zadania i blokady (${openTasks.length + blockers.length})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id as DashTab)}
              className={activeTab === t.id ? 'win95-tab-active' : 'win95-tab'}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Tab Panels */}
        {activeTab === 'OVERVIEW' && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              {/* Concise Rations Snapshot */}
              <section className="win95-raised p-3 space-y-2">
                <div className="flex items-center justify-between border-b border-[#808080] pb-1">
                  <h3 className="text-[12px] font-bold text-[#000080]">Aktywne racje</h3>
                  <button
                    type="button"
                    onClick={() => setActiveTab('RATIONS')}
                    className="win95-btn px-2 py-0.5 text-[11px]"
                  >
                    Pełna tabela
                  </button>
                </div>
                <div className="space-y-1.5">
                  {rationRows.map(({ ration, totals, qa }) => (
                    <div
                      key={ration.id}
                      className="win95-sunken bg-white p-2 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-[12px] truncate">
                          {ration.code} — {ration.name}
                        </div>
                        <div className="text-[11px] text-[#404040] font-mono">
                          {totals.totalKcal} kcal · {totals.totalWeightG} g · {totals.totalProductionCostPln.toFixed(2)} PLN
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className={`px-1.5 py-0.5 border text-[10px] font-bold ${QA_LABEL[qa.status].cls}`}>
                          {QA_LABEL[qa.status].txt}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveRationId(ration.id);
                            selectNode('02.01');
                          }}
                          className="win95-btn px-2 py-0.5 text-[11px]"
                        >
                          Otwórz
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {/* Top 5 Priority Tasks */}
              <section className="win95-raised p-3 space-y-2">
                <div className="flex items-center justify-between border-b border-[#808080] pb-1">
                  <h3 className="text-[12px] font-bold text-[#000080]">Najpilniejsze zadania</h3>
                  <button
                    type="button"
                    onClick={() => setActiveTab('TASKS_BLOCKERS')}
                    className="win95-btn px-2 py-0.5 text-[11px]"
                  >
                    Wszystkie ({openTasks.length})
                  </button>
                </div>
                <div className="win95-sunken bg-white divide-y divide-[#E4E4E4]">
                  {openTasks.length === 0 ? (
                    <div className="p-3 text-[#606060]">Brak otwartych zadań operacyjnych.</div>
                  ) : (
                    openTasks.slice(0, 5).map((t) => (
                      <div key={t.id} className="px-2.5 py-2 flex items-start gap-2">
                        <input
                          type="checkbox"
                          className="mt-0.5"
                          checked={t.status === 'DONE'}
                          onChange={() => toggleTaskStatus(t.id)}
                          aria-label={`Zakończ zadanie ${t.title}`}
                        />
                        <div className="flex-1 min-w-0">
                          <div className="text-[12px] truncate">{t.title}</div>
                          <div className="text-[10px] font-mono text-[#606060]">
                            <span
                              className={
                                t.priority === 'CRITICAL'
                                  ? 'text-[#800000] font-bold'
                                  : t.priority === 'HIGH'
                                  ? 'text-[#804000] font-bold'
                                  : ''
                              }
                            >
                              {t.priority}
                            </span>{' '}
                            · Termin: {t.dueDate}
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </section>
            </div>

            {/* Latest Report Banner */}
            {reports.length > 0 && (
              <section className="win95-raised px-3 py-2 flex flex-wrap items-center justify-between gap-2">
                <div className="text-[12px]">
                  <strong>Ostatni raport archiwalny:</strong> {reports[0].title}{' '}
                  <span className="text-[#606060] font-mono text-[11px]">({reports[0].createdAt})</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedReportId(reports[0].id);
                    selectNode('07.09');
                  }}
                  className="win95-btn px-3 py-1 text-[11px]"
                >
                  Otwórz w archiwum raportów
                </button>
              </section>
            )}
          </div>
        )}

        {activeTab === 'SKU_QUALITY' && (
          <section className="win95-raised p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#808080] pb-1.5">
              <div>
                <h3 className="text-[12px] font-bold text-[#000080]">Szczegółowa kontrola jakości bazy SKU</h3>
                <div className="text-[11px] text-[#404040]">Kliknij dowolny kafelek, aby przejść do przefiltrowanej listy produktów.</div>
              </div>
              <button type="button" onClick={() => selectNode('01.01', 'ALL')} className="win95-btn px-3 py-1 text-[11px]">
                Otwórz pełną bazę SKU
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {detailedSkuTiles.map((tile) => (
                <button
                  key={tile.label}
                  type="button"
                  onClick={() => selectNode(tile.node, tile.preset as Parameters<typeof selectNode>[1])}
                  className="win95-sunken bg-white hover:bg-[#E8F0F8] p-3 text-left cursor-pointer"
                >
                  <div className="text-[11px] font-bold text-black">{tile.label}</div>
                  <div className={`text-[24px] font-mono font-bold mt-1 ${tile.color}`}>{tile.val}</div>
                  <div className="text-[10px] text-[#606060] mt-1">{tile.desc}</div>
                </button>
              ))}
            </div>
          </section>
        )}

        {activeTab === 'RATIONS' && (
          <section className="win95-raised p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#808080] pb-1.5">
              <h3 className="text-[12px] font-bold text-[#000080]">Zestawienie wszystkich racji</h3>
              <button
                type="button"
                onClick={() => selectNode('02.05', 'COMPARE')}
                className="win95-btn px-3 py-1 text-[11px]"
              >
                Otwórz porównywarkę wersji
              </button>
            </div>
            <div className="win95-sunken bg-white overflow-x-auto">
              <table className="erp-table w-full text-[11px]">
                <thead>
                  <tr>
                    <th className="text-left">Kod</th>
                    <th className="text-left">Nazwa racji</th>
                    <th className="text-center">Wersja</th>
                    <th className="text-center">Status QA</th>
                    <th className="text-right">Poz. / Szt.</th>
                    <th className="text-right">Masa (g)</th>
                    <th className="text-right">Energia</th>
                    <th className="text-right">Koszt prod.</th>
                    <th className="text-right">Cena netto</th>
                    <th className="text-right">Marża</th>
                    <th className="text-center">Akcja</th>
                  </tr>
                </thead>
                <tbody>
                  {rationRows.map(({ ration, totals, qa }) => (
                    <tr key={ration.id}>
                      <td className="font-mono font-bold">{ration.code}</td>
                      <td>{ration.name}</td>
                      <td className="text-center font-mono">{ration.version}</td>
                      <td className="text-center">
                        <span className={`px-1.5 py-0.5 border text-[10px] font-bold ${QA_LABEL[qa.status].cls}`}>
                          {QA_LABEL[qa.status].txt} ({qa.completenessPercent}%)
                        </span>
                      </td>
                      <td className="text-right font-mono">{totals.positionsCount} / {totals.piecesCount}</td>
                      <td className="text-right font-mono">{totals.totalWeightG} g</td>
                      <td className="text-right font-mono">{totals.totalKcal} kcal</td>
                      <td className="text-right font-mono">{totals.totalProductionCostPln.toFixed(2)} PLN</td>
                      <td className="text-right font-mono">{formatMoneyTbd(totals.salePriceNetPln)}</td>
                      <td className="text-right font-mono">{formatTbd(totals.marginPercent, '%')}</td>
                      <td className="text-center">
                        <button
                          type="button"
                          onClick={() => {
                            setActiveRationId(ration.id);
                            selectNode('02.01');
                          }}
                          className="win95-btn px-2 py-0.5 text-[10px]"
                        >
                          Otwórz
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {activeTab === 'TASKS_BLOCKERS' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            <section className="win95-raised p-3 space-y-2">
              <div className="flex items-center justify-between border-b border-[#808080] pb-1">
                <h3 className="text-[12px] font-bold text-[#000080]">Otwarte zadania ({openTasks.length})</h3>
                <button type="button" onClick={() => selectNode('00.02')} className="win95-btn px-2 py-0.5 text-[11px]">
                  Moduł zadań
                </button>
              </div>
              <div className="win95-sunken bg-white overflow-x-auto">
                {openTasks.length === 0 ? (
                  <div className="p-3 text-[#606060]">Brak otwartych zadań operacyjnych.</div>
                ) : (
                  <table className="erp-table w-full text-[11px]">
                    <thead>
                      <tr>
                        <th className="w-8">OK</th>
                        <th className="text-left">Priorytet</th>
                        <th className="text-left">Zadanie</th>
                        <th className="text-left">Termin</th>
                      </tr>
                    </thead>
                    <tbody>
                      {openTasks.map((t) => (
                        <tr key={t.id}>
                          <td className="text-center">
                            <input
                              type="checkbox"
                              checked={t.status === 'DONE'}
                              onChange={() => toggleTaskStatus(t.id)}
                              aria-label={`Zakończ zadanie ${t.title}`}
                            />
                          </td>
                          <td className="font-mono font-bold text-[10px]">
                            <span
                              className={
                                t.priority === 'CRITICAL'
                                  ? 'text-[#800000]'
                                  : t.priority === 'HIGH'
                                  ? 'text-[#804000]'
                                  : 'text-[#404040]'
                              }
                            >
                              {t.priority}
                            </span>
                          </td>
                          <td>{t.title}</td>
                          <td className="font-mono whitespace-nowrap">{t.dueDate}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </section>

            <section className="win95-raised p-3 space-y-2">
              <div className="flex items-center justify-between border-b border-[#808080] pb-1">
                <h3 className="text-[12px] font-bold text-[#000080]">Problemy i blokady ({blockers.length})</h3>
                <button type="button" onClick={() => selectNode('00.06')} className="win95-btn px-2 py-0.5 text-[11px]">
                  Centrum akceptacji
                </button>
              </div>
              <div className="win95-sunken bg-white overflow-x-auto">
                {blockers.length === 0 ? (
                  <div className="p-3 text-[#006000]">Brak aktywnych blokad i problemów krytycznych.</div>
                ) : (
                  <table className="erp-table w-full text-[11px]">
                    <thead>
                      <tr>
                        <th className="text-left">Poziom</th>
                        <th className="text-left">Obszar</th>
                        <th className="text-left">Opis</th>
                        <th className="text-center">Przejdź</th>
                      </tr>
                    </thead>
                    <tbody>
                      {blockers.map((b) => (
                        <tr key={b.id}>
                          <td className={`font-bold ${b.severity === 'BŁĄD' ? 'text-[#800000]' : 'text-[#7A5900]'}`}>
                            {b.severity}
                          </td>
                          <td className="whitespace-nowrap">{b.source}</td>
                          <td>{b.text}</td>
                          <td className="text-center">
                            <button
                              type="button"
                              onClick={() => selectNode(b.targetNode)}
                              className="win95-btn px-2 py-0.5 text-[10px]"
                            >
                              Otwórz
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </section>
          </div>
        )}
      </div>
    </div>
  );
};
