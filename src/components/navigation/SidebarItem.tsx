import React from 'react';
import { Star } from 'lucide-react';
import type { ModuleDefinition } from '../../types/navigation';
import { MODULE_STATUS_LABELS_PL, NAV_SECTION_BY_ID } from '../../config/navigation';
import { AnimatedNumber } from '../common/AnimatedNumber';

interface SidebarItemProps {
  module: ModuleDefinition;
  isActive: boolean;
  isCompact: boolean;
  isFavorite: boolean;
  canAddFavorite: boolean;
  badgeCount?: number;
  badgeTone?: 'AMBER' | 'GREEN' | 'NEUTRAL';
  itemRef?: (el: HTMLButtonElement | null) => void;
  onSelect: (id: ModuleDefinition['id']) => void;
  onToggleFavorite?: (id: ModuleDefinition['id']) => void;
}

export const SidebarItem: React.FC<SidebarItemProps> = ({
  module,
  isActive,
  isCompact,
  isFavorite,
  canAddFavorite,
  badgeCount = 0,
  badgeTone = 'NEUTRAL',
  itemRef,
  onSelect,
  onToggleFavorite,
}) => {
  const Icon = module.icon;
  const sectionLabel = NAV_SECTION_BY_ID[module.category]?.label ?? module.category;
  const isPlanned = module.status === 'PLANNED';

  const badgeClass =
    badgeTone === 'AMBER'
      ? isActive
        ? 'bg-[#84CC16] text-[#172604]'
        : 'bg-[#D99B20] text-white'
      : badgeTone === 'GREEN'
      ? 'bg-[#16803C] text-white'
      : isActive
      ? 'bg-white/20 text-white'
      : 'bg-[#D4D4D4] text-[#202020]';

  if (isCompact) {
    return (
      <div className="relative flex justify-center">
        <button
          ref={itemRef}
          type="button"
          data-nav-focusable="true"
          data-module-id={module.id}
          onClick={() => onSelect(module.id)}
          aria-current={isActive ? 'page' : undefined}
          aria-label={`${module.label} (${sectionLabel})`}
          title={`${module.label} · ${sectionLabel} [${MODULE_STATUS_LABELS_PL[module.status]}]`}
          className={`relative w-10 h-9 flex items-center justify-center rounded-[2px] border transition-colors cursor-pointer ${
            isActive
              ? 'bg-[#1B365D] text-[#84CC16] border-[#0C1B33]'
              : isPlanned
              ? 'text-[#525252] border-transparent hover:bg-[#DADADA] hover:text-[#202020]'
              : 'text-[#202020] border-transparent hover:bg-[#DADADA]'
          }`}
        >
          <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
          {badgeCount > 0 && (
            <span
              className={`absolute -top-0.5 -right-0.5 min-w-[14px] h-[14px] px-0.5 flex items-center justify-center text-[9px] font-mono font-bold tabular-nums rounded-[2px] ${badgeClass}`}
            >
              <AnimatedNumber value={badgeCount} />
            </span>
          )}
        </button>
      </div>
    );
  }

  return (
    <div
      className={`group relative flex items-center rounded-[2px] border transition-colors ${
        isActive
          ? 'bg-[#1B365D] text-white border-[#0C1B33]'
          : 'border-transparent hover:bg-[#DCDCDC]'
      }`}
    >
      <button
        ref={itemRef}
        type="button"
        data-nav-focusable="true"
        data-module-id={module.id}
        onClick={() => onSelect(module.id)}
        aria-current={isActive ? 'page' : undefined}
        title={module.description}
        className={`flex-1 min-w-0 flex items-center justify-between gap-1.5 px-2 py-2 lg:py-1.5 text-left text-[12px] leading-tight cursor-pointer ${
          isActive
            ? 'text-white font-semibold'
            : isPlanned
            ? 'text-[#4A5568] font-medium hover:text-[#202020]'
            : 'text-[#202020] font-semibold'
        }`}
      >
        <span className="flex items-center gap-2 min-w-0">
          <Icon
            className={`w-3.5 h-3.5 shrink-0 ${
              isActive
                ? 'text-[#84CC16]'
                : isPlanned
                ? 'text-[#64748B]'
                : 'text-[#1B365D]'
            }`}
            aria-hidden="true"
          />
          <span className="whitespace-nowrap">{module.label}</span>
        </span>

        <span className="flex items-center gap-1 shrink-0">
          {module.status === 'LIVE' && (
            <span
              className={`text-[9px] font-mono font-bold tracking-tight ${
                isActive ? 'text-[#84CC16]' : 'text-[#16803C]'
              }`}
            >
              LIVE
            </span>
          )}
          {badgeCount > 0 && (
            <span
              className={`px-1.5 py-0.5 text-[10px] font-mono font-bold tabular-nums rounded-[2px] ${badgeClass}`}
            >
              <AnimatedNumber value={badgeCount} />
            </span>
          )}
        </span>
      </button>

      {onToggleFavorite && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleFavorite(module.id);
          }}
          disabled={!isFavorite && !canAddFavorite}
          aria-label={
            isFavorite
              ? `Usuń ${module.label} z ulubionych`
              : canAddFavorite
              ? `Przypnij ${module.label} do ulubionych`
              : 'Osiągnięto limit 8 ulubionych modułów'
          }
          title={
            isFavorite
              ? 'Usuń z ulubionych'
              : canAddFavorite
              ? 'Przypnij do ulubionych'
              : 'Maksymalnie 8 ulubionych modułów'
          }
          className={`mr-1 p-1 rounded-[2px] shrink-0 transition-opacity cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed ${
            isFavorite
              ? 'opacity-100'
              : 'opacity-0 group-hover:opacity-100 focus-visible:opacity-100'
          } ${
            isActive
              ? 'text-[#84CC16] hover:bg-white/15'
              : isFavorite
              ? 'text-[#B45309] hover:bg-[#C8C8C8]'
              : 'text-[#64748B] hover:text-[#1B365D] hover:bg-[#C8C8C8]'
          }`}
        >
          <Star
            className="w-3 h-3"
            fill={isFavorite ? 'currentColor' : 'none'}
            aria-hidden="true"
          />
        </button>
      )}
    </div>
  );
};
