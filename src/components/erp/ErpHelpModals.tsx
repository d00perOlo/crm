import React from 'react';
import { X } from 'lucide-react';
import { useErp } from '../../context/ErpContext';

const SHORTCUTS = [
  { key: 'Ctrl+K', desc: 'Otwórz wyszukiwarkę globalną' },
  { key: 'Ctrl+F', desc: 'Szukaj w aktywnej tabeli lub module' },
  { key: 'Ctrl+S', desc: 'Zapisz zmiany / snapshot wersji' },
  { key: 'Ctrl+D', desc: 'Duplikuj zaznaczony rekord' },
  { key: 'Ctrl+Z', desc: 'Cofnij ostatnią operację ERP' },
  { key: 'Insert', desc: 'Dodaj nowy rekord (gdy moduł wspiera)' },
  { key: 'F2', desc: 'Edytuj zaznaczony rekord' },
  { key: 'F5', desc: 'Odśwież dane aktywnego modułu' },
  { key: 'Delete', desc: 'Archiwizuj / usuń zaznaczony rekord' },
  { key: 'Enter', desc: 'Otwórz zaznaczony rekord / wynik wyszukiwania' },
  { key: 'Esc', desc: 'Zamknij okno dialogowe / menu' },
];

export const ErpHelpModals: React.FC = () => {
  const {
    shortcutsModalOpen,
    setShortcutsModalOpen,
    aboutModalOpen,
    setAboutModalOpen,
  } = useErp();

  return (
    <>
      {shortcutsModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-3"
          role="dialog"
          aria-modal="true"
          onClick={() => setShortcutsModalOpen(false)}
        >
          <div
            className="win95-window bg-[#C0C0C0] w-full max-w-[460px]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="win95-titlebar px-2 py-1 flex items-center justify-between">
              <span className="text-[12px] font-bold">Skróty klawiaturowe</span>
              <button
                type="button"
                onClick={() => setShortcutsModalOpen(false)}
                className="win95-btn px-1.5 py-0 text-[11px]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="p-2.5 space-y-2 text-[11px]">
              <div className="win95-sunken bg-white overflow-hidden">
                <table className="erp-table w-full text-[11px]">
                  <thead>
                    <tr>
                      <th className="text-left w-[100px]">Skrót</th>
                      <th className="text-left">Działanie</th>
                    </tr>
                  </thead>
                  <tbody>
                    {SHORTCUTS.map((s) => (
                      <tr key={s.key}>
                        <td className="font-mono font-bold text-[#000080]">{s.key}</td>
                        <td>{s.desc}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setShortcutsModalOpen(false)}
                  className="win95-btn-primary px-4 py-1"
                >
                  OK
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {aboutModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-3"
          role="dialog"
          aria-modal="true"
          onClick={() => setAboutModalOpen(false)}
        >
          <div
            className="win95-window bg-[#C0C0C0] w-full max-w-[440px]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="win95-titlebar px-2 py-1 flex items-center justify-between">
              <span className="text-[12px] font-bold">O systemie MILVITA COMMANDER</span>
              <button
                type="button"
                onClick={() => setAboutModalOpen(false)}
                className="win95-btn px-1.5 py-0 text-[11px]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="p-3 space-y-2.5 text-[11px]">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-[#008080] border-2 border-white flex items-center justify-center text-white font-bold text-[20px] shrink-0">
                  M
                </div>
                <div>
                  <div className="text-[14px] font-bold text-[#000080]">MILVITA COMMANDER</div>
                  <div className="font-mono text-[#404040]">Wersja 2.0 (System ERP — Windows 95 Classic)</div>
                </div>
              </div>
              <div className="win95-sunken bg-white p-2 space-y-1">
                <div>Centralny system zarządzania produktem, recepturami Ration Lab, zakupami MOQ, produkcją, finansami, zgodnością i dokumentacją firmy MILVITA.</div>
                <div>Baza robocza: <strong>localStorage</strong> (migracje SQL Supabase gotowe w <code>supabase/migrations/</code>).</div>
                <div>Zachowane moduły: Centrum Wiedzy (RBAC), Raporty PDF ze znakiem wodnym, Harmonogram Gantt, Orkiestrator AI, PWA.</div>
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setAboutModalOpen(false)}
                  className="win95-btn-primary px-4 py-1"
                >
                  Zamknij
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
