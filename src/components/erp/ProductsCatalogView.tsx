import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useErp } from '../../context/ErpContext';
import { RATION_CATEGORY_LABELS, type ProductKind, type SkuProduct } from '../../types/erp';
import {
  detectDuplicateGroups,
  evaluateProductQuality,
  formatComponentPriceTbd,
  formatTbd,
} from '../../utils/erpCalculations';
import { ErpDataGrid, type ErpColumnDef, type ErpGridContextAction } from './ErpDataGrid';

const STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  GREEN: { label: 'OK', cls: 'bg-[#DFF0D8] text-[#005000] border-[#008000]' },
  YELLOW: { label: 'UWAGA', cls: 'bg-[#FCF8E3] text-[#7A5900] border-[#B8860B]' },
  RED: { label: 'BŁĄD', cls: 'bg-[#F2DEDE] text-[#800000] border-[#800000]' },
  GRAY: { label: 'BRAKI', cls: 'bg-[#EFEFEF] text-[#404040] border-[#808080]' },
};

const KIND_LABELS: Record<ProductKind, string> = {
  FOOD: 'Spożywczy',
  NON_FOOD: 'Niespożywczy',
  PACKAGING: 'Opakowanie',
  RATION: 'Racja',
};

const VERIF_LABELS: Record<SkuProduct['verificationStatus'], string> = {
  VERIFIED: 'Zweryfikowany',
  NEEDS_REVIEW: 'Do sprawdzenia',
  INCOMPLETE: 'Niepełny',
  REJECTED: 'Odrzucony',
};

const PRESET_LABELS: Record<string, string> = {
  ALL: 'Wszystkie aktywne SKU',
  FOOD: 'Produkty spożywcze',
  NON_FOOD: 'Produkty niespożywcze',
  MAIN_DISHES: 'Dania główne',
  ACCESSORIES: 'Akcesoria i dodatki',
  PACKAGING: 'Opakowania',
  TECH_CARDS: 'Karty technologiczne',
  NEEDS_REVIEW: 'Do weryfikacji',
  DUPLICATES: 'Wykryte duplikaty',
  ARCHIVE: 'Archiwum SKU',
  MISSING_PRICE: 'Brakująca cena',
  MISSING_WEIGHT: 'Brakująca gramatura',
  MISSING_KCAL: 'Brakujące kcal',
  MISSING_SHELF_LIFE: 'Brakujący termin przydatności',
  SAMPLES: 'Próbki zakupione',
};

export const ProductsCatalogView: React.FC = () => {
  const {
    products,
    activeFilterPreset,
    setActiveFilterPreset,
    createProduct,
    updateProduct,
    duplicateProduct,
    archiveProducts,
    bulkUpdateVerification,
    importProducts,
    reloadAirtableDataset,
    setEditingProductId,
    registerToolbar,
    setStatusMetrics,
    setInspectorRecord,
    addRationItem,
    activeRationId,
    selectNode,
  } = useErp();

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [activeRowId, setActiveRowId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [showFilters, setShowFilters] = useState(true);
  const [showColFilters, setShowColFilters] = useState(false);
  const [supplierFilter, setSupplierFilter] = useState('ALL');
  const [visibleCount, setVisibleCount] = useState(0);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const dupMap = useMemo(() => detectDuplicateGroups(products), [products]);

  const qaMap = useMemo(() => {
    const m = new Map<string, ReturnType<typeof evaluateProductQuality>>();
    products.forEach((p) => m.set(p.id, evaluateProductQuality(p, dupMap)));
    return m;
  }, [products, dupMap]);

  const suppliers = useMemo(() => {
    const set = new Set<string>();
    products.forEach((p) => {
      if (p.supplier) set.add(p.supplier);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pl'));
  }, [products]);

  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      if (supplierFilter !== 'ALL' && p.supplier !== supplierFilter) return false;
      if (activeFilterPreset === 'ARCHIVE') return p.isArchived;
      if (p.isArchived) return false;

      switch (activeFilterPreset) {
        case 'FOOD':
          return p.kind === 'FOOD';
        case 'NON_FOOD':
          return p.kind === 'NON_FOOD';
        case 'MAIN_DISHES':
          return p.rationCategory === '01_DANIA_GLOWNE';
        case 'ACCESSORIES':
          return p.rationCategory === '07_AKCESORIA' || p.rationCategory === '08_PODGRZEWACZE' || p.rationCategory === '10_DODATKI_GADZETY';
        case 'PACKAGING':
          return p.kind === 'PACKAGING' || p.rationCategory === '09_OPAKOWANIA';
        case 'TECH_CARDS':
          return Boolean(p.ingredients || p.documentation || p.allergens);
        case 'NEEDS_REVIEW':
          return p.verificationStatus !== 'VERIFIED' || qaMap.get(p.id)?.status !== 'GREEN';
        case 'DUPLICATES':
          return dupMap.has(p.id);
        case 'MISSING_PRICE':
          return p.rationComponentPricePln === null && p.unitPricePln === null;
        case 'MISSING_WEIGHT':
          return p.packWeightG === null;
        case 'MISSING_KCAL':
          return p.kind === 'FOOD' && p.kcalPerPortion === null && p.kcalPer100g === null;
        case 'MISSING_SHELF_LIFE':
          return p.kind === 'FOOD' && p.shelfLifeMonths === null;
        case 'SAMPLES':
          return p.isSamplePurchased;
        case 'ALL':
        default:
          return true;
      }
    });
  }, [products, activeFilterPreset, supplierFilter, dupMap, qaMap]);

  // Update status bar metrics
  useEffect(() => {
    const activeFilterDesc = [
      activeFilterPreset !== 'ALL' ? PRESET_LABELS[activeFilterPreset] ?? activeFilterPreset : '',
      supplierFilter !== 'ALL' ? `Dostawca: ${supplierFilter}` : '',
      searchQuery ? `Szukaj: "${searchQuery}"` : '',
    ]
      .filter(Boolean)
      .join(' · ');
    setStatusMetrics({
      totalRecords: products.length,
      visibleRecords: visibleCount,
      selectedRecords: selectedIds.length,
      activeFilters: activeFilterDesc || 'Brak',
      saveState: 'SAVED',
    });
  }, [products.length, visibleCount, selectedIds.length, activeFilterPreset, supplierFilter, searchQuery, setStatusMetrics]);

  // Sync inspector panel with active row
  useEffect(() => {
    const p = products.find((x) => x.id === activeRowId);
    if (!p) {
      setInspectorRecord(null);
      return;
    }
    const q = qaMap.get(p.id);
    setInspectorRecord({
      kind: 'PRODUCT',
      id: p.sku,
      title: p.name,
      subtitle: `${KIND_LABELS[p.kind]} · ${RATION_CATEGORY_LABELS[p.rationCategory]}`,
      status: `${STATUS_BADGE[q?.status ?? 'GRAY'].label} (${q?.completenessPercent ?? 0}%)`,
      fields: [
        { label: 'Dostawca / Producent', value: p.supplier ?? p.manufacturer ?? '[TBD]' },
        { label: 'Kod pozycji racji', value: formatTbd(p.rationLineCode) },
        { label: 'Gramatura / porcja', value: p.packWeightG !== null ? `${p.packWeightG} g` : formatTbd(p.portionLabel) },
        { label: 'Kalorie / porcję', value: p.kind === 'FOOD' ? formatTbd(p.kcalPerPortion, ' kcal') : 'N/D' },
        { label: 'Cena w racji', value: formatComponentPriceTbd(p) },
        { label: 'MOQ', value: formatTbd(p.moq, ' szt.') },
        { label: 'Trwałość', value: p.kind === 'FOOD' ? formatTbd(p.shelfLifeMonths, ' mies.') : 'N/D' },
        { label: 'Kod EAN', value: formatTbd(p.ean) },
        { label: 'Źródło danych', value: formatTbd(p.dataSource) },
        { label: 'Status weryfikacji', value: VERIF_LABELS[p.verificationStatus] },
      ],
      actionLabel: 'Otwórz kartę produktu (10 zakładek)',
      onAction: () => setEditingProductId(p.id),
    });
  }, [activeRowId, products, qaMap, setInspectorRecord, setEditingProductId]);

  const handleNew = useCallback(() => {
    const created = createProduct({
      kind: activeFilterPreset === 'NON_FOOD' ? 'NON_FOOD' : activeFilterPreset === 'PACKAGING' ? 'PACKAGING' : 'FOOD',
      isSamplePurchased: activeFilterPreset === 'SAMPLES',
    });
    setActiveRowId(created.id);
    setEditingProductId(created.id);
  }, [createProduct, activeFilterPreset, setEditingProductId]);

  const handleOpenActive = useCallback(() => {
    const id = activeRowId ?? selectedIds[0];
    if (id) setEditingProductId(id);
  }, [activeRowId, selectedIds, setEditingProductId]);

  const handleDuplicate = useCallback(() => {
    const id = activeRowId ?? selectedIds[0];
    if (!id) return;
    const copy = duplicateProduct(id);
    if (copy) setActiveRowId(copy.id);
  }, [activeRowId, selectedIds, duplicateProduct]);

  const handleArchive = useCallback(() => {
    const ids = selectedIds.length > 0 ? selectedIds : activeRowId ? [activeRowId] : [];
    if (ids.length === 0) return;
    const unarchive = activeFilterPreset === 'ARCHIVE';
    archiveProducts(ids, !unarchive);
    setSelectedIds([]);
  }, [selectedIds, activeRowId, activeFilterPreset, archiveProducts]);

  // Register contextual ERP toolbar actions
  useEffect(() => {
    return registerToolbar({
      new: handleNew,
      open: activeRowId || selectedIds.length > 0 ? handleOpenActive : undefined,
      edit: activeRowId || selectedIds.length > 0 ? handleOpenActive : undefined,
      duplicate: activeRowId || selectedIds.length > 0 ? handleDuplicate : undefined,
      delete: activeRowId || selectedIds.length > 0 ? handleArchive : undefined,
      refresh: () => setSearchQuery((q) => q),
      search: () => searchInputRef.current?.focus(),
      filter: () => {
        setShowFilters((v) => !v);
        setShowColFilters((v) => !v);
      },
    });
  }, [registerToolbar, handleNew, handleOpenActive, handleDuplicate, handleArchive, activeRowId, selectedIds.length]);

  const columns = useMemo<ErpColumnDef<SkuProduct>[]>(
    () => [
      {
        key: 'sku',
        label: 'SKU',
        width: 115,
        frozenDefault: true,
        editable: true,
        accessor: (r) => r.sku,
        render: (r) => <span className="font-mono font-bold">{r.sku}</span>,
      },
      {
        key: 'rationLineCode',
        label: 'Kod racji',
        width: 112,
        defaultHidden: true,
        accessor: (r) => r.rationLineCode ?? '',
        render: (r) =>
          r.rationLineCode ? (
            <span className="font-mono text-[10px] text-[#000080]">{r.rationLineCode}</span>
          ) : (
            <span className="text-[#808080]">—</span>
          ),
      },
      {
        key: 'name',
        label: 'Nazwa produktu',
        width: 240,
        frozenDefault: true,
        editable: true,
        accessor: (r) => r.name,
      },
      {
        key: 'qaStatus',
        label: 'QA',
        width: 82,
        align: 'center',
        accessor: (r) => qaMap.get(r.id)?.status ?? 'GRAY',
        render: (r) => {
          const q = qaMap.get(r.id);
          const meta = STATUS_BADGE[q?.status ?? 'GRAY'];
          return (
            <span className={`inline-block px-1 py-0 border text-[10px] font-bold ${meta.cls}`}>
              {meta.label} {q?.completenessPercent ?? 0}%
            </span>
          );
        },
      },
      {
        key: 'kind',
        label: 'Rodzaj',
        width: 96,
        accessor: (r) => KIND_LABELS[r.kind],
      },
      {
        key: 'rationCategory',
        label: 'Kategoria racji',
        width: 145,
        defaultHidden: true,
        accessor: (r) => RATION_CATEGORY_LABELS[r.rationCategory],
      },
      {
        key: 'supplier',
        label: 'Dostawca',
        width: 145,
        editable: true,
        accessor: (r) => r.supplier,
      },
      {
        key: 'packWeightG',
        label: 'Gramatura (g)',
        width: 96,
        align: 'right',
        editable: true,
        editType: 'number',
        accessor: (r) => r.packWeightG,
        render: (r, v) =>
          v === null || v === undefined ? (
            r.portionLabel ? (
              <span className="text-[#404040]" title="Brak masy w gramach — wartość z eksportu Airtable">
                {r.portionLabel}
              </span>
            ) : (
              <span className="text-[#808080]">[TBD]</span>
            )
          ) : (
            `${v} g`
          ),
        summary: (rows) => `${Math.round(rows.reduce((s, r) => s + (r.packWeightG ?? 0), 0) * 10) / 10} g`,
      },
      {
        key: 'kcalPerPortion',
        label: 'kcal / por.',
        width: 86,
        align: 'right',
        editable: true,
        editType: 'number',
        accessor: (r) => r.kcalPerPortion,
        render: (r, v) =>
          r.kind !== 'FOOD' ? (
            <span className="text-[#808080]">N/D</span>
          ) : v === null || v === undefined ? (
            <span className="text-[#808080]">[TBD]</span>
          ) : (
            String(v)
          ),
      },
      {
        key: 'rationComponentPricePln',
        label: 'Cena w racji',
        width: 100,
        align: 'right',
        editable: true,
        editType: 'number',
        accessor: (r) => r.rationComponentPricePln ?? r.unitPricePln,
        render: (r, v) =>
          v === null || v === undefined ? (
            r.sourcePriceLabel ? (
              <span className="text-[#7A5900] font-bold" title="Waluta obca — nie przeliczono na PLN">
                {r.sourcePriceLabel}*
              </span>
            ) : (
              <span className="text-[#808080]">[TBD]</span>
            )
          ) : (
            `${Number(v).toFixed(2)} PLN`
          ),
        summary: (rows) => {
          const sum = rows.reduce((s, r) => s + (r.rationComponentPricePln ?? r.unitPricePln ?? 0), 0);
          const hasForeign = rows.some((r) => (r.rationComponentPricePln ?? r.unitPricePln) === null && Boolean(r.sourcePriceLabel));
          return `${sum.toFixed(2)} PLN${hasForeign ? ' (+ EUR)' : ''}`;
        },
      },
      {
        key: 'moq',
        label: 'MOQ',
        width: 72,
        align: 'right',
        editable: true,
        editType: 'number',
        defaultHidden: true,
        accessor: (r) => r.moq,
      },
      {
        key: 'shelfLifeMonths',
        label: 'Trwałość (m.)',
        width: 90,
        align: 'right',
        editable: true,
        editType: 'number',
        defaultHidden: true,
        accessor: (r) => r.shelfLifeMonths,
        render: (r, v) =>
          r.kind !== 'FOOD' ? (
            <span className="text-[#808080]">N/D</span>
          ) : v === null || v === undefined ? (
            <span className="text-[#808080]">[TBD]</span>
          ) : (
            `${v} m.`
          ),
      },
      {
        key: 'ean',
        label: 'EAN',
        width: 118,
        editable: true,
        defaultHidden: true,
        accessor: (r) => r.ean,
      },
      {
        key: 'verificationStatus',
        label: 'Weryfikacja',
        width: 110,
        accessor: (r) => VERIF_LABELS[r.verificationStatus],
      },
      {
        key: 'dup',
        label: 'Duplikat',
        width: 120,
        defaultHidden: true,
        accessor: (r) => dupMap.get(r.id)?.join(', ') ?? '',
        render: (r) => {
          const reasons = dupMap.get(r.id);
          return reasons ? (
            <span className="text-[#800000] font-bold">{reasons.join(', ')}</span>
          ) : (
            <span className="text-[#808080]">—</span>
          );
        },
      },
      {
        key: 'updatedAt',
        label: 'Aktualizacja',
        width: 125,
        defaultHidden: true,
        accessor: (r) => r.updatedAt,
      },
    ],
    [qaMap, dupMap]
  );

  const contextActions = useMemo<ErpGridContextAction<SkuProduct>[]>(
    () => [
      { label: 'Otwórz kartę produktu', onClick: (r) => setEditingProductId(r.id) },
      { label: 'Duplikuj SKU', onClick: (r) => duplicateProduct(r.id) },
      {
        label: 'Dodaj do aktywnej racji (Ration Lab)',
        onClick: (r) => {
          if (activeRationId) {
            addRationItem(activeRationId, r.id);
            selectNode('02.01');
          }
        },
      },
      {
        label: 'Oznacz jako Zweryfikowany',
        separatorBefore: true,
        onClick: (_r, ids) => bulkUpdateVerification(ids, 'VERIFIED'),
      },
      {
        label: activeFilterPreset === 'ARCHIVE' ? 'Przywróć z archiwum' : 'Archiwizuj zaznaczone',
        danger: activeFilterPreset !== 'ARCHIVE',
        onClick: (_r, ids) => archiveProducts(ids, activeFilterPreset !== 'ARCHIVE'),
      },
    ],
    [setEditingProductId, duplicateProduct, activeRationId, addRationItem, selectNode, bulkUpdateVerification, archiveProducts, activeFilterPreset]
  );

  const handleCellCommit = (rowId: string, colKey: string, value: unknown) => {
    updateProduct(rowId, { [colKey]: value } as Partial<SkuProduct>);
  };

  const handlePasteRows = (tsvRows: string[][]) => {
    const newRows: SkuProduct[] = tsvRows.map((cols, idx) => {
      const kindRaw = (cols[2] || 'FOOD').toUpperCase();
      const kind: ProductKind =
        kindRaw === 'NON_FOOD' || kindRaw === 'PACKAGING' || kindRaw === 'RATION' ? kindRaw : 'FOOD';
      const weight = cols[3] ? Number(cols[3].replace(',', '.')) : null;
      const price = cols[4] ? Number(cols[4].replace(',', '.')) : null;
      return {
        id: `sku-imp-${Date.now()}-${idx}`,
        sku: (cols[0] || `MV-IMP-${String(idx + 1).padStart(3, '0')}`).trim(),
        name: (cols[1] || 'Zaimportowany produkt').trim(),
        tradeName: null,
        kind,
        category: KIND_LABELS[kind],
        subcategory: null,
        rationCategory:
          kind === 'PACKAGING' ? '09_OPAKOWANIA' : kind === 'NON_FOOD' ? '07_AKCESORIA' : '05_PRZEKASKI',
        manufacturer: null,
        supplier: cols[5]?.trim() || null,
        countryOfOrigin: null,
        ean: cols[6]?.trim() || null,
        packWeightG: weight !== null && Number.isFinite(weight) ? weight : null,
        portionWeightG: weight !== null && Number.isFinite(weight) ? weight : null,
        unit: 'szt.',
        portionsCount: 1,
        kcalPer100g: null,
        kcalPerPortion: null,
        proteinG: null,
        fatG: null,
        carbsG: null,
        sugarsG: null,
        fiberG: null,
        saltG: null,
        allergens: null,
        ingredients: null,
        shelfLifeMonths: null,
        storageConditions: null,
        retailPricePln: null,
        wholesalePricePln: null,
        unitPricePln: price !== null && Number.isFinite(price) ? price : null,
        rationComponentPricePln: price !== null && Number.isFinite(price) ? price : null,
        vatPercent: kind === 'FOOD' ? 5 : 23,
        moq: null,
        manufacturerUrl: null,
        productUrl: null,
        imageUrl: null,
        documentation: null,
        dataSource: 'Import schowek Excel (TSV)',
        verifiedAt: null,
        verificationStatus: 'INCOMPLETE',
        notes: '',
        isArchived: false,
        isSamplePurchased: false,
        mealSlot: 'NONE',
        updatedAt: new Date().toISOString().replace('T', ' ').slice(0, 19),
        changeHistory: [],
      };
    });
    importProducts(newRows);
  };

  return (
    <div className="h-full flex flex-col min-h-0 gap-1 p-1.5 bg-[#C0C0C0]">
      <div className="win95-raised px-2 py-1 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <h2 className="text-[13px] font-bold text-[#000080] truncate">
            Baza SKU — {PRESET_LABELS[activeFilterPreset] ?? activeFilterPreset}
          </h2>
          <span className="font-mono text-[11px] bg-white border border-[#808080] px-1.5 py-0">
            {filteredProducts.length} poz.
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={reloadAirtableDataset}
            className="win95-btn px-2 py-0.5 text-[11px]"
            title="Załaduj ponownie 28 komponentów MILVITA LIGHT 12H z eksportu Airtable (2026-12-19), zachowując własne rekordy"
          >
            Przywróć Airtable
          </button>
          <button
            type="button"
            onClick={handleNew}
            className="win95-btn-primary px-2.5 py-0.5 text-[11px]"
          >
            + Nowe SKU
          </button>
        </div>
      </div>

      <div className="flex-1 min-h-0">
        <ErpDataGrid
          gridId="master-sku"
          rows={filteredProducts}
          columns={columns}
          selectedIds={selectedIds}
          onSelectionChange={setSelectedIds}
          activeRowId={activeRowId}
          onActiveRowChange={setActiveRowId}
          onRowDoubleClick={(r) => setEditingProductId(r.id)}
          onCellCommit={handleCellCommit}
          onPasteRows={handlePasteRows}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchInputRef={searchInputRef}
          showFilters={showFilters}
          showColumnFilterInputs={showColFilters}
          contextActions={contextActions}
          exportFilename="milvita_master_sku.csv"
          onVisibleCountChange={setVisibleCount}
          filterBarSlot={
            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              <label className="flex items-center gap-1">
                <span>Widok:</span>
                <select
                  value={activeFilterPreset}
                  onChange={(e) => setActiveFilterPreset(e.target.value as typeof activeFilterPreset)}
                  className="win95-input text-[11px] py-0"
                >
                  {Object.entries(PRESET_LABELS).map(([k, lbl]) => (
                    <option key={k} value={k}>
                      {lbl}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex items-center gap-1">
                <span>Dostawca:</span>
                <select
                  value={supplierFilter}
                  onChange={(e) => setSupplierFilter(e.target.value)}
                  className="win95-input text-[11px] py-0"
                >
                  <option value="ALL">Wszyscy</option>
                  {suppliers.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex items-center gap-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showColFilters}
                  onChange={(e) => setShowColFilters(e.target.checked)}
                />
                <span>Filtry kolumn</span>
              </label>
            </div>
          }
          bulkActionsSlot={
            <>
              <button
                type="button"
                onClick={() => bulkUpdateVerification(selectedIds, 'VERIFIED')}
                className="win95-btn px-2 py-0.5 text-[11px]"
              >
                Oznacz jako Zweryfikowany
              </button>
              <button
                type="button"
                onClick={() => bulkUpdateVerification(selectedIds, 'NEEDS_REVIEW')}
                className="win95-btn px-2 py-0.5 text-[11px]"
              >
                Do sprawdzenia
              </button>
              <button
                type="button"
                onClick={handleArchive}
                className="win95-btn px-2 py-0.5 text-[11px] text-[#800000]"
              >
                {activeFilterPreset === 'ARCHIVE' ? 'Przywróć' : 'Archiwizuj'}
              </button>
            </>
          }
        />
      </div>
    </div>
  );
};
