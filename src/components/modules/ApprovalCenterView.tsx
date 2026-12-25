import React, { useState } from 'react';
import { AlertOctagon, Check, CheckSquare, X } from 'lucide-react';
import { useCommander } from '../../context/CommanderContext';
import { ApprovalRequest } from '../../types/milvita';
import { DemoModeNotice } from '../common/StatusBadges';
import { Win95Window } from '../common/Win95Window';
import { PL_APPROVAL_STATUS_LABELS } from '../../utils/labelsPl';

const CATEGORY_LABELS: Record<ApprovalRequest['category'], string> = {
  MASTER_SKU_CHANGE: 'Zmiana MASTER SKU',
  PRICE_CHANGE: 'Zmiana ceny',
  PURCHASE_ORDER: 'Zamówienie zakupowe',
  PRODUCT_PUBLISH: 'Publikacja produktu',
  SHOPIFY_UPDATE: 'Zmiana danych Shopify',
  AIRTABLE_CRITICAL: 'Krytyczna zmiana Airtable',
  TENDER_SUBMISSION: 'Złożenie oferty przetargowej',
  COMPLIANCE_DECLARATION: 'Deklaracja zgodności',
};

export const ApprovalCenterView: React.FC = () => {
  const { approvals, decideApproval, agents } = useCommander();
  const [filter, setFilter] = useState<'PENDING' | 'APPROVED' | 'REJECTED' | 'ALL'>('PENDING');
  const [notes, setNotes] = useState<Record<string, string>>({});

  const filtered = approvals.filter((a) => (filter === 'ALL' ? true : a.status === filter));
  const counts = {
    PENDING: approvals.filter((a) => a.status === 'PENDING').length,
    APPROVED: approvals.filter((a) => a.status === 'APPROVED').length,
    REJECTED: approvals.filter((a) => a.status === 'REJECTED').length,
    ALL: approvals.length,
  };
  const pendingCount = counts.PENDING;

  const TAB_LABELS: Record<'PENDING' | 'APPROVED' | 'REJECTED' | 'ALL', string> = {
    PENDING: PL_APPROVAL_STATUS_LABELS.PENDING,
    APPROVED: PL_APPROVAL_STATUS_LABELS.APPROVED,
    REJECTED: PL_APPROVAL_STATUS_LABELS.REJECTED,
    ALL: 'WSZYSTKIE',
  };

  return (
    <div className="space-y-3">
      <DemoModeNotice contextLabel="CENTRUM AKCEPTACJI — KRYTYCZNE OPERACJE WYMAGAJĄCE RĘCZNEJ AKCEPTACJI" />

      <Win95Window
        title="CENTRUM AKCEPTACJI — KOLEJKA ZATWIERDZANIA OPERACJI"
        subtitle={`Oczekujące decyzje: ${pendingCount}`}
        icon={<CheckSquare className="w-4 h-4" />}
        headerRight={
          <div className="flex flex-wrap items-center gap-1">
            {(['PENDING', 'APPROVED', 'REJECTED', 'ALL'] as const).map((tab) => (
              <button
                key={tab}
                onClick={() => setFilter(tab)}
                className={`px-2 py-0.5 text-[10px] font-mono font-bold rounded-[2px] border ${
                  filter === tab
                    ? 'bg-[#84CC16] text-[#172604] border-[#3F6212]'
                    : 'bg-[#E4E4E4] text-[#202020] border-[#808080]'
                }`}
              >
                {TAB_LABELS[tab]} ({counts[tab]})
              </button>
            ))}
          </div>
        }
      >
        <div className="mb-3 win95-sunken p-2.5 bg-[#FFFDF5] flex items-center gap-2 text-xs text-[#202020]">
          <AlertOctagon className="w-4 h-4 text-[#D99B20] shrink-0" />
          <span>
            Polityka bezpieczeństwa MILVITA: żadne zmiany MASTER SKU, cen, zakupów, ofert MON ani publikacji Shopify nie są wykonywane automatycznie bez akceptacji operatora.
          </span>
        </div>

        {filtered.length === 0 ? (
          <div className="win95-sunken p-8 bg-white text-center text-xs text-[#525252]">
            Brak wniosków w wybranej kategorii ({TAB_LABELS[filter]}).
          </div>
        ) : (
          <div className="space-y-3">
            {filtered.map((item) => {
              const proposer = agents.find((a) => a.id === item.proposedByAgent);
              return (
                <article key={item.id} className="win95-raised bg-[#F4F4F4] p-3 space-y-2.5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
                        <span className="font-bold text-[#1B365D]">{item.id}</span>
                        <span>·</span>
                        <span className="font-semibold text-[#202020]">
                          {CATEGORY_LABELS[item.category]}
                        </span>
                        <span>·</span>
                        <span className="text-[#525252]">{item.createdAt}</span>
                      </div>
                      <h3 className="text-sm font-bold text-[#202020] mt-0.5">{item.title}</h3>
                    </div>

                    <span
                      className={`px-2 py-0.5 text-[11px] font-mono font-bold rounded-[2px] border ${
                        item.status === 'PENDING'
                          ? 'bg-[#FDF5E6] text-[#946300] border-[#D99B20]'
                          : item.status === 'APPROVED'
                          ? 'bg-[#E6F4EA] text-[#16803C] border-[#16803C]'
                          : 'bg-[#FBEAEA] text-[#C83B35] border-[#C83B35]'
                      }`}
                    >
                      {PL_APPROVAL_STATUS_LABELS[item.status]}
                    </span>
                  </div>

                  <div className="win95-sunken p-2.5 bg-white grid grid-cols-1 lg:grid-cols-2 gap-3 text-xs">
                    <div className="space-y-1.5">
                      <div>
                        <span className="font-bold text-[#404040]">Obiekt docelowy: </span>
                        <span className="font-mono text-[#202020]">{item.targetRecord}</span>
                      </div>
                      <div>
                        <span className="font-bold text-[#404040]">Proponowana zmiana: </span>
                        <span className="text-[#202020]">{item.proposedChange}</span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                        <div className="p-2 bg-[#F8F8F8] border border-[#D4D4D4] rounded-[2px]">
                          <div className="text-[10px] font-mono text-[#525252]">STAN OBECNY</div>
                          <div className="font-mono font-semibold text-[#202020] mt-0.5">
                            {item.currentValue}
                          </div>
                        </div>
                        <div className="p-2 bg-[#F3FAF4] border border-[#16803C] rounded-[2px]">
                          <div className="text-[10px] font-mono text-[#16803C]">PROPOZYCJA</div>
                          <div className="font-mono font-semibold text-[#202020] mt-0.5">
                            {item.newValue}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div>
                        <span className="font-bold text-[#404040]">Propozycja wygenerowana przez: </span>
                        <span className="font-mono font-semibold text-[#1B365D]">
                          {proposer?.name || item.proposedByAgent} ({item.executionId})
                        </span>
                      </div>
                      <div>
                        <span className="font-bold text-[#404040]">Uzasadnienie: </span>
                        <span>{item.rationale}</span>
                      </div>
                      <div>
                        <span className="font-bold text-[#404040]">Dane źródłowe: </span>
                        <span className="font-mono text-[11px]">{item.sourceData.join(' · ')}</span>
                      </div>
                      <div className="p-1.5 bg-[#FDF5E6] border border-[#D99B20] rounded-[2px]">
                        <span className="font-bold text-[#946300]">Potencjalne konsekwencje: </span>
                        <span>{item.consequences}</span>
                      </div>
                    </div>
                  </div>

                  {item.status === 'PENDING' ? (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1">
                      <input
                        type="text"
                        value={notes[item.id] || ''}
                        onChange={(e) =>
                          setNotes((prev) => ({ ...prev, [item.id]: e.target.value }))
                        }
                        placeholder="Opcjonalna notatka do decyzji operatora..."
                        className="win95-sunken px-2.5 py-1.5 text-xs w-full sm:flex-1 min-w-0"
                      />
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          onClick={() => {
                            decideApproval(item.id, 'REJECTED', notes[item.id]);
                            setNotes((prev) => ({ ...prev, [item.id]: '' }));
                          }}
                          className="win95-btn flex-1 sm:flex-initial px-3.5 py-2 sm:py-1.5 text-xs text-[#C83B35]"
                        >
                          <X className="w-3.5 h-3.5" />
                          <span>ODRZUĆ</span>
                        </button>
                        <button
                          onClick={() => {
                            decideApproval(item.id, 'APPROVED', notes[item.id]);
                            setNotes((prev) => ({ ...prev, [item.id]: '' }));
                          }}
                          className="win95-btn-lime flex-1 sm:flex-initial px-4 py-2 sm:py-1.5 text-xs"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>ZATWIERDŹ</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="text-[11px] font-mono text-[#525252] flex flex-wrap justify-between gap-2">
                      <span>
                        Decyzja: {item.decidedBy} ({item.decidedAt})
                      </span>
                      {item.decisionNote && <span>Notatka: {item.decisionNote}</span>}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </Win95Window>
    </div>
  );
};
