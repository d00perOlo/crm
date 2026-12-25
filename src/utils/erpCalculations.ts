import type {
  QualityCheckIssue,
  QualityCheckResult,
  QualityStatus,
  RationIngredientCategory,
  RationRecord,
  SkuProduct,
} from '../types/erp';

export const TBD_LABEL = '[TBD]';

export function formatTbd(value: number | string | null | undefined, suffix = ''): string {
  if (value === null || value === undefined || value === '') return TBD_LABEL;
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return TBD_LABEL;
    return `${value.toLocaleString('pl-PL')}${suffix}`;
  }
  return `${value}${suffix}`;
}

export function formatMoneyTbd(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return TBD_LABEL;
  return `${value.toFixed(2)} PLN`;
}

export function formatComponentPriceTbd(product: Pick<SkuProduct, 'rationComponentPricePln' | 'unitPricePln' | 'sourcePriceLabel'> | null | undefined): string {
  if (!product) return TBD_LABEL;
  const pln = product.rationComponentPricePln ?? product.unitPricePln;
  if (pln !== null && pln !== undefined && Number.isFinite(pln)) {
    return `${pln.toFixed(2)} PLN`;
  }
  if (product.sourcePriceLabel) {
    return `${product.sourcePriceLabel}*`;
  }
  return TBD_LABEL;
}

export function normalizeKey(input: string | null | undefined): string {
  if (!input) return '';
  return input
    .replace(/ł/g, 'l')
    .replace(/Ł/g, 'l')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function detectDuplicateGroups(products: SkuProduct[]): Map<string, string[]> {
  const bySku = new Map<string, string[]>();
  const byEan = new Map<string, string[]>();
  const byName = new Map<string, string[]>();
  const dupMap = new Map<string, Set<string>>();

  const addReason = (id: string, reason: string) => {
    if (!dupMap.has(id)) dupMap.set(id, new Set());
    dupMap.get(id)!.add(reason);
  };

  for (const p of products) {
    if (p.isArchived) continue;
    const skuKey = normalizeKey(p.sku);
    if (skuKey) {
      bySku.set(skuKey, [...(bySku.get(skuKey) ?? []), p.id]);
    }
    const eanKey = (p.ean ?? '').replace(/\D+/g, '');
    if (eanKey.length >= 8) {
      byEan.set(eanKey, [...(byEan.get(eanKey) ?? []), p.id]);
    }
    const nameKey = normalizeKey(p.name);
    if (nameKey.length >= 4) {
      byName.set(nameKey, [...(byName.get(nameKey) ?? []), p.id]);
    }
  }

  for (const [, ids] of bySku) {
    if (ids.length > 1) ids.forEach((id) => addReason(id, 'Duplikat SKU'));
  }
  for (const [, ids] of byEan) {
    if (ids.length > 1) ids.forEach((id) => addReason(id, 'Duplikat EAN/GTIN'));
  }
  for (const [, ids] of byName) {
    if (ids.length > 1) ids.forEach((id) => addReason(id, 'Podobna nazwa produktu'));
  }

  const out = new Map<string, string[]>();
  for (const [id, set] of dupMap) {
    out.set(id, Array.from(set));
  }
  return out;
}

export function evaluateProductQuality(
  product: SkuProduct,
  duplicateMap?: Map<string, string[]>
): QualityCheckResult {
  const issues: QualityCheckIssue[] = [];
  const isFood = product.kind === 'FOOD' || product.kind === 'RATION';

  const requiredChecks: { ok: boolean; label: string; field: string; isError?: boolean }[] = [
    { ok: Boolean(product.sku.trim()), label: 'Brak identyfikatora SKU', field: 'sku', isError: true },
    { ok: Boolean(product.name.trim()), label: 'Brak nazwy produktu', field: 'name', isError: true },
    { ok: product.packWeightG !== null && product.packWeightG > 0, label: 'Brak gramatury opakowania', field: 'packWeightG' },
    {
      ok: product.rationComponentPricePln !== null || product.unitPricePln !== null,
      label: product.sourcePriceLabel
        ? `Brak ceny w PLN (źródło: ${product.sourcePriceLabel})`
        : 'Brak aktualnej ceny',
      field: 'rationComponentPricePln',
    },
    { ok: Boolean(product.supplier?.trim() || product.manufacturer?.trim()), label: 'Brak dostawcy lub producenta', field: 'supplier' },
    { ok: Boolean(product.dataSource?.trim()), label: 'Brak źródła informacji', field: 'dataSource' },
  ];

  if (isFood) {
    requiredChecks.push(
      { ok: product.kcalPerPortion !== null || product.kcalPer100g !== null, label: 'Brak danych kalorycznych (kcal)', field: 'kcalPerPortion' },
      { ok: product.shelfLifeMonths !== null, label: 'Brak terminu przydatności (mies.)', field: 'shelfLifeMonths' },
    );
  }

  let filled = 0;
  for (const check of requiredChecks) {
    if (check.ok) {
      filled += 1;
    } else {
      issues.push({
        code: `MISSING_${check.field.toUpperCase()}`,
        severity: check.isError ? 'ERROR' : 'WARN',
        message: check.label,
        field: check.field,
      });
    }
  }

  // Negative value checks
  const numericFields: { val: number | null; name: string; field: string }[] = [
    { val: product.packWeightG, name: 'Gramatura opakowania', field: 'packWeightG' },
    { val: product.portionWeightG, name: 'Gramatura porcji', field: 'portionWeightG' },
    { val: product.kcalPer100g, name: 'kcal / 100g', field: 'kcalPer100g' },
    { val: product.kcalPerPortion, name: 'kcal / porcję', field: 'kcalPerPortion' },
    { val: product.proteinG, name: 'Białko', field: 'proteinG' },
    { val: product.fatG, name: 'Tłuszcze', field: 'fatG' },
    { val: product.carbsG, name: 'Węglowodany', field: 'carbsG' },
    { val: product.unitPricePln, name: 'Cena jednostkowa', field: 'unitPricePln' },
    { val: product.rationComponentPricePln, name: 'Cena w racji', field: 'rationComponentPricePln' },
    { val: product.shelfLifeMonths, name: 'Termin przydatności', field: 'shelfLifeMonths' },
  ];

  for (const nf of numericFields) {
    if (nf.val !== null && nf.val < 0) {
      issues.push({
        code: `NEG_${nf.field.toUpperCase()}`,
        severity: 'ERROR',
        message: `Ujemna wartość: ${nf.name}`,
        field: nf.field,
      });
    }
  }

  // Macro consistency check (4*protein + 9*fat + 4*carbs vs kcalPer100g)
  if (
    isFood &&
    product.proteinG !== null &&
    product.fatG !== null &&
    product.carbsG !== null &&
    product.kcalPer100g !== null &&
    product.kcalPer100g > 0
  ) {
    const est = product.proteinG * 4 + product.fatG * 9 + product.carbsG * 4;
    const diffPct = Math.abs(est - product.kcalPer100g) / product.kcalPer100g;
    if (diffPct > 0.25) {
      issues.push({
        code: 'KCAL_MACRO_MISMATCH',
        severity: 'WARN',
        message: `Niespójność kalorii z makro (szac. ${Math.round(est)} vs ${product.kcalPer100g} kcal/100g)`,
        field: 'kcalPer100g',
      });
    }
  }

  // Duplicate check
  const dupReasons = duplicateMap?.get(product.id);
  if (dupReasons && dupReasons.length > 0) {
    issues.push({
      code: 'DUPLICATE_SUSPECT',
      severity: 'WARN',
      message: `Podejrzenie duplikatu: ${dupReasons.join(', ')}`,
    });
  }

  // Shelf life minimum warning for food
  if (isFood && product.shelfLifeMonths !== null && product.shelfLifeMonths < 18) {
    issues.push({
      code: 'SHORT_SHELF_LIFE',
      severity: 'WARN',
      message: `Krótka trwałość (${product.shelfLifeMonths} mies. < 18 mies.)`,
      field: 'shelfLifeMonths',
    });
  }

  const completenessPercent = Math.round((filled / requiredChecks.length) * 100);
  const hasError = issues.some((i) => i.severity === 'ERROR');
  const hasWarn = issues.some((i) => i.severity === 'WARN');

  let status: QualityStatus;
  if (completenessPercent < 50) {
    status = 'GRAY';
  } else if (hasError || product.verificationStatus === 'REJECTED') {
    status = 'RED';
  } else if (hasWarn || product.verificationStatus !== 'VERIFIED') {
    status = 'YELLOW';
  } else {
    status = 'GREEN';
  }

  return { status, completenessPercent, issues };
}

export interface RationTotals {
  positionsCount: number;
  piecesCount: number;
  foodNetWeightG: number;
  totalWeightG: number;
  totalKcal: number;
  totalProteinG: number | null;
  totalFatG: number | null;
  totalCarbsG: number | null;
  ingredientsCostPln: number;
  packagingCostPln: number;
  assemblyCostPln: number;
  totalProductionCostPln: number;
  salePriceNetPln: number | null;
  marginPercent: number | null;
  markupPercent: number | null;
  minShelfLifeMonths: number | null;
  completenessPercent: number;
  missingPriceCount: number;
  missingWeightCount: number;
  missingKcalCount: number;
  missingShelfLifeCount: number;
  foreignCurrencyItems: { sku: string; name: string; label: string; quantity: number }[];
  categoryCounts: Partial<Record<RationIngredientCategory, number>>;
}

export function computeRationTotals(
  ration: RationRecord,
  productsById: Map<string, SkuProduct>
): RationTotals {
  let piecesCount = 0;
  let foodNetWeightG = 0;
  let totalWeightG = 0;
  let totalKcal = 0;
  let proteinSum = 0;
  let hasProtein = false;
  let fatSum = 0;
  let hasFat = false;
  let carbsSum = 0;
  let hasCarbs = false;
  let ingredientsCostPln = 0;
  let packagingItemsCostPln = 0;
  let minShelfLifeMonths: number | null = null;
  let missingPriceCount = 0;
  let missingWeightCount = 0;
  let missingKcalCount = 0;
  let missingShelfLifeCount = 0;
  let completeItems = 0;
  const foreignCurrencyItems: { sku: string; name: string; label: string; quantity: number }[] = [];
  const categoryCounts: Partial<Record<RationIngredientCategory, number>> = {};

  for (const item of ration.items) {
    piecesCount += item.quantity;
    categoryCounts[item.category] = (categoryCounts[item.category] ?? 0) + item.quantity;

    const p = productsById.get(item.productId);
    if (!p) {
      missingPriceCount += 1;
      missingWeightCount += 1;
      continue;
    }

    const isFood = p.kind === 'FOOD';
    const isPack = p.kind === 'PACKAGING' || item.category === '09_OPAKOWANIA';
    const weight = p.packWeightG;
    const price = p.rationComponentPricePln ?? p.unitPricePln;
    const kcal = p.kcalPerPortion ?? (p.kcalPer100g !== null && weight !== null ? (p.kcalPer100g * weight) / 100 : null);

    let itemOk = true;
    if (weight !== null) {
      totalWeightG += weight * item.quantity;
      if (isFood) foodNetWeightG += weight * item.quantity;
    } else {
      missingWeightCount += 1;
      itemOk = false;
    }

    if (price !== null) {
      if (isPack) packagingItemsCostPln += price * item.quantity;
      else ingredientsCostPln += price * item.quantity;
    } else {
      missingPriceCount += 1;
      if (p.sourcePriceLabel) {
        foreignCurrencyItems.push({
          sku: p.sku,
          name: p.name,
          label: p.sourcePriceLabel,
          quantity: item.quantity,
        });
      }
      itemOk = false;
    }

    if (isFood) {
      if (kcal !== null) {
        totalKcal += kcal * item.quantity;
      } else {
        missingKcalCount += 1;
        itemOk = false;
      }
      if (p.proteinG !== null) {
        proteinSum += (weight !== null ? (p.proteinG * weight) / 100 : p.proteinG) * item.quantity;
        hasProtein = true;
      }
      if (p.fatG !== null) {
        fatSum += (weight !== null ? (p.fatG * weight) / 100 : p.fatG) * item.quantity;
        hasFat = true;
      }
      if (p.carbsG !== null) {
        carbsSum += (weight !== null ? (p.carbsG * weight) / 100 : p.carbsG) * item.quantity;
        hasCarbs = true;
      }
      if (p.shelfLifeMonths !== null) {
        if (minShelfLifeMonths === null || p.shelfLifeMonths < minShelfLifeMonths) {
          minShelfLifeMonths = p.shelfLifeMonths;
        }
      } else {
        missingShelfLifeCount += 1;
        itemOk = false;
      }
    }

    if (itemOk) completeItems += 1;
  }

  const packagingCostPln = (ration.packagingCostPln ?? 0) + packagingItemsCostPln;
  const assemblyCostPln = ration.assemblyCostPln ?? 0;
  const totalProductionCostPln = ingredientsCostPln + packagingCostPln + assemblyCostPln;

  const salePriceNetPln = ration.salePriceNetPln;
  const marginPercent =
    salePriceNetPln !== null && salePriceNetPln > 0
      ? ((salePriceNetPln - totalProductionCostPln) / salePriceNetPln) * 100
      : null;
  const markupPercent =
    salePriceNetPln !== null && totalProductionCostPln > 0
      ? ((salePriceNetPln - totalProductionCostPln) / totalProductionCostPln) * 100
      : null;

  const completenessPercent =
    ration.items.length === 0 ? 0 : Math.round((completeItems / ration.items.length) * 100);

  return {
    positionsCount: ration.items.length,
    piecesCount,
    foodNetWeightG: Math.round(foodNetWeightG),
    totalWeightG: Math.round(totalWeightG),
    totalKcal: Math.round(totalKcal),
    totalProteinG: hasProtein ? Math.round(proteinSum * 10) / 10 : null,
    totalFatG: hasFat ? Math.round(fatSum * 10) / 10 : null,
    totalCarbsG: hasCarbs ? Math.round(carbsSum * 10) / 10 : null,
    ingredientsCostPln: Math.round(ingredientsCostPln * 100) / 100,
    packagingCostPln: Math.round(packagingCostPln * 100) / 100,
    assemblyCostPln: Math.round(assemblyCostPln * 100) / 100,
    totalProductionCostPln: Math.round(totalProductionCostPln * 100) / 100,
    salePriceNetPln,
    marginPercent: marginPercent !== null ? Math.round(marginPercent * 10) / 10 : null,
    markupPercent: markupPercent !== null ? Math.round(markupPercent * 10) / 10 : null,
    minShelfLifeMonths,
    completenessPercent,
    missingPriceCount,
    missingWeightCount,
    missingKcalCount,
    missingShelfLifeCount,
    foreignCurrencyItems,
    categoryCounts,
  };
}

export function evaluateRationQa(
  ration: RationRecord,
  totals: RationTotals,
  productsById: Map<string, SkuProduct>
): QualityCheckResult {
  const issues: QualityCheckIssue[] = [];
  const rules = ration.rules;

  if (ration.items.length === 0) {
    return {
      status: 'GRAY',
      completenessPercent: 0,
      issues: [{ code: 'EMPTY', severity: 'ERROR', message: 'Brak pozycji w składzie racji.' }],
    };
  }

  if (totals.positionsCount < rules.minPositions) {
    issues.push({
      code: 'MIN_POSITIONS',
      severity: 'ERROR',
      message: `Liczba pozycji (${totals.positionsCount}) poniżej minimum (${rules.minPositions}).`,
    });
  }

  if (rules.minKcal !== null && totals.totalKcal < rules.minKcal) {
    issues.push({
      code: 'MIN_KCAL',
      severity: 'ERROR',
      message: `Kaloryczność (${totals.totalKcal} kcal) poniżej wymogu (${rules.minKcal} kcal).`,
    });
  }

  if (rules.maxWeightG !== null && totals.totalWeightG > rules.maxWeightG) {
    issues.push({
      code: 'MAX_WEIGHT',
      severity: 'WARN',
      message: `Masa całkowita (${totals.totalWeightG} g) przekracza cel (${rules.maxWeightG} g).`,
    });
  }

  if (totals.minShelfLifeMonths !== null && totals.minShelfLifeMonths < rules.minShelfLifeMonths) {
    issues.push({
      code: 'MIN_SHELF_LIFE',
      severity: 'ERROR',
      message: `Najkrótsza trwałość (${totals.minShelfLifeMonths} mies.) poniżej wymogu (${rules.minShelfLifeMonths} mies.).`,
    });
  } else if (totals.missingShelfLifeCount > 0) {
    issues.push({
      code: 'MISSING_SHELF_LIFE',
      severity: 'WARN',
      message: `Brak danych trwałości dla ${totals.missingShelfLifeCount} pozycji spożywczych.`,
    });
  }

  const mainDishCount = totals.categoryCounts['01_DANIA_GLOWNE'] ?? 0;
  if (rules.minMainDishes > 0 && mainDishCount < rules.minMainDishes) {
    issues.push({
      code: 'MIN_MAIN_DISHES',
      severity: 'ERROR',
      message: `Liczba dań głównych (${mainDishCount}) poniżej wymogu (${rules.minMainDishes}).`,
    });
  }

  if (rules.requireFrh) {
    const hasFrh = ration.items.some((item) => {
      const p = productsById.get(item.productId);
      const txt = `${p?.name ?? ''} ${p?.sku ?? ''}`.toLowerCase();
      return item.category === '08_PODGRZEWACZE' || txt.includes('frh') || txt.includes('podgrzewacz');
    });
    if (!hasFrh) {
      issues.push({
        code: 'MISSING_FRH',
        severity: 'ERROR',
        message: 'Brak wymaganego podgrzewacza bezpłomieniowego FRH.',
      });
    }
  }

  if (rules.requireBreakfastAndLunch) {
    const hasBreakfast = ration.items.some((i) => productsById.get(i.productId)?.mealSlot === 'BREAKFAST');
    const hasLunch = ration.items.some((i) => {
      const p = productsById.get(i.productId);
      return p?.mealSlot === 'LUNCH' || i.category === '01_DANIA_GLOWNE';
    });
    if (!hasBreakfast || !hasLunch) {
      issues.push({
        code: 'MEAL_SLOTS',
        severity: 'WARN',
        message: `Brak oznaczenia posiłków: ${!hasBreakfast ? 'śniadanie ' : ''}${!hasLunch ? 'obiad' : ''}`.trim(),
      });
    }
  }

  if (rules.requireUtilityAccessory) {
    const hasAcc = (totals.categoryCounts['07_AKCESORIA'] ?? 0) + (totals.categoryCounts['10_DODATKI_GADZETY'] ?? 0) > 0;
    if (!hasAcc) {
      issues.push({
        code: 'MISSING_ACCESSORY',
        severity: 'ERROR',
        message: 'Brak wymaganego dodatku użytkowego / akcesorium.',
      });
    }
  }

  for (const cat of rules.requiredCategories) {
    if ((totals.categoryCounts[cat] ?? 0) === 0) {
      issues.push({
        code: `MISSING_CAT_${cat}`,
        severity: 'WARN',
        message: `Brak wymaganej kategorii: ${cat}`,
      });
    }
  }

  if (totals.missingPriceCount > 0) {
    issues.push({
      code: 'MISSING_PRICE',
      severity: 'WARN',
      message: `Brak ceny dla ${totals.missingPriceCount} pozycji w racji.`,
    });
  }

  if (totals.missingKcalCount > 0) {
    issues.push({
      code: 'MISSING_KCAL',
      severity: 'WARN',
      message: `Brak kaloryczności dla ${totals.missingKcalCount} pozycji spożywczych.`,
    });
  }

  const hasError = issues.some((i) => i.severity === 'ERROR');
  const hasWarn = issues.some((i) => i.severity === 'WARN');

  let status: QualityStatus;
  if (totals.completenessPercent < 40) status = 'GRAY';
  else if (hasError) status = 'RED';
  else if (hasWarn) status = 'YELLOW';
  else status = 'GREEN';

  return {
    status,
    completenessPercent: totals.completenessPercent,
    issues,
  };
}

export interface ProductionCalcParams {
  batchSize: number;
  packagingPerUnitPln: number;
  laborPerUnitPln: number;
  transportTotalPln: number;
  wastePercent: number;
  salePriceNetPln: number;
  vatPercent: number;
}

export interface ProductionLineRow {
  productId: string;
  sku: string;
  name: string;
  qtyPerRation: number;
  requiredQty: number;
  moq: number;
  purchaseQty: number;
  surplusQty: number;
  unitCostPln: number | null;
  consumptionCostPln: number | null;
  purchaseCashOutflowPln: number | null;
}

export interface ProductionCalcResult {
  lines: ProductionLineRow[];
  totalConsumptionIngredientsPln: number;
  totalPurchaseIngredientsPln: number;
  packagingTotalPln: number;
  laborTotalPln: number;
  transportTotalPln: number;
  wasteCostPln: number;
  totalProductionCostNetPln: number;
  totalCashOutflowNetPln: number;
  unitCostNetPln: number;
  unitCashOutflowNetPln: number;
  revenueNetPln: number;
  revenueGrossPln: number;
  profitNetPln: number;
  marginPercent: number | null;
  markupPercent: number | null;
  missingPricesCount: number;
}

export function calculateProductionRun(
  ration: RationRecord,
  productsById: Map<string, SkuProduct>,
  params: ProductionCalcParams
): ProductionCalcResult {
  const n = Math.max(1, Math.round(params.batchSize));
  const wasteMultiplier = 1 + Math.max(0, params.wastePercent) / 100;
  let totalConsumptionIngredientsPln = 0;
  let totalPurchaseIngredientsPln = 0;
  let missingPricesCount = 0;

  const lines: ProductionLineRow[] = ration.items.map((item) => {
    const p = productsById.get(item.productId);
    const unitCost = p ? (p.rationComponentPricePln ?? p.unitPricePln) : null;
    const rawRequired = item.quantity * n * wasteMultiplier;
    const requiredQty = Math.ceil(rawRequired);
    const moq = p?.moq && p.moq > 0 ? p.moq : 1;
    const packs = Math.ceil(requiredQty / moq);
    const purchaseQty = packs * moq;
    const surplusQty = purchaseQty - requiredQty;

    let consumptionCostPln: number | null = null;
    let purchaseCashOutflowPln: number | null = null;

    if (unitCost !== null) {
      consumptionCostPln = Math.round(item.quantity * n * unitCost * 100) / 100;
      purchaseCashOutflowPln = Math.round(purchaseQty * unitCost * 100) / 100;
      totalConsumptionIngredientsPln += consumptionCostPln;
      totalPurchaseIngredientsPln += purchaseCashOutflowPln;
    } else {
      missingPricesCount += 1;
    }

    return {
      productId: item.productId,
      sku: p?.sku ?? item.productId,
      name: p?.name ?? '[Brak produktu]',
      qtyPerRation: item.quantity,
      requiredQty,
      moq,
      purchaseQty,
      surplusQty,
      unitCostPln: unitCost,
      consumptionCostPln,
      purchaseCashOutflowPln,
    };
  });

  const packagingTotalPln = Math.round(params.packagingPerUnitPln * n * 100) / 100;
  const laborTotalPln = Math.round(params.laborPerUnitPln * n * 100) / 100;
  const transportTotalPln = Math.round(params.transportTotalPln * 100) / 100;
  const wasteCostPln = Math.round(totalConsumptionIngredientsPln * (Math.max(0, params.wastePercent) / 100) * 100) / 100;

  const totalProductionCostNetPln = Math.round(
    (totalConsumptionIngredientsPln + wasteCostPln + packagingTotalPln + laborTotalPln + transportTotalPln) * 100
  ) / 100;
  const totalCashOutflowNetPln = Math.round(
    (totalPurchaseIngredientsPln + packagingTotalPln + laborTotalPln + transportTotalPln) * 100
  ) / 100;

  const unitCostNetPln = Math.round((totalProductionCostNetPln / n) * 100) / 100;
  const unitCashOutflowNetPln = Math.round((totalCashOutflowNetPln / n) * 100) / 100;
  const revenueNetPln = Math.round(params.salePriceNetPln * n * 100) / 100;
  const revenueGrossPln = Math.round(revenueNetPln * (1 + params.vatPercent / 100) * 100) / 100;
  const profitNetPln = Math.round((revenueNetPln - totalProductionCostNetPln) * 100) / 100;

  const marginPercent =
    revenueNetPln > 0 ? Math.round(((revenueNetPln - totalProductionCostNetPln) / revenueNetPln) * 1000) / 10 : null;
  const markupPercent =
    totalProductionCostNetPln > 0
      ? Math.round(((revenueNetPln - totalProductionCostNetPln) / totalProductionCostNetPln) * 1000) / 10
      : null;

  return {
    lines,
    totalConsumptionIngredientsPln: Math.round(totalConsumptionIngredientsPln * 100) / 100,
    totalPurchaseIngredientsPln: Math.round(totalPurchaseIngredientsPln * 100) / 100,
    packagingTotalPln,
    laborTotalPln,
    transportTotalPln,
    wasteCostPln,
    totalProductionCostNetPln,
    totalCashOutflowNetPln,
    unitCostNetPln,
    unitCashOutflowNetPln,
    revenueNetPln,
    revenueGrossPln,
    profitNetPln,
    marginPercent,
    markupPercent,
    missingPricesCount,
  };
}

export type RationOptimizerStrategy =
  | 'BALANCED'
  | 'LOW_COST'
  | 'LOW_WEIGHT'
  | 'HIGH_KCAL_PER_PLN';

export type RationMenuSlot =
  | 'BREAKFAST'
  | 'MAIN_DISH'
  | 'BREAD_BISCUITS'
  | 'SPREAD'
  | 'DRINK'
  | 'SNACK'
  | 'SEASONING'
  | 'FRH'
  | 'ACCESSORY'
  | 'PACKAGING'
  | 'OTHER';

export interface RationOptimizerParams {
  targetKcal: number;
  maxWeightG: number;
  maxCostPln: number;
  minMainDishes: number;
  requireFrh: boolean;
  requireAccessory: boolean;
  requirePackaging: boolean;
  minShelfLifeMonths: number;
  strategy: RationOptimizerStrategy;
  excludedProductIds?: string[];
  lockedProductIds?: string[];
}

export interface RationOptimizerProposedItem {
  productId: string;
  sku: string;
  name: string;
  category: RationIngredientCategory;
  menuSlot: RationMenuSlot;
  quantity: number;
  unitWeightG: number | null;
  unitKcal: number | null;
  unitPricePln: number | null;
  reason: string;
  locked?: boolean;
}

export interface RationOptimizerMacroSummary {
  proteinG: number | null;
  fatG: number | null;
  carbsG: number | null;
  proteinPct: number;
  fatPct: number;
  carbsPct: number;
  coveredFoodCount: number;
  totalFoodCount: number;
}

export interface RationOptimizerResult {
  strategy: RationOptimizerStrategy;
  label: string;
  items: RationOptimizerProposedItem[];
  totals: RationTotals;
  qa: QualityCheckResult;
  macro: RationOptimizerMacroSummary;
  warnings: string[];
  meetsKcal: boolean;
  meetsWeight: boolean;
  meetsBudget: boolean;
  fitScore: number;
}

export const OPTIMIZER_STRATEGY_LABELS: Record<RationOptimizerStrategy, string> = {
  BALANCED: 'Zbalansowane menu',
  LOW_COST: 'Najniższy koszt',
  LOW_WEIGHT: 'Najniższa masa',
  HIGH_KCAL_PER_PLN: 'Maks. kcal / PLN',
};

export const MENU_SLOT_LABELS: Record<RationMenuSlot, string> = {
  BREAKFAST: 'Śniadanie',
  MAIN_DISH: 'Danie główne',
  BREAD_BISCUITS: 'Pieczywo / herbatniki',
  SPREAD: 'Smarowidło',
  DRINK: 'Napój',
  SNACK: 'Przekąska',
  SEASONING: 'Olej / przyprawa',
  FRH: 'Podgrzewacz FRH',
  ACCESSORY: 'Akcesorium',
  PACKAGING: 'Opakowanie',
  OTHER: 'Dodatek',
};

function getEffectiveKcal(p: SkuProduct): number | null {
  if (p.kcalPerPortion !== null && Number.isFinite(p.kcalPerPortion) && p.kcalPerPortion > 0) {
    return p.kcalPerPortion;
  }
  if (
    p.kcalPer100g !== null &&
    Number.isFinite(p.kcalPer100g) &&
    p.packWeightG !== null &&
    p.packWeightG > 0
  ) {
    return (p.kcalPer100g * p.packWeightG) / 100;
  }
  return null;
}

function getEffectivePrice(p: SkuProduct): number | null {
  const val = p.rationComponentPricePln ?? p.unitPricePln;
  return val !== null && Number.isFinite(val) && val > 0 ? val : null;
}

/**
 * Classifies a SKU into its true menu role even when cached localStorage items carry legacy Airtable category tags.
 */
export function inferEffectiveMenuSlot(p: SkuProduct): RationMenuSlot {
  const txt = `${p.name} ${p.subcategory ?? ''} ${p.category ?? ''} ${p.sku}`.toLowerCase();

  if (p.rationCategory === '08_PODGRZEWACZE' || txt.includes('podgrzewacz') || txt.includes('frh')) {
    return 'FRH';
  }
  if (p.rationCategory === '09_OPAKOWANIA' || p.kind === 'PACKAGING') {
    return 'PACKAGING';
  }
  if (p.kind === 'NON_FOOD' || p.rationCategory === '07_AKCESORIA' || txt.includes('łyżka') || txt.includes('chusteczk') || txt.includes('aquatabs') || txt.includes('woreczek') || txt.includes('opaska') || txt.includes('naszywka')) {
    return 'ACCESSORY';
  }
  if (txt.includes('guma do żucia') || p.rationCategory === '10_DODATKI_GADZETY') {
    return 'OTHER';
  }
  if (txt.includes('herbatnik') || txt.includes('panzerplatten') || txt.includes('pieczywo') || txt.includes('krakers') || p.rationCategory === '02_PIECZYWO_HERBATNIKI') {
    return 'BREAD_BISCUITS';
  }
  if (txt.includes('owsiank') || txt.includes('musli') || txt.includes('granola') || (p.mealSlot === 'BREAKFAST' && !txt.includes('mleko') && !txt.includes('miód'))) {
    return 'BREAKFAST';
  }
  if (txt.includes('oliwa') || txt.includes('olej') || txt.includes('sriracha') || txt.includes('sos ') || txt.includes('sól i pieprz') || txt.includes('przypraw')) {
    return 'SEASONING';
  }
  if (txt.includes('dżem') || txt.includes('miód') || txt.includes('pasztet') || txt.includes('masło') || txt.includes('krem orzech') || p.rationCategory === '03_SMAROWIDLA') {
    return 'SPREAD';
  }
  if (txt.includes('kawa') || txt.includes('herbata') || txt.includes('isotonic') || txt.includes('izotonik') || txt.includes('mleko')) {
    return 'DRINK';
  }
  if (
    txt.includes('beef jerky') ||
    txt.includes('suszona wołowin') ||
    txt.includes('baton') ||
    txt.includes('orzech') ||
    txt.includes('edamame') ||
    txt.includes('czekolad') ||
    txt.includes('lody') ||
    txt.includes('przekąsk')
  ) {
    return 'SNACK';
  }
  if (
    txt.includes('tikka') ||
    txt.includes('gulasz') ||
    txt.includes('chili') ||
    txt.includes('wieprzowin') ||
    txt.includes('kurczak') ||
    txt.includes('danie gotowe') ||
    txt.includes('liofilizat') ||
    (p.rationCategory === '01_DANIA_GLOWNE' && (p.packWeightG ?? 0) >= 100)
  ) {
    return 'MAIN_DISH';
  }
  if (p.rationCategory === '05_PRZEKASKI') return 'SNACK';
  if (p.rationCategory === '04_NAPOJE') return 'DRINK';
  if (p.rationCategory === '06_OLEJE_PRZYPRAWY') return 'SEASONING';
  return 'OTHER';
}

function slotToRationCategory(slot: RationMenuSlot, fallback: RationIngredientCategory): RationIngredientCategory {
  switch (slot) {
    case 'MAIN_DISH':
      return '01_DANIA_GLOWNE';
    case 'BREAKFAST':
      return '01_DANIA_GLOWNE';
    case 'BREAD_BISCUITS':
      return '02_PIECZYWO_HERBATNIKI';
    case 'SPREAD':
      return '03_SMAROWIDLA';
    case 'DRINK':
      return '04_NAPOJE';
    case 'SNACK':
      return '05_PRZEKASKI';
    case 'SEASONING':
      return '06_OLEJE_PRZYPRAWY';
    case 'ACCESSORY':
      return '07_AKCESORIA';
    case 'FRH':
      return '08_PODGRZEWACZE';
    case 'PACKAGING':
      return '09_OPAKOWANIA';
    case 'OTHER':
    default:
      return fallback;
  }
}

function scoreProductForOptimizer(
  p: SkuProduct,
  strategy: RationOptimizerStrategy,
  minShelfLifeMonths: number
): number {
  const kcal = getEffectiveKcal(p) ?? 0;
  const price = getEffectivePrice(p);
  const weight = p.packWeightG ?? 0;
  const hasPrice = price !== null;
  const hasWeight = weight > 0;
  const kcalPerPln = hasPrice && kcal > 0 ? kcal / (price as number) : 0;
  const kcalPer100g = hasWeight && kcal > 0 ? (kcal / weight) * 100 : 0;
  const hasMacros = p.proteinG !== null || p.fatG !== null || p.carbsG !== null;

  let score = 0;
  if (strategy === 'LOW_COST') {
    score = hasPrice ? 220 - (price as number) * 6 + kcalPerPln * 1.4 : 5;
  } else if (strategy === 'LOW_WEIGHT') {
    score = hasWeight ? kcalPer100g * 0.85 - weight * 0.14 + (hasPrice ? 20 : 0) : 5;
  } else if (strategy === 'HIGH_KCAL_PER_PLN') {
    score = hasPrice ? kcalPerPln * 3.0 + kcal * 0.04 : kcal * 0.01;
  } else {
    // BALANCED: strong energy-per-PLN value + macro completeness + protein balance
    const proteinBonus = p.proteinG !== null ? Math.min(35, p.proteinG * 1.1) : 0;
    score =
      kcalPerPln * 2.1 +
      kcalPer100g * 0.1 +
      proteinBonus +
      (hasPrice ? 25 : 0) +
      (kcal > 0 ? 15 : 0) +
      (hasMacros ? 18 : 0);
  }

  if (p.verificationStatus === 'VERIFIED') score += 15;
  if (p.shelfLifeMonths !== null && p.shelfLifeMonths >= minShelfLifeMonths) score += 12;
  if (!hasPrice && p.kind === 'FOOD') score -= 25;
  return score;
}

export function proposeOptimizedRation(
  baseRation: RationRecord,
  allProducts: SkuProduct[],
  params: RationOptimizerParams
): RationOptimizerResult {
  const productsById = new Map(allProducts.map((p) => [p.id, p]));
  const excludedSet = new Set(params.excludedProductIds ?? []);
  const lockedSet = new Set(params.lockedProductIds ?? []);
  const available = allProducts.filter(
    (p) => !p.isArchived && p.kind !== 'RATION' && !excludedSet.has(p.id)
  );
  const warnings: string[] = [];

  const chosen = new Map<
    string,
    {
      product: SkuProduct;
      category: RationIngredientCategory;
      menuSlot: RationMenuSlot;
      quantity: number;
      reason: string;
      locked: boolean;
    }
  >();

  let runningKcal = 0;
  let runningWeightG = 0;
  let runningCostPln = (baseRation.packagingCostPln ?? 0) + (baseRation.assemblyCostPln ?? 0);

  const canFit = (p: SkuProduct, qty = 1, allowSoftBudget = false): boolean => {
    const w = (p.packWeightG ?? 0) * qty;
    const c = (getEffectivePrice(p) ?? 0) * qty;
    const weightOk = params.maxWeightG <= 0 || runningWeightG + w <= params.maxWeightG;
    const costOk = allowSoftBudget || params.maxCostPln <= 0 || runningCostPln + c <= params.maxCostPln;
    return weightOk && costOk;
  };

  const addCandidate = (
    p: SkuProduct,
    menuSlot: RationMenuSlot,
    reason: string,
    qty = 1,
    allowIncrement = false,
    locked = false
  ): boolean => {
    const kcal = getEffectiveKcal(p) ?? 0;
    const weight = p.packWeightG ?? 0;
    const price = getEffectivePrice(p) ?? 0;
    const existing = chosen.get(p.id);
    if (existing) {
      if (!allowIncrement) return false;
      existing.quantity += qty;
    } else {
      chosen.set(p.id, {
        product: p,
        category: slotToRationCategory(menuSlot, p.rationCategory),
        menuSlot,
        quantity: qty,
        reason,
        locked,
      });
    }
    if (p.kind === 'FOOD') runningKcal += kcal * qty;
    runningWeightG += weight * qty;
    runningCostPln += price * qty;
    return true;
  };

  const withSlots = available.map((p) => ({ product: p, slot: inferEffectiveMenuSlot(p) }));
  const pickFromSlot = (slot: RationMenuSlot) =>
    withSlots
      .filter((x) => x.slot === slot && !chosen.has(x.product.id))
      .map((x) => x.product)
      .sort(
        (a, b) =>
          scoreProductForOptimizer(b, params.strategy, params.minShelfLifeMonths) -
          scoreProductForOptimizer(a, params.strategy, params.minShelfLifeMonths)
      );

  // 0. Locked items kept first
  for (const id of lockedSet) {
    const p = productsById.get(id);
    if (p && !p.isArchived && !excludedSet.has(p.id)) {
      addCandidate(p, inferEffectiveMenuSlot(p), 'Zablokowana pozycja użytkownika', 1, false, true);
    }
  }

  // 1. Required hot main dishes (actual meals, never milk powder or condiments)
  const mainPool = pickFromSlot('MAIN_DISH');
  const alreadyMains = Array.from(chosen.values()).filter((x) => x.menuSlot === 'MAIN_DISH').length;
  const desiredMains = Math.max(0, Math.min(3, Math.round(params.minMainDishes)));
  let addedMains = alreadyMains;
  for (const dish of mainPool) {
    if (addedMains >= desiredMains) break;
    if (canFit(dish, 1, addedMains === 0)) {
      addCandidate(dish, 'MAIN_DISH', `Danie główne (${addedMains + 1}/${desiredMains})`, 1);
      addedMains += 1;
    }
  }
  if (desiredMains > 0 && addedMains < desiredMains) {
    const fallbackDish = mainPool.find((d) => !chosen.has(d.id));
    if (fallbackDish && addedMains === 0) {
      addCandidate(fallbackDish, 'MAIN_DISH', 'Danie główne (wymóg minimalny)', 1);
      addedMains += 1;
    }
    if (addedMains < desiredMains) {
      warnings.push(`W zadanych limitach udało się dobrać ${addedMains}/${desiredMains} dań głównych.`);
    }
  }

  // 2. Structural non-food essentials
  if (params.requireFrh && !Array.from(chosen.values()).some((x) => x.menuSlot === 'FRH')) {
    const frh = pickFromSlot('FRH')[0];
    if (frh) addCandidate(frh, 'FRH', 'Podgrzewacz bezpłomieniowy FRH', 1);
    else warnings.push('Brak podgrzewacza FRH w aktywnym katalogu SKU.');
  }
  if (params.requireAccessory && !Array.from(chosen.values()).some((x) => x.menuSlot === 'ACCESSORY')) {
    const acc = pickFromSlot('ACCESSORY').find((p) => canFit(p, 1, false)) ?? pickFromSlot('ACCESSORY')[0];
    if (acc) addCandidate(acc, 'ACCESSORY', 'Akcesorium użytkowe', 1);
    else warnings.push('Brak akcesorium użytkowego w katalogu SKU.');
  }
  if (params.requirePackaging && !Array.from(chosen.values()).some((x) => x.menuSlot === 'PACKAGING')) {
    const pack = pickFromSlot('PACKAGING')[0];
    if (pack) addCandidate(pack, 'PACKAGING', 'Opakowanie zbiorcze', 1);
    else warnings.push('Brak pozycji opakowania w katalogu SKU — dolicz koszt opakowania ręcznie.');
  }

  // 3. Balanced menu blueprint pass: breakfast + bread/biscuits + spread + drink + snack + seasoning
  const menuSlots: { slot: RationMenuSlot; reason: string }[] = [
    { slot: 'BREAKFAST', reason: 'Śniadanie (baza poranna)' },
    { slot: 'BREAD_BISCUITS', reason: 'Pieczywo / herbatniki (węglowodany)' },
    { slot: 'SPREAD', reason: 'Smarowidło do pieczywa' },
    { slot: 'DRINK', reason: 'Napój / nawodnienie' },
    { slot: 'SNACK', reason: 'Przekąska energetyczna (tłuszcze / białko)' },
    { slot: 'SEASONING', reason: 'Przyprawa / olej' },
  ];

  const hardSlotCeiling = params.targetKcal > 0 ? params.targetKcal * 1.12 : Infinity;
  for (const { slot, reason } of menuSlots) {
    if (Array.from(chosen.values()).some((x) => x.menuSlot === slot)) continue;
    const candidates = pickFromSlot(slot).filter((p) => canFit(p, 1, false));
    if (candidates.length === 0) continue;
    // Avoid blowing past target kcal (e.g. picking 665 kcal walnuts when only 150 kcal remain)
    const withinKcal = candidates.filter((p) => {
      if (p.kind !== 'FOOD') return true;
      const k = getEffectiveKcal(p) ?? 0;
      return runningKcal + k <= hardSlotCeiling;
    });
    const pick =
      withinKcal[0] ??
      (slot === 'SNACK' || slot === 'SPREAD' || slot === 'SEASONING'
        ? undefined
        : [...candidates].sort((a, b) => (getEffectiveKcal(a) ?? 0) - (getEffectiveKcal(b) ?? 0))[0]);
    if (pick) addCandidate(pick, slot, reason, 1);
  }

  // Add second drink (coffee/tea or isotonic) for richer hydration if budget & kcal allow
  if (params.targetKcal >= 1800) {
    const extraDrink = pickFromSlot('DRINK').find((p) => {
      if (!canFit(p, 1, false)) return false;
      const k = p.kind === 'FOOD' ? getEffectiveKcal(p) ?? 0 : 0;
      return runningKcal + k <= hardSlotCeiling;
    });
    if (extraDrink) addCandidate(extraDrink, 'DRINK', 'Drugi napój / uzupełnienie nawodnienia', 1);
  }

  // 4. Close calorie gap accurately without wildly overshooting target kcal
  const softCeiling = params.targetKcal > 0 ? params.targetKcal * 1.15 : Infinity;
  let guard = 0;
  while (params.targetKcal > 0 && runningKcal < params.targetKcal && guard < 30) {
    guard += 1;
    const remainingKcal = params.targetKcal - runningKcal;
    const refillPool = withSlots
      .filter((x) => {
        const p = x.product;
        if (p.kind !== 'FOOD') return false;
        const k = getEffectiveKcal(p);
        if (!k || k <= 0) return false;
        if (!['SNACK', 'BREAD_BISCUITS', 'BREAKFAST', 'MAIN_DISH', 'SEASONING', 'SPREAD'].includes(x.slot)) return false;
        const currentQty = chosen.get(p.id)?.quantity ?? 0;
        if (currentQty >= 2) return false;
        if (x.slot === 'MAIN_DISH' && currentQty >= 1) return false;
        if (!canFit(p, 1, false)) return false;
        return runningKcal + k <= softCeiling || remainingKcal > 250;
      })
      .sort((a, b) => {
        const ka = getEffectiveKcal(a.product) ?? 0;
        const kb = getEffectiveKcal(b.product) ?? 0;
        const da = Math.abs(remainingKcal - ka);
        const db = Math.abs(remainingKcal - kb);
        // Prefer distinct SKUs first, then closest gap fit blended with strategy score
        const dupPenaltyA = chosen.has(a.product.id) ? 200 : 0;
        const dupPenaltyB = chosen.has(b.product.id) ? 200 : 0;
        const sa = scoreProductForOptimizer(a.product, params.strategy, params.minShelfLifeMonths);
        const sb = scoreProductForOptimizer(b.product, params.strategy, params.minShelfLifeMonths);
        return da + dupPenaltyA - sa * 0.45 - (db + dupPenaltyB - sb * 0.45);
      });

    const best = refillPool[0];
    if (!best) break;
    const addedKcal = Math.round(getEffectiveKcal(best.product) ?? 0);
    addCandidate(
      best.product,
      best.slot,
      `Uzupełnienie bilansu kcal (+${addedKcal} kcal)`,
      1,
      true
    );
  }

  const slotOrder: RationMenuSlot[] = [
    'BREAKFAST',
    'MAIN_DISH',
    'BREAD_BISCUITS',
    'SPREAD',
    'SNACK',
    'DRINK',
    'SEASONING',
    'FRH',
    'ACCESSORY',
    'PACKAGING',
    'OTHER',
  ];

  const items: RationOptimizerProposedItem[] = Array.from(chosen.values())
    .sort((a, b) => slotOrder.indexOf(a.menuSlot) - slotOrder.indexOf(b.menuSlot))
    .map((entry) => ({
      productId: entry.product.id,
      sku: entry.product.sku,
      name: entry.product.name,
      category: entry.category,
      menuSlot: entry.menuSlot,
      quantity: entry.quantity,
      unitWeightG: entry.product.packWeightG,
      unitKcal: getEffectiveKcal(entry.product) !== null ? Math.round(getEffectiveKcal(entry.product) as number) : null,
      unitPricePln: getEffectivePrice(entry.product),
      reason: entry.reason,
      locked: entry.locked,
    }));

  const draftRation: RationRecord = {
    ...baseRation,
    items: items.map((it, idx) => ({
      id: `opt-${idx}`,
      productId: it.productId,
      category: it.category,
      quantity: it.quantity,
    })),
  };

  const totals = computeRationTotals(draftRation, productsById);
  const qa = evaluateRationQa(draftRation, totals, productsById);

  // Macro breakdown coverage
  const foodItems = items.filter((it) => productsById.get(it.productId)?.kind === 'FOOD');
  const coveredFoodCount = foodItems.filter((it) => {
    const p = productsById.get(it.productId);
    return p && (p.proteinG !== null || p.fatG !== null || p.carbsG !== null);
  }).length;
  const pKcal = (totals.totalProteinG ?? 0) * 4;
  const fKcal = (totals.totalFatG ?? 0) * 9;
  const cKcal = (totals.totalCarbsG ?? 0) * 4;
  const macroSum = pKcal + fKcal + cKcal;
  const proteinPct = macroSum > 0 ? Math.round((pKcal / macroSum) * 100) : 0;
  const fatPct = macroSum > 0 ? Math.round((fKcal / macroSum) * 100) : 0;
  const carbsPct = macroSum > 0 ? Math.max(0, 100 - proteinPct - fatPct) : 0;

  const meetsKcal = params.targetKcal <= 0 || totals.totalKcal >= params.targetKcal * 0.92;
  const meetsWeight = params.maxWeightG <= 0 || totals.totalWeightG <= params.maxWeightG;
  const meetsBudget = params.maxCostPln <= 0 || totals.totalProductionCostPln <= params.maxCostPln;

  if (!meetsKcal) {
    warnings.push(
      `Nie udało się osiągnąć celu ${params.targetKcal} kcal w zadanych limitach (uzyskano ${totals.totalKcal} kcal).`
    );
  }
  if (!meetsWeight) {
    warnings.push(
      `Propozycja przekracza limit masy (${totals.totalWeightG} g > ${params.maxWeightG} g).`
    );
  }
  if (!meetsBudget) {
    warnings.push(
      `Propozycja przekracza budżet (${totals.totalProductionCostPln.toFixed(2)} PLN > ${params.maxCostPln.toFixed(2)} PLN).`
    );
  }
  if (totals.missingPriceCount > 0) {
    warnings.push(
      `${totals.missingPriceCount} pozycji w menu nie ma jeszcze ceny PLN w katalogu ([TBD]) — koszt jest niepełny.`
    );
  }

  // Fit score (0-100): kcal match (35) + weight (20) + budget (20) + diversity (15) + mains (10)
  const kcalRatio = params.targetKcal > 0 ? Math.abs(totals.totalKcal - params.targetKcal) / params.targetKcal : 0;
  const kcalPts = Math.max(0, Math.round(35 * (1 - Math.min(1, kcalRatio * 1.5))));
  const weightPts = meetsWeight ? 20 : Math.max(0, 20 - Math.round(((totals.totalWeightG - params.maxWeightG) / Math.max(1, params.maxWeightG)) * 40));
  const budgetPts = meetsBudget ? 20 : Math.max(0, 20 - Math.round(((totals.totalProductionCostPln - params.maxCostPln) / Math.max(1, params.maxCostPln)) * 40));
  const distinctSlots = new Set(items.map((i) => i.menuSlot)).size;
  const diversityPts = Math.min(15, Math.round((distinctSlots / 8) * 15));
  const mainPts = desiredMains === 0 || addedMains >= desiredMains ? 10 : Math.round((addedMains / desiredMains) * 10);
  const fitScore = Math.min(100, kcalPts + weightPts + budgetPts + diversityPts + mainPts);

  return {
    strategy: params.strategy,
    label: OPTIMIZER_STRATEGY_LABELS[params.strategy],
    items,
    totals,
    qa,
    macro: {
      proteinG: totals.totalProteinG,
      fatG: totals.totalFatG,
      carbsG: totals.totalCarbsG,
      proteinPct,
      fatPct,
      carbsPct,
      coveredFoodCount,
      totalFoodCount: foodItems.length,
    },
    warnings,
    meetsKcal,
    meetsWeight,
    meetsBudget,
    fitScore,
  };
}

export function generateBalancedMenuVariants(
  baseRation: RationRecord,
  allProducts: SkuProduct[],
  params: Omit<RationOptimizerParams, 'strategy'>
): RationOptimizerResult[] {
  const strategies: RationOptimizerStrategy[] = ['BALANCED', 'LOW_COST', 'LOW_WEIGHT'];
  return strategies.map((strategy) =>
    proposeOptimizedRation(baseRation, allProducts, { ...params, strategy })
  );
}


