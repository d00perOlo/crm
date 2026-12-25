import React, { useEffect, useRef, useState } from 'react';
import { useErp } from '../../context/ErpContext';
import { PdfExportToolbarControl } from '../navigation/PdfExportToolbarControl';

interface MenuEntry {
  label?: string;
  shortcut?: string;
  separator?: boolean;
  disabled?: boolean;
  action?: () => void;
}

interface MenuDefinition {
  id: string;
  label: string;
  items: MenuEntry[];
}

interface ErpMenuBarProps {
  onToggleDesktopTree: () => void;
}

export const ErpMenuBar: React.FC<ErpMenuBarProps> = ({ onToggleDesktopTree }) => {
  const {
    selectNode,
    toolbar,
    canUndo,
    undo,
    expandAllSections,
    collapseAllSections,
    setInspectorOpen,
    setGlobalSearchOpen,
    setShortcutsModalOpen,
    setAboutModalOpen,
    createProduct,
    setEditingProductId,
  } = useErp();

  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [menuPos, setMenuPos] = useState<{ top: number; left: number } | null>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const buttonRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const positionMenu = (menuId: string) => {
    const btn = buttonRefs.current[menuId];
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const minMenuWidth = 230;
    const maxLeft = Math.max(4, window.innerWidth - minMenuWidth - 8);
    setMenuPos({
      top: Math.round(rect.bottom + 1),
      left: Math.round(Math.min(Math.max(4, rect.left), maxLeft)),
    });
  };

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) {
        setOpenMenuId(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenuId(null);
    };
    const onResize = () => {
      if (openMenuId) {
        positionMenu(openMenuId);
      }
    };
    window.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onResize);
    };
  }, [openMenuId]);

  const openMenu = (menuId: string) => {
    positionMenu(menuId);
    setOpenMenuId(menuId);
  };

  const menus: MenuDefinition[] = [
    {
      id: 'file',
      label: 'Plik',
      items: [
        {
          label: 'Nowy produkt SKU...',
          shortcut: 'Insert',
          action: () => {
            const p = createProduct();
            selectNode('01.01', 'ALL');
            setEditingProductId(p.id);
          },
        },
        { label: 'Zapisz zmiany', shortcut: 'Ctrl+S', disabled: !toolbar.save, action: () => toolbar.save?.() },
        { separator: true },
        { label: 'Importuj dane...', disabled: !toolbar.import, action: () => toolbar.import?.() },
        { label: 'Eksportuj CSV', disabled: !toolbar.export, action: () => toolbar.export?.() },
        { label: 'Drukuj bieżący widok', shortcut: 'Ctrl+P', action: () => (toolbar.print ? toolbar.print() : window.print()) },
        { separator: true },
        { label: 'DATA CENTER (Google Sheets)', action: () => selectNode('14.00') },
        { label: 'Baza Supabase / migracje SQL', action: () => selectNode('14.04') },
      ],
    },
    {
      id: 'edit',
      label: 'Edycja',
      items: [
        { label: 'Cofnij', shortcut: 'Ctrl+Z', disabled: !canUndo, action: () => undo() },
        { separator: true },
        { label: 'Edytuj rekord', shortcut: 'F2', disabled: !toolbar.edit, action: () => toolbar.edit?.() },
        { label: 'Duplikuj rekord', shortcut: 'Ctrl+D', disabled: !toolbar.duplicate, action: () => toolbar.duplicate?.() },
        { label: 'Archiwizuj / Usuń', shortcut: 'Delete', disabled: !toolbar.delete, action: () => toolbar.delete?.() },
        { separator: true },
        { label: 'Wyszukiwarka globalna...', shortcut: 'Ctrl+K', action: () => setGlobalSearchOpen(true) },
      ],
    },
    {
      id: 'view',
      label: 'Widok',
      items: [
        { label: 'Pokaż / ukryj drzewo modułów', action: onToggleDesktopTree },
        { label: 'Pokaż / ukryj panel szczegółów', action: () => setInspectorOpen((v) => !v) },
        { separator: true },
        { label: 'Rozwiń wszystkie kategorie drzewa', action: expandAllSections },
        { label: 'Zwiń wszystkie kategorie drzewa', action: collapseAllSections },
        { separator: true },
        { label: 'Odśwież dane modułu', shortcut: 'F5', action: () => toolbar.refresh?.() },
      ],
    },
    {
      id: 'products',
      label: 'Produkty',
      items: [
        { label: 'Główna baza SKU', action: () => selectNode('01.01', 'ALL') },
        { label: 'Produkty spożywcze', action: () => selectNode('01.02', 'FOOD') },
        { label: 'Produkty niespożywcze', action: () => selectNode('01.03', 'NON_FOOD') },
        { label: 'Dania główne', action: () => selectNode('01.04', 'MAIN_DISHES') },
        { label: 'Akcesoria', action: () => selectNode('01.05', 'ACCESSORIES') },
        { label: 'Opakowania', action: () => selectNode('01.06', 'PACKAGING') },
        { separator: true },
        { label: 'Produkty do weryfikacji', action: () => selectNode('01.08', 'NEEDS_REVIEW') },
        { label: 'Wykrywanie duplikatów', action: () => selectNode('01.09', 'DUPLICATES') },
        { label: 'Archiwum SKU', action: () => selectNode('01.10', 'ARCHIVE') },
      ],
    },
    {
      id: 'rations',
      label: 'Racje',
      items: [
        { label: 'Kreator racji (2 panele)', action: () => selectNode('02.01', 'ALL') },
        { label: 'MILVITA LIGHT 12H', action: () => selectNode('02.03', 'LIGHT_12H') },
        { label: 'MILVITA PREMIUM', action: () => selectNode('02.04', 'PREMIUM') },
        { separator: true },
        { label: 'Porównywarka wersji', action: () => selectNode('02.05', 'COMPARE') },
        { label: 'Reguły kontroli jakości (QA)', action: () => selectNode('06.06', 'QA_RULES') },
        { label: 'Listy kompletacyjne', action: () => selectNode('02.08', 'PICKING_LIST') },
        { label: 'Historia wersji', action: () => selectNode('02.09', 'VERSIONS') },
      ],
    },
    {
      id: 'ops',
      label: 'Operacje',
      items: [
        { label: 'Producenci i dostawcy', action: () => selectNode('03.02') },
        { label: 'Kalkulator produkcji i zakupów MOQ', action: () => selectNode('06.07') },
        { label: 'Próbki produktów', action: () => selectNode('04.05', 'SAMPLES') },
        { label: 'Terminy przydatności', action: () => selectNode('05.05', 'MISSING_SHELF_LIFE') },
        { separator: true },
        { label: 'Plan wdrożenia (Gantt)', action: () => selectNode('00.03') },
        { label: 'Zadania operacyjne', action: () => selectNode('00.02') },
        { label: 'Blokady i akceptacje', action: () => selectNode('00.06') },
      ],
    },
    {
      id: 'reports',
      label: 'Raporty',
      items: [
        { label: 'Pulpit operacyjny', action: () => selectNode('00.01') },
        { label: 'Raport inwestorski / Archiwum raportów', action: () => selectNode('07.09') },
        { label: 'Podsumowanie finansowe', action: () => selectNode('07.01') },
        { label: 'Badanie rynku', action: () => selectNode('09.06') },
        { label: 'Przetargi i MON', action: () => selectNode('11.01') },
      ],
    },
    {
      id: 'tools',
      label: 'Narzędzia',
      items: [
        { label: 'Centrum Wiedzy i dokumenty', action: () => selectNode('10.01') },
        { label: 'Centrum automatyzacji (Orkiestrator)', action: () => selectNode('13.01') },
        { label: 'Agenci AI', action: () => selectNode('13.02') },
        { label: 'Historia wykonań', action: () => selectNode('13.05') },
        { label: 'Zgodność i HACCP', action: () => selectNode('10.04') },
      ],
    },
    {
      id: 'settings',
      label: 'Ustawienia',
      items: [
        { label: 'DATA CENTER (Google Sheets)', action: () => selectNode('14.00') },
        { label: 'Ustawienia ogólne', action: () => selectNode('14.09') },
        { label: 'Połączenia i integracje', action: () => selectNode('14.03') },
        { label: 'Konfiguracja Supabase / SQL', action: () => selectNode('14.04') },
        { label: 'Użytkownicy i uprawnienia RBAC', action: () => selectNode('14.01') },
      ],
    },
    {
      id: 'help',
      label: 'Pomoc',
      items: [
        { label: 'Skróty klawiaturowe...', action: () => setShortcutsModalOpen(true) },
        { separator: true },
        { label: 'O systemie MILVITA COMMANDER 2.0...', action: () => setAboutModalOpen(true) },
      ],
    },
  ];

  const activeMenu = openMenuId ? menus.find((m) => m.id === openMenuId) ?? null : null;

  return (
    <nav
      ref={barRef}
      aria-label="Menu główne aplikacji"
      className="relative z-40 bg-[#C0C0C0] border-b border-[#808080] px-1 py-0.5 flex items-center justify-between gap-1 shrink-0 select-none"
    >
      <div
        className="flex items-center overflow-x-auto min-w-0"
        onScroll={() => {
          if (openMenuId) positionMenu(openMenuId);
        }}
      >
        {menus.map((menu) => {
          const isOpen = openMenuId === menu.id;
          return (
            <button
              key={menu.id}
              ref={(el) => {
                buttonRefs.current[menu.id] = el;
              }}
              type="button"
              onClick={() => (isOpen ? setOpenMenuId(null) : openMenu(menu.id))}
              onMouseEnter={() => {
                if (openMenuId !== null && openMenuId !== menu.id) {
                  openMenu(menu.id);
                }
              }}
              aria-expanded={isOpen}
              aria-haspopup="menu"
              className={`px-2 py-0.5 text-[12px] whitespace-nowrap cursor-pointer shrink-0 ${
                isOpen ? 'bg-[#000080] text-white' : 'text-black hover:bg-[#000080] hover:text-white'
              }`}
            >
              {menu.label}
            </button>
          );
        })}
      </div>

      {activeMenu && menuPos && (
        <div
          role="menu"
          style={{ top: `${menuPos.top}px`, left: `${menuPos.left}px` }}
          className="fixed z-[45] min-w-[230px] max-w-[calc(100vw-12px)] win95-window py-0.5 bg-[#C0C0C0]"
        >
          {activeMenu.items.map((item, idx) =>
            item.separator ? (
              <div key={idx} className="my-0.5 mx-1 border-t border-[#808080] border-b border-b-white" />
            ) : (
              <button
                key={idx}
                type="button"
                role="menuitem"
                disabled={item.disabled}
                onClick={() => {
                  setOpenMenuId(null);
                  item.action?.();
                }}
                className="w-full px-3 py-1 text-left text-[12px] flex items-center justify-between gap-4 disabled:text-[#808080] disabled:cursor-not-allowed enabled:text-black enabled:hover:bg-[#000080] enabled:hover:text-white cursor-pointer"
              >
                <span className="whitespace-nowrap">{item.label}</span>
                {item.shortcut && (
                  <span className="text-[11px] opacity-80 whitespace-nowrap">{item.shortcut}</span>
                )}
              </button>
            )
          )}
        </div>
      )}

      {/* Preserved Direct PDF Export with Watermark configuration */}
      <div className="shrink-0 pl-1">
        <PdfExportToolbarControl />
      </div>
    </nav>
  );
};
