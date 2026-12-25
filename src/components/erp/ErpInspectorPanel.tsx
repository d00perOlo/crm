import React from 'react';
import { X } from 'lucide-react';
import { useErp } from '../../context/ErpContext';

export const ErpInspectorPanel: React.FC = () => {
  const { inspectorOpen, setInspectorOpen, inspectorRecord, activeNode, activeSectionLabel } =
    useErp();

  if (!inspectorOpen) return null;

  return (
    <aside className="hidden md:flex flex-col w-[240px] xl:w-[260px] shrink-0 h-full p-1 pl-0 bg-[#C0C0C0]">
      <div className="h-full flex flex-col win95-sunken bg-[#FFFFFF]">
        <div className="bg-[#C0C0C0] border-b border-[#808080] px-1.5 py-1 flex items-center justify-between gap-1 shrink-0">
          <span className="text-[11px] font-bold text-black truncate">SZCZEGÓŁY REKORDU</span>
          <button
            type="button"
            onClick={() => setInspectorOpen(false)}
            className="win95-btn px-1 py-0.5 text-[10px]"
            aria-label="Zwiń panel szczegółów"
            title="Zwiń panel szczegółów"
          >
            <X className="w-3 h-3" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-2 text-[11px]">
          {!inspectorRecord ? (
            <div className="space-y-1.5 text-[#404040]">
              <div className="font-bold text-black">{activeNode.code} {activeNode.label}</div>
              <div>Sekcja: {activeSectionLabel}</div>
              <div className="border-t border-[#D4D4D4] pt-1.5">
                Zaznacz rekord w tabeli lub na liście, aby wyświetlić podgląd parametrów i szybkie akcje.
              </div>
            </div>
          ) : (
            <>
              <div className="border-b border-[#808080] pb-1.5">
                <div className="font-mono text-[10px] text-[#008080] font-bold">
                  {inspectorRecord.kind} · {inspectorRecord.id}
                </div>
                <div className="font-bold text-[12px] text-black leading-snug mt-0.5">
                  {inspectorRecord.title}
                </div>
                {inspectorRecord.subtitle && (
                  <div className="text-[#404040] mt-0.5">{inspectorRecord.subtitle}</div>
                )}
                {inspectorRecord.status && (
                  <div className="mt-1 inline-block px-1.5 py-0.5 bg-[#EFEFEF] border border-[#808080] font-mono text-[10px] font-bold">
                    {inspectorRecord.status}
                  </div>
                )}
              </div>

              <div className="space-y-1">
                {inspectorRecord.fields.map((f, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-1 gap-0 border-b border-[#EFEFEF] pb-1"
                  >
                    <span className="text-[10px] text-[#606060] uppercase">{f.label}</span>
                    <span className="font-mono text-[11px] text-black break-words">
                      {f.value || '[TBD]'}
                    </span>
                  </div>
                ))}
              </div>

              {inspectorRecord.actionLabel && inspectorRecord.onAction && (
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={inspectorRecord.onAction}
                    className="win95-btn-primary w-full py-1 text-[11px]"
                  >
                    {inspectorRecord.actionLabel}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </aside>
  );
};
