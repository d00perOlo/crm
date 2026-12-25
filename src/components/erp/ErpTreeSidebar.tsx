import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronRight, FileText, Folder, FolderOpen, Search, Star, X } from 'lucide-react';
import { ERP_NODE_BY_ID, ERP_TREE_SECTIONS } from '../../config/erpTree';
import { useErp } from '../../context/ErpContext';

interface ErpTreeSidebarProps {
  desktopOpen: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const SHOW_UNCONFIG_KEY = 'milvita_erp_v2_show_unconfigured';

export const ErpTreeSidebar: React.FC<ErpTreeSidebarProps> = ({
  desktopOpen,
  mobileOpen,
  onCloseMobile,
}) => {
  const {
    activeNodeId,
    selectNode,
    expandedSections,
    toggleSection,
    expandAllSections,
    collapseAllSections,
    favorites,
    toggleFavorite,
    sidebarWidth,
    setSidebarWidth,
  } = useErp();

  const [filterQuery, setFilterQuery] = useState('');
  const [showUnconfigured, setShowUnconfigured] = useState<boolean>(() => {
    try {
      return localStorage.getItem(SHOW_UNCONFIG_KEY) === 'true';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(SHOW_UNCONFIG_KEY, String(showUnconfigured));
    } catch {
      // ignore storage errors
    }
  }, [showUnconfigured]);

  const draggingRef = useRef(false);

  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      if (!draggingRef.current) return;
      setSidebarWidth(e.clientX);
    };
    const onUp = () => {
      draggingRef.current = false;
      document.body.style.cursor = '';
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [setSidebarWidth]);

  const handleSelect = (nodeId: string) => {
    selectNode(nodeId);
    onCloseMobile();
  };

  const visibleSections = useMemo(() => {
    const q = filterQuery.trim().toLowerCase();
    return ERP_TREE_SECTIONS.map((sec) => {
      const nodes = sec.nodes.filter((n) => {
        const isActive = n.id === activeNodeId;
        const matchesQuery = !q || `${n.code} ${n.label} ${sec.label}`.toLowerCase().includes(q);
        if (!matchesQuery) return false;
        if (q || showUnconfigured || isActive) return true;
        return n.specialView !== 'NOT_CONFIGURED';
      });
      const hiddenCount = sec.nodes.length - nodes.length;
      return { sec, nodes, hiddenCount };
    }).filter(({ nodes }) => nodes.length > 0);
  }, [filterQuery, showUnconfigured, activeNodeId]);

  const totalUnconfiguredHidden = useMemo(() => {
    if (filterQuery.trim() || showUnconfigured) return 0;
    return ERP_TREE_SECTIONS.reduce(
      (sum, sec) =>
        sum + sec.nodes.filter((n) => n.specialView === 'NOT_CONFIGURED' && n.id !== activeNodeId).length,
      0
    );
  }, [filterQuery, showUnconfigured, activeNodeId]);

  const renderTreeContent = (isDrawer: boolean) => (
    <div className="h-full flex flex-col bg-[#FFFFFF] win95-sunken select-none">
      {/* Header strip */}
      <div className="bg-[#C0C0C0] border-b border-[#808080] px-2 py-1.5 space-y-1.5 shrink-0">
        <div className="flex items-center justify-between gap-1">
          <span className="text-[11px] font-bold text-[#000080] truncate">MODUŁY SYSTEMU</span>
          <div className="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              onClick={expandAllSections}
              className="win95-btn px-1.5 py-0.5 text-[10px]"
              title="Rozwiń wszystkie kategorie"
            >
              +
            </button>
            <button
              type="button"
              onClick={collapseAllSections}
              className="win95-btn px-1.5 py-0.5 text-[10px]"
              title="Zwiń wszystkie kategorie"
            >
              −
            </button>
            {isDrawer && (
              <button
                type="button"
                onClick={onCloseMobile}
                className="win95-btn px-1 py-0.5 text-[10px]"
                aria-label="Zamknij drzewo"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>

        {/* Quick module search */}
        <div className="win95-sunken bg-white flex items-center gap-1 px-1.5 py-0.5">
          <Search className="w-3 h-3 text-[#606060] shrink-0" />
          <input
            type="text"
            value={filterQuery}
            onChange={(e) => setFilterQuery(e.target.value)}
            placeholder="Filtruj moduły..."
            className="w-full text-[11px] bg-transparent focus:outline-none text-black"
          />
          {filterQuery && (
            <button
              type="button"
              onClick={() => setFilterQuery('')}
              className="text-[10px] text-[#808080] hover:text-black cursor-pointer px-0.5"
              title="Wyczyść filtr"
            >
              ×
            </button>
          )}
        </div>

        {/* Mode toggle: active only vs all */}
        <div className="grid grid-cols-2 gap-1 text-[10px]">
          <button
            type="button"
            onClick={() => setShowUnconfigured(false)}
            className={`py-0.5 px-1 ${!showUnconfigured ? 'win95-btn-primary' : 'win95-btn'}`}
            title="Pokaż tylko gotowe moduły operacyjne"
          >
            Aktywne
          </button>
          <button
            type="button"
            onClick={() => setShowUnconfigured(true)}
            className={`py-0.5 px-1 ${showUnconfigured ? 'win95-btn-primary' : 'win95-btn'}`}
            title="Pokaż wszystkie moduły łącznie z wymagającymi konfiguracji"
          >
            Wszystkie ({totalUnconfiguredHidden > 0 ? `+${totalUnconfiguredHidden}` : '100%'})
          </button>
        </div>
      </div>

      <nav
        aria-label="Drzewo modułów MILVITA ERP"
        className="flex-1 overflow-y-auto overflow-x-hidden p-1.5 space-y-1.5 text-[12px]"
      >
        {/* ULUBIONE */}
        {!filterQuery.trim() && favorites.length > 0 && (
          <div className="border-b border-[#D4D4D4] pb-1.5">
            <div className="px-1 py-0.5 text-[11px] font-bold text-[#000080] flex items-center gap-1">
              <Star className="w-3 h-3 text-[#008080] fill-[#008080] shrink-0" />
              <span>ULUBIONE</span>
            </div>
            <div className="pl-1 space-y-0.5 mt-0.5">
              {favorites.map((nodeId) => {
                const node = ERP_NODE_BY_ID[nodeId];
                if (!node) return null;
                const active = activeNodeId === node.id;
                return (
                  <div key={`fav-${node.id}`} className="flex items-center group">
                    <button
                      type="button"
                      onClick={() => handleSelect(node.id)}
                      className={`flex-1 min-w-0 flex items-center gap-1.5 px-1.5 py-1 text-left text-[11px] cursor-pointer ${
                        active ? 'bg-[#000080] text-white font-bold' : 'text-black hover:bg-[#E8F0F8]'
                      }`}
                    >
                      <FileText className="w-3 h-3 shrink-0" />
                      <span className="truncate">{node.label}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleFavorite(node.id)}
                      className="px-1 text-[10px] text-[#808080] hover:text-[#800000] cursor-pointer"
                      title="Odepnij z Ulubionych"
                      aria-label={`Odepnij ${node.label} z Ulubionych`}
                    >
                      ×
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ERP SECTIONS */}
        {visibleSections.length === 0 ? (
          <div className="p-2 text-[11px] text-[#606060]">
            Brak modułów pasujących do filtra.
          </div>
        ) : (
          visibleSections.map(({ sec, nodes }) => {
            const isExpanded = Boolean(filterQuery.trim()) || Boolean(expandedSections[sec.id]);
            const hasActiveChild = nodes.some((n) => n.id === activeNodeId);
            return (
              <div key={sec.id}>
                <button
                  type="button"
                  onClick={() => toggleSection(sec.id)}
                  aria-expanded={isExpanded}
                  className={`w-full flex items-center gap-1.5 px-1 py-1 text-left text-[11px] font-bold cursor-pointer ${
                    hasActiveChild && !isExpanded
                      ? 'bg-[#E0E8F0] text-[#000080]'
                      : 'text-black hover:bg-[#E8F0F8]'
                  }`}
                >
                  {isExpanded ? (
                    <ChevronDown className="w-3 h-3 shrink-0 text-[#404040]" />
                  ) : (
                    <ChevronRight className="w-3 h-3 shrink-0 text-[#404040]" />
                  )}
                  {isExpanded ? (
                    <FolderOpen className="w-3.5 h-3.5 shrink-0 text-[#008080]" />
                  ) : (
                    <Folder className="w-3.5 h-3.5 shrink-0 text-[#008080]" />
                  )}
                  <span className="truncate">{sec.label}</span>
                  <span className="ml-auto font-mono text-[10px] font-normal text-[#606060]">
                    {nodes.length}
                  </span>
                </button>

                {isExpanded && (
                  <div className="ml-2.5 pl-2 border-l border-dotted border-[#A0A0A0] space-y-0.5 mt-0.5">
                    {nodes.map((node) => {
                      const active = activeNodeId === node.id;
                      const isFav = favorites.includes(node.id);
                      const needsConfig = node.specialView === 'NOT_CONFIGURED';
                      return (
                        <div key={node.id} className="flex items-center group">
                          <button
                            type="button"
                            onClick={() => handleSelect(node.id)}
                            className={`flex-1 min-w-0 flex items-center justify-between gap-1 px-1.5 py-1 text-left text-[11px] cursor-pointer ${
                              active
                                ? 'bg-[#000080] text-white font-bold'
                                : needsConfig
                                ? 'text-[#707070] hover:bg-[#E8F0F8] hover:text-black'
                                : 'text-black hover:bg-[#E8F0F8]'
                            }`}
                            title={`${node.code} ${node.label}${needsConfig ? ' — Wymaga konfiguracji' : ''}`}
                          >
                            <span className="truncate">{node.label}</span>
                            {needsConfig && !active && (
                              <span className="text-[9px] px-1 border border-[#C0C0C0] bg-[#F4F4F4] text-[#707070] shrink-0">
                                konfiguracja
                              </span>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleFavorite(node.id)}
                            title={isFav ? 'Usuń z Ulubionych' : 'Przypnij do Ulubionych'}
                            aria-label={isFav ? `Usuń ${node.label} z Ulubionych` : `Przypnij ${node.label} do Ulubionych`}
                            className={`px-0.5 cursor-pointer shrink-0 ${
                              isFav
                                ? 'text-[#008080]'
                                : 'opacity-0 group-hover:opacity-100 text-[#808080] hover:text-[#008080]'
                            }`}
                          >
                            <Star className={`w-2.5 h-2.5 ${isFav ? 'fill-[#008080]' : ''}`} />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })
        )}

        {!showUnconfigured && !filterQuery.trim() && totalUnconfiguredHidden > 0 && (
          <div className="pt-2 border-t border-[#E0E0E0] px-1">
            <button
              type="button"
              onClick={() => setShowUnconfigured(true)}
              className="w-full win95-btn py-1 px-2 text-[10px] text-[#404040]"
            >
              Pokaż {totalUnconfiguredHidden} modułów do konfiguracji
            </button>
          </div>
        )}
      </nav>
    </div>
  );

  return (
    <>
      {desktopOpen && (
        <div className="hidden lg:flex shrink-0 h-full">
          <aside style={{ width: sidebarWidth }} className="h-full shrink-0 p-1.5 pr-0 bg-[#C0C0C0]">
            {renderTreeContent(false)}
          </aside>
          {/* Classic draggable splitter */}
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Zmień szerokość drzewa modułów"
            onMouseDown={() => {
              draggingRef.current = true;
              document.body.style.cursor = 'col-resize';
            }}
            className="w-[5px] bg-[#C0C0C0] hover:bg-[#008080]/40 cursor-col-resize shrink-0"
            title="Przeciągnij, aby zmienić szerokość menu"
          />
        </div>
      )}

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex" role="dialog" aria-modal="true" aria-label="Drzewo modułów">
          <div className="fixed inset-0 bg-black/40" onClick={onCloseMobile} aria-hidden="true" />
          <aside className="relative z-10 w-[min(86vw,300px)] h-full bg-[#C0C0C0] p-1.5">
            {renderTreeContent(true)}
          </aside>
        </div>
      )}
    </>
  );
};
