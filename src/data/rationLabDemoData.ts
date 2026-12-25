import type { RationRecord, RationRuleSet } from '../types/erp';

export const RATION_DEFAULT_RULES: Record<'LIGHT_12H' | 'PREMIUM' | 'CUSTOM', RationRuleSet> = {
  LIGHT_12H: {
    code: 'L12H-STD',
    label: 'Standard MILVITA LIGHT 12H',
    minPositions: 12,
    minKcal: 1800,
    maxWeightG: 1600,
    minShelfLifeMonths: 18,
    minMainDishes: 1,
    requireFrh: true,
    requireBreakfastAndLunch: true,
    requireUtilityAccessory: true,
    requiredCategories: ['01_DANIA_GLOWNE', '04_NAPOJE', '05_PRZEKASKI', '07_AKCESORIA'],
  },
  PREMIUM: {
    code: 'PREM-24H-DEMO',
    label: 'Profil PREMIUM 24H [DEMO]',
    minPositions: 10,
    minKcal: 3200,
    maxWeightG: 2200,
    minShelfLifeMonths: 18,
    minMainDishes: 2,
    requireFrh: true,
    requireBreakfastAndLunch: true,
    requireUtilityAccessory: true,
    requiredCategories: [
      '01_DANIA_GLOWNE',
      '03_SMAROWIDLA',
      '04_NAPOJE',
      '05_PRZEKASKI',
      '07_AKCESORIA',
      '08_PODGRZEWACZE',
    ],
  },
  CUSTOM: {
    code: 'CUSTOM-PROTO',
    label: 'Własny profil roboczy [DEMO]',
    minPositions: 4,
    minKcal: 1500,
    maxWeightG: 2500,
    minShelfLifeMonths: 12,
    minMainDishes: 1,
    requireFrh: false,
    requireBreakfastAndLunch: false,
    requireUtilityAccessory: false,
    requiredCategories: ['01_DANIA_GLOWNE'],
  },
};

/**
 * Clearly marked DEMO prototype ration for MILVITA RATION LAB.
 * Uses existing SKU IDs from the local catalog; packaging, assembly, and target
 * sale price are prototype placeholder estimates until Supabase backend is connected.
 */
export const DEMO_PREMIUM_RATION: RationRecord = {
  id: 'rat-demo-premium-24h',
  code: 'DEMO-PREM-24H',
  name: 'MILVITA PREMIUM 24H [DEMO]',
  profile: 'PREMIUM',
  version: 'v0.1-demo',
  status: 'DRAFT',
  dataOrigin: 'DEMO',
  notes:
    'Dane demonstracyjne do prototypowania kreatora RATION LAB i porównywarki (docelowa baza: Supabase milvita_erp).',
  packagingCostPln: 7.5,
  assemblyCostPln: 5.0,
  salePriceNetPln: 169.0,
  vatPercent: 8,
  items: [
    { id: 'ri-demo-01', productId: 'cfg-recv5PuizwuBSmmts', category: '01_DANIA_GLOWNE', quantity: 1 },
    { id: 'ri-demo-02', productId: 'cfg-recRPsGB0yqQss3Ju', category: '01_DANIA_GLOWNE', quantity: 1 },
    { id: 'ri-demo-03', productId: 'l12h-recy0QrTZHq4Xn7rd', category: '01_DANIA_GLOWNE', quantity: 1 },
    { id: 'ri-demo-04', productId: 'l12h-recSAMeb8CGzsEmpt', category: '03_SMAROWIDLA', quantity: 1 },
    { id: 'ri-demo-05', productId: 'l12h-recIdVFtRfCcYcLF9', category: '03_SMAROWIDLA', quantity: 1 },
    { id: 'ri-demo-06', productId: 'l12h-recPVTAUTTpOaUWyF', category: '04_NAPOJE', quantity: 2 },
    { id: 'ri-demo-07', productId: 'l12h-rec8K2AKjCgM3GOyh', category: '04_NAPOJE', quantity: 1 },
    { id: 'ri-demo-08', productId: 'cfg-recCmClVd3cpRFnoP', category: '05_PRZEKASKI', quantity: 1 },
    { id: 'ri-demo-09', productId: 'l12h-recjb3MZ1DtjL0Qbo', category: '05_PRZEKASKI', quantity: 1 },
    { id: 'ri-demo-10', productId: 'l12h-rec2xiELhaF31edqY', category: '07_AKCESORIA', quantity: 1 },
    { id: 'ri-demo-11', productId: 'l12h-recJFicfv5w6ibIwK', category: '08_PODGRZEWACZE', quantity: 2 },
    { id: 'ri-demo-12', productId: 'l12h-recj3c6tW6AYDWJ6z', category: '08_PODGRZEWACZE', quantity: 2 },
  ],
  versions: [
    {
      version: 'v0.1-demo',
      createdAt: '2026-12-19 12:00:00',
      createdBy: 'SEED DEMO',
      note: 'Wstępny prototyp demonstracyjny PREMIUM 24H do testów porównywarki i kalkulatora.',
      items: [],
      summary: {
        positionsCount: 12,
        piecesCount: 15,
        totalWeightG: 1620,
        totalKcal: 2650,
        totalProductionCostPln: null,
        marginPercent: null,
      },
    },
  ],
  rules: RATION_DEFAULT_RULES.PREMIUM,
  updatedAt: '2026-12-19 12:00:00',
};
