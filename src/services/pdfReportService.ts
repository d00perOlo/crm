import pdfMakeModule, { PdfMakeBrowserInstance } from 'pdfmake/build/pdfmake';
import robotoFontContainer from 'pdfmake/build/fonts/Roboto';
import type {
  Content,
  CustomTableLayout,
  TableCell,
  TDocumentDefinitions,
  Watermark,
} from 'pdfmake/interfaces';
import { MODULE_BY_ID } from '../config/moduleRegistry';
import { MODULE_STATUS_LABELS_PL, NAV_SECTION_BY_ID } from '../config/navigation';
import {
  INITIAL_ROADMAP_ITEMS,
  INTEGRATION_LABELS_PL,
  ROADMAP_PHASES,
  ROADMAP_STATUS_LABELS_PL,
  RoadmapGanttItem,
  RoadmapPhaseId,
} from '../data/roadmapGanttData';
import { getKnowledgeAuthToken, getKnowledgeStatus, listKnowledgeDocuments } from './knowledgeApi';
import {
  AIAgent,
  ApprovalRequest,
  ComplianceDocument,
  DataQualityTag,
  ExecutionRecord,
  KnowledgeDocument,
  KnowledgeSystemStatus,
  KnowledgeUserPublic,
  MarketInsight,
  MilvitaProduct,
  ModuleId,
  OperationalTask,
  ProcurementTender,
  ReportDocument,
  ShopifySalesRecord,
  SupplierOffer,
  SupplierRecord,
  SystemConnections,
} from '../types/milvita';
import {
  PL_AGENT_NAMES,
  PL_AGENT_STATUS_LABELS,
  PL_APPROVAL_CATEGORY_LABELS,
  PL_APPROVAL_STATUS_LABELS,
  PL_CITATION_STATUS_LABELS,
  PL_COMPLIANCE_STATUS_LABELS,
  PL_CONNECTION_LABELS,
  PL_DATA_QUALITY_LABELS,
  PL_EXECUTION_STATUS_LABELS,
  PL_FULFILLMENT_STATUS_LABELS,
  PL_KNOWLEDGE_INDEX_LABELS,
  PL_PRIORITY_LABELS,
  PL_PRODUCT_STATUS_LABELS,
  PL_ROLE_LABELS,
  PL_SUPPLIER_STATUS_LABELS,
  PL_TASK_STATUS_LABELS,
  PL_TENDER_STATUS_LABELS,
  PL_VERIFICATION_STATUS_LABELS,
} from '../utils/labelsPl';

let fontsRegistered = false;

function getPdfMake(): PdfMakeBrowserInstance {
  const pm: PdfMakeBrowserInstance = pdfMakeModule.default ?? pdfMakeModule;

  if (!fontsRegistered) {
    const fc = robotoFontContainer.default ?? robotoFontContainer;
    if (typeof pm.addFontContainer === 'function') {
      pm.addFontContainer(fc);
    } else if (typeof pm.addVirtualFileSystem === 'function' && fc?.vfs) {
      pm.addVirtualFileSystem(fc.vfs);
    }
    fontsRegistered = true;
  }

  return pm;
}

const QUALITY_STYLES: Record<DataQualityTag, { color: string; bg: string }> = {
  VERIFIED: { color: '#16803C', bg: '#E6F4EA' },
  CALCULATED: { color: '#235789', bg: '#EBF3FA' },
  INFERRED: { color: '#946300', bg: '#FDF5E6' },
  MISSING: { color: '#404040', bg: '#F0F0F0' },
  CONFLICT: { color: '#C83B35', bg: '#FBEAEA' },
};

const VERIFICATION_COLOR: Record<ReportDocument['verificationStatus'], string> = {
  VERIFIED: '#16803C',
  PARTIAL_VERIFIED: '#946300',
  CONFLICT_DETECTED: '#C83B35',
  DRAFT_DEMO: '#3478B8',
};

const win95GridLayout: CustomTableLayout = {
  hLineWidth: (i, node) => (i === 0 || i === node.table.body.length ? 1.2 : 0.75),
  vLineWidth: (i, node) =>
    i === 0 || i === (node.table.widths?.length ?? 0) ? 1.2 : 0.75,
  hLineColor: (i, node) =>
    i === 0 || i === node.table.body.length ? '#404040' : '#A8A8A8',
  vLineColor: (i, node) =>
    i === 0 || i === (node.table.widths?.length ?? 0) ? '#404040' : '#A8A8A8',
  paddingLeft: () => 6,
  paddingRight: () => 6,
  paddingTop: () => 5,
  paddingBottom: () => 5,
};

import {
  formatWatermarkText,
  loadPdfWatermarkConfig,
  type PdfWatermarkConfig,
  sanitizeWatermarkConfig,
} from '../utils/pdfWatermark';

export type {
  PdfWatermarkConfig,
  PdfWatermarkDateFormat,
  PdfWatermarkLayout,
} from '../utils/pdfWatermark';
export {
  DEFAULT_PDF_WATERMARK_CONFIG,
  formatWatermarkDate,
  formatWatermarkText,
  loadPdfWatermarkConfig,
  savePdfWatermarkConfig,
  subscribePdfWatermarkConfig,
} from '../utils/pdfWatermark';

export function buildPdfWatermark(
  config?: PdfWatermarkConfig,
  referenceDate?: Date
): Watermark | undefined {
  const cfg = config ? sanitizeWatermarkConfig(config) : loadPdfWatermarkConfig();
  if (!cfg.enabled) return undefined;
  const text = formatWatermarkText(cfg, referenceDate);
  if (!text) return undefined;
  return {
    text,
    opacity: cfg.opacity,
    angle: cfg.angle,
    fontSize: cfg.fontSize,
    color: cfg.color,
    bold: cfg.bold,
    italics: false,
  };
}

export async function downloadReportAsPdf(
  report: ReportDocument,
  agents: AIAgent[],
  watermarkConfig?: PdfWatermarkConfig
): Promise<void> {
  const pm = getPdfMake();
  const watermark = buildPdfWatermark(watermarkConfig);

  const agentNames = report.agents
    .map((id) => PL_AGENT_NAMES[id] || agents.find((a) => a.id === id)?.name || id)
    .join(', ');

  const findingsRows: TableCell[][] = [
    [
      { text: 'PARAMETR / USTALENIE', style: 'tableHeader' },
      { text: 'WARTOŚĆ', style: 'tableHeader' },
      { text: 'KLASYFIKACJA', style: 'tableHeader', alignment: 'center' },
      { text: 'ŹRÓDŁO DANYCH', style: 'tableHeader' },
    ],
    ...(report.findings.length === 0
      ? [
          [
            {
              text: 'Brak szczegółowych ustaleń w tym raporcie.',
              style: 'cellMuted',
              colSpan: 4,
            },
            {},
            {},
            {},
          ],
        ]
      : report.findings.map((f, idx): TableCell[] => {
          const qStyle = QUALITY_STYLES[f.quality];
          const rowBg = idx % 2 === 1 ? '#F7F8FA' : '#FFFFFF';
          return [
            { text: f.title, style: 'cellBold', fillColor: rowBg },
            { text: f.value, style: 'cellValue', fillColor: rowBg },
            {
              text: PL_DATA_QUALITY_LABELS[f.quality] ?? f.quality,
              style: 'qualityTag',
              color: qStyle.color,
              fillColor: qStyle.bg,
              alignment: 'center',
            },
            {
              stack: [
                { text: f.source, style: 'cellMuted' },
                ...(f.note
                  ? [{ text: f.note, style: 'cellNote', margin: [0, 2, 0, 0] as [number, number, number, number] }]
                  : []),
              ],
              fillColor: rowBg,
            },
          ];
        })),
  ];

  const docDefinition: TDocumentDefinitions = {
    pageSize: 'A4',
    pageMargins: [28, 28, 28, 40],
    ...(watermark ? { watermark } : {}),
    info: {
      title: `${report.id} — ${report.title}`,
      author: 'MILVITA COMMANDER',
      subject: report.sourceCommand,
      creator: 'MILVITA COMMANDER — Centrum Raportów',
    },
    defaultStyle: {
      font: 'Roboto',
      fontSize: 9,
      color: '#202020',
    },
    footer: (currentPage, pageCount) => ({
      margin: [28, 8, 28, 0],
      table: {
        widths: ['*', 'auto'],
        body: [
          [
            {
              text: `MILVITA COMMANDER · ${report.id} · ${report.isDemo ? 'TRYB DEMO' : 'SYSTEM'}`,
              fontSize: 7.5,
              color: '#525252',
              border: [false, true, false, false],
              borderColor: ['#808080', '#808080', '#808080', '#808080'],
            },
            {
              text: `Strona ${currentPage} z ${pageCount}`,
              fontSize: 7.5,
              bold: true,
              color: '#202020',
              alignment: 'right',
              border: [false, true, false, false],
              borderColor: ['#808080', '#808080', '#808080', '#808080'],
            },
          ],
        ],
      },
    }),
    content: [
      // Windows 95 Navy Titlebar
      {
        table: {
          widths: [18, '*', 'auto'],
          body: [
            [
              {
                text: 'M',
                bold: true,
                fontSize: 10,
                color: '#172604',
                fillColor: '#84CC16',
                alignment: 'center',
                margin: [0, 2, 0, 2],
              },
              {
                text: 'MILVITA COMMANDER — CENTRUM RAPORTÓW',
                bold: true,
                fontSize: 10.5,
                color: '#FFFFFF',
                fillColor: '#1B365D',
                margin: [2, 2, 0, 2],
              },
              {
                text: report.isDemo ? 'TRYB DEMO' : 'RAPORT',
                bold: true,
                fontSize: 8,
                color: '#172604',
                fillColor: '#84CC16',
                alignment: 'center',
                margin: [4, 3, 4, 2],
              },
            ],
          ],
        },
        layout: {
          hLineWidth: () => 1.5,
          vLineWidth: () => 1,
          hLineColor: () => '#0C1B33',
          vLineColor: () => '#0C1B33',
          paddingLeft: () => 4,
          paddingRight: () => 4,
          paddingTop: () => 4,
          paddingBottom: () => 4,
        },
        margin: [0, 0, 0, 8],
      },

      // Metadata Table (Win95 Sunken Grid)
      {
        table: {
          widths: [98, '*', 98, '*'],
          body: [
            [
              { text: 'ID RAPORTU', style: 'metaLabel' },
              { text: report.id, style: 'metaValueBold' },
              { text: 'ID WYKONANIA', style: 'metaLabel' },
              { text: report.executionId, style: 'metaValueBold' },
            ],
            [
              { text: 'DATA WYDANIA', style: 'metaLabel' },
              { text: report.createdAt, style: 'metaValue' },
              { text: 'STATUS WERYFIKACJI', style: 'metaLabel' },
              {
                text:
                  PL_VERIFICATION_STATUS_LABELS[report.verificationStatus] ??
                  report.verificationStatus,
                bold: true,
                fontSize: 8.5,
                color: VERIFICATION_COLOR[report.verificationStatus],
                fillColor: '#FFFFFF',
              },
            ],
            [
              { text: 'POLECENIE ŹRÓDŁOWE', style: 'metaLabel' },
              { text: `"${report.sourceCommand}"`, style: 'metaValue', colSpan: 3 },
              {},
              {},
            ],
            [
              { text: 'ZESPÓŁ AGENTÓW', style: 'metaLabel' },
              { text: agentNames, style: 'metaValue', colSpan: 3 },
              {},
              {},
            ],
          ],
        },
        layout: win95GridLayout,
        margin: [0, 0, 0, 10],
      },

      // Title & Executive Summary Box
      {
        table: {
          widths: ['*'],
          body: [
            [
              {
                text: 'TYTUŁ I PODSUMOWANIE WYKONAWCZE',
                style: 'sectionHeader',
              },
            ],
            [
              {
                stack: [
                  {
                    text: report.title,
                    fontSize: 12,
                    bold: true,
                    color: '#1B365D',
                    margin: [0, 0, 0, 5],
                  },
                  {
                    text: report.summary,
                    fontSize: 9,
                    lineHeight: 1.35,
                    color: '#202020',
                  },
                ],
                fillColor: '#FFFFFF',
              },
            ],
            [
              {
                text: 'REGUŁA AGENTA AUDYTORA: Dane oznaczone jako OSZACOWANE są estymacjami i nie są promowane do statusu POTWIERDZONE bez potwierdzenia źródłowego.',
                fontSize: 7.5,
                color: '#235789',
                fillColor: '#F6F9FC',
              },
            ],
          ],
        },
        layout: win95GridLayout,
        margin: [0, 0, 0, 10],
      },

      // Detailed Findings Tabular Section
      {
        text: 'WYNIKI SZCZEGÓŁOWE I KLASYFIKACJA JAKOŚCI DANYCH',
        style: 'blockLabel',
        margin: [0, 0, 0, 4],
      },
      {
        table: {
          headerRows: 1,
          dontBreakRows: true,
          widths: ['26%', '24%', '16%', '34%'],
          body: findingsRows,
        },
        layout: win95GridLayout,
        margin: [0, 0, 0, 10],
      },

      // Conclusions & Recommendations 2-column Win95 Table
      {
        table: {
          dontBreakRows: true,
          widths: ['50%', '50%'],
          body: [
            [
              { text: 'WNIOSKI', style: 'sectionHeader' },
              { text: 'REKOMENDACJE', style: 'sectionHeader' },
            ],
            [
              {
                ul: report.conclusions.map((c): Content => ({ text: c, margin: [0, 0, 0, 3] })),
                fontSize: 8.5,
                lineHeight: 1.3,
                fillColor: '#FFFFFF',
              },
              {
                ul: report.recommendations.map((r): Content => ({ text: r, margin: [0, 0, 0, 3] })),
                fontSize: 8.5,
                lineHeight: 1.3,
                fillColor: '#FFFFFF',
              },
            ],
          ],
        },
        layout: win95GridLayout,
        margin: [0, 0, 0, 10],
      },

      // Knowledge Center Citations Table (when attached)
      ...(report.knowledgeCitations && report.knowledgeCitations.length > 0
        ? [
            {
              text: 'CYTOWANIA I ŹRÓDŁA Z CENTRUM WIEDZY',
              style: 'blockLabel',
              margin: [0, 0, 0, 4] as [number, number, number, number],
            },
            {
              table: {
                headerRows: 1,
                dontBreakRows: true,
                widths: ['26%', '12%', '18%', '44%'],
                body: [
                  [
                    { text: 'DOKUMENT', style: 'tableHeader' },
                    { text: 'STRONA', style: 'tableHeader', alignment: 'center' as const },
                    { text: 'STATUS', style: 'tableHeader', alignment: 'center' as const },
                    { text: 'FRAGMENT', style: 'tableHeader' },
                  ],
                  ...report.knowledgeCitations.map((cit, idx): TableCell[] => {
                    const rowBg = idx % 2 === 1 ? '#F7F8FA' : '#FFFFFF';
                    return [
                      { text: `${cit.documentTitle} (${cit.originalFileName})`, style: 'cellBold', fillColor: rowBg },
                      { text: `Str. ${cit.pageNumber}`, style: 'cellValue', alignment: 'center', fillColor: rowBg },
                      {
                        text: PL_CITATION_STATUS_LABELS[cit.citationStatus] ?? cit.citationStatus,
                        style: 'qualityTag',
                        alignment: 'center',
                        fillColor: rowBg,
                      },
                      { text: cit.excerpt, style: 'cellMuted', fillColor: rowBg },
                    ];
                  }),
                ],
              },
              layout: win95GridLayout,
              margin: [0, 0, 0, 10] as [number, number, number, number],
            },
          ]
        : []),

      // Data Sources Footer Table
      {
        table: {
          widths: [105, '*'],
          body: [
            [
              { text: 'ŹRÓDŁA DANYCH', style: 'metaLabel' },
              { text: report.dataSources.join('  ·  '), style: 'metaValue' },
            ],
          ],
        },
        layout: win95GridLayout,
      },
    ],
    styles: {
      metaLabel: {
        fontSize: 7.5,
        bold: true,
        color: '#404040',
        fillColor: '#E8E8E8',
      },
      metaValue: {
        fontSize: 8.5,
        color: '#202020',
        fillColor: '#FFFFFF',
      },
      metaValueBold: {
        fontSize: 8.5,
        bold: true,
        color: '#1B365D',
        fillColor: '#FFFFFF',
      },
      sectionHeader: {
        fontSize: 8.5,
        bold: true,
        color: '#202020',
        fillColor: '#E8E8E8',
      },
      blockLabel: {
        fontSize: 8.5,
        bold: true,
        color: '#202020',
      },
      tableHeader: {
        fontSize: 7.5,
        bold: true,
        color: '#202020',
        fillColor: '#E8E8E8',
      },
      cellBold: {
        fontSize: 8.5,
        bold: true,
        color: '#202020',
      },
      cellValue: {
        fontSize: 8.5,
        bold: true,
        color: '#1B365D',
      },
      qualityTag: {
        fontSize: 7.5,
        bold: true,
      },
      cellMuted: {
        fontSize: 8,
        color: '#404040',
      },
      cellNote: {
        fontSize: 7.5,
        italics: true,
        color: '#946300',
      },
    },
  };

  await pm.createPdf(docDefinition).download(`${report.id}_MILVITA.pdf`);
}

export interface ModulePdfExportInput {
  connections: SystemConnections;
  agents: AIAgent[];
  approvals: ApprovalRequest[];
  reports: ReportDocument[];
  selectedReportId: string | null;
  executionHistory: ExecutionRecord[];
  selectedExecutionId: string | null;
  activeExecution: {
    executionId: string | null;
    command: string;
    intent: string;
    status: ExecutionRecord['status'];
    assignedAgents: AIAgent['id'][];
    orchestratorLogs: ExecutionRecord['orchestratorLogs'];
    timeline: ExecutionRecord['timeline'];
  };
  products: MilvitaProduct[];
  suppliers: SupplierRecord[];
  supplierOffers: SupplierOffer[];
  complianceDocs: ComplianceDocument[];
  marketInsights: MarketInsight[];
  salesRecords: ShopifySalesRecord[];
  tenders: ProcurementTender[];
  tasks: OperationalTask[];
  knowledgeUser: KnowledgeUserPublic | null;
}

const ROADMAP_STORAGE_KEY = 'milvita_roadmap_gantt_v1';

function readCurrentRoadmapItems(): RoadmapGanttItem[] {
  try {
    const raw = localStorage.getItem(ROADMAP_STORAGE_KEY);
    if (!raw) return INITIAL_ROADMAP_ITEMS;
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed) || parsed.length === 0) return INITIAL_ROADMAP_ITEMS;
    const byId = new Map<string, Partial<RoadmapGanttItem>>();
    for (const entry of parsed) {
      if (entry && typeof entry === 'object' && 'id' in entry && typeof entry.id === 'string') {
        byId.set(entry.id, entry as Partial<RoadmapGanttItem>);
      }
    }
    return INITIAL_ROADMAP_ITEMS.map((base) => {
      const saved = byId.get(base.id);
      if (!saved) return base;
      return {
        ...base,
        startWeek: typeof saved.startWeek === 'number' ? saved.startWeek : base.startWeek,
        durationWeeks: typeof saved.durationWeeks === 'number' ? saved.durationWeeks : base.durationWeeks,
        progress: typeof saved.progress === 'number' ? saved.progress : base.progress,
        status:
          saved.status === 'PLANNED' ||
          saved.status === 'IN_PROGRESS' ||
          saved.status === 'BLOCKED' ||
          saved.status === 'DONE'
            ? saved.status
            : base.status,
      };
    });
  } catch {
    return INITIAL_ROADMAP_ITEMS;
  }
}

function formatNowStamp(): { display: string; fileDate: string } {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return {
    display: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`,
    fileDate: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
  };
}

function sectionTitle(text: string): Content {
  return {
    text,
    style: 'blockLabel',
    margin: [0, 6, 0, 4],
  };
}

function emptyRow(message: string, colSpan: number): TableCell[] {
  return [
    { text: message, style: 'cellMuted', colSpan },
    ...Array.from({ length: Math.max(0, colSpan - 1) }, () => ({})),
  ];
}

export async function exportModuleToPdf(
  moduleId: ModuleId,
  data: ModulePdfExportInput,
  watermarkConfig?: PdfWatermarkConfig
): Promise<string> {
  const moduleDef = MODULE_BY_ID[moduleId] ?? MODULE_BY_ID.OVERVIEW;
  const sectionDef = NAV_SECTION_BY_ID[moduleDef.category];
  const stamp = formatNowStamp();

  // If REPORTS module and a specific report is selected (or latest available), reuse rich report PDF layout if user exports REPORTS directly?
  // Better yet: build a dedicated module PDF report tailored to each module's live state (and for REPORTS include full library + active report summary)!

  const moduleSpecificContent: Content[] = [];

  switch (moduleId) {
    case 'OVERVIEW': {
      const pendingApprovals = data.approvals.filter((a) => a.status === 'PENDING');
      const missingDocs = data.complianceDocs.filter(
        (d) => d.status === 'MISSING' || d.status === 'CONFLICT'
      );
      const activeAgents = data.agents.filter(
        (a) => a.status === 'WORKING' || a.status === 'DISPATCHED' || a.status === 'WAITING_DATA'
      ).length;

      moduleSpecificContent.push(sectionTitle('WSKAŹNIKI OPERACYJNE PULPITU GŁÓWNEGO'));
      moduleSpecificContent.push({
        table: {
          widths: ['*', '*', '*', '*'],
          body: [
            [
              { text: 'PRODUKTY MASTER SKU', style: 'tableHeader' },
              { text: 'OCZEKUJĄCE AKCEPTACJE', style: 'tableHeader' },
              { text: 'BLOKERY ZGODNOŚCI', style: 'tableHeader' },
              { text: 'AGENCI AI (AKTYWNI)', style: 'tableHeader' },
            ],
            [
              { text: String(data.products.length), style: 'cellValue' },
              { text: String(pendingApprovals.length), style: 'cellValue' },
              { text: String(missingDocs.length), style: 'cellValue' },
              { text: `${activeAgents} / ${data.agents.length}`, style: 'cellValue' },
            ],
          ],
        },
        layout: win95GridLayout,
        margin: [0, 0, 0, 8],
      });

      moduleSpecificContent.push(sectionTitle('STATUS POŁĄCZEŃ I ADAPTERÓW'));
      moduleSpecificContent.push({
        table: {
          widths: ['35%', '25%', '40%'],
          body: [
            [
              { text: 'KOMPONENT', style: 'tableHeader' },
              { text: 'STATUS', style: 'tableHeader' },
              { text: 'OSTATNIA SYNCHRONIZACJA', style: 'tableHeader' },
            ],
            ['System główny', PL_CONNECTION_LABELS[data.connections.system], data.connections.lastSync],
            ['Brama API', PL_CONNECTION_LABELS[data.connections.apiGateway], data.connections.lastSync],
            ['Scenariusze Make', PL_CONNECTION_LABELS[data.connections.make], data.connections.lastSync],
            ['Airtable', PL_CONNECTION_LABELS[data.connections.airtable], data.connections.lastSync],
            ['Shopify', PL_CONNECTION_LABELS[data.connections.shopify], data.connections.lastSync],
          ],
        },
        layout: win95GridLayout,
        margin: [0, 0, 0, 8],
      });

      moduleSpecificContent.push(sectionTitle('NAJWAŻNIEJSZE OCZEKUJĄCE DECYZJE'));
      moduleSpecificContent.push({
        table: {
          headerRows: 1,
          widths: ['16%', '44%', '20%', '20%'],
          body: [
            [
              { text: 'ID', style: 'tableHeader' },
              { text: 'PROPOZYCJA', style: 'tableHeader' },
              { text: 'KATEGORIA', style: 'tableHeader' },
              { text: 'NOWA WARTOŚĆ', style: 'tableHeader' },
            ],
            ...(pendingApprovals.length === 0
              ? [emptyRow('Brak oczekujących decyzji w Centrum akceptacji.', 4)]
              : pendingApprovals.slice(0, 8).map((ap, idx): TableCell[] => {
                  const bg = idx % 2 === 1 ? '#F7F8FA' : '#FFFFFF';
                  return [
                    { text: ap.id, style: 'cellValue', fillColor: bg },
                    { text: ap.title, style: 'cellBold', fillColor: bg },
                    { text: PL_APPROVAL_CATEGORY_LABELS[ap.category], style: 'cellMuted', fillColor: bg },
                    { text: ap.newValue, style: 'cellMuted', fillColor: bg },
                  ];
                })),
          ],
        },
        layout: win95GridLayout,
      });
      break;
    }

    case 'COMMAND_CENTER': {
      const latest = data.activeExecution.executionId
        ? {
            id: data.activeExecution.executionId,
            command: data.activeExecution.command,
            intent: data.activeExecution.intent,
            status: data.activeExecution.status,
            timeline: data.activeExecution.timeline,
            logs: data.activeExecution.orchestratorLogs,
          }
        : data.executionHistory[0]
        ? {
            id: data.executionHistory[0].id,
            command: data.executionHistory[0].command,
            intent: data.executionHistory[0].intent,
            status: data.executionHistory[0].status,
            timeline: data.executionHistory[0].timeline,
            logs: data.executionHistory[0].orchestratorLogs,
          }
        : null;

      moduleSpecificContent.push(sectionTitle('AKTYWNE LUB OSTATNIE WYKONANIE POLECENIA'));
      if (!latest) {
        moduleSpecificContent.push({
          text: 'Brak zarejestrowanych wykonań w sesji.',
          style: 'cellMuted',
        });
      } else {
        moduleSpecificContent.push({
          table: {
            widths: [110, '*'],
            body: [
              [{ text: 'ID WYKONANIA', style: 'metaLabel' }, { text: latest.id, style: 'metaValueBold' }],
              [{ text: 'POLECENIE', style: 'metaLabel' }, { text: latest.command, style: 'metaValue' }],
              [{ text: 'INTENCJA', style: 'metaLabel' }, { text: latest.intent || '—', style: 'metaValue' }],
              [
                { text: 'STATUS', style: 'metaLabel' },
                { text: PL_EXECUTION_STATUS_LABELS[latest.status] ?? latest.status, style: 'metaValueBold' },
              ],
            ],
          },
          layout: win95GridLayout,
          margin: [0, 0, 0, 8],
        });

        moduleSpecificContent.push(sectionTitle('OŚ CZASU ZDARZEŃ ORKIESTRATORA'));
        moduleSpecificContent.push({
          table: {
            headerRows: 1,
            dontBreakRows: true,
            widths: ['14%', '24%', '62%'],
            body: [
              [
                { text: 'CZAS', style: 'tableHeader' },
                { text: 'ŹRÓDŁO → CEL', style: 'tableHeader' },
                { text: 'KOMUNIKAT', style: 'tableHeader' },
              ],
              ...(latest.timeline.length === 0
                ? [emptyRow('Brak zdarzeń na osi czasu.', 3)]
                : latest.timeline.slice(0, 25).map((ev, idx): TableCell[] => {
                    const bg = idx % 2 === 1 ? '#F7F8FA' : '#FFFFFF';
                    return [
                      { text: ev.timestamp, style: 'cellMuted', fillColor: bg },
                      {
                        text: `${ev.source}${ev.target ? ` → ${ev.target}` : ''}`,
                        style: 'cellBold',
                        fillColor: bg,
                      },
                      { text: ev.message, style: 'cellMuted', fillColor: bg },
                    ];
                  })),
            ],
          },
          layout: win95GridLayout,
        });
      }
      break;
    }

    case 'APPROVAL_CENTER': {
      moduleSpecificContent.push(sectionTitle('REJESTR DECYZJI CENTRUM AKCEPTACJI'));
      moduleSpecificContent.push({
        table: {
          headerRows: 1,
          dontBreakRows: true,
          widths: ['12%', '26%', '18%', '28%', '16%'],
          body: [
            [
              { text: 'ID', style: 'tableHeader' },
              { text: 'TYTUŁ I REKORD', style: 'tableHeader' },
              { text: 'KATEGORIA', style: 'tableHeader' },
              { text: 'PROPONOWANA ZMIANA', style: 'tableHeader' },
              { text: 'STATUS', style: 'tableHeader', alignment: 'center' },
            ],
            ...(data.approvals.length === 0
              ? [emptyRow('Brak wniosków w Centrum akceptacji.', 5)]
              : data.approvals.map((ap, idx): TableCell[] => {
                  const bg = idx % 2 === 1 ? '#F7F8FA' : '#FFFFFF';
                  return [
                    { text: ap.id, style: 'cellValue', fillColor: bg },
                    { text: `${ap.title}\n(${ap.targetRecord})`, style: 'cellBold', fillColor: bg },
                    { text: PL_APPROVAL_CATEGORY_LABELS[ap.category], style: 'cellMuted', fillColor: bg },
                    { text: `${ap.currentValue} → ${ap.newValue}`, style: 'cellMuted', fillColor: bg },
                    {
                      text: PL_APPROVAL_STATUS_LABELS[ap.status],
                      style: 'qualityTag',
                      alignment: 'center',
                      color:
                        ap.status === 'APPROVED'
                          ? '#16803C'
                          : ap.status === 'REJECTED'
                          ? '#C83B35'
                          : '#946300',
                      fillColor: bg,
                    },
                  ];
                })),
          ],
        },
        layout: win95GridLayout,
      });
      break;
    }

    case 'PRODUCTS': {
      moduleSpecificContent.push(sectionTitle('KATALOG MASTER SKU MILVITA'));
      moduleSpecificContent.push({
        table: {
          headerRows: 1,
          dontBreakRows: true,
          widths: ['16%', '26%', '10%', '10%', '12%', '12%', '14%'],
          body: [
            [
              { text: 'MASTER SKU', style: 'tableHeader' },
              { text: 'NAZWA PRODUKTU', style: 'tableHeader' },
              { text: 'KCAL', style: 'tableHeader', alignment: 'right' },
              { text: 'MASA', style: 'tableHeader', alignment: 'right' },
              { text: 'COGS PLN', style: 'tableHeader', alignment: 'right' },
              { text: 'MARŻA %', style: 'tableHeader', alignment: 'right' },
              { text: 'STATUS', style: 'tableHeader', alignment: 'center' },
            ],
            ...data.products.map((p, idx): TableCell[] => {
              const bg = idx % 2 === 1 ? '#F7F8FA' : '#FFFFFF';
              return [
                { text: p.masterSku, style: 'cellValue', fillColor: bg },
                { text: `${p.name} (${p.variant})`, style: 'cellBold', fillColor: bg },
                { text: String(p.totalKcal), style: 'cellMuted', alignment: 'right', fillColor: bg },
                { text: `${p.totalWeightG} g`, style: 'cellMuted', alignment: 'right', fillColor: bg },
                { text: p.unitCostPln.toFixed(2), style: 'cellMuted', alignment: 'right', fillColor: bg },
                { text: `${p.marginPercent.toFixed(1)}%`, style: 'cellValue', alignment: 'right', fillColor: bg },
                {
                  text: PL_PRODUCT_STATUS_LABELS[p.status],
                  style: 'qualityTag',
                  alignment: 'center',
                  fillColor: bg,
                },
              ];
            }),
          ],
        },
        layout: win95GridLayout,
        margin: [0, 0, 0, 8],
      });

      data.products.forEach((prod) => {
        moduleSpecificContent.push(sectionTitle(`STRUKTURA BOM: ${prod.name} (${prod.masterSku})`));
        moduleSpecificContent.push({
          table: {
            headerRows: 1,
            dontBreakRows: true,
            widths: ['16%', '34%', '12%', '12%', '14%', '12%'],
            body: [
              [
                { text: 'SKU SKŁ.', style: 'tableHeader' },
                { text: 'KOMPONENT', style: 'tableHeader' },
                { text: 'MASA', style: 'tableHeader', alignment: 'right' },
                { text: 'KCAL', style: 'tableHeader', alignment: 'right' },
                { text: 'KOSZT PLN', style: 'tableHeader', alignment: 'right' },
                { text: 'JAKOŚĆ', style: 'tableHeader', alignment: 'center' },
              ],
              ...prod.bom.map((b, idx): TableCell[] => {
                const bg = idx % 2 === 1 ? '#F7F8FA' : '#FFFFFF';
                return [
                  { text: b.sku, style: 'cellMuted', fillColor: bg },
                  { text: `${b.name} (${b.supplier})`, style: 'cellBold', fillColor: bg },
                  { text: `${b.weightG} g`, style: 'cellMuted', alignment: 'right', fillColor: bg },
                  { text: String(b.kcal), style: 'cellMuted', alignment: 'right', fillColor: bg },
                  { text: b.unitCostPln.toFixed(2), style: 'cellValue', alignment: 'right', fillColor: bg },
                  {
                    text: PL_DATA_QUALITY_LABELS[b.dataQuality],
                    style: 'qualityTag',
                    alignment: 'center',
                    fillColor: bg,
                  },
                ];
              }),
            ],
          },
          layout: win95GridLayout,
          margin: [0, 0, 0, 6],
        });
      });
      break;
    }

    case 'SUPPLIERS': {
      moduleSpecificContent.push(sectionTitle('REJESTR PRODUCENTÓW I DOSTAWCÓW'));
      moduleSpecificContent.push({
        table: {
          headerRows: 1,
          dontBreakRows: true,
          widths: ['24%', '24%', '14%', '10%', '28%'],
          body: [
            [
              { text: 'DOSTAWCA', style: 'tableHeader' },
              { text: 'KATEGORIA', style: 'tableHeader' },
              { text: 'STATUS', style: 'tableHeader', alignment: 'center' },
              { text: 'OTIF %', style: 'tableHeader', alignment: 'right' },
              { text: 'CERTYFIKATY', style: 'tableHeader' },
            ],
            ...data.suppliers.map((s, idx): TableCell[] => {
              const bg = idx % 2 === 1 ? '#F7F8FA' : '#FFFFFF';
              return [
                { text: `${s.name} (${s.country})`, style: 'cellBold', fillColor: bg },
                { text: s.category, style: 'cellMuted', fillColor: bg },
                {
                  text: PL_SUPPLIER_STATUS_LABELS[s.cooperationStatus],
                  style: 'qualityTag',
                  alignment: 'center',
                  fillColor: bg,
                },
                {
                  text: s.onTimeRate !== null ? `${s.onTimeRate.toFixed(1)}%` : '[TBD]',
                  style: 'cellValue',
                  alignment: 'right',
                  fillColor: bg,
                },
                { text: s.certs.join(', '), style: 'cellMuted', fillColor: bg },
              ];
            }),
          ],
        },
        layout: win95GridLayout,
        margin: [0, 0, 0, 8],
      });

      moduleSpecificContent.push(sectionTitle('AKTUALNE OFERTY CENOWE I ZMIANY CEN'));
      moduleSpecificContent.push({
        table: {
          headerRows: 1,
          dontBreakRows: true,
          widths: ['15%', '27%', '20%', '13%', '13%', '12%'],
          body: [
            [
              { text: 'SKU', style: 'tableHeader' },
              { text: 'KOMPONENT', style: 'tableHeader' },
              { text: 'DOSTAWCA', style: 'tableHeader' },
              { text: 'POPRZ. PLN', style: 'tableHeader', alignment: 'right' },
              { text: 'AKT. PLN', style: 'tableHeader', alignment: 'right' },
              { text: 'ZMIANA', style: 'tableHeader', alignment: 'right' },
            ],
            ...data.supplierOffers.map((o, idx): TableCell[] => {
              const bg = idx % 2 === 1 ? '#F7F8FA' : '#FFFFFF';
              const delta = ((o.unitPricePln - o.previousPricePln) / o.previousPricePln) * 100;
              return [
                { text: o.componentSku, style: 'cellMuted', fillColor: bg },
                { text: o.componentName, style: 'cellBold', fillColor: bg },
                { text: o.supplierName, style: 'cellMuted', fillColor: bg },
                { text: o.previousPricePln.toFixed(2), style: 'cellMuted', alignment: 'right', fillColor: bg },
                { text: o.unitPricePln.toFixed(2), style: 'cellValue', alignment: 'right', fillColor: bg },
                {
                  text: `${delta >= 0 ? '+' : ''}${delta.toFixed(1)}%`,
                  style: 'qualityTag',
                  alignment: 'right',
                  color: delta > 0 ? '#C83B35' : '#16803C',
                  fillColor: bg,
                },
              ];
            }),
          ],
        },
        layout: win95GridLayout,
      });
      break;
    }

    case 'FINANCE': {
      moduleSpecificContent.push(sectionTitle('ANALIZA COGS I RENTOWNOŚCI PORTFELA SKU'));
      moduleSpecificContent.push({
        table: {
          headerRows: 1,
          dontBreakRows: true,
          widths: ['16%', '26%', '14%', '14%', '14%', '16%'],
          body: [
            [
              { text: 'MASTER SKU', style: 'tableHeader' },
              { text: 'PRODUKT', style: 'tableHeader' },
              { text: 'COGS PLN', style: 'tableHeader', alignment: 'right' },
              { text: 'HURT PLN', style: 'tableHeader', alignment: 'right' },
              { text: 'DETAL PLN', style: 'tableHeader', alignment: 'right' },
              { text: 'MARŻA B2B %', style: 'tableHeader', alignment: 'right' },
            ],
            ...data.products.map((p, idx): TableCell[] => {
              const bg = idx % 2 === 1 ? '#F7F8FA' : '#FFFFFF';
              return [
                { text: p.masterSku, style: 'cellValue', fillColor: bg },
                { text: p.name, style: 'cellBold', fillColor: bg },
                { text: p.unitCostPln.toFixed(2), style: 'cellMuted', alignment: 'right', fillColor: bg },
                { text: p.wholesalePricePln.toFixed(2), style: 'cellMuted', alignment: 'right', fillColor: bg },
                { text: p.retailPricePln.toFixed(2), style: 'cellMuted', alignment: 'right', fillColor: bg },
                { text: `${p.marginPercent.toFixed(1)}%`, style: 'cellValue', alignment: 'right', fillColor: bg },
              ];
            }),
          ],
        },
        layout: win95GridLayout,
      });
      break;
    }

    case 'SALES': {
      const totalRev = data.salesRecords.reduce((acc, s) => acc + s.revenuePln, 0);
      const totalMargin = data.salesRecords.reduce((acc, s) => acc + s.grossMarginPln, 0);

      moduleSpecificContent.push(sectionTitle('PODSUMOWANIE SPRZEDAŻY D2C / B2B'));
      moduleSpecificContent.push({
        table: {
          widths: ['*', '*', '*'],
          body: [
            [
              { text: 'LICZBA TRANSAKCJI', style: 'tableHeader' },
              { text: 'PRZYCHÓD ŁĄCZNY', style: 'tableHeader' },
              { text: 'MARŻA BRUTTO', style: 'tableHeader' },
            ],
            [
              { text: String(data.salesRecords.length), style: 'cellValue' },
              { text: `${totalRev.toFixed(2)} PLN`, style: 'cellValue' },
              { text: `${totalMargin.toFixed(2)} PLN`, style: 'cellValue' },
            ],
          ],
        },
        layout: win95GridLayout,
        margin: [0, 0, 0, 8],
      });

      moduleSpecificContent.push(sectionTitle('REJESTR ZAMÓWIEŃ SPRZEDAŻOWYCH'));
      moduleSpecificContent.push({
        table: {
          headerRows: 1,
          dontBreakRows: true,
          widths: ['14%', '12%', '16%', '24%', '10%', '12%', '12%'],
          body: [
            [
              { text: 'NR ZAM.', style: 'tableHeader' },
              { text: 'DATA', style: 'tableHeader' },
              { text: 'KANAŁ', style: 'tableHeader' },
              { text: 'PRODUKT / SKU', style: 'tableHeader' },
              { text: 'SZT.', style: 'tableHeader', alignment: 'right' },
              { text: 'PRZYCHÓD', style: 'tableHeader', alignment: 'right' },
              { text: 'STATUS', style: 'tableHeader', alignment: 'center' },
            ],
            ...data.salesRecords.map((s, idx): TableCell[] => {
              const bg = idx % 2 === 1 ? '#F7F8FA' : '#FFFFFF';
              return [
                { text: s.orderNumber, style: 'cellValue', fillColor: bg },
                { text: s.date, style: 'cellMuted', fillColor: bg },
                { text: s.channel, style: 'cellMuted', fillColor: bg },
                { text: `${s.productName} (${s.sku})`, style: 'cellBold', fillColor: bg },
                { text: String(s.quantity), style: 'cellMuted', alignment: 'right', fillColor: bg },
                { text: `${s.revenuePln.toFixed(2)}`, style: 'cellValue', alignment: 'right', fillColor: bg },
                {
                  text: PL_FULFILLMENT_STATUS_LABELS[s.fulfillmentStatus],
                  style: 'qualityTag',
                  alignment: 'center',
                  fillColor: bg,
                },
              ];
            }),
          ],
        },
        layout: win95GridLayout,
      });
      break;
    }

    case 'MARKET_INTELLIGENCE': {
      moduleSpecificContent.push(sectionTitle('PORÓWNANIE RYNKU I KONKURENCJI'));
      moduleSpecificContent.push({
        table: {
          headerRows: 1,
          dontBreakRows: true,
          widths: ['18%', '20%', '12%', '10%', '26%', '14%'],
          body: [
            [
              { text: 'SEGMENT / FIRMA', style: 'tableHeader' },
              { text: 'PRODUKT', style: 'tableHeader' },
              { text: 'CENA PLN', style: 'tableHeader', alignment: 'right' },
              { text: 'KCAL', style: 'tableHeader', alignment: 'right' },
              { text: 'SZANSA / TREND', style: 'tableHeader' },
              { text: 'JAKOŚĆ', style: 'tableHeader', alignment: 'center' },
            ],
            ...data.marketInsights.map((m, idx): TableCell[] => {
              const bg = idx % 2 === 1 ? '#F7F8FA' : '#FFFFFF';
              return [
                { text: `${m.competitorOrSegment} (${m.region})`, style: 'cellBold', fillColor: bg },
                { text: m.productName, style: 'cellMuted', fillColor: bg },
                { text: m.estimatedPricePln.toFixed(2), style: 'cellValue', alignment: 'right', fillColor: bg },
                { text: String(m.kcal), style: 'cellMuted', alignment: 'right', fillColor: bg },
                { text: `${m.trend} · ${m.opportunity}`, style: 'cellMuted', fillColor: bg },
                {
                  text: PL_DATA_QUALITY_LABELS[m.quality],
                  style: 'qualityTag',
                  alignment: 'center',
                  fillColor: bg,
                },
              ];
            }),
          ],
        },
        layout: win95GridLayout,
      });
      break;
    }

    case 'PROCUREMENT_MON': {
      moduleSpecificContent.push(sectionTitle('POSTĘPOWANIA MON / NATO I GOTOWOŚĆ SWZ'));
      moduleSpecificContent.push({
        table: {
          headerRows: 1,
          dontBreakRows: true,
          widths: ['16%', '26%', '12%', '14%', '12%', '20%'],
          body: [
            [
              { text: 'NR REF.', style: 'tableHeader' },
              { text: 'ZAMAWIAJĄCY / TEMAT', style: 'tableHeader' },
              { text: 'TERMIN', style: 'tableHeader' },
              { text: 'WARTOŚĆ PLN', style: 'tableHeader', alignment: 'right' },
              { text: 'SWZ %', style: 'tableHeader', alignment: 'right' },
              { text: 'STATUS I BRAKI', style: 'tableHeader' },
            ],
            ...data.tenders.map((t, idx): TableCell[] => {
              const bg = idx % 2 === 1 ? '#F7F8FA' : '#FFFFFF';
              return [
                { text: `${t.referenceNumber}\n(${t.requiredStandard})`, style: 'cellValue', fillColor: bg },
                { text: `${t.authority}\n${t.title}`, style: 'cellBold', fillColor: bg },
                { text: t.deadline, style: 'cellMuted', fillColor: bg },
                {
                  text: t.estimatedValuePln.toLocaleString('pl-PL'),
                  style: 'cellValue',
                  alignment: 'right',
                  fillColor: bg,
                },
                { text: `${t.swzCompleteness}%`, style: 'cellValue', alignment: 'right', fillColor: bg },
                {
                  text: `${PL_TENDER_STATUS_LABELS[t.readinessStatus]}${
                    t.gaps.length > 0 ? `\nBraki: ${t.gaps.join('; ')}` : ''
                  }`,
                  style: 'cellMuted',
                  fillColor: bg,
                },
              ];
            }),
          ],
        },
        layout: win95GridLayout,
      });
      break;
    }

    case 'TASKS': {
      moduleSpecificContent.push(sectionTitle('KOLEJKA ZADAŃ OPERACYJNYCH'));
      moduleSpecificContent.push({
        table: {
          headerRows: 1,
          dontBreakRows: true,
          widths: ['12%', '38%', '14%', '12%', '24%'],
          body: [
            [
              { text: 'ID', style: 'tableHeader' },
              { text: 'ZADANIE', style: 'tableHeader' },
              { text: 'PRIORYTET', style: 'tableHeader', alignment: 'center' },
              { text: 'TERMIN', style: 'tableHeader' },
              { text: 'AGENT / STATUS', style: 'tableHeader' },
            ],
            ...(data.tasks.length === 0
              ? [emptyRow('Brak zadań operacyjnych.', 5)]
              : data.tasks.map((t, idx): TableCell[] => {
                  const bg = idx % 2 === 1 ? '#F7F8FA' : '#FFFFFF';
                  return [
                    { text: t.id, style: 'cellValue', fillColor: bg },
                    { text: t.title, style: 'cellBold', fillColor: bg },
                    {
                      text: PL_PRIORITY_LABELS[t.priority],
                      style: 'qualityTag',
                      alignment: 'center',
                      fillColor: bg,
                    },
                    { text: t.dueDate, style: 'cellMuted', fillColor: bg },
                    {
                      text: `${PL_AGENT_NAMES[t.assignedAgent]}\n[${PL_TASK_STATUS_LABELS[t.status]}]`,
                      style: 'cellMuted',
                      fillColor: bg,
                    },
                  ];
                })),
          ],
        },
        layout: win95GridLayout,
      });
      break;
    }

    case 'ROADMAP': {
      const roadmapItems = readCurrentRoadmapItems();
      const phaseOrder: RoadmapPhaseId[] = ['P0', 'P1', 'P2'];

      moduleSpecificContent.push(sectionTitle('POSTĘP FAZ WDROŻENIA MILVITA OS (P0–P2)'));
      moduleSpecificContent.push({
        table: {
          headerRows: 1,
          widths: ['18%', '42%', '16%', '12%', '12%'],
          body: [
            [
              { text: 'FAZA', style: 'tableHeader' },
              { text: 'ZAKRES ETAPU', style: 'tableHeader' },
              { text: 'OKNO', style: 'tableHeader' },
              { text: 'UKOŃCZONE', style: 'tableHeader', alignment: 'right' },
              { text: 'POSTĘP %', style: 'tableHeader', alignment: 'right' },
            ],
            ...phaseOrder.map((pId, idx): TableCell[] => {
              const meta = ROADMAP_PHASES.find((p) => p.id === pId)!;
              const work = roadmapItems.filter((i) => i.phase === pId && !i.isMilestone);
              const done = work.filter((i) => i.status === 'DONE').length;
              const avg =
                work.length > 0
                  ? Math.round(work.reduce((acc, i) => acc + i.progress, 0) / work.length)
                  : 0;
              const bg = idx % 2 === 1 ? '#F7F8FA' : '#FFFFFF';
              return [
                { text: meta.code, style: 'cellValue', fillColor: bg },
                { text: meta.title, style: 'cellBold', fillColor: bg },
                { text: meta.targetWeeks, style: 'cellMuted', fillColor: bg },
                { text: `${done}/${work.length}`, style: 'cellMuted', alignment: 'right', fillColor: bg },
                { text: `${avg}%`, style: 'cellValue', alignment: 'right', fillColor: bg },
              ];
            }),
          ],
        },
        layout: win95GridLayout,
        margin: [0, 0, 0, 8],
      });

      moduleSpecificContent.push(sectionTitle('SZCZEGÓŁOWY HARMONOGRAM ZADAŃ GANTTA'));
      moduleSpecificContent.push({
        table: {
          headerRows: 1,
          dontBreakRows: true,
          widths: ['10%', '34%', '20%', '12%', '10%', '14%'],
          body: [
            [
              { text: 'ID', style: 'tableHeader' },
              { text: 'ZADANIE / KAMIEŃ MILOWY', style: 'tableHeader' },
              { text: 'ODPOWIEDZIALNY', style: 'tableHeader' },
              { text: 'TYGODNIE', style: 'tableHeader', alignment: 'center' },
              { text: 'POSTĘP', style: 'tableHeader', alignment: 'right' },
              { text: 'STATUS', style: 'tableHeader', alignment: 'center' },
            ],
            ...roadmapItems.map((it, idx): TableCell[] => {
              const bg = idx % 2 === 1 ? '#F7F8FA' : '#FFFFFF';
              return [
                { text: `${it.id} (${it.phase})`, style: 'cellValue', fillColor: bg },
                {
                  text: `${it.title} [${INTEGRATION_LABELS_PL[it.integration]}]`,
                  style: 'cellBold',
                  fillColor: bg,
                },
                { text: it.ownerLabel, style: 'cellMuted', fillColor: bg },
                {
                  text: `T${it.startWeek}–T${it.startWeek + it.durationWeeks - 1}`,
                  style: 'cellMuted',
                  alignment: 'center',
                  fillColor: bg,
                },
                { text: `${it.progress}%`, style: 'cellValue', alignment: 'right', fillColor: bg },
                {
                  text: ROADMAP_STATUS_LABELS_PL[it.status],
                  style: 'qualityTag',
                  alignment: 'center',
                  fillColor: bg,
                },
              ];
            }),
          ],
        },
        layout: win95GridLayout,
      });
      break;
    }

    case 'KNOWLEDGE_CENTER': {
      moduleSpecificContent.push(sectionTitle('STAN REPOZYTORIUM CENTRUM WIEDZY (LIVE BACKEND)'));
      if (!getKnowledgeAuthToken()) {
        moduleSpecificContent.push({
          table: {
            widths: ['*'],
            body: [
              [
                {
                  text: 'Wymagane uwierzytelnienie sesji RBAC w Centrum Wiedzy, aby pobrać z serwera aktualną listę dokumentów PDF/DOCX/TXT i statusy indeksacji Gemini File Search.',
                  style: 'cellMuted',
                },
              ],
            ],
          },
          layout: win95GridLayout,
        });
      } else {
        try {
          const [sysStatus, docsList]: [KnowledgeSystemStatus, KnowledgeDocument[]] =
            await Promise.all([getKnowledgeStatus(), listKnowledgeDocuments()]);

          moduleSpecificContent.push({
            table: {
              widths: ['*', '*', '*', '*'],
              body: [
                [
                  { text: 'DOKUMENTY ŁĄCZNIE', style: 'tableHeader' },
                  { text: 'ZAINDEKSOWANE', style: 'tableHeader' },
                  { text: 'GEMINI SYNC', style: 'tableHeader' },
                  { text: 'PRZETERMINOWANE', style: 'tableHeader' },
                ],
                [
                  { text: String(sysStatus.totalDocuments), style: 'cellValue' },
                  { text: String(sysStatus.indexedDocuments), style: 'cellValue' },
                  { text: String(sysStatus.geminiSyncedDocuments), style: 'cellValue' },
                  { text: String(sysStatus.outdatedDocuments), style: 'cellValue' },
                ],
              ],
            },
            layout: win95GridLayout,
            margin: [0, 0, 0, 8],
          });

          moduleSpecificContent.push(sectionTitle('DOKUMENTY W BAZIE WIEDZY'));
          moduleSpecificContent.push({
            table: {
              headerRows: 1,
              dontBreakRows: true,
              widths: ['28%', '14%', '12%', '22%', '24%'],
              body: [
                [
                  { text: 'TYTUŁ I PLIK', style: 'tableHeader' },
                  { text: 'KATEGORIA', style: 'tableHeader' },
                  { text: 'STRONY', style: 'tableHeader', alignment: 'right' },
                  { text: 'STATUS INDEKSU', style: 'tableHeader', alignment: 'center' },
                  { text: 'WAŻNOŚĆ / WERSJA', style: 'tableHeader' },
                ],
                ...(docsList.length === 0
                  ? [emptyRow('Brak dokumentów w repozytorium Centrum Wiedzy.', 5)]
                  : docsList.map((doc, idx): TableCell[] => {
                      const bg = idx % 2 === 1 ? '#F7F8FA' : '#FFFFFF';
                      return [
                        { text: `${doc.title}\n(${doc.originalFileName})`, style: 'cellBold', fillColor: bg },
                        { text: doc.category, style: 'cellMuted', fillColor: bg },
                        { text: String(doc.pageCount), style: 'cellMuted', alignment: 'right', fillColor: bg },
                        {
                          text: PL_KNOWLEDGE_INDEX_LABELS[doc.indexStatus] ?? doc.indexStatus,
                          style: 'qualityTag',
                          alignment: 'center',
                          fillColor: bg,
                        },
                        {
                          text: `v${doc.version} · ${doc.validUntil ?? 'Bezterminowy'}${
                            doc.isOutdated ? ' [PRZETERMINOWANY]' : ''
                          }`,
                          style: 'cellMuted',
                          fillColor: bg,
                        },
                      ];
                    })),
              ],
            },
            layout: win95GridLayout,
          });
        } catch (err) {
          moduleSpecificContent.push({
            text: `Nie udało się pobrać listy dokumentów z serwera Centrum Wiedzy: ${
              err instanceof Error ? err.message : 'błąd połączenia'
            }`,
            style: 'cellNote',
          });
        }
      }
      break;
    }

    case 'REPORTS': {
      const selected =
        data.reports.find((r) => r.id === data.selectedReportId) || data.reports[0] || null;
      if (selected) {
        await downloadReportAsPdf(selected, data.agents, watermarkConfig);
        return `${selected.id}_MILVITA.pdf`;
      }
      moduleSpecificContent.push({
        text: 'Brak wygenerowanych raportów do eksportu.',
        style: 'cellMuted',
      });
      break;
    }

    case 'COMPLIANCE': {
      moduleSpecificContent.push(sectionTitle('REJESTR ZGODNOŚCI I CERTYFIKACJI'));
      moduleSpecificContent.push({
        table: {
          headerRows: 1,
          dontBreakRows: true,
          widths: ['14%', '28%', '14%', '14%', '12%', '18%'],
          body: [
            [
              { text: 'KOD', style: 'tableHeader' },
              { text: 'DOKUMENT I ZAKRES', style: 'tableHeader' },
              { text: 'STANDARD', style: 'tableHeader' },
              { text: 'STATUS', style: 'tableHeader', alignment: 'center' },
              { text: 'WAŻNY DO', style: 'tableHeader' },
              { text: 'WŁAŚCICIEL', style: 'tableHeader' },
            ],
            ...data.complianceDocs.map((c, idx): TableCell[] => {
              const bg = idx % 2 === 1 ? '#F7F8FA' : '#FFFFFF';
              return [
                { text: c.code, style: 'cellValue', fillColor: bg },
                { text: `${c.title}\n(${c.productScope})`, style: 'cellBold', fillColor: bg },
                { text: c.standard, style: 'cellMuted', fillColor: bg },
                {
                  text: PL_COMPLIANCE_STATUS_LABELS[c.status],
                  style: 'qualityTag',
                  alignment: 'center',
                  color:
                    c.status === 'VALID'
                      ? '#16803C'
                      : c.status === 'EXPIRING_SOON'
                      ? '#946300'
                      : '#C83B35',
                  fillColor: bg,
                },
                { text: c.validUntil, style: 'cellMuted', fillColor: bg },
                { text: c.owner, style: 'cellMuted', fillColor: bg },
              ];
            }),
          ],
        },
        layout: win95GridLayout,
      });
      break;
    }

    case 'AI_AGENTS': {
      moduleSpecificContent.push(sectionTitle('ZESPÓŁ 8 WYSPECJALIZOWANYCH AGENTÓW AI MILVITA'));
      moduleSpecificContent.push({
        table: {
          headerRows: 1,
          dontBreakRows: true,
          widths: ['12%', '24%', '16%', '10%', '38%'],
          body: [
            [
              { text: 'KOD', style: 'tableHeader' },
              { text: 'AGENT I SPECJALIZACJA', style: 'tableHeader' },
              { text: 'STATUS', style: 'tableHeader', alignment: 'center' },
              { text: 'ZADANIA', style: 'tableHeader', alignment: 'right' },
              { text: 'OSTATNI WYNIK / ZADANIE', style: 'tableHeader' },
            ],
            ...data.agents.map((ag, idx): TableCell[] => {
              const bg = idx % 2 === 1 ? '#F7F8FA' : '#FFFFFF';
              return [
                { text: ag.code, style: 'cellValue', fillColor: bg },
                { text: `${ag.name}\n${ag.specialization}`, style: 'cellBold', fillColor: bg },
                {
                  text: `${PL_AGENT_STATUS_LABELS[ag.status]} (${ag.progress}%)`,
                  style: 'qualityTag',
                  alignment: 'center',
                  fillColor: bg,
                },
                { text: String(ag.completedTasksCount), style: 'cellMuted', alignment: 'right', fillColor: bg },
                { text: ag.currentTask || ag.lastResult, style: 'cellMuted', fillColor: bg },
              ];
            }),
          ],
        },
        layout: win95GridLayout,
      });
      break;
    }

    case 'EXECUTION_HISTORY': {
      moduleSpecificContent.push(sectionTitle('REJESTR HISTORII WYKONAŃ POLECEŃ'));
      moduleSpecificContent.push({
        table: {
          headerRows: 1,
          dontBreakRows: true,
          widths: ['14%', '34%', '16%', '12%', '24%'],
          body: [
            [
              { text: 'ID', style: 'tableHeader' },
              { text: 'POLECENIE', style: 'tableHeader' },
              { text: 'STATUS', style: 'tableHeader', alignment: 'center' },
              { text: 'CZAS', style: 'tableHeader', alignment: 'right' },
              { text: 'DATA / RAPORT', style: 'tableHeader' },
            ],
            ...(data.executionHistory.length === 0
              ? [emptyRow('Brak historii wykonań.', 5)]
              : data.executionHistory.slice(0, 20).map((ex, idx): TableCell[] => {
                  const bg = idx % 2 === 1 ? '#F7F8FA' : '#FFFFFF';
                  return [
                    { text: ex.id, style: 'cellValue', fillColor: bg },
                    { text: ex.command, style: 'cellBold', fillColor: bg },
                    {
                      text: PL_EXECUTION_STATUS_LABELS[ex.status] ?? ex.status,
                      style: 'qualityTag',
                      alignment: 'center',
                      fillColor: bg,
                    },
                    {
                      text: ex.durationSec !== null ? `${ex.durationSec}s` : '—',
                      style: 'cellMuted',
                      alignment: 'right',
                      fillColor: bg,
                    },
                    {
                      text: `${ex.startedAt}${ex.reportId ? `\nRaport: ${ex.reportId}` : ''}`,
                      style: 'cellMuted',
                      fillColor: bg,
                    },
                  ];
                })),
          ],
        },
        layout: win95GridLayout,
      });
      break;
    }

    case 'SETTINGS':
    case 'INTEGRATIONS': {
      moduleSpecificContent.push(sectionTitle('KONFIGURACJA POŁĄCZEŃ I ADAPTERÓW SYSTEMU'));
      moduleSpecificContent.push({
        table: {
          headerRows: 1,
          widths: ['28%', '40%', '16%', '16%'],
          body: [
            [
              { text: 'ADAPTER', style: 'tableHeader' },
              { text: 'ROLA W ARCHITEKTURZE', style: 'tableHeader' },
              { text: 'STATUS', style: 'tableHeader', alignment: 'center' },
              { text: 'SYNCHRONIZACJA', style: 'tableHeader' },
            ],
            [
              { text: 'System główny', style: 'cellBold' },
              { text: 'Rdzeń wykonawczy MILVITA COMMANDER', style: 'cellMuted' },
              { text: PL_CONNECTION_LABELS[data.connections.system], style: 'qualityTag', alignment: 'center' },
              { text: data.connections.lastSync, style: 'cellMuted' },
            ],
            [
              { text: 'Brama API', style: 'cellBold' },
              { text: 'Brama REST / SSE (sekrety wyłącznie po stronie serwera)', style: 'cellMuted' },
              { text: PL_CONNECTION_LABELS[data.connections.apiGateway], style: 'qualityTag', alignment: 'center' },
              { text: data.connections.lastSync, style: 'cellMuted' },
            ],
            [
              { text: 'Scenariusze Make', style: 'cellBold' },
              { text: 'Orkiestracja webhooków i przepływów workflow', style: 'cellMuted' },
              { text: PL_CONNECTION_LABELS[data.connections.make], style: 'qualityTag', alignment: 'center' },
              { text: data.connections.lastSync, style: 'cellMuted' },
            ],
            [
              { text: 'Baza Airtable', style: 'cellBold' },
              { text: 'Dane operacyjne MASTER SKU, BOM i dostawcy', style: 'cellMuted' },
              { text: PL_CONNECTION_LABELS[data.connections.airtable], style: 'qualityTag', alignment: 'center' },
              { text: data.connections.lastSync, style: 'cellMuted' },
            ],
            [
              { text: 'Sklep Shopify', style: 'cellBold' },
              { text: 'Zamówienia D2C i synchronizacja produktów', style: 'cellMuted' },
              { text: PL_CONNECTION_LABELS[data.connections.shopify], style: 'qualityTag', alignment: 'center' },
              { text: data.connections.lastSync, style: 'cellMuted' },
            ],
          ],
        },
        layout: win95GridLayout,
      });
      break;
    }

    default: {
      // Planned modules: clean specification card without fabricated operational records
      moduleSpecificContent.push(sectionTitle('SPECYFIKACJA MODUŁU W PRZYGOTOWANIU'));
      moduleSpecificContent.push({
        table: {
          widths: ['30%', '70%'],
          body: [
            [
              { text: 'STATUS WDROŻENIA', style: 'metaLabel' },
              { text: MODULE_STATUS_LABELS_PL[moduleDef.status], style: 'metaValueBold' },
            ],
            [
              { text: 'PLANOWANE FUNKCJE', style: 'metaLabel' },
              moduleDef.plannedFeatures && moduleDef.plannedFeatures.length > 0
                ? { ul: moduleDef.plannedFeatures, fontSize: 8.5, fillColor: '#FFFFFF' }
                : { text: 'Zakres ustalany zgodnie z harmonogramem P0–P2.', style: 'metaValue' },
            ],
            [
              { text: 'WYMAGANE INTEGRACJE', style: 'metaLabel' },
              { text: moduleDef.requiredIntegrations.join(' · '), style: 'metaValue' },
            ],
            [
              { text: 'WYMAGANE ROLE RBAC', style: 'metaLabel' },
              { text: moduleDef.requiredPermissions.join(' · '), style: 'metaValue' },
            ],
            ...(moduleDef.supabaseTarget
              ? [
                  [
                    { text: 'DOCELOWY SCHEMAT SUPABASE', style: 'metaLabel' },
                    {
                      text: `Projekt: ${moduleDef.supabaseTarget.project} · Schemat: ${moduleDef.supabaseTarget.schema} · Tabele: ${moduleDef.supabaseTarget.tables.join(', ')} (niepodłączone)`,
                      style: 'metaValue',
                    },
                  ],
                ]
              : []),
          ],
        },
        layout: win95GridLayout,
      });
      break;
    }
  }

  const pm = getPdfMake();
  const statusDisplay = MODULE_STATUS_LABELS_PL[moduleDef.status] ?? moduleDef.status;
  const operatorDisplay = data.knowledgeUser
    ? `${data.knowledgeUser.username} (${PL_ROLE_LABELS[data.knowledgeUser.role]})`
    : 'Operator Zarządu MILVITA (TRYB DEMO)';

  const watermark = buildPdfWatermark(watermarkConfig);

  const docDefinition: TDocumentDefinitions = {
    pageSize: 'A4',
    pageMargins: [28, 28, 28, 40],
    ...(watermark ? { watermark } : {}),
    info: {
      title: `MILVITA — ${moduleDef.label}`,
      author: 'MILVITA COMMANDER',
      subject: `${sectionDef.label} / ${moduleDef.label}`,
      creator: 'MILVITA COMMANDER — Eksport Modułu PDF',
    },
    defaultStyle: {
      font: 'Roboto',
      fontSize: 9,
      color: '#202020',
    },
    footer: (currentPage, pageCount) => ({
      margin: [28, 8, 28, 0],
      table: {
        widths: ['*', 'auto'],
        body: [
          [
            {
              text: `MILVITA COMMANDER · ${sectionDef.label} / ${moduleDef.label} · ${stamp.display}`,
              fontSize: 7.5,
              color: '#525252',
              border: [false, true, false, false],
              borderColor: ['#808080', '#808080', '#808080', '#808080'],
            },
            {
              text: `Strona ${currentPage} z ${pageCount}`,
              fontSize: 7.5,
              bold: true,
              color: '#202020',
              alignment: 'right',
              border: [false, true, false, false],
              borderColor: ['#808080', '#808080', '#808080', '#808080'],
            },
          ],
        ],
      },
    }),
    content: [
      // Win95 Navy Header Bar
      {
        table: {
          widths: [18, '*', 'auto'],
          body: [
            [
              {
                text: 'M',
                bold: true,
                fontSize: 10,
                color: '#172604',
                fillColor: '#84CC16',
                alignment: 'center',
                margin: [0, 2, 0, 2],
              },
              {
                text: `MILVITA COMMANDER — RAPORT WIDOKU: ${moduleDef.label.toUpperCase()}`,
                bold: true,
                fontSize: 10,
                color: '#FFFFFF',
                fillColor: '#1B365D',
                margin: [2, 2, 0, 2],
              },
              {
                text: statusDisplay.toUpperCase(),
                bold: true,
                fontSize: 8,
                color: '#172604',
                fillColor: '#84CC16',
                alignment: 'center',
                margin: [4, 3, 4, 2],
              },
            ],
          ],
        },
        layout: {
          hLineWidth: () => 1.5,
          vLineWidth: () => 1,
          hLineColor: () => '#0C1B33',
          vLineColor: () => '#0C1B33',
          paddingLeft: () => 4,
          paddingRight: () => 4,
          paddingTop: () => 4,
          paddingBottom: () => 4,
        },
        margin: [0, 0, 0, 8],
      },

      // Metadata Grid
      {
        table: {
          widths: [100, '*', 95, '*'],
          body: [
            [
              { text: 'SEKCJA / OBSZAR', style: 'metaLabel' },
              { text: sectionDef.label, style: 'metaValueBold' },
              { text: 'DATA EKSPORTU', style: 'metaLabel' },
              { text: stamp.display, style: 'metaValue' },
            ],
            [
              { text: 'MODUŁ / ŚCIEŻKA', style: 'metaLabel' },
              { text: `${moduleDef.label} (${moduleDef.route})`, style: 'metaValueBold' },
              { text: 'OPERATOR', style: 'metaLabel' },
              { text: operatorDisplay, style: 'metaValue' },
            ],
            [
              { text: 'PRZEZNACZENIE', style: 'metaLabel' },
              { text: moduleDef.description, style: 'metaValue', colSpan: 3 },
              {},
              {},
            ],
          ],
        },
        layout: win95GridLayout,
        margin: [0, 0, 0, 8],
      },

      ...moduleSpecificContent,
    ],
    styles: {
      metaLabel: {
        fontSize: 7.5,
        bold: true,
        color: '#404040',
        fillColor: '#E8E8E8',
      },
      metaValue: {
        fontSize: 8.5,
        color: '#202020',
        fillColor: '#FFFFFF',
      },
      metaValueBold: {
        fontSize: 8.5,
        bold: true,
        color: '#1B365D',
        fillColor: '#FFFFFF',
      },
      sectionHeader: {
        fontSize: 8.5,
        bold: true,
        color: '#202020',
        fillColor: '#E8E8E8',
      },
      blockLabel: {
        fontSize: 8.5,
        bold: true,
        color: '#202020',
      },
      tableHeader: {
        fontSize: 7.5,
        bold: true,
        color: '#202020',
        fillColor: '#E8E8E8',
      },
      cellBold: {
        fontSize: 8,
        bold: true,
        color: '#202020',
      },
      cellValue: {
        fontSize: 8,
        bold: true,
        color: '#1B365D',
      },
      qualityTag: {
        fontSize: 7.5,
        bold: true,
      },
      cellMuted: {
        fontSize: 8,
        color: '#404040',
      },
      cellNote: {
        fontSize: 7.5,
        italics: true,
        color: '#946300',
      },
    },
  };

  const fileName = `MILVITA_${moduleDef.id}_${stamp.fileDate}.pdf`;
  await pm.createPdf(docDefinition).download(fileName);
  return fileName;
}

