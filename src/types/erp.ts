export type QualityStatus = 'GREEN' | 'YELLOW' | 'RED' | 'GRAY';

export type VerificationStatus = 'VERIFIED' | 'NEEDS_REVIEW' | 'INCOMPLETE' | 'REJECTED';

export type ProductKind = 'FOOD' | 'NON_FOOD' | 'PACKAGING' | 'RATION';

export type RationIngredientCategory =
  | '01_DANIA_GLOWNE'
  | '02_PIECZYWO_HERBATNIKI'
  | '03_SMAROWIDLA'
  | '04_NAPOJE'
  | '05_PRZEKASKI'
  | '06_OLEJE_PRZYPRAWY'
  | '07_AKCESORIA'
  | '08_PODGRZEWACZE'
  | '09_OPAKOWANIA'
  | '10_DODATKI_GADZETY';

export const RATION_CATEGORY_LABELS: Record<RationIngredientCategory, string> = {
  '01_DANIA_GLOWNE': '01. Dania główne',
  '02_PIECZYWO_HERBATNIKI': '02. Pieczywo i herbatniki',
  '03_SMAROWIDLA': '03. Smarowidła',
  '04_NAPOJE': '04. Napoje',
  '05_PRZEKASKI': '05. Przekąski',
  '06_OLEJE_PRZYPRAWY': '06. Oleje i przyprawy',
  '07_AKCESORIA': '07. Akcesoria',
  '08_PODGRZEWACZE': '08. Podgrzewacze',
  '09_OPAKOWANIA': '09. Opakowania',
  '10_DODATKI_GADZETY': '10. Dodatki i gadżety',
};

export interface ProductChangeLogEntry {
  id: string;
  timestamp: string;
  user: string;
  field: string;
  oldValue: string;
  newValue: string;
}

export interface SkuProduct {
  id: string;
  sku: string;
  name: string;
  tradeName: string | null;
  kind: ProductKind;
  category: string;
  subcategory: string | null;
  rationCategory: RationIngredientCategory;
  manufacturer: string | null;
  supplier: string | null;
  countryOfOrigin: string | null;
  ean: string | null;
  packWeightG: number | null;
  portionWeightG: number | null;
  unit: string;
  portionsCount: number | null;
  kcalPer100g: number | null;
  kcalPerPortion: number | null;
  proteinG: number | null;
  fatG: number | null;
  carbsG: number | null;
  sugarsG: number | null;
  fiberG: number | null;
  saltG: number | null;
  allergens: string | null;
  ingredients: string | null;
  shelfLifeMonths: number | null;
  storageConditions: string | null;
  retailPricePln: number | null;
  wholesalePricePln: number | null;
  unitPricePln: number | null;
  rationComponentPricePln: number | null;
  sourcePrice?: number | null;
  sourceCurrency?: string | null;
  sourcePriceLabel?: string | null;
  portionLabel?: string | null;
  vatPercent: number | null;
  moq: number | null;
  manufacturerUrl: string | null;
  productUrl: string | null;
  imageUrl: string | null;
  documentation: string | null;
  dataSource: string | null;
  verifiedAt: string | null;
  verificationStatus: VerificationStatus;
  notes: string;
  isArchived: boolean;
  isSamplePurchased: boolean;
  mealSlot: 'BREAKFAST' | 'LUNCH' | 'DINNER' | 'SNACK' | 'NONE';
  updatedAt: string;
  changeHistory: ProductChangeLogEntry[];
  airtableRecordId?: string | null;
  rationLineCode?: string | null;
  rationLineOrder?: number | null;
  airtablePiUrl?: string | null;
}

export interface RationItem {
  id: string;
  productId: string;
  category: RationIngredientCategory;
  quantity: number;
  note?: string;
}

export interface RationRuleSet {
  code: string;
  label: string;
  minPositions: number;
  minKcal: number | null;
  maxWeightG: number | null;
  minShelfLifeMonths: number;
  minMainDishes: number;
  requireFrh: boolean;
  requireBreakfastAndLunch: boolean;
  requireUtilityAccessory: boolean;
  requiredCategories: RationIngredientCategory[];
}

export interface RationVersionSnapshot {
  version: string;
  createdAt: string;
  createdBy: string;
  note: string;
  items: {
    productId: string;
    sku: string;
    name: string;
    category: RationIngredientCategory;
    quantity: number;
    snapshotPricePln: number | null;
    snapshotWeightG: number | null;
    snapshotKcal: number | null;
    snapshotShelfLifeMonths: number | null;
  }[];
  summary: {
    positionsCount: number;
    piecesCount: number;
    totalWeightG: number;
    totalKcal: number;
    totalProductionCostPln: number | null;
    marginPercent: number | null;
  };
}

export interface RationRecord {
  id: string;
  code: string;
  name: string;
  profile: 'LIGHT_12H' | 'PREMIUM' | 'CUSTOM';
  version: string;
  status: 'ACTIVE' | 'DRAFT' | 'REVIEW' | 'ARCHIVED';
  packagingCostPln: number | null;
  assemblyCostPln: number | null;
  salePriceNetPln: number | null;
  vatPercent: number;
  items: RationItem[];
  versions: RationVersionSnapshot[];
  rules: RationRuleSet;
  updatedAt: string;
  dataOrigin?: 'AIRTABLE_CSV' | 'DEMO' | 'LOCAL' | 'SUPABASE';
  notes?: string;
}

export interface QualityCheckIssue {
  code: string;
  severity: 'ERROR' | 'WARN' | 'INFO';
  message: string;
  field?: string;
}

export interface QualityCheckResult {
  status: QualityStatus;
  completenessPercent: number;
  issues: QualityCheckIssue[];
}

export interface ErpAuditLogEntry {
  id: string;
  timestamp: string;
  user: string;
  action: string;
  target: string;
  detail: string;
}

export interface ErpSavedView {
  id: string;
  name: string;
  gridId: string;
  hiddenColumns: string[];
  columnOrder: string[];
  columnWidths: Record<string, number>;
  sortKey: string | null;
  sortDir: 'asc' | 'desc';
}

export interface ToolbarCapabilities {
  new?: () => void;
  open?: () => void;
  save?: () => void;
  edit?: () => void;
  duplicate?: () => void;
  delete?: () => void;
  refresh?: () => void;
  undo?: () => void;
  import?: () => void;
  export?: () => void;
  print?: () => void;
  search?: () => void;
  filter?: () => void;
}

export interface InspectorRecord {
  kind: 'PRODUCT' | 'RATION' | 'TASK' | 'SUPPLIER' | 'OFFER' | 'REPORT' | 'APPROVAL' | 'INFO';
  id: string;
  title: string;
  subtitle?: string;
  status?: string;
  fields: { label: string; value: string }[];
  actionLabel?: string;
  onAction?: () => void;
}

export interface ErpStatusMetrics {
  totalRecords: number;
  visibleRecords: number;
  selectedRecords: number;
  activeFilters: string;
  saveState: 'SAVED' | 'UNSAVED' | 'SAVING';
}

export interface InventoryEntry {
  productId: string;
  onHandQty: number;
  reservedQty: number;
  minAlertQty: number;
  location: string;
  batchCode: string;
  expiryDate: string | null;
  updatedAt: string;
}

export type InventoryMovementType =
  | 'RECEIPT'
  | 'ISSUE'
  | 'RESERVE'
  | 'RELEASE'
  | 'ADJUST'
  | 'PRODUCTION_CONSUME'
  | 'PRODUCTION_OUTPUT';

export interface InventoryMovement {
  id: string;
  timestamp: string;
  type: InventoryMovementType;
  productId: string;
  sku: string;
  productName: string;
  qtyDelta: number;
  batchCode: string;
  reference: string;
  note: string;
}

export type ProductionOrderStatus = 'PLANNED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';

export interface ProductionOrderLine {
  productId: string;
  sku: string;
  name: string;
  requiredQty: number;
  moqQty: number;
  unitCostPln: number | null;
}

export interface ProductionOrder {
  id: string;
  orderNumber: string;
  rationId: string;
  rationCode: string;
  rationName: string;
  batchCode: string;
  batchSize: number;
  status: ProductionOrderStatus;
  plannedDate: string;
  completedAt: string | null;
  unitCostNetPln: number;
  totalCostNetPln: number;
  totalCashOutflowNetPln: number;
  salePriceNetPln: number;
  wastePercent: number;
  packagingPerUnitPln: number;
  laborPerUnitPln: number;
  transportTotalPln: number;
  notes: string;
  dataOrigin: 'DEMO' | 'LOCAL';
  lines: ProductionOrderLine[];
  createdAt: string;
  updatedAt: string;
}

