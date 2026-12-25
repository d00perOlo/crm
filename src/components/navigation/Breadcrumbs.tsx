import React from 'react';
import { ChevronRight } from 'lucide-react';
import { MODULES_BY_ID_FIRST_MAP } from './breadcrumbHelpers';
import { MODULE_STATUS_SHORT_PL } from '../../config/navigation';
import { useNavigation } from '../../hooks/useNavigation';

export const Breadcrumbs: React.FC = () => {
  const { activeModuleDef, activeSectionDef, navigateToModule, openSection } = useNavigation();
  const Icon = activeModuleDef.icon;

  const handleSectionClick = () => {
    openSection(activeSectionDef.id);
    const firstInSection = MODULES_BY_ID_FIRST_MAP[activeSectionDef.id];
    if (firstInSection && firstInSection !== activeModuleDef.id) {
      navigateToModule(firstInSection);
    }
  };

  return (
    <nav
      aria-label="Ścieżka lokalizacji"
      className="flex items-center gap-1 min-w-0 text-[11px] font-mono whitespace-nowrap overflow-hidden"
    >
      <button
        type="button"
        onClick={() => navigateToModule('OVERVIEW')}
        className="text-[#525252] hover:text-[#1B365D] hover:underline font-semibold cursor-pointer shrink-0"
      >
        MILVITA
      </button>

      <ChevronRight className="w-3 h-3 text-[#808080] shrink-0" aria-hidden="true" />

      <button
        type="button"
        onClick={handleSectionClick}
        className="text-[#525252] hover:text-[#1B365D] hover:underline font-semibold uppercase tracking-wide cursor-pointer shrink-0"
      >
        {activeSectionDef.label}
      </button>

      <ChevronRight className="w-3 h-3 text-[#808080] shrink-0" aria-hidden="true" />

      <span className="inline-flex items-center gap-1.5 min-w-0 font-sans font-bold text-[#1B365D] truncate">
        <Icon className="w-3.5 h-3.5 shrink-0 text-[#1B365D]" aria-hidden="true" />
        <span className="truncate">{activeModuleDef.label}</span>
      </span>

      <span className="hidden xl:inline text-[10px] text-[#525252] shrink-0">
        · {MODULE_STATUS_SHORT_PL[activeModuleDef.status]}
      </span>
    </nav>
  );
};
