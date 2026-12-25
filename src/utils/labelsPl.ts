import type {
  AgentId,
  AgentRuntimeStatus,
  ApprovalCategory,
  CitationVerificationStatus,
  ComplianceDocument,
  ConnectionState,
  DataQualityTag,
  ExecutionEventType,
  ExecutionRecord,
  ExecutionStatus,
  KnowledgeAuditLogEntry,
  KnowledgeIndexStatus,
  KnowledgeOcrStatus,
  KnowledgeRole,
  ModuleId,
  OperationalTask,
  PipelineStageId,
  ProcurementTender,
  ReportDocument,
  ShopifySalesRecord,
  SupplierRecord,
} from '../types/milvita';

export const PL_MODULE_LABELS: Record<ModuleId, string> = {
  // 01. DOWODZENIE
  OVERVIEW: 'Pulpit główny',
  COMMAND_CENTER: 'Centrum poleceń',
  APPROVAL_CENTER: 'Centrum akceptacji',
  NOTIFICATIONS: 'Powiadomienia',
  CALENDAR: 'Kalendarz',
  // 02. PRODUKT
  PRODUCTS: 'Baza produktów',
  PRODUCT_CATEGORIES: 'Kategorie produktów',
  RATION_LAB: 'Ration Lab',
  RATION_CONFIGURATOR: 'Konfigurator racji',
  RATION_CATALOG: 'Katalog racji',
  SUPPLIERS: 'Producenci i dostawcy',
  PACKAGING: 'Opakowania',
  ACCESSORIES: 'Akcesoria i gadżety',
  PRICE_HISTORY: 'Historia cen',
  QUALITY_CONTROL: 'Kontrola jakości',
  // 03. BIZNES
  FINANCE: 'Finanse',
  PROFITABILITY_CALC: 'Kalkulator rentowności',
  FIXED_COSTS: 'Koszty stałe',
  PURCHASING: 'Zakupy',
  SALES: 'Sprzedaż',
  ORDERS: 'Zamówienia',
  WAREHOUSE: 'Magazyn',
  CRM: 'Klienci i CRM',
  LOGISTICS: 'Logistyka',
  // 04. INTELLIGENCE
  MARKET_INTELLIGENCE: 'Analiza rynku',
  COMPETITION_ANALYSIS: 'Analiza konkurencji',
  PRODUCT_SCOUT: 'Product Scout',
  PRZETARGET: 'PrzeTarget',
  PUBLIC_PROCUREMENT: 'Zamówienia publiczne',
  PROCUREMENT_MON: 'MON / NATO',
  TRENDS_INNOVATIONS: 'Trendy i innowacje',
  PRICE_MONITORING: 'Monitoring cen',
  // 05. ORGANIZACJA
  PROJECTS: 'Projekty',
  TASKS: 'Zadania',
  ROADMAP: 'Plan wdrożenia',
  KNOWLEDGE_CENTER: 'Centrum Wiedzy',
  DOCUMENTATION: 'Dokumentacja',
  REPORTS: 'Raporty',
  STRATEGIC_DECISIONS: 'Decyzje strategiczne',
  IDEAS_DEVELOPMENT: 'Pomysły i rozwój',
  COMPLIANCE: 'Zgodność i certyfikacja',
  PROCEDURES_HACCP: 'Procedury i HACCP',
  // 06. AUTOMATYZACJA
  AI_AGENTS: 'Centrum agentów AI',
  AI_ORCHESTRATOR: 'Orkiestrator AI',
  AI_AGENT_FACTORY: 'AI Agent Factory',
  MAKE_SCENARIOS: 'Scenariusze Make',
  SCHEDULES: 'Harmonogramy',
  PROMPT_LIBRARY: 'Biblioteka promptów',
  EXECUTION_HISTORY: 'Historia wykonań',
  AUTOMATION_MONITORING: 'Monitoring automatyzacji',
  // 07. SYSTEM
  SETTINGS: 'Ustawienia ogólne',
  INTEGRATIONS: 'Integracje',
  DATABASES: 'Bazy danych',
  USERS_PERMISSIONS: 'Użytkownicy i uprawnienia',
  SECURITY: 'Bezpieczeństwo',
  EVENT_LOG: 'Dziennik zdarzeń',
  BACKUPS: 'Kopie zapasowe',
  DIAGNOSTICS: 'Diagnostyka',
  SYSTEM_INFO: 'Informacje o systemie',
};

export const PL_AGENT_NAMES: Record<AgentId, string> = {
  PRODUCT_AGENT: 'AGENT PRODUKTU',
  CFO_AGENT: 'AGENT FINANSOWY (CFO)',
  SUPPLIER_AGENT: 'AGENT DOSTAWCÓW',
  COMPLIANCE_AGENT: 'AGENT ZGODNOŚCI',
  MARKET_AGENT: 'AGENT RYNKU',
  SALES_AGENT: 'AGENT SPRZEDAŻY',
  PZP_MON_AGENT: 'AGENT PZP / MON',
  AUDITOR_AGENT: 'AGENT AUDYTOR',
};

export function getAgentLabelPl(id: AgentId, fallback?: string): string {
  return PL_AGENT_NAMES[id] ?? fallback ?? id;
}

export const PL_CONNECTION_LABELS: Record<ConnectionState, string> = {
  ONLINE: 'AKTYWNE',
  DEMO: 'DEMO',
  OFFLINE: 'OFFLINE',
  ERROR: 'BŁĄD',
  UNKNOWN: 'NIEZNANY',
};

export const PL_AGENT_STATUS_LABELS: Record<AgentRuntimeStatus, string> = {
  IDLE: 'GOTOWY',
  DISPATCHED: 'PRZYDZIELONY',
  WORKING: 'PRACUJE',
  WAITING_DATA: 'CZEKA NA DANE',
  COMPLETED: 'ZAKOŃCZONY',
  ERROR: 'BŁĄD',
};

export const PL_DATA_QUALITY_LABELS: Record<DataQualityTag, string> = {
  VERIFIED: 'POTWIERDZONE',
  CALCULATED: 'WYLICZONE',
  INFERRED: 'OSZACOWANE',
  MISSING: 'BRAK DANYCH',
  CONFLICT: 'KONFLIKT',
};

export const PL_EXECUTION_STATUS_LABELS: Record<ExecutionStatus, string> = {
  IDLE: 'GOTOWY',
  RUNNING: 'W TOKU',
  PAUSED: 'WSTRZYMANE',
  VALIDATING: 'WALIDACJA',
  AWAITING_APPROVAL: 'DO AKCEPTACJI',
  COMPLETED: 'ZAKOŃCZONO',
  FAILED: 'BŁĄD',
};

export const PL_TASK_TYPE_LABELS: Record<ExecutionRecord['taskType'], string> = {
  FINANCIAL: 'FINANSE',
  SUPPLIER: 'DOSTAWCY',
  COMPLIANCE_MON: 'ZGODNOŚĆ / MON',
  PRODUCT: 'PRODUKTY',
  SALES: 'SPRZEDAŻ',
  GENERAL: 'OGÓLNE',
};

export const PL_EVENT_TYPE_LABELS: Record<ExecutionEventType, string> = {
  COMMAND_RECEIVED: 'ODEBRANO POLECENIE',
  TASK_DECOMPOSED: 'PODZIAŁ ZADANIA',
  AGENT_DISPATCHED: 'PRZYDZIAŁ AGENTA',
  AGENT_STARTED: 'START AGENTA',
  AGENT_PROGRESS: 'POSTĘP AGENTA',
  AGENT_LOG: 'LOG AGENTA',
  AGENT_RESULT_READY: 'WYNIK AGENTA GOTOWY',
  AGENT_RESULT_RETURNED: 'ZWROT WYNIKU AGENTA',
  ORCHESTRATOR_VALIDATING: 'WALIDACJA ORKIESTRATORA',
  APPROVAL_REQUIRED: 'WYMAGANA AKCEPTACJA',
  TASK_COMPLETED: 'ZADANIE ZAKOŃCZONE',
  TASK_FAILED: 'BŁĄD WYKONANIA',
  KNOWLEDGE_SEARCH_STARTED: 'START WYSZUKIWANIA WIEDZY',
  KNOWLEDGE_RESULTS_FOUND: 'ZNALEZIONO ŹRÓDŁA WIEDZY',
  KNOWLEDGE_CONTEXT_ATTACHED: 'DOŁĄCZONO KONTEKST WIEDZY',
  KNOWLEDGE_SOURCE_RETURNED: 'ZWRÓCONO CYTOWANIE',
  KNOWLEDGE_VERIFICATION_FAILED: 'BŁĄD WERYFIKACJI ŹRÓDŁA',
};

export const PL_PIPELINE_STAGE_LABELS: Record<PipelineStageId, string> = {
  USER_COMMAND: 'POLECENIE UŻYTKOWNIKA',
  ORCHESTRATOR_RECEIVES: 'ODBIÓR ORKIESTRATORA',
  TASK_DECOMPOSITION: 'ANALIZA I PODZIAŁ',
  AGENT_DISPATCH: 'PRZYDZIAŁ AGENTÓW',
  AGENT_WORKING: 'PRACA AGENTÓW',
  DATA_COLLECTION: 'POBIERANIE DANYCH',
  AGENT_ANALYSIS: 'ANALIZA EKSPERCKA',
  AGENT_RESULT_RETURNED: 'ZWROT WYNIKÓW',
  ORCHESTRATOR_VALIDATION: 'WALIDACJA AUDYTORA',
  FINAL_REPORT: 'RAPORT KOŃCOWY',
  MISSION_COMPLETED: 'ZADANIE ZAKOŃCZONE',
};

export const PL_NOTIFICATION_LEVEL_LABELS: Record<'INFO' | 'WARN' | 'ERROR' | 'SUCCESS', string> = {
  INFO: 'INFO',
  WARN: 'OSTRZEŻENIE',
  ERROR: 'BŁĄD',
  SUCCESS: 'SUKCES',
};

export const PL_LOG_LEVEL_LABELS: Record<'INFO' | 'DISPATCH' | 'WARN' | 'SUCCESS' | 'ERROR', string> = {
  INFO: 'INFO',
  DISPATCH: 'PRZYDZIAŁ',
  WARN: 'OSTRZ.',
  SUCCESS: 'SUKCES',
  ERROR: 'BŁĄD',
};

export const PL_VERIFICATION_STATUS_LABELS: Record<ReportDocument['verificationStatus'], string> = {
  VERIFIED: 'POTWIERDZONY',
  PARTIAL_VERIFIED: 'CZĘŚCIOWO POTWIERDZONY',
  CONFLICT_DETECTED: 'WYKRYTO KONFLIKT',
  DRAFT_DEMO: 'SZKIC DEMO',
};

export const PL_CITATION_STATUS_LABELS: Record<CitationVerificationStatus, string> = {
  CITATION_VERIFIED: 'CYTOWANIE POTWIERDZONE',
  CITATION_UNVERIFIED: 'CYTOWANIE NIEPOTWIERDZONE',
  NO_SOURCE_FOUND: 'BRAK ŹRÓDŁA',
};

export const PL_KNOWLEDGE_INDEX_LABELS: Record<KnowledgeIndexStatus, string> = {
  PENDING: 'OCZEKUJE',
  PROCESSING: 'PRZETWARZANIE',
  INDEXED: 'INDEKS LOKALNY',
  GEMINI_SYNCED: 'ZSYNCHRONIZOWANO Z GEMINI',
  OCR_REQUIRED: 'WYMAGANY OCR',
  OCR_PROCESSING: 'PRZETWARZANIE OCR',
  OCR_COMPLETED: 'OCR ZAKOŃCZONY',
  ERROR: 'BŁĄD',
};

export const PL_OCR_STATUS_LABELS: Record<KnowledgeOcrStatus, string> = {
  NOT_NEEDED: 'NIEWYMAGANY',
  OCR_REQUIRED: 'WYMAGANY OCR',
  OCR_PROCESSING: 'PRZETWARZANIE OCR',
  OCR_COMPLETED: 'OCR ZAKOŃCZONY',
  OCR_FAILED: 'BŁĄD OCR',
};

export const PL_ROLE_LABELS: Record<KnowledgeRole | 'ANONYMOUS', string> = {
  ADMIN: 'ADMINISTRATOR',
  OPERATOR: 'OPERATOR',
  AUDITOR: 'AUDYTOR',
  VIEWER: 'OBSERWATOR',
  ANONYMOUS: 'GOŚĆ',
};

export const PL_APPROVAL_STATUS_LABELS: Record<'PENDING' | 'APPROVED' | 'REJECTED', string> = {
  PENDING: 'OCZEKUJĄCE',
  APPROVED: 'ZATWIERDZONE',
  REJECTED: 'ODRZUCONE',
};

export const PL_APPROVAL_CATEGORY_LABELS: Record<ApprovalCategory, string> = {
  MASTER_SKU_CHANGE: 'ZMIANA MASTER SKU',
  PRICE_CHANGE: 'ZMIANA CENY',
  PURCHASE_ORDER: 'ZAMÓWIENIE ZAKUPU',
  PRODUCT_PUBLISH: 'PUBLIKACJA PRODUKTU',
  SHOPIFY_UPDATE: 'AKTUALIZACJA SHOPIFY',
  AIRTABLE_CRITICAL: 'ZMIANA KRYTYCZNA AIRTABLE',
  TENDER_SUBMISSION: 'ZŁOŻENIE OFERTY PZP',
  COMPLIANCE_DECLARATION: 'DEKLARACJA ZGODNOŚCI',
};

export const PL_TASK_STATUS_LABELS: Record<OperationalTask['status'], string> = {
  OPEN: 'OTWARTE',
  IN_PROGRESS: 'W TOKU',
  AWAITING_APPROVAL: 'DO AKCEPTACJI',
  DONE: 'ZAKOŃCZONE',
};

export const PL_PRIORITY_LABELS: Record<OperationalTask['priority'], string> = {
  CRITICAL: 'KRYTYCZNY',
  HIGH: 'WYSOKI',
  MEDIUM: 'ŚREDNI',
  LOW: 'NISKI',
};

export const PL_SUPPLIER_STATUS_LABELS: Record<SupplierRecord['cooperationStatus'], string> = {
  PREFERRED: 'PREFEROWANY',
  ACTIVE: 'AKTYWNY',
  UNDER_REVIEW: 'W WERYFIKACJI',
  BLOCKED: 'ZABLOKOWANY',
};

export const PL_COMPLIANCE_STATUS_LABELS: Record<ComplianceDocument['status'], string> = {
  VALID: 'WAŻNY',
  EXPIRING_SOON: 'WYGASA WKRÓTCE',
  MISSING: 'BRAK',
  CONFLICT: 'KONFLIKT',
};

export const PL_TENDER_STATUS_LABELS: Record<ProcurementTender['readinessStatus'], string> = {
  ANALYZING: 'ANALIZA',
  GAPS_FOUND: 'WYKRYTO BRAKI',
  READY_FOR_APPROVAL: 'GOTOWY DO AKCEPTACJI',
  SUBMITTED: 'ZŁOŻONY',
};

export const PL_FULFILLMENT_STATUS_LABELS: Record<ShopifySalesRecord['fulfillmentStatus'], string> = {
  FULFILLED: 'ZREALIZOWANE',
  PROCESSING: 'W REALIZACJI',
  PENDING: 'OCZEKUJE',
};

export const PL_AUDIT_ACTION_LABELS: Record<KnowledgeAuditLogEntry['action'], string> = {
  AUTH_SETUP: 'KONFIGURACJA ADMINA',
  AUTH_LOGIN: 'LOGOWANIE',
  AUTH_LOGIN_FAILED: 'BŁĄD LOGOWANIA',
  AUTH_LOGOUT: 'WYLOGOWANIE',
  USER_CREATED: 'UTWORZONO UŻYTKOWNIKA',
  DOCUMENT_UPLOADED: 'DODANO DOKUMENT',
  DOCUMENT_UPDATED: 'ZAKTUALIZOWANO DOKUMENT',
  DOCUMENT_DELETED: 'USUNIĘTO DOKUMENT',
  DOCUMENT_REINDEXED: 'PRZEINDEKSOWANO DOKUMENT',
  OCR_STARTED: 'URUCHOMIONO OCR',
  OCR_COMPLETED: 'ZAKOŃCZONO OCR',
  OCR_FAILED: 'BŁĄD OCR',
  ACCESS_DENIED: 'ODMOWA DOSTĘPU',
  AGENT_KNOWLEDGE_TESTED: 'TEST WIEDZY AGENTA',
  ORCHESTRATOR_KNOWLEDGE_QUERY: 'ZAPYTANIE ORKIESTRATORA',
};

export const PL_AUDIT_OUTCOME_LABELS: Record<KnowledgeAuditLogEntry['outcome'], string> = {
  SUCCESS: 'SUKCES',
  DENIED: 'ODMOWA',
  ERROR: 'BŁĄD',
};

export const PL_OUTCOME_LABELS: Record<'SUCCESS' | 'WARNING' | 'FAILED', string> = {
  SUCCESS: 'SUKCES',
  WARNING: 'OSTRZEŻENIE',
  FAILED: 'BŁĄD',
};

export const PL_PRODUCT_STATUS_LABELS: Record<'ACTIVE' | 'REVIEW_NEEDED' | 'DRAFT', string> = {
  ACTIVE: 'AKTYWNY',
  REVIEW_NEEDED: 'WYMAGA PRZEGLĄDU',
  DRAFT: 'SZKIC',
};

export const PL_COMM_DIRECTION_LABELS: Record<'INBOUND' | 'OUTBOUND' | 'KNOWLEDGE', string> = {
  INBOUND: 'PRZYCHODZĄCY',
  OUTBOUND: 'WYCHODZĄCY',
  KNOWLEDGE: 'WIEDZA',
};

export function translateSourceLabelPl(source: string): string {
  if (source === 'USER') return 'UŻYTKOWNIK';
  if (source === 'ORCHESTRATOR') return 'ORKIESTRATOR';
  if (source === 'KNOWLEDGE_CENTER') return 'CENTRUM WIEDZY';
  if (source === 'AIRTABLE') return 'AIRTABLE';
  if (source in PL_AGENT_NAMES) {
    return PL_AGENT_NAMES[source as AgentId];
  }
  return source;
}
