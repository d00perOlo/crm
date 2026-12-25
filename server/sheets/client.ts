import { MILVITA_SPREADSHEETS, isWriteEnabled, type MilvitaSpreadsheetDef } from './config.ts';

export type SheetDbStatus = 'CONNECTED' | 'ERROR' | 'FORBIDDEN' | 'UNAUTHORIZED' | 'NOT_FOUND' | 'EMPTY';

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
  spreadsheetKey: MilvitaSpreadsheetDef['key'];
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
  key: MilvitaSpreadsheetDef['key'];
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

const MAX_LOGS = 250;
const logBuffer: SheetsOperationLog[] = [];

export function pushSheetsLog(
  level: SheetsOperationLog['level'],
  scope: string,
  message: string,
  durationMs?: number
): SheetsOperationLog {
  const entry: SheetsOperationLog = {
    id: `slog-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
    timestamp: new Date().toISOString(),
    level,
    scope,
    message,
    durationMs,
  };
  logBuffer.unshift(entry);
  if (logBuffer.length > MAX_LOGS) {
    logBuffer.length = MAX_LOGS;
  }
  return entry;
}

export function getSheetsLogs(): SheetsOperationLog[] {
  return [...logBuffer];
}

function normalizeHeader(input: string): string {
  return input
    .replace(/ł/g, 'l')
    .replace(/Ł/g, 'l')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

const HEADER_FIELD_ALIASES: Record<string, string> = {
  record_id: 'airtableRecordId',
  airtable_record_id: 'airtableRecordId',
  airtable_id: 'airtableRecordId',
  product_id: 'sku',
  sku: 'sku',
  kod: 'code',
  supplier_id: 'supplierCode',
  task_id: 'taskId',
  komponent: 'name',
  nazwa: 'name',
  product_name: 'name',
  supplier_name: 'supplierName',
  title: 'title',
  zadanie: 'title',
  grupa: 'group',
  kategoria: 'category',
  category: 'category',
  supplier_type: 'supplierType',
  masa_razem_g: 'weightG',
  weight_g: 'weightG',
  gramatura: 'weightG',
  porcja_jednostkowa: 'portionLabel',
  kcal_razem: 'kcal',
  kcal: 'kcal',
  bialko_g: 'proteinG',
  tluszcz_g: 'fatG',
  weglowodany_g: 'carbsG',
  cena_jednostkowa: 'unitPrice',
  unit_price: 'unitPrice',
  price: 'unitPrice',
  kwota: 'amount',
  total: 'amount',
  waluta: 'currency',
  currency: 'currency',
  status: 'status',
  verification_status: 'verificationStatus',
  trwalosc: 'shelfLife',
  uwagi: 'notes',
  notes: 'notes',
  zrodlo: 'sourceUrl',
  source_url: 'sourceUrl',
  website: 'website',
  dokumentacja: 'documentationUrl',
  nip: 'nip',
  contact_email: 'contactEmail',
  email: 'contactEmail',
  contact_phone: 'contactPhone',
  phone: 'contactPhone',
  ean: 'ean',
  moq: 'moq',
  ilosc: 'quantity',
  quantity: 'quantity',
  lp: 'lineOrder',
  priorytet: 'priority',
  priority: 'priority',
  termin: 'dueDate',
  due_date: 'dueDate',
  created_time: 'createdAt',
  pozycja_w_product_intelligence: 'piUrl',
};

function detectMappedField(header: string): string | null {
  const norm = normalizeHeader(header);
  if (HEADER_FIELD_ALIASES[norm]) return HEADER_FIELD_ALIASES[norm];
  if (norm.includes('record_id') || norm === 'airtable_id') return 'airtableRecordId';
  if (norm.includes('ean') || norm.includes('gtin')) return 'ean';
  if (norm.includes('email')) return 'contactEmail';
  if (norm.includes('telefon') || norm.includes('phone')) return 'contactPhone';
  if (norm.includes('website') || norm.includes('www')) return 'website';
  if (norm.includes('price') || norm.includes('cena')) return 'unitPrice';
  if (norm.includes('currency') || norm.includes('walut')) return 'currency';
  if (norm.includes('status')) return 'status';
  if (norm.includes('uwag') || norm.includes('note')) return 'notes';
  return null;
}

function detectAirtableIdColumn(headers: string[]): string | null {
  const candidates = headers.map((h) => ({ raw: h, norm: normalizeHeader(h) }));
  return (
    candidates.find((c) => c.norm === 'record_id')?.raw ??
    candidates.find((c) => c.norm === 'airtable_record_id')?.raw ??
    candidates.find((c) => c.norm === 'airtable_id')?.raw ??
    candidates.find((c) => c.norm.includes('record_id'))?.raw ??
    null
  );
}

function detectKeyColumn(headers: string[]): string | null {
  const priority = ['product_id', 'supplier_id', 'task_id', 'kod', 'sku', 'ean', 'record_id', 'id', 'table_name', 'tabela', 'title', 'nazwa'];
  const normalized = headers.map((h) => ({ raw: h, norm: normalizeHeader(h) }));
  for (const key of priority) {
    const found = normalized.find((c) => c.norm === key);
    if (found) return found.raw;
  }
  return headers[0] ?? null;
}

function escapeSheetTitleForA1(title: string): string {
  return `'${title.replace(/'/g, "''")}'`;
}

function mapHttpError(status: number, rawMessage: string): { status: SheetDbStatus; message: string } {
  if (status === 401) {
    return {
      status: 'UNAUTHORIZED',
      message: 'Token Google wygasł lub jest nieprawidłowy (401). Zaloguj się ponownie przez Google.',
    };
  }
  if (status === 403) {
    return {
      status: 'FORBIDDEN',
      message: `Brak dostępu do arkusza (403). Udostępnij arkusz swojemu kontu Google lub sprawdź uprawnienia. Szczegóły: ${rawMessage}`,
    };
  }
  if (status === 404) {
    return {
      status: 'NOT_FOUND',
      message: `Nie znaleziono arkusza o podanym identyfikatorze (404). ${rawMessage}`,
    };
  }
  return {
    status: 'ERROR',
    message: `Błąd Google Sheets API (${status}): ${rawMessage}`,
  };
}

export function extractBearerToken(authHeader: string | undefined): string | null {
  if (!authHeader) return null;
  const trimmed = authHeader.trim();
  const match = /^Bearer\s+([A-Za-z0-9._\-~+/]+=*)$/i.exec(trimmed);
  if (!match) return null;
  return match[1];
}

async function fetchGoogleJson<T>(
  url: string,
  accessToken: string
): Promise<{ ok: true; data: T } | { ok: false; status: number; message: string }> {
  // Enforce Google Sheets API host allowlist
  const parsed = new URL(url);
  if (parsed.protocol !== 'https:' || parsed.hostname !== 'sheets.googleapis.com') {
    throw new Error('Blocked outbound request outside sheets.googleapis.com');
  }

  const res = await fetch(parsed.toString(), {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: 'application/json',
    },
  });

  if (!res.ok) {
    let rawMsg = res.statusText;
    try {
      const errBody = (await res.json()) as { error?: { message?: string } };
      if (errBody?.error?.message) rawMsg = errBody.error.message;
    } catch {
      // ignore json parse failure
    }
    return { ok: false, status: res.status, message: rawMsg };
  }

  const data = (await res.json()) as T;
  return { ok: true, data };
}

interface SpreadsheetMetaResponse {
  properties?: { title?: string };
  sheets?: {
    properties?: {
      sheetId?: number;
      title?: string;
      index?: number;
      gridProperties?: { rowCount?: number; columnCount?: number };
    };
  }[];
}

interface BatchGetResponse {
  valueRanges?: {
    range?: string;
    values?: string[][];
  }[];
}

function buildParsedTable(
  def: MilvitaSpreadsheetDef,
  sheetMeta: { sheetId: number; title: string; index: number; gridRowCount: number; gridColumnCount: number },
  rawValues: string[][],
  readAt: string
): ParsedSheetTable {
  const nonEmptyRows = rawValues.filter((r) => Array.isArray(r) && r.some((cell) => String(cell ?? '').trim() !== ''));
  if (nonEmptyRows.length === 0) {
    return {
      spreadsheetKey: def.key,
      spreadsheetLabel: def.label,
      spreadsheetId: def.spreadsheetId,
      sheetId: sheetMeta.sheetId,
      title: sheetMeta.title,
      index: sheetMeta.index,
      gridRowCount: sheetMeta.gridRowCount,
      gridColumnCount: sheetMeta.gridColumnCount,
      headers: [],
      rowCount: 0,
      columnCount: 0,
      records: [],
      airtableIdColumn: null,
      keyColumn: null,
      headerMappings: [],
      duplicates: [],
      missingKeyRows: [],
      missingDataSummary: { totalCells: 0, emptyCells: 0, completenessPercent: 0 },
      readAt,
    };
  }

  // Ensure unique header names when a sheet has blank or duplicated headers
  const rawHeaders = nonEmptyRows[0].map((h, i) => {
    const clean = String(h ?? '').trim();
    return clean || `KOLUMNA_${i + 1}`;
  });
  const headerCounts = new Map<string, number>();
  const headers = rawHeaders.map((h) => {
    const c = (headerCounts.get(h) ?? 0) + 1;
    headerCounts.set(h, c);
    return c === 1 ? h : `${h}_${c}`;
  });

  const dataRows = nonEmptyRows.slice(1);
  const records: Record<string, string>[] = dataRows.map((row) => {
    const rec: Record<string, string> = {};
    headers.forEach((h, idx) => {
      rec[h] = row[idx] !== undefined && row[idx] !== null ? String(row[idx]).trim() : '';
    });
    return rec;
  });

  const airtableIdColumn = detectAirtableIdColumn(headers);
  const keyColumn = detectKeyColumn(headers);

  let totalCells = 0;
  let emptyCells = 0;
  const headerMappings: SheetHeaderMapping[] = headers.map((header) => {
    let nonEmpty = 0;
    let missing = 0;
    for (const rec of records) {
      totalCells += 1;
      if (rec[header] && rec[header].trim() !== '') {
        nonEmpty += 1;
      } else {
        missing += 1;
        emptyCells += 1;
      }
    }
    return {
      header,
      normalized: normalizeHeader(header),
      mappedField: detectMappedField(header),
      nonEmptyCount: nonEmpty,
      missingCount: missing,
      missingPercent: records.length > 0 ? Math.round((missing / records.length) * 100) : 0,
    };
  });

  // Duplicate detection on Airtable Record ID + primary key column
  const dupCols = Array.from(new Set([airtableIdColumn, keyColumn].filter((c): c is string => Boolean(c))));
  const duplicates: SheetDuplicateEntry[] = [];
  for (const col of dupCols) {
    const seen = new Map<string, number[]>();
    records.forEach((rec, idx) => {
      const val = (rec[col] ?? '').trim();
      if (!val) return;
      const list = seen.get(val) ?? [];
      list.push(idx + 2); // 1-based row number in Google Sheet (header = row 1)
      seen.set(val, list);
    });
    for (const [value, rows] of seen.entries()) {
      if (rows.length > 1) {
        duplicates.push({ column: col, value, rows });
      }
    }
  }

  const missingKeyRows: number[] = [];
  if (keyColumn) {
    records.forEach((rec, idx) => {
      if (!(rec[keyColumn] ?? '').trim()) {
        missingKeyRows.push(idx + 2);
      }
    });
  }

  const completenessPercent =
    totalCells > 0 ? Math.round(((totalCells - emptyCells) / totalCells) * 100) : 0;

  return {
    spreadsheetKey: def.key,
    spreadsheetLabel: def.label,
    spreadsheetId: def.spreadsheetId,
    sheetId: sheetMeta.sheetId,
    title: sheetMeta.title,
    index: sheetMeta.index,
    gridRowCount: sheetMeta.gridRowCount,
    gridColumnCount: sheetMeta.gridColumnCount,
    headers,
    rowCount: records.length,
    columnCount: headers.length,
    records,
    airtableIdColumn,
    keyColumn,
    headerMappings,
    duplicates,
    missingKeyRows,
    missingDataSummary: { totalCells, emptyCells, completenessPercent },
    readAt,
  };
}

export async function readSpreadsheetDatabase(
  def: MilvitaSpreadsheetDef,
  accessToken: string
): Promise<ParsedDatabaseResult> {
  const startedAt = Date.now();
  const readAt = new Date().toISOString();

  const metaUrl = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    def.spreadsheetId
  )}?fields=properties.title,sheets.properties(sheetId,title,index,gridProperties)`;

  const metaRes = await fetchGoogleJson<SpreadsheetMetaResponse>(metaUrl, accessToken);
  if (!metaRes.ok) {
    const mappedErr = mapHttpError(metaRes.status, metaRes.message);
    const durationMs = Date.now() - startedAt;
    pushSheetsLog('ERROR', def.label, mappedErr.message, durationMs);
    return {
      id: def.id,
      key: def.key,
      order: def.order,
      label: def.label,
      spreadsheetId: def.spreadsheetId,
      spreadsheetTitle: null,
      description: def.description,
      primaryTableHint: def.primaryTableHint,
      targetModules: def.targetModules,
      status: mappedErr.status,
      httpStatus: metaRes.status,
      tablesCount: 0,
      recordsCount: 0,
      duplicatesCount: 0,
      missingKeyRowsCount: 0,
      lastReadAt: readAt,
      durationMs,
      errorMessage: mappedErr.message,
      tables: [],
    };
  }

  const sheetMetas = (metaRes.data.sheets ?? [])
    .map((s) => ({
      sheetId: s.properties?.sheetId ?? 0,
      title: s.properties?.title ?? 'Sheet',
      index: s.properties?.index ?? 0,
      gridRowCount: s.properties?.gridProperties?.rowCount ?? 0,
      gridColumnCount: s.properties?.gridProperties?.columnCount ?? 0,
    }))
    .sort((a, b) => a.index - b.index);

  const tables: ParsedSheetTable[] = [];
  const CHUNK_SIZE = 12;

  for (let i = 0; i < sheetMetas.length; i += CHUNK_SIZE) {
    const chunk = sheetMetas.slice(i, i + CHUNK_SIZE);
    const params = new URLSearchParams();
    params.set('valueRenderOption', 'FORMATTED_VALUE');
    params.set('majorDimension', 'ROWS');
    chunk.forEach((m) => params.append('ranges', escapeSheetTitleForA1(m.title)));

    const batchUrl = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      def.spreadsheetId
    )}/values:batchGet?${params.toString()}`;

    const batchRes = await fetchGoogleJson<BatchGetResponse>(batchUrl, accessToken);
    if (!batchRes.ok) {
      const mappedErr = mapHttpError(batchRes.status, batchRes.message);
      const durationMs = Date.now() - startedAt;
      pushSheetsLog('ERROR', def.label, mappedErr.message, durationMs);
      return {
        id: def.id,
        key: def.key,
        order: def.order,
        label: def.label,
        spreadsheetId: def.spreadsheetId,
        spreadsheetTitle: metaRes.data.properties?.title ?? def.label,
        description: def.description,
        primaryTableHint: def.primaryTableHint,
        targetModules: def.targetModules,
        status: mappedErr.status,
        httpStatus: batchRes.status,
        tablesCount: tables.length,
        recordsCount: tables.reduce((s, t) => s + t.rowCount, 0),
        duplicatesCount: tables.reduce((s, t) => s + t.duplicates.length, 0),
        missingKeyRowsCount: tables.reduce((s, t) => s + t.missingKeyRows.length, 0),
        lastReadAt: readAt,
        durationMs,
        errorMessage: mappedErr.message,
        tables,
      };
    }

    const valueRanges = batchRes.data.valueRanges ?? [];
    chunk.forEach((meta, idx) => {
      const rawValues = valueRanges[idx]?.values ?? [];
      tables.push(buildParsedTable(def, meta, rawValues, readAt));
    });
  }

  const durationMs = Date.now() - startedAt;
  const recordsCount = tables.reduce((s, t) => s + t.rowCount, 0);
  const duplicatesCount = tables.reduce((s, t) => s + t.duplicates.length, 0);
  const missingKeyRowsCount = tables.reduce((s, t) => s + t.missingKeyRows.length, 0);

  pushSheetsLog(
    duplicatesCount > 0 ? 'WARN' : 'INFO',
    def.label,
    `Odczytano ${tables.length} tabel / ${recordsCount} rekordów${
      duplicatesCount > 0 ? ` (duplikaty: ${duplicatesCount})` : ''
    }.`,
    durationMs
  );

  return {
    id: def.id,
    key: def.key,
    order: def.order,
    label: def.label,
    spreadsheetId: def.spreadsheetId,
    spreadsheetTitle: metaRes.data.properties?.title ?? def.label,
    description: def.description,
    primaryTableHint: def.primaryTableHint,
    targetModules: def.targetModules,
    status: tables.length === 0 ? 'EMPTY' : 'CONNECTED',
    httpStatus: 200,
    tablesCount: tables.length,
    recordsCount,
    duplicatesCount,
    missingKeyRowsCount,
    lastReadAt: readAt,
    durationMs,
    errorMessage: null,
    tables,
  };
}

export async function syncAllDatabases(
  accessToken: string,
  filterIds?: string[]
): Promise<SheetsSyncSnapshot> {
  const targets =
    filterIds && filterIds.length > 0
      ? MILVITA_SPREADSHEETS.filter((d) => filterIds.includes(d.id))
      : MILVITA_SPREADSHEETS;

  pushSheetsLog(
    'INFO',
    'SYNC',
    `Rozpoczęto odczyt READ-ONLY z ${targets.length} baz Google Sheets...`
  );

  // Run with bounded concurrency (max 3 parallel calls) to respect API rate limits
  const results: ParsedDatabaseResult[] = [];
  const CONCURRENCY = 3;
  for (let i = 0; i < targets.length; i += CONCURRENCY) {
    const batch = targets.slice(i, i + CONCURRENCY);
    const settled = await Promise.all(batch.map((def) => readSpreadsheetDatabase(def, accessToken)));
    results.push(...settled);
  }

  results.sort((a, b) => a.order - b.order);

  const connectedDatabases = results.filter((r) => r.status === 'CONNECTED' || r.status === 'EMPTY').length;
  const totalTables = results.reduce((s, r) => s + r.tablesCount, 0);
  const totalRecords = results.reduce((s, r) => s + r.recordsCount, 0);
  const totalDuplicates = results.reduce((s, r) => s + r.duplicatesCount, 0);
  const totalErrors = results.filter((r) => r.errorMessage !== null).length;

  pushSheetsLog(
    totalErrors > 0 ? 'WARN' : 'INFO',
    'SYNC',
    `Zakończono odczyt: ${connectedDatabases}/${results.length} baz OK, ${totalTables} tabel, ${totalRecords} rekordów, ${totalErrors} błędów.`
  );

  return {
    syncedAt: new Date().toISOString(),
    readOnlyMode: !isWriteEnabled(),
    writeEnabled: isWriteEnabled(),
    totalDatabases: results.length,
    connectedDatabases,
    totalTables,
    totalRecords,
    totalDuplicates,
    totalErrors,
    databases: results,
    logs: getSheetsLogs(),
  };
}
