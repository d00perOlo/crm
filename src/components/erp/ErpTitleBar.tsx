import React from 'react';
import { Menu, PanelLeft, PanelRight, Search } from 'lucide-react';
import { useErp } from '../../context/ErpContext';

interface ErpTitleBarProps {
  onToggleMobileNav: () => void;
  desktopTreeOpen: boolean;
  onToggleDesktopTree: () => void;
}

export const ErpTitleBar: React.FC<ErpTitleBarProps> = ({
  onToggleMobileNav,
  desktopTreeOpen,
  onToggleDesktopTree,
}) => {
  const { activeNode, activeSectionLabel, inspectorOpen, setInspectorOpen, setGlobalSearchOpen } =
    useErp();

  return (
    <header className="win95-titlebar px-2 py-1 flex items-center justify-between gap-2 shrink-0 select-none">
      <div className="flex items-center gap-2 min-w-0">
        <button
          type="button"
          onClick={onToggleMobileNav}
          className="lg:hidden win95-btn px-1.5 py-0.5 text-[11px] min-h-[26px]"
          aria-label="Otwórz drzewo modułów"
          title="Drzewo modułów"
        >
          <Menu className="w-3.5 h-3.5" />
        </button>

        <div className="w-4 h-4 bg-[#008080] border border-[#FFFFFF] flex items-center justify-center shrink-0">
          <span className="text-[10px] font-bold text-white leading-none">M</span>
        </div>

        <h1 className="text-[12px] sm:text-[13px] font-bold tracking-normal text-white truncate">
          MILVITA COMMANDER
          <span className="font-normal text-[#DFDFDF]"> | {activeSectionLabel} — {activeNode.label}</span>
          <span className="hidden sm:inline font-normal text-[#DFDFDF]"> | Wersja 2.0</span>
        </h1>
      </div>

      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={() => setGlobalSearchOpen(true)}
          className="win95-btn px-2 py-0.5 text-[11px] h-[22px]"
          title="Wyszukiwarka globalna (Ctrl+K)"
          aria-label="Wyszukiwarka globalna"
        >
          <Search className="w-3 h-3" />
          <span className="hidden md:inline">Szukaj (Ctrl+K)</span>
        </button>

        <button
          type="button"
          onClick={onToggleDesktopTree}
          className="hidden lg:inline-flex win95-btn px-2 py-0.5 text-[11px] h-[22px]"
          title={desktopTreeOpen ? 'Ukryj drzewo modułów' : 'Pokaż drzewo modułów'}
          aria-label={desktopTreeOpen ? 'Ukryj drzewo modułów' : 'Pokaż drzewo modułów'}
        >
          <PanelLeft className="w-3 h-3" />
          <span className="hidden xl:inline">{desktopTreeOpen ? 'Ukryj menu' : 'Menu'}</span>
        </button>

        <button
          type="button"
          onClick={() => setInspectorOpen((v) => !v)}
          className="hidden md:inline-flex win95-btn px-2 py-0.5 text-[11px] h-[22px]"
          title={inspectorOpen ? 'Ukryj panel szczegółów' : 'Pokaż panel szczegółów'}
          aria-label={inspectorOpen ? 'Ukryj panel szczegółów' : 'Pokaż panel szczegółów'}
        >
          <PanelRight className="w-3 h-3" />
          <span className="hidden xl:inline">{inspectorOpen ? 'Ukryj szczegóły' : 'Szczegóły'}</span>
        </button>
      </div>
    </header>
  );
};
