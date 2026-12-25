import React from 'react';
import {
  Copy,
  Download,
  Edit3,
  FilePlus,
  Filter,
  FolderOpen,
  Printer,
  RefreshCw,
  Save,
  Search,
  Trash2,
  Undo2,
  Upload,
} from 'lucide-react';
import { useErp } from '../../context/ErpContext';

interface ToolbarBtnSpec {
  id: string;
  label: string;
  title: string;
  icon: React.ComponentType<{ className?: string }>;
  visible: boolean;
  enabled: boolean;
  onClick: () => void;
  sepBefore?: boolean;
}

export const ErpToolbar: React.FC = () => {
  const { toolbar, canUndo, undo, setGlobalSearchOpen } = useErp();

  const buttons: ToolbarBtnSpec[] = [
    {
      id: 'new',
      label: 'Nowy',
      title: 'Nowy rekord (Insert)',
      icon: FilePlus,
      visible: Boolean(toolbar.new),
      enabled: Boolean(toolbar.new),
      onClick: () => toolbar.new?.(),
    },
    {
      id: 'open',
      label: 'Otwórz',
      title: 'Otwórz zaznaczony rekord (Enter)',
      icon: FolderOpen,
      visible: Boolean(toolbar.open),
      enabled: Boolean(toolbar.open),
      onClick: () => toolbar.open?.(),
    },
    {
      id: 'save',
      label: 'Zapisz',
      title: 'Zapisz zmiany (Ctrl+S)',
      icon: Save,
      visible: Boolean(toolbar.save),
      enabled: Boolean(toolbar.save),
      onClick: () => toolbar.save?.(),
    },
    {
      id: 'edit',
      label: 'Edytuj',
      title: 'Edytuj zaznaczony rekord (F2)',
      icon: Edit3,
      visible: Boolean(toolbar.edit),
      enabled: Boolean(toolbar.edit),
      onClick: () => toolbar.edit?.(),
      sepBefore: true,
    },
    {
      id: 'duplicate',
      label: 'Duplikuj',
      title: 'Duplikuj zaznaczony rekord (Ctrl+D)',
      icon: Copy,
      visible: Boolean(toolbar.duplicate),
      enabled: Boolean(toolbar.duplicate),
      onClick: () => toolbar.duplicate?.(),
    },
    {
      id: 'delete',
      label: 'Usuń',
      title: 'Archiwizuj / usuń zaznaczony rekord (Delete)',
      icon: Trash2,
      visible: Boolean(toolbar.delete),
      enabled: Boolean(toolbar.delete),
      onClick: () => toolbar.delete?.(),
    },
    {
      id: 'refresh',
      label: 'Odśwież',
      title: 'Odśwież dane modułu (F5)',
      icon: RefreshCw,
      visible: Boolean(toolbar.refresh),
      enabled: Boolean(toolbar.refresh),
      onClick: () => toolbar.refresh?.(),
      sepBefore: true,
    },
    {
      id: 'undo',
      label: 'Cofnij',
      title: 'Cofnij ostatnią operację (Ctrl+Z)',
      icon: Undo2,
      visible: canUndo || Boolean(toolbar.undo),
      enabled: canUndo || Boolean(toolbar.undo),
      onClick: () => (toolbar.undo ? toolbar.undo() : undo()),
    },
    {
      id: 'import',
      label: 'Import',
      title: 'Importuj / wklej dane z Excela',
      icon: Upload,
      visible: Boolean(toolbar.import),
      enabled: Boolean(toolbar.import),
      onClick: () => toolbar.import?.(),
      sepBefore: true,
    },
    {
      id: 'export',
      label: 'Eksport',
      title: 'Eksportuj dane do CSV',
      icon: Download,
      visible: Boolean(toolbar.export),
      enabled: Boolean(toolbar.export),
      onClick: () => toolbar.export?.(),
    },
    {
      id: 'print',
      label: 'Drukuj',
      title: 'Drukuj bieżący widok',
      icon: Printer,
      visible: true,
      enabled: true,
      onClick: () => (toolbar.print ? toolbar.print() : window.print()),
    },
    {
      id: 'search',
      label: 'Wyszukaj',
      title: 'Wyszukiwarka (Ctrl+F / Ctrl+K)',
      icon: Search,
      visible: true,
      enabled: true,
      onClick: () => (toolbar.search ? toolbar.search() : setGlobalSearchOpen(true)),
      sepBefore: true,
    },
    {
      id: 'filter',
      label: 'Filtry',
      title: 'Pokaż / przełącz filtry modułu',
      icon: Filter,
      visible: Boolean(toolbar.filter),
      enabled: Boolean(toolbar.filter),
      onClick: () => toolbar.filter?.(),
    },
  ];

  const hasContextualAction = Boolean(
    toolbar.new ||
      toolbar.open ||
      toolbar.save ||
      toolbar.edit ||
      toolbar.duplicate ||
      toolbar.delete ||
      toolbar.refresh ||
      toolbar.undo ||
      toolbar.import ||
      toolbar.export ||
      toolbar.filter ||
      canUndo
  );

  if (!hasContextualAction) return null;

  const visibleButtons = buttons.filter((b) => b.visible);

  return (
    <div
      role="toolbar"
      aria-label="Pasek narzędzi modułu"
      className="win95-raised px-2 py-1 flex items-center gap-1 overflow-x-auto shrink-0 select-none"
    >
      {visibleButtons.map((btn, idx) => {
        const Icon = btn.icon;
        return (
          <React.Fragment key={btn.id}>
            {btn.sepBefore && idx > 0 && (
              <span
                className="mx-1 h-5 border-l border-[#808080] border-r border-r-white shrink-0"
                aria-hidden="true"
              />
            )}
            <button
              type="button"
              onClick={btn.onClick}
              disabled={!btn.enabled}
              title={btn.title}
              className="win95-btn px-2 py-1 text-[11px] whitespace-nowrap shrink-0 min-h-[26px]"
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">{btn.label}</span>
            </button>
          </React.Fragment>
        );
      })}
    </div>
  );
};
