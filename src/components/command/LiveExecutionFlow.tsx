import React, { useMemo } from 'react';
import { ArrowDown, ArrowRight, CheckCircle2, Loader2, ShieldAlert } from 'lucide-react';
import { useCommander } from '../../context/CommanderContext';
import { AgentRuntimeStatus, PipelineStageId } from '../../types/milvita';
import { AnimatedNumber } from '../common/AnimatedNumber';
import { AgentStatusBadge, DataQualityBadge } from '../common/StatusBadges';
import { getAgentPixelIconName, Win95IconName, Win95PixelIcon } from '../common/Win95PixelIcon';
import { PL_EXECUTION_STATUS_LABELS, PL_ROLE_LABELS } from '../../utils/labelsPl';

interface VisualStage {
  id: string;
  label: string;
  iconName: Win95IconName;
  stages: PipelineStageId[];
}

const VISUAL_STAGES: VisualStage[] = [
  {
    id: 'USER',
    label: 'UŻYTKOWNIK',
    iconName: 'workstation',
    stages: ['USER_COMMAND'],
  },
  {
    id: 'ORCHESTRATOR',
    label: 'ORKIESTRATOR',
    iconName: 'network_pcs',
    stages: ['ORCHESTRATOR_RECEIVES', 'TASK_DECOMPOSITION'],
  },
  {
    id: 'AGENT_DISPATCH',
    label: 'PRZYDZIAŁ AGENTÓW',
    iconName: 'phone',
    stages: ['AGENT_DISPATCH'],
  },
  {
    id: 'AGENT_WORKING',
    label: 'PRACA AGENTÓW',
    iconName: 'gear_box',
    stages: ['AGENT_WORKING', 'DATA_COLLECTION', 'AGENT_ANALYSIS'],
  },
  {
    id: 'RESULT_RETURNED',
    label: 'ZWROT WYNIKÓW',
    iconName: 'chat_bubble',
    stages: ['AGENT_RESULT_RETURNED'],
  },
  {
    id: 'ORCHESTRATOR_VALIDATION',
    label: 'WALIDACJA ORKIESTRATORA',
    iconName: 'doc_search',
    stages: ['ORCHESTRATOR_VALIDATION'],
  },
  {
    id: 'FINAL_REPORT',
    label: 'RAPORT KOŃCOWY',
    iconName: 'doc_chart',
    stages: ['FINAL_REPORT', 'MISSION_COMPLETED'],
  },
];

function mapStageIndex(stage: PipelineStageId | null): number {
  if (!stage) return -1;
  return VISUAL_STAGES.findIndex((vs) => vs.stages.includes(stage));
}

function getBranchStyle(
  agentStatus: AgentRuntimeStatus,
  isMissionInProgress: boolean
): {
  stroke: string;
  dashClass: string;
  dashArray?: string;
  strokeWidth: number;
  markerSymbol: string;
  markerCls: string;
} {
  switch (agentStatus) {
    case 'DISPATCHED':
      return {
        stroke: '#3478B8',
        dashClass: 'animate-flow-dash',
        strokeWidth: 2.2,
        markerSymbol: '→',
        markerCls: 'bg-[#EBF3FA] text-[#235789] border-[#3478B8]',
      };
    case 'WORKING':
      return {
        stroke: '#16803C',
        dashClass: 'animate-flow-dash',
        strokeWidth: 2.4,
        markerSymbol: '→',
        markerCls: 'bg-[#E6F4EA] text-[#16803C] border-[#16803C]',
      };
    case 'WAITING_DATA':
      return {
        stroke: '#D99B20',
        dashClass: 'animate-flow-dash',
        strokeWidth: 2.2,
        markerSymbol: '→',
        markerCls: 'bg-[#FDF5E6] text-[#946300] border-[#D99B20]',
      };
    case 'COMPLETED':
      return isMissionInProgress
        ? {
            stroke: '#16803C',
            dashClass: 'animate-flow-dash-reverse',
            strokeWidth: 2.4,
            markerSymbol: '←',
            markerCls: 'bg-[#E6F4EA] text-[#16803C] border-[#16803C]',
          }
        : {
            stroke: '#16803C',
            dashClass: '',
            strokeWidth: 2.2,
            markerSymbol: '✓',
            markerCls: 'bg-[#E6F4EA] text-[#16803C] border-[#16803C]',
          };
    case 'ERROR':
      return {
        stroke: '#C83B35',
        dashClass: '',
        dashArray: '4 3',
        strokeWidth: 2.2,
        markerSymbol: '!',
        markerCls: 'bg-[#FBEAEA] text-[#C83B35] border-[#C83B35]',
      };
    case 'IDLE':
    default:
      return {
        stroke: '#A4ACB6',
        dashClass: '',
        strokeWidth: 1.7,
        markerSymbol: '·',
        markerCls: 'bg-[#F2F2F2] text-[#707070] border-[#B8B8B8]',
      };
  }
}

export const LiveExecutionFlow: React.FC = () => {
  const { activeExecution, agents, knowledgeUser, openAgentDetail } = useCommander();

  const currentStageIndex = useMemo(
    () => mapStageIndex(activeExecution.currentStage),
    [activeExecution.currentStage]
  );

  const dispatchedAgents = useMemo(
    () =>
      activeExecution.assignedAgents.length > 0
        ? agents.filter((a) => activeExecution.assignedAgents.includes(a.id))
        : agents.slice(0, 4),
    [activeExecution.assignedAgents, agents]
  );

  const isFlowActive =
    activeExecution.status === 'RUNNING' || activeExecution.status === 'VALIDATING';
  const isReturningStage =
    activeExecution.currentStage === 'AGENT_RESULT_RETURNED' ||
    activeExecution.currentStage === 'ORCHESTRATOR_VALIDATION' ||
    activeExecution.currentStage === 'FINAL_REPORT';

  const knowledgeStats = useMemo(() => {
    const events = activeExecution.timeline.filter((e) => e.type.startsWith('KNOWLEDGE_'));
    const citationsCount = events.reduce((acc, ev) => acc + (ev.citations?.length ?? 0), 0);
    const failedCount = events.filter((e) => e.type === 'KNOWLEDGE_VERIFICATION_FAILED').length;
    return {
      eventsCount: events.length,
      citationsCount,
      failedCount,
    };
  }, [activeExecution.timeline]);

  const activeDirectionLabel = !isFlowActive
    ? activeExecution.status === 'COMPLETED'
      ? 'RAPORT GOTOWY'
      : activeExecution.status === 'FAILED'
      ? 'PRZERWANO'
      : activeExecution.status === 'PAUSED'
      ? 'PAUZA'
      : 'OCZEKIWANIE'
    : isReturningStage
    ? '← WYNIKI I WALIDACJA'
    : 'WYSYŁKA I ANALIZA →';

  const currentStageNumber =
    activeExecution.status === 'COMPLETED'
      ? VISUAL_STAGES.length
      : currentStageIndex >= 0
      ? currentStageIndex + 1
      : 0;

  return (
    <div className="space-y-3">
      {/* 7-Stage Pipeline Bar */}
      <div className="win95-sunken p-2.5 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <span className="text-[11px] font-mono font-bold text-[#202020] flex items-center gap-1.5">
            <Win95PixelIcon name="cd_media" size={14} />
            <span>
              PRZEPŁYW KOMUNIKACJI NA ŻYWO ({PL_EXECUTION_STATUS_LABELS[activeExecution.status]})
            </span>
          </span>
          <span className="text-[11px] font-mono text-[#525252] tabular-nums">
            Etap: <AnimatedNumber value={currentStageNumber} />/{VISUAL_STAGES.length}
          </span>
        </div>

        <div className="flex items-center gap-1 overflow-x-auto snap-x pb-1">
          {VISUAL_STAGES.map((step, idx) => {
            const isCompleted =
              activeExecution.status === 'COMPLETED' ||
              (currentStageIndex > idx && activeExecution.status !== 'IDLE');
            const isCurrent =
              currentStageIndex === idx &&
              activeExecution.status !== 'IDLE' &&
              activeExecution.status !== 'COMPLETED';
            const isFailedHere =
              activeExecution.status === 'FAILED' && currentStageIndex === idx;

            return (
              <React.Fragment key={step.id}>
                <div
                  className={`px-2 py-1.5 rounded-[2px] border text-[10px] font-mono font-semibold whitespace-nowrap shrink-0 flex items-center gap-1.5 transition-colors ${
                    isFailedHere
                      ? 'bg-[#FBEAEA] border-[#C83B35] text-[#C83B35]'
                      : isCurrent
                      ? 'bg-[#1B365D] border-[#0C1B33] text-[#84CC16]'
                      : isCompleted
                      ? 'bg-[#E6F4EA] border-[#16803C] text-[#16803C]'
                      : 'bg-[#F2F2F2] border-[#C0C0C0] text-[#606060]'
                  }`}
                >
                  <Win95PixelIcon name={step.iconName} size={13} />
                  {isCurrent && <Loader2 className="w-3 h-3 animate-spin shrink-0" />}
                  {isCompleted && <CheckCircle2 className="w-3 h-3 shrink-0" />}
                  {isFailedHere && <ShieldAlert className="w-3 h-3 shrink-0" />}
                  <span>{step.label}</span>
                </div>
                {idx < VISUAL_STAGES.length - 1 && (
                  <ArrowRight
                    className={`w-3.5 h-3.5 shrink-0 ${
                      isCompleted || isCurrent ? 'text-[#16803C]' : 'text-[#A0A0A0]'
                    }`}
                  />
                )}
              </React.Fragment>
            );
          })}
        </div>
      </div>

      {/* Central Live Agent Topology */}
      <div className="win95-sunken p-3 bg-[#F4F6F8]">
        <div className="flex flex-col xl:flex-row items-stretch gap-2.5">
          {/* Left Column: USER -> ORCHESTRATOR */}
          <div className="xl:w-64 shrink-0 flex flex-col gap-2">
            {/* USER TERMINAL NODE */}
            <div
              className={`p-2.5 border rounded-[2px] ${
                currentStageIndex === 0 && isFlowActive
                  ? 'bg-[#FFFDF5] border-[#D99B20] ring-1 ring-[#D99B20]'
                  : 'bg-white border-[#B0B0B0]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <Win95PixelIcon name="workstation" size={16} />
                  <span className="text-[11px] font-bold text-[#202020]">TERMINAL UŻYTKOWNIKA</span>
                </div>
                <span className="text-[10px] font-mono text-[#525252]">OPERATOR</span>
              </div>
              <div className="mt-1.5 text-[11px] text-[#303030] line-clamp-2 font-medium">
                {activeExecution.command || 'Wprowadź polecenie w konsoli powyżej.'}
              </div>
            </div>

            {/* Connector USER -> ORCHESTRATOR */}
            <div className="flex items-center justify-center py-0.5">
              <svg viewBox="0 0 120 22" className="w-28 h-5" aria-hidden="true">
                <line
                  x1="60"
                  y1="0"
                  x2="60"
                  y2="18"
                  stroke={
                    activeExecution.status === 'FAILED'
                      ? '#C83B35'
                      : isFlowActive
                      ? '#16803C'
                      : '#9AA2AC'
                  }
                  strokeWidth="2"
                  className={isFlowActive ? 'animate-flow-dash' : ''}
                />
                <polygon
                  points="55,15 65,15 60,22"
                  fill={
                    activeExecution.status === 'FAILED'
                      ? '#C83B35'
                      : isFlowActive
                      ? '#16803C'
                      : '#9AA2AC'
                  }
                />
              </svg>
            </div>

            {/* AI ORCHESTRATOR HUB */}
            <div className="win95-raised p-3 bg-[#1B365D] text-white flex-1 flex flex-col justify-between gap-2.5">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 text-[10px] font-mono px-1.5 py-0.5 bg-[#84CC16] text-[#172604] font-bold rounded-[2px]">
                    <Win95PixelIcon name="network_pcs" size={12} />
                    <span>ORKIESTRATOR</span>
                  </span>
                  <span className="text-[10px] font-mono text-white/85">
                    {PL_EXECUTION_STATUS_LABELS[activeExecution.status]}
                  </span>
                </div>

                <div className="mt-2 text-xs font-bold tracking-wide text-white">
                  CENTRUM ORKIESTRATORA AI
                </div>
                <div className="mt-1 text-[11px] text-white/85 leading-snug">
                  {activeExecution.intent || 'Gotowy do analizy polecenia i przydziału agentów'}
                </div>
              </div>

              {/* Knowledge Center link status inside Orchestrator */}
              <div className="p-1.5 bg-[#122643] border border-[#2C5E8F] rounded-[2px] text-[10px] font-mono space-y-0.5">
                <div className="flex items-center justify-between text-[#84CC16]">
                  <span className="flex items-center gap-1">
                    <Win95PixelIcon name="notepad_blue" size={11} />
                    <span>CENTRUM WIEDZY</span>
                  </span>
                  <span>{knowledgeUser ? PL_ROLE_LABELS[knowledgeUser.role] : 'DEMO'}</span>
                </div>
                <div className="text-white/80 tabular-nums">
                  Zdarzenia: <AnimatedNumber value={knowledgeStats.eventsCount} /> · Cytowania:{' '}
                  <AnimatedNumber value={knowledgeStats.citationsCount} />
                  {knowledgeStats.failedCount > 0 ? (
                    <>
                      {' '}
                      · Braki: <AnimatedNumber value={knowledgeStats.failedCount} />
                    </>
                  ) : null}
                </div>
              </div>

              <div className="pt-1.5 border-t border-white/20 text-[10px] font-mono text-white/90 flex items-center justify-between gap-2">
                <span>{activeExecution.executionId || 'GOTOWY'}</span>
                <span className="text-[#84CC16]">
                  Agenci: <AnimatedNumber value={dispatchedAgents.length} />
                </span>
              </div>
            </div>
          </div>

          {/* Dynamic 1-to-1 Status-Reactive SVG Conduit (Desktop) */}
          <div className="hidden xl:flex flex-col items-center w-24 shrink-0">
            <div className="px-1.5 py-0.5 mb-1.5 bg-white border border-[#B8B8B8] rounded-[2px] text-[9px] font-mono font-bold text-[#1B365D] text-center whitespace-nowrap">
              {activeDirectionLabel}
            </div>
            <div className="relative w-24 flex-1 min-h-[220px]">
              <svg
                viewBox="0 0 96 240"
                preserveAspectRatio="none"
                className="w-full h-full block"
                aria-hidden="true"
              >
                {dispatchedAgents.map((agent, idx) => {
                  const total = Math.max(1, dispatchedAgents.length);
                  const y = ((idx + 0.5) / total) * 240;
                  const branch = getBranchStyle(agent.status, isFlowActive);
                  return (
                    <path
                      key={agent.id}
                      d={`M 6 120 C 42 120, 48 ${y}, 86 ${y}`}
                      fill="none"
                      stroke={branch.stroke}
                      strokeWidth={branch.strokeWidth}
                      strokeDasharray={branch.dashArray}
                      vectorEffect="non-scaling-stroke"
                      className={branch.dashClass}
                    />
                  );
                })}
              </svg>

              {/* Hub anchor node (left center) */}
              <span
                className={`absolute left-0 top-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full border border-[#1B365D] ${
                  isFlowActive ? 'bg-[#84CC16] win95-led-pulse' : 'bg-[#808080]'
                }`}
                aria-hidden="true"
              />

              {/* Per-agent directional end markers (crisp, unstretched) */}
              {dispatchedAgents.map((agent, idx) => {
                const total = Math.max(1, dispatchedAgents.length);
                const topPct = ((idx + 0.5) / total) * 100;
                const branch = getBranchStyle(agent.status, isFlowActive);
                return (
                  <span
                    key={agent.id}
                    style={{ top: `${topPct}%` }}
                    className={`absolute right-0 -translate-y-1/2 w-4 h-4 rounded-[2px] border text-[9px] font-mono font-bold flex items-center justify-center ${branch.markerCls}`}
                    aria-hidden="true"
                  >
                    {branch.markerSymbol}
                  </span>
                );
              })}
            </div>
          </div>

          {/* Mobile / Tablet Flow Banner */}
          <div className="flex xl:hidden items-center justify-center gap-2 py-1 px-2 bg-white border border-[#C0C0C0] rounded-[2px] text-[10px] font-mono font-bold text-[#1B365D]">
            <ArrowDown className={`w-3.5 h-3.5 ${isFlowActive ? 'text-[#16803C]' : 'text-[#808080]'}`} />
            <span>{activeDirectionLabel}</span>
          </div>

          {/* Right Area: Assigned Agent Units (1-to-1 stacked vertically on xl to align with conduit branches) */}
          <div className="flex-1 flex flex-col justify-between gap-2">
            {dispatchedAgents.map((agent) => {
              const isWorking =
                agent.status === 'WORKING' ||
                agent.status === 'DISPATCHED' ||
                agent.status === 'WAITING_DATA';
              const isDone = agent.status === 'COMPLETED';
              const isErr = agent.status === 'ERROR';
              const latestComm = agent.communications[0];
              const citationsCount = agent.knowledgeCitations?.length ?? 0;

              return (
                <button
                  key={agent.id}
                  type="button"
                  onClick={() => openAgentDetail(agent.id)}
                  className={`flex-1 text-left p-2.5 border rounded-[2px] flex flex-col justify-between gap-1.5 transition-colors cursor-pointer ${
                    isWorking
                      ? 'bg-[#FFFFFF] border-[#3478B8] ring-1 ring-[#3478B8]'
                      : isDone
                      ? 'bg-[#F5FBF6] border-[#16803C]/60 hover:bg-white'
                      : isErr
                      ? 'bg-[#FDF4F4] border-[#C83B35]/70 hover:bg-white'
                      : 'bg-[#FFFFFF] border-[#B8B8B8] hover:border-[#1B365D]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-6 h-6 win95-raised bg-[#F0F0F0] flex items-center justify-center shrink-0">
                        <Win95PixelIcon name={getAgentPixelIconName(agent.id)} size={16} />
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#202020] truncate">
                          {agent.name}
                        </div>
                        <div className="text-[10px] font-mono text-[#525252]">{agent.code}</div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className="hidden sm:flex items-center gap-1.5 w-24">
                        <div className="win95-progress-track flex-1 h-[11px]">
                          <div
                            className="win95-progress-fill"
                            style={{ width: `${agent.progress}%` }}
                          />
                        </div>
                        <span className="text-[10px] font-mono text-[#202020] w-8 text-right font-bold">
                          <AnimatedNumber value={agent.progress} suffix="%" />
                        </span>
                      </div>
                      <AgentStatusBadge status={agent.status} />
                    </div>
                  </div>

                  {/* Mobile Progress Bar */}
                  <div className="flex sm:hidden items-center gap-2">
                    <div className="win95-progress-track flex-1 h-[12px]">
                      <div
                        className="win95-progress-fill"
                        style={{ width: `${agent.progress}%` }}
                      />
                    </div>
                    <span className="text-[10px] font-mono text-[#202020] w-8 text-right font-bold">
                      <AnimatedNumber value={agent.progress} suffix="%" />
                    </span>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 text-[11px]">
                    <div
                      className="text-[#303030] truncate min-w-0"
                      title={
                        agent.activeOperations[0] ||
                        agent.currentTask ||
                        agent.receivedInstruction ||
                        agent.lastResult
                      }
                    >
                      {agent.activeOperations[0] ||
                        agent.currentTask ||
                        agent.receivedInstruction ||
                        agent.lastResult}
                    </div>

                    {agent.intermediateResults[0] ? (
                      <div className="flex items-center gap-1.5 text-[10px] shrink-0">
                        <span className="font-mono text-[#525252]">
                          {agent.intermediateResults[0].label}:{' '}
                          <strong className="text-[#202020]">
                            {agent.intermediateResults[0].value}
                          </strong>
                        </span>
                        <DataQualityBadge quality={agent.intermediateResults[0].quality} />
                      </div>
                    ) : (
                      <span className="font-mono text-[10px] text-[#707070] shrink-0">
                        Gotowość operacyjna
                      </span>
                    )}
                  </div>

                  {(latestComm || citationsCount > 0) && (
                    <div className="pt-1 border-t border-[#E6E6E6] flex flex-wrap items-center justify-between gap-2 text-[10px]">
                      {latestComm ? (
                        <div className="font-mono text-[#1B365D] break-words sm:truncate min-w-0">
                          {latestComm.direction === 'INBOUND' ? '←' : '→'} [{latestComm.timestamp}]{' '}
                          {latestComm.message}
                        </div>
                      ) : (
                        <span />
                      )}
                      {citationsCount > 0 && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-[#E6F4EA] border border-[#16803C]/50 rounded-[2px] font-mono text-[#16803C] font-semibold shrink-0">
                          <Win95PixelIcon name="notepad_blue" size={11} />
                          <span>
                            Centrum Wiedzy: <AnimatedNumber value={citationsCount} /> cytowań
                          </span>
                        </span>
                      )}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
