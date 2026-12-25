import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import multer from 'multer';
import { getGoogleCloudConfigStatus } from './adapters/cloudBlueprints.ts';
import { KnowledgeAuditLogger } from './auditLog.ts';
import {
  extractClientIp,
  type KnowledgeAuthenticatedRequest,
  KnowledgeAuthService,
} from './auth.ts';
import {
  detectAndValidateFileType,
  DocumentValidationError,
  MAX_KNOWLEDGE_UPLOAD_BYTES,
  sanitizeDisplayFileName,
} from './documentProcessor.ts';
import {
  canRoleAccessDocument,
  KnowledgeDocumentRepository,
  sanitizeAllowedRoles,
  sanitizeAssignedAgents,
  sanitizeCategories,
  sanitizeTags,
  sanitizeValidUntil,
  toPublicDocument,
} from './documentRepository.ts';
import { isGeminiConfigured } from './geminiClient.ts';
import { createRateLimiter } from './rateLimiter.ts';
import { GeminiAndLocalSearchAdapter } from './searchAdapter.ts';
import type { AgentId, KnowledgeRole } from './types.ts';
import { VALID_AGENT_IDS, VALID_KNOWLEDGE_ROLES } from './types.ts';

export function createKnowledgeRouter() {
  const router = express.Router();
  const auditLogger = new KnowledgeAuditLogger();
  const authService = new KnowledgeAuthService(auditLogger);
  const repository = new KnowledgeDocumentRepository();
  const searchAdapter = new GeminiAndLocalSearchAdapter(repository);

  const authRateLimiter = createRateLimiter({
    name: 'knowledge-auth',
    windowMs: 60_000,
    maxRequests: 25,
    message: 'Zbyt wiele prób uwierzytelnienia. Odczekaj chwilę i spróbuj ponownie.',
  });

  const standardRateLimiter = createRateLimiter({
    name: 'knowledge-standard',
    windowMs: 60_000,
    maxRequests: 120,
  });

  const heavyRateLimiter = createRateLimiter({
    name: 'knowledge-heavy',
    windowMs: 60_000,
    maxRequests: 25,
    message: 'Przekroczono limit operacji przetwarzania / AI / OCR (25 / min).',
  });

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: MAX_KNOWLEDGE_UPLOAD_BYTES,
      files: 1,
    },
  });

  router.use(authService.attachAuthMiddleware());

  // =====================================
  // AUTHENTICATION & RBAC ENDPOINTS
  // =====================================

  router.get('/auth/status', authRateLimiter, async (req: KnowledgeAuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const init = await authService.isInitialized();
      res.json({
        initialized: init.initialized,
        passcodeConfigured: init.passcodeConfigured,
        authenticated: Boolean(req.knowledgeUser),
        user: req.knowledgeUser ?? null,
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/auth/setup', authRateLimiter, async (req: Request, res: Response, next: NextFunction) => {
    try {
      const username = typeof req.body?.username === 'string' ? req.body.username : '';
      const displayName = typeof req.body?.displayName === 'string' ? req.body.displayName : '';
      const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';

      const result = await authService.setupInitialAdmin({
        username,
        displayName,
        passcode,
        ip: extractClientIp(req),
      });

      res.status(201).json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Błąd konfiguracji administratora.';
      if (msg.includes('już skonfigurowane')) {
        res.status(409).json({ error: msg });
        return;
      }
      if (err instanceof Error) {
        res.status(400).json({ error: msg });
        return;
      }
      next(err);
    }
  });

  router.post('/auth/login', authRateLimiter, async (req: Request, res: Response, next: NextFunction) => {
    try {
      const username = typeof req.body?.username === 'string' ? req.body.username : '';
      const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';

      if (!username.trim() || !passcode) {
        res.status(400).json({ error: 'Podaj nazwę użytkownika oraz hasło dostępowe.' });
        return;
      }

      const session = await authService.login({
        username,
        passcode,
        ip: extractClientIp(req),
      });

      if (!session) {
        res.status(401).json({ error: 'Nieprawidłowa nazwa użytkownika lub hasło.' });
        return;
      }

      res.json(session);
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/auth/logout',
    authService.requireAuthenticated(),
    async (req: KnowledgeAuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        await authService.revokeToken(
          req.knowledgeTokenJti,
          req.knowledgeUser,
          extractClientIp(req)
        );
        res.json({ ok: true });
      } catch (err) {
        next(err);
      }
    }
  );

  router.get(
    '/auth/users',
    authService.requireAuthenticated(),
    authService.requireRole(['ADMIN']),
    standardRateLimiter,
    async (_req: Request, res: Response, next: NextFunction) => {
      try {
        const users = await authService.listUsers();
        res.json({ users });
      } catch (err) {
        next(err);
      }
    }
  );

  router.post(
    '/auth/users',
    authService.requireAuthenticated(),
    authService.requireRole(['ADMIN']),
    standardRateLimiter,
    async (req: KnowledgeAuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        const actor = req.knowledgeUser!;
        const username = typeof req.body?.username === 'string' ? req.body.username : '';
        const displayName = typeof req.body?.displayName === 'string' ? req.body.displayName : '';
        const role = (typeof req.body?.role === 'string' ? req.body.role.toUpperCase() : 'OPERATOR') as KnowledgeRole;
        const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';

        if (!VALID_KNOWLEDGE_ROLES.includes(role)) {
          throw new DocumentValidationError('Nieprawidłowa rola RBAC.', 400);
        }

        const user = await authService.createUser({
          actor,
          username,
          displayName,
          role,
          passcode,
          ip: extractClientIp(req),
        });
        res.status(201).json({ user });
      } catch (err) {
        if (err instanceof Error && !(err instanceof DocumentValidationError)) {
          res.status(400).json({ error: err.message });
          return;
        }
        next(err);
      }
    }
  );

  // =====================================
  // PROTECTED KNOWLEDGE ENDPOINTS
  // =====================================

  router.use(authService.requireAuthenticated());

  router.get(
    '/audit-log',
    authService.requireRole(['ADMIN', 'AUDITOR']),
    standardRateLimiter,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const limit = typeof req.query.limit === 'string' ? Number(req.query.limit) : 100;
        const entries = await auditLogger.list(Number.isFinite(limit) ? limit : 100);
        res.json({ entries });
      } catch (err) {
        next(err);
      }
    }
  );

  router.get('/status', standardRateLimiter, async (req: KnowledgeAuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const user = req.knowledgeUser!;
      const status = await searchAdapter.getSystemStatus(user.role);
      res.json(status);
    } catch (err) {
      next(err);
    }
  });

  router.get('/documents', standardRateLimiter, async (req: KnowledgeAuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const user = req.knowledgeUser!;
      const documents = await repository.listDocuments(user.role);
      res.json({ documents });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/documents',
    authService.requireRole(['ADMIN', 'OPERATOR']),
    heavyRateLimiter,
    upload.single('file'),
    async (req: KnowledgeAuthenticatedRequest, res: Response, next: NextFunction) => {
      const user = req.knowledgeUser!;
      try {
        const file = req.file;
        if (!file) {
          throw new DocumentValidationError('Nie załączono pliku dokumentu.');
        }

        const safeOriginalName = sanitizeDisplayFileName(file.originalname);
        const fileType = detectAndValidateFileType(
          safeOriginalName,
          file.mimetype,
          file.buffer
        );

        const rawTitle = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
        const title = rawTitle || safeOriginalName.replace(/\.[^.]+$/, '');
        const category =
          typeof req.body?.category === 'string' && req.body.category.trim()
            ? req.body.category.trim()
            : 'Ogólne';
        const categories = sanitizeCategories(req.body?.categories, category);
        const tags = sanitizeTags(req.body?.tags);
        const assignedAgents = sanitizeAssignedAgents(req.body?.assignedAgents);
        const allowedRoles = sanitizeAllowedRoles(req.body?.allowedRoles);
        const validUntil = sanitizeValidUntil(req.body?.validUntil);
        const isOutdated =
          req.body?.isOutdated === 'true' || req.body?.isOutdated === true;
        const syncGemini =
          req.body?.syncGemini === 'true' || req.body?.syncGemini === true;
        const requestedGcs =
          req.body?.syncGcs === 'true' ||
          req.body?.syncGcs === true ||
          String(req.body?.storageTarget || '').trim().toLowerCase() === 'gcs';

        if (requestedGcs && !getGoogleCloudConfigStatus().gcsFeaturesEnabled) {
          throw new DocumentValidationError(
            'Funkcje Google Cloud Storage w Knowledge Center są wyłączone — brak konfiguracji GCS_KNOWLEDGE_BUCKET / GOOGLE_SERVICE_ACCOUNT_EMAIL / GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY.',
            503
          );
        }

        const created = await repository.createDocument({
          title,
          originalFileName: safeOriginalName,
          fileType,
          mimeType: file.mimetype || 'application/octet-stream',
          buffer: file.buffer,
          category: categories[0] || category,
          categories,
          tags,
          assignedAgents,
          allowedRoles,
          validUntil,
          isOutdated,
          uploadedBy: user.username,
        });

        let finalDoc = created.document;
        let warning: string | null = null;

        if (finalDoc.ocrRequired) {
          warning =
            'Wykryto skanowany PDF bez warstwy tekstowej. Dokument oznaczono jako OCR_REQUIRED — przed użyciem przez agentów uruchom OCR.';
        } else if (syncGemini) {
          if (isGeminiConfigured()) {
            try {
              finalDoc = await searchAdapter.syncDocumentToGeminiFileSearch(
                created.document.id,
                created.geminiPayloadText
              );
            } catch (syncErr) {
              const refreshed = await repository.getDocumentById(created.document.id);
              if (refreshed) finalDoc = refreshed;
              warning =
                syncErr instanceof Error
                  ? syncErr.message
                  : 'Błąd synchronizacji z Gemini File Search.';
            }
          } else {
            warning =
              'Dokument został zapisany i zindeksowany lokalnie. Synchronizacja Gemini File Search wymaga ustawienia GEMINI_API_KEY po stronie serwera.';
          }
        }

        await auditLogger.record({
          actorId: user.id,
          actorName: user.displayName,
          actorRole: user.role,
          action: 'DOCUMENT_UPLOADED',
          targetDocumentId: finalDoc.id,
          outcome: 'SUCCESS',
          ip: extractClientIp(req),
          detail: `Wgrano dokument "${finalDoc.title}" (${finalDoc.fileType}, status: ${finalDoc.indexStatus}, kategorie: ${finalDoc.categories.join(', ')}).`,
        });

        res.status(201).json({
          document: toPublicDocument(finalDoc),
          chunksCount: created.chunks.length,
          warning,
        });
      } catch (err) {
        next(err);
      }
    }
  );

  router.get('/documents/:id', standardRateLimiter, async (req: KnowledgeAuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const user = req.knowledgeUser!;
      const id = String(req.params.id || '');
      const doc = await repository.getDocumentById(id);
      if (!doc) {
        res.status(404).json({ error: 'Nie znaleziono żądanego dokumentu.' });
        return;
      }
      if (!canRoleAccessDocument(doc, user.role)) {
        await auditLogger.record({
          actorId: user.id,
          actorName: user.displayName,
          actorRole: user.role,
          action: 'ACCESS_DENIED',
          targetDocumentId: doc.id,
          outcome: 'DENIED',
          ip: extractClientIp(req),
          detail: `Rola ${user.role} nie posiada dostępu do dokumentu "${doc.title}".`,
        });
        res.status(403).json({
          error: `Brak uprawnień roli ${user.role} do podglądu tego dokumentu.`,
        });
        return;
      }

      const chunks = await repository.getDocumentChunks(doc.id);
      res.json({
        document: toPublicDocument(doc),
        chunks,
      });
    } catch (err) {
      next(err);
    }
  });

  router.patch(
    '/documents/:id',
    authService.requireRole(['ADMIN', 'OPERATOR']),
    standardRateLimiter,
    async (req: KnowledgeAuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        const user = req.knowledgeUser!;
        const id = String(req.params.id || '');
        const existing = await repository.getDocumentById(id);
        if (!existing) {
          res.status(404).json({ error: 'Nie znaleziono dokumentu do aktualizacji.' });
          return;
        }
        if (!canRoleAccessDocument(existing, user.role)) {
          await auditLogger.record({
            actorId: user.id,
            actorName: user.displayName,
            actorRole: user.role,
            action: 'ACCESS_DENIED',
            targetDocumentId: existing.id,
            outcome: 'DENIED',
            ip: extractClientIp(req),
            detail: `Odmowa edycji dokumentu "${existing.title}" dla roli ${user.role}.`,
          });
          res.status(403).json({ error: 'Brak uprawnień do edycji tego dokumentu.' });
          return;
        }

        const patch: {
          title?: string;
          category?: string;
          categories?: string[];
          tags?: string[];
          assignedAgents?: AgentId[];
          allowedRoles?: KnowledgeRole[];
          isOutdated?: boolean;
          validUntil?: string | null;
        } = {};

        if (typeof req.body?.title === 'string') {
          if (!req.body.title.trim()) {
            throw new DocumentValidationError('Tytuł dokumentu nie może być pusty.');
          }
          patch.title = req.body.title.trim();
        }
        if (typeof req.body?.category === 'string' && req.body.category.trim()) {
          patch.category = req.body.category.trim();
        }
        if (req.body?.categories !== undefined) {
          patch.categories = sanitizeCategories(req.body.categories, patch.category);
        }
        if (req.body?.tags !== undefined) {
          patch.tags = sanitizeTags(req.body.tags);
        }
        if (req.body?.assignedAgents !== undefined) {
          patch.assignedAgents = sanitizeAssignedAgents(req.body.assignedAgents);
        }
        if (req.body?.allowedRoles !== undefined) {
          if (user.role !== 'ADMIN') {
            throw new DocumentValidationError(
              'Tylko rola ADMIN może zmieniać listę ról uprawnionych do dokumentu.',
              403
            );
          }
          patch.allowedRoles = sanitizeAllowedRoles(req.body.allowedRoles);
        }
        if (typeof req.body?.isOutdated === 'boolean') {
          patch.isOutdated = req.body.isOutdated;
        }
        if (req.body?.validUntil !== undefined) {
          patch.validUntil = sanitizeValidUntil(req.body.validUntil);
        }

        const updated = await repository.updateDocumentMetadata(id, patch, user.username);
        if (!updated) {
          res.status(404).json({ error: 'Nie znaleziono dokumentu do aktualizacji.' });
          return;
        }

        await auditLogger.record({
          actorId: user.id,
          actorName: user.displayName,
          actorRole: user.role,
          action: 'DOCUMENT_UPDATED',
          targetDocumentId: updated.id,
          outcome: 'SUCCESS',
          ip: extractClientIp(req),
          detail: `Zaktualizowano metadane dokumentu "${updated.title}" (wersja v${updated.version}).`,
        });

        res.json({ document: toPublicDocument(updated) });
      } catch (err) {
        next(err);
      }
    }
  );

  router.post(
    '/documents/:id/reindex',
    authService.requireRole(['ADMIN', 'OPERATOR']),
    heavyRateLimiter,
    async (req: KnowledgeAuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        const user = req.knowledgeUser!;
        const id = String(req.params.id || '');
        const existing = await repository.getDocumentById(id);
        if (!existing) {
          res.status(404).json({ error: 'Nie znaleziono dokumentu do reindeksacji.' });
          return;
        }
        if (!canRoleAccessDocument(existing, user.role)) {
          res.status(403).json({ error: 'Brak uprawnień do reindeksacji tego dokumentu.' });
          return;
        }

        const wantGemini = req.body?.syncGemini !== false && isGeminiConfigured();
        if (req.body?.syncGemini === true && !isGeminiConfigured()) {
          res.status(503).json({
            error:
              'Brak klucza GEMINI_API_KEY po stronie serwera — nie można zsynchronizować z Gemini File Search.',
          });
          return;
        }

        const updated = await searchAdapter.reindexDocument(id, wantGemini);
        await auditLogger.record({
          actorId: user.id,
          actorName: user.displayName,
          actorRole: user.role,
          action: 'DOCUMENT_REINDEXED',
          targetDocumentId: updated.id,
          outcome: 'SUCCESS',
          ip: extractClientIp(req),
          detail: `Reindeksacja dokumentu "${updated.title}" zakończona statusem ${updated.indexStatus}.`,
        });

        res.json({ document: toPublicDocument(updated) });
      } catch (err) {
        next(err);
      }
    }
  );

  router.post(
    '/documents/:id/ocr',
    authService.requireRole(['ADMIN', 'OPERATOR']),
    heavyRateLimiter,
    async (req: KnowledgeAuthenticatedRequest, res: Response, next: NextFunction) => {
      const user = req.knowledgeUser!;
      const id = String(req.params.id || '');
      try {
        const existing = await repository.getDocumentById(id);
        if (!existing) {
          res.status(404).json({ error: 'Nie znaleziono dokumentu do rozpoznania OCR.' });
          return;
        }
        if (!canRoleAccessDocument(existing, user.role)) {
          res.status(403).json({ error: 'Brak uprawnień do wykonania OCR na tym dokumencie.' });
          return;
        }

        await auditLogger.record({
          actorId: user.id,
          actorName: user.displayName,
          actorRole: user.role,
          action: 'OCR_STARTED',
          targetDocumentId: existing.id,
          outcome: 'SUCCESS',
          ip: extractClientIp(req),
          detail: `Rozpoczęto rozpoznawanie OCR dla dokumentu "${existing.title}".`,
        });

        const updated = await searchAdapter.runPdfOcrWithGemini(id, user.username);
        await auditLogger.record({
          actorId: user.id,
          actorName: user.displayName,
          actorRole: user.role,
          action: 'OCR_COMPLETED',
          targetDocumentId: updated.id,
          outcome: 'SUCCESS',
          ip: extractClientIp(req),
          detail: `Ukończono OCR dla "${updated.title}" (${updated.extractedCharsCount} znaków, ${updated.chunkCount} fragmentów).`,
        });

        res.json({ document: toPublicDocument(updated) });
      } catch (err) {
        await auditLogger.record({
          actorId: user.id,
          actorName: user.displayName,
          actorRole: user.role,
          action: 'OCR_FAILED',
          targetDocumentId: id,
          outcome: 'ERROR',
          ip: extractClientIp(req),
          detail: err instanceof Error ? err.message : 'Błąd OCR.',
        });
        if (
          err instanceof Error &&
          !(err instanceof DocumentValidationError) &&
          isGeminiConfigured()
        ) {
          res.status(502).json({ error: `Błąd usługi Gemini OCR: ${err.message}` });
          return;
        }
        next(err);
      }
    }
  );

  router.delete(
    '/documents/:id',
    authService.requireRole(['ADMIN']),
    standardRateLimiter,
    async (req: KnowledgeAuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        const user = req.knowledgeUser!;
        const id = String(req.params.id || '');
        const removed = await repository.deleteDocument(id);
        if (!removed) {
          res.status(404).json({ error: 'Nie znaleziono dokumentu do usunięcia.' });
          return;
        }

        await auditLogger.record({
          actorId: user.id,
          actorName: user.displayName,
          actorRole: user.role,
          action: 'DOCUMENT_DELETED',
          targetDocumentId: removed.id,
          outcome: 'SUCCESS',
          ip: extractClientIp(req),
          detail: `Usunięto dokument "${removed.title}" (${removed.originalFileName}).`,
        });

        res.json({ deletedId: removed.id });
      } catch (err) {
        next(err);
      }
    }
  );

  router.get('/search', standardRateLimiter, async (req: KnowledgeAuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const user = req.knowledgeUser!;
      const query = typeof req.query.q === 'string' ? req.query.q : '';
      const category =
        typeof req.query.category === 'string' ? req.query.category : undefined;
      const tag = typeof req.query.tag === 'string' ? req.query.tag : undefined;
      const documentId =
        typeof req.query.documentId === 'string' ? req.query.documentId : undefined;
      const rawAgent = typeof req.query.agentId === 'string' ? req.query.agentId : '';
      const agentId = VALID_AGENT_IDS.includes(rawAgent as AgentId)
        ? (rawAgent as AgentId)
        : undefined;
      const limit =
        typeof req.query.limit === 'string' ? Number(req.query.limit) : undefined;

      const hits = await searchAdapter.searchChunks({
        query,
        category,
        tag,
        agentId,
        documentId,
        viewerRole: user.role,
        limit: Number.isFinite(limit) ? limit : 40,
      });

      res.json({ hits });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/agent-test',
    authService.requireRole(['ADMIN', 'OPERATOR', 'AUDITOR']),
    heavyRateLimiter,
    async (req: KnowledgeAuthenticatedRequest, res: Response, next: NextFunction) => {
      const user = req.knowledgeUser!;
      try {
        const documentId =
          typeof req.body?.documentId === 'string' ? req.body.documentId.trim() : '';
        const agentId =
          typeof req.body?.agentId === 'string' ? (req.body.agentId.trim() as AgentId) : '';
        const question =
          typeof req.body?.question === 'string' ? req.body.question.trim() : '';
        const mode =
          req.body?.mode === 'LOCAL_EXCERPT_ONLY'
            ? 'LOCAL_EXCERPT_ONLY'
            : 'GEMINI_FILE_SEARCH';

        if (!documentId) {
          throw new DocumentValidationError('Wybierz dokument do testu wiedzy agenta.');
        }
        if (!VALID_AGENT_IDS.includes(agentId as AgentId)) {
          throw new DocumentValidationError('Wybierz prawidłowego agenta AI.');
        }
        if (!question) {
          throw new DocumentValidationError('Wpisz pytanie testowe dla agenta.');
        }

        if (mode === 'GEMINI_FILE_SEARCH' && !isGeminiConfigured()) {
          res.status(503).json({
            error:
              'Brak klucza GEMINI_API_KEY po stronie serwera. Skonfiguruj sekret GEMINI_API_KEY lub przełącz tryb na "Indeks lokalny (fragmenty)".',
          });
          return;
        }

        const result = await searchAdapter.testAgentKnowledge({
          documentId,
          agentId: agentId as AgentId,
          question,
          mode,
          viewerRole: user.role,
        });

        await auditLogger.record({
          actorId: user.id,
          actorName: user.displayName,
          actorRole: user.role,
          action: 'AGENT_KNOWLEDGE_TESTED',
          targetDocumentId: documentId,
          outcome: 'SUCCESS',
          ip: extractClientIp(req),
          detail: `Test wiedzy ${agentId} (${mode}) -> status cytowania: ${result.verificationStatus}.`,
        });

        res.json(result);
      } catch (err) {
        if (
          err instanceof Error &&
          !(err instanceof DocumentValidationError) &&
          req.body?.mode !== 'LOCAL_EXCERPT_ONLY' &&
          isGeminiConfigured()
        ) {
          res.status(502).json({
            error: `Błąd zapytania Gemini File Search: ${err.message}`,
          });
          return;
        }
        next(err);
      }
    }
  );

  router.post(
    '/orchestrator-query',
    standardRateLimiter,
    async (req: KnowledgeAuthenticatedRequest, res: Response, next: NextFunction) => {
      const user = req.knowledgeUser!;
      try {
        const command =
          typeof req.body?.command === 'string' ? req.body.command.trim() : '';
        if (!command) {
          throw new DocumentValidationError('Polecenie dla Orchestratora nie może być puste.');
        }

        const rawAgents = Array.isArray(req.body?.agentIds) ? req.body.agentIds : [];
        const agentIds = rawAgents
          .map((id: unknown) => String(id).trim() as AgentId)
          .filter((id: AgentId) => VALID_AGENT_IDS.includes(id));

        if (agentIds.length === 0) {
          throw new DocumentValidationError('Wymagana jest lista co najmniej jednego agenta.');
        }

        const result = await searchAdapter.queryForOrchestrator({
          command,
          agentIds,
          viewerRole: user.role,
        });

        await auditLogger.record({
          actorId: user.id,
          actorName: user.displayName,
          actorRole: user.role,
          action: 'ORCHESTRATOR_KNOWLEDGE_QUERY',
          outcome: 'SUCCESS',
          ip: extractClientIp(req),
          detail: `Orchestrator pobrał kontekst Knowledge Center dla ${agentIds.length} agentów (trafienia: ${result.totalHits}, zweryfikowane cyt.: ${result.totalVerifiedCitations}).`,
        });

        res.json(result);
      } catch (err) {
        next(err);
      }
    }
  );

  // Router-level error handler (Multer + Validation + Unexpected)
  router.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        res.status(413).json({ error: 'Plik przekracza maksymalny limit 15 MB.' });
        return;
      }
      res.status(400).json({ error: `Błąd przesyłania pliku: ${err.message}` });
      return;
    }

    if (err instanceof DocumentValidationError) {
      res.status(err.statusCode).json({ error: err.message });
      return;
    }

    console.error('[KNOWLEDGE API] Nieoczekiwany błąd serwera:', err);
    res.status(500).json({ error: 'Wewnętrzny błąd serwera podczas przetwarzania żądania.' });
  });

  return router;
}
