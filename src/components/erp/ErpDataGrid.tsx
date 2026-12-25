import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Bookmark,
  Columns,
  Copy,
  Download,
  Filter,
  Pin,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import type { ErpSavedView } from '../../types/erp';

export interface ErpColumnDef<T> {
  key: string;
  label: string;
  width?: number;
  minWidth?: number;
  align?: 'left' | 'right' | 'center';
  editable?: boolean;
  editType?: 'text' | 'number';
  frozenDefault?: boolean;
  defaultHidden?: boolean;
  accessor: (row: T) => string | number | null | undefined;
  render?: (row: T, value: string | number | null | undefined) => React.ReactNode;
  parseEdit?: (raw: string) => unknown;
  summary?: (rows: T[]) => string;
}

export interface ErpGridContextAction<T> {
  label: string;
  onClick: (row: T, selectedIds: string[]) => void;
  danger?: boolean;
  separatorBefore?: boolean;
}

interface ErpDataGridProps<T extends { id: string }> {
  gridId: string;
  rows: T[];
  columns: ErpColumnDef<T>[];
  selectedIds: string[];
  onSelectionChange: (ids: string[]) => void;
  activeRowId: string | null;
  onActiveRowChange: (id: string | null) => void;
  onRowDoubleClick?: (row: T) => void;
  onCellCommit?: (rowId: string, colKey: string, value: unknown) => void;
  onPasteRows?: (tsvRows: string[][]) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  searchInputRef?: React.RefObject<HTMLInputElement | null>;
  showFilters?: boolean;
  filterBarSlot?: React.ReactNode;
  bulkActionsSlot?: React.ReactNode;
  contextActions?: ErpGridContextAction<T>[];
  exportFilename?: string;
  emptyMessage?: string;
  onVisibleCountChange?: (count: number) => void;
  showColumnFilterInputs?: boolean;
}

function csvCell(val: unknown): string {
  const s = val === null || val === undefined ? '' : String(val);
  if (s.includes(';') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function loadSavedViews(gridId: string): ErpSavedView[] {
  try {
    const raw = localStorage.getItem(`milvita_erp_views_${gridId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function persistSavedViews(gridId: string, views: ErpSavedView[]): void {
  try {
    localStorage.setItem(`milvita_erp_views_${gridId}`, JSON.stringify(views));
  } catch {
    // ignore storage quota errors
  }
}

export function ErpDataGrid<T extends { id: string }>({
  gridId,
  rows,
  columns,
  selectedIds,
  onSelectionChange,
  activeRowId,
  onActiveRowChange,
  onRowDoubleClick,
  onCellCommit,
  onPasteRows,
  searchQuery,
  onSearchChange,
  searchInputRef,
  showFilters = true,
  filterBarSlot,
  bulkActionsSlot,
  contextActions,
  exportFilename = 'milvita_export.csv',
  emptyMessage = 'Brak rekordów spełniających wybrane kryteria.',
  onVisibleCountChange,
  showColumnFilterInputs = false,
}: ErpDataGridProps<T>) {
  const [columnOrder, setColumnOrder] = useState<string[]>(() => columns.map((c) => c.key));
  const [hiddenColumns, setHiddenColumns] = useState<string[]>(() =>
    columns.filter((c) => c.defaultHidden).map((c) => c.key)
  );
  const [columnWidths, setColumnWidths] = useState<Record<string, number>>(() => {
    const w: Record<string, number> = {};
    columns.forEach((c) => {
      w[c.key] = c.width ?? 130;
    });
    return w;
  });
  const [frozenCount, setFrozenCount] = useState<number>(() =>
    columns.filter((c) => c.frozenDefault).length
  );
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [colFilters, setColFilters] = useState<Record<string, string>>({});
  const [colMenuOpen, setColMenuOpen] = useState(false);
  const [viewsMenuOpen, setViewsMenuOpen] = useState(false);
  const [savedViews, setSavedViews] = useState<ErpSavedView[]>(() => loadSavedViews(gridId));
  const [newViewName, setNewViewName] = useState('');
  const [pasteModalOpen, setPasteModalOpen] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  // Inline cell edit state
  const [editingCell, setEditingCell] = useState<{ rowId: string; colKey: string } | null>(null);
  const [editDraft, setEditDraft] = useState('');

  // Context menu state
  const [ctxMenu, setCtxMenu] = useState<{ x: number; y: number; row: T } | null>(null);

  // Drag column reorder
  const dragColRef = useRef<string | null>(null);

  // Sync new columns if schema changes
  useEffect(() => {
    setColumnOrder((prev) => {
      const existing = new Set(prev);
      const next = prev.filter((k) => columns.some((c) => c.key === k));
      columns.forEach((c) => {
        if (!existing.has(c.key)) next.push(c.key);
      });
      if (next.length === prev.length && next.every((k, i) => k === prev[i])) {
        return prev;
      }
      return next;
    });
  }, [columns]);

  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 2600);
    return () => window.clearTimeout(t);
  }, [notice]);

  useEffect(() => {
    const closeCtx = () => setCtxMenu(null);
    window.addEventListener('click', closeCtx);
    return () => window.removeEventListener('click', closeCtx);
  }, []);

  const orderedVisibleColumns = useMemo(() => {
    const byKey = new Map(columns.map((c) => [c.key, c]));
    return columnOrder
      .filter((k) => !hiddenColumns.includes(k))
      .map((k) => byKey.get(k))
      .filter((c): c is ErpColumnDef<T> => Boolean(c));
  }, [columns, columnOrder, hiddenColumns]);

  const filteredAndSortedRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const activeColFilters = Object.entries(colFilters).filter(([, v]) => v.trim() !== '');

    const filtered = rows.filter((row) => {
      if (q) {
        const matched = columns.some((c) => {
          const val = c.accessor(row);
          return val !== null && val !== undefined && String(val).toLowerCase().includes(q);
        });
        if (!matched) return false;
      }
      for (const [k, filterVal] of activeColFilters) {
        const col = columns.find((c) => c.key === k);
        if (!col) continue;
        const val = col.accessor(row);
        const hay = val === null || val === undefined ? '[tbd]' : String(val).toLowerCase();
        if (!hay.includes(filterVal.trim().toLowerCase())) return false;
      }
      return true;
    });

    if (!sortKey) return filtered;
    const col = columns.find((c) => c.key === sortKey);
    if (!col) return filtered;

    return [...filtered].sort((a, b) => {
      const av = col.accessor(a);
      const bv = col.accessor(b);
      const aEmpty = av === null || av === undefined || av === '';
      const bEmpty = bv === null || bv === undefined || bv === '';
      if (aEmpty && bEmpty) return 0;
      if (aEmpty) return 1;
      if (bEmpty) return -1;
      const mult = sortDir === 'asc' ? 1 : -1;
      if (typeof av === 'number' && typeof bv === 'number') {
        return (av - bv) * mult;
      }
      return String(av).localeCompare(String(bv), 'pl', { numeric: true }) * mult;
    });
  }, [rows, columns, searchQuery, colFilters, sortKey, sortDir]);

  useEffect(() => {
    onVisibleCountChange?.(filteredAndSortedRows.length);
  }, [filteredAndSortedRows.length, onVisibleCountChange]);

  // Frozen column left offsets (checkbox col = 28px)
  const frozenOffsets = useMemo(() => {
    const offsets: Record<string, number> = {};
    let left = 28;
    orderedVisibleColumns.forEach((col, idx) => {
      if (idx < frozenCount) {
        offsets[col.key] = left;
        left += columnWidths[col.key] ?? col.width ?? 130;
      }
    });
    return offsets;
  }, [orderedVisibleColumns, frozenCount, columnWidths]);

  const handleSort = (key: string) => {
    if (sortKey === key) {
      if (sortDir === 'asc') setSortDir('desc');
      else {
        setSortKey(null);
        setSortDir('asc');
      }
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  const handleResizeStart = (key: string, startX: number) => {
    const startW = columnWidths[key] ?? 130;
    const onMove = (e: MouseEvent) => {
      const nextW = Math.max(56, Math.min(520, startW + (e.clientX - startX)));
      setColumnWidths((prev) => ({ ...prev, [key]: nextW }));
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      document.body.style.cursor = '';
    };
    document.body.style.cursor = 'col-resize';
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const handleColDrop = (targetKey: string) => {
    const srcKey = dragColRef.current;
    dragColRef.current = null;
    if (!srcKey || srcKey === targetKey) return;
    setColumnOrder((prev) => {
      const next = prev.filter((k) => k !== srcKey);
      const targetIdx = next.indexOf(targetKey);
      next.splice(targetIdx < 0 ? next.length : targetIdx, 0, srcKey);
      return next;
    });
  };

  const toggleAllVisible = () => {
    const visibleIds = filteredAndSortedRows.map((r) => r.id);
    const allSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedIds.includes(id));
    if (allSelected) {
      onSelectionChange(selectedIds.filter((id) => !visibleIds.includes(id)));
    } else {
      onSelectionChange(Array.from(new Set([...selectedIds, ...visibleIds])));
    }
  };

  const toggleRow = (id: string) => {
    if (selectedIds.includes(id)) {
      onSelectionChange(selectedIds.filter((x) => x !== id));
    } else {
      onSelectionChange([...selectedIds, id]);
    }
  };

  const beginInlineEdit = (row: T, col: ErpColumnDef<T>) => {
    if (!col.editable || !onCellCommit) return;
    const val = col.accessor(row);
    setEditingCell({ rowId: row.id, colKey: col.key });
    setEditDraft(val === null || val === undefined ? '' : String(val));
  };

  const commitInlineEdit = () => {
    if (!editingCell || !onCellCommit) return;
    const col = columns.find((c) => c.key === editingCell.colKey);
    if (!col) {
      setEditingCell(null);
      return;
    }
    const parsed = col.parseEdit
      ? col.parseEdit(editDraft)
      : col.editType === 'number'
      ? editDraft.trim() === ''
        ? null
        : Number(editDraft.replace(',', '.'))
      : editDraft.trim() === ''
      ? null
      : editDraft.trim();

    if (col.editType === 'number' && parsed !== null && (typeof parsed !== 'number' || Number.isNaN(parsed))) {
      setNotice('Błędna wartość liczbowa.');
      setEditingCell(null);
      return;
    }
    onCellCommit(editingCell.rowId, editingCell.colKey, parsed);
    setEditingCell(null);
  };

  const handleCopyTsv = useCallback(() => {
    const sourceRows =
      selectedIds.length > 0
        ? filteredAndSortedRows.filter((r) => selectedIds.includes(r.id))
        : filteredAndSortedRows;
    const header = orderedVisibleColumns.map((c) => c.label).join('\t');
    const body = sourceRows
      .map((r) =>
        orderedVisibleColumns
          .map((c) => {
            const v = c.accessor(r);
            return v === null || v === undefined ? '' : String(v);
          })
          .join('\t')
      )
      .join('\n');
    const tsv = `${header}\n${body}`;
    navigator.clipboard?.writeText(tsv).then(
      () => setNotice(`Skopiowano ${sourceRows.length} wierszy (TSV) do schowka.`),
      () => setNotice('Nie udało się skopiować do schowka.')
    );
  }, [filteredAndSortedRows, orderedVisibleColumns, selectedIds]);

  const handleExportCsv = useCallback(() => {
    const sourceRows =
      selectedIds.length > 0
        ? filteredAndSortedRows.filter((r) => selectedIds.includes(r.id))
        : filteredAndSortedRows;
    const header = orderedVisibleColumns.map((c) => csvCell(c.label)).join(';');
    const body = sourceRows
      .map((r) => orderedVisibleColumns.map((c) => csvCell(c.accessor(r))).join(';'))
      .join('\r\n');
    const blob = new Blob([`\uFEFF${header}\r\n${body}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = exportFilename;
    a.click();
    URL.revokeObjectURL(url);
    setNotice(`Wyeksportowano ${sourceRows.length} rekordów do ${exportFilename}.`);
  }, [filteredAndSortedRows, orderedVisibleColumns, selectedIds, exportFilename]);

  const parsedPastePreview = useMemo(() => {
    return pasteText
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => line.split('\t'));
  }, [pasteText]);

  const handleSaveView = () => {
    const name = newViewName.trim();
    if (!name) return;
    const view: ErpSavedView = {
      id: `v-${Date.now()}`,
      name,
      gridId,
      hiddenColumns,
      columnOrder,
      columnWidths,
      sortKey,
      sortDir,
    };
    const next = [view, ...savedViews].slice(0, 12);
    setSavedViews(next);
    persistSavedViews(gridId, next);
    setNewViewName('');
    setNotice(`Zapisano widok "${name}".`);
  };

  const applyView = (v: ErpSavedView) => {
    setHiddenColumns(v.hiddenColumns);
    setColumnOrder(v.columnOrder);
    setColumnWidths(v.columnWidths);
    setSortKey(v.sortKey);
    setSortDir(v.sortDir);
    setViewsMenuOpen(false);
    setNotice(`Wczytano widok "${v.name}".`);
  };

  const deleteView = (id: string) => {
    const next = savedViews.filter((v) => v.id !== id);
    setSavedViews(next);
    persistSavedViews(gridId, next);
  };

  const allVisibleSelected =
    filteredAndSortedRows.length > 0 &&
    filteredAndSortedRows.every((r) => selectedIds.includes(r.id));

  const hasSummaries = orderedVisibleColumns.some((c) => Boolean(c.summary));

  return (
    <div className="flex flex-col h-full min-h-0 gap-1">
      {/* Compact Grid Control Bar */}
      <div className="win95-raised px-1.5 py-1 flex flex-wrap items-center gap-1.5 shrink-0">
        <div className="flex items-center gap-1 win95-sunken bg-white px-1.5 py-0.5 flex-1 min-w-[170px] max-w-[320px]">
          <Search className="w-3 h-3 text-[#404040] shrink-0" />
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Szukaj w tabeli (Ctrl+F)..."
            className="w-full text-[11px] bg-transparent focus:outline-none text-black"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              className="text-[10px] text-[#808080] hover:text-black cursor-pointer px-0.5"
              title="Wyczyść wyszukiwanie"
            >
              ×
            </button>
          )}
        </div>

        <div className="flex items-center gap-1 flex-wrap ml-auto">
          <button
            type="button"
            onClick={handleCopyTsv}
            className="win95-btn px-2 py-0.5 text-[11px]"
            title="Kopiuj zaznaczone / widoczne jako TSV (Excel)"
          >
            <Copy className="w-3 h-3" />
            <span className="hidden sm:inline">Kopiuj TSV</span>
          </button>

          {onPasteRows && (
            <button
              type="button"
              onClick={() => setPasteModalOpen(true)}
              className="win95-btn px-2 py-0.5 text-[11px]"
              title="Wklej wiersze z Excela (TSV)"
            >
              <Upload className="w-3 h-3" />
              <span className="hidden sm:inline">Wklej z Excel</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleExportCsv}
            className="win95-btn px-2 py-0.5 text-[11px]"
            title="Eksportuj do pliku CSV (UTF-8)"
          >
            <Download className="w-3 h-3" />
            <span className="hidden sm:inline">CSV</span>
          </button>

          {/* Column chooser */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setColMenuOpen((v) => !v);
                setViewsMenuOpen(false);
              }}
              className="win95-btn px-2 py-0.5 text-[11px]"
              title="Ukryj / pokaż i zablokuj kolumny"
            >
              <Columns className="w-3 h-3" />
              <span className="hidden md:inline">Kolumny</span>
            </button>
            {colMenuOpen && (
              <div className="absolute right-0 top-full mt-0.5 z-40 win95-window bg-[#C0C0C0] p-2 w-[230px] max-h-[300px] overflow-y-auto space-y-1.5">
                <div className="text-[11px] font-bold text-[#000080] flex items-center justify-between border-b border-[#808080] pb-1">
                  <span>Widoczność kolumn</span>
                  <button
                    type="button"
                    onClick={() => setColMenuOpen(false)}
                    className="win95-btn px-1 text-[10px]"
                  >
                    ×
                  </button>
                </div>
                <div className="flex items-center justify-between text-[11px] border-b border-[#DFDFDF] pb-1">
                  <span className="flex items-center gap-1">
                    <Pin className="w-3 h-3" /> Zablokowane (lewo):
                  </span>
                  <select
                    value={frozenCount}
                    onChange={(e) => setFrozenCount(Number(e.target.value))}
                    className="win95-input text-[11px] py-0 px-1"
                  >
                    <option value={0}>0</option>
                    <option value={1}>1</option>
                    <option value={2}>2</option>
                    <option value={3}>3</option>
                  </select>
                </div>
                <div className="space-y-0.5">
                  {columns.map((c) => {
                    const checked = !hiddenColumns.includes(c.key);
                    return (
                      <label key={c.key} className="flex items-center gap-1.5 text-[11px] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => {
                            setHiddenColumns((prev) =>
                              prev.includes(c.key)
                                ? prev.filter((k) => k !== c.key)
                                : prev.length < columns.length - 1
                                ? [...prev, c.key]
                                : prev
                            );
                          }}
                        />
                        <span className="truncate">{c.label}</span>
                      </label>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setHiddenColumns([]);
                    setColumnOrder(columns.map((c) => c.key));
                    setSortKey(null);
                    setColFilters({});
                  }}
                  className="win95-btn w-full py-0.5 text-[11px]"
                >
                  Przywróć układ domyślny
                </button>
              </div>
            )}
          </div>

          {/* Saved views */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setViewsMenuOpen((v) => !v);
                setColMenuOpen(false);
              }}
              className="win95-btn px-2 py-0.5 text-[11px]"
              title="Zapisane widoki użytkownika"
            >
              <Bookmark className="w-3 h-3" />
              <span className="hidden md:inline">Widoki</span>
            </button>
            {viewsMenuOpen && (
              <div className="absolute right-0 top-full mt-0.5 z-40 win95-window bg-[#C0C0C0] p-2 w-[240px] space-y-1.5">
                <div className="text-[11px] font-bold text-[#000080] flex items-center justify-between border-b border-[#808080] pb-1">
                  <span>Zapisane widoki</span>
                  <button
                    type="button"
                    onClick={() => setViewsMenuOpen(false)}
                    className="win95-btn px-1 text-[10px]"
                  >
                    ×
                  </button>
                </div>
                <div className="flex gap-1">
                  <input
                    type="text"
                    value={newViewName}
                    onChange={(e) => setNewViewName(e.target.value)}
                    placeholder="Nazwa widoku..."
                    className="win95-input flex-1 text-[11px]"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleSaveView();
                    }}
                  />
                  <button
                    type="button"
                    onClick={handleSaveView}
                    className="win95-btn-primary px-2 text-[11px]"
                  >
                    Zapisz
                  </button>
                </div>
                {savedViews.length === 0 ? (
                  <div className="text-[11px] text-[#606060]">Brak zapisanych widoków.</div>
                ) : (
                  <div className="space-y-0.5 max-h-[180px] overflow-y-auto">
                    {savedViews.map((v) => (
                      <div key={v.id} className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => applyView(v)}
                          className="win95-btn flex-1 justify-start text-left px-1.5 py-0.5 text-[11px] truncate"
                        >
                          {v.name}
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteView(v.id)}
                          className="win95-btn px-1 py-0.5 text-[10px]"
                          title="Usuń widok"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Optional Filter Bar */}
      {showFilters && filterBarSlot && (
        <div className="win95-raised px-1.5 py-1 flex flex-wrap items-center gap-1.5 shrink-0">
          <Filter className="w-3 h-3 text-[#008080] shrink-0" />
          {filterBarSlot}
        </div>
      )}

      {/* Bulk actions bar */}
      {selectedIds.length > 0 && bulkActionsSlot && (
        <div className="bg-[#DFECEC] border border-[#008080] px-2 py-1 flex flex-wrap items-center gap-1.5 shrink-0 text-[11px]">
          <strong className="text-[#000080]">Zaznaczono: {selectedIds.length}</strong>
          <div className="flex flex-wrap items-center gap-1">{bulkActionsSlot}</div>
          <button
            type="button"
            onClick={() => onSelectionChange([])}
            className="win95-btn px-2 py-0.5 text-[11px] ml-auto"
          >
            Odznacz wszystko
          </button>
        </div>
      )}

      {notice && (
        <div className="bg-[#FFFFE1] border border-[#808080] px-2 py-0.5 text-[11px] text-black shrink-0">
          {notice}
        </div>
      )}

      {/* Main Scrollable Table */}
      <div className="flex-1 min-h-0 win95-sunken bg-white overflow-auto">
        <table className="erp-table w-max min-w-full border-collapse">
          <thead className="sticky top-0 z-20">
            <tr>
              <th
                style={{ width: 28, minWidth: 28, left: 0 }}
                className="sticky left-0 z-30 bg-[#C0C0C0] text-center p-0"
              >
                <input
                  type="checkbox"
                  checked={allVisibleSelected}
                  onChange={toggleAllVisible}
                  aria-label="Zaznacz wszystkie widoczne rekordy"
                />
              </th>
              {orderedVisibleColumns.map((col, idx) => {
                const isFrozen = idx < frozenCount;
                const w = columnWidths[col.key] ?? col.width ?? 130;
                const isSorted = sortKey === col.key;
                return (
                  <th
                    key={col.key}
                    draggable
                    onDragStart={() => {
                      dragColRef.current = col.key;
                    }}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => handleColDrop(col.key)}
                    style={{
                      width: w,
                      minWidth: col.minWidth ?? 60,
                      maxWidth: 520,
                      ...(isFrozen ? { left: frozenOffsets[col.key], position: 'sticky', zIndex: 30 } : {}),
                    }}
                    className={`relative select-none bg-[#C0C0C0] text-black font-bold text-[11px] px-1.5 py-1 cursor-pointer whitespace-nowrap ${
                      col.align === 'right' ? 'text-right' : col.align === 'center' ? 'text-center' : 'text-left'
                    }`}
                    onClick={() => handleSort(col.key)}
                    title={`Kliknij aby sortować, przeciągnij aby zmienić kolejność (${col.label})`}
                  >
                    <div className={`flex items-center gap-1 pr-2 ${col.align === 'right' ? 'justify-end' : ''}`}>
                      <span className="truncate">{col.label}</span>
                      {isSorted &&
                        (sortDir === 'asc' ? (
                          <ArrowUp className="w-3 h-3 shrink-0 text-[#000080]" />
                        ) : (
                          <ArrowDown className="w-3 h-3 shrink-0 text-[#000080]" />
                        ))}
                    </div>
                    {/* Column resize handle */}
                    <span
                      onMouseDown={(e) => {
                        e.stopPropagation();
                        e.preventDefault();
                        handleResizeStart(col.key, e.clientX);
                      }}
                      onClick={(e) => e.stopPropagation()}
                      className="absolute right-0 top-0 bottom-0 w-[5px] cursor-col-resize hover:bg-[#008080]/50"
                      title="Przeciągnij, aby zmienić szerokość kolumny"
                    />
                  </th>
                );
              })}
            </tr>
            {showColumnFilterInputs && (
              <tr className="bg-[#DFDFDF]">
                <th className="sticky left-0 z-30 bg-[#DFDFDF] p-0.5" />
                {orderedVisibleColumns.map((col, idx) => {
                  const isFrozen = idx < frozenCount;
                  return (
                    <th
                      key={`flt-${col.key}`}
                      style={isFrozen ? { left: frozenOffsets[col.key], position: 'sticky', zIndex: 30 } : undefined}
                      className="bg-[#DFDFDF] p-0.5"
                    >
                      <input
                        type="text"
                        value={colFilters[col.key] ?? ''}
                        onChange={(e) =>
                          setColFilters((prev) => ({ ...prev, [col.key]: e.target.value }))
                        }
                        placeholder="Filtr..."
                        className="w-full px-1 py-0 text-[10px] font-normal bg-white border border-[#808080]"
                      />
                    </th>
                  );
                })}
              </tr>
            )}
          </thead>

          <tbody>
            {filteredAndSortedRows.length === 0 ? (
              <tr>
                <td
                  colSpan={orderedVisibleColumns.length + 1}
                  className="text-center py-8 text-[12px] text-[#606060]"
                >
                  {emptyMessage}
                </td>
              </tr>
            ) : (
              filteredAndSortedRows.map((row, rowIdx) => {
                const isSelected = selectedIds.includes(row.id);
                const isActive = activeRowId === row.id;
                const rowBg = isActive
                  ? 'bg-[#000080] text-white'
                  : isSelected
                  ? 'bg-[#D8E4F8] text-black'
                  : rowIdx % 2 === 1
                  ? 'bg-[#F5F5F5] text-black'
                  : 'bg-white text-black';
                const stickyBg = isActive
                  ? 'bg-[#000080] text-white'
                  : isSelected
                  ? 'bg-[#D8E4F8] text-black'
                  : rowIdx % 2 === 1
                  ? 'bg-[#F5F5F5] text-black'
                  : 'bg-white text-black';

                return (
                  <tr
                    key={row.id}
                    className={`${rowBg} hover:outline hover:outline-1 hover:outline-[#008080] cursor-pointer`}
                    onClick={() => onActiveRowChange(row.id)}
                    onDoubleClick={() => onRowDoubleClick?.(row)}
                    onContextMenu={(e) => {
                      if (!contextActions || contextActions.length === 0) return;
                      e.preventDefault();
                      onActiveRowChange(row.id);
                      setCtxMenu({ x: e.clientX, y: e.clientY, row });
                    }}
                  >
                    <td
                      className={`sticky left-0 z-10 text-center p-0 ${stickyBg}`}
                      onClick={(e) => e.stopPropagation()}
                    >
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleRow(row.id)}
                        aria-label={`Zaznacz wiersz ${row.id}`}
                      />
                    </td>
                    {orderedVisibleColumns.map((col, idx) => {
                      const isFrozen = idx < frozenCount;
                      const value = col.accessor(row);
                      const isEditing =
                        editingCell?.rowId === row.id && editingCell?.colKey === col.key;
                      const w = columnWidths[col.key] ?? col.width ?? 130;

                      return (
                        <td
                          key={col.key}
                          style={{
                            width: w,
                            maxWidth: w,
                            ...(isFrozen
                              ? { left: frozenOffsets[col.key], position: 'sticky', zIndex: 10 }
                              : {}),
                          }}
                          className={`px-1.5 py-0.5 text-[11px] whitespace-nowrap overflow-hidden text-ellipsis ${
                            col.align === 'right'
                              ? 'text-right font-mono tabular-nums'
                              : col.align === 'center'
                              ? 'text-center'
                              : 'text-left'
                          } ${isFrozen ? stickyBg : ''}`}
                          onDoubleClick={(e) => {
                            if (col.editable && onCellCommit) {
                              e.stopPropagation();
                              beginInlineEdit(row, col);
                            }
                          }}
                          title={
                            col.editable
                              ? 'Dwuklik: edytuj komórkę'
                              : value !== null && value !== undefined
                              ? String(value)
                              : '[TBD]'
                          }
                        >
                          {isEditing ? (
                            <input
                              autoFocus
                              type={col.editType === 'number' ? 'text' : 'text'}
                              value={editDraft}
                              onChange={(e) => setEditDraft(e.target.value)}
                              onBlur={commitInlineEdit}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  commitInlineEdit();
                                } else if (e.key === 'Escape') {
                                  e.preventDefault();
                                  setEditingCell(null);
                                }
                              }}
                              onClick={(e) => e.stopPropagation()}
                              className="w-full px-1 py-0 text-[11px] bg-white text-black border border-[#000080] focus:outline-none"
                            />
                          ) : col.render ? (
                            col.render(row, value)
                          ) : value === null || value === undefined || value === '' ? (
                            <span className={isActive ? 'text-[#DFDFDF]' : 'text-[#808080]'}>
                              [TBD]
                            </span>
                          ) : (
                            String(value)
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })
            )}
          </tbody>

          {hasSummaries && filteredAndSortedRows.length > 0 && (
            <tfoot className="sticky bottom-0 z-20">
              <tr className="bg-[#DFDFDF] text-black font-bold border-t-2 border-[#808080]">
                <td className="sticky left-0 z-30 bg-[#DFDFDF] px-1 py-0.5 text-[10px] text-center">
                  Σ
                </td>
                {orderedVisibleColumns.map((col, idx) => {
                  const isFrozen = idx < frozenCount;
                  const txt = col.summary ? col.summary(filteredAndSortedRows) : '';
                  return (
                    <td
                      key={`sum-${col.key}`}
                      style={
                        isFrozen ? { left: frozenOffsets[col.key], position: 'sticky', zIndex: 30 } : undefined
                      }
                      className={`bg-[#DFDFDF] px-1.5 py-0.5 text-[11px] font-mono tabular-nums whitespace-nowrap ${
                        col.align === 'right' ? 'text-right' : 'text-left'
                      }`}
                    >
                      {txt}
                    </td>
                  );
                })}
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      {/* Right-click context menu */}
      {ctxMenu && contextActions && (
        <div
          style={{ left: Math.min(ctxMenu.x, window.innerWidth - 210), top: Math.min(ctxMenu.y, window.innerHeight - 220) }}
          className="fixed z-50 win95-window bg-[#C0C0C0] min-w-[190px] py-0.5"
          onClick={(e) => e.stopPropagation()}
        >
          {contextActions.map((act, i) => (
            <React.Fragment key={i}>
              {act.separatorBefore && (
                <div className="my-0.5 mx-1 border-t border-[#808080] border-b border-b-white" />
              )}
              <button
                type="button"
                onClick={() => {
                  setCtxMenu(null);
                  act.onClick(ctxMenu.row, selectedIds.length > 0 ? selectedIds : [ctxMenu.row.id]);
                }}
                className={`w-full px-3 py-1 text-left text-[11px] hover:bg-[#000080] hover:text-white cursor-pointer ${
                  act.danger ? 'text-[#800000]' : 'text-black'
                }`}
              >
                {act.label}
              </button>
            </React.Fragment>
          ))}
        </div>
      )}

      {/* Paste from Excel Modal */}
      {pasteModalOpen && onPasteRows && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-3">
          <div className="win95-window bg-[#C0C0C0] w-full max-w-[680px] flex flex-col max-h-[85vh]">
            <div className="win95-titlebar px-2 py-1 flex items-center justify-between">
              <span className="text-[12px] font-bold">Wklej dane z Excela (TSV) — Podgląd importu</span>
              <button
                type="button"
                onClick={() => setPasteModalOpen(false)}
                className="win95-btn px-1.5 py-0 text-[11px]"
              >
                ×
              </button>
            </div>
            <div className="p-2.5 space-y-2 text-[11px] overflow-y-auto">
              <p className="text-[#404040]">
                Wklej wiersze oddzielone tabulatorem (format: <strong>SKU | Nazwa | Rodzaj | Gramatura_g | Cena_PLN | Dostawca | EAN</strong>).
                Brakujące pola pozostaną jako <code>[TBD]</code> (NULL).
              </p>
              <textarea
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                rows={7}
                placeholder={'MV-TST-01\tPrzykładowy baton energetyczny\tFOOD\t60\t4.50\tDostawca A\t5901234567890'}
                className="win95-input w-full font-mono text-[11px]"
              />
              <div className="font-bold text-[#000080]">
                Wykryto wierszy do walidacji: {parsedPastePreview.length}
              </div>
              {parsedPastePreview.length > 0 && (
                <div className="win95-sunken bg-white max-h-[150px] overflow-auto">
                  <table className="erp-table w-full text-[10px]">
                    <thead>
                      <tr>
                        <th>#</th>
                        <th>SKU</th>
                        <th>Nazwa</th>
                        <th>Rodzaj</th>
                        <th>Masa (g)</th>
                        <th>Cena (PLN)</th>
                        <th>Dostawca</th>
                      </tr>
                    </thead>
                    <tbody>
                      {parsedPastePreview.slice(0, 20).map((cols, idx) => (
                        <tr key={idx}>
                          <td>{idx + 1}</td>
                          <td className="font-mono">{cols[0] || '[TBD]'}</td>
                          <td>{cols[1] || '[TBD]'}</td>
                          <td>{cols[2] || 'FOOD'}</td>
                          <td>{cols[3] || '[TBD]'}</td>
                          <td>{cols[4] || '[TBD]'}</td>
                          <td>{cols[5] || '[TBD]'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <div className="flex justify-end gap-1.5 pt-1 border-t border-[#808080]">
                <button
                  type="button"
                  onClick={() => setPasteModalOpen(false)}
                  className="win95-btn px-3 py-1 text-[11px]"
                >
                  Anuluj
                </button>
                <button
                  type="button"
                  disabled={parsedPastePreview.length === 0}
                  onClick={() => {
                    onPasteRows(parsedPastePreview);
                    setPasteText('');
                    setPasteModalOpen(false);
                    setNotice(`Zaimportowano ${parsedPastePreview.length} wierszy z Excela.`);
                  }}
                  className="win95-btn-primary px-3 py-1 text-[11px]"
                >
                  Importuj ({parsedPastePreview.length})
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
