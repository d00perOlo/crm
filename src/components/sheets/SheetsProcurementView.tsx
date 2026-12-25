import React, { useMemo, useState } from 'react';
import { useErp } from '../../context/ErpContext';
import { useGoogleSheets } from '../../context/GoogleSheetsContext';
import {
  AIRTABLE_PURCHASED_PRODUCTS,
  type AirtablePurchasedProduct,
} from '../../data/airtableFolderData';
import type { PurchasedProductRow } from '../../types/sheets';
import { GoogleSignInButton } from './GoogleSignInButton';

type UnifiedPurchaseRow = PurchasedProductRow & Partial<Omit<AirtablePurchasedProduct, keyof PurchasedProductRow>>;

function isConfirmedStatus(status: string | null | undefined): boolean {
  if (!status) return true;
  return status.toLowerCase().includes('potwierdzona');
}

export const SheetsProcurementView: React.FC = () => {
  const { mapped, isSignedIn, isSigningIn, signIn, syncing, syncAll } = useGoogleSheets();
  const { selectNode } = useErp();
  const [search, setSearch] = useState('');
  const [platformFilter, setPlatformFilter] = useState('ALL');
  const [categoryFilter, setCategoryFilter] = useState('ALL');

  const liveRows = mapped?.purchasedProducts ?? [];
  const usingLiveSheets = liveRows.length > 0;
  const rows: UnifiedPurchaseRow[] = usingLiveSheets ? liveRows : AIRTABLE_PURCHASED_PRODUCTS;

  const platforms = useMemo(() => {
    const set = new Set<string>();
    rows.forEach((r) => {
      if (r.platform) set.add(r.platform);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pl'));
  }, [rows]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    rows.forEach((r) => {
      if (r.category) set.add(r.category);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pl'));
  }, [rows]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (platformFilter !== 'ALL' && (r.platform ?? '') !== platformFilter) return false;
      if (categoryFilter !== 'ALL' && (r.category ?? '') !== categoryFilter) return false;
      if (!q) return true;
      return `${r.purchaseCode ?? ''} ${r.airtableRecordId ?? ''} ${r.name} ${r.supplier ?? ''} ${r.brand ?? ''} ${r.platform ?? ''} ${r.category ?? ''} ${r.documentRef ?? ''} ${r.notes ?? ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [rows, search, platformFilter, categoryFilter]);

  const summary = useMemo(() => {
    const confirmedByCurrency = new Map<string, number>();
    let unconfirmedCount = 0;
    let missingPriceCount = 0;
    for (const r of filtered) {
      const st = r.priceStatus ?? r.status ?? '';
      if (r.amount === null) {
        missingPriceCount += 1;
        continue;
      }
      if (usingLiveSheets || isConfirmedStatus(st)) {
        const cur = r.currency || 'PLN';
        confirmedByCurrency.set(cur, (confirmedByCurrency.get(cur) ?? 0) + r.amount);
      } else {
        unconfirmedCount += 1;
      }
    }
    return {
      confirmedByCurrency: Array.from(confirmedByCurrency.entries()),
      unconfirmedCount,
      missingPriceCount,
    };
  }, [filtered, usingLiveSheets]);

  return (
    <div className="h-full overflow-y-auto p-1.5 bg-[#C0C0C0] space-y-2 text-[11px]">
      <div className="win95-raised px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-[13px] font-bold text-[#000080]">
            Zakupy — ZAKUPIONE PRODUKTY ({usingLiveSheets ? 'Google Sheets NA ŻYWO' : 'Eksport Airtable 2026-12-19'})
          </h2>
          <div className="text-[10px] text-[#404040]">
            {usingLiveSheets
              ? 'Źródłowy arkusz na żywo (tryb READ-ONLY) · Brak danych demonstracyjnych.'
              : 'Rzeczywisty eksport CSV Airtable (46 pozycji MV-ZAK-001..046, zakupy detaliczne historyczne Allegro/Temu). Zaloguj przez Google w DATA CENTER, aby odczytać arkusz na żywo.'}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {!isSignedIn && (
            <GoogleSignInButton
              onClick={() => void signIn()}
              disabled={isSigningIn}
              label={isSigningIn ? 'Łączenie...' : 'Połącz Sheets'}
            />
          )}
          <button
            type="button"
            onClick={() => selectNode('14.00')}
            className="win95-btn px-2 py-0.5 text-[11px]"
          >
            Otwórz DATA CENTER
          </button>
          {isSignedIn && (
            <button
              type="button"
              disabled={syncing}
              onClick={() => void syncAll()}
              className="win95-btn-primary px-2 py-0.5 text-[11px]"
            >
              {syncing ? 'Odświeżanie...' : 'Odśwież z Sheets'}
            </button>
          )}
        </div>
      </div>

      <div className="win95-raised p-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Szukaj MV-ZAK, produktu, sprzedawcy..."
            className="win95-input w-56 text-[11px]"
          />
          {platforms.length > 0 && (
            <select
              value={platformFilter}
              onChange={(e) => setPlatformFilter(e.target.value)}
              className="win95-input text-[11px]"
            >
              <option value="ALL">Platforma: Wszystkie</option>
              {platforms.map((pl) => (
                <option key={pl} value={pl}>
                  {pl}
                </option>
              ))}
            </select>
          )}
          {categories.length > 0 && (
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="win95-input text-[11px]"
            >
              <option value="ALL">Kategoria: Wszystkie</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          )}
          {(search || platformFilter !== 'ALL' || categoryFilter !== 'ALL') && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setPlatformFilter('ALL');
                setCategoryFilter('ALL');
              }}
              className="win95-btn px-2 py-0.5 text-[10px]"
            >
              Wyczyść
            </button>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2 font-mono text-[10px]">
          <span>
            Pozycji: <strong>{filtered.length}</strong>
          </span>
          {summary.confirmedByCurrency.map(([cur, sum]) => (
            <span key={cur} className="win95-sunken bg-white px-2 py-0.5 font-bold text-[#000080]">
              {usingLiveSheets ? 'Suma' : 'Potwierdzone na zrzucie'} ({cur}): {sum.toFixed(2)} {cur}
            </span>
          ))}
          {summary.unconfirmedCount > 0 && (
            <span className="win95-sunken bg-[#FFF8DC] px-2 py-0.5 font-bold text-[#8A5A00]">
              Do potwierdzenia: {summary.unconfirmedCount}
            </span>
          )}
          {summary.missingPriceCount > 0 && (
            <span className="win95-sunken bg-[#FBEAEA] px-2 py-0.5 font-bold text-[#900000]">
              Brak ceny: {summary.missingPriceCount}
            </span>
          )}
        </div>
      </div>

      <div className="win95-raised p-2">
        <div className="overflow-x-auto win95-sunken bg-white">
          <table className="erp-table w-full text-[11px]">
            <thead>
              <tr>
                <th className="text-left">Kod</th>
                <th className="text-left">Produkt</th>
                <th className="text-left">Platforma / Dostawca</th>
                <th className="text-left">Kategoria</th>
                <th className="text-right">Ilość</th>
                <th className="text-right">Koszt jedn.</th>
                <th className="text-right">Wartość</th>
                <th className="text-left">Status ceny</th>
                <th className="text-left">Zrzut / Dok.</th>
                <th className="text-left">Uwagi</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((r) => {
                const statusText = r.priceStatus ?? r.status ?? '—';
                const confirmed = isConfirmedStatus(statusText);
                const missing = r.amount === null;
                return (
                  <tr key={r.id}>
                    <td className="font-mono text-[10px] font-bold text-[#000080] whitespace-nowrap">
                      {r.purchaseCode ?? r.sourceTable}
                    </td>
                    <td className="font-bold">
                      {r.name}
                      {r.brand && (
                        <span className="block font-normal text-[10px] text-[#505050]">
                          Marka: {r.brand}
                        </span>
                      )}
                    </td>
                    <td className="whitespace-nowrap">
                      {r.platform && <span className="font-semibold">{r.platform}</span>}
                      {r.platform && r.supplier && r.supplier !== r.platform && ' / '}
                      {(!r.platform || r.supplier !== r.platform) && (r.supplier ?? '—')}
                    </td>
                    <td className="whitespace-nowrap">{r.category ?? '—'}</td>
                    <td className="text-right font-mono whitespace-nowrap">
                      {r.quantity !== null ? `${r.quantity}${r.unitLabel ? ` ${r.unitLabel}` : ''}` : '—'}
                    </td>
                    <td className="text-right font-mono text-[10px] whitespace-nowrap">
                      {r.unitCost !== undefined && r.unitCost !== null ? `${r.unitCost.toFixed(2)} PLN` : '—'}
                    </td>
                    <td className="text-right font-mono font-bold whitespace-nowrap">
                      {r.amount !== null ? `${r.amount.toFixed(2)} ${r.currency ?? ''}`.trim() : '[BRAK]'}
                    </td>
                    <td className="whitespace-nowrap">
                      <span
                        className={`inline-block px-1.5 py-0.5 text-[10px] font-mono border ${
                          missing
                            ? 'bg-[#FBEAEA] text-[#900000] border-[#C83B35]'
                            : confirmed
                            ? 'bg-[#E6F4EA] text-[#006000] border-[#16803C]'
                            : 'bg-[#FFF8DC] text-[#8A5A00] border-[#C49A00]'
                        }`}
                      >
                        {statusText}
                      </span>
                    </td>
                    <td className="font-mono text-[10px] whitespace-nowrap" title={r.documentRef ?? ''}>
                      {r.documentRef ?? r.date ?? '—'}
                    </td>
                    <td className="max-w-[190px] truncate" title={r.notes ?? ''}>
                      {r.notes ?? ''}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

