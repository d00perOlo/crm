import { MODULES_BY_SECTION } from '../../config/moduleRegistry';
import type { ModuleId } from '../../types/milvita';
import type { NavSectionId } from '../../types/navigation';

export const MODULES_BY_ID_FIRST_MAP: Record<NavSectionId, ModuleId> = {
  COMMAND: MODULES_BY_SECTION.COMMAND[0].id,
  PRODUCT: MODULES_BY_SECTION.PRODUCT[0].id,
  BUSINESS: MODULES_BY_SECTION.BUSINESS[0].id,
  INTELLIGENCE: MODULES_BY_SECTION.INTELLIGENCE[0].id,
  ORGANIZATION: MODULES_BY_SECTION.ORGANIZATION[0].id,
  AUTOMATION: MODULES_BY_SECTION.AUTOMATION[0].id,
  SYSTEM: MODULES_BY_SECTION.SYSTEM[0].id,
};
