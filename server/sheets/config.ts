export interface MilvitaSpreadsheetDef {
  id: string;
  key:
    | 'PRODUCT_INTELLIGENCE'
    | 'PRODUCT_RESEARCH'
    | 'LIGHT_12H'
    | 'PURCHASED_PRODUCTS'
    | 'RATIONS_ASSEMBLY'
    | 'TASKS'
    | 'CONFIGURATOR'
    | 'MIGRATION_INDEX';
  order: number;
  label: string;
  spreadsheetId: string;
  description: string;
  primaryTableHint?: string;
  targetModules: string[];
}

export const MILVITA_DRIVE_FOLDER_URL =
  'https://drive.google.com/drive/folders/1hXvT-osUYyAE7mLpwSJD_x7YBE4iiNbs';

export const MILVITA_SPREADSHEETS: MilvitaSpreadsheetDef[] = [
  {
    id: 'product-intelligence',
    key: 'PRODUCT_INTELLIGENCE',
    order: 1,
    label: 'PRODUCT INTELLIGENCE',
    spreadsheetId: '1toatUCPrLXOSldZtM48JRtKHOYx6XOz3iAW1R5yFUYU',
    description: 'Główny katalog komponentów (03_PRODUCTS), dostawcy, oferty i cenniki.',
    primaryTableHint: '03_PRODUCTS',
    targetModules: ['Product Database', 'Suppliers', 'Quality Control', 'Dashboard'],
  },
  {
    id: 'product-research',
    key: 'PRODUCT_RESEARCH',
    order: 2,
    label: 'PRODUCT RESEARCH',
    spreadsheetId: '17hKVldIcDPrZbRYvrXkqj5npbdWEI1C3T5WDsj04aS4',
    description: 'Badania produktów, konkurencja, kandydaci i notatki rynkowe.',
    targetModules: ['Product Research', 'Quality Control'],
  },
  {
    id: 'light-12h',
    key: 'LIGHT_12H',
    order: 3,
    label: 'LIGHT 12H',
    spreadsheetId: '1ZqorMUzAzlzDQVIb-00Q9IqDI-MHMTaWnvpTGyCL09Y',
    description: 'Konfiguracja i warianty racji MILVITA LIGHT 12H.',
    targetModules: ['Ration Builder', 'Dashboard', 'Quality Control'],
  },
  {
    id: 'purchased-products',
    key: 'PURCHASED_PRODUCTS',
    order: 4,
    label: 'ZAKUPIONE PRODUKTY',
    spreadsheetId: '1A3JNGGIztxbHl3mA6edvTJSsOd84EAjVF6hQZTklYL8',
    description: 'Rejestr zakupów, próbek, faktur/paragonów i kosztów rzeczywistych.',
    targetModules: ['Procurement', 'Finance', 'Dashboard'],
  },
  {
    id: 'rations-assembly',
    key: 'RATIONS_ASSEMBLY',
    order: 5,
    label: 'RACJE – KOMPLETACJA',
    spreadsheetId: '1_4zowLX6aI-rNGC9SVl1ZI9fE94b9RHgYS55A1H9BnA',
    description: 'Składy racji żywnościowych, gramatury, makroskładniki i ceny jednostkowe.',
    targetModules: ['Ration Builder', 'Product Database', 'Quality Control'],
  },
  {
    id: 'tasks',
    key: 'TASKS',
    order: 6,
    label: 'TASKI',
    spreadsheetId: '1zWRs8BSrRfRcjhaXzVeiGDhe0iJOnPbfmWAd2bCqAhQ',
    description: 'Zadania operacyjne, priorytety, terminy i przypisania.',
    targetModules: ['Task Manager', 'Dashboard'],
  },
  {
    id: 'configurator',
    key: 'CONFIGURATOR',
    order: 7,
    label: 'CONFIGURATOR',
    spreadsheetId: '1xfWtALTOvY2dwkLMQhJZEUFPJx9crOg3zFdQ08J8eXY',
    description: 'Parametry konfiguratora, reguły walidacji i profile racji.',
    targetModules: ['Ration Builder', 'Quality Control'],
  },
  {
    id: 'migration-index',
    key: 'MIGRATION_INDEX',
    order: 8,
    label: 'INDEKS MIGRACJI',
    spreadsheetId: '1tUDCbxFNeLPQBHw95uOGHhqWMICLgPjsF1qas_TL71A',
    description: 'Spis tabel przeniesionych z Airtable do Google Sheets (cel: 37 tabel).',
    targetModules: ['DATA CENTER'],
  },
];

export const SPREADSHEET_BY_ID: Record<string, MilvitaSpreadsheetDef> =
  MILVITA_SPREADSHEETS.reduce((acc, item) => {
    acc[item.id] = item;
    return acc;
  }, {} as Record<string, MilvitaSpreadsheetDef>);

export const EXPECTED_TOTAL_TABLES = 37;

export const SHEETS_SCOPES = ['https://www.googleapis.com/auth/spreadsheets.readonly'] as const;

export function isWriteEnabled(): boolean {
  return String(process.env.GOOGLE_SHEETS_WRITE_ENABLED ?? '').trim().toLowerCase() === 'true';
}
