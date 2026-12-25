import {
  INITIAL_APPROVALS,
  INITIAL_EXECUTION_HISTORY,
  INITIAL_REPORTS,
} from '../data/mockData';
import { AIRTABLE_FOLDER_VERSION, AIRTABLE_TASKS } from '../data/airtableFolderData';
import {
  ApprovalRequest,
  ExecutionRecord,
  OperationalTask,
  ReportDocument,
  SystemConnections,
} from '../types/milvita';

const KEYS = {
  HISTORY: 'milvita_cmd_history_v1',
  REPORTS: 'milvita_cmd_reports_v1',
  APPROVALS: 'milvita_cmd_approvals_v1',
  TASKS: 'milvita_cmd_tasks_v1',
  TASKS_VERSION: 'milvita_cmd_tasks_ver',
  COMMANDS: 'milvita_cmd_recent_cmds_v1',
  CONNECTIONS: 'milvita_cmd_connections_v1',
};

function safeRead<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWrite<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore quota errors in restricted environments
  }
}

export const storageService = {
  loadExecutions(): ExecutionRecord[] {
    return safeRead<ExecutionRecord[]>(KEYS.HISTORY, INITIAL_EXECUTION_HISTORY);
  },
  saveExecutions(records: ExecutionRecord[]): void {
    safeWrite(KEYS.HISTORY, records);
  },
  loadReports(): ReportDocument[] {
    return safeRead<ReportDocument[]>(KEYS.REPORTS, INITIAL_REPORTS);
  },
  saveReports(reports: ReportDocument[]): void {
    safeWrite(KEYS.REPORTS, reports);
  },
  loadApprovals(): ApprovalRequest[] {
    return safeRead<ApprovalRequest[]>(KEYS.APPROVALS, INITIAL_APPROVALS);
  },
  saveApprovals(approvals: ApprovalRequest[]): void {
    safeWrite(KEYS.APPROVALS, approvals);
  },
  loadTasks(): OperationalTask[] {
    const savedVer = safeRead<string | null>(KEYS.TASKS_VERSION, null);
    const saved = safeRead<OperationalTask[] | null>(KEYS.TASKS, null);
    if (savedVer === AIRTABLE_FOLDER_VERSION && Array.isArray(saved) && saved.length > 0) {
      return saved;
    }
    const base = AIRTABLE_TASKS.map((t) => ({ ...t }));
    const baseIds = new Set(base.map((t) => t.id));
    // Preserve custom user-added tasks (non-demo or manually created TSK-9xx+)
    const preserved = Array.isArray(saved)
      ? saved.filter((t) => !baseIds.has(t.id) && (!t.isDemo || t.id.startsWith('TSK-9') || t.id.startsWith('TSK-1')))
      : [];
    const merged = [...preserved, ...base];
    safeWrite(KEYS.TASKS, merged);
    safeWrite(KEYS.TASKS_VERSION, AIRTABLE_FOLDER_VERSION);
    return merged;
  },
  saveTasks(tasks: OperationalTask[]): void {
    safeWrite(KEYS.TASKS, tasks);
    safeWrite(KEYS.TASKS_VERSION, AIRTABLE_FOLDER_VERSION);
  },
  loadRecentCommands(): string[] {
    return safeRead<string[]>(KEYS.COMMANDS, [
      'Przeanalizuj rentowność MILVITA LIGHT 12H.',
      'Sprawdź aktualne ceny dostawców i oferty zakupowe.',
      'Przygotuj analizę zgodności produktu z wymaganiami MON.',
    ]);
  },
  saveRecentCommands(commands: string[]): void {
    safeWrite(KEYS.COMMANDS, commands.slice(0, 10));
  },
  loadConnections(fallback: SystemConnections): SystemConnections {
    return safeRead<SystemConnections>(KEYS.CONNECTIONS, fallback);
  },
  saveConnections(connections: SystemConnections): void {
    safeWrite(KEYS.CONNECTIONS, connections);
  },
  resetAllDemoData(): void {
    try {
      Object.values(KEYS).forEach((k) => localStorage.removeItem(k));
    } catch {
      // ignore
    }
  },
};
