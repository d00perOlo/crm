import React, { useEffect, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Download,
  FileDown,
  FileText,
  Loader2,
  ShieldAlert,
  SlidersHorizontal,
  Stamp,
} from 'lucide-react';
import { useCommander } from '../../context/CommanderContext';
import { DataQualityBadge, DemoModeNotice } from '../common/StatusBadges';
import { PdfWatermarkConfigPanel } from '../common/PdfWatermarkConfigPanel';
import { Win95Window } from '../common/Win95Window';
import {
  PL_CITATION_STATUS_LABELS,
  PL_DATA_QUALITY_LABELS,
  PL_VERIFICATION_STATUS_LABELS,
} from '../../utils/labelsPl';
import {
  formatWatermarkText,
  loadPdfWatermarkConfig,
  type PdfWatermarkConfig,
  savePdfWatermarkConfig,
  subscribePdfWatermarkConfig,
} from '../../utils/pdfWatermark';

export const ReportsView: React.FC = () => {
  const { reports, selectedReportId, setSelectedReportId, agents, setActiveModule } =
    useCommander();
  const [pdfBusy, setPdfBusy] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [watermarkOpen, setWatermarkOpen] = useState(false);
  const [watermarkConfig, setWatermarkConfig] = useState<PdfWatermarkConfig>(() =>
    loadPdfWatermarkConfig()
  );

  useEffect(() => {
    return subscribePdfWatermarkConfig(setWatermarkConfig);
  }, []);

  const handleWatermarkChange = (next: PdfWatermarkConfig) => {
    const saved = savePdfWatermarkConfig(next);
    setWatermarkConfig(saved);
  };

  const activeReport =
    reports.find((r) => r.id === selectedReportId) || reports[0] || null;

  const handleDownloadJson = () => {
    if (!activeReport) return;
    const blob = new Blob([JSON.stringify(activeReport, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeReport.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadPdf = async () => {
    if (!activeReport || pdfBusy) return;
    setPdfBusy(true);
    setPdfError(null);
    try {
      const { downloadReportAsPdf } = await import('../../services/pdfReportService');
      await downloadReportAsPdf(activeReport, agents, watermarkConfig);
    } catch (err) {
      setPdfError(
        err instanceof Error ? err.message : 'Nie udało się wygenerować pliku PDF.'
      );
    } finally {
      setPdfBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      <DemoModeNotice contextLabel="CENTRUM RAPORTÓW — REPOZYTORIUM WYNIKÓW I KONTROLA JAKOŚCI DOWODÓW" />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
        {/* Left List */}
        <Win95Window
          title="LISTA RAPORTÓW"
          subtitle={`${reports.length} dokumentów`}
          className="lg:col-span-4"
        >
          {reports.length === 0 ? (
            <div className="win95-sunken p-4 bg-white text-xs text-[#525252]">
              Brak wygenerowanych raportów.
            </div>
          ) : (
            <div className="space-y-2 max-h-[250px] lg:max-h-[600px] overflow-y-auto pr-0.5">
              {reports.map((rep) => {
                const isSelected = activeReport?.id === rep.id;
                return (
                  <button
                    key={rep.id}
                    onClick={() => setSelectedReportId(rep.id)}
                    className={`group win95-sunken w-full text-left p-2.5 cursor-pointer transition-colors duration-150 ease-out active:translate-y-[0.5px] ${
                      isSelected
                        ? 'bg-[#1B365D] hover:bg-[#234372] text-white'
                        : 'bg-white hover:bg-[#EBF2FA] text-[#202020]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                      <span
                        className={`font-bold transition-transform duration-150 ease-out ${
                          isSelected
                            ? 'text-[#84CC16]'
                            : 'text-[#1B365D] group-hover:translate-x-0.5'
                        }`}
                      >
                        {rep.id}
                      </span>
                      <span className="opacity-80 tabular-nums transition-opacity duration-150 group-hover:opacity-100">
                        {rep.createdAt.slice(0, 10)}
                      </span>
                    </div>
                    <div
                      className={`text-xs font-bold mt-1 line-clamp-2 transition-colors duration-150 ${
                        isSelected ? '' : 'group-hover:text-[#1B365D]'
                      }`}
                    >
                      {rep.title}
                    </div>
                    <div className="text-[10px] font-mono opacity-80 mt-1 transition-opacity duration-150 group-hover:opacity-100">
                      {PL_VERIFICATION_STATUS_LABELS[rep.verificationStatus]} · {rep.executionId}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </Win95Window>

        {/* Right Detail */}
        <Win95Window
          title={activeReport ? `RAPORT: ${activeReport.id}` : 'PODGLĄD RAPORTU'}
          subtitle={activeReport?.executionId}
          icon={<FileText className="w-4 h-4" />}
          className="lg:col-span-8"
          headerRight={
            activeReport && (
              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={() => setWatermarkOpen((v) => !v)}
                  aria-expanded={watermarkOpen}
                  className="win95-btn px-2 py-0.5 text-[11px]"
                  title="Konfiguruj znak wodny (firma i data) dla eksportu PDF"
                >
                  <Stamp className="w-3 h-3 text-[#1B365D]" />
                  <span>Znak wodny</span>
                  {watermarkOpen ? (
                    <ChevronUp className="w-3 h-3" />
                  ) : (
                    <ChevronDown className="w-3 h-3" />
                  )}
                </button>
                <button
                  onClick={handleDownloadPdf}
                  disabled={pdfBusy}
                  className="win95-btn-lime px-2.5 py-0.5 text-[11px]"
                  title="Pobierz sformatowany raport PDF w układzie tabelarycznym Windows 95"
                >
                  {pdfBusy ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <FileDown className="w-3 h-3" />
                  )}
                  <span>{pdfBusy ? 'Generowanie PDF...' : 'Pobierz PDF'}</span>
                </button>
                <button
                  onClick={handleDownloadJson}
                  className="win95-btn px-2.5 py-0.5 text-[11px]"
                >
                  <Download className="w-3 h-3" />
                  <span>Eksport JSON</span>
                </button>
              </div>
            )
          }
        >
          {/* Compact watermark status & configuration bar */}
          <div className="mb-3 space-y-2">
            <div className="win95-raised bg-[#ECECEC] px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <div className="flex items-center gap-1.5 min-w-0">
                <Stamp className="w-3.5 h-3.5 text-[#1B365D] shrink-0" />
                <span className="font-bold text-[#202020]">Znak wodny PDF:</span>
                <span className="font-mono text-[#1B365D] truncate">
                  {watermarkConfig.enabled
                    ? `${formatWatermarkText(watermarkConfig).replace(/\n/g, ' · ') || 'Brak treści'} (krycie ${Math.round(watermarkConfig.opacity * 100)}%, kąt ${watermarkConfig.angle}°)`
                    : 'Wyłączony'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setWatermarkOpen((v) => !v)}
                aria-expanded={watermarkOpen}
                className="win95-btn px-2 py-0.5 text-[10px]"
              >
                <SlidersHorizontal className="w-3 h-3" />
                <span>{watermarkOpen ? 'Ukryj konfigurację' : 'Konfiguruj znak wodny'}</span>
              </button>
            </div>

            {watermarkOpen && (
              <PdfWatermarkConfigPanel
                config={watermarkConfig}
                onChange={handleWatermarkChange}
              />
            )}
          </div>

          {pdfError && (
            <div className="mb-3 win95-sunken p-2 bg-[#FBEAEA] border-[#C83B35] text-xs text-[#C83B35] font-semibold">
              Błąd eksportu PDF: {pdfError}
            </div>
          )}
          {!activeReport ? (
            <div className="win95-sunken p-8 bg-white text-center text-xs text-[#525252]">
              Wybierz raport z listy lub uruchom polecenie w Centrum Dowodzenia.
            </div>
          ) : (
            <div className="space-y-3">
              <div className="win95-sunken p-3 bg-white space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-mono text-[#525252]">
                    {activeReport.createdAt} · ID wykonania: {activeReport.executionId}
                  </span>
                  <span
                    className={`px-2 py-0.5 text-[10px] font-mono font-bold border rounded-[2px] ${
                      activeReport.verificationStatus === 'VERIFIED'
                        ? 'bg-[#E6F4EA] text-[#16803C] border-[#16803C]'
                        : activeReport.verificationStatus === 'CONFLICT_DETECTED'
                        ? 'bg-[#FBEAEA] text-[#C83B35] border-[#C83B35]'
                        : 'bg-[#FDF5E6] text-[#946300] border-[#D99B20]'
                    }`}
                  >
                    STATUS WERYFIKACJI: {PL_VERIFICATION_STATUS_LABELS[activeReport.verificationStatus]}
                  </span>
                </div>

                <h3 className="text-base font-bold text-[#202020]">{activeReport.title}</h3>

                <div className="text-xs text-[#404040]">
                  <span className="font-bold">Polecenie źródłowe: </span>
                  <span className="font-mono">"{activeReport.sourceCommand}"</span>
                </div>

                <div className="text-xs text-[#404040]">
                  <span className="font-bold">Zespół agentów: </span>
                  <span className="font-mono">
                    {activeReport.agents
                      .map((id) => agents.find((a) => a.id === id)?.name || id)
                      .join(', ')}
                  </span>
                </div>

                <p className="text-xs text-[#202020] pt-1 leading-relaxed border-t border-[#EAEAEA]">
                  {activeReport.summary}
                </p>
              </div>

              {/* Evidence Classification Notice */}
              <div className="win95-sunken p-2 bg-[#F6F9FC] flex items-center gap-2 text-[11px] text-[#202020]">
                <ShieldAlert className="w-4 h-4 text-[#3478B8] shrink-0" />
                <span>
                  Reguła AGENTA AUDYTORA: dane oznaczone jako{' '}
                  <strong>{PL_DATA_QUALITY_LABELS.INFERRED}</strong> są estymacjami i nie są promowane do{' '}
                  <strong>{PL_DATA_QUALITY_LABELS.VERIFIED}</strong> bez potwierdzenia źródłowego.
                </span>
              </div>

              {/* Findings Table (Desktop/Tablet) & Cards (Mobile) */}
              <div className="win95-sunken bg-white p-3">
                <div className="text-xs font-bold text-[#202020] mb-2">
                  WYNIKI SZCZEGÓŁOWE I KLASYFIKACJA JAKOŚCI DANYCH
                </div>

                <div className="sm:hidden divide-y divide-[#EAEAEA]">
                  {activeReport.findings.map((f) => (
                    <div key={`mob-${f.id}`} className="py-2.5 space-y-1 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span className="font-semibold text-[#202020]">{f.title}</span>
                        <DataQualityBadge quality={f.quality} />
                      </div>
                      <div className="font-mono font-bold tabular-nums text-[#1B365D]">
                        {f.value}
                      </div>
                      <div className="text-[11px] text-[#404040]">
                        <div>Źródło: {f.source}</div>
                        {f.note && <div className="text-[#946300] mt-0.5">{f.note}</div>}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="hidden sm:block overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-[#C0C0C0] font-mono text-[11px] text-[#525252]">
                        <th className="py-1.5 pr-3">Parametr / Ustalenie</th>
                        <th className="py-1.5 pr-3">Wartość</th>
                        <th className="py-1.5 pr-3">Klasyfikacja</th>
                        <th className="py-1.5">Źródło danych</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EAEAEA]">
                      {activeReport.findings.map((f) => (
                        <tr key={f.id}>
                          <td className="py-2 pr-3 font-semibold text-[#202020]">{f.title}</td>
                          <td className="py-2 pr-3 font-mono tabular-nums text-[#1B365D]">
                            {f.value}
                          </td>
                          <td className="py-2 pr-3">
                            <DataQualityBadge quality={f.quality} />
                          </td>
                          <td className="py-2 text-[#404040] text-[11px]">
                            <div>{f.source}</div>
                            {f.note && <div className="text-[#946300] mt-0.5">{f.note}</div>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Knowledge Center Citations Section */}
              {activeReport.knowledgeVerificationSummary && (
                <div className="win95-sunken bg-white p-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-bold text-[#1B365D]">
                      ŹRÓDŁA I CYTOWANIA Z CENTRUM WIEDZY
                    </div>
                    <span className="text-[10px] font-mono text-[#525252]">
                      {activeReport.knowledgeVerificationSummary}
                    </span>
                  </div>

                  {(!activeReport.knowledgeCitations ||
                    activeReport.knowledgeCitations.length === 0) ? (
                    <div className="text-xs text-[#525252]">
                      Brak załączonych cytowań z Centrum Wiedzy w tym raporcie.
                    </div>
                  ) : (
                    <div className="divide-y divide-[#EAEAEA]">
                      {activeReport.knowledgeCitations.map((cit, idx) => (
                        <div key={idx} className="py-2 text-xs space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`px-1.5 py-0.5 text-[10px] font-mono font-bold border rounded-[2px] ${
                                cit.citationStatus === 'CITATION_VERIFIED'
                                  ? 'bg-[#E6F4EA] text-[#16803C] border-[#16803C]'
                                  : cit.citationStatus === 'CITATION_UNVERIFIED'
                                  ? 'bg-[#FDF5E6] text-[#9A6700] border-[#D99B20]'
                                  : 'bg-[#FBEAEA] text-[#C83B35] border-[#C83B35]'
                              }`}
                            >
                              {PL_CITATION_STATUS_LABELS[cit.citationStatus]}
                            </span>
                            <span className="font-bold text-[#202020]">{cit.documentTitle}</span>
                            <span className="font-mono text-[10px] text-[#525252]">
                              ({cit.originalFileName}) · Strona {cit.pageNumber} · {cit.sectionTitle}
                            </span>
                          </div>
                          <div className="text-[11px] text-[#303030] border-l-2 border-[#84CC16] pl-2">
                            {cit.excerpt}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Conclusions & Recommendations */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="win95-sunken p-3 bg-white">
                  <div className="text-xs font-bold text-[#202020] mb-1.5">WNIOSKI</div>
                  <ul className="list-disc pl-4 space-y-1 text-xs text-[#303030]">
                    {activeReport.conclusions.map((c, idx) => (
                      <li key={idx}>{c}</li>
                    ))}
                  </ul>
                </div>
                <div className="win95-sunken p-3 bg-white">
                  <div className="text-xs font-bold text-[#202020] mb-1.5">REKOMENDACJE</div>
                  <ul className="list-disc pl-4 space-y-1 text-xs text-[#303030]">
                    {activeReport.recommendations.map((r, idx) => (
                      <li key={idx}>{r}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[#525252]">
                <span>Źródła: {activeReport.dataSources.join(' · ')}</span>
                <button
                  onClick={() => setActiveModule('COMMAND_CENTER')}
                  className="win95-btn px-2.5 py-1 text-[11px]"
                >
                  Wróć do Centrum Dowodzenia
                </button>
              </div>
            </div>
          )}
        </Win95Window>
      </div>
    </div>
  );
};
