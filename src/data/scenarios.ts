import type {
  AgentId,
  ApprovalRequest,
  DataQualityTag,
  ExecutionEventType,
  ModuleId,
  OrchestratorLogEntry,
  PipelineStageId,
  ReportFinding,
} from '../types/milvita';

export interface ScenarioStepTemplate {
  delayMs: number;
  type: ExecutionEventType;
  stage: PipelineStageId;
  source: string;
  target?: string;
  agentId?: AgentId;
  message: string;
  detail?: string;
  progress?: number;
  partialResult?: { label: string; value: string; quality: DataQualityTag };
  orchestratorLog?: { level: OrchestratorLogEntry['level']; message: string };
  agentOperation?: string;
  agentLog?: string;
  agentComm?: {
    direction: 'INBOUND' | 'OUTBOUND';
    peer: string;
    message: string;
  };
}

export interface WorkflowScenario {
  id: string;
  command: string;
  taskType: 'FINANCIAL' | 'SUPPLIER' | 'COMPLIANCE_MON' | 'PRODUCT' | 'SALES' | 'GENERAL';
  intent: string;
  agents: AgentId[];
  reportTitle: string;
  reportSummary: string;
  findings: ReportFinding[];
  conclusions: string[];
  recommendations: string[];
  dataSources: string[];
  verificationStatus: 'VERIFIED' | 'PARTIAL_VERIFIED' | 'CONFLICT_DETECTED' | 'DRAFT_DEMO';
  generatedApproval?: Omit<ApprovalRequest, 'id' | 'executionId' | 'createdAt'>;
  steps: ScenarioStepTemplate[];
}

export interface SampleCommandItem {
  id: string;
  tag: string;
  command: string;
  targetModule?: ModuleId;
}

export const SAMPLE_COMMANDS: SampleCommandItem[] = [
  {
    id: 'cmd-profit-light12h',
    tag: 'FINANSE',
    command: 'Przeanalizuj rentowność MILVITA LIGHT 12H.',
    targetModule: 'FINANCE',
  },
  {
    id: 'cmd-suppliers-check',
    tag: 'DOSTAWCY',
    command: 'Sprawdź aktualne ceny dostawców i oferty zakupowe.',
    targetModule: 'SUPPLIERS',
  },
  {
    id: 'cmd-mon-compliance',
    tag: 'ZGODNOŚĆ / MON',
    command: 'Przygotuj analizę zgodności produktu z wymaganiami MON.',
    targetModule: 'COMPLIANCE',
  },
  {
    id: 'cmd-pzp-tenders',
    tag: 'PZP',
    command: 'Przeanalizuj aktywne przetargi i kompletność SWZ.',
    targetModule: 'PROCUREMENT_MON',
  },
  {
    id: 'cmd-sales-report',
    tag: 'SPRZEDAŻ',
    command: 'Podsumuj sprzedaż i marże kanału e-commerce.',
    targetModule: 'SALES',
  },
];

function buildSteps(
  command: string,
  agents: AgentId[],
  summary: string
): ScenarioStepTemplate[] {
  const primary = agents[0] ?? 'AUDITOR_AGENT';
  const secondary = agents[1] ?? 'AUDITOR_AGENT';
  return [
    {
      delayMs: 250,
      type: 'COMMAND_RECEIVED',
      stage: 'USER_COMMAND',
      source: 'USER',
      target: 'ORCHESTRATOR',
      message: `Przyjęto polecenie: "${command}"`,
      orchestratorLog: { level: 'INFO', message: `Nowe polecenie użytkownika: ${command}` },
    },
    {
      delayMs: 320,
      type: 'TASK_DECOMPOSED',
      stage: 'TASK_DECOMPOSITION',
      source: 'ORCHESTRATOR',
      message: `Dekompozycja zadania dla ${agents.length} agentów.`,
      orchestratorLog: {
        level: 'DISPATCH',
        message: `Przydzielono agentów: ${agents.join(', ')}`,
      },
    },
    {
      delayMs: 380,
      type: 'AGENT_DISPATCHED',
      stage: 'AGENT_DISPATCH',
      source: 'ORCHESTRATOR',
      target: primary,
      agentId: primary,
      progress: 20,
      message: `Wysłano zadanie do ${primary}.`,
      agentOperation: 'Pobieranie danych źródłowych',
      agentLog: 'Rozpoczęto analizę operacyjną.',
    },
    {
      delayMs: 420,
      type: 'AGENT_PROGRESS',
      stage: 'DATA_COLLECTION',
      source: primary,
      agentId: primary,
      progress: 65,
      message: `${primary} zbiera i weryfikuje dane wejściowe.`,
      partialResult: {
        label: 'Status danych',
        value: 'Zebrano kontekst operacyjny (DEMO)',
        quality: 'INFERRED',
      },
      agentLog: 'Zakończono walidację rekordów cząstkowych.',
    },
    {
      delayMs: 380,
      type: 'AGENT_RESULT_RETURNED',
      stage: 'AGENT_RESULT_RETURNED',
      source: primary,
      target: 'ORCHESTRATOR',
      agentId: primary,
      progress: 100,
      message: summary,
      agentLog: 'Przekazano wyniki do Orkiestratora.',
    },
    ...(secondary !== primary
      ? [
          {
            delayMs: 300,
            type: 'AGENT_DISPATCHED' as ExecutionEventType,
            stage: 'AGENT_ANALYSIS' as PipelineStageId,
            source: 'ORCHESTRATOR',
            target: secondary,
            agentId: secondary,
            progress: 40,
            message: `Weryfikacja krzyżowa przez ${secondary}.`,
            agentLog: 'Kontrola jakości i spójności danych.',
          },
          {
            delayMs: 340,
            type: 'AGENT_RESULT_RETURNED' as ExecutionEventType,
            stage: 'AGENT_RESULT_RETURNED' as PipelineStageId,
            source: secondary,
            target: 'ORCHESTRATOR',
            agentId: secondary,
            progress: 100,
            message: 'Weryfikacja krzyżowa zakończona bez błędów krytycznych.',
            agentLog: 'Raport cząstkowy zatwierdzony.',
          },
        ]
      : []),
    {
      delayMs: 300,
      type: 'ORCHESTRATOR_VALIDATING',
      stage: 'ORCHESTRATOR_VALIDATION',
      source: 'ORCHESTRATOR',
      message: 'Orkiestrator waliduje spójność raportu końcowego.',
      orchestratorLog: { level: 'INFO', message: 'Walidacja wyników zakończona.' },
    },
    {
      delayMs: 260,
      type: 'TASK_COMPLETED',
      stage: 'MISSION_COMPLETED',
      source: 'ORCHESTRATOR',
      message: 'Zadanie zakończone — raport gotowy do przeglądu.',
      orchestratorLog: { level: 'SUCCESS', message: summary },
    },
  ];
}

export function matchScenarioForCommand(command: string): WorkflowScenario {
  const lower = command.toLowerCase();

  if (lower.includes('rentown') || lower.includes('marż') || lower.includes('koszt') || lower.includes('finans')) {
    const agents: AgentId[] = ['CFO_AGENT', 'PRODUCT_AGENT', 'AUDITOR_AGENT'];
    const summary = 'Wyznaczono wstępną strukturę kosztów i marż dla MILVITA LIGHT 12H (wymaga uzupełnienia cen hurtowych).';
    return {
      id: 'scn-finance',
      command,
      taskType: 'FINANCIAL',
      intent: 'Analiza rentowności i kosztów jednostkowych SKU',
      agents,
      reportTitle: 'Analiza rentowności MILVITA LIGHT 12H',
      reportSummary: summary,
      findings: [
        {
          id: 'f-fin-1',
          title: 'Kompletność cen hurtowych',
          value: 'Częściowa',
          quality: 'INFERRED',
          source: 'BOM LIGHT 12H / Airtable',
          note: 'Część pozycji bazuje na cenach detalicznych — wymagane oferty B2B.',
        },
      ],
      conclusions: [
        'Docelowa marża wymaga potwierdzenia ofert hurtowych dla dań głównych oraz akcesoriów.',
      ],
      recommendations: [
        'Wysłać zapytania ofertowe (RFQ) do dostawców z listy MV-SUP.',
        'Zaktualizować koszty jednostkowe po otrzymaniu wiążących cenników.',
      ],
      dataSources: ['Airtable LIGHT 12H', 'ZAKUPIONE PRODUKTY'],
      verificationStatus: 'DRAFT_DEMO',
      steps: buildSteps(command, agents, summary),
    };
  }

  if (lower.includes('dostawc') || lower.includes('ofert') || lower.includes('zakup')) {
    const agents: AgentId[] = ['SUPPLIER_AGENT', 'CFO_AGENT', 'AUDITOR_AGENT'];
    const summary = 'Przegląd bazy dostawców i statusu ofert zakupowych zakończony.';
    return {
      id: 'scn-supplier',
      command,
      taskType: 'SUPPLIER',
      intent: 'Weryfikacja dostawców i porównanie ofert',
      agents,
      reportTitle: 'Przegląd dostawców i ofert zakupowych',
      reportSummary: summary,
      findings: [
        {
          id: 'f-sup-1',
          title: 'Status bazy dostawców',
          value: 'W weryfikacji (IN_REVIEW)',
          quality: 'INFERRED',
          source: 'PRODUCT INTELLIGENCE',
        },
      ],
      conclusions: ['Wymagane domknięcie wycen MOQ oraz czasów dostaw dla komponentów krytycznych.'],
      recommendations: ['Utrzymywać minimum 2 zweryfikowane źródła dla dań głównych i opakowań.'],
      dataSources: ['PRODUCT INTELLIGENCE', 'ZAKUPIONE PRODUKTY'],
      verificationStatus: 'DRAFT_DEMO',
      steps: buildSteps(command, agents, summary),
    };
  }

  if (lower.includes('mon') || lower.includes('zgodno') || lower.includes('przetarg') || lower.includes('swz')) {
    const agents: AgentId[] = ['COMPLIANCE_AGENT', 'PZP_MON_AGENT', 'AUDITOR_AGENT'];
    const summary = 'Sprawdzono braki dokumentacyjne oraz kryteria zgodności MON / PZP.';
    return {
      id: 'scn-compliance',
      command,
      taskType: 'COMPLIANCE_MON',
      intent: 'Audyt zgodności z wymaganiami MON i SWZ',
      agents,
      reportTitle: 'Analiza zgodności MON i gotowości przetargowej',
      reportSummary: summary,
      findings: [
        {
          id: 'f-comp-1',
          title: 'Deklaracje do kontaktu z żywnością',
          value: 'Do uzupełnienia',
          quality: 'MISSING',
          source: 'Centrum Wiedzy / Compliance',
        },
      ],
      conclusions: ['Przed złożeniem oferty wymagane jest potwierdzenie certyfikatów HACCP/ISO 22000 i trwałości ≥18 mies.'],
      recommendations: ['Zebrać karty specyfikacji i deklaracje zgodności od producentów.'],
      dataSources: ['COMPLIANCE_DOCS (DEMO)', 'Centrum Wiedzy'],
      verificationStatus: 'DRAFT_DEMO',
      steps: buildSteps(command, agents, summary),
    };
  }

  if (lower.includes('sprzeda') || lower.includes('shopify') || lower.includes('e-commerce')) {
    const agents: AgentId[] = ['SALES_AGENT', 'CFO_AGENT', 'AUDITOR_AGENT'];
    const summary = 'Zestawiono wynik sprzedaży kanału e-commerce i B2B.';
    return {
      id: 'scn-sales',
      command,
      taskType: 'SALES',
      intent: 'Analiza sprzedaży i konwersji',
      agents,
      reportTitle: 'Raport sprzedaży e-commerce / B2B',
      reportSummary: summary,
      findings: [
        {
          id: 'f-sales-1',
          title: 'Tryb danych',
          value: 'DEMO',
          quality: 'INFERRED',
          source: 'Shopify Adapter (DEMO)',
        },
      ],
      conclusions: ['Dane demonstracyjne — połącz docelowe API Shopify dla wyników produkcyjnych.'],
      recommendations: ['Skonfigurować integrację odczytu zamówień po uruchomieniu sprzedaży.'],
      dataSources: ['SALES (DEMO)'],
      verificationStatus: 'DRAFT_DEMO',
      steps: buildSteps(command, agents, summary),
    };
  }

  const agents: AgentId[] = ['MARKET_AGENT', 'PRODUCT_AGENT', 'AUDITOR_AGENT'];
  const summary = `Wykonano ogólną analizę polecenia: "${command}".`;
  return {
    id: 'scn-general',
    command,
    taskType: 'GENERAL',
    intent: 'Analiza wieloagentowa (tryb DEMO)',
    agents,
    reportTitle: `Raport operacyjny — ${command.slice(0, 48)}`,
    reportSummary: summary,
    findings: [
      {
        id: 'f-gen-1',
        title: 'Status uruchomienia',
        value: 'Zakończono (tryb DEMO)',
        quality: 'INFERRED',
        source: 'MILVITA Orchestrator',
      },
    ],
    conclusions: ['Raport wygenerowano w lokalnym trybie demonstracyjnym bez połączenia do zewnętrznych API.'],
    recommendations: ['Połącz Google Sheets w DATA CENTER i zaloguj się w Centrum Wiedzy, aby używać źródeł produkcyjnych.'],
    dataSources: ['Lokalna baza operacyjna MILVITA'],
    verificationStatus: 'DRAFT_DEMO',
    steps: buildSteps(command, agents, summary),
  };
}
