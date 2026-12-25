import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ClipboardPlus, Download, Printer } from 'lucide-react';
import { useErp } from '../../context/ErpContext';
import type { InventoryEntry, SkuProduct } from '../../types/erp';
import { calculateProductionRun, formatMoneyTbd } from '../../utils/erpCalculations';

const PRESET_QTYS = [1, 10, 50, 100, 500, 1000, 5000, 10000];
type CalcTab = 'TABLE' | 'PARAMS';

export const ProductionCalculatorView: React.FC = () => {
  const {
    products,
    rations,
    activeRationId,
    setActiveRationId,
    inventory,
    createProductionOrder,
    selectNode,
    registerToolbar,
    setStatusMetrics,
  } = useErp();

  const activeRation = useMemo(
    () => rations.find((r) => r.id === activeRationId) ?? rations[0] ?? null,
    [rations, activeRationId]
  );

  const [tab, setTab] = useState<CalcTab>('TABLE');
  const [batchSize, setBatchSize] = useState(100);
  const [packagingPerUnitPln, setPackagingPerUnitPln] = useState(4.5);
  const [laborPerUnitPln, setLaborPerUnitPln] = useState(3.2);
  const [transportTotalPln, setTransportTotalPln] = useState(350);
  const [wastePercent, setWastePercent] = useState(2);
  const [salePriceNetPln, setSalePriceNetPln] = useState<number>(
    activeRation?.salePriceNetPln ?? 79
  );
  const [vatPercent, setVatPercent] = useState(activeRation?.vatPercent ?? 8);

  useEffect(() => {
    if (activeRation?.salePriceNetPln) {
      setSalePriceNetPln(activeRation.salePriceNetPln);
    }
    if (activeRation?.vatPercent) {
      setVatPercent(activeRation.vatPercent);
    }
  }, [activeRation]);

  const [orderModalOpen, setOrderModalOpen] = useState(false);
  const [orderBatchCode, setOrderBatchCode] = useState('');
  const [orderPlannedDate, setOrderPlannedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [orderNotes, setOrderNotes] = useState('');
  const [notice, setNotice] = useState<{ text: string; createdOrder?: boolean } | null>(null);

  const productsById = useMemo(() => {
    const m = new Map<string, SkuProduct>();
    products.forEach((p) => m.set(p.id, p));
    return m;
  }, [products]);

  const inventoryById = useMemo(() => {
    const m = new Map<string, InventoryEntry>();
    inventory.forEach((e) => m.set(e.productId, e));
    return m;
  }, [inventory]);

  const result = useMemo(() => {
    if (!activeRation) return null;
    return calculateProductionRun(activeRation, productsById, {
      batchSize,
      packagingPerUnitPln,
      laborPerUnitPln,
      transportTotalPln,
      wastePercent,
      salePriceNetPln,
      vatPercent,
    });
  }, [
    activeRation,
    productsById,
    batchSize,
    packagingPerUnitPln,
    laborPerUnitPln,
    transportTotalPln,
    wastePercent,
    salePriceNetPln,
    vatPercent,
  ]);

  const exportCsv = () => {
    if (!result || !activeRation) return;
    const header = [
      'SKU',
      'Nazwa',
      'Na_1_racje',
      'Wymagane_szt',
      'MOQ',
      'Zakup_MOQ_szt',
      'Nadwyzka_szt',
      'Cena_jedn_PLN',
      'Koszt_zuzycia_PLN',
      'Wydatek_zakupu_MOQ_PLN',
    ].join(';');
    const body = result.lines
      .map((l) =>
        [
          l.sku,
          `"${l.name.replace(/"/g, '""')}"`,
          l.qtyPerRation,
          l.requiredQty,
          l.moq,
          l.purchaseQty,
          l.surplusQty,
          l.unitCostPln ?? '',
          l.consumptionCostPln ?? '',
          l.purchaseCashOutflowPln ?? '',
        ].join(';')
      )
      .join('\r\n');
    const blob = new Blob([`\uFEFF${header}\r\n${body}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kalkulacja_produkcji_${activeRation.code}_${batchSize}szt.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportCsvRef = useRef<() => void>(() => {});
  exportCsvRef.current = exportCsv;

  useEffect(() => {
    setStatusMetrics({
      totalRecords: result?.lines.length ?? 0,
      visibleRecords: result?.lines.length ?? 0,
      selectedRecords: 0,
      activeFilters: `Seria: ${batchSize} szt. (${activeRation?.code ?? '-'})`,
      saveState: 'SAVED',
    });
  }, [result?.lines.length, batchSize, activeRation?.code, setStatusMetrics]);

  useEffect(() => {
    return registerToolbar({
      export: () => exportCsvRef.current(),
      print: () => window.print(),
    });
  }, [registerToolbar]);

  if (!activeRation || !result) {
    return <div className="p-4 text-[12px]">Brak racji do kalkulacji.</div>;
  }

  const handleCreateOrder = (e: React.FormEvent) => {
    e.preventDefault();
    const created = createProductionOrder({
      rationId: activeRation.id,
      rationCode: activeRation.code,
      rationName: activeRation.name,
      batchCode: orderBatchCode.trim() || `BATCH-${activeRation.code}-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}`,
      batchSize,
      plannedDate: orderPlannedDate || new Date().toISOString().slice(0, 10),
      unitCostNetPln: result.unitCostNetPln,
      totalCostNetPln: result.totalProductionCostNetPln,
      totalCashOutflowNetPln: result.totalCashOutflowNetPln,
      salePriceNetPln,
      wastePercent,
      packagingPerUnitPln,
      laborPerUnitPln,
      transportTotalPln,
      notes: orderNotes.trim() || `Utworzone z Kalkulatora produkcji (${batchSize} szt.)`,
      dataOrigin: 'LOCAL',
      lines: result.lines.map((l) => ({
        productId: l.productId,
        sku: l.sku,
        name: l.name,
        requiredQty: l.requiredQty,
        moqQty: l.purchaseQty,
        unitCostPln: l.unitCostPln,
      })),
    });
    setOrderModalOpen(false);
    setOrderNotes('');
    setNotice({
      text: `Utworzono zlecenie produkcyjne ${created.orderNumber} (partia ${created.batchCode}, ${created.batchSize} szt.) w bazie lokalnej.`,
      createdOrder: true,
    });
  };

  const shortageCount = result.lines.filter((l) => {
    const inv = inventoryById.get(l.productId);
    const available = inv ? Math.max(0, inv.onHandQty - inv.reservedQty) : 0;
    return available < l.requiredQty;
  }).length;

  return (
    <div className="h-full flex flex-col min-h-0 gap-2 p-3 bg-[#C0C0C0] overflow-auto">
      {/* Header + Ration & Batch selector */}
      <div className="win95-raised px-3 py-2 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="text-[14px] font-bold text-[#000080]">
            Kalkulator produkcji i MOQ
          </h2>
          <select
            value={activeRation.id}
            onChange={(e) => setActiveRationId(e.target.value)}
            className="win95-input text-[12px] font-bold"
          >
            {rations.map((r) => (
              <option key={r.id} value={r.id}>
                {r.code} — {r.name}
              </option>
            ))}
          </select>
          <div className="flex items-center gap-1 text-[12px]">
            <span>Seria:</span>
            <input
              type="number"
              min={1}
              value={batchSize}
              onChange={(e) => setBatchSize(Math.max(1, Number(e.target.value) || 1))}
              className="win95-input w-20 font-mono text-right"
              aria-label="Własna liczba sztuk"
            />
            <span>szt.</span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setOrderBatchCode(`BATCH-${activeRation.code}-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}`);
              setOrderModalOpen(true);
            }}
            className="win95-btn-primary px-2.5 py-1 text-[11px]"
          >
            <ClipboardPlus className="w-3 h-3" />
            <span>Utwórz zlecenie produkcyjne</span>
          </button>
          <button type="button" onClick={exportCsv} className="win95-btn px-2.5 py-1 text-[11px]">
            <Download className="w-3 h-3" />
            <span>Eksport CSV</span>
          </button>
          <button type="button" onClick={() => window.print()} className="win95-btn px-2.5 py-1 text-[11px]">
            <Printer className="w-3 h-3" />
            <span>Drukuj</span>
          </button>
        </div>
      </div>

      {notice && (
        <div className="bg-[#DFF0D8] border border-[#008000] px-3 py-1.5 text-[11px] text-[#005000] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <span>{notice.text}</span>
          <div className="flex items-center gap-1.5">
            {notice.createdOrder && (
              <button
                type="button"
                onClick={() => selectNode('06.02')}
                className="win95-btn px-2 py-0.5 text-[10px]"
              >
                Otwórz Zlecenia produkcyjne
              </button>
            )}
            <button type="button" onClick={() => setNotice(null)} className="win95-btn px-2 py-0.5 text-[10px]">
              OK
            </button>
          </div>
        </div>
      )}

      {/* 4 Key Result Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-[11px] shrink-0">
        <div className="win95-sunken bg-white p-2.5">
          <div className="text-[10px] text-[#404040] uppercase font-bold">Koszt zużycia (netto)</div>
          <div className="text-[17px] font-mono font-bold text-[#000080] mt-0.5">
            {result.totalProductionCostNetPln.toLocaleString('pl-PL', { minimumFractionDigits: 2 })} PLN
          </div>
          <div className="text-[10px] font-mono text-[#606060]">Jednostkowo: {result.unitCostNetPln.toFixed(2)} PLN / szt.</div>
        </div>
        <div className="win95-sunken bg-white p-2.5">
          <div className="text-[10px] text-[#404040] uppercase font-bold">Wydatek zakupowy MOQ (netto)</div>
          <div className="text-[17px] font-mono font-bold text-[#804000] mt-0.5">
            {result.totalCashOutflowNetPln.toLocaleString('pl-PL', { minimumFractionDigits: 2 })} PLN
          </div>
          <div className="text-[10px] font-mono text-[#606060]">Cashflow / szt.: {result.unitCashOutflowNetPln.toFixed(2)} PLN</div>
        </div>
        <div className="win95-sunken bg-white p-2.5">
          <div className="text-[10px] text-[#404040] uppercase font-bold">Przychód (Netto / Brutto)</div>
          <div className="text-[17px] font-mono font-bold text-[#006000] mt-0.5">
            {result.revenueNetPln.toLocaleString('pl-PL', { minimumFractionDigits: 2 })} PLN netto
          </div>
          <div className="text-[10px] font-mono text-[#606060]">
            Brutto ({vatPercent}% VAT): {result.revenueGrossPln.toLocaleString('pl-PL', { minimumFractionDigits: 2 })} PLN
          </div>
        </div>
        <div className="win95-sunken bg-white p-2.5">
          <div className="text-[10px] text-[#404040] uppercase font-bold">Zysk, Marża i Narzut</div>
          <div className={`text-[17px] font-mono font-bold mt-0.5 ${result.profitNetPln >= 0 ? 'text-[#006000]' : 'text-[#800000]'}`}>
            {result.profitNetPln.toLocaleString('pl-PL', { minimumFractionDigits: 2 })} PLN
          </div>
          <div className="text-[10px] font-mono text-[#606060]">
            Marża: <strong>{result.marginPercent ?? 'TBD'}%</strong> | Narzut: <strong>{result.markupPercent ?? 'TBD'}%</strong>
          </div>
        </div>
      </div>

      {/* Sub-tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#808080] shrink-0">
        <div className="flex gap-0.5">
          <button
            type="button"
            onClick={() => setTab('TABLE')}
            className={tab === 'TABLE' ? 'win95-tab-active' : 'win95-tab'}
          >
            Zestawienie składników MOQ ({result.lines.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('PARAMS')}
            className={tab === 'PARAMS' ? 'win95-tab-active' : 'win95-tab'}
          >
            Parametry kosztów i ceny
          </button>
        </div>

        <div className="hidden md:flex items-center gap-1 pb-1">
          {PRESET_QTYS.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => setBatchSize(q)}
              className={`px-1.5 py-0.5 text-[10px] font-mono ${
                batchSize === q ? 'win95-btn-primary' : 'win95-btn'
              }`}
            >
              {q}
            </button>
          ))}
        </div>
      </div>

      {result.missingPricesCount > 0 && (
        <div className="bg-[#FCF8E3] border border-[#B8860B] px-3 py-1.5 text-[11px] text-[#7A5900] shrink-0">
          Uwaga: {result.missingPricesCount} pozycji w racji nie ma wprowadzonej ceny (oznaczone jako [TBD]). Kalkulacja nie podstawia zera jako prawdziwej ceny.
        </div>
      )}

      {shortageCount > 0 && (
        <div className="bg-[#E6F2FF] border border-[#000080] px-3 py-1 text-[11px] text-[#000080] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <span>
            Magazyn lokalny: <strong>{shortageCount}</strong> z {result.lines.length} składników ma niedobór dostępnego stanu dla serii {batchSize} szt.
          </span>
          <button type="button" onClick={() => selectNode('05.01')} className="win95-btn px-2 py-0.5 text-[10px]">
            Przejdź do Magazynu
          </button>
        </div>
      )}

      {tab === 'TABLE' && (
        <div className="flex-1 min-h-[220px] win95-sunken bg-white overflow-auto">
          <table className="erp-table w-full text-[11px]">
            <thead className="sticky top-0 z-10">
              <tr>
                <th className="text-left">SKU</th>
                <th className="text-left">Składnik</th>
                <th className="text-right">Na 1 rację</th>
                <th className="text-right">Wymagane</th>
                <th className="text-right">Dostępne (Mag.)</th>
                <th className="text-right">MOQ</th>
                <th className="text-right">Zakup (MOQ)</th>
                <th className="text-right">Nadwyżka</th>
                <th className="text-right">Cena jedn.</th>
                <th className="text-right">Koszt zużycia</th>
                <th className="text-right">Wydatek MOQ</th>
              </tr>
            </thead>
            <tbody>
              {result.lines.map((l) => {
                const inv = inventoryById.get(l.productId);
                const avail = inv ? Math.max(0, inv.onHandQty - inv.reservedQty) : 0;
                const missing = avail < l.requiredQty;
                return (
                  <tr key={l.productId} className={missing ? 'bg-[#FFF9E6]' : ''}>
                    <td className="font-mono font-bold">{l.sku}</td>
                    <td>{l.name}</td>
                    <td className="text-right font-mono">{l.qtyPerRation}</td>
                    <td className="text-right font-mono font-bold">{l.requiredQty}</td>
                    <td className={`text-right font-mono font-bold ${missing ? 'text-[#800000]' : 'text-[#006000]'}`}>
                      {avail} {missing ? `(-${l.requiredQty - avail})` : 'OK'}
                    </td>
                    <td className="text-right font-mono">{l.moq}</td>
                    <td className="text-right font-mono">{l.purchaseQty}</td>
                    <td className={`text-right font-mono ${l.surplusQty > 0 ? 'text-[#804000] font-bold' : 'text-[#808080]'}`}>
                      {l.surplusQty}
                    </td>
                    <td className="text-right font-mono">{formatMoneyTbd(l.unitCostPln)}</td>
                    <td className="text-right font-mono">{formatMoneyTbd(l.consumptionCostPln)}</td>
                    <td className="text-right font-mono font-bold">{formatMoneyTbd(l.purchaseCashOutflowPln)}</td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot className="bg-[#DFDFDF] font-bold border-t-2 border-[#808080]">
              <tr>
                <td colSpan={9} className="text-right pr-2 py-1.5">
                  Razem składniki (netto):
                </td>
                <td className="text-right font-mono">{result.totalConsumptionIngredientsPln.toFixed(2)} PLN</td>
                <td className="text-right font-mono">{result.totalPurchaseIngredientsPln.toFixed(2)} PLN</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}

      {tab === 'PARAMS' && (
        <div className="win95-raised p-4 space-y-4 text-[12px]">
          <div>
            <div className="font-bold text-[#000080] mb-2">Szybki wybór wielkości serii produkcyjnej</div>
            <div className="flex flex-wrap gap-1.5">
              {PRESET_QTYS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => setBatchSize(q)}
                  className={`px-3 py-1 text-[12px] font-mono ${
                    batchSize === q ? 'win95-btn-primary' : 'win95-btn'
                  }`}
                >
                  {q} szt.
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 border-t border-[#808080] pt-3">
            <label className="space-y-1">
              <span className="font-bold">Opakowanie / szt. (PLN netto)</span>
              <input type="number" step="0.1" value={packagingPerUnitPln} onChange={(e) => setPackagingPerUnitPln(Number(e.target.value) || 0)} className="win95-input w-full font-mono text-right" />
            </label>
            <label className="space-y-1">
              <span className="font-bold">Robocizna i konfekcja / szt. (PLN)</span>
              <input type="number" step="0.1" value={laborPerUnitPln} onChange={(e) => setLaborPerUnitPln(Number(e.target.value) || 0)} className="win95-input w-full font-mono text-right" />
            </label>
            <label className="space-y-1">
              <span className="font-bold">Transport całej serii (PLN netto)</span>
              <input type="number" step="10" value={transportTotalPln} onChange={(e) => setTransportTotalPln(Number(e.target.value) || 0)} className="win95-input w-full font-mono text-right" />
            </label>
            <label className="space-y-1">
              <span className="font-bold">Straty / zapas produkcyjny (%)</span>
              <input type="number" step="0.5" value={wastePercent} onChange={(e) => setWastePercent(Number(e.target.value) || 0)} className="win95-input w-full font-mono text-right" />
            </label>
            <label className="space-y-1">
              <span className="font-bold">Cena sprzedaży netto (PLN / szt.)</span>
              <input type="number" step="0.5" value={salePriceNetPln} onChange={(e) => setSalePriceNetPln(Number(e.target.value) || 0)} className="win95-input w-full font-mono text-right" />
            </label>
            <label className="space-y-1">
              <span className="font-bold">Stawka VAT (%)</span>
              <input type="number" step="1" value={vatPercent} onChange={(e) => setVatPercent(Number(e.target.value) || 0)} className="win95-input w-full font-mono text-right" />
            </label>
          </div>

          <div className="win95-sunken bg-white p-3 grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
            <div>Składniki (zużycie): <strong className="font-mono">{result.totalConsumptionIngredientsPln.toFixed(2)} PLN</strong></div>
            <div>Opakowania razem: <strong className="font-mono">{result.packagingTotalPln.toFixed(2)} PLN</strong></div>
            <div>Robocizna razem: <strong className="font-mono">{result.laborTotalPln.toFixed(2)} PLN</strong></div>
            <div>Transport serii: <strong className="font-mono">{result.transportTotalPln.toFixed(2)} PLN</strong></div>
            <div>Rezerwa strat ({wastePercent}%): <strong className="font-mono">{result.wasteCostPln.toFixed(2)} PLN</strong></div>
            <div>Próg sprzedaży netto: <strong className="font-mono">{result.unitCostNetPln.toFixed(2)} PLN / szt.</strong></div>
          </div>
        </div>
      )}

      {orderModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-2">
          <form onSubmit={handleCreateOrder} className="win95-raised w-full max-w-md bg-[#C0C0C0] p-1">
            <div className="bg-[#000080] text-white px-2 py-1 text-[11px] font-bold flex items-center justify-between">
              <span>Nowe zlecenie produkcyjne (localStorage)</span>
              <button type="button" onClick={() => setOrderModalOpen(false)} className="win95-btn text-black px-1.5 py-0 text-[10px]">
                X
              </button>
            </div>
            <div className="p-3 space-y-2 text-[11px]">
              <div className="bg-[#EFEFEF] border border-[#808080] p-2 font-mono text-[10px]">
                Racja: <strong>{activeRation.code}</strong> · Seria: <strong>{batchSize} szt.</strong> · Koszt prod.: <strong>{result.totalProductionCostNetPln.toFixed(2)} PLN</strong>
              </div>
              <label className="block space-y-0.5">
                <span className="font-bold">Numer partii (Batch Code)</span>
                <input
                  type="text"
                  required
                  value={orderBatchCode}
                  onChange={(e) => setOrderBatchCode(e.target.value)}
                  className="win95-input w-full font-mono"
                />
              </label>
              <label className="block space-y-0.5">
                <span className="font-bold">Planowana data realizacji</span>
                <input
                  type="date"
                  required
                  value={orderPlannedDate}
                  onChange={(e) => setOrderPlannedDate(e.target.value)}
                  className="win95-input w-full font-mono"
                />
              </label>
              <label className="block space-y-0.5">
                <span className="font-bold">Uwagi</span>
                <textarea
                  rows={2}
                  value={orderNotes}
                  onChange={(e) => setOrderNotes(e.target.value)}
                  placeholder="Np. seria testowa, priorytet wysyłki..."
                  className="win95-input w-full"
                />
              </label>
              <div className="flex justify-end gap-1.5 pt-1">
                <button type="button" onClick={() => setOrderModalOpen(false)} className="win95-btn px-3 py-1">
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

