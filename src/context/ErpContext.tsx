import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_ERP_EXPANDED,
  DEFAULT_ERP_FAVORITES,
  ERP_NODE_BY_ID,
  ERP_SECTION_BY_NODE_ID,
  ERP_TREE_SECTIONS,
  type ErpFilterPreset,
  type ErpTreeNode,
} from '../config/erpTree';
import {
  AIRTABLE_DATA_VERSION,
  AIRTABLE_LIGHT12H_PRODUCTS,
  AIRTABLE_LIGHT12H_RATION,
} from '../data/airtableMilvitaData';
import {
  AIRTABLE_CONFIGURATOR_PRODUCTS,
  AIRTABLE_FOLDER_VERSION,
  AIRTABLE_LIGHT12H_ENRICHMENT,
} from '../data/airtableFolderData';
import { DEMO_PREMIUM_RATION, RATION_DEFAULT_RULES } from '../data/rationLabDemoData';
import type {
  ErpAuditLogEntry,
  ErpStatusMetrics,
  InspectorRecord,
  InventoryEntry,
  InventoryMovement,
  InventoryMovementType,
  ProductKind,
  ProductionOrder,
  ProductionOrderLine,
  ProductionOrderStatus,
  RationIngredientCategory,
  RationItem,
  RationRecord,
  RationRuleSet,
  RationVersionSnapshot,
  SkuProduct,
  ToolbarCapabilities,
} from '../types/erp';
import { computeRationTotals } from '../utils/erpCalculations';

const STORAGE_KEYS = {
  PRODUCTS: 'milvita_erp_v2_products',
  RATIONS: 'milvita_erp_v2_rations',
  INVENTORY: 'milvita_erp_v2_inventory',
  MOVEMENTS: 'milvita_erp_v2_movements',
  PRODUCTION_ORDERS: 'milvita_erp_v2_production_orders',
  AUDIT: 'milvita_erp_v2_audit',
  FAVORITES: 'milvita_erp_v2_favorites',
  EXPANDED: 'milvita_erp_v2_expanded',
  SIDEBAR_WIDTH: 'milvita_erp_v2_sidebar_width',
  ACTIVE_NODE: 'milvita_erp_v2_active_node',
  INSPECTOR_OPEN: 'milvita_erp_v2_inspector_open',
  DATA_VERSION: 'milvita_erp_v2_data_version',
};

function nowIso(): string {
  return new Date().toISOString().replace('T', ' ').slice(0, 19);
}

const EFFECTIVE_DATA_VERSION = `${AIRTABLE_DATA_VERSION}__${AIRTABLE_FOLDER_VERSION}`;

function cloneAirtableProducts(): SkuProduct[] {
  const light = AIRTABLE_LIGHT12H_PRODUCTS.map((p) => {
    const enrichment = p.rationLineCode
      ? AIRTABLE_LIGHT12H_ENRICHMENT[p.rationLineCode]
      : undefined;
    const notesExtras: string[] = [];
    if (enrichment?.copyStatus && !p.notes.includes(enrichment.copyStatus)) {
      notesExtras.push(`Status kopii L12H: ${enrichment.copyStatus}`);
    }
    if (enrichment?.copyNotes && !p.notes.includes(enrichment.copyNotes.slice(0, 40))) {
      notesExtras.push(enrichment.copyNotes);
    }
    return {
      ...p,
      manufacturerUrl: p.manufacturerUrl ?? enrichment?.manufacturerUrl ?? null,
      supplier: p.supplier ?? enrichment?.supplierCandidate ?? null,
      notes: notesExtras.length > 0 ? [p.notes, ...notesExtras].filter(Boolean).join(' | ') : p.notes,
      changeHistory: [...p.changeHistory],
    };
  });
  const cfg = AIRTABLE_CONFIGURATOR_PRODUCTS.map((p) => ({
    ...p,
    changeHistory: [...p.changeHistory],
  }));
  return [...light, ...cfg];
}

function cloneAirtableRation(): RationRecord {
  return {
    ...AIRTABLE_LIGHT12H_RATION,
    dataOrigin: AIRTABLE_LIGHT12H_RATION.dataOrigin ?? 'AIRTABLE_CSV',
    items: AIRTABLE_LIGHT12H_RATION.items.map((it) => ({ ...it })),
    versions: [...AIRTABLE_LIGHT12H_RATION.versions],
    rules: {
      ...AIRTABLE_LIGHT12H_RATION.rules,
      requiredCategories: [...AIRTABLE_LIGHT12H_RATION.rules.requiredCategories],
    },
  };
}

function cloneDemoPremiumRation(): RationRecord {
  return {
    ...DEMO_PREMIUM_RATION,
    items: DEMO_PREMIUM_RATION.items.map((it) => ({ ...it })),
    versions: DEMO_PREMIUM_RATION.versions.map((v) => ({
      ...v,
      items: v.items.map((vi) => ({ ...vi })),
      summary: { ...v.summary },
    })),
    rules: {
      ...DEMO_PREMIUM_RATION.rules,
      requiredCategories: [...DEMO_PREMIUM_RATION.rules.requiredCategories],
    },
  };
}

function buildDemoInventory(products: SkuProduct[]): InventoryEntry[] {
  const ts = nowIso();
  const baseDate = new Date();
  return products
    .filter((p) => !p.isArchived && p.kind !== 'RATION')
    .slice(0, 20)
    .map((p, idx) => {
      const monthsAhead = p.shelfLifeMonths ?? 24;
      const exp = new Date(baseDate.getFullYear(), baseDate.getMonth() + Math.min(monthsAhead, 36), 15);
      const onHand = idx % 5 === 0 ? 12 : 40 + (idx * 7) % 120;
      const minAlert = idx % 5 === 0 ? 25 : 20;
      return {
        productId: p.id,
        onHandQty: onHand,
        reservedQty: idx < 3 ? 5 : 0,
        minAlertQty: minAlert,
        location: `REG-A${String((idx % 4) + 1).padStart(2, '0')}-${String(idx + 1).padStart(2, '0')}`,
        batchCode: `LOT-DEMO-26-${String(idx + 1).padStart(3, '0')}`,
        expiryDate: p.kind === 'FOOD' ? exp.toISOString().slice(0, 10) : null,
        updatedAt: ts,
      };
    });
}

function buildDemoProductionOrders(rations: RationRecord[], products: SkuProduct[]): ProductionOrder[] {
  const r = rations[0];
  if (!r) return [];
  const pMap = new Map(products.map((p) => [p.id, p]));
  const lines: ProductionOrderLine[] = r.items.slice(0, 8).map((it) => {
    const p = pMap.get(it.productId);
    const req = it.quantity * 50;
    const moq = p?.moq && p.moq > 0 ? p.moq : 1;
    return {
      productId: it.productId,
      sku: p?.sku ?? it.productId,
      name: p?.name ?? '[Brak produktu]',
      requiredQty: req,
      moqQty: Math.ceil(req / moq) * moq,
      unitCostPln: p ? (p.rationComponentPricePln ?? p.unitPricePln) : null,
    };
  });
  const ts = nowIso();
  return [
    {
      id: 'po-demo-001',
      orderNumber: 'ZP-2026-001',
      rationId: r.id,
      rationCode: r.code,
      rationName: r.name,
      batchCode: 'BATCH-L12H-2601-DEMO',
      batchSize: 50,
      status: 'PLANNED',
      plannedDate: new Date().toISOString().slice(0, 10),
      completedAt: null,
      unitCostNetPln: 52.4,
      totalCostNetPln: 2620,
      totalCashOutflowNetPln: 2890,
      salePriceNetPln: r.salePriceNetPln ?? 79,
      wastePercent: 2,
      packagingPerUnitPln: 4.5,
      laborPerUnitPln: 3.2,
      transportTotalPln: 350,
      notes: 'Przykładowe zlecenie prototypowe [DEMO] — gotowe do edycji lub usunięcia.',
      dataOrigin: 'DEMO',
      lines,
      createdAt: ts,
      updatedAt: ts,
    },
  ];
}

function isLegacyMockSeedProduct(p: SkuProduct): boolean {
  return (p.dataSource ?? '').includes('mockData.ts');
}

function isLegacyMockSeedRation(r: RationRecord): boolean {
  return r.id.startsWith('rat-prod-') || r.id.startsWith('rat-mv-');
}

function safeRead<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWrite(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

interface ErpContextValue {
  // Navigation tree state
  activeNodeId: string;
  activeNode: ErpTreeNode;
  activeSectionLabel: string;
  selectNode: (nodeId: string, overrideFilter?: ErpFilterPreset) => void;
  expandedSections: Record<string, boolean>;
  toggleSection: (secId: string) => void;
  expandAllSections: () => void;
  collapseAllSections: () => void;
  favorites: string[];
  toggleFavorite: (nodeId: string) => void;
  sidebarWidth: number;
  setSidebarWidth: (w: number) => void;
  inspectorOpen: boolean;
  setInspectorOpen: React.Dispatch<React.SetStateAction<boolean>>;
  inspectorRecord: InspectorRecord | null;
  setInspectorRecord: (rec: InspectorRecord | null) => void;
  activeFilterPreset: ErpFilterPreset;
  setActiveFilterPreset: (f: ErpFilterPreset) => void;
  // Data
  products: SkuProduct[];
  rations: RationRecord[];
  activeRationId: string;
  setActiveRationId: (id: string) => void;
  inventory: InventoryEntry[];
  inventoryMovements: InventoryMovement[];
  productionOrders: ProductionOrder[];
  auditLogs: ErpAuditLogEntry[];
  // Product CRUD
  createProduct: (partial?: Partial<SkuProduct>) => SkuProduct;
  updateProduct: (id: string, patch: Partial<SkuProduct>, user?: string) => void;
  duplicateProduct: (id: string) => SkuProduct | null;
  archiveProducts: (ids: string[], archived?: boolean) => void;
  bulkUpdateVerification: (ids: string[], status: SkuProduct['verificationStatus']) => void;
  importProducts: (newRows: SkuProduct[]) => void;
  reloadAirtableDataset: () => void;
  applyGoogleSheetsErpData: (payload: { products: SkuProduct[]; rations: RationRecord[] }) => void;
  // Editing modal trigger (accessible from Global Search / Menu / Inspector)
  editingProductId: string | null;
  setEditingProductId: (id: string | null) => void;
  // Ration CRUD
  addRationItem: (rationId: string, productId: string, category?: RationIngredientCategory, qty?: number) => void;
  removeRationItem: (rationId: string, itemId: string) => void;
  updateRationItemQty: (rationId: string, itemId: string, qty: number) => void;
  swapRationItem: (rationId: string, itemId: string, newProductId: string) => void;
  applyRationItems: (
    rationId: string,
    items: { productId: string; category: RationIngredientCategory; quantity: number }[],
    note?: string
  ) => void;
  updateRationMeta: (rationId: string, patch: Partial<Pick<RationRecord, 'name' | 'packagingCostPln' | 'assemblyCostPln' | 'salePriceNetPln' | 'vatPercent' | 'status' | 'notes'>>) => void;
  updateRationRules: (rationId: string, rules: RationRuleSet) => void;
  saveRationVersion: (rationId: string, versionLabel: string, note: string, createdBy: string) => void;
  createRation: (payload: {
    name: string;
    code: string;
    profile: RationRecord['profile'];
    initialItems?: { productId: string; category: RationIngredientCategory; quantity: number }[];
    notes?: string;
  }) => RationRecord;
  duplicateRation: (rationId: string) => RationRecord | null;
  deleteRation: (rationId: string) => boolean;
  restoreRationVersion: (rationId: string, versionLabel: string) => boolean;
  importRationJson: (rawJson: string) => { ok: boolean; message: string; rationId?: string };
  exportFullErpBackupJson: () => string;
  importFullErpBackupJson: (rawJson: string) => { ok: boolean; message: string };
  // Warehouse (local prototype)
  recordInventoryMovement: (payload: {
    productId: string;
    type: InventoryMovementType;
    qty: number;
    batchCode?: string;
    location?: string;
    expiryDate?: string | null;
    reference?: string;
    note?: string;
  }) => { ok: boolean; message: string };
  updateInventoryMeta: (
    productId: string,
    patch: Partial<Pick<InventoryEntry, 'minAlertQty' | 'location' | 'batchCode' | 'expiryDate'>>
  ) => void;
  // Production Orders (local prototype)
  createProductionOrder: (payload: Omit<ProductionOrder, 'id' | 'orderNumber' | 'status' | 'completedAt' | 'createdAt' | 'updatedAt'>) => ProductionOrder;
  updateProductionOrderStatus: (orderId: string, nextStatus: ProductionOrderStatus) => { ok: boolean; message: string };
  deleteProductionOrder: (orderId: string) => void;
  // Undo
  canUndo: boolean;
  undo: () => void;
  // Toolbar & Status Bar
  toolbar: ToolbarCapabilities;
  registerToolbar: (caps: ToolbarCapabilities) => () => void;
  statusMetrics: ErpStatusMetrics;
  setStatusMetrics: (m: Partial<ErpStatusMetrics>) => void;
  lastSavedAt: string;
  // Global Search
  globalSearchOpen: boolean;
  setGlobalSearchOpen: (open: boolean) => void;
  // Help modal
  shortcutsModalOpen: boolean;
  setShortcutsModalOpen: (open: boolean) => void;
  aboutModalOpen: boolean;
  setAboutModalOpen: (open: boolean) => void;
}

const ErpContext = createContext<ErpContextValue | null>(null);

export const ErpProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [products, setProducts] = useState<SkuProduct[]>(() => {
    const savedVersion = safeRead<string | null>(STORAGE_KEYS.DATA_VERSION, null);
    const saved = safeRead<SkuProduct[] | null>(STORAGE_KEYS.PRODUCTS, null);
    if (savedVersion === EFFECTIVE_DATA_VERSION && saved && Array.isArray(saved) && saved.length > 0) {
      return saved;
    }
    const airtable = cloneAirtableProducts();
    const airtableIds = new Set(airtable.map((p) => p.id));
    const userCustom =
      saved && Array.isArray(saved)
        ? saved.filter((p) => !isLegacyMockSeedProduct(p) && !airtableIds.has(p.id))
        : [];
    return [...airtable, ...userCustom];
  });

  const [rations, setRations] = useState<RationRecord[]>(() => {
    const savedVersion = safeRead<string | null>(STORAGE_KEYS.DATA_VERSION, null);
    const saved = safeRead<RationRecord[] | null>(STORAGE_KEYS.RATIONS, null);
    if (savedVersion === EFFECTIVE_DATA_VERSION && saved && Array.isArray(saved) && saved.length > 0) {
      const hasDemoPremium = saved.some((r) => r.id === DEMO_PREMIUM_RATION.id);
      return hasDemoPremium ? saved : [...saved, cloneDemoPremiumRation()];
    }
    const airtableRation = cloneAirtableRation();
    const demoPremium = cloneDemoPremiumRation();
    const userCustom =
      saved && Array.isArray(saved)
        ? saved.filter(
            (r) =>
              !isLegacyMockSeedRation(r) &&
              r.id !== airtableRation.id &&
              r.id !== demoPremium.id
          )
        : [];
    return [airtableRation, demoPremium, ...userCustom];
  });

  const [activeRationId, setActiveRationId] = useState<string>(() => rations[0]?.id ?? AIRTABLE_LIGHT12H_RATION.id);
  const [inventory, setInventory] = useState<InventoryEntry[]>(() => {
    const saved = safeRead<InventoryEntry[] | null>(STORAGE_KEYS.INVENTORY, null);
    if (saved && Array.isArray(saved) && saved.length > 0) return saved;
    return buildDemoInventory(products);
  });
  const [inventoryMovements, setInventoryMovements] = useState<InventoryMovement[]>(() =>
    safeRead<InventoryMovement[]>(STORAGE_KEYS.MOVEMENTS, [])
  );
  const [productionOrders, setProductionOrders] = useState<ProductionOrder[]>(() => {
    const saved = safeRead<ProductionOrder[] | null>(STORAGE_KEYS.PRODUCTION_ORDERS, null);
    if (saved && Array.isArray(saved)) return saved;
    return buildDemoProductionOrders(rations, products);
  });
  const [auditLogs, setAuditLogs] = useState<ErpAuditLogEntry[]>(() =>
    safeRead<ErpAuditLogEntry[]>(STORAGE_KEYS.AUDIT, [])
  );

  const [activeNodeId, setActiveNodeId] = useState<string>(() => {
    const saved = safeRead<string>(STORAGE_KEYS.ACTIVE_NODE, '00.01');
    return ERP_NODE_BY_ID[saved] ? saved : '00.01';
  });

  const [activeFilterPreset, setActiveFilterPreset] = useState<ErpFilterPreset>('ALL');
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>(() =>
    safeRead<Record<string, boolean>>(STORAGE_KEYS.EXPANDED, DEFAULT_ERP_EXPANDED)
  );
  const [favorites, setFavorites] = useState<string[]>(() =>
    safeRead<string[]>(STORAGE_KEYS.FAVORITES, DEFAULT_ERP_FAVORITES)
  );
  const [sidebarWidth, setSidebarWidthState] = useState<number>(() => {
    const w = safeRead<number>(STORAGE_KEYS.SIDEBAR_WIDTH, 248);
    return Math.min(420, Math.max(190, w));
  });
  const [inspectorOpen, setInspectorOpen] = useState<boolean>(() =>
    safeRead<boolean>(STORAGE_KEYS.INSPECTOR_OPEN, false)
  );
  const [inspectorRecord, setInspectorRecordState] = useState<InspectorRecord | null>(null);
  const setInspectorRecord = useCallback((next: InspectorRecord | null) => {
    setInspectorRecordState((prev) => {
      if (prev === next) return prev;
      if (!prev || !next) return next;
      if (
        prev.kind === next.kind &&
        prev.id === next.id &&
        prev.title === next.title &&
        prev.subtitle === next.subtitle &&
        prev.status === next.status &&
        prev.actionLabel === next.actionLabel &&
        prev.fields.length === next.fields.length &&
        prev.fields.every((f, i) => f.label === next.fields[i].label && f.value === next.fields[i].value)
      ) {
        return prev;
      }
      return next;
    });
  }, []);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);

  const [globalSearchOpen, setGlobalSearchOpen] = useState(false);
  const [shortcutsModalOpen, setShortcutsModalOpen] = useState(false);
  const [aboutModalOpen, setAboutModalOpen] = useState(false);

  const [toolbar, setToolbar] = useState<ToolbarCapabilities>({});
  const toolbarRef = useRef<ToolbarCapabilities>({});

  const [lastSavedAt, setLastSavedAt] = useState<string>(() => nowIso());
  const [statusMetrics, setStatusMetricsState] = useState<ErpStatusMetrics>({
    totalRecords: 0,
    visibleRecords: 0,
    selectedRecords: 0,
    activeFilters: 'Brak',
    saveState: 'SAVED',
  });

  // Undo stack for product/ration mutations
  const undoStackRef = useRef<{ products: SkuProduct[]; rations: RationRecord[]; label: string }[]>([]);
  const [canUndo, setCanUndo] = useState(false);

  const pushUndo = useCallback((label: string, prevProducts: SkuProduct[], prevRations: RationRecord[]) => {
    undoStackRef.current = [...undoStackRef.current.slice(-19), { products: prevProducts, rations: prevRations, label }];
    setCanUndo(true);
  }, []);

  const appendAudit = useCallback((action: string, target: string, detail: string, user = 'Operator') => {
    const entry: ErpAuditLogEntry = {
      id: `aud-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      timestamp: nowIso(),
      user,
      action,
      target,
      detail,
    };
    setAuditLogs((prev) => [entry, ...prev].slice(0, 200));
  }, []);

  // Persist to localStorage
  useEffect(() => {
    safeWrite(STORAGE_KEYS.PRODUCTS, products);
    safeWrite(STORAGE_KEYS.DATA_VERSION, EFFECTIVE_DATA_VERSION);
    setLastSavedAt(nowIso());
  }, [products]);

  useEffect(() => {
    safeWrite(STORAGE_KEYS.RATIONS, rations);
    safeWrite(STORAGE_KEYS.DATA_VERSION, EFFECTIVE_DATA_VERSION);
    setLastSavedAt(nowIso());
  }, [rations]);

  useEffect(() => {
    safeWrite(STORAGE_KEYS.INVENTORY, inventory);
    setLastSavedAt(nowIso());
  }, [inventory]);

  useEffect(() => {
    safeWrite(STORAGE_KEYS.MOVEMENTS, inventoryMovements);
  }, [inventoryMovements]);

  useEffect(() => {
    safeWrite(STORAGE_KEYS.PRODUCTION_ORDERS, productionOrders);
    setLastSavedAt(nowIso());
  }, [productionOrders]);

  useEffect(() => {
    safeWrite(STORAGE_KEYS.AUDIT, auditLogs);
  }, [auditLogs]);

  useEffect(() => {
    safeWrite(STORAGE_KEYS.FAVORITES, favorites);
  }, [favorites]);

  useEffect(() => {
    safeWrite(STORAGE_KEYS.EXPANDED, expandedSections);
  }, [expandedSections]);

  useEffect(() => {
    safeWrite(STORAGE_KEYS.SIDEBAR_WIDTH, sidebarWidth);
  }, [sidebarWidth]);

  useEffect(() => {
    safeWrite(STORAGE_KEYS.ACTIVE_NODE, activeNodeId);
  }, [activeNodeId]);

  useEffect(() => {
    safeWrite(STORAGE_KEYS.INSPECTOR_OPEN, inspectorOpen);
  }, [inspectorOpen]);

  const setSidebarWidth = useCallback((w: number) => {
    setSidebarWidthState(Math.min(420, Math.max(190, Math.round(w))));
  }, []);

  const selectNode = useCallback((nodeId: string, overrideFilter?: ErpFilterPreset) => {
    const node = ERP_NODE_BY_ID[nodeId];
    if (!node) return;
    setActiveNodeId(nodeId);
    setActiveFilterPreset(overrideFilter ?? node.filterPreset ?? 'ALL');
    const sec = ERP_SECTION_BY_NODE_ID[nodeId];
    if (sec) {
      setExpandedSections((prev) => (prev[sec.id] ? prev : { ...prev, [sec.id]: true }));
    }
  }, []);

  const toggleSection = useCallback((secId: string) => {
    setExpandedSections((prev) => ({ ...prev, [secId]: !prev[secId] }));
  }, []);

  const expandAllSections = useCallback(() => {
    const next: Record<string, boolean> = {};
    ERP_TREE_SECTIONS.forEach((s) => (next[s.id] = true));
    setExpandedSections(next);
  }, []);

  const collapseAllSections = useCallback(() => {
    const next: Record<string, boolean> = {};
    ERP_TREE_SECTIONS.forEach((s) => (next[s.id] = false));
    setExpandedSections(next);
  }, []);

  const toggleFavorite = useCallback((nodeId: string) => {
    setFavorites((prev) =>
      prev.includes(nodeId) ? prev.filter((id) => id !== nodeId) : [...prev, nodeId].slice(0, 12)
    );
  }, []);

  const registerToolbar = useCallback((caps: ToolbarCapabilities) => {
    toolbarRef.current = caps;
    setToolbar(caps);
    return () => {
      if (toolbarRef.current === caps) {
        toolbarRef.current = {};
        setToolbar({});
      }
    };
  }, []);

  const setStatusMetrics = useCallback((patch: Partial<ErpStatusMetrics>) => {
    setStatusMetricsState((prev) => {
      let changed = false;
      for (const k of Object.keys(patch) as (keyof ErpStatusMetrics)[]) {
        if (prev[k] !== patch[k]) {
          changed = true;
          break;
        }
      }
      return changed ? { ...prev, ...patch } : prev;
    });
  }, []);

  // Product CRUD
  const createProduct = useCallback(
    (partial?: Partial<SkuProduct>): SkuProduct => {
      const seq = String(Date.now()).slice(-4);
      const created: SkuProduct = {
        id: `sku-${Date.now()}`,
        sku: partial?.sku ?? `MV-NEW-${seq}`,
        name: partial?.name ?? 'Nowy produkt (do uzupełnienia)',
        tradeName: partial?.tradeName ?? null,
        kind: partial?.kind ?? 'FOOD',
        category: partial?.category ?? 'Inne',
        subcategory: partial?.subcategory ?? null,
        rationCategory: partial?.rationCategory ?? '05_PRZEKASKI',
        manufacturer: partial?.manufacturer ?? null,
        supplier: partial?.supplier ?? null,
        countryOfOrigin: partial?.countryOfOrigin ?? null,
        ean: partial?.ean ?? null,
        packWeightG: partial?.packWeightG ?? null,
        portionWeightG: partial?.portionWeightG ?? null,
        unit: partial?.unit ?? 'szt.',
        portionsCount: partial?.portionsCount ?? 1,
        kcalPer100g: partial?.kcalPer100g ?? null,
        kcalPerPortion: partial?.kcalPerPortion ?? null,
        proteinG: partial?.proteinG ?? null,
        fatG: partial?.fatG ?? null,
        carbsG: partial?.carbsG ?? null,
        sugarsG: partial?.sugarsG ?? null,
        fiberG: partial?.fiberG ?? null,
        saltG: partial?.saltG ?? null,
        allergens: partial?.allergens ?? null,
        ingredients: partial?.ingredients ?? null,
        shelfLifeMonths: partial?.shelfLifeMonths ?? null,
        storageConditions: partial?.storageConditions ?? null,
        retailPricePln: partial?.retailPricePln ?? null,
        wholesalePricePln: partial?.wholesalePricePln ?? null,
        unitPricePln: partial?.unitPricePln ?? null,
        rationComponentPricePln: partial?.rationComponentPricePln ?? null,
        vatPercent: partial?.vatPercent ?? (partial?.kind === 'NON_FOOD' ? 23 : 5),
        moq: partial?.moq ?? null,
        manufacturerUrl: partial?.manufacturerUrl ?? null,
        productUrl: partial?.productUrl ?? null,
        imageUrl: partial?.imageUrl ?? null,
        documentation: partial?.documentation ?? null,
        dataSource: partial?.dataSource ?? 'Wprowadzenie ręczne',
        verifiedAt: null,
        verificationStatus: 'INCOMPLETE',
        notes: partial?.notes ?? '',
        isArchived: false,
        isSamplePurchased: partial?.isSamplePurchased ?? false,
        mealSlot: partial?.mealSlot ?? 'NONE',
        updatedAt: nowIso(),
        changeHistory: [],
      };
      setProducts((prev) => {
        pushUndo('Dodanie produktu', prev, rations);
        return [created, ...prev];
      });
      appendAudit('DODANIE_SKU', created.sku, `Utworzono produkt: ${created.name}`);
      return created;
    },
    [pushUndo, rations, appendAudit]
  );

  const updateProduct = useCallback(
    (id: string, patch: Partial<SkuProduct>, user = 'Operator') => {
      setProducts((prev) => {
        const target = prev.find((p) => p.id === id);
        if (!target) return prev;
        pushUndo(`Edycja ${target.sku}`, prev, rations);
        const logs = Object.entries(patch)
          .filter(([k, v]) => k !== 'updatedAt' && k !== 'changeHistory' && (target as unknown as Record<string, unknown>)[k] !== v)
          .map(([k, v]) => ({
            id: `ch-${Date.now()}-${k}`,
            timestamp: nowIso(),
            user,
            field: k,
            oldValue: String((target as unknown as Record<string, unknown>)[k] ?? '[TBD]'),
            newValue: String(v ?? '[TBD]'),
          }));
        return prev.map((p) =>
          p.id === id
            ? {
                ...p,
                ...patch,
                updatedAt: nowIso(),
                changeHistory: [...logs, ...p.changeHistory].slice(0, 50),
              }
            : p
        );
      });
      appendAudit('EDYCJA_SKU', id, `Zaktualizowano pola: ${Object.keys(patch).join(', ')}`, user);
    },
    [pushUndo, rations, appendAudit]
  );

  const duplicateProduct = useCallback(
    (id: string): SkuProduct | null => {
      const source = products.find((p) => p.id === id);
      if (!source) return null;
      const copy: SkuProduct = {
        ...source,
        id: `sku-${Date.now()}`,
        sku: `${source.sku}-KOPIA`,
        name: `${source.name} (kopia)`,
        verificationStatus: 'INCOMPLETE',
        verifiedAt: null,
        updatedAt: nowIso(),
        changeHistory: [
          {
            id: `ch-${Date.now()}`,
            timestamp: nowIso(),
            user: 'Operator',
            field: 'sku',
            oldValue: source.sku,
            newValue: `${source.sku}-KOPIA`,
          },
        ],
      };
      setProducts((prev) => {
        pushUndo(`Duplikacja ${source.sku}`, prev, rations);
        return [copy, ...prev];
      });
      appendAudit('DUPLIKACJA_SKU', copy.sku, `Zduplikowano z ${source.sku}`);
      return copy;
    },
    [products, pushUndo, rations, appendAudit]
  );

  const archiveProducts = useCallback(
    (ids: string[], archived = true) => {
      if (ids.length === 0) return;
      setProducts((prev) => {
        pushUndo(archived ? 'Archiwizacja SKU' : 'Przywrócenie SKU', prev, rations);
        return prev.map((p) => (ids.includes(p.id) ? { ...p, isArchived: archived, updatedAt: nowIso() } : p));
      });
      appendAudit(
        archived ? 'ARCHIWIZACJA_SKU' : 'PRZYWROCENIE_SKU',
        ids.join(','),
        `${archived ? 'Zarchiwizowano' : 'Przywrócono'} ${ids.length} poz.`
      );
    },
    [pushUndo, rations, appendAudit]
  );

  const bulkUpdateVerification = useCallback(
    (ids: string[], status: SkuProduct['verificationStatus']) => {
      if (ids.length === 0) return;
      setProducts((prev) => {
        pushUndo('Zmiana statusu weryfikacji', prev, rations);
        return prev.map((p) =>
          ids.includes(p.id)
            ? {
                ...p,
                verificationStatus: status,
                verifiedAt: status === 'VERIFIED' ? nowIso().slice(0, 10) : p.verifiedAt,
                updatedAt: nowIso(),
              }
            : p
        );
      });
      appendAudit('STATUS_WERYFIKACJI', `${ids.length} SKU`, `Ustawiono status: ${status}`);
    },
    [pushUndo, rations, appendAudit]
  );

  const importProducts = useCallback(
    (newRows: SkuProduct[]) => {
      if (newRows.length === 0) return;
      setProducts((prev) => {
        pushUndo(`Import ${newRows.length} SKU`, prev, rations);
        return [...newRows, ...prev];
      });
      appendAudit('IMPORT_SKU', `${newRows.length} poz.`, 'Zaimportowano dane z pliku/schowka');
    },
    [pushUndo, rations, appendAudit]
  );

  const reloadAirtableDataset = useCallback(() => {
    const nextProducts = cloneAirtableProducts();
    const nextRation = cloneAirtableRation();
    pushUndo('Przywrócenie eksportu Airtable (2026-12-19)', products, rations);
    setProducts((prev) => {
      const ids = new Set(nextProducts.map((p) => p.id));
      const custom = prev.filter((p) => !isLegacyMockSeedProduct(p) && !ids.has(p.id));
      return [...nextProducts, ...custom];
    });
    setRations((prev) => {
      const custom = prev.filter((r) => !isLegacyMockSeedRation(r) && r.id !== nextRation.id);
      return [nextRation, ...custom];
    });
    setActiveRationId(nextRation.id);
    appendAudit(
      'IMPORT_AIRTABLE',
      EFFECTIVE_DATA_VERSION,
      `Załadowano ${nextProducts.length} SKU (28 MILVITA LIGHT 12H + 7 CONFIGURATOR snapshot) z eksportu Airtable (2026-12-19)`
    );
  }, [products, rations, pushUndo, appendAudit]);

  const applyGoogleSheetsErpData = useCallback(
    (payload: { products: SkuProduct[]; rations: RationRecord[] }) => {
      const incomingProducts = payload.products ?? [];
      const incomingRations = payload.rations ?? [];
      if (incomingProducts.length === 0 && incomingRations.length === 0) return;

      pushUndo('Synchronizacja z Google Sheets (READ-ONLY)', products, rations);

      if (incomingProducts.length > 0) {
        setProducts((prev) => {
          const isManual = (p: SkuProduct) =>
            p.dataSource === 'Wprowadzenie ręczne' ||
            p.dataSource === 'Import schowek Excel (TSV)';
          const manualRows = prev.filter(isManual);
          const mergedByKey = new Map<string, SkuProduct>();

          for (const existing of prev) {
            if (isManual(existing)) continue;
            const key = (existing.airtableRecordId || existing.sku || existing.id).toLowerCase();
            mergedByKey.set(key, existing);
          }
          for (const incoming of incomingProducts) {
            const key = (incoming.airtableRecordId || incoming.sku || incoming.id).toLowerCase();
            mergedByKey.set(key, incoming);
          }
          return [...manualRows, ...Array.from(mergedByKey.values())];
        });
      }

      if (incomingRations.length > 0) {
        setRations((prev) => {
          const incomingIds = new Set(incomingRations.map((r) => r.id));
          const preserved = prev.filter((r) => !incomingIds.has(r.id));
          return [...incomingRations, ...preserved];
        });
        setActiveRationId(incomingRations[0].id);
      }

      appendAudit(
        'SYNC_GOOGLE_SHEETS',
        'DATA CENTER',
        `Zastosowano z Google Sheets: ${incomingProducts.length} SKU, ${incomingRations.length} racji (tryb READ-ONLY)`
      );
    },
    [products, rations, pushUndo, appendAudit]
  );

  // Ration CRUD
  const addRationItem = useCallback(
    (rationId: string, productId: string, category?: RationIngredientCategory, qty = 1) => {
      const product = products.find((p) => p.id === productId);
      if (!product) return;
      setRations((prev) => {
        pushUndo('Dodanie składnika do racji', products, prev);
        return prev.map((r) => {
          if (r.id !== rationId) return r;
          const existing = r.items.find((i) => i.productId === productId);
          if (existing) {
            return {
              ...r,
              updatedAt: nowIso(),
              items: r.items.map((i) =>
                i.id === existing.id ? { ...i, quantity: i.quantity + qty } : i
              ),
            };
          }
          return {
            ...r,
            updatedAt: nowIso(),
            items: [
              ...r.items,
              {
                id: `ri-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
                productId,
                category: category ?? product.rationCategory,
                quantity: qty,
              },
            ],
          };
        });
      });
      appendAudit('RACJA_DODAJ', rationId, `Dodano ${product.sku} (${qty} szt.)`);
    },
    [products, pushUndo, appendAudit]
  );

  const removeRationItem = useCallback(
    (rationId: string, itemId: string) => {
      setRations((prev) => {
        pushUndo('Usunięcie składnika z racji', products, prev);
        return prev.map((r) =>
          r.id === rationId
            ? { ...r, updatedAt: nowIso(), items: r.items.filter((i) => i.id !== itemId) }
            : r
        );
      });
      appendAudit('RACJA_USUN', rationId, `Usunięto pozycję ${itemId}`);
    },
    [products, pushUndo, appendAudit]
  );

  const updateRationItemQty = useCallback(
    (rationId: string, itemId: string, qty: number) => {
      const safeQty = Math.max(1, Math.round(qty));
      setRations((prev) =>
        prev.map((r) =>
          r.id === rationId
            ? {
                ...r,
                updatedAt: nowIso(),
                items: r.items.map((i) => (i.id === itemId ? { ...i, quantity: safeQty } : i)),
              }
            : r
        )
      );
    },
    []
  );

  const swapRationItem = useCallback(
    (rationId: string, itemId: string, newProductId: string) => {
      const newProduct = products.find((p) => p.id === newProductId);
      if (!newProduct) return;
      setRations((prev) => {
        pushUndo('Zamiana składnika racji', products, prev);
        return prev.map((r) =>
          r.id === rationId
            ? {
                ...r,
                updatedAt: nowIso(),
                items: r.items.map((i) =>
                  i.id === itemId ? { ...i, productId: newProductId, category: newProduct.rationCategory } : i
                ),
              }
            : r
        );
      });
      appendAudit('RACJA_ZAMIANA', rationId, `Zamieniono na ${newProduct.sku}`);
    },
    [products, pushUndo, appendAudit]
  );

  const updateRationMeta = useCallback(
    (
      rationId: string,
      patch: Partial<
        Pick<
          RationRecord,
          'name' | 'packagingCostPln' | 'assemblyCostPln' | 'salePriceNetPln' | 'vatPercent' | 'status' | 'notes'
        >
      >
    ) => {
      setRations((prev) =>
        prev.map((r) => (r.id === rationId ? { ...r, ...patch, updatedAt: nowIso() } : r))
      );
    },
    []
  );

  const updateRationRules = useCallback((rationId: string, rules: RationRuleSet) => {
    setRations((prev) =>
      prev.map((r) => (r.id === rationId ? { ...r, rules, updatedAt: nowIso() } : r))
    );
    appendAudit('RACJA_REGULY', rationId, `Zaktualizowano reguły QA dla ${rules.label}`);
  }, [appendAudit]);

  const saveRationVersion = useCallback(
    (rationId: string, versionLabel: string, note: string, createdBy: string) => {
      const productsById = new Map(products.map((p) => [p.id, p]));
      setRations((prev) =>
        prev.map((r) => {
          if (r.id !== rationId) return r;
          const totals = computeRationTotals(r, productsById);
          const snapshot: RationVersionSnapshot = {
            version: versionLabel,
            createdAt: nowIso(),
            createdBy,
            note,
            items: r.items.map((it) => {
              const p = productsById.get(it.productId);
              return {
                productId: it.productId,
                sku: p?.sku ?? it.productId,
                name: p?.name ?? '[Brak produktu]',
                category: it.category,
                quantity: it.quantity,
                snapshotPricePln: p ? (p.rationComponentPricePln ?? p.unitPricePln) : null,
                snapshotWeightG: p?.packWeightG ?? null,
                snapshotKcal: p?.kcalPerPortion ?? null,
                snapshotShelfLifeMonths: p?.shelfLifeMonths ?? null,
              };
            }),
            summary: {
              positionsCount: totals.positionsCount,
              piecesCount: totals.piecesCount,
              totalWeightG: totals.totalWeightG,
              totalKcal: totals.totalKcal,
              totalProductionCostPln: totals.totalProductionCostPln,
              marginPercent: totals.marginPercent,
            },
          };
          return {
            ...r,
            version: versionLabel,
            updatedAt: nowIso(),
            versions: [snapshot, ...r.versions],
          };
        })
      );
      appendAudit('RACJA_WERSJA', rationId, `Zapisano niemutowalną wersję ${versionLabel}`);
    },
    [products, appendAudit]
  );

  const applyRationItems = useCallback(
    (
      rationId: string,
      items: { productId: string; category: RationIngredientCategory; quantity: number }[],
      note = 'Zastosowano automatyczną propozycję składu'
    ) => {
      setRations((prev) => {
        pushUndo(note, products, prev);
        return prev.map((r) =>
          r.id === rationId
            ? {
                ...r,
                updatedAt: nowIso(),
                items: items.map((it, idx) => ({
                  id: `ri-opt-${Date.now()}-${idx}`,
                  productId: it.productId,
                  category: it.category,
                  quantity: Math.max(1, Math.round(it.quantity)),
                })),
              }
            : r
        );
      });
      appendAudit('RACJA_OPTYMALIZACJA', rationId, `${note} (${items.length} poz.)`);
    },
    [products, pushUndo, appendAudit]
  );

  const createRation = useCallback(
    (payload: {
      name: string;
      code: string;
      profile: RationRecord['profile'];
      initialItems?: { productId: string; category: RationIngredientCategory; quantity: number }[];
      notes?: string;
    }): RationRecord => {
      const ruleBase = RATION_DEFAULT_RULES[payload.profile];
      const nextRation: RationRecord = {
        id: `rat-demo-${Date.now()}`,
        code: payload.code.trim() || `DEMO-${rations.length + 1}`,
        name: payload.name.trim() || `Nowa racja [DEMO]`,
        profile: payload.profile,
        version: 'v0.1-demo',
        status: 'DRAFT',
        dataOrigin: 'DEMO',
        notes:
          payload.notes ??
          'Racja utworzona lokalnie w trybie demonstracyjnym (docelowo: Supabase milvita_erp).',
        packagingCostPln: null,
        assemblyCostPln: null,
        salePriceNetPln: null,
        vatPercent: 8,
        items: (payload.initialItems ?? []).map((it, idx) => ({
          id: `ri-init-${Date.now()}-${idx}`,
          productId: it.productId,
          category: it.category,
          quantity: Math.max(1, Math.round(it.quantity)),
        })),
        versions: [],
        rules: {
          ...ruleBase,
          requiredCategories: [...ruleBase.requiredCategories],
        },
        updatedAt: nowIso(),
      };
      setRations((prev) => {
        pushUndo(`Utworzenie racji ${nextRation.code}`, products, prev);
        return [nextRation, ...prev];
      });
      setActiveRationId(nextRation.id);
      appendAudit('RACJA_UTWORZ', nextRation.code, `Utworzono rację demonstracyjną: ${nextRation.name}`);
      return nextRation;
    },
    [rations.length, products, pushUndo, appendAudit]
  );

  const duplicateRation = useCallback(
    (rationId: string): RationRecord | null => {
      const source = rations.find((r) => r.id === rationId);
      if (!source) return null;
      const copy: RationRecord = {
        ...source,
        id: `rat-demo-${Date.now()}`,
        code: `${source.code}-KOPIA`,
        name: `${source.name} (kopia DEMO)`,
        version: 'v0.1-demo',
        status: 'DRAFT',
        dataOrigin: 'DEMO',
        items: source.items.map((it, idx) => ({
          ...it,
          id: `ri-dup-${Date.now()}-${idx}`,
        })),
        versions: [],
        rules: {
          ...source.rules,
          requiredCategories: [...source.rules.requiredCategories],
        },
        updatedAt: nowIso(),
      };
      setRations((prev) => {
        pushUndo(`Duplikacja racji ${source.code}`, products, prev);
        return [copy, ...prev];
      });
      setActiveRationId(copy.id);
      appendAudit('RACJA_DUPLIKUJ', copy.code, `Zduplikowano z ${source.code}`);
      return copy;
    },
    [rations, products, pushUndo, appendAudit]
  );

  const deleteRation = useCallback(
    (rationId: string): boolean => {
      if (rations.length <= 1) return false;
      const target = rations.find((r) => r.id === rationId);
      if (!target) return false;
      const remaining = rations.filter((r) => r.id !== rationId);
      setRations((prev) => {
        pushUndo(`Usunięcie racji ${target.code}`, products, prev);
        return prev.filter((r) => r.id !== rationId);
      });
      if (activeRationId === rationId && remaining[0]) {
        setActiveRationId(remaining[0].id);
      }
      appendAudit('RACJA_USUN_CALA', target.code, `Usunięto rację: ${target.name}`);
      return true;
    },
    [rations, activeRationId, products, pushUndo, appendAudit]
  );

  const restoreRationVersion = useCallback(
    (rationId: string, versionLabel: string): boolean => {
      const target = rations.find((r) => r.id === rationId);
      const snapshot = target?.versions.find((v) => v.version === versionLabel);
      if (!target || !snapshot || snapshot.items.length === 0) return false;
      setRations((prev) => {
        pushUndo(`Przywrócenie wersji ${versionLabel} (${target.code})`, products, prev);
        return prev.map((r) =>
          r.id === rationId
            ? {
                ...r,
                version: snapshot.version,
                updatedAt: nowIso(),
                items: snapshot.items.map((it, idx) => ({
                  id: `ri-rest-${Date.now()}-${idx}`,
                  productId: it.productId,
                  category: it.category,
                  quantity: it.quantity,
                })),
              }
            : r
        );
      });
      appendAudit('RACJA_PRZYWROC', target.code, `Przywrócono skład z wersji ${versionLabel}`);
      return true;
    },
    [rations, products, pushUndo, appendAudit]
  );

  const importRationJson = useCallback(
    (rawJson: string): { ok: boolean; message: string; rationId?: string } => {
      try {
        const parsed = JSON.parse(rawJson) as { ration?: Partial<RationRecord> } & Partial<RationRecord>;
        const candidate = parsed.ration && typeof parsed.ration === 'object' ? parsed.ration : parsed;
        if (!candidate || typeof candidate !== 'object' || !Array.isArray(candidate.items)) {
          return { ok: false, message: 'Nieprawidłowy format pliku JSON (brak tablicy items).' };
        }
        const safeProfile: RationRecord['profile'] =
          candidate.profile === 'LIGHT_12H' || candidate.profile === 'PREMIUM' ? candidate.profile : 'CUSTOM';
        const fallbackRules = RATION_DEFAULT_RULES[safeProfile];
        const newId = `rat-imp-${Date.now()}`;
        const imported: RationRecord = {
          id: newId,
          code: typeof candidate.code === 'string' && candidate.code.trim() ? `${candidate.code.trim()}-IMP` : `IMP-${rations.length + 1}`,
          name: typeof candidate.name === 'string' && candidate.name.trim() ? `${candidate.name.trim()} (import)` : 'Zaimportowana racja',
          profile: safeProfile,
          version: typeof candidate.version === 'string' && candidate.version.trim() ? candidate.version : 'v0.1-imp',
          status: 'DRAFT',
          dataOrigin: 'LOCAL',
          notes: typeof candidate.notes === 'string' ? candidate.notes : 'Zaimportowano z lokalnego pliku JSON.',
          packagingCostPln: typeof candidate.packagingCostPln === 'number' ? candidate.packagingCostPln : null,
          assemblyCostPln: typeof candidate.assemblyCostPln === 'number' ? candidate.assemblyCostPln : null,
          salePriceNetPln: typeof candidate.salePriceNetPln === 'number' ? candidate.salePriceNetPln : null,
          vatPercent: typeof candidate.vatPercent === 'number' ? candidate.vatPercent : 8,
          items: candidate.items
            .filter((it): it is RationItem => Boolean(it && typeof it.productId === 'string' && typeof it.category === 'string'))
            .map((it, idx) => ({
              id: `ri-imp-${Date.now()}-${idx}`,
              productId: it.productId,
              category: it.category,
              quantity: Math.max(1, Math.round(Number(it.quantity) || 1)),
              note: it.note,
            })),
          versions: Array.isArray(candidate.versions) ? candidate.versions : [],
          rules: candidate.rules && typeof candidate.rules === 'object'
            ? {
                ...fallbackRules,
                ...candidate.rules,
                requiredCategories: Array.isArray(candidate.rules.requiredCategories)
                  ? candidate.rules.requiredCategories
                  : fallbackRules.requiredCategories,
              }
            : { ...fallbackRules, requiredCategories: [...fallbackRules.requiredCategories] },
          updatedAt: nowIso(),
        };
        setRations((prev) => {
          pushUndo(`Import racji ${imported.code}`, products, prev);
          return [imported, ...prev];
        });
        setActiveRationId(newId);
        appendAudit('RACJA_IMPORT_JSON', imported.code, `Zaimportowano rację (${imported.items.length} poz.) z JSON.`);
        return { ok: true, message: `Zaimportowano rację „${imported.name}” (${imported.items.length} poz.).`, rationId: newId };
      } catch {
        return { ok: false, message: 'Nie udało się odczytać pliku JSON — sprawdź składnię.' };
      }
    },
    [rations.length, products, pushUndo, appendAudit]
  );

  const exportFullErpBackupJson = useCallback((): string => {
    return JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        app: 'MILVITA COMMANDER 2.0',
        schemaVersion: 'local-v2',
        products,
        rations,
        inventory,
        inventoryMovements,
        productionOrders,
        auditLogs,
      },
      null,
      2
    );
  }, [products, rations, inventory, inventoryMovements, productionOrders, auditLogs]);

  const importFullErpBackupJson = useCallback(
    (rawJson: string): { ok: boolean; message: string } => {
      try {
        const parsed = JSON.parse(rawJson) as {
          products?: SkuProduct[];
          rations?: RationRecord[];
          inventory?: InventoryEntry[];
          inventoryMovements?: InventoryMovement[];
          productionOrders?: ProductionOrder[];
          auditLogs?: ErpAuditLogEntry[];
        };
        if (!parsed || (!Array.isArray(parsed.products) && !Array.isArray(parsed.rations))) {
          return { ok: false, message: 'Nieprawidłowy plik kopii zapasowej (brak tablic products / rations).' };
        }
        pushUndo('Przywrócenie pełnej kopii zapasowej JSON', products, rations);
        const restoredParts: string[] = [];
        if (Array.isArray(parsed.products) && parsed.products.length > 0) {
          setProducts(parsed.products);
          restoredParts.push(`${parsed.products.length} SKU`);
        }
        if (Array.isArray(parsed.rations) && parsed.rations.length > 0) {
          setRations(parsed.rations);
          setActiveRationId(parsed.rations[0].id);
          restoredParts.push(`${parsed.rations.length} racji`);
        }
        if (Array.isArray(parsed.inventory)) {
          setInventory(parsed.inventory);
          restoredParts.push(`${parsed.inventory.length} stanów mag.`);
        }
        if (Array.isArray(parsed.inventoryMovements)) {
          setInventoryMovements(parsed.inventoryMovements);
        }
        if (Array.isArray(parsed.productionOrders)) {
          setProductionOrders(parsed.productionOrders);
          restoredParts.push(`${parsed.productionOrders.length} zleceń`);
        }
        if (Array.isArray(parsed.auditLogs)) {
          setAuditLogs(parsed.auditLogs);
        }
        appendAudit('BACKUP_IMPORT', 'JSON', `Przywrócono kopię: ${restoredParts.join(', ')}`);
        return { ok: true, message: `Przywrócono kopię zapasową: ${restoredParts.join(', ')}.` };
      } catch {
        return { ok: false, message: 'Błąd parsowania pliku kopii JSON.' };
      }
    },
    [products, rations, pushUndo, appendAudit]
  );

  // Warehouse local prototype mutations
  const recordInventoryMovement = useCallback(
    (payload: {
      productId: string;
      type: InventoryMovementType;
      qty: number;
      batchCode?: string;
      location?: string;
      expiryDate?: string | null;
      reference?: string;
      note?: string;
    }): { ok: boolean; message: string } => {
      const product = products.find((p) => p.id === payload.productId);
      if (!product) return { ok: false, message: 'Nie znaleziono produktu w katalogu SKU.' };
      const qty = Math.round(payload.qty);
      if (qty === 0 || (payload.type !== 'ADJUST' && qty < 0)) {
        return { ok: false, message: 'Podaj prawidłową dodatnią ilość.' };
      }
      const ts = nowIso();
      let computedDelta = qty;
      setInventory((prev) => {
        const existing = prev.find((e) => e.productId === payload.productId);
        const current: InventoryEntry = existing ?? {
          productId: payload.productId,
          onHandQty: 0,
          reservedQty: 0,
          minAlertQty: 10,
          location: payload.location?.trim() || 'MAG-GŁ-01',
          batchCode: payload.batchCode?.trim() || `LOT-${ts.slice(0, 10).replace(/-/g, '')}`,
          expiryDate: payload.expiryDate ?? null,
          updatedAt: ts,
        };
        let nextOnHand = current.onHandQty;
        let nextReserved = current.reservedQty;
        switch (payload.type) {
          case 'RECEIPT':
          case 'PRODUCTION_OUTPUT':
            nextOnHand += qty;
            computedDelta = qty;
            break;
          case 'ISSUE':
          case 'PRODUCTION_CONSUME':
            nextOnHand = Math.max(0, nextOnHand - qty);
            nextReserved = Math.min(nextReserved, nextOnHand);
            computedDelta = -qty;
            break;
          case 'RESERVE':
            nextReserved = Math.min(nextOnHand, nextReserved + qty);
            computedDelta = qty;
            break;
          case 'RELEASE':
            nextReserved = Math.max(0, nextReserved - qty);
            computedDelta = -qty;
            break;
          case 'ADJUST':
            computedDelta = qty - nextOnHand;
            nextOnHand = Math.max(0, qty);
            nextReserved = Math.min(nextReserved, nextOnHand);
            break;
        }
        const updatedEntry: InventoryEntry = {
          ...current,
          onHandQty: nextOnHand,
          reservedQty: nextReserved,
          location: payload.location?.trim() || current.location,
          batchCode: payload.batchCode?.trim() || current.batchCode,
          expiryDate: payload.expiryDate !== undefined ? payload.expiryDate : current.expiryDate,
          updatedAt: ts,
        };
        if (existing) return prev.map((e) => (e.productId === payload.productId ? updatedEntry : e));
        return [updatedEntry, ...prev];
      });
      const move: InventoryMovement = {
        id: `mov-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        timestamp: ts,
        type: payload.type,
        productId: product.id,
        sku: product.sku,
        productName: product.name,
        qtyDelta: computedDelta,
        batchCode: payload.batchCode?.trim() || '-',
        reference: payload.reference?.trim() || payload.type,
        note: payload.note?.trim() || '',
      };
      setInventoryMovements((prev) => [move, ...prev].slice(0, 500));
      appendAudit(`MAG_${payload.type}`, product.sku, `Ruch ${computedDelta >= 0 ? '+' : ''}${computedDelta} szt. (${move.reference})`);
      return { ok: true, message: `Zapisano ruch magazynowy (${payload.type}) dla ${product.sku}.` };
    },
    [products, appendAudit]
  );

  const updateInventoryMeta = useCallback(
    (
      productId: string,
      patch: Partial<Pick<InventoryEntry, 'minAlertQty' | 'location' | 'batchCode' | 'expiryDate'>>
    ) => {
      const ts = nowIso();
      setInventory((prev) => {
        const exists = prev.some((e) => e.productId === productId);
        if (exists) {
          return prev.map((e) => (e.productId === productId ? { ...e, ...patch, updatedAt: ts } : e));
        }
        return [
          {
            productId,
            onHandQty: 0,
            reservedQty: 0,
            minAlertQty: patch.minAlertQty ?? 10,
            location: patch.location ?? 'MAG-GŁ-01',
            batchCode: patch.batchCode ?? '-',
            expiryDate: patch.expiryDate ?? null,
            updatedAt: ts,
          },
          ...prev,
        ];
      });
    },
    []
  );

  // Production orders local prototype mutations
  const createProductionOrder = useCallback(
    (
      payload: Omit<ProductionOrder, 'id' | 'orderNumber' | 'status' | 'completedAt' | 'createdAt' | 'updatedAt'>
    ): ProductionOrder => {
      const ts = nowIso();
      const seq = String(productionOrders.length + 1).padStart(3, '0');
      const order: ProductionOrder = {
        ...payload,
        id: `po-${Date.now()}`,
        orderNumber: `ZP-${ts.slice(0, 4)}-${seq}`,
        status: 'PLANNED',
        completedAt: null,
        createdAt: ts,
        updatedAt: ts,
      };
      setProductionOrders((prev) => [order, ...prev]);
      appendAudit('ZP_UTWORZ', order.orderNumber, `Utworzono zlecenie ${order.batchSize} szt. (${order.rationCode})`);
      return order;
    },
    [productionOrders.length, appendAudit]
  );

  const updateProductionOrderStatus = useCallback(
    (orderId: string, nextStatus: ProductionOrderStatus): { ok: boolean; message: string } => {
      const order = productionOrders.find((o) => o.id === orderId);
      if (!order) return { ok: false, message: 'Nie znaleziono zlecenia.' };
      if (order.status === nextStatus) return { ok: true, message: 'Status bez zmian.' };

      const ts = nowIso();
      if (nextStatus === 'IN_PROGRESS' && order.status === 'PLANNED') {
        order.lines.forEach((line) => {
          recordInventoryMovement({
            productId: line.productId,
            type: 'RESERVE',
            qty: line.requiredQty,
            reference: order.orderNumber,
            note: `Rezerwacja pod zlecenie ${order.batchCode}`,
          });
        });
      } else if (nextStatus === 'COMPLETED' && order.status !== 'COMPLETED') {
        order.lines.forEach((line) => {
          recordInventoryMovement({
            productId: line.productId,
            type: 'PRODUCTION_CONSUME',
            qty: line.requiredQty,
            reference: order.orderNumber,
            note: `Zużycie produkcyjne dla partii ${order.batchCode}`,
          });
        });
      } else if (nextStatus === 'CANCELLED' && order.status === 'IN_PROGRESS') {
        order.lines.forEach((line) => {
          recordInventoryMovement({
            productId: line.productId,
            type: 'RELEASE',
            qty: line.requiredQty,
            reference: order.orderNumber,
            note: `Zwolnienie rezerwacji — anulowane zlecenie`,
          });
        });
      }

      setProductionOrders((prev) =>
        prev.map((o) =>
          o.id === orderId
            ? {
                ...o,
                status: nextStatus,
                completedAt: nextStatus === 'COMPLETED' ? ts : o.completedAt,
                updatedAt: ts,
              }
            : o
        )
      );
      appendAudit('ZP_STATUS', order.orderNumber, `Zmiana statusu: ${order.status} → ${nextStatus}`);
      return { ok: true, message: `Zaktualizowano status zlecenia ${order.orderNumber} na ${nextStatus}.` };
    },
    [productionOrders, recordInventoryMovement, appendAudit]
  );

  const deleteProductionOrder = useCallback(
    (orderId: string) => {
      const target = productionOrders.find((o) => o.id === orderId);
      setProductionOrders((prev) => prev.filter((o) => o.id !== orderId));
      if (target) appendAudit('ZP_USUN', target.orderNumber, 'Usunięto zlecenie produkcyjne');
    },
    [productionOrders, appendAudit]
  );

  const undo = useCallback(() => {
    const stack = undoStackRef.current;
    if (stack.length === 0) return;
    const last = stack[stack.length - 1];
    undoStackRef.current = stack.slice(0, -1);
    setProducts(last.products);
    setRations(last.rations);
    setCanUndo(undoStackRef.current.length > 0);
    appendAudit('COFNIJ', 'ERP', `Cofnięto operację: ${last.label}`);
  }, [appendAudit]);

  const activeNode = useMemo(
    () => ERP_NODE_BY_ID[activeNodeId] ?? ERP_TREE_SECTIONS[0].nodes[0],
    [activeNodeId]
  );
  const activeSectionLabel = useMemo(
    () => ERP_SECTION_BY_NODE_ID[activeNodeId]?.label ?? 'CENTRUM DOWODZENIA',
    [activeNodeId]
  );

  const value = useMemo<ErpContextValue>(
    () => ({
      activeNodeId,
      activeNode,
      activeSectionLabel,
      selectNode,
      expandedSections,
      toggleSection,
      expandAllSections,
      collapseAllSections,
      favorites,
      toggleFavorite,
      sidebarWidth,
      setSidebarWidth,
      inspectorOpen,
      setInspectorOpen,
      inspectorRecord,
      setInspectorRecord,
      activeFilterPreset,
      setActiveFilterPreset,
      products,
      rations,
      activeRationId,
      setActiveRationId,
      inventory,
      inventoryMovements,
      productionOrders,
      auditLogs,
      createProduct,
      updateProduct,
      duplicateProduct,
      archiveProducts,
      bulkUpdateVerification,
      importProducts,
      reloadAirtableDataset,
      applyGoogleSheetsErpData,
      editingProductId,
      setEditingProductId,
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
      exportFullErpBackupJson,
      importFullErpBackupJson,
      recordInventoryMovement,
      updateInventoryMeta,
      createProductionOrder,
      updateProductionOrderStatus,
      deleteProductionOrder,
      canUndo,
      undo,
      toolbar,
      registerToolbar,
      statusMetrics,
      setStatusMetrics,
      lastSavedAt,
      globalSearchOpen,
      setGlobalSearchOpen,
      shortcutsModalOpen,
      setShortcutsModalOpen,
      aboutModalOpen,
      setAboutModalOpen,
    }),
    [
      activeNodeId,
      activeNode,
      activeSectionLabel,
      selectNode,
      expandedSections,
      toggleSection,
      expandAllSections,
      collapseAllSections,
      favorites,
      toggleFavorite,
      sidebarWidth,
      setSidebarWidth,
      inspectorOpen,
      inspectorRecord,
      activeFilterPreset,
      products,
      rations,
      activeRationId,
      inventory,
      inventoryMovements,
      productionOrders,
      auditLogs,
      createProduct,
      updateProduct,
      duplicateProduct,
      archiveProducts,
      bulkUpdateVerification,
      importProducts,
      reloadAirtableDataset,
      applyGoogleSheetsErpData,
      editingProductId,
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
      exportFullErpBackupJson,
      importFullErpBackupJson,
      recordInventoryMovement,
      updateInventoryMeta,
      createProductionOrder,
      updateProductionOrderStatus,
      deleteProductionOrder,
      canUndo,
      undo,
      toolbar,
      registerToolbar,
      statusMetrics,
      setStatusMetrics,
      lastSavedAt,
      globalSearchOpen,
      shortcutsModalOpen,
      aboutModalOpen,
    ]
  );

  return React.createElement(ErpContext.Provider, { value }, children);
};

export function useErp(): ErpContextValue {
  const ctx = useContext(ErpContext);
  if (!ctx) {
    throw new Error('useErp must be used within ErpProvider');
  }
  return ctx;
}
