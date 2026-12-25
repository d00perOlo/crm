export type AgentId =
  | 'PRODUCT_AGENT'
  | 'CFO_AGENT'
  | 'SUPPLIER_AGENT'
  | 'COMPLIANCE_AGENT'
  | 'MARKET_AGENT'
  | 'SALES_AGENT'
  | 'PZP_MON_AGENT'
  | 'AUDITOR_AGENT';

export type KnowledgeRole = 'ADMIN' | 'OPERATOR' | 'AUDITOR' | 'VIEWER';

export type KnowledgeFileType = 'PDF' | 'DOCX' | 'TXT';

export type KnowledgeIndexStatus =
  | 'PENDING'
  | 'PROCESSING'
  | 'INDEXED'
  | 'GEMINI_SYNCED'
  | 'OCR_REQUIRED'
  | 'OCR_PROCESSING'
  | 'OCR_COMPLETED'
  | 'ERROR';

export type KnowledgeOcrStatus =
  | 'NOT_NEEDED'
  | 'OCR_REQUIRED'
  | 'OCR_PROCESSING'
  | 'OCR_COMPLETED'
  | 'OCR_FAILED';

export type CitationVerificationStatus =
  | 'CITATION_VERIFIED'
  | 'CITATION_UNVERIFIED'
  | 'NO_SOURCE_FOUND';

export interface KnowledgeChunkRecord {
  id: string;
  documentId: string;
  pageNumber: number;
  sectionTitle: string;
  content: string;
  charStart: number;
  charEnd: number;
  wordCount: number;
}

export interface KnowledgeDocumentVersion {
  version: number;
  updatedAt: string;
  updatedBy: string;
  changeNote: string;
  indexStatus: KnowledgeIndexStatus;
  pageCount: number;
  chunkCount: number;
}

export interface ServerKnowledgeDocument {
  id: string;
  title: string;
  originalFileName: string;
  storedFileName: string;
  fileType: KnowledgeFileType;
  mimeType: string;
  sizeBytes: number;
  category: string;
  categories: string[];
  tags: string[];
  assignedAgents: AgentId[];
  allowedRoles: KnowledgeRole[];
  indexStatus: KnowledgeIndexStatus;
  ocrRequired: boolean;
  ocrStatus: KnowledgeOcrStatus;
  extractedCharsCount: number;
  isOutdated: boolean;
  validUntil: string | null;
  version: number;
  versionHistory: KnowledgeDocumentVersion[];
  airtableSyncStatus: 'PENDING_MIGRATION' | 'READY_FOR_SYNC' | 'DEFERRED_DEMO';
  geminiFileSearchStoreName: string | null;
  geminiDocumentDisplayName: string | null;
  pageCount: number;
  chunkCount: number;
  uploadedAt: string;
  uploadedBy: string;
  indexedAt: string | null;
  errorMessage: string | null;
  isReferenceSeed: boolean;
}

export interface PublicKnowledgeDocument {
  id: string;
  title: string;
  originalFileName: string;
  fileType: KnowledgeFileType;
  mimeType: string;
  sizeBytes: number;
  category: string;
  categories: string[];
  tags: string[];
  assignedAgents: AgentId[];
  allowedRoles: KnowledgeRole[];
  indexStatus: KnowledgeIndexStatus;
  ocrRequired: boolean;
  ocrStatus: KnowledgeOcrStatus;
  extractedCharsCount: number;
  isOutdated: boolean;
  validUntil: string | null;
  version: number;
  versionHistory: KnowledgeDocumentVersion[];
  airtableSyncStatus: 'PENDING_MIGRATION' | 'READY_FOR_SYNC' | 'DEFERRED_DEMO';
  geminiFileSearchStoreName: string | null;
  geminiDocumentDisplayName: string | null;
  pageCount: number;
  chunkCount: number;
  uploadedAt: string;
  uploadedBy: string;
  indexedAt: string | null;
  errorMessage: string | null;
  isReferenceSeed: boolean;
}

export interface ServerKnowledgeStoreData {
  fileSearchStoreName: string | null;
  documents: ServerKnowledgeDocument[];
  chunks: KnowledgeChunkRecord[];
  updatedAt: string;
}

export interface ParsedDocumentPage {
  pageNumber: number;
  sectionTitle: string;
  text: string;
  meaningfulChars: number;
}

export interface ProcessedDocumentResult {
  fileType: KnowledgeFileType;
  pageCount: number;
  pages: ParsedDocumentPage[];
  chunks: KnowledgeChunkRecord[];
  extractedCharsCount: number;
  ocrRequired: boolean;
  geminiPayloadText: string;
}

export interface KnowledgeSearchQuery {
  query: string;
  category?: string;
  tag?: string;
  agentId?: AgentId;
  documentId?: string;
  viewerRole?: KnowledgeRole;
  includeOutdated?: boolean;
  limit?: number;
}

export interface KnowledgeSearchHit {
  chunkId: string;
  documentId: string;
  documentTitle: string;
  originalFileName: string;
  fileType: KnowledgeFileType;
  category: string;
  categories: string[];
  assignedAgents: AgentId[];
  pageNumber: number;
  sectionTitle: string;
  excerpt: string;
  score: number;
  indexStatus: KnowledgeIndexStatus;
  isOutdated: boolean;
  validUntil: string | null;
}

export interface KnowledgeCitation {
  documentId: string;
  documentTitle: string;
  originalFileName: string;
  pageNumber: number;
  sectionTitle: string;
  excerpt: string;
  citationStatus: CitationVerificationStatus;
  isOutdated?: boolean;
  validUntil?: string | null;
}

export interface KnowledgeAgentTestRequest {
  documentId: string;
  agentId: AgentId;
  question: string;
  mode: 'GEMINI_FILE_SEARCH' | 'LOCAL_EXCERPT_ONLY';
  viewerRole: KnowledgeRole;
}

export interface KnowledgeAgentTestResult {
  agentId: AgentId;
  agentName: string;
  documentId: string;
  documentTitle: string;
  question: string;
  answer: string;
  mode: 'GEMINI_FILE_SEARCH' | 'LOCAL_EXCERPT_ONLY';
  modelUsed?: string;
  verificationStatus: CitationVerificationStatus;
  insufficientEvidence: boolean;
  outdatedWarning: string | null;
  contradictionsDetected: string[];
  citations: KnowledgeCitation[];
  groundedByGemini: boolean;
  executionTimeMs: number;
  timestamp: string;
}

export interface OrchestratorAgentKnowledgeBundle {
  agentId: AgentId;
  agentName: string;
  searchQuery: string;
  matchedHitsCount: number;
  searchedDocuments: string[];
  citations: KnowledgeCitation[];
  verificationStatus: CitationVerificationStatus;
  outdatedWarnings: string[];
  ocrBlockedDocuments: string[];
  contradictionsDetected: string[];
  auditorPassed: boolean;
  auditorNote: string;
  summary: string;
}

export interface OrchestratorKnowledgeQueryResult {
  command: string;
  timestamp: string;
  totalHits: number;
  totalVerifiedCitations: number;
  totalUnverifiedCitations: number;
  totalNoSourceAgents: number;
  outdatedWarnings: string[];
  ocrBlockedDocuments: string[];
  contradictionsDetected: string[];
  bundles: OrchestratorAgentKnowledgeBundle[];
}

export interface GoogleCloudIntegrationStatus {
  gcsBucketConfigured: boolean;
  serviceAccountConfigured: boolean;
  gcsStorageRequested: boolean;
  gcsStorageActive: boolean;
  gcsFeaturesEnabled: boolean;
  fallbackToLocalActive: boolean;
  activeBlobDriver: string;
  statusMessage: string;
}

export interface PersistenceArchitectureStatus {
  blobStorageDriver: string;
  metadataStoreDriver: string;
  registryDriver: string;
  googleCloud?: GoogleCloudIntegrationStatus;
  migrationTargets: {
    blobStorage: string;
    metadataDatabase: string;
    milvitaRegistry: string;
  };
}

export interface KnowledgeSystemStatus {
  geminiConfigured: boolean;
  fileSearchStoreName: string | null;
  totalDocuments: number;
  indexedDocuments: number;
  geminiSyncedDocuments: number;
  ocrRequiredDocuments: number;
  outdatedDocuments: number;
  totalChunks: number;
  persistence: PersistenceArchitectureStatus;
}

export interface KnowledgeUserPublic {
  id: string;
  username: string;
  displayName: string;
  role: KnowledgeRole;
  createdAt: string;
}

export interface KnowledgeAuditLogEntry {
  id: string;
  timestamp: string;
  actorId: string;
  actorName: string;
  actorRole: KnowledgeRole | 'ANONYMOUS';
  action:
    | 'AUTH_SETUP'
    | 'AUTH_LOGIN'
    | 'AUTH_LOGIN_FAILED'
    | 'AUTH_LOGOUT'
    | 'USER_CREATED'
    | 'DOCUMENT_UPLOADED'
    | 'DOCUMENT_UPDATED'
    | 'DOCUMENT_DELETED'
    | 'DOCUMENT_REINDEXED'
    | 'OCR_STARTED'
    | 'OCR_COMPLETED'
    | 'OCR_FAILED'
    | 'ACCESS_DENIED'
    | 'AGENT_KNOWLEDGE_TESTED'
    | 'ORCHESTRATOR_KNOWLEDGE_QUERY';
  targetDocumentId?: string | null;
  outcome: 'SUCCESS' | 'DENIED' | 'ERROR';
  ip: string;
  detail: string;
}

export interface AgentProfileMeta {
  id: AgentId;
  code: string;
  name: string;
  specialization: string;
}

export const AGENT_PROFILES: Record<AgentId, AgentProfileMeta> = {
  PRODUCT_AGENT: {
    id: 'PRODUCT_AGENT',
    code: 'AGT-PRD-01',
    name: 'PRODUCT AGENT',
    specialization: 'Produkty, BOM, wartości odżywcze i konfiguracje racji',
  },
  CFO_AGENT: {
    id: 'CFO_AGENT',
    code: 'AGT-CFO-02',
    name: 'CFO AGENT',
    specialization: 'Koszty jednostkowe, marże, rentowność i scenariusze cenowe',
  },
  SUPPLIER_AGENT: {
    id: 'SUPPLIER_AGENT',
    code: 'AGT-SUP-03',
    name: 'SUPPLIER AGENT',
    specialization: 'Dostawcy, oferty cenowe, MOQ, terminy dostaw i porównania',
  },
  COMPLIANCE_AGENT: {
    id: 'COMPLIANCE_AGENT',
    code: 'AGT-CMP-04',
    name: 'COMPLIANCE AGENT',
    specialization: 'HACCP, ISO 22000, AQAP 2110, dokumentacja i certyfikaty',
  },
  MARKET_AGENT: {
    id: 'MARKET_AGENT',
    code: 'AGT-MKT-05',
    name: 'MARKET AGENT',
    specialization: 'Analiza rynku, konkurencji, benchmarki cenowe i trendy',
  },
  SALES_AGENT: {
    id: 'SALES_AGENT',
    code: 'AGT-SLS-06',
    name: 'SALES AGENT',
    specialization: 'Shopify, zamówienia D2C/B2B, konwersja i rotacja SKU',
  },
  PZP_MON_AGENT: {
    id: 'PZP_MON_AGENT',
    code: 'AGT-PZP-07',
    name: 'PZP / MON AGENT',
    specialization: 'Postępowania PZP, SWZ, normy MON i dokumentacja przetargowa',
  },
  AUDITOR_AGENT: {
    id: 'AUDITOR_AGENT',
    code: 'AGT-AUD-08',
    name: 'AUDITOR AGENT',
    specialization: 'Weryfikacja wyników, kontrola dowodów i wykrywanie sprzeczności',
  },
};

export const VALID_AGENT_IDS: AgentId[] = Object.keys(AGENT_PROFILES) as AgentId[];
export const VALID_KNOWLEDGE_ROLES: KnowledgeRole[] = ['ADMIN', 'OPERATOR', 'AUDITOR', 'VIEWER'];
