import React, { useState } from 'react';
import { Activity, Package, Play, ShieldCheck } from 'lucide-react';
import { useCommander } from '../../context/CommanderContext';
import { useErp } from '../../context/ErpContext';
import { useGoogleSheets } from '../../context/GoogleSheetsContext';
import { AIRTABLE_PURCHASED_PRODUCTS } from '../../data/airtableFolderData';
import { DataQualityBadge, DemoModeNotice } from '../common/StatusBadges';
import { Win95Window } from '../common/Win95Window';
import { PL_PRODUCT_STATUS_LABELS } from '../../utils/labelsPl';

export const ProductsView: React.FC = () => {
  const { products, executeCommand, proposeApproval, setActiveModule } = useCommander();
  const [selectedId, setSelectedId] = useState(products[0]?.id ?? '');

  const activeProduct = products.find((p) => p.id === selectedId) || products[0];

  const handleProposeSkuUpdate = () => {
    if (!activeProduct) return;
    proposeApproval({
      category: 'MASTER_SKU_CHANGE',
      title: `Aktualizacja karty MASTER SKU: ${activeProduct.name} (${activeProduct.masterSku})`,
      targetRecord: `MASTER SKU: ${activeProduct.masterSku}`,
      proposedChange: 'Zatwierdzenie bieżącego zestawu BOM i kaloryczności do synchronizacji Airtable/Shopify',
      currentValue: `Kompletność ${activeProduct.dataCompleteness}% · Status: ${PL_PRODUCT_STATUS_LABELS[activeProduct.status]}`,
      newValue: 'Status: AKTYWNY · Gotowy do publikacji produkcyjnej',
      proposedByAgent: 'PRODUCT_AGENT',
      executionId: 'MANUAL-UI',
      rationale: 'Inicjacja ręcznego przeglądu MASTER SKU z modułu PRODUKTY.',
      sourceData: [`Airtable: BOM ${activeProduct.masterSku} (DEMO)`],
      consequences: 'Zmiana wymaga akceptacji w Centrum Akceptacji przed zapisem w Airtable.',
    });
    setActiveModule('APPROVAL_CENTER');
  };

  return (
    <div className="space-y-3">
      <DemoModeNotice contextLabel="PRODUKTY — KATALOG MASTER SKU, BOM I WARTOŚCI ODŻYWCZE" />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
        <Win95Window
          title="KATALOG PRODUKTÓW MILVITA"
          subtitle={`${products.length} indeksy`}
          icon={<Package className="w-4 h-4" />}
          className="lg:col-span-4"
        >
          <div className="win95-sunken bg-white divide-y divide-[#E4E4E4]">
            {products.map((p) => {
              const isSel = activeProduct?.id === p.id;
              return (
                <button
                  key={p.id}
                  onClick={() => setSelectedId(p.id)}
                  className={`w-full text-left p-2.5 transition-colors ${
                    isSel ? 'bg-[#1B365D] text-white' : 'hover:bg-[#F2F5F8] text-[#202020]'
                  }`}
                >
                  <div className="flex items-center justify-between text-[10px] font-mono">
                    <span className={isSel ? 'text-[#84CC16] font-bold' : 'text-[#1B365D] font-bold'}>
                      {p.masterSku}
                    </span>
                    <span className="tabular-nums">{p.totalKcal} kcal</span>
                  </div>
                  <div className="text-xs font-bold mt-0.5">{p.name}</div>
                  <div className="text-[11px] opacity-80 mt-0.5">
                    Masa: {p.totalWeightG}g · Marża B2B: {p.marginPercent.toFixed(1)}%
                  </div>
                </button>
              );
            })}
          </div>
        </Win95Window>

        {activeProduct && (
          <Win95Window
            title={`SPECYFIKACJA: ${activeProduct.name}`}
            subtitle={activeProduct.masterSku}
            className="lg:col-span-8"
            headerRight={
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  onClick={() =>
                    executeCommand(`Przeanalizuj rentowność ${activeProduct.name}.`)
                  }
                  className="win95-btn-lime px-2.5 py-0.5 text-[11px]"
                >
                  <Play className="w-3 h-3" />
                  <span>Analizuj AI</span>
                </button>
                <button
                  onClick={handleProposeSkuUpdate}
                  className="win95-btn px-2.5 py-0.5 text-[11px]"
                >
                  <ShieldCheck className="w-3 h-3" />
                  <span>Zaproponuj zmianę SKU</span>
                </button>
              </div>
            }
          >
            <div className="space-y-3">
              <div className="win95-sunken p-3 bg-white grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div>
                  <div className="text-[10px] font-mono text-[#525252]">KALORYCZNOŚĆ</div>
                  <div className="text-sm font-bold font-mono tabular-nums text-[#202020]">
                    {activeProduct.totalKcal} kcal
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-mono text-[#525252]">MASA NETTO</div>
                  <div className="text-sm font-bold font-mono tabular-nums text-[#202020]">
                    {activeProduct.totalWeightG} g
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-mono text-[#525252]">KOSZT BOM (COGS)</div>
                  <div className="text-sm font-bold font-mono tabular-nums text-[#1B365D]">
                    {activeProduct.unitCostPln.toFixed(2)} PLN
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-mono text-[#525252]">KOMPLETNOŚĆ DANYCH</div>
                  <div className="text-sm font-bold font-mono tabular-nums text-[#16803C]">
                    {activeProduct.dataCompleteness}%
                  </div>
                </div>
              </div>

              <div className="win95-sunken p-2.5 bg-[#F8FAFC] flex flex-wrap gap-4 text-xs font-mono tabular-nums">
                <span>Białko: {activeProduct.nutrition.proteinG}g</span>
                <span>Tłuszcze: {activeProduct.nutrition.fatG}g</span>
                <span>Węglowodany: {activeProduct.nutrition.carbsG}g</span>
                <span>Sól: {activeProduct.nutrition.saltG}g</span>
                <span>Trwałość: {activeProduct.shelfLifeMonths} mies.</span>
                <span>MON: {activeProduct.monCompliant ? 'ZGODNY' : 'W TOKU'}</span>
              </div>

              <div className="win95-sunken bg-white">
                <div className="sm:hidden divide-y divide-[#EAEAEA]">
                  {activeProduct.bom.map((b) => (
                    <div key={`mob-${b.sku}`} className="p-2.5 space-y-1.5 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span className="font-mono text-[11px] font-bold text-[#1B365D]">
                          {b.sku}
                        </span>
                        <DataQualityBadge quality={b.dataQuality} />
                      </div>
                      <div className="font-semibold text-[#202020]">{b.name}</div>
                      <div className="grid grid-cols-3 gap-2 font-mono text-[11px] tabular-nums bg-[#F8F8F8] border border-[#E4E4E4] p-1.5 rounded-[2px]">
                        <div>
                          <div className="text-[9px] text-[#525252]">GRAMATURA</div>
                          <div>{b.weightG}g</div>
                        </div>
                        <div>
                          <div className="text-[9px] text-[#525252]">ENERGIA</div>
                          <div>{b.kcal} kcal</div>
                        </div>
                        <div>
                          <div className="text-[9px] text-[#525252]">KOSZT</div>
                          <div className="font-bold">{b.unitCostPln.toFixed(2)} PLN</div>
                        </div>
                      </div>
                      <div className="text-[11px] text-[#404040]">Dostawca: {b.supplier}</div>
                    </div>
                  ))}
                </div>

                <div className="hidden sm:block overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-[#EFEFEF] border-b border-[#B0B0B0] font-mono text-[11px] text-[#404040]">
                        <th className="py-1.5 px-2.5">SKU</th>
                        <th className="py-1.5 px-2.5">Komponent BOM</th>
                        <th className="py-1.5 px-2.5 text-right">Gramatura</th>
                        <th className="py-1.5 px-2.5 text-right">kcal</th>
                        <th className="py-1.5 px-2.5 text-right">Koszt</th>
                        <th className="py-1.5 px-2.5">Dostawca</th>
                        <th className="py-1.5 px-2.5">Jakość danych</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EAEAEA]">
                      {activeProduct.bom.map((b) => (
                        <tr key={b.sku}>
                          <td className="py-1.5 px-2.5 font-mono text-[11px]">{b.sku}</td>
                          <td className="py-1.5 px-2.5 font-medium">{b.name}</td>
                          <td className="py-1.5 px-2.5 text-right font-mono tabular-nums">
                            {b.weightG}g
                          </td>
                          <td className="py-1.5 px-2.5 text-right font-mono tabular-nums">
                            {b.kcal}
                          </td>
                          <td className="py-1.5 px-2.5 text-right font-mono tabular-nums">
                            {b.unitCostPln.toFixed(2)} PLN
                          </td>
                          <td className="py-1.5 px-2.5 text-[#404040]">{b.supplier}</td>
                          <td className="py-1.5 px-2.5">
                            <DataQualityBadge quality={b.dataQuality} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </Win95Window>
        )}
      </div>
    </div>
  );
};

export const FinanceView: React.FC = () => {
  const { products, proposeApproval, setActiveModule, executeCommand } = useCommander();
  const { selectNode } = useErp();
  const { mapped } = useGoogleSheets();
  const livePurchased = mapped?.purchasedProducts ?? [];
  const usingLiveSheets = livePurchased.length > 0;
  const purchased = usingLiveSheets ? livePurchased : AIRTABLE_PURCHASED_PRODUCTS;

  const totalsByCurrency: Record<string, number> = {};
  let unconfirmedCount = 0;
  let missingPriceCount = 0;
  for (const row of purchased) {
    if (row.amount === null || !Number.isFinite(row.amount)) {
      missingPriceCount += 1;
      continue;
    }
    const statusText = String(row.status ?? '');
    if (!usingLiveSheets && statusText && !statusText.toLowerCase().includes('potwierdzona')) {
      unconfirmedCount += 1;
      continue;
    }
    const cur = (row.currency || 'PLN').toUpperCase();
    totalsByCurrency[cur] = (totalsByCurrency[cur] ?? 0) + row.amount;
  }
  const currencyEntries = Object.entries(totalsByCurrency);

  const handleProposePrice = (sku: string, name: string, current: number, suggested: number) => {
    proposeApproval({
      category: 'PRICE_CHANGE',
      title: `Korekta ceny B2B: ${name} (${sku})`,
      targetRecord: `Cennik B2B: ${sku}`,
      proposedChange: `Zmiana ceny hurtowej z ${current.toFixed(2)} PLN na ${suggested.toFixed(2)} PLN`,
      currentValue: `${current.toFixed(2)} PLN`,
      newValue: `${suggested.toFixed(2)} PLN`,
      proposedByAgent: 'CFO_AGENT',
      executionId: 'FINANCE-UI',
      rationale: 'Osiągnięcie docelowej marży minimalnej 30% w kanale hurtowym.',
      sourceData: ['COST_LEDGER (DEMO)', 'BOM Cost Calculation'],
      consequences: 'Aktualizacja cennika B2B po akceptacji Zarządu.',
    });
    setActiveModule('APPROVAL_CENTER');
  };

  return (
    <div className="space-y-3">
      <DemoModeNotice contextLabel="FINANSE — KOSZTY JEDNOSTKOWE, MARŻE I RENTOWNOŚĆ PRODUKTÓW" />

      <Win95Window
        title={`WYDATKI RZECZYWISTE — ${usingLiveSheets ? 'GOOGLE SHEETS NA ŻYWO' : 'EKSPORT AIRTABLE (2026-12-19)'}: ZAKUPIONE PRODUKTY`}
        icon={<Activity className="w-4 h-4" />}
        headerRight={
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => selectNode('04.04')}
              className="win95-btn px-2 py-0.5 text-[11px]"
            >
              Zakupione produkty
            </button>
            <button
              type="button"
              onClick={() => selectNode('14.00')}
              className="win95-btn px-2 py-0.5 text-[11px]"
            >
              DATA CENTER
            </button>
          </div>
        }
      >
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <div className="win95-sunken bg-white px-3 py-2">
            <div className="text-[10px] text-[#505050]">Pozycji w rejestrze</div>
            <div className="font-mono font-bold text-base text-[#000080] tabular-nums">
              {purchased.length}
            </div>
          </div>
          {currencyEntries.map(([cur, sum]) => (
            <div key={cur} className="win95-sunken bg-white px-3 py-2">
              <div className="text-[10px] text-[#505050]">
                {usingLiveSheets ? `Suma wydatków (${cur})` : `Potwierdzone na zrzutach (${cur})`}
              </div>
              <div className="font-mono font-bold text-base text-[#006000] tabular-nums">
                {sum.toFixed(2)} {cur}
              </div>
            </div>
          ))}
          {unconfirmedCount > 0 && (
            <div className="win95-sunken bg-[#FFF8DC] px-3 py-2">
              <div className="text-[10px] text-[#8A5A00]">Do potwierdzenia</div>
              <div className="font-mono font-bold text-base text-[#8A5A00] tabular-nums">
                {unconfirmedCount} poz.
              </div>
            </div>
          )}
          {missingPriceCount > 0 && (
            <div className="win95-sunken bg-[#FBEAEA] px-3 py-2">
              <div className="text-[10px] text-[#900000]">Brak ceny na zrzucie</div>
              <div className="font-mono font-bold text-base text-[#900000] tabular-nums">
                {missingPriceCount} poz.
              </div>
            </div>
          )}
        </div>
        {!usingLiveSheets && (
          <div className="mt-2 text-[10px] text-[#505050]">
            Źródło: rzeczywisty eksport CSV Airtable (MV-ZAK-001..046, zakupy detaliczne historyczne Allegro/Temu; nie wliczono pozycji niepotwierdzonych do sumy). Połącz Google Sheets w DATA CENTER (14.00), aby odświeżyć dane na żywo.
          </div>
        )}
      </Win95Window>

      <Win95Window
        title="ANALIZA RENTOWNOŚCI PORTFELA MILVITA"
        icon={<Activity className="w-4 h-4" />}
        headerRight={
          <button
            onClick={() => executeCommand('Przeanalizuj rentowność MILVITA LIGHT 12H.')}
            className="win95-btn-lime px-2.5 py-0.5 text-[11px]"
          >
            <Play className="w-3 h-3" />
            <span>Uruchom audyt CFO</span>
          </button>
        }
      >
        <div className="win95-sunken bg-white">
          {/* Mobile Finance Cards */}
          <div className="md:hidden divide-y divide-[#EAEAEA]">
            {products.map((p) => {
              const profit = p.wholesalePricePln - p.unitCostPln;
              const lowMargin = p.marginPercent < 28;
              const targetPrice = Math.ceil(p.unitCostPln / 0.68);
              return (
                <div key={`mob-fin-${p.id}`} className="p-3 space-y-2 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-mono text-[11px] font-bold text-[#1B365D]">
                        {p.masterSku}
                      </div>
                      <div className="font-bold text-[#202020]">{p.name}</div>
                    </div>
                    <span
                      className={`px-1.5 py-0.5 border rounded-[2px] font-mono text-[11px] font-bold tabular-nums shrink-0 ${
                        lowMargin
                          ? 'bg-[#FBEAEA] text-[#C83B35] border-[#C83B35]'
                          : 'bg-[#E6F4EA] text-[#16803C] border-[#16803C]'
                      }`}
                    >
                      {p.marginPercent.toFixed(1)}% {lowMargin ? '!' : ''}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 font-mono text-[11px] tabular-nums bg-[#F8F8F8] border border-[#E4E4E4] p-2 rounded-[2px]">
                    <div>
                      <span className="text-[#525252]">BOM: </span>
                      <strong>{p.unitCostPln.toFixed(2)} PLN</strong>
                    </div>
                    <div>
                      <span className="text-[#525252]">B2B: </span>
                      <strong>{p.wholesalePricePln.toFixed(2)} PLN</strong>
                    </div>
                    <div>
                      <span className="text-[#525252]">D2C: </span>
                      <strong>{p.retailPricePln.toFixed(2)} PLN</strong>
                    </div>
                    <div>
                      <span className="text-[#525252]">Zysk B2B: </span>
                      <strong className="text-[#16803C]">{profit.toFixed(2)} PLN</strong>
                    </div>
                  </div>

                  <button
                    onClick={() =>
                      handleProposePrice(
                        p.masterSku,
                        p.name,
                        p.wholesalePricePln,
                        targetPrice
                      )
                    }
                    className="win95-btn w-full py-1.5 text-[11px]"
                  >
                    Zaproponuj cenę ({targetPrice} PLN)
                  </button>
                </div>
              );
            })}
          </div>

          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#EFEFEF] border-b border-[#B0B0B0] font-mono text-[11px] text-[#404040]">
                  <th className="py-2 px-2.5">MASTER SKU</th>
                  <th className="py-2 px-2.5">Produkt</th>
                  <th className="py-2 px-2.5 text-right">Koszt BOM</th>
                  <th className="py-2 px-2.5 text-right">Cena B2B</th>
                  <th className="py-2 px-2.5 text-right">Cena Shopify D2C</th>
                  <th className="py-2 px-2.5 text-right">Marża B2B</th>
                  <th className="py-2 px-2.5 text-right">Zysk / szt. B2B</th>
                  <th className="py-2 px-2.5">Akcja</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAEAEA]">
                {products.map((p) => {
                  const profit = p.wholesalePricePln - p.unitCostPln;
                  const lowMargin = p.marginPercent < 28;
                  const targetPrice = Math.ceil(p.unitCostPln / 0.68);
                  return (
                    <tr key={p.id}>
                      <td className="py-2 px-2.5 font-mono font-bold text-[#1B365D]">
                        {p.masterSku}
                      </td>
                      <td className="py-2 px-2.5 font-semibold">{p.name}</td>
                      <td className="py-2 px-2.5 text-right font-mono tabular-nums">
                        {p.unitCostPln.toFixed(2)} PLN
                      </td>
                      <td className="py-2 px-2.5 text-right font-mono tabular-nums">
                        {p.wholesalePricePln.toFixed(2)} PLN
                      </td>
                      <td className="py-2 px-2.5 text-right font-mono tabular-nums">
                        {p.retailPricePln.toFixed(2)} PLN
                      </td>
                      <td
                        className={`py-2 px-2.5 text-right font-mono font-bold tabular-nums ${
                          lowMargin ? 'text-[#C83B35]' : 'text-[#16803C]'
                        }`}
                      >
                        {p.marginPercent.toFixed(1)}% {lowMargin ? '(OSTRZEŻENIE)' : ''}
                      </td>
                      <td className="py-2 px-2.5 text-right font-mono tabular-nums">
                        {profit.toFixed(2)} PLN
                      </td>
                      <td className="py-2 px-2.5">
                        <button
                          onClick={() =>
                            handleProposePrice(
                              p.masterSku,
                              p.name,
                              p.wholesalePricePln,
                              targetPrice
                            )
                          }
                          className="win95-btn px-2 py-1 text-[11px]"
                        >
                          Zaproponuj cenę ({targetPrice} PLN)
                        </button>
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
