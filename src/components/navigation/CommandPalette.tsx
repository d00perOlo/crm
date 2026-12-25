import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bot, Clock, CornerDownLeft, FileBarChart2, Search, Terminal, X } from 'lucide-react';
import { MODULE_BY_ID, MODULE_REGISTRY } from '../../config/moduleRegistry';
import { MODULE_STATUS_LABELS_PL, NAV_SECTION_BY_ID } from '../../config/navigation';
import { useCommander } from '../../context/CommanderContext';
import { SAMPLE_COMMANDS } from '../../data/scenarios';
import { useNavigation } from '../../hooks/useNavigation';
import type { ModuleId } from '../../types/milvita';
import {
  PL_AGENT_STATUS_LABELS,
  PL_EXECUTION_STATUS_LABELS,
  PL_VERIFICATION_STATUS_LABELS,
} from '../../utils/labelsPl';

const PALETTE_RECENT_STORAGE_KEY = 'milvita_palette_recent_v2';
const MAX_RECENT_ITEMS = 6;

interface StoredRecentItem {
  kind: 'MODULE' | 'AGENT' | 'REPORT' | 'EXECUTION' | 'COMMAND';
  refId: string;
  label: string;
}

interface PaletteItem {
  id: string;
  recentEntry?: StoredRecentItem;
  section: 'RECENT' | 'MODULES' | 'AGENTS' | 'REPORTS' | 'EXECUTIONS' | 'COMMANDS';
  title: string;
  subtitle?: string;
  statusText?: string;
  statusTone?: 'GREEN' | 'BLUE' | 'AMBER' | 'RED' | 'NEUTRAL';
  hint: string;
  icon: React.ComponentType<{ className?: string }>;
  score?: number;
  onSelect: () => void;
}

function normalizePl(value: string): string {
  return value
    .replace(/ł/g, 'l')
    .replace(/Ł/g, 'l')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function readRecentStorage(): StoredRecentItem[] {
  try {
    const raw = localStorage.getItem(PALETTE_RECENT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (x): x is StoredRecentItem =>
          x &&
          typeof x === 'object' &&
          typeof x.kind === 'string' &&
          typeof x.refId === 'string' &&
          typeof x.label === 'string'
      )
      .slice(0, MAX_RECENT_ITEMS);
  } catch {
    return [];
  }
}

function writeRecentStorage(items: StoredRecentItem[]): void {
  try {
    localStorage.setItem(PALETTE_RECENT_STORAGE_KEY, JSON.stringify(items.slice(0, MAX_RECENT_ITEMS)));
  } catch {
    // Ignore storage quota or private mode errors
  }
}

function statusToneFromAgent(status: string): PaletteItem['statusTone'] {
  if (status === 'WORKING' || status === 'DISPATCHED') return 'BLUE';
  if (status === 'COMPLETED') return 'GREEN';
  if (status === 'WAITING_DATA') return 'AMBER';
  if (status === 'ERROR') return 'RED';
  return 'NEUTRAL';
}

function statusToneFromExec(status: string): PaletteItem['statusTone'] {
  if (status === 'COMPLETED') return 'GREEN';
  if (status === 'RUNNING' || status === 'VALIDATING') return 'BLUE';
  if (status === 'AWAITING_APPROVAL' || status === 'PAUSED') return 'AMBER';
  if (status === 'FAILED') return 'RED';
  return 'NEUTRAL';
}

function statusToneFromModule(status: string): PaletteItem['statusTone'] {
  if (status === 'LIVE') return 'GREEN';
  if (status === 'LOCAL') return 'BLUE';
  if (status === 'DEMO') return 'AMBER';
  if (status === 'ERROR') return 'RED';
  return 'NEUTRAL';
}

function scoreModuleMatch(
  normalizedQuery: string,
  mod: (typeof MODULE_REGISTRY)[number],
  sectionLabel: string
): number {
  if (!normalizedQuery) return 0;
  const labelNorm = normalizePl(mod.label);
  const sectionNorm = normalizePl(sectionLabel);
  const keywordsNorm = mod.keywords.map((k) => normalizePl(k));
  const descNorm = normalizePl(mod.description);
  const idNorm = normalizePl(mod.id);

  if (labelNorm === normalizedQuery) return 120;
  if (keywordsNorm.some((kw) => kw === normalizedQuery)) return 110;
  if (labelNorm.startsWith(normalizedQuery)) return 95;
  if (keywordsNorm.some((kw) => kw.startsWith(normalizedQuery))) return 85;
  if (labelNorm.includes(normalizedQuery)) return 75;
  if (keywordsNorm.some((kw) => kw.includes(normalizedQuery))) return 65;
  if (sectionNorm.includes(normalizedQuery)) return 50;
  if (idNorm.includes(normalizedQuery)) return 40;
  if (descNorm.includes(normalizedQuery)) return 30;
  return 0;
}

interface CommandPaletteProps {
  open: boolean;
  initialQuery?: string;
  onClose: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  initialQuery = '',
  onClose,
}) => {
  const {
    agents,
    reports,
    executionHistory,
    openAgentDetail,
    setSelectedReportId,
    setSelectedExecutionId,
    executeCommand,
    setGlobalSearch,
  } = useCommander();

  const { navigateToModule, recentModuleIds } = useNavigation();

  const [query, setQuery] = useState(initialQuery);
  const [activeIndex, setActiveIndex] = useState(0);
  const [recentStored, setRecentStored] = useState<StoredRecentItem[]>(() => readRecentStorage());

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const optionRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  // Capture focus on open & reset query
  useEffect(() => {
    if (open) {
      previousFocusRef.current = document.activeElement as HTMLElement | null;
      setQuery(initialQuery);
      setActiveIndex(0);
      setRecentStored(readRecentStorage());
      const raf = window.requestAnimationFrame(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      });
      return () => window.cancelAnimationFrame(raf);
    }
    return undefined;
  }, [open, initialQuery]);

  const handleClose = useCallback(() => {
    onClose();
    const prev = previousFocusRef.current;
    if (prev && typeof prev.focus === 'function') {
      window.requestAnimationFrame(() => {
        if (document.contains(prev)) {
          prev.focus();
        }
      });
    }
  }, [onClose]);

  const recordRecent = useCallback((entry?: StoredRecentItem) => {
    if (!entry) return;
    setRecentStored((prev) => {
      const filtered = prev.filter((item) => !(item.kind === entry.kind && item.refId === entry.refId));
      const next = [entry, ...filtered].slice(0, MAX_RECENT_ITEMS);
      writeRecentStorage(next);
      return next;
    });
  }, []);

  const runSelection = useCallback(
    (item: PaletteItem) => {
      recordRecent(item.recentEntry);
      setGlobalSearch('');
      item.onSelect();
      onClose();
    },
    [recordRecent, setGlobalSearch, onClose]
  );

  const buildModuleItem = useCallback(
    (
      mod: (typeof MODULE_REGISTRY)[number],
      section: PaletteItem['section'],
      score?: number
    ): PaletteItem => {
      const parentLabel = NAV_SECTION_BY_ID[mod.category]?.label ?? mod.category;
      return {
        id: `${section}-mod-${mod.id}`,
        section,
        title: mod.label,
        subtitle: `${parentLabel} · ${mod.description}`,
        statusText: MODULE_STATUS_LABELS_PL[mod.status],
        statusTone: statusToneFromModule(mod.status),
        hint: parentLabel,
        icon: mod.icon,
        score,
        recentEntry: { kind: 'MODULE', refId: mod.id, label: mod.label },
        onSelect: () => navigateToModule(mod.id as ModuleId),
      };
    },
    [navigateToModule]
  );

  const normalizedQuery = useMemo(() => normalizePl(query), [query]);
  const trimmedQuery = query.trim();

  const { flatItems, groupedSections, hasStandardMatches } = useMemo(() => {
    const items: PaletteItem[] = [];

    if (!normalizedQuery) {
      // Combine recently visited modules from navigation + recent stored actions
      const seenRecentKeys = new Set<string>();

      recentModuleIds.forEach((modId) => {
        const mod = MODULE_BY_ID[modId];
        if (mod) {
          seenRecentKeys.add(`MODULE:${mod.id}`);
          items.push(buildModuleItem(mod, 'RECENT'));
        }
      });

      recentStored.forEach((rec) => {
        const key = `${rec.kind}:${rec.refId}`;
        if (seenRecentKeys.has(key)) return;
        seenRecentKeys.add(key);

        if (rec.kind === 'MODULE') {
          const mod = MODULE_BY_ID[rec.refId as ModuleId];
          if (mod) items.push(buildModuleItem(mod, 'RECENT'));
        } else if (rec.kind === 'AGENT') {
          const ag = agents.find((a) => a.id === rec.refId);
          if (ag) {
            items.push({
              id: `RECENT-ag-${ag.id}`,
              section: 'RECENT',
              title: ag.name,
              subtitle: ag.specialization,
              statusText: PL_AGENT_STATUS_LABELS[ag.status],
              statusTone: statusToneFromAgent(ag.status),
              hint: ag.code,
              icon: Bot,
              recentEntry: rec,
              onSelect: () => openAgentDetail(ag.id),
            });
          }
        } else if (rec.kind === 'REPORT') {
          const rep = reports.find((r) => r.id === rec.refId);
          if (rep) {
            items.push({
              id: `RECENT-rep-${rep.id}`,
              section: 'RECENT',
              title: rep.title,
              subtitle: `${rep.id} · ${rep.createdAt}`,
              statusText: PL_VERIFICATION_STATUS_LABELS[rep.verificationStatus],
              statusTone: rep.verificationStatus === 'VERIFIED' ? 'GREEN' : 'AMBER',
              hint: 'RAPORT',
              icon: FileBarChart2,
              recentEntry: rec,
              onSelect: () => {
                setSelectedReportId(rep.id);
                navigateToModule('REPORTS');
              },
            });
          }
        } else if (rec.kind === 'EXECUTION') {
          const ex = executionHistory.find((e) => e.id === rec.refId);
          if (ex) {
            items.push({
              id: `RECENT-exe-${ex.id}`,
              section: 'RECENT',
              title: ex.command,
              subtitle: `${ex.id} · ${ex.startedAt}`,
              statusText: PL_EXECUTION_STATUS_LABELS[ex.status],
              statusTone: statusToneFromExec(ex.status),
              hint: 'WYKONANIE',
              icon: Clock,
              recentEntry: rec,
              onSelect: () => {
                setSelectedExecutionId(ex.id);
                navigateToModule('EXECUTION_HISTORY');
              },
            });
          }
        } else if (rec.kind === 'COMMAND') {
          items.push({
            id: `RECENT-cmd-${rec.refId}`,
            section: 'RECENT',
            title: rec.label,
            subtitle: 'Uruchom w Centrum poleceń',
            hint: 'WYKONAJ',
            icon: Terminal,
            recentEntry: rec,
            onSelect: () => {
              navigateToModule('COMMAND_CENTER');
              void executeCommand(rec.label);
            },
          });
        }
      });

      // All 59 centralized modules
      MODULE_REGISTRY.forEach((mod) => {
        items.push(buildModuleItem(mod, 'MODULES'));
      });

      SAMPLE_COMMANDS.forEach((sc) => {
        items.push({
          id: `COMMANDS-sample-${sc.id}`,
          section: 'COMMANDS',
          title: sc.command,
          subtitle: sc.tag,
          hint: 'WYKONAJ',
          icon: Terminal,
          recentEntry: { kind: 'COMMAND', refId: sc.id, label: sc.command },
          onSelect: () => {
            navigateToModule('COMMAND_CENTER');
            void executeCommand(sc.command);
          },
        });
      });

      return {
        flatItems: items,
        groupedSections: groupItems(items),
        hasStandardMatches: true,
      };
    }

    // 1. MODUŁY (scored search across all 59 modules & Polish synonyms)
    const matchedModules: PaletteItem[] = [];
    MODULE_REGISTRY.forEach((mod) => {
      const sectionLabel = NAV_SECTION_BY_ID[mod.category]?.label ?? mod.category;
      const score = scoreModuleMatch(normalizedQuery, mod, sectionLabel);
      if (score > 0) {
        matchedModules.push(buildModuleItem(mod, 'MODULES', score));
      }
    });
    matchedModules.sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
    items.push(...matchedModules);

    // 2. AGENCI
    agents.forEach((ag) => {
      const statusLabel = PL_AGENT_STATUS_LABELS[ag.status];
      const hay = normalizePl(
        `${ag.name} ${ag.code} ${ag.specialization} ${statusLabel} ${ag.currentTask ?? ''}`
      );
      if (hay.includes(normalizedQuery)) {
        items.push({
          id: `AGENTS-${ag.id}`,
          section: 'AGENTS',
          title: ag.name,
          subtitle: ag.currentTask || ag.specialization,
          statusText: statusLabel,
          statusTone: statusToneFromAgent(ag.status),
          hint: ag.code,
          icon: Bot,
          recentEntry: { kind: 'AGENT', refId: ag.id, label: ag.name },
          onSelect: () => openAgentDetail(ag.id),
        });
      }
    });

    // 3. RAPORTY
    reports.forEach((rep) => {
      const verLabel = PL_VERIFICATION_STATUS_LABELS[rep.verificationStatus];
      const hay = normalizePl(`${rep.id} ${rep.title} ${rep.summary} ${rep.sourceCommand} ${verLabel}`);
      if (hay.includes(normalizedQuery)) {
        items.push({
          id: `REPORTS-${rep.id}`,
          section: 'REPORTS',
          title: rep.title,
          subtitle: `${rep.id} · ${rep.createdAt}`,
          statusText: verLabel,
          statusTone:
            rep.verificationStatus === 'VERIFIED'
              ? 'GREEN'
              : rep.verificationStatus === 'CONFLICT_DETECTED'
              ? 'RED'
              : 'AMBER',
          hint: rep.id,
          icon: FileBarChart2,
          recentEntry: { kind: 'REPORT', refId: rep.id, label: rep.title },
          onSelect: () => {
            setSelectedReportId(rep.id);
            navigateToModule('REPORTS');
          },
        });
      }
    });

    // 4. WYKONANIA
    executionHistory.slice(0, 12).forEach((ex) => {
      const stLabel = PL_EXECUTION_STATUS_LABELS[ex.status];
      const hay = normalizePl(`${ex.id} ${ex.command} ${ex.summaryResult} ${ex.intent} ${stLabel}`);
      if (hay.includes(normalizedQuery)) {
        items.push({
          id: `EXECUTIONS-${ex.id}`,
          section: 'EXECUTIONS',
          title: ex.command,
          subtitle: `${ex.id} · ${ex.startedAt}`,
          statusText: stLabel,
          statusTone: statusToneFromExec(ex.status),
          hint: ex.id,
          icon: Clock,
          recentEntry: { kind: 'EXECUTION', refId: ex.id, label: ex.command },
          onSelect: () => {
            setSelectedExecutionId(ex.id);
            navigateToModule('EXECUTION_HISTORY');
          },
        });
      }
    });

    // 5. POLECENIA
    SAMPLE_COMMANDS.forEach((sc) => {
      const hay = normalizePl(`${sc.command} ${sc.tag}`);
      if (hay.includes(normalizedQuery)) {
        items.push({
          id: `COMMANDS-sample-${sc.id}`,
          section: 'COMMANDS',
          title: sc.command,
          subtitle: sc.tag,
          hint: 'WYKONAJ',
          icon: Terminal,
          recentEntry: { kind: 'COMMAND', refId: sc.id, label: sc.command },
          onSelect: () => {
            navigateToModule('COMMAND_CENTER');
            void executeCommand(sc.command);
          },
        });
      }
    });

    const standardMatchesCount = items.length;

    items.push({
      id: 'COMMANDS-custom',
      section: 'COMMANDS',
      title: `Uruchom jako polecenie: „${trimmedQuery}”`,
      subtitle: 'Wyślij bezpośrednio do Orkiestratora i przejdź do Centrum poleceń',
      hint: 'ENTER',
      icon: Terminal,
      recentEntry: {
        kind: 'COMMAND',
        refId: `custom:${normalizePl(trimmedQuery)}`,
        label: trimmedQuery,
      },
      onSelect: () => {
        navigateToModule('COMMAND_CENTER');
        void executeCommand(trimmedQuery);
      },
    });

    return {
      flatItems: items,
      groupedSections: groupItems(items),
      hasStandardMatches: standardMatchesCount > 0,
    };
  }, [
    normalizedQuery,
    trimmedQuery,
    recentModuleIds,
    recentStored,
    agents,
    reports,
    executionHistory,
    buildModuleItem,
    openAgentDetail,
    setSelectedReportId,
    navigateToModule,
    setSelectedExecutionId,
    executeCommand,
  ]);

  useEffect(() => {
    setActiveIndex(0);
  }, [normalizedQuery, open]);

  const safeActiveIndex = flatItems.length === 0 ? -1 : Math.min(activeIndex, flatItems.length - 1);
  const activeItem = safeActiveIndex >= 0 ? flatItems[safeActiveIndex] : undefined;

  useEffect(() => {
    if (!open || !activeItem) return;
    const el = optionRefs.current[activeItem.id];
    if (!el) return;
    const reduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollIntoView({ block: 'nearest', behavior: reduced ? 'auto' : 'smooth' });
  }, [open, activeItem]);

  const handleDialogKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      handleClose();
      return;
    }

    if (e.key === 'Tab') {
      const container = dialogRef.current;
      if (!container) return;
      const focusables = Array.from(
        container.querySelectorAll<HTMLElement>(
          'input:not(:disabled), button:not(:disabled), [tabindex]:not([tabindex="-1"])'
        )
      ).filter((el) => el.offsetParent !== null);

      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
      return;
    }

    if (e.key === 'ArrowDown') {
      if (flatItems.length === 0) return;
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % flatItems.length);
      return;
    }

    if (e.key === 'ArrowUp') {
      if (flatItems.length === 0) return;
      e.preventDefault();
      setActiveIndex((prev) => (prev - 1 + flatItems.length) % flatItems.length);
      return;
    }

    if (e.key === 'Home') {
      if (flatItems.length === 0) return;
      if (document.activeElement === inputRef.current && query.length > 0) return;
      e.preventDefault();
      setActiveIndex(0);
      return;
    }

    if (e.key === 'End') {
      if (flatItems.length === 0) return;
      if (document.activeElement === inputRef.current && query.length > 0) return;
      e.preventDefault();
      setActiveIndex(flatItems.length - 1);
      return;
    }

    if (e.key === 'Enter' && activeItem) {
      const activeEl = document.activeElement;
      const isCloseOrClearBtn =
        activeEl instanceof HTMLButtonElement && activeEl.dataset.paletteAction !== 'option';
      if (isCloseOrClearBtn) return;

      e.preventDefault();
      runSelection(activeItem);
    }
  };

  if (!open) return null;

  const toneBadgeClass = (tone?: PaletteItem['statusTone']) => {
    switch (tone) {
      case 'GREEN':
        return 'bg-[#E6F4EA] text-[#16803C] border-[#16803C]';
      case 'BLUE':
        return 'bg-[#EBF3FA] text-[#1B365D] border-[#3478B8]';
      case 'AMBER':
        return 'bg-[#FDF5E6] text-[#946300] border-[#D99B20]';
      case 'RED':
        return 'bg-[#FBEAEA] text-[#C83B35] border-[#C83B35]';
      default:
        return 'bg-[#F1F5F9] text-[#475569] border-[#CBD5E1]';
    }
  };

  let runningFlatIndex = -1;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 flex items-start justify-center p-1.5 sm:pt-[8vh] sm:px-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="command-palette-title"
        onKeyDown={handleDialogKeyDown}
        className="win95-window w-full sm:max-w-2xl max-h-[92dvh] sm:max-h-[78vh] flex flex-col rounded-[3px]"
      >
        <div className="win95-titlebar px-2.5 py-1.5 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Search className="w-4 h-4 text-[#84CC16] shrink-0" aria-hidden="true" />
            <h2 id="command-palette-title" className="text-xs sm:text-[13px] font-bold tracking-wide truncate">
              WYSZUKIWARKA GLOBALNA — SZUKAJ I URUCHOM
            </h2>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="hidden sm:inline font-mono text-[10px] text-white/80">
              Ctrl+K · / · Esc
            </span>
            <button
              type="button"
              onClick={handleClose}
              aria-label="Zamknij paletę poleceń"
              className="win95-btn px-1.5 py-0.5 text-[10px] text-[#202020]"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="p-2.5 bg-[#E8E8E8] border-b border-[#B8B8B8] shrink-0">
          <div className="win95-sunken bg-white flex items-center gap-2 px-2.5 py-1.5">
            <Search className="w-4 h-4 text-[#1B365D] shrink-0" aria-hidden="true" />
            <input
              ref={inputRef}
              type="text"
              role="combobox"
              aria-expanded="true"
              aria-controls="command-palette-listbox"
              aria-autocomplete="list"
              aria-activedescendant={activeItem ? `palette-opt-${activeItem.id}` : undefined}
              aria-label="Szukaj modułu, synonimu, agenta, raportu lub wpisz polecenie"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setGlobalSearch(e.target.value);
              }}
              placeholder="Szukaj modułu (np. SKU, BOM, Marża, PZP, HACCP, Make, Supabase, CRM)..."
              className="w-full bg-transparent text-xs sm:text-sm text-[#202020] placeholder-[#707070] focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setGlobalSearch('');
                  inputRef.current?.focus();
                }}
                className="win95-btn px-2 py-0.5 text-[10px] font-mono shrink-0"
              >
                WYCZYŚĆ
              </button>
            )}
          </div>
        </div>

        {normalizedQuery && !hasStandardMatches && (
          <div className="px-3 py-2 bg-[#FFFDF5] border-b border-[#D99B20] text-xs text-[#7A5200] font-medium shrink-0">
            Brak wyników. Naciśnij Enter, aby uruchomić jako polecenie.
          </div>
        )}

        <div
          id="command-palette-listbox"
          role="listbox"
          aria-label="Wyniki wyszukiwania globalnego"
          className="flex-1 overflow-y-auto bg-white p-1.5 space-y-2"
        >
          {groupedSections.map((group) => (
            <div key={group.key} className="space-y-0.5">
              <div className="px-2 py-1 bg-[#EFEFEF] border-y border-[#DCDCDC] text-[10px] font-mono font-bold text-[#404040] tracking-wider flex items-center justify-between">
                <span>{group.title}</span>
                <span className="tabular-nums text-[#606060]">{group.items.length}</span>
              </div>

              {group.items.map((item) => {
                runningFlatIndex += 1;
                const idx = runningFlatIndex;
                const isSelected = idx === safeActiveIndex;
                const ItemIcon = item.icon;

                return (
                  <button
                    key={item.id}
                    ref={(el) => {
                      optionRefs.current[item.id] = el;
                    }}
                    id={`palette-opt-${item.id}`}
                    data-palette-action="option"
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => runSelection(item)}
                    className={`w-full text-left px-2 py-2 sm:py-1.5 rounded-[2px] flex items-center justify-between gap-2 text-xs transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#1B365D] text-white'
                        : 'bg-white text-[#202020] hover:bg-[#F2F6FA]'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <div
                        className={`w-6 h-6 rounded-[2px] border flex items-center justify-center shrink-0 ${
                          isSelected
                            ? 'bg-[#122643] border-[#4A74B0] text-[#84CC16]'
                            : 'bg-[#EFEFEF] border-[#C8C8C8] text-[#1B365D]'
                        }`}
                      >
                        <ItemIcon className="w-3.5 h-3.5" aria-hidden="true" />
                      </div>
                      <div className="min-w-0">
                        <div className="font-semibold truncate">{item.title}</div>
                        {item.subtitle && (
                          <div
                            className={`text-[10px] truncate ${
                              isSelected ? 'text-white/80' : 'text-[#525252]'
                            }`}
                          >
                            {item.subtitle}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {item.statusText && (
                        <span
                          className={`hidden min-[420px]:inline-flex px-1.5 py-0.5 text-[10px] font-mono font-bold border rounded-[2px] whitespace-nowrap ${
                            isSelected
                              ? 'bg-[#122643] text-[#84CC16] border-[#4A74B0]'
                              : toneBadgeClass(item.statusTone)
                          }`}
                        >
                          {item.statusText}
                        </span>
                      )}
                      <span
                        className={`px-1.5 py-0.5 text-[10px] font-mono rounded-[2px] border whitespace-nowrap ${
                          isSelected
                            ? 'bg-[#84CC16] text-[#172604] border-[#3F6212] font-bold'
                            : 'bg-[#F0F0F0] text-[#525252] border-[#C8C8C8]'
                        }`}
                      >
                        {item.hint}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          ))}
        </div>

        <div className="px-2.5 py-1.5 bg-[#E8E8E8] border-t border-[#B8B8B8] flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-[#525252] shrink-0">
          <div className="flex items-center gap-3">
            <span>↑/↓ Wybierz</span>
            <span className="inline-flex items-center gap-1">
              <CornerDownLeft className="w-3 h-3" aria-hidden="true" />
              Enter Otwórz / Wykonaj
            </span>
            <span>Esc Zamknij</span>
          </div>
          <span className="text-[#1B365D] font-semibold">
            {MODULE_REGISTRY.length} MODUŁÓW · MILVITA COMMANDER
          </span>
        </div>
      </div>
    </div>
  );
};

const SECTION_TITLES: Record<PaletteItem['section'], string> = {
  RECENT: 'OSTATNIO ODWIEDZANE',
  MODULES: 'MODUŁY SYSTEMU',
  AGENTS: 'AGENCI AI',
  REPORTS: 'RAPORTY',
  EXECUTIONS: 'WYKONANIA',
  COMMANDS: 'POLECENIA',
};

const SECTION_ORDER: PaletteItem['section'][] = [
  'RECENT',
  'MODULES',
  'AGENTS',
  'REPORTS',
  'EXECUTIONS',
  'COMMANDS',
];

function groupItems(items: PaletteItem[]) {
  return SECTION_ORDER.map((key) => ({
    key,
    title: SECTION_TITLES[key],
    items: items.filter((item) => item.section === key),
  })).filter((g) => g.items.length > 0);
}
