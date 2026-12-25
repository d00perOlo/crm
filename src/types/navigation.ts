import type { LucideIcon } from 'lucide-react';
import type { ModuleId } from './milvita';

export type NavSectionId =
  | 'COMMAND'
  | 'PRODUCT'
  | 'BUSINESS'
  | 'INTELLIGENCE'
  | 'ORGANIZATION'
  | 'AUTOMATION'
  | 'SYSTEM';

export type ModuleStatus = 'LIVE' | 'DEMO' | 'LOCAL' | 'PLANNED' | 'ERROR' | 'OFFLINE';

export interface SupabaseTargetSpec {
  project: 'milvitacommander';
  schema: 'sku_all_new';
  tables: string[];
}

export interface NavSectionConfig {
  id: NavSectionId;
  order: number;
  label: string;
  description: string;
  icon: LucideIcon;
}

export interface ModuleDefinition {
  id: ModuleId;
  label: string;
  description: string;
  icon: LucideIcon;
  category: NavSectionId;
  route: string;
  status: ModuleStatus;
  component: string;
  keywords: string[];
  requiredPermissions: string[];
  requiredIntegrations: string[];
  plannedFeatures?: string[];
  supabaseTarget?: SupabaseTargetSpec;
}
