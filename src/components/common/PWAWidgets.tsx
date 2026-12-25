import React, { useState } from 'react';
import { Download, WifiOff } from 'lucide-react';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        onClick={install}
        className="win95-btn-lime px-2 xl:px-2.5 py-1 min-h-[34px] sm:min-h-[28px] sm:h-[28px] text-[11px] whitespace-nowrap shrink-0"
        title="Zainstaluj aplikację MILVITA COMMANDER jako PWA"
      >
        <Download className="w-3.5 h-3.5" />
        <span className="hidden xl:inline">Zainstaluj PWA</span>
        <span className="xl:hidden">PWA</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          onClick={() => setShowIOSGuide(true)}
          className="win95-btn px-2 py-1 min-h-[34px] sm:min-h-[28px] sm:h-[28px] text-[11px] whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5" />
          <span className="hidden xl:inline">Instaluj iOS</span>
          <span className="xl:hidden">iOS</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="win95-window w-full max-w-sm">
              <div className="win95-titlebar px-3 py-1.5 flex items-center justify-between">
                <span className="text-xs font-bold">Instalacja PWA — iPhone / iPad</span>
                <button
                  onClick={() => setShowIOSGuide(false)}
                  className="win95-btn px-1.5 py-0.5 text-[10px]"
                >
                  X
                </button>
              </div>
              <div className="p-4 text-xs text-[#202020] space-y-2">
                <p>1. Naciśnij ikonę Udostępnij na pasku przeglądarki Safari.</p>
                <p>2. Wybierz opcję „Dodaj do ekranu początkowego”.</p>
                <div className="pt-2 flex justify-end">
                  <button
                    onClick={() => setShowIOSGuide(false)}
                    className="win95-btn-primary px-4 py-1.5 text-xs"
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
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="fixed bottom-16 lg:bottom-10 inset-x-2 sm:inset-x-auto sm:right-4 z-50 win95-window px-3 py-2 flex items-center gap-2 bg-[#FDF5E6] border-[#D99B20]">
      <WifiOff className="w-4 h-4 text-[#C83B35] shrink-0" />
      <span className="text-xs font-semibold text-[#202020]">
        Tryb offline — aplikacja działa na danych lokalnych.
      </span>
    </div>
  );
};
