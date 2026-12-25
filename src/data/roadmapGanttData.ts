import type { AgentId, ModuleId } from '../types/milvita';

export type RoadmapPhaseId = 'P0' | 'P1' | 'P2';

export type RoadmapTaskStatus = 'PLANNED' | 'IN_PROGRESS' | 'BLOCKED' | 'DONE';

export type RoadmapIntegrationTag =
  | 'AIRTABLE'
  | 'GOOGLE_SHEETS'
  | 'GEMINI'
  | 'SHOPIFY'
  | 'INTERNAL'
  | 'COMPLIANCE';

export interface RoadmapWeekLabel {
  week: number;
  short: string;
  label: string;
  sprint: string;
}

export interface RoadmapPhaseMeta {
  id: RoadmapPhaseId;
  code: string;
  title: string;
  targetWeeks: string;
  barColor: string;
  barBorder: string;
}

export interface RoadmapGanttItem {
  id: string;
  phase: RoadmapPhaseId;
  title: string;
  ownerLabel: string;
  linkedAgent: AgentId;
  integration: RoadmapIntegrationTag;
  startWeek: number;
  durationWeeks: number;
  progress: number;
  status: RoadmapTaskStatus;
  priority: 'KRYTYCZNY' | 'WYSOKI' | 'STANDARD';
  isMilestone?: boolean;
  isCriticalPath?: boolean;
  dependsOn: string[];
  impactedModules: ModuleId[];
  currentGap?: string;
  deliverables: string[];
}

export const ROADMAP_TOTAL_WEEKS = 16;

export const ROADMAP_WEEK_LABELS: RoadmapWeekLabel[] = Array.from(
  { length: ROADMAP_TOTAL_WEEKS },
  (_, idx) => {
    const week = idx + 1;
    const sprint = `S${Math.ceil(week / 2)}`;
    return {
      week,
      short: `T${week}`,
      label: `Tydzień ${week} (${sprint})`,
      sprint,
    };
  }
);

export const ROADMAP_STATUS_LABELS_PL: Record<RoadmapTaskStatus, string> = {
  PLANNED: 'Planowane',
  IN_PROGRESS: 'W trakcie',
  BLOCKED: 'Zablokowane',
  DONE: 'Zakończone',
};

export const INTEGRATION_LABELS_PL: Record<RoadmapIntegrationTag, string> = {
  AIRTABLE: 'Airtable',
  GOOGLE_SHEETS: 'Google Sheets',
  GEMINI: 'Gemini AI',
  SHOPIFY: 'Shopify',
  INTERNAL: 'Wewnętrzne',
  COMPLIANCE: 'Compliance / MON',
};

export const ROADMAP_PHASES: RoadmapPhaseMeta[] = [
  {
    id: 'P0',
    code: 'P0',
    title: 'Fundament ERP, migracja danych i BOM',
    targetWeeks: 'T1–T6',
    barColor: '#000080',
    barBorder: '#000040',
  },
  {
    id: 'P1',
    code: 'P1',
    title: 'Dostawcy, zgodność i Centrum Wiedzy AI',
    targetWeeks: 'T5–T12',
    barColor: '#008080',
    barBorder: '#004040',
  },
  {
    id: 'P2',
    code: 'P2',
    title: 'Launch sprzedaży, Shopify i B2G / MON',
    targetWeeks: 'T11–T16',
    barColor: '#006400',
    barBorder: '#003200',
  },
];

export const INITIAL_ROADMAP_ITEMS: RoadmapGanttItem[] = [
  {
    id: 'RM-01',
    phase: 'P0',
    title: 'Import 8 baz Airtable do Google Sheets (37 tabel)',
    ownerLabel: 'Olo',
    linkedAgent: 'AUDITOR_AGENT',
    integration: 'GOOGLE_SHEETS',
    startWeek: 1,
    durationWeeks: 2,
    progress: 85,
    status: 'IN_PROGRESS',
    priority: 'KRYTYCZNY',
    isCriticalPath: true,
    dependsOn: [],
    impactedModules: ['DATABASES', 'INTEGRATIONS'],
    currentGap: 'Wymagana autoryzacja OAuth do pełnego odczytu na żywo.',
    deliverables: ['8 arkuszy w Google Drive', 'Indeks migracji 37 tabel'],
  },
  {
    id: 'RM-02',
    phase: 'P0',
    title: 'Bramka G1: Zamrożenie struktury katalogu SKU',
    ownerLabel: 'Olo',
    linkedAgent: 'PRODUCT_AGENT',
    integration: 'INTERNAL',
    startWeek: 3,
    durationWeeks: 1,
    progress: 40,
    status: 'IN_PROGRESS',
    priority: 'KRYTYCZNY',
    isMilestone: true,
    isCriticalPath: true,
    dependsOn: ['RM-01'],
    impactedModules: ['PRODUCTS', 'RATION_LAB'],
    deliverables: ['Master SKU v1', 'Słownik kategorii'],
  },
  {
    id: 'RM-03',
    phase: 'P0',
    title: 'Pozyskanie ofert B2B od dostawców (MV-SUP)',
    ownerLabel: 'Olo',
    linkedAgent: 'SUPPLIER_AGENT',
    integration: 'AIRTABLE',
    startWeek: 3,
    durationWeeks: 3,
    progress: 30,
    status: 'IN_PROGRESS',
    priority: 'KRYTYCZNY',
    isCriticalPath: true,
    dependsOn: ['RM-02'],
    impactedModules: ['SUPPLIERS', 'PURCHASING'],
    currentGap: 'Brak wiążących cenników hurtowych dla części komponentów.',
    deliverables: ['Min. 2 źródła na komponent krytyczny', 'Warunki MOQ i lead time'],
  },
  {
    id: 'RM-04',
    phase: 'P1',
    title: 'Finalizacja BOM i kosztorysu MILVITA LIGHT 12H',
    ownerLabel: 'Olo',
    linkedAgent: 'CFO_AGENT',
    integration: 'INTERNAL',
    startWeek: 5,
    durationWeeks: 3,
    progress: 25,
    status: 'IN_PROGRESS',
    priority: 'KRYTYCZNY',
    isCriticalPath: true,
    dependsOn: ['RM-03'],
    impactedModules: ['RATION_LAB', 'FINANCE', 'PROFITABILITY_CALC'],
    deliverables: ['BOM v2', 'Kalkulacja marży B2B/B2C'],
  },
  {
    id: 'RM-05',
    phase: 'P1',
    title: 'Zebranie deklaracji HACCP, kontaktu z żywnością i retorty',
    ownerLabel: 'QA / Olo',
    linkedAgent: 'COMPLIANCE_AGENT',
    integration: 'COMPLIANCE',
    startWeek: 6,
    durationWeeks: 4,
    progress: 15,
    status: 'PLANNED',
    priority: 'KRYTYCZNY',
    dependsOn: ['RM-03'],
    impactedModules: ['COMPLIANCE', 'PROCEDURES_HACCP', 'QUALITY_CONTROL'],
    currentGap: 'Oczekiwanie na karty techniczne laminatów i dań głównych.',
    deliverables: ['Pakiet certyfikatów', 'Matryca alergenów'],
  },
  {
    id: 'RM-06',
    phase: 'P1',
    title: 'Bramka G2: Zatwierdzenie jakościowe partii pilotażowej',
    ownerLabel: 'Olo',
    linkedAgent: 'AUDITOR_AGENT',
    integration: 'COMPLIANCE',
    startWeek: 10,
    durationWeeks: 1,
    progress: 0,
    status: 'PLANNED',
    priority: 'KRYTYCZNY',
    isMilestone: true,
    isCriticalPath: true,
    dependsOn: ['RM-04', 'RM-05'],
    impactedModules: ['QUALITY_CONTROL', 'APPROVAL_CENTER'],
    deliverables: ['Protokół QA', 'Zgoda na produkcję pilotażową'],
  },
  {
    id: 'RM-07',
    phase: 'P1',
    title: 'Indeksacja dokumentów w Centrum Wiedzy (Gemini File Search)',
    ownerLabel: 'Olo',
    linkedAgent: 'AUDITOR_AGENT',
    integration: 'GEMINI',
    startWeek: 8,
    durationWeeks: 3,
    progress: 20,
    status: 'IN_PROGRESS',
    priority: 'WYSOKI',
    dependsOn: ['RM-01'],
    impactedModules: ['KNOWLEDGE_CENTER', 'AI_AGENTS'],
    deliverables: ['Baza PDF/DOCX z cytowaniami', 'Kontrola RBAC'],
  },
  {
    id: 'RM-08',
    phase: 'P2',
    title: 'Konfiguracja sklepu Shopify i synchronizacja katalogu',
    ownerLabel: 'Olo',
    linkedAgent: 'SALES_AGENT',
    integration: 'SHOPIFY',
    startWeek: 11,
    durationWeeks: 3,
    progress: 0,
    status: 'PLANNED',
    priority: 'WYSOKI',
    dependsOn: ['RM-04'],
    impactedModules: ['SALES', 'ORDERS', 'INTEGRATIONS'],
    deliverables: ['Karty produktów', 'Integracja zamówień'],
  },
  {
    id: 'RM-09',
    phase: 'P2',
    title: 'Przygotowanie dokumentacji ofertowej PZP / MON',
    ownerLabel: 'Olo',
    linkedAgent: 'PZP_MON_AGENT',
    integration: 'COMPLIANCE',
    startWeek: 12,
    durationWeeks: 3,
    progress: 0,
    status: 'PLANNED',
    priority: 'STANDARD',
    dependsOn: ['RM-06'],
    impactedModules: ['PROCUREMENT_MON', 'REPORTS'],
    deliverables: ['Pakiet SWZ', 'Checklista zgodności'],
  },
  {
    id: 'RM-10',
    phase: 'P2',
    title: 'Bramka G4: GO-LIVE pierwszej sprzedaży',
    ownerLabel: 'Olo',
    linkedAgent: 'SALES_AGENT',
    integration: 'SHOPIFY',
    startWeek: 16,
    durationWeeks: 1,
    progress: 0,
    status: 'PLANNED',
    priority: 'KRYTYCZNY',
    isMilestone: true,
    isCriticalPath: true,
    dependsOn: ['RM-06', 'RM-08'],
    impactedModules: ['COMMAND_CENTER', 'SALES', 'TASKS'],
    deliverables: ['Checklista GO/NO-GO', 'Uruchomienie sprzedaży'],
  },
];
