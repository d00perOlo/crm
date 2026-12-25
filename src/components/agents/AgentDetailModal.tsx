import React, { useEffect } from 'react';
import { ArrowLeftRight, Bot, Clock, Database, Terminal, X } from 'lucide-react';
import { useCommander } from '../../context/CommanderContext';
import { AgentStatusBadge, DataQualityBadge } from '../common/StatusBadges';
import {
  PL_CITATION_STATUS_LABELS,
  PL_OUTCOME_LABELS,
  translateSourceLabelPl,
} from '../../utils/labelsPl';

export const AgentDetailModal: React.FC = () => {
  const { selectedAgentId, closeAgentDetail, agents } = useCommander();

  useEffect(() => {
    if (!selectedAgentId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeAgentDetail();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedAgentId, closeAgentDetail]);

  if (!selectedAgentId) return null;
  const agent = agents.find((a) => a.id === selectedAgentId);
  if (!agent) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-1.5 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Panel agenta ${agent.name}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) closeAgentDetail();
      }}
    >
      <div className="win95-window w-full max-w-4xl max-h-[94dvh] sm:max-h-[90vh] flex flex-col">
        {/* Title Bar */}
        <div className="win95-titlebar px-3 py-2 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Bot className="w-4 h-4 text-[#84CC16] shrink-0" />
            <span className="text-xs sm:text-sm font-bold truncate">
              {agent.name} ({agent.code}) — INSPEKTOR OPERACYJNY (DEMO)
            </span>
          </div>
          <button
            onClick={closeAgentDetail}
            className="win95-btn px-2 py-0.5 text-xs shrink-0"
            aria-label="Zamknij panel agenta"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-3 sm:p-4 overflow-y-auto space-y-3 bg-[#E8E8E8]">
          {/* Header summary */}
          <div className="win95-sunken p-3 bg-white grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="md:col-span-2 space-y-1">
              <div className="text-xs font-bold text-[#1B365D]">{agent.specialization}</div>
              <p className="text-xs text-[#303030]">{agent.description}</p>
            </div>
            <div className="border-t md:border-t-0 md:border-l border-[#D4D4D4] pt-2 md:pt-0 md:pl-3 text-xs space-y-1 font-mono tabular-nums">
              <div className="flex items-center gap-1.5">
                <span>STATUS:</span>
                <AgentStatusBadge status={agent.status} />
              </div>
              <div>WYKONANO ZADAŃ: {agent.completedTasksCount}</div>
              <div>OSTATNI CZAS: {agent.lastDurationSec}s</div>
            </div>
          </div>

          {/* Current Task & Received Instruction */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="win95-raised p-2.5 bg-[#F4F4F4] space-y-1.5">
              <div className="text-[11px] font-mono font-bold text-[#202020]">
                AKTUALNE ZADANIE I INSTRUKCJA ORCHESTRATORA
              </div>
              <div className="win95-sunken p-2 bg-white text-xs space-y-1.5">
                <div>
                  <span className="font-semibold text-[#525252]">Zadanie: </span>
                  <span className="text-[#202020]">
                    {agent.currentTask || 'Brak aktywnego zadania (gotowy)'}
                  </span>
                </div>
                <div>
                  <span className="font-semibold text-[#525252]">Odebrana instrukcja: </span>
                  <span className="font-mono text-[11px] text-[#1B365D]">
                    {agent.receivedInstruction || 'Oczekiwanie na dyspozycję.'}
                  </span>
                </div>
                <div className="pt-1">
                  <div className="text-[10px] font-mono text-[#525252] mb-1">
                    Postęp bieżący ({agent.progress}%):
                  </div>
                  <div className="win95-progress-track">
                    <div className="win95-progress-fill" style={{ width: `${agent.progress}%` }} />
                  </div>
                </div>
              </div>
            </div>

            <div className="win95-raised p-2.5 bg-[#F4F4F4] space-y-1.5">
              <div className="text-[11px] font-mono font-bold text-[#202020] flex items-center gap-1.5">
                <Database className="w-3.5 h-3.5 text-[#3478B8]" />
                <span>WYNIKI POŚREDNIE I ŹRÓDŁA DANYCH</span>
              </div>
              <div className="win95-sunken p-2 bg-white space-y-1.5">
                {agent.intermediateResults.length === 0 ? (
                  <div className="text-xs text-[#525252]">
                    Trwa zbieranie danych bieżącego zadania...
                  </div>
                ) : (
                  agent.intermediateResults.map((res, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between gap-2 text-xs border-b border-[#EFEFEF] pb-1 last:border-0 last:pb-0"
                    >
                      <div className="min-w-0">
                        <span className="text-[#525252]">{res.label}: </span>
                        <span className="font-mono font-semibold text-[#202020]">{res.value}</span>
                      </div>
                      <DataQualityBadge quality={res.quality} />
                    </div>
                  ))
                )}
                <div className="pt-1 text-[10px] font-mono text-[#525252]">
                  Źródła: {agent.dataSources.join(' · ')}
                </div>
                {agent.knowledgeCitations && agent.knowledgeCitations.length > 0 && (
                  <div className="pt-1.5 border-t border-[#EAEAEA] space-y-1">
                    <div className="text-[10px] font-mono font-bold text-[#1B365D]">
                      CYTOWANIA Z CENTRUM WIEDZY ({agent.knowledgeCitations.length}):
                    </div>
                    {agent.knowledgeCitations.map((cit, idx) => (
                      <div key={idx} className="text-[10px] bg-[#F6F9FC] p-1 border border-[#D4DFEC]">
                        <span className="font-mono font-bold text-[#1B365D]">
                          {cit.originalFileName} (str. {cit.pageNumber}) [{PL_CITATION_STATUS_LABELS[cit.citationStatus]}]
                        </span>
                        <div className="text-[#303030] line-clamp-2 mt-0.5">{cit.excerpt}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Live Logs + Orchestrator Communication */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="win95-raised p-2.5 bg-[#F4F4F4] space-y-1.5">
              <div className="text-[11px] font-mono font-bold text-[#202020] flex items-center gap-1.5">
                <Terminal className="w-3.5 h-3.5" />
                <span>LOGI OPERACYJNE AGENTA (DEMO)</span>
              </div>
              <div className="win95-sunken p-2 bg-[#141920] text-[#E6EDF3] font-mono text-[11px] h-40 overflow-y-auto space-y-1">
                {agent.liveLogs.map((l, i) => (
                  <div key={i}>{l}</div>
                ))}
              </div>
            </div>

            <div className="win95-raised p-2.5 bg-[#F4F4F4] space-y-1.5">
              <div className="text-[11px] font-mono font-bold text-[#202020] flex items-center gap-1.5">
                <ArrowLeftRight className="w-3.5 h-3.5 text-[#1B365D]" />
                <span>KOMUNIKACJA Z ORKIESTRATOREM AI</span>
              </div>
              <div className="win95-sunken p-2 bg-white h-40 overflow-y-auto divide-y divide-[#EAEAEA]">
                {agent.communications.length === 0 ? (
                  <div className="text-xs text-[#525252] p-2">
                    Brak komunikatów w bieżącej sesji. Uruchom scenariusz w Centrum Dowodzenia.
                  </div>
                ) : (
                  agent.communications.map((c, idx) => (
                    <div key={idx} className="py-1.5 text-xs">
                      <div className="flex items-center justify-between font-mono text-[10px] text-[#525252]">
                        <span className="font-bold text-[#1B365D]">
                          {c.direction === 'INBOUND'
                            ? `${translateSourceLabelPl(c.peer)} → ${agent.name}`
                            : `${agent.name} → ${translateSourceLabelPl(c.peer)}`}
                        </span>
                        <span>{c.timestamp}</span>
                      </div>
                      <div className="text-[#202020] mt-0.5">{c.message}</div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Last Report & Task History */}
          <div className="win95-raised p-2.5 bg-[#F4F4F4] space-y-1.5">
            <div className="text-[11px] font-mono font-bold text-[#202020] flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" />
              <span>KOŃCOWY RAPORT I HISTORIA ZADAŃ AGENTA</span>
            </div>
            <div className="win95-sunken p-2.5 bg-white text-xs space-y-2">
              <div className="p-2 bg-[#F6F9FC] border border-[#C8D7E6] rounded-[2px]">
                <span className="font-bold text-[#1B365D]">Ostatni wynik: </span>
                <span>{agent.lastResult}</span>
              </div>

              <div className="sm:hidden divide-y divide-[#EAEAEA]">
                {agent.taskHistory.map((h) => (
                  <div key={`mob-hist-${h.executionId}`} className="py-2 space-y-1 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px]">
                      <span className="font-bold text-[#1B365D]">{h.executionId}</span>
                      <span>
                        {h.durationSec}s · <strong>{PL_OUTCOME_LABELS[h.outcome]}</strong>
                      </span>
                    </div>
                    <div className="font-semibold text-[#202020]">{h.command}</div>
                    <div className="text-[11px] text-[#404040]">{h.summary}</div>
                  </div>
                ))}
              </div>

              <div className="hidden sm:block overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#C0C0C0] font-mono text-[11px] text-[#525252]">
                      <th className="py-1 pr-2">ID wykonania</th>
                      <th className="py-1 pr-2">Polecenie</th>
                      <th className="py-1 pr-2">Czas</th>
                      <th className="py-1 pr-2">Status</th>
                      <th className="py-1">Podsumowanie</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EAEAEA]">
                    {agent.taskHistory.map((h) => (
                      <tr key={h.executionId}>
                        <td className="py-1.5 pr-2 font-mono text-[11px] whitespace-nowrap">
                          {h.executionId}
                        </td>
                        <td className="py-1.5 pr-2 font-medium">{h.command}</td>
                        <td className="py-1.5 pr-2 font-mono tabular-nums whitespace-nowrap">
                          {h.durationSec}s
                        </td>
                        <td className="py-1.5 pr-2 font-mono text-[10px] font-bold">
                          {PL_OUTCOME_LABELS[h.outcome]}
                        </td>
                        <td className="py-1.5 text-[#404040]">{h.summary}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>

        <div className="px-3 py-2 border-t border-[#B0B0B0] bg-[#E8E8E8] flex justify-end shrink-0">
          <button onClick={closeAgentDetail} className="win95-btn-primary px-4 py-1.5 text-xs">
            Zamknij panel agenta
          </button>
        </div>
      </div>
    </div>
  );
};
