import React, { useEffect, useMemo, useState } from 'react';
import { Calculator, CheckCircle2, Download, Play, Plus, Trash2, XCircle } from 'lucide-react';
import { useErp } from '../../context/ErpContext';
import type { ProductionOrderStatus, SkuProduct } from '../../types/erp';
import { calculateProductionRun } from '../../utils/erpCalculations';

type OrdersTab = 'ORDERS' | 'BATCHES' | 'HISTORY';

const STATUS_BADGE: Record<ProductionOrderStatus, { label: string; cls: string }> = {
  PLANNED: { label: 'ZAPLANOWANE', cls: 'bg-[#E6F2FF] text-[#000080] border-[#000080]' },
  IN_PROGRESS: { label: 'W REALIZACJI', cls: 'bg-[#FCF8E3] text-[#7A5900] border-[#B8860B]' },
  COMPLETED: { label: 'ZAKOŃCZONE', cls: 'bg-[#DFF0D8] text-[#005000] border-[#008000]' },
  CANCELLED: { label: 'ANULOWANE', cls: 'bg-[#F2DEDE] text-[#800000] border-[#800000]' },
};

export const ProductionOrdersView: React.FC = () => {
  const {
    products,
    rations,
    productionOrders,
    activeFilterPreset,
    createProductionOrder,
    updateProductionOrderStatus,
    deleteProductionOrder,
    selectNode,
    registerToolbar,
    setStatusMetrics,
  } = useErp();

  const [tab, setTab] = useState<OrdersTab>('ORDERS');
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(productionOrders[0]?.id ?? null);
  const [createOpen, setCreateOpen] = useState(false);
  const [newRationId, setNewRationId] = useState(rations[0]?.id ?? '');
  const [newBatchSize, setNewBatchSize] = useState(100);
  const [newBatchCode, setNewBatchCode] = useState('');
  const [newPlannedDate, setNewPlannedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [newNotes, setNewNotes] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (activeFilterPreset === 'BATCHES') setTab('BATCHES');
    else if (activeFilterPreset === 'HISTORY') setTab('HISTORY');
    else setTab('ORDERS');
  }, [activeFilterPreset]);

  const productsById = useMemo(() => {
    const m = new Map<string, SkuProduct>();
    products.forEach((p) => m.set(p.id, p));
    return m;
  }, [products]);

  const filteredOrders = useMemo(() => {
    if (tab === 'HISTORY') return productionOrders.filter((o) => o.status === 'COMPLETED' || o.status === 'CANCELLED');
    if (tab === 'BATCHES') return productionOrders.filter((o) => o.status !== 'CANCELLED');
    return productionOrders;
  }, [productionOrders, tab]);

  const selectedOrder = useMemo(
    () => productionOrders.find((o) => o.id === selectedOrderId) ?? filteredOrders[0] ?? null,
    [productionOrders, selectedOrderId, filteredOrders]
  );

  const exportCsv = () => {
    const header = ['Numer', 'Status', 'Racja', 'Partia', 'Szt', 'Data_plan', 'Koszt_jedn_PLN', 'Koszt_calk_PLN', 'Pochodzenie'].join(';');
    const body = productionOrders
      .map((o) =>
        [
          o.orderNumber,
          o.status,
          o.rationCode,
          o.batchCode,
          o.batchSize,
          o.plannedDate,
          o.unitCostNetPln.toFixed(2),
          o.totalCostNetPln.toFixed(2),
          o.dataOrigin,
        ].join(';')
      )
      .join('\r\n');
    const blob = new Blob([`\uFEFF${header}\r\n${body}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `zlecenia_produkcyjne_milvita_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    setNotice('Wyeksportowano zlecenia produkcyjne do CSV.');
  };

  useEffect(() => {
    setStatusMetrics({
      totalRecords: productionOrders.length,
      visibleRecords: filteredOrders.length,
      selectedRecords: selectedOrder ? 1 : 0,
      activeFilters: `Produkcja: ${tab}`,
      saveState: 'SAVED',
    });
    return registerToolbar({
      export: exportCsv,
      print: () => window.print(),
    });
  }, [productionOrders.length, filteredOrders.length, selectedOrder, tab, setStatusMetrics, registerToolbar]);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const ration = rations.find((r) => r.id === newRationId) ?? rations[0];
    if (!ration) return;
    const calc = calculateProductionRun(ration, productsById, {
      batchSize: newBatchSize,
      packagingPerUnitPln: ration.packagingCostPln ?? 4.5,
      laborPerUnitPln: ration.assemblyCostPln ?? 3.2,
      transportTotalPln: 350,
      wastePercent: 2,
      salePriceNetPln: ration.salePriceNetPln ?? 79,
      vatPercent: ration.vatPercent ?? 8,
    });
    const created = createProductionOrder({
      rationId: ration.id,
      rationCode: ration.code,
      rationName: ration.name,
      batchCode: newBatchCode.trim() || `BATCH-${ration.code}-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}`,
      batchSize: newBatchSize,
      plannedDate: newPlannedDate,
      unitCostNetPln: calc.unitCostNetPln,
      totalCostNetPln: calc.totalProductionCostNetPln,
      totalCashOutflowNetPln: calc.totalCashOutflowNetPln,
      salePriceNetPln: ration.salePriceNetPln ?? 79,
      wastePercent: 2,
      packagingPerUnitPln: ration.packagingCostPln ?? 4.5,
      laborPerUnitPln: ration.assemblyCostPln ?? 3.2,
      transportTotalPln: 350,
      notes: newNotes.trim(),
      dataOrigin: 'LOCAL',
      lines: calc.lines.map((l) => ({
        productId: l.productId,
        sku: l.sku,
        name: l.name,
        requiredQty: l.requiredQty,
        moqQty: l.purchaseQty,
        unitCostPln: l.unitCostPln,
      })),
    });
    setSelectedOrderId(created.id);
    setCreateOpen(false);
    setNewNotes('');
    setNotice(`Utworzono zlecenie ${created.orderNumber} (${created.batchSize} szt.).`);
  };

  return (
    <div className="h-full flex flex-col min-h-0 gap-1.5 p-2 bg-[#C0C0C0] text-[11px]">
      <div className="win95-raised px-2.5 py-1.5 space-y-1.5 shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-[13px] font-bold text-[#000080]">
              06. ZLECENIA I PARTIE PRODUKCYJNE (prototyp lokalny)
            </h2>
            <span className="px-1.5 py-0.5 border border-[#B8860B] bg-[#FCF8E3] text-[#7A5900] text-[10px] font-bold">
              localStorage / DEMO
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1">
            <button
              type="button"
              onClick={() => {
                setNewRationId(rations[0]?.id ?? '');
                setNewBatchCode(`BATCH-${rations[0]?.code ?? 'MV'}-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}`);
                setCreateOpen(true);
              }}
              className="win95-btn-primary px-2 py-0.5 text-[11px]"
            >
              <Plus className="w-3 h-3" />
              <span>Nowe zlecenie</span>
            </button>
            <button type="button" onClick={() => selectNode('06.07')} className="win95-btn px-2 py-0.5 text-[11px]">
              <Calculator className="w-3 h-3" />
              <span>Kalkulator serii</span>
            </button>
            <button type="button" onClick={exportCsv} className="win95-btn px-2 py-0.5 text-[11px]">
              <Download className="w-3 h-3" />
              <span>CSV</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-0.5 pt-0.5">
          <button type="button" onClick={() => setTab('ORDERS')} className={tab === 'ORDERS' ? 'win95-tab-active' : 'win95-tab'}>
            Zlecenia produkcyjne ({productionOrders.length})
          </button>
          <button type="button" onClick={() => setTab('BATCHES')} className={tab === 'BATCHES' ? 'win95-tab-active' : 'win95-tab'}>
            Partie i identyfikowalność
          </button>
          <button type="button" onClick={() => setTab('HISTORY')} className={tab === 'HISTORY' ? 'win95-tab-active' : 'win95-tab'}>
            Historia produkcji
          </button>
        </div>
      </div>

      {notice && (
        <div className="bg-[#DFF0D8] border border-[#008000] px-2.5 py-1 text-[#005000] flex items-center justify-between gap-2 shrink-0">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} className="win95-btn px-2 py-0 text-[10px]">
            OK
          </button>
        </div>
      )}

      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-2 gap-1.5">
        {/* Orders list */}
        <div className="win95-sunken bg-white overflow-auto">
          <table className="erp-table w-full text-[11px]">
            <thead className="sticky top-0 z-10">
              <tr>
                <th className="text-left">Numer</th>
                <th className="text-left">Racja</th>
                <th className="text-left">Partia</th>
                <th className="text-right">Szt.</th>
                <th className="text-right">Koszt PLN</th>
                <th className="text-left">Status</th>
              </tr>
            </thead>
            <tbody>
              {filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center py-6 text-[#606060]">
                    Brak zleceń w tym widoku. Utwórz zlecenie tutaj lub w Kalkulatorze produkcji.
                  </td>
                </tr>
              ) : (
                filteredOrders.map((o) => {
                  const active = selectedOrder?.id === o.id;
                  return (
                    <tr
                      key={o.id}
                      onClick={() => setSelectedOrderId(o.id)}
                      className={`cursor-pointer ${active ? 'bg-[#000080] text-white' : 'hover:bg-[#E8F0F8]'}`}
                    >
                      <td className="font-mono font-bold whitespace-nowrap">{o.orderNumber}</td>
                      <td className="font-mono whitespace-nowrap">{o.rationCode}</td>
                      <td className="font-mono text-[10px]">{o.batchCode}</td>
                      <td className="text-right font-mono">{o.batchSize}</td>
                      <td className="text-right font-mono">{o.totalCostNetPln.toFixed(2)}</td>
                      <td>
                        <span className={`px-1 py-0.5 border text-[9px] font-bold ${active ? 'bg-white text-[#000080] border-white' : STATUS_BADGE[o.status].cls}`}>
                          {STATUS_BADGE[o.status].label}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Order detail & BOM traceability */}
        <div className="win95-raised p-2 flex flex-col min-h-0 gap-2 overflow-auto">
          {!selectedOrder ? (
            <div className="p-4 text-[#606060]">Wybierz zlecenie, aby zobaczyć szczegóły partii i składników.</div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#808080] pb-1">
                <div>
                  <strong className="text-[12px] text-[#000080] font-mono">
                    {selectedOrder.orderNumber} — {selectedOrder.batchCode}
                  </strong>
                  <div className="text-[10px] text-[#404040]">
                    {selectedOrder.rationCode}: {selectedOrder.rationName} ({selectedOrder.dataOrigin})
                  </div>
                </div>
                <span className={`px-1.5 py-0.5 border text-[10px] font-bold ${STATUS_BADGE[selectedOrder.status].cls}`}>
                  {STATUS_BADGE[selectedOrder.status].label}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 font-mono text-[10px]">
                <div className="win95-sunken bg-white p-1.5">
                  <div className="text-[#505050]">Seria</div>
                  <strong>{selectedOrder.batchSize} szt.</strong>
                </div>
                <div className="win95-sunken bg-white p-1.5">
                  <div className="text-[#505050]">Koszt / szt.</div>
                  <strong>{selectedOrder.unitCostNetPln.toFixed(2)} PLN</strong>
                </div>
                <div className="win95-sunken bg-white p-1.5">
                  <div className="text-[#505050]">Koszt całk.</div>
                  <strong>{selectedOrder.totalCostNetPln.toFixed(2)} PLN</strong>
                </div>
                <div className="win95-sunken bg-white p-1.5">
                  <div className="text-[#505050]">Plan. data</div>
                  <strong>{selectedOrder.plannedDate}</strong>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1">
                {selectedOrder.status === 'PLANNED' && (
                  <button
                    type="button"
                    onClick={() => {
                      const res = updateProductionOrderStatus(selectedOrder.id, 'IN_PROGRESS');
                      setNotice(`${res.message} Zarezerwowano składniki w magazynie lokalnym.`);
                    }}
                    className="win95-btn-primary px-2 py-0.5 text-[11px]"
                  >
                    <Play className="w-3 h-3" />
                    <span>Rozpocznij (rezerwuj magazyn)</span>
                  </button>
                )}
                {(selectedOrder.status === 'PLANNED' || selectedOrder.status === 'IN_PROGRESS') && (
                  <button
                    type="button"
                    onClick={() => {
                      const res = updateProductionOrderStatus(selectedOrder.id, 'COMPLETED');
                      setNotice(`${res.message} Zaksięgowano zużycie składników w magazynie lokalnym.`);
                    }}
                    className="win95-btn px-2 py-0.5 text-[11px]"
                  >
                    <CheckCircle2 className="w-3 h-3 text-[#006000]" />
                    <span>Zakończ (zdejmij stan)</span>
                  </button>
                )}
                {(selectedOrder.status === 'PLANNED' || selectedOrder.status === 'IN_PROGRESS') && (
                  <button
                    type="button"
                    onClick={() => {
                      const res = updateProductionOrderStatus(selectedOrder.id, 'CANCELLED');
                      setNotice(res.message);
                    }}
                    className="win95-btn px-2 py-0.5 text-[11px]"
                  >
                    <XCircle className="w-3 h-3 text-[#800000]" />
                    <span>Anuluj</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    deleteProductionOrder(selectedOrder.id);
                    setSelectedOrderId(null);
                    setNotice(`Usunięto zlecenie ${selectedOrder.orderNumber}.`);
                  }}
                  className="win95-btn px-2 py-0.5 text-[11px] ml-auto"
                >
                  <Trash2 className="w-3 h-3 text-[#800000]" />
                  <span>Usuń</span>
                </button>
              </div>

              {selectedOrder.notes && (
                <div className="bg-[#EFEFEF] border border-[#808080] px-2 py-1 text-[10px]">
                  <strong>Uwagi:</strong> {selectedOrder.notes}
                </div>
              )}

              <div className="font-bold text-[#000080] text-[10px] pt-1">
                Składniki zlecenia (BOM — {selectedOrder.lines.length} poz.)
              </div>
              <div className="flex-1 min-h-[120px] win95-sunken bg-white overflow-auto">
                <table className="erp-table w-full text-[11px]">
                  <thead className="sticky top-0 z-10">
                    <tr>
                      <th className="text-left">SKU</th>
                      <th className="text-left">Produkt</th>
                      <th className="text-right">Wymagane</th>
                      <th className="text-right">Zakup MOQ</th>
                      <th className="text-right">Cena jedn.</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedOrder.lines.map((l) => (
                      <tr key={l.productId}>
                        <td className="font-mono">{l.sku}</td>
                        <td>{l.name}</td>
                        <td className="text-right font-mono font-bold">{l.requiredQty}</td>
                        <td className="text-right font-mono">{l.moqQty}</td>
                        <td className="text-right font-mono">{l.unitCostPln !== null ? `${l.unitCostPln.toFixed(2)}` : '[TBD]'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </div>

      {createOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-2">
          <form onSubmit={handleCreate} className="win95-raised w-full max-w-md bg-[#C0C0C0] p-1">
            <div className="bg-[#000080] text-white px-2 py-1 text-[11px] font-bold flex items-center justify-between">
              <span>Nowe zlecenie produkcyjne</span>
              <button type="button" onClick={() => setCreateOpen(false)} className="win95-btn text-black px-1.5 py-0 text-[10px]">
                X
              </button>
            </div>
            <div className="p-3 space-y-2 text-[11px]">
              <label className="block space-y-0.5">
                <span className="font-bold">Racja</span>
                <select value={newRationId} onChange={(e) => setNewRationId(e.target.value)} className="win95-input w-full">
                  {rations.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.code} — {r.name}
                    </option>
                  ))}
                </select>
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className="block space-y-0.5">
                  <span className="font-bold">Wielkość serii (szt.)</span>
                  <input
                    type="number"
                    min={1}
                    required
                    value={newBatchSize}
                    onChange={(e) => setNewBatchSize(Math.max(1, Number(e.target.value) || 1))}
                    className="win95-input w-full font-mono text-right"
                  />
                </label>
                <label className="block space-y-0.5">
                  <span className="font-bold">Plan. data</span>
                  <input
                    type="date"
                    required
                    value={newPlannedDate}
                    onChange={(e) => setNewPlannedDate(e.target.value)}
                    className="win95-input w-full font-mono"
                  />
                </label>
              </div>
              <label className="block space-y-0.5">
                <span className="font-bold">Numer partii (Batch Code)</span>
                <input
                  type="text"
                  required
                  value={newBatchCode}
                  onChange={(e) => setNewBatchCode(e.target.value)}
                  className="win95-input w-full font-mono"
                />
              </label>
              <label className="block space-y-0.5">
                <span className="font-bold">Uwagi</span>
                <textarea
                  rows={2}
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  className="win95-input w-full"
                />
              </label>
              <div className="flex justify-end gap-1.5 pt-1">
                <button type="button" onClick={() => setCreateOpen(false)} className="win95-btn px-3 py-1">
                  Anuluj
                </button>
                <button type="submit" className="win95-btn-primary px-3 py-1">
                  Utwórz zlecenie
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
