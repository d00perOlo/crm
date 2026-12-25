import mammoth from 'mammoth';
import path from 'node:path';
import type {
  KnowledgeChunkRecord,
  KnowledgeFileType,
  ParsedDocumentPage,
  ProcessedDocumentResult,
} from './types.ts';

export const MAX_KNOWLEDGE_UPLOAD_BYTES = 15 * 1024 * 1024; // 15 MB
export const MIN_MEANINGFUL_PDF_CHARS = 25;
export const MIN_MEANINGFUL_TEXT_CHARS = 10;
export const MAX_PDF_PAGES = 250;

const ALLOWED_EXTENSIONS: Record<string, KnowledgeFileType> = {
  '.pdf': 'PDF',
  '.docx': 'DOCX',
  '.txt': 'TXT',
};

const ALLOWED_MIME_TYPES: Record<KnowledgeFileType, string[]> = {
  PDF: ['application/pdf', 'application/x-pdf', 'application/octet-stream'],
  DOCX: [
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/zip',
    'application/octet-stream',
  ],
  TXT: ['text/plain', 'text/markdown', 'text/csv', 'application/octet-stream'],
};

const VIRTUAL_PAGE_CHAR_LIMIT = 1800;
const CHUNK_CHAR_LIMIT = 850;
const CHUNK_OVERLAP = 120;

export class DocumentValidationError extends Error {
  readonly statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = 'DocumentValidationError';
    this.statusCode = statusCode;
  }
}

export function countMeaningfulChars(text: string): number {
  return text.replace(/[\s\p{P}\p{S}]/gu, '').length;
}

export function sanitizeDisplayFileName(rawName: string): string {
  const base = path.basename(rawName || 'dokument');
  const cleaned = base
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/[<>:"/\\|?*]/g, '_')
    .trim();
  return cleaned || 'dokument.txt';
}

export function detectAndValidateFileType(
  originalName: string,
  mimeType: string,
  buffer: Buffer
): KnowledgeFileType {
  if (!buffer || buffer.length === 0) {
    throw new DocumentValidationError('Przesłany plik jest pusty.');
  }
  if (buffer.length > MAX_KNOWLEDGE_UPLOAD_BYTES) {
    throw new DocumentValidationError('Plik przekracza maksymalny rozmiar 15 MB.', 413);
  }

  const ext = path.extname(originalName || '').toLowerCase();
  const fileType = ALLOWED_EXTENSIONS[ext];
  if (!fileType) {
    throw new DocumentValidationError(
      'Obsługiwane są wyłącznie dokumenty PDF, DOCX oraz TXT.'
    );
  }

  const normalizedMime = (mimeType || '').split(';')[0].trim().toLowerCase();
  if (normalizedMime && !ALLOWED_MIME_TYPES[fileType].includes(normalizedMime)) {
    throw new DocumentValidationError(
      `Niezgodny typ MIME (${normalizedMime}) dla pliku ${fileType}.`
    );
  }

  if (fileType === 'PDF') {
    const header = buffer.subarray(0, 5).toString('ascii');
    if (header !== '%PDF-') {
      throw new DocumentValidationError(
        'Plik PDF nie posiada prawidłowego nagłówka binarnego (%PDF-).'
      );
    }
  } else if (fileType === 'DOCX') {
    const isZip =
      buffer.length >= 4 &&
      buffer[0] === 0x50 &&
      buffer[1] === 0x4b &&
      (buffer[2] === 0x03 || buffer[2] === 0x05 || buffer[2] === 0x07) &&
      (buffer[3] === 0x04 || buffer[3] === 0x06 || buffer[3] === 0x08);
    if (!isZip) {
      throw new DocumentValidationError(
        'Plik DOCX nie posiada prawidłowej sygnatury archiwum OOXML/ZIP.'
      );
    }
  } else if (fileType === 'TXT') {
    const sample = buffer.subarray(0, Math.min(buffer.length, 8192));
    if (sample.includes(0x00)) {
      throw new DocumentValidationError(
        'Plik TXT zawiera niedozwolone bajty binarne.'
      );
    }
  }

  return fileType;
}

function normalizeWhitespace(input: string): string {
  return input
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function detectSectionTitle(text: string, fallbackPage: number): string {
  const lines = text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

  for (const line of lines.slice(0, 6)) {
    if (
      /^(ROZDZIAŁ|SEKCJA|DZIAŁ|ART\.|§|\d+\.(\d+\.)?|[A-ZĄĆĘŁŃÓŚŹŻ0-9\s\-–/]{5,72})$/.test(
        line
      ) &&
      line.length <= 90
    ) {
      return line;
    }
    if (line.endsWith(':') && line.length >= 5 && line.length <= 80) {
      return line.slice(0, -1);
    }
  }

  return `Strona ${fallbackPage}`;
}

function splitTextIntoVirtualPages(rawText: string): ParsedDocumentPage[] {
  const normalized = normalizeWhitespace(rawText);
  if (!normalized) {
    return [];
  }

  if (normalized.includes('\f')) {
    const rawPages = normalized
      .split('\f')
      .map((part) => part.trim())
      .filter(Boolean);
    return rawPages.map((text, idx) => ({
      pageNumber: idx + 1,
      sectionTitle: detectSectionTitle(text, idx + 1),
      text,
      meaningfulChars: countMeaningfulChars(text),
    }));
  }

  const paragraphs = normalized.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  const pages: ParsedDocumentPage[] = [];
  let buffer = '';

  const flush = () => {
    const clean = buffer.trim();
    if (!clean) return;
    const pageNumber = pages.length + 1;
    pages.push({
      pageNumber,
      sectionTitle: detectSectionTitle(clean, pageNumber),
      text: clean,
      meaningfulChars: countMeaningfulChars(clean),
    });
    buffer = '';
  };

  for (const para of paragraphs) {
    if (buffer.length > 0 && buffer.length + para.length + 2 > VIRTUAL_PAGE_CHAR_LIMIT) {
      flush();
    }
    if (para.length > VIRTUAL_PAGE_CHAR_LIMIT) {
      if (buffer.length > 0) flush();
      let offset = 0;
      while (offset < para.length) {
        const slice = para.slice(offset, offset + VIRTUAL_PAGE_CHAR_LIMIT).trim();
        if (slice) {
          const pageNumber = pages.length + 1;
          pages.push({
            pageNumber,
            sectionTitle: detectSectionTitle(slice, pageNumber),
            text: slice,
            meaningfulChars: countMeaningfulChars(slice),
          });
        }
        offset += VIRTUAL_PAGE_CHAR_LIMIT;
      }
    } else {
      buffer = buffer ? `${buffer}\n\n${para}` : para;
    }
  }
  flush();

  return pages;
}

async function extractPdfPages(buffer: Buffer): Promise<ParsedDocumentPage[]> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(buffer),
    useSystemFonts: true,
    disableFontFace: true,
    verbosity: 0,
  });

  let pdfDoc: Awaited<typeof loadingTask.promise>;
  try {
    pdfDoc = await loadingTask.promise;
  } catch (err) {
    try {
      await loadingTask.destroy();
    } catch {
      // ignore cleanup failure
    }
    if (err instanceof DocumentValidationError) throw err;
    throw new DocumentValidationError(
      'Nie udało się odczytać struktury pliku PDF — dokument jest uszkodzony lub zaszyfrowany.',
      400
    );
  }

  const pages: ParsedDocumentPage[] = [];

  try {
    if (pdfDoc.numPages > MAX_PDF_PAGES) {
      throw new DocumentValidationError(
        `Dokument PDF przekracza maksymalny limit ${MAX_PDF_PAGES} stron (wykryto ${pdfDoc.numPages}).`,
        413
      );
    }
    for (let pageNum = 1; pageNum <= pdfDoc.numPages; pageNum++) {
      const page = await pdfDoc.getPage(pageNum);
      const textContent = await page.getTextContent();
      const lines: string[] = [];
      let currentLine = '';
      let lastY: number | null = null;

      for (const rawItem of textContent.items) {
        if (!('str' in rawItem)) continue;
        const item = rawItem as { str: string; transform?: number[]; hasEOL?: boolean };
        const y = Array.isArray(item.transform) ? Math.round(item.transform[5]) : null;
        if (lastY !== null && y !== null && Math.abs(y - lastY) > 4) {
          if (currentLine.trim()) {
            lines.push(currentLine.trim());
          }
          currentLine = item.str;
        } else {
          currentLine = currentLine ? `${currentLine} ${item.str}` : item.str;
        }
        if (item.hasEOL && currentLine.trim()) {
          lines.push(currentLine.trim());
          currentLine = '';
        }
        if (y !== null) {
          lastY = y;
        }
      }
      if (currentLine.trim()) {
        lines.push(currentLine.trim());
      }

      const text = normalizeWhitespace(lines.join('\n'));
      const meaningfulChars = countMeaningfulChars(text);
      pages.push({
        pageNumber: pageNum,
        sectionTitle:
          meaningfulChars > 0
            ? detectSectionTitle(text, pageNum)
            : `Strona ${pageNum} (brak warstwy tekstowej — wymagany OCR)`,
        text,
        meaningfulChars,
      });
    }
  } catch (err) {
    if (err instanceof DocumentValidationError) throw err;
    throw new DocumentValidationError(
      'Błąd podczas odczytu stron dokumentu PDF.',
      400
    );
  } finally {
    await loadingTask.destroy();
  }

  return pages;
}

async function extractDocxPages(buffer: Buffer): Promise<ParsedDocumentPage[]> {
  let result: { value: string };
  try {
    result = await mammoth.extractRawText({ buffer });
  } catch {
    throw new DocumentValidationError(
      'Nie udało się odczytać archiwum DOCX — plik jest uszkodzony lub niepoprawny.',
      400
    );
  }
  const pages = splitTextIntoVirtualPages(result.value || '');
  const totalMeaningful = pages.reduce((sum, p) => sum + p.meaningfulChars, 0);
  if (pages.length === 0 || totalMeaningful < MIN_MEANINGFUL_TEXT_CHARS) {
    throw new DocumentValidationError(
      'Dokument DOCX nie zawiera wystarczającej treści tekstowej do zindeksowania.'
    );
  }
  return pages;
}

function extractTxtPages(buffer: Buffer): ParsedDocumentPage[] {
  const decoded = new TextDecoder('utf-8', { fatal: false }).decode(buffer);
  const pages = splitTextIntoVirtualPages(decoded);
  const totalMeaningful = pages.reduce((sum, p) => sum + p.meaningfulChars, 0);
  if (pages.length === 0 || totalMeaningful < MIN_MEANINGFUL_TEXT_CHARS) {
    throw new DocumentValidationError(
      'Dokument TXT nie zawiera wystarczającej treści tekstowej do zindeksowania.'
    );
  }
  return pages;
}

export function buildChunksFromPages(
  documentId: string,
  pages: ParsedDocumentPage[]
): KnowledgeChunkRecord[] {
  const chunks: KnowledgeChunkRecord[] = [];
  let chunkSeq = 1;

  for (const page of pages) {
    const cleanText = page.text.trim();
    if (!cleanText || countMeaningfulChars(cleanText) === 0) continue;

    if (cleanText.length <= CHUNK_CHAR_LIMIT) {
      chunks.push({
        id: `${documentId}_chk_${String(chunkSeq).padStart(4, '0')}`,
        documentId,
        pageNumber: page.pageNumber,
        sectionTitle: page.sectionTitle,
        content: cleanText,
        charStart: 0,
        charEnd: cleanText.length,
        wordCount: cleanText.split(/\s+/).filter(Boolean).length,
      });
      chunkSeq++;
      continue;
    }

    let start = 0;
    while (start < cleanText.length) {
      let end = Math.min(cleanText.length, start + CHUNK_CHAR_LIMIT);
      if (end < cleanText.length) {
        const lastBoundary = Math.max(
          cleanText.lastIndexOf('\n', end),
          cleanText.lastIndexOf('. ', end),
          cleanText.lastIndexOf(' ', end)
        );
        if (lastBoundary > start + Math.floor(CHUNK_CHAR_LIMIT * 0.55)) {
          end = lastBoundary + 1;
        }
      }

      const piece = cleanText.slice(start, end).trim();
      if (piece) {
        chunks.push({
          id: `${documentId}_chk_${String(chunkSeq).padStart(4, '0')}`,
          documentId,
          pageNumber: page.pageNumber,
          sectionTitle: page.sectionTitle,
          content: piece,
          charStart: start,
          charEnd: end,
          wordCount: piece.split(/\s+/).filter(Boolean).length,
        });
        chunkSeq++;
      }

      if (end >= cleanText.length) break;
      start = Math.max(start + 1, end - CHUNK_OVERLAP);
    }
  }

  return chunks;
}

export function buildGeminiAnnotatedDocumentText(
  title: string,
  originalFileName: string,
  category: string,
  pages: ParsedDocumentPage[]
): string {
  const header = [
    `DOKUMENT MILVITA KNOWLEDGE CENTER: ${title}`,
    `PLIK ŹRÓDŁOWY: ${originalFileName}`,
    `KATEGORIA: ${category}`,
    `LICZBA STRON: ${pages.length}`,
    '====================================================================',
  ].join('\n');

  const body = pages
    .filter((page) => page.meaningfulChars > 0)
    .map(
      (page) =>
        `\n[STRONA ${page.pageNumber} | SEKCJA: ${page.sectionTitle}]\n${page.text}\n`
    )
    .join('\n');

  return `${header}\n${body}`;
}

export async function processKnowledgeDocument(params: {
  documentId: string;
  title: string;
  originalFileName: string;
  category: string;
  fileType: KnowledgeFileType;
  buffer: Buffer;
}): Promise<ProcessedDocumentResult> {
  let pages: ParsedDocumentPage[] = [];

  if (params.fileType === 'PDF') {
    pages = await extractPdfPages(params.buffer);
  } else if (params.fileType === 'DOCX') {
    pages = await extractDocxPages(params.buffer);
  } else {
    pages = extractTxtPages(params.buffer);
  }

  if (pages.length === 0) {
    throw new DocumentValidationError('Nie udało się odczytać stron dokumentu.');
  }

  const extractedCharsCount = pages.reduce((sum, p) => sum + p.meaningfulChars, 0);

  // Etap 4: Scanned PDF detection — never mark scanned/empty PDF as fully indexed
  const ocrRequired =
    params.fileType === 'PDF' && extractedCharsCount < MIN_MEANINGFUL_PDF_CHARS;

  const chunks = ocrRequired ? [] : buildChunksFromPages(params.documentId, pages);
  const geminiPayloadText = ocrRequired
    ? ''
    : buildGeminiAnnotatedDocumentText(
        params.title,
        params.originalFileName,
        params.category,
        pages
      );

  return {
    fileType: params.fileType,
    pageCount: pages.length,
    pages,
    chunks,
    extractedCharsCount,
    ocrRequired,
    geminiPayloadText,
  };
}
