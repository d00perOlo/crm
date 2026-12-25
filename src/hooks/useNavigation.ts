import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { isValidModuleId, MODULE_BY_ID } from '../config/moduleRegistry';
import { DEFAULT_EXPANDED_SECTIONS, NAV_SECTION_BY_ID, NAV_SECTIONS } from '../config/navigation';
import { useCommander } from '../context/CommanderContext';
import type { ModuleId } from '../types/milvita';
import type { ModuleDefinition, NavSectionConfig, NavSectionId } from '../types/navigation';

const EXPANDED_SECTIONS_KEY = 'milvita_nav_expanded_sections_v2';
const SIDEBAR_COLLAPSED_KEY = 'milvita_sidebar_collapsed_v2';
const RECENT_MODULES_KEY = 'milvita_recent_modules_v2';
const MAX_RECENT_MODULES = 6;

function readExpandedSections(initialModule: ModuleId): Record<NavSectionId, boolean> {
  const activeCategory = MODULE_BY_ID[initialModule]?.category ?? 'COMMAND';
  try {
    const raw = localStorage.getItem(EXPANDED_SECTIONS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<Record<NavSectionId, boolean>>;
      const merged: Record<NavSectionId, boolean> = { ...DEFAULT_EXPANDED_SECTIONS };
      for (const sec of NAV_SECTIONS) {
        if (typeof parsed[sec.id] === 'boolean') {
          merged[sec.id] = Boolean(parsed[sec.id]);
        }
      }
      merged[activeCategory] = true;
      return merged;
    }
  } catch {
    // Ignore storage errors
  }
  return {
    ...DEFAULT_EXPANDED_SECTIONS,
    [activeCategory]: true,
  };
}

function readSidebarCollapsed(): boolean {
  try {
    return localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === '1';
  } catch {
    return false;
  }
}

function readRecentModules(activeModule: ModuleId): ModuleId[] {
  try {
    const raw = localStorage.getItem(RECENT_MODULES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed)) {
        const list = parsed.filter(
          (item): item is ModuleId => typeof item === 'string' && isValidModuleId(item)
        );
        if (list.length > 0) return list.slice(0, MAX_RECENT_MODULES);
      }
    }
  } catch {
    // Ignore storage errors
  }
  return [activeModule];
}

interface NavigationContextValue {
  activeModule: ModuleId;
  activeModuleDef: ModuleDefinition;
  activeSectionDef: NavSectionConfig;
  expandedSections: Record<NavSectionId, boolean>;
  sidebarCollapsed: boolean;
  recentModuleIds: ModuleId[];
  navigateToModule: (id: ModuleId) => void;
  toggleSection: (id: NavSectionId) => void;
  openSection: (id: NavSectionId) => void;
  expandAllSections: () => void;
  collapseAllSections: () => void;
  setSidebarCollapsed: React.Dispatch<React.SetStateAction<boolean>>;
  toggleSidebarCollapsed: () => void;
}

const NavigationContext = createContext<NavigationContextValue | null>(null);

export const NavigationProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { activeModule, setActiveModule } = useCommander();

  const [expandedSections, setExpandedSections] = useState<Record<NavSectionId, boolean>>(() =>
    readExpandedSections(activeModule)
  );
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(readSidebarCollapsed);
  const [recentModuleIds, setRecentModuleIds] = useState<ModuleId[]>(() =>
    readRecentModules(activeModule)
  );

  useEffect(() => {
    try {
      localStorage.setItem(EXPANDED_SECTIONS_KEY, JSON.stringify(expandedSections));
    } catch {
      // Ignore storage errors
    }
  }, [expandedSections]);

  useEffect(() => {
    try {
      localStorage.setItem(SIDEBAR_COLLAPSED_KEY, sidebarCollapsed ? '1' : '0');
    } catch {
      // Ignore storage errors
    }
  }, [sidebarCollapsed]);

  useEffect(() => {
    try {
      localStorage.setItem(RECENT_MODULES_KEY, JSON.stringify(recentModuleIds));
    } catch {
      // Ignore storage errors
    }
  }, [recentModuleIds]);

  // Auto-expand section containing active module & track recent modules
  useEffect(() => {
    const def = MODULE_BY_ID[activeModule];
    if (!def) return;

    setExpandedSections((prev) => {
      if (prev[def.category]) return prev;
      return { ...prev, [def.category]: true };
    });

    setRecentModuleIds((prev) => {
      const next = [activeModule, ...prev.filter((id) => id !== activeModule)].slice(
        0,
        MAX_RECENT_MODULES
      );
      if (next.length === prev.length && next.every((id, i) => id === prev[i])) {
        return prev;
      }
      return next;
    });
  }, [activeModule]);

  const navigateToModule = useCallback(
    (id: ModuleId) => {
      if (!isValidModuleId(id)) return;
      setActiveModule(id);
    },
    [setActiveModule]
  );

  const toggleSection = useCallback((id: NavSectionId) => {
    setExpandedSections((prev) => ({ ...prev, [id]: !prev[id] }));
  }, []);

  const openSection = useCallback((id: NavSectionId) => {
    setExpandedSections((prev) => (prev[id] ? prev : { ...prev, [id]: true }));
  }, []);

  const expandAllSections = useCallback(() => {
    const allOpen = NAV_SECTIONS.reduce((acc, sec) => {
      acc[sec.id] = true;
      return acc;
    }, {} as Record<NavSectionId, boolean>);
    setExpandedSections(allOpen);
  }, []);

  const collapseAllSections = useCallback(() => {
    const allClosed = NAV_SECTIONS.reduce((acc, sec) => {
      acc[sec.id] = false;
      return acc;
    }, {} as Record<NavSectionId, boolean>);
    setExpandedSections(allClosed);
  }, []);

  const toggleSidebarCollapsed = useCallback(() => {
    setSidebarCollapsed((prev) => !prev);
  }, []);

  const activeModuleDef = useMemo(
    () => MODULE_BY_ID[activeModule] ?? MODULE_BY_ID.OVERVIEW,
    [activeModule]
  );

  const activeSectionDef = useMemo(
    () => NAV_SECTION_BY_ID[activeModuleDef.category],
    [activeModuleDef]
  );

  const value = useMemo<NavigationContextValue>(
    () => ({
      activeModule,
      activeModuleDef,
      activeSectionDef,
      expandedSections,
      sidebarCollapsed,
      recentModuleIds,
      navigateToModule,
      toggleSection,
      openSection,
      expandAllSections,
      collapseAllSections,
      setSidebarCollapsed,
      toggleSidebarCollapsed,
    }),
    [
      activeModule,
      activeModuleDef,
      activeSectionDef,
      expandedSections,
      sidebarCollapsed,
      recentModuleIds,
      navigateToModule,
      toggleSection,
      openSection,
      expandAllSections,
      collapseAllSections,
      toggleSidebarCollapsed,
    ]
  );

  return React.createElement(NavigationContext.Provider, { value }, children);
};

export function useNavigation(): NavigationContextValue {
  const ctx = useContext(NavigationContext);
  if (!ctx) {
    throw new Error('useNavigation must be used within NavigationProvider');
  }
  return ctx;
}
