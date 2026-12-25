export type PdfWatermarkDateFormat = 'YYYY-MM-DD' | 'DD.MM.YYYY' | 'YYYY-MM-DD HH:mm';
export type PdfWatermarkLayout = 'SINGLE_LINE' | 'TWO_LINES';

export interface PdfWatermarkConfig {
  enabled: boolean;
  companyName: string;
  includeDate: boolean;
  dateFormat: PdfWatermarkDateFormat;
  customDateText: string;
  layout: PdfWatermarkLayout;
  opacity: number;
  angle: number;
  fontSize: number;
  color: string;
  bold: boolean;
}

export const DEFAULT_PDF_WATERMARK_CONFIG: PdfWatermarkConfig = {
  enabled: true,
  companyName: 'Milvita',
  includeDate: true,
  dateFormat: 'YYYY-MM-DD',
  customDateText: '',
  layout: 'SINGLE_LINE',
  opacity: 0.12,
  angle: -45,
  fontSize: 44,
  color: '#1B365D',
  bold: true,
};

const PDF_WATERMARK_STORAGE_KEY = 'milvita_pdf_watermark_config_v1';
const PDF_WATERMARK_EVENT = 'milvita-pdf-watermark-change';

export function sanitizeWatermarkConfig(
  raw: Partial<PdfWatermarkConfig> | null | undefined
): PdfWatermarkConfig {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_PDF_WATERMARK_CONFIG };
  }

  const dateFormat: PdfWatermarkDateFormat =
    raw.dateFormat === 'YYYY-MM-DD' ||
    raw.dateFormat === 'DD.MM.YYYY' ||
    raw.dateFormat === 'YYYY-MM-DD HH:mm'
      ? raw.dateFormat
      : DEFAULT_PDF_WATERMARK_CONFIG.dateFormat;

  const layout: PdfWatermarkLayout =
    raw.layout === 'SINGLE_LINE' || raw.layout === 'TWO_LINES'
      ? raw.layout
      : DEFAULT_PDF_WATERMARK_CONFIG.layout;

  const opacity =
    typeof raw.opacity === 'number' && Number.isFinite(raw.opacity)
      ? Math.min(0.5, Math.max(0.03, raw.opacity))
      : DEFAULT_PDF_WATERMARK_CONFIG.opacity;

  const angle =
    typeof raw.angle === 'number' && Number.isFinite(raw.angle)
      ? Math.min(90, Math.max(-90, raw.angle))
      : DEFAULT_PDF_WATERMARK_CONFIG.angle;

  const fontSize =
    typeof raw.fontSize === 'number' && Number.isFinite(raw.fontSize)
      ? Math.min(96, Math.max(16, Math.round(raw.fontSize)))
      : DEFAULT_PDF_WATERMARK_CONFIG.fontSize;

  const color =
    typeof raw.color === 'string' && /^#[0-9A-Fa-f]{6}$/.test(raw.color)
      ? raw.color
      : DEFAULT_PDF_WATERMARK_CONFIG.color;

  return {
    enabled:
      typeof raw.enabled === 'boolean' ? raw.enabled : DEFAULT_PDF_WATERMARK_CONFIG.enabled,
    companyName:
      typeof raw.companyName === 'string'
        ? raw.companyName.slice(0, 64)
        : DEFAULT_PDF_WATERMARK_CONFIG.companyName,
    includeDate:
      typeof raw.includeDate === 'boolean'
        ? raw.includeDate
        : DEFAULT_PDF_WATERMARK_CONFIG.includeDate,
    dateFormat,
    customDateText:
      typeof raw.customDateText === 'string'
        ? raw.customDateText.slice(0, 40)
        : DEFAULT_PDF_WATERMARK_CONFIG.customDateText,
    layout,
    opacity,
    angle,
    fontSize,
    color,
    bold: typeof raw.bold === 'boolean' ? raw.bold : DEFAULT_PDF_WATERMARK_CONFIG.bold,
  };
}

export function loadPdfWatermarkConfig(): PdfWatermarkConfig {
  try {
    const raw = localStorage.getItem(PDF_WATERMARK_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PDF_WATERMARK_CONFIG };
    const parsed = JSON.parse(raw) as Partial<PdfWatermarkConfig>;
    return sanitizeWatermarkConfig(parsed);
  } catch {
    return { ...DEFAULT_PDF_WATERMARK_CONFIG };
  }
}

export function savePdfWatermarkConfig(config: PdfWatermarkConfig): PdfWatermarkConfig {
  const clean = sanitizeWatermarkConfig(config);
  try {
    localStorage.setItem(PDF_WATERMARK_STORAGE_KEY, JSON.stringify(clean));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent<PdfWatermarkConfig>(PDF_WATERMARK_EVENT, { detail: clean })
      );
    }
  } catch {
    // ignore storage quota errors
  }
  return clean;
}

export function subscribePdfWatermarkConfig(
  listener: (config: PdfWatermarkConfig) => void
): () => void {
  if (typeof window === 'undefined') return () => {};
  const handleCustom = (e: Event) => {
    const custom = e as CustomEvent<PdfWatermarkConfig>;
    if (custom.detail) {
      listener(sanitizeWatermarkConfig(custom.detail));
    } else {
      listener(loadPdfWatermarkConfig());
    }
  };
  const handleStorage = (e: StorageEvent) => {
    if (e.key === PDF_WATERMARK_STORAGE_KEY) {
      listener(loadPdfWatermarkConfig());
    }
  };
  window.addEventListener(PDF_WATERMARK_EVENT, handleCustom);
  window.addEventListener('storage', handleStorage);
  return () => {
    window.removeEventListener(PDF_WATERMARK_EVENT, handleCustom);
    window.removeEventListener('storage', handleStorage);
  };
}

export function formatWatermarkDate(
  date: Date,
  format: PdfWatermarkDateFormat
): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const yyyy = date.getFullYear();
  const mm = pad(date.getMonth() + 1);
  const dd = pad(date.getDate());
  if (format === 'DD.MM.YYYY') {
    return `${dd}.${mm}.${yyyy}`;
  }
  if (format === 'YYYY-MM-DD HH:mm') {
    return `${yyyy}-${mm}-${dd} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }
  return `${yyyy}-${mm}-${dd}`;
}

export function formatWatermarkText(
  config: PdfWatermarkConfig,
  referenceDate?: Date
): string {
  const company = config.companyName.trim();
  const datePart = config.includeDate
    ? config.customDateText.trim() ||
      formatWatermarkDate(referenceDate ?? new Date(), config.dateFormat)
    : '';

  if (company && datePart) {
    return config.layout === 'TWO_LINES' ? `${company}\n${datePart}` : `${company} · ${datePart}`;
  }
  return company || datePart;
}
