import React, { useMemo, useState } from 'react';
import { ArrowRight, Play } from 'lucide-react';
import { useCommander } from '../../context/CommanderContext';
import { SAMPLE_COMMANDS } from '../../data/scenarios';
import { useNewEntryHighlight } from '../../hooks/useNewEntryHighlight';
import { AnimatedNumber } from '../common/AnimatedNumber';
import {
  AgentStatusBadge,
  ConnectionTag,
  DemoModeNotice,
  ExecutionStatusBadge,
} from '../common/StatusBadges';
import { getAgentPixelIconName, Win95PixelIcon } from '../common/Win95PixelIcon';
import { Win95Window } from '../common/Win95Window';
import {
  PL_APPROVAL_CATEGORY_LABELS,
  PL_CONNECTION_LABELS,
  PL_EVENT_TYPE_LABELS,
  PL_NOTIFICATION_LEVEL_LABELS,
  PL_ROLE_LABELS,
  PL_VERIFICATION_STATUS_LABELS,
  translateSourceLabelPl,
} from '../../utils/labelsPl';

export const OverviewView: React.FC = () => {
  const {
    connections,
    knowledgeUser,
    agents,
    approvals,
    reports,
    executionHistory,
    activeExecution,
    products,
    tenders,
    complianceDocs,
    notifications,
    executeCommand,
    setActiveModule,
    setSelectedReportId,
    setSelectedExecutionId,
    openAgentDetail,
    markAllNotificationsRead,
  } = useCommander();

  const [quickCmd, setQuickCmd] = useState('');

  const pendingApprovals = useMemo(
    () => approvals.filter((a) => a.status === 'PENDING'),
    [approvals]
  );

  const missingOrConflictDocs = useMemo(
    () => complianceDocs.filter((d) => d.status === 'MISSING' || d.status === 'CONFLICT'),
    [complianceDocs]
  );

  const activeAgentsCount = useMemo(
    () =>
      agents.filter(
        (a) => a.status === 'WORKING' || a.status === 'DISPATCHED' || a.status === 'WAITING_DATA'
      ).length,
    [agents]
  );

  // Combine latest runtime timeline events (if present) + system notifications for F. SYSTEM ACTIVITY
  const systemActivityItems = useMemo(() => {
    const timelineItems = [...activeExecution.timeline]
      .reverse()
      .slice(0, 4)
      .map((ev) => ({
        id: `tl-${ev.id}`,
        timestamp: ev.timestamp,
        tag: PL_EVENT_TYPE_LABELS[ev.type],
        tone:
          ev.type === 'TASK_FAILED' || ev.type === 'KNOWLEDGE_VERIFICATION_FAILED'
            ? ('ERROR' as const)
            : ev.type === 'TASK_COMPLETED' || ev.type.startsWith('KNOWLEDGE_')
            ? ('SUCCESS' as const)
            : ('INFO' as const),
        title: `${translateSourceLabelPl(ev.source)}${ev.target ? ` → ${translateSourceLabelPl(ev.target)}` : ''}`,
        message: ev.message,
        targetModule: 'COMMAND_CENTER' as const,
      }));

    const notifItems = notifications.slice(0, 6).map((n) => ({
      id: `nt-${n.id}`,
      timestamp: n.timestamp,
      tag: PL_NOTIFICATION_LEVEL_LABELS[n.level],
      tone: n.level,
      title: n.title,
      message: n.message,
      targetModule: n.targetModule,
    }));

    return [...timelineItems, ...notifItems].slice(0, 7);
  }, [activeExecution.timeline, notifications]);

  const highlightedActivityIds = useNewEntryHighlight(
    useMemo(() => systemActivityItems.map((item) => item.id), [systemActivityItems])
  );

  const handleRunQuickCommand = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickCmd.trim()) return;
    setActiveModule('COMMAND_CENTER');
    void executeCommand(quickCmd);
  };

  const handleShortcutCommand = (cmd: string) => {
    setQuickCmd(cmd);
    setActiveModule('COMMAND_CENTER');
    void executeCommand(cmd);
  };

  return (
    <div className="space-y-3">
      <DemoModeNotice contextLabel="PRZEGLĄD — STANOWISKO OPERACYJNE MILVITA COMMANDER" />

      {/* A. STATUS SYSTEMU & B. SZYBKIE POLECENIE (wyrównane dolne krawędzie) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3 items-stretch">
        {/* A. STATUS SYSTEMU */}
        <Win95Window
          title="STATUS SYSTEMU"
          subtitle={`Synchr.: ${connections.lastSync}`}
          icon={<Win95PixelIcon name="window_plug" size={16} />}
          className="xl:col-span-7 h-full"
          bodyClassName="p-3 sm:p-4 flex-1 flex flex-col justify-between gap-2.5"
          headerRight={
            <span className="px-1.5 py-0.5 bg-[#172604] text-[#84CC16] font-mono text-[10px] font-bold rounded-[2px]">
              TRYB: {PL_CONNECTION_LABELS[connections.system]}
            </span>
          }
        >
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            <div className="win95-sunken p-2 bg-white flex flex-col justify-between gap-1.5 min-w-0 min-h-[58px]">
              <span className="text-[10px] font-mono text-[#525252] truncate">BRAMA API</span>
              <ConnectionTag state={connections.apiGateway} />
            </div>

            <div className="win95-sunken p-2 bg-white flex flex-col justify-between gap-1.5 min-w-0 min-h-[58px]">
              <span className="text-[10px] font-mono text-[#525252] truncate">MAKE</span>
              <ConnectionTag state={connections.make} />
            </div>

            <div className="win95-sunken p-2 bg-white flex flex-col justify-between gap-1.5 min-w-0 min-h-[58px]">
              <span className="text-[10px] font-mono text-[#525252] truncate">AIRTABLE</span>
              <ConnectionTag state={connections.airtable} />
            </div>

            <div className="win95-sunken p-2 bg-white flex flex-col justify-between gap-1.5 min-w-0 min-h-[58px]">
              <span className="text-[10px] font-mono text-[#525252] truncate">SHOPIFY</span>
              <ConnectionTag state={connections.shopify} />
            </div>

            <button
              type="button"
              onClick={() => setActiveModule('KNOWLEDGE_CENTER')}
              className="win95-sunken p-2 bg-white hover:bg-[#F6F9FC] text-left flex flex-col justify-between gap-1.5 min-w-0 min-h-[58px] transition-colors cursor-pointer"
            >
              <span className="text-[10px] font-mono text-[#525252] flex items-center gap-1 min-w-0">
                <Win95PixelIcon name="notepad_blue" size={11} />
                <span className="truncate">BAZA WIEDZY</span>
              </span>
              <span
                className={`inline-flex items-center px-1.5 py-0.5 text-[10px] font-mono font-bold border rounded-[2px] w-fit max-w-full truncate ${
                  knowledgeUser
                    ? 'bg-[#E6F4EA] text-[#16803C] border-[#16803C]'
                    : 'bg-[#FDF5E6] text-[#9A6700] border-[#D99B20]'
                }`}
              >
                {knowledgeUser ? `SESJA: ${PL_ROLE_LABELS[knowledgeUser.role]}` : 'LOGOWANIE'}
              </span>
            </button>

            <div className="win95-sunken p-2 bg-white flex flex-col justify-between gap-1.5 min-w-0 min-h-[58px]">
              <span className="text-[10px] font-mono text-[#525252] truncate">TRYB PRACY</span>
              <span className="inline-flex items-center px-1.5 py-0.5 text-[10px] font-mono font-bold border rounded-[2px] w-fit max-w-full truncate bg-[#1B365D] text-[#84CC16] border-[#0C1B33]">
                DEMO / LOKALNY
              </span>
            </div>
          </div>

          {/* Skróty operacyjne: SKU, blokery zgodności, przetargi MON */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#CCCCCC] text-[11px] font-mono text-[#404040]">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => setActiveModule('PRODUCTS')}
                className="inline-flex items-center gap-1 hover:text-[#1B365D] hover:underline cursor-pointer"
              >
                <span>MASTER SKU:</span>
                <strong className="text-[#202020]">
                  <AnimatedNumber value={products.length} />
                </strong>
              </button>
              <button
                type="button"
                onClick={() => setActiveModule('COMPLIANCE')}
                className="inline-flex items-center gap-1 hover:text-[#C83B35] hover:underline cursor-pointer"
              >
                <span>BLOKERY ZGODNOŚCI:</span>
                <strong className="text-[#C83B35]">
                  <AnimatedNumber value={missingOrConflictDocs.length} />
                </strong>
              </button>
              <button
                type="button"
                onClick={() => setActiveModule('PROCUREMENT_MON')}
                className="inline-flex items-center gap-1 hover:text-[#1B365D] hover:underline cursor-pointer"
              >
                <span>PRZETARGI MON:</span>
                <strong className="text-[#202020]">
                  <AnimatedNumber value={tenders.length} />
                </strong>
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => setActiveModule('ROADMAP')}
                className="text-[10px] font-bold text-[#1B365D] hover:underline cursor-pointer"
              >
                Plan wdrożenia P0–P2 (Gantt) →
              </button>
              <button
                type="button"
                onClick={() => setActiveModule('INTEGRATIONS')}
                className="text-[10px] text-[#1B365D] hover:underline cursor-pointer"
              >
                Konfiguracja połączeń →
              </button>
            </div>
          </div>
        </Win95Window>

        {/* B. SZYBKIE POLECENIE */}
        <Win95Window
          title="SZYBKIE POLECENIE"
          subtitle="Wysyłka do Orkiestratora"
          icon={<Win95PixelIcon name="workstation" size={16} />}
          className="xl:col-span-5 h-full"
          bodyClassName="p-3 sm:p-4 flex-1 flex flex-col justify-between gap-2.5"
          headerRight={
            <button
              type="button"
              onClick={() => setActiveModule('COMMAND_CENTER')}
              className="win95-btn px-2 py-0.5 text-[10px]"
            >
              Centrum Dowodzenia
            </button>
          }
        >
          <form
            onSubmit={handleRunQuickCommand}
            className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2"
          >
            <input
              type="text"
              value={quickCmd}
              onChange={(e) => setQuickCmd(e.target.value)}
              placeholder="Wpisz polecenie, np. Przeanalizuj rentowność MILVITA LIGHT 12H..."
              aria-label="Szybkie polecenie do Orkiestratora"
              className="win95-sunken flex-1 min-w-0 px-2.5 py-1.5 text-xs text-[#202020] placeholder-[#707070] focus:outline-none"
            />
            <button
              type="submit"
              disabled={!quickCmd.trim()}
              className="win95-btn-lime px-3.5 py-2 sm:py-1.5 text-xs uppercase tracking-wide shrink-0"
            >
              <Play className="w-3.5 h-3.5" />
              <span>WYKONAJ</span>
            </button>
          </form>

          <div className="space-y-1.5">
            <div className="text-[10px] font-mono font-semibold text-[#525252]">
              SKRÓTY POLECEŃ (uruchom natychmiast):
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {SAMPLE_COMMANDS.slice(0, 4).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleShortcutCommand(item.command)}
                  title={`${item.tag}: ${item.command}`}
                  className="win95-btn px-2.5 py-1.5 text-[11px] font-medium text-[#1B365D] text-left justify-start min-w-0 w-full"
                >
                  <span className="truncate block w-full">{item.command}</span>
                </button>
              ))}
            </div>
          </div>
        </Win95Window>
      </div>

      {/* C. STAN AGENTÓW AI */}
      <Win95Window
        title="STAN AGENTÓW — ZESPÓŁ 8 AGENTÓW AI"
        icon={<Win95PixelIcon name="network_pcs" size={16} />}
        collapsible
        headerRight={
          <div className="flex items-center gap-1.5">
            <span className="px-1.5 py-0.5 bg-[#122643] text-[#84CC16] font-mono text-[10px] rounded-[2px]">
              Aktywni: <AnimatedNumber value={activeAgentsCount} />/{agents.length}
            </span>
            <button
              type="button"
              onClick={() => setActiveModule('AI_AGENTS')}
              className="win95-btn px-2 py-0.5 text-[10px]"
            >
              Moduł Agenci AI
            </button>
          </div>
        }
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2.5">
          {agents.map((ag) => {
            const isWorking =
              ag.status === 'WORKING' || ag.status === 'DISPATCHED' || ag.status === 'WAITING_DATA';
            const isDone = ag.status === 'COMPLETED';
            const isErr = ag.status === 'ERROR';

            return (
              <button
                key={ag.id}
                type="button"
                onClick={() => openAgentDetail(ag.id)}
                className={`h-full min-w-0 flex flex-col justify-between text-left p-2.5 border rounded-[2px] transition-colors cursor-pointer ${
                  isWorking
                    ? 'bg-[#FFFFFF] border-[#3478B8] ring-1 ring-[#3478B8]'
                    : isDone
                    ? 'bg-[#F5FBF6] border-[#16803C]/50 hover:bg-white'
                    : isErr
                    ? 'bg-[#FDF4F4] border-[#C83B35]/60 hover:bg-white'
                    : 'bg-[#F8F8F8] border-[#C0C0C0] hover:bg-white'
                }`}
              >
                <div className="w-full min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <span className="w-6 h-6 win95-raised bg-[#F0F0F0] flex items-center justify-center shrink-0">
                        <Win95PixelIcon name={getAgentPixelIconName(ag.id)} size={16} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold text-[#202020] truncate">{ag.name}</div>
                        <div className="text-[10px] font-mono text-[#525252] truncate">
                          {ag.code} · <AnimatedNumber value={ag.completedTasksCount} /> zad.
                        </div>
                      </div>
                    </div>
                    <AgentStatusBadge status={ag.status} />
                  </div>

                  <div
                    className="mt-2 text-[11px] text-[#404040] truncate"
                    title={ag.currentTask || ag.activeOperations[0] || ag.lastResult}
                  >
                    {ag.currentTask || ag.activeOperations[0] || ag.lastResult}
                  </div>
                </div>

                <div className="mt-2.5 w-full flex items-center gap-2">
                  <div className="win95-progress-track flex-1 h-[12px]">
                    <div className="win95-progress-fill" style={{ width: `${ag.progress}%` }} />
                  </div>
                  <span className="text-[10px] font-mono tabular-nums text-[#202020] w-8 text-right shrink-0">
                    <AnimatedNumber value={ag.progress} suffix="%" />
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </Win95Window>

      {/* D. OSTATNIE WYKONANIA & E. CENTRUM AKCEPTACJI (wyrównane dolne krawędzie) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3 items-stretch">
        {/* D. OSTATNIE WYKONANIA */}
        <Win95Window
          title="OSTATNIE WYKONANIA"
          subtitle={`Ostatnie ${Math.min(executionHistory.length, 5)} uruchomień`}
          icon={<Win95PixelIcon name="clock" size={16} />}
          collapsible
          className="xl:col-span-6 h-full"
          bodyClassName="p-3 sm:p-4 flex-1 flex flex-col"
          headerRight={
            <button
              type="button"
              onClick={() => setActiveModule('EXECUTION_HISTORY')}
              className="win95-btn px-2 py-0.5 text-[10px]"
            >
              Pełna historia
            </button>
          }
        >
          <div className="win95-sunken bg-white divide-y divide-[#E4E4E4] flex-1">
            {executionHistory.length === 0 ? (
              <div className="p-4 text-xs text-[#525252]">Brak historii wykonań.</div>
            ) : (
              executionHistory.slice(0, 5).map((exe) => (
                <div
                  key={exe.id}
                  className="p-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs hover:bg-[#F8FAFC] transition-colors"
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
                      <span className="font-bold text-[#1B365D]">{exe.id}</span>
                      <ExecutionStatusBadge status={exe.status} />
                      <span className="text-[#525252] tabular-nums">{exe.startedAt}</span>
                      <span className="text-[#525252] tabular-nums">
                        · {exe.durationSec !== null ? `${exe.durationSec}s` : '—'}
                      </span>
                    </div>
                    <div className="font-semibold text-[#202020] truncate">{exe.command}</div>
                    <div className="text-[11px] text-[#525252] truncate">{exe.summaryResult}</div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {exe.reportId && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedReportId(exe.reportId!);
                          setActiveModule('REPORTS');
                        }}
                        className="win95-btn-primary px-2 py-1 text-[10px]"
                      >
                        <Win95PixelIcon name="doc_chart" size={12} />
                        <span>Otwórz raport</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedExecutionId(exe.id);
                        setActiveModule('EXECUTION_HISTORY');
                      }}
                      className="win95-btn px-2 py-1 text-[10px]"
                    >
                      Szczegóły
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </Win95Window>

        {/* E. CENTRUM AKCEPTACJI (duża liczba, bursztynowy pasek, 3 karty obok siebie, przycisk Rozpatrz) */}
        <Win95Window
          title="CENTRUM AKCEPTACJI"
          icon={<Win95PixelIcon name="envelope_grid" size={16} />}
          collapsible
          className="xl:col-span-6 h-full"
          bodyClassName="p-3 sm:p-4 flex-1 flex flex-col justify-between gap-2.5"
          headerRight={
            <button
              type="button"
              onClick={() => setActiveModule('APPROVAL_CENTER')}
              className="win95-btn px-2 py-0.5 text-[10px]"
            >
              Wszystkie (<AnimatedNumber value={approvals.length} />)
            </button>
          }
        >
          <div className="win95-sunken bg-[#FFFDF5] border-[#D99B20] overflow-hidden">
            <div className="h-[3px] bg-[#D99B20]" aria-hidden="true" />
            <div className="px-3 py-2.5 flex items-center justify-between gap-3">
              <div className="flex items-baseline gap-2.5 min-w-0">
                <AnimatedNumber
                  value={pendingApprovals.length}
                  className="text-3xl font-mono font-bold text-[#946300] leading-none shrink-0"
                />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#202020] truncate">
                    Oczekujące decyzje Zarządu
                  </div>
                  <div className="text-[10px] font-mono text-[#7A5200] truncate">
                    Propozycje zmian wymagające zatwierdzenia
                  </div>
                </div>
              </div>
              <span className="px-2 py-0.5 bg-[#FDF5E6] border border-[#D99B20] rounded-[2px] text-[10px] font-mono font-bold text-[#946300] shrink-0">
                PRIORYTET
              </span>
            </div>
          </div>

          {pendingApprovals.length === 0 ? (
            <div className="win95-sunken bg-white p-4 text-xs text-[#525252] flex-1 flex items-center justify-center">
              Brak oczekujących propozycji zmian.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 flex-1">
              {pendingApprovals.slice(0, 3).map((a) => (
                <div
                  key={a.id}
                  className="win95-sunken bg-white p-2.5 flex flex-col justify-between gap-2 hover:bg-[#FFFDF5] transition-colors min-w-0 h-full"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="font-mono text-[10px] text-[#946300] font-bold truncate">
                      {a.id} · {PL_APPROVAL_CATEGORY_LABELS[a.category]}
                    </div>
                    <div className="text-xs font-bold text-[#202020] line-clamp-2 leading-snug">
                      {a.title}
                    </div>
                    <div className="text-[11px] text-[#525252] line-clamp-3 leading-snug">
                      {a.proposedChange}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveModule('APPROVAL_CENTER')}
                    className="win95-btn-primary w-full py-1 text-[10px] mt-auto"
                  >
                    <span>Rozpatrz</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </Win95Window>
      </div>

      {/* OSTATNIE RAPORTY & F. AKTYWNOŚĆ SYSTEMU (wyrównane dolne krawędzie) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3 items-stretch">
        {/* OSTATNIE RAPORTY */}
        <Win95Window
          title="OSTATNIE RAPORTY"
          subtitle={`Najnowsze ${Math.min(reports.length, 3)} raporty`}
          icon={<Win95PixelIcon name="doc_chart" size={16} />}
          collapsible
          className="xl:col-span-6 h-full"
          bodyClassName="p-3 sm:p-4 flex-1 flex flex-col"
          headerRight={
            <button
              type="button"
              onClick={() => setActiveModule('REPORTS')}
              className="win95-btn px-2 py-0.5 text-[10px]"
            >
              Wszystkie (<AnimatedNumber value={reports.length} />)
            </button>
          }
        >
          <div className="win95-sunken bg-white divide-y divide-[#E4E4E4] flex-1">
            {reports.length === 0 ? (
              <div className="p-4 text-xs text-[#525252]">Brak wygenerowanych raportów.</div>
            ) : (
              reports.slice(0, 3).map((rep) => {
                const verTone =
                  rep.verificationStatus === 'VERIFIED'
                    ? 'bg-[#E6F4EA] text-[#16803C] border-[#16803C]'
                    : rep.verificationStatus === 'CONFLICT_DETECTED'
                    ? 'bg-[#FBEAEA] text-[#C83B35] border-[#C83B35]'
                    : 'bg-[#FDF5E6] text-[#946300] border-[#D99B20]';

                return (
                  <div
                    key={rep.id}
                    className="p-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs hover:bg-[#F8FAFC] transition-colors"
                  >
                    <div className="flex items-start gap-2 min-w-0 flex-1">
                      <span className="w-6 h-6 win95-raised bg-[#F0F0F0] flex items-center justify-center shrink-0 mt-0.5">
                        <Win95PixelIcon name="doc_chart" size={15} />
                      </span>
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
                          <span className="font-bold text-[#1B365D]">{rep.id}</span>
                          <span className={`px-1 py-0.5 border font-bold rounded-[2px] ${verTone}`}>
                            {PL_VERIFICATION_STATUS_LABELS[rep.verificationStatus]}
                          </span>
                          <span className="text-[#525252] tabular-nums">
                            {rep.createdAt} · <AnimatedNumber value={rep.findings.length} /> ustaleń
                          </span>
                        </div>
                        <div className="font-semibold text-[#202020] break-words sm:truncate">
                          {rep.title}
                        </div>
                        <div className="text-[11px] text-[#525252] line-clamp-2 sm:line-clamp-1">
                          {rep.summary}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedReportId(rep.id);
                        setActiveModule('REPORTS');
                      }}
                      className="win95-btn-lime px-2.5 py-1.5 sm:py-1 text-[10px] shrink-0 self-start sm:self-center"
                    >
                      <span>Otwórz</span>
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </Win95Window>

        {/* F. AKTYWNOŚĆ SYSTEMU */}
        <Win95Window
          title="AKTYWNOŚĆ SYSTEMU"
          subtitle="Zdarzenia i komunikaty"
          icon={<Win95PixelIcon name="megaphone" size={16} />}
          collapsible
          className="xl:col-span-6 h-full"
          bodyClassName="p-3 sm:p-4 flex-1 flex flex-col"
          headerRight={
            <button
              type="button"
              onClick={markAllNotificationsRead}
              className="win95-btn px-2 py-0.5 text-[10px]"
            >
              Oznacz przeczytane
            </button>
          }
        >
          <div className="win95-sunken bg-white divide-y divide-[#EAEAEA] flex-1">
            {systemActivityItems.length === 0 ? (
              <div className="p-3 text-xs text-[#525252]">Brak ostatnich zdarzeń systemowych.</div>
            ) : (
              systemActivityItems.map((item) => {
                const badgeCls =
                  item.tone === 'ERROR'
                    ? 'bg-[#FBEAEA] text-[#C83B35] border-[#C83B35]'
                    : item.tone === 'WARN'
                    ? 'bg-[#FDF5E6] text-[#946300] border-[#D99B20]'
                    : item.tone === 'SUCCESS'
                    ? 'bg-[#E6F4EA] text-[#16803C] border-[#16803C]'
                    : 'bg-[#EBF3FA] text-[#235789] border-[#3478B8]';

                const isNew = highlightedActivityIds.has(item.id);

                return (
                  <div
                    key={item.id}
                    className={`px-2.5 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs hover:bg-[#F7F9FC] transition-colors ${
                      isNew ? 'animate-entry-highlight' : ''
                    }`}
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                        <span className="font-mono text-[10px] text-[#525252] tabular-nums shrink-0">
                          [{item.timestamp}]
                        </span>
                        <span
                          className={`px-1.5 py-0.5 font-mono text-[10px] font-bold border rounded-[2px] shrink-0 ${badgeCls}`}
                        >
                          {item.tag}
                        </span>
                        <span className="font-semibold text-[#1B365D] truncate min-w-0">
                          {item.title}
                        </span>
                      </div>
                      <div className="text-[11px] text-[#303030] leading-snug line-clamp-2 sm:line-clamp-1">
                        {item.message}
                      </div>
                    </div>

                    {item.targetModule && (
                      <button
                        type="button"
                        onClick={() => setActiveModule(item.targetModule!)}
                        className="win95-btn px-2 py-1 text-[10px] shrink-0 self-start sm:self-center"
                      >
                        Przejdź
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </Win95Window>
      </div>
    </div>
  );
};
