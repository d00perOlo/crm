import {
  Bot,
  Briefcase,
  Building2,
  Compass,
  Package,
  Radar,
  Settings,
} from 'lucide-react';
import type { ModuleId } from '../types/milvita';
import type { ModuleStatus, NavSectionConfig, NavSectionId } from '../types/navigation';

export const NAV_SECTIONS: NavSectionConfig[] = [
  {
    id: 'COMMAND',
    order: 1,
    label: 'DOWODZENIE',
    description: 'Pulpit wykonawczy, konsola poleceń, decyzje zarządu i bieżący kalendarz',
    icon: Compass,
  },
  {
    id: 'PRODUCT',
    order: 2,
    label: 'PRODUKT',
    description: 'Baza SKU, receptury racji żywnościowych, dostawcy, opakowania i jakość',
    icon: Package,
  },
  {
    id: 'BUSINESS',
    order: 3,
    label: 'BIZNES',
    description: 'Finanse, marżowość, zakupy, sprzedaż D2C/B2B, magazyn, CRM i logistyka',
    icon: Briefcase,
  },
  {
    id: 'INTELLIGENCE',
    order: 4,
    label: 'INTELLIGENCE',
    description: 'Analiza rynku, konkurencji, zamówienia publiczne PZP oraz przetargi MON / NATO',
    icon: Radar,
  },
  {
    id: 'ORGANIZATION',
    order: 5,
    label: 'ORGANIZACJA',
    description: 'Projekty, zadania, plan wdrożenia, Centrum Wiedzy, raporty, zgodność i HACCP',
    icon: Building2,
  },
  {
    id: 'AUTOMATION',
    order: 6,
    label: 'AUTOMATYZACJA',
    description: 'Zespół agentów AI, Orkiestrator, scenariusze Make, prompty i historia wykonań',
    icon: Bot,
  },
  {
    id: 'SYSTEM',
    order: 7,
    label: 'SYSTEM',
    description: 'Ustawienia, integracje zewnętrzne, bazy danych Supabase, RBAC i diagnostyka',
    icon: Settings,
  },
];

export const NAV_SECTION_BY_ID: Record<NavSectionId, NavSectionConfig> = NAV_SECTIONS.reduce(
  (acc, section) => {
    acc[section.id] = section;
    return acc;
  },
  {} as Record<NavSectionId, NavSectionConfig>
);

export const DEFAULT_EXPANDED_SECTIONS: Record<NavSectionId, boolean> = {
  COMMAND: true,
  PRODUCT: false,
  BUSINESS: false,
  INTELLIGENCE: false,
  ORGANIZATION: false,
  AUTOMATION: false,
  SYSTEM: false,
};

export const MAX_FAVORITES = 8;

export const DEFAULT_FAVORITES: ModuleId[] = [
  'OVERVIEW',
  'PRODUCTS',
  'TASKS',
  'KNOWLEDGE_CENTER',
  'APPROVAL_CENTER',
];

export const MODULE_STATUS_LABELS_PL: Record<ModuleStatus, string> = {
  LIVE: 'LIVE',
  DEMO: 'DEMO',
  LOCAL: 'LOKALNY',
  PLANNED: 'W przygotowaniu',
  ERROR: 'BŁĄD',
  OFFLINE: 'OFFLINE',
};

export const MODULE_STATUS_SHORT_PL: Record<ModuleStatus, string> = {
  LIVE: 'LIVE',
  DEMO: 'DEMO',
  LOCAL: 'LOCAL',
  PLANNED: 'PLAN',
  ERROR: 'BŁĄD',
  OFFLINE: 'OFF',
};
