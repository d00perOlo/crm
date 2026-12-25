import React from 'react';
import { Bot, Clock, ExternalLink, Play } from 'lucide-react';
import { useCommander } from '../../context/CommanderContext';
import { AgentId } from '../../types/milvita';
import { AgentStatusBadge, DemoModeNotice } from '../common/StatusBadges';
import { Win95Window } from '../common/Win95Window';

const QUICK_AGENT_COMMANDS: Record<AgentId, string> = {
  PRODUCT_AGENT: 'Zweryfikuj skład i kaloryczność MILVITA LIGHT 12H.',
  CFO_AGENT: 'Przeanalizuj rentowność MILVITA LIGHT 12H.',
  SUPPLIER_AGENT: 'Sprawdź aktualne ceny dostawców i oferty zakupowe.',
  COMPLIANCE_AGENT: 'Sprawdź kompletność dokumentacji compliance i przygotuj raport.',
  MARKET_AGENT: 'Przeanalizuj pozycjonowanie cenowe konkurencji w segmencie 24H.',
  SALES_AGENT: 'Znajdź produkty, które obniżają marżę i sprawdź sprzedaż Shopify.',
  PZP_MON_AGENT: 'Przygotuj analizę zgodności produktu z wymaganiami MON.',
  AUDITOR_AGENT: 'Przeanalizuj rentowność MILVITA LIGHT 12H.',
};

export const AgentsView: React.FC = () => {
  const { agents, openAgentDetail, executeCommand } = useCommander();

  return (
    <div className="space-y-3">
      <DemoModeNotice contextLabel="AGENCI AI — ZESPÓŁ 8 WYSPECJALIZOWANYCH AGENTÓW" />

      <Win95Window
        title="AGENCI AI — ZESPÓŁ OPERACYJNY MILVITA"
        subtitle={`${agents.length} agentów · kliknij kartę, aby otworzyć panel szczegółowy`}
        icon={<Bot className="w-4 h-4" />}
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
          {agents.map((agent) => {
            return (
              <div
                key={agent.id}
                className="win95-raised bg-[#F4F4F4] p-3 flex flex-col justify-between gap-2.5"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[10px] font-mono text-[#525252]">{agent.code}</div>
                      <h3 className="text-sm font-bold text-[#202020] truncate">{agent.name}</h3>
                    </div>
                    <AgentStatusBadge status={agent.status} />
                  </div>

                  <div className="text-xs font-semibold text-[#1B365D] leading-snug">
                    {agent.specialization}
                  </div>

                  <p className="text-[11px] text-[#404040] leading-relaxed line-clamp-3">
                    {agent.description}
                  </p>

                  {/* Runtime Progress */}
                  <div className="win95-sunken p-2 bg-white space-y-1.5">
                    <div className="flex items-center justify-between text-[10px] font-mono text-[#525252]">
                      <span>AKTUALNE ZADANIE:</span>
                      <span className="tabular-nums">{agent.progress}%</span>
                    </div>
                    <div className="text-[11px] text-[#202020] truncate">
                      {agent.currentTask || 'Oczekiwanie na polecenie'}
                    </div>
                    <div className="win95-progress-track">
                      <div className="win95-progress-fill" style={{ width: `${agent.progress}%` }} />
                    </div>
                  </div>
                </div>

                <div className="space-y-2 pt-1 border-t border-[#D0D0D0]">
                  <div className="flex items-center justify-between text-[11px] font-mono text-[#404040] tabular-nums">
                    <span className="flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      Ost: {agent.lastDurationSec}s
                    </span>
                    <span>Wykonano: {agent.completedTasksCount}</span>
                  </div>

                  <div className="text-[11px] text-[#404040] line-clamp-2 bg-white border border-[#D4D4D4] p-1.5 rounded-[2px]">
                    <span className="font-semibold text-[#202020]">Ostatni wynik: </span>
                    {agent.lastResult}
                  </div>

                  <div className="flex items-center gap-1.5 pt-1">
                    <button
                      onClick={() => openAgentDetail(agent.id)}
                      className="win95-btn-primary flex-1 py-1.5 text-[11px]"
                    >
                      <ExternalLink className="w-3 h-3" />
                      <span>Panel szczegółowy</span>
                    </button>
                    <button
                      onClick={() => executeCommand(QUICK_AGENT_COMMANDS[agent.id])}
                      className="win95-btn px-2.5 py-1.5 text-[11px]"
                      title="Uruchom testowe zadanie dla tego agenta"
                    >
                      <Play className="w-3 h-3 text-[#16803C]" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </Win95Window>
    </div>
  );
};
