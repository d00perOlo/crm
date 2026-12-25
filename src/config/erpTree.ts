import type { ModuleId } from '../types/milvita';

export type ErpFilterPreset =
  | 'ALL'
  | 'FOOD'
  | 'NON_FOOD'
  | 'MAIN_DISHES'
  | 'ACCESSORIES'
  | 'PACKAGING'
  | 'TECH_CARDS'
  | 'NEEDS_REVIEW'
  | 'DUPLICATES'
  | 'ARCHIVE'
  | 'MISSING_PRICE'
  | 'MISSING_WEIGHT'
  | 'MISSING_KCAL'
  | 'MISSING_SHELF_LIFE'
  | 'SAMPLES'
  | 'LIGHT_12H'
  | 'PREMIUM'
  | 'COMPARE'
  | 'NUTRITION'
  | 'OPTIMIZE'
  | 'PICKING_LIST'
  | 'VERSIONS'
  | 'QA_RULES'
  | 'STOCK'
  | 'RECEIPT'
  | 'ISSUE'
  | 'BATCHES'
  | 'RESERVATIONS'
  | 'STOCKTAKE'
  | 'ALERTS'
  | 'HISTORY'
  | 'ORDERS';

export type ErpSpecialView =
  | 'DASHBOARD'
  | 'PRODUCTS_CATALOG'
  | 'RATION_LAB'
  | 'PRODUCTION_CALC'
  | 'WAREHOUSE'
  | 'PRODUCTION_ORDERS'
  | 'SUPABASE_STATUS'
  | 'ROADMAP'
  | 'REPORTS'
  | 'APPROVALS'
  | 'DATA_CENTER'
  | 'PROCUREMENT_SHEETS'
  | 'NOT_CONFIGURED';

export interface ErpTreeNode {
  id: string;
  code: string;
  label: string;
  moduleId?: ModuleId;
  specialView?: ErpSpecialView;
  filterPreset?: ErpFilterPreset;
  integrationNote?: string;
}

export interface ErpTreeSection {
  id: string;
  code: string;
  label: string;
  nodes: ErpTreeNode[];
}

export const ERP_TREE_SECTIONS: ErpTreeSection[] = [
  {
    id: 'sec-00',
    code: '00',
    label: 'CENTRUM DOWODZENIA',
    nodes: [
      { id: '00.01', code: '00.01', label: 'Pulpit operacyjny', specialView: 'DASHBOARD', moduleId: 'OVERVIEW' },
      { id: '00.02', code: '00.02', label: 'Zadania', moduleId: 'TASKS' },
      { id: '00.03', code: '00.03', label: 'Kalendarz', specialView: 'ROADMAP', moduleId: 'ROADMAP' },
      { id: '00.04', code: '00.04', label: 'Powiadomienia', specialView: 'NOT_CONFIGURED', moduleId: 'NOTIFICATIONS', integrationNote: 'Wymaga konfiguracji powiadomień e-mail / webhook' },
      { id: '00.05', code: '00.05', label: 'Ostatnie operacje', moduleId: 'EXECUTION_HISTORY' },
      { id: '00.06', code: '00.06', label: 'Blokady i problemy', specialView: 'APPROVALS', moduleId: 'APPROVAL_CENTER' },
    ],
  },
  {
    id: 'sec-01',
    code: '01',
    label: 'PRODUKTY',
    nodes: [
      { id: '01.01', code: '01.01', label: 'Główna baza SKU', specialView: 'PRODUCTS_CATALOG', filterPreset: 'ALL', moduleId: 'PRODUCTS' },
      { id: '01.02', code: '01.02', label: 'Produkty spożywcze', specialView: 'PRODUCTS_CATALOG', filterPreset: 'FOOD' },
      { id: '01.03', code: '01.03', label: 'Produkty niespożywcze', specialView: 'PRODUCTS_CATALOG', filterPreset: 'NON_FOOD' },
      { id: '01.04', code: '01.04', label: 'Dania główne', specialView: 'PRODUCTS_CATALOG', filterPreset: 'MAIN_DISHES' },
      { id: '01.05', code: '01.05', label: 'Akcesoria', specialView: 'PRODUCTS_CATALOG', filterPreset: 'ACCESSORIES' },
      { id: '01.06', code: '01.06', label: 'Opakowania', specialView: 'PRODUCTS_CATALOG', filterPreset: 'PACKAGING' },
      { id: '01.07', code: '01.07', label: 'Karty technologiczne', specialView: 'PRODUCTS_CATALOG', filterPreset: 'TECH_CARDS' },
      { id: '01.08', code: '01.08', label: 'Produkty do weryfikacji', specialView: 'PRODUCTS_CATALOG', filterPreset: 'NEEDS_REVIEW' },
      { id: '01.09', code: '01.09', label: 'Duplikaty', specialView: 'PRODUCTS_CATALOG', filterPreset: 'DUPLICATES' },
      { id: '01.10', code: '01.10', label: 'Archiwum', specialView: 'PRODUCTS_CATALOG', filterPreset: 'ARCHIVE' },
    ],
  },
  {
    id: 'sec-02',
    code: '02',
    label: 'RATION LAB',
    nodes: [
      { id: '02.01', code: '02.01', label: 'Kreator racji', specialView: 'RATION_LAB', filterPreset: 'ALL', moduleId: 'RATION_LAB' },
      { id: '02.02', code: '02.02', label: 'Wszystkie racje', specialView: 'RATION_LAB', filterPreset: 'ALL' },
      { id: '02.03', code: '02.03', label: 'LIGHT 12H', specialView: 'RATION_LAB', filterPreset: 'LIGHT_12H' },
      { id: '02.04', code: '02.04', label: 'PREMIUM', specialView: 'RATION_LAB', filterPreset: 'PREMIUM' },
      { id: '02.05', code: '02.05', label: 'Porównywarka racji', specialView: 'RATION_LAB', filterPreset: 'COMPARE' },
      { id: '02.06', code: '02.06', label: 'Kalkulator wartości odżywczych', specialView: 'RATION_LAB', filterPreset: 'NUTRITION' },
      { id: '02.07', code: '02.07', label: 'Optymalizacja kosztów i masy', specialView: 'RATION_LAB', filterPreset: 'OPTIMIZE' },
      { id: '02.08', code: '02.08', label: 'Listy kompletacyjne', specialView: 'RATION_LAB', filterPreset: 'PICKING_LIST' },
      { id: '02.09', code: '02.09', label: 'Historia wersji', specialView: 'RATION_LAB', filterPreset: 'VERSIONS' },
    ],
  },
  {
    id: 'sec-03',
    code: '03',
    label: 'PRODUCENCI I DOSTAWCY',
    nodes: [
      { id: '03.01', code: '03.01', label: 'Producenci', moduleId: 'SUPPLIERS' },
      { id: '03.02', code: '03.02', label: 'Dostawcy', moduleId: 'SUPPLIERS' },
      { id: '03.03', code: '03.03', label: 'Kontakty', specialView: 'NOT_CONFIGURED', integrationNote: 'Wymaga konfiguracji bazy Supabase (suppliers)' },
      { id: '03.04', code: '03.04', label: 'Zapytania ofertowe', specialView: 'NOT_CONFIGURED', integrationNote: 'Wymaga konfiguracji Gmail / Make' },
      { id: '03.05', code: '03.05', label: 'Otrzymane oferty', moduleId: 'SUPPLIERS' },
      { id: '03.06', code: '03.06', label: 'Cenniki hurtowe', moduleId: 'SUPPLIERS' },
      { id: '03.07', code: '03.07', label: 'Minimalne zamówienia MOQ', moduleId: 'SUPPLIERS' },
      { id: '03.08', code: '03.08', label: 'Historia współpracy', specialView: 'NOT_CONFIGURED', integrationNote: 'Wymaga konfiguracji Supabase (audit_logs)' },
      { id: '03.09', code: '03.09', label: 'Ocena dostawców', moduleId: 'SUPPLIERS' },
    ],
  },
  {
    id: 'sec-04',
    code: '04',
    label: 'ZAKUPY',
    nodes: [
      { id: '04.01', code: '04.01', label: 'Zapotrzebowanie', specialView: 'PRODUCTION_CALC', filterPreset: 'ALL' },
      { id: '04.02', code: '04.02', label: 'Lista zakupów', specialView: 'PRODUCTION_CALC', filterPreset: 'ALL' },
      { id: '04.03', code: '04.03', label: 'Zamówienia', specialView: 'PROCUREMENT_SHEETS' },
      { id: '04.04', code: '04.04', label: 'Zakupione produkty', specialView: 'PROCUREMENT_SHEETS' },
      { id: '04.05', code: '04.05', label: 'Próbki', specialView: 'PRODUCTS_CATALOG', filterPreset: 'SAMPLES' },
      { id: '04.06', code: '04.06', label: 'Faktury i paragony', specialView: 'NOT_CONFIGURED', integrationNote: 'Wymaga konfiguracji Google Drive / Supabase Storage' },
      { id: '04.07', code: '04.07', label: 'Historia cen', specialView: 'NOT_CONFIGURED', integrationNote: 'Wymaga konfiguracji Supabase (price_history)' },
      { id: '04.08', code: '04.08', label: 'Porównywarka ofert', moduleId: 'SUPPLIERS' },
    ],
  },
  {
    id: 'sec-05',
    code: '05',
    label: 'MAGAZYN',
    nodes: [
      { id: '05.01', code: '05.01', label: 'Stany magazynowe', specialView: 'WAREHOUSE', filterPreset: 'STOCK' },
      { id: '05.02', code: '05.02', label: 'Przyjęcia (PZ)', specialView: 'WAREHOUSE', filterPreset: 'RECEIPT' },
      { id: '05.03', code: '05.03', label: 'Wydania (WZ)', specialView: 'WAREHOUSE', filterPreset: 'ISSUE' },
      { id: '05.04', code: '05.04', label: 'Partie produktów', specialView: 'WAREHOUSE', filterPreset: 'BATCHES' },
      { id: '05.05', code: '05.05', label: 'Terminy przydatności', specialView: 'PRODUCTS_CATALOG', filterPreset: 'MISSING_SHELF_LIFE' },
      { id: '05.06', code: '05.06', label: 'Rezerwacje', specialView: 'WAREHOUSE', filterPreset: 'RESERVATIONS' },
      { id: '05.07', code: '05.07', label: 'Inwentaryzacja', specialView: 'WAREHOUSE', filterPreset: 'STOCKTAKE' },
      { id: '05.08', code: '05.08', label: 'Alerty magazynowe', specialView: 'WAREHOUSE', filterPreset: 'ALERTS' },
    ],
  },
  {
    id: 'sec-06',
    code: '06',
    label: 'PRODUKCJA',
    nodes: [
      { id: '06.01', code: '06.01', label: 'Plan produkcji', specialView: 'ROADMAP', moduleId: 'ROADMAP' },
      { id: '06.02', code: '06.02', label: 'Zlecenia produkcyjne', specialView: 'PRODUCTION_ORDERS', filterPreset: 'ORDERS' },
      { id: '06.03', code: '06.03', label: 'Kompletacja', specialView: 'RATION_LAB', filterPreset: 'PICKING_LIST' },
      { id: '06.04', code: '06.04', label: 'Pakowanie', specialView: 'PRODUCTS_CATALOG', filterPreset: 'PACKAGING' },
      { id: '06.05', code: '06.05', label: 'Partie produkcyjne', specialView: 'PRODUCTION_ORDERS', filterPreset: 'BATCHES' },
      { id: '06.06', code: '06.06', label: 'Kontrola jakości', specialView: 'RATION_LAB', filterPreset: 'QA_RULES' },
      { id: '06.07', code: '06.07', label: 'Kalkulator produkcji', specialView: 'PRODUCTION_CALC' },
      { id: '06.08', code: '06.08', label: 'Historia produkcji', specialView: 'PRODUCTION_ORDERS', filterPreset: 'HISTORY' },
    ],
  },
  {
    id: 'sec-07',
    code: '07',
    label: 'FINANSE',
    nodes: [
      { id: '07.01', code: '07.01', label: 'Podsumowanie finansowe', moduleId: 'FINANCE' },
      { id: '07.02', code: '07.02', label: 'Budżet projektu', specialView: 'NOT_CONFIGURED', integrationNote: 'Wymaga konfiguracji Supabase (expenses)' },
      { id: '07.03', code: '07.03', label: 'Wydatki', specialView: 'NOT_CONFIGURED', integrationNote: 'Wymaga konfiguracji Supabase (expenses)' },
      { id: '07.04', code: '07.04', label: 'Koszty stałe', specialView: 'NOT_CONFIGURED', integrationNote: 'Wymaga konfiguracji Supabase (expenses)' },
      { id: '07.05', code: '07.05', label: 'Koszty jednostkowe', specialView: 'PRODUCTION_CALC' },
      { id: '07.06', code: '07.06', label: 'Marża i narzut', moduleId: 'FINANCE' },
      { id: '07.07', code: '07.07', label: 'Próg rentowności', specialView: 'PRODUCTION_CALC' },
      { id: '07.08', code: '07.08', label: 'Symulacje finansowe', specialView: 'PRODUCTION_CALC' },
      { id: '07.09', code: '07.09', label: 'Raport inwestorski', specialView: 'REPORTS', moduleId: 'REPORTS' },
    ],
  },
  {
    id: 'sec-08',
    code: '08',
    label: 'SPRZEDAŻ',
    nodes: [
      { id: '08.01', code: '08.01', label: 'Produkty handlowe', specialView: 'PRODUCTS_CATALOG', filterPreset: 'ALL' },
      { id: '08.02', code: '08.02', label: 'Cenniki', moduleId: 'FINANCE' },
      { id: '08.03', code: '08.03', label: 'Allegro', specialView: 'NOT_CONFIGURED', integrationNote: 'Wymaga konfiguracji integracji Allegro API' },
      { id: '08.04', code: '08.04', label: 'Shopify', moduleId: 'SALES' },
      { id: '08.05', code: '08.05', label: 'B2B', moduleId: 'SALES' },
      { id: '08.06', code: '08.06', label: 'Klienci', specialView: 'NOT_CONFIGURED', integrationNote: 'Wymaga konfiguracji CRM / Supabase' },
      { id: '08.07', code: '08.07', label: 'Zamówienia', moduleId: 'SALES' },
      { id: '08.08', code: '08.08', label: 'Analiza sprzedaży', moduleId: 'SALES' },
    ],
  },
  {
    id: 'sec-09',
    code: '09',
    label: 'BADANIE RYNKU',
    nodes: [
      { id: '09.01', code: '09.01', label: 'Konkurencja', moduleId: 'MARKET_INTELLIGENCE' },
      { id: '09.02', code: '09.02', label: 'Porównanie racji', specialView: 'RATION_LAB', filterPreset: 'COMPARE' },
      { id: '09.03', code: '09.03', label: 'Monitoring cen', moduleId: 'MARKET_INTELLIGENCE' },
      { id: '09.04', code: '09.04', label: 'Nowe produkty', moduleId: 'MARKET_INTELLIGENCE' },
      { id: '09.05', code: '09.05', label: 'Potencjalni dostawcy', moduleId: 'SUPPLIERS' },
      { id: '09.06', code: '09.06', label: 'Analizy rynkowe', moduleId: 'MARKET_INTELLIGENCE' },
    ],
  },
  {
    id: 'sec-10',
    code: '10',
    label: 'JAKOŚĆ I DOKUMENTACJA',
    nodes: [
      { id: '10.01', code: '10.01', label: 'Dokumentacja produktów', moduleId: 'KNOWLEDGE_CENTER' },
      { id: '10.02', code: '10.02', label: 'Specyfikacje techniczne', moduleId: 'KNOWLEDGE_CENTER' },
      { id: '10.03', code: '10.03', label: 'Alergeny', specialView: 'PRODUCTS_CATALOG', filterPreset: 'FOOD' },
      { id: '10.04', code: '10.04', label: 'HACCP', moduleId: 'COMPLIANCE' },
      { id: '10.05', code: '10.05', label: 'Sanepid', moduleId: 'COMPLIANCE' },
      { id: '10.06', code: '10.06', label: 'Certyfikaty', moduleId: 'COMPLIANCE' },
      { id: '10.07', code: '10.07', label: 'Identyfikowalność partii', specialView: 'PRODUCTION_ORDERS', filterPreset: 'BATCHES' },
      { id: '10.08', code: '10.08', label: 'Procedury wycofania', moduleId: 'COMPLIANCE' },
      { id: '10.09', code: '10.09', label: 'Audyty', moduleId: 'COMPLIANCE' },
    ],
  },
  {
    id: 'sec-11',
    code: '11',
    label: 'PRZETARGI I MON',
    nodes: [
      { id: '11.01', code: '11.01', label: 'Monitoring postępowań', moduleId: 'PROCUREMENT_MON' },
      { id: '11.02', code: '11.02', label: 'Dokumentacja SWZ', moduleId: 'KNOWLEDGE_CENTER' },
      { id: '11.03', code: '11.03', label: 'Wymagania WDTT', moduleId: 'PROCUREMENT_MON' },
      { id: '11.04', code: '11.04', label: 'Analiza zgodności', moduleId: 'COMPLIANCE' },
      { id: '11.05', code: '11.05', label: 'Kalkulacje ofertowe', specialView: 'PRODUCTION_CALC' },
      { id: '11.06', code: '11.06', label: 'Historia postępowań', moduleId: 'PROCUREMENT_MON' },
    ],
  },
  {
    id: 'sec-12',
    code: '12',
    label: 'MARKETING I MARKA',
    nodes: [
      { id: '12.01', code: '12.01', label: 'Identyfikacja wizualna', specialView: 'NOT_CONFIGURED', integrationNote: 'Wymaga konfiguracji Google Drive' },
      { id: '12.02', code: '12.02', label: 'Projekty opakowań', specialView: 'NOT_CONFIGURED', integrationNote: 'Wymaga konfiguracji Google Drive' },
      { id: '12.03', code: '12.03', label: 'Materiały graficzne', specialView: 'NOT_CONFIGURED', integrationNote: 'Wymaga konfiguracji Google Drive' },
      { id: '12.04', code: '12.04', label: 'Prezentacje', specialView: 'REPORTS', moduleId: 'REPORTS' },
      { id: '12.05', code: '12.05', label: 'Kampanie', specialView: 'NOT_CONFIGURED', integrationNote: 'Wymaga konfiguracji Shopify / Meta Ads' },
      { id: '12.06', code: '12.06', label: 'Biblioteka materiałów', moduleId: 'KNOWLEDGE_CENTER' },
    ],
  },
  {
    id: 'sec-13',
    code: '13',
    label: 'AUTOMATYZACJE I AI',
    nodes: [
      { id: '13.01', code: '13.01', label: 'Centrum automatyzacji', moduleId: 'COMMAND_CENTER' },
      { id: '13.02', code: '13.02', label: 'Agenci AI', moduleId: 'AI_AGENTS' },
      { id: '13.03', code: '13.03', label: 'Scenariusze Make', specialView: 'NOT_CONFIGURED', integrationNote: 'Wymaga konfiguracji Make.com webhooków' },
      { id: '13.04', code: '13.04', label: 'Harmonogramy', specialView: 'ROADMAP', moduleId: 'ROADMAP' },
      { id: '13.05', code: '13.05', label: 'Historia wykonań', moduleId: 'EXECUTION_HISTORY' },
      { id: '13.06', code: '13.06', label: 'Błędy automatyzacji', moduleId: 'EXECUTION_HISTORY' },
      { id: '13.07', code: '13.07', label: 'Biblioteka promptów', specialView: 'NOT_CONFIGURED', integrationNote: 'Wymaga konfiguracji repozytorium promptów' },
    ],
  },
  {
    id: 'sec-14',
    code: '14',
    label: 'SYSTEM',
    nodes: [
      { id: '14.00', code: '14.00', label: 'DATA CENTER (Google Sheets)', specialView: 'DATA_CENTER' },
      { id: '14.01', code: '14.01', label: 'Użytkownicy', moduleId: 'KNOWLEDGE_CENTER' },
      { id: '14.02', code: '14.02', label: 'Uprawnienia', moduleId: 'KNOWLEDGE_CENTER' },
      { id: '14.03', code: '14.03', label: 'Połączenia i integracje', moduleId: 'INTEGRATIONS' },
      { id: '14.04', code: '14.04', label: 'Supabase', specialView: 'SUPABASE_STATUS' },
      { id: '14.05', code: '14.05', label: 'Import i eksport', specialView: 'PRODUCTS_CATALOG', filterPreset: 'ALL' },
      { id: '14.06', code: '14.06', label: 'Kopie zapasowe', moduleId: 'SETTINGS' },
      { id: '14.07', code: '14.07', label: 'Dziennik operacji', moduleId: 'EXECUTION_HISTORY' },
      { id: '14.08', code: '14.08', label: 'Diagnostyka', specialView: 'SUPABASE_STATUS' },
      { id: '14.09', code: '14.09', label: 'Ustawienia', moduleId: 'SETTINGS' },
    ],
  },
];

export const ALL_ERP_NODES: ErpTreeNode[] = ERP_TREE_SECTIONS.flatMap((s) => s.nodes);

export const ERP_NODE_BY_ID: Record<string, ErpTreeNode> = ALL_ERP_NODES.reduce((acc, n) => {
  acc[n.id] = n;
  return acc;
}, {} as Record<string, ErpTreeNode>);

export const ERP_SECTION_BY_NODE_ID: Record<string, ErpTreeSection> = ERP_TREE_SECTIONS.reduce(
  (acc, sec) => {
    for (const node of sec.nodes) acc[node.id] = sec;
    return acc;
  },
  {} as Record<string, ErpTreeSection>
);

export const DEFAULT_ERP_FAVORITES = ['00.01', '01.01', '02.01', '06.07', '00.02', '10.01', '14.00'];

export const DEFAULT_ERP_EXPANDED: Record<string, boolean> = {
  'sec-00': true,
  'sec-01': true,
  'sec-02': false,
  'sec-03': false,
  'sec-04': false,
  'sec-05': false,
  'sec-06': false,
  'sec-07': false,
  'sec-08': false,
  'sec-09': false,
  'sec-10': false,
  'sec-11': false,
  'sec-12': false,
  'sec-13': false,
  'sec-14': false,
};
