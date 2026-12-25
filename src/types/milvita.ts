export type ModuleId =
  // 01. DOWODZENIE
  | 'OVERVIEW'
  | 'COMMAND_CENTER'
  | 'APPROVAL_CENTER'
  | 'NOTIFICATIONS'
  | 'CALENDAR'
  // 02. PRODUKT
  | 'PRODUCTS'
  | 'PRODUCT_CATEGORIES'
  | 'RATION_LAB'
  | 'RATION_CONFIGURATOR'
  | 'RATION_CATALOG'
  | 'SUPPLIERS'
  | 'PACKAGING'
  | 'ACCESSORIES'
  | 'PRICE_HISTORY'
  | 'QUALITY_CONTROL'
  // 03. BIZNES
  | 'FINANCE'
  | 'PROFITABILITY_CALC'
  | 'FIXED_COSTS'
  | 'PURCHASING'
  | 'SALES'
  | 'ORDERS'
  | 'WAREHOUSE'
  | 'CRM'
  | 'LOGISTICS'
  // 04. INTELLIGENCE
  | 'MARKET_INTELLIGENCE'
  | 'COMPETITION_ANALYSIS'
  | 'PRODUCT_SCOUT'
  | 'PRZETARGET'
  | 'PUBLIC_PROCUREMENT'
  | 'PROCUREMENT_MON'
  | 'TRENDS_INNOVATIONS'
  | 'PRICE_MONITORING'
  // 05. ORGANIZACJA
  | 'PROJECTS'
  | 'TASKS'
  | 'ROADMAP'
  | 'KNOWLEDGE_CENTER'
  | 'DOCUMENTATION'
  | 'REPORTS'
  | 'STRATEGIC_DECISIONS'
  | 'IDEAS_DEVELOPMENT'
  | 'COMPLIANCE'
  | 'PROCEDURES_HACCP'
  // 06. AUTOMATYZACJA
  | 'AI_AGENTS'
  | 'AI_ORCHESTRATOR'
  | 'AI_AGENT_FACTORY'
  | 'MAKE_SCENARIOS'
  | 'SCHEDULES'
  | 'PROMPT_LIBRARY'
  | 'EXECUTION_HISTORY'
  | 'AUTOMATION_MONITORING'
  // 07. SYSTEM
  | 'SETTINGS'
  | 'INTEGRATIONS'
  | 'DATABASES'
  | 'USERS_PERMISSIONS'
  | 'SECURITY'
  | 'EVENT_LOG'
  | 'BACKUPS'
  | 'DIAGNOSTICS'
  | 'SYSTEM_INFO';

export type ConnectionState = 'ONLINE' | 'OFFLINE' | 'DEMO' | 'ERROR' | 'UNKNOWN';

export type DataQualityTag = 'VERIFIED' | 'CALCULATED' | 'INFERRED' | 'MISSING' | 'CONFLICT';

export type AgentId =
  | 'PRODUCT_AGENT'
  | 'CFO_AGENT'
  | 'SUPPLIER_AGENT'
  | 'COMPLIANCE_AGENT'
  | 'MARKET_AGENT'
  | 'SALES_AGENT'
  | 'PZP_MON_AGENT'
  | 'AUDITOR_AGENT';

export type AgentRuntimeStatus =
  | 'IDLE'
  | 'DISPATCHED'
  | 'WORKING'
  | 'WAITING_DATA'
  | 'COMPLETED'
  | 'ERROR';

export type ExecutionStatus =
  | 'IDLE'
  | 'RUNNING'
  | 'PAUSED'
  | 'VALIDATING'
  | 'AWAITING_APPROVAL'
  | 'COMPLETED'
  | 'FAILED';

export type ExecutionEventType =
  | 'COMMAND_RECEIVED'
  | 'TASK_DECOMPOSED'
  | 'AGENT_DISPATCHED'
  | 'AGENT_STARTED'
  | 'AGENT_PROGRESS'
  | 'AGENT_LOG'
  | 'AGENT_RESULT_READY'
  | 'AGENT_RESULT_RETURNED'
  | 'ORCHESTRATOR_VALIDATING'
  | 'APPROVAL_REQUIRED'
  | 'TASK_COMPLETED'
  | 'TASK_FAILED'
  | 'KNOWLEDGE_SEARCH_STARTED'
  | 'KNOWLEDGE_RESULTS_FOUND'
  | 'KNOWLEDGE_CONTEXT_ATTACHED'
  | 'KNOWLEDGE_SOURCE_RETURNED'
  | 'KNOWLEDGE_VERIFICATION_FAILED';

export type PipelineStageId =
  | 'USER_COMMAND'
  | 'ORCHESTRATOR_RECEIVES'
  | 'TASK_DECOMPOSITION'
  | 'AGENT_DISPATCH'
  | 'AGENT_WORKING'
  | 'DATA_COLLECTION'
  | 'AGENT_ANALYSIS'
  | 'AGENT_RESULT_RETURNED'
  | 'ORCHESTRATOR_VALIDATION'
  | 'FINAL_REPORT'
  | 'MISSION_COMPLETED';

export interface AgentTaskHistoryItem {
  executionId: string;
  command: string;
  timestamp: string;
  durationSec: number;
  outcome: 'SUCCESS' | 'WARNING' | 'FAILED';
  summary: string;
}

export interface AgentCommunicationMsg {
  timestamp: string;
  direction: 'INBOUND' | 'OUTBOUND';
  peer: string;
  message: string;
}

export interface AIAgent {
  id: AgentId;
  code: string;
  name: string;
  specialization: string;
  description: string;
  status: AgentRuntimeStatus;
  progress: number;
  currentTask: string | null;
  receivedInstruction: string | null;
  activeOperations: string[];
  liveLogs: string[];
  intermediateResults: { label: string; value: string; quality: DataQualityTag }[];
  communications: AgentCommunicationMsg[];
  lastDurationSec: number;
  lastResult: string;
  completedTasksCount: number;
  taskHistory: AgentTaskHistoryItem[];
  dataSources: string[];
  knowledgeCitations?: KnowledgeCitation[];
}

export interface ExecutionEvent {
  id: string;
  executionId: string;
  timestamp: string;
  type: ExecutionEventType;
  stage: PipelineStageId;
  source: string;
  target?: string;
  agentId?: AgentId;
  message: string;
  detail?: string;
  progress?: number;
  partialResult?: { label: string; value: string; quality: DataQualityTag };
  citations?: KnowledgeCitation[];
}

export interface OrchestratorLogEntry {
  timestamp: string;
  level: 'INFO' | 'DISPATCH' | 'WARN' | 'SUCCESS' | 'ERROR';
  message: string;
}

export interface ReportFinding {
  id: string;
  title: string;
  value: string;
  quality: DataQualityTag;
  source: string;
  note?: string;
}

export interface ReportDocument {
  id: string;
  title: string;
  sourceCommand: string;
  createdAt: string;
  executionId: string;
  agents: AgentId[];
  summary: string;
  findings: ReportFinding[];
  conclusions: string[];
  recommendations: string[];
  dataSources: string[];
  verificationStatus: 'VERIFIED' | 'PARTIAL_VERIFIED' | 'CONFLICT_DETECTED' | 'DRAFT_DEMO';
  knowledgeCitations?: KnowledgeCitation[];
  knowledgeVerificationSummary?: string;
  isDemo: boolean;
}

export type ApprovalCategory =
  | 'MASTER_SKU_CHANGE'
  | 'PRICE_CHANGE'
  | 'PURCHASE_ORDER'
  | 'PRODUCT_PUBLISH'
  | 'SHOPIFY_UPDATE'
  | 'AIRTABLE_CRITICAL'
  | 'TENDER_SUBMISSION'
  | 'COMPLIANCE_DECLARATION';

export interface ApprovalRequest {
  id: string;
  category: ApprovalCategory;
  title: string;
  targetRecord: string;
  proposedChange: string;
  currentValue: string;
  newValue: string;
  proposedByAgent: AgentId;
  executionId: string;
  createdAt: string;
  rationale: string;
  sourceData: string[];
  consequences: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  decidedAt?: string;
  decidedBy?: string;
  decisionNote?: string;
  isDemo: boolean;
}

export interface ExecutionRecord {
  id: string;
  command: string;
  taskType: 'FINANCIAL' | 'SUPPLIER' | 'COMPLIANCE_MON' | 'PRODUCT' | 'SALES' | 'GENERAL';
  intent: string;
  assignedAgents: AgentId[];
  startedAt: string;
  completedAt: string | null;
  durationSec: number | null;
  status: ExecutionStatus;
  summaryResult: string;
  orchestratorLogs: OrchestratorLogEntry[];
  timeline: ExecutionEvent[];
  reportId?: string;
  approvalIds?: string[];
  isDemo: boolean;
}

export interface ProductBomItem {
  sku: string;
  name: string;
  category: 'DANIE_GLOWNE' | 'PRZEKASKA' | 'NAPOJ' | 'AKCESORIUM' | 'OPAKOWANIE';
  weightG: number;
  kcal: number;
  unitCostPln: number;
  supplier: string;
  dataQuality: DataQualityTag;
}

export interface MilvitaProduct {
  id: string;
  masterSku: string;
  name: string;
  variant: string;
  totalWeightG: number;
  totalKcal: number;
  unitCostPln: number;
  wholesalePricePln: number;
  retailPricePln: number;
  marginPercent: number;
  shelfLifeMonths: number;
  monCompliant: boolean;
  shopifySynced: boolean;
  dataCompleteness: number;
  status: 'ACTIVE' | 'REVIEW_NEEDED' | 'DRAFT';
  bom: ProductBomItem[];
  nutrition: {
    proteinG: number;
    fatG: number;
    carbsG: number;
    saltG: number;
  };
  isDemo: boolean;
}

export interface SupplierOffer {
  id: string;
  supplierId: string;
  supplierName: string;
  componentSku: string;
  componentName: string;
  unitPricePln: number;
  previousPricePln: number;
  moq: number;
  leadTimeDays: number;
  validUntil: string;
  qualityStatus: DataQualityTag;
}

export interface SupplierRecord {
  id: string;
  supplierCode?: string;
  name: string;
  category: string;
  country: string;
  cooperationStatus: 'PREFERRED' | 'ACTIVE' | 'UNDER_REVIEW' | 'BLOCKED';
  onTimeRate: number | null;
  certs: string[];
  lastAuditDate: string;
  activeOffersCount: number;
  isDemo: boolean;
  supplierType?: 'Manufacturer' | 'Distributor';
  nip?: string | null;
  website?: string | null;
  contactEmail?: string | null;
  contactPhone?: string | null;
  notes?: string | null;
  dataSource?: string | null;
  airtableRecordId?: string | null;
  verificationStatus?: 'IN_REVIEW' | 'VERIFIED' | 'REJECTED';
}

export interface ComplianceDocument {
  id: string;
  code: string;
  title: string;
  standard: 'HACCP' | 'ISO 22000' | 'AQAP 2110' | 'NO-89-A200' | 'REACH / CLP' | 'SANEPID';
  productScope: string;
  status: 'VALID' | 'EXPIRING_SOON' | 'MISSING' | 'CONFLICT';
  validUntil: string;
  owner: string;
  dataQuality: DataQualityTag;
  note: string;
  isDemo: boolean;
}

export interface MarketInsight {
  id: string;
  competitorOrSegment: string;
  productName: string;
  region: string;
  estimatedPricePln: number;
  kcal: number;
  trend: string;
  opportunity: string;
  quality: DataQualityTag;
  updatedAt: string;
  isDemo: boolean;
}

export interface ShopifySalesRecord {
  id: string;
  orderNumber: string;
  date: string;
  channel: 'SHOPIFY_PL' | 'SHOPIFY_EU' | 'B2B_OUTDOOR';
  sku: string;
  productName: string;
  quantity: number;
  revenuePln: number;
  grossMarginPln: number;
  fulfillmentStatus: 'FULFILLED' | 'PROCESSING' | 'PENDING';
  isDemo: boolean;
}

export interface ProcurementTender {
  id: string;
  referenceNumber: string;
  authority: string;
  title: string;
  deadline: string;
  estimatedValuePln: number;
  requiredStandard: string;
  swzCompleteness: number;
  readinessStatus: 'ANALYZING' | 'GAPS_FOUND' | 'READY_FOR_APPROVAL' | 'SUBMITTED';
  gaps: string[];
  assignedAgent: AgentId;
  isDemo: boolean;
}

export interface OperationalTask {
  id: string;
  title: string;
  module: ModuleId;
  priority: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
  dueDate: string;
  status: 'OPEN' | 'IN_PROGRESS' | 'AWAITING_APPROVAL' | 'DONE';
  assignedAgent: AgentId;
  linkedExecutionId?: string;
  isDemo: boolean;
  // Optional metadata from Airtable TASKI milvita / Google Sheets
  phase?: string;
  area?: string;
  gate?: string;
  dod?: string;
  owner?: string;
  legacyId?: string;
  sourceStatus?: string;
  sourcePriority?: string;
  notes?: string;
  nextStep?: string;
  blocker?: string;
  evidenceUrl?: string;
  validationNote?: string;
  kutangoQueue?: string;
  airtableRecordId?: string;
  dependencies?: string[];
  dataSource?: string;
}

export interface SystemConnections {
  system: ConnectionState;
  apiGateway: ConnectionState;
  make: ConnectionState;
  airtable: ConnectionState;
  shopify: ConnectionState;
  lastSync: string;
}

export interface AppNotification {
  id: string;
  timestamp: string;
  level: 'INFO' | 'WARN' | 'ERROR' | 'SUCCESS';
  title: string;
  message: string;
  read: boolean;
  targetModule?: ModuleId;
}

// ==========================================
// KNOWLEDGE CENTER & GEMINI FILE SEARCH TYPES
// ==========================================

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

export interface KnowledgeChunk {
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

export interface KnowledgeDocument {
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
  geminiFileSearchStoreName?: string | null;
  geminiDocumentDisplayName?: string | null;
  pageCount: number;
  chunkCount: number;
  uploadedAt: string;
  uploadedBy: string;
  indexedAt?: string | null;
  errorMessage?: string | null;
  isReferenceSeed?: boolean;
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

export interface KnowledgeAuthStatus {
  initialized: boolean;
  passcodeConfigured: boolean;
  authenticated: boolean;
  user: KnowledgeUserPublic | null;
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


