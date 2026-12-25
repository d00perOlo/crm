import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getGoogleCloudConfigStatus } from './server/knowledge/adapters/cloudBlueprints.ts';
import { createKnowledgeRouter } from './server/knowledge/router.ts';
import { createSheetsRouter } from './server/sheets/router.ts';

function resolvePort(): number {
  const portFlagIdx = process.argv.indexOf('--port');
  if (portFlagIdx !== -1 && process.argv[portFlagIdx + 1]) {
    const parsed = Number(process.argv[portFlagIdx + 1]);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  if (process.env.NODE_ENV === 'production' && process.env.PORT) {
    const parsed = Number(process.env.PORT);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return 3000;
}

const PORT = resolvePort();
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export async function createServerApp() {
  const app = express();
  app.set('trust proxy', 1);
  const httpServer = http.createServer(app);

  app.use(express.json({ limit: '1mb' }));

  // Server-side Knowledge Center & Gemini File Search API
  app.use('/api/knowledge', createKnowledgeRouter());

  // Server-side Google Sheets API v4 READ-ONLY proxy (requires client OAuth Bearer token)
  app.use('/api/sheets', createSheetsRouter());

  // Non-secret readiness status for optional integrations (never exposes keys or credentials)
  app.get('/api/system/integrations-status', (_req, res) => {
    const hasEnv = (name: string): boolean => Boolean(process.env[name]?.trim());
    const metadataDriver = (process.env.KNOWLEDGE_METADATA_DRIVER || 'local').trim().toLowerCase();
    const gcsStatus = getGoogleCloudConfigStatus();
    const geminiConfigured =
      hasEnv('GEMINI_API_KEY') && process.env.GEMINI_API_KEY?.trim() !== 'MY_GEMINI_API_KEY';
    const sheetsWriteEnabled =
      String(process.env.GOOGLE_SHEETS_WRITE_ENABLED ?? '').trim().toLowerCase() === 'true';
    const supabaseConfigured =
      hasEnv('VITE_SUPABASE_URL') && hasEnv('VITE_SUPABASE_ANON_KEY');

    res.json({
      checkedAt: new Date().toISOString(),
      rationLabMode: supabaseConfigured ? 'SUPABASE_CONFIGURED' : 'LOCAL_DEMO_PROTOTYPE',
      optionalIntegrations: {
        googleCloudStorage: {
          configured: gcsStatus.gcsStorageActive,
          bucketConfigured: gcsStatus.gcsBucketConfigured,
          gcsFeaturesEnabled: gcsStatus.gcsFeaturesEnabled,
          fallbackToLocalActive: gcsStatus.fallbackToLocalActive,
          requiredForRationLab: false,
          activeDriver: gcsStatus.activeBlobDriver,
          note: gcsStatus.statusMessage,
        },
        googleServiceAccount: {
          configured: gcsStatus.serviceAccountConfigured,
          requiredForRationLab: false,
          note: gcsStatus.serviceAccountConfigured
            ? 'Skonfigurowano konto serwisowe Google.'
            : 'Opcjonalne — nie skonfigurowano. Integracje wymagające konta serwisowego są wyłączone.',
        },
        geminiFileSearch: {
          configured: geminiConfigured,
          requiredForRationLab: false,
          note: geminiConfigured
            ? 'Klucz GEMINI_API_KEY jest dostępny po stronie serwera.'
            : 'Opcjonalne — brak GEMINI_API_KEY. Funkcje AI File Search w Centrum Wiedzy są wyłączone.',
        },
        googleSheetsWrite: {
          configured: sheetsWriteEnabled,
          requiredForRationLab: false,
          note: sheetsWriteEnabled
            ? 'Flaga zapisu ustawiona (wymaga dodatkowej akceptacji i OAuth).'
            : 'Wyłączone — obowiązuje bezpieczny tryb READ-ONLY.',
        },
        supabase: {
          configured: supabaseConfigured,
          requiredForRationLab: false,
          targetSchema: 'milvita_erp',
          note: supabaseConfigured
            ? 'Zmienne VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY obecne (klient niepodłączony).'
            : 'Docelowa baza dla kreatora racji — obecnie aktywny lokalny tryb demonstracyjny (localStorage).',
        },
      },
      knowledgeMetadataDriver: metadataDriver === 'cloudsql_strict' ? 'CLOUD_SQL_FIRESTORE_BLUEPRINT' : 'LOCAL_JSON_ATOMIC',
    });
  });

  // Explicit 404 for unknown API routes so SPA fallback never swallows /api/*
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Nieznany punkt końcowy API.' });
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  } else {
    const cleanupSwScript = `
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.map((k) => caches.delete(k)));
    await self.registration.unregister();
    const clients = await self.clients.matchAll({ type: 'window' });
    clients.forEach((c) => c.navigate(c.url));
  })());
});
`.trim();

    app.get(['/dev-sw.js', '/sw.js'], (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.send(cleanupSwScript);
    });

    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: { server: httpServer },
        hmr: { server: httpServer },
        ws: { server: httpServer },
        allowedHosts: true,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  return { app, httpServer };
}

const isDirectEntry =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);

if (isDirectEntry && process.env.MILVITA_NO_LISTEN !== '1') {
  createServerApp()
    .then(({ httpServer }) => {
      httpServer.listen(PORT, '0.0.0.0', () => {
        console.log(`[MILVITA SERVER] Running on http://0.0.0.0:${PORT}`);
      });
    })
    .catch((err) => {
      console.error('[MILVITA SERVER] Startup error:', err);
      process.exit(1);
    });
}
