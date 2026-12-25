import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Filter, RotateCcw, Search, X } from 'lucide-react';
import { ALL_ERP_NODES } from '../../config/erpTree';
import { useCommander } from '../../context/CommanderContext';
import { useErp } from '../../context/ErpContext';
import {
  RATION_CATEGORY_LABELS,
  type ProductKind,
  type RationIngredientCategory,
} from '../../types/erp';
import {
  AIRTABLE_PURCHASED_PRODUCTS,
  AIRTABLE_RESEARCH_ITEMS,
} from '../../data/airtableFolderData';

type SearchGroupScope = 'ALL' | 'PRODUCTS' | 'RATIONS' | 'SUPPLIERS' | 'MODULES' | 'OTHER';

interface SearchResultItem {
  id: string;
  group: string;
  title: string;
  subtitle: string;
  onSelect: () => void;
}

const PRODUCT_KIND_LABELS: Record<ProductKind, string> = {
  FOOD: 'Spożywcze',
  NON_FOOD: 'Niespożywcze',
  PACKAGING: 'Opakowania',
  RATION: 'Racje',
};

const RATION_CATEGORY_KEYS = Object.keys(RATION_CATEGORY_LABELS) as RationIngredientCategory[];
const PRODUCT_KIND_KEYS: ProductKind[] = ['FOOD', 'NON_FOOD', 'PACKAGING', 'RATION'];

export const ErpGlobalSearchModal: React.FC = () => {
  const {
    globalSearchOpen,
    setGlobalSearchOpen,
    products,
    rations,
    selectNode,
    setEditingProductId,
    setActiveRationId,
  } = useErp();
  const {
    suppliers,
    reports,
    tasks,
    executionHistory,
    agents,
    openAgentDetail,
    setSelectedReportId,
    setSelectedExecutionId,
  } = useCommander();

  const [query, setQuery] = useState('');
  const [groupScope, setGroupScope] = useState<SearchGroupScope>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [rationFilter, setRationFilter] = useState<string>('ALL');
  const [serialFilter, setSerialFilter] = useState<string>('');
  const [cursor, setCursor] = useState(0);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const activeItemRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (globalSearchOpen) {
      setQuery('');
      setGroupScope('ALL');
      setCategoryFilter('ALL');
      setRationFilter('ALL');
      setSerialFilter('');
      setCursor(0);
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [globalSearchOpen]);

  // Index products by ID for ration category checks
  const productsById = useMemo(() => {
    const map = new Map<string, (typeof products)[number]>();
    products.forEach((p) => map.set(p.id, p));
    return map;
  }, [products]);

  // Map productId -> linked ration IDs, codes, versions, and line serial codes
  const productRationMeta = useMemo(() => {
    const map = new Map<
      string,
      {
        rationIds: Set<string>;
        rationCodes: Set<string>;
        serialTokens: Set<string>;
      }
    >();

    const ensure = (productId: string) => {
      let entry = map.get(productId);
      if (!entry) {
        entry = {
          rationIds: new Set(),
          rationCodes: new Set(),
          serialTokens: new Set(),
        };
        map.set(productId, entry);
      }
      return entry;
    };

    rations.forEach((r) => {
      const versionTokens = [r.version, ...r.versions.map((v) => v.version)].filter(Boolean);
      r.items.forEach((item) => {
        const entry = ensure(item.productId);
        entry.rationIds.add(r.id);
        entry.rationCodes.add(r.code);
        entry.serialTokens.add(r.code);
        entry.serialTokens.add(r.id);
        versionTokens.forEach((vt) => entry.serialTokens.add(vt));
        if (item.note) entry.serialTokens.add(item.note);
      });
    });

    products.forEach((p) => {
      if (p.rationLineCode) {
        ensure(p.id).serialTokens.add(p.rationLineCode);
      }
    });

    return map;
  }, [rations, products]);

  // Dynamic category counts and distinct catalog categories
  const categoryOptions = useMemo(() => {
    const rationCatCounts = new Map<RationIngredientCategory, number>();
    const kindCounts = new Map<ProductKind, number>();
    const rawCatCounts = new Map<string, number>();

    products.forEach((p) => {
      rationCatCounts.set(p.rationCategory, (rationCatCounts.get(p.rationCategory) ?? 0) + 1);
      kindCounts.set(p.kind, (kindCounts.get(p.kind) ?? 0) + 1);
      const rawCat = p.category?.trim();
      if (rawCat) {
        rawCatCounts.set(rawCat, (rawCatCounts.get(rawCat) ?? 0) + 1);
      }
    });

    const rawCategories = Array.from(rawCatCounts.entries()).sort((a, b) =>
      a[0].localeCompare(b[0], 'pl')
    );

    return { rationCatCounts, kindCounts, rawCategories };
  }, [products]);

  // Autocomplete suggestions for ration serial numbers / codes / versions / line codes
  const serialSuggestions = useMemo(() => {
    const set = new Set<string>();
    rations.forEach((r) => {
      if (r.code) set.add(r.code);
      if (r.version) set.add(r.version);
      r.versions.forEach((v) => {
        if (v.version) set.add(v.version);
      });
      r.items.forEach((it) => {
        if (it.note) set.add(it.note);
      });
    });
    products.forEach((p) => {
      if (p.rationLineCode) set.add(p.rationLineCode);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pl'));
  }, [rations, products]);

  const hasStructuredFilter =
    categoryFilter !== 'ALL' || rationFilter !== 'ALL' || serialFilter.trim() !== '';
  const hasAnyFilter = hasStructuredFilter || groupScope !== 'ALL' || query.trim() !== '';

  const productMatchesCategory = useMemo(() => {
    return (p: (typeof products)[number]) => {
      if (categoryFilter === 'ALL') return true;
      if (categoryFilter.startsWith('CAT:')) {
        return p.rationCategory === categoryFilter.slice(4);
      }
      if (categoryFilter.startsWith('KIND:')) {
        return p.kind === categoryFilter.slice(5);
      }
      if (categoryFilter.startsWith('RAW:')) {
        return (p.category?.trim() ?? '') === categoryFilter.slice(4);
      }
      return true;
    };
  }, [categoryFilter]);

  const { results, groupCounts } = useMemo(() => {
    const q = query.trim().toLowerCase();
    const sFilter = serialFilter.trim().toLowerCase();
    const match = (s: string | null | undefined) => !q || (s ?? '').toLowerCase().includes(q);

    const moduleItems: SearchResultItem[] = [];
    const productItems: SearchResultItem[] = [];
    const rationItems: SearchResultItem[] = [];
    const supplierItems: SearchResultItem[] = [];
    const otherItems: SearchResultItem[] = [];

    // Modules (hidden if structured product/ration filters are active and scope is ALL)
    if (!hasStructuredFilter || groupScope === 'MODULES') {
      ALL_ERP_NODES.filter((n) => match(`${n.code} ${n.label}`))
        .slice(0, groupScope === 'MODULES' ? 40 : q ? 8 : 6)
        .forEach((n) => {
          moduleItems.push({
            id: `mod-${n.id}`,
            group: 'Moduły',
            title: `${n.code} ${n.label}`,
            subtitle: n.specialView === 'NOT_CONFIGURED' ? 'Wymaga konfiguracji' : 'Otwórz moduł',
            onSelect: () => selectNode(n.id),
          });
        });
    }

    // Products / SKU / EAN / Index Categories / Ration Serial Line Codes
    const matchedProducts = products.filter((p) => {
      if (!productMatchesCategory(p)) return false;

      const meta = productRationMeta.get(p.id);
      if (rationFilter !== 'ALL') {
        if (!meta || !meta.rationIds.has(rationFilter)) return false;
      }

      if (sFilter) {
        const haySerial = [
          p.rationLineCode ?? '',
          p.sku,
          p.airtableRecordId ?? '',
          ...(meta ? Array.from(meta.serialTokens) : []),
        ]
          .join(' ')
          .toLowerCase();
        if (!haySerial.includes(sFilter)) return false;
      }

      return match(
        `${p.sku} ${p.rationLineCode ?? ''} ${p.airtableRecordId ?? ''} ${p.name} ${p.ean ?? ''} ${p.category ?? ''} ${RATION_CATEGORY_LABELS[p.rationCategory]} ${p.manufacturer ?? ''} ${p.supplier ?? ''} ${meta ? Array.from(meta.rationCodes).join(' ') : ''}`
      );
    });

    matchedProducts
      .slice(0, hasStructuredFilter || groupScope === 'PRODUCTS' ? 60 : q ? 12 : 4)
      .forEach((p) => {
        const meta = productRationMeta.get(p.id);
        const linkedCodes = meta ? Array.from(meta.rationCodes) : [];
        productItems.push({
          id: `sku-${p.id}`,
          group: 'Produkty / SKU / EAN',
          title: `${p.sku}${p.rationLineCode ? ` [${p.rationLineCode}]` : ''} — ${p.name}`,
          subtitle: `${RATION_CATEGORY_LABELS[p.rationCategory]} · ${PRODUCT_KIND_LABELS[p.kind]} · ${p.supplier ?? p.manufacturer ?? '[TBD]'} · EAN: ${p.ean ?? '[TBD]'}${linkedCodes.length ? ` · Racja: ${linkedCodes.join(', ')}` : ''}`,
          onSelect: () => {
            selectNode('01.01', 'ALL');
            setEditingProductId(p.id);
          },
        });
      });

    // Rations (filter by ration selector, serial/version/item line code, and index category)
    const matchedRations = rations.filter((r) => {
      if (rationFilter !== 'ALL' && r.id !== rationFilter) return false;

      const itemLineCodes = r.items
        .map((it) => {
          const prod = productsById.get(it.productId);
          return `${it.note ?? ''} ${prod?.rationLineCode ?? ''} ${prod?.sku ?? ''}`;
        })
        .join(' ');
      const versionStr = [r.version, ...r.versions.map((v) => v.version)].join(' ');

      if (sFilter) {
        const serialHay = `${r.code} ${r.id} ${versionStr} ${itemLineCodes}`.toLowerCase();
        if (!serialHay.includes(sFilter)) return false;
      }

      if (categoryFilter !== 'ALL') {
        const hasCatItem = r.items.some((it) => {
          const prod = productsById.get(it.productId);
          if (prod && productMatchesCategory(prod)) return true;
          if (categoryFilter.startsWith('CAT:')) {
            return it.category === categoryFilter.slice(4);
          }
          return false;
        });
        if (!hasCatItem) return false;
      }

      return match(`${r.code} ${r.name} ${r.profile} ${versionStr} ${itemLineCodes}`);
    });

    matchedRations
      .slice(0, groupScope === 'RATIONS' || hasStructuredFilter ? 25 : 6)
      .forEach((r) => {
        rationItems.push({
          id: `rat-${r.id}`,
          group: 'Racje',
          title: `${r.code} — ${r.name}`,
          subtitle: `Seria/wersja: ${r.version}${r.versions.length ? ` (+${r.versions.length} arch.)` : ''} · Profil: ${r.profile} · ${r.items.length} poz.`,
          onSelect: () => {
            setActiveRationId(r.id);
            selectNode('02.01');
          },
        });
      });

    // Suppliers (hidden if structured product/ration filters are active and scope is ALL)
    if (!hasStructuredFilter || groupScope === 'SUPPLIERS') {
      suppliers
        .filter((s) =>
          match(`${s.supplierCode ?? ''} ${s.name} ${s.category} ${s.country} ${s.nip ?? ''} ${s.contactEmail ?? ''}`)
        )
        .slice(0, groupScope === 'SUPPLIERS' ? 30 : 6)
        .forEach((s) => {
          supplierItems.push({
            id: `sup-${s.id}`,
            group: 'Producenci i dostawcy',
            title: `${s.supplierCode ? `${s.supplierCode} — ` : ''}${s.name}`,
            subtitle: `${s.category} · ${s.country}${s.nip ? ` · NIP: ${s.nip}` : ''}`,
            onSelect: () => selectNode('03.02'),
          });
        });
    }

    // Other: Reports, Tasks, Executions, AI Agents
    if (!hasStructuredFilter || groupScope === 'OTHER') {
      reports
        .filter((r) => match(`${r.title} ${r.summary} ${r.id}`))
        .slice(0, 5)
        .forEach((r) => {
          otherItems.push({
            id: `rep-${r.id}`,
            group: 'Dokumenty i raporty',
            title: r.title,
            subtitle: r.createdAt,
            onSelect: () => {
              setSelectedReportId(r.id);
              selectNode('07.09');
            },
          });
        });

      tasks
        .filter((t) =>
          match(
            `${t.id} ${t.legacyId ?? ''} ${t.title} ${t.priority} ${t.sourcePriority ?? ''} ${t.status} ${t.sourceStatus ?? ''} ${t.owner ?? ''} ${t.phase ?? ''} ${t.area ?? ''}`
          )
        )
        .slice(0, q ? 10 : 5)
        .forEach((t) => {
          otherItems.push({
            id: `tsk-${t.id}`,
            group: 'Zadania',
            title: `${t.id}${t.legacyId ? ` [${t.legacyId}]` : ''} — ${t.title}`,
            subtitle: `${t.sourcePriority ?? t.priority}${t.owner ? ` · ${t.owner}` : ''} · Termin: ${t.dueDate}`,
            onSelect: () => selectNode('00.02'),
          });
        });

      if (q || groupScope === 'OTHER') {
        AIRTABLE_RESEARCH_ITEMS.filter((r) =>
          match(`${r.code} ${r.title} ${r.supplierOrBrand ?? ''} ${r.category ?? ''} ${r.priority}`)
        )
          .slice(0, 6)
          .forEach((r) => {
            otherItems.push({
              id: `res-${r.id}`,
              group: 'Product Research (CSV)',
              title: `${r.code} [${r.priority}] — ${r.title}`,
              subtitle: `${r.category ?? '—'} · ${r.supplierOrBrand ?? '—'}${r.priceLabel ? ` · ${r.priceLabel}` : ''}`,
              onSelect: () => selectNode('09.04'),
            });
          });

        AIRTABLE_PURCHASED_PRODUCTS.filter((p) =>
          match(`${p.purchaseCode} ${p.name} ${p.platform ?? ''} ${p.supplier ?? ''} ${p.category ?? ''}`)
        )
          .slice(0, 6)
          .forEach((p) => {
            otherItems.push({
              id: `zak-${p.id}`,
              group: 'Zakupione produkty (CSV)',
              title: `${p.purchaseCode} — ${p.name}`,
              subtitle: `${p.platform ?? '—'} · ${p.amount !== null ? `${p.amount.toFixed(2)} PLN` : '[BRAK]'} · ${p.priceStatus}`,
              onSelect: () => selectNode('04.04'),
            });
          });
      }

      if (q || groupScope === 'OTHER') {
        executionHistory
          .filter((e) => match(`${e.id} ${e.command} ${e.summaryResult}`))
          .slice(0, 5)
          .forEach((e) => {
            otherItems.push({
              id: `exe-${e.id}`,
              group: 'Historia wykonań',
              title: e.command,
              subtitle: `${e.id} · ${e.startedAt}`,
              onSelect: () => {
                setSelectedExecutionId(e.id);
                selectNode('13.05');
              },
            });
          });

        agents
          .filter((a) => match(`${a.name} ${a.code} ${a.specialization}`))
          .slice(0, 4)
          .forEach((a) => {
            otherItems.push({
              id: `agt-${a.id}`,
              group: 'Agenci AI',
              title: `${a.code} — ${a.name}`,
              subtitle: a.specialization,
              onSelect: () => openAgentDetail(a.id),
            });
          });
      }
    }

    const counts = {
      ALL:
        moduleItems.length +
        productItems.length +
        rationItems.length +
        supplierItems.length +
        otherItems.length,
      PRODUCTS: productItems.length,
      RATIONS: rationItems.length,
      SUPPLIERS: supplierItems.length,
      MODULES: moduleItems.length,
      OTHER: otherItems.length,
    };

    let filteredOut: SearchResultItem[];
    switch (groupScope) {
      case 'PRODUCTS':
        filteredOut = productItems;
        break;
      case 'RATIONS':
        filteredOut = rationItems;
        break;
      case 'SUPPLIERS':
        filteredOut = supplierItems;
        break;
      case 'MODULES':
        filteredOut = moduleItems;
        break;
      case 'OTHER':
        filteredOut = otherItems;
        break;
      case 'ALL':
      default:
        filteredOut = hasStructuredFilter
          ? [...rationItems, ...productItems]
          : [...moduleItems, ...productItems, ...rationItems, ...supplierItems, ...otherItems];
        break;
    }

    return { results: filteredOut, groupCounts: counts };
  }, [
    query,
    groupScope,
    categoryFilter,
    rationFilter,
    serialFilter,
    hasStructuredFilter,
    products,
    rations,
    productsById,
    productRationMeta,
    productMatchesCategory,
    suppliers,
    reports,
    tasks,
    executionHistory,
    agents,
    selectNode,
    setEditingProductId,
    setActiveRationId,
    setSelectedReportId,
    setSelectedExecutionId,
    openAgentDetail,
  ]);

  useEffect(() => {
    setCursor(0);
  }, [query, groupScope, categoryFilter, rationFilter, serialFilter]);

  useEffect(() => {
    activeItemRef.current?.scrollIntoView({ block: 'nearest' });
  }, [cursor]);

  if (!globalSearchOpen) return null;

  const choose = (item?: SearchResultItem) => {
    if (!item) return;
    setGlobalSearchOpen(false);
    item.onSelect();
  };

  const resetFilters = () => {
    setQuery('');
    setGroupScope('ALL');
    setCategoryFilter('ALL');
    setRationFilter('ALL');
    setSerialFilter('');
    setCursor(0);
    inputRef.current?.focus();
  };

  const activeCategoryLabel = (() => {
    if (categoryFilter === 'ALL') return null;
    if (categoryFilter.startsWith('CAT:')) {
      return RATION_CATEGORY_LABELS[categoryFilter.slice(4) as RationIngredientCategory];
    }
    if (categoryFilter.startsWith('KIND:')) {
      return PRODUCT_KIND_LABELS[categoryFilter.slice(5) as ProductKind];
    }
    if (categoryFilter.startsWith('RAW:')) {
      return categoryFilter.slice(4);
    }
    return null;
  })();

  const activeRationLabel =
    rationFilter !== 'ALL' ? rations.find((r) => r.id === rationFilter)?.code ?? null : null;

  const scopeButtons: { id: SearchGroupScope; label: string; count: number }[] = [
    { id: 'ALL', label: 'Wszystkie', count: groupCounts.ALL },
    { id: 'PRODUCTS', label: 'Produkty / SKU', count: groupCounts.PRODUCTS },
    { id: 'RATIONS', label: 'Racje', count: groupCounts.RATIONS },
    { id: 'SUPPLIERS', label: 'Dostawcy', count: groupCounts.SUPPLIERS },
    { id: 'MODULES', label: 'Moduły', count: groupCounts.MODULES },
    { id: 'OTHER', label: 'Inne', count: groupCounts.OTHER },
  ];

  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 flex items-start justify-center pt-[6vh] p-3"
      role="dialog"
      aria-modal="true"
      aria-label="Globalna wyszukiwarka MILVITA COMMANDER"
      onClick={() => setGlobalSearchOpen(false)}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          setGlobalSearchOpen(false);
        }
      }}
    >
      <div
        className="win95-window bg-[#C0C0C0] w-full max-w-[780px] flex flex-col max-h-[82vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="win95-titlebar px-2 py-1 flex items-center justify-between">
          <span className="text-[12px] font-bold">Wyszukiwarka globalna (Ctrl+K)</span>
          <button
            type="button"
            onClick={() => setGlobalSearchOpen(false)}
            className="win95-btn px-1.5 py-0 text-[11px]"
            aria-label="Zamknij wyszukiwarkę"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Search Input & Structured Filters */}
        <div className="p-2 border-b border-[#808080] space-y-1.5">
          <div className="win95-sunken bg-white flex items-center gap-1.5 px-2 py-1">
            <Search className="w-4 h-4 text-[#000080] shrink-0" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  setCursor((c) => (results.length === 0 ? 0 : Math.min(results.length - 1, c + 1)));
                } else if (e.key === 'ArrowUp') {
                  e.preventDefault();
                  setCursor((c) => Math.max(0, c - 1));
                } else if (e.key === 'Enter') {
                  e.preventDefault();
                  choose(results[cursor]);
                }
              }}
              placeholder="Szukaj produktu, SKU, EAN, nr seryjnego racji, producenta, dostawcy, raportu, zadania, modułu..."
              className="w-full text-[12px] bg-transparent focus:outline-none text-black"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  inputRef.current?.focus();
                }}
                className="text-[10px] text-[#404040] hover:text-black px-1 cursor-pointer"
                title="Wyczyść frazę"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          {/* Filter controls: Index Category + Ration + Ration Serial Number */}
          <div className="grid grid-cols-1 md:grid-cols-[1fr_1fr_1fr_auto] gap-1.5 items-end text-[11px]">
            <label className="flex flex-col gap-0.5 min-w-0">
              <span className="text-[10px] font-bold text-[#303030] flex items-center gap-1">
                <Filter className="w-3 h-3 text-[#000080]" />
                Kategoria indeksu:
              </span>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="win95-sunken bg-white px-1.5 py-1 text-[11px] text-black w-full min-w-0"
              >
                <option value="ALL">Wszystkie kategorie ({products.length})</option>
                <optgroup label="Kategorie składników (01–10)">
                  {RATION_CATEGORY_KEYS.map((key) => {
                    const cnt = categoryOptions.rationCatCounts.get(key) ?? 0;
                    return (
                      <option key={key} value={`CAT:${key}`}>
                        {RATION_CATEGORY_LABELS[key]} ({cnt})
                      </option>
                    );
                  })}
                </optgroup>
                <optgroup label="Typ indeksu SKU">
                  {PRODUCT_KIND_KEYS.map((kind) => {
                    const cnt = categoryOptions.kindCounts.get(kind) ?? 0;
                    return (
                      <option key={kind} value={`KIND:${kind}`}>
                        {PRODUCT_KIND_LABELS[kind]} ({cnt})
                      </option>
                    );
                  })}
                </optgroup>
                {categoryOptions.rawCategories.length > 0 && (
                  <optgroup label="Kategorie z katalogu">
                    {categoryOptions.rawCategories.map(([cat, cnt]) => (
                      <option key={cat} value={`RAW:${cat}`}>
                        {cat} ({cnt})
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
            </label>

            <label className="flex flex-col gap-0.5 min-w-0">
              <span className="text-[10px] font-bold text-[#303030]">Racja żywnościowa:</span>
              <select
                value={rationFilter}
                onChange={(e) => setRationFilter(e.target.value)}
                className="win95-sunken bg-white px-1.5 py-1 text-[11px] text-black w-full min-w-0"
              >
                <option value="ALL">Wszystkie racje ({rations.length})</option>
                {rations.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.code} — {r.name} ({r.version})
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-0.5 min-w-0">
              <span className="text-[10px] font-bold text-[#303030]">Nr seryjny / kod racji:</span>
              <input
                type="text"
                list="milvita-ration-serials"
                value={serialFilter}
                onChange={(e) => setSerialFilter(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setCursor((c) => (results.length === 0 ? 0 : Math.min(results.length - 1, c + 1)));
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    setCursor((c) => Math.max(0, c - 1));
                  } else if (e.key === 'Enter') {
                    e.preventDefault();
                    choose(results[cursor]);
                  }
                }}
                placeholder="np. MV-L12H-NEW, L12H-NEW-005"
                className="win95-sunken bg-white px-1.5 py-1 text-[11px] font-mono text-black w-full min-w-0"
              />
              <datalist id="milvita-ration-serials">
                {serialSuggestions.map((code) => (
                  <option key={code} value={code} />
                ))}
              </datalist>
            </label>

            <button
              type="button"
              onClick={resetFilters}
              disabled={!hasAnyFilter}
              className="win95-btn px-2 py-1 text-[11px] flex items-center justify-center gap-1 disabled:opacity-50"
              title="Wyczyść wyszukiwanie i filtry"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Wyczyść</span>
            </button>
          </div>

          {/* Scope selector strip */}
          <div className="flex flex-wrap gap-1 pt-0.5">
            {scopeButtons.map((btn) => {
              const active = groupScope === btn.id;
              return (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() => setGroupScope(btn.id)}
                  className={`px-2 py-0.5 text-[10px] font-semibold cursor-pointer ${
                    active ? 'win95-btn-primary' : 'win95-btn'
                  }`}
                >
                  {btn.label}{' '}
                  <span className="font-mono tabular-nums opacity-90">({btn.count})</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Results List */}
        <div className="flex-1 min-h-0 overflow-y-auto bg-white win95-sunken m-2 mt-1">
          {results.length === 0 ? (
            <div className="p-4 text-[12px] text-[#606060] space-y-1">
              <div>
                Brak wyników dla bieżących kryteriów
                {query ? ` („${query}”)` : ''}.
              </div>
              {hasStructuredFilter && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="win95-btn px-2.5 py-0.5 text-[11px] text-black mt-1"
                >
                  Wyczyść filtry
                </button>
              )}
            </div>
          ) : (
            results.map((item, idx) => {
              const active = idx === cursor;
              return (
                <button
                  key={item.id}
                  ref={active ? activeItemRef : null}
                  type="button"
                  onMouseEnter={() => setCursor(idx)}
                  onClick={() => choose(item)}
                  className={`w-full px-2.5 py-1.5 text-left border-b border-[#EFEFEF] flex items-center justify-between gap-2 cursor-pointer ${
                    active ? 'bg-[#000080] text-white' : 'bg-white text-black'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-[12px] font-bold truncate">{item.title}</div>
                    <div
                      className={`text-[10px] truncate ${
                        active ? 'text-[#DFDFDF]' : 'text-[#606060]'
                      }`}
                    >
                      {item.subtitle}
                    </div>
                  </div>
                  <span
                    className={`text-[10px] px-1.5 py-0.5 border shrink-0 font-mono ${
                      active
                        ? 'border-white text-white'
                        : 'border-[#808080] bg-[#EFEFEF] text-[#404040]'
                    }`}
                  >
                    {item.group}
                  </span>
                </button>
              );
            })
          )}
        </div>

        {/* Status Footer */}
        <div className="px-2 pb-2 text-[10px] text-[#404040] flex flex-wrap items-center justify-between gap-2">
          <span>↑/↓ nawigacja · Enter otwórz · Esc zamknij</span>
          <div className="flex flex-wrap items-center gap-2 font-mono">
            {(activeCategoryLabel || activeRationLabel || serialFilter.trim()) && (
              <span className="text-[#000080] font-semibold">
                Filtry:{' '}
                {[
                  activeCategoryLabel,
                  activeRationLabel ? `Racja: ${activeRationLabel}` : null,
                  serialFilter.trim() ? `Seria: ${serialFilter.trim()}` : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            )}
            <span>Wyników: {results.length}</span>
          </div>
        </div>
      </div>
    </div>
  );
};

