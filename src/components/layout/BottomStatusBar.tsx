import React from 'react';
import { RefreshCw } from 'lucide-react';
import { useCommander } from '../../context/CommanderContext';
import { ConnectionTag } from '../common/StatusBadges';

export const BottomStatusBar: React.FC = () => {
  const { connections, syncNow } = useCommander();

  return (
    <footer className="hidden lg:flex win95-raised px-2 py-1 flex-wrap items-center justify-between gap-2 text-[11px] shrink-0">
      <div className="flex flex-wrap items-center gap-1.5 min-w-0">
        <div className="win95-sunken px-1.5 py-0.5 flex items-center gap-1">
          <span className="font-semibold text-[#404040]">System:</span>
          <ConnectionTag state={connections.system} />
        </div>
        <div className="hidden md:flex win95-sunken px-1.5 py-0.5 items-center gap-1">
          <span className="font-semibold text-[#404040]">Brama API:</span>
          <ConnectionTag state={connections.apiGateway} />
        </div>
        <div className="hidden sm:flex win95-sunken px-1.5 py-0.5 items-center gap-1">
          <span className="font-semibold text-[#404040]">Make:</span>
          <ConnectionTag state={connections.make} />
        </div>
        <div className="hidden sm:flex win95-sunken px-1.5 py-0.5 items-center gap-1">
          <span className="font-semibold text-[#404040]">Airtable:</span>
          <ConnectionTag state={connections.airtable} />
        </div>
        <div className="hidden md:flex win95-sunken px-1.5 py-0.5 items-center gap-1">
          <span className="font-semibold text-[#404040]">Shopify:</span>
          <ConnectionTag state={connections.shopify} />
        </div>
      </div>

      <div className="flex items-center gap-1.5 sm:gap-2 ml-auto shrink-0">
        <div className="win95-sunken px-1.5 sm:px-2 py-0.5 font-mono text-[10px] sm:text-[11px] tabular-nums text-[#202020]">
          <span className="hidden sm:inline">Ostatnia synchr.: </span>
          {connections.lastSync}
        </div>
        <button
          type="button"
          onClick={syncNow}
          className="win95-btn px-2 py-0.5 text-[11px]"
          title="Odśwież migawkę DEMO"
        >
          <RefreshCw className="w-3 h-3" />
          <span className="hidden sm:inline">Odśwież</span>
        </button>
      </div>
    </footer>
  );
};
