import React from 'react';
import { Building2, Calendar, Eye, RotateCcw, Stamp } from 'lucide-react';
import {
  DEFAULT_PDF_WATERMARK_CONFIG,
  formatWatermarkText,
  type PdfWatermarkConfig,
  type PdfWatermarkDateFormat,
} from '../../utils/pdfWatermark';

interface PdfWatermarkConfigPanelProps {
  config: PdfWatermarkConfig;
  onChange: (next: PdfWatermarkConfig) => void;
  compact?: boolean;
}

const DATE_FORMAT_OPTIONS: Array<{ value: PdfWatermarkDateFormat; label: string }> = [
  { value: 'YYYY-MM-DD', label: 'RRRR-MM-DD' },
  { value: 'DD.MM.YYYY', label: 'DD.MM.RRRR' },
  { value: 'YYYY-MM-DD HH:mm', label: 'RRRR-MM-DD GG:MM' },
];

const OPACITY_OPTIONS: Array<{ value: number; label: string; previewClass: string }> = [
  { value: 0.08, label: '8%', previewClass: 'opacity-20' },
  { value: 0.12, label: '12%', previewClass: 'opacity-30' },
  { value: 0.18, label: '18%', previewClass: 'opacity-45' },
  { value: 0.25, label: '25%', previewClass: 'opacity-60' },
];

const ANGLE_OPTIONS: Array<{ value: number; label: string; rotateClass: string }> = [
  { value: -45, label: '-45°', rotateClass: '-rotate-[28deg]' },
  { value: -30, label: '-30°', rotateClass: '-rotate-[18deg]' },
  { value: 0, label: '0°', rotateClass: 'rotate-0' },
];

const FONT_SIZE_OPTIONS: Array<{ value: number; label: string; textClass: string }> = [
  { value: 36, label: '36 pt', textClass: 'text-[11px]' },
  { value: 44, label: '44 pt', textClass: 'text-xs' },
  { value: 56, label: '56 pt', textClass: 'text-sm' },
];

const COLOR_OPTIONS: Array<{ value: string; label: string; textClass: string; swatchClass: string }> = [
  { value: '#1B365D', label: 'Granat', textClass: 'text-[#1B365D]', swatchClass: 'bg-[#1B365D]' },
  { value: '#525252', label: 'Szary', textClass: 'text-[#525252]', swatchClass: 'bg-[#525252]' },
  { value: '#202020', label: 'Antracyt', textClass: 'text-[#202020]', swatchClass: 'bg-[#202020]' },
];

export const PdfWatermarkConfigPanel: React.FC<PdfWatermarkConfigPanelProps> = ({
  config,
  onChange,
  compact = false,
}) => {
  const previewText = formatWatermarkText(config);
  const activeOpacityClass =
    OPACITY_OPTIONS.find((o) => Math.abs(o.value - config.opacity) < 0.03)?.previewClass ??
    'opacity-30';
  const activeRotateClass =
    ANGLE_OPTIONS.find((a) => a.value === config.angle)?.rotateClass ?? '-rotate-[28deg]';
  const activeFontClass =
    FONT_SIZE_OPTIONS.find((f) => f.value === config.fontSize)?.textClass ?? 'text-xs';
  const activeColorClass =
    COLOR_OPTIONS.find((c) => c.value.toUpperCase() === config.color.toUpperCase())?.textClass ??
    'text-[#1B365D]';

  const update = (patch: Partial<PdfWatermarkConfig>) => {
    onChange({ ...config, ...patch });
  };

  return (
    <div className="win95-raised bg-[#ECECEC] p-2 space-y-2 text-[11px] text-[#202020]">
      {/* Top toggle & reset */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-[#C8C8C8]">
        <label className="flex items-center gap-1.5 cursor-pointer select-none font-bold text-[#1B365D]">
          <input
            type="checkbox"
            checked={config.enabled}
            onChange={(e) => update({ enabled: e.target.checked })}
            className="accent-[#1B365D] cursor-pointer"
          />
          <Stamp className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Znak wodny w raporcie PDF</span>
        </label>

        <button
          type="button"
          onClick={() => onChange({ ...DEFAULT_PDF_WATERMARK_CONFIG })}
          className="win95-btn px-1.5 py-0.5 text-[10px]"
          title="Przywróć domyślny znak wodny (Milvita + bieżąca data)"
        >
          <RotateCcw className="w-3 h-3" aria-hidden="true" />
          <span>Domyślne</span>
        </button>
      </div>

      {!config.enabled ? (
        <div className="win95-sunken bg-white p-2 text-[11px] text-[#525252]">
          Znak wodny jest wyłączony. Eksportowane pliki PDF nie będą zawierały znaku wodnego.
        </div>
      ) : (
        <div className="space-y-2">
          {/* Company name & date toggle */}
          <div className={compact ? 'space-y-2' : 'grid grid-cols-1 md:grid-cols-2 gap-2'}>
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-1">
                <label
                  htmlFor={compact ? 'wm-company-compact' : 'wm-company-full'}
                  className="flex items-center gap-1 font-bold text-[10px] uppercase font-mono text-[#404040]"
                >
                  <Building2 className="w-3 h-3 text-[#1B365D]" aria-hidden="true" />
                  <span>Nazwa firmy</span>
                </label>
                {config.companyName !== 'Milvita' && (
                  <button
                    type="button"
                    onClick={() => update({ companyName: 'Milvita' })}
                    className="text-[10px] font-mono text-[#1B365D] underline hover:text-[#0C1B33] cursor-pointer"
                  >
                    Ustaw „Milvita”
                  </button>
                )}
              </div>
              <input
                id={compact ? 'wm-company-compact' : 'wm-company-full'}
                type="text"
                maxLength={64}
                value={config.companyName}
                onChange={(e) => update({ companyName: e.target.value })}
                placeholder="Milvita"
                className="win95-sunken bg-white w-full px-2 py-1 text-xs text-[#202020] focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between gap-1">
                <label className="flex items-center gap-1.5 cursor-pointer select-none font-bold text-[10px] uppercase font-mono text-[#404040]">
                  <input
                    type="checkbox"
                    checked={config.includeDate}
                    onChange={(e) => update({ includeDate: e.target.checked })}
                    className="accent-[#1B365D] cursor-pointer"
                  />
                  <Calendar className="w-3 h-3 text-[#1B365D]" aria-hidden="true" />
                  <span>Dołącz datę</span>
                </label>
                {config.includeDate && (
                  <select
                    aria-label="Format daty znaku wodnego"
                    value={config.dateFormat}
                    onChange={(e) =>
                      update({ dateFormat: e.target.value as PdfWatermarkDateFormat })
                    }
                    className="win95-sunken bg-white px-1.5 py-0.5 text-[10px] font-mono text-[#202020] focus:outline-none"
                  >
                    {DATE_FORMAT_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {config.includeDate && (
                <input
                  type="text"
                  maxLength={40}
                  value={config.customDateText}
                  onChange={(e) => update({ customDateText: e.target.value })}
                  placeholder="Auto (bieżąca data) lub własny tekst"
                  aria-label="Własna data znaku wodnego (opcjonalnie)"
                  className="win95-sunken bg-white w-full px-2 py-1 text-xs text-[#202020] placeholder-[#787878] focus:outline-none"
                />
              )}
            </div>
          </div>

          {/* Layout, Angle, Opacity, Font Size, Color */}
          <div className={compact ? 'space-y-1.5' : 'grid grid-cols-1 md:grid-cols-2 gap-2'}>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] font-mono font-bold uppercase text-[#525252]">
                Układ:
              </span>
              <button
                type="button"
                onClick={() => update({ layout: 'SINGLE_LINE' })}
                className={`px-1.5 py-0.5 text-[10px] font-mono border cursor-pointer ${
                  config.layout === 'SINGLE_LINE'
                    ? 'bg-[#1B365D] text-white border-[#0C1B33] font-bold'
                    : 'bg-[#E2E2E2] text-[#303030] border-[#B4B4B4]'
                }`}
              >
                1 linia
              </button>
              <button
                type="button"
                onClick={() => update({ layout: 'TWO_LINES' })}
                className={`px-1.5 py-0.5 text-[10px] font-mono border cursor-pointer ${
                  config.layout === 'TWO_LINES'
                    ? 'bg-[#1B365D] text-white border-[#0C1B33] font-bold'
                    : 'bg-[#E2E2E2] text-[#303030] border-[#B4B4B4]'
                }`}
              >
                2 linie
              </button>

              <span className="text-[10px] font-mono font-bold uppercase text-[#525252] ml-1">
                Kąt:
              </span>
              {ANGLE_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => update({ angle: opt.value })}
                  className={`px-1.5 py-0.5 text-[10px] font-mono border cursor-pointer ${
                    config.angle === opt.value
                      ? 'bg-[#1B365D] text-white border-[#0C1B33] font-bold'
                      : 'bg-[#E2E2E2] text-[#303030] border-[#B4B4B4]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] font-mono font-bold uppercase text-[#525252]">
                Krycie:
              </span>
              {OPACITY_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => update({ opacity: opt.value })}
                  className={`px-1.5 py-0.5 text-[10px] font-mono border cursor-pointer ${
                    Math.abs(config.opacity - opt.value) < 0.02
                      ? 'bg-[#1B365D] text-white border-[#0C1B33] font-bold'
                      : 'bg-[#E2E2E2] text-[#303030] border-[#B4B4B4]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}

              <span className="text-[10px] font-mono font-bold uppercase text-[#525252] ml-1">
                Rozmiar:
              </span>
              {FONT_SIZE_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => update({ fontSize: opt.value })}
                  className={`px-1.5 py-0.5 text-[10px] font-mono border cursor-pointer ${
                    config.fontSize === opt.value
                      ? 'bg-[#1B365D] text-white border-[#0C1B33] font-bold'
                      : 'bg-[#E2E2E2] text-[#303030] border-[#B4B4B4]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Color & bold */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] font-mono font-bold uppercase text-[#525252]">
                Kolor:
              </span>
              {COLOR_OPTIONS.map((opt) => {
                const selected = config.color.toUpperCase() === opt.value.toUpperCase();
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => update({ color: opt.value })}
                    className={`px-1.5 py-0.5 text-[10px] font-mono border flex items-center gap-1 cursor-pointer ${
                      selected
                        ? 'bg-[#1B365D] text-white border-[#0C1B33] font-bold'
                        : 'bg-[#E2E2E2] text-[#303030] border-[#B4B4B4]'
                    }`}
                  >
                    <span className={`w-2 h-2 border border-white/60 ${opt.swatchClass}`} />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>

            <label className="flex items-center gap-1 cursor-pointer select-none text-[10px] font-mono text-[#303030]">
              <input
                type="checkbox"
                checked={config.bold}
                onChange={(e) => update({ bold: e.target.checked })}
                className="accent-[#1B365D] cursor-pointer"
              />
              <span>Pogrubienie</span>
            </label>
          </div>

          {/* Live preview box */}
          <div className="win95-sunken bg-white p-2 space-y-1">
            <div className="flex items-center justify-between text-[10px] font-mono text-[#525252]">
              <span className="flex items-center gap-1 font-bold">
                <Eye className="w-3 h-3 text-[#1B365D]" aria-hidden="true" />
                <span>PODGLĄD ZNAKU WODNEGO</span>
              </span>
              <span>
                {previewText
                  ? `Krycie ${Math.round(config.opacity * 100)}% · Kąt ${config.angle}°`
                  : 'Brak treści'}
              </span>
            </div>

            <div className="relative h-14 bg-[#FAFAFA] border border-[#E2E2E2] overflow-hidden flex items-center justify-center">
              {/* Subtle mock report lines */}
              <div className="absolute inset-x-3 top-2.5 space-y-1.5 pointer-events-none">
                <div className="h-1.5 w-2/5 bg-[#E6E6E6]" />
                <div className="h-1 w-full bg-[#EFEFEF]" />
                <div className="h-1 w-4/5 bg-[#EFEFEF]" />
                <div className="h-1 w-3/5 bg-[#EFEFEF]" />
              </div>

              {previewText ? (
                <div
                  className={`relative z-10 text-center whitespace-pre-line select-none leading-tight tracking-wide ${activeRotateClass} ${activeOpacityClass} ${activeFontClass} ${activeColorClass} ${
                    config.bold ? 'font-bold' : 'font-normal'
                  }`}
                >
                  {previewText}
                </div>
              ) : (
                <span className="relative z-10 text-[10px] text-[#946300] font-mono bg-[#FFF8E8] px-2 py-0.5 border border-[#E0B96C]">
                  Wpisz nazwę firmy lub włącz datę, aby wygenerować znak wodny.
                </span>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
