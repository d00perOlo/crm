import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  GitBranch,
  PieChart,
  PlusSquare,
  RotateCcw,
  Search,
  User,
  X,
} from 'lucide-react';
import { useCommander } from '../../context/CommanderContext';
import {
  INITIAL_ROADMAP_ITEMS,
  INTEGRATION_LABELS_PL,
  ROADMAP_PHASES,
  ROADMAP_STATUS_LABELS_PL,
  ROADMAP_TOTAL_WEEKS,
  ROADMAP_WEEK_LABELS,
  RoadmapGanttItem,
  RoadmapIntegrationTag,
  RoadmapPhaseId,
  RoadmapTaskStatus,
} from '../../data/roadmapGanttData';
import { ModuleId } from '../../types/milvita';
import { PL_AGENT_NAMES, PL_MODULE_LABELS } from '../../utils/labelsPl';
import { AnimatedNumber } from '../common/AnimatedNumber';
import { Win95PixelIcon } from '../common/Win95PixelIcon';
import { Win95Window } from '../common/Win95Window';

const ROADMAP_STORAGE_KEY = 'milvita_roadmap_gantt_v1';
const PHASE_HEADER_HEIGHT = 34;
const TASK_ROW_HEIGHT = 46;

function foldPolishText(input: string): string {
  return input
    .toLowerCase()
    .replace(/ł/g, 'l')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

type VisibleRow =
  | { kind: 'PHASE'; phaseId: RoadmapPhaseId; tasks: RoadmapGanttItem[] }
  | { kind: 'TASK'; task: RoadmapGanttItem };

interface DragState {
  taskId: string;
  mode: 'MOVE' | 'RESIZE';
  startX: number;
  initialStartWeek: number;
  initialDuration: number;
}

function loadSavedRoadmap(): RoadmapGanttItem[] {
  try {
    const raw = localStorage.getItem(ROADMAP_STORAGE_KEY);
    if (!raw) return INITIAL_ROADMAP_ITEMS;
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed) || parsed.length === 0) return INITIAL_ROADMAP_ITEMS;

    const byId = new Map<string, Partial<RoadmapGanttItem>>();
    for (const entry of parsed) {
      if (entry && typeof entry === 'object' && 'id' in entry && typeof entry.id === 'string') {
        byId.set(entry.id, entry as Partial<RoadmapGanttItem>);
      }
    }

    return INITIAL_ROADMAP_ITEMS.map((base) => {
      const saved = byId.get(base.id);
      if (!saved) return base;
      const startWeek =
        typeof saved.startWeek === 'number'
          ? Math.max(1, Math.min(ROADMAP_TOTAL_WEEKS, Math.round(saved.startWeek)))
          : base.startWeek;
      const maxDur = ROADMAP_TOTAL_WEEKS - startWeek + 1;
      const durationWeeks = base.isMilestone
        ? 1
        : typeof saved.durationWeeks === 'number'
        ? Math.max(1, Math.min(maxDur, Math.round(saved.durationWeeks)))
        : Math.min(base.durationWeeks, maxDur);
      const progress =
        typeof saved.progress === 'number'
          ? Math.max(0, Math.min(100, Math.round(saved.progress)))
          : base.progress;
      const status: RoadmapTaskStatus =
        saved.status === 'PLANNED' ||
        saved.status === 'IN_PROGRESS' ||
        saved.status === 'BLOCKED' ||
        saved.status === 'DONE'
          ? saved.status
          : base.status;
      return {
        ...base,
        startWeek,
        durationWeeks,
        progress,
        status,
      };
    });
  } catch {
    return INITIAL_ROADMAP_ITEMS;
  }
}

export const RoadmapGanttView: React.FC = () => {
  const { setActiveModule, addTask } = useCommander();

  const [items, setItems] = useState<RoadmapGanttItem[]>(loadSavedRoadmap);
  const [phaseFilter, setPhaseFilter] = useState<'ALL' | RoadmapPhaseId>('ALL');
  const [ownerFilter, setOwnerFilter] = useState<string>('ALL');
  const [integrationFilter, setIntegrationFilter] = useState<'ALL' | RoadmapIntegrationTag>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | RoadmapTaskStatus>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [showDependencies, setShowDependencies] = useState(true);
  const [highlightCritical, setHighlightCritical] = useState(true);
  const [compactScale, setCompactScale] = useState(false);
  const [currentWeek, setCurrentWeek] = useState(1);
  const [collapsedPhases, setCollapsedPhases] = useState<Record<RoadmapPhaseId, boolean>>({
    P0: false,
    P1: false,
    P2: false,
  });
  const [selectedId, setSelectedId] = useState<string>('P0-1');
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [hoveredPhase, setHoveredPhase] = useState<RoadmapPhaseId | null>(null);
  const [chartMode, setChartMode] = useState<'COLUMN' | 'PIE'>('COLUMN');
  const [dragState, setDragState] = useState<DragState | null>(null);
  const [pushedTaskId, setPushedTaskId] = useState<string | null>(null);

  const timelineScrollRef = useRef<HTMLDivElement | null>(null);

  const weekColWidth = compactScale ? 52 : 68;
  const timelineWidth = weekColWidth * ROADMAP_TOTAL_WEEKS;

  useEffect(() => {
    try {
      localStorage.setItem(ROADMAP_STORAGE_KEY, JSON.stringify(items));
    } catch {
      // Ignore storage quota errors
    }
  }, [items]);

  const itemById = useMemo(() => {
    const map = new Map<string, RoadmapGanttItem>();
    for (const item of items) map.set(item.id, item);
    return map;
  }, [items]);

  // Dependency conflict detection (predecessor finishes at week >= successor startWeek, except milestones aligned to same week)
  const conflictMap = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const item of items) {
      const conflicts: string[] = [];
      for (const depId of item.dependsOn) {
        const dep = itemById.get(depId);
        if (!dep) continue;
        const depEndWeek = dep.startWeek + dep.durationWeeks - 1;
        const requiredStart = item.isMilestone ? depEndWeek : depEndWeek + 1;
        if (item.startWeek < requiredStart) {
          conflicts.push(depId);
        }
      }
      if (conflicts.length > 0) {
        map.set(item.id, conflicts);
      }
    }
    return map;
  }, [items, itemById]);

  const ownerOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of items) {
      counts.set(item.ownerLabel, (counts.get(item.ownerLabel) ?? 0) + 1);
    }
    return Array.from(counts.entries()).map(([owner, count]) => ({ owner, count }));
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = foldPolishText(searchQuery.trim());
    return items.filter((item) => {
      if (phaseFilter !== 'ALL' && item.phase !== phaseFilter) return false;
      if (ownerFilter !== 'ALL' && item.ownerLabel !== ownerFilter) return false;
      if (integrationFilter !== 'ALL' && item.integration !== integrationFilter) return false;
      if (statusFilter !== 'ALL' && item.status !== statusFilter) return false;
      if (q) {
        const haystack = foldPolishText(
          [
            item.id,
            item.title,
            item.ownerLabel,
            INTEGRATION_LABELS_PL[item.integration],
            PL_AGENT_NAMES[item.linkedAgent],
            item.currentGap,
            ...item.deliverables,
            ...item.impactedModules.map((m) => PL_MODULE_LABELS[m]),
          ].join(' ')
        );
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [items, phaseFilter, ownerFilter, integrationFilter, statusFilter, searchQuery]);

  const hasActiveFilters =
    phaseFilter !== 'ALL' ||
    ownerFilter !== 'ALL' ||
    integrationFilter !== 'ALL' ||
    statusFilter !== 'ALL' ||
    searchQuery.trim().length > 0;

  // Build visible flat rows (Phase header + Phase tasks) for synchronized left table & right Gantt canvas
  const visibleRows = useMemo<VisibleRow[]>(() => {
    const rows: VisibleRow[] = [];
    for (const phase of ROADMAP_PHASES) {
      const phaseTasks = filteredItems.filter((i) => i.phase === phase.id);
      if (phaseTasks.length === 0) continue;
      rows.push({ kind: 'PHASE', phaseId: phase.id, tasks: phaseTasks });
      if (!collapsedPhases[phase.id]) {
        for (const task of phaseTasks) {
          rows.push({ kind: 'TASK', task });
        }
      }
    }
    return rows;
  }, [filteredItems, collapsedPhases]);

  // Precompute Y center coordinates for SVG dependency arrows
  const rowGeometry = useMemo(() => {
    const yCenterByTaskId = new Map<string, number>();
    let currentY = 0;
    for (const row of visibleRows) {
      if (row.kind === 'PHASE') {
        currentY += PHASE_HEADER_HEIGHT;
      } else {
        yCenterByTaskId.set(row.task.id, currentY + TASK_ROW_HEIGHT / 2);
        currentY += TASK_ROW_HEIGHT;
      }
    }
    return { totalHeight: currentY, yCenterByTaskId };
  }, [visibleRows]);

  const totalProgressPct = useMemo(() => {
    const workItems = items.filter((i) => !i.isMilestone);
    if (workItems.length === 0) return 0;
    const sum = workItems.reduce((acc, i) => acc + i.progress, 0);
    return Math.round(sum / workItems.length);
  }, [items]);

  const stats = useMemo(() => {
    const workItems = items.filter((i) => !i.isMilestone);
    const done = workItems.filter((i) => i.status === 'DONE').length;
    const active = workItems.filter((i) => i.status === 'IN_PROGRESS').length;
    const critical = workItems.filter((i) => i.isCriticalPath).length;
    return {
      total: workItems.length,
      done,
      active,
      critical,
      conflicts: conflictMap.size,
    };
  }, [items, conflictMap]);

  const phaseSummary = useMemo(() => {
    const emptyEntry = {
      count: 0,
      workCount: 0,
      doneCount: 0,
      inProgressCount: 0,
      blockedCount: 0,
      plannedCount: 0,
      progress: 0,
    };
    const result: Record<RoadmapPhaseId, typeof emptyEntry> = {
      P0: { ...emptyEntry },
      P1: { ...emptyEntry },
      P2: { ...emptyEntry },
    };
    for (const p of ROADMAP_PHASES) {
      const workTasks = items.filter((i) => i.phase === p.id && !i.isMilestone);
      const allPhaseTasks = items.filter((i) => i.phase === p.id);
      const avg =
        workTasks.length > 0
          ? Math.round(workTasks.reduce((acc, t) => acc + t.progress, 0) / workTasks.length)
          : 0;
      result[p.id] = {
        count: allPhaseTasks.length,
        workCount: workTasks.length,
        doneCount: workTasks.filter((t) => t.status === 'DONE').length,
        inProgressCount: workTasks.filter((t) => t.status === 'IN_PROGRESS').length,
        blockedCount: workTasks.filter((t) => t.status === 'BLOCKED').length,
        plannedCount: workTasks.filter((t) => t.status === 'PLANNED').length,
        progress: avg,
      };
    }
    return result;
  }, [items]);

  const selectedTask = useMemo(
    () => itemById.get(selectedId) || filteredItems[0] || items[0] || null,
    [itemById, selectedId, filteredItems, items]
  );

  // Pointer drag handler for moving or resizing Gantt bars
  useEffect(() => {
    if (!dragState) return;

    const onPointerMove = (e: PointerEvent) => {
      const deltaPx = e.clientX - dragState.startX;
      const deltaWeeks = Math.round(deltaPx / weekColWidth);

      setItems((prev) =>
        prev.map((item) => {
          if (item.id !== dragState.taskId) return item;
          if (dragState.mode === 'MOVE') {
            const maxStart = ROADMAP_TOTAL_WEEKS - item.durationWeeks + 1;
            const nextStart = Math.max(1, Math.min(maxStart, dragState.initialStartWeek + deltaWeeks));
            return nextStart === item.startWeek ? item : { ...item, startWeek: nextStart };
          } else {
            if (item.isMilestone) return item;
            const maxDur = ROADMAP_TOTAL_WEEKS - item.startWeek + 1;
            const nextDur = Math.max(1, Math.min(maxDur, dragState.initialDuration + deltaWeeks));
            return nextDur === item.durationWeeks ? item : { ...item, durationWeeks: nextDur };
          }
        })
      );
    };

    const onPointerUp = () => {
      setDragState(null);
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }, [dragState, weekColWidth]);

  const updateTask = (taskId: string, patch: Partial<RoadmapGanttItem>) => {
    setItems((prev) =>
      prev.map((item) => {
        if (item.id !== taskId) return item;
        const next = { ...item, ...patch };
        if (next.isMilestone) {
          next.durationWeeks = 1;
        }
        next.startWeek = Math.max(1, Math.min(ROADMAP_TOTAL_WEEKS, next.startWeek));
        const maxDur = ROADMAP_TOTAL_WEEKS - next.startWeek + 1;
        next.durationWeeks = Math.max(1, Math.min(maxDur, next.durationWeeks));
        next.progress = Math.max(0, Math.min(100, next.progress));
        return next;
      })
    );
  };

  const handleStatusChange = (taskId: string, status: RoadmapTaskStatus) => {
    const current = itemById.get(taskId);
    if (!current) return;
    let nextProgress = current.progress;
    if (status === 'DONE') nextProgress = 100;
    else if (status === 'PLANNED' && current.progress === 100) nextProgress = 0;
    else if (status === 'IN_PROGRESS' && current.progress === 0) nextProgress = 25;
    updateTask(taskId, { status, progress: nextProgress });
  };

  const handleProgressChange = (taskId: string, progress: number) => {
    const current = itemById.get(taskId);
    if (!current) return;
    let nextStatus = current.status;
    if (progress === 100) nextStatus = 'DONE';
    else if (progress > 0 && current.status === 'PLANNED') nextStatus = 'IN_PROGRESS';
    else if (progress === 0 && current.status === 'DONE') nextStatus = 'PLANNED';
    updateTask(taskId, { progress, status: nextStatus });
  };

  const alignTaskToDependencies = (taskId: string) => {
    const target = itemById.get(taskId);
    if (!target || target.dependsOn.length === 0) return;
    let minAllowedStart = 1;
    for (const depId of target.dependsOn) {
      const dep = itemById.get(depId);
      if (!dep) continue;
      const depEndWeek = dep.startWeek + dep.durationWeeks - 1;
      const candidate = target.isMilestone ? depEndWeek : depEndWeek + 1;
      if (candidate > minAllowedStart) minAllowedStart = candidate;
    }
    const maxStart = ROADMAP_TOTAL_WEEKS - target.durationWeeks + 1;
    updateTask(taskId, { startWeek: Math.min(maxStart, minAllowedStart) });
  };

  const handlePushToOperationalTasks = (task: RoadmapGanttItem) => {
    const targetModule: ModuleId = task.impactedModules[0] || 'SETTINGS';
    const mappedPriority =
      task.priority === 'KRYTYCZNY'
        ? 'CRITICAL'
        : task.priority === 'WYSOKI'
        ? 'HIGH'
        : 'MEDIUM';
    addTask(
      `[${task.id}] ${task.title} (T${task.startWeek}–T${task.startWeek + task.durationWeeks - 1})`,
      targetModule,
      task.linkedAgent,
      mappedPriority
    );
    setPushedTaskId(task.id);
    window.setTimeout(() => setPushedTaskId(null), 2600);
  };

  const clearFiltersOnly = () => {
    setPhaseFilter('ALL');
    setOwnerFilter('ALL');
    setIntegrationFilter('ALL');
    setStatusFilter('ALL');
    setSearchQuery('');
  };

  const handleResetPlan = () => {
    setItems(INITIAL_ROADMAP_ITEMS);
    setCurrentWeek(1);
    clearFiltersOnly();
  };

  const handleExportJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      currentWeek,
      totalProgressPct,
      phases: ROADMAP_PHASES.map((p) => ({ id: p.id, title: p.title, targetWeeks: p.targetWeeks })),
      tasks: items,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `MILVITA_Plan_Wdrozenia_P0_P2_T${currentWeek}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const togglePhaseCollapse = (phaseId: RoadmapPhaseId) => {
    setCollapsedPhases((prev) => ({ ...prev, [phaseId]: !prev[phaseId] }));
  };

  const activeFocusId = hoveredId || selectedTask?.id || null;

  return (
    <div className="space-y-3">
      {/* KPI Summary Strip */}
      <Win95Window
        title="HARMONOGRAM WDROŻENIA MILVITA OS — FAZY P0 / P1 / P2"
        subtitle="Interaktywny wykres Gantta · 12 tygodni"
        icon={<Win95PixelIcon name="notepad_lines" size={16} />}
        headerRight={
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleExportJson}
              className="win95-btn px-2.5 py-0.5 text-[11px]"
              title="Eksportuj bieżący harmonogram do pliku JSON"
            >
              <Download className="w-3 h-3" />
              <span>Eksport JSON</span>
            </button>
            <button
              type="button"
              onClick={handleResetPlan}
              className="win95-btn px-2.5 py-0.5 text-[11px]"
              title="Przywróć bazowy plan wdrożenia P0–P2"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Resetuj plan</span>
            </button>
          </div>
        }
      >
        <div className="grid grid-cols-2 md:grid-cols-5 gap-2.5 mb-3">
          <div className="win95-sunken p-2.5 bg-white flex flex-col justify-between gap-1.5">
            <div className="text-[10px] font-mono text-[#525252]">POSTĘP CAŁKOWITY</div>
            <div className="flex items-center gap-2">
              <div className="win95-progress-track flex-1 h-[13px]">
                <div className="win95-progress-fill" style={{ width: `${totalProgressPct}%` }} />
              </div>
              <span className="text-sm font-mono font-bold tabular-nums text-[#1B365D]">
                <AnimatedNumber value={totalProgressPct} suffix="%" />
              </span>
            </div>
          </div>

          <div className="win95-sunken p-2.5 bg-white flex flex-col justify-between">
            <div className="text-[10px] font-mono text-[#525252]">ZADANIA (ZAK. / W TOKU)</div>
            <div className="text-sm font-mono font-bold tabular-nums text-[#202020]">
              <AnimatedNumber value={stats.done} /> / <AnimatedNumber value={stats.total} />{' '}
              <span className="text-xs font-normal text-[#3478B8]">
                ({stats.active} aktywne)
              </span>
            </div>
          </div>

          <div className="win95-sunken p-2.5 bg-white flex flex-col justify-between">
            <div className="text-[10px] font-mono text-[#525252]">HORYZONT WDROŻENIA</div>
            <div className="text-sm font-mono font-bold tabular-nums text-[#1B365D]">
              T1 – T{ROADMAP_TOTAL_WEEKS}{' '}
              <span className="text-xs font-normal text-[#525252]">(3 etapy)</span>
            </div>
          </div>

          <div className="win95-sunken p-2.5 bg-white flex flex-col justify-between">
            <div className="text-[10px] font-mono text-[#525252]">ŚCIEŻKA KRYTYCZNA</div>
            <div className="text-sm font-mono font-bold tabular-nums text-[#946300]">
              <AnimatedNumber value={stats.critical} /> zadań kluczowych
            </div>
          </div>

          <div className="win95-sunken p-2.5 bg-white flex flex-col justify-between col-span-2 md:col-span-1">
            <div className="text-[10px] font-mono text-[#525252]">ZALEŻNOŚCI GRAFU</div>
            <div
              className={`text-sm font-mono font-bold tabular-nums ${
                stats.conflicts > 0 ? 'text-[#C83B35]' : 'text-[#16803C]'
              }`}
            >
              {stats.conflicts > 0
                ? `${stats.conflicts} kolizje terminów`
                : 'Zgodne (bez kolizji)'}
            </div>
          </div>
        </div>

        {/* Interactive Timeline Controls */}
        <div className="win95-sunken bg-[#F4F4F4] p-2.5 flex flex-wrap items-center gap-2">
          <select
            value={integrationFilter}
            onChange={(e) => setIntegrationFilter(e.target.value as 'ALL' | RoadmapIntegrationTag)}
            aria-label="Filtr systemu docelowego"
            className="win95-sunken px-2 py-1.5 sm:py-1 text-xs w-full sm:w-auto min-w-0"
          >
            <option value="ALL">Wszystkie systemy</option>
            {(Object.keys(INTEGRATION_LABELS_PL) as RoadmapIntegrationTag[]).map((key) => (
              <option key={key} value={key}>
                {INTEGRATION_LABELS_PL[key]}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'ALL' | RoadmapTaskStatus)}
            aria-label="Filtr statusu zadania"
            className="win95-sunken px-2 py-1.5 sm:py-1 text-xs w-full sm:w-auto min-w-0"
          >
            <option value="ALL">Wszystkie statusy</option>
            {(Object.keys(ROADMAP_STATUS_LABELS_PL) as RoadmapTaskStatus[]).map((st) => (
              <option key={st} value={st}>
                {ROADMAP_STATUS_LABELS_PL[st]}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setShowDependencies((v) => !v)}
            aria-pressed={showDependencies}
            className={`px-2.5 py-1.5 sm:py-1 text-[11px] font-semibold rounded-[2px] border inline-flex items-center gap-1 cursor-pointer whitespace-nowrap ${
              showDependencies
                ? 'bg-[#EBF3FA] text-[#1B365D] border-[#3478B8]'
                : 'bg-[#E6E6E6] text-[#404040] border-[#808080]'
            }`}
          >
            <GitBranch className="w-3 h-3" />
            <span>Zależności</span>
          </button>

          <button
            type="button"
            onClick={() => setHighlightCritical((v) => !v)}
            aria-pressed={highlightCritical}
            className={`px-2.5 py-1.5 sm:py-1 text-[11px] font-semibold rounded-[2px] border cursor-pointer whitespace-nowrap ${
              highlightCritical
                ? 'bg-[#FDF5E6] text-[#946300] border-[#D99B20]'
                : 'bg-[#E6E6E6] text-[#404040] border-[#808080]'
            }`}
          >
            Ścieżka krytyczna
          </button>

          <button
            type="button"
            onClick={() => setCompactScale((v) => !v)}
            className="win95-btn px-2.5 py-1.5 sm:py-1 text-[11px] whitespace-nowrap"
          >
            <span>{compactScale ? 'Skala: Kompakt' : 'Skala: Szeroka'}</span>
          </button>

          <div className="flex items-center gap-1.5 text-xs w-full sm:w-auto sm:ml-auto">
            <label
              htmlFor="roadmap-current-week"
              className="font-mono text-[11px] text-[#404040] whitespace-nowrap shrink-0"
            >
              Tydzień:
            </label>
            <select
              id="roadmap-current-week"
              value={currentWeek}
              onChange={(e) => setCurrentWeek(Number(e.target.value))}
              className="win95-sunken px-2 py-1.5 sm:py-1 text-[11px] font-mono font-bold text-[#1B365D] flex-1 sm:flex-initial min-w-0"
            >
              {ROADMAP_WEEK_LABELS.map((w) => (
                <option key={w.week} value={w.week}>
                  {w.short} ({w.sprint})
                </option>
              ))}
            </select>
          </div>
        </div>
      </Win95Window>

      {/* Wykres kolumnowy / kołowy zaawansowania faz P0, P1, P2 */}
      <Win95Window
        title="ZAAWANSOWANIE FAZ WDROŻENIA — WYKRES P0 / P1 / P2"
        subtitle="Procent realizacji zadań roboczych na żywo · kliknij fazę, aby przefiltrować Gantta"
        icon={<Win95PixelIcon name="doc_chart" size={16} />}
        headerRight={
          <div className="flex items-center gap-1" role="group" aria-label="Typ wykresu zaawansowania faz">
            <button
              type="button"
              onClick={() => setChartMode('COLUMN')}
              aria-pressed={chartMode === 'COLUMN'}
              className={`px-2 py-0.5 text-[11px] font-semibold rounded-[2px] border inline-flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                chartMode === 'COLUMN'
                  ? 'bg-[#84CC16] text-[#0F1F05] border-[#172604]'
                  : 'bg-[#E6E6E6] text-[#202020] border-[#808080] hover:bg-white'
              }`}
            >
              <BarChart3 className="w-3 h-3" />
              <span>Kolumnowy</span>
            </button>
            <button
              type="button"
              onClick={() => setChartMode('PIE')}
              aria-pressed={chartMode === 'PIE'}
              className={`px-2 py-0.5 text-[11px] font-semibold rounded-[2px] border inline-flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                chartMode === 'PIE'
                  ? 'bg-[#84CC16] text-[#0F1F05] border-[#172604]'
                  : 'bg-[#E6E6E6] text-[#202020] border-[#808080] hover:bg-white'
              }`}
            >
              <PieChart className="w-3 h-3" />
              <span>Kołowy</span>
            </button>
          </div>
        }
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch">
          {/* Interactive SVG Chart Area */}
          <div className="lg:col-span-7 win95-sunken bg-white p-3 flex flex-col justify-between">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2 text-[11px] font-mono text-[#525252]">
              <span>
                {chartMode === 'COLUMN'
                  ? 'WYKRES KOLUMNOWY (% UKOŃCZENIA FAZY, SKALA 0–100%)'
                  : 'WYKRES KOŁOWY (% ZAANGAŻOWANIA I REALIZACJI FAZ P0–P2)'}
              </span>
              <span className="tabular-nums text-[#1B365D] font-semibold">
                Średnia planu: {totalProgressPct}%
              </span>
            </div>

            {chartMode === 'COLUMN' ? (
              <div className="w-full overflow-x-auto">
                <svg
                  viewBox="0 0 540 220"
                  className="w-full h-auto min-w-[340px] max-h-[235px] select-none"
                  role="img"
                  aria-label={`Wykres kolumnowy zaawansowania faz: P0 ${phaseSummary.P0.progress}%, P1 ${phaseSummary.P1.progress}%, P2 ${phaseSummary.P2.progress}%`}
                >
                  {/* Plot geometry: x=[54..516], yTop=24, yBottom=168 (height=144) */}
                  {[0, 25, 50, 75, 100].map((tick) => {
                    const y = 168 - (tick / 100) * 144;
                    return (
                      <g key={tick}>
                        <line
                          x1={54}
                          y1={y}
                          x2={516}
                          y2={y}
                          stroke={tick === 0 ? '#808080' : '#E2E8F0'}
                          strokeWidth={tick === 0 ? 1.5 : 1}
                          strokeDasharray={tick === 0 || tick === 100 ? undefined : '3 3'}
                        />
                        <text
                          x={46}
                          y={y + 3.5}
                          textAnchor="end"
                          fill="#525252"
                          fontSize={10}
                          fontFamily="IBM Plex Mono, monospace"
                        >
                          {tick}%
                        </text>
                      </g>
                    );
                  })}

                  {/* Plan average reference line */}
                  {totalProgressPct > 0 && (
                    <g>
                      {(() => {
                        const avgY = 168 - (totalProgressPct / 100) * 144;
                        return (
                          <>
                            <line
                              x1={54}
                              y1={avgY}
                              x2={516}
                              y2={avgY}
                              stroke="#16803C"
                              strokeWidth={1.25}
                              strokeDasharray="5 3"
                            />
                            <text
                              x={514}
                              y={Math.max(12, avgY - 4)}
                              textAnchor="end"
                              fill="#16803C"
                              fontSize={9.5}
                              fontWeight="700"
                              fontFamily="IBM Plex Mono, monospace"
                            >
                              ŚR. {totalProgressPct}%
                            </text>
                          </>
                        );
                      })()}
                    </g>
                  )}

                  {/* Phase Columns */}
                  {ROADMAP_PHASES.map((phase, idx) => {
                    const summary = phaseSummary[phase.id];
                    const centerX = 132 + idx * 148;
                    const barWidth = 72;
                    const barX = centerX - barWidth / 2;
                    const maxBarHeight = 144;
                    const filledHeight = (summary.progress / 100) * maxBarHeight;
                    const filledY = 168 - filledHeight;
                    const isSelected = phaseFilter === phase.id;
                    const isHovered = hoveredPhase === phase.id;
                    const shortTitle =
                      phase.id === 'P0'
                        ? 'P0 · Fundament'
                        : phase.id === 'P1'
                        ? 'P1 · AI / Make / Shopify'
                        : 'P2 · Gmail / QA';

                    return (
                      <g
                        key={phase.id}
                        role="button"
                        tabIndex={0}
                        aria-label={`Filtruj fazę ${phase.code}: postęp ${summary.progress} procent (${summary.doneCount} z ${summary.workCount} zadań ukończonych)`}
                        aria-pressed={isSelected}
                        onClick={() =>
                          setPhaseFilter((prev) => (prev === phase.id ? 'ALL' : phase.id))
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setPhaseFilter((prev) => (prev === phase.id ? 'ALL' : phase.id));
                          }
                        }}
                        onMouseEnter={() => setHoveredPhase(phase.id)}
                        onMouseLeave={() => setHoveredPhase(null)}
                        className="cursor-pointer outline-none"
                      >
                        <title>
                          {`${phase.code}: ${summary.progress}% (${summary.doneCount}/${summary.workCount} ukończonych, ${phase.targetWeeks})`}
                        </title>

                        {/* 100% Target Scope Column Track */}
                        <rect
                          x={barX}
                          y={24}
                          width={barWidth}
                          height={maxBarHeight}
                          fill={isSelected ? '#EBF3FA' : isHovered ? '#F1F5F9' : '#F8FAFC'}
                          stroke={isSelected ? '#1B365D' : isHovered ? '#64748B' : '#CBD5E1'}
                          strokeWidth={isSelected ? 2 : 1}
                        />

                        {/* Filled Progress Column */}
                        {summary.progress > 0 ? (
                          <>
                            <rect
                              x={barX + 1}
                              y={filledY}
                              width={barWidth - 2}
                              height={Math.max(3, filledHeight)}
                              fill={phase.barColor}
                              className="transition-all duration-200 motion-reduce:transition-none"
                            />
                            {/* Lime completion top accent strip */}
                            <rect
                              x={barX + 1}
                              y={filledY}
                              width={barWidth - 2}
                              height={Math.min(4, Math.max(2, filledHeight))}
                              fill="#84CC16"
                            />
                          </>
                        ) : (
                          <rect
                            x={barX + 1}
                            y={165}
                            width={barWidth - 2}
                            height={3}
                            fill="#CBD5E1"
                          />
                        )}

                        {/* Percentage Value Label */}
                        <text
                          x={centerX}
                          y={Math.max(15, summary.progress >= 88 ? filledY + 18 : filledY - 7)}
                          textAnchor="middle"
                          fill={summary.progress >= 88 ? '#FFFFFF' : '#1B365D'}
                          fontSize={13}
                          fontWeight="700"
                          fontFamily="IBM Plex Mono, monospace"
                        >
                          {summary.progress}%
                        </text>

                        {/* X-axis Label & Subcaption */}
                        <text
                          x={centerX}
                          y={186}
                          textAnchor="middle"
                          fill={isSelected ? '#1B365D' : '#202020'}
                          fontSize={11}
                          fontWeight="700"
                          fontFamily="Public Sans, sans-serif"
                        >
                          {shortTitle}
                        </text>
                        <text
                          x={centerX}
                          y={201}
                          textAnchor="middle"
                          fill="#525252"
                          fontSize={9.5}
                          fontFamily="IBM Plex Mono, monospace"
                        >
                          {`${phase.targetWeeks} · ${summary.doneCount}/${summary.workCount} zad.`}
                        </text>

                        {/* Selection underline */}
                        {isSelected && (
                          <rect
                            x={barX}
                            y={208}
                            width={barWidth}
                            height={3}
                            fill="#84CC16"
                            stroke="#1B365D"
                            strokeWidth={0.5}
                          />
                        )}
                      </g>
                    );
                  })}
                </svg>
              </div>
            ) : (
              /* Pie Chart View: 3 interactive proportional pie charts (0–100% per phase) */
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 py-1">
                {ROADMAP_PHASES.map((phase) => {
                  const summary = phaseSummary[phase.id];
                  const isSelected = phaseFilter === phase.id;
                  const isHovered = hoveredPhase === phase.id;
                  const radius = 38;
                  const circumference = 2 * Math.PI * radius;
                  const dashOffset = circumference * (1 - summary.progress / 100);
                  const shortTitle =
                    phase.id === 'P0'
                      ? 'P0 · Fundament'
                      : phase.id === 'P1'
                      ? 'P1 · AI / Make / Shopify'
                      : 'P2 · Gmail / QA';

                  return (
                    <button
                      key={phase.id}
                      type="button"
                      onClick={() =>
                        setPhaseFilter((prev) => (prev === phase.id ? 'ALL' : phase.id))
                      }
                      onMouseEnter={() => setHoveredPhase(phase.id)}
                      onMouseLeave={() => setHoveredPhase(null)}
                      aria-pressed={isSelected}
                      className={`p-2.5 border text-center flex flex-col items-center justify-between gap-1.5 cursor-pointer transition-colors motion-reduce:transition-none ${
                        isSelected
                          ? 'bg-[#EBF3FA] border-[#1B365D] ring-1 ring-[#1B365D]'
                          : isHovered
                          ? 'bg-[#F8FAFC] border-[#64748B]'
                          : 'bg-[#FAFAFA] border-[#D4D4D4]'
                      }`}
                    >
                      <span className="text-[11px] font-bold text-[#1B365D] leading-tight">
                        {shortTitle}
                      </span>

                      <svg
                        viewBox="0 0 100 100"
                        className="w-[104px] h-[104px] select-none"
                        role="img"
                        aria-label={`Wykres kołowy ${phase.code}: ${summary.progress}% zaawansowania`}
                      >
                        <title>
                          {`${phase.code}: ${summary.progress}% (${summary.doneCount}/${summary.workCount} ukończonych)`}
                        </title>
                        {/* Outer pie background track (100% scope) */}
                        <circle
                          cx={50}
                          cy={50}
                          r={radius}
                          fill="#FFFFFF"
                          stroke="#E2E8F0"
                          strokeWidth={14}
                        />
                        {/* Filled pie arc (rotated to start at 12 o'clock) */}
                        {summary.progress > 0 && (
                          <circle
                            cx={50}
                            cy={50}
                            r={radius}
                            fill="none"
                            stroke={phase.barColor}
                            strokeWidth={14}
                            strokeDasharray={circumference}
                            strokeDashoffset={dashOffset}
                            transform="rotate(-90 50 50)"
                            className="transition-all duration-300 motion-reduce:transition-none"
                          />
                        )}
                        {/* Subtle inner border */}
                        <circle
                          cx={50}
                          cy={50}
                          r={31}
                          fill="#FFFFFF"
                          stroke="#CBD5E1"
                          strokeWidth={1}
                        />
                        {/* Center Percentage */}
                        <text
                          x={50}
                          y={50}
                          textAnchor="middle"
                          dominantBaseline="central"
                          fill="#1B365D"
                          fontSize={16}
                          fontWeight="700"
                          fontFamily="IBM Plex Mono, monospace"
                        >
                          {summary.progress}%
                        </text>
                      </svg>

                      <div className="text-[10px] font-mono text-[#525252] tabular-nums leading-snug">
                        <div>{phase.targetWeeks}</div>
                        <div className="text-[#202020] font-semibold">
                          {summary.doneCount}/{summary.workCount} ukończone
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Interactive Phase Breakdown Table / Legend */}
          <div className="lg:col-span-5 win95-sunken bg-[#F4F6F9] p-2.5 flex flex-col justify-between gap-2">
            <div className="flex items-center justify-between gap-2 border-b border-[#D6DCE5] pb-1.5">
              <span className="text-[11px] font-mono font-bold text-[#1B365D]">
                ZESTAWIENIE POSTĘPU FAZ
              </span>
              {phaseFilter !== 'ALL' && (
                <button
                  type="button"
                  onClick={() => setPhaseFilter('ALL')}
                  className="win95-btn px-2 py-0.5 text-[10px]"
                >
                  Pokaż wszystkie
                </button>
              )}
            </div>

            <div className="space-y-1.5">
              {ROADMAP_PHASES.map((phase) => {
                const summary = phaseSummary[phase.id];
                const isSelected = phaseFilter === phase.id;
                return (
                  <button
                    key={phase.id}
                    type="button"
                    onClick={() =>
                      setPhaseFilter((prev) => (prev === phase.id ? 'ALL' : phase.id))
                    }
                    onMouseEnter={() => setHoveredPhase(phase.id)}
                    onMouseLeave={() => setHoveredPhase(null)}
                    aria-pressed={isSelected}
                    className={`w-full text-left p-2 border cursor-pointer transition-colors motion-reduce:transition-none ${
                      isSelected
                        ? 'bg-[#EBF3FA] border-[#1B365D]'
                        : 'bg-white border-[#D4D4D4] hover:border-[#808080]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className="w-2.5 h-2.5 shrink-0 border border-black/20"
                          style={{ backgroundColor: phase.barColor }}
                          aria-hidden="true"
                        />
                        <span className="text-xs font-bold text-[#202020] truncate">
                          {phase.code} · {phase.targetWeeks}
                        </span>
                      </div>
                      <span className="text-xs font-mono font-bold tabular-nums text-[#1B365D] shrink-0">
                        <AnimatedNumber value={summary.progress} suffix="%" />
                      </span>
                    </div>

                    <div className="win95-progress-track h-[9px] mb-1.5">
                      <div
                        className="h-full transition-all duration-200 motion-reduce:transition-none"
                        style={{
                          width: `${summary.progress}%`,
                          backgroundColor: phase.barColor,
                        }}
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[10px] font-mono text-[#525252] tabular-nums">
                      <span>Ukończone: {summary.doneCount}/{summary.workCount}</span>
                      <span>· W toku: {summary.inProgressCount}</span>
                      <span>· Plan: {summary.plannedCount}</span>
                      {summary.blockedCount > 0 && (
                        <span className="text-[#C83B35] font-bold">
                          · Blokady: {summary.blockedCount}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="pt-1.5 border-t border-[#D6DCE5] flex flex-wrap items-center justify-between gap-1.5 text-[10px] font-mono text-[#404040] tabular-nums">
              <span>Wskazówka: kliknij fazę, aby przefiltrować Gantta</span>
              <span className="font-bold text-[#16803C]">
                Razem: {stats.done}/{stats.total} ({totalProgressPct}%)
              </span>
            </div>
          </div>
        </div>
      </Win95Window>

      {/* Main Split Gantt Chart Window */}
      <Win95Window
        title="INTERAKTYWNY WYKRES GANTTA"
        subtitle="Przeciągaj paski lub kliknij zadanie, aby zmienić terminy i postęp"
        icon={<Win95PixelIcon name="calendar_12" size={16} />}
        headerRight={
          <div className="flex flex-wrap items-center gap-3 text-[10px] font-mono text-[#E6EDF3]">
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 bg-[#1B365D] border border-white/60 inline-block" />
              P0 Fundament
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 bg-[#2C5E8F] border border-white/60 inline-block" />
              P1 AI & Make
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 bg-[#8B6212] border border-white/60 inline-block" />
              P2 Gmail & QA
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 bg-[#84CC16] border border-[#172604] inline-block" />
              Postęp %
            </span>
          </div>
        }
      >
        {/* Pasek filtrowania faz wdrożenia bezpośrednio nad wykresem Gantta */}
        <div
          className="win95-sunken bg-[#F2F4F7] p-2.5 mb-2.5 space-y-2"
          role="region"
          aria-label="Pasek filtrowania faz wdrożenia"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filtr fazy wdrożenia">
              <span className="text-[10px] font-mono font-bold text-[#525252] px-1 uppercase tracking-wider">
                FAZA WDROŻENIA:
              </span>
              {(
                [
                  {
                    id: 'ALL' as const,
                    label: 'Wszystkie fazy',
                    meta: `${items.length} poz.`,
                    swatch: null,
                  },
                  {
                    id: 'P0' as const,
                    label: 'P0 · Fundament',
                    meta: `T1–T4 · ${phaseSummary.P0.progress}%`,
                    swatch: '#1B365D',
                  },
                  {
                    id: 'P1' as const,
                    label: 'P1 · AI / Make / Shopify',
                    meta: `T5–T8 · ${phaseSummary.P1.progress}%`,
                    swatch: '#2C5E8F',
                  },
                  {
                    id: 'P2' as const,
                    label: 'P2 · Gmail / QA',
                    meta: `T9–T12 · ${phaseSummary.P2.progress}%`,
                    swatch: '#8B6212',
                  },
                ]
              ).map((tab) => {
                const active = phaseFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setPhaseFilter(tab.id)}
                    aria-pressed={active}
                    className={`px-2.5 py-1.5 text-[11px] font-semibold rounded-[2px] border inline-flex items-center gap-2 whitespace-nowrap cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#1B365D] text-white border-[#0C1B33]'
                        : 'bg-[#E6E6E6] text-[#202020] border-[#808080] hover:bg-white'
                    }`}
                  >
                    {tab.swatch && (
                      <span
                        className="w-2.5 h-2.5 inline-block border border-white/60 shrink-0"
                        style={{ backgroundColor: tab.swatch }}
                        aria-hidden="true"
                      />
                    )}
                    <span>{tab.label}</span>
                    <span
                      className={`font-mono text-[10px] tabular-nums ${
                        active ? 'text-[#84CC16]' : 'text-[#525252]'
                      }`}
                    >
                      {tab.meta}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2 text-[11px] font-mono text-[#404040] shrink-0">
              <span className="tabular-nums">
                Widoczne: <strong>{filteredItems.length}</strong>/{items.length}
              </span>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearFiltersOnly}
                  className="win95-btn px-2 py-0.5 text-[10px]"
                >
                  Wyczyść filtry
                </button>
              )}
            </div>
          </div>

          {/* Natychmiastowe wyszukiwanie tekstowe i filtrowanie po osobach odpowiedzialnych */}
          <div className="pt-2 border-t border-[#D6DCE5] flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2">
            <div className="relative flex-1 min-w-0 sm:min-w-[220px]">
              <Search className="w-3.5 h-3.5 text-[#525252] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape' && searchQuery) {
                    setSearchQuery('');
                  }
                }}
                placeholder="Szukaj natychmiast po nazwie, ID, module, luce lub osobie..."
                aria-label="Natychmiastowe wyszukiwanie tekstowe na wykresie Gantta"
                className="win95-sunken w-full pl-8 pr-7 py-1.5 text-xs bg-white text-[#202020] placeholder-[#707070]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Wyczyść frazę wyszukiwania"
                  title="Wyczyść wyszukiwanie"
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 p-0.5 text-[#525252] hover:text-[#202020] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5 w-full sm:w-auto sm:min-w-[230px]">
              <label
                htmlFor="roadmap-owner-filter"
                className="inline-flex items-center gap-1 text-[10px] font-mono font-bold text-[#404040] whitespace-nowrap shrink-0"
              >
                <User className="w-3.5 h-3.5 text-[#1B365D]" />
                <span>OSOBA ODP.:</span>
              </label>
              <select
                id="roadmap-owner-filter"
                value={ownerFilter}
                onChange={(e) => setOwnerFilter(e.target.value)}
                aria-label="Filtruj po osobie odpowiedzialnej"
                className="win95-sunken px-2 py-1.5 text-xs bg-white text-[#202020] flex-1 min-w-0"
              >
                <option value="ALL">Wszyscy odpowiedzialni ({ownerOptions.length})</option>
                {ownerOptions.map((opt) => (
                  <option key={opt.owner} value={opt.owner}>
                    {opt.owner} ({opt.count})
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {visibleRows.length === 0 ? (
          <div className="win95-sunken bg-white p-8 text-center space-y-2.5">
            <div className="text-xs font-semibold text-[#404040]">
              Brak zadań w harmonogramie spełniających wybrane kryteria filtrowania.
            </div>
            <button
              type="button"
              onClick={clearFiltersOnly}
              className="win95-btn-primary px-3 py-1.5 text-xs"
            >
              Wyczyść filtry i przywróć widok
            </button>
          </div>
        ) : (
          <div className="win95-sunken bg-white overflow-hidden">
            {/* Mobile Schedule Cards (<768px): keeps task rows & week timeline bars paired */}
            <div className="md:hidden divide-y divide-[#D4D4D4]">
              {visibleRows.map((row) => {
                if (row.kind === 'PHASE') {
                  const phaseMeta = ROADMAP_PHASES.find((p) => p.id === row.phaseId)!;
                  const isCollapsed = collapsedPhases[row.phaseId];
                  const phaseAvg = Math.round(
                    row.tasks.reduce((acc, t) => acc + t.progress, 0) / row.tasks.length
                  );
                  return (
                    <button
                      key={`mob-phase-${row.phaseId}`}
                      type="button"
                      onClick={() => togglePhaseCollapse(row.phaseId)}
                      className="w-full px-3 py-2.5 bg-[#E4E8EE] hover:bg-[#D8E0EA] flex items-center justify-between gap-2 text-left cursor-pointer"
                    >
                      <span className="flex items-center gap-1.5 min-w-0">
                        {isCollapsed ? (
                          <ChevronRight className="w-4 h-4 text-[#1B365D] shrink-0" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-[#1B365D] shrink-0" />
                        )}
                        <span className="font-mono text-xs font-bold text-[#1B365D] shrink-0">
                          {phaseMeta.code}
                        </span>
                        <span className="text-xs font-semibold text-[#202020] truncate">
                          {phaseMeta.title}
                        </span>
                      </span>
                      <span className="font-mono text-xs font-bold tabular-nums text-[#1B365D] shrink-0">
                        {phaseAvg}%
                      </span>
                    </button>
                  );
                }

                const task = row.task;
                const phaseMeta = ROADMAP_PHASES.find((p) => p.id === task.phase)!;
                const isSelected = selectedTask?.id === task.id;
                const hasConflict = conflictMap.has(task.id);
                const endWeek = task.startWeek + task.durationWeeks - 1;
                const isBehindSchedule =
                  !task.isMilestone &&
                  task.status !== 'DONE' &&
                  endWeek < currentWeek;
                const spanLeftPct = ((task.startWeek - 1) / ROADMAP_TOTAL_WEEKS) * 100;
                const spanWidthPct = Math.max(
                  6,
                  (task.durationWeeks / ROADMAP_TOTAL_WEEKS) * 100
                );

                return (
                  <button
                    key={`mob-task-${task.id}`}
                    type="button"
                    onClick={() => setSelectedId(task.id)}
                    className={`w-full p-2.5 text-left space-y-1.5 transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#EBF3FA] ring-1 ring-inset ring-[#1B365D]'
                        : 'bg-white hover:bg-[#F7F9FB]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-mono text-[11px] font-bold text-[#1B365D]">
                            {task.id}
                          </span>
                          {hasConflict && (
                            <AlertTriangle
                              className="w-3.5 h-3.5 text-[#C83B35] shrink-0"
                              aria-label="Kolizja zależności"
                            />
                          )}
                          <span
                            className={`text-xs text-[#202020] leading-snug ${
                              task.isMilestone ? 'font-bold' : 'font-semibold'
                            }`}
                          >
                            {task.title}
                          </span>
                        </div>
                        <div className="text-[11px] text-[#525252] mt-0.5">
                          {task.ownerLabel} · {INTEGRATION_LABELS_PL[task.integration]}
                        </div>
                      </div>

                      <div className="text-right shrink-0 space-y-0.5">
                        <div className="font-mono text-[11px] font-bold tabular-nums text-[#1B365D]">
                          {task.isMilestone ? `T${task.startWeek}` : `T${task.startWeek}–T${endWeek}`}
                          {isBehindSchedule ? ' (!)' : ''}
                        </div>
                        <div
                          className={`font-mono text-[10px] font-bold tabular-nums ${
                            task.status === 'DONE'
                              ? 'text-[#16803C]'
                              : task.status === 'BLOCKED'
                              ? 'text-[#C83B35]'
                              : 'text-[#525252]'
                          }`}
                        >
                          {ROADMAP_STATUS_LABELS_PL[task.status]} · {task.progress}%
                        </div>
                      </div>
                    </div>

                    {/* Paired proportional 12-week mini timeline bar */}
                    <div className="relative h-3 bg-[#F1F5F9] border border-[#CBD5E1] rounded-[2px] overflow-hidden">
                      <div
                        className="absolute inset-y-0 bg-[#E2E8F0] border-x border-[#94A3B8]"
                        style={{ left: `${spanLeftPct}%`, width: `${spanWidthPct}%` }}
                      >
                        <div
                          className="h-full"
                          style={{
                            width: `${task.progress}%`,
                            backgroundColor:
                              task.status === 'BLOCKED'
                                ? '#B91C1C'
                                : task.status === 'DONE'
                                ? '#16803C'
                                : phaseMeta.barColor,
                          }}
                        />
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Tablet & Desktop Split Gantt (md+: aligned Left Task Table + Right Scrollable Timeline) */}
            <div className="hidden md:flex flex-row">
              {/* Left Pane: Structured Task Table */}
              <div className="md:w-[290px] lg:w-[410px] xl:w-[470px] shrink-0 border-r-2 border-[#B0B0B0] bg-white">
                {/* Left Header aligned with Right 2-tier Header (56px total) */}
                <div className="h-[56px] bg-[#EFEFEF] border-b border-[#B0B0B0] px-2.5 flex items-center justify-between text-[11px] font-mono font-bold text-[#404040]">
                  <span className="truncate">ZADANIE / OSOBA ODPOWIEDZIALNA</span>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="w-20 text-left hidden lg:inline">SYSTEM</span>
                    <span className="w-11 text-right">POSTĘP</span>
                  </div>
                </div>

                {/* Left Rows */}
                <div>
                  {visibleRows.map((row) => {
                    if (row.kind === 'PHASE') {
                      const phaseMeta = ROADMAP_PHASES.find((p) => p.id === row.phaseId)!;
                      const isCollapsed = collapsedPhases[row.phaseId];
                      const phaseAvg = Math.round(
                        row.tasks.reduce((acc, t) => acc + t.progress, 0) / row.tasks.length
                      );

                      return (
                        <button
                          key={`left-phase-${row.phaseId}`}
                          type="button"
                          onClick={() => togglePhaseCollapse(row.phaseId)}
                          style={{ height: PHASE_HEADER_HEIGHT }}
                          className="w-full px-2.5 bg-[#E4E8EE] hover:bg-[#D8E0EA] border-b border-[#C8C8C8] flex items-center justify-between gap-2 text-left cursor-pointer transition-colors"
                        >
                          <span className="flex items-center gap-1.5 min-w-0">
                            {isCollapsed ? (
                              <ChevronRight className="w-3.5 h-3.5 text-[#1B365D] shrink-0" />
                            ) : (
                              <ChevronDown className="w-3.5 h-3.5 text-[#1B365D] shrink-0" />
                            )}
                            <span className="font-mono text-[11px] font-bold text-[#1B365D] shrink-0">
                              {phaseMeta.code}
                            </span>
                            <span className="text-[11px] font-semibold text-[#202020] truncate">
                              {phaseMeta.title}
                            </span>
                          </span>
                          <span className="font-mono text-[10px] font-bold tabular-nums text-[#1B365D] shrink-0">
                            {phaseAvg}%
                          </span>
                        </button>
                      );
                    }

                    const task = row.task;
                    const isSelected = selectedTask?.id === task.id;
                    const hasConflict = conflictMap.has(task.id);

                    return (
                      <div
                        key={`left-task-${task.id}`}
                        role="button"
                        tabIndex={0}
                        onClick={() => setSelectedId(task.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setSelectedId(task.id);
                          }
                        }}
                        onMouseEnter={() => setHoveredId(task.id)}
                        onMouseLeave={() => setHoveredId(null)}
                        style={{ height: TASK_ROW_HEIGHT }}
                        className={`px-2.5 border-b border-[#EAEAEA] flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-[#1B365D] text-white'
                            : 'bg-white hover:bg-[#F3F6FA] text-[#202020]'
                        }`}
                      >
                        <div className="min-w-0 flex flex-col justify-center">
                          <div className="min-w-0 flex items-center gap-1.5">
                            <span
                              className={`font-mono text-[10px] font-bold shrink-0 ${
                                isSelected ? 'text-[#84CC16]' : 'text-[#1B365D]'
                              }`}
                            >
                              {task.id}
                            </span>
                            {hasConflict && (
                              <AlertTriangle
                                className={`w-3 h-3 shrink-0 ${
                                  isSelected ? 'text-[#FDE047]' : 'text-[#C83B35]'
                                }`}
                                aria-label="Kolizja zależności"
                              />
                            )}
                            <span
                              className={`text-xs truncate leading-tight ${
                                task.isMilestone ? 'font-bold' : 'font-medium'
                              }`}
                              title={`${task.title} — ${task.ownerLabel}`}
                            >
                              {task.title}
                            </span>
                          </div>
                          <div
                            className={`text-[10px] truncate leading-tight mt-0.5 ${
                              isSelected ? 'text-[#CBD5E1]' : 'text-[#525252]'
                            }`}
                          >
                            {task.ownerLabel}
                          </div>
                        </div>

                        <div className="flex items-center gap-3 shrink-0 font-mono text-[10px] tabular-nums">
                          <span
                            className={`w-20 truncate hidden lg:inline ${
                              isSelected ? 'text-[#CBD5E1]' : 'text-[#525252]'
                            }`}
                          >
                            {INTEGRATION_LABELS_PL[task.integration]}
                          </span>
                          <span
                            className={`w-11 text-right font-bold ${
                              isSelected
                                ? 'text-[#84CC16]'
                                : task.status === 'DONE'
                                ? 'text-[#16803C]'
                                : task.status === 'BLOCKED'
                                ? 'text-[#C83B35]'
                                : 'text-[#202020]'
                            }`}
                          >
                            {task.isMilestone ? `T${task.startWeek}` : `${task.progress}%`}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Right Pane: Horizontal Scrollable Timeline Grid */}
              <div
                ref={timelineScrollRef}
                className="flex-1 min-w-0 overflow-x-auto bg-white select-none"
              >
                <div style={{ width: timelineWidth, minWidth: '100%' }} className="relative">
                  {/* 2-Tier Sticky Timeline Header (56px total) */}
                  <div className="h-[56px] bg-[#EFEFEF] border-b border-[#B0B0B0] flex flex-col">
                    {/* Tier 1: Phase spans (4 weeks each) */}
                    <div className="h-[26px] flex border-b border-[#C8C8C8]">
                      {ROADMAP_PHASES.map((phase) => (
                        <div
                          key={`tier-phase-${phase.id}`}
                          style={{ width: weekColWidth * 4 }}
                          className="shrink-0 px-2 flex items-center justify-between border-r border-[#B0B0B0] bg-[#E2E6EC] text-[10px] font-mono font-bold text-[#1B365D]"
                        >
                          <span className="truncate">{phase.code}</span>
                          <span className="text-[#525252] font-normal hidden sm:inline">
                            {phase.targetWeeks}
                          </span>
                        </div>
                      ))}
                    </div>

                    {/* Tier 2: Individual Weeks T1..T12 */}
                    <div className="h-[30px] flex">
                      {ROADMAP_WEEK_LABELS.map((w) => {
                        const isCurrent = w.week === currentWeek;
                        return (
                          <button
                            key={`week-hdr-${w.week}`}
                            type="button"
                            onClick={() => setCurrentWeek(w.week)}
                            style={{ width: weekColWidth }}
                            title={`Kliknij, aby ustawić tydzień bieżący na ${w.label}`}
                            className={`shrink-0 border-r border-[#D0D0D0] flex flex-col items-center justify-center text-[10px] font-mono tabular-nums cursor-pointer transition-colors ${
                              isCurrent
                                ? 'bg-[#1B365D] text-[#84CC16] font-bold'
                                : 'text-[#404040] hover:bg-[#E4E8EE]'
                            }`}
                          >
                            <span>{w.short}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Timeline Grid Canvas + Vertical Marker + SVG Dependencies + Gantt Bars */}
                  <div
                    className="relative"
                    style={{ height: rowGeometry.totalHeight }}
                  >
                    {/* Vertical Week Column Background Lines */}
                    <div className="absolute inset-0 flex pointer-events-none">
                      {ROADMAP_WEEK_LABELS.map((w) => {
                        const isSprintBoundary = w.week % 4 === 0;
                        return (
                          <div
                            key={`grid-col-${w.week}`}
                            style={{ width: weekColWidth }}
                            className={`h-full shrink-0 border-r ${
                              isSprintBoundary ? 'border-[#B8C0CC]' : 'border-[#ECECEC]'
                            } ${w.week === currentWeek ? 'bg-[#FFFDF2]' : ''}`}
                          />
                        );
                      })}
                    </div>

                    {/* Current Week Marker Line */}
                    <div
                      className="absolute top-0 bottom-0 w-[2px] bg-[#D99B20] pointer-events-none z-20"
                      style={{ left: (currentWeek - 1) * weekColWidth + weekColWidth / 2 }}
                      aria-hidden="true"
                    >
                      <span className="absolute -top-0 left-1 px-1 bg-[#D99B20] text-[#172604] font-mono text-[9px] font-bold leading-tight rounded-br-[2px]">
                        T{currentWeek}
                      </span>
                    </div>

                    {/* SVG Dependency Connectors */}
                    {showDependencies && (
                      <svg
                        width={timelineWidth}
                        height={rowGeometry.totalHeight}
                        className="absolute inset-0 pointer-events-none z-10"
                        aria-hidden="true"
                      >
                        <defs>
                          <marker
                            id="gantt-arrow-default"
                            markerWidth="6"
                            markerHeight="6"
                            refX="5"
                            refY="3"
                            orient="auto"
                          >
                            <path d="M0,0 L6,3 L0,6 Z" fill="#64748B" />
                          </marker>
                          <marker
                            id="gantt-arrow-active"
                            markerWidth="6"
                            markerHeight="6"
                            refX="5"
                            refY="3"
                            orient="auto"
                          >
                            <path d="M0,0 L6,3 L0,6 Z" fill="#1B365D" />
                          </marker>
                          <marker
                            id="gantt-arrow-conflict"
                            markerWidth="6"
                            markerHeight="6"
                            refX="5"
                            refY="3"
                            orient="auto"
                          >
                            <path d="M0,0 L6,3 L0,6 Z" fill="#C83B35" />
                          </marker>
                        </defs>

                        {filteredItems.map((target) => {
                          const targetY = rowGeometry.yCenterByTaskId.get(target.id);
                          if (targetY === undefined) return null;

                          const targetX = target.isMilestone
                            ? (target.startWeek - 1) * weekColWidth + weekColWidth / 2 - 9
                            : (target.startWeek - 1) * weekColWidth + 3;

                          return target.dependsOn.map((depId) => {
                            const source = itemById.get(depId);
                            if (!source) return null;
                            const sourceY = rowGeometry.yCenterByTaskId.get(source.id);
                            if (sourceY === undefined) return null;

                            const sourceEndX = source.isMilestone
                              ? (source.startWeek - 1) * weekColWidth + weekColWidth / 2 + 9
                              : (source.startWeek - 1 + source.durationWeeks) * weekColWidth - 3;

                            const isRelated =
                              activeFocusId === target.id || activeFocusId === source.id;
                            const isConflict = conflictMap.get(target.id)?.includes(depId);

                            const strokeColor = isConflict
                              ? '#C83B35'
                              : isRelated
                              ? '#1B365D'
                              : '#94A3B8';
                            const markerId = isConflict
                              ? 'url(#gantt-arrow-conflict)'
                              : isRelated
                              ? 'url(#gantt-arrow-active)'
                              : 'url(#gantt-arrow-default)';

                            const stubOut = sourceEndX + 10;
                            let pathD: string;
                            if (targetX >= stubOut + 4) {
                              const midX = sourceEndX + (targetX - sourceEndX) / 2;
                              pathD = `M ${sourceEndX} ${sourceY} L ${midX} ${sourceY} L ${midX} ${targetY} L ${targetX - 2} ${targetY}`;
                            } else {
                              const detourY = sourceY < targetY ? sourceY + TASK_ROW_HEIGHT * 0.45 : sourceY - TASK_ROW_HEIGHT * 0.45;
                              const approachX = Math.max(4, targetX - 12);
                              pathD = `M ${sourceEndX} ${sourceY} L ${stubOut} ${sourceY} L ${stubOut} ${detourY} L ${approachX} ${detourY} L ${approachX} ${targetY} L ${targetX - 2} ${targetY}`;
                            }

                            return (
                              <path
                                key={`dep-${source.id}-${target.id}`}
                                d={pathD}
                                fill="none"
                                stroke={strokeColor}
                                strokeWidth={isRelated || isConflict ? 1.75 : 1.1}
                                strokeDasharray={isConflict ? '3 2' : undefined}
                                opacity={activeFocusId && !isRelated && !isConflict ? 0.35 : 0.9}
                                markerEnd={markerId}
                              />
                            );
                          });
                        })}
                      </svg>
                    )}

                    {/* Gantt Rows & Interactive Bars */}
                    <div className="relative z-20">
                      {visibleRows.map((row) => {
                        if (row.kind === 'PHASE') {
                          const minStart = Math.min(...row.tasks.map((t) => t.startWeek));
                          const maxEnd = Math.max(
                            ...row.tasks.map((t) => t.startWeek + t.durationWeeks - 1)
                          );
                          const spanLeft = (minStart - 1) * weekColWidth + 4;
                          const spanWidth = Math.max(
                            weekColWidth - 8,
                            (maxEnd - minStart + 1) * weekColWidth - 8
                          );
                          const phaseMeta = ROADMAP_PHASES.find((p) => p.id === row.phaseId)!;

                          return (
                            <div
                              key={`right-phase-${row.phaseId}`}
                              style={{ height: PHASE_HEADER_HEIGHT }}
                              className="border-b border-[#C8C8C8] bg-[#E4E8EE]/75 relative flex items-center"
                            >
                              <div
                                style={{ left: spanLeft, width: spanWidth }}
                                className="absolute h-[10px] rounded-[1px] bg-[#CBD5E1] border border-[#94A3B8] overflow-hidden"
                                title={`${phaseMeta.code}: T${minStart}–T${maxEnd}`}
                              >
                                <div
                                  className="h-full"
                                  style={{
                                    width: `${Math.round(
                                      row.tasks.reduce((a, b) => a + b.progress, 0) /
                                        row.tasks.length
                                    )}%`,
                                    backgroundColor: phaseMeta.barColor,
                                  }}
                                />
                              </div>
                            </div>
                          );
                        }

                        const task = row.task;
                        const phaseMeta = ROADMAP_PHASES.find((p) => p.id === task.phase)!;
                        const isSelected = selectedTask?.id === task.id;
                        const isCritical = highlightCritical && task.isCriticalPath;
                        const hasConflict = conflictMap.has(task.id);
                        const isBehindSchedule =
                          !task.isMilestone &&
                          task.status !== 'DONE' &&
                          task.startWeek + task.durationWeeks - 1 < currentWeek;

                        const barLeft = (task.startWeek - 1) * weekColWidth + 4;
                        const barWidth = Math.max(
                          28,
                          task.durationWeeks * weekColWidth - 8
                        );

                        return (
                          <div
                            key={`right-task-${task.id}`}
                            style={{ height: TASK_ROW_HEIGHT }}
                            className={`border-b border-[#EAEAEA] relative flex items-center ${
                              isSelected ? 'bg-[#EBF2FA]/75' : ''
                            }`}
                            onMouseEnter={() => setHoveredId(task.id)}
                            onMouseLeave={() => setHoveredId(null)}
                          >
                            {task.isMilestone ? (
                              <button
                                type="button"
                                onClick={() => setSelectedId(task.id)}
                                onPointerDown={(e) => {
                                  e.preventDefault();
                                  setSelectedId(task.id);
                                  setDragState({
                                    taskId: task.id,
                                    mode: 'MOVE',
                                    startX: e.clientX,
                                    initialStartWeek: task.startWeek,
                                    initialDuration: 1,
                                  });
                                }}
                                style={{
                                  left:
                                    (task.startWeek - 1) * weekColWidth +
                                    weekColWidth / 2 -
                                    10,
                                }}
                                title={`${task.title} (T${task.startWeek}) — przeciągnij, aby przesunąć`}
                                className="absolute flex items-center gap-1.5 cursor-grab active:cursor-grabbing group"
                              >
                                <span
                                  className={`w-4 h-4 rotate-45 inline-block border-2 transition-transform ${
                                    task.status === 'DONE'
                                      ? 'bg-[#84CC16] border-[#16803C]'
                                      : hasConflict
                                      ? 'bg-[#C83B35] border-[#7F1D1D]'
                                      : 'bg-[#D99B20] border-[#172604]'
                                  } ${isSelected ? 'ring-2 ring-[#1B365D]' : ''}`}
                                />
                                <span className="ml-1 font-mono text-[10px] font-bold text-[#1B365D] bg-white/90 px-1 border border-[#C0C0C0] rounded-[2px] whitespace-nowrap">
                                  {task.id} · T{task.startWeek}
                                </span>
                              </button>
                            ) : (
                              <div
                                role="button"
                                tabIndex={0}
                                onClick={() => setSelectedId(task.id)}
                                onKeyDown={(e) => {
                                  if (e.key === 'ArrowLeft') {
                                    e.preventDefault();
                                    updateTask(task.id, { startWeek: task.startWeek - 1 });
                                  } else if (e.key === 'ArrowRight') {
                                    e.preventDefault();
                                    updateTask(task.id, { startWeek: task.startWeek + 1 });
                                  }
                                }}
                                onPointerDown={(e) => {
                                  e.preventDefault();
                                  setSelectedId(task.id);
                                  setDragState({
                                    taskId: task.id,
                                    mode: 'MOVE',
                                    startX: e.clientX,
                                    initialStartWeek: task.startWeek,
                                    initialDuration: task.durationWeeks,
                                  });
                                }}
                                style={{
                                  left: barLeft,
                                  width: barWidth,
                                  backgroundColor:
                                    task.status === 'BLOCKED'
                                      ? '#B91C1C'
                                      : task.status === 'DONE'
                                      ? '#16803C'
                                      : phaseMeta.barColor,
                                  borderColor: hasConflict
                                    ? '#EF4444'
                                    : isCritical
                                    ? '#D99B20'
                                    : phaseMeta.barBorder,
                                }}
                                title={`${task.id}: ${task.title} · T${task.startWeek}–T${
                                  task.startWeek + task.durationWeeks - 1
                                } (${task.progress}%) — przeciągnij poziomo`}
                                className={`absolute h-[24px] rounded-[2px] border flex items-center justify-between overflow-hidden cursor-grab active:cursor-grabbing transition-shadow ${
                                  isSelected
                                    ? 'ring-2 ring-[#84CC16] shadow-sm'
                                    : isCritical
                                    ? 'ring-1 ring-[#D99B20]/70'
                                    : ''
                                }`}
                              >
                                {/* Progress Fill inside bar */}
                                <div
                                  className="absolute inset-y-0 left-0 bg-[#84CC16]/85 pointer-events-none"
                                  style={{ width: `${task.progress}%` }}
                                />

                                <span
                                  className={`relative z-10 px-2 font-mono text-[10px] font-bold truncate pointer-events-none ${
                                    task.progress >= 55 ? 'text-[#172604]' : 'text-white'
                                  }`}
                                >
                                  T{task.startWeek}–T{task.startWeek + task.durationWeeks - 1} ·{' '}
                                  {task.progress}%
                                  {isBehindSchedule ? ' (!)' : ''}
                                </span>

                                {/* Resize Handle (right edge) */}
                                <span
                                  role="separator"
                                  aria-label="Zmień czas trwania zadania"
                                  onPointerDown={(e) => {
                                    e.stopPropagation();
                                    e.preventDefault();
                                    setSelectedId(task.id);
                                    setDragState({
                                      taskId: task.id,
                                      mode: 'RESIZE',
                                      startX: e.clientX,
                                      initialStartWeek: task.startWeek,
                                      initialDuration: task.durationWeeks,
                                    });
                                  }}
                                  className="relative z-20 w-2.5 h-full bg-black/20 hover:bg-[#84CC16] cursor-ew-resize shrink-0 border-l border-white/30"
                                  title="Przeciągnij, aby zmienić liczbę tygodni"
                                />
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </Win95Window>

      {/* Bottom Inspector & Live Controls for Selected Task */}
      {selectedTask && (
        <Win95Window
          title={`SZCZEGÓŁY ZADANIA: ${selectedTask.id} — ${selectedTask.title}`}
          subtitle={`${ROADMAP_PHASES.find((p) => p.id === selectedTask.phase)?.code} · ${INTEGRATION_LABELS_PL[selectedTask.integration]}`}
          icon={<Win95PixelIcon name="folder_tools" size={16} />}
          headerRight={
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => handlePushToOperationalTasks(selectedTask)}
                className="win95-btn-lime px-2.5 py-0.5 text-[11px]"
              >
                {pushedTaskId === selectedTask.id ? (
                  <>
                    <Check className="w-3 h-3" />
                    <span>Dodano do Zadań</span>
                  </>
                ) : (
                  <>
                    <PlusSquare className="w-3 h-3" />
                    <span>Dodaj do Zadań</span>
                  </>
                )}
              </button>
            </div>
          }
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
            {/* Scope, Audit Gap & Deliverables */}
            <div className="lg:col-span-7 space-y-2.5">
              {conflictMap.has(selectedTask.id) && (
                <div className="win95-sunken p-2.5 bg-[#FBEAEA] border-[#C83B35] flex flex-wrap items-center justify-between gap-2 text-xs text-[#7F1D1D]">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-[#C83B35] shrink-0" />
                    <span>
                      Kolizja harmonogramu: zadanie startuje w{' '}
                      <strong className="font-mono">T{selectedTask.startWeek}</strong> przed
                      zakończeniem zależności:{' '}
                      <strong className="font-mono">
                        {conflictMap.get(selectedTask.id)?.join(', ')}
                      </strong>
                      .
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => alignTaskToDependencies(selectedTask.id)}
                    className="win95-btn px-2.5 py-1 text-[11px] text-[#1B365D]"
                  >
                    Wyrównaj do zależności
                  </button>
                </div>
              )}

              <div className="win95-sunken p-3 bg-white space-y-2 text-xs">
                <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-[#525252]">
                  <span>Priorytet: {selectedTask.priority}</span>
                  <span>·</span>
                  <span>Osoba odpowiedzialna: {selectedTask.ownerLabel}</span>
                  <span>·</span>
                  <span>Agent wiodący: {PL_AGENT_NAMES[selectedTask.linkedAgent]}</span>
                  {selectedTask.dependsOn.length > 0 && (
                    <>
                      <span>·</span>
                      <span>Wymaga: {selectedTask.dependsOn.join(', ')}</span>
                    </>
                  )}
                </div>

                <div className="p-2 bg-[#FFFDF5] border border-[#D99B20]/70 rounded-[2px] text-xs text-[#202020]">
                  <strong className="text-[#946300]">Zidentyfikowany brak z audytu: </strong>
                  {selectedTask.currentGap}
                </div>

                <div>
                  <div className="font-bold text-[#1B365D] mb-1">
                    Zakres prac i produkty etapu:
                  </div>
                  <ul className="list-disc pl-4 space-y-1 text-[#202020]">
                    {selectedTask.deliverables.map((d, idx) => (
                      <li key={idx}>{d}</li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* Impacted App Modules */}
              <div className="win95-sunken p-2.5 bg-[#F6F6F6] flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-mono text-[11px] font-bold text-[#404040]">
                  MODUŁY DOCELOWE:
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {selectedTask.impactedModules.map((mod) => (
                    <button
                      key={mod}
                      type="button"
                      onClick={() => setActiveModule(mod)}
                      className="win95-btn px-2 py-0.5 text-[11px] text-[#1B365D]"
                    >
                      <span>{PL_MODULE_LABELS[mod]}</span>
                      <ExternalLink className="w-3 h-3" />
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Interactive Schedule & Progress Editor */}
            <div className="lg:col-span-5 win95-sunken p-3 bg-white space-y-3 text-xs">
              <div className="font-mono text-[11px] font-bold text-[#1B365D] border-b border-[#E0E0E0] pb-1.5">
                STEROWANIE HARMONOGRAMEM I POSTĘPEM
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <label
                    htmlFor="gantt-edit-status"
                    className="block text-[10px] font-mono text-[#525252]"
                  >
                    STATUS ZADANIA
                  </label>
                  <select
                    id="gantt-edit-status"
                    value={selectedTask.status}
                    onChange={(e) =>
                      handleStatusChange(selectedTask.id, e.target.value as RoadmapTaskStatus)
                    }
                    className="win95-sunken w-full px-2 py-1.5 text-xs font-mono font-bold"
                  >
                    {(Object.keys(ROADMAP_STATUS_LABELS_PL) as RoadmapTaskStatus[]).map((st) => (
                      <option key={st} value={st}>
                        {ROADMAP_STATUS_LABELS_PL[st]}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="gantt-edit-progress"
                    className="block text-[10px] font-mono text-[#525252]"
                  >
                    POSTĘP REALIZACJI ({selectedTask.progress}%)
                  </label>
                  <input
                    id="gantt-edit-progress"
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={selectedTask.progress}
                    onChange={(e) => handleProgressChange(selectedTask.id, Number(e.target.value))}
                    className="w-full accent-[#1B365D] cursor-pointer mt-1.5"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                <div className="space-y-1">
                  <div className="text-[10px] font-mono text-[#525252]">TYDZIEŃ STARTU</div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        updateTask(selectedTask.id, { startWeek: selectedTask.startWeek - 1 })
                      }
                      disabled={selectedTask.startWeek <= 1}
                      aria-label="Przesuń start o tydzień wcześniej"
                      className="win95-btn px-2 py-1"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <span className="win95-sunken flex-1 py-1 text-center font-mono font-bold tabular-nums">
                      Tydzień {selectedTask.startWeek}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        updateTask(selectedTask.id, { startWeek: selectedTask.startWeek + 1 })
                      }
                      disabled={
                        selectedTask.startWeek + selectedTask.durationWeeks - 1 >=
                        ROADMAP_TOTAL_WEEKS
                      }
                      aria-label="Przesuń start o tydzień później"
                      className="win95-btn px-2 py-1"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="text-[10px] font-mono text-[#525252]">CZAS TRWANIA</div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        updateTask(selectedTask.id, {
                          durationWeeks: selectedTask.durationWeeks - 1,
                        })
                      }
                      disabled={selectedTask.isMilestone || selectedTask.durationWeeks <= 1}
                      aria-label="Skróć zadanie o 1 tydzień"
                      className="win95-btn px-2 py-1"
                    >
                      −
                    </button>
                    <span className="win95-sunken flex-1 py-1 text-center font-mono font-bold tabular-nums">
                      {selectedTask.isMilestone
                        ? 'Kamień milowy'
                        : `${selectedTask.durationWeeks} tyg.`}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        updateTask(selectedTask.id, {
                          durationWeeks: selectedTask.durationWeeks + 1,
                        })
                      }
                      disabled={
                        selectedTask.isMilestone ||
                        selectedTask.startWeek + selectedTask.durationWeeks - 1 >=
                          ROADMAP_TOTAL_WEEKS
                      }
                      aria-label="Wydłuż zadanie o 1 tydzień"
                      className="win95-btn px-2 py-1"
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>

              <div className="pt-1 border-t border-[#EAEAEA] flex items-center justify-between gap-2 text-[11px] font-mono text-[#525252]">
                <span>
                  Okno: T{selectedTask.startWeek} → T
                  {selectedTask.startWeek + selectedTask.durationWeeks - 1}
                </span>
                <button
                  type="button"
                  onClick={() => setActiveModule('TASKS')}
                  className="text-[#1B365D] hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>Kolejka zadań</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              </div>
            </div>
          </div>
        </Win95Window>
      )}
    </div>
  );
};
