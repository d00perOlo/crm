import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Eraser, FileText, Pause, Play, ShieldCheck, Square } from 'lucide-react';
import { useCommander } from '../../context/CommanderContext';
import { SAMPLE_COMMANDS } from '../../data/scenarios';
import { AgentId } from '../../types/milvita';
import { useNewEntryHighlight } from '../../hooks/useNewEntryHighlight';
import { AnimatedNumber } from '../common/AnimatedNumber';
import { DataQualityBadge, DemoModeNotice, ExecutionStatusBadge } from '../common/StatusBadges';
import { Win95PixelIcon } from '../common/Win95PixelIcon';
import { Win95Window } from '../common/Win95Window';
import { LiveAgentOperationsPanel } from './LiveAgentOperationsPanel';
import { LiveExecutionFlow } from './LiveExecutionFlow';
import {
  PL_CITATION_STATUS_LABELS,
  PL_COMM_DIRECTION_LABELS,
  PL_EVENT_TYPE_LABELS,
  PL_ROLE_LABELS,
  translateSourceLabelPl,
} from '../../utils/labelsPl';

interface CommLogItem {
  id: string;
  timestamp: string;
  direction: 'INBOUND' | 'OUTBOUND' | 'KNOWLEDGE';
  sender: string;
  receiver: string;
  message: string;
  agentId?: AgentId;
}

export const CommandCenterView: React.FC = () => {
  const {
    activeExecution,
    executionSpeed,
    setExecutionSpeed,
    executeCommand,
    pauseExecution,
    resumeExecution,
    abortExecution,
    clearActiveExecution,
    recentCommands,
    reports,
    setSelectedReportId,
    setActiveModule,
    agents,
    openAgentDetail,
    knowledgeUser,
  } = useCommander();

  const [commandInput, setCommandInput] = useState('Przeanalizuj rentowność MILVITA LIGHT 12H.');
  const [activeBottomTab, setActiveBottomTab] = useState<
    'LIVE_OPS' | 'TIMELINE' | 'ORCH_LOG' | 'COMM' | 'REPORT'
  >('LIVE_OPS');
  const logContainerRef = useRef<HTMLDivElement | null>(null);
  const timelineContainerRef = useRef<HTMLDivElement | null>(null);
  const commContainerRef = useRef<HTMLDivElement | null>(null);

  const isRunning = activeExecution.status === 'RUNNING' || activeExecution.status === 'VALIDATING';
  const isPaused = activeExecution.status === 'PAUSED';

  const commLogItems = useMemo<CommLogItem[]>(() => {
    const relevantTypes = new Set([
      'AGENT_DISPATCHED',
      'AGENT_RESULT_RETURNED',
      'ORCHESTRATOR_VALIDATING',
      'KNOWLEDGE_CONTEXT_ATTACHED',
      'KNOWLEDGE_SOURCE_RETURNED',
      'KNOWLEDGE_VERIFICATION_FAILED',
    ]);

    return activeExecution.timeline
      .filter((ev) => relevantTypes.has(ev.type))
      .map((ev) => {
        const isKnowledge = ev.type.startsWith('KNOWLEDGE_');
        const direction: CommLogItem['direction'] = isKnowledge
          ? 'KNOWLEDGE'
          : ev.source === 'ORCHESTRATOR'
          ? 'OUTBOUND'
          : 'INBOUND';

        return {
          id: ev.id,
          timestamp: ev.timestamp,
          direction,
          sender: ev.source,
          receiver: ev.target || 'ORCHESTRATOR',
          message: ev.message,
          agentId: ev.agentId,
        };
      });
  }, [activeExecution.timeline]);

  const highlightedTimelineIds = useNewEntryHighlight(
    useMemo(() => activeExecution.timeline.map((ev) => ev.id), [activeExecution.timeline])
  );
  const highlightedLogIds = useNewEntryHighlight(
    useMemo(
      () =>
        activeExecution.orchestratorLogs.map(
          (_, idx) => `${activeExecution.executionId || 'idle'}-${idx}`
        ),
      [activeExecution.executionId, activeExecution.orchestratorLogs]
    )
  );
  const highlightedCommIds = useNewEntryHighlight(
    useMemo(() => commLogItems.map((item) => `comm-${item.id}`), [commLogItems])
  );

  useEffect(() => {
    if (logContainerRef.current) {
      logContainerRef.current.scrollTop = logContainerRef.current.scrollHeight;
    }
  }, [activeExecution.orchestratorLogs.length]);

  useEffect(() => {
    if (timelineContainerRef.current) {
      timelineContainerRef.current.scrollTop = timelineContainerRef.current.scrollHeight;
    }
  }, [activeExecution.timeline.length]);

  useEffect(() => {
    if (commContainerRef.current) {
      commContainerRef.current.scrollTop = commContainerRef.current.scrollHeight;
    }
  }, [commLogItems.length]);

  const activeReport = activeExecution.finalReportId
    ? reports.find((r) => r.id === activeExecution.finalReportId) ?? null
    : null;

  const latestArchiveReport = reports[0] ?? null;

  const handleExecute = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!commandInput.trim()) return;
    void executeCommand(commandInput);
  };

  const handleRunPreset = (cmd: string) => {
    setCommandInput(cmd);
    void executeCommand(cmd);
  };

  return (
    <div className="space-y-3">
      <DemoModeNotice contextLabel="CENTRUM DOWODZENIA — KONSOLA ORKIESTRACJI WIELOAGENTOWEJ" />

      {/* GÓRA: Kompaktowa konsola poleceń */}
      <Win95Window
        title="CENTRUM DOWODZENIA — KONSOLA POLECEŃ"
        subtitle={activeExecution.executionId ? activeExecution.executionId : 'Gotowy do wykonania'}
        icon={<Win95PixelIcon name="workstation" size={16} />}
        headerRight={
          <div className="flex items-center gap-1.5 flex-wrap">
            {knowledgeUser ? (
              <span className="text-[10px] font-mono bg-[#E6F4EA] text-[#16803C] border border-[#16803C] px-1.5 py-0.5 rounded-[2px] font-bold">
                CW: {knowledgeUser.username} ({PL_ROLE_LABELS[knowledgeUser.role]})
              </span>
            ) : (
              <button
                type="button"
                onClick={() => setActiveModule('KNOWLEDGE_CENTER')}
                className="text-[10px] font-mono bg-[#FDF5E6] text-[#9A6700] border border-[#D99B20] px-1.5 py-0.5 rounded-[2px] font-bold hover:bg-[#FCE8C3] cursor-pointer"
              >
                CW: LOGOWANIE
              </button>
            )}
            <span className="text-[10px] font-mono bg-[#172604] text-[#84CC16] px-1.5 py-0.5 rounded-[2px] font-bold">
              TRYB DEMO
            </span>
          </div>
        }
      >
        <form onSubmit={handleExecute} className="space-y-2.5">
          <div className="flex flex-col md:flex-row items-stretch md:items-center gap-2">
            <input
              id="milvita-command-input"
              type="text"
              value={commandInput}
              onChange={(e) => setCommandInput(e.target.value)}
              placeholder="Wpisz polecenie w języku naturalnym (np. Przeanalizuj rentowność MILVITA LIGHT 12H)..."
              aria-label="Polecenie do Orkiestratora"
              className="win95-sunken flex-1 min-w-0 w-full px-2.5 py-1.5 text-xs sm:text-sm text-[#202020] placeholder-[#707070] focus:outline-none"
            />

            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              <button
                type="submit"
                disabled={!commandInput.trim() || isRunning || isPaused}
                className="win95-btn-lime px-4 py-1.5 text-xs uppercase tracking-wide"
              >
                <Play className="w-3.5 h-3.5" />
                <span>WYKONAJ</span>
              </button>

              {(isRunning || isPaused) && (
                <>
                  {isPaused ? (
                    <button
                      type="button"
                      onClick={resumeExecution}
                      className="win95-btn-primary px-2.5 py-1.5 text-xs"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>Wznów</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={pauseExecution}
                      className="win95-btn px-2.5 py-1.5 text-xs"
                    >
                      <Pause className="w-3.5 h-3.5" />
                      <span>Pauza</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={abortExecution}
                    className="win95-btn px-2.5 py-1.5 text-xs text-[#C83B35]"
                  >
                    <Square className="w-3.5 h-3.5" />
                    <span>Przerwij</span>
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={() => {
                  setCommandInput('');
                  clearActiveExecution();
                }}
                className="win95-btn px-2.5 py-1.5 text-xs"
                title="Wyczyść polecenie i bieżący podgląd"
              >
                <Eraser className="w-3.5 h-3.5" />
                <span>WYCZYŚĆ</span>
              </button>

              <div className="flex items-center gap-1 pl-1 border-l border-[#B8B8B8]">
                <button
                  type="button"
                  onClick={() => setExecutionSpeed(1)}
                  className={`px-2 py-1 font-mono text-[10px] rounded-[2px] border cursor-pointer ${
                    executionSpeed === 1
                      ? 'bg-[#1B365D] text-white border-[#0C1B33]'
                      : 'bg-[#E4E4E4] text-[#202020] border-[#808080]'
                  }`}
                >
                  1x
                </button>
                <button
                  type="button"
                  onClick={() => setExecutionSpeed(2)}
                  className={`px-2 py-1 font-mono text-[10px] rounded-[2px] border cursor-pointer ${
                    executionSpeed === 2
                      ? 'bg-[#1B365D] text-white border-[#0C1B33]'
                      : 'bg-[#E4E4E4] text-[#202020] border-[#808080]'
                  }`}
                >
                  2x
                </button>
              </div>
            </div>
          </div>

          {/* Sample Shortcuts + Recent */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#D0D0D0]">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] font-mono font-bold text-[#525252]">SZABLONY:</span>
              {SAMPLE_COMMANDS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleRunPreset(item.command)}
                  title={item.tag}
                  className="win95-btn px-2 py-1 sm:py-0.5 text-[11px] text-[#1B365D] font-medium text-left max-w-full whitespace-normal sm:whitespace-nowrap"
                >
                  {item.command}
                </button>
              ))}
              <button
                type="button"
                onClick={() => handleRunPreset('Symuluj błąd połączenia Shopify')}
                className="win95-btn px-2 py-0.5 text-[11px] text-[#C83B35]"
              >
                Symulacja błędu
              </button>
            </div>

            {recentCommands.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono text-[#525252]">
                <span>Ostatnie:</span>
                {recentCommands.slice(0, 2).map((cmd, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setCommandInput(cmd)}
                    className="underline hover:text-[#1B365D] truncate max-w-[180px] cursor-pointer"
                  >
                    {cmd}
                  </button>
                ))}
              </div>
            )}
          </div>
        </form>
      </Win95Window>

      {/* Error Alert if Execution Failed */}
      {activeExecution.status === 'FAILED' && activeExecution.errorMessage && (
        <div className="win95-window border-[#C83B35] bg-[#FDF2F2] p-3 flex flex-col sm:flex-row items-start justify-between gap-2.5">
          <div className="flex items-start gap-2.5 min-w-0">
            <AlertTriangle className="w-5 h-5 text-[#C83B35] shrink-0 mt-0.5" />
            <div className="min-w-0">
              <div className="text-xs font-bold text-[#C83B35]">
                AWARIA WYKONANIA · {activeExecution.executionId || 'BRAK ID'}
              </div>
              <p className="text-xs text-[#202020] mt-0.5">{activeExecution.errorMessage}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => handleExecute()}
            className="win95-btn px-3 py-1.5 sm:py-1 text-xs shrink-0 self-start sm:self-center"
          >
            Ponów
          </button>
        </div>
      )}

      {/* ŚRODEK: Główna wizualizacja pracy zespołu agentów */}
      <Win95Window
        title="PRACA AGENTÓW NA ŻYWO — MONITORING ZESPOŁU"
        subtitle={
          activeExecution.executionId
            ? `${activeExecution.executionId} · Kliknij agenta, aby zbadać szczegóły`
            : 'Kliknij dowolnego agenta, aby otworzyć inspekcję'
        }
        icon={<Win95PixelIcon name="network_pcs" size={16} />}
        collapsible
        headerRight={<ExecutionStatusBadge status={activeExecution.status} />}
      >
        <LiveExecutionFlow />
      </Win95Window>

      {/* DÓŁ: Zakładki diagnostyczne i podgląd operacji live */}
      <div className="space-y-2">
        <div className="flex flex-wrap gap-0.5 border-b border-[#808080]">
          {[
            { id: 'LIVE_OPS', label: `Operacje live (${activeExecution.timeline.length})` },
            { id: 'TIMELINE', label: `Oś czasu (${activeExecution.timeline.length})` },
            { id: 'ORCH_LOG', label: `Dziennik Orkiestratora (${activeExecution.orchestratorLogs.length})` },
            { id: 'COMM', label: `Komunikacja (${commLogItems.length})` },
            { id: 'REPORT', label: activeReport ? `Raport końcowy (${activeReport.id})` : 'Raport końcowy' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveBottomTab(t.id as typeof activeBottomTab)}
              className={activeBottomTab === t.id ? 'win95-tab-active' : 'win95-tab'}
            >
              {t.label}
            </button>
          ))}
        </div>

        {activeBottomTab === 'LIVE_OPS' && (
          <Win95Window
            title="PODGLĄD LIVE OPERACJI AGENTÓW AI"
            subtitle="Filtrowanie po statusie i agencie · bieżące wykonanie oraz historia"
            icon={<Win95PixelIcon name="gear_box" size={15} />}
          >
            <LiveAgentOperationsPanel />
          </Win95Window>
        )}

        {/* 1. Oś czasu wykonania */}
        {activeBottomTab === 'TIMELINE' && (
        <Win95Window
          title="OŚ CZASU WYKONANIA"
          subtitle={`${activeExecution.timeline.length} zdarzeń`}
          icon={<Win95PixelIcon name="clock" size={15} />}
        >
          <div
            ref={timelineContainerRef}
            className="win95-sunken bg-white p-2 h-60 overflow-y-auto divide-y divide-[#EAEAEA]"
          >
            {activeExecution.timeline.length === 0 ? (
              <div className="p-4 text-xs text-[#525252] text-center">
                Brak aktywnego przebiegu. Uruchom polecenie lub szablon powyżej, aby śledzić oś czasu zdarzeń.
              </div>
            ) : (
              activeExecution.timeline.map((ev) => {
                const linkedAgent = ev.agentId
                  ? agents.find((a) => a.id === ev.agentId)
                  : undefined;
                const isKnowledgeEvent = ev.type.startsWith('KNOWLEDGE_');
                const badgeCls =
                  ev.type === 'KNOWLEDGE_VERIFICATION_FAILED' || ev.type === 'TASK_FAILED'
                    ? 'bg-[#FDF5E6] border-[#D99B20] text-[#7A5200]'
                    : isKnowledgeEvent
                    ? 'bg-[#E6F4EA] border-[#16803C] text-[#16803C]'
                    : 'bg-[#E8E8E8] border-[#B0B0B0] text-[#202020]';

                const isNew = highlightedTimelineIds.has(ev.id);

                return (
                  <div
                    key={ev.id}
                    className={`py-1.5 px-1 text-xs flex items-start justify-between gap-2 ${
                      isNew ? 'animate-entry-highlight' : ''
                    }`}
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
                        <span className="text-[#525252] tabular-nums">[{ev.timestamp}]</span>
                        <span className={`px-1 py-0.5 border font-bold ${badgeCls}`}>
                          {PL_EVENT_TYPE_LABELS[ev.type]}
                        </span>
                        <span className="text-[#1B365D] font-semibold">
                          {translateSourceLabelPl(ev.source)}
                          {ev.target ? ` → ${translateSourceLabelPl(ev.target)}` : ''}
                        </span>
                      </div>
                      <div className="text-xs text-[#202020]">{ev.message}</div>
                      {ev.citations && ev.citations.length > 0 && (
                        <div className="mt-1 flex flex-wrap gap-1">
                          {ev.citations.slice(0, 3).map((cit, cIdx) => (
                            <span
                              key={cIdx}
                              className="px-1.5 py-0.5 bg-[#F6F9FC] border border-[#3478B8] text-[10px] font-mono text-[#1B365D] rounded-[2px]"
                            >
                              {cit.originalFileName} · str. {cit.pageNumber} [{PL_CITATION_STATUS_LABELS[cit.citationStatus]}]
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                    {linkedAgent && (
                      <button
                        type="button"
                        onClick={() => openAgentDetail(linkedAgent.id)}
                        className="win95-btn px-1.5 py-0.5 text-[10px] shrink-0"
                      >
                        Inspekcja
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </Win95Window>
        )}

        {/* 2. Dziennik Orkiestratora */}
        {activeBottomTab === 'ORCH_LOG' && (
        <Win95Window
          title="DZIENNIK ORKIESTRATORA"
          subtitle="CENTRALNE STEROWANIE"
          icon={<Win95PixelIcon name="win95_window" size={15} />}
        >
          <div
            ref={logContainerRef}
            className="win95-sunken bg-[#141920] text-[#E6EDF3] p-2.5 h-60 overflow-y-auto font-mono text-[11px] space-y-1"
          >
            {activeExecution.orchestratorLogs.length === 0 ? (
              <div className="text-[#9AA5B1]">
                [SYSTEM] Orkiestrator AI gotowy. Wprowadź polecenie i kliknij WYKONAJ.
              </div>
            ) : (
              activeExecution.orchestratorLogs.map((entry, idx) => {
                const logKey = `${activeExecution.executionId || 'idle'}-${idx}`;
                const isNewLog = highlightedLogIds.has(logKey);

                return (
                  <div
                    key={logKey}
                    className={`flex items-start gap-2 leading-relaxed px-1 rounded-[2px] ${
                      isNewLog ? 'animate-entry-highlight-dark' : ''
                    }`}
                  >
                    <span className="text-[#8B949E] shrink-0 tabular-nums">[{entry.timestamp}]</span>
                    <span
                      className={
                        entry.level === 'SUCCESS'
                          ? 'text-[#84CC16] font-semibold'
                          : entry.level === 'DISPATCH'
                          ? 'text-[#79C0FF]'
                          : entry.level === 'WARN'
                          ? 'text-[#F2CC60]'
                          : entry.level === 'ERROR'
                          ? 'text-[#FF7B72] font-semibold'
                          : 'text-[#E6EDF3]'
                      }
                    >
                      {entry.message}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </Win95Window>
        )}

        {/* 3. Dziennik komunikacji agentów */}
        {activeBottomTab === 'COMM' && (
        <Win95Window
          title="DZIENNIK KOMUNIKACJI AGENTÓW"
          subtitle={`${commLogItems.length} komunikatów`}
          icon={<Win95PixelIcon name="chat_bubble" size={15} />}
        >
          <div
            ref={commContainerRef}
            className="win95-sunken bg-white p-2 h-60 overflow-y-auto divide-y divide-[#EAEAEA]"
          >
            {commLogItems.length === 0 ? (
              <div className="p-4 text-xs text-[#525252] text-center">
                Komunikaty między Orkiestratorem, agentami AI i Centrum Wiedzy pojawią się tutaj po uruchomieniu zadania.
              </div>
            ) : (
              commLogItems.map((item) => {
                const dirBadge =
                  item.direction === 'KNOWLEDGE'
                    ? 'bg-[#E6F4EA] text-[#16803C] border-[#16803C]'
                    : item.direction === 'OUTBOUND'
                    ? 'bg-[#EBF3FA] text-[#235789] border-[#3478B8]'
                    : 'bg-[#FFFDF5] text-[#946300] border-[#D99B20]';

                const isNewComm = highlightedCommIds.has(`comm-${item.id}`);

                return (
                  <div
                    key={item.id}
                    className={`py-1.5 px-1 flex items-start justify-between gap-2 text-xs ${
                      isNewComm ? 'animate-entry-highlight' : ''
                    }`}
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
                        <span className="text-[#525252] tabular-nums">[{item.timestamp}]</span>
                        <span className={`px-1 py-0.5 border font-bold rounded-[2px] ${dirBadge}`}>
                          {PL_COMM_DIRECTION_LABELS[item.direction]}
                        </span>
                        <span className="font-bold text-[#1B365D]">
                          {translateSourceLabelPl(item.sender)} → {translateSourceLabelPl(item.receiver)}
                        </span>
                      </div>
                      <div className="text-xs text-[#202020]">{item.message}</div>
                    </div>
                    {item.agentId && (
                      <button
                        type="button"
                        onClick={() => openAgentDetail(item.agentId!)}
                        className="win95-btn px-1.5 py-0.5 text-[10px] shrink-0"
                      >
                        Agent
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </Win95Window>
        )}

        {/* 4. Raport końcowy */}
        {activeBottomTab === 'REPORT' && (
        <Win95Window
          title="RAPORT KOŃCOWY"
          subtitle={activeReport ? activeReport.id : 'Wynik końcowy zadania'}
          icon={<Win95PixelIcon name="doc_chart" size={15} />}
          headerRight={
            activeReport ? (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedReportId(activeReport.id);
                    setActiveModule('REPORTS');
                  }}
                  className="win95-btn-lime px-2 py-0.5 text-[10px]"
                >
                  <FileText className="w-3 h-3" />
                  <span>Pełny raport</span>
                </button>
                {activeExecution.generatedApprovalId && (
                  <button
                    type="button"
                    onClick={() => setActiveModule('APPROVAL_CENTER')}
                    className="win95-btn px-2 py-0.5 text-[10px]"
                  >
                    <ShieldCheck className="w-3 h-3 text-[#D99B20]" />
                    <span>Akceptacje</span>
                  </button>
                )}
              </div>
            ) : undefined
          }
        >
          <div className="win95-sunken bg-white p-2.5 h-60 overflow-y-auto space-y-2.5">
            {activeExecution.status === 'COMPLETED' && activeReport ? (
              <>
                <div className="p-2 bg-[#F3FAF4] border border-[#16803C] rounded-[2px] flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-bold text-[#16803C]">
                    ZADANIE ZAKOŃCZONE · RAPORT GOTOWY
                  </span>
                  <span className="text-[10px] font-mono text-[#404040]">
                    {activeReport.id} · {activeExecution.executionId}
                  </span>
                </div>

                <div>
                  <div className="text-xs font-bold text-[#202020]">{activeReport.title}</div>
                  <p className="text-[11px] text-[#303030] mt-1 leading-relaxed">
                    {activeReport.summary}
                  </p>
                </div>

                <div className="pt-2 border-t border-[#DCDCDC]">
                  <div className="text-[10px] font-mono font-bold text-[#404040] mb-1">
                    ZWERYFIKOWANE USTALENIA (<AnimatedNumber value={activeReport.findings.length} />):
                  </div>
                  <div className="divide-y divide-[#EAEAEA]">
                    {activeReport.findings.map((f) => (
                      <div
                        key={f.id}
                        className="py-1 flex flex-wrap items-center justify-between gap-2 text-[11px]"
                      >
                        <div className="min-w-0">
                          <span className="font-semibold text-[#202020]">{f.title}: </span>
                          <span className="font-mono tabular-nums text-[#1B365D]">{f.value}</span>
                        </div>
                        <DataQualityBadge quality={f.quality} />
                      </div>
                    ))}
                  </div>
                </div>

                {activeReport.knowledgeVerificationSummary && (
                  <div className="pt-2 border-t border-[#DCDCDC] text-[10px] font-mono text-[#1B365D]">
                    {activeReport.knowledgeVerificationSummary}
                  </div>
                )}

                {activeReport.knowledgeCitations && activeReport.knowledgeCitations.length > 0 && (
                  <div className="pt-2 border-t border-[#DCDCDC] space-y-1">
                    <div className="text-[10px] font-mono font-bold text-[#1B365D]">
                      CYTOWANIA Z CENTRUM WIEDZY ({activeReport.knowledgeCitations.length}):
                    </div>
                    <div className="space-y-1">
                      {activeReport.knowledgeCitations.map((cit, idx) => (
                        <div
                          key={idx}
                          className="p-1.5 bg-[#F6F9FC] border border-[#C8D7E6] rounded-[2px] text-[10px]"
                        >
                          <div className="font-mono font-bold text-[#1B365D]">
                            {cit.documentTitle} · str. {cit.pageNumber} · {PL_CITATION_STATUS_LABELS[cit.citationStatus]}
                          </div>
                          <div className="text-[#303030] mt-0.5 line-clamp-2">{cit.excerpt}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            ) : (
              <div className="h-full flex flex-col justify-between gap-3">
                <div className="p-3 bg-[#F8F9FA] border border-[#D0D0D0] rounded-[2px] text-xs text-[#404040]">
                  {isRunning || isPaused
                    ? 'Trwa wykonywanie zadania i weryfikacja wyników przez AGENTA AUDYTORA. Raport końcowy pojawi się automatycznie po zakończeniu.'
                    : 'Brak aktywnego raportu z bieżącej sesji. Uruchom polecenie powyżej, aby wygenerować nowy raport zweryfikowany przez Orkiestratora.'}
                </div>

                {latestArchiveReport && (
                  <div className="p-2.5 border border-[#C8C8C8] bg-[#FCFCFC] rounded-[2px] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <div className="text-[10px] font-mono text-[#525252]">
                        OSTATNI RAPORT W ARCHIWUM · {latestArchiveReport.id}
                      </div>
                      <div className="font-semibold text-[#202020] truncate">
                        {latestArchiveReport.title}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedReportId(latestArchiveReport.id);
                        setActiveModule('REPORTS');
                      }}
                      className="win95-btn px-2.5 py-1 text-[10px] shrink-0 self-start sm:self-center"
                    >
                      Otwórz
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </Win95Window>
        )}
      </div>
    </div>
  );
};
