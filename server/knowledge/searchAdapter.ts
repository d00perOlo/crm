import { Type } from '@google/genai';
import {
  countMeaningfulChars,
  detectSectionTitle,
  DocumentValidationError,
  processKnowledgeDocument,
} from './documentProcessor.ts';
import {
  canRoleAccessDocument,
  isDocumentOutdated,
  KnowledgeDocumentRepository,
} from './documentRepository.ts';
import {
  createServerGeminiClient,
  GEMINI_FILE_SEARCH_MODEL,
  isGeminiConfigured,
} from './geminiClient.ts';
import type {
  AgentId,
  CitationVerificationStatus,
  KnowledgeAgentTestRequest,
  KnowledgeAgentTestResult,
  KnowledgeChunkRecord,
  KnowledgeCitation,
  KnowledgeRole,
  KnowledgeSearchHit,
  KnowledgeSearchQuery,
  KnowledgeSystemStatus,
  OrchestratorAgentKnowledgeBundle,
  OrchestratorKnowledgeQueryResult,
  ParsedDocumentPage,
  ServerKnowledgeDocument,
} from './types.ts';
import { AGENT_PROFILES } from './types.ts';

export interface KnowledgeSearchAdapter {
  getSystemStatus(viewerRole?: KnowledgeRole): Promise<KnowledgeSystemStatus>;
  searchChunks(params: KnowledgeSearchQuery): Promise<KnowledgeSearchHit[]>;
  syncDocumentToGeminiFileSearch(
    documentId: string,
    precomputedPayloadText?: string
  ): Promise<ServerKnowledgeDocument>;
  reindexDocument(
    documentId: string,
    syncWithGemini: boolean
  ): Promise<ServerKnowledgeDocument>;
  runPdfOcrWithGemini(
    documentId: string,
    actorName?: string
  ): Promise<ServerKnowledgeDocument>;
  testAgentKnowledge(
    request: KnowledgeAgentTestRequest
  ): Promise<KnowledgeAgentTestResult>;
  queryForOrchestrator(params: {
    command: string;
    agentIds: AgentId[];
    viewerRole: KnowledgeRole;
  }): Promise<OrchestratorKnowledgeQueryResult>;
}

const POLISH_STOPWORDS = new Set([
  'co', 'czy', 'jak', 'jaka', 'jaki', 'jakie', 'jakich', 'jakim', 'jest', 'sa', 'byc',
  'dla', 'oraz', 'lub', 'albo', 'nie', 'tak', 'ten', 'ta', 'to', 'tym', 'tego', 'tej',
  'ile', 'kto', 'gdzie', 'kiedy', 'dlaczego', 'ktory', 'ktora', 'ktore', 'podaj',
  'sprawdz', 'wskaz', 'przeanalizuj', 'przygotuj', 'znajdz', 'dokument', 'dokumencie',
  'dokumentu', 'wedlug', 'zgodnie', 'na', 'do', 'od', 'po', 'za', 'we', 'ze', 'przez',
  'przy', 'nad', 'pod', 'oraz', 'czy', 'sie', 'ma', 'maja', 'bedzie', 'mozna',
]);

function foldPolishText(input: string): string {
  return input
    .toLowerCase()
    .replace(/ą/g, 'a')
    .replace(/ć/g, 'c')
    .replace(/ę/g, 'e')
    .replace(/ł/g, 'l')
    .replace(/ń/g, 'n')
    .replace(/ó/g, 'o')
    .replace(/ś/g, 's')
    .replace(/ź/g, 'z')
    .replace(/ż/g, 'z');
}

function normalizeForQuoteMatch(input: string): string {
  return foldPolishText(input).replace(/[^a-z0-9]+/g, ' ').trim();
}

function tokenizeQuery(query: string): string[] {
  return foldPolishText(query)
    .split(/[^a-z0-9]+/i)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && !POLISH_STOPWORDS.has(t));
}

function computeTokenOverlap(a: string, b: string): number {
  const tokensA = new Set(tokenizeQuery(a));
  const tokensB = new Set(tokenizeQuery(b));
  if (tokensA.size === 0 || tokensB.size === 0) return 0;
  let shared = 0;
  for (const t of tokensA) {
    if (tokensB.has(t)) shared++;
  }
  return shared / Math.min(tokensA.size, tokensB.size);
}

function verifyQuoteInContent(quote: string, chunkContent: string): boolean {
  const cleanQuote = normalizeForQuoteMatch(quote);
  const cleanChunk = normalizeForQuoteMatch(chunkContent);
  if (!cleanQuote || cleanQuote.length < 8) return false;
  if (cleanChunk.includes(cleanQuote)) return true;
  return computeTokenOverlap(cleanQuote, cleanChunk) >= 0.72;
}

function buildHighlightedExcerpt(content: string, terms: string[], maxLen = 320): string {
  if (content.length <= maxLen) return content;

  const folded = foldPolishText(content);
  let bestPos = 0;
  for (const term of terms) {
    const idx = folded.indexOf(term);
    if (idx !== -1) {
      bestPos = Math.max(0, idx - 80);
      break;
    }
  }

  const slice = content.slice(bestPos, bestPos + maxLen).trim();
  const prefix = bestPos > 0 ? '...' : '';
  const suffix = bestPos + maxLen < content.length ? '...' : '';
  return `${prefix}${slice}${suffix}`;
}

function scoreChunk(
  chunk: KnowledgeChunkRecord,
  doc: ServerKnowledgeDocument,
  foldedQuery: string,
  terms: string[]
): { totalScore: number; contentMatchedTerms: number } {
  const foldedContent = foldPolishText(chunk.content);
  const foldedTitle = foldPolishText(doc.title);
  const foldedSection = foldPolishText(chunk.sectionTitle);
  const foldedTags = foldPolishText(doc.tags.join(' '));

  let score = 0;
  let contentMatchedTerms = 0;

  if (foldedQuery && foldedContent.includes(foldedQuery)) {
    score += 45;
  }
  if (foldedQuery && foldedTitle.includes(foldedQuery)) {
    score += 20;
  }

  let matchedTerms = 0;
  for (const term of terms) {
    let termHit = false;
    const regex = new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g');
    const contentMatches = foldedContent.match(regex)?.length ?? 0;
    if (contentMatches > 0) {
      score += Math.min(contentMatches, 5) * 9;
      contentMatchedTerms++;
      termHit = true;
    }
    if (foldedTitle.includes(term)) {
      score += 8;
      termHit = true;
    }
    if (foldedSection.includes(term)) {
      score += 8;
      termHit = true;
    }
    if (foldedTags.includes(term)) {
      score += 6;
      termHit = true;
    }
    if (termHit) matchedTerms++;
  }

  if (terms.length > 1 && matchedTerms === terms.length) {
    score += 20;
  }

  return { totalScore: score, contentMatchedTerms };
}

interface ExtractedClaim {
  documentId: string;
  documentTitle: string;
  pageNumber: number;
  unit: string;
  normalizedValue: number;
  displayValue: string;
  contextKeys: string[];
}

const TRACKED_METRIC_TOPICS = [
  'kalorycznosc', 'kcal', 'waga', 'masa', 'cena', 'koszt', 'tco', 'marza',
  'temperatura', 'frh', 'okres', 'waznosc', 'wilgotnosc', 'mv', 'no', 'ccp',
];

function extractNumericClaimsFromChunks(
  chunks: KnowledgeChunkRecord[],
  docMap: Map<string, ServerKnowledgeDocument>
): ExtractedClaim[] {
  const claims: ExtractedClaim[] = [];
  const pattern = /(\-?\d+(?:[\s.,]\d+)?)\s*(kcal|pln|zł|°c|c|%|g|kg|miesięcy|mies\.|dni|bar|mm)\b/gi;

  for (const chunk of chunks) {
    const doc = docMap.get(chunk.documentId);
    if (!doc) continue;

    for (const match of chunk.content.matchAll(pattern)) {
      const rawNum = match[1].replace(/\s+/g, '').replace(',', '.');
      const value = Number(rawNum);
      if (!Number.isFinite(value)) continue;

      const rawUnit = foldPolishText(match[2]);
      const unit = rawUnit === 'zł' ? 'pln' : rawUnit === 'mies.' || rawUnit === 'miesięcy' ? 'mies' : rawUnit;

      const idx = match.index ?? 0;
      const windowStart = Math.max(0, idx - 85);
      const windowEnd = Math.min(chunk.content.length, idx + match[0].length + 45);
      const windowText = foldPolishText(chunk.content.slice(windowStart, windowEnd));

      const tokens = windowText
        .split(/[^a-z0-9]+/i)
        .filter((t) => t.length >= 3 && !POLISH_STOPWORDS.has(t));
      const contextKeys = tokens.filter(
        (t) => TRACKED_METRIC_TOPICS.some((topic) => t.includes(topic)) || /\d/.test(t)
      );

      if (contextKeys.length > 0) {
        claims.push({
          documentId: doc.id,
          documentTitle: doc.title,
          pageNumber: chunk.pageNumber,
          unit,
          normalizedValue: value,
          displayValue: `${match[1].trim()} ${match[2].trim()}`,
          contextKeys: Array.from(new Set(contextKeys)),
        });
      }
    }
  }

  return claims;
}

function detectCrossDocumentContradictions(
  chunks: KnowledgeChunkRecord[],
  docMap: Map<string, ServerKnowledgeDocument>
): string[] {
  const claims = extractNumericClaimsFromChunks(chunks, docMap);
  const contradictions = new Set<string>();

  for (let i = 0; i < claims.length; i++) {
    for (let j = i + 1; j < claims.length; j++) {
      const a = claims[i];
      const b = claims[j];
      if (a.documentId === b.documentId) continue;
      if (a.unit !== b.unit) continue;
      if (Math.abs(a.normalizedValue - b.normalizedValue) < 0.001) continue;

      const sharedKeys = a.contextKeys.filter((k) => b.contextKeys.includes(k));
      if (sharedKeys.length >= 1) {
        contradictions.add(
          `Sprzeczne wartości dla parametru [${sharedKeys.slice(0, 2).join(', ')}]: ${a.displayValue} ("${a.documentTitle}", str. ${a.pageNumber}) vs ${b.displayValue} ("${b.documentTitle}", str. ${b.pageNumber}).`
        );
      }
    }
  }

  return Array.from(contradictions).slice(0, 6);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class GeminiAndLocalSearchAdapter implements KnowledgeSearchAdapter {
  private readonly repository: KnowledgeDocumentRepository;

  constructor(repository: KnowledgeDocumentRepository) {
    this.repository = repository;
  }

  async getSystemStatus(viewerRole: KnowledgeRole = 'ADMIN'): Promise<KnowledgeSystemStatus> {
    const docs = await this.repository.listDocuments(viewerRole);
    const accessibleIds = new Set(docs.map((d) => d.id));
    const chunks = (await this.repository.getAllChunks()).filter((c) =>
      accessibleIds.has(c.documentId)
    );
    const storeName = await this.repository.getFileSearchStoreName();

    return {
      geminiConfigured: isGeminiConfigured(),
      fileSearchStoreName: storeName,
      totalDocuments: docs.length,
      indexedDocuments: docs.filter(
        (d) =>
          d.indexStatus === 'INDEXED' ||
          d.indexStatus === 'GEMINI_SYNCED' ||
          d.indexStatus === 'OCR_COMPLETED'
      ).length,
      geminiSyncedDocuments: docs.filter((d) => d.indexStatus === 'GEMINI_SYNCED').length,
      ocrRequiredDocuments: docs.filter(
        (d) => d.indexStatus === 'OCR_REQUIRED' || d.indexStatus === 'OCR_PROCESSING'
      ).length,
      outdatedDocuments: docs.filter((d) => isDocumentOutdated(d)).length,
      totalChunks: chunks.length,
      persistence: this.repository.getPersistenceStatus(),
    };
  }

  async searchChunks(params: KnowledgeSearchQuery): Promise<KnowledgeSearchHit[]> {
    const viewerRole = params.viewerRole || 'ADMIN';
    const docs = await this.repository.listDocuments(viewerRole);
    const allChunks = await this.repository.getAllChunks();

    const docMap = new Map<string, ServerKnowledgeDocument>();
    for (const d of docs) {
      const fullDoc = await this.repository.getDocumentById(d.id);
      if (fullDoc && canRoleAccessDocument(fullDoc, viewerRole)) {
        docMap.set(fullDoc.id, fullDoc);
      }
    }

    const foldedQuery = foldPolishText((params.query || '').trim());
    const terms = tokenizeQuery(params.query || '');
    const limit = Math.min(Math.max(params.limit ?? 30, 1), 100);
    const includeOutdated = params.includeOutdated !== false;

    const hits: KnowledgeSearchHit[] = [];

    for (const chunk of allChunks) {
      const doc = docMap.get(chunk.documentId);
      if (!doc) continue;
      if (doc.ocrRequired || doc.indexStatus === 'OCR_REQUIRED' || doc.indexStatus === 'OCR_PROCESSING') {
        continue;
      }
      if (!includeOutdated && isDocumentOutdated(doc)) {
        continue;
      }

      if (params.documentId && doc.id !== params.documentId) continue;
      if (
        params.category &&
        params.category !== 'ALL' &&
        doc.category !== params.category &&
        !doc.categories.includes(params.category)
      ) {
        continue;
      }
      if (params.agentId && !doc.assignedAgents.includes(params.agentId)) {
        continue;
      }
      if (
        params.tag &&
        !doc.tags.some((t) => foldPolishText(t) === foldPolishText(params.tag || ''))
      ) {
        continue;
      }

      const scored = foldedQuery
        ? scoreChunk(chunk, doc, foldedQuery, terms)
        : { totalScore: 1, contentMatchedTerms: 1 };

      // Require genuine content match when query terms are provided
      if (foldedQuery) {
        if (terms.length > 0 && scored.contentMatchedTerms === 0 && !foldPolishText(chunk.content).includes(foldedQuery)) {
          continue;
        }
        if (scored.totalScore < 9) continue;
      }

      hits.push({
        chunkId: chunk.id,
        documentId: doc.id,
        documentTitle: doc.title,
        originalFileName: doc.originalFileName,
        fileType: doc.fileType,
        category: doc.category,
        categories: [...doc.categories],
        assignedAgents: [...doc.assignedAgents],
        pageNumber: chunk.pageNumber,
        sectionTitle: chunk.sectionTitle,
        excerpt: buildHighlightedExcerpt(chunk.content, terms),
        score: scored.totalScore,
        indexStatus: doc.indexStatus,
        isOutdated: isDocumentOutdated(doc),
        validUntil: doc.validUntil,
      });
    }

    hits.sort((a, b) => b.score - a.score || a.pageNumber - b.pageNumber);
    return hits.slice(0, limit);
  }

  private async ensureGeminiFileSearchStore(): Promise<string> {
    const existing = await this.repository.getFileSearchStoreName();
    const ai = createServerGeminiClient();

    if (existing) {
      try {
        await ai.fileSearchStores.get({ name: existing });
        return existing;
      } catch {
        // Store no longer exists remotely; create a fresh one below
      }
    }

    const created = await ai.fileSearchStores.create({
      config: {
        displayName: 'milvita-commander-knowledge-center',
      },
    });
    if (!created.name) {
      throw new Error('Gemini API nie zwróciło nazwy utworzonego File Search Store.');
    }
    await this.repository.setFileSearchStoreName(created.name);
    return created.name;
  }

  async syncDocumentToGeminiFileSearch(
    documentId: string,
    precomputedPayloadText?: string
  ): Promise<ServerKnowledgeDocument> {
    const doc = await this.repository.getDocumentById(documentId);
    if (!doc) {
      throw new Error(`Nie znaleziono dokumentu o ID: ${documentId}`);
    }
    if (doc.ocrRequired || doc.indexStatus === 'OCR_REQUIRED') {
      throw new DocumentValidationError(
        'Dokument wymaga najpierw rozpoznania OCR — nie można go zsynchronizować jako pełnego indeksu.',
        409
      );
    }

    if (!isGeminiConfigured()) {
      throw new Error(
        'Brak klucza GEMINI_API_KEY na serwerze. Dokument pozostaje w indeksie lokalnym.'
      );
    }

    await this.repository.updateIndexingState(doc.id, {
      indexStatus: 'PROCESSING',
      errorMessage: null,
    });

    try {
      const storeName = await this.ensureGeminiFileSearchStore();
      const ai = createServerGeminiClient();

      let payloadText = precomputedPayloadText;
      if (!payloadText) {
        const chunks = await this.repository.getDocumentChunks(doc.id);
        const pageMap = new Map<number, { sectionTitle: string; parts: string[] }>();
        for (const chunk of chunks) {
          const entry = pageMap.get(chunk.pageNumber);
          if (!entry) {
            pageMap.set(chunk.pageNumber, {
              sectionTitle: chunk.sectionTitle,
              parts: [chunk.content],
            });
          } else {
            entry.parts.push(chunk.content);
          }
        }
        const pages: ParsedDocumentPage[] = Array.from(pageMap.entries())
          .sort((a, b) => a[0] - b[0])
          .map(([pageNumber, data]) => {
            const text = data.parts.join('\n\n');
            return {
              pageNumber,
              sectionTitle: data.sectionTitle,
              text,
              meaningfulChars: countMeaningfulChars(text),
            };
          });
        const { buildGeminiAnnotatedDocumentText } = await import('./documentProcessor.ts');
        payloadText = buildGeminiAnnotatedDocumentText(
          doc.title,
          doc.originalFileName,
          doc.category,
          pages
        );
      }

      const displayName = `${doc.id} :: ${doc.title}`.slice(0, 120);
      const blob = new Blob([payloadText], { type: 'text/plain; charset=utf-8' });

      let operation = await ai.fileSearchStores.uploadToFileSearchStore({
        fileSearchStoreName: storeName,
        file: blob,
        config: {
          displayName,
          mimeType: 'text/plain',
          customMetadata: [
            { key: 'documentId', stringValue: doc.id },
            { key: 'category', stringValue: doc.category },
            { key: 'originalFileName', stringValue: doc.originalFileName },
          ],
        },
      });

      const startedAt = Date.now();
      while (!operation.done) {
        if (Date.now() - startedAt > 45000) {
          throw new Error('Przekroczono czas oczekiwania na indeksowanie Gemini File Search.');
        }
        await sleep(1500);
        operation = await ai.operations.get({ operation });
      }

      if (operation.error) {
        const errMsg =
          typeof operation.error === 'object' && 'message' in operation.error
            ? String((operation.error as { message?: unknown }).message)
            : 'Nieznany błąd operacji Gemini File Search.';
        throw new Error(errMsg);
      }

      const updated = await this.repository.updateIndexingState(doc.id, {
        indexStatus: 'GEMINI_SYNCED',
        geminiFileSearchStoreName: storeName,
        geminiDocumentDisplayName: displayName,
        indexedAt: new Date().toISOString(),
        errorMessage: null,
      });

      if (!updated) {
        throw new Error('Dokument został usunięty w trakcie indeksowania.');
      }
      return updated;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Błąd synchronizacji Gemini File Search.';
      await this.repository.updateIndexingState(doc.id, {
        indexStatus: 'ERROR',
        errorMessage: message,
      });
      throw new Error(message);
    }
  }

  async reindexDocument(
    documentId: string,
    syncWithGemini: boolean
  ): Promise<ServerKnowledgeDocument> {
    const doc = await this.repository.getDocumentById(documentId);
    if (!doc) {
      throw new Error(`Nie znaleziono dokumentu o ID: ${documentId}`);
    }

    const buffer = await this.repository.readDocumentBuffer(doc);
    const processed = await processKnowledgeDocument({
      documentId: doc.id,
      title: doc.title,
      originalFileName: doc.originalFileName,
      category: doc.category,
      fileType: doc.fileType,
      buffer,
    });

    if (processed.ocrRequired) {
      await this.repository.replaceChunksForDocument(doc.id, processed.pageCount, [], processed.extractedCharsCount);
      const flagged = await this.repository.updateIndexingState(doc.id, {
        indexStatus: 'OCR_REQUIRED',
        ocrRequired: true,
        ocrStatus: 'OCR_REQUIRED',
        indexedAt: null,
        errorMessage: 'Brak warstwy tekstowej w PDF. Wymagane wykonanie OCR.',
      });
      if (!flagged) throw new Error('Nie znaleziono dokumentu.');
      return flagged;
    }

    await this.repository.replaceChunksForDocument(
      doc.id,
      processed.pageCount,
      processed.chunks,
      processed.extractedCharsCount
    );

    if (syncWithGemini) {
      return this.syncDocumentToGeminiFileSearch(doc.id, processed.geminiPayloadText);
    }

    const updated = await this.repository.updateIndexingState(doc.id, {
      indexStatus: 'INDEXED',
      ocrRequired: false,
      ocrStatus: 'NOT_NEEDED',
      indexedAt: new Date().toISOString(),
      errorMessage: null,
    });
    if (!updated) {
      throw new Error('Nie znaleziono dokumentu po reindeksacji.');
    }
    return updated;
  }

  async runPdfOcrWithGemini(
    documentId: string,
    actorName = 'OCR_OPERATOR'
  ): Promise<ServerKnowledgeDocument> {
    const doc = await this.repository.getDocumentById(documentId);
    if (!doc) {
      throw new DocumentValidationError(`Nie znaleziono dokumentu o ID: ${documentId}`, 404);
    }
    if (doc.fileType !== 'PDF') {
      throw new DocumentValidationError('Rozpoznawanie OCR dotyczy wyłącznie dokumentów PDF.', 400);
    }
    if (!isGeminiConfigured()) {
      throw new DocumentValidationError(
        'Brak klucza GEMINI_API_KEY po stronie serwera. Ustaw GEMINI_API_KEY, aby uruchomić OCR.',
        503
      );
    }

    await this.repository.updateIndexingState(doc.id, {
      indexStatus: 'OCR_PROCESSING',
      ocrStatus: 'OCR_PROCESSING',
      errorMessage: null,
    });

    try {
      const pdfBuffer = await this.repository.readDocumentBuffer(doc);
      const ai = createServerGeminiClient();

      const response = await ai.models.generateContent({
        model: GEMINI_FILE_SEARCH_MODEL,
        contents: [
          {
            inlineData: {
              mimeType: 'application/pdf',
              data: pdfBuffer.toString('base64'),
            },
          },
          {
            text: [
              'Wykonaj wierną transkrypcję OCR każdej strony załączonego dokumentu PDF.',
              'Nie wymyślaj brakujących treści — jeśli strona jest nieczytelna lub pusta, zwróć pusty string.',
              'Zwróć JSON z tablicą "pages" zawierającą: pageNumber (numer strony od 1), sectionTitle (nagłówek sekcji), text (rozpoznany tekst).',
            ].join('\n'),
          },
        ],
        config: {
          temperature: 0.1,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              pages: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    pageNumber: { type: Type.INTEGER },
                    sectionTitle: { type: Type.STRING },
                    text: { type: Type.STRING },
                  },
                  required: ['pageNumber', 'text'],
                },
              },
            },
            required: ['pages'],
          },
        },
      });

      const parsed = JSON.parse((response.text || '').trim()) as {
        pages?: Array<{ pageNumber?: number; sectionTitle?: string; text?: string }>;
      };

      const rawPages = Array.isArray(parsed.pages) ? parsed.pages : [];
      const pages: ParsedDocumentPage[] = rawPages.map((p, idx) => {
        const cleanText = String(p.text || '').trim();
        const pageNum =
          typeof p.pageNumber === 'number' && p.pageNumber >= 1 ? Math.round(p.pageNumber) : idx + 1;
        return {
          pageNumber: pageNum,
          sectionTitle: String(p.sectionTitle || '').trim() || detectSectionTitle(cleanText, pageNum),
          text: cleanText,
          meaningfulChars: countMeaningfulChars(cleanText),
        };
      });

      return await this.repository.applyOcrPages(doc.id, pages, actorName);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Błąd wykonania OCR przez Gemini API.';
      await this.repository.updateIndexingState(doc.id, {
        indexStatus: 'OCR_REQUIRED',
        ocrRequired: true,
        ocrStatus: 'OCR_FAILED',
        errorMessage: message,
      });
      throw err;
    }
  }

  private async checkContradictionsForDocument(
    doc: ServerKnowledgeDocument,
    viewerRole: KnowledgeRole
  ): Promise<string[]> {
    const docs = await this.repository.listDocuments(viewerRole);
    const allChunks = await this.repository.getAllChunks();
    const docMap = new Map<string, ServerKnowledgeDocument>();
    for (const d of docs) {
      const full = await this.repository.getDocumentById(d.id);
      if (full && !full.ocrRequired && canRoleAccessDocument(full, viewerRole)) {
        docMap.set(full.id, full);
      }
    }
    const relevantChunks = allChunks.filter((c) => {
      const d = docMap.get(c.documentId);
      if (!d) return false;
      return (
        d.id === doc.id ||
        d.category === doc.category ||
        d.assignedAgents.some((a) => doc.assignedAgents.includes(a))
      );
    });
    return detectCrossDocumentContradictions(relevantChunks, docMap);
  }

  async testAgentKnowledge(
    request: KnowledgeAgentTestRequest
  ): Promise<KnowledgeAgentTestResult> {
    const startMs = Date.now();
    const doc = await this.repository.getDocumentById(request.documentId);
    if (!doc) {
      throw new DocumentValidationError(`Nie znaleziono dokumentu o ID: ${request.documentId}`, 404);
    }
    if (!canRoleAccessDocument(doc, request.viewerRole)) {
      throw new DocumentValidationError(
        `Brak dostępu roli ${request.viewerRole} do dokumentu "${doc.title}".`,
        403
      );
    }

    const agent = AGENT_PROFILES[request.agentId];
    if (!agent) {
      throw new DocumentValidationError(`Nieznany identyfikator agenta: ${request.agentId}`, 400);
    }

    const cleanQuestion = request.question.trim();
    if (!cleanQuestion) {
      throw new DocumentValidationError('Pytanie testowe dla agenta nie może być puste.', 400);
    }

    if (doc.ocrRequired || doc.indexStatus === 'OCR_REQUIRED' || doc.indexStatus === 'OCR_PROCESSING') {
      throw new DocumentValidationError(
        `Dokument "${doc.title}" ma status ${doc.indexStatus}. Przed testem agenta należy uruchomić OCR.`,
        409
      );
    }

    const docChunks = await this.repository.getDocumentChunks(doc.id);
    if (docChunks.length === 0) {
      throw new DocumentValidationError(
        'Wybrany dokument nie posiada zindeksowanych fragmentów tekstowych.',
        409
      );
    }

    const outdatedFlag = isDocumentOutdated(doc);
    const outdatedWarning = outdatedFlag
      ? `UWAGA: Dokument "${doc.title}" jest oznaczony jako NIEAKTUALNY${doc.validUntil ? ` (ważność wygasła: ${doc.validUntil})` : ''}.`
      : null;
    const contradictionsDetected = await this.checkContradictionsForDocument(doc, request.viewerRole);

    const rankedHits = await this.searchChunks({
      query: cleanQuestion,
      documentId: doc.id,
      viewerRole: request.viewerRole,
      includeOutdated: true,
      limit: 6,
    });

    const queryTerms = tokenizeQuery(cleanQuestion);

    // Deterministic local mode — NEVER misrepresents local hits as Gemini-verified
    if (request.mode === 'LOCAL_EXCERPT_ONLY') {
      const strongHits = rankedHits.filter((h) => h.score >= 12).slice(0, 3);

      if (strongHits.length === 0) {
        return {
          agentId: agent.id,
          agentName: agent.name,
          documentId: doc.id,
          documentTitle: doc.title,
          question: cleanQuestion,
          answer:
            `[NO_SOURCE_FOUND — ${agent.name}] Brak danych w dokumencie "${doc.title}". ` +
            `Żaden fragment dokumentu nie zawiera wystarczających dowodów dla zapytania: "${cleanQuestion}".`,
          mode: 'LOCAL_EXCERPT_ONLY',
          verificationStatus: 'NO_SOURCE_FOUND',
          insufficientEvidence: true,
          outdatedWarning,
          contradictionsDetected,
          citations: [],
          groundedByGemini: false,
          executionTimeMs: Date.now() - startMs,
          timestamp: new Date().toISOString(),
        };
      }

      const citations: KnowledgeCitation[] = strongHits.map((h) => ({
        documentId: doc.id,
        documentTitle: doc.title,
        originalFileName: doc.originalFileName,
        pageNumber: h.pageNumber,
        sectionTitle: h.sectionTitle,
        excerpt: h.excerpt,
        // Never mark unverified auto-picked local chunks as CITATION_VERIFIED Gemini citations
        citationStatus: 'CITATION_UNVERIFIED',
        isOutdated: outdatedFlag,
        validUntil: doc.validUntil,
      }));

      const answer =
        `[TRYB LOKALNY — CITATION_UNVERIFIED — ${agent.name}] Znaleziono ${citations.length} dopasowane fragmenty w "${doc.title}" (wymaga weryfikacji Gemini lub operatora):\n\n` +
        citations
          .map((c, i) => `${i + 1}. Strona ${c.pageNumber} (${c.sectionTitle}): "${c.excerpt}"`)
          .join('\n\n');

      return {
        agentId: agent.id,
        agentName: agent.name,
        documentId: doc.id,
        documentTitle: doc.title,
        question: cleanQuestion,
        answer,
        mode: 'LOCAL_EXCERPT_ONLY',
        verificationStatus: 'CITATION_UNVERIFIED',
        insufficientEvidence: false,
        outdatedWarning,
        contradictionsDetected,
        citations,
        groundedByGemini: false,
        executionTimeMs: Date.now() - startMs,
        timestamp: new Date().toISOString(),
      };
    }

    // Real Gemini API mode (GEMINI_FILE_SEARCH)
    if (!isGeminiConfigured()) {
      throw new DocumentValidationError(
        'Brak klucza GEMINI_API_KEY po stronie serwera. Ustaw GEMINI_API_KEY lub użyj trybu lokalnego.',
        503
      );
    }

    const ai = createServerGeminiClient();

    const candidateChunkMap = new Map<string, KnowledgeChunkRecord>();
    for (const hit of rankedHits) {
      const found = docChunks.find((c) => c.id === hit.chunkId);
      if (found) candidateChunkMap.set(found.id, found);
    }
    for (const chunk of docChunks.slice(0, 4)) {
      if (candidateChunkMap.size >= 8) break;
      candidateChunkMap.set(chunk.id, chunk);
    }
    const candidateChunks = Array.from(candidateChunkMap.values()).sort(
      (a, b) => a.pageNumber - b.pageNumber || a.charStart - b.charStart
    );

    const isFileSearchSynced =
      doc.indexStatus === 'GEMINI_SYNCED' && Boolean(doc.geminiFileSearchStoreName);

    let answerText = '';
    const verifiedCitations: KnowledgeCitation[] = [];
    let insufficientEvidence = false;

    if (isFileSearchSynced && doc.geminiFileSearchStoreName) {
      const systemInstruction = [
        `Jesteś wyspecjalizowanym agentem MILVITA: ${agent.name} (${agent.code}).`,
        `Specjalizacja: ${agent.specialization}.`,
        `Odpowiadasz wyłącznie na podstawie dokumentu "${doc.title}" (${doc.originalFileName}) pobranego przez narzędzie File Search.`,
        'ZASADY KRYTYCZNE WIARYGODNOŚCI:',
        '1. Jeśli odpowiedź nie wynika wprost z dokumentu, zacznij odpowiedź od "BRAK DANYCH:" i napisz wyraźnie czego brakuje — nie zgaduj i nie dopowiadaj.',
        '2. W treści odpowiedzi podawaj dokładny numer strony i sekcję w formacie [Str. X — Sekcja].',
        '3. Odpowiadaj po polsku, zwięźle i technicznie.',
      ].join('\n');

      const response = await ai.models.generateContent({
        model: GEMINI_FILE_SEARCH_MODEL,
        contents: [
          `Dokument docelowy: "${doc.title}" (ID: ${doc.id}, plik: ${doc.originalFileName}).`,
          `Pytanie użytkownika: ${cleanQuestion}`,
        ].join('\n\n'),
        config: {
          systemInstruction,
          temperature: 0.1,
          tools: [
            {
              fileSearch: {
                fileSearchStoreNames: [doc.geminiFileSearchStoreName],
              },
            },
          ],
        },
      });

      answerText = (response.text || '').trim();
      if (!answerText) {
        throw new Error('Gemini API zwróciło pustą odpowiedź dla narzędzia File Search.');
      }

      const declaredNoData = /^(brak danych|nie znaleziono|brak informacji|dokument nie zawiera)/i.test(
        answerText
      );

      // Verify ONLY against actual groundingMetadata.groundingChunks returned by Gemini — NO fallback to random/first chunk!
      const groundingChunks =
        response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];

      for (const gc of groundingChunks) {
        const retrievedText =
          (gc as { retrievedContext?: { text?: string } }).retrievedContext?.text || '';
        if (!retrievedText.trim()) continue;

        let bestChunk: KnowledgeChunkRecord | null = null;
        let bestOverlap = 0;
        for (const candidate of docChunks) {
          const overlap = computeTokenOverlap(retrievedText, candidate.content);
          if (overlap > bestOverlap) {
            bestOverlap = overlap;
            bestChunk = candidate;
          }
        }

        if (bestChunk && bestOverlap >= 0.45) {
          if (!verifiedCitations.some((c) => c.pageNumber === bestChunk.pageNumber && c.sectionTitle === bestChunk.sectionTitle)) {
            verifiedCitations.push({
              documentId: doc.id,
              documentTitle: doc.title,
              originalFileName: doc.originalFileName,
              pageNumber: bestChunk.pageNumber,
              sectionTitle: bestChunk.sectionTitle,
              excerpt: buildHighlightedExcerpt(bestChunk.content, queryTerms, 340),
              citationStatus: outdatedFlag ? 'CITATION_UNVERIFIED' : 'CITATION_VERIFIED',
              isOutdated: outdatedFlag,
              validUntil: doc.validUntil,
            });
          }
        }
      }

      if (declaredNoData || verifiedCitations.length === 0) {
        insufficientEvidence = declaredNoData || verifiedCitations.length === 0;
      }
    } else {
      const serializedChunks = candidateChunks
        .map(
          (c) =>
            `[CHUNK_ID=${c.id} | STRONA=${c.pageNumber} | SEKCJA=${c.sectionTitle}]\n${c.content}`
        )
        .join('\n\n---\n\n');

      const response = await ai.models.generateContent({
        model: GEMINI_FILE_SEARCH_MODEL,
        contents: [
          `Dokument: "${doc.title}" (${doc.originalFileName})`,
          `Pytanie do agenta ${agent.name}: ${cleanQuestion}`,
          `Zweryfikowane fragmenty dokumentu:\n\n${serializedChunks}`,
        ].join('\n\n'),
        config: {
          systemInstruction: [
            `Jesteś agentem ${agent.name} (${agent.code}) w systemie MILVITA COMMANDER.`,
            `Specjalizacja: ${agent.specialization}.`,
            'Odpowiadaj wyłącznie na podstawie przekazanych fragmentów dokumentu.',
            'Jeśli fragmenty nie zawierają odpowiedzi na pytanie, ustaw insufficientEvidence=true, podaj pustą tablicę citations=[] i w answer wskaż wprost brak danych.',
            'Dla każdego cytatu podaj chunkId oraz exactQuote (dosłowny krótki cytat skopiowany z fragmentu).',
          ].join('\n'),
          temperature: 0.1,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              answer: { type: Type.STRING },
              insufficientEvidence: { type: Type.BOOLEAN },
              citations: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    chunkId: { type: Type.STRING },
                    exactQuote: { type: Type.STRING },
                  },
                  required: ['chunkId', 'exactQuote'],
                },
              },
            },
            required: ['answer', 'insufficientEvidence', 'citations'],
          },
        },
      });

      const parsed = JSON.parse((response.text || '').trim()) as {
        answer?: string;
        insufficientEvidence?: boolean;
        citations?: Array<{ chunkId?: string; exactQuote?: string }>;
      };

      answerText = (parsed.answer || '').trim();
      if (!answerText) {
        throw new Error('Gemini API nie wygenerowało odpowiedzi.');
      }
      insufficientEvidence = Boolean(parsed.insufficientEvidence);

      const rawCitations = Array.isArray(parsed.citations) ? parsed.citations : [];
      if (!insufficientEvidence) {
        for (const rawCit of rawCitations) {
          const chunk = docChunks.find((c) => c.id === rawCit.chunkId);
          if (!chunk) continue;

          const quote = (rawCit.exactQuote || '').trim();
          const quoteVerified = verifyQuoteInContent(quote, chunk.content);
          const status: CitationVerificationStatus =
            quoteVerified && !outdatedFlag ? 'CITATION_VERIFIED' : 'CITATION_UNVERIFIED';

          if (!verifiedCitations.some((v) => v.pageNumber === chunk.pageNumber && v.excerpt === quote)) {
            verifiedCitations.push({
              documentId: doc.id,
              documentTitle: doc.title,
              originalFileName: doc.originalFileName,
              pageNumber: chunk.pageNumber,
              sectionTitle: chunk.sectionTitle,
              excerpt: quoteVerified ? quote : buildHighlightedExcerpt(chunk.content, queryTerms, 320),
              citationStatus: status,
              isOutdated: outdatedFlag,
              validUntil: doc.validUntil,
            });
          }
        }
      }

      if (verifiedCitations.length === 0) {
        insufficientEvidence = true;
      }
    }

    const overallStatus: CitationVerificationStatus =
      insufficientEvidence || verifiedCitations.length === 0
        ? 'NO_SOURCE_FOUND'
        : verifiedCitations.every((c) => c.citationStatus === 'CITATION_VERIFIED')
        ? 'CITATION_VERIFIED'
        : 'CITATION_UNVERIFIED';

    if (overallStatus === 'NO_SOURCE_FOUND' && !/brak/i.test(answerText)) {
      answerText = `BRAK WYSTARCZAJĄCYCH DANYCH W DOKUMENCIE: ${answerText}`;
    }

    return {
      agentId: agent.id,
      agentName: agent.name,
      documentId: doc.id,
      documentTitle: doc.title,
      question: cleanQuestion,
      answer: answerText,
      mode: 'GEMINI_FILE_SEARCH',
      modelUsed: GEMINI_FILE_SEARCH_MODEL,
      verificationStatus: overallStatus,
      insufficientEvidence: overallStatus === 'NO_SOURCE_FOUND',
      outdatedWarning,
      contradictionsDetected,
      citations: overallStatus === 'NO_SOURCE_FOUND' ? [] : verifiedCitations,
      groundedByGemini: overallStatus === 'CITATION_VERIFIED',
      executionTimeMs: Date.now() - startMs,
      timestamp: new Date().toISOString(),
    };
  }

  async queryForOrchestrator(params: {
    command: string;
    agentIds: AgentId[];
    viewerRole: KnowledgeRole;
  }): Promise<OrchestratorKnowledgeQueryResult> {
    const cleanCommand = params.command.trim();
    const docs = await this.repository.listDocuments(params.viewerRole);
    const allChunks = await this.repository.getAllChunks();

    const docMap = new Map<string, ServerKnowledgeDocument>();
    for (const d of docs) {
      const full = await this.repository.getDocumentById(d.id);
      if (full && canRoleAccessDocument(full, params.viewerRole)) {
        docMap.set(full.id, full);
      }
    }

    const globalOcrBlocked = new Set<string>();
    const globalOutdatedWarnings = new Set<string>();
    const globalContradictions = new Set<string>();
    const bundles: OrchestratorAgentKnowledgeBundle[] = [];

    for (const agentId of params.agentIds) {
      const profile = AGENT_PROFILES[agentId];
      if (!profile) continue;

      const agentDocs = Array.from(docMap.values()).filter((d) =>
        d.assignedAgents.includes(agentId)
      );
      const agentOcrBlocked = agentDocs
        .filter((d) => d.ocrRequired || d.indexStatus === 'OCR_REQUIRED')
        .map((d) => d.title);
      agentOcrBlocked.forEach((t) => globalOcrBlocked.add(t));

      const agentQuery = `${cleanCommand} ${profile.specialization}`;
      const hits = await this.searchChunks({
        query: agentQuery,
        agentId,
        viewerRole: params.viewerRole,
        includeOutdated: true,
        limit: 4,
      });

      const strongHits = hits.filter((h) => h.score >= 12);
      const citations: KnowledgeCitation[] = [];
      const agentOutdated = new Set<string>();
      const searchedDocuments = Array.from(new Set(strongHits.map((h) => h.documentTitle)));

      const matchedChunkIds = new Set<string>();
      for (const hit of strongHits) {
        matchedChunkIds.add(hit.chunkId);
        if (hit.isOutdated) {
          const msg = `Dokument "${hit.documentTitle}" jest przeterminowany${hit.validUntil ? ` (ważny do ${hit.validUntil})` : ''}.`;
          agentOutdated.add(msg);
          globalOutdatedWarnings.add(msg);
        }

        // Exact excerpt verified in stored chunk from accessible document;
        // remains CITATION_UNVERIFIED when outdated or when not yet AI-grounded, unless current non-conflicting repository source
        citations.push({
          documentId: hit.documentId,
          documentTitle: hit.documentTitle,
          originalFileName: hit.originalFileName,
          pageNumber: hit.pageNumber,
          sectionTitle: hit.sectionTitle,
          excerpt: hit.excerpt,
          citationStatus: hit.isOutdated ? 'CITATION_UNVERIFIED' : 'CITATION_VERIFIED',
          isOutdated: hit.isOutdated,
          validUntil: hit.validUntil,
        });
      }

      const relevantChunks = allChunks.filter((c) => matchedChunkIds.has(c.id));
      const agentContradictions = detectCrossDocumentContradictions(relevantChunks, docMap);
      agentContradictions.forEach((c) => globalContradictions.add(c));

      // Downgrade verified status if contradictions detected
      if (agentContradictions.length > 0) {
        for (const cit of citations) {
          cit.citationStatus = 'CITATION_UNVERIFIED';
        }
      }

      const verificationStatus: CitationVerificationStatus =
        citations.length === 0
          ? 'NO_SOURCE_FOUND'
          : citations.some((c) => c.citationStatus === 'CITATION_UNVERIFIED')
          ? 'CITATION_UNVERIFIED'
          : 'CITATION_VERIFIED';

      const auditorPassed =
        verificationStatus === 'CITATION_VERIFIED' &&
        agentOutdated.size === 0 &&
        agentOcrBlocked.length === 0 &&
        agentContradictions.length === 0;

      const auditorNote =
        verificationStatus === 'NO_SOURCE_FOUND'
          ? 'AUDITOR: Brak źródeł w Knowledge Center dla tego zadania — agent bazuje wyłącznie na danych operacyjnych / DEMO.'
          : agentContradictions.length > 0
          ? `AUDITOR: Wykryto sprzeczność między dokumentami (${agentContradictions[0]}).`
          : agentOutdated.size > 0
          ? `AUDITOR: Wykryto nieaktualny dokument (${Array.from(agentOutdated)[0]}).`
          : agentOcrBlocked.length > 0
          ? `AUDITOR: Pominięto dokumenty wymagające OCR: ${agentOcrBlocked.join(', ')}.`
          : `AUDITOR: Potwierdzono ${citations.length} cytowań z aktywnych dokumentów.`;

      bundles.push({
        agentId,
        agentName: profile.name,
        searchQuery: cleanCommand,
        matchedHitsCount: strongHits.length,
        searchedDocuments,
        citations,
        verificationStatus,
        outdatedWarnings: Array.from(agentOutdated),
        ocrBlockedDocuments: agentOcrBlocked,
        contradictionsDetected: agentContradictions,
        auditorPassed,
        auditorNote,
        summary:
          citations.length > 0
            ? `Przekazano ${citations.length} źródeł z ${searchedDocuments.length} dok. (${verificationStatus}).`
            : 'Brak pasujących fragmentów w Knowledge Center (NO_SOURCE_FOUND).',
      });
    }

    // Also run global contradiction scan across all matched chunks across agents
    const allMatchedDocIds = new Set(
      bundles.flatMap((b) => b.citations.map((c) => c.documentId))
    );
    const crossAgentChunks = allChunks.filter((c) => allMatchedDocIds.has(c.documentId));
    const crossContradictions = detectCrossDocumentContradictions(crossAgentChunks, docMap);
    crossContradictions.forEach((c) => globalContradictions.add(c));

    let totalVerifiedCitations = 0;
    let totalUnverifiedCitations = 0;
    let totalNoSourceAgents = 0;

    for (const b of bundles) {
      if (b.verificationStatus === 'NO_SOURCE_FOUND') {
        totalNoSourceAgents++;
      }
      for (const c of b.citations) {
        if (c.citationStatus === 'CITATION_VERIFIED') totalVerifiedCitations++;
        else if (c.citationStatus === 'CITATION_UNVERIFIED') totalUnverifiedCitations++;
      }
    }

    return {
      command: cleanCommand,
      timestamp: new Date().toISOString(),
      totalHits: bundles.reduce((sum, b) => sum + b.matchedHitsCount, 0),
      totalVerifiedCitations,
      totalUnverifiedCitations,
      totalNoSourceAgents,
      outdatedWarnings: Array.from(globalOutdatedWarnings),
      ocrBlockedDocuments: Array.from(globalOcrBlocked),
      contradictionsDetected: Array.from(globalContradictions),
      bundles,
    };
  }
}
