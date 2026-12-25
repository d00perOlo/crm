import crypto from 'node:crypto';
import { getPersistenceAdapters } from './adapters/cloudBlueprints.ts';
import type { KnowledgePersistenceBundle } from './adapters/interfaces.ts';
import {
  buildChunksFromPages,
  DocumentValidationError,
  processKnowledgeDocument,
  sanitizeDisplayFileName,
} from './documentProcessor.ts';
import type {
  AgentId,
  KnowledgeChunkRecord,
  KnowledgeDocumentVersion,
  KnowledgeFileType,
  KnowledgeIndexStatus,
  KnowledgeOcrStatus,
  KnowledgeRole,
  ParsedDocumentPage,
  PersistenceArchitectureStatus,
  PublicKnowledgeDocument,
  ServerKnowledgeDocument,
  ServerKnowledgeStoreData,
} from './types.ts';
import { VALID_AGENT_IDS, VALID_KNOWLEDGE_ROLES } from './types.ts';

interface SeedDocumentSpec {
  id: string;
  title: string;
  originalFileName: string;
  category: string;
  categories: string[];
  tags: string[];
  assignedAgents: AgentId[];
  allowedRoles: KnowledgeRole[];
  validUntil: string | null;
  content: string;
}

const REFERENCE_SEEDS: SeedDocumentSpec[] = [
  {
    id: 'doc_seed_norma_mon',
    title: 'Wyciąg z Normy Obronnej NO-89-A200 — Racje Żywnościowe MON',
    originalFileName: 'NO-89-A200_Wyciag_Normy_MON.txt',
    category: 'Normy MON / PZP',
    categories: ['Normy MON / PZP', 'Zgodność i Jakość'],
    tags: ['NO-89-A200', 'MON', '2. RBLog', 'Kaloryczność', 'Opakowania'],
    assignedAgents: ['PZP_MON_AGENT', 'COMPLIANCE_AGENT', 'AUDITOR_AGENT', 'PRODUCT_AGENT'],
    allowedRoles: ['ADMIN', 'OPERATOR', 'AUDITOR', 'VIEWER'],
    validUntil: '2028-12-31',
    content: [
      '1. ZAKRES I WYMAGANIA ENERGETYCZNE RACJI\n\nNorma obronna NO-89-A200 określa wymagania techniczne i żywieniowe dla indywidualnych racji żywnościowych przeznaczonych dla Sił Zbrojnych RP.\n\nMinimalna wartość energetyczna racji całodobowej (wariant 24H, typ CORE) wynosi 3 600 kcal przy zachowaniu udziału białka 12-15% energii całkowitej, tłuszczów 25-32% oraz węglowodanów 53-60%. Wariant racji lekkiej 12H musi dostarczać minimum 1 800 kcal oraz zawierać co najmniej jedno danie główne przystosowane do podgrzania bezpłomieniowego.\n\nMaksymalna masa całkowita zestawu 24H wraz z opakowaniem zewnętrznym nie może przekraczać 1 750 g.',
      '2. ODPORNOŚĆ OPAKOWAŃ I WARUNKI PRZECHOWYWANIA\n\nOpakowania jednostkowe dań głównych oraz opakowanie zbiorcze muszą być wykonane z wielowarstwowego laminatu barierowego PE/ALU/PET o przepuszczalności tlenu poniżej 0.5 cm3/m2/24h.\n\nWymagana odporność mechaniczna i szczelność zgrzewów musi zostać potwierdzona badaniami w zakresie temperatur od -30°C do +50°C. Okres przydatności do spożycia racji w warunkach magazynowych (4°C - 25°C) wynosi minimum 24 miesiące od daty konfekcjonowania.\n\nKażda partia produkcyjna przekazywana do 2. RBLog wymaga deklaracji zgodności AQAP 2110 oraz raportu z badań akredytowanego laboratorium.',
      '3. PODGRZEWACZ BEZPŁOMIENIOWY (FRH) I DOKUMENTACJA\n\nChemiczny podgrzewacz bezpłomieniowy (FRH, masa mieszaniny reakcyjnej 45-55 g na bazie stopu Mg-Fe) musi podnieść temperaturę dania głównego o minimum 40°C w czasie nie dłuższym niż 12 minut po dodaniu 45 ml wody.\n\nW dokumentacji przetargowej (SWZ) wymagane jest dołączenie aktualnej karty charakterystyki substancji chemicznej (SDS zgodnej z rozporządzeniem REACH / CLP) wraz z instrukcją piktogramową bezpiecznego użytkowania i utylizacji w języku polskim.',
    ].join('\f'),
  },
  {
    id: 'doc_seed_bom_light',
    title: 'Specyfikacja Techniczna BOM — MILVITA LIGHT 12H (MV-L12-001)',
    originalFileName: 'Specyfikacja_BOM_MILVITA_LIGHT_12H.txt',
    category: 'Produkty i BOM',
    categories: ['Produkty i BOM', 'Finanse i Marże'],
    tags: ['MV-L12-001', 'BOM', 'Marża', 'FRH', 'Liofilizat'],
    assignedAgents: ['PRODUCT_AGENT', 'CFO_AGENT', 'SUPPLIER_AGENT', 'SALES_AGENT'],
    allowedRoles: ['ADMIN', 'OPERATOR', 'AUDITOR', 'VIEWER'],
    validUntil: '2027-12-31',
    content: [
      '1. KONFIGURACJA ZESTAWU MILVITA LIGHT 12H\n\nKod MASTER SKU: MV-L12-001.\nWaga netto zestawu: 790 g | Wartość energetyczna deklarowana: 1 840 kcal (białko 64 g, tłuszcz 58 g, węglowodany 265 g, sól 4.2 g).\n\nGłówne komponenty zestawu:\n- Danie główne liofilizowane (Gulasz wołowy z kaszą gryczaną, 165 g suchej masy / 680 kcal) — dostawca referencyjny Pol-Liofilizat Sp. z o.o.\n- Suchary specjalne SU-1 (120 g / 490 kcal).\n- Czekolada gorzka wysokoenergetyczna 70% (50 g / 285 kcal).\n- Napój izotoniczny cytrynowy (25 g / 95 kcal) + kawa rozpuszczalna + cukier.',
      '2. KALKULACJA KOSZTÓW JEDNOSTKOWYCH I PROGI MARŻOWE\n\nBazowy koszt wytworzenia (TCO komponenty + konfekcjonowanie): 41.20 PLN netto.\nW tym podgrzewacz bezpłomieniowy FRH 50g: 3.85 PLN (PakTech Militaria przy MOQ 5 000 szt.) lub 4.45 PLN (dostawca rezerwowy).\n\nCena hurtowa B2B (katalog 2026): 58.00 PLN netto.\nCena detaliczna Shopify D2C: 79.00 PLN brutto.\nMinimalny próg alarmowy marży brutto dla kanału B2B wynosi 22.0%, natomiast cel portfelowy dla D2C wynosi 38.0%. Każda zmiana ceny hurtowej lub kosztów BOM powyżej 5% wymaga zatwierdzenia w Approval Center.',
    ].join('\f'),
  },
  {
    id: 'doc_seed_haccp',
    title: 'Procedura HACCP i Pakowania Barierowego MILVITA (DOC-HACCP-09)',
    originalFileName: 'Procedura_HACCP_Pakowanie_Barierowe.txt',
    category: 'Zgodność i Jakość',
    categories: ['Zgodność i Jakość', 'Procedury Operacyjne'],
    tags: ['HACCP', 'ISO 22000', 'Krytyczne Punkty Kontroli', 'Zgrzew'],
    assignedAgents: ['COMPLIANCE_AGENT', 'PRODUCT_AGENT', 'AUDITOR_AGENT'],
    allowedRoles: ['ADMIN', 'OPERATOR', 'AUDITOR', 'VIEWER'],
    validUntil: '2028-06-30',
    content: [
      '1. KRYTYCZNE PUNKTY KONTROLI (CCP) LINII KONFEKCJONOWANIA\n\nCCP-1: Kontrola wilgotności resztkowej liofilizatów przed zamknięciem saszetki barierowej — limit krytyczny: <= 3.5% wilgotności.\nCCP-2: Kontrola szczelności zgrzewu termicznego laminatu PET/ALU/PE — temperatura zgrzewania 185°C +/- 5°C, test próżniowy w komorze podciśnieniowej 0.4 bar przez 60 sekund dla 1% próbek z każdej partii.\nCCP-3: Detekcja ciał obcych (wykrywacz metali Fe >= 1.5 mm, Non-Fe >= 2.0 mm, SS >= 2.5 mm) na wyjściu linii pakującej.',
      '2. ZNAKOWANIE PARTII I ŚLEDZIALNOŚĆ (TRACEABILITY)\n\nKażde opakowanie zbiorcze MILVITA musi posiadać czytelny kod partii w formacie MV-RRRRMM-XXX, datę minimalnej trwałości (BBD) oraz wykaz alergenów wyróżniony pogrubieniem zgodnie z Rozporządzeniem UE 1169/2011.\n\nDokumentacja partii (protokół CCP-1/2/3 oraz świadectwa jakości surowców) musi być archiwizowana przez 36 miesięcy od zakończenia okresu przydatności do spożycia i udostępniana agentowi AUDITOR AGENT podczas walidacji raportów końcowych.',
    ].join('\f'),
  },
];

export function isDocumentOutdated(doc: Pick<ServerKnowledgeDocument, 'isOutdated' | 'validUntil'>): boolean {
  if (doc.isOutdated) return true;
  if (doc.validUntil) {
    const todayIso = new Date().toISOString().slice(0, 10);
    if (doc.validUntil < todayIso) {
      return true;
    }
  }
  return false;
}

export function canRoleAccessDocument(
  doc: Pick<ServerKnowledgeDocument, 'allowedRoles'>,
  role: KnowledgeRole
): boolean {
  if (role === 'ADMIN') return true;
  if (!Array.isArray(doc.allowedRoles) || doc.allowedRoles.length === 0) return true;
  return doc.allowedRoles.includes(role);
}

export function toPublicDocument(doc: ServerKnowledgeDocument): PublicKnowledgeDocument {
  const categories =
    Array.isArray(doc.categories) && doc.categories.length > 0 ? [...doc.categories] : [doc.category];
  return {
    id: doc.id,
    title: doc.title,
    originalFileName: doc.originalFileName,
    fileType: doc.fileType,
    mimeType: doc.mimeType,
    sizeBytes: doc.sizeBytes,
    category: doc.category,
    categories,
    tags: [...doc.tags],
    assignedAgents: [...doc.assignedAgents],
    allowedRoles: [...doc.allowedRoles],
    indexStatus: doc.indexStatus,
    ocrRequired: doc.ocrRequired,
    ocrStatus: doc.ocrStatus,
    extractedCharsCount: doc.extractedCharsCount,
    isOutdated: isDocumentOutdated(doc),
    validUntil: doc.validUntil,
    version: doc.version,
    versionHistory: [...doc.versionHistory],
    airtableSyncStatus: doc.airtableSyncStatus,
    geminiFileSearchStoreName: doc.geminiFileSearchStoreName,
    geminiDocumentDisplayName: doc.geminiDocumentDisplayName,
    pageCount: doc.pageCount,
    chunkCount: doc.chunkCount,
    uploadedAt: doc.uploadedAt,
    uploadedBy: doc.uploadedBy,
    indexedAt: doc.indexedAt,
    errorMessage: doc.errorMessage,
    isReferenceSeed: doc.isReferenceSeed,
  };
}

export function sanitizeTags(rawTags: unknown): string[] {
  let list: string[] = [];
  if (Array.isArray(rawTags)) {
    list = rawTags.map((v) => String(v));
  } else if (typeof rawTags === 'string') {
    const trimmed = rawTags.trim();
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          list = parsed.map((v) => String(v));
        }
      } catch {
        list = trimmed.split(',');
      }
    } else if (trimmed.length > 0) {
      list = trimmed.split(',');
    }
  }

  const dedup = new Set<string>();
  for (const item of list) {
    const clean = item.trim().slice(0, 40);
    if (clean) dedup.add(clean);
  }
  return Array.from(dedup).slice(0, 15);
}

export function sanitizeCategories(rawCategories: unknown, fallbackCategory?: string): string[] {
  let list: string[] = [];
  if (Array.isArray(rawCategories)) {
    list = rawCategories.map((v) => String(v));
  } else if (typeof rawCategories === 'string') {
    const trimmed = rawCategories.trim();
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          list = parsed.map((v) => String(v));
        }
      } catch {
        list = trimmed.split(',');
      }
    } else if (trimmed.length > 0) {
      list = trimmed.split(',');
    }
  }

  const dedup = new Set<string>();
  if (fallbackCategory && fallbackCategory.trim()) {
    dedup.add(fallbackCategory.trim().slice(0, 80));
  }
  for (const item of list) {
    const clean = item.trim().slice(0, 80);
    if (clean) dedup.add(clean);
  }
  if (dedup.size === 0) {
    dedup.add('Ogólne');
  }
  return Array.from(dedup).slice(0, 8);
}

export function sanitizeAssignedAgents(rawAgents: unknown): AgentId[] {
  let list: string[] = [];
  if (Array.isArray(rawAgents)) {
    list = rawAgents.map((v) => String(v));
  } else if (typeof rawAgents === 'string') {
    const trimmed = rawAgents.trim();
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          list = parsed.map((v) => String(v));
        }
      } catch {
        list = trimmed.split(',');
      }
    } else if (trimmed.length > 0) {
      list = trimmed.split(',');
    }
  }

  const valid = new Set<AgentId>();
  for (const candidate of list) {
    const upper = candidate.trim() as AgentId;
    if (VALID_AGENT_IDS.includes(upper)) {
      valid.add(upper);
    }
  }
  return Array.from(valid);
}

export function sanitizeAllowedRoles(rawRoles: unknown): KnowledgeRole[] {
  let list: string[] = [];
  if (Array.isArray(rawRoles)) {
    list = rawRoles.map((v) => String(v));
  } else if (typeof rawRoles === 'string') {
    const trimmed = rawRoles.trim();
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          list = parsed.map((v) => String(v));
        }
      } catch {
        list = trimmed.split(',');
      }
    } else if (trimmed.length > 0) {
      list = trimmed.split(',');
    }
  }

  const valid = new Set<KnowledgeRole>();
  for (const candidate of list) {
    const upper = candidate.trim().toUpperCase() as KnowledgeRole;
    if (VALID_KNOWLEDGE_ROLES.includes(upper)) {
      valid.add(upper);
    }
  }
  if (valid.size === 0) {
    return ['ADMIN', 'OPERATOR', 'AUDITOR', 'VIEWER'];
  }
  valid.add('ADMIN');
  return Array.from(valid);
}

export function sanitizeValidUntil(rawDate: unknown): string | null {
  if (rawDate === null || rawDate === undefined || rawDate === '') return null;
  const str = String(rawDate).trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    throw new DocumentValidationError('Data ważności musi mieć format YYYY-MM-DD.');
  }
  return str;
}

function normalizeLegacyDocument(raw: ServerKnowledgeDocument): ServerKnowledgeDocument {
  const categories =
    Array.isArray(raw.categories) && raw.categories.length > 0
      ? raw.categories
      : [raw.category || 'Ogólne'];
  const allowedRoles: KnowledgeRole[] =
    Array.isArray(raw.allowedRoles) && raw.allowedRoles.length > 0
      ? raw.allowedRoles
      : ['ADMIN', 'OPERATOR', 'AUDITOR', 'VIEWER'];
  const version = typeof raw.version === 'number' && raw.version >= 1 ? raw.version : 1;
  const versionHistory: KnowledgeDocumentVersion[] =
    Array.isArray(raw.versionHistory) && raw.versionHistory.length > 0
      ? raw.versionHistory
      : [
          {
            version,
            updatedAt: raw.uploadedAt,
            updatedBy: raw.uploadedBy || 'system',
            changeNote: 'Wersja początkowa (migracja schematu)',
            indexStatus: raw.indexStatus,
            pageCount: raw.pageCount,
            chunkCount: raw.chunkCount,
          },
        ];

  return {
    ...raw,
    category: categories[0] || raw.category || 'Ogólne',
    categories,
    allowedRoles,
    ocrRequired: Boolean(raw.ocrRequired),
    ocrStatus: raw.ocrStatus || (raw.ocrRequired ? 'OCR_REQUIRED' : 'NOT_NEEDED'),
    extractedCharsCount:
      typeof raw.extractedCharsCount === 'number' ? raw.extractedCharsCount : raw.chunkCount * 200,
    isOutdated: Boolean(raw.isOutdated),
    validUntil: raw.validUntil ?? null,
    version,
    versionHistory,
    airtableSyncStatus:
      raw.airtableSyncStatus || (raw.isReferenceSeed ? 'DEFERRED_DEMO' : 'PENDING_MIGRATION'),
    uploadedBy: raw.uploadedBy || 'system',
  };
}

export class KnowledgeDocumentRepository {
  private readonly persistence: KnowledgePersistenceBundle;
  private initPromise: Promise<void> | null = null;
  private saveChain: Promise<void> = Promise.resolve();
  private store: ServerKnowledgeStoreData = {
    fileSearchStoreName: null,
    documents: [],
    chunks: [],
    updatedAt: new Date().toISOString(),
  };

  constructor(persistence = getPersistenceAdapters()) {
    this.persistence = persistence;
  }

  getPersistenceStatus(): PersistenceArchitectureStatus {
    return this.persistence.describeArchitecture();
  }

  async ensureInitialized(): Promise<void> {
    if (!this.initPromise) {
      this.initPromise = this.loadOrSeed().catch((err) => {
        this.initPromise = null;
        throw err;
      });
    }
    return this.initPromise;
  }

  private async loadOrSeed(): Promise<void> {
    await this.persistence.blobStorage.ensureReady();

    const loaded = await this.persistence.metadataStore.loadStore();
    if (loaded) {
      this.store = {
        fileSearchStoreName: loaded.fileSearchStoreName,
        documents: loaded.documents.map(normalizeLegacyDocument),
        chunks: loaded.chunks,
        updatedAt: loaded.updatedAt,
      };
      return;
    }

    const seededDocs: ServerKnowledgeDocument[] = [];
    const seededChunks: KnowledgeChunkRecord[] = [];
    const nowIso = new Date().toISOString();

    for (const seed of REFERENCE_SEEDS) {
      const buffer = Buffer.from(seed.content, 'utf-8');
      const storedFileName = `${seed.id}.txt`;
      await this.persistence.blobStorage.saveBlob(storedFileName, buffer);

      const processed = await processKnowledgeDocument({
        documentId: seed.id,
        title: seed.title,
        originalFileName: seed.originalFileName,
        category: seed.category,
        fileType: 'TXT',
        buffer,
      });

      const doc: ServerKnowledgeDocument = {
        id: seed.id,
        title: seed.title,
        originalFileName: seed.originalFileName,
        storedFileName,
        fileType: 'TXT',
        mimeType: 'text/plain',
        sizeBytes: buffer.length,
        category: seed.category,
        categories: seed.categories,
        tags: seed.tags,
        assignedAgents: seed.assignedAgents,
        allowedRoles: seed.allowedRoles,
        indexStatus: 'INDEXED',
        ocrRequired: false,
        ocrStatus: 'NOT_NEEDED',
        extractedCharsCount: processed.extractedCharsCount,
        isOutdated: false,
        validUntil: seed.validUntil,
        version: 1,
        versionHistory: [
          {
            version: 1,
            updatedAt: nowIso,
            updatedBy: 'SYSTEM_SEED',
            changeNote: 'Dokument referencyjny MILVITA załadowany do bazy startowej.',
            indexStatus: 'INDEXED',
            pageCount: processed.pageCount,
            chunkCount: processed.chunks.length,
          },
        ],
        airtableSyncStatus: 'DEFERRED_DEMO',
        geminiFileSearchStoreName: null,
        geminiDocumentDisplayName: null,
        pageCount: processed.pageCount,
        chunkCount: processed.chunks.length,
        uploadedAt: nowIso,
        uploadedBy: 'SYSTEM_SEED',
        indexedAt: nowIso,
        errorMessage: null,
        isReferenceSeed: true,
      };

      await this.persistence.externalRegistry.registerDocumentMetadata(doc);
      seededDocs.push(doc);
      seededChunks.push(...processed.chunks);
    }

    this.store = {
      fileSearchStoreName: null,
      documents: seededDocs,
      chunks: seededChunks,
      updatedAt: nowIso,
    };
    await this.persistStore();
  }

  private async persistStore(): Promise<void> {
    const run = this.saveChain.then(() => this.persistence.metadataStore.saveStore(this.store));
    this.saveChain = run.then(
      () => undefined,
      () => undefined
    );
    await run;
  }

  async getFileSearchStoreName(): Promise<string | null> {
    await this.ensureInitialized();
    return this.store.fileSearchStoreName;
  }

  async setFileSearchStoreName(storeName: string | null): Promise<void> {
    await this.ensureInitialized();
    this.store.fileSearchStoreName = storeName;
    await this.persistStore();
  }

  async listDocuments(viewerRole: KnowledgeRole = 'ADMIN'): Promise<PublicKnowledgeDocument[]> {
    await this.ensureInitialized();
    return [...this.store.documents]
      .filter((d) => canRoleAccessDocument(d, viewerRole))
      .sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt))
      .map(toPublicDocument);
  }

  async getDocumentById(id: string): Promise<ServerKnowledgeDocument | null> {
    await this.ensureInitialized();
    return this.store.documents.find((d) => d.id === id) ?? null;
  }

  async getAllChunks(): Promise<KnowledgeChunkRecord[]> {
    await this.ensureInitialized();
    return this.store.chunks;
  }

  async getDocumentChunks(documentId: string): Promise<KnowledgeChunkRecord[]> {
    await this.ensureInitialized();
    return this.store.chunks
      .filter((c) => c.documentId === documentId)
      .sort((a, b) => a.pageNumber - b.pageNumber || a.charStart - b.charStart);
  }

  async readDocumentBuffer(doc: ServerKnowledgeDocument): Promise<Buffer> {
    return this.persistence.blobStorage.readBlob(doc.storedFileName);
  }

  async createDocument(params: {
    title: string;
    originalFileName: string;
    fileType: KnowledgeFileType;
    mimeType: string;
    buffer: Buffer;
    category: string;
    categories?: string[];
    tags: string[];
    assignedAgents: AgentId[];
    allowedRoles?: KnowledgeRole[];
    validUntil?: string | null;
    isOutdated?: boolean;
    uploadedBy?: string;
  }): Promise<{ document: ServerKnowledgeDocument; chunks: KnowledgeChunkRecord[]; geminiPayloadText: string }> {
    await this.ensureInitialized();

    const documentId = `doc_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`;
    const ext = params.fileType.toLowerCase();
    const storedFileName = `${documentId}.${ext}`;
    const safeDisplayName = sanitizeDisplayFileName(params.originalFileName);
    const cleanTitle = (params.title || safeDisplayName.replace(/\.[^.]+$/, '')).trim().slice(0, 180);
    const categories = sanitizeCategories(params.categories, params.category);
    const primaryCategory = categories[0] || 'Ogólne';
    const allowedRoles = sanitizeAllowedRoles(params.allowedRoles);
    const validUntil = sanitizeValidUntil(params.validUntil ?? null);
    const uploadedBy = (params.uploadedBy || 'operator').trim().slice(0, 60);

    const processed = await processKnowledgeDocument({
      documentId,
      title: cleanTitle,
      originalFileName: safeDisplayName,
      category: primaryCategory,
      fileType: params.fileType,
      buffer: params.buffer,
    });

    await this.persistence.blobStorage.saveBlob(storedFileName, params.buffer);

    const nowIso = new Date().toISOString();
    const initialStatus: KnowledgeIndexStatus = processed.ocrRequired ? 'OCR_REQUIRED' : 'INDEXED';
    const initialOcrStatus: KnowledgeOcrStatus = processed.ocrRequired ? 'OCR_REQUIRED' : 'NOT_NEEDED';

    const record: ServerKnowledgeDocument = {
      id: documentId,
      title: cleanTitle,
      originalFileName: safeDisplayName,
      storedFileName,
      fileType: params.fileType,
      mimeType: params.mimeType,
      sizeBytes: params.buffer.length,
      category: primaryCategory,
      categories,
      tags: params.tags,
      assignedAgents: params.assignedAgents,
      allowedRoles,
      indexStatus: initialStatus,
      ocrRequired: processed.ocrRequired,
      ocrStatus: initialOcrStatus,
      extractedCharsCount: processed.extractedCharsCount,
      isOutdated: Boolean(params.isOutdated),
      validUntil,
      version: 1,
      versionHistory: [
        {
          version: 1,
          updatedAt: nowIso,
          updatedBy: uploadedBy,
          changeNote: processed.ocrRequired
            ? 'Wykryto skanowany PDF bez warstwy tekstowej — oznaczono jako OCR_REQUIRED.'
            : 'Dodano dokument i zindeksowano warstwę tekstową.',
          indexStatus: initialStatus,
          pageCount: processed.pageCount,
          chunkCount: processed.chunks.length,
        },
      ],
      airtableSyncStatus: 'PENDING_MIGRATION',
      geminiFileSearchStoreName: null,
      geminiDocumentDisplayName: null,
      pageCount: processed.pageCount,
      chunkCount: processed.chunks.length,
      uploadedAt: nowIso,
      uploadedBy,
      indexedAt: processed.ocrRequired ? null : nowIso,
      errorMessage: processed.ocrRequired
        ? 'Brak warstwy tekstowej w PDF. Uruchom OCR przed włączeniem dokumentu do odpowiedzi agentów.'
        : null,
      isReferenceSeed: false,
    };

    const reg = await this.persistence.externalRegistry.registerDocumentMetadata(record);
    record.airtableSyncStatus = reg.airtableSyncStatus;

    this.store.documents.unshift(record);
    this.store.chunks.push(...processed.chunks);
    await this.persistStore();

    return {
      document: record,
      chunks: processed.chunks,
      geminiPayloadText: processed.geminiPayloadText,
    };
  }

  async updateDocumentMetadata(
    id: string,
    patch: {
      title?: string;
      category?: string;
      categories?: string[];
      tags?: string[];
      assignedAgents?: AgentId[];
      allowedRoles?: KnowledgeRole[];
      isOutdated?: boolean;
      validUntil?: string | null;
    },
    actorName = 'operator'
  ): Promise<ServerKnowledgeDocument | null> {
    await this.ensureInitialized();
    const doc = this.store.documents.find((d) => d.id === id);
    if (!doc) return null;

    if (typeof patch.title === 'string' && patch.title.trim()) {
      doc.title = patch.title.trim().slice(0, 180);
    }
    if (patch.categories !== undefined || (typeof patch.category === 'string' && patch.category.trim())) {
      const mergedCategories = sanitizeCategories(
        patch.categories ?? doc.categories,
        patch.category ?? doc.category
      );
      doc.categories = mergedCategories;
      doc.category = mergedCategories[0] || doc.category;
    }
    if (patch.tags) {
      doc.tags = patch.tags;
    }
    if (patch.assignedAgents) {
      doc.assignedAgents = patch.assignedAgents;
    }
    if (patch.allowedRoles) {
      doc.allowedRoles = sanitizeAllowedRoles(patch.allowedRoles);
    }
    if (typeof patch.isOutdated === 'boolean') {
      doc.isOutdated = patch.isOutdated;
    }
    if (patch.validUntil !== undefined) {
      doc.validUntil = sanitizeValidUntil(patch.validUntil);
    }

    doc.version += 1;
    doc.versionHistory.unshift({
      version: doc.version,
      updatedAt: new Date().toISOString(),
      updatedBy: actorName,
      changeNote: 'Zaktualizowano metadane, role RBAC lub ważność dokumentu.',
      indexStatus: doc.indexStatus,
      pageCount: doc.pageCount,
      chunkCount: doc.chunkCount,
    });
    doc.versionHistory = doc.versionHistory.slice(0, 20);

    await this.persistence.externalRegistry.syncDocumentUpdate(doc);
    await this.persistStore();
    return doc;
  }

  async updateIndexingState(
    id: string,
    state: {
      indexStatus: KnowledgeIndexStatus;
      ocrRequired?: boolean;
      ocrStatus?: KnowledgeOcrStatus;
      extractedCharsCount?: number;
      geminiFileSearchStoreName?: string | null;
      geminiDocumentDisplayName?: string | null;
      indexedAt?: string | null;
      errorMessage?: string | null;
    }
  ): Promise<ServerKnowledgeDocument | null> {
    await this.ensureInitialized();
    const doc = this.store.documents.find((d) => d.id === id);
    if (!doc) return null;

    doc.indexStatus = state.indexStatus;
    if (state.ocrRequired !== undefined) doc.ocrRequired = state.ocrRequired;
    if (state.ocrStatus !== undefined) doc.ocrStatus = state.ocrStatus;
    if (state.extractedCharsCount !== undefined) {
      doc.extractedCharsCount = state.extractedCharsCount;
    }
    if (state.geminiFileSearchStoreName !== undefined) {
      doc.geminiFileSearchStoreName = state.geminiFileSearchStoreName;
    }
    if (state.geminiDocumentDisplayName !== undefined) {
      doc.geminiDocumentDisplayName = state.geminiDocumentDisplayName;
    }
    if (state.indexedAt !== undefined) {
      doc.indexedAt = state.indexedAt;
    }
    if (state.errorMessage !== undefined) {
      doc.errorMessage = state.errorMessage;
    }

    await this.persistStore();
    return doc;
  }

  async applyOcrPages(
    id: string,
    pages: ParsedDocumentPage[],
    actorName = 'OCR_PIPELINE'
  ): Promise<ServerKnowledgeDocument> {
    await this.ensureInitialized();
    const doc = this.store.documents.find((d) => d.id === id);
    if (!doc) {
      throw new Error(`Nie znaleziono dokumentu o ID: ${id}`);
    }

    const totalChars = pages.reduce((sum, p) => sum + p.meaningfulChars, 0);
    const chunks = buildChunksFromPages(doc.id, pages);
    if (totalChars < 25 || chunks.length === 0) {
      doc.ocrRequired = true;
      doc.ocrStatus = 'OCR_FAILED';
      doc.indexStatus = 'OCR_REQUIRED';
      doc.extractedCharsCount = totalChars;
      doc.errorMessage =
        'Proces OCR nie odczytał wystarczającej ilości istotnego tekstu (wymagane >= 25 znaków). Dokument nie został oznaczony jako zaindeksowany.';
      await this.persistStore();
      throw new Error(doc.errorMessage);
    }

    this.store.chunks = this.store.chunks.filter((c) => c.documentId !== id);
    this.store.chunks.push(...chunks);

    const nowIso = new Date().toISOString();
    doc.pageCount = pages.length;
    doc.chunkCount = chunks.length;
    doc.extractedCharsCount = totalChars;
    doc.ocrRequired = false;
    doc.ocrStatus = 'OCR_COMPLETED';
    doc.indexStatus = 'OCR_COMPLETED';
    doc.indexedAt = nowIso;
    doc.errorMessage = null;
    doc.version += 1;
    doc.versionHistory.unshift({
      version: doc.version,
      updatedAt: nowIso,
      updatedBy: actorName,
      changeNote: `Zakończono rozpoznawanie OCR (${pages.length} str., ${totalChars} znaków, ${chunks.length} fragmentów).`,
      indexStatus: 'OCR_COMPLETED',
      pageCount: pages.length,
      chunkCount: chunks.length,
    });
    doc.versionHistory = doc.versionHistory.slice(0, 20);

    await this.persistence.externalRegistry.syncDocumentUpdate(doc);
    await this.persistStore();
    return doc;
  }

  async replaceChunksForDocument(
    id: string,
    pageCount: number,
    chunks: KnowledgeChunkRecord[],
    extractedCharsCount?: number
  ): Promise<void> {
    await this.ensureInitialized();
    const doc = this.store.documents.find((d) => d.id === id);
    if (!doc) return;

    this.store.chunks = this.store.chunks.filter((c) => c.documentId !== id);
    this.store.chunks.push(...chunks);
    doc.pageCount = pageCount;
    doc.chunkCount = chunks.length;
    if (typeof extractedCharsCount === 'number') {
      doc.extractedCharsCount = extractedCharsCount;
    }
    await this.persistStore();
  }

  async deleteDocument(id: string): Promise<ServerKnowledgeDocument | null> {
    await this.ensureInitialized();
    const idx = this.store.documents.findIndex((d) => d.id === id);
    if (idx === -1) return null;

    const [removed] = this.store.documents.splice(idx, 1);
    this.store.chunks = this.store.chunks.filter((c) => c.documentId !== id);

    await this.persistence.blobStorage.deleteBlob(removed.storedFileName);
    await this.persistence.externalRegistry.removeDocumentEntry(removed.id);
    await this.persistStore();
    return removed;
  }
}
