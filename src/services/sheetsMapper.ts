import type { ProductKind, RationIngredientCategory, RationRecord, SkuProduct } from '../types/erp';
import type { OperationalTask, SupplierRecord } from '../types/milvita';
import type {
  MigrationIndexRow,
  ParsedDatabaseResult,
  ParsedSheetTable,
  PurchasedProductRow,
  ResearchRecordRow,
  SheetsSyncSnapshot,
} from '../types/sheets';

function normKey(s: string): string {
  return s
    .replace(/ł/g, 'l')
    .replace(/Ł/g, 'l')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function getField(rec: Record<string, string>, aliases: string[]): string {
  const entries = Object.entries(rec);
  const byNorm = new Map(entries.map(([k, v]) => [normKey(k), v]));
  for (const a of aliases) {
    const val = byNorm.get(normKey(a));
    if (val !== undefined && val.trim() !== '') return val.trim();
  }
  return '';
}

function parsePlNumber(raw: string): number | null {
  if (!raw) return null;
  const cleaned = raw
    .replace(/\u00a0/g, '')
    .replace(/\s+/g, '')
    .replace(/PLN|EUR|USD|zł|g|kcal|ml/gi, '')
    .replace(',', '.');
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

function extractAirtableLinkName(raw: string): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      if (Array.isArray(parsed) && parsed[0] && typeof parsed[0] === 'object' && 'name' in parsed[0]) {
        return String((parsed[0] as { name: unknown }).name ?? '').trim();
      }
      if (parsed && typeof parsed === 'object' && 'name' in parsed) {
        return String((parsed as { name: unknown }).name ?? '').trim();
      }
    } catch {
      // fall through
    }
  }
  return trimmed;
}

export function isSafeHttpUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function findTable(
  db: ParsedDatabaseResult | undefined,
  predicate: (t: ParsedSheetTable) => boolean
): ParsedSheetTable | undefined {
  if (!db) return undefined;
  return db.tables.find(predicate);
}

function guessProductKind(rawCat: string, name: string): ProductKind {
  const txt = `${rawCat} ${name}`.toLowerCase();
  if (txt.includes('opakowan') || txt.includes('doypack') || txt.includes('pouch') || txt.includes('laminat')) {
    return 'PACKAGING';
  }
  if (
    txt.includes('wyposa') ||
    txt.includes('akcesor') ||
    txt.includes('podgrzewacz') ||
    txt.includes('frh') ||
    txt.includes('łyżk') ||
    txt.includes('chusteczk') ||
    txt.includes('woreczek') ||
    txt.includes('opaska') ||
    txt.includes('naszywk') ||
    txt.includes('aquatabs')
  ) {
    return 'NON_FOOD';
  }
  return 'FOOD';
}

function guessRationCategory(kind: ProductKind, rawCat: string, name: string): RationIngredientCategory {
  const txt = `${rawCat} ${name}`.toLowerCase();
  if (kind === 'PACKAGING') return '09_OPAKOWANIA';
  if (kind === 'NON_FOOD') {
    if (txt.includes('frh') || txt.includes('podgrzewacz')) return '08_PODGRZEWACZE';
    if (txt.includes('naszywk') || txt.includes('gadżet')) return '10_DODATKI_GADZETY';
    return '07_AKCESORIA';
  }
  if (txt.includes('danie') || txt.includes('tikka') || txt.includes('owsiank') || txt.includes('główne')) {
    return '01_DANIA_GLOWNE';
  }
  if (txt.includes('herbatnik') || txt.includes('pieczyw') || txt.includes('suchar') || txt.includes('panzerplatten')) {
    return '02_PIECZYWO_HERBATNIKI';
  }
  if (txt.includes('dżem') || txt.includes('miód') || txt.includes('smarow')) return '03_SMAROWIDLA';
  if (txt.includes('kawa') || txt.includes('herbat') || txt.includes('isotonic') || txt.includes('mleko') || txt.includes('napój')) {
    return '04_NAPOJE';
  }
  if (txt.includes('oliw') || txt.includes('sos') || txt.includes('sól') || txt.includes('pieprz') || txt.includes('przypraw')) {
    return '06_OLEJE_PRZYPRAWY';
  }
  return '05_PRZEKASKI';
}

function mapVerificationStatus(raw: string): SkuProduct['verificationStatus'] {
  const u = raw.toUpperCase();
  if (u.includes('VERIFIED') || u.includes('ZATWIERD') || u === 'OK' || u.includes('GOTOW')) return 'VERIFIED';
  if (u.includes('REJECT') || u.includes('ODRZU')) return 'REJECTED';
  if (u.includes('REVIEW') || u.includes('ROBOCZ') || u.includes('SPRAWDZ')) return 'NEEDS_REVIEW';
  return 'INCOMPLETE';
}

function mapPriority(raw: string): OperationalTask['priority'] {
  const u = raw.toUpperCase();
  if (u.includes('CRIT') || u.includes('KRYT') || u.includes('P0')) return 'CRITICAL';
  if (u.includes('HIGH') || u.includes('WYSOK') || u.includes('P1')) return 'HIGH';
  if (u.includes('LOW') || u.includes('NISK') || u.includes('P3')) return 'LOW';
  return 'MEDIUM';
}

function mapTaskStatus(raw: string): OperationalTask['status'] {
  const u = raw.toUpperCase();
  if (u.includes('DONE') || u.includes('ZAKOŃ') || u.includes('ZAKON') || u.includes('GOTOW')) return 'DONE';
  if (u.includes('APPROV') || u.includes('AKCEPT') || u.includes('REVIEW')) return 'AWAITING_APPROVAL';
  if (u.includes('PROG') || u.includes('TRAKC') || u.includes('WORK')) return 'IN_PROGRESS';
  return 'OPEN';
}

export interface MappedSheetsData {
  products: SkuProduct[];
  productsSourceTable: string | null;
  suppliers: SupplierRecord[];
  suppliersSourceTable: string | null;
  rations: RationRecord[];
  rationsSourceTable: string | null;
  purchasedProducts: PurchasedProductRow[];
  researchRows: ResearchRecordRow[];
  tasks: OperationalTask[];
  tasksSourceTable: string | null;
  migrationIndex: MigrationIndexRow[];
  configuratorTablesCount: number;
}

export function mapSheetsSnapshot(snapshot: SheetsSyncSnapshot): MappedSheetsData {
  const byKey = new Map(snapshot.databases.map((d) => [d.key, d]));
  const piDb = byKey.get('PRODUCT_INTELLIGENCE');
  const researchDb = byKey.get('PRODUCT_RESEARCH');
  const lightDb = byKey.get('LIGHT_12H');
  const purchasedDb = byKey.get('PURCHASED_PRODUCTS');
  const rationsDb = byKey.get('RATIONS_ASSEMBLY');
  const tasksDb = byKey.get('TASKS');
  const configDb = byKey.get('CONFIGURATOR');
  const indexDb = byKey.get('MIGRATION_INDEX');

  // 1) PRIMARY CATALOG: PRODUCT INTELLIGENCE / 03_PRODUCTS (strictly prioritized)
  const productsTable =
    findTable(piDb, (t) => normKey(t.title) === '03_products') ??
    findTable(piDb, (t) => normKey(t.title).includes('product') && t.rowCount > 0);

  const products: SkuProduct[] = [];
  const seenSku = new Set<string>();
  const seenAirtableId = new Set<string>();

  if (productsTable) {
    productsTable.records.forEach((rec, idx) => {
      const airtableRecordId =
        getField(rec, ['Record ID', 'airtable_record_id', 'Airtable ID']) || null;
      const rawSku = extractAirtableLinkName(
        getField(rec, ['PRODUCT_ID', 'SKU', 'Kod', 'Kod produktu', 'ID'])
      );
      const name = getField(rec, [
        'Product name',
        'Nazwa produktu',
        'Nazwa',
        'Komponent',
        'Name',
        'Title',
      ]);
      if (!name && !rawSku) return;
      if (airtableRecordId && seenAirtableId.has(airtableRecordId)) return;
      const sku = rawSku || airtableRecordId || `GS-PROD-${idx + 1}`;
      if (seenSku.has(sku)) return;
      seenSku.add(sku);
      if (airtableRecordId) seenAirtableId.add(airtableRecordId);

      const rawCategory = getField(rec, ['Category', 'Kategoria', 'Grupa', 'Group', 'Type']);
      const kind = guessProductKind(rawCategory, name || sku);
      const rationCategory = guessRationCategory(kind, rawCategory, name || sku);
      const weightG = parsePlNumber(
        getField(rec, ['Masa razem g', 'Masa g', 'Weight g', 'Gramatura', 'Net weight', 'Waga'])
      );
      const kcalPortion = parsePlNumber(getField(rec, ['kcal razem', 'kcal', 'Energia kcal', 'Energy kcal']));
      const kcal100 = parsePlNumber(getField(rec, ['kcal/100g', 'kcal_100g', 'Energy 100g']));
      const rawPriceStr = getField(rec, [
        'Cena jednostkowa',
        'Cena',
        'Unit price',
        'Price',
        'Cena netto',
        'Cena w racji',
      ]);
      const rawPrice = parsePlNumber(rawPriceStr);
      const currency = (getField(rec, ['Waluta', 'Currency']) || '').toUpperCase() || null;
      const isPln = (!currency || currency === 'PLN') && rawPrice !== null;
      const sourcePriceLabel =
        rawPrice !== null && currency && currency !== 'PLN' ? `${rawPriceStr} ${currency}` : null;
      const rawVerif = getField(rec, ['Verification status', 'Status weryfikacji', 'Status']);
      const sourceUrl = getField(rec, ['Źródło', 'Source URL', 'URL', 'Product URL', 'Link']);
      const docUrl = getField(rec, ['Dokumentacja', 'Documentation', 'Spec URL']);
      const shelfRaw = getField(rec, ['Trwałość', 'Shelf life', 'Termin przydatności']);
      const shelfNum = parsePlNumber(getField(rec, ['Shelf life months', 'Trwałość mies']));

      products.push({
        id: `gs-${(airtableRecordId || sku).toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
        sku,
        name: name || sku,
        tradeName: getField(rec, ['Trade name', 'Nazwa handlowa']) || name || null,
        kind,
        category: rawCategory || (kind === 'FOOD' ? 'Spożywczy' : kind === 'PACKAGING' ? 'Opakowanie' : 'Niespożywczy'),
        subcategory: getField(rec, ['Subcategory', 'Podkategoria', 'Grupa']) || null,
        rationCategory,
        manufacturer: extractAirtableLinkName(getField(rec, ['Manufacturer', 'Producent', 'Brand', 'Marka'])) || null,
        supplier: extractAirtableLinkName(getField(rec, ['Supplier', 'Dostawca', 'Vendor'])) || null,
        countryOfOrigin: getField(rec, ['Country', 'Kraj pochodzenia']) || null,
        ean: getField(rec, ['EAN', 'GTIN', 'Barcode', 'Kod kreskowy']) || null,
        packWeightG: weightG,
        portionWeightG: weightG,
        portionLabel: getField(rec, ['Porcja jednostkowa', 'Portion', 'Porcja']) || null,
        unit: getField(rec, ['Unit', 'Jednostka']) || 'szt.',
        portionsCount: 1,
        kcalPer100g: kcal100 ?? (kind === 'FOOD' && weightG && weightG > 0 && kcalPortion !== null ? Math.round((kcalPortion / weightG) * 100) : null),
        kcalPerPortion: kcalPortion,
        proteinG: parsePlNumber(getField(rec, ['Białko g', 'Protein', 'Protein g'])),
        fatG: parsePlNumber(getField(rec, ['Tłuszcz g', 'Fat', 'Fat g'])),
        carbsG: parsePlNumber(getField(rec, ['Węglowodany g', 'Carbs', 'Carbohydrates'])),
        sugarsG: parsePlNumber(getField(rec, ['Cukry g', 'Sugars'])),
        fiberG: parsePlNumber(getField(rec, ['Błonnik g', 'Fiber'])),
        saltG: parsePlNumber(getField(rec, ['Sól g', 'Salt'])),
        allergens: getField(rec, ['Alergeny', 'Allergens']) || null,
        ingredients: getField(rec, ['Skład', 'Ingredients']) || null,
        shelfLifeMonths: shelfNum,
        storageConditions: shelfRaw || null,
        retailPricePln: null,
        wholesalePricePln: null,
        unitPricePln: isPln ? rawPrice : null,
        rationComponentPricePln: isPln ? rawPrice : null,
        sourcePrice: rawPrice,
        sourceCurrency: currency,
        sourcePriceLabel,
        vatPercent: kind === 'FOOD' ? 5 : 23,
        moq: parsePlNumber(getField(rec, ['MOQ', 'Min order'])),
        manufacturerUrl: isSafeHttpUrl(getField(rec, ['Manufacturer URL'])) ? getField(rec, ['Manufacturer URL']) : null,
        productUrl: isSafeHttpUrl(sourceUrl) ? sourceUrl : null,
        imageUrl: null,
        documentation: docUrl || null,
        dataSource: `Google Sheets — ${piDb?.label ?? 'PRODUCT INTELLIGENCE'} / ${productsTable.title}`,
        verifiedAt: null,
        verificationStatus: mapVerificationStatus(rawVerif),
        notes: getField(rec, ['Uwagi', 'Notes', 'Komentarz']),
        isArchived: false,
        isSamplePurchased: false,
        mealSlot: 'NONE',
        updatedAt: snapshot.syncedAt.replace('T', ' ').slice(0, 19),
        changeHistory: [],
        airtableRecordId,
        rationLineCode: getField(rec, ['Kod', 'Ration code']) || null,
        rationLineOrder: parsePlNumber(getField(rec, ['Lp.', 'Lp'])),
      });
    });
  }

  // 2) SUPPLIERS from PRODUCT INTELLIGENCE
  const suppliersTable =
    findTable(piDb, (t) => normKey(t.title).includes('supplier')) ??
    findTable(piDb, (t) => t.headers.some((h) => normKey(h) === 'supplier_id'));

  const suppliers: SupplierRecord[] = [];
  const seenSup = new Set<string>();
  if (suppliersTable) {
    suppliersTable.records.forEach((rec, idx) => {
      const airtableRecordId = getField(rec, ['Record ID', 'airtable_record_id']) || null;
      const supplierCode = getField(rec, ['SUPPLIER_ID', 'ID']) || `SUP-${idx + 1}`;
      const name = getField(rec, ['Supplier name', 'Nazwa dostawcy', 'Nazwa', 'Name']);
      if (!name) return;
      if (seenSup.has(supplierCode)) return;
      seenSup.add(supplierCode);
      const rawType = extractAirtableLinkName(getField(rec, ['Supplier type', 'Typ']));
      const rawVerif = extractAirtableLinkName(getField(rec, ['Verification status', 'Status']));
      const notes = getField(rec, ['Notes', 'Uwagi']);
      const websiteRaw = getField(rec, ['Website', 'WWW', 'Strona']);
      suppliers.push({
        id: `gs-sup-${(airtableRecordId || supplierCode).toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
        supplierCode,
        name,
        category: getField(rec, ['Category', 'Kategoria']) || (rawType === 'Distributor' ? 'Dystrybutor B2B' : 'Producent B2B'),
        country: getField(rec, ['Country', 'Kraj']) || (/Niemczech/i.test(notes) ? 'PL / DE' : 'PL'),
        cooperationStatus: rawVerif.toUpperCase() === 'VERIFIED' ? 'ACTIVE' : 'UNDER_REVIEW',
        onTimeRate: null,
        certs: ['Do weryfikacji'],
        lastAuditDate: '[TBD]',
        activeOffersCount: 0,
        isDemo: false,
        supplierType: rawType === 'Distributor' ? 'Distributor' : 'Manufacturer',
        nip: getField(rec, ['NIP', 'Tax ID']) || null,
        website: isSafeHttpUrl(websiteRaw) ? websiteRaw : null,
        contactEmail: getField(rec, ['Contact email', 'Email']) || null,
        contactPhone: getField(rec, ['Contact phone', 'Phone', 'Telefon']) || null,
        notes: notes || null,
        dataSource: `Google Sheets — ${piDb?.label ?? 'PRODUCT INTELLIGENCE'} / ${suppliersTable.title}`,
        airtableRecordId,
        verificationStatus:
          rawVerif.toUpperCase() === 'VERIFIED'
            ? 'VERIFIED'
            : rawVerif.toUpperCase() === 'REJECTED'
            ? 'REJECTED'
            : 'IN_REVIEW',
      });
    });
  }

  // 3) RATIONS from RACJE – KOMPLETACJA or LIGHT 12H
  const rationsTable =
    findTable(rationsDb, (t) => t.rowCount > 0 && t.headers.some((h) => ['komponent', 'kod', 'product_id'].includes(normKey(h)))) ??
    findTable(lightDb, (t) => t.rowCount > 0);
  const rations: RationRecord[] = [];
  if (rationsTable && products.length > 0) {
    const productBySku = new Map(products.map((p) => [p.sku.toLowerCase(), p]));
    const items = rationsTable.records
      .map((rec, idx) => {
        const refSku = extractAirtableLinkName(getField(rec, ['PRODUCT_ID', 'SKU'])).toLowerCase();
        const code = getField(rec, ['Kod', 'Code']);
        const matched = refSku ? productBySku.get(refSku) : undefined;
        if (!matched) return null;
        return {
          id: `gs-ri-${idx + 1}`,
          productId: matched.id,
          category: matched.rationCategory,
          quantity: Math.max(1, parsePlNumber(getField(rec, ['Ilość', 'Quantity'])) ?? 1),
          note: code || undefined,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    if (items.length > 0) {
      rations.push({
        id: 'rat-gs-light-12h',
        code: 'GS-L12H',
        name: `MILVITA LIGHT 12H (Google Sheets — ${rationsTable.title})`,
        profile: 'LIGHT_12H',
        version: `Sheets ${snapshot.syncedAt.slice(0, 10)}`,
        status: 'DRAFT',
        packagingCostPln: null,
        assemblyCostPln: null,
        salePriceNetPln: null,
        vatPercent: 8,
        items,
        versions: [],
        rules: {
          code: 'LIGHT_12H',
          label: 'MILVITA LIGHT 12H',
          minPositions: 26,
          minKcal: null,
          maxWeightG: 1200,
          minShelfLifeMonths: 18,
          minMainDishes: 1,
          requireFrh: true,
          requireBreakfastAndLunch: false,
          requireUtilityAccessory: false,
          requiredCategories: ['01_DANIA_GLOWNE', '02_PIECZYWO_HERBATNIKI', '04_NAPOJE', '08_PODGRZEWACZE'],
        },
        updatedAt: snapshot.syncedAt.replace('T', ' ').slice(0, 19),
      });
    }
  }

  // 4) PURCHASED PRODUCTS (Procurement + Finance)
  const purchasedProducts: PurchasedProductRow[] = [];
  if (purchasedDb) {
    purchasedDb.tables.forEach((tbl) => {
      tbl.records.forEach((rec, idx) => {
        const name = getField(rec, ['Produkt', 'Nazwa', 'Name', 'Item', 'Komponent', 'Opis', 'Description']);
        if (!name && Object.values(rec).every((v) => !v)) return;
        const airtableRecordId = getField(rec, ['Record ID', 'airtable_record_id']) || null;
        const amountStr = getField(rec, ['Kwota', 'Cena łączna', 'Suma', 'Total', 'Cena', 'Price', 'Wartość', 'Amount']);
        const currency = (getField(rec, ['Waluta', 'Currency']) || (amountStr.includes('EUR') ? 'EUR' : amountStr ? 'PLN' : '')).toUpperCase() || null;
        purchasedProducts.push({
          id: `gs-pur-${tbl.sheetId}-${idx}`,
          airtableRecordId,
          name: name || `[Wiersz ${idx + 2}]`,
          supplier: getField(rec, ['Dostawca', 'Sklep', 'Supplier', 'Sprzedawca', 'Vendor']) || null,
          category: getField(rec, ['Kategoria', 'Category', 'Grupa']) || null,
          quantity: parsePlNumber(getField(rec, ['Ilość', 'Quantity', 'Qty', 'Szt'])),
          amount: parsePlNumber(amountStr),
          currency,
          date: getField(rec, ['Data zakupu', 'Data', 'Date', 'Created time']) || null,
          status: getField(rec, ['Status']) || null,
          documentRef: getField(rec, ['Faktura', 'Paragon', 'Dokument', 'Invoice', 'Nr dokumentu']) || null,
          notes: getField(rec, ['Uwagi', 'Notes', 'Komentarz']) || null,
          sourceTable: tbl.title,
        });
      });
    });
  }

  // 5) PRODUCT RESEARCH
  const researchRows: ResearchRecordRow[] = [];
  if (researchDb) {
    researchDb.tables.forEach((tbl) => {
      tbl.records.forEach((rec, idx) => {
        const title = getField(rec, ['Produkt', 'Nazwa', 'Name', 'Title', 'Komponent', 'Kandydat']);
        if (!title && Object.values(rec).every((v) => !v)) return;
        const url = getField(rec, ['Źródło', 'URL', 'Link', 'Source URL', 'Website']);
        researchRows.push({
          id: `gs-res-${tbl.sheetId}-${idx}`,
          airtableRecordId: getField(rec, ['Record ID', 'airtable_record_id']) || null,
          title: title || `[Wiersz ${idx + 2}]`,
          supplierOrBrand: getField(rec, ['Marka', 'Brand', 'Producent', 'Dostawca', 'Supplier', 'Manufacturer']) || null,
          category: getField(rec, ['Kategoria', 'Category', 'Grupa']) || null,
          priceLabel: getField(rec, ['Cena', 'Price', 'Cena jednostkowa']) || null,
          status: getField(rec, ['Status']) || null,
          sourceUrl: isSafeHttpUrl(url) ? url : null,
          notes: getField(rec, ['Uwagi', 'Notes', 'Opis']) || null,
          sourceTable: tbl.title,
        });
      });
    });
  }

  // 6) TASKS from TASKI
  const tasksTable = findTable(tasksDb, (t) => t.rowCount > 0);
  const tasks: OperationalTask[] = [];
  if (tasksTable) {
    tasksTable.records.forEach((rec, idx) => {
      const title = getField(rec, ['Zadanie', 'Task', 'Tytuł', 'Title', 'Name', 'Nazwa']);
      if (!title) return;
      const airtableRecordId = getField(rec, ['Record ID', 'airtable_record_id']) || null;
      tasks.push({
        id: getField(rec, ['TASK_ID', 'ID', 'Kod']) || airtableRecordId || `GS-T-${idx + 1}`,
        title,
        module: 'TASKS',
        assignedAgent: 'PRODUCT_AGENT',
        priority: mapPriority(getField(rec, ['Priorytet', 'Priority'])),
        status: mapTaskStatus(getField(rec, ['Status'])),
        dueDate: getField(rec, ['Termin', 'Due date', 'Data', 'Deadline']) || '[TBD]',
        linkedExecutionId: `GOOGLE_SHEETS:${tasksTable.title}`,
        isDemo: false,
      });
    });
  }

  // 7) MIGRATION INDEX
  const migrationIndex: MigrationIndexRow[] = [];
  if (indexDb) {
    indexDb.tables.forEach((tbl) => {
      tbl.records.forEach((rec, idx) => {
        const tableName = getField(rec, ['Tabela', 'Table', 'Arkusz', 'Sheet', 'Name', 'Nazwa tabeli']);
        const baseName = getField(rec, ['Baza', 'Base', 'Spreadsheet', 'Źródło']);
        if (!tableName && !baseName) return;
        migrationIndex.push({
          id: `gs-idx-${tbl.sheetId}-${idx}`,
          baseName: baseName || tbl.title,
          tableName: tableName || '—',
          expectedRows: getField(rec, ['Rekordy', 'Liczba rekordów', 'Rows', 'Count']) || '—',
          status: getField(rec, ['Status']) || '—',
          notes: getField(rec, ['Uwagi', 'Notes']) || '',
        });
      });
    });
  }

  return {
    products,
    productsSourceTable: productsTable ? `${piDb?.label} / ${productsTable.title}` : null,
    suppliers,
    suppliersSourceTable: suppliersTable ? `${piDb?.label} / ${suppliersTable.title}` : null,
    rations,
    rationsSourceTable: rationsTable ? `${rationsDb?.label ?? lightDb?.label} / ${rationsTable.title}` : null,
    purchasedProducts,
    researchRows,
    tasks,
    tasksSourceTable: tasksTable ? `${tasksDb?.label} / ${tasksTable.title}` : null,
    migrationIndex,
    configuratorTablesCount: configDb?.tablesCount ?? 0,
  };
}
