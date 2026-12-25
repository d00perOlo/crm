import { isWriteEnabled } from './config.ts';

export type WriteOperationKind = 'APPEND_ROW' | 'UPDATE_ROW';

export interface WriteOperationProposal {
  id: string;
  spreadsheetId: string;
  sheetTitle: string;
  operation: WriteOperationKind;
  airtableRecordId?: string;
  values: Record<string, string | number | null>;
  requestedBy: string;
  requestedAt: string;
  reason: string;
}

export interface WriteGuardResult {
  allowed: boolean;
  reason: string;
  stage: 'STAGE_1_READ_ONLY' | 'STAGE_2_WRITE_ENABLED';
}

/**
 * ETAP 2 (DOMYŚLNIE WYŁĄCZONY):
 * Przygotowanie bezpiecznego mechanizmu zapisu do Google Sheets.
 * W aktualnym etapie wdrożenia wszystkie operacje zapisu są zablokowane
 * do czasu jawnego ustawienia GOOGLE_SHEETS_WRITE_ENABLED=true na serwerze
 * oraz rozszerzenia uprawnień OAuth na zakres spreadsheets (zapis) z potwierdzeniem użytkownika.
 */
export function evaluateWriteGuard(): WriteGuardResult {
  if (!isWriteEnabled()) {
    return {
      allowed: false,
      stage: 'STAGE_1_READ_ONLY',
      reason:
        'Tryb READ-ONLY jest aktywny. Zapis do Google Sheets stanowi osobny etap (GOOGLE_SHEETS_WRITE_ENABLED=false) i wymaga jawnego włączenia na serwerze oraz zgody użytkownika.',
    };
  }
  return {
    allowed: false,
    stage: 'STAGE_2_WRITE_ENABLED',
    reason:
      'Flaga GOOGLE_SHEETS_WRITE_ENABLED=true została wykryta, ale operacje zapisu wymagają najpierw przejścia przez Centrum Akceptacji i rozszerzenia uprawnień OAuth.',
  };
}
