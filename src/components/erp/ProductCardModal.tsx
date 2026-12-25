import React, { useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { useErp } from '../../context/ErpContext';
import {
  RATION_CATEGORY_LABELS,
  type ProductKind,
  type RationIngredientCategory,
  type SkuProduct,
  type VerificationStatus,
} from '../../types/erp';
import { detectDuplicateGroups, evaluateProductQuality, formatMoneyTbd, formatTbd } from '../../utils/erpCalculations';

const TABS = [
  { id: 'BASIC', label: '1. Informacje podstawowe' },
  { id: 'NUTRITION', label: '2. Wartości odżywcze' },
  { id: 'INGREDIENTS', label: '3. Skład i alergeny' },
  { id: 'PRICES', label: '4. Ceny i zakupy' },
  { id: 'SUPPLIERS', label: '5. Producenci i dostawcy' },
  { id: 'STORAGE', label: '6. Trwałość i magazyn' },
  { id: 'DOCS', label: '7. Zdjęcia i dokumenty' },
  { id: 'RATIONS', label: '8. Wykorzystanie w racjach' },
  { id: 'HISTORY', label: '9. Historia zmian' },
  { id: 'NOTES', label: '10. Notatki' },
] as const;

type TabId = (typeof TABS)[number]['id'];

function numOrNull(raw: string): number | null {
  const cleaned = raw.trim().replace(',', '.');
  if (!cleaned) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

function strOrNull(raw: string): string | null {
  const t = raw.trim();
  return t === '' ? null : t;
}

const QUALITY_META: Record<string, { label: string; cls: string }> = {
  GREEN: { label: 'ZIELONY — Kompletny i zweryfikowany', cls: 'bg-[#DFF0D8] text-[#005000] border-[#008000]' },
  YELLOW: { label: 'ŻÓŁTY — Niepełny lub do weryfikacji', cls: 'bg-[#FCF8E3] text-[#7A5900] border-[#B8860B]' },
  RED: { label: 'CZERWONY — Błąd lub brak krytyczny', cls: 'bg-[#F2DEDE] text-[#800000] border-[#800000]' },
  GRAY: { label: 'SZARY — Niska kompletność danych (<50%)', cls: 'bg-[#EFEFEF] text-[#404040] border-[#808080]' },
};

export const ProductCardModal: React.FC = () => {
  const {
    products,
    rations,
    editingProductId,
    setEditingProductId,
    updateProduct,
    selectNode,
    setActiveRationId,
  } = useErp();

  const sourceProduct = useMemo(
    () => products.find((p) => p.id === editingProductId) ?? null,
    [products, editingProductId]
  );

  const [activeTab, setActiveTab] = useState<TabId>('BASIC');
  const [draft, setDraft] = useState<SkuProduct | null>(null);
  const [dirty, setDirty] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  useEffect(() => {
    if (sourceProduct) {
      setDraft({ ...sourceProduct });
      setDirty(false);
      setConfirmClose(false);
      setActiveTab('BASIC');
      setSavedNotice(null);
    } else {
      setDraft(null);
    }
  }, [sourceProduct]);

  const dupMap = useMemo(() => detectDuplicateGroups(products), [products]);
  const qa = useMemo(
    () => (draft ? evaluateProductQuality(draft, dupMap) : null),
    [draft, dupMap]
  );

  const usedInRations = useMemo(() => {
    if (!draft) return [];
    return rations
      .map((r) => {
        const it = r.items.find((i) => i.productId === draft.id);
        if (!it) return null;
        return { ration: r, qty: it.quantity, category: it.category };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [draft, rations]);

  if (!editingProductId || !draft || !sourceProduct || !qa) return null;

  const isNonFood = draft.kind === 'NON_FOOD' || draft.kind === 'PACKAGING';

  const patch = <K extends keyof SkuProduct>(field: K, value: SkuProduct[K]) => {
    setDraft((prev) => (prev ? { ...prev, [field]: value } : prev));
    setDirty(true);
    setSavedNotice(null);
  };

  const applySave = (closeAfter: boolean) => {
    updateProduct(draft.id, draft);
    setDirty(false);
    if (closeAfter) {
      setEditingProductId(null);
    } else {
      setSavedNotice('Zapisano zmiany w karcie produktu.');
    }
  };

  const requestClose = () => {
    if (dirty) {
      setConfirmClose(true);
    } else {
      setEditingProductId(null);
    }
  };

  const qMeta = QUALITY_META[qa.status];

  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Karta produktu ${draft.sku}`}
    >
      <div className="win95-window bg-[#C0C0C0] w-full max-w-[920px] max-h-[92vh] flex flex-col">
        {/* Title bar */}
        <div className="win95-titlebar px-2 py-1 flex items-center justify-between gap-2 shrink-0">
          <div className="text-[12px] font-bold truncate">
            Karta produktu — {draft.sku} | {draft.name} {dirty ? '*' : ''}
          </div>
          <button
            type="button"
            onClick={requestClose}
            className="win95-btn px-1.5 py-0 text-[11px]"
            aria-label="Zamknij kartę produktu"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* QA Status Strip */}
        <div className={`mx-2 mt-2 px-2 py-1 border text-[11px] flex flex-wrap items-center justify-between gap-2 ${qMeta.cls}`}>
          <div>
            <strong>{qMeta.label}</strong> · Kompletność: {qa.completenessPercent}%
          </div>
          <div className="font-mono text-[10px]">
            Ostatnia zmiana: {draft.updatedAt}
          </div>
        </div>

        {savedNotice && (
          <div className="mx-2 mt-1 px-2 py-0.5 bg-[#DFF0D8] border border-[#008000] text-[11px] text-[#005000]">
            {savedNotice}
          </div>
        )}

        {/* 10 Tabs */}
        <div className="px-2 pt-2 flex flex-wrap gap-0.5 border-b border-[#808080] shrink-0">
          {TABS.map((t) => {
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`px-2 py-1 text-[11px] cursor-pointer whitespace-nowrap ${
                  active ? 'win95-tab-active' : 'win95-tab'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        {/* Tab Body */}
        <div className="flex-1 min-h-0 overflow-y-auto bg-[#EFEFEF] border-x border-b border-[#808080] mx-2 p-3 text-[12px]">
          {activeTab === 'BASIC' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <label className="space-y-0.5">
                <span className="text-[11px] font-bold">SKU *</span>
                <input
                  className="win95-input w-full font-mono"
                  value={draft.sku}
                  onChange={(e) => patch('sku', e.target.value)}
                />
              </label>
              <label className="space-y-0.5">
                <span className="text-[11px] font-bold">Kod EAN / GTIN</span>
                <input
                  className="win95-input w-full font-mono"
                  placeholder="[TBD]"
                  value={draft.ean ?? ''}
                  onChange={(e) => patch('ean', strOrNull(e.target.value))}
                />
              </label>
              <label className="space-y-0.5 md:col-span-2">
                <span className="text-[11px] font-bold">Nazwa produktu *</span>
                <input
                  className="win95-input w-full"
                  value={draft.name}
                  onChange={(e) => patch('name', e.target.value)}
                />
              </label>
              <label className="space-y-0.5 md:col-span-2">
                <span className="text-[11px] font-bold">Nazwa handlowa</span>
                <input
                  className="win95-input w-full"
                  placeholder="[TBD]"
                  value={draft.tradeName ?? ''}
                  onChange={(e) => patch('tradeName', strOrNull(e.target.value))}
                />
              </label>
              <label className="space-y-0.5">
                <span className="text-[11px] font-bold">Rodzaj produktu</span>
                <select
                  className="win95-input w-full"
                  value={draft.kind}
                  onChange={(e) => patch('kind', e.target.value as ProductKind)}
                >
                  <option value="FOOD">Spożywczy (FOOD)</option>
                  <option value="NON_FOOD">Niespożywczy (NON_FOOD)</option>
                  <option value="PACKAGING">Opakowanie (PACKAGING)</option>
                  <option value="RATION">Racja gotowa (RATION)</option>
                </select>
              </label>
              <label className="space-y-0.5">
                <span className="text-[11px] font-bold">Kategoria w racji (Ration Lab)</span>
                <select
                  className="win95-input w-full"
                  value={draft.rationCategory}
                  onChange={(e) => patch('rationCategory', e.target.value as RationIngredientCategory)}
                >
                  {Object.entries(RATION_CATEGORY_LABELS).map(([k, lbl]) => (
                    <option key={k} value={k}>
                      {lbl}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-0.5">
                <span className="text-[11px] font-bold">Kategoria ogólna</span>
                <input
                  className="win95-input w-full"
                  value={draft.category}
                  onChange={(e) => patch('category', e.target.value)}
                />
              </label>
              <label className="space-y-0.5">
                <span className="text-[11px] font-bold">Podkategoria</span>
                <input
                  className="win95-input w-full"
                  placeholder="[TBD]"
                  value={draft.subcategory ?? ''}
                  onChange={(e) => patch('subcategory', strOrNull(e.target.value))}
                />
              </label>
              <label className="space-y-0.5">
                <span className="text-[11px] font-bold">Gramatura opakowania (g)</span>
                <input
                  type="number"
                  step="any"
                  className="win95-input w-full font-mono"
                  placeholder="[TBD]"
                  value={draft.packWeightG ?? ''}
                  onChange={(e) => patch('packWeightG', numOrNull(e.target.value))}
                />
              </label>
              <label className="space-y-0.5">
                <span className="text-[11px] font-bold">Gramatura porcji (g)</span>
                <input
                  type="number"
                  step="any"
                  className="win95-input w-full font-mono"
                  placeholder="[TBD]"
                  value={draft.portionWeightG ?? ''}
                  onChange={(e) => patch('portionWeightG', numOrNull(e.target.value))}
                />
              </label>
              <label className="space-y-0.5">
                <span className="text-[11px] font-bold">Jednostka</span>
                <input
                  className="win95-input w-full"
                  value={draft.unit}
                  onChange={(e) => patch('unit', e.target.value)}
                />
              </label>
              <label className="space-y-0.5">
                <span className="text-[11px] font-bold">Liczba porcji w opakowaniu</span>
                <input
                  type="number"
                  className="win95-input w-full font-mono"
                  placeholder="[TBD]"
                  value={draft.portionsCount ?? ''}
                  onChange={(e) => patch('portionsCount', numOrNull(e.target.value))}
                />
              </label>
              <label className="space-y-0.5">
                <span className="text-[11px] font-bold">Status weryfikacji</span>
                <select
                  className="win95-input w-full"
                  value={draft.verificationStatus}
                  onChange={(e) => {
                    const st = e.target.value as VerificationStatus;
                    patch('verificationStatus', st);
                    if (st === 'VERIFIED' && !draft.verifiedAt) {
                      patch('verifiedAt', new Date().toISOString().slice(0, 10));
                    }
                  }}
                >
                  <option value="VERIFIED">Zweryfikowany</option>
                  <option value="NEEDS_REVIEW">Do sprawdzenia</option>
                  <option value="INCOMPLETE">Niepełny</option>
                  <option value="REJECTED">Odrzucony</option>
                </select>
              </label>
              <label className="space-y-0.5">
                <span className="text-[11px] font-bold">Slot posiłku (Ration QA)</span>
                <select
                  className="win95-input w-full"
                  value={draft.mealSlot}
                  onChange={(e) => patch('mealSlot', e.target.value as SkuProduct['mealSlot'])}
                >
                  <option value="NONE">Brak / uniwersalny</option>
                  <option value="BREAKFAST">Śniadanie</option>
                  <option value="LUNCH">Obiad</option>
                  <option value="DINNER">Kolacja</option>
                  <option value="SNACK">Przekąska</option>
                </select>
              </label>
              <label className="flex items-center gap-2 text-[11px]">
                <input
                  type="checkbox"
                  checked={draft.isSamplePurchased}
                  onChange={(e) => patch('isSamplePurchased', e.target.checked)}
                />
                <span>Próbka zakupiona do testów (04.05 Próbki)</span>
              </label>
              <label className="flex items-center gap-2 text-[11px]">
                <input
                  type="checkbox"
                  checked={draft.isArchived}
                  onChange={(e) => patch('isArchived', e.target.checked)}
                />
                <span>Zarchiwizowany (ukryty w głównej bazie SKU)</span>
              </label>
            </div>
          )}

          {activeTab === 'NUTRITION' && (
            isNonFood ? (
              <div className="win95-sunken bg-white p-4 text-[#404040] space-y-1">
                <strong className="text-black">Nie dotyczy (produkt niespożywczy / opakowanie)</strong>
                <div>
                  Dla rodzaju <code>{draft.kind}</code> wartości odżywcze nie są wymagane i nie wpływają na ocenę kompletności danych.
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
                <label className="space-y-0.5">
                  <span className="text-[11px] font-bold">kcal / 100 g</span>
                  <input type="number" step="any" className="win95-input w-full font-mono" placeholder="[TBD]" value={draft.kcalPer100g ?? ''} onChange={(e) => patch('kcalPer100g', numOrNull(e.target.value))} />
                </label>
                <label className="space-y-0.5">
                  <span className="text-[11px] font-bold">kcal / porcję (opak.)</span>
                  <input type="number" step="any" className="win95-input w-full font-mono" placeholder="[TBD]" value={draft.kcalPerPortion ?? ''} onChange={(e) => patch('kcalPerPortion', numOrNull(e.target.value))} />
                </label>
                <label className="space-y-0.5">
                  <span className="text-[11px] font-bold">Białko (g / 100g)</span>
                  <input type="number" step="any" className="win95-input w-full font-mono" placeholder="[TBD]" value={draft.proteinG ?? ''} onChange={(e) => patch('proteinG', numOrNull(e.target.value))} />
                </label>
                <label className="space-y-0.5">
                  <span className="text-[11px] font-bold">Tłuszcz (g / 100g)</span>
                  <input type="number" step="any" className="win95-input w-full font-mono" placeholder="[TBD]" value={draft.fatG ?? ''} onChange={(e) => patch('fatG', numOrNull(e.target.value))} />
                </label>
                <label className="space-y-0.5">
                  <span className="text-[11px] font-bold">Węglowodany (g / 100g)</span>
                  <input type="number" step="any" className="win95-input w-full font-mono" placeholder="[TBD]" value={draft.carbsG ?? ''} onChange={(e) => patch('carbsG', numOrNull(e.target.value))} />
                </label>
                <label className="space-y-0.5">
                  <span className="text-[11px] font-bold">Cukry (g / 100g)</span>
                  <input type="number" step="any" className="win95-input w-full font-mono" placeholder="[TBD]" value={draft.sugarsG ?? ''} onChange={(e) => patch('sugarsG', numOrNull(e.target.value))} />
                </label>
                <label className="space-y-0.5">
                  <span className="text-[11px] font-bold">Błonnik (g / 100g)</span>
                  <input type="number" step="any" className="win95-input w-full font-mono" placeholder="[TBD]" value={draft.fiberG ?? ''} onChange={(e) => patch('fiberG', numOrNull(e.target.value))} />
                </label>
                <label className="space-y-0.5">
                  <span className="text-[11px] font-bold">Sól (g / 100g)</span>
                  <input type="number" step="any" className="win95-input w-full font-mono" placeholder="[TBD]" value={draft.saltG ?? ''} onChange={(e) => patch('saltG', numOrNull(e.target.value))} />
                </label>
              </div>
            )
          )}

          {activeTab === 'INGREDIENTS' && (
            <div className="space-y-3">
              <label className="block space-y-0.5">
                <span className="text-[11px] font-bold">Alergeny</span>
                <input
                  className="win95-input w-full"
                  placeholder="np. gluten, mleko, soja lub [TBD]"
                  value={draft.allergens ?? ''}
                  onChange={(e) => patch('allergens', strOrNull(e.target.value))}
                />
              </label>
              <label className="block space-y-0.5">
                <span className="text-[11px] font-bold">Pełny skład surowcowy</span>
                <textarea
                  rows={8}
                  className="win95-input w-full"
                  placeholder="Wklej oficjalny skład z karty technologicznej lub etykiety producenta..."
                  value={draft.ingredients ?? ''}
                  onChange={(e) => patch('ingredients', strOrNull(e.target.value))}
                />
              </label>
            </div>
          )}

          {activeTab === 'PRICES' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
              <label className="space-y-0.5">
                <span className="text-[11px] font-bold">Cena detaliczna (PLN)</span>
                <input type="number" step="0.01" className="win95-input w-full font-mono" placeholder="[TBD]" value={draft.retailPricePln ?? ''} onChange={(e) => patch('retailPricePln', numOrNull(e.target.value))} />
              </label>
              <label className="space-y-0.5">
                <span className="text-[11px] font-bold">Cena hurtowa (PLN)</span>
                <input type="number" step="0.01" className="win95-input w-full font-mono" placeholder="[TBD]" value={draft.wholesalePricePln ?? ''} onChange={(e) => patch('wholesalePricePln', numOrNull(e.target.value))} />
              </label>
              <label className="space-y-0.5">
                <span className="text-[11px] font-bold">Cena jednostkowa (PLN)</span>
                <input type="number" step="0.01" className="win95-input w-full font-mono" placeholder="[TBD]" value={draft.unitPricePln ?? ''} onChange={(e) => patch('unitPricePln', numOrNull(e.target.value))} />
              </label>
              <label className="space-y-0.5">
                <span className="text-[11px] font-bold">Cena komponentu w racji (PLN)</span>
                <input type="number" step="0.01" className="win95-input w-full font-mono" placeholder="[TBD]" value={draft.rationComponentPricePln ?? ''} onChange={(e) => patch('rationComponentPricePln', numOrNull(e.target.value))} />
              </label>
              <label className="space-y-0.5">
                <span className="text-[11px] font-bold">Stawka VAT (%)</span>
                <input type="number" step="1" className="win95-input w-full font-mono" placeholder="[TBD]" value={draft.vatPercent ?? ''} onChange={(e) => patch('vatPercent', numOrNull(e.target.value))} />
              </label>
              <label className="space-y-0.5">
                <span className="text-[11px] font-bold">Minimalna ilość zamówienia (MOQ)</span>
                <input type="number" step="1" className="win95-input w-full font-mono" placeholder="[TBD]" value={draft.moq ?? ''} onChange={(e) => patch('moq', numOrNull(e.target.value))} />
              </label>
              <div className="sm:col-span-2 md:col-span-3 win95-sunken bg-white p-2 text-[11px] text-[#404040] space-y-1">
                <div>
                  Cena używana w kalkulacjach Ration Lab i Produkcji: <strong>{formatMoneyTbd(draft.rationComponentPricePln ?? draft.unitPricePln)}</strong> (zawsze z wyraźnym <code>[TBD]</code> gdy brak danych).
                </div>
                {draft.sourcePriceLabel && draft.rationComponentPricePln === null && draft.unitPricePln === null && (
                  <div className="bg-[#FCF8E3] border border-[#B8860B] text-[#7A5900] px-2 py-1 font-bold">
                    Cena źródłowa z eksportu Airtable: {draft.sourcePriceLabel} — nie przeliczono automatycznie na PLN (brak potwierdzonego kursu).
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'SUPPLIERS' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <label className="space-y-0.5">
                <span className="text-[11px] font-bold">Producent</span>
                <input className="win95-input w-full" placeholder="[TBD]" value={draft.manufacturer ?? ''} onChange={(e) => patch('manufacturer', strOrNull(e.target.value))} />
              </label>
              <label className="space-y-0.5">
                <span className="text-[11px] font-bold">Dostawca</span>
                <input className="win95-input w-full" placeholder="[TBD]" value={draft.supplier ?? ''} onChange={(e) => patch('supplier', strOrNull(e.target.value))} />
              </label>
              <label className="space-y-0.5">
                <span className="text-[11px] font-bold">Kraj pochodzenia</span>
                <input className="win95-input w-full" placeholder="[TBD]" value={draft.countryOfOrigin ?? ''} onChange={(e) => patch('countryOfOrigin', strOrNull(e.target.value))} />
              </label>
              <label className="space-y-0.5">
                <span className="text-[11px] font-bold">Data ostatniej weryfikacji</span>
                <input type="date" className="win95-input w-full font-mono" value={draft.verifiedAt ?? ''} onChange={(e) => patch('verifiedAt', strOrNull(e.target.value))} />
              </label>
              <label className="space-y-0.5 md:col-span-2">
                <span className="text-[11px] font-bold">Strona producenta (URL)</span>
                <input className="win95-input w-full font-mono" placeholder="https://..." value={draft.manufacturerUrl ?? ''} onChange={(e) => patch('manufacturerUrl', strOrNull(e.target.value))} />
              </label>
              <label className="space-y-0.5 md:col-span-2">
                <span className="text-[11px] font-bold">Link do produktu (URL)</span>
                <input className="win95-input w-full font-mono" placeholder="https://..." value={draft.productUrl ?? ''} onChange={(e) => patch('productUrl', strOrNull(e.target.value))} />
              </label>
            </div>
          )}

          {activeTab === 'STORAGE' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <label className="space-y-0.5">
                <span className="text-[11px] font-bold">Termin przydatności (miesiące)</span>
                <input type="number" step="1" className="win95-input w-full font-mono" placeholder="[TBD]" value={draft.shelfLifeMonths ?? ''} onChange={(e) => patch('shelfLifeMonths', numOrNull(e.target.value))} />
              </label>
              <label className="space-y-0.5">
                <span className="text-[11px] font-bold">Źródło danych</span>
                <input className="win95-input w-full" placeholder="[TBD]" value={draft.dataSource ?? ''} onChange={(e) => patch('dataSource', strOrNull(e.target.value))} />
              </label>
              <label className="space-y-0.5 md:col-span-2">
                <span className="text-[11px] font-bold">Warunki przechowywania</span>
                <textarea rows={4} className="win95-input w-full" placeholder="np. przechowywać w suchym i chłodnym miejscu w temp. 5–25°C" value={draft.storageConditions ?? ''} onChange={(e) => patch('storageConditions', strOrNull(e.target.value))} />
              </label>
            </div>
          )}

          {activeTab === 'DOCS' && (
            <div className="space-y-3">
              <label className="block space-y-0.5">
                <span className="text-[11px] font-bold">URL zdjęcia produktu</span>
                <input className="win95-input w-full font-mono" placeholder="https://..." value={draft.imageUrl ?? ''} onChange={(e) => patch('imageUrl', strOrNull(e.target.value))} />
              </label>
              <label className="block space-y-0.5">
                <span className="text-[11px] font-bold">Dokumentacja / link do karty technologicznej</span>
                <textarea rows={5} className="win95-input w-full" placeholder="Nazwy plików, numery atestów, linki do dokumentów w Centrum Wiedzy..." value={draft.documentation ?? ''} onChange={(e) => patch('documentation', strOrNull(e.target.value))} />
              </label>
            </div>
          )}

          {activeTab === 'RATIONS' && (
            <div className="space-y-2">
              {usedInRations.length === 0 ? (
                <div className="win95-sunken bg-white p-3 text-[#606060]">
                  Ten produkt nie jest obecnie przypisany do żadnej racji w Ration Lab.
                </div>
              ) : (
                <div className="win95-sunken bg-white overflow-auto">
                  <table className="erp-table w-full text-[11px]">
                    <thead>
                      <tr>
                        <th className="text-left">Kod racji</th>
                        <th className="text-left">Nazwa racji</th>
                        <th className="text-left">Kategoria</th>
                        <th className="text-right">Ilość</th>
                        <th className="text-center">Akcja</th>
                      </tr>
                    </thead>
                    <tbody>
                      {usedInRations.map(({ ration, qty, category }) => (
                        <tr key={ration.id}>
                          <td className="font-mono">{ration.code}</td>
                          <td>{ration.name}</td>
                          <td>{RATION_CATEGORY_LABELS[category]}</td>
                          <td className="text-right font-mono">{qty}</td>
                          <td className="text-center">
                            <button
                              type="button"
                              onClick={() => {
                                setActiveRationId(ration.id);
                                setEditingProductId(null);
                                selectNode('02.01');
                              }}
                              className="win95-btn px-2 py-0.5 text-[10px]"
                            >
                              Otwórz w Ration Lab
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {qa.issues.length > 0 && (
                <div className="win95-sunken bg-white p-2 space-y-1">
                  <div className="font-bold text-[11px] text-[#000080]">Wykryte braki i ostrzeżenia QA:</div>
                  <ul className="list-disc pl-4 space-y-0.5 text-[11px]">
                    {qa.issues.map((iss, idx) => (
                      <li key={idx} className={iss.severity === 'ERROR' ? 'text-[#800000]' : 'text-[#7A5900]'}>
                        {iss.message}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {activeTab === 'HISTORY' && (
            <div className="win95-sunken bg-white overflow-auto">
              {draft.changeHistory.length === 0 ? (
                <div className="p-3 text-[#606060]">Brak zarejestrowanych zmian dla tego produktu.</div>
              ) : (
                <table className="erp-table w-full text-[11px]">
                  <thead>
                    <tr>
                      <th className="text-left">Czas</th>
                      <th className="text-left">Użytkownik</th>
                      <th className="text-left">Pole</th>
                      <th className="text-left">Było</th>
                      <th className="text-left">Jest</th>
                    </tr>
                  </thead>
                  <tbody>
                    {draft.changeHistory.map((h) => (
                      <tr key={h.id}>
                        <td className="font-mono whitespace-nowrap">{h.timestamp}</td>
                        <td>{h.user}</td>
                        <td className="font-mono">{h.field}</td>
                        <td className="text-[#606060]">{formatTbd(h.oldValue)}</td>
                        <td className="font-bold">{formatTbd(h.newValue)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {activeTab === 'NOTES' && (
            <div className="space-y-2">
              <span className="text-[11px] font-bold">Notatki operacyjne i uwagi technologiczne</span>
              <textarea
                rows={10}
                className="win95-input w-full"
                placeholder="Uwagi do produktu, wyniki degustacji, rekomendacje zamienników..."
                value={draft.notes}
                onChange={(e) => patch('notes', e.target.value)}
              />
            </div>
          )}
        </div>

        {/* Footer Buttons */}
        <div className="p-2 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="text-[11px] text-[#404040]">
            {dirty ? 'Masz niezapisane zmiany.' : 'Brak niezapisanych zmian.'}
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => applySave(true)}
              className="win95-btn-primary px-4 py-1 text-[11px]"
            >
              Zapisz
            </button>
            <button
              type="button"
              disabled={!dirty}
              onClick={() => applySave(false)}
              className="win95-btn px-4 py-1 text-[11px]"
            >
              Zastosuj
            </button>
            <button
              type="button"
              onClick={requestClose}
              className="win95-btn px-4 py-1 text-[11px]"
            >
              Anuluj
            </button>
          </div>
        </div>
      </div>

      {/* Unsaved changes confirm dialog */}
      {confirmClose && (
        <div className="fixed inset-0 z-[60] bg-black/50 flex items-center justify-center p-3">
          <div className="win95-window bg-[#C0C0C0] w-full max-w-[380px]">
            <div className="win95-titlebar px-2 py-1 text-[12px] font-bold">
              Niezapisane zmiany
            </div>
            <div className="p-3 space-y-3 text-[12px]">
              <p>Wprowadzone zmiany w karcie <strong>{draft.sku}</strong> nie zostały zapisane. Czy zapisać przed zamknięciem?</p>
              <div className="flex justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => applySave(true)}
                  className="win95-btn-primary px-3 py-1 text-[11px]"
                >
                  Zapisz i zamknij
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmClose(false);
                    setEditingProductId(null);
                  }}
                  className="win95-btn px-3 py-1 text-[11px]"
                >
                  Odrzuć zmiany
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClose(false)}
                  className="win95-btn px-3 py-1 text-[11px]"
                >
                  Wróć
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
