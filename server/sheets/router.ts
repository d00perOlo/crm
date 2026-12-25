import express from 'express';
import {
  EXPECTED_TOTAL_TABLES,
  MILVITA_DRIVE_FOLDER_URL,
  MILVITA_SPREADSHEETS,
  SPREADSHEET_BY_ID,
  isWriteEnabled,
} from './config.ts';
import {
  extractBearerToken,
  getSheetsLogs,
  pushSheetsLog,
  readSpreadsheetDatabase,
  syncAllDatabases,
} from './client.ts';
import { evaluateWriteGuard } from './writeStage.ts';

export function createSheetsRouter() {
  const router = express.Router();

  // Public non-secret configuration metadata (no credentials, no sheet contents)
  router.get('/config', (_req, res) => {
    res.json({
      driveFolderUrl: MILVITA_DRIVE_FOLDER_URL,
      expectedTotalTables: EXPECTED_TOTAL_TABLES,
      readOnlyMode: !isWriteEnabled(),
      writeEnabled: isWriteEnabled(),
      authMode: 'OAUTH_BEARER_CLIENT_SIDE',
      requiredScope: 'https://www.googleapis.com/auth/spreadsheets.readonly',
      databases: MILVITA_SPREADSHEETS.map((d) => ({
        id: d.id,
        key: d.key,
        order: d.order,
        label: d.label,
        spreadsheetId: d.spreadsheetId,
        description: d.description,
        primaryTableHint: d.primaryTableHint,
        targetModules: d.targetModules,
      })),
    });
  });

  // Read-only probe against Google Sheets API v4 (single lightweight metadata check)
  router.get('/status', async (req, res) => {
    const token = extractBearerToken(req.headers.authorization);
    if (!token) {
      return res.status(401).json({
        connected: false,
        readOnlyMode: !isWriteEnabled(),
        error: 'Brak tokenu autoryzacji Google (Authorization: Bearer). Zaloguj się przez Google.',
      });
    }

    try {
      const checkDef = MILVITA_SPREADSHEETS[0];
      const probeUrl = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
        checkDef.spreadsheetId
      )}?fields=properties.title`;
      const probeRes = await fetch(probeUrl, {
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
      });

      if (!probeRes.ok) {
        return res.status(probeRes.status).json({
          connected: false,
          readOnlyMode: !isWriteEnabled(),
          status: probeRes.status,
          error:
            probeRes.status === 401
              ? 'Sesja Google wygasła (401). Zaloguj się ponownie.'
              : probeRes.status === 403
              ? 'Brak uprawnień do arkusza PRODUCT INTELLIGENCE (403).'
              : `Błąd połączenia z Google Sheets API (${probeRes.status}).`,
        });
      }

      const data = (await probeRes.json()) as { properties?: { title?: string } };
      return res.json({
        connected: true,
        readOnlyMode: !isWriteEnabled(),
        writeEnabled: isWriteEnabled(),
        checkedDatabase: checkDef.label,
        checkedTitle: data.properties?.title ?? checkDef.label,
        checkedAt: new Date().toISOString(),
      });
    } catch {
      return res.status(502).json({
        connected: false,
        readOnlyMode: !isWriteEnabled(),
        error: 'Nie udało się nawiązać połączenia sieciowego z Google Sheets API.',
      });
    }
  });

  // Full or selective READ-ONLY sync across allowlisted MILVITA Google Sheets
  router.post('/sync', async (req, res) => {
    const token = extractBearerToken(req.headers.authorization);
    if (!token) {
      return res.status(401).json({
        error: 'Wymagane zalogowanie przez Google (brak nagłówka Authorization: Bearer).',
      });
    }

    let filterIds: string[] | undefined;
    if (req.body && Array.isArray(req.body.databaseIds)) {
      const requested = req.body.databaseIds.filter((x: unknown): x is string => typeof x === 'string');
      const invalid = requested.filter((id: string) => !SPREADSHEET_BY_ID[id]);
      if (invalid.length > 0) {
        return res.status(400).json({
          error: `Nieznane identyfikatory baz spoza listy dozwolonych: ${invalid.join(', ')}`,
        });
      }
      filterIds = requested;
    }

    try {
      const snapshot = await syncAllDatabases(token, filterIds);
      return res.json(snapshot);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Nieznany błąd synchronizacji Google Sheets.';
      pushSheetsLog('ERROR', 'SYNC', message);
      return res.status(500).json({ error: message });
    }
  });

  // Read single allowlisted database (READ-ONLY)
  router.get('/database/:databaseId', async (req, res) => {
    const token = extractBearerToken(req.headers.authorization);
    if (!token) {
      return res.status(401).json({
        error: 'Wymagane zalogowanie przez Google (brak nagłówka Authorization: Bearer).',
      });
    }

    const dbId = String(req.params.databaseId ?? '');
    const def = SPREADSHEET_BY_ID[dbId];
    if (!def) {
      return res.status(404).json({
        error: 'Nieznana baza Google Sheets (nie znajduje się na liście dozwolonych).',
      });
    }

    try {
      const result = await readSpreadsheetDatabase(def, token);
      return res.json(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Błąd odczytu arkusza Google Sheets.';
      pushSheetsLog('ERROR', def.label, message);
      return res.status(500).json({ error: message });
    }
  });

  // Operational logs (requires valid Bearer token header)
  router.get('/logs', (req, res) => {
    const token = extractBearerToken(req.headers.authorization);
    if (!token) {
      return res.status(401).json({ error: 'Wymagane zalogowanie przez Google.' });
    }
    return res.json({ logs: getSheetsLogs() });
  });

  // Stage-2 write-back endpoint: explicitly disabled (403) in READ-ONLY mode
  router.post('/write/propose', (req, res) => {
    const token = extractBearerToken(req.headers.authorization);
    if (!token) {
      return res.status(401).json({ error: 'Wymagane zalogowanie przez Google.' });
    }
    const guard = evaluateWriteGuard();
    pushSheetsLog('WARN', 'WRITE_GUARD', `Zablokowano próbę zapisu (Etap 1 READ-ONLY): ${guard.reason}`);
    return res.status(403).json({
      allowed: false,
      stage: guard.stage,
      error: guard.reason,
    });
  });

  return router;
}
