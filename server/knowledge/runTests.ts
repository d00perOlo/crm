import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import express from 'express';

// Compute standard IEEE 802.3 CRC-32 for building minimal valid DOCX (ZIP) test fixtures
const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc = CRC32_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function buildMinimalZip(entries: Array<{ name: string; content: Buffer }>): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, 'utf-8');
    const data = entry.content;
    const crc = crc32(data);

    const localHeader = Buffer.alloc(30 + nameBuf.length);
    localHeader.writeUInt32LE(0x04034b50, 0); // local file header signature
    localHeader.writeUInt16LE(20, 4); // version needed
    localHeader.writeUInt16LE(0, 6); // flags
    localHeader.writeUInt16LE(0, 8); // compression method: store
    localHeader.writeUInt16LE(0, 10); // mod time
    localHeader.writeUInt16LE(0, 12); // mod date
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(data.length, 18);
    localHeader.writeUInt32LE(data.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28); // extra len
    nameBuf.copy(localHeader, 30);

    localParts.push(localHeader, data);

    const centralHeader = Buffer.alloc(46 + nameBuf.length);
    centralHeader.writeUInt32LE(0x02014b50, 0); // central directory signature
    centralHeader.writeUInt16LE(20, 4); // version made by
    centralHeader.writeUInt16LE(20, 6); // version needed
    centralHeader.writeUInt16LE(0, 8); // flags
    centralHeader.writeUInt16LE(0, 10); // compression: store
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(data.length, 20);
    centralHeader.writeUInt32LE(data.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);
    nameBuf.copy(centralHeader, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + data.length;
  }

  const centralDir = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralDir, eocd]);
}

function buildMinimalDocx(paragraphs: string[]): Buffer {
  const xmlEscape = (text: string) =>
    text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');

  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`;

  const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

  const bodyXml = paragraphs
    .map((p) => `<w:p><w:r><w:t>${xmlEscape(p)}</w:t></w:r></w:p>`)
    .join('');

  const docXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>${bodyXml}</w:body>
</w:document>`;

  return buildMinimalZip([
    { name: '[Content_Types].xml', content: Buffer.from(contentTypes, 'utf-8') },
    { name: '_rels/.rels', content: Buffer.from(rels, 'utf-8') },
    { name: 'word/document.xml', content: Buffer.from(docXml, 'utf-8') },
  ]);
}

function buildMinimalPdf(contentStream: string, includeFont = true): Buffer {
  const streamLen = Buffer.byteLength(contentStream, 'latin1');
  const objects: string[] = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    includeFont
      ? '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>\nendobj\n'
      : '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R >>\nendobj\n',
    `4 0 obj\n<< /Length ${streamLen} >>\nstream\n${contentStream}\nendstream\nendobj\n`,
  ];
  if (includeFont) {
    objects.push(
      '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n'
    );
  }

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'latin1'));
    pdf += obj;
  }

  const xrefOffset = Buffer.byteLength(pdf, 'latin1');
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(pdf, 'latin1');
}

interface TestResult {
  name: string;
  passed: boolean;
  detail: string;
}

async function run() {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'milvita-kc-test-'));
  const prevDataDir = process.env.MILVITA_DATA_DIR;
  const prevGeminiKey = process.env.GEMINI_API_KEY;
  const prevAdminPasscode = process.env.MILVITA_ADMIN_PASSCODE;
  const originalFetch = globalThis.fetch;

  process.env.MILVITA_DATA_DIR = tempDir;
  delete process.env.GEMINI_API_KEY;
  delete process.env.MILVITA_ADMIN_PASSCODE;

  let server: http.Server | null = null;
  const results: TestResult[] = [];

  const record = async (name: string, fn: () => Promise<string>) => {
    try {
      const detail = await fn();
      results.push({ name, passed: true, detail });
      console.log(`[PASS] ${name} — ${detail}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      results.push({ name, passed: false, detail: msg });
      console.error(`[FAIL] ${name} — ${msg}`);
    }
  };

  try {
    const { createKnowledgeRouter } = await import('./router.ts');
    const app = express();
    app.use(express.json({ limit: '2mb' }));
    app.use('/api/knowledge', createKnowledgeRouter());

    server = app.listen(0, '127.0.0.1');
    await new Promise<void>((resolve) => server!.once('listening', resolve));
    const addr = server.address();
    if (!addr || typeof addr === 'string') {
      throw new Error('Nie udało się odczytać portu testowego.');
    }
    const baseUrl = `http://127.0.0.1:${addr.port}/api/knowledge`;

    const apiJson = async <T>(
      route: string,
      opts: { method?: string; token?: string; body?: unknown } = {}
    ): Promise<{ status: number; data: T }> => {
      const headers: Record<string, string> = {};
      if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
      if (opts.body !== undefined) headers['Content-Type'] = 'application/json';

      const res = await originalFetch(`${baseUrl}${route}`, {
        method: opts.method || 'GET',
        headers,
        body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      });
      const data = (await res.json()) as T;
      return { status: res.status, data };
    };

    const uploadFile = async (opts: {
      token: string;
      fileName: string;
      mimeType: string;
      buffer: Buffer;
      title: string;
      category?: string;
      categories?: string[];
      tags?: string[];
      assignedAgents?: string[];
      allowedRoles?: string[];
      validUntil?: string | null;
      isOutdated?: boolean;
      syncGemini?: boolean;
    }): Promise<{ status: number; data: Record<string, any> }> => {
      const form = new FormData();
      form.append(
        'file',
        new Blob([new Uint8Array(opts.buffer)], { type: opts.mimeType }),
        opts.fileName
      );
      form.append('title', opts.title);
      if (opts.category) form.append('category', opts.category);
      if (opts.categories) form.append('categories', JSON.stringify(opts.categories));
      if (opts.tags) form.append('tags', JSON.stringify(opts.tags));
      if (opts.assignedAgents) form.append('assignedAgents', JSON.stringify(opts.assignedAgents));
      if (opts.allowedRoles) form.append('allowedRoles', JSON.stringify(opts.allowedRoles));
      if (opts.validUntil) form.append('validUntil', opts.validUntil);
      if (opts.isOutdated !== undefined) form.append('isOutdated', String(opts.isOutdated));
      if (opts.syncGemini !== undefined) form.append('syncGemini', String(opts.syncGemini));

      const res = await originalFetch(`${baseUrl}/documents`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${opts.token}` },
        body: form,
      });
      const data = (await res.json()) as Record<string, any>;
      return { status: res.status, data };
    };

    let adminToken = '';
    let operatorToken = '';
    let viewerToken = '';

    await record('0. Auth, RBAC, walidacja binarnego formatu oraz Audit Log', async () => {
      const unauth = await apiJson<{ error: string }>('/documents');
      assert.equal(unauth.status, 401);

      const setup = await apiJson<{ token: string; user: { role: string } }>('/auth/setup', {
        method: 'POST',
        body: {
          username: 'admin_test',
          displayName: 'Administrator Testowy',
          passcode: 'MilvitaTest#2026!',
        },
      });
      assert.equal(setup.status, 201);
      assert.equal(setup.data.user.role, 'ADMIN');
      adminToken = setup.data.token;

      // Second setup must fail with 409
      const dupSetup = await apiJson<{ error: string }>('/auth/setup', {
        method: 'POST',
        body: {
          username: 'hacker',
          displayName: 'Hacker',
          passcode: 'HackerPass#2026',
        },
      });
      assert.equal(dupSetup.status, 409);

      // Create OPERATOR and VIEWER accounts
      const opRes = await apiJson<{ user: { role: string } }>('/auth/users', {
        method: 'POST',
        token: adminToken,
        body: {
          username: 'operator_test',
          displayName: 'Operator Testowy',
          role: 'OPERATOR',
          passcode: 'OperatorPass#2026',
        },
      });
      assert.equal(opRes.status, 201);

      const vwRes = await apiJson<{ user: { role: string } }>('/auth/users', {
        method: 'POST',
        token: adminToken,
        body: {
          username: 'viewer_test',
          displayName: 'Viewer Testowy',
          role: 'VIEWER',
          passcode: 'ViewerPass#2026',
        },
      });
      assert.equal(vwRes.status, 201);

      const opLogin = await apiJson<{ token: string }>('/auth/login', {
        method: 'POST',
        body: { username: 'operator_test', passcode: 'OperatorPass#2026' },
      });
      assert.equal(opLogin.status, 200);
      operatorToken = opLogin.data.token;

      const vwLogin = await apiJson<{ token: string }>('/auth/login', {
        method: 'POST',
        body: { username: 'viewer_test', passcode: 'ViewerPass#2026' },
      });
      assert.equal(vwLogin.status, 200);
      viewerToken = vwLogin.data.token;

      // Reject spoofed PDF magic bytes
      const badPdf = await uploadFile({
        token: adminToken,
        fileName: 'fake.pdf',
        mimeType: 'application/pdf',
        buffer: Buffer.from('NOT_A_REAL_PDF_FILE', 'utf-8'),
        title: 'Fałszywy PDF',
      });
      assert.equal(badPdf.status, 400);

      // VIEWER cannot upload or read audit log
      const vwUpload = await uploadFile({
        token: viewerToken,
        fileName: 'note.txt',
        mimeType: 'text/plain',
        buffer: Buffer.from('Próba wgrania dokumentu przez VIEWER.', 'utf-8'),
        title: 'Próba VIEWER',
      });
      assert.equal(vwUpload.status, 403);

      const vwAudit = await apiJson<{ error: string }>('/audit-log', { token: viewerToken });
      assert.equal(vwAudit.status, 403);

      const adminAudit = await apiJson<{ entries: Array<{ action: string }> }>('/audit-log', {
        token: adminToken,
      });
      assert.equal(adminAudit.status, 200);
      assert.ok(adminAudit.data.entries.length >= 4);

      return '401 bez sesji, RBAC 403 dla VIEWER, walidacja nagłówka PDF 400, audit log zapisany';
    });

    let textPdfDocId = '';
    await record('1. Dokument PDF z warstwą tekstową', async () => {
      const pdfBuf = buildMinimalPdf(
        'BT /F1 12 Tf 50 720 Td (Norma MILVITA NO-89-A200 kalorycznosc zestawu MRE-24 wynosi 3650 kcal oraz waga 1750 g.) Tj ET',
        true
      );
      const res = await uploadFile({
        token: operatorToken,
        fileName: 'specyfikacja_mre24.pdf',
        mimeType: 'application/pdf',
        buffer: pdfBuf,
        title: 'Specyfikacja PDF MRE-24',
        category: 'Normy i Certyfikaty',
        tags: ['NO-89-A200', 'MRE-24'],
        assignedAgents: ['PRODUCT_AGENT', 'AUDITOR_AGENT'],
      });
      assert.equal(res.status, 201);
      assert.equal(res.data.document.fileType, 'PDF');
      assert.equal(res.data.document.ocrRequired, false);
      assert.equal(res.data.document.indexStatus, 'INDEXED');
      assert.ok(res.data.chunksCount >= 1);
      textPdfDocId = res.data.document.id;
      return `ID=${textPdfDocId}, status=${res.data.document.indexStatus}, chunki=${res.data.chunksCount}`;
    });

    let scannedPdfDocId = '';
    await record('2. Skanowany PDF bez warstwy tekstowej -> OCR_REQUIRED', async () => {
      const scanBuf = buildMinimalPdf('q 1 0 0 1 0 0 cm Q', false);
      const res = await uploadFile({
        token: operatorToken,
        fileName: 'skan_protokolu.pdf',
        mimeType: 'application/pdf',
        buffer: scanBuf,
        title: 'Skan protokołu bez tekstu',
        category: 'Normy i Certyfikaty',
        assignedAgents: ['AUDITOR_AGENT'],
      });
      assert.equal(res.status, 201);
      assert.equal(res.data.document.ocrRequired, true);
      assert.equal(res.data.document.indexStatus, 'OCR_REQUIRED');
      assert.equal(res.data.document.ocrStatus, 'OCR_REQUIRED');
      assert.equal(res.data.chunksCount, 0);
      scannedPdfDocId = res.data.document.id;

      // Agent test must reject OCR_REQUIRED with 409
      const blockedTest = await apiJson<{ error: string }>('/agent-test', {
        method: 'POST',
        token: operatorToken,
        body: {
          documentId: scannedPdfDocId,
          agentId: 'AUDITOR_AGENT',
          question: 'Co zawiera protokół?',
          mode: 'LOCAL_EXCERPT_ONLY',
        },
      });
      assert.equal(blockedTest.status, 409);

      return `status=${res.data.document.indexStatus}, chunki=${res.data.chunksCount}, blokada agent-test=409`;
    });

    let docxDocId = '';
    await record('3. Dokument DOCX (ekstrakcja OOXML)', async () => {
      const docxBuf = buildMinimalDocx([
        'RAPORT JAKOŚCI HACCP MILVITA',
        'Temperatura pasteryzacji potraw wojskowych w linii produkcyjnej CCP-2 wynosi minimum 121 C przez 28 minut.',
      ]);
      const res = await uploadFile({
        token: adminToken,
        fileName: 'procedura_haccp.docx',
        mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        buffer: docxBuf,
        title: 'Procedura HACCP DOCX',
        category: 'Normy i Certyfikaty',
        tags: ['HACCP', 'CCP-2'],
        assignedAgents: ['AUDITOR_AGENT', 'PRODUCT_AGENT'],
      });
      assert.equal(res.status, 201);
      assert.equal(res.data.document.fileType, 'DOCX');
      assert.equal(res.data.document.indexStatus, 'INDEXED');
      assert.ok(res.data.chunksCount >= 1);
      docxDocId = res.data.document.id;
      return `ID=${docxDocId}, znaków=${res.data.document.extractedCharsCount}`;
    });

    let txtDocId = '';
    await record('4. Dokument TXT wielostronicowy (znaczniki stron \\f)', async () => {
      const txtContent = [
        'CZĘŚĆ 1: PROCEDURA MAGAZYNOWA\nWilgotność względna magazynu racji suchych nie może przekraczać 55 %.',
        'CZĘŚĆ 2: KONTROLA PARTII\nKażda partia podgrzewaczy bezpłomieniowych podlega weryfikacji numeru LOT i daty ważności.',
      ].join('\f');
      const res = await uploadFile({
        token: operatorToken,
        fileName: 'instrukcja_magazyn.txt',
        mimeType: 'text/plain',
        buffer: Buffer.from(txtContent, 'utf-8'),
        title: 'Instrukcja magazynowa TXT',
        category: 'Logistyka i Dostawy',
        assignedAgents: ['SUPPLIER_AGENT', 'PZP_MON_AGENT'],
      });
      assert.equal(res.status, 201);
      assert.equal(res.data.document.fileType, 'TXT');
      assert.equal(res.data.document.pageCount, 2);
      assert.equal(res.data.document.indexStatus, 'INDEXED');
      txtDocId = res.data.document.id;
      return `ID=${txtDocId}, strony=${res.data.document.pageCount}`;
    });

    await record('5. Dokument przypisany do wielu kategorii', async () => {
      const res = await uploadFile({
        token: adminToken,
        fileName: 'cennik_bom_opakowan.txt',
        mimeType: 'text/plain',
        buffer: Buffer.from(
          'Koszt opakowania barierowego retortowego dla zestawu polowego MV-03 wynosi 4.10 PLN netto przy zamówieniu 10000 sztuk.',
          'utf-8'
        ),
        title: 'Cennik opakowań MV-03',
        category: 'Produkty i BOM',
        categories: ['Produkty i BOM', 'Finanse i Marże', 'Umowy i Dostawcy'],
        assignedAgents: ['CFO_AGENT', 'PRODUCT_AGENT'],
        allowedRoles: ['ADMIN', 'OPERATOR', 'AUDITOR'], // Restricted from VIEWER
      });
      assert.equal(res.status, 201);
      assert.deepEqual(res.data.document.categories, [
        'Produkty i BOM',
        'Finanse i Marże',
        'Umowy i Dostawcy',
      ]);

      const searchFinance = await apiJson<{ hits: Array<{ documentId: string }> }>(
        '/search?q=opakowania&category=' + encodeURIComponent('Finanse i Marże'),
        { token: adminToken }
      );
      assert.equal(searchFinance.status, 200);
      assert.ok(searchFinance.data.hits.some((h) => h.documentId === res.data.document.id));

      // Verify VIEWER cannot see or fetch this restricted doc (Etap 1)
      const viewerDocs = await apiJson<{ documents: Array<{ id: string }> }>('/documents', {
        token: viewerToken,
      });
      assert.ok(!viewerDocs.data.documents.some((d) => d.id === res.data.document.id));

      const viewerGet = await apiJson<{ error: string }>(`/documents/${res.data.document.id}`, {
        token: viewerToken,
      });
      assert.equal(viewerGet.status, 403);

      // Verify /status document count respects RBAC scope
      const adminStatus = await apiJson<{ totalDocuments: number }>('/status', { token: adminToken });
      const viewerStatus = await apiJson<{ totalDocuments: number }>('/status', { token: viewerToken });
      assert.equal(adminStatus.status, 200);
      assert.equal(viewerStatus.status, 200);
      assert.ok(viewerStatus.data.totalDocuments < adminStatus.data.totalDocuments);

      // Verify malformed PDF with valid header returns HTTP 400 instead of 500
      const corruptPdf = await uploadFile({
        token: adminToken,
        fileName: 'corrupt.pdf',
        mimeType: 'application/pdf',
        buffer: Buffer.from('%PDF-1.4\ncorrupted binary payload %%EOF', 'utf-8'),
        title: 'Uszkodzony PDF',
      });
      assert.equal(corruptPdf.status, 400);

      return `3 kategorie zaindeksowane, ukryte przed rolą VIEWER (403), status RBAC oraz HTTP 400 dla uszkodzonego PDF`;
    });

    await record('6. Dokument przypisany do wielu agentów + Orchestrator Query', async () => {
      const up = await uploadFile({
        token: adminToken,
        fileName: 'polityka_rezerw_kryzysowych.txt',
        mimeType: 'text/plain',
        buffer: Buffer.from(
          'Rezerwa operacyjna komponentów energetycznych MV-07 powinna zabezpieczać ciągłość dostaw przez 45 dni przy zachowaniu marży docelowej 28 %.',
          'utf-8'
        ),
        title: 'Polityka rezerw MV-07',
        category: 'Logistyka i Dostawy',
        assignedAgents: ['CFO_AGENT', 'SUPPLIER_AGENT', 'PZP_MON_AGENT'],
      });
      assert.equal(up.status, 201);

      const orch = await apiJson<{
        totalHits: number;
        totalVerifiedCitations: number;
        bundles: Array<{ agentId: string; verificationStatus: string; citations: Array<{ documentTitle: string }> }>;
      }>('/orchestrator-query', {
        method: 'POST',
        token: operatorToken,
        body: {
          command: 'Sprawdź politykę rezerw komponentów MV-07 i docelową marżę.',
          agentIds: ['CFO_AGENT', 'SUPPLIER_AGENT', 'PZP_MON_AGENT'],
        },
      });
      assert.equal(orch.status, 200);
      assert.equal(orch.data.bundles.length, 3);
      for (const b of orch.data.bundles) {
        assert.ok(
          b.citations.some((c) => c.documentTitle === 'Polityka rezerw MV-07'),
          `Brak cytowania MV-07 dla ${b.agentId}`
        );
      }
      return `3/3 agentów otrzymało cytowania (trafień=${orch.data.totalHits}, zweryfikowanych=${orch.data.totalVerifiedCitations})`;
    });

    await record('7. Pytanie bez odpowiedzi w dokumentach -> NO_SOURCE_FOUND', async () => {
      const res = await apiJson<{
        verificationStatus: string;
        insufficientEvidence: boolean;
        citations: unknown[];
        answer: string;
      }>('/agent-test', {
        method: 'POST',
        token: operatorToken,
        body: {
          documentId: textPdfDocId,
          agentId: 'PRODUCT_AGENT',
          question: 'Jaka jest dokładna cena paliwa ciekłego rakiety kosmicznej Saturn V?',
          mode: 'LOCAL_EXCERPT_ONLY',
        },
      });
      assert.equal(res.status, 200);
      assert.equal(res.data.verificationStatus, 'NO_SOURCE_FOUND');
      assert.equal(res.data.insufficientEvidence, true);
      assert.equal(res.data.citations.length, 0);
      assert.match(res.data.answer, /Brak danych/i);
      return `verificationStatus=${res.data.verificationStatus}, citations=0`;
    });

    await record('8. Dokumenty ze sprzecznymi informacjami -> wykrycie sprzeczności przez Auditora', async () => {
      const docA = await uploadFile({
        token: adminToken,
        fileName: 'cennik_frh_styczen.txt',
        mimeType: 'text/plain',
        buffer: Buffer.from(
          'Koszt jednostkowy podgrzewacza bezpłomieniowego FRH 50g w umowie ramowej wynosi 3.85 PLN netto.',
          'utf-8'
        ),
        title: 'Taryfa FRH Wariant A',
        category: 'Umowy i Dostawcy',
        assignedAgents: ['CFO_AGENT', 'SUPPLIER_AGENT'],
      });
      assert.equal(docA.status, 201);

      const docB = await uploadFile({
        token: adminToken,
        fileName: 'cennik_frh_aneks.txt',
        mimeType: 'text/plain',
        buffer: Buffer.from(
          'Koszt jednostkowy podgrzewacza bezpłomieniowego FRH 50g po korekcie cła wynosi 5.20 PLN netto.',
          'utf-8'
        ),
        title: 'Taryfa FRH Wariant B',
        category: 'Umowy i Dostawcy',
        assignedAgents: ['CFO_AGENT', 'SUPPLIER_AGENT'],
      });
      assert.equal(docB.status, 201);

      const orch = await apiJson<{
        contradictionsDetected: string[];
        bundles: Array<{ agentId: string; auditorPassed: boolean; verificationStatus: string }>;
      }>('/orchestrator-query', {
        method: 'POST',
        token: operatorToken,
        body: {
          command: 'Podaj koszt jednostkowy podgrzewacza bezpłomieniowego FRH 50g.',
          agentIds: ['CFO_AGENT'],
        },
      });
      assert.equal(orch.status, 200);
      assert.ok(orch.data.contradictionsDetected.length > 0, 'Oczekiwano wykrycia sprzeczności');
      assert.equal(orch.data.bundles[0].auditorPassed, false);
      assert.equal(orch.data.bundles[0].verificationStatus, 'CITATION_UNVERIFIED');
      return `Wykryto ${orch.data.contradictionsDetected.length} sprzeczność; status=${orch.data.bundles[0].verificationStatus}`;
    });

    await record('9. Dokument nieaktualny (przeterminowany) -> ostrzeżenie i brak CITATION_VERIFIED', async () => {
      const outdatedUpload = await uploadFile({
        token: adminToken,
        fileName: 'norma_archiwalna_2022.txt',
        mimeType: 'text/plain',
        buffer: Buffer.from(
          'Archiwalna norma kaloryczności zestawu treningowego MV-01 z 2022 roku wynosi 2900 kcal.',
          'utf-8'
        ),
        title: 'Archiwalna Norma MV-01 (2022)',
        category: 'Normy i Certyfikaty',
        assignedAgents: ['AUDITOR_AGENT'],
        validUntil: '2024-01-15',
      });
      assert.equal(outdatedUpload.status, 201);
      assert.equal(outdatedUpload.data.document.isOutdated, true);

      const testOutdated = await apiJson<{
        verificationStatus: string;
        outdatedWarning: string | null;
      }>('/agent-test', {
        method: 'POST',
        token: operatorToken,
        body: {
          documentId: outdatedUpload.data.document.id,
          agentId: 'AUDITOR_AGENT',
          question: 'Ile wynosi kaloryczność zestawu MV-01?',
          mode: 'LOCAL_EXCERPT_ONLY',
        },
      });
      assert.equal(testOutdated.status, 200);
      assert.ok(testOutdated.data.outdatedWarning);
      assert.notEqual(testOutdated.data.verificationStatus, 'CITATION_VERIFIED');
      return `isOutdated=true, ostrzeżenie zwrócone, status=${testOutdated.data.verificationStatus}`;
    });

    await record('10. Brak GEMINI_API_KEY -> jawny status 503 bez fałszywego sukcesu AI', async () => {
      delete process.env.GEMINI_API_KEY;
      const aiTest = await apiJson<{ error: string }>('/agent-test', {
        method: 'POST',
        token: operatorToken,
        body: {
          documentId: textPdfDocId,
          agentId: 'PRODUCT_AGENT',
          question: 'Jaka jest kaloryczność zestawu MRE-24?',
          mode: 'GEMINI_FILE_SEARCH',
        },
      });
      assert.equal(aiTest.status, 503);

      const ocrTest = await apiJson<{ error: string }>(`/documents/${scannedPdfDocId}/ocr`, {
        method: 'POST',
        token: operatorToken,
      });
      assert.equal(ocrTest.status, 503);
      return 'agent-test=503, ocr=503';
    });

    await record('11. Błąd / niedostępność Gemini API -> obsługa 502 bez ukrywania awarii', async () => {
      process.env.GEMINI_API_KEY = 'simulated-key-for-network-failure-test';
      globalThis.fetch = (async () => {
        throw new Error('ECONNREFUSED upstream Gemini API unreachable');
      }) as typeof globalThis.fetch;

      const aiFail = await apiJson<{ error: string }>('/agent-test', {
        method: 'POST',
        token: operatorToken,
        body: {
          documentId: textPdfDocId,
          agentId: 'PRODUCT_AGENT',
          question: 'Jaka jest kaloryczność zestawu MRE-24?',
          mode: 'GEMINI_FILE_SEARCH',
        },
      });
      assert.equal(aiFail.status, 502);
      assert.match(aiFail.data.error, /Gemini File Search/i);

      const ocrFail = await apiJson<{ error: string }>(`/documents/${scannedPdfDocId}/ocr`, {
        method: 'POST',
        token: operatorToken,
      });
      assert.equal(ocrFail.status, 502);
      assert.match(ocrFail.data.error, /Gemini OCR/i);

      // Ensure scanned PDF remains marked OCR_REQUIRED (not falsely INDEXED)
      const docAfter = await apiJson<{ document: { indexStatus: string; ocrRequired: boolean } }>(
        `/documents/${scannedPdfDocId}`,
        { token: operatorToken }
      );
      assert.equal(docAfter.status, 200);
      assert.equal(docAfter.data.document.indexStatus, 'OCR_REQUIRED');
      assert.equal(docAfter.data.document.ocrRequired, true);

      return 'agent-test=502, ocr=502, skanowany PDF nadal chroniony jako OCR_REQUIRED';
    });

    await record('12. Limit zapytań (Rate Limiter -> HTTP 429 + Retry-After)', async () => {
      let hit429 = false;
      for (let i = 0; i < 30; i++) {
        const res = await apiJson<{ error?: string }>('/auth/status');
        if (res.status === 429) {
          hit429 = true;
          break;
        }
      }
      assert.equal(hit429, true, 'Oczekiwano wyzwolenia limitu 429 dla nadmiernego ruchu /auth/status');
      return 'Przekroczenie limitu /auth/status zwróciło HTTP 429';
    });

    const passedCount = results.filter((r) => r.passed).length;
    console.log(`\n=== PODSUMOWANIE TESTÓW: ${passedCount}/${results.length} ZALICZONYCH ===`);
    if (passedCount !== results.length) {
      process.exitCode = 1;
    }
  } finally {
    globalThis.fetch = originalFetch;
    if (prevGeminiKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = prevGeminiKey;

    if (prevAdminPasscode === undefined) delete process.env.MILVITA_ADMIN_PASSCODE;
    else process.env.MILVITA_ADMIN_PASSCODE = prevAdminPasscode;

    if (prevDataDir === undefined) delete process.env.MILVITA_DATA_DIR;
    else process.env.MILVITA_DATA_DIR = prevDataDir;

    if (server) {
      await new Promise<void>((resolve) => server!.close(() => resolve()));
    }
    await fs.rm(tempDir, { recursive: true, force: true });
  }
}

run().catch((err) => {
  console.error('Krytyczny błąd runnera testów:', err);
  process.exit(1);
});
