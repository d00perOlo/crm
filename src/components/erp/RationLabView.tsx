import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Ban, Calculator, Copy, Download, Lock, Plus, Printer, RefreshCw, RotateCcw, Save, Trash2, Unlock, Upload, Wand2 } from 'lucide-react';
import { useErp } from '../../context/ErpContext';
import {
  RATION_CATEGORY_LABELS,
  type RationIngredientCategory,
  type RationRecord,
  type RationRuleSet,
  type SkuProduct,
} from '../../types/erp';
import {
  computeRationTotals,
  evaluateRationQa,
  formatComponentPriceTbd,
  formatMoneyTbd,
  formatTbd,
  generateBalancedMenuVariants,
  MENU_SLOT_LABELS,
  OPTIMIZER_STRATEGY_LABELS,
  proposeOptimizedRation,
  type RationOptimizerResult,
  type RationOptimizerStrategy,
} from '../../utils/erpCalculations';

type LabSubTab = 'BUILDER' | 'NUTRITION' | 'OPTIMIZE' | 'COMPARE' | 'QA_RULES' | 'PICKING' | 'VERSIONS';

const ORIGIN_BADGE: Record<NonNullable<RationRecord['dataOrigin']>, { label: string; cls: string }> = {
  DEMO: { label: 'DEMO (prototyp)', cls: 'bg-[#FCF8E3] text-[#7A5900] border-[#B8860B]' },
  AIRTABLE_CSV: { label: 'Airtable CSV', cls: 'bg-[#E6F2FF] text-[#000080] border-[#000080]' },
  LOCAL: { label: 'Lokalna', cls: 'bg-[#EFEFEF] text-[#404040] border-[#808080]' },
  SUPABASE: { label: 'Supabase', cls: 'bg-[#DFF0D8] text-[#005000] border-[#008000]' },
};

const QA_BADGE: Record<string, { label: string; cls: string }> = {
  GREEN: { label: 'ZIELONY — OK', cls: 'bg-[#DFF0D8] text-[#005000] border-[#008000]' },
  YELLOW: { label: 'ŻÓŁTY — UWAGA', cls: 'bg-[#FCF8E3] text-[#7A5900] border-[#B8860B]' },
  RED: { label: 'CZERWONY — BŁĄD', cls: 'bg-[#F2DEDE] text-[#800000] border-[#800000]' },
  GRAY: { label: 'SZARY — NIEPEŁNY', cls: 'bg-[#EFEFEF] text-[#404040] border-[#808080]' },
};

const ALL_CATEGORIES = Object.keys(RATION_CATEGORY_LABELS) as RationIngredientCategory[];

export const RationLabView: React.FC = () => {
  const {
    products,
    rations,
    activeRationId,
    setActiveRationId,
    activeFilterPreset,
    addRationItem,
    removeRationItem,
    updateRationItemQty,
    swapRationItem,
    applyRationItems,
    updateRationMeta,
    updateRationRules,
    saveRationVersion,
    createRation,
    duplicateRation,
    deleteRation,
    restoreRationVersion,
    importRationJson,
    selectNode,
    setEditingProductId,
    registerToolbar,
    setStatusMetrics,
    setInspectorRecord,
  } = useErp();

  const [subTab, setSubTab] = useState<LabSubTab>('BUILDER');
  const [mobilePanel, setMobilePanel] = useState<'LEFT' | 'RIGHT'>('LEFT');
  const [showEmptyCategories, setShowEmptyCategories] = useState(false);
  const [showAllMetrics, setShowAllMetrics] = useState(false);

  // Left panel independent search/sort/filter
  const [leftSearch, setLeftSearch] = useState('');
  const [leftCatFilter, setLeftCatFilter] = useState<string>('ALL');
  const [leftSort, setLeftSort] = useState<'name' | 'kcal' | 'price' | 'weight'>('name');
  const [selectedLeftId, setSelectedLeftId] = useState<string | null>(null);

  // Right panel independent search/sort/filter
  const [rightSearch, setRightSearch] = useState('');
  const [rightCatFilter, setRightCatFilter] = useState<string>('ALL');
  const [selectedRightItemId, setSelectedRightItemId] = useState<string | null>(null);

  // Drag & drop state
  const [dragProductId, setDragProductId] = useState<string | null>(null);

  // Version save dialog
  const [saveModalOpen, setSaveModalOpen] = useState(false);
  const [versionLabel, setVersionLabel] = useState('');
  const [versionNote, setVersionNote] = useState('');

  // Create / delete ration dialogs
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [newRationName, setNewRationName] = useState('');
  const [newRationCode, setNewRationCode] = useState('');
  const [newRationProfile, setNewRationProfile] = useState<RationRecord['profile']>('CUSTOM');
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);

  // Optimizer targets & proposal state (local deterministic generator)
  const [optTargetKcal, setOptTargetKcal] = useState(2000);
  const [optMaxWeightG, setOptMaxWeightG] = useState(1600);
  const [optMaxCostPln, setOptMaxCostPln] = useState(120);
  const [optStrategy, setOptStrategy] = useState<RationOptimizerStrategy>('BALANCED');
  const [optMinMains, setOptMinMains] = useState(1);
  const [optRequireFrh, setOptRequireFrh] = useState(true);
  const [optRequireAcc, setOptRequireAcc] = useState(true);
  const [optRequirePack, setOptRequirePack] = useState(true);
  const [optMinShelfLife, setOptMinShelfLife] = useState(18);
  const [optProposal, setOptProposal] = useState<RationOptimizerResult | null>(null);
  const [optVariants, setOptVariants] = useState<RationOptimizerResult[]>([]);
  const [optLockedIds, setOptLockedIds] = useState<string[]>([]);
  const [optExcludedIds, setOptExcludedIds] = useState<string[]>([]);
  const jsonImportRef = useRef<HTMLInputElement | null>(null);

  // Comparator selection
  const [compareLeftKey, setCompareLeftKey] = useState<string>('LIVE');
  const [compareRightKey, setCompareRightKey] = useState<string>('');

  // QA rule draft
  const activeRation = useMemo(
    () => rations.find((r) => r.id === activeRationId) ?? rations[0] ?? null,
    [rations, activeRationId]
  );
  const [ruleDraft, setRuleDraft] = useState<RationRuleSet | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const leftSearchRef = useRef<HTMLInputElement | null>(null);

  // Sync subTab / ration selection with tree preset
  useEffect(() => {
    if (activeFilterPreset === 'LIGHT_12H') {
      const target = rations.find((r) => r.profile === 'LIGHT_12H');
      if (target) setActiveRationId(target.id);
      setSubTab('BUILDER');
    } else if (activeFilterPreset === 'PREMIUM') {
      const target = rations.find((r) => r.profile === 'PREMIUM');
      if (target) setActiveRationId(target.id);
      setSubTab('BUILDER');
    } else if (activeFilterPreset === 'COMPARE') {
      setSubTab('COMPARE');
    } else if (activeFilterPreset === 'PICKING_LIST') {
      setSubTab('PICKING');
    } else if (activeFilterPreset === 'VERSIONS') {
      setSubTab('VERSIONS');
    } else if (activeFilterPreset === 'QA_RULES') {
      setSubTab('QA_RULES');
    } else if (activeFilterPreset === 'NUTRITION') {
      setSubTab('NUTRITION');
    } else if (activeFilterPreset === 'OPTIMIZE') {
      setSubTab('OPTIMIZE');
    }
  }, [activeFilterPreset, rations, setActiveRationId]);

  useEffect(() => {
    if (activeRation) {
      setRuleDraft({ ...activeRation.rules });
      if (activeRation.versions.length > 0 && !compareRightKey) {
        setCompareRightKey(activeRation.versions[0].version);
      } else if (rations.length > 1 && !compareRightKey) {
        const other = rations.find((r) => r.id !== activeRation.id);
        if (other) setCompareRightKey(`RATION:${other.id}`);
      }
    }
  }, [activeRation?.id, activeRation?.rules, activeRation?.versions, rations, compareRightKey]);

  useEffect(() => {
    if (!activeRation) return;
    if (activeRation.rules.minKcal) setOptTargetKcal(activeRation.rules.minKcal);
    if (activeRation.rules.maxWeightG) setOptMaxWeightG(activeRation.rules.maxWeightG);
  }, [activeRation?.id, activeRation?.rules.minKcal, activeRation?.rules.maxWeightG]);

  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 2600);
    return () => window.clearTimeout(t);
  }, [notice]);

  const productsById = useMemo(() => {
    const m = new Map<string, SkuProduct>();
    products.forEach((p) => m.set(p.id, p));
    return m;
  }, [products]);

  const totals = useMemo(
    () => (activeRation ? computeRationTotals(activeRation, productsById) : null),
    [activeRation, productsById]
  );

  const qa = useMemo(
    () => (activeRation && totals ? evaluateRationQa(activeRation, totals, productsById) : null),
    [activeRation, totals, productsById]
  );

  const leftProducts = useMemo(() => {
    const q = leftSearch.trim().toLowerCase();
    const list = products.filter((p) => {
      if (p.isArchived) return false;
      if (leftCatFilter !== 'ALL' && p.rationCategory !== leftCatFilter) return false;
      if (q) {
        const hay = `${p.sku} ${p.name} ${p.supplier ?? ''} ${p.ean ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (leftSort === 'kcal') return (b.kcalPerPortion ?? -1) - (a.kcalPerPortion ?? -1);
      if (leftSort === 'price')
        return (a.rationComponentPricePln ?? a.unitPricePln ?? 99999) - (b.rationComponentPricePln ?? b.unitPricePln ?? 99999);
      if (leftSort === 'weight') return (a.packWeightG ?? 99999) - (b.packWeightG ?? 99999);
      return a.name.localeCompare(b.name, 'pl');
    });
  }, [products, leftSearch, leftCatFilter, leftSort]);

  const rightItemsFiltered = useMemo(() => {
    if (!activeRation) return [];
    const q = rightSearch.trim().toLowerCase();
    return activeRation.items.filter((item) => {
      if (rightCatFilter !== 'ALL' && item.category !== rightCatFilter) return false;
      if (q) {
        const p = productsById.get(item.productId);
        const hay = `${p?.sku ?? ''} ${p?.name ?? ''} ${RATION_CATEGORY_LABELS[item.category]}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [activeRation, rightSearch, rightCatFilter, productsById]);

  const groupedRightItems = useMemo(() => {
    const groups = new Map<RationIngredientCategory, typeof rightItemsFiltered>();
    ALL_CATEGORIES.forEach((c) => groups.set(c, []));
    rightItemsFiltered.forEach((it) => {
      groups.get(it.category)?.push(it);
    });
    return groups;
  }, [rightItemsFiltered]);

  // Update toolbar & status bar
  useEffect(() => {
    setStatusMetrics({
      totalRecords: activeRation?.items.length ?? 0,
      visibleRecords: rightItemsFiltered.length,
      selectedRecords: selectedRightItemId || selectedLeftId ? 1 : 0,
      activeFilters: `Racja: ${activeRation?.code ?? '-'} (${activeRation?.version ?? '-'})`,
      saveState: 'SAVED',
    });
  }, [activeRation, rightItemsFiltered.length, selectedRightItemId, selectedLeftId, setStatusMetrics]);

  useEffect(() => {
    if (!activeRation || !totals || !qa) {
      setInspectorRecord(null);
      return;
    }
    setInspectorRecord({
      kind: 'RATION',
      id: activeRation.code,
      title: activeRation.name,
      subtitle: `Profil: ${activeRation.profile} · Wersja: ${activeRation.version}`,
      status: `${QA_BADGE[qa.status].label}`,
      fields: [
        { label: 'Pozycje / sztuki', value: `${totals.positionsCount} poz. / ${totals.piecesCount} szt.` },
        { label: 'Kaloryczność', value: `${totals.totalKcal} kcal` },
        { label: 'Masa całkowita', value: `${totals.totalWeightG} g` },
        {
          label: 'Koszt produkcji',
          value: `${totals.totalProductionCostPln.toFixed(2)} PLN${
            totals.foreignCurrencyItems.length > 0
              ? ` (+ ${totals.foreignCurrencyItems.map((x) => x.label).join(', ')})`
              : ''
          }`,
        },
        { label: 'Cena sprzedaży netto', value: formatMoneyTbd(totals.salePriceNetPln) },
        { label: 'Marża / Narzut', value: `${formatTbd(totals.marginPercent, '%')} / ${formatTbd(totals.markupPercent, '%')}` },
        { label: 'Najkrótsza trwałość', value: formatTbd(totals.minShelfLifeMonths, ' mies.') },
        { label: 'Braki danych', value: `Ceny: ${totals.missingPriceCount}, Masa: ${totals.missingWeightCount}, kcal: ${totals.missingKcalCount}` },
      ],
      actionLabel: 'Zapisz nową wersję racji',
      onAction: () => {
        setVersionLabel(`v${(activeRation.versions.length + 1).toFixed(1)}`);
        setSaveModalOpen(true);
      },
    });
  }, [activeRation, totals, qa, setInspectorRecord]);

  useEffect(() => {
    return registerToolbar({
      save: () => {
        if (!activeRation) return;
        setVersionLabel(`v${(activeRation.versions.length + 1).toFixed(1)}`);
        setSaveModalOpen(true);
      },
      search: () => leftSearchRef.current?.focus(),
      print: () => window.print(),
      refresh: () => setNotice('Przeliczono parametry i reguły QA racji.'),
    });
  }, [registerToolbar, activeRation]);

  if (!activeRation || !totals || !qa) {
    return (
      <div className="p-4 text-[12px]">
        Brak zdefiniowanych racji w bazie lokalnej.
      </div>
    );
  }

  const handleAddSelected = () => {
    if (!selectedLeftId) return;
    addRationItem(activeRation.id, selectedLeftId);
    setNotice('Dodano składnik do racji.');
  };

  const handleRemoveSelected = () => {
    if (!selectedRightItemId) return;
    removeRationItem(activeRation.id, selectedRightItemId);
    setSelectedRightItemId(null);
    setNotice('Usunięto składnik z racji.');
  };

  const handleSwapSelected = () => {
    if (!selectedRightItemId || !selectedLeftId) return;
    swapRationItem(activeRation.id, selectedRightItemId, selectedLeftId);
    setNotice('Zamieniono składnik w racji.');
  };

  const handleQtyChangePrompt = () => {
    if (!selectedRightItemId) return;
    const item = activeRation.items.find((i) => i.id === selectedRightItemId);
    if (!item) return;
    updateRationItemQty(activeRation.id, item.id, item.quantity + 1);
    setNotice(`Zwiększono ilość do ${item.quantity + 1} szt.`);
  };

  // Resolve comparator dataset
  const resolveCompareSide = (key: string) => {
    if (key === 'LIVE') {
      return {
        label: `${activeRation.name} (${activeRation.version} — aktualna)`,
        items: activeRation.items.map((it) => {
          const p = productsById.get(it.productId);
          return {
            sku: p?.sku ?? it.productId,
            name: p?.name ?? '[Brak]',
            qty: it.quantity,
            price: p ? (p.rationComponentPricePln ?? p.unitPricePln) : null,
            kcal: p?.kcalPerPortion ?? null,
            weightG: p?.packWeightG ?? null,
          };
        }),
        summary: {
          positions: totals.positionsCount,
          pieces: totals.piecesCount,
          weightG: totals.totalWeightG,
          kcal: totals.totalKcal,
          cost: totals.totalProductionCostPln,
        },
      };
    }
    if (key.startsWith('RATION:')) {
      const rid = key.slice(7);
      const r = rations.find((x) => x.id === rid);
      if (!r) return null;
      const rt = computeRationTotals(r, productsById);
      return {
        label: `${r.name} (${r.version})`,
        items: r.items.map((it) => {
          const p = productsById.get(it.productId);
          return {
            sku: p?.sku ?? it.productId,
            name: p?.name ?? '[Brak]',
            qty: it.quantity,
            price: p ? (p.rationComponentPricePln ?? p.unitPricePln) : null,
            kcal: p?.kcalPerPortion ?? null,
            weightG: p?.packWeightG ?? null,
          };
        }),
        summary: {
          positions: rt.positionsCount,
          pieces: rt.piecesCount,
          weightG: rt.totalWeightG,
          kcal: rt.totalKcal,
          cost: rt.totalProductionCostPln,
        },
      };
    }
    const ver = activeRation.versions.find((v) => v.version === key);
    if (!ver) return null;
    return {
      label: `${activeRation.code} — Snapshot ${ver.version} (${ver.createdAt})`,
      items: ver.items.map((it) => ({
        sku: it.sku,
        name: it.name,
        qty: it.quantity,
        price: it.snapshotPricePln,
        kcal: it.snapshotKcal,
        weightG: it.snapshotWeightG,
      })),
      summary: {
        positions: ver.summary.positionsCount,
        pieces: ver.summary.piecesCount,
        weightG: ver.summary.totalWeightG,
        kcal: ver.summary.totalKcal,
        cost: ver.summary.totalProductionCostPln ?? 0,
      },
    };
  };

  const leftSide = resolveCompareSide(compareLeftKey);
  const rightSide = resolveCompareSide(compareRightKey);

  const exportPickingCsv = () => {
    const header = ['SKU', 'Kategoria', 'Nazwa', 'Ilosc', 'Masa_jedn_g', 'kcal_jedn', 'Cena_jedn_PLN', 'Dostawca'].join(';');
    const body = activeRation.items
      .map((it) => {
        const p = productsById.get(it.productId);
        const price = p ? (p.rationComponentPricePln ?? p.unitPricePln) : null;
        return [
          p?.sku ?? it.productId,
          `"${RATION_CATEGORY_LABELS[it.category]}"`,
          `"${(p?.name ?? '[Brak produktu]').replace(/"/g, '""')}"`,
          it.quantity,
          p?.packWeightG ?? '',
          p?.kcalPerPortion ?? '',
          price !== null ? price.toFixed(2) : '',
          `"${(p?.supplier ?? '').replace(/"/g, '""')}"`,
        ].join(';');
      })
      .join('\r\n');
    const blob = new Blob([`\uFEFF${header}\r\n${body}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lista_kompletacyjna_${activeRation.code}_${activeRation.version}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    setNotice('Wyeksportowano listę kompletacyjną do CSV.');
  };

  const exportRationJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      targetBackend: 'supabase:milvita_erp',
      storageMode: 'LOCAL_DEMO_PROTOTYPE',
      ration: activeRation,
      summary: totals,
      qa,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `racja_${activeRation.code}_${activeRation.version}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setNotice('Wyeksportowano definicję racji do JSON.');
  };

  const handleImportJsonFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      const result = importRationJson(content);
      setNotice(result.message);
    };
    reader.onerror = () => {
      setNotice('Nie udało się odczytać wybranego pliku JSON.');
    };
    reader.readAsText(file, 'utf-8');
  };

  const MENU_PRESETS = [
    { id: 'LIGHT_12H', label: 'LIGHT 12H', targetKcal: 1500, maxWeightG: 900, maxCostPln: 75, minMainDishes: 1 },
    { id: 'STANDARD_24H', label: '24H STANDARD', targetKcal: 2600, maxWeightG: 1600, maxCostPln: 125, minMainDishes: 2 },
    { id: 'PREMIUM_MON', label: 'PREMIUM / MON', targetKcal: 3200, maxWeightG: 1900, maxCostPln: 180, minMainDishes: 2 },
    { id: 'ULTRALIGHT', label: 'ULTRALEKKA', targetKcal: 2000, maxWeightG: 800, maxCostPln: 130, minMainDishes: 1 },
  ] as const;

  const getBaseOptimizerParams = (
    overrides?: Partial<{
      targetKcal: number;
      maxWeightG: number;
      maxCostPln: number;
      minMainDishes: number;
      excludedProductIds: string[];
      lockedProductIds: string[];
    }>
  ) => ({
    targetKcal: overrides?.targetKcal ?? optTargetKcal,
    maxWeightG: overrides?.maxWeightG ?? optMaxWeightG,
    maxCostPln: overrides?.maxCostPln ?? optMaxCostPln,
    minMainDishes: overrides?.minMainDishes ?? optMinMains,
    requireFrh: optRequireFrh,
    requireAccessory: optRequireAcc,
    requirePackaging: optRequirePack,
    minShelfLifeMonths: optMinShelfLife,
    excludedProductIds: overrides?.excludedProductIds ?? optExcludedIds,
    lockedProductIds: overrides?.lockedProductIds ?? optLockedIds,
  });

  const handleRunOptimizer = (strategyOverride?: RationOptimizerStrategy) => {
    const strategy = strategyOverride ?? optStrategy;
    const proposal = proposeOptimizedRation(activeRation, products, {
      ...getBaseOptimizerParams(),
      strategy,
    });
    setOptProposal(proposal);
    setOptVariants((prev) =>
      prev.length > 0 ? prev.map((v) => (v.strategy === strategy ? proposal : v)) : []
    );
    setNotice(
      `Wygenerowano menu (${proposal.label}: ${proposal.items.length} poz., ${proposal.totals.totalKcal} kcal, ${proposal.totals.totalWeightG} g, ${proposal.totals.totalProductionCostPln.toFixed(2)} PLN, dopasowanie ${proposal.fitScore}/100).`
    );
  };

  const handleGenerateVariants = (
    overrides?: Partial<{
      targetKcal: number;
      maxWeightG: number;
      maxCostPln: number;
      minMainDishes: number;
      excludedProductIds: string[];
      lockedProductIds: string[];
    }>
  ) => {
    const variants = generateBalancedMenuVariants(
      activeRation,
      products,
      getBaseOptimizerParams(overrides)
    );
    setOptVariants(variants);
    const preferred = variants.find((v) => v.strategy === optStrategy) ?? variants[0] ?? null;
    setOptProposal(preferred);
    if (preferred) {
      setNotice(
        `Wygenerowano 3 warianty zbalansowanego menu. Aktywny: ${preferred.label} (${preferred.fitScore}/100 pkt, ${preferred.totals.totalKcal} kcal).`
      );
    }
  };

  const handleApplyPreset = (preset: (typeof MENU_PRESETS)[number]) => {
    setOptTargetKcal(preset.targetKcal);
    setOptMaxWeightG(preset.maxWeightG);
    setOptMaxCostPln(preset.maxCostPln);
    setOptMinMains(preset.minMainDishes);
    handleGenerateVariants({
      targetKcal: preset.targetKcal,
      maxWeightG: preset.maxWeightG,
      maxCostPln: preset.maxCostPln,
      minMainDishes: preset.minMainDishes,
    });
  };

  const handleToggleLockSku = (productId: string) => {
    const isLocked = optLockedIds.includes(productId);
    const nextLocked = isLocked
      ? optLockedIds.filter((id) => id !== productId)
      : [...optLockedIds, productId];
    const nextExcluded = isLocked
      ? optExcludedIds
      : optExcludedIds.filter((id) => id !== productId);
    setOptLockedIds(nextLocked);
    setOptExcludedIds(nextExcluded);
    const sku = productsById.get(productId)?.sku ?? productId;
    setNotice(isLocked ? `Odblokowano ${sku} w generatorze.` : `Zablokowano ${sku} — zostanie zachowany w kolejnej generacji.`);
  };

  const handleToggleExcludeSku = (productId: string) => {
    const isExcluded = optExcludedIds.includes(productId);
    const nextExcluded = isExcluded
      ? optExcludedIds.filter((id) => id !== productId)
      : [...optExcludedIds, productId];
    const nextLocked = isExcluded
      ? optLockedIds
      : optLockedIds.filter((id) => id !== productId);
    setOptExcludedIds(nextExcluded);
    setOptLockedIds(nextLocked);
    const sku = productsById.get(productId)?.sku ?? productId;
    setNotice(
      isExcluded
        ? `Przywrócono ${sku} do puli generatora.`
        : `Wykluczono ${sku} — kliknij generuj, aby przeliczyć bez tej pozycji.`
    );
  };

  const handleApplyProposalToActive = () => {
    if (!optProposal || optProposal.items.length === 0) return;
    applyRationItems(
      activeRation.id,
      optProposal.items.map((it) => ({
        productId: it.productId,
        category: it.category,
        quantity: it.quantity,
      })),
      `Optymalizacja automatyczna (${optProposal.label}) dla ${activeRation.code}`
    );
    setNotice(`Zastosowano propozycję składu (${optProposal.label}) do ${activeRation.code} (poprzedni stan można cofnąć przez Cofnij).`);
  };

  const handleSaveProposalAsNewRation = () => {
    if (!optProposal || optProposal.items.length === 0) return;
    const strat = optProposal.strategy;
    const strategyTag =
      strat === 'LOW_COST' ? 'EKON' : strat === 'LOW_WEIGHT' ? 'LEKKA' : strat === 'HIGH_KCAL_PER_PLN' ? 'KCAL' : 'BAL';
    const created = createRation({
      code: `OPT-${strategyTag}-${rations.length + 1}`,
      name: `Menu ${optProposal.label} ${optProposal.totals.totalKcal} kcal [DEMO]`,
      profile: 'CUSTOM',
      initialItems: optProposal.items.map((it) => ({
        productId: it.productId,
        category: it.category,
        quantity: it.quantity,
      })),
      notes: `Wygenerowano automatycznie (strategia: ${optProposal.label}, dopasowanie: ${optProposal.fitScore}/100, cel: ${optTargetKcal} kcal, maks. masa: ${optMaxWeightG} g, budżet: ${optMaxCostPln} PLN).`,
    });
    setNotice(`Utworzono nową rację ${created.code} z propozycji optymalizatora.`);
  };

  const originMeta = ORIGIN_BADGE[activeRation.dataOrigin ?? 'LOCAL'];

  // Macro energy calculations for NUTRITION tab
  const pG = totals.totalProteinG ?? 0;
  const fG = totals.totalFatG ?? 0;
  const cG = totals.totalCarbsG ?? 0;
  const pKcal = pG * 4;
  const fKcal = fG * 9;
  const cKcal = cG * 4;
  const macroKcalSum = pKcal + fKcal + cKcal;
  const pPct = macroKcalSum > 0 ? Math.round((pKcal / macroKcalSum) * 100) : 0;
  const fPct = macroKcalSum > 0 ? Math.round((fKcal / macroKcalSum) * 100) : 0;
  const cPct = macroKcalSum > 0 ? Math.max(0, 100 - pPct - fPct) : 0;

  // Compare delta sets
  const compareDiff = (() => {
    if (!leftSide || !rightSide) return null;
    const mapA = new Map<string, number>();
    const mapB = new Map<string, number>();
    leftSide.items.forEach((it) => mapA.set(it.sku, (mapA.get(it.sku) ?? 0) + it.qty));
    rightSide.items.forEach((it) => mapB.set(it.sku, (mapB.get(it.sku) ?? 0) + it.qty));
    return {
      mapA,
      mapB,
      dPositions: rightSide.summary.positions - leftSide.summary.positions,
      dPieces: rightSide.summary.pieces - leftSide.summary.pieces,
      dWeightG: rightSide.summary.weightG - leftSide.summary.weightG,
      dKcal: rightSide.summary.kcal - leftSide.summary.kcal,
      dCost: rightSide.summary.cost - leftSide.summary.cost,
    };
  })();

  const fmtDelta = (val: number, unit = '', decimals = 0) => {
    const fixed = decimals > 0 ? val.toFixed(decimals) : String(Math.round(val));
    const prefix = val > 0 ? '+' : '';
    return `${prefix}${fixed}${unit}`;
  };

  // Efficiency rows for OPTIMIZE tab
  const efficiencyRows = activeRation.items
    .map((it) => {
      const p = productsById.get(it.productId);
      const weight = p?.packWeightG ?? null;
      const kcal = p?.kcalPerPortion ?? null;
      const price = p ? (p.rationComponentPricePln ?? p.unitPricePln) : null;
      const kcalPerPln = kcal !== null && price !== null && price > 0 ? kcal / price : null;
      const kcalPer100g = kcal !== null && weight !== null && weight > 0 ? (kcal / weight) * 100 : null;
      const plnPer100g = price !== null && weight !== null && weight > 0 ? (price / weight) * 100 : null;
      return {
        itemId: it.id,
        sku: p?.sku ?? it.productId,
        name: p?.name ?? '[Brak]',
        qty: it.quantity,
        isFood: p?.kind === 'FOOD',
        weight,
        kcal,
        price,
        kcalPerPln,
        kcalPer100g,
        plnPer100g,
      };
    })
    .sort((a, b) => (b.kcalPerPln ?? -1) - (a.kcalPerPln ?? -1));

  return (
    <div className="h-full flex flex-col min-h-0 gap-1 p-1.5 bg-[#C0C0C0]">
      {/* Header + Ration Selector + Sub-tabs */}
      <div className="win95-raised px-2 py-1.5 space-y-1.5 shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-[13px] font-bold text-[#000080]">RATION LAB</h2>
            <select
              value={activeRation.id}
              onChange={(e) => setActiveRationId(e.target.value)}
              className="win95-input text-[11px] font-bold"
              aria-label="Wybierz aktywną rację"
            >
              {rations.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.code} — {r.name} ({r.version})
                </option>
              ))}
            </select>
            <span className={`px-1.5 py-0.5 border text-[10px] font-bold ${originMeta.cls}`}>
              {originMeta.label}
            </span>
            <span className={`px-1.5 py-0.5 border text-[10px] font-bold ${QA_BADGE[qa.status].cls}`}>
              {QA_BADGE[qa.status].label}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1">
            <button
              type="button"
              onClick={() => {
                setNewRationCode(`DEMO-R${rations.length + 1}`);
                setNewRationName(`Racja prototypowa ${rations.length + 1} [DEMO]`);
                setNewRationProfile('CUSTOM');
                setCreateModalOpen(true);
              }}
              className="win95-btn px-2 py-0.5 text-[11px]"
              title="Utwórz nową rację demonstracyjną"
            >
              <Plus className="w-3 h-3" />
              <span>Nowa</span>
            </button>
            <button
              type="button"
              onClick={() => {
                const copy = duplicateRation(activeRation.id);
                if (copy) setNotice(`Zduplikowano rację jako ${copy.code} [DEMO].`);
              }}
              className="win95-btn px-2 py-0.5 text-[11px]"
              title="Duplikuj aktywną rację"
            >
              <Copy className="w-3 h-3" />
              <span>Duplikuj</span>
            </button>
            <button
              type="button"
              disabled={rations.length <= 1}
              onClick={() => setDeleteConfirmOpen(true)}
              className="win95-btn px-2 py-0.5 text-[11px]"
              title="Usuń aktywną rację"
            >
              <Trash2 className="w-3 h-3 text-[#800000]" />
            </button>
            <input
              ref={jsonImportRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={handleImportJsonFile}
            />
            <button
              type="button"
              onClick={() => jsonImportRef.current?.click()}
              className="win95-btn px-2 py-0.5 text-[11px]"
              title="Importuj rację z pliku JSON"
            >
              <Upload className="w-3 h-3" />
              <span>Import JSON</span>
            </button>
            <button
              type="button"
              onClick={exportRationJson}
              className="win95-btn px-2 py-0.5 text-[11px]"
              title="Eksportuj definicję racji do JSON"
            >
              <Download className="w-3 h-3" />
              <span>JSON</span>
            </button>
            <button
              type="button"
              onClick={() => selectNode('06.07')}
              className="win95-btn px-2 py-0.5 text-[11px]"
              title="Otwórz kalkulator serii i MOQ dla aktywnej racji"
            >
              <Calculator className="w-3 h-3" />
              <span>Kalkulator</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setVersionLabel(`v${(activeRation.versions.length + 1).toFixed(1)}`);
                setSaveModalOpen(true);
              }}
              className="win95-btn-primary px-2.5 py-0.5 text-[11px]"
            >
              <Save className="w-3 h-3" />
              <span>Zapisz wersję</span>
            </button>
          </div>
        </div>

        {/* Prototype & optional integrations banner */}
        <div className="bg-[#EFEFEF] border border-[#808080] px-2 py-0.5 text-[10px] text-[#303030] flex flex-wrap items-center justify-between gap-2">
          <span>
            <strong>Tryb prototypu (localStorage):</strong> docelowa baza to <code>Supabase (milvita_erp)</code>. Integracje <strong>GCS / Google Service Account</strong> są opcjonalne i nie blokują kreatora.
          </span>
          {activeRation.dataOrigin === 'DEMO' && (
            <span className="font-mono font-bold text-[#7A5900]">
              UWAGA: aktywna racja zawiera oznaczone dane DEMO
            </span>
          )}
        </div>

        {/* Sub-tabs */}
        <div className="flex flex-wrap gap-0.5 border-b border-[#808080]">
          {[
            { id: 'BUILDER', label: 'Kreator (2 panele)' },
            { id: 'NUTRITION', label: 'Wartości odżywcze' },
            { id: 'OPTIMIZE', label: 'Auto-generator / Optym.' },
            { id: 'COMPARE', label: 'Porównywarka wersji' },
            { id: 'QA_RULES', label: `Reguły QA (${qa.issues.length})` },
            { id: 'PICKING', label: 'Lista kompletacyjna' },
            { id: 'VERSIONS', label: `Historia wersji (${activeRation.versions.length})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id as LabSubTab)}
              className={`px-2.5 py-1 text-[11px] cursor-pointer ${
                subTab === t.id ? 'win95-tab-active' : 'win95-tab'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {notice && (
          <div className="bg-[#FFFFE1] border border-[#808080] px-2 py-0.5 text-[11px] text-black">
            {notice}
          </div>
        )}
      </div>

      {/* Main Content Area */}
      <div className="flex-1 min-h-0 overflow-hidden flex flex-col">
        {subTab === 'BUILDER' && (
          <>
            {/* Mobile panel switcher */}
            <div className="flex lg:hidden gap-1 mb-1 shrink-0">
              <button
                type="button"
                onClick={() => setMobilePanel('LEFT')}
                className={`flex-1 py-1 text-[11px] ${mobilePanel === 'LEFT' ? 'win95-btn-primary' : 'win95-btn'}`}
              >
                Katalog SKU ({leftProducts.length})
              </button>
              <button
                type="button"
                onClick={() => setMobilePanel('RIGHT')}
                className={`flex-1 py-1 text-[11px] ${mobilePanel === 'RIGHT' ? 'win95-btn-primary' : 'win95-btn'}`}
              >
                Skład racji ({totals.positionsCount})
              </button>
            </div>

            <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[1fr_auto_1fr] gap-1">
              {/* LEFT PANEL: Master SKU Catalog */}
              <div
                className={`${mobilePanel === 'RIGHT' ? 'hidden lg:flex' : 'flex'} flex-col min-h-0 win95-sunken bg-white`}
              >
                <div className="bg-[#C0C0C0] border-b border-[#808080] p-1 space-y-1 shrink-0">
                  <div className="text-[11px] font-bold text-[#000080] flex items-center justify-between">
                    <span>BAZA SKU (KATALOG ŹRÓDŁOWY)</span>
                    <span className="font-mono text-[10px]">{leftProducts.length} poz.</span>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    <input
                      ref={leftSearchRef}
                      type="text"
                      value={leftSearch}
                      onChange={(e) => setLeftSearch(e.target.value)}
                      placeholder="Szukaj SKU / nazwy / EAN..."
                      className="win95-input flex-1 min-w-[120px] text-[11px]"
                    />
                    <select
                      value={leftCatFilter}
                      onChange={(e) => setLeftCatFilter(e.target.value)}
                      className="win95-input text-[11px]"
                    >
                      <option value="ALL">Wszystkie kat.</option>
                      {ALL_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {RATION_CATEGORY_LABELS[c]}
                        </option>
                      ))}
                    </select>
                    <select
                      value={leftSort}
                      onChange={(e) => setLeftSort(e.target.value as typeof leftSort)}
                      className="win95-input text-[11px]"
                    >
                      <option value="name">Sort: Nazwa</option>
                      <option value="kcal">Sort: kcal</option>
                      <option value="price">Sort: Cena</option>
                      <option value="weight">Sort: Masa</option>
                    </select>
                  </div>
                </div>

                <div className="flex-1 min-h-0 overflow-auto">
                  <table className="erp-table w-full text-[11px]">
                    <thead className="sticky top-0 z-10">
                      <tr>
                        <th className="text-left">SKU</th>
                        <th className="text-left">Nazwa</th>
                        <th className="text-right">Masa</th>
                        <th className="text-right">kcal</th>
                        <th className="text-right">Cena</th>
                      </tr>
                    </thead>
                    <tbody>
                      {leftProducts.map((p) => {
                        const active = selectedLeftId === p.id;
                        return (
                          <tr
                            key={p.id}
                            draggable
                            onDragStart={() => {
                              setDragProductId(p.id);
                              setSelectedLeftId(p.id);
                            }}
                            onClick={() => setSelectedLeftId(p.id)}
                            onDoubleClick={() => addRationItem(activeRation.id, p.id)}
                            className={`cursor-pointer ${active ? 'bg-[#000080] text-white' : 'hover:bg-[#E8F0F8]'}`}
                            title="Dwuklik lub przeciągnij do prawego panelu aby dodać"
                          >
                            <td className="font-mono whitespace-nowrap">{p.sku}</td>
                            <td className="truncate max-w-[180px]">{p.name}</td>
                            <td className="text-right font-mono whitespace-nowrap">
                              {p.packWeightG !== null ? `${p.packWeightG}g` : formatTbd(p.portionLabel)}
                            </td>
                            <td className="text-right font-mono whitespace-nowrap">
                              {p.kind === 'FOOD' ? formatTbd(p.kcalPerPortion) : 'N/D'}
                            </td>
                            <td className="text-right font-mono whitespace-nowrap">
                              {formatComponentPriceTbd(p)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* CENTER CONTROLS (Total Commander Bar) */}
              <div className="flex lg:flex-col items-center justify-center gap-1.5 py-1 px-0.5 shrink-0">
                <button
                  type="button"
                  disabled={!selectedLeftId}
                  onClick={handleAddSelected}
                  className="win95-btn-primary px-2 py-1 text-[11px] min-w-[100px]"
                  title="Dodaj zaznaczony produkt do racji"
                >
                  <span>Dodaj</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  disabled={!selectedRightItemId}
                  onClick={handleRemoveSelected}
                  className="win95-btn px-2 py-1 text-[11px] min-w-[100px]"
                  title="Usuń zaznaczoną pozycję z racji"
                >
                  <ArrowLeft className="w-3 h-3" />
                  <span>Usuń</span>
                </button>
                <button
                  type="button"
                  disabled={!selectedRightItemId}
                  onClick={handleQtyChangePrompt}
                  className="win95-btn px-2 py-1 text-[11px] min-w-[100px]"
                  title="Zwiększ ilość zaznaczonej pozycji (+1)"
                >
                  <span>Zmień ilość +1</span>
                </button>
                <button
                  type="button"
                  disabled={!selectedRightItemId || !selectedLeftId}
                  onClick={handleSwapSelected}
                  className="win95-btn px-2 py-1 text-[11px] min-w-[100px]"
                  title="Zamień zaznaczoną pozycję w racji na produkt z lewego panelu"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Zamień produkt</span>
                </button>
                <div className="w-full h-px bg-[#808080]/60 my-0.5 hidden lg:block" />
                <button
                  type="button"
                  onClick={() => setSubTab('OPTIMIZE')}
                  className="win95-btn px-2 py-1 text-[11px] min-w-[100px]"
                  title="Otwórz automatyczny generator zbalansowanego menu"
                >
                  <Wand2 className="w-3 h-3 text-[#000080]" />
                  <span>Auto-generator</span>
                </button>
              </div>

              {/* RIGHT PANEL: Active Ration Grouped by 10 Categories */}
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (dragProductId) {
                    addRationItem(activeRation.id, dragProductId);
                    setDragProductId(null);
                    setNotice('Dodano produkt metodą przeciągnij i upuść.');
                  }
                }}
                className={`${mobilePanel === 'LEFT' ? 'hidden lg:flex' : 'flex'} flex-col min-h-0 win95-sunken bg-white`}
              >
                <div className="bg-[#C0C0C0] border-b border-[#808080] p-1 space-y-1 shrink-0">
                  <div className="text-[11px] font-bold text-[#000080] flex items-center justify-between">
                    <span>SKŁAD RACJI: {activeRation.name}</span>
                    <span className="font-mono text-[10px]">
                      {totals.positionsCount} poz. / {totals.piecesCount} szt.
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    <input
                      type="text"
                      value={rightSearch}
                      onChange={(e) => setRightSearch(e.target.value)}
                      placeholder="Filtruj skład racji..."
                      className="win95-input flex-1 min-w-[120px] text-[11px]"
                    />
                    <select
                      value={rightCatFilter}
                      onChange={(e) => setRightCatFilter(e.target.value)}
                      className="win95-input text-[11px]"
                    >
                      <option value="ALL">Wszystkie 10 kategorii</option>
                      {ALL_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {RATION_CATEGORY_LABELS[c]}
                        </option>
                      ))}
                    </select>
                    <label className="flex items-center gap-1 text-[10px] px-1 cursor-pointer whitespace-nowrap">
                      <input
                        type="checkbox"
                        checked={showEmptyCategories}
                        onChange={(e) => setShowEmptyCategories(e.target.checked)}
                      />
                      <span>Pokaż puste</span>
                    </label>
                  </div>
                </div>

                <div className="flex-1 min-h-0 overflow-auto p-1.5 space-y-2">
                  {ALL_CATEGORIES.map((cat) => {
                    const catItems = groupedRightItems.get(cat) ?? [];
                    if (rightCatFilter !== 'ALL' && rightCatFilter !== cat) return null;
                    if (catItems.length === 0 && !showEmptyCategories && rightCatFilter === 'ALL') return null;
                    return (
                      <div key={cat} className="border border-[#C0C0C0]">
                        <div className="bg-[#DFDFDF] px-1.5 py-0.5 text-[10px] font-bold text-[#000080] flex justify-between">
                          <span>{RATION_CATEGORY_LABELS[cat]}</span>
                          <span className="font-mono">{catItems.length}</span>
                        </div>
                        {catItems.length === 0 ? (
                          <div className="px-2 py-1 text-[10px] text-[#808080]">
                            Brak pozycji (przeciągnij produkt tutaj lub użyj „Dodaj &gt;”)
                          </div>
                        ) : (
                          <table className="erp-table w-full text-[11px]">
                            <tbody>
                              {catItems.map((it) => {
                                const p = productsById.get(it.productId);
                                const active = selectedRightItemId === it.id;
                                const price = p ? (p.rationComponentPricePln ?? p.unitPricePln) : null;
                                return (
                                  <tr
                                    key={it.id}
                                    onClick={() => setSelectedRightItemId(it.id)}
                                    onDoubleClick={() => p && setEditingProductId(p.id)}
                                    className={`cursor-pointer ${active ? 'bg-[#000080] text-white' : 'hover:bg-[#E8F0F8]'}`}
                                  >
                                    <td className="font-mono w-[90px]">{p?.sku ?? it.productId}</td>
                                    <td className="truncate max-w-[160px]">{p?.name ?? '[Brak produktu]'}</td>
                                    <td className="w-[56px] text-center" onClick={(e) => e.stopPropagation()}>
                                      <input
                                        type="number"
                                        min={1}
                                        value={it.quantity}
                                        onChange={(e) =>
                                          updateRationItemQty(activeRation.id, it.id, Number(e.target.value) || 1)
                                        }
                                        className="w-12 px-1 py-0 text-[11px] bg-white text-black border border-[#808080] text-right font-mono"
                                      />
                                    </td>
                                    <td className="text-right font-mono w-[82px] whitespace-nowrap">
                                      {price !== null
                                        ? `${(price * it.quantity).toFixed(2)}`
                                        : p?.sourcePriceLabel
                                        ? `${p.sourcePriceLabel}*`
                                        : '[TBD]'}
                                    </td>
                                    <td className="w-[26px] text-center" onClick={(e) => e.stopPropagation()}>
                                      <button
                                        type="button"
                                        onClick={() => removeRationItem(activeRation.id, it.id)}
                                        className="win95-btn px-1 py-0 text-[10px]"
                                        title="Usuń pozycję"
                                      >
                                        <Trash2 className="w-3 h-3 text-[#800000]" />
                                      </button>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </>
        )}

        {subTab === 'NUTRITION' && (
          <div className="flex-1 min-h-0 overflow-auto space-y-2 p-1 win95-sunken bg-white text-[11px]">
            <div className="bg-[#EFEFEF] border border-[#808080] p-2 flex flex-wrap items-center justify-between gap-2">
              <div>
                <strong className="text-[12px] text-[#000080]">
                  Kalkulator wartości odżywczych — {activeRation.name}
                </strong>
                <div className="text-[10px] text-[#404040]">
                  Bilans makroskładników i energii obliczany z pozycji spożywczych w składzie racji. Braki danych oznaczono jako [TBD].
                </div>
              </div>
              <span className="font-mono text-[11px] px-2 py-0.5 bg-white border border-[#808080]">
                Energia całk.: <strong>{totals.totalKcal} kcal</strong>
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
              {[
                { label: 'Białko (4 kcal/g)', grams: totals.totalProteinG, kcal: pKcal, pct: pPct, bar: 'bg-[#000080]' },
                { label: 'Tłuszcze (9 kcal/g)', grams: totals.totalFatG, kcal: fKcal, pct: fPct, bar: 'bg-[#806000]' },
                { label: 'Węglowodany (4 kcal/g)', grams: totals.totalCarbsG, kcal: cKcal, pct: cPct, bar: 'bg-[#008080]' },
              ].map((m) => (
                <div key={m.label} className="win95-raised p-2 space-y-1">
                  <div className="flex justify-between">
                    <strong>{m.label}</strong>
                    <span className="font-mono">{m.pct}% kcal</span>
                  </div>
                  <div className="text-[14px] font-mono font-bold text-[#000080]">
                    {m.grams !== null ? `${m.grams.toFixed(1)} g` : '[TBD]'}
                  </div>
                  <div className="text-[10px] text-[#404040] font-mono">
                    {Math.round(m.kcal)} kcal z makro
                  </div>
                  <div className="h-2.5 bg-[#DFDFDF] border border-[#808080] overflow-hidden">
                    <div className={`h-full ${m.bar}`} style={{ width: `${Math.min(100, m.pct)}%` }} />
                  </div>
                </div>
              ))}
            </div>

            <div className="win95-raised p-2 space-y-1">
              <div className="font-bold text-[#000080] border-b border-[#808080] pb-0.5">
                Rozkład energii i masy według kategorii
              </div>
              <table className="erp-table w-full text-[11px]">
                <thead>
                  <tr>
                    <th className="text-left">Kategoria</th>
                    <th className="text-right">Szt.</th>
                    <th className="text-right">Masa (g)</th>
                    <th className="text-right">Energia (kcal)</th>
                    <th className="text-right">Udział kcal</th>
                  </tr>
                </thead>
                <tbody>
                  {ALL_CATEGORIES.map((cat) => {
                    const catItems = activeRation.items.filter((i) => i.category === cat);
                    if (catItems.length === 0) return null;
                    let qty = 0;
                    let weight = 0;
                    let kcal = 0;
                    catItems.forEach((it) => {
                      const p = productsById.get(it.productId);
                      qty += it.quantity;
                      if (p?.packWeightG) weight += p.packWeightG * it.quantity;
                      if (p?.kind === 'FOOD' && p.kcalPerPortion) kcal += p.kcalPerPortion * it.quantity;
                    });
                    const share = totals.totalKcal > 0 ? Math.round((kcal / totals.totalKcal) * 100) : 0;
                    return (
                      <tr key={cat}>
                        <td className="font-semibold">{RATION_CATEGORY_LABELS[cat]}</td>
                        <td className="text-right font-mono">{qty}</td>
                        <td className="text-right font-mono">{Math.round(weight)}</td>
                        <td className="text-right font-mono">{Math.round(kcal)}</td>
                        <td className="text-right font-mono">{share}%</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {(['BREAKFAST', 'LUNCH', 'DINNER', 'SNACK'] as const).map((slot) => {
                const count = activeRation.items.filter((it) => productsById.get(it.productId)?.mealSlot === slot).length;
                const label = slot === 'BREAKFAST' ? 'Śniadanie' : slot === 'LUNCH' ? 'Obiad' : slot === 'DINNER' ? 'Kolacja' : 'Przekąska';
                return (
                  <div key={slot} className="win95-sunken-gray p-1.5 text-center">
                    <div className="text-[10px] text-[#404040]">{label}</div>
                    <div className={`font-mono font-bold text-[12px] ${count > 0 ? 'text-[#006000]' : 'text-[#800000]'}`}>
                      {count} poz.
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {subTab === 'OPTIMIZE' && (
          <div className="flex-1 min-h-0 overflow-auto space-y-2 p-1 win95-sunken bg-white text-[11px]">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
              <div className="win95-raised p-2 space-y-2">
                <div className="font-bold text-[#000080] border-b border-[#808080] pb-0.5 flex items-center justify-between gap-2">
                  <span>Auto-generator zbalansowanego menu (kcal / masa / budżet)</span>
                  <span className="font-mono text-[9px] text-[#404040]">KATALOG: {products.filter((p) => !p.isArchived && p.kind !== 'RATION').length} SKU</span>
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  <span className="text-[10px] text-[#404040] mr-0.5">Presety:</span>
                  {MENU_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleApplyPreset(preset)}
                      className="win95-btn px-1.5 py-0.5 text-[10px] font-mono"
                      title={`${preset.targetKcal} kcal / ${preset.maxWeightG} g / ${preset.maxCostPln} PLN / min. ${preset.minMainDishes} dań gł.`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <label className="space-y-0.5">
                    <span>Cel kcal</span>
                    <input type="number" className="win95-input w-full font-mono" value={optTargetKcal} onChange={(e) => setOptTargetKcal(Number(e.target.value) || 0)} />
                  </label>
                  <label className="space-y-0.5">
                    <span>Maks. masa (g)</span>
                    <input type="number" className="win95-input w-full font-mono" value={optMaxWeightG} onChange={(e) => setOptMaxWeightG(Number(e.target.value) || 0)} />
                  </label>
                  <label className="space-y-0.5">
                    <span>Budżet prod. (PLN)</span>
                    <input type="number" className="win95-input w-full font-mono" value={optMaxCostPln} onChange={(e) => setOptMaxCostPln(Number(e.target.value) || 0)} />
                  </label>
                  <label className="space-y-0.5">
                    <span>Strategia</span>
                    <select
                      className="win95-input w-full"
                      value={optStrategy}
                      onChange={(e) => setOptStrategy(e.target.value as RationOptimizerStrategy)}
                    >
                      {(Object.keys(OPTIMIZER_STRATEGY_LABELS) as RationOptimizerStrategy[]).map((s) => (
                        <option key={s} value={s}>{OPTIMIZER_STRATEGY_LABELS[s]}</option>
                      ))}
                    </select>
                  </label>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-[10px] pt-0.5">
                  <label className="flex items-center gap-1">
                    <span>Min. dań gł.:</span>
                    <input
                      type="number"
                      min={0}
                      max={3}
                      className="win95-input w-12 font-mono text-right"
                      value={optMinMains}
                      onChange={(e) => setOptMinMains(Math.max(0, Math.min(3, Number(e.target.value) || 0)))}
                    />
                  </label>
                  <label className="flex items-center gap-1">
                    <span>Min. trwałość (m):</span>
                    <input
                      type="number"
                      min={0}
                      max={60}
                      className="win95-input w-12 font-mono text-right"
                      value={optMinShelfLife}
                      onChange={(e) => setOptMinShelfLife(Math.max(0, Number(e.target.value) || 0))}
                    />
                  </label>
                  <label className="flex items-center gap-1 cursor-pointer">
                    <input type="checkbox" checked={optRequireFrh} onChange={(e) => setOptRequireFrh(e.target.checked)} />
                    <span>Wymagaj FRH</span>
                  </label>
                  <label className="flex items-center gap-1 cursor-pointer">
                    <input type="checkbox" checked={optRequireAcc} onChange={(e) => setOptRequireAcc(e.target.checked)} />
                    <span>Akcesorium</span>
                  </label>
                  <label className="flex items-center gap-1 cursor-pointer">
                    <input type="checkbox" checked={optRequirePack} onChange={(e) => setOptRequirePack(e.target.checked)} />
                    <span>Opakowanie</span>
                  </label>
                </div>
                {(optLockedIds.length > 0 || optExcludedIds.length > 0) && (
                  <div className="bg-[#EFEFEF] border border-[#808080] px-1.5 py-1 flex flex-wrap items-center gap-1 text-[10px]">
                    {optLockedIds.map((id) => {
                      const p = productsById.get(id);
                      return (
                        <button
                          key={`lock-${id}`}
                          type="button"
                          onClick={() => handleToggleLockSku(id)}
                          className="px-1.5 py-0.5 bg-[#DFF0D8] border border-[#008000] text-[#005000] font-mono inline-flex items-center gap-1 cursor-pointer"
                          title="Kliknij, aby odblokować"
                        >
                          <Lock className="w-2.5 h-2.5" />
                          <span>{p?.sku ?? id}</span>
                          <span>×</span>
                        </button>
                      );
                    })}
                    {optExcludedIds.map((id) => {
                      const p = productsById.get(id);
                      return (
                        <button
                          key={`excl-${id}`}
                          type="button"
                          onClick={() => handleToggleExcludeSku(id)}
                          className="px-1.5 py-0.5 bg-[#F2DEDE] border border-[#800000] text-[#800000] font-mono inline-flex items-center gap-1 cursor-pointer"
                          title="Kliknij, aby przywrócić do puli"
                        >
                          <Ban className="w-2.5 h-2.5" />
                          <span>{p?.sku ?? id}</span>
                          <span>×</span>
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() => {
                        setOptLockedIds([]);
                        setOptExcludedIds([]);
                        setNotice('Wyczyszczono blokady i wykluczenia SKU.');
                      }}
                      className="win95-btn px-1.5 py-0 text-[9px] ml-auto"
                    >
                      Resetuj blokady
                    </button>
                  </div>
                )}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                  <div className="text-[10px] font-mono text-[#303030]">
                    Aktualna: <strong className={totals.totalKcal >= optTargetKcal * 0.92 ? 'text-[#006000]' : 'text-[#800000]'}>{totals.totalKcal} kcal</strong> ·{' '}
                    <strong className={totals.totalWeightG <= optMaxWeightG ? 'text-[#006000]' : 'text-[#800000]'}>{totals.totalWeightG} g</strong> ·{' '}
                    <strong className={totals.totalProductionCostPln <= optMaxCostPln ? 'text-[#006000]' : 'text-[#800000]'}>{totals.totalProductionCostPln.toFixed(2)} PLN</strong>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleRunOptimizer()}
                      className="win95-btn px-2 py-1 text-[11px]"
                    >
                      Generuj ({OPTIMIZER_STRATEGY_LABELS[optStrategy]})
                    </button>
                    <button
                      type="button"
                      onClick={() => handleGenerateVariants()}
                      className="win95-btn-primary px-2.5 py-1 text-[11px]"
                    >
                      <Wand2 className="w-3 h-3" />
                      <span>Wygeneruj 3 warianty menu</span>
                    </button>
                  </div>
                </div>
              </div>

              <div className="win95-raised p-2 space-y-2">
                <div className="font-bold text-[#000080] border-b border-[#808080] pb-0.5">
                  Koszty dodatkowe i marża docelowa
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <label className="space-y-0.5">
                    <span>Opakowanie (PLN)</span>
                    <input
                      type="number"
                      step="0.5"
                      className="win95-input w-full font-mono"
                      value={activeRation.packagingCostPln ?? ''}
                      placeholder="[TBD]"
                      onChange={(e) => updateRationMeta(activeRation.id, { packagingCostPln: e.target.value === '' ? null : Number(e.target.value) })}
                    />
                  </label>
                  <label className="space-y-0.5">
                    <span>Konfekcja (PLN)</span>
                    <input
                      type="number"
                      step="0.5"
                      className="win95-input w-full font-mono"
                      value={activeRation.assemblyCostPln ?? ''}
                      placeholder="[TBD]"
                      onChange={(e) => updateRationMeta(activeRation.id, { assemblyCostPln: e.target.value === '' ? null : Number(e.target.value) })}
                    />
                  </label>
                  <label className="space-y-0.5">
                    <span>Cena netto (PLN)</span>
                    <input
                      type="number"
                      step="1"
                      className="win95-input w-full font-mono"
                      value={activeRation.salePriceNetPln ?? ''}
                      placeholder="[TBD]"
                      onChange={(e) => updateRationMeta(activeRation.id, { salePriceNetPln: e.target.value === '' ? null : Number(e.target.value) })}
                    />
                  </label>
                  <label className="space-y-0.5">
                    <span>VAT (%)</span>
                    <input
                      type="number"
                      className="win95-input w-full font-mono"
                      value={activeRation.vatPercent}
                      onChange={(e) => updateRationMeta(activeRation.id, { vatPercent: Number(e.target.value) || 0 })}
                    />
                  </label>
                </div>
                <div className="bg-[#EFEFEF] border border-[#808080] px-2 py-1 font-mono text-[10px] flex flex-wrap justify-between gap-2">
                  <span>Składniki: <strong>{totals.ingredientsCostPln.toFixed(2)} PLN</strong></span>
                  <span>Razem koszt: <strong>{totals.totalProductionCostPln.toFixed(2)} PLN</strong></span>
                  <span>Marża: <strong>{formatTbd(totals.marginPercent, '%')}</strong></span>
                  <span>Narzut: <strong>{formatTbd(totals.markupPercent, '%')}</strong></span>
                </div>
              </div>
            </div>

            {optVariants.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                {optVariants.map((variant) => {
                  const isSelected = optProposal?.strategy === variant.strategy;
                  return (
                    <button
                      key={variant.strategy}
                      type="button"
                      onClick={() => {
                        setOptProposal(variant);
                        setOptStrategy(variant.strategy);
                      }}
                      className={`text-left p-2 space-y-1 cursor-pointer ${
                        isSelected
                          ? 'bg-[#E6F2FF] border-2 border-[#000080]'
                          : 'win95-raised hover:bg-[#DFDFDF]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <strong className="text-[11px] text-[#000080]">{variant.label}</strong>
                        <span
                          className={`px-1.5 py-0 border font-mono text-[10px] font-bold ${
                            variant.fitScore >= 85
                              ? 'bg-[#DFF0D8] text-[#005000] border-[#008000]'
                              : variant.fitScore >= 65
                              ? 'bg-[#FCF8E3] text-[#7A5900] border-[#B8860B]'
                              : 'bg-[#F2DEDE] text-[#800000] border-[#800000]'
                          }`}
                        >
                          {variant.fitScore}/100
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-1 font-mono text-[10px]">
                        <span className={variant.meetsKcal ? 'text-[#006000] font-bold' : 'text-[#800000] font-bold'}>
                          {variant.totals.totalKcal} kcal
                        </span>
                        <span className={variant.meetsWeight ? 'text-[#006000]' : 'text-[#800000]'}>
                          {variant.totals.totalWeightG} g
                        </span>
                        <span className={variant.meetsBudget ? 'text-[#006000]' : 'text-[#800000]'}>
                          {variant.totals.totalProductionCostPln.toFixed(2)} zł
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-1 text-[10px]">
                        <span className="text-[#404040] font-mono">
                          {variant.items.length} poz. / {variant.totals.piecesCount} szt.
                        </span>
                        <span className={`px-1 border text-[9px] font-bold ${QA_BADGE[variant.qa.status].cls}`}>
                          {variant.qa.status}
                        </span>
                      </div>
                      <div className="text-[9px] font-mono text-[#505050]">
                        B {variant.macro.proteinPct}% · T {variant.macro.fatPct}% · W {variant.macro.carbsPct}%
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {optProposal && (
              <div className="win95-raised p-2 space-y-2 border-2 border-[#000080]">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#808080] pb-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <strong className="text-[#000080]">
                      {optProposal.label} ({optProposal.items.length} poz. / {optProposal.totals.piecesCount} szt.)
                    </strong>
                    <span
                      className={`px-1.5 py-0.5 border font-mono text-[10px] font-bold ${
                        optProposal.fitScore >= 85
                          ? 'bg-[#DFF0D8] text-[#005000] border-[#008000]'
                          : optProposal.fitScore >= 65
                          ? 'bg-[#FCF8E3] text-[#7A5900] border-[#B8860B]'
                          : 'bg-[#F2DEDE] text-[#800000] border-[#800000]'
                      }`}
                    >
                      Dopasowanie: {optProposal.fitScore}/100
                    </span>
                    <span className={`px-1.5 py-0.5 border text-[10px] font-bold ${QA_BADGE[optProposal.qa.status].cls}`}>
                      QA: {QA_BADGE[optProposal.qa.status].label}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleApplyProposalToActive}
                      className="win95-btn-primary px-2 py-0.5 text-[11px]"
                    >
                      Zastosuj do aktywnej racji
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveProposalAsNewRation}
                      className="win95-btn px-2 py-0.5 text-[11px]"
                    >
                      Zapisz jako nową rację [DEMO]
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setOptProposal(null);
                        setOptVariants([]);
                      }}
                      className="win95-btn px-2 py-0.5 text-[11px]"
                    >
                      Ukryj
                    </button>
                  </div>
                </div>

                <div className="bg-[#EFEFEF] border border-[#808080] px-2 py-1 flex flex-wrap gap-3 font-mono text-[10px]">
                  <span>
                    Energia: <strong className={optProposal.meetsKcal ? 'text-[#006000]' : 'text-[#800000]'}>{optProposal.totals.totalKcal} kcal</strong>{' '}
                    ({fmtDelta(optProposal.totals.totalKcal - totals.totalKcal, ' kcal')})
                  </span>
                  <span>
                    Masa: <strong className={optProposal.meetsWeight ? 'text-[#006000]' : 'text-[#800000]'}>{optProposal.totals.totalWeightG} g</strong>{' '}
                    ({fmtDelta(optProposal.totals.totalWeightG - totals.totalWeightG, ' g')})
                  </span>
                  <span>
                    Koszt prod.: <strong className={optProposal.meetsBudget ? 'text-[#006000]' : 'text-[#800000]'}>{optProposal.totals.totalProductionCostPln.toFixed(2)} PLN</strong>{' '}
                    ({fmtDelta(optProposal.totals.totalProductionCostPln - totals.totalProductionCostPln, ' PLN', 2)})
                  </span>
                </div>

                <div className="bg-[#F7F7F7] border border-[#808080] px-2 py-1 space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono">
                    <span className="font-bold text-[#000080]">Bilans makroskładników (z pozycji z danymi):</span>
                    <span>
                      Białko: <strong>{optProposal.macro.proteinG ?? '[TBD]'} g ({optProposal.macro.proteinPct}%)</strong> ·{' '}
                      Tłuszcze: <strong>{optProposal.macro.fatG ?? '[TBD]'} g ({optProposal.macro.fatPct}%)</strong> ·{' '}
                      Węglowodany: <strong>{optProposal.macro.carbsG ?? '[TBD]'} g ({optProposal.macro.carbsPct}%)</strong>
                    </span>
                    <span className="text-[#505050]">
                      pokrycie: {optProposal.macro.coveredFoodCount}/{optProposal.macro.totalFoodCount} poz. spoż.
                    </span>
                  </div>
                  <div className="h-2.5 w-full bg-[#DFDFDF] border border-[#808080] flex overflow-hidden">
                    <div className="bg-[#000080] h-full" style={{ width: `${optProposal.macro.proteinPct}%` }} title={`Białko ${optProposal.macro.proteinPct}%`} />
                    <div className="bg-[#806000] h-full" style={{ width: `${optProposal.macro.fatPct}%` }} title={`Tłuszcze ${optProposal.macro.fatPct}%`} />
                    <div className="bg-[#008080] h-full" style={{ width: `${optProposal.macro.carbsPct}%` }} title={`Węglowodany ${optProposal.macro.carbsPct}%`} />
                  </div>
                </div>

                {optProposal.warnings.length > 0 && (
                  <div className="bg-[#FCF8E3] border border-[#B8860B] px-2 py-1 text-[10px] text-[#7A5900] space-y-0.5">
                    {optProposal.warnings.map((w, idx) => (
                      <div key={idx}>• {w}</div>
                    ))}
                  </div>
                )}

                <div className="overflow-auto max-h-[280px] win95-sunken bg-white">
                  <table className="erp-table w-full text-[11px]">
                    <thead className="sticky top-0 z-10">
                      <tr>
                        <th className="text-left">SKU</th>
                        <th className="text-left">Rola w menu</th>
                        <th className="text-left">Nazwa</th>
                        <th className="text-right">Szt.</th>
                        <th className="text-right">Masa (g)</th>
                        <th className="text-right">kcal</th>
                        <th className="text-right">Cena PLN</th>
                        <th className="text-left">Powód doboru</th>
                        <th className="text-center">Blok. / Wykl.</th>
                      </tr>
                    </thead>
                    <tbody>
                      {optProposal.items.map((it) => {
                        const isLocked = optLockedIds.includes(it.productId);
                        const isExcluded = optExcludedIds.includes(it.productId);
                        return (
                          <tr key={it.productId} className={isLocked ? 'bg-[#DFF0D8]/50' : isExcluded ? 'bg-[#F2DEDE]/50 line-through' : ''}>
                            <td className="font-mono font-bold whitespace-nowrap">{it.sku}</td>
                            <td className="text-[10px] whitespace-nowrap font-semibold text-[#000080]">
                              {MENU_SLOT_LABELS[it.menuSlot]}
                            </td>
                            <td>{it.name}</td>
                            <td className="text-right font-mono font-bold">{it.quantity}</td>
                            <td className="text-right font-mono">{it.unitWeightG !== null ? it.unitWeightG * it.quantity : '[TBD]'}</td>
                            <td className="text-right font-mono">{it.unitKcal !== null ? it.unitKcal * it.quantity : '[TBD]'}</td>
                            <td className="text-right font-mono">{it.unitPricePln !== null ? (it.unitPricePln * it.quantity).toFixed(2) : '[TBD]'}</td>
                            <td className="text-[10px] text-[#404040]">{it.reason}</td>
                            <td className="text-center whitespace-nowrap">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleToggleLockSku(it.productId)}
                                  className="win95-btn px-1 py-0 text-[10px]"
                                  title={isLocked ? 'Odblokuj pozycję' : 'Zablokuj pozycję w menu'}
                                >
                                  {isLocked ? (
                                    <Lock className="w-3 h-3 text-[#006000]" />
                                  ) : (
                                    <Unlock className="w-3 h-3 text-[#505050]" />
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleToggleExcludeSku(it.productId)}
                                  className="win95-btn px-1 py-0 text-[10px]"
                                  title={isExcluded ? 'Przywróć do puli' : 'Wyklucz z kolejnej generacji'}
                                >
                                  <Ban className="w-3 h-3 text-[#800000]" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <div className="win95-raised p-2 space-y-1">
              <div className="font-bold text-[#000080] border-b border-[#808080] pb-0.5">
                Ranking efektywności energetycznej i kosztowej składników (kcal / PLN)
              </div>
              <table className="erp-table w-full text-[11px]">
                <thead>
                  <tr>
                    <th className="text-left">SKU</th>
                    <th className="text-left">Nazwa</th>
                    <th className="text-right">Szt.</th>
                    <th className="text-right">Masa (g)</th>
                    <th className="text-right">kcal</th>
                    <th className="text-right">Cena PLN</th>
                    <th className="text-right">kcal / PLN</th>
                    <th className="text-right">kcal / 100g</th>
                    <th className="text-right">PLN / 100g</th>
                  </tr>
                </thead>
                <tbody>
                  {efficiencyRows.map((row) => (
                    <tr key={row.itemId}>
                      <td className="font-mono">{row.sku}</td>
                      <td>{row.name}</td>
                      <td className="text-right font-mono">{row.qty}</td>
                      <td className="text-right font-mono">{row.weight ?? '[TBD]'}</td>
                      <td className="text-right font-mono">{row.isFood ? (row.kcal ?? '[TBD]') : 'N/D'}</td>
                      <td className="text-right font-mono">{row.price !== null ? row.price.toFixed(2) : '[TBD]'}</td>
                      <td className="text-right font-mono font-bold text-[#000080]">
                        {row.kcalPerPln !== null ? row.kcalPerPln.toFixed(1) : '—'}
                      </td>
                      <td className="text-right font-mono">{row.kcalPer100g !== null ? Math.round(row.kcalPer100g) : '—'}</td>
                      <td className="text-right font-mono">{row.plnPer100g !== null ? row.plnPer100g.toFixed(2) : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {subTab === 'COMPARE' && (
          <div className="flex-1 min-h-0 flex flex-col gap-1.5 overflow-auto p-1 win95-sunken bg-white">
            <div className="flex flex-wrap items-center gap-2 bg-[#C0C0C0] p-1.5 border border-[#808080] text-[11px]">
              <label className="flex items-center gap-1">
                <strong>Strona A:</strong>
                <select value={compareLeftKey} onChange={(e) => setCompareLeftKey(e.target.value)} className="win95-input text-[11px]">
                  <option value="LIVE">{activeRation.code} — Aktualna ({activeRation.version})</option>
                  {rations.map((r) => (
                    <option key={r.id} value={`RATION:${r.id}`}>{r.code} — {r.name}</option>
                  ))}
                  {activeRation.versions.map((v) => (
                    <option key={v.version} value={v.version}>Snapshot {v.version}</option>
                  ))}
                </select>
              </label>
              <label className="flex items-center gap-1">
                <strong>Strona B:</strong>
                <select value={compareRightKey} onChange={(e) => setCompareRightKey(e.target.value)} className="win95-input text-[11px]">
                  <option value="LIVE">{activeRation.code} — Aktualna ({activeRation.version})</option>
                  {rations.map((r) => (
                    <option key={r.id} value={`RATION:${r.id}`}>{r.code} — {r.name}</option>
                  ))}
                  {activeRation.versions.map((v) => (
                    <option key={v.version} value={v.version}>Snapshot {v.version}</option>
                  ))}
                </select>
              </label>
            </div>

            {compareDiff && (
              <div className="bg-[#EFEFEF] border border-[#808080] px-2 py-1 flex flex-wrap items-center gap-3 text-[11px] font-mono">
                <strong className="text-[#000080]">Różnica (B − A):</strong>
                <span>Poz.: <strong>{fmtDelta(compareDiff.dPositions)}</strong></span>
                <span>Szt.: <strong>{fmtDelta(compareDiff.dPieces)}</strong></span>
                <span>Masa: <strong>{fmtDelta(compareDiff.dWeightG, ' g')}</strong></span>
                <span>Energia: <strong>{fmtDelta(compareDiff.dKcal, ' kcal')}</strong></span>
                <span>Koszt prod.: <strong>{fmtDelta(compareDiff.dCost, ' PLN', 2)}</strong></span>
              </div>
            )}

            {leftSide && rightSide ? (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
                {[leftSide, rightSide].map((side, i) => {
                  const otherMap = i === 0 ? compareDiff?.mapB : compareDiff?.mapA;
                  return (
                    <div key={i} className="border border-[#808080]">
                      <div className="bg-[#000080] text-white px-2 py-1 text-[11px] font-bold">
                        {i === 0 ? 'A: ' : 'B: '}{side.label}
                      </div>
                      <div className="bg-[#EFEFEF] px-2 py-1 grid grid-cols-2 sm:grid-cols-3 gap-1 text-[11px] border-b border-[#808080] font-mono">
                        <div>Poz.: <strong>{side.summary.positions}</strong></div>
                        <div>Szt.: <strong>{side.summary.pieces}</strong></div>
                        <div>Masa: <strong>{side.summary.weightG} g</strong></div>
                        <div>Energia: <strong>{side.summary.kcal} kcal</strong></div>
                        <div className="col-span-2">Koszt prod.: <strong>{side.summary.cost.toFixed(2)} PLN</strong></div>
                      </div>
                      <table className="erp-table w-full text-[11px]">
                        <thead>
                          <tr>
                            <th className="text-left">SKU</th>
                            <th className="text-left">Produkt</th>
                            <th className="text-right">Szt.</th>
                            <th className="text-right">Cena</th>
                            <th className="text-left">Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {side.items.map((it, idx) => {
                            const otherQty = otherMap?.get(it.sku);
                            const diffTag =
                              otherQty === undefined
                                ? i === 0 ? 'TYLKO A' : 'TYLKO B'
                                : otherQty !== it.qty
                                ? `≠ (${otherQty})`
                                : 'OK';
                            return (
                              <tr key={idx} className={otherQty === undefined ? 'bg-[#FCF8E3]' : otherQty !== it.qty ? 'bg-[#E6F2FF]' : ''}>
                                <td className="font-mono">{it.sku}</td>
                                <td>{it.name}</td>
                                <td className="text-right font-mono">{it.qty}</td>
                                <td className="text-right font-mono">{formatMoneyTbd(it.price)}</td>
                                <td className="font-mono text-[10px]">{diffTag}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="p-4 text-[12px] text-[#606060]">
                Wybierz dwie wersje lub dwie racje, aby porównać je obok siebie.
              </div>
            )}
          </div>
        )}

        {subTab === 'QA_RULES' && ruleDraft && (
          <div className="flex-1 min-h-0 overflow-auto grid grid-cols-1 lg:grid-cols-2 gap-2">
            {/* Diagnostics */}
            <div className="win95-sunken bg-white p-2 space-y-2 text-[11px]">
              <div className="flex items-center justify-between border-b border-[#808080] pb-1">
                <strong className="text-[12px] text-[#000080]">Wynik kontroli jakości (QA)</strong>
                <span className={`px-2 py-0.5 border font-bold ${QA_BADGE[qa.status].cls}`}>
                  {QA_BADGE[qa.status].label}
                </span>
              </div>
              <div>Kompletność składników: <strong>{qa.completenessPercent}%</strong></div>
              {qa.issues.length === 0 ? (
                <div className="p-2 bg-[#DFF0D8] border border-[#008000] text-[#005000]">
                  Racja spełnia wszystkie aktywne reguły jakościowe.
                </div>
              ) : (
                <ul className="space-y-1">
                  {qa.issues.map((iss, idx) => (
                    <li
                      key={idx}
                      className={`p-1.5 border ${
                        iss.severity === 'ERROR'
                          ? 'bg-[#F2DEDE] border-[#800000] text-[#800000]'
                          : 'bg-[#FCF8E3] border-[#B8860B] text-[#7A5900]'
                      }`}
                    >
                      <strong>[{iss.severity === 'ERROR' ? 'BŁĄD' : 'UWAGA'}]</strong> {iss.message}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Editable rules */}
            <div className="win95-sunken bg-[#EFEFEF] p-2.5 space-y-2 text-[11px]">
              <div className="font-bold text-[12px] text-[#000080] border-b border-[#808080] pb-1">
                Edytowalne reguły profilu: {ruleDraft.label}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-0.5">
                  <span>Min. liczba pozycji</span>
                  <input
                    type="number"
                    className="win95-input w-full font-mono"
                    value={ruleDraft.minPositions}
                    onChange={(e) => setRuleDraft({ ...ruleDraft, minPositions: Number(e.target.value) || 0 })}
                  />
                </label>
                <label className="space-y-0.5">
                  <span>Min. kalorie (kcal, puste = brak)</span>
                  <input
                    type="number"
                    className="win95-input w-full font-mono"
                    value={ruleDraft.minKcal ?? ''}
                    onChange={(e) =>
                      setRuleDraft({
                        ...ruleDraft,
                        minKcal: e.target.value === '' ? null : Number(e.target.value),
                      })
                    }
                  />
                </label>
                <label className="space-y-0.5">
                  <span>Maks. masa (g, puste = brak)</span>
                  <input
                    type="number"
                    className="win95-input w-full font-mono"
                    value={ruleDraft.maxWeightG ?? ''}
                    onChange={(e) =>
                      setRuleDraft({
                        ...ruleDraft,
                        maxWeightG: e.target.value === '' ? null : Number(e.target.value),
                      })
                    }
                  />
                </label>
                <label className="space-y-0.5">
                  <span>Min. trwałość (mies.)</span>
                  <input
                    type="number"
                    className="win95-input w-full font-mono"
                    value={ruleDraft.minShelfLifeMonths}
                    onChange={(e) =>
                      setRuleDraft({ ...ruleDraft, minShelfLifeMonths: Number(e.target.value) || 0 })
                    }
                  />
                </label>
                <label className="space-y-0.5">
                  <span>Min. liczba dań głównych</span>
                  <input
                    type="number"
                    className="win95-input w-full font-mono"
                    value={ruleDraft.minMainDishes}
                    onChange={(e) => setRuleDraft({ ...ruleDraft, minMainDishes: Number(e.target.value) || 0 })}
                  />
                </label>
              </div>
              <div className="space-y-1 pt-1">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={ruleDraft.requireFrh}
                    onChange={(e) => setRuleDraft({ ...ruleDraft, requireFrh: e.target.checked })}
                  />
                  <span>Wymagany podgrzewacz bezpłomieniowy FRH</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={ruleDraft.requireBreakfastAndLunch}
                    onChange={(e) =>
                      setRuleDraft({ ...ruleDraft, requireBreakfastAndLunch: e.target.checked })
                    }
                  />
                  <span>Wymagane oznaczenie śniadania i obiadu</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={ruleDraft.requireUtilityAccessory}
                    onChange={(e) =>
                      setRuleDraft({ ...ruleDraft, requireUtilityAccessory: e.target.checked })
                    }
                  />
                  <span>Wymagany dodatek użytkowy / akcesorium</span>
                </label>
              </div>
              <div className="pt-1 flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    updateRationRules(activeRation.id, ruleDraft);
                    setNotice('Zapisano zaktualizowane reguły QA.');
                  }}
                  className="win95-btn-primary px-3 py-1 text-[11px]"
                >
                  Zapisz reguły QA
                </button>
              </div>
            </div>
          </div>
        )}

        {subTab === 'PICKING' && (
          <div className="flex-1 min-h-0 overflow-auto win95-sunken bg-white p-3 space-y-2 text-[11px]">
            <div className="flex items-center justify-between border-b-2 border-[#000080] pb-1.5">
              <div>
                <h3 className="text-[14px] font-bold text-[#000080]">
                  LISTA KOMPLETACYJNA — {activeRation.name} ({activeRation.code})
                </h3>
                <div>Wersja: {activeRation.version} | Pozycje: {totals.positionsCount} | Sztuki: {totals.piecesCount} | Masa: {totals.totalWeightG} g</div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={exportPickingCsv}
                  className="win95-btn px-2.5 py-1 text-[11px]"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Eksport CSV</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="win95-btn px-2.5 py-1 text-[11px]"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Drukuj</span>
                </button>
              </div>
            </div>
            <table className="erp-table w-full text-[11px]">
              <thead>
                <tr>
                  <th className="w-8">OK</th>
                  <th className="text-left">SKU</th>
                  <th className="text-left">Kategoria</th>
                  <th className="text-left">Nazwa składnika</th>
                  <th className="text-right">Ilość</th>
                  <th className="text-right">Masa jedn.</th>
                  <th className="text-left">Dostawca</th>
                </tr>
              </thead>
              <tbody>
                {activeRation.items.map((it) => {
                  const p = productsById.get(it.productId);
                  return (
                    <tr key={it.id}>
                      <td className="text-center font-mono">[ ]</td>
                      <td className="font-mono font-bold">{p?.sku ?? it.productId}</td>
                      <td>{RATION_CATEGORY_LABELS[it.category]}</td>
                      <td>{p?.name ?? '[Brak produktu]'}</td>
                      <td className="text-right font-mono font-bold">{it.quantity}</td>
                      <td className="text-right font-mono">{formatTbd(p?.packWeightG, ' g')}</td>
                      <td>{formatTbd(p?.supplier)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {subTab === 'VERSIONS' && (
          <div className="flex-1 min-h-0 overflow-auto win95-sunken bg-white p-2 space-y-2 text-[11px]">
            {activeRation.versions.length === 0 ? (
              <div className="p-4 text-[#606060]">
                Brak zapisanych snapshotów wersji. Kliknij <strong>„Zapisz wersję”</strong>, aby utworzyć niemutowalny zapis aktualnej konfiguracji.
              </div>
            ) : (
              <table className="erp-table w-full text-[11px]">
                <thead>
                  <tr>
                    <th className="text-left">Wersja</th>
                    <th className="text-left">Data</th>
                    <th className="text-left">Autor</th>
                    <th className="text-right">Poz. / Szt.</th>
                    <th className="text-right">Masa (g)</th>
                    <th className="text-right">kcal</th>
                    <th className="text-right">Koszt prod.</th>
                    <th className="text-left">Notatka</th>
                    <th className="text-center">Akcje</th>
                  </tr>
                </thead>
                <tbody>
                  {activeRation.versions.map((v) => (
                    <tr key={v.version}>
                      <td className="font-mono font-bold">{v.version}</td>
                      <td className="font-mono">{v.createdAt}</td>
                      <td>{v.createdBy}</td>
                      <td className="text-right font-mono">
                        {v.summary.positionsCount} / {v.summary.piecesCount}
                      </td>
                      <td className="text-right font-mono">{v.summary.totalWeightG} g</td>
                      <td className="text-right font-mono">{v.summary.totalKcal}</td>
                      <td className="text-right font-mono">
                        {formatMoneyTbd(v.summary.totalProductionCostPln)}
                      </td>
                      <td>{v.note || '—'}</td>
                      <td className="text-center">
                        <button
                          type="button"
                          disabled={v.items.length === 0}
                          onClick={() => {
                            const ok = restoreRationVersion(activeRation.id, v.version);
                            if (ok) setNotice(`Przywrócono skład z wersji ${v.version}.`);
                          }}
                          className="win95-btn px-1.5 py-0.5 text-[10px]"
                          title={v.items.length === 0 ? 'Brak zapisanych pozycji w snapshotcie' : 'Przywróć ten skład'}
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Przywróć</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </div>

      {/* CLEAN PRIMARY 4-METRIC FOOTER + EXPANDABLE 16-METRIC PANEL */}
      <div className="win95-raised p-1.5 shrink-0 space-y-1.5">
        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          <div className="win95-sunken-gray px-2.5 py-1 flex items-center gap-2">
            <span className="text-[#404040]">Skład:</span>
            <strong className="font-mono">{totals.positionsCount} poz. / {totals.piecesCount} szt.</strong>
          </div>
          <div className="win95-sunken-gray px-2.5 py-1 flex items-center gap-2">
            <span className="text-[#404040]">Energia:</span>
            <strong className="font-mono">{totals.totalKcal} kcal</strong>
          </div>
          <div className="win95-sunken-gray px-2.5 py-1 flex items-center gap-2">
            <span className="text-[#404040]">Masa całk.:</span>
            <strong className="font-mono">{totals.totalWeightG} g</strong>
          </div>
          <div className="win95-sunken-gray px-2.5 py-1 flex items-center gap-2">
            <span className="text-[#404040]">Koszt prod.:</span>
            <strong className="font-mono text-[#000080]">
              {totals.totalProductionCostPln.toFixed(2)} PLN
              {totals.foreignCurrencyItems.length > 0 && (
                <span className="text-[#7A5900] ml-1" title="Pozycja w walucie obcej nie jest wliczana do sumy PLN">
                  + {totals.foreignCurrencyItems.map((x) => x.label).join(', ')}*
                </span>
              )}
            </strong>
          </div>
          <div className="win95-sunken-gray px-2.5 py-1 flex items-center gap-2">
            <span className="text-[#404040]">Marża:</span>
            <strong className="font-mono">{formatTbd(totals.marginPercent, '%')}</strong>
          </div>
          <button
            type="button"
            onClick={() => setShowAllMetrics((v) => !v)}
            className="win95-btn px-2.5 py-1 text-[11px] ml-auto"
          >
            {showAllMetrics ? 'Zwiń szczegóły (16)' : 'Wszystkie wskaźniki (16)'}
          </button>
        </div>

        {showAllMetrics && (
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-1 text-[10px] pt-1 border-t border-[#808080]">
            <div className="win95-sunken-gray px-1.5 py-0.5">
              <div className="text-[#404040]">1. Pozycje</div>
              <div className="font-mono font-bold">{totals.positionsCount}</div>
            </div>
            <div className="win95-sunken-gray px-1.5 py-0.5">
              <div className="text-[#404040]">2. Sztuki</div>
              <div className="font-mono font-bold">{totals.piecesCount}</div>
            </div>
            <div className="win95-sunken-gray px-1.5 py-0.5">
              <div className="text-[#404040]">3. Masa żywn.</div>
              <div className="font-mono font-bold">{totals.foodNetWeightG} g</div>
            </div>
            <div className="win95-sunken-gray px-1.5 py-0.5">
              <div className="text-[#404040]">4. Masa całk.</div>
              <div className="font-mono font-bold">{totals.totalWeightG} g</div>
            </div>
            <div className="win95-sunken-gray px-1.5 py-0.5">
              <div className="text-[#404040]">5. kcal</div>
              <div className="font-mono font-bold">{totals.totalKcal}</div>
            </div>
            <div className="win95-sunken-gray px-1.5 py-0.5">
              <div className="text-[#404040]">6. Białko</div>
              <div className="font-mono font-bold">{formatTbd(totals.totalProteinG, ' g')}</div>
            </div>
            <div className="win95-sunken-gray px-1.5 py-0.5">
              <div className="text-[#404040]">7. Tłuszcz</div>
              <div className="font-mono font-bold">{formatTbd(totals.totalFatG, ' g')}</div>
            </div>
            <div className="win95-sunken-gray px-1.5 py-0.5">
              <div className="text-[#404040]">8. Węglow.</div>
              <div className="font-mono font-bold">{formatTbd(totals.totalCarbsG, ' g')}</div>
            </div>
            <div className="win95-sunken-gray px-1.5 py-0.5">
              <div className="text-[#404040]">9. Składniki</div>
              <div className="font-mono font-bold">{totals.ingredientsCostPln.toFixed(2)} PLN</div>
            </div>
            <div className="win95-sunken-gray px-1.5 py-0.5">
              <div className="text-[#404040]">10. Opakowanie</div>
              <div className="font-mono font-bold">{totals.packagingCostPln.toFixed(2)} PLN</div>
            </div>
            <div className="win95-sunken-gray px-1.5 py-0.5">
              <div className="text-[#404040]">11. Konfekcja</div>
              <div className="font-mono font-bold">{totals.assemblyCostPln.toFixed(2)} PLN</div>
            </div>
            <div className="win95-sunken-gray px-1.5 py-0.5">
              <div className="text-[#404040]">12. Koszt prod.</div>
              <div className="font-mono font-bold text-[#000080]">{totals.totalProductionCostPln.toFixed(2)} PLN</div>
            </div>
            <div className="win95-sunken-gray px-1.5 py-0.5">
              <div className="text-[#404040]">13. Cena netto</div>
              <div className="font-mono font-bold">
                <input
                  type="number"
                  step="0.5"
                  value={activeRation.salePriceNetPln ?? ''}
                  placeholder="[TBD]"
                  onChange={(e) =>
                    updateRationMeta(activeRation.id, {
                      salePriceNetPln: e.target.value === '' ? null : Number(e.target.value),
                    })
                  }
                  className="w-full bg-white border border-[#808080] px-1 py-0 text-[10px] font-mono"
                />
              </div>
            </div>
            <div className="win95-sunken-gray px-1.5 py-0.5">
              <div className="text-[#404040]">14. Marża</div>
              <div className="font-mono font-bold">{formatTbd(totals.marginPercent, '%')}</div>
            </div>
            <div className="win95-sunken-gray px-1.5 py-0.5">
              <div className="text-[#404040]">15. Narzut</div>
              <div className="font-mono font-bold">{formatTbd(totals.markupPercent, '%')}</div>
            </div>
            <div className="win95-sunken-gray px-1.5 py-0.5">
              <div className="text-[#404040]">16. Min. trwałość</div>
              <div className="font-mono font-bold">{formatTbd(totals.minShelfLifeMonths, ' m.')}</div>
            </div>
          </div>
        )}
      </div>

      {/* Save Version Snapshot Modal */}
      {saveModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-3">
          <div className="win95-window bg-[#C0C0C0] w-full max-w-[400px]">
            <div className="win95-titlebar px-2 py-1 text-[12px] font-bold">
              Zapisz niemutowalną wersję racji
            </div>
            <div className="p-3 space-y-2 text-[11px]">
              <label className="block space-y-0.5">
                <strong>Oznaczenie wersji</strong>
                <input
                  className="win95-input w-full font-mono"
                  value={versionLabel}
                  onChange={(e) => setVersionLabel(e.target.value)}
                  placeholder="np. v1.1"
                />
              </label>
              <label className="block space-y-0.5">
                <strong>Notatka zmian</strong>
                <textarea
                  rows={3}
                  className="win95-input w-full"
                  value={versionNote}
                  onChange={(e) => setVersionNote(e.target.value)}
                  placeholder="Opis zmian względem poprzedniej wersji..."
                />
              </label>
              <div className="flex justify-end gap-1.5 pt-1 border-t border-[#808080]">
                <button
                  type="button"
                  onClick={() => setSaveModalOpen(false)}
                  className="win95-btn px-3 py-1"
                >
                  Anuluj
                </button>
                <button
                  type="button"
                  disabled={!versionLabel.trim()}
                  onClick={() => {
                    saveRationVersion(activeRation.id, versionLabel.trim(), versionNote.trim(), 'Operator');
                    setSaveModalOpen(false);
                    setVersionNote('');
                    setNotice(`Zapisano snapshot wersji ${versionLabel.trim()}.`);
                  }}
                  className="win95-btn-primary px-3 py-1"
                >
                  Zapisz snapshot
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Create Ration Modal */}
      {createModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-3">
          <div className="win95-window bg-[#C0C0C0] w-full max-w-[420px]">
            <div className="win95-titlebar px-2 py-1 text-[12px] font-bold">
              Nowa racja demonstracyjna [DEMO]
            </div>
            <div className="p-3 space-y-2 text-[11px]">
              <div className="bg-[#FCF8E3] border border-[#B8860B] px-2 py-1 text-[10px] text-[#7A5900]">
                Racja zostanie zapisana lokalnie w pamięci przeglądarki (<code>localStorage</code>). Docelowa synchronizacja: Supabase <code>milvita_erp</code>.
              </div>
              <label className="block space-y-0.5">
                <strong>Kod racji</strong>
                <input
                  className="win95-input w-full font-mono"
                  value={newRationCode}
                  onChange={(e) => setNewRationCode(e.target.value)}
                  placeholder="np. DEMO-R2"
                />
              </label>
              <label className="block space-y-0.5">
                <strong>Nazwa racji</strong>
                <input
                  className="win95-input w-full"
                  value={newRationName}
                  onChange={(e) => setNewRationName(e.target.value)}
                  placeholder="np. MILVITA PATROL [DEMO]"
                />
              </label>
              <label className="block space-y-0.5">
                <strong>Profil reguł QA</strong>
                <select
                  className="win95-input w-full"
                  value={newRationProfile}
                  onChange={(e) => setNewRationProfile(e.target.value as RationRecord['profile'])}
                >
                  <option value="LIGHT_12H">LIGHT 12H</option>
                  <option value="PREMIUM">PREMIUM 24H [DEMO]</option>
                  <option value="CUSTOM">Własny (CUSTOM)</option>
                </select>
              </label>
              <div className="flex justify-end gap-1.5 pt-1 border-t border-[#808080]">
                <button type="button" onClick={() => setCreateModalOpen(false)} className="win95-btn px-3 py-1">
                  Anuluj
                </button>
                <button
                  type="button"
                  disabled={!newRationName.trim()}
                  onClick={() => {
                    const created = createRation({
                      name: newRationName,
                      code: newRationCode,
                      profile: newRationProfile,
                    });
                    setCreateModalOpen(false);
                    setNotice(`Utworzono rację ${created.code} [DEMO].`);
                  }}
                  className="win95-btn-primary px-3 py-1"
                >
                  Utwórz rację
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Delete Ration Confirm Modal */}
      {deleteConfirmOpen && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-3">
          <div className="win95-window bg-[#C0C0C0] w-full max-w-[380px]">
            <div className="win95-titlebar px-2 py-1 text-[12px] font-bold">
              Potwierdzenie usunięcia racji
            </div>
            <div className="p-3 space-y-2 text-[11px]">
              <p>
                Czy na pewno chcesz usunąć rację <strong>{activeRation.code} — {activeRation.name}</strong>? Operację można cofnąć przyciskiem Cofnij.
              </p>
              <div className="flex justify-end gap-1.5 pt-1 border-t border-[#808080]">
                <button type="button" onClick={() => setDeleteConfirmOpen(false)} className="win95-btn px-3 py-1">
                  Anuluj
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const removedCode = activeRation.code;
                    deleteRation(activeRation.id);
                    setDeleteConfirmOpen(false);
                    setNotice(`Usunięto rację ${removedCode}.`);
                  }}
                  className="win95-btn-primary px-3 py-1"
                >
                  Usuń rację
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
