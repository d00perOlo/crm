import React, { useEffect, useMemo, useState } from 'react';
import { ArrowDownToLine, ArrowUpFromLine, Download, RefreshCw } from 'lucide-react';
import { useErp } from '../../context/ErpContext';
import type { InventoryEntry, InventoryMovementType, SkuProduct } from '../../types/erp';

type WarehouseTab = 'STOCK' | 'MOVEMENT_FORM' | 'BATCHES' | 'RESERVATIONS' | 'STOCKTAKE' | 'ALERTS' | 'HISTORY';

const MOVE_TYPE_LABELS: Record<InventoryMovementType, string> = {
  RECEIPT: 'PZ — Przyjęcie',
  ISSUE: 'WZ — Wydanie',
  RESERVE: 'Rezerwacja',
  RELEASE: 'Zwolnienie rezerwacji',
  ADJUST: 'Korekta inwentaryzacyjna',
  PRODUCTION_CONSUME: 'Zużycie produkcyjne',
  PRODUCTION_OUTPUT: 'Przyjęcie z produkcji',
};

export const WarehouseView: React.FC = () => {
  const {
    products,
    inventory,
    inventoryMovements,
    activeFilterPreset,
    recordInventoryMovement,
    updateInventoryMeta,
    registerToolbar,
    setStatusMetrics,
  } = useErp();

  const [tab, setTab] = useState<WarehouseTab>('STOCK');
  const [search, setSearch] = useState('');
  const [onlyAlerts, setOnlyAlerts] = useState(false);

  // Movement form state
  const [moveType, setMoveType] = useState<InventoryMovementType>('RECEIPT');
  const [moveProductId, setMoveProductId] = useState<string>('');
  const [moveQty, setMoveQty] = useState<number>(10);
  const [moveBatch, setMoveBatch] = useState('');
  const [moveLocation, setMoveLocation] = useState('');
  const [moveExpiry, setMoveExpiry] = useState('');
  const [moveRef, setMoveRef] = useState('');
  const [moveNote, setMoveNote] = useState('');
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  // Inline stocktake draft map
  const [stocktakeDraft, setStocktakeDraft] = useState<Record<string, string>>({});

  useEffect(() => {
    if (activeFilterPreset === 'RECEIPT') {
      setTab('MOVEMENT_FORM');
      setMoveType('RECEIPT');
    } else if (activeFilterPreset === 'ISSUE') {
      setTab('MOVEMENT_FORM');
      setMoveType('ISSUE');
    } else if (activeFilterPreset === 'BATCHES') {
      setTab('BATCHES');
    } else if (activeFilterPreset === 'RESERVATIONS') {
      setTab('RESERVATIONS');
    } else if (activeFilterPreset === 'STOCKTAKE') {
      setTab('STOCKTAKE');
    } else if (activeFilterPreset === 'ALERTS') {
      setTab('ALERTS');
      setOnlyAlerts(true);
    } else {
      setTab('STOCK');
      setOnlyAlerts(false);
    }
  }, [activeFilterPreset]);

  const activeProducts = useMemo(
    () => products.filter((p) => !p.isArchived && p.kind !== 'RATION'),
    [products]
  );

  useEffect(() => {
    if (!moveProductId && activeProducts[0]) {
      setMoveProductId(activeProducts[0].id);
    }
  }, [moveProductId, activeProducts]);

  const inventoryById = useMemo(() => {
    const m = new Map<string, InventoryEntry>();
    inventory.forEach((e) => m.set(e.productId, e));
    return m;
  }, [inventory]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activeProducts
      .map((p: SkuProduct) => {
        const entry = inventoryById.get(p.id);
        const onHand = entry?.onHandQty ?? 0;
        const reserved = entry?.reservedQty ?? 0;
        const available = Math.max(0, onHand - reserved);
        const minAlert = entry?.minAlertQty ?? 10;
        const isLow = onHand < minAlert;
        const expiry = entry?.expiryDate ?? null;
        const daysToExpiry = expiry
          ? Math.ceil((new Date(expiry).getTime() - Date.now()) / (1000 * 60 * 60 * 24))
          : null;
        const expiringSoon = daysToExpiry !== null && daysToExpiry <= 90;
        return {
          product: p,
          entry,
          onHand,
          reserved,
          available,
          minAlert,
          isLow,
          location: entry?.location ?? '—',
          batchCode: entry?.batchCode ?? '—',
          expiry,
          daysToExpiry,
          expiringSoon,
        };
      })
      .filter((r) => {
        if ((tab === 'ALERTS' || onlyAlerts) && !r.isLow && !r.expiringSoon) return false;
        if (tab === 'RESERVATIONS' && r.reserved <= 0) return false;
        if (!q) return true;
        return (
          r.product.sku.toLowerCase().includes(q) ||
          r.product.name.toLowerCase().includes(q) ||
          r.batchCode.toLowerCase().includes(q) ||
          r.location.toLowerCase().includes(q)
        );
      });
  }, [activeProducts, inventoryById, search, tab, onlyAlerts]);

  const totalAlerts = useMemo(
    () =>
      activeProducts.filter((p) => {
        const e = inventoryById.get(p.id);
        const onHand = e?.onHandQty ?? 0;
        const minAlert = e?.minAlertQty ?? 10;
        const expDays = e?.expiryDate
          ? Math.ceil((new Date(e.expiryDate).getTime() - Date.now()) / (1000 * 60 * 60 * 24))
          : null;
        return onHand < minAlert || (expDays !== null && expDays <= 90);
      }).length,
    [activeProducts, inventoryById]
  );

  const totalReservedItems = useMemo(
    () => inventory.filter((e) => e.reservedQty > 0).length,
    [inventory]
  );

  const totalUnitsOnHand = useMemo(
    () => inventory.reduce((s, e) => s + e.onHandQty, 0),
    [inventory]
  );

  const exportCsv = () => {
    const header = ['SKU', 'Nazwa', 'Na_stanie', 'Zarezerwowane', 'Dostepne', 'Min_alert', 'Lokalizacja', 'Partia', 'Waznosc'].join(';');
    const body = rows
      .map((r) =>
        [
          r.product.sku,
          `"${r.product.name.replace(/"/g, '""')}"`,
          r.onHand,
          r.reserved,
          r.available,
          r.minAlert,
          `"${r.location}"`,
          `"${r.batchCode}"`,
          r.expiry ?? '',
        ].join(';')
      )
      .join('\r\n');
    const blob = new Blob([`\uFEFF${header}\r\n${body}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `stany_magazynowe_milvita_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    setNotice({ ok: true, text: 'Wyeksportowano stany magazynowe do CSV.' });
  };

  useEffect(() => {
    setStatusMetrics({
      totalRecords: activeProducts.length,
      visibleRecords: rows.length,
      selectedRecords: 0,
      activeFilters: `Magazyn: ${tab}`,
      saveState: 'SAVED',
    });
    return registerToolbar({
      export: exportCsv,
      print: () => window.print(),
    });
  }, [activeProducts.length, rows.length, tab, setStatusMetrics, registerToolbar]);

  const handleMovementSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = recordInventoryMovement({
      productId: moveProductId,
      type: moveType,
      qty: moveQty,
      batchCode: moveBatch || undefined,
      location: moveLocation || undefined,
      expiryDate: moveExpiry || undefined,
      reference: moveRef || undefined,
      note: moveNote || undefined,
    });
    setNotice({ ok: res.ok, text: res.message });
    if (res.ok) {
      setMoveNote('');
      setMoveRef('');
    }
  };

  const applyStocktakeRow = (productId: string) => {
    const raw = stocktakeDraft[productId];
    if (raw === undefined || raw.trim() === '') return;
    const target = Math.max(0, Math.round(Number(raw)));
    if (!Number.isFinite(target)) return;
    const res = recordInventoryMovement({
      productId,
      type: 'ADJUST',
      qty: target,
      reference: 'INWENTARYZACJA',
      note: `Korekta stanu podczas spisu lokalnego -> ${target} szt.`,
    });
    setNotice({ ok: res.ok, text: res.message });
    setStocktakeDraft((prev) => {
      const copy = { ...prev };
      delete copy[productId];
      return copy;
    });
  };

  return (
    <div className="h-full flex flex-col min-h-0 gap-1.5 p-2 bg-[#C0C0C0] text-[11px]">
      {/* Header */}
      <div className="win95-raised px-2.5 py-1.5 space-y-1.5 shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-[13px] font-bold text-[#000080]">05. MAGAZYN (prototyp lokalny)</h2>
            <span className="px-1.5 py-0.5 border border-[#B8860B] bg-[#FCF8E3] text-[#7A5900] text-[10px] font-bold">
              localStorage / DEMO
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1">
            <button
              type="button"
              onClick={() => {
                setMoveType('RECEIPT');
                setTab('MOVEMENT_FORM');
              }}
              className="win95-btn-primary px-2 py-0.5 text-[11px]"
            >
              <ArrowDownToLine className="w-3 h-3" />
              <span>Przyjęcie PZ</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMoveType('ISSUE');
                setTab('MOVEMENT_FORM');
              }}
              className="win95-btn px-2 py-0.5 text-[11px]"
            >
              <ArrowUpFromLine className="w-3 h-3" />
              <span>Wydanie WZ</span>
            </button>
            <button type="button" onClick={exportCsv} className="win95-btn px-2 py-0.5 text-[11px]">
              <Download className="w-3 h-3" />
              <span>CSV</span>
            </button>
          </div>
        </div>

        {/* Summary KPI strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 font-mono text-[10px]">
          <div className="win95-sunken bg-white px-2 py-1">
            <div className="text-[#505050]">SKU na stanie</div>
            <div className="text-[13px] font-bold text-[#000080]">{inventory.filter((e) => e.onHandQty > 0).length} / {activeProducts.length}</div>
          </div>
          <div className="win95-sunken bg-white px-2 py-1">
            <div className="text-[#505050]">Łącznie jednostek</div>
            <div className="text-[13px] font-bold text-[#000080]">{totalUnitsOnHand} szt.</div>
          </div>
          <div className="win95-sunken bg-white px-2 py-1">
            <div className="text-[#505050]">Rezerwacje (SKU)</div>
            <div className="text-[13px] font-bold text-[#804000]">{totalReservedItems}</div>
          </div>
          <div className="win95-sunken bg-white px-2 py-1">
            <div className="text-[#505050]">Alerty (niski stan / termin)</div>
            <div className={`text-[13px] font-bold ${totalAlerts > 0 ? 'text-[#800000]' : 'text-[#006000]'}`}>
              {totalAlerts}
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex flex-wrap gap-0.5 pt-0.5">
          {[
            { id: 'STOCK', label: 'Stany magazynowe' },
            { id: 'MOVEMENT_FORM', label: 'Operacja PZ / WZ / Rezerwacja' },
            { id: 'BATCHES', label: 'Partie i ważność' },
            { id: 'RESERVATIONS', label: `Rezerwacje (${totalReservedItems})` },
            { id: 'STOCKTAKE', label: 'Inwentaryzacja' },
            { id: 'ALERTS', label: `Alerty (${totalAlerts})` },
            { id: 'HISTORY', label: `Ruchy (${inventoryMovements.length})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setTab(t.id as WarehouseTab);
                setOnlyAlerts(t.id === 'ALERTS');
              }}
              className={tab === t.id ? 'win95-tab-active' : 'win95-tab'}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {notice && (
        <div
          className={`px-2.5 py-1 border flex items-center justify-between gap-2 shrink-0 ${
            notice.ok
              ? 'bg-[#DFF0D8] border-[#008000] text-[#005000]'
              : 'bg-[#F2DEDE] border-[#800000] text-[#800000]'
          }`}
        >
          <span>{notice.text}</span>
          <button type="button" onClick={() => setNotice(null)} className="win95-btn px-2 py-0 text-[10px]">
            OK
          </button>
        </div>
      )}

      {/* Search bar for table tabs */}
      {tab !== 'MOVEMENT_FORM' && tab !== 'HISTORY' && (
        <div className="win95-raised px-2 py-1 flex flex-wrap items-center gap-2 shrink-0">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Szukaj po SKU, nazwie, partii lub lokalizacji..."
            className="win95-input flex-1 min-w-[180px]"
          />
          <span className="font-mono text-[10px] text-[#404040]">
            Widoczne: <strong>{rows.length}</strong> poz.
          </span>
        </div>
      )}

      {/* Movement Form Tab */}
      {tab === 'MOVEMENT_FORM' && (
        <div className="flex-1 min-h-0 overflow-auto">
          <form onSubmit={handleMovementSubmit} className="win95-raised p-3 max-w-2xl space-y-2.5">
            <div className="font-bold text-[#000080] border-b border-[#808080] pb-1">
              Rejestracja ruchu magazynowego (PZ / WZ / Rezerwacja / Korekta)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <label className="space-y-0.5">
                <span className="font-bold">Typ operacji</span>
                <select
                  className="win95-input w-full"
                  value={moveType}
                  onChange={(e) => setMoveType(e.target.value as InventoryMovementType)}
                >
                  <option value="RECEIPT">PZ — Przyjęcie towaru</option>
                  <option value="ISSUE">WZ — Wydanie z magazynu</option>
                  <option value="RESERVE">Rezerwacja pod produkcję</option>
                  <option value="RELEASE">Zwolnienie rezerwacji</option>
                  <option value="ADJUST">Korekta stanu (ustaw dokładną ilość)</option>
                </select>
              </label>
              <label className="space-y-0.5">
                <span className="font-bold">Ilość (szt.)</span>
                <input
                  type="number"
                  min={moveType === 'ADJUST' ? 0 : 1}
                  required
                  value={moveQty}
                  onChange={(e) => setMoveQty(Number(e.target.value))}
                  className="win95-input w-full font-mono text-right"
                />
              </label>
              <label className="space-y-0.5 sm:col-span-2">
                <span className="font-bold">Produkt SKU</span>
                <select
                  className="win95-input w-full"
                  value={moveProductId}
                  onChange={(e) => setMoveProductId(e.target.value)}
                >
                  {activeProducts.map((p) => {
                    const st = inventoryById.get(p.id);
                    return (
                      <option key={p.id} value={p.id}>
                        {p.sku} — {p.name} (stan: {st?.onHandQty ?? 0} szt.)
                      </option>
                    );
                  })}
                </select>
              </label>
              <label className="space-y-0.5">
                <span className="font-bold">Partia (Batch)</span>
                <input
                  type="text"
                  value={moveBatch}
                  onChange={(e) => setMoveBatch(e.target.value)}
                  placeholder="Np. LOT-2601-A"
                  className="win95-input w-full font-mono"
                />
              </label>
              <label className="space-y-0.5">
                <span className="font-bold">Lokalizacja magazynowa</span>
                <input
                  type="text"
                  value={moveLocation}
                  onChange={(e) => setMoveLocation(e.target.value)}
                  placeholder="Np. REG-A02-01"
                  className="win95-input w-full font-mono"
                />
              </label>
              <label className="space-y-0.5">
                <span className="font-bold">Data ważności (opcjonalnie)</span>
                <input
                  type="date"
                  value={moveExpiry}
                  onChange={(e) => setMoveExpiry(e.target.value)}
                  className="win95-input w-full font-mono"
                />
              </label>
              <label className="space-y-0.5">
                <span className="font-bold">Dokument / referencja</span>
                <input
                  type="text"
                  value={moveRef}
                  onChange={(e) => setMoveRef(e.target.value)}
                  placeholder="Np. PZ/2026/04 lub FV..."
                  className="win95-input w-full font-mono"
                />
              </label>
              <label className="space-y-0.5 sm:col-span-2">
                <span className="font-bold">Uwagi</span>
                <input
                  type="text"
                  value={moveNote}
                  onChange={(e) => setMoveNote(e.target.value)}
                  className="win95-input w-full"
                />
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button type="submit" className="win95-btn-primary px-3 py-1">
                Zapisz ruch magazynowy
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Stock / Batches / Reservations / Stocktake / Alerts table */}
      {(tab === 'STOCK' || tab === 'BATCHES' || tab === 'RESERVATIONS' || tab === 'STOCKTAKE' || tab === 'ALERTS') && (
        <div className="flex-1 min-h-0 win95-sunken bg-white overflow-auto">
          <table className="erp-table w-full text-[11px]">
            <thead className="sticky top-0 z-10">
              <tr>
                <th className="text-left">SKU</th>
                <th className="text-left">Produkt</th>
                <th className="text-right">Na stanie</th>
                <th className="text-right">Rezerw.</th>
                <th className="text-right">Dostępne</th>
                <th className="text-right">Min. alert</th>
                <th className="text-left">Lokalizacja</th>
                <th className="text-left">Partia</th>
                <th className="text-left">Ważność</th>
                <th className="text-left">Status / Akcja</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={10} className="text-center py-6 text-[#606060]">
                    Brak pozycji spełniających kryteria filtra.
                  </td>
                </tr>
              ) : (
                rows.map((r) => (
                  <tr key={r.product.id} className={r.isLow ? 'bg-[#FBEAEA]' : r.expiringSoon ? 'bg-[#FCF8E3]' : ''}>
                    <td className="font-mono font-bold whitespace-nowrap">{r.product.sku}</td>
                    <td className="max-w-[260px] truncate">{r.product.name}</td>
                    <td className="text-right font-mono font-bold">{r.onHand}</td>
                    <td className="text-right font-mono text-[#804000]">{r.reserved}</td>
                    <td className="text-right font-mono font-bold text-[#006000]">{r.available}</td>
                    <td className="text-right font-mono">
                      <input
                        type="number"
                        min={0}
                        value={r.minAlert}
                        onChange={(e) => updateInventoryMeta(r.product.id, { minAlertQty: Math.max(0, Number(e.target.value) || 0) })}
                        className="w-12 px-1 py-0 text-right border border-[#808080] bg-white font-mono text-[10px]"
                      />
                    </td>
                    <td className="font-mono text-[10px] whitespace-nowrap">{r.location}</td>
                    <td className="font-mono text-[10px] whitespace-nowrap">{r.batchCode}</td>
                    <td className="font-mono text-[10px] whitespace-nowrap">
                      {r.expiry ? (
                        <span className={r.expiringSoon ? 'text-[#800000] font-bold' : ''}>
                          {r.expiry} {r.daysToExpiry !== null && r.daysToExpiry <= 90 ? `(${r.daysToExpiry}d)` : ''}
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="whitespace-nowrap">
                      {tab === 'STOCKTAKE' ? (
                        <div className="flex items-center gap-1">
                          <input
                            type="number"
                            min={0}
                            placeholder={String(r.onHand)}
                            value={stocktakeDraft[r.product.id] ?? ''}
                            onChange={(e) =>
                              setStocktakeDraft((prev) => ({ ...prev, [r.product.id]: e.target.value }))
                            }
                            className="w-14 px-1 py-0 border border-[#808080] bg-white font-mono text-[10px] text-right"
                          />
                          <button
                            type="button"
                            onClick={() => applyStocktakeRow(r.product.id)}
                            className="win95-btn px-1.5 py-0 text-[10px]"
                          >
                            <RefreshCw className="w-2.5 h-2.5" />
                            <span>Ustaw</span>
                          </button>
                        </div>
                      ) : r.isLow ? (
                        <span className="px-1.5 py-0.5 border border-[#800000] bg-[#F2DEDE] text-[#800000] font-mono text-[9px] font-bold">
                          NISKI STAN
                        </span>
                      ) : r.expiringSoon ? (
                        <span className="px-1.5 py-0.5 border border-[#B8860B] bg-[#FCF8E3] text-[#7A5900] font-mono text-[9px] font-bold">
                          KRÓTKI TERMIN
                        </span>
                      ) : (
                        <span className="px-1.5 py-0.5 border border-[#008000] bg-[#DFF0D8] text-[#005000] font-mono text-[9px] font-bold">
                          OK
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* History Tab */}
      {tab === 'HISTORY' && (
        <div className="flex-1 min-h-0 win95-sunken bg-white overflow-auto">
          <table className="erp-table w-full text-[11px]">
            <thead className="sticky top-0 z-10">
              <tr>
                <th className="text-left">Czas</th>
                <th className="text-left">Typ ruchu</th>
                <th className="text-left">SKU</th>
                <th className="text-left">Produkt</th>
                <th className="text-right">Delta</th>
                <th className="text-left">Partia</th>
                <th className="text-left">Referencja</th>
                <th className="text-left">Uwagi</th>
              </tr>
            </thead>
            <tbody>
              {inventoryMovements.length === 0 ? (
                <tr>
                  <td colSpan={8} className="text-center py-6 text-[#606060]">
                    Brak zarejestrowanych ruchów magazynowych w tej sesji.
                  </td>
                </tr>
              ) : (
                inventoryMovements.map((m) => (
                  <tr key={m.id}>
                    <td className="font-mono text-[10px] whitespace-nowrap">{m.timestamp}</td>
                    <td className="font-semibold whitespace-nowrap">{MOVE_TYPE_LABELS[m.type]}</td>
                    <td className="font-mono">{m.sku}</td>
                    <td className="max-w-[200px] truncate">{m.productName}</td>
                    <td className={`text-right font-mono font-bold ${m.qtyDelta >= 0 ? 'text-[#006000]' : 'text-[#800000]'}`}>
                      {m.qtyDelta >= 0 ? `+${m.qtyDelta}` : m.qtyDelta}
                    </td>
                    <td className="font-mono text-[10px]">{m.batchCode}</td>
                    <td className="font-mono text-[10px]">{m.reference}</td>
                    <td className="text-[10px] text-[#404040]">{m.note}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
