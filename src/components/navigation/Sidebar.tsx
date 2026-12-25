import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronsDownUp,
  ChevronsUpDown,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
  X,
} from 'lucide-react';
import { MODULES_BY_SECTION } from '../../config/moduleRegistry';
import { NAV_SECTIONS } from '../../config/navigation';
import { useCommander } from '../../context/CommanderContext';
import { useFavorites } from '../../hooks/useFavorites';
import { useNavigation } from '../../hooks/useNavigation';
import type { ModuleId } from '../../types/milvita';
import { ConnectionTag } from '../common/StatusBadges';
import { Favorites } from './Favorites';
import { SidebarSection } from './SidebarSection';

interface SidebarProps {
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ mobileOpen, onCloseMobile }) => {
  const { approvals, agents, tasks, connections, syncNow } = useCommander();
  const {
    activeModule,
    expandedSections,
    sidebarCollapsed,
    navigateToModule,
    toggleSection,
    expandAllSections,
    collapseAllSections,
    toggleSidebarCollapsed,
  } = useNavigation();

  const {
    favorites,
    maxFavorites,
    canAddMore,
    isFavorite,
    removeFavorite,
    toggleFavorite,
    moveFavorite,
  } = useFavorites();

  const [limitNotice, setLimitNotice] = useState(false);
  const desktopNavRef = useRef<HTMLElement | null>(null);
  const mobileNavRef = useRef<HTMLElement | null>(null);
  const itemRefs = useRef<Partial<Record<ModuleId, HTMLButtonElement | null>>>({});

  const pendingApprovals = approvals.filter((a) => a.status === 'PENDING').length;
  const workingAgents = agents.filter(
    (a) => a.status === 'WORKING' || a.status === 'DISPATCHED'
  ).length;
  const openTasks = tasks.filter((t) => t.status !== 'DONE').length;

  const registerItemRef = useCallback(
    (id: ModuleId) => (el: HTMLButtonElement | null) => {
      itemRefs.current[id] = el;
    },
    []
  );

  // Auto-scroll active module item into view inside sidebar
  useEffect(() => {
    const el = itemRefs.current[activeModule];
    if (!el) return;
    const reduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const raf = window.requestAnimationFrame(() => {
      el.scrollIntoView({ block: 'nearest', behavior: reduced ? 'auto' : 'smooth' });
    });
    return () => window.cancelAnimationFrame(raf);
  }, [activeModule, expandedSections, mobileOpen, sidebarCollapsed]);

  // Escape closes mobile drawer
  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCloseMobile();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen, onCloseMobile]);

  const handleSelectModule = useCallback(
    (id: ModuleId) => {
      navigateToModule(id);
      onCloseMobile();
    },
    [navigateToModule, onCloseMobile]
  );

  const handleToggleFavorite = useCallback(
    (id: ModuleId) => {
      const ok = toggleFavorite(id);
      if (!ok) {
        setLimitNotice(true);
        window.setTimeout(() => setLimitNotice(false), 2600);
      }
    },
    [toggleFavorite]
  );

  const handleNavKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Home' && e.key !== 'End') {
      return;
    }
    const container = e.currentTarget;
    const focusables = Array.from(
      container.querySelectorAll<HTMLButtonElement>('button[data-nav-focusable="true"]')
    ).filter((btn) => btn.offsetParent !== null);

    if (focusables.length === 0) return;
    const currentIndex = focusables.indexOf(document.activeElement as HTMLButtonElement);
    e.preventDefault();

    if (e.key === 'Home') {
      focusables[0].focus();
      return;
    }
    if (e.key === 'End') {
      focusables[focusables.length - 1].focus();
      return;
    }
    if (e.key === 'ArrowDown') {
      const next = currentIndex >= 0 ? (currentIndex + 1) % focusables.length : 0;
      focusables[next].focus();
      return;
    }
    if (e.key === 'ArrowUp') {
      const prev =
        currentIndex >= 0
          ? (currentIndex - 1 + focusables.length) % focusables.length
          : focusables.length - 1;
      focusables[prev].focus();
    }
  };

  const renderSidebarBody = (
    isCompact: boolean,
    isMobileDrawer: boolean,
    navRef: React.RefObject<HTMLElement | null>
  ) => (
    <div
      className={`h-full flex flex-col bg-[#E8E8E8] border-r-2 border-[#808080] select-none transition-[width] duration-150 ease-out motion-reduce:transition-none ${
        isCompact
          ? 'w-[60px]'
          : isMobileDrawer
          ? 'w-[min(86vw,280px)]'
          : 'w-[272px]'
      }`}
    >
      {/* Sidebar Controls Strip */}
      <div
        className={`px-2 py-1.5 bg-[#DCDCDC] border-b border-[#B8B8B8] flex items-center ${
          isCompact ? 'justify-center' : 'justify-between gap-1.5'
        } shrink-0`}
      >
        {!isCompact && (
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={expandAllSections}
              className="win95-btn px-2 py-1 text-[10px] font-semibold whitespace-nowrap"
              title="Rozwiń wszystkie sekcje menu"
            >
              <ChevronsUpDown className="w-3 h-3 text-[#1B365D]" aria-hidden="true" />
              <span>Rozwiń</span>
            </button>
            <button
              type="button"
              onClick={collapseAllSections}
              className="win95-btn px-2 py-1 text-[10px] font-semibold whitespace-nowrap"
              title="Zwiń wszystkie sekcje menu"
            >
              <ChevronsDownUp className="w-3 h-3 text-[#404040]" aria-hidden="true" />
              <span>Zwiń</span>
            </button>
          </div>
        )}

        {isMobileDrawer ? (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Zamknij menu nawigacji"
            className="win95-btn px-2 py-1 text-[10px] shrink-0"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Zamknij</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={toggleSidebarCollapsed}
            aria-expanded={!sidebarCollapsed}
            aria-label={sidebarCollapsed ? 'Rozwiń pasek nawigacji' : 'Zwiń pasek nawigacji do ikon'}
            title={sidebarCollapsed ? 'Rozwiń menu' : 'Zwiń do ikon'}
            className="win95-btn p-1.5 text-[#202020] shrink-0"
          >
            {isCompact ? (
              <PanelLeftOpen className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <PanelLeftClose className="w-3.5 h-3.5" aria-hidden="true" />
            )}
          </button>
        )}
      </div>

      {limitNotice && !isCompact && (
        <div className="mx-1.5 mt-1.5 px-2 py-1 bg-[#FDF5E6] border border-[#D99B20] text-[10px] font-mono text-[#7A5200]">
          Maksymalnie {maxFavorites} przypiętych modułów w Ulubionych.
        </div>
      )}

      {/* Independent Scrollable Accordion Area */}
      <nav
        ref={navRef}
        onKeyDown={handleNavKeyDown}
        aria-label="Nawigacja główna MILVITA COMMANDER"
        className="flex-1 overflow-y-auto overflow-x-hidden p-1.5 space-y-1.5"
      >
        <Favorites
          favorites={favorites}
          maxFavorites={maxFavorites}
          activeModule={activeModule}
          isCompact={isCompact}
          onSelect={handleSelectModule}
          onRemove={removeFavorite}
          onMove={moveFavorite}
        />

        <div className="space-y-1.5">
          {NAV_SECTIONS.map((section) => (
            <SidebarSection
              key={section.id}
              section={section}
              modules={MODULES_BY_SECTION[section.id]}
              isExpanded={expandedSections[section.id]}
              isCompact={isCompact}
              activeModule={activeModule}
              pendingApprovals={pendingApprovals}
              workingAgents={workingAgents}
              openTasks={openTasks}
              isFavorite={isFavorite}
              canAddFavorite={canAddMore}
              registerItemRef={registerItemRef}
              onToggleSection={toggleSection}
              onSelectModule={handleSelectModule}
              onToggleFavorite={handleToggleFavorite}
            />
          ))}
        </div>
      </nav>

      {isMobileDrawer && (
        <div className="px-2.5 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] bg-[#DCDCDC] border-t border-[#B8B8B8] space-y-1.5 shrink-0">
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="font-semibold text-[#404040]">System:</span>
            <ConnectionTag state={connections.system} />
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-mono tabular-nums text-[#525252] truncate">
              Synchr.: {connections.lastSync}
            </span>
            <button
              type="button"
              onClick={syncNow}
              className="win95-btn px-2 py-1 text-[10px] shrink-0"
              title="Odśwież migawkę DEMO"
            >
              <RefreshCw className="w-3 h-3" aria-hidden="true" />
              <span>Odśwież</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <>
      {/* Desktop persistent collapsible accordion sidebar */}
      <aside className="hidden lg:block shrink-0 h-full">
        {renderSidebarBody(sidebarCollapsed, false, desktopNavRef)}
      </aside>

      {/* Mobile / Tablet drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex" role="dialog" aria-modal="true" aria-label="Menu nawigacji">
          <div
            className="fixed inset-0 bg-black/45"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-50 h-full shadow-xl">
            {renderSidebarBody(false, true, mobileNavRef)}
          </aside>
        </div>
      )}
    </>
  );
};
