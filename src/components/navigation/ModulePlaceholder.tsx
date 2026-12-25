import React from 'react';
import {
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  Database,
  Lock,
  Plug,
  Star,
  Terminal,
} from 'lucide-react';
import { MODULE_STATUS_LABELS_PL, NAV_SECTION_BY_ID } from '../../config/navigation';
import { useFavorites } from '../../hooks/useFavorites';
import { useNavigation } from '../../hooks/useNavigation';
import type { ModuleDefinition } from '../../types/navigation';
import { Win95Window } from '../common/Win95Window';

interface ModulePlaceholderProps {
  module: ModuleDefinition;
}

export const ModulePlaceholder: React.FC<ModulePlaceholderProps> = ({ module }) => {
  const { navigateToModule } = useNavigation();
  const { isFavorite, toggleFavorite, canAddMore } = useFavorites();

  const Icon = module.icon;
  const section = NAV_SECTION_BY_ID[module.category];
  const pinned = isFavorite(module.id);

  return (
    <div className="space-y-3">
      <Win95Window
        title={`${section.label} / ${module.label.toUpperCase()}`}
        subtitle={module.route}
        icon={<Icon className="w-4 h-4" aria-hidden="true" />}
        headerRight={
          <div className="flex items-center gap-1.5">
            <span className="px-2 py-0.5 bg-[#FDF5E6] text-[#946300] border border-[#D99B20] font-mono text-[10px] font-bold rounded-[2px]">
              {MODULE_STATUS_LABELS_PL[module.status]}
            </span>
            <button
              type="button"
              onClick={() => toggleFavorite(module.id)}
              disabled={!pinned && !canAddMore}
              className="win95-btn px-2 py-0.5 text-[10px] text-[#202020]"
              title={pinned ? 'Usuń z ulubionych' : 'Przypnij do ulubionych'}
            >
              <Star
                className={`w-3 h-3 ${pinned ? 'text-[#B45309]' : 'text-[#525252]'}`}
                fill={pinned ? 'currentColor' : 'none'}
                aria-hidden="true"
              />
              <span>{pinned ? 'W ulubionych' : 'Przypnij'}</span>
            </button>
          </div>
        }
      >
        <div className="space-y-4">
          {/* Header Identity Block */}
          <div className="win95-sunken bg-white p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5 min-w-0">
              <div className="w-11 h-11 bg-[#1B365D] border border-[#0C1B33] rounded-[2px] flex items-center justify-center shrink-0">
                <Icon className="w-5 h-5 text-[#84CC16]" aria-hidden="true" />
              </div>
              <div className="space-y-1 min-w-0">
                <div className="text-[11px] font-mono text-[#525252]">
                  {section.label} · MODUŁ PLANOWANY · {module.id}
                </div>
                <h1 className="text-base sm:text-lg font-bold text-[#1B365D] leading-snug">
                  {module.label}
                </h1>
                <p className="text-xs sm:text-[13px] text-[#333333] max-w-3xl leading-relaxed">
                  {module.description}
                </p>
              </div>
            </div>

            <div className="shrink-0 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => navigateToModule('OVERVIEW')}
                className="win95-btn px-3 py-1.5 text-xs"
              >
                <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Pulpit główny</span>
              </button>
              <button
                type="button"
                onClick={() => navigateToModule('ROADMAP')}
                className="win95-btn-primary px-3 py-1.5 text-xs"
              >
                <CalendarClock className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Plan wdrożenia</span>
              </button>
            </div>
          </div>

          {/* 2-Column Technical Specification Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch">
            {/* Planned Features */}
            <div className="lg:col-span-7 win95-sunken bg-white p-3.5 space-y-2.5">
              <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-1.5">
                <h2 className="text-xs font-mono font-bold text-[#1B365D] uppercase">
                  Planowane funkcje modułu
                </h2>
                <span className="text-[10px] font-mono text-[#525252]">
                  {module.plannedFeatures?.length ?? 0} pozycji
                </span>
              </div>

              {module.plannedFeatures && module.plannedFeatures.length > 0 ? (
                <ul className="space-y-2 text-xs text-[#202020]">
                  {module.plannedFeatures.map((feat) => (
                    <li key={feat} className="flex items-start gap-2 leading-relaxed">
                      <CheckCircle2
                        className="w-3.5 h-3.5 text-[#1B365D] shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-[#525252]">
                  Zakres funkcjonalny modułu zostanie skonfigurowany zgodnie z harmonogramem wdrożenia.
                </p>
              )}

              <div className="pt-2 border-t border-[#EAEAEA] text-[11px] text-[#525252]">
                Widok informacyjny — moduł oczekuje na wdrożenie produkcyjne i podpięcie danych rzeczywistych.
              </div>
            </div>

            {/* Required Integrations, Permissions & Supabase Schema Prep */}
            <div className="lg:col-span-5 space-y-3 flex flex-col justify-between">
              <div className="win95-sunken bg-white p-3.5 space-y-2.5 flex-1">
                <div className="border-b border-[#E2E8F0] pb-1.5 flex items-center gap-1.5">
                  <Plug className="w-3.5 h-3.5 text-[#1B365D]" aria-hidden="true" />
                  <h2 className="text-xs font-mono font-bold text-[#1B365D] uppercase">
                    Wymagane integracje i uprawnienia
                  </h2>
                </div>

                <div className="space-y-2 text-xs">
                  <div>
                    <div className="text-[10px] font-mono text-[#525252] mb-1">
                      INTEGRACJE DOCELOWE:
                    </div>
                    <div className="text-xs font-medium text-[#202020]">
                      {module.requiredIntegrations.join(' · ')}
                    </div>
                  </div>

                  <div>
                    <div className="text-[10px] font-mono text-[#525252] mb-1 flex items-center gap-1">
                      <Lock className="w-3 h-3" aria-hidden="true" />
                      <span>WYMAGANE ROLE RBAC:</span>
                    </div>
                    <div className="text-xs font-mono text-[#202020]">
                      {module.requiredPermissions.join(' · ')}
                    </div>
                  </div>

                  {module.supabaseTarget && (
                    <div className="pt-2 border-t border-[#EAEAEA]">
                      <div className="text-[10px] font-mono font-bold text-[#1B365D] mb-1 flex items-center gap-1">
                        <Database className="w-3 h-3" aria-hidden="true" />
                        <span>DOCELOWA STRUKTURA SUPABASE (NIEPODŁĄCZONA):</span>
                      </div>
                      <div className="bg-[#F6F8FA] border border-[#D8E0EA] p-2 font-mono text-[11px] text-[#202020] space-y-0.5">
                        <div>
                          Projekt: <strong>{module.supabaseTarget.project}</strong>
                        </div>
                        <div>
                          Schemat: <strong>{module.supabaseTarget.schema}</strong>
                        </div>
                        <div className="text-[#404040]">
                          Tabele: {module.supabaseTarget.tables.join(', ')}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div className="win95-sunken bg-[#F4F6F9] p-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <span className="text-[11px] text-[#404040]">
                  Chcesz zlecić analizę temu obszarowi przez AI?
                </span>
                <button
                  type="button"
                  onClick={() => navigateToModule('COMMAND_CENTER')}
                  className="win95-btn px-2.5 py-1.5 sm:py-1 text-[11px] shrink-0 self-start sm:self-auto"
                >
                  <Terminal className="w-3 h-3" aria-hidden="true" />
                  <span>Centrum poleceń</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </Win95Window>
    </div>
  );
};
