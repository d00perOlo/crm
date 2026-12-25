import React from 'react';
import {
  AlertTriangle,
  Calculator,
  CheckCircle2,
  CircleHelp,
  Clock,
  Cpu,
  Database,
  FileWarning,
  Info,
  Loader2,
  PauseCircle,
  Send,
  ShieldAlert,
  Wifi,
  WifiOff,
  XCircle,
} from 'lucide-react';
import {
  AgentRuntimeStatus,
  ConnectionState,
  DataQualityTag,
  ExecutionStatus,
} from '../../types/milvita';
import {
  PL_AGENT_STATUS_LABELS,
  PL_CONNECTION_LABELS,
  PL_DATA_QUALITY_LABELS,
  PL_EXECUTION_STATUS_LABELS,
} from '../../utils/labelsPl';

export const ConnectionTag: React.FC<{ state: ConnectionState; label?: string }> = ({
  state,
  label,
}) => {
  const styles: Record<ConnectionState, { cls: string; icon: React.ReactNode }> = {
    ONLINE: {
      cls: 'bg-[#E6F4EA] text-[#16803C] border-[#16803C]',
      icon: <Wifi className="w-3 h-3 shrink-0" />,
    },
    DEMO: {
      cls: 'bg-[#EBF3FA] text-[#235789] border-[#3478B8]',
      icon: <Database className="w-3 h-3 shrink-0" />,
    },
    OFFLINE: {
      cls: 'bg-[#EFEFEF] text-[#525252] border-[#808080]',
      icon: <WifiOff className="w-3 h-3 shrink-0" />,
    },
    ERROR: {
      cls: 'bg-[#FBEAEA] text-[#C83B35] border-[#C83B35]',
      icon: <XCircle className="w-3 h-3 shrink-0" />,
    },
    UNKNOWN: {
      cls: 'bg-[#FDF5E6] text-[#9A6700] border-[#D99B20]',
      icon: <CircleHelp className="w-3 h-3 shrink-0" />,
    },
  };

  const cfg = styles[state];
  return (
    <span
      className={`inline-flex items-center gap-1 px-1.5 py-0.5 text-[11px] font-mono font-semibold border rounded-[2px] whitespace-nowrap shrink-0 ${cfg.cls}`}
    >
      {cfg.icon}
      {label ? <span>{label}:</span> : null}
      <span>{PL_CONNECTION_LABELS[state]}</span>
    </span>
  );
};

export const AgentStatusBadge: React.FC<{ status: AgentRuntimeStatus }> = ({ status }) => {
  const map: Record<
    AgentRuntimeStatus,
    { cls: string; icon: React.ReactNode; pulseLed?: boolean; ledColor?: string }
  > = {
    WORKING: {
      cls: 'bg-[#EBF3FA] text-[#1B365D] border-[#3478B8]',
      icon: <Cpu className="w-3 h-3 shrink-0 text-[#235789]" />,
      pulseLed: true,
      ledColor: 'bg-[#16803C]',
    },
    DISPATCHED: {
      cls: 'bg-[#EBF3FA] text-[#235789] border-[#3478B8]',
      icon: <Send className="w-3 h-3 shrink-0" />,
      pulseLed: true,
      ledColor: 'bg-[#3478B8]',
    },
    WAITING_DATA: {
      cls: 'bg-[#FDF5E6] text-[#946300] border-[#D99B20]',
      icon: <Clock className="w-3 h-3 shrink-0" />,
      pulseLed: true,
      ledColor: 'bg-[#D99B20]',
    },
    COMPLETED: {
      cls: 'bg-[#E6F4EA] text-[#16803C] border-[#16803C]',
      icon: <CheckCircle2 className="w-3 h-3 shrink-0" />,
    },
    ERROR: {
      cls: 'bg-[#FBEAEA] text-[#C83B35] border-[#C83B35]',
      icon: <AlertTriangle className="w-3 h-3 shrink-0" />,
    },
    IDLE: {
      cls: 'bg-[#EAEAEA] text-[#404040] border-[#A8A8A8]',
      icon: <PauseCircle className="w-3 h-3 shrink-0" />,
    },
  };

  const item = map[status] ?? map.IDLE;
  return (
    <span
      className={`inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-mono font-bold rounded-[2px] border shrink-0 whitespace-nowrap ${item.cls}`}
    >
      {item.pulseLed && (
        <span
          className={`w-1.5 h-1.5 rounded-full shrink-0 win95-led-pulse ${item.ledColor ?? 'bg-[#16803C]'}`}
          aria-hidden="true"
        />
      )}
      {item.icon}
      <span>{PL_AGENT_STATUS_LABELS[status]}</span>
    </span>
  );
};

export const ExecutionStatusBadge: React.FC<{ status: ExecutionStatus }> = ({ status }) => {
  const map: Record<ExecutionStatus, { cls: string; icon: React.ReactNode }> = {
    IDLE: {
      cls: 'bg-[#EAEAEA] text-[#404040] border-[#A8A8A8]',
      icon: <Clock className="w-3 h-3 shrink-0" />,
    },
    RUNNING: {
      cls: 'bg-[#EBF3FA] text-[#235789] border-[#3478B8]',
      icon: <Loader2 className="w-3 h-3 shrink-0 animate-spin" />,
    },
    VALIDATING: {
      cls: 'bg-[#EBF3FA] text-[#1B365D] border-[#1B365D]',
      icon: <ShieldAlert className="w-3 h-3 shrink-0" />,
    },
    PAUSED: {
      cls: 'bg-[#FDF5E6] text-[#946300] border-[#D99B20]',
      icon: <PauseCircle className="w-3 h-3 shrink-0" />,
    },
    COMPLETED: {
      cls: 'bg-[#E6F4EA] text-[#16803C] border-[#16803C]',
      icon: <CheckCircle2 className="w-3 h-3 shrink-0" />,
    },
    AWAITING_APPROVAL: {
      cls: 'bg-[#FDF5E6] text-[#946300] border-[#D99B20]',
      icon: <ShieldAlert className="w-3 h-3 shrink-0" />,
    },
    FAILED: {
      cls: 'bg-[#FBEAEA] text-[#C83B35] border-[#C83B35]',
      icon: <AlertTriangle className="w-3 h-3 shrink-0" />,
    },
  };

  const cfg = map[status] ?? map.IDLE;
  return (
    <span
      className={`inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-mono font-bold border rounded-[2px] whitespace-nowrap shrink-0 ${cfg.cls}`}
    >
      {cfg.icon}
      <span>{PL_EXECUTION_STATUS_LABELS[status]}</span>
    </span>
  );
};

export const DataQualityBadge: React.FC<{ quality: DataQualityTag }> = ({ quality }) => {
  const map: Record<DataQualityTag, { cls: string; icon: React.ReactNode; title: string }> = {
    VERIFIED: {
      cls: 'bg-[#E6F4EA] text-[#16803C] border-[#16803C]',
      icon: <CheckCircle2 className="w-3 h-3 shrink-0" />,
      title: 'Potwierdzone źródłem referencyjnym',
    },
    CALCULATED: {
      cls: 'bg-[#EBF3FA] text-[#235789] border-[#3478B8]',
      icon: <Calculator className="w-3 h-3 shrink-0" />,
      title: 'Wynik obliczenia deterministycznego',
    },
    INFERRED: {
      cls: 'bg-[#FDF5E6] text-[#946300] border-[#D99B20]',
      icon: <Info className="w-3 h-3 shrink-0" />,
      title: 'Wniosek lub estymacja — nie traktować jako fakt bez dowodu',
    },
    MISSING: {
      cls: 'bg-[#F0F0F0] text-[#404040] border-[#737373]',
      icon: <FileWarning className="w-3 h-3 shrink-0" />,
      title: 'Brak wymaganego dokumentu lub rekordu',
    },
    CONFLICT: {
      cls: 'bg-[#FBEAEA] text-[#C83B35] border-[#C83B35]',
      icon: <AlertTriangle className="w-3 h-3 shrink-0" />,
      title: 'Wykryto sprzeczne informacje między źródłami',
    },
  };

  const item = map[quality];
  return (
    <span
      title={item.title}
      className={`inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-mono font-semibold border rounded-[2px] whitespace-nowrap shrink-0 ${item.cls}`}
    >
      {item.icon}
      <span>{PL_DATA_QUALITY_LABELS[quality]}</span>
    </span>
  );
};

export const DemoModeNotice: React.FC<{ contextLabel: string }> = ({ contextLabel }) => (
  <div className="win95-sunken px-2.5 py-1.5 flex items-center justify-between gap-3 bg-[#F6F9FC] text-xs">
    <div className="flex items-center gap-2 min-w-0">
      <span className="px-1.5 py-0.5 bg-[#1B365D] text-[#84CC16] font-mono text-[10px] font-bold rounded-[2px] shrink-0">
        DEMO
      </span>
      <span className="text-[#202020] truncate">
        {contextLabel} — dane i przepływy symulowane lokalnie (brak aktywnych kluczy API Make/Airtable/Shopify).
      </span>
    </div>
  </div>
);
