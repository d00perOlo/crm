import React, { useState } from 'react';
import { Briefcase, Play, ShieldCheck, ShoppingBag, TrendingUp, Truck } from 'lucide-react';
import { useCommander } from '../../context/CommanderContext';
import { useErp } from '../../context/ErpContext';
import { useGoogleSheets } from '../../context/GoogleSheetsContext';
import {
  AIRTABLE_RESEARCH_ITEMS,
  type AirtableResearchItem,
} from '../../data/airtableFolderData';
import { isSafeHttpUrl } from '../../services/sheetsMapper';
import type { ResearchRecordRow } from '../../types/sheets';
import { DataQualityBadge, DemoModeNotice } from '../common/StatusBadges';
import { Win95Window } from '../common/Win95Window';
import {
  PL_COMPLIANCE_STATUS_LABELS,
  PL_FULFILLMENT_STATUS_LABELS,
  PL_SUPPLIER_STATUS_LABELS,
  PL_TENDER_STATUS_LABELS,
} from '../../utils/labelsPl';

export const SuppliersView: React.FC = () => {
  const { suppliers, supplierOffers, executeCommand } = useCommander();
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PREFERRED' | 'ACTIVE' | 'UNDER_REVIEW'>('ALL');
  const [typeFilter, setTypeFilter] = useState<'ALL' | 'Manufacturer' | 'Distributor'>('ALL');
  const [search, setSearch] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const q = search.trim().toLowerCase();
  const filteredSuppliers = suppliers.filter((s) => {
    if (statusFilter !== 'ALL' && s.cooperationStatus !== statusFilter) return false;
    if (typeFilter !== 'ALL' && s.supplierType !== typeFilter) return false;
    if (q) {
      const hay = `${s.supplierCode ?? ''} ${s.name} ${s.category} ${s.nip ?? ''} ${s.contactEmail ?? ''} ${s.notes ?? ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const hasAirtableSuppliers = suppliers.some((s) => !s.isDemo);

  return (
    <div className="space-y-3">
      {hasAirtableSuppliers ? (
        <div className="bg-[#EEF4FA] border border-[#000080] px-2.5 py-1.5 text-[11px] text-[#000080] flex flex-wrap items-center justify-between gap-2">
          <span>
            <strong>Rejestr dostawców i producentów:</strong> dane z eksportu Airtable{' '}
            <span className="font-mono">PRODUCT INTELLIGENCE (2026-12-19)</span> — {suppliers.length} podmiotów (status weryfikacji: IN_REVIEW).
          </span>
          <span className="font-mono text-[10px]">Pola bez potwierdzenia oznaczono [TBD]</span>
        </div>
      ) : (
        <DemoModeNotice contextLabel="DOSTAWCY — BAZA DOSTAWCÓW, OFERTY CENOWE I HISTORIA ZAKUPOWA" />
      )}

      <Win95Window
        title={`REJESTR PRODUCENTÓW I DOSTAWCÓW MILVITA (${filteredSuppliers.length}/${suppliers.length})`}
        icon={<Truck className="w-4 h-4" />}
        headerRight={
          <div className="flex flex-wrap items-center gap-1.5">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Szukaj nazwy, ID, NIP..."
              className="win95-sunken px-2 py-0.5 text-[11px] bg-white text-black w-40"
            />
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as typeof typeFilter)}
              className="win95-sunken px-2 py-0.5 text-[11px] text-[#202020]"
            >
              <option value="ALL">Typ: wszyscy</option>
              <option value="Manufacturer">Producent</option>
              <option value="Distributor">Dystrybutor</option>
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
              className="win95-sunken px-2 py-0.5 text-[11px] text-[#202020]"
            >
              <option value="ALL">Status: wszyscy</option>
              <option value="PREFERRED">{PL_SUPPLIER_STATUS_LABELS.PREFERRED}</option>
              <option value="ACTIVE">{PL_SUPPLIER_STATUS_LABELS.ACTIVE}</option>
              <option value="UNDER_REVIEW">{PL_SUPPLIER_STATUS_LABELS.UNDER_REVIEW}</option>
            </select>
            <button
              onClick={() => executeCommand('Sprawdź aktualne ceny dostawców i oferty zakupowe.')}
              className="win95-btn-lime px-2.5 py-0.5 text-[11px]"
            >
              <Play className="w-3 h-3" />
              <span>Audyt cen</span>
            </button>
          </div>
        }
      >
        <div className="win95-sunken bg-white">
          <div className="md:hidden divide-y divide-[#EAEAEA]">
            {filteredSuppliers.map((s) => {
              const isOpen = expandedId === s.id;
              return (
                <div key={`mob-sup-${s.id}`} className="p-2.5 space-y-1 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-[#202020]">
                      {s.supplierCode && <span className="font-mono text-[#000080] mr-1">{s.supplierCode}</span>}
                      {s.name}
                    </span>
                    <span
                      className={`font-mono text-[10px] font-bold ${
                        s.cooperationStatus === 'UNDER_REVIEW' ? 'text-[#B8860B]' : 'text-[#16803C]'
                      }`}
                    >
                      {PL_SUPPLIER_STATUS_LABELS[s.cooperationStatus]}
                    </span>
                  </div>
                  <div className="text-[11px] text-[#404040]">
                    {s.supplierType === 'Distributor' ? 'Dystrybutor' : 'Producent'} · {s.category}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 font-mono text-[10px] text-[#525252]">
                    <span>NIP: {s.nip ?? '[TBD]'}</span>
                    <span>OTIF: {s.onTimeRate !== null ? `${s.onTimeRate.toFixed(1)}%` : '[TBD]'}</span>
                  </div>
                  {(s.contactEmail || s.contactPhone) && (
                    <div className="text-[11px] text-[#404040]">
                      {s.contactEmail ?? ''} {s.contactPhone ? `· ${s.contactPhone}` : ''}
                    </div>
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                    <span className="font-mono text-[10px] text-[#1B365D]">
                      {s.certs.join(', ')}
                    </span>
                    {s.notes && (
                      <button
                        type="button"
                        onClick={() => setExpandedId(isOpen ? null : s.id)}
                        className="win95-btn px-1.5 py-0 text-[10px]"
                      >
                        {isOpen ? 'Ukryj notatki' : 'Notatki'}
                      </button>
                    )}
                  </div>
                  {isOpen && s.notes && (
                    <div className="bg-[#F8F8F8] border border-[#D0D0D0] p-2 text-[11px] text-[#303030] leading-relaxed">
                      {s.notes}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#EFEFEF] border-b border-[#B0B0B0] font-mono text-[11px] text-[#404040]">
                  <th className="py-2 px-2">ID</th>
                  <th className="py-2 px-2">Podmiot</th>
                  <th className="py-2 px-2">Typ / Kategoria</th>
                  <th className="py-2 px-2">NIP</th>
                  <th className="py-2 px-2">Kontakt / WWW</th>
                  <th className="py-2 px-2">Status</th>
                  <th className="py-2 px-2 text-right">OTIF</th>
                  <th className="py-2 px-2">Certyfikaty (deklar.)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAEAEA]">
                {filteredSuppliers.map((s) => {
                  const isOpen = expandedId === s.id;
                  return (
                    <React.Fragment key={s.id}>
                      <tr
                        onClick={() => s.notes && setExpandedId(isOpen ? null : s.id)}
                        className={s.notes ? 'cursor-pointer hover:bg-[#EEF4FA]' : ''}
                        title={s.notes ? 'Kliknij, aby rozwinąć notatki z weryfikacji Airtable' : undefined}
                      >
                        <td className="py-2 px-2 font-mono text-[11px] text-[#000080] whitespace-nowrap">
                          {s.supplierCode ?? s.id}
                        </td>
                        <td className="py-2 px-2 font-bold text-[#202020]">
                          {s.name}
                          <div className="text-[10px] font-normal text-[#606060]">{s.country}</div>
                        </td>
                        <td className="py-2 px-2 text-[#404040]">
                          <div className="font-medium text-[#202020]">
                            {s.supplierType === 'Distributor' ? 'Dystrybutor' : 'Producent'}
                          </div>
                          <div className="text-[10px] text-[#606060]">{s.category}</div>
                        </td>
                        <td className="py-2 px-2 font-mono text-[11px] whitespace-nowrap text-[#404040]">
                          {s.nip ?? <span className="text-[#808080]">[TBD]</span>}
                        </td>
                        <td className="py-2 px-2 text-[11px] text-[#303030]" onClick={(e) => e.stopPropagation()}>
                          {s.contactEmail && <div className="font-mono text-[10px]">{s.contactEmail}</div>}
                          {s.contactPhone && <div className="font-mono text-[10px] text-[#505050]">{s.contactPhone}</div>}
                          {s.website && (
                            <a
                              href={s.website}
                              target="_blank"
                              rel="noreferrer"
                              className="text-[10px] text-[#000080] underline"
                            >
                              {s.website.replace(/^https?:\/\//, '').replace(/\/$/, '')}
                            </a>
                          )}
                          {!s.contactEmail && !s.contactPhone && !s.website && (
                            <span className="text-[#808080]">[TBD]</span>
                          )}
                        </td>
                        <td className="py-2 px-2 font-mono text-[11px] font-bold whitespace-nowrap">
                          <span
                            className={
                              s.cooperationStatus === 'UNDER_REVIEW'
                                ? 'text-[#B8860B]'
                                : 'text-[#16803C]'
                            }
                          >
                            {PL_SUPPLIER_STATUS_LABELS[s.cooperationStatus]}
                          </span>
                        </td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums whitespace-nowrap">
                          {s.onTimeRate !== null ? `${s.onTimeRate.toFixed(1)}%` : <span className="text-[#808080]">[TBD]</span>}
                        </td>
                        <td className="py-2 px-2 font-mono text-[10px] text-[#404040]">
                          {s.certs.join(', ')}
                        </td>
                      </tr>
                      {isOpen && s.notes && (
                        <tr className="bg-[#F8FAFC]">
                          <td colSpan={8} className="px-3 py-2 text-[11px] text-[#202020] leading-relaxed border-t border-[#D0D7DE]">
                            <strong className="text-[#000080] mr-1">Notatki weryfikacyjne (Airtable):</strong>
                            {s.notes}
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </Win95Window>

      <Win95Window title="AKTUALNE OFERTY CENOWE I ZMIANY CEN (DEMO — DO PODPIĘCIA Z AIRTABLE)">
        <div className="win95-sunken bg-white">
          <div className="md:hidden divide-y divide-[#EAEAEA]">
            {supplierOffers.map((o) => {
              const deltaPct =
                ((o.unitPricePln - o.previousPricePln) / o.previousPricePln) * 100;
              return (
                <div key={`mob-offer-${o.id}`} className="p-2.5 space-y-1.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="font-mono text-[11px] font-bold text-[#1B365D]">
                      {o.componentSku}
                    </span>
                    <DataQualityBadge quality={o.qualityStatus} />
                  </div>
                  <div className="font-semibold text-[#202020]">{o.componentName}</div>
                  <div className="text-[11px] text-[#404040]">
                    {o.supplierName} · Dostawa: {o.leadTimeDays} dni
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] tabular-nums bg-[#F8F8F8] border border-[#E4E4E4] p-1.5 rounded-[2px]">
                    <span>Poprz.: {o.previousPricePln.toFixed(2)} PLN</span>
                    <span className="font-bold">Akt.: {o.unitPricePln.toFixed(2)} PLN</span>
                    <span
                      className={`font-bold ${
                        deltaPct > 0
                          ? 'text-[#C83B35]'
                          : deltaPct < 0
                          ? 'text-[#16803C]'
                          : 'text-[#525252]'
                      }`}
                    >
                      {deltaPct > 0 ? '+' : ''}
                      {deltaPct.toFixed(1)}%
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#EFEFEF] border-b border-[#B0B0B0] font-mono text-[11px] text-[#404040]">
                  <th className="py-2 px-2.5">SKU</th>
                  <th className="py-2 px-2.5">Komponent</th>
                  <th className="py-2 px-2.5">Dostawca</th>
                  <th className="py-2 px-2.5 text-right">Cena poprz.</th>
                  <th className="py-2 px-2.5 text-right">Cena aktualna</th>
                  <th className="py-2 px-2.5 text-right">Zmiana</th>
                  <th className="py-2 px-2.5 text-right">Czas dostawy</th>
                  <th className="py-2 px-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAEAEA]">
                {supplierOffers.map((o) => {
                  const deltaPct =
                    ((o.unitPricePln - o.previousPricePln) / o.previousPricePln) * 100;
                  return (
                    <tr key={o.id}>
                      <td className="py-2 px-2.5 font-mono text-[11px]">{o.componentSku}</td>
                      <td className="py-2 px-2.5 font-medium">{o.componentName}</td>
                      <td className="py-2 px-2.5">{o.supplierName}</td>
                      <td className="py-2 px-2.5 text-right font-mono tabular-nums">
                        {o.previousPricePln.toFixed(2)} PLN
                      </td>
                      <td className="py-2 px-2.5 text-right font-mono font-bold tabular-nums">
                        {o.unitPricePln.toFixed(2)} PLN
                      </td>
                      <td
                        className={`py-2 px-2.5 text-right font-mono font-bold tabular-nums ${
                          deltaPct > 0
                            ? 'text-[#C83B35]'
                            : deltaPct < 0
                            ? 'text-[#16803C]'
                            : 'text-[#525252]'
                        }`}
                      >
                        {deltaPct > 0 ? '+' : ''}
                        {deltaPct.toFixed(1)}%
                      </td>
                      <td className="py-2 px-2.5 text-right font-mono tabular-nums">
                        {o.leadTimeDays} dni
                      </td>
                      <td className="py-2 px-2.5">
                        <DataQualityBadge quality={o.qualityStatus} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </Win95Window>
    </div>
  );
};

export const ComplianceView: React.FC = () => {
  const { complianceDocs, executeCommand } = useCommander();
  const { selectNode } = useErp();
  const { snapshot } = useGoogleSheets();

  const missingKeysTotal = snapshot
    ? snapshot.databases.reduce((acc, db) => acc + db.missingKeyRowsCount, 0)
    : 0;

  return (
    <div className="space-y-3">
      <DemoModeNotice contextLabel="ZGODNOŚĆ — REJESTR DOKUMENTACJI HACCP, ISO, AQAP I BRAKÓW" />

      <div className="win95-sunken bg-[#F4F4F4] px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div>
          <strong className="text-[#000080]">Kontrola jakości danych (Google Sheets): </strong>
          {snapshot ? (
            <span className="font-mono tabular-nums">
              {snapshot.connectedDatabases}/{snapshot.totalDatabases} baz · Duplikaty:{' '}
              <strong className={snapshot.totalDuplicates > 0 ? 'text-[#800000]' : 'text-[#006000]'}>
                {snapshot.totalDuplicates}
              </strong>{' '}
              · Braki ID rekordu:{' '}
              <strong className={missingKeysTotal > 0 ? 'text-[#800000]' : 'text-[#006000]'}>
                {missingKeysTotal}
              </strong>{' '}
              · Błędy odczytu:{' '}
              <strong className={snapshot.totalErrors > 0 ? 'text-[#800000]' : 'text-[#006000]'}>
                {snapshot.totalErrors}
              </strong>
            </span>
          ) : (
            <span className="text-[#505050]">
              Brak aktywnego odczytu Google Sheets. Połącz w DATA CENTER, aby uruchomić live kontrolę kompletności i duplikatów.
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={() => selectNode('14.00')}
          className="win95-btn px-2.5 py-0.5 text-[11px]"
        >
          Otwórz DATA CENTER (Jakość)
        </button>
      </div>

      <Win95Window
        title="REJESTR DOKUMENTACJI ZGODNOŚCI I CERTYFIKATÓW"
        icon={<ShieldCheck className="w-4 h-4" />}
        headerRight={
          <button
            onClick={() =>
              executeCommand('Sprawdź kompletność dokumentacji compliance i przygotuj raport.')
            }
            className="win95-btn-lime px-2.5 py-0.5 text-[11px]"
          >
            <Play className="w-3 h-3" />
            <span>Uruchom audyt zgodności</span>
          </button>
        }
      >
        <div className="win95-sunken bg-white">
          <div className="md:hidden divide-y divide-[#EAEAEA]">
            {complianceDocs.map((d) => (
              <div key={`mob-comp-${d.id}`} className="p-2.5 space-y-1.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span className="font-mono font-bold text-[#1B365D]">{d.code}</span>
                  <DataQualityBadge quality={d.dataQuality} />
                </div>
                <div className="font-semibold text-[#202020]">{d.title}</div>
                <div className="text-[11px] text-[#525252]">{d.note}</div>
                <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] pt-0.5">
                  <span>Norma: {d.standard} · {d.productScope}</span>
                  <span
                    className={`font-bold ${
                      d.status === 'VALID'
                        ? 'text-[#16803C]'
                        : d.status === 'EXPIRING_SOON'
                        ? 'text-[#D99B20]'
                        : 'text-[#C83B35]'
                    }`}
                  >
                    {PL_COMPLIANCE_STATUS_LABELS[d.status]} ({d.validUntil})
                  </span>
                </div>
              </div>
            ))}
          </div>

          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#EFEFEF] border-b border-[#B0B0B0] font-mono text-[11px] text-[#404040]">
                  <th className="py-2 px-2.5">Kod</th>
                  <th className="py-2 px-2.5">Dokument</th>
                  <th className="py-2 px-2.5">Norma</th>
                  <th className="py-2 px-2.5">Zakres</th>
                  <th className="py-2 px-2.5">Ważność</th>
                  <th className="py-2 px-2.5">Status</th>
                  <th className="py-2 px-2.5">Jakość</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAEAEA]">
                {complianceDocs.map((d) => (
                  <tr key={d.id}>
                    <td className="py-2 px-2.5 font-mono font-bold text-[#1B365D] whitespace-nowrap">
                      {d.code}
                    </td>
                    <td className="py-2 px-2.5">
                      <div className="font-semibold text-[#202020]">{d.title}</div>
                      <div className="text-[11px] text-[#525252]">{d.note}</div>
                    </td>
                    <td className="py-2 px-2.5 font-mono text-[11px] whitespace-nowrap">
                      {d.standard}
                    </td>
                    <td className="py-2 px-2.5 text-[#404040]">{d.productScope}</td>
                    <td className="py-2 px-2.5 font-mono tabular-nums whitespace-nowrap">
                      {d.validUntil}
                    </td>
                    <td className="py-2 px-2.5 font-mono text-[11px] font-bold whitespace-nowrap">
                      <span
                        className={
                          d.status === 'VALID'
                            ? 'text-[#16803C]'
                            : d.status === 'EXPIRING_SOON'
                            ? 'text-[#D99B20]'
                            : 'text-[#C83B35]'
                        }
                      >
                        {PL_COMPLIANCE_STATUS_LABELS[d.status]}
                      </span>
                    </td>
                    <td className="py-2 px-2.5">
                      <DataQualityBadge quality={d.dataQuality} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </Win95Window>
    </div>
  );
};

export const MarketIntelView: React.FC = () => {
  const { marketInsights, executeCommand } = useCommander();
  const { selectNode } = useErp();
  const { mapped } = useGoogleSheets();
  const [search, setSearch] = React.useState('');
  const [priorityFilter, setPriorityFilter] = React.useState('ALL');
  const [categoryFilter, setCategoryFilter] = React.useState('ALL');

  const liveRows = mapped?.researchRows ?? [];
  const usingLiveSheets = liveRows.length > 0;
  const allRows: (ResearchRecordRow & Partial<Omit<AirtableResearchItem, keyof ResearchRecordRow>>)[] =
    usingLiveSheets ? liveRows : AIRTABLE_RESEARCH_ITEMS;

  const categories = React.useMemo(() => {
    const s = new Set<string>();
    allRows.forEach((r) => {
      if (r.category) s.add(r.category);
    });
    return Array.from(s).sort((a, b) => a.localeCompare(b, 'pl'));
  }, [allRows]);

  const researchRows = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return allRows.filter((r) => {
      if (priorityFilter !== 'ALL' && (r.priority ?? '') !== priorityFilter) return false;
      if (categoryFilter !== 'ALL' && (r.category ?? '') !== categoryFilter) return false;
      if (!q) return true;
      return `${r.code ?? ''} ${r.title} ${r.supplierOrBrand ?? ''} ${r.category ?? ''} ${r.notes ?? ''} ${r.priority ?? ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [allRows, search, priorityFilter, categoryFilter]);

  return (
    <div className="space-y-3">
      <DemoModeNotice contextLabel="ANALIZA RYNKU — BENCHMARK KONKURENCJI I KANDYDACI PRODUCT RESEARCH" />

      <Win95Window
        title={`${usingLiveSheets ? 'GOOGLE SHEETS NA ŻYWO' : 'AIRTABLE EKSPORT (2026-12-19)'}: PRODUCT RESEARCH — ${researchRows.length} / ${allRows.length} REK.`}
        icon={<TrendingUp className="w-4 h-4" />}
        headerRight={
          <button
            type="button"
            onClick={() => selectNode('14.00')}
            className="win95-btn px-2.5 py-0.5 text-[11px]"
          >
            DATA CENTER
          </button>
        }
      >
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex flex-wrap items-center gap-1.5">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Szukaj K01..K50, produktu, marki..."
              className="win95-input w-56 text-[11px]"
            />
            {!usingLiveSheets && (
              <select
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value)}
                className="win95-input text-[11px]"
              >
                <option value="ALL">Priorytet: Wszystkie</option>
                <option value="P0">P0</option>
                <option value="P1">P1</option>
                <option value="P2">P2</option>
              </select>
            )}
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="win95-input text-[11px]"
            >
              <option value="ALL">Kategoria: Wszystkie</option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            {(search || priorityFilter !== 'ALL' || categoryFilter !== 'ALL') && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setPriorityFilter('ALL');
                  setCategoryFilter('ALL');
                }}
                className="win95-btn px-2 py-0.5 text-[10px]"
              >
                Wyczyść
              </button>
            )}
          </div>
          {!usingLiveSheets && (
            <span className="text-[10px] text-[#505050]">
              Rzeczywisty eksport CSV (50 kandydatów K01–K50). Zaloguj w DATA CENTER po pełną bazę 8 tabel.
            </span>
          )}
        </div>

        <div className="win95-sunken bg-white overflow-x-auto max-h-[460px]">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="sticky top-0 z-10">
              <tr className="bg-[#EFEFEF] border-b border-[#B0B0B0] font-mono text-[11px] text-[#404040]">
                <th className="py-1.5 px-2">{usingLiveSheets ? 'Tabela' : 'Kod'}</th>
                {!usingLiveSheets && <th className="py-1.5 px-2">Priorytet</th>}
                <th className="py-1.5 px-2">Produkt / Temat</th>
                <th className="py-1.5 px-2">Dostawca / Marka</th>
                <th className="py-1.5 px-2">Kategoria</th>
                {!usingLiveSheets && <th className="py-1.5 px-2 text-right">Masa</th>}
                {!usingLiveSheets && <th className="py-1.5 px-2 text-right">kcal</th>}
                {!usingLiveSheets && <th className="py-1.5 px-2 text-right">Białko</th>}
                <th className="py-1.5 px-2 text-right">Cena</th>
                <th className="py-1.5 px-2">Status</th>
                <th className="py-1.5 px-2">Źródło</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EAEAEA]">
              {researchRows.slice(0, 200).map((row) => (
                <tr key={row.id} className="hover:bg-[#F5F8FC]">
                  <td className="py-1.5 px-2 font-mono text-[10px] font-bold text-[#000080] whitespace-nowrap">
                    {usingLiveSheets ? row.sourceTable : (row.code ?? '—')}
                  </td>
                  {!usingLiveSheets && (
                    <td className="py-1.5 px-2 font-mono text-[10px] whitespace-nowrap">
                      <span
                        className={`inline-block px-1.5 py-0.5 font-bold border ${
                          row.priority === 'P0'
                            ? 'bg-[#FBEAEA] text-[#900000] border-[#C83B35]'
                            : row.priority === 'P1'
                            ? 'bg-[#FFF8DC] text-[#8A5A00] border-[#C49A00]'
                            : 'bg-[#F0F0F0] text-[#404040] border-[#A0A0A0]'
                        }`}
                      >
                        {row.priority ?? '—'}
                      </span>
                    </td>
                  )}
                  <td className="py-1.5 px-2">
                    <div className="font-semibold text-[#111]">{row.title}</div>
                    {row.notes && (
                      <div className="text-[11px] text-[#525252] line-clamp-2">{row.notes}</div>
                    )}
                  </td>
                  <td className="py-1.5 px-2 whitespace-nowrap">{row.supplierOrBrand ?? '—'}</td>
                  <td className="py-1.5 px-2 whitespace-nowrap">{row.category ?? '—'}</td>
                  {!usingLiveSheets && (
                    <td className="py-1.5 px-2 font-mono tabular-nums text-right whitespace-nowrap">
                      {row.weightG != null ? `${row.weightG} g` : '—'}
                    </td>
                  )}
                  {!usingLiveSheets && (
                    <td className="py-1.5 px-2 font-mono tabular-nums text-right whitespace-nowrap">
                      {row.kcal != null ? `${row.kcal}` : '—'}
                    </td>
                  )}
                  {!usingLiveSheets && (
                    <td className="py-1.5 px-2 font-mono tabular-nums text-right whitespace-nowrap">
                      {row.proteinG != null ? `${row.proteinG} g` : '—'}
                    </td>
                  )}
                  <td className="py-1.5 px-2 font-mono tabular-nums text-right whitespace-nowrap">
                    {row.priceLabel ?? '—'}
                  </td>
                  <td className="py-1.5 px-2 whitespace-nowrap text-[11px]">{row.status ?? '—'}</td>
                  <td className="py-1.5 px-2 whitespace-nowrap">
                    {isSafeHttpUrl(row.sourceUrl) ? (
                      <a
                        href={row.sourceUrl!}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[#000080] underline hover:text-[#008080]"
                      >
                        Link
                      </a>
                    ) : (
                      <span className="text-[#707070]">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Win95Window>

      <Win95Window
        title="ANALIZA RYNKU I KONKURENCJI (DEMO)"
        icon={<TrendingUp className="w-4 h-4" />}
        headerRight={
          <button
            onClick={() =>
              executeCommand('Przeanalizuj pozycjonowanie cenowe konkurencji i nowe szanse rynkowe.')
            }
            className="win95-btn-lime px-2.5 py-0.5 text-[11px]"
          >
            <Play className="w-3 h-3" />
            <span>Analiza Agenta Rynku</span>
          </button>
        }
      >
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {marketInsights.map((m) => (
            <article key={m.id} className="win95-raised p-3 bg-[#F6F6F6] space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-mono font-bold text-[#1B365D]">
                  {m.region}
                </span>
                <DataQualityBadge quality={m.quality} />
              </div>
              <div className="text-sm font-bold text-[#202020]">{m.competitorOrSegment}</div>
              <div className="win95-sunken p-2 bg-white text-xs space-y-1">
                <div>
                  <span className="font-semibold">Produkt: </span>
                  {m.productName}
                </div>
                <div className="font-mono tabular-nums">
                  Cena szac.: {m.estimatedPricePln.toFixed(2)} PLN · {m.kcal} kcal
                </div>
              </div>
              <div className="text-xs text-[#303030]">
                <span className="font-bold">Trend: </span>
                {m.trend}
              </div>
              <div className="text-xs text-[#16803C] bg-[#F3FAF4] border border-[#16803C] p-2 rounded-[2px]">
                <span className="font-bold">Szansa MILVITA: </span>
                {m.opportunity}
              </div>
            </article>
          ))}
        </div>
      </Win95Window>
    </div>
  );
};

export const SalesView: React.FC = () => {
  const { salesRecords, executeCommand } = useCommander();

  const totalRev = salesRecords.reduce((acc, r) => acc + r.revenuePln, 0);
  const totalMargin = salesRecords.reduce((acc, r) => acc + r.grossMarginPln, 0);

  return (
    <div className="space-y-3">
      <DemoModeNotice contextLabel="SPRZEDAŻ — ZAMÓWIENIA SHOPIFY D2C ORAZ KANAŁ B2B (DEMO)" />

      <Win95Window
        title="SPRZEDAŻ SHOPIFY & B2B"
        icon={<ShoppingBag className="w-4 h-4" />}
        headerRight={
          <button
            onClick={() =>
              executeCommand('Znajdź produkty, które obniżają marżę i sprawdź sprzedaż Shopify.')
            }
            className="win95-btn-lime px-2.5 py-0.5 text-[11px]"
          >
            <Play className="w-3 h-3" />
            <span>Analiza Agenta Sprzedaży</span>
          </button>
        }
      >
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-3">
          <div className="win95-sunken p-2.5 bg-white">
            <div className="text-[10px] font-mono text-[#525252]">PRZYCHÓD W MIGAWCE</div>
            <div className="text-lg font-bold font-mono tabular-nums text-[#202020]">
              {totalRev.toFixed(2)} PLN
            </div>
          </div>
          <div className="win95-sunken p-2.5 bg-white">
            <div className="text-[10px] font-mono text-[#525252]">MARŻA BRUTTO ŁĄCZNA</div>
            <div className="text-lg font-bold font-mono tabular-nums text-[#16803C]">
              {totalMargin.toFixed(2)} PLN
            </div>
          </div>
          <div className="win95-sunken p-2.5 bg-white">
            <div className="text-[10px] font-mono text-[#525252]">ZAMÓWIENIA (MIGAWKA)</div>
            <div className="text-lg font-bold font-mono tabular-nums text-[#1B365D]">
              {salesRecords.length} rekordów
            </div>
          </div>
        </div>

        <div className="win95-sunken bg-white">
          <div className="md:hidden divide-y divide-[#EAEAEA]">
            {salesRecords.map((r) => (
              <div key={`mob-sale-${r.id}`} className="p-2.5 space-y-1.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono font-bold text-[#1B365D]">{r.orderNumber}</span>
                  <span className="font-mono text-[10px] text-[#525252]">
                    {r.date} · {r.channel}
                  </span>
                </div>
                <div className="font-semibold text-[#202020]">
                  {r.productName}{' '}
                  <span className="font-mono text-[10px] text-[#525252]">({r.sku})</span>
                </div>
                <div className="grid grid-cols-3 gap-2 font-mono text-[11px] tabular-nums bg-[#F8F8F8] border border-[#E4E4E4] p-1.5 rounded-[2px]">
                  <div>Ilość: {r.quantity}</div>
                  <div>{r.revenuePln.toFixed(2)} PLN</div>
                  <div className="text-[#16803C] font-bold">
                    +{r.grossMarginPln.toFixed(2)} PLN
                  </div>
                </div>
                <div className="font-mono text-[10px] font-bold text-[#404040]">
                  Status: {PL_FULFILLMENT_STATUS_LABELS[r.fulfillmentStatus]}
                </div>
              </div>
            ))}
          </div>

          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#EFEFEF] border-b border-[#B0B0B0] font-mono text-[11px] text-[#404040]">
                  <th className="py-2 px-2.5">Zamówienie</th>
                  <th className="py-2 px-2.5">Data</th>
                  <th className="py-2 px-2.5">Kanał</th>
                  <th className="py-2 px-2.5">SKU / Produkt</th>
                  <th className="py-2 px-2.5 text-right">Ilość</th>
                  <th className="py-2 px-2.5 text-right">Przychód</th>
                  <th className="py-2 px-2.5 text-right">Marża brutto</th>
                  <th className="py-2 px-2.5">Realizacja</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAEAEA]">
                {salesRecords.map((r) => (
                  <tr key={r.id}>
                    <td className="py-2 px-2.5 font-mono font-bold text-[#1B365D]">
                      {r.orderNumber}
                    </td>
                    <td className="py-2 px-2.5 font-mono tabular-nums">{r.date}</td>
                    <td className="py-2 px-2.5 font-mono text-[11px]">{r.channel}</td>
                    <td className="py-2 px-2.5">
                      <span className="font-mono text-[11px] text-[#525252]">{r.sku}</span> ·{' '}
                      <span className="font-semibold">{r.productName}</span>
                    </td>
                    <td className="py-2 px-2.5 text-right font-mono tabular-nums">{r.quantity}</td>
                    <td className="py-2 px-2.5 text-right font-mono tabular-nums">
                      {r.revenuePln.toFixed(2)} PLN
                    </td>
                    <td className="py-2 px-2.5 text-right font-mono tabular-nums text-[#16803C]">
                      {r.grossMarginPln.toFixed(2)} PLN
                    </td>
                    <td className="py-2 px-2.5 font-mono text-[11px] font-bold">
                      {PL_FULFILLMENT_STATUS_LABELS[r.fulfillmentStatus]}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </Win95Window>
    </div>
  );
};

export const ProcurementMonView: React.FC = () => {
  const { tenders, executeCommand, proposeApproval, setActiveModule } = useCommander();

  const handleQueueTenderApproval = (ref: string, title: string) => {
    proposeApproval({
      category: 'TENDER_SUBMISSION',
      title: `Wniosek o zgodę na złożenie oferty PZP: ${ref}`,
      targetRecord: `${ref} — ${title}`,
      proposedChange: 'Przekazanie kompletnej oferty przetargowej do podpisu kwalifikowanego Zarządu',
      currentValue: 'Projekt weryfikowany przez AGENTA PZP / MON',
      newValue: 'Gotowe do złożenia po weryfikacji braków formalnych',
      proposedByAgent: 'PZP_MON_AGENT',
      executionId: 'PZP-UI',
      rationale: 'Przekazanie wniosku przetargowego do obowiązkowej kontroli w Centrum Akceptacji.',
      sourceData: [`SWZ ${ref} (DEMO)`],
      consequences: 'Złożenie wiążącej oferty PZP po akceptacji Zarządu.',
    });
    setActiveModule('APPROVAL_CENTER');
  };

  return (
    <div className="space-y-3">
      <DemoModeNotice contextLabel="ZAMÓWIENIA MON — POSTĘPOWANIA PZP, SWZ I ZGODNOŚĆ Z NORMAMI" />

      <Win95Window
        title="POSTĘPOWANIA PRZETARGOWE MON / PZP"
        icon={<Briefcase className="w-4 h-4" />}
        headerRight={
          <button
            onClick={() =>
              executeCommand('Przygotuj analizę zgodności produktu z wymaganiami MON.')
            }
            className="win95-btn-lime px-2.5 py-0.5 text-[11px]"
          >
            <Play className="w-3 h-3" />
            <span>Audyt PZP / MON</span>
          </button>
        }
      >
        <div className="space-y-3">
          {tenders.map((t) => (
            <article key={t.id} className="win95-raised p-3 bg-[#F6F6F6] space-y-2">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="text-[11px] font-mono text-[#1B365D] font-bold">
                    {t.referenceNumber} · {t.authority}
                  </div>
                  <h3 className="text-sm font-bold text-[#202020] mt-0.5">{t.title}</h3>
                </div>
                <span
                  className={`px-2 py-0.5 text-[10px] font-mono font-bold border rounded-[2px] ${
                    t.readinessStatus === 'READY_FOR_APPROVAL'
                      ? 'bg-[#E6F4EA] text-[#16803C] border-[#16803C]'
                      : t.readinessStatus === 'GAPS_FOUND'
                      ? 'bg-[#FBEAEA] text-[#C83B35] border-[#C83B35]'
                      : 'bg-[#FDF5E6] text-[#946300] border-[#D99B20]'
                  }`}
                >
                  {PL_TENDER_STATUS_LABELS[t.readinessStatus]}
                </span>
              </div>

              <div className="win95-sunken p-2.5 bg-white grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-xs font-mono tabular-nums">
                <div>
                  <span className="text-[#525252]">Termin: </span>
                  <span className="font-bold">{t.deadline}</span>
                </div>
                <div>
                  <span className="text-[#525252]">Wartość: </span>
                  <span className="font-bold">
                    {t.estimatedValuePln.toLocaleString('pl-PL')} PLN
                  </span>
                </div>
                <div>
                  <span className="text-[#525252]">Norma: </span>
                  <span className="font-bold">{t.requiredStandard}</span>
                </div>
                <div>
                  <span className="text-[#525252]">SWZ: </span>
                  <span className="font-bold">{t.swzCompleteness}%</span>
                </div>
              </div>

              <div className="text-xs space-y-1">
                <div className="font-bold text-[#404040]">Zidentyfikowane luki / wymagania:</div>
                <ul className="list-disc pl-4 text-[#202020] space-y-0.5">
                  {t.gaps.map((g, i) => (
                    <li key={i}>{g}</li>
                  ))}
                </ul>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  onClick={() => handleQueueTenderApproval(t.referenceNumber, t.title)}
                  className="win95-btn-primary px-3 py-1 text-xs"
                >
                  Przekaż do Centrum Akceptacji
                </button>
              </div>
            </article>
          ))}
        </div>
      </Win95Window>
    </div>
  );
};
