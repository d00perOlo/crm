import React, { useEffect, useState } from 'react';
import {
  Bell,
  CheckSquare,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  User,
  X,
} from 'lucide-react';
import { useCommander } from '../../context/CommanderContext';
import { useNavigation } from '../../hooks/useNavigation';
import type { ModuleId } from '../../types/milvita';
import { PL_ROLE_LABELS } from '../../utils/labelsPl';
import { AnimatedNumber } from '../common/AnimatedNumber';
import { PWAInstallButton } from '../common/PWAWidgets';
import { ConnectionTag } from '../common/StatusBadges';
import { Breadcrumbs } from '../navigation/Breadcrumbs';
import { PdfExportToolbarControl } from '../navigation/PdfExportToolbarControl';

interface TopSystemBarProps {
  onToggleMobileNav: () => void;
  mobileNavOpen: boolean;
  onOpenCommandPalette: () => void;
}

export const TopSystemBar: React.FC<TopSystemBarProps> = ({
  onToggleMobileNav,
  mobileNavOpen,
  onOpenCommandPalette,
}) => {
  const {
    connections,
    approvals,
    globalSearch,
    setGlobalSearch,
    notifications,
    markAllNotificationsRead,
    knowledgeUser,
  } = useCommander();

  const { sidebarCollapsed, toggleSidebarCollapsed, navigateToModule } = useNavigation();

  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [pdfCloseSignal, setPdfCloseSignal] = useState(0);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setNotifOpen(false);
        setProfileOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const pendingApprovalsCount = approvals.filter((a) => a.status === 'PENDING').length;
  const unreadCount = notifications.filter((n) => !n.read).length;

  const navigateFromNotif = (mod?: ModuleId) => {
    if (mod) navigateToModule(mod);
    setNotifOpen(false);
  };

  return (
    <header className="win95-raised px-2 sm:px-3 py-1 flex items-center justify-between gap-2 sm:gap-3 shrink-0 z-30 relative">
      {/* Left: Collapse Toggle + Logo MILVITA + COMMANDER + Breadcrumbs */}
      <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
        {/* Mobile drawer button (< 1024px) */}
        <button
          type="button"
          onClick={onToggleMobileNav}
          className="lg:hidden win95-btn p-1.5 min-h-[34px] min-w-[34px] shrink-0"
          aria-label={mobileNavOpen ? 'Zamknij menu nawigacji' : 'Otwórz menu nawigacji'}
          aria-expanded={mobileNavOpen}
        >
          {mobileNavOpen ? (
            <X className="w-4 h-4" aria-hidden="true" />
          ) : (
            <Menu className="w-4 h-4" aria-hidden="true" />
          )}
        </button>

        {/* Desktop sidebar collapse button (>= 1024px) */}
        <button
          type="button"
          onClick={toggleSidebarCollapsed}
          className="hidden lg:inline-flex win95-btn p-1.5 shrink-0"
          aria-label={sidebarCollapsed ? 'Rozwiń menu boczne' : 'Zwiń menu boczne'}
          aria-expanded={!sidebarCollapsed}
          title={sidebarCollapsed ? 'Rozwiń menu boczne' : 'Zwiń menu boczne'}
        >
          {sidebarCollapsed ? (
            <PanelLeftOpen className="w-3.5 h-3.5 text-[#1B365D]" aria-hidden="true" />
          ) : (
            <PanelLeftClose className="w-3.5 h-3.5 text-[#1B365D]" aria-hidden="true" />
          )}
        </button>

        {/* Logo MILVITA + COMMANDER */}
        <button
          type="button"
          onClick={() => navigateToModule('OVERVIEW')}
          className="flex items-center gap-1.5 sm:gap-2 text-left whitespace-nowrap shrink-0 cursor-pointer"
          title="Przejdź do Pulpitu głównego"
        >
          <div className="w-6 h-6 bg-[#1B365D] border border-[#0C1B33] flex items-center justify-center rounded-[2px] shrink-0">
            <span className="text-[#84CC16] font-mono font-bold text-xs">M</span>
          </div>
          <div className="flex items-baseline gap-1 sm:gap-1.5">
            <span className="text-xs sm:text-[13px] font-bold tracking-wide text-[#1B365D]">
              MILVITA
            </span>
            <span className="hidden min-[380px]:inline text-[11px] sm:text-[13px] font-semibold tracking-wide text-[#202020]">
              COMMANDER
            </span>
          </div>
        </button>

        {/* Breadcrumbs on desktop */}
        <div className="hidden lg:flex items-center min-w-0 flex-1 pl-2 ml-1 border-l border-[#B8B8B8]">
          <Breadcrumbs />
        </div>
      </div>

      {/* Right: Global Search, Notification Center, Pending Approvals, Environment Status, User Profile */}
      <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
        {/* Global Search (Desktop compact input -> opens Ctrl+K palette) */}
        <div className="hidden md:block w-36 lg:w-44 xl:w-64">
          <div className="win95-sunken bg-white h-[28px] flex items-center px-2 gap-1.5">
            <Search className="w-3.5 h-3.5 text-[#525252] shrink-0" aria-hidden="true" />
            <input
              type="text"
              value={globalSearch}
              onClick={onOpenCommandPalette}
              onChange={(e) => {
                setGlobalSearch(e.target.value);
                onOpenCommandPalette();
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  onOpenCommandPalette();
                }
              }}
              placeholder="Szukaj modułu..."
              aria-label="Wyszukiwarka globalna Ctrl+K"
              className="w-full min-w-0 bg-transparent text-xs text-[#202020] placeholder-[#707070] focus:outline-none cursor-pointer"
            />
            <kbd className="hidden xl:inline-block px-1 py-0.5 bg-[#E8E8E8] border border-[#B8B8B8] rounded-[2px] text-[9px] font-mono text-[#404040] shrink-0">
              Ctrl+K
            </kbd>
          </div>
        </div>

        {/* Mobile Global Search Button */}
        <button
          type="button"
          onClick={onOpenCommandPalette}
          className="md:hidden win95-btn p-1.5 min-h-[34px] min-w-[34px] shrink-0"
          aria-label="Wyszukiwarka globalna"
          title="Wyszukiwarka globalna (Ctrl+K)"
        >
          <Search className="w-3.5 h-3.5" aria-hidden="true" />
        </button>

        {/* Direct PDF Export of active or chosen module */}
        <PdfExportToolbarControl
          closeSignal={pdfCloseSignal}
          onBeforeOpen={() => {
            setNotifOpen(false);
            setProfileOpen(false);
          }}
        />

        {/* Notifications Dropdown */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setNotifOpen((v) => !v);
              setProfileOpen(false);
              setPdfCloseSignal((c) => c + 1);
            }}
            className="win95-btn px-2 py-1 min-h-[34px] sm:min-h-[28px] sm:h-[28px] text-[11px] whitespace-nowrap shrink-0"
            aria-label={`Centrum powiadomień (${unreadCount} nieprzeczytanych)`}
            aria-expanded={notifOpen}
            title="Centrum powiadomień"
          >
            <Bell className="w-3.5 h-3.5 text-[#1B365D]" aria-hidden="true" />
            {unreadCount > 0 && (
              <span className="px-1 bg-[#C83B35] text-white font-mono text-[10px] font-bold rounded-[2px] tabular-nums">
                <AnimatedNumber value={unreadCount} />
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="fixed inset-x-2 top-[46px] sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-1 sm:w-80 win95-window z-50">
              <div className="win95-titlebar px-2.5 py-1 flex items-center justify-between">
                <span className="text-xs font-bold">Powiadomienia ({notifications.length})</span>
                <button
                  type="button"
                  onClick={markAllNotificationsRead}
                  className="text-[10px] underline hover:text-[#84CC16] cursor-pointer"
                >
                  Oznacz przeczytane
                </button>
              </div>
              <div className="max-h-[min(18rem,calc(100dvh-7rem))] overflow-y-auto divide-y divide-[#D0D0D0] bg-white">
                {notifications.map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => navigateFromNotif(n.targetModule)}
                    className={`w-full text-left p-2.5 hover:bg-[#F2F5F8] transition-colors cursor-pointer ${
                      n.read ? 'opacity-75' : 'bg-[#FFFDF5]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#202020] truncate">{n.title}</span>
                      <span className="text-[10px] font-mono text-[#525252] shrink-0">
                        {n.timestamp}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#404040] mt-0.5">{n.message}</p>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Pending Approvals Counter */}
        <button
          type="button"
          onClick={() => navigateToModule('APPROVAL_CENTER')}
          className="win95-btn px-2 py-1 min-h-[34px] sm:min-h-[28px] sm:h-[28px] text-[11px] whitespace-nowrap shrink-0"
          title="Oczekujące akceptacje zarządcze"
          aria-label={`Oczekujące akceptacje: ${pendingApprovalsCount}`}
        >
          <CheckSquare className="w-3.5 h-3.5 text-[#1B365D]" aria-hidden="true" />
          <span className="hidden xl:inline">Akceptacje:</span>
          <span
            className={`px-1 rounded-[2px] font-mono text-[10px] font-bold tabular-nums ${
              pendingApprovalsCount > 0
                ? 'bg-[#D99B20] text-white'
                : 'bg-[#DCDCDC] text-[#404040]'
            }`}
          >
            <AnimatedNumber value={pendingApprovalsCount} />
          </span>
        </button>

        {/* Environment Status (DEMO / TEST / LIVE) */}
        <div className="hidden sm:flex items-center shrink-0">
          <ConnectionTag state={connections.system} />
        </div>

        <PWAInstallButton />

        {/* Operator Profile */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setProfileOpen((v) => !v);
              setNotifOpen(false);
              setPdfCloseSignal((c) => c + 1);
            }}
            aria-expanded={profileOpen}
            aria-label="Profil użytkownika"
            className="win95-btn px-2 py-1 min-h-[34px] sm:min-h-[28px] sm:h-[28px] text-[11px] whitespace-nowrap shrink-0"
          >
            <User className="w-3.5 h-3.5 text-[#1B365D]" aria-hidden="true" />
            <span className="hidden xl:inline">
              {knowledgeUser ? knowledgeUser.username : 'Operator'}
            </span>
          </button>

          {profileOpen && (
            <div className="fixed inset-x-2 top-[46px] sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-1 sm:w-64 win95-window z-50 p-2.5 text-xs space-y-2">
              <div className="font-bold text-[#202020]">Operator Zarządu MILVITA</div>
              <div className="text-[11px] text-[#525252] font-mono break-words">
                Sesja:{' '}
                {knowledgeUser
                  ? `${knowledgeUser.username} (${PL_ROLE_LABELS[knowledgeUser.role]})`
                  : 'TRYB DEMO'}
              </div>
              <div className="border-t border-[#C0C0C0] pt-2 flex flex-wrap justify-between items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    navigateToModule('KNOWLEDGE_CENTER');
                    setProfileOpen(false);
                  }}
                  className="win95-btn px-2 py-1 text-[11px]"
                >
                  Centrum Wiedzy
                </button>
                <button
                  type="button"
                  onClick={() => {
                    navigateToModule('SETTINGS');
                    setProfileOpen(false);
                  }}
                  className="win95-btn px-2 py-1 text-[11px]"
                >
                  Ustawienia
                </button>
                <button
                  type="button"
                  onClick={() => setProfileOpen(false)}
                  className="win95-btn px-2 py-1 text-[11px]"
                >
                  Zamknij
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
