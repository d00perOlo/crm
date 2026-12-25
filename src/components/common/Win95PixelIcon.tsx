import React, { useState } from 'react';
import {
  Activity,
  Bell,
  BookOpen,
  Bot,
  Briefcase,
  Calculator,
  Calendar,
  CheckSquare,
  Clock,
  Cpu,
  FileSearch,
  FileText,
  Folder,
  FolderOpen,
  Globe,
  HardDrive,
  Mail,
  MessageSquare,
  Monitor,
  Network,
  Phone,
  ScanLine,
  Settings,
  TerminalSquare,
  Trash2,
} from 'lucide-react';
import { AgentId } from '../../types/milvita';

export type Win95IconName =
  | 'workstation'
  | 'network_pcs'
  | 'calculator'
  | 'doc_search'
  | 'doc_chart'
  | 'notepad_lines'
  | 'notepad_blue'
  | 'clock'
  | 'megaphone'
  | 'briefcase'
  | 'folder_open'
  | 'folder_tools'
  | 'folder'
  | 'floppy_drive'
  | 'scanner_drive'
  | 'cd_drive'
  | 'cd_media'
  | 'globe'
  | 'win95_window'
  | 'window_plug'
  | 'phone'
  | 'inbox_globe'
  | 'chat_bubble'
  | 'calendar_12'
  | 'envelope_grid'
  | 'gear_box'
  | 'recycle_empty';

export function getAgentPixelIconName(agentId: AgentId): Win95IconName {
  switch (agentId) {
    case 'PRODUCT_AGENT':
      return 'folder_open';
    case 'CFO_AGENT':
      return 'calculator';
    case 'SUPPLIER_AGENT':
      return 'briefcase';
    case 'COMPLIANCE_AGENT':
      return 'doc_search';
    case 'MARKET_AGENT':
      return 'globe';
    case 'SALES_AGENT':
      return 'inbox_globe';
    case 'PZP_MON_AGENT':
      return 'phone';
    case 'AUDITOR_AGENT':
      return 'gear_box';
    default:
      return 'network_pcs';
  }
}

interface Win95PixelIconProps {
  name: Win95IconName;
  size?: number;
  className?: string;
  alt?: string;
}

function renderLucideFallback(name: Win95IconName, size: number, className: string) {
  const style = { width: size, height: size };
  const cls = `shrink-0 ${className}`;
  switch (name) {
    case 'workstation':
      return <Monitor style={style} className={cls} />;
    case 'network_pcs':
      return <Network style={style} className={cls} />;
    case 'calculator':
      return <Calculator style={style} className={cls} />;
    case 'doc_search':
      return <FileSearch style={style} className={cls} />;
    case 'doc_chart':
      return <FileText style={style} className={cls} />;
    case 'notepad_lines':
    case 'notepad_blue':
      return <BookOpen style={style} className={cls} />;
    case 'clock':
      return <Clock style={style} className={cls} />;
    case 'megaphone':
      return <Bell style={style} className={cls} />;
    case 'briefcase':
      return <Briefcase style={style} className={cls} />;
    case 'folder_open':
      return <FolderOpen style={style} className={cls} />;
    case 'folder_tools':
      return <Settings style={style} className={cls} />;
    case 'folder':
      return <Folder style={style} className={cls} />;
    case 'floppy_drive':
    case 'cd_drive':
      return <HardDrive style={style} className={cls} />;
    case 'scanner_drive':
      return <ScanLine style={style} className={cls} />;
    case 'cd_media':
      return <Activity style={style} className={cls} />;
    case 'globe':
      return <Globe style={style} className={cls} />;
    case 'win95_window':
      return <TerminalSquare style={style} className={cls} />;
    case 'window_plug':
      return <Cpu style={style} className={cls} />;
    case 'phone':
      return <Phone style={style} className={cls} />;
    case 'inbox_globe':
    case 'envelope_grid':
      return <Mail style={style} className={cls} />;
    case 'chat_bubble':
      return <MessageSquare style={style} className={cls} />;
    case 'calendar_12':
      return <Calendar style={style} className={cls} />;
    case 'gear_box':
      return <Bot style={style} className={cls} />;
    case 'recycle_empty':
      return <Trash2 style={style} className={cls} />;
    default:
      return <CheckSquare style={style} className={cls} />;
  }
}

export const Win95PixelIcon: React.FC<Win95PixelIconProps> = ({
  name,
  size = 18,
  className = '',
  alt = '',
}) => {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return renderLucideFallback(name, size, className);
  }

  return (
    <img
      src={`/assets/icons95/${name}.png`}
      width={size}
      height={size}
      alt={alt}
      aria-hidden={alt === ''}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`pixelated inline-block shrink-0 object-contain select-none ${className}`}
      style={{ width: size, height: size }}
    />
  );
};

interface IconTileProps {
  name: Win95IconName;
  size?: number;
  active?: boolean;
  className?: string;
}

export const IconTile: React.FC<IconTileProps> = ({
  name,
  size = 14,
  active = false,
  className = '',
}) => (
  <span
    className={`inline-flex items-center justify-center w-6 h-6 rounded-[2px] border shrink-0 ${
      active
        ? 'bg-[#25487A] border-[#4A74B0]'
        : 'bg-[#F4F4F4] border-[#C8C8C8]'
    } ${className}`}
  >
    <Win95PixelIcon name={name} size={size} />
  </span>
);

