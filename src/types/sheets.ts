export type SheetDbStatus =
  | 'CONNECTED'
  | 'ERROR'
  | 'FORBIDDEN'
  | 'UNAUTHORIZED'
  | 'NOT_FOUND'
  | 'EMPTY';

export type SheetsDatabaseKey =
  | 'PRODUCT_INTELLIGENCE'
  | 'PRODUCT_RESEARCH'
  | 'LIGHT_12H'
  | 'PURCHASED_PRODUCTS'
  | 'RATIONS_ASSEMBLY'
  | 'TASKS'
  | 'CONFIGURATOR'
  | 'MIGRATION_INDEX';

export interface SheetDatabaseMeta {
  id: string;
  key: SheetsDatabaseKey;
  order: number;
  label: string;
  spreadsheetId: string;
  description: string;
  primaryTableHint?: string;
  targetModules: string[];
}

export interface SheetsConfigResponse {
  driveFolderUrl: string;
  expectedTotalTables: number;
  readOnlyMode: boolean;
  writeEnabled: boolean;
  authMode: string;
  requiredScope: string;
  databases: SheetDatabaseMeta[];
}

export interface SheetHeaderMapping {
  header: string;
  normalized: string;
  mappedField: string | null;
  nonEmptyCount: number;
  missingCount: number;
  missingPercent: number;
}

export interface SheetDuplicateEntry {
  column: string;
  value: string;
  rows: number[];
}

export interface ParsedSheetTable {
  spreadsheetKey: SheetsDatabaseKey;
  spreadsheetLabel: string;
  spreadsheetId: string;
  sheetId: number;
  title: string;
  index: number;
  gridRowCount: number;
  gridColumnCount: number;
  headers: string[];
  rowCount: number;
  columnCount: number;
  records: Record<string, string>[];
  airtableIdColumn: string | null;
  keyColumn: string | null;
  headerMappings: SheetHeaderMapping[];
  duplicates: SheetDuplicateEntry[];
  missingKeyRows: number[];
  missingDataSummary: {
    totalCells: number;
    emptyCells: number;
    completenessPercent: number;
  };
  readAt: string;
}

export interface ParsedDatabaseResult {
  id: string;
  key: SheetsDatabaseKey;
  order: number;
  label: string;
  spreadsheetId: string;
  spreadsheetTitle: string | null;
  description: string;
  primaryTableHint?: string;
  targetModules: string[];
  status: SheetDbStatus;
  httpStatus: number | null;
  tablesCount: number;
  recordsCount: number;
  duplicatesCount: number;
  missingKeyRowsCount: number;
  lastReadAt: string;
  durationMs: number;
  errorMessage: string | null;
  tables: ParsedSheetTable[];
}

export interface SheetsOperationLog {
  id: string;
  timestamp: string;
  level: 'INFO' | 'WARN' | 'ERROR';
  scope: string;
  message: string;
  durationMs?: number;
}

export interface SheetsSyncSnapshot {
  syncedAt: string;
  readOnlyMode: boolean;
  writeEnabled: boolean;
  totalDatabases: number;
  connectedDatabases: number;
  totalTables: number;
  totalRecords: number;
  totalDuplicates: number;
  totalErrors: number;
  databases: ParsedDatabaseResult[];
  logs: SheetsOperationLog[];
}

export interface PurchasedProductRow {
  id: string;
  airtableRecordId: string | null;
  name: string;
  supplier: string | null;
  category: string | null;
  quantity: number | null;
  amount: number | null;
  currency: string | null;
  date: string | null;
  status: string | null;
  documentRef: string | null;
  notes: string | null;
  sourceTable: string;
}

export interface ResearchRecordRow {
  id: string;
  airtableRecordId: string | null;
  title: string;
  supplierOrBrand: string | null;
  category: string | null;
  priceLabel: string | null;
  status: string | null;
  sourceUrl: string | null;
  notes: string | null;
  sourceTable: string;
}

export interface MigrationIndexRow {
  id: string;
  baseName: string;
  tableName: string;
  expectedRows: string;
  status: string;
  notes: string;
}
