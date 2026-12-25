import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  INITIAL_AGENTS,
  INITIAL_COMPLIANCE_DOCS,
  INITIAL_CONNECTIONS,
  INITIAL_MARKET_INSIGHTS,
  INITIAL_NOTIFICATIONS,
  INITIAL_PRODUCTS,
  INITIAL_SALES,
  INITIAL_SUPPLIER_OFFERS,
  INITIAL_TENDERS,
} from '../data/mockData';
import { AIRTABLE_SUPPLIERS } from '../data/airtableMilvitaData';
import { isValidModuleId } from '../config/moduleRegistry';
import { WorkflowScenario, type ScenarioStepTemplate } from '../data/scenarios';
import { apiGateway } from '../services/apiGateway';
import {
  getKnowledgeAuthToken,
  getKnowledgeCurrentUser,
  queryKnowledgeForOrchestrator,
  subscribeKnowledgeSession,
} from '../services/knowledgeApi';
import { storageService } from '../services/storageService';
import {
  AgentId,
  AIAgent,
  AppNotification,
  ApprovalRequest,
  ComplianceDocument,
  ConnectionState,
  ExecutionEvent,
  ExecutionEventType,
  ExecutionRecord,
  ExecutionStatus,
  KnowledgeCitation,
  KnowledgeUserPublic,
  MarketInsight,
  MilvitaProduct,
  ModuleId,
  OperationalTask,
  OrchestratorKnowledgeQueryResult,
  OrchestratorLogEntry,
  PipelineStageId,
  ProcurementTender,
  ReportDocument,
  ShopifySalesRecord,
  SupplierOffer,
  SupplierRecord,
  SystemConnections,
} from '../types/milvita';
import {
  PL_AGENT_NAMES,
  PL_CITATION_STATUS_LABELS,
  PL_CONNECTION_LABELS,
} from '../utils/labelsPl';

interface RuntimeScenarioStep extends Omit<ScenarioStepTemplate, 'type'> {
  type: ExecutionEventType;
  citations?: KnowledgeCitation[];
}

interface RuntimeWorkflowScenario extends Omit<WorkflowScenario, 'steps'> {
  steps: RuntimeScenarioStep[];
}

interface ActiveExecutionState {
  executionId: string | null;
  command: string;
  intent: string;
  status: ExecutionStatus;
  currentStage: PipelineStageId | null;
  assignedAgents: AgentId[];
  orchestratorLogs: OrchestratorLogEntry[];
  timeline: ExecutionEvent[];
  finalReportId: string | null;
  generatedApprovalId: string | null;
  errorMessage: string | null;
  startedAtMs: number | null;
}

interface CommanderContextValue {
  activeModule: ModuleId;
  setActiveModule: (mod: ModuleId) => void;
  globalSearch: string;
  setGlobalSearch: (q: string) => void;
  connections: SystemConnections;
  setConnectionState: (key: keyof Omit<SystemConnections, 'lastSync'>, state: ConnectionState) => void;
  syncNow: () => void;
  agents: AIAgent[];
  selectedAgentId: AgentId | null;
  openAgentDetail: (id: AgentId) => void;
  closeAgentDetail: () => void;
  activeExecution: ActiveExecutionState;
  executionSpeed: 1 | 2;
  setExecutionSpeed: (speed: 1 | 2) => void;
  executeCommand: (command: string) => Promise<void>;
  pauseExecution: () => void;
  resumeExecution: () => void;
  abortExecution: () => void;
  clearActiveExecution: () => void;
  recentCommands: string[];
  executionHistory: ExecutionRecord[];
  selectedExecutionId: string | null;
  setSelectedExecutionId: (id: string | null) => void;
  reports: ReportDocument[];
  selectedReportId: string | null;
  setSelectedReportId: (id: string | null) => void;
  approvals: ApprovalRequest[];
  decideApproval: (id: string, decision: 'APPROVED' | 'REJECTED', note?: string) => void;
  proposeApproval: (req: Omit<ApprovalRequest, 'id' | 'createdAt' | 'status' | 'isDemo'>) => void;
  products: MilvitaProduct[];
  suppliers: SupplierRecord[];
  supplierOffers: SupplierOffer[];
  complianceDocs: ComplianceDocument[];
  marketInsights: MarketInsight[];
  salesRecords: ShopifySalesRecord[];
  tenders: ProcurementTender[];
  tasks: OperationalTask[];
  toggleTaskStatus: (id: string) => void;
  addTask: (title: string, module: ModuleId, agent: AgentId, priority: OperationalTask['priority']) => void;
  applyGoogleSheetsSuppliers: (rows: SupplierRecord[]) => void;
  applyGoogleSheetsTasks: (rows: OperationalTask[]) => void;
  notifications: AppNotification[];
  markAllNotificationsRead: () => void;
  resetDemoWorkspace: () => void;
  knowledgeUser: KnowledgeUserPublic | null;
}

const EMPTY_ACTIVE_EXECUTION: ActiveExecutionState = {
  executionId: null,
  command: '',
  intent: '',
  status: 'IDLE',
  currentStage: null,
  assignedAgents: [],
  orchestratorLogs: [],
  timeline: [],
  finalReportId: null,
  generatedApprovalId: null,
  errorMessage: null,
  startedAtMs: null,
};

const CommanderContext = createContext<CommanderContextValue | null>(null);

function formatClockTime(d = new Date()): string {
  return d.toTimeString().slice(0, 8);
}

function formatDateTime(d = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

let uniqueSeq = 100;
function nextUniqueCode(prefix: string): string {
  uniqueSeq += 1;
  const suffix = String((Date.now() % 900) + uniqueSeq).slice(-3);
  return `${prefix}-${new Date().getFullYear()}-${suffix}`;
}

const LAST_MODULE_STORAGE_KEY = 'milvita_last_module_v2';

function loadLastActiveModule(): ModuleId {
  try {
    const saved = localStorage.getItem(LAST_MODULE_STORAGE_KEY);
    if (saved && isValidModuleId(saved)) {
      return saved;
    }
  } catch {
    // Ignore storage errors
  }
  return 'OVERVIEW';
}

export const CommanderProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [activeModule, setActiveModuleState] = useState<ModuleId>(loadLastActiveModule);
  const setActiveModule = useCallback((mod: ModuleId) => {
    setActiveModuleState(mod);
    try {
      localStorage.setItem(LAST_MODULE_STORAGE_KEY, mod);
    } catch {
      // Ignore storage errors
    }
  }, []);
  const [globalSearch, setGlobalSearch] = useState('');
  const [connections, setConnections] = useState<SystemConnections>(() =>
    storageService.loadConnections(INITIAL_CONNECTIONS)
  );
  const [agents, setAgents] = useState<AIAgent[]>(INITIAL_AGENTS);
  const [selectedAgentId, setSelectedAgentId] = useState<AgentId | null>(null);
  const [activeExecution, setActiveExecution] = useState<ActiveExecutionState>(EMPTY_ACTIVE_EXECUTION);
  const [executionSpeed, setExecutionSpeed] = useState<1 | 2>(1);

  const [recentCommands, setRecentCommands] = useState<string[]>(() =>
    storageService.loadRecentCommands()
  );
  const [executionHistory, setExecutionHistory] = useState<ExecutionRecord[]>(() =>
    storageService.loadExecutions()
  );
  const [selectedExecutionId, setSelectedExecutionId] = useState<string | null>(null);
  const [reports, setReports] = useState<ReportDocument[]>(() => storageService.loadReports());
  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);
  const [approvals, setApprovals] = useState<ApprovalRequest[]>(() =>
    storageService.loadApprovals()
  );
  const [tasks, setTasks] = useState<OperationalTask[]>(() => storageService.loadTasks());
  const [notifications, setNotifications] = useState<AppNotification[]>(INITIAL_NOTIFICATIONS);

  const [products] = useState<MilvitaProduct[]>(INITIAL_PRODUCTS);
  const [suppliers, setSuppliers] = useState<SupplierRecord[]>(AIRTABLE_SUPPLIERS);
  const [supplierOffers] = useState<SupplierOffer[]>(INITIAL_SUPPLIER_OFFERS);
  const [complianceDocs] = useState<ComplianceDocument[]>(INITIAL_COMPLIANCE_DOCS);
  const [marketInsights] = useState<MarketInsight[]>(INITIAL_MARKET_INSIGHTS);
  const [salesRecords] = useState<ShopifySalesRecord[]>(INITIAL_SALES);
  const [tenders] = useState<ProcurementTender[]>(INITIAL_TENDERS);
  const [knowledgeUser, setKnowledgeUser] = useState<KnowledgeUserPublic | null>(() =>
    getKnowledgeCurrentUser()
  );

  useEffect(() => {
    return subscribeKnowledgeSession((user) => setKnowledgeUser(user));
  }, []);

  // Refs for step runner control (pause / abort / speed)
  const runnerRef = useRef<{
    timer: number | null;
    aborted: boolean;
    paused: boolean;
    prePauseStatus: 'RUNNING' | 'VALIDATING';
    scenario: RuntimeWorkflowScenario | null;
    stepIndex: number;
    executionId: string | null;
    startedAtIso: string;
    startedAtMs: number;
    logs: OrchestratorLogEntry[];
    timeline: ExecutionEvent[];
    completedAgents: Set<AgentId>;
    knowledgeResult: OrchestratorKnowledgeQueryResult | null;
    knowledgeAuthSkipped: boolean;
  }>({
    timer: null,
    aborted: false,
    paused: false,
    prePauseStatus: 'RUNNING',
    scenario: null,
    stepIndex: 0,
    executionId: null,
    startedAtIso: '',
    startedAtMs: 0,
    logs: [],
    timeline: [],
    completedAgents: new Set<AgentId>(),
    knowledgeResult: null,
    knowledgeAuthSkipped: false,
  });

  const speedRef = useRef<1 | 2>(executionSpeed);
  useEffect(() => {
    speedRef.current = executionSpeed;
  }, [executionSpeed]);

  useEffect(() => {
    storageService.saveExecutions(executionHistory);
  }, [executionHistory]);

  useEffect(() => {
    storageService.saveReports(reports);
  }, [reports]);

  useEffect(() => {
    storageService.saveApprovals(approvals);
  }, [approvals]);

  useEffect(() => {
    storageService.saveTasks(tasks);
  }, [tasks]);

  useEffect(() => {
    storageService.saveRecentCommands(recentCommands);
  }, [recentCommands]);

  useEffect(() => {
    storageService.saveConnections(connections);
  }, [connections]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (runnerRef.current.timer) {
        window.clearTimeout(runnerRef.current.timer);
      }
    };
  }, []);

  const pushNotification = useCallback(
    (notif: Omit<AppNotification, 'id' | 'timestamp' | 'read'>) => {
      setNotifications((prev) => [
        {
          ...notif,
          id: `not-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          timestamp: formatClockTime().slice(0, 5),
          read: false,
        },
        ...prev.slice(0, 14),
      ]);
    },
    []
  );

  const finalizeScenario = useCallback(
    (
      scenario: RuntimeWorkflowScenario,
      executionId: string,
      startedAtIso: string,
      startedAtMs: number,
      logs: OrchestratorLogEntry[],
      timeline: ExecutionEvent[],
      failed: boolean,
      knowledgeResult: OrchestratorKnowledgeQueryResult | null,
      knowledgeAuthSkipped: boolean
    ) => {
      const completedAt = formatDateTime();
      const durationSec = Math.max(1, Math.round((Date.now() - startedAtMs) / 1000));

      let newReportId: string | undefined;
      let newApprovalId: string | undefined;

      if (!failed) {
        newReportId = nextUniqueCode('REP');

        const allCitations: KnowledgeCitation[] = [];
        const kcDataSources: string[] = [];
        const extraFindings = [...scenario.findings];
        const extraConclusions = [...scenario.conclusions];
        let effectiveVerification = scenario.verificationStatus;
        let knowledgeVerificationSummary = '';

        if (knowledgeAuthSkipped) {
          knowledgeVerificationSummary =
            'Pominięto zapytanie do Centrum Wiedzy — brak aktywnej sesji RBAC (raport bazuje na scenariuszu DEMO).';
        } else if (knowledgeResult) {
          for (const bundle of knowledgeResult.bundles) {
            for (const cit of bundle.citations) {
              if (
                !allCitations.some(
                  (c) =>
                    c.documentId === cit.documentId &&
                    c.pageNumber === cit.pageNumber &&
                    c.excerpt === cit.excerpt
                )
              ) {
                allCitations.push(cit);
              }
            }
            for (const docTitle of bundle.searchedDocuments) {
              const label = `Centrum Wiedzy: ${docTitle}`;
              if (!kcDataSources.includes(label)) {
                kcDataSources.push(label);
              }
            }
          }

          if (knowledgeResult.contradictionsDetected.length > 0) {
            effectiveVerification = 'CONFLICT_DETECTED';
            extraFindings.push({
              id: `kc-conflict-${Date.now()}`,
              title: 'AUDYTOR: Sprzeczność między dokumentami w Centrum Wiedzy',
              value: knowledgeResult.contradictionsDetected[0],
              quality: 'CONFLICT',
              source: 'Centrum Wiedzy / AGENT AUDYTOR',
            });
            extraConclusions.push(
              `AGENT AUDYTOR wykrył sprzeczność w dokumentacji Centrum Wiedzy: ${knowledgeResult.contradictionsDetected[0]}`
            );
          }

          if (knowledgeResult.outdatedWarnings.length > 0) {
            if (effectiveVerification === 'VERIFIED') {
              effectiveVerification = 'PARTIAL_VERIFIED';
            }
            extraFindings.push({
              id: `kc-outdated-${Date.now()}`,
              title: 'AUDYTOR: Przeterminowany dokument w bazie wiedzy',
              value: knowledgeResult.outdatedWarnings[0],
              quality: 'INFERRED',
              source: 'Centrum Wiedzy / AGENT AUDYTOR',
              note: 'Wymagana aktualizacja dokumentu przed ostatecznym zatwierdzeniem.',
            });
          }

          if (knowledgeResult.ocrBlockedDocuments.length > 0) {
            extraConclusions.push(
              `Dokumenty wymagające OCR zostały pominięte w analizie: ${knowledgeResult.ocrBlockedDocuments.join(', ')}.`
            );
          }

          knowledgeVerificationSummary =
            `Centrum Wiedzy: ${allCitations.length} cytowań ` +
            `(potwierdzone: ${knowledgeResult.totalVerifiedCitations}, ` +
            `niepotwierdzone: ${knowledgeResult.totalUnverifiedCitations}, ` +
            `agenci bez źródła: ${knowledgeResult.totalNoSourceAgents}).`;
        }

        const newReport: ReportDocument = {
          id: newReportId,
          title: scenario.reportTitle,
          sourceCommand: scenario.command,
          createdAt: completedAt,
          executionId,
          agents: scenario.agents,
          summary: scenario.reportSummary,
          findings: extraFindings,
          conclusions: extraConclusions,
          recommendations: scenario.recommendations,
          dataSources: [...kcDataSources, ...scenario.dataSources],
          verificationStatus: effectiveVerification,
          knowledgeCitations: allCitations,
          knowledgeVerificationSummary,
          isDemo: true,
        };
        setReports((prev) => [newReport, ...prev]);

        if (scenario.generatedApproval) {
          newApprovalId = nextUniqueCode('APR');
          const newApproval: ApprovalRequest = {
            ...scenario.generatedApproval,
            id: newApprovalId,
            executionId,
            createdAt: completedAt,
          };
          setApprovals((prev) => [newApproval, ...prev]);
        }

        pushNotification({
          level: 'SUCCESS',
          title: `Raport ${newReportId} gotowy`,
          message: `Zakończono polecenie: "${scenario.command}"`,
          targetModule: 'REPORTS',
        });
      } else {
        pushNotification({
          level: 'ERROR',
          title: `Błąd wykonania ${executionId}`,
          message: 'Symulowany błąd połączenia z adapterem. Sprawdź logi Orchestratora.',
          targetModule: 'COMMAND_CENTER',
        });
      }

      // Append run record to each participating agent's taskHistory and update lastDurationSec
      const outcome: 'SUCCESS' | 'WARNING' | 'FAILED' = failed
        ? 'FAILED'
        : scenario.verificationStatus === 'VERIFIED'
        ? 'SUCCESS'
        : 'WARNING';

      setAgents((prev) =>
        prev.map((ag) => {
          if (!scenario.agents.includes(ag.id)) return ag;
          return {
            ...ag,
            lastDurationSec: durationSec,
            taskHistory: [
              {
                executionId,
                command: scenario.command,
                timestamp: completedAt,
                durationSec,
                outcome,
                summary: failed
                  ? 'Przerwano z powodu błędu adaptera (DEMO).'
                  : ag.lastResult,
              },
              ...ag.taskHistory.slice(0, 9),
            ],
          };
        })
      );

      const record: ExecutionRecord = {
        id: executionId,
        command: scenario.command,
        taskType: scenario.taskType,
        intent: scenario.intent,
        assignedAgents: scenario.agents,
        startedAt: startedAtIso,
        completedAt,
        durationSec,
        status: failed ? 'FAILED' : newApprovalId ? 'AWAITING_APPROVAL' : 'COMPLETED',
        summaryResult: failed ? 'Przerwano z powodu błędu adaptera (DEMO).' : scenario.reportSummary,
        orchestratorLogs: logs,
        timeline,
        reportId: newReportId,
        approvalIds: newApprovalId ? [newApprovalId] : undefined,
        isDemo: true,
      };

      setExecutionHistory((prev) => [record, ...prev]);
      setActiveExecution((prev) => ({
        ...prev,
        status: failed ? 'FAILED' : 'COMPLETED',
        finalReportId: newReportId ?? null,
        generatedApprovalId: newApprovalId ?? null,
        errorMessage: failed
          ? 'Błąd komunikacji z adapterem Make / Shopify (DEMO_ERR_504). Operacja przerwana bezpiecznie.'
          : null,
      }));
    },
    [pushNotification]
  );

  const runNextStep = useCallback(() => {
    const state = runnerRef.current;
    if (state.aborted || state.paused || !state.scenario || !state.executionId) {
      return;
    }

    if (state.stepIndex >= state.scenario.steps.length) {
      return;
    }

    const step = state.scenario.steps[state.stepIndex];
    const delay = Math.max(120, Math.round(step.delayMs / speedRef.current));

    state.timer = window.setTimeout(() => {
      if (state.aborted || state.paused || !state.scenario || !state.executionId) return;

      const clock = formatClockTime();
      const event: ExecutionEvent = {
        id: `ev-${Date.now()}-${state.stepIndex}`,
        executionId: state.executionId,
        timestamp: clock,
        type: step.type,
        stage: step.stage,
        source: step.source,
        target: step.target,
        agentId: step.agentId,
        message: step.message,
        detail: step.detail,
        progress: step.progress,
        partialResult: step.partialResult,
        citations: step.citations,
      };

      state.timeline = [...state.timeline, event];
      if (step.orchestratorLog) {
        state.logs = [
          ...state.logs,
          { timestamp: clock, level: step.orchestratorLog.level, message: step.orchestratorLog.message },
        ];
      }

      // Update agent runtime state
      if (step.agentId) {
        const agentIdForStep = step.agentId;
        const alreadyCounted = state.completedAgents.has(agentIdForStep);
        setAgents((prev) =>
          prev.map((ag) => {
            if (ag.id !== agentIdForStep) return ag;
            let nextStatus = ag.status;
            if (step.type === 'AGENT_DISPATCHED') nextStatus = 'DISPATCHED';
            else if (
              step.type === 'AGENT_STARTED' ||
              step.type === 'AGENT_LOG' ||
              step.type === 'AGENT_PROGRESS' ||
              step.type === 'KNOWLEDGE_CONTEXT_ATTACHED'
            ) {
              nextStatus = 'WORKING';
            } else if (
              step.type === 'AGENT_RESULT_RETURNED' ||
              step.type === 'ORCHESTRATOR_VALIDATING' ||
              step.type === 'KNOWLEDGE_SOURCE_RETURNED'
            ) {
              nextStatus = 'COMPLETED';
            } else if (step.type === 'TASK_FAILED') {
              nextStatus = 'ERROR';
            }

            const nextProgress =
              step.progress !== undefined
                ? step.progress
                : nextStatus === 'COMPLETED'
                ? 100
                : nextStatus === 'DISPATCHED'
                ? 15
                : ag.progress;

            const isCompleted = nextStatus === 'COMPLETED';
            const shouldIncrement = isCompleted && !alreadyCounted;
            const mergedCitations =
              step.citations && step.citations.length > 0
                ? step.citations
                : ag.knowledgeCitations;

            return {
              ...ag,
              status: nextStatus,
              progress: nextProgress,
              currentTask: isCompleted ? null : state.scenario?.command ?? ag.currentTask,
              receivedInstruction:
                step.type === 'AGENT_DISPATCHED'
                  ? step.message
                  : ag.receivedInstruction,
              activeOperations: step.agentOperation
                ? [step.agentOperation, ...ag.activeOperations.slice(0, 4)]
                : ag.activeOperations,
              liveLogs: step.agentLog
                ? [...ag.liveLogs.slice(-18), `[${clock}] ${step.agentLog}`]
                : ag.liveLogs,
              intermediateResults: step.partialResult
                ? [step.partialResult, ...ag.intermediateResults.slice(0, 5)]
                : ag.intermediateResults,
              communications: step.agentComm
                ? [
                    {
                      timestamp: clock,
                      direction: step.agentComm.direction,
                      peer: step.agentComm.peer,
                      message: step.agentComm.message,
                    },
                    ...ag.communications.slice(0, 9),
                  ]
                : ag.communications,
              knowledgeCitations: mergedCitations,
              completedTasksCount: shouldIncrement
                ? ag.completedTasksCount + 1
                : ag.completedTasksCount,
              lastResult:
                step.type === 'AGENT_RESULT_RETURNED'
                  ? step.message
                  : ag.lastResult,
            };
          })
        );
        if (
          step.type === 'AGENT_RESULT_RETURNED' ||
          step.type === 'ORCHESTRATOR_VALIDATING'
        ) {
          state.completedAgents.add(agentIdForStep);
        }
      }

      const nextExecStatus: ExecutionStatus =
        step.type === 'ORCHESTRATOR_VALIDATING'
          ? 'VALIDATING'
          : step.type === 'TASK_COMPLETED'
          ? 'COMPLETED'
          : step.type === 'TASK_FAILED'
          ? 'FAILED'
          : 'RUNNING';

      if (nextExecStatus === 'RUNNING' || nextExecStatus === 'VALIDATING') {
        state.prePauseStatus = nextExecStatus;
      }

      setActiveExecution((prev) => ({
        ...prev,
        currentStage: step.stage,
        status: nextExecStatus,
        orchestratorLogs: state.logs,
        timeline: state.timeline,
      }));

      state.stepIndex += 1;

      if (step.type === 'TASK_COMPLETED') {
        finalizeScenario(
          state.scenario,
          state.executionId,
          state.startedAtIso,
          state.startedAtMs,
          state.logs,
          state.timeline,
          false,
          state.knowledgeResult,
          state.knowledgeAuthSkipped
        );
      } else if (step.type === 'TASK_FAILED') {
        finalizeScenario(
          state.scenario,
          state.executionId,
          state.startedAtIso,
          state.startedAtMs,
          state.logs,
          state.timeline,
          true,
          state.knowledgeResult,
          state.knowledgeAuthSkipped
        );
      } else {
        runNextStep();
      }
    }, delay);
  }, [finalizeScenario]);

  const executeCommand = useCallback(
    async (rawCommand: string) => {
      const trimmed = rawCommand.trim();
      if (!trimmed) return;

      if (
        connections.system === 'OFFLINE' ||
        connections.system === 'ERROR' ||
        connections.apiGateway === 'OFFLINE' ||
        connections.apiGateway === 'ERROR'
      ) {
        const failedAdapter =
          connections.system === 'OFFLINE' || connections.system === 'ERROR'
            ? `System (${PL_CONNECTION_LABELS[connections.system]})`
            : `Brama API (${PL_CONNECTION_LABELS[connections.apiGateway]})`;
        setActiveModule('COMMAND_CENTER');
        setActiveExecution({
          ...EMPTY_ACTIVE_EXECUTION,
          command: trimmed,
          status: 'FAILED',
          errorMessage: `Brak gotowości adaptera ${failedAdapter}. Przełącz status na DEMO lub AKTYWNE w module USTAWIENIA.`,
        });
        return;
      }

      if (runnerRef.current.timer) {
        window.clearTimeout(runnerRef.current.timer);
      }

      const dispatch = await apiGateway.dispatchCommand(trimmed);
      const startedAtIso = formatDateTime();
      const startedAtMs = Date.now();
      const clock = formatClockTime();

      // Etap 5: Query Knowledge Center for Orchestrator & Agents if user has active RBAC session
      let knowledgeResult: OrchestratorKnowledgeQueryResult | null = null;
      let knowledgeAuthSkipped = false;
      let knowledgeFetchError: string | null = null;

      if (getKnowledgeAuthToken()) {
        try {
          knowledgeResult = await queryKnowledgeForOrchestrator({
            command: trimmed,
            agentIds: dispatch.scenario.agents,
          });
        } catch (err) {
          knowledgeFetchError =
            err instanceof Error ? err.message : 'Błąd zapytania do Centrum Wiedzy.';
        }
      } else {
        knowledgeAuthSkipped = true;
      }

      // Build runtime step sequence interleaving KNOWLEDGE_* events cleanly into the scenario
      const bundleByAgent = new Map(
        (knowledgeResult?.bundles || []).map((b) => [b.agentId, b])
      );
      const enrichedSteps: RuntimeScenarioStep[] = [];

      for (const baseStep of dispatch.scenario.steps) {
        enrichedSteps.push({ ...baseStep });

        if (baseStep.type === 'TASK_DECOMPOSED') {
          const agentNamesPl = dispatch.scenario.agents
            .map((id) => PL_AGENT_NAMES[id] ?? id)
            .join(', ');
          enrichedSteps.push({
            delayMs: 260,
            type: 'KNOWLEDGE_SEARCH_STARTED',
            stage: 'TASK_DECOMPOSITION',
            source: 'ORCHESTRATOR',
            target: 'KNOWLEDGE_CENTER',
            message: `ORKIESTRATOR wyszukuje dokumenty źródłowe w Centrum Wiedzy dla ${dispatch.scenario.agents.length} agentów...`,
            orchestratorLog: {
              level: 'INFO',
              message: `Rozpoczęto wyszukiwanie w Centrum Wiedzy dla agentów: ${agentNamesPl}.`,
            },
          });

          if (knowledgeAuthSkipped) {
            enrichedSteps.push({
              delayMs: 240,
              type: 'KNOWLEDGE_VERIFICATION_FAILED',
              stage: 'DATA_COLLECTION',
              source: 'KNOWLEDGE_CENTER',
              target: 'ORCHESTRATOR',
              message:
                'Brak aktywnej sesji RBAC w Centrum Wiedzy — kontynuacja na danych operacyjnych DEMO (zaloguj się w Centrum Wiedzy, aby dołączyć źródła).',
              orchestratorLog: {
                level: 'WARN',
                message: 'Pominięto Centrum Wiedzy: użytkownik niezalogowany.',
              },
            });
          } else if (knowledgeFetchError) {
            enrichedSteps.push({
              delayMs: 240,
              type: 'KNOWLEDGE_VERIFICATION_FAILED',
              stage: 'DATA_COLLECTION',
              source: 'KNOWLEDGE_CENTER',
              target: 'ORCHESTRATOR',
              message: `Błąd pobierania wiedzy z Centrum Wiedzy: ${knowledgeFetchError}`,
              orchestratorLog: {
                level: 'WARN',
                message: `Błąd Centrum Wiedzy: ${knowledgeFetchError}`,
              },
            });
          } else if (knowledgeResult) {
            if (knowledgeResult.totalHits > 0) {
              enrichedSteps.push({
                delayMs: 260,
                type: 'KNOWLEDGE_RESULTS_FOUND',
                stage: 'DATA_COLLECTION',
                source: 'KNOWLEDGE_CENTER',
                target: 'ORCHESTRATOR',
                message: `Znaleziono ${knowledgeResult.totalHits} dopasowań w Centrum Wiedzy (potwierdzone cyt.: ${knowledgeResult.totalVerifiedCitations}, niepotwierdzone: ${knowledgeResult.totalUnverifiedCitations}).`,
                orchestratorLog: {
                  level: 'INFO',
                  message: `Znaleziono źródła wiedzy: ${knowledgeResult.totalHits} dopasowań w dokumentach przypisanych agentów.`,
                },
              });
            } else {
              enrichedSteps.push({
                delayMs: 240,
                type: 'KNOWLEDGE_VERIFICATION_FAILED',
                stage: 'DATA_COLLECTION',
                source: 'KNOWLEDGE_CENTER',
                target: 'ORCHESTRATOR',
                message:
                  'BRAK ŹRÓDŁA w Centrum Wiedzy dla tego polecenia — agenci pracują na danych operacyjnych DEMO.',
                orchestratorLog: {
                  level: 'WARN',
                  message: 'Centrum Wiedzy zwróciło status: BRAK ŹRÓDŁA.',
                },
              });
            }
          }
        }

        if (baseStep.type === 'AGENT_DISPATCHED' && baseStep.agentId) {
          const bundle = bundleByAgent.get(baseStep.agentId);
          if (bundle && bundle.citations.length > 0) {
            const firstCit = bundle.citations[0];
            const agentLabel = PL_AGENT_NAMES[baseStep.agentId] ?? bundle.agentName;
            const statusLabel =
              PL_CITATION_STATUS_LABELS[bundle.verificationStatus] ?? bundle.verificationStatus;
            const firstCitStatusLabel =
              PL_CITATION_STATUS_LABELS[firstCit.citationStatus] ?? firstCit.citationStatus;
            enrichedSteps.push({
              delayMs: 220,
              type: 'KNOWLEDGE_CONTEXT_ATTACHED',
              stage: baseStep.stage,
              source: 'KNOWLEDGE_CENTER',
              target: baseStep.agentId,
              agentId: baseStep.agentId,
              citations: bundle.citations,
              message: `Przekazano ${bundle.citations.length} źródeł do ${agentLabel}: "${firstCit.documentTitle}" (str. ${firstCit.pageNumber}) [${statusLabel}].`,
              orchestratorLog: {
                level: 'DISPATCH',
                message: `Dołączono kontekst wiedzy do ${agentLabel}: ${bundle.citations.length} źródeł.`,
              },
              agentOperation: `Analiza źródła: ${firstCit.documentTitle} (str. ${firstCit.pageNumber})`,
              agentLog: `Dołączono ${bundle.citations.length} cytowań z Centrum Wiedzy (${statusLabel}).`,
              agentComm: {
                direction: 'INBOUND',
                peer: 'KNOWLEDGE_CENTER',
                message: `Załączono źródło "${firstCit.documentTitle}" str. ${firstCit.pageNumber} (${firstCitStatusLabel}).`,
              },
            });
          }
        }

        if (baseStep.type === 'AGENT_RESULT_RETURNED' && baseStep.agentId) {
          const bundle = bundleByAgent.get(baseStep.agentId);
          if (bundle && bundle.citations.length > 0) {
            const agentLabel = PL_AGENT_NAMES[baseStep.agentId] ?? bundle.agentName;
            enrichedSteps.push({
              delayMs: 220,
              type: 'KNOWLEDGE_SOURCE_RETURNED',
              stage: baseStep.stage,
              source: baseStep.agentId,
              target: 'ORCHESTRATOR',
              agentId: baseStep.agentId,
              citations: bundle.citations,
              message: `${agentLabel} zwrócił ${bundle.citations.length} cytowań źródłowych (${bundle.citations
                .map((c) => `${c.originalFileName} str. ${c.pageNumber}`)
                .join(', ')}).`,
              orchestratorLog: {
                level: 'INFO',
                message: `${agentLabel} zwrócił ${bundle.citations.length} cytowań źródłowych.`,
              },
              agentLog: `Zwrócono ${bundle.citations.length} cytowań do Orkiestratora.`,
            });
          }
        }

        if (baseStep.type === 'ORCHESTRATOR_VALIDATING' && knowledgeResult) {
          const hasAuditIssues =
            knowledgeResult.contradictionsDetected.length > 0 ||
            knowledgeResult.outdatedWarnings.length > 0 ||
            knowledgeResult.ocrBlockedDocuments.length > 0;
          if (hasAuditIssues) {
            const issueSummary = [
              ...knowledgeResult.contradictionsDetected,
              ...knowledgeResult.outdatedWarnings,
              ...(knowledgeResult.ocrBlockedDocuments.length > 0
                ? [`Pominięto skany wymagające OCR: ${knowledgeResult.ocrBlockedDocuments.join(', ')}`]
                : []),
            ].join(' | ');

            enrichedSteps.push({
              delayMs: 260,
              type: 'KNOWLEDGE_VERIFICATION_FAILED',
              stage: 'ORCHESTRATOR_VALIDATION',
              source: 'AUDITOR_AGENT',
              target: 'ORCHESTRATOR',
              agentId: 'AUDITOR_AGENT',
              message: `AGENT AUDYTOR zgłosił ostrzeżenia weryfikacji wiedzy: ${issueSummary}`,
              orchestratorLog: {
                level: 'WARN',
                message: `KONTROLA WIEDZY AUDYTORA: ${issueSummary}`,
              },
              partialResult: {
                label: 'Audyt Centrum Wiedzy',
                value: 'WYKRYTO OSTRZEŻENIA',
                quality: 'CONFLICT',
              },
            });
          }
        }
      }

      const runtimeScenario: RuntimeWorkflowScenario = {
        ...dispatch.scenario,
        steps: enrichedSteps,
      };

      setRecentCommands((prev) => [trimmed, ...prev.filter((c) => c !== trimmed)].slice(0, 8));

      setAgents((prev) =>
        prev.map((ag) => {
          const isAssigned = runtimeScenario.agents.includes(ag.id);
          return {
            ...ag,
            status: 'IDLE',
            progress: 0,
            currentTask: isAssigned ? trimmed : null,
            receivedInstruction: isAssigned ? null : ag.receivedInstruction,
            activeOperations: [],
            intermediateResults: isAssigned ? [] : ag.intermediateResults,
            knowledgeCitations: isAssigned ? [] : ag.knowledgeCitations,
            liveLogs: isAssigned
              ? [...ag.liveLogs.slice(-14), `[${clock}] --- START ${dispatch.executionId} ---`]
              : ag.liveLogs,
          };
        })
      );

      runnerRef.current = {
        timer: null,
        aborted: false,
        paused: false,
        prePauseStatus: 'RUNNING',
        scenario: runtimeScenario,
        stepIndex: 0,
        executionId: dispatch.executionId,
        startedAtIso,
        startedAtMs,
        logs: [],
        timeline: [],
        completedAgents: new Set<AgentId>(),
        knowledgeResult,
        knowledgeAuthSkipped,
      };

      setActiveExecution({
        executionId: dispatch.executionId,
        command: trimmed,
        intent: runtimeScenario.intent,
        status: 'RUNNING',
        currentStage: 'USER_COMMAND',
        assignedAgents: runtimeScenario.agents,
        orchestratorLogs: [],
        timeline: [],
        finalReportId: null,
        generatedApprovalId: null,
        errorMessage: null,
        startedAtMs,
      });

      setActiveModule('COMMAND_CENTER');
      runNextStep();
    },
    [connections.apiGateway, connections.system, runNextStep]
  );

  const pauseExecution = useCallback(() => {
    if (runnerRef.current.timer) {
      window.clearTimeout(runnerRef.current.timer);
      runnerRef.current.timer = null;
    }
    runnerRef.current.paused = true;
    setActiveExecution((prev) => {
      if (prev.status === 'RUNNING' || prev.status === 'VALIDATING') {
        runnerRef.current.prePauseStatus = prev.status;
        return { ...prev, status: 'PAUSED' };
      }
      return prev;
    });
  }, []);

  const resumeExecution = useCallback(() => {
    if (!runnerRef.current.paused) return;
    runnerRef.current.paused = false;
    const restored = runnerRef.current.prePauseStatus;
    setActiveExecution((prev) => (prev.status === 'PAUSED' ? { ...prev, status: restored } : prev));
    runNextStep();
  }, [runNextStep]);

  const abortExecution = useCallback(() => {
    if (runnerRef.current.timer) {
      window.clearTimeout(runnerRef.current.timer);
      runnerRef.current.timer = null;
    }
    runnerRef.current.aborted = true;
    runnerRef.current.paused = false;
    const clock = formatClockTime();
    const state = runnerRef.current;

    const abortedLogs: OrchestratorLogEntry[] = [
      ...state.logs,
      { timestamp: clock, level: 'ERROR', message: 'Wykonanie przerwane przez operatora.' },
    ];

    if (state.executionId && state.scenario) {
      const completedAt = formatDateTime();
      const durationSec = Math.max(1, Math.round((Date.now() - state.startedAtMs) / 1000));
      const abortedRecord: ExecutionRecord = {
        id: state.executionId,
        command: state.scenario.command,
        taskType: state.scenario.taskType,
        intent: state.scenario.intent,
        assignedAgents: state.scenario.agents,
        startedAt: state.startedAtIso,
        completedAt,
        durationSec,
        status: 'FAILED',
        summaryResult: 'Wykonanie przerwane ręcznie przez operatora.',
        orchestratorLogs: abortedLogs,
        timeline: state.timeline,
        isDemo: true,
      };
      setExecutionHistory((prev) => [abortedRecord, ...prev]);
    }

    setAgents((prev) => prev.map((a) => ({ ...a, status: 'IDLE', progress: 0, currentTask: null })));
    setActiveExecution((prev) => ({
      ...prev,
      status: 'FAILED',
      errorMessage: 'Wykonanie przerwane ręcznie przez operatora.',
      orchestratorLogs: abortedLogs,
    }));
  }, []);

  const clearActiveExecution = useCallback(() => {
    if (runnerRef.current.timer) {
      window.clearTimeout(runnerRef.current.timer);
      runnerRef.current.timer = null;
    }
    runnerRef.current.aborted = true;
    runnerRef.current.paused = false;
    setAgents((prev) => prev.map((a) => ({ ...a, status: 'IDLE', progress: 0, currentTask: null })));
    setActiveExecution(EMPTY_ACTIVE_EXECUTION);
  }, []);

  const decideApproval = useCallback(
    (id: string, decision: 'APPROVED' | 'REJECTED', note?: string) => {
      setApprovals((prev) =>
        prev.map((item) =>
          item.id === id
            ? {
                ...item,
                status: decision,
                decidedAt: formatDateTime(),
                decidedBy: 'Operator MILVITA (DEMO)',
                decisionNote: note || (decision === 'APPROVED' ? 'Zatwierdzone ręcznie' : 'Odrzucone przez operatora'),
              }
            : item
        )
      );
      pushNotification({
        level: decision === 'APPROVED' ? 'SUCCESS' : 'WARN',
        title: `${id}: ${decision === 'APPROVED' ? 'ZATWIERDZONO' : 'ODRZUCONO'}`,
        message: 'Decyzja zapisana w rejestrze Centrum Akceptacji (DEMO).',
        targetModule: 'APPROVAL_CENTER',
      });
    },
    [pushNotification]
  );

  const proposeApproval = useCallback(
    (req: Omit<ApprovalRequest, 'id' | 'createdAt' | 'status' | 'isDemo'>) => {
      const id = nextUniqueCode('APR');
      setApprovals((prev) => [
        {
          ...req,
          id,
          createdAt: formatDateTime(),
          status: 'PENDING',
          isDemo: true,
        },
        ...prev,
      ]);
      pushNotification({
        level: 'WARN',
        title: `Nowa prośba o akceptację ${id}`,
        message: req.title,
        targetModule: 'APPROVAL_CENTER',
      });
    },
    [pushNotification]
  );

  const setConnectionState = useCallback(
    (key: keyof Omit<SystemConnections, 'lastSync'>, state: ConnectionState) => {
      setConnections((prev) => ({
        ...prev,
        [key]: state,
        lastSync: formatDateTime(),
      }));
    },
    []
  );

  const syncNow = useCallback(() => {
    setConnections((prev) => ({ ...prev, lastSync: formatDateTime() }));
    pushNotification({
      level: 'INFO',
      title: 'Synchronizacja DEMO zakończona',
      message: 'Odświeżono migawkę danych Airtable i Shopify (DEMO).',
    });
  }, [pushNotification]);

  const toggleTaskStatus = useCallback((id: string) => {
    setTasks((prev) =>
      prev.map((t) => {
        if (t.id !== id) return t;
        const nextStatus: OperationalTask['status'] =
          t.status === 'DONE' ? 'OPEN' : t.status === 'OPEN' ? 'IN_PROGRESS' : 'DONE';
        return { ...t, status: nextStatus };
      })
    );
  }, []);

  const addTask = useCallback(
    (title: string, module: ModuleId, agent: AgentId, priority: OperationalTask['priority']) => {
      uniqueSeq += 1;
      const newTask: OperationalTask = {
        id: `TSK-${900 + uniqueSeq}`,
        title,
        module,
        priority,
        dueDate: '2026-12-15',
        status: 'OPEN',
        assignedAgent: agent,
        isDemo: true,
      };
      setTasks((prev) => [newTask, ...prev]);
    },
    []
  );

  const applyGoogleSheetsSuppliers = useCallback((rows: SupplierRecord[]) => {
    if (rows.length === 0) return;
    setSuppliers((prev) => {
      const byKey = new Map<string, SupplierRecord>();
      for (const s of prev) {
        const key = (s.supplierCode || s.id || s.name).toLowerCase();
        byKey.set(key, s);
      }
      for (const incoming of rows) {
        const key = (incoming.supplierCode || incoming.id || incoming.name).toLowerCase();
        byKey.set(key, incoming);
      }
      return Array.from(byKey.values());
    });
  }, []);

  const applyGoogleSheetsTasks = useCallback((rows: OperationalTask[]) => {
    if (rows.length === 0) return;
    setTasks((prev) => {
      const byId = new Map<string, OperationalTask>();
      for (const t of prev) {
        byId.set(t.id.toLowerCase(), t);
      }
      for (const incoming of rows) {
        byId.set(incoming.id.toLowerCase(), incoming);
      }
      return Array.from(byId.values());
    });
  }, []);

  const markAllNotificationsRead = useCallback(() => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  }, []);

  const resetDemoWorkspace = useCallback(() => {
    if (runnerRef.current.timer) {
      window.clearTimeout(runnerRef.current.timer);
      runnerRef.current.timer = null;
    }
    runnerRef.current.aborted = true;
    runnerRef.current.paused = false;
    storageService.resetAllDemoData();
    setExecutionHistory(storageService.loadExecutions());
    setReports(storageService.loadReports());
    setApprovals(storageService.loadApprovals());
    setTasks(storageService.loadTasks());
    setRecentCommands(storageService.loadRecentCommands());
    setConnections(INITIAL_CONNECTIONS);
    setAgents(INITIAL_AGENTS);
    setActiveExecution(EMPTY_ACTIVE_EXECUTION);
    setSelectedAgentId(null);
    setSelectedExecutionId(null);
    setSelectedReportId(null);
    pushNotification({
      level: 'INFO',
      title: 'Przywrócono dane DEMO',
      message: 'Pamięć lokalna została zresetowana do stanu początkowego.',
    });
  }, [pushNotification]);

  return (
    <CommanderContext.Provider
      value={{
        activeModule,
        setActiveModule,
        globalSearch,
        setGlobalSearch,
        connections,
        setConnectionState,
        syncNow,
        agents,
        selectedAgentId,
        openAgentDetail: (id) => setSelectedAgentId(id),
        closeAgentDetail: () => setSelectedAgentId(null),
        activeExecution,
        executionSpeed,
        setExecutionSpeed,
        executeCommand,
        pauseExecution,
        resumeExecution,
        abortExecution,
        clearActiveExecution,
        recentCommands,
        executionHistory,
        selectedExecutionId,
        setSelectedExecutionId,
        reports,
        selectedReportId,
        setSelectedReportId,
        approvals,
        decideApproval,
        proposeApproval,
        products,
        suppliers,
        supplierOffers,
        complianceDocs,
        marketInsights,
        salesRecords,
        tenders,
        tasks,
        toggleTaskStatus,
        addTask,
        applyGoogleSheetsSuppliers,
        applyGoogleSheetsTasks,
        notifications,
        markAllNotificationsRead,
        resetDemoWorkspace,
        knowledgeUser,
      }}
    >
      {children}
    </CommanderContext.Provider>
  );
};

export function useCommander(): CommanderContextValue {
  const ctx = useContext(CommanderContext);
  if (!ctx) throw new Error('useCommander must be used within CommanderProvider');
  return ctx;
}
