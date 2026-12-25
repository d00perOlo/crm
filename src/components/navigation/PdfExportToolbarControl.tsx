import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileDown,
  Loader2,
  Search,
  SlidersHorizontal,
  Stamp,
  AlertTriangle,
  X,
} from 'lucide-react';
import { MODULE_BY_ID, MODULE_REGISTRY } from '../../config/moduleRegistry';
import { MODULE_STATUS_SHORT_PL, NAV_SECTION_BY_ID } from '../../config/navigation';
import { useCommander } from '../../context/CommanderContext';
import { useNavigation } from '../../hooks/useNavigation';
import type { ModulePdfExportInput } from '../../services/pdfReportService';
import type { ModuleId } from '../../types/milvita';
import type { ModuleStatus } from '../../types/navigation';
import {
  formatWatermarkText,
  loadPdfWatermarkConfig,
  type PdfWatermarkConfig,
  savePdfWatermarkConfig,
  subscribePdfWatermarkConfig,
} from '../../utils/pdfWatermark';
import { PdfWatermarkConfigPanel } from '../common/PdfWatermarkConfigPanel';

interface PdfExportToolbarControlProps {
  closeSignal?: number;
  onBeforeOpen?: () => void;
}

type ModuleScopeFilter = 'ALL' | 'ACTIVE' | 'PLANNED';

function normalizePl(value: string): string {
  return value
    .replace(/ł/g, 'l')
    .replace(/Ł/g, 'l')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function statusPillClasses(status: ModuleStatus): string {
  if (status === 'LIVE') return 'bg-[#E8F6E8] text-[#1A6B2A] border-[#82C98A]';
  if (status === 'LOCAL') return 'bg-[#E9F1FA] text-[#1B365D] border-[#8FAFD6]';
  if (status === 'DEMO') return 'bg-[#FFF4DF] text-[#8F5F00] border-[#E0B96C]';
  if (status === 'ERROR') return 'bg-[#FCEAEA] text-[#A8201A] border-[#E08E89]';
  return 'bg-[#EFEFEF] text-[#525252] border-[#C8C8C8]';
}

export const PdfExportToolbarControl: React.FC<PdfExportToolbarControlProps> = ({
  closeSignal = 0,
  onBeforeOpen,
}) => {
  const {
    connections,
    agents,
    approvals,
    reports,
    selectedReportId,
    executionHistory,
    selectedExecutionId,
    activeExecution,
    products,
    suppliers,
    supplierOffers,
    complianceDocs,
    marketInsights,
    salesRecords,
    tenders,
    tasks,
    knowledgeUser,
  } = useCommander();

  const { activeModuleDef, activeSectionDef } = useNavigation();

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<ModuleScopeFilter>('ALL');
  const [exportingId, setExportingId] = useState<ModuleId | null>(null);
  const [watermarkExpanded, setWatermarkExpanded] = useState(false);
  const [watermarkConfig, setWatermarkConfig] = useState<PdfWatermarkConfig>(() =>
    loadPdfWatermarkConfig()
  );
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return subscribePdfWatermarkConfig(setWatermarkConfig);
  }, []);

  const handleWatermarkChange = useCallback((next: PdfWatermarkConfig) => {
    const saved = savePdfWatermarkConfig(next);
    setWatermarkConfig(saved);
  }, []);

  // Close if another top-bar dropdown opened
  useEffect(() => {
    if (closeSignal > 0) {
      setOpen(false);
    }
  }, [closeSignal]);

  // Escape & outside click handling
  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    const handleMouseDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('mousedown', handleMouseDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('mousedown', handleMouseDown);
    };
  }, [open]);

  // Focus search field after opening popover
  useEffect(() => {
    if (open) {
      const id = window.setTimeout(() => {
        searchInputRef.current?.focus();
      }, 20);
      return () => window.clearTimeout(id);
    }
  }, [open]);

  const counts = useMemo(() => {
    const activeCount = MODULE_REGISTRY.filter((m) => m.status !== 'PLANNED').length;
    const plannedCount = MODULE_REGISTRY.length - activeCount;
    return {
      all: MODULE_REGISTRY.length,
      active: activeCount,
      planned: plannedCount,
    };
  }, []);

  const filteredModules = useMemo(() => {
    const qNorm = normalizePl(query);

    return MODULE_REGISTRY.filter((mod) => {
      if (scope === 'ACTIVE' && mod.status === 'PLANNED') return false;
      if (scope === 'PLANNED' && mod.status !== 'PLANNED') return false;
      if (!qNorm) return true;

      const sectionLabel = NAV_SECTION_BY_ID[mod.category]?.label ?? '';
      const haystack = normalizePl(
        `${mod.label} ${sectionLabel} ${mod.description} ${mod.keywords.join(' ')} ${mod.id}`
      );
      return haystack.includes(qNorm);
    });
  }, [query, scope]);

  const buildSnapshot = useCallback(
    (): ModulePdfExportInput => ({
      connections,
      agents,
      approvals,
      reports,
      selectedReportId,
      executionHistory,
      selectedExecutionId,
      activeExecution: {
        executionId: activeExecution.executionId,
        command: activeExecution.command,
        intent: activeExecution.intent,
        status: activeExecution.status,
        assignedAgents: activeExecution.assignedAgents,
        orchestratorLogs: activeExecution.orchestratorLogs,
        timeline: activeExecution.timeline,
      },
      products,
      suppliers,
      supplierOffers,
      complianceDocs,
      marketInsights,
      salesRecords,
      tenders,
      tasks,
      knowledgeUser,
    }),
    [
      connections,
      agents,
      approvals,
      reports,
      selectedReportId,
      executionHistory,
      selectedExecutionId,
      activeExecution,
      products,
      suppliers,
      supplierOffers,
      complianceDocs,
      marketInsights,
      salesRecords,
      tenders,
      tasks,
      knowledgeUser,
    ]
  );

  const handleExport = useCallback(
    async (moduleId: ModuleId) => {
      if (exportingId !== null) return;
      setExportingId(moduleId);
      setFeedback(null);

      try {
        const { exportModuleToPdf } = await import('../../services/pdfReportService');
        const fileName = await exportModuleToPdf(moduleId, buildSnapshot(), watermarkConfig);
        const targetDef = MODULE_BY_ID[moduleId] ?? activeModuleDef;
        setFeedback({
          type: 'success',
          message: `Wygenerowano PDF dla „${targetDef.label}”: ${fileName}`,
        });
      } catch (err) {
        const message =
          err instanceof Error && err.message
            ? err.message
            : 'Nie udało się wygenerować raportu PDF.';
        setFeedback({
          type: 'error',
          message,
        });
      } finally {
        setExportingId(null);
      }
    },
    [exportingId, buildSnapshot, activeModuleDef, watermarkConfig]
  );

  const toggleMenu = () => {
    setOpen((prev) => {
      const next = !prev;
      if (next) {
        onBeforeOpen?.();
      }
      return next;
    });
  };

  const isBusy = exportingId !== null;
  const ActiveIcon = activeModuleDef.icon;

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        ref={triggerRef}
        type="button"
        onClick={toggleMenu}
        className="win95-btn px-2 py-1 min-h-[34px] sm:min-h-[28px] sm:h-[28px] text-[11px] whitespace-nowrap shrink-0"
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={`Eksportuj wybrany moduł lub bieżący widok (${activeModuleDef.label}) do raportu PDF`}
        title={`Eksportuj do raportu PDF (${activeModuleDef.label} lub inny moduł)`}
      >
        {isBusy ? (
          <Loader2 className="w-3.5 h-3.5 text-[#1B365D] animate-spin" aria-hidden="true" />
        ) : (
          <FileDown className="w-3.5 h-3.5 text-[#1B365D]" aria-hidden="true" />
        )}
        <span className="hidden xl:inline font-semibold">
          {isBusy ? 'Generowanie...' : 'Eksport PDF'}
        </span>
        <span className="hidden md:inline xl:hidden font-semibold">
          {isBusy ? '...' : 'PDF'}
        </span>
        <ChevronDown className="w-3 h-3 text-[#525252]" aria-hidden="true" />
      </button>

      {open && (
        <div
          role="dialog"
          aria-modal="false"
          aria-label="Eksport wybranego modułu lub widoku do raportu PDF"
          className="fixed inset-x-2 top-[46px] sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-1 sm:w-96 win95-window z-50"
        >
          {/* Win95 Blue Titlebar */}
          <div className="win95-titlebar px-2.5 py-1 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <FileDown className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="text-xs font-bold tracking-wide truncate">
                EKSPORT DO RAPORTU PDF
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                triggerRef.current?.focus();
              }}
              className="p-0.5 hover:bg-[#0C1B33] text-white cursor-pointer shrink-0"
              aria-label="Zamknij panel eksportu PDF"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="bg-[#F0F0F0] p-2.5 space-y-2.5 max-h-[calc(100dvh-6.5rem)] sm:max-h-[82vh] overflow-y-auto">
            {/* Quick export for active view */}
            <div className="win95-raised bg-[#E8E8E8] p-2 space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-[10px]">
                <span className="font-mono font-bold uppercase text-[#404040]">
                  Aktywny widok ({activeSectionDef.label})
                </span>
                <span
                  className={`px-1 py-0.2 border rounded-[2px] font-mono text-[9px] font-bold ${statusPillClasses(
                    activeModuleDef.status
                  )}`}
                >
                  {MODULE_STATUS_SHORT_PL[activeModuleDef.status]}
                </span>
              </div>

              <button
                type="button"
                disabled={isBusy}
                onClick={() => handleExport(activeModuleDef.id)}
                className="win95-btn-lime w-full px-2.5 py-1.5 text-xs font-bold flex items-center justify-between gap-2 disabled:opacity-60"
              >
                <span className="flex items-center gap-1.5 min-w-0 truncate">
                  {exportingId === activeModuleDef.id ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
                  ) : (
                    <ActiveIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  )}
                  <span className="truncate">Eksportuj: {activeModuleDef.label}</span>
                </span>
                <span className="font-mono text-[10px] px-1 py-0.2 bg-white/70 border border-[#1B365D]/30 rounded-[2px] shrink-0">
                  PDF A4
                </span>
              </button>
            </div>

            {/* Watermark configuration bar & collapsible panel */}
            <div className="space-y-1.5">
              <div className="win95-raised bg-[#E8E8E8] px-2 py-1.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0 text-[11px]">
                  <Stamp className="w-3.5 h-3.5 text-[#1B365D] shrink-0" aria-hidden="true" />
                  <span className="font-semibold text-[#202020] shrink-0">Znak wodny:</span>
                  <span className="font-mono text-[10px] text-[#1B365D] truncate">
                    {watermarkConfig.enabled
                      ? formatWatermarkText(watermarkConfig).replace(/\n/g, ' · ') || 'Brak tekstu'
                      : 'Wyłączony'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setWatermarkExpanded((v) => !v)}
                  aria-expanded={watermarkExpanded}
                  className="win95-btn px-2 py-0.5 text-[10px] shrink-0"
                >
                  <SlidersHorizontal className="w-3 h-3" aria-hidden="true" />
                  <span>{watermarkExpanded ? 'Ukryj' : 'Konfiguruj'}</span>
                  {watermarkExpanded ? (
                    <ChevronUp className="w-3 h-3" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="w-3 h-3" aria-hidden="true" />
                  )}
                </button>
              </div>

              {watermarkExpanded && (
                <PdfWatermarkConfigPanel
                  config={watermarkConfig}
                  onChange={handleWatermarkChange}
                  compact
                />
              )}
            </div>

            {/* Export feedback */}
            {feedback && (
              <div
                role="status"
                className={`p-2 text-[11px] border flex items-start gap-1.5 ${
                  feedback.type === 'success'
                    ? 'bg-[#EEF8EE] border-[#5CA464] text-[#155724]'
                    : 'bg-[#FDECEC] border-[#C83B35] text-[#8E1E19]'
                }`}
              >
                {feedback.type === 'success' ? (
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                ) : (
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                )}
                <span className="break-all leading-snug">{feedback.message}</span>
              </div>
            )}

            {/* Module search & scope filter */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[10px] font-bold uppercase text-[#404040] font-mono">
                <span>Wybierz dowolny moduł ({filteredModules.length})</span>
              </div>

              <div className="win95-sunken bg-white flex items-center px-2 py-1 gap-1.5">
                <Search className="w-3.5 h-3.5 text-[#525252] shrink-0" aria-hidden="true" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Szukaj modułu lub widoku do PDF..."
                  aria-label="Filtruj moduły do eksportu PDF"
                  className="w-full bg-transparent text-xs text-[#202020] placeholder-[#707070] focus:outline-none"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    aria-label="Wyczyść filtr modułów"
                    className="text-[#525252] hover:text-[#202020] cursor-pointer"
                  >
                    <X className="w-3 h-3" aria-hidden="true" />
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1">
                {(
                  [
                    { id: 'ALL', label: `Wszystkie (${counts.all})` },
                    { id: 'ACTIVE', label: `Aktywne (${counts.active})` },
                    { id: 'PLANNED', label: `Planowane (${counts.planned})` },
                  ] as const
                ).map((tab) => {
                  const selected = scope === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setScope(tab.id)}
                      className={`px-2 py-0.5 text-[10px] font-mono border cursor-pointer transition-colors ${
                        selected
                          ? 'bg-[#1B365D] text-white border-[#0C1B33] font-bold'
                          : 'bg-[#E4E4E4] text-[#303030] border-[#B8B8B8] hover:bg-[#DCDCDC]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              {/* Module list */}
              <div className="win95-sunken bg-white max-h-60 overflow-y-auto divide-y divide-[#EAEAEA]">
                {filteredModules.length === 0 ? (
                  <div className="p-3 text-center text-xs text-[#525252]">
                    Brak modułów spełniających kryteria wyszukiwania.
                  </div>
                ) : (
                  filteredModules.map((mod) => {
                    const Icon = mod.icon;
                    const sec = NAV_SECTION_BY_ID[mod.category];
                    const isCurrent = mod.id === activeModuleDef.id;
                    const isExportingThis = exportingId === mod.id;

                    return (
                      <button
                        key={mod.id}
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleExport(mod.id)}
                        className={`w-full text-left px-2.5 py-1.5 flex items-center justify-between gap-2 transition-colors cursor-pointer disabled:opacity-60 ${
                          isCurrent ? 'bg-[#EDF3FB] hover:bg-[#E1ECFA]' : 'hover:bg-[#F5F7FA]'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          {isExportingThis ? (
                            <Loader2
                              className="w-3.5 h-3.5 text-[#1B365D] animate-spin shrink-0"
                              aria-hidden="true"
                            />
                          ) : (
                            <Icon
                              className="w-3.5 h-3.5 text-[#1B365D] shrink-0"
                              aria-hidden="true"
                            />
                          )}
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs font-semibold text-[#202020] truncate">
                                {mod.label}
                              </span>
                              {isCurrent && (
                                <span className="text-[9px] font-mono font-bold text-[#1B365D] bg-[#DCE8F8] px-1 rounded-[2px] shrink-0">
                                  AKTYWNY
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] font-mono text-[#606060] truncate">
                              {sec ? `${String(sec.order).padStart(2, '0')}. ${sec.label}` : mod.category}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <span
                            className={`px-1 py-0.2 border rounded-[2px] font-mono text-[9px] font-bold ${statusPillClasses(
                              mod.status
                            )}`}
                          >
                            {MODULE_STATUS_SHORT_PL[mod.status]}
                          </span>
                          <FileDown className="w-3.5 h-3.5 text-[#1B365D]" aria-hidden="true" />
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
