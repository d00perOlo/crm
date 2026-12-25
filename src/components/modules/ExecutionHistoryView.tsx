import React, { useEffect, useMemo, useState } from 'react';
import { FileText, History, X } from 'lucide-react';
import { useCommander } from '../../context/CommanderContext';
import { AgentId, ExecutionRecord, ExecutionStatus } from '../../types/milvita';
import { DemoModeNotice, ExecutionStatusBadge } from '../common/StatusBadges';
import { Win95Window } from '../common/Win95Window';
import {
  PL_AGENT_NAMES,
  PL_EVENT_TYPE_LABELS,
  PL_EXECUTION_STATUS_LABELS,
  PL_TASK_TYPE_LABELS,
  translateSourceLabelPl,
} from '../../utils/labelsPl';

export const ExecutionHistoryView: React.FC = () => {
  const {
    executionHistory,
    selectedExecutionId,
    setSelectedExecutionId,
    agents,
    setSelectedReportId,
    setActiveModule,
  } = useCommander();

  const [dateFilter, setDateFilter] = useState('');
  const [agentFilter, setAgentFilter] = useState<AgentId | 'ALL'>('ALL');
  const [typeFilter, setTypeFilter] = useState<ExecutionRecord['taskType'] | 'ALL'>('ALL');
  const [statusFilter, setStatusFilter] = useState<ExecutionStatus | 'ALL'>('ALL');

  const filtered = useMemo(() => {
    return executionHistory.filter((rec) => {
      if (dateFilter && !rec.startedAt.startsWith(dateFilter)) return false;
      if (agentFilter !== 'ALL' && !rec.assignedAgents.includes(agentFilter)) return false;
      if (typeFilter !== 'ALL' && rec.taskType !== typeFilter) return false;
      if (statusFilter !== 'ALL' && rec.status !== statusFilter) return false;
      return true;
    });
  }, [executionHistory, dateFilter, agentFilter, typeFilter, statusFilter]);

  const inspected = selectedExecutionId
    ? executionHistory.find((e) => e.id === selectedExecutionId)
    : null;

  useEffect(() => {
    if (!inspected) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedExecutionId(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [inspected, setSelectedExecutionId]);

  return (
    <div className="space-y-3">
      <DemoModeNotice contextLabel="HISTORIA WYKONAŃ — DZIENNIK POLECEŃ ZAPISYWANY LOKALNIE" />

      <Win95Window
        title="HISTORIA WYKONAŃ — REJESTR POLECEŃ ORKIESTRATORA"
        subtitle={`${filtered.length} z ${executionHistory.length} rekordów`}
        icon={<History className="w-4 h-4" />}
      >
        {/* Filters */}
        <div className="win95-sunken p-2.5 bg-[#F6F6F6] mb-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2 text-xs">
          <div>
            <label className="block text-[10px] font-mono text-[#525252] mb-0.5">DATA</label>
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="win95-sunken w-full px-2 py-1 text-xs"
            />
          </div>
          <div>
            <label className="block text-[10px] font-mono text-[#525252] mb-0.5">AGENT</label>
            <select
              value={agentFilter}
              onChange={(e) => setAgentFilter(e.target.value as AgentId | 'ALL')}
              className="win95-sunken w-full px-2 py-1 text-xs"
            >
              <option value="ALL">Wszyscy agenci</option>
              {agents.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[10px] font-mono text-[#525252] mb-0.5">TYP ZADANIA</label>
            <select
              value={typeFilter}
              onChange={(e) =>
                setTypeFilter(e.target.value as ExecutionRecord['taskType'] | 'ALL')
              }
              className="win95-sunken w-full px-2 py-1 text-xs"
            >
              <option value="ALL">Wszystkie typy</option>
              <option value="FINANCIAL">{PL_TASK_TYPE_LABELS.FINANCIAL}</option>
              <option value="SUPPLIER">{PL_TASK_TYPE_LABELS.SUPPLIER}</option>
              <option value="COMPLIANCE_MON">{PL_TASK_TYPE_LABELS.COMPLIANCE_MON}</option>
              <option value="PRODUCT">{PL_TASK_TYPE_LABELS.PRODUCT}</option>
              <option value="SALES">{PL_TASK_TYPE_LABELS.SALES}</option>
              <option value="GENERAL">{PL_TASK_TYPE_LABELS.GENERAL}</option>
            </select>
          </div>
          <div>
            <label className="block text-[10px] font-mono text-[#525252] mb-0.5">STATUS</label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as ExecutionStatus | 'ALL')}
              className="win95-sunken w-full px-2 py-1 text-xs"
            >
              <option value="ALL">Wszystkie statusy</option>
              <option value="COMPLETED">{PL_EXECUTION_STATUS_LABELS.COMPLETED}</option>
              <option value="AWAITING_APPROVAL">{PL_EXECUTION_STATUS_LABELS.AWAITING_APPROVAL}</option>
              <option value="FAILED">{PL_EXECUTION_STATUS_LABELS.FAILED}</option>
            </select>
          </div>
          <div className="flex items-end">
            <button
              onClick={() => {
                setDateFilter('');
                setAgentFilter('ALL');
                setTypeFilter('ALL');
                setStatusFilter('ALL');
              }}
              className="win95-btn w-full py-1 text-xs"
            >
              Resetuj filtry
            </button>
          </div>
        </div>

        {/* Table (Desktop/Tablet) & Cards (Mobile) */}
        <div className="win95-sunken bg-white">
          <div className="md:hidden divide-y divide-[#E4E4E4]">
            {filtered.length === 0 ? (
              <div className="p-6 text-center text-xs text-[#525252]">
                Brak wykonań spełniających wybrane kryteria.
              </div>
            ) : (
              filtered.map((rec) => (
                <button
                  key={`mob-${rec.id}`}
                  type="button"
                  onClick={() => setSelectedExecutionId(rec.id)}
                  className="w-full text-left p-2.5 space-y-1 hover:bg-[#F2F6FA] cursor-pointer"
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5 font-mono text-[10px]">
                    <span className="font-bold text-[#1B365D]">{rec.id}</span>
                    <ExecutionStatusBadge status={rec.status} />
                  </div>
                  <div className="text-xs font-semibold text-[#202020]">{rec.command}</div>
                  <div className="text-[11px] text-[#404040] line-clamp-2">{rec.summaryResult}</div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-[#525252] tabular-nums">
                    <span>{rec.startedAt}</span>
                    <span>Czas: {rec.durationSec !== null ? `${rec.durationSec}s` : '—'}</span>
                  </div>
                </button>
              ))
            )}
          </div>

          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#EFEFEF] border-b border-[#B0B0B0] font-mono text-[11px] text-[#404040]">
                  <th className="py-2 px-2.5">ID wykonania</th>
                  <th className="py-2 px-2.5">Polecenie</th>
                  <th className="py-2 px-2.5">Przypisani agenci</th>
                  <th className="py-2 px-2.5">Rozpoczęto</th>
                  <th className="py-2 px-2.5">Zakończono</th>
                  <th className="py-2 px-2.5 text-right">Czas</th>
                  <th className="py-2 px-2.5">Status</th>
                  <th className="py-2 px-2.5">Wynik</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E4E4]">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="p-6 text-center text-[#525252]">
                      Brak wykonań spełniających wybrane kryteria.
                    </td>
                  </tr>
                ) : (
                  filtered.map((rec) => (
                    <tr
                      key={rec.id}
                      onClick={() => setSelectedExecutionId(rec.id)}
                      className="hover:bg-[#F2F6FA] cursor-pointer"
                    >
                      <td className="py-2 px-2.5 font-mono font-bold text-[#1B365D] whitespace-nowrap">
                        {rec.id}
                      </td>
                      <td className="py-2 px-2.5 font-medium text-[#202020] max-w-xs truncate">
                        {rec.command}
                      </td>
                      <td className="py-2 px-2.5 font-mono text-[10px] text-[#404040]">
                        {rec.assignedAgents.map((id) => PL_AGENT_NAMES[id]).join(', ')}
                      </td>
                      <td className="py-2 px-2.5 font-mono tabular-nums whitespace-nowrap">
                        {rec.startedAt}
                      </td>
                      <td className="py-2 px-2.5 font-mono tabular-nums whitespace-nowrap">
                        {rec.completedAt || '—'}
                      </td>
                      <td className="py-2 px-2.5 font-mono tabular-nums text-right whitespace-nowrap">
                        {rec.durationSec !== null ? `${rec.durationSec}s` : '—'}
                      </td>
                      <td className="py-2 px-2.5 whitespace-nowrap">
                        <ExecutionStatusBadge status={rec.status} />
                      </td>
                      <td className="py-2 px-2.5 text-[#404040] max-w-xs truncate">
                        {rec.summaryResult}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </Win95Window>

      {/* Execution Inspector Modal */}
      {inspected && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-1.5 sm:p-4"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedExecutionId(null);
          }}
        >
          <div className="win95-window w-full max-w-3xl max-h-[94dvh] sm:max-h-[90vh] flex flex-col">
            <div className="win95-titlebar px-3 py-2 flex items-center justify-between">
              <span className="text-xs font-bold font-mono">
                INSPEKCJA WYKONANIA · {inspected.id}
              </span>
              <button
                onClick={() => setSelectedExecutionId(null)}
                className="win95-btn px-2 py-0.5 text-xs"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="p-3 sm:p-4 overflow-y-auto space-y-3 bg-[#E8E8E8]">
              <div className="win95-sunken p-3 bg-white text-xs space-y-1.5">
                <div className="font-bold text-sm text-[#202020]">{inspected.command}</div>
                <div className="font-mono text-[11px] text-[#525252]">
                  Intencja: {inspected.intent} · Czas: {inspected.startedAt} → {inspected.completedAt || '—'} ({inspected.durationSec !== null ? `${inspected.durationSec}s` : '—'})
                </div>
                <p className="text-[#202020] pt-1">{inspected.summaryResult}</p>
                {inspected.reportId && (
                  <div className="pt-1">
                    <button
                      onClick={() => {
                        setSelectedReportId(inspected.reportId!);
                        setSelectedExecutionId(null);
                        setActiveModule('REPORTS');
                      }}
                      className="win95-btn-lime px-3 py-1 text-xs"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>Otwórz raport {inspected.reportId}</span>
                    </button>
                  </div>
                )}
              </div>

              <div className="win95-raised p-2.5 bg-[#F4F4F4] space-y-1.5">
                <div className="text-[11px] font-mono font-bold text-[#202020]">
                  DZIENNIK ORKIESTRATORA
                </div>
                <div className="win95-sunken p-2 bg-[#141920] text-[#E6EDF3] font-mono text-[11px] space-y-1 max-h-44 overflow-y-auto">
                  {inspected.orchestratorLogs.map((l, idx) => (
                    <div key={idx}>
                      <span className="text-[#8B949E]">[{l.timestamp}]</span> {l.message}
                    </div>
                  ))}
                </div>
              </div>

              <div className="win95-raised p-2.5 bg-[#F4F4F4] space-y-1.5">
                <div className="text-[11px] font-mono font-bold text-[#202020]">
                  OŚ CZASU WYKONANIA ({inspected.timeline.length})
                </div>
                <div className="win95-sunken p-2 bg-white divide-y divide-[#EAEAEA] max-h-48 overflow-y-auto">
                  {inspected.timeline.map((ev) => (
                    <div key={ev.id} className="py-1.5 text-xs">
                      <span className="font-mono text-[10px] text-[#525252]">
                        [{ev.timestamp}] {PL_EVENT_TYPE_LABELS[ev.type]} ({translateSourceLabelPl(ev.source)}
                        {ev.target ? ` → ${translateSourceLabelPl(ev.target)}` : ''}):{' '}
                      </span>
                      <span className="text-[#202020]">{ev.message}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
