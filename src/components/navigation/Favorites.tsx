import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Star, X } from 'lucide-react';
import { MODULE_BY_ID } from '../../config/moduleRegistry';
import { NAV_SECTION_BY_ID } from '../../config/navigation';
import type { ModuleId } from '../../types/milvita';

interface FavoritesProps {
  favorites: ModuleId[];
  maxFavorites: number;
  activeModule: ModuleId;
  isCompact: boolean;
  onSelect: (id: ModuleId) => void;
  onRemove: (id: ModuleId) => void;
  onMove: (id: ModuleId, direction: 'UP' | 'DOWN') => void;
}

export const Favorites: React.FC<FavoritesProps> = ({
  favorites,
  maxFavorites,
  activeModule,
  isCompact,
  onSelect,
  onRemove,
  onMove,
}) => {
  const [editingOrder, setEditingOrder] = useState(false);

  if (favorites.length === 0) {
    return null;
  }

  if (isCompact) {
    return (
      <div className="space-y-1 pb-1.5 border-b border-[#B8B8B8]">
        <div
          className="flex justify-center py-0.5 text-[#946300]"
          title={`Ulubione (${favorites.length}/${maxFavorites})`}
        >
          <Star className="w-3.5 h-3.5" fill="currentColor" aria-hidden="true" />
        </div>
        {favorites.map((id) => {
          const mod = MODULE_BY_ID[id];
          if (!mod) return null;
          const Icon = mod.icon;
          const isActive = activeModule === id;
          return (
            <div key={`fav-compact-${id}`} className="flex justify-center">
              <button
                type="button"
                data-nav-focusable="true"
                onClick={() => onSelect(id)}
                aria-current={isActive ? 'page' : undefined}
                aria-label={`Ulubione: ${mod.label}`}
                title={`Ulubione · ${mod.label}`}
                className={`w-10 h-8 flex items-center justify-center rounded-[2px] border transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-[#1B365D] text-[#84CC16] border-[#0C1B33]'
                    : 'text-[#1B365D] border-transparent hover:bg-[#DADADA]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
              </button>
            </div>
          );
        })}
      </div>
    );
  }

  return (
    <section
      aria-label="Ulubione moduły"
      className="pb-2 mb-1.5 border-b border-[#B8B8B8] space-y-1"
    >
      <div className="px-2 py-1 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Star className="w-3 h-3 text-[#946300] shrink-0" fill="currentColor" aria-hidden="true" />
          <span className="text-[10px] font-mono font-bold tracking-wider text-[#404040] truncate">
            ULUBIONE
          </span>
          <span className="text-[10px] font-mono tabular-nums text-[#606060]">
            {favorites.length}/{maxFavorites}
          </span>
        </div>

        <button
          type="button"
          onClick={() => setEditingOrder((v) => !v)}
          className={`px-1.5 py-0.5 text-[10px] font-mono rounded-[2px] border cursor-pointer transition-colors ${
            editingOrder
              ? 'bg-[#1B365D] text-white border-[#0C1B33]'
              : 'bg-[#DEDEDE] text-[#404040] border-[#B0B0B0] hover:bg-[#EBEBEB]'
          }`}
          title="Zmień kolejność lub odepnij ulubione"
        >
          {editingOrder ? 'Gotowe' : 'Kolejność'}
        </button>
      </div>

      <div className="space-y-0.5">
        {favorites.map((id, idx) => {
          const mod = MODULE_BY_ID[id];
          if (!mod) return null;
          const Icon = mod.icon;
          const isActive = activeModule === id;
          const sectionLabel = NAV_SECTION_BY_ID[mod.category]?.label ?? mod.category;

          return (
            <div
              key={`fav-${id}`}
              className={`group flex items-center rounded-[2px] border transition-colors ${
                isActive
                  ? 'bg-[#1B365D] text-white border-[#0C1B33]'
                  : 'border-transparent hover:bg-[#DCDCDC]'
              }`}
            >
              <button
                type="button"
                data-nav-focusable="true"
                onClick={() => onSelect(id)}
                aria-current={isActive ? 'page' : undefined}
                title={`${mod.label} (${sectionLabel})`}
                className={`flex-1 min-w-0 flex items-center gap-2 px-2 py-2 lg:py-1.5 text-left text-[12px] font-semibold cursor-pointer ${
                  isActive ? 'text-white' : 'text-[#202020]'
                }`}
              >
                <Icon
                  className={`w-3.5 h-3.5 shrink-0 ${
                    isActive ? 'text-[#84CC16]' : 'text-[#1B365D]'
                  }`}
                  aria-hidden="true"
                />
                <span className="whitespace-nowrap">{mod.label}</span>
              </button>

              {editingOrder ? (
                <div className="flex items-center gap-0.5 pr-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => onMove(id, 'UP')}
                    disabled={idx === 0}
                    aria-label={`Przesuń ${mod.label} w górę`}
                    className={`p-0.5 rounded-[2px] cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed ${
                      isActive ? 'hover:bg-white/15 text-white' : 'hover:bg-[#C6C6C6] text-[#404040]'
                    }`}
                  >
                    <ChevronUp className="w-3 h-3" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onMove(id, 'DOWN')}
                    disabled={idx === favorites.length - 1}
                    aria-label={`Przesuń ${mod.label} w dół`}
                    className={`p-0.5 rounded-[2px] cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed ${
                      isActive ? 'hover:bg-white/15 text-white' : 'hover:bg-[#C6C6C6] text-[#404040]'
                    }`}
                  >
                    <ChevronDown className="w-3 h-3" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemove(id)}
                    aria-label={`Usuń ${mod.label} z ulubionych`}
                    className={`p-0.5 rounded-[2px] cursor-pointer ${
                      isActive
                        ? 'hover:bg-white/15 text-[#FCA5A5]'
                        : 'hover:bg-[#C6C6C6] text-[#B91C1C]'
                    }`}
                  >
                    <X className="w-3 h-3" aria-hidden="true" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => onRemove(id)}
                  aria-label={`Odepnij ${mod.label} z ulubionych`}
                  title="Odepnij z ulubionych"
                  className={`mr-1 p-1 rounded-[2px] opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity cursor-pointer shrink-0 ${
                    isActive
                      ? 'text-white/80 hover:text-white hover:bg-white/15'
                      : 'text-[#64748B] hover:text-[#B91C1C] hover:bg-[#C6C6C6]'
                  }`}
                >
                  <X className="w-3 h-3" aria-hidden="true" />
                </button>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
};
