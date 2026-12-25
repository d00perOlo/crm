import React, { useMemo, useState } from 'react';
import { Filter, X } from 'lucide-react';
import { useCommander } from '../../context/CommanderContext';
import type {
  AgentId,
  AgentRuntimeStatus,
  ExecutionEvent,
  ExecutionEventType,
} from '../../types/milvita';
import {
  PL_AGENT_NAMES,
  PL_AGENT_STATUS_LABELS,
  PL_EVENT_TYPE_LABELS,
  translateSourceLabelPl,
} from '../../utils/labelsPl';
import { AgentStatusBadge } from '../common/StatusBadges';

interface OperationRow {
  id: string;
  executionId: string;
  timestamp: string;
  agentId: AgentId | null;
  agentLabel: string;
  status: AgentRuntimeStatus;
  eventType: ExecutionEventType;
  progress: number | null;
  message: string;
  isLive: boolean;
}

const ALL_STATUSES: AgentRuntimeStatus[] = [
  'WORKING',
  'DISPATCHED',
  'WAITING_DATA',
  'COMPLETED',
  'ERROR',
  'IDLE',
];

function deriveStatusFromEvent(type: ExecutionEventType): AgentRuntimeStatus {
  switch (type) {
    case 'AGENT_DISPATCHED':
      return 'DISPATCHED';
    case 'AGENT_STARTED':
    case 'AGENT_PROGRESS':
    case 'AGENT_LOG':
    case 'AGENT_RESULT_READY':
    case 'TASK_DECOMPOSED':
    case 'COMMAND_RECEIVED':
    case 'ORCHESTRATOR_VALIDATING':
      return 'WORKING';
    case 'KNOWLEDGE_SEARCH_STARTED':
    case 'APPROVAL_REQUIRED':
      return 'WAITING_DATA';
    case 'AGENT_RESULT_RETURNED':
    case 'TASK_COMPLETED':
    case 'KNOWLEDGE_RESULTS_FOUND':
    case 'KNOWLEDGE_CONTEXT_ATTACHED':
    case 'KNOWLEDGE_SOURCE_RETURNED':
      return 'COMPLETED';
    case 'TASK_FAILED':
    case 'KNOWLEDGE_VERIFICATION_FAILED':
      return 'ERROR';
    default:
      return 'IDLE';
  }
}

function eventToRow(ev: ExecutionEvent, isLive: boolean): OperationRow {
  const agentLabel = ev.agentId
    ? PL_AGENT_NAMES[ev.agentId]
    : translateSourceLabelPl(ev.source);
  return {
    id: `${isLive ? 'live' : 'hist'}-${ev.executionId}-${ev.id}`,
    executionId: ev.executionId,
    timestamp: ev.timestamp,
    agentId: ev.agentId ?? null,
    agentLabel,
    status: deriveStatusFromEvent(ev.type),
    eventType: ev.type,
    progress: typeof ev.progress === 'number' ? ev.progress : null,
    message: ev.message,
    isLive,
  };
}

export const LiveAgentOperationsPanel: React.FC = () => {
  const { agents, activeExecution, executionHistory, openAgentDetail } = useCommander();

  const [viewMode, setViewMode] = useState<'OPERATIONS' | 'AGENTS'>('OPERATIONS');
  const [statusFilter, setStatusFilter] = useState<'ALL' | AgentRuntimeStatus>('ALL');
  const [agentFilter, setAgentFilter] = useState<'ALL' | AgentId>('ALL');
  const [includeHistory, setIncludeHistory] = useState(false);
  const [newestFirst, setNewestFirst] = useState(true);

  const rawOperationRows = useMemo<OperationRow[]>(() => {
    const liveRows = activeExecution.timeline.map((ev) => eventToRow(ev, true));
    if (!includeHistory) {
      return newestFirst ? [...liveRows].reverse() : liveRows;
    }
    const histRows: OperationRow[] = [];
    for (const exec of executionHistory.slice(0, 6)) {
      if (exec.id === activeExecution.executionId) continue;
      for (const ev of exec.timeline) {
        histRows.push(eventToRow(ev, false));
      }
    }
    const combined = [...liveRows, ...histRows];
    return newestFirst ? [...combined].reverse() : combined;
  }, [activeExecution.timeline, activeExecution.executionId, executionHistory, includeHistory, newestFirst]);

  const filteredOperations = useMemo(() => {
    return rawOperationRows.filter((row) => {
      if (statusFilter !== 'ALL' && row.status !== statusFilter) return false;
      if (agentFilter !== 'ALL' && row.agentId !== agentFilter) return false;
      return true;
    });
  }, [rawOperationRows, statusFilter, agentFilter]);

  const filteredAgents = useMemo(() => {
    return agents.filter((a) => {
      if (statusFilter !== 'ALL' && a.status !== statusFilter) return false;
      if (agentFilter !== 'ALL' && a.id !== agentFilter) return false;
      return true;
    });
  }, [agents, statusFilter, agentFilter]);

  const liveCounts = useMemo(() => {
    const active = agents.filter(
      (a) => a.status === 'WORKING' || a.status === 'DISPATCHED' || a.status === 'WAITING_DATA'
    ).length;
    const completed = agents.filter((a) => a.status === 'COMPLETED').length;
    const errors = agents.filter((a) => a.status === 'ERROR').length;
    return { active, completed, errors, totalAgents: agents.length };
  }, [agents]);

  const hasFilters = statusFilter !== 'ALL' || agentFilter !== 'ALL';

  const clearFilters = () => {
    setStatusFilter('ALL');
    setAgentFilter('ALL');
  };

  return (
    <div className="space-y-2.5 text-[12px]">
      {/* Filter & Mode Bar */}
      <div className="win95-raised px-2.5 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="flex items-center gap-1 text-[11px] font-bold text-[#000080]">
            <Filter className="w-3.5 h-3.5" />
            <span>Filtry:</span>
          </span>

          <label className="flex items-center gap-1 text-[11px]">
            <span className="text-[#404040]">Agent:</span>
            <select
              value={agentFilter}
              onChange={(e) => setAgentFilter(e.target.value as 'ALL' | AgentId)}
              className="win95-input text-[11px]"
              aria-label="Filtruj po agencie AI"
            >
              <option value="ALL">Wszyscy agenci ({agents.length})</option>
              {agents.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.code} — {a.name}
                </option>
              ))}
            </select>
          </label>

          <label className="flex items-center gap-1 text-[11px]">
            <span className="text-[#404040]">Status:</span>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'ALL' | AgentRuntimeStatus)}
              className="win95-input text-[11px]"
              aria-label="Filtruj po statusie operacji"
            >
              <option value="ALL">Wszystkie statusy</option>
              {ALL_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {PL_AGENT_STATUS_LABELS[st]}
                </option>
              ))}
            </select>
          </label>

          {hasFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="win95-btn px-2 py-0.5 text-[11px]"
            >
              <X className="w-3 h-3" />
              <span>Wyczyść</span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          <div className="flex items-center gap-1 font-mono text-[10px]">
            <span className="px-1.5 py-0.5 bg-[#E6F4EA] border border-[#16803C] text-[#16803C] font-bold">
              Aktywni: {liveCounts.active}
            </span>
            <span className="px-1.5 py-0.5 bg-[#E8F0F8] border border-[#000080] text-[#000080] font-bold">
              Zakończeni: {liveCounts.completed}
            </span>
            <span
              className={`px-1.5 py-0.5 border font-bold ${
                liveCounts.errors > 0
                  ? 'bg-[#F2DEDE] border-[#800000] text-[#800000]'
                  : 'bg-[#EFEFEF] border-[#808080] text-[#404040]'
              }`}
            >
              Błędy: {liveCounts.errors}
            </span>
          </div>
        </div>
      </div>

      {/* Sub-view Switch & Options */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#808080]">
        <div className="flex gap-0.5">
          <button
            type="button"
            onClick={() => setViewMode('OPERATIONS')}
            className={viewMode === 'OPERATIONS' ? 'win95-tab-active' : 'win95-tab'}
          >
            Operacje live ({filteredOperations.length})
          </button>
          <button
            type="button"
            onClick={() => setViewMode('AGENTS')}
            className={viewMode === 'AGENTS' ? 'win95-tab-active' : 'win95-tab'}
          >
            Status agentów ({filteredAgents.length})
          </button>
        </div>

        {viewMode === 'OPERATIONS' && (
          <div className="flex flex-wrap items-center gap-3 pb-1 text-[11px]">
            <label className="flex items-center gap-1 cursor-pointer">
              <input
                type="checkbox"
                checked={includeHistory}
                onChange={(e) => setIncludeHistory(e.target.checked)}
              />
              <span>Dołącz historię wykonań</span>
            </label>
            <label className="flex items-center gap-1 cursor-pointer">
              <input
                type="checkbox"
                checked={newestFirst}
                onChange={(e) => setNewestFirst(e.target.checked)}
              />
              <span>Najnowsze u góry</span>
            </label>
          </div>
        )}
      </div>

      {/* Quick Status Chips */}
      <div className="flex flex-wrap items-center gap-1 text-[10px]">
        <button
          type="button"
          onClick={() => setStatusFilter('ALL')}
          className={`px-2 py-0.5 ${statusFilter === 'ALL' ? 'win95-btn-primary' : 'win95-btn'}`}
        >
          Wszystkie
        </button>
        {ALL_STATUSES.map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setStatusFilter(st)}
            className={`px-2 py-0.5 ${statusFilter === st ? 'win95-btn-primary' : 'win95-btn'}`}
          >
            {PL_AGENT_STATUS_LABELS[st]}
          </button>
        ))}
      </div>

      {/* Content */}
      {viewMode === 'OPERATIONS' ? (
        <div className="win95-sunken bg-white max-h-[340px] overflow-auto">
          {filteredOperations.length === 0 ? (
            <div className="p-4 text-[12px] text-[#606060] text-center">
              {rawOperationRows.length === 0
                ? 'Brak bieżących operacji. Uruchom polecenie powyżej lub zaznacz „Dołącz historię wykonań”.'
                : 'Brak operacji spełniających wybrane filtry agenta i statusu.'}
            </div>
          ) : (
            <table className="erp-table w-full text-[11px]">
              <thead className="sticky top-0 z-10">
                <tr>
                  <th className="text-left w-[78px]">Czas</th>
                  <th className="text-left w-[150px]">Agent</th>
                  <th className="text-center w-[115px]">Status</th>
                  <th className="text-left w-[160px]">Zdarzenie</th>
                  <th className="text-right w-[64px]">Postęp</th>
                  <th className="text-left">Opis operacji</th>
                  <th className="text-center w-[76px]">Akcja</th>
                </tr>
              </thead>
              <tbody>
                {filteredOperations.map((row) => (
                  <tr key={row.id}>
                    <td className="font-mono tabular-nums whitespace-nowrap">{row.timestamp}</td>
                    <td className="font-semibold text-[#000080] whitespace-nowrap">
                      {row.agentLabel}
                      {!row.isLive && (
                        <span className="ml-1 text-[9px] font-mono text-[#707070]">[HIST]</span>
                      )}
                    </td>
                    <td className="text-center">
                      <AgentStatusBadge status={row.status} />
                    </td>
                    <td className="font-mono text-[10px] whitespace-nowrap">
                      {PL_EVENT_TYPE_LABELS[row.eventType]}
                    </td>
                    <td className="text-right font-mono tabular-nums">
                      {row.progress !== null ? `${row.progress}%` : '—'}
                    </td>
                    <td className="min-w-[200px]">{row.message}</td>
                    <td className="text-center">
                      {row.agentId ? (
                        <button
                          type="button"
                          onClick={() => openAgentDetail(row.agentId!)}
                          className="win95-btn px-2 py-0.5 text-[10px]"
                        >
                          Inspekcja
                        </button>
                      ) : (
                        <span className="text-[#808080]">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      ) : (
        <div className="win95-sunken bg-white max-h-[340px] overflow-auto">
          {filteredAgents.length === 0 ? (
            <div className="p-4 text-[12px] text-[#606060] text-center">
              Brak agentów spełniających wybrane filtry.
            </div>
          ) : (
            <table className="erp-table w-full text-[11px]">
              <thead className="sticky top-0 z-10">
                <tr>
                  <th className="text-left w-[72px]">Kod</th>
                  <th className="text-left w-[160px]">Agent AI</th>
                  <th className="text-center w-[115px]">Status</th>
                  <th className="text-left w-[120px]">Postęp</th>
                  <th className="text-left">Bieżące zadanie / ostatni log</th>
                  <th className="text-right w-[68px]">Ukończ.</th>
                  <th className="text-center w-[76px]">Akcja</th>
                </tr>
              </thead>
              <tbody>
                {filteredAgents.map((agent) => (
                  <tr key={agent.id}>
                    <td className="font-mono font-bold text-[#000080]">{agent.code}</td>
                    <td>
                      <div className="font-bold">{agent.name}</div>
                      <div className="text-[10px] text-[#606060] truncate max-w-[180px]">
                        {agent.specialization}
                      </div>
                    </td>
                    <td className="text-center">
                      <AgentStatusBadge status={agent.status} />
                    </td>
                    <td>
                      <div className="win95-progress-track w-24">
                        <div
                          className="win95-progress-fill"
                          style={{ width: `${Math.min(100, Math.max(0, agent.progress))}%` }}
                        />
                      </div>
                      <div className="font-mono text-[10px] text-[#404040] mt-0.5">
                        {agent.progress}%
                      </div>
                    </td>
                    <td className="min-w-[200px]">
                      <div className="font-medium">
                        {agent.currentTask || agent.lastResult || 'Oczekuje na przydział zadania'}
                      </div>
                      {agent.liveLogs.length > 0 && (
                        <div className="font-mono text-[10px] text-[#606060] truncate max-w-[360px]">
                          {agent.liveLogs[agent.liveLogs.length - 1]}
                        </div>
                      )}
                    </td>
                    <td className="text-right font-mono tabular-nums">
                      {agent.completedTasksCount}
                    </td>
                    <td className="text-center">
                      <button
                        type="button"
                        onClick={() => openAgentDetail(agent.id)}
                        className="win95-btn px-2 py-0.5 text-[10px]"
                      >
                        Inspekcja
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
};
