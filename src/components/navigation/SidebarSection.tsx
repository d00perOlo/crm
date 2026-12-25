import React from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import type { ModuleId } from '../../types/milvita';
import type { ModuleDefinition, NavSectionConfig } from '../../types/navigation';
import { SidebarItem } from './SidebarItem';

interface SidebarSectionProps {
  section: NavSectionConfig;
  modules: ModuleDefinition[];
  isExpanded: boolean;
  isCompact: boolean;
  activeModule: ModuleId;
  pendingApprovals: number;
  workingAgents: number;
  openTasks: number;
  isFavorite: (id: ModuleId) => boolean;
  canAddFavorite: boolean;
  registerItemRef: (id: ModuleId) => (el: HTMLButtonElement | null) => void;
  onToggleSection: (id: NavSectionConfig['id']) => void;
  onSelectModule: (id: ModuleId) => void;
  onToggleFavorite: (id: ModuleId) => void;
}

export const SidebarSection: React.FC<SidebarSectionProps> = ({
  section,
  modules,
  isExpanded,
  isCompact,
  activeModule,
  pendingApprovals,
  workingAgents,
  openTasks,
  isFavorite,
  canAddFavorite,
  registerItemRef,
  onToggleSection,
  onSelectModule,
  onToggleFavorite,
}) => {
  const SectionIcon = section.icon;
  const hasActiveChild = modules.some((m) => m.id === activeModule);

  const getModuleBadge = (
    id: ModuleId
  ): { count: number; tone: 'AMBER' | 'GREEN' | 'NEUTRAL' } => {
    if (id === 'APPROVAL_CENTER') return { count: pendingApprovals, tone: 'AMBER' };
    if (id === 'AI_AGENTS') return { count: workingAgents, tone: 'GREEN' };
    if (id === 'TASKS') return { count: openTasks, tone: 'NEUTRAL' };
    return { count: 0, tone: 'NEUTRAL' };
  };

  if (isCompact) {
    return (
      <div className="space-y-1 py-1 border-b border-[#C6C6C6] last:border-b-0">
        <div className="flex justify-center">
          <button
            type="button"
            data-nav-focusable="true"
            onClick={() => onToggleSection(section.id)}
            aria-expanded={isExpanded}
            aria-label={`${section.label} (${isExpanded ? 'zwiń' : 'rozwiń'})`}
            title={`${section.label} — ${modules.length} modułów`}
            className={`w-10 h-7 flex items-center justify-center rounded-[2px] border cursor-pointer transition-colors ${
              hasActiveChild && !isExpanded
                ? 'bg-[#1B365D] text-[#84CC16] border-[#0C1B33]'
                : isExpanded
                ? 'bg-[#D6DCE5] text-[#1B365D] border-[#94A3B8]'
                : 'bg-transparent text-[#525252] border-transparent hover:bg-[#DADADA]'
            }`}
          >
            <SectionIcon className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>

        {isExpanded && (
          <div className="space-y-0.5">
            {modules.map((mod) => {
              const badge = getModuleBadge(mod.id);
              return (
                <SidebarItem
                  key={mod.id}
                  module={mod}
                  isActive={activeModule === mod.id}
                  isCompact={true}
                  isFavorite={isFavorite(mod.id)}
                  canAddFavorite={canAddFavorite}
                  badgeCount={badge.count}
                  badgeTone={badge.tone}
                  itemRef={registerItemRef(mod.id)}
                  onSelect={onSelectModule}
                />
              );
            })}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-0.5">
      <button
        type="button"
        data-nav-focusable="true"
        onClick={() => onToggleSection(section.id)}
        aria-expanded={isExpanded}
        aria-controls={`sidebar-sec-${section.id}`}
        className={`w-full px-2 py-1.5 rounded-[2px] flex items-center justify-between gap-2 text-left cursor-pointer transition-colors border ${
          hasActiveChild && !isExpanded
            ? 'bg-[#DDE7F2] border-[#8EA8C8] text-[#1B365D]'
            : 'bg-[#DCDCDC] border-[#C6C6C6] hover:bg-[#D2D2D2] text-[#202020]'
        }`}
      >
        <span className="flex items-center gap-1.5 min-w-0">
          {isExpanded ? (
            <ChevronDown className="w-3.5 h-3.5 text-[#404040] shrink-0" aria-hidden="true" />
          ) : (
            <ChevronRight className="w-3.5 h-3.5 text-[#404040] shrink-0" aria-hidden="true" />
          )}
          <SectionIcon className="w-3.5 h-3.5 text-[#1B365D] shrink-0" aria-hidden="true" />
          <span className="text-[11px] font-bold tracking-wider uppercase whitespace-nowrap">
            {section.label}
          </span>
        </span>

        <span className="text-[10px] font-mono tabular-nums text-[#525252] shrink-0">
          {modules.length}
        </span>
      </button>

      {isExpanded && (
        <div
          id={`sidebar-sec-${section.id}`}
          role="group"
          aria-label={section.label}
          className="pl-1.5 space-y-0.5 pt-0.5 pb-1"
        >
          {modules.map((mod) => {
            const badge = getModuleBadge(mod.id);
            return (
              <SidebarItem
                key={mod.id}
                module={mod}
                isActive={activeModule === mod.id}
                isCompact={false}
                isFavorite={isFavorite(mod.id)}
                canAddFavorite={canAddFavorite}
                badgeCount={badge.count}
                badgeTone={badge.tone}
                itemRef={registerItemRef(mod.id)}
                onSelect={onSelectModule}
                onToggleFavorite={onToggleFavorite}
              />
            );
          })}
        </div>
      )}
    </div>
  );
};
