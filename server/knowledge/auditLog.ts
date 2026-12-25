import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { KnowledgeAuditLogEntry, KnowledgeRole } from './types.ts';

function resolveAuditFilePath(): string {
  const dataRoot = process.env.MILVITA_DATA_DIR
    ? path.resolve(process.env.MILVITA_DATA_DIR)
    : path.resolve(process.cwd(), 'data');
  return path.resolve(dataRoot, 'knowledge_audit_log.json');
}

export class KnowledgeAuditLogger {
  private readonly maxEntries = 1000;
  private writeChain: Promise<void> = Promise.resolve();

  private async readAllInternal(): Promise<KnowledgeAuditLogEntry[]> {
    const filePath = resolveAuditFilePath();
    try {
      const raw = await fs.readFile(filePath, 'utf-8');
      const parsed = JSON.parse(raw) as unknown;
      return Array.isArray(parsed) ? (parsed as KnowledgeAuditLogEntry[]) : [];
    } catch {
      return [];
    }
  }

  async record(entry: {
    actorId: string;
    actorName: string;
    actorRole: KnowledgeRole | 'ANONYMOUS';
    action: KnowledgeAuditLogEntry['action'];
    targetDocumentId?: string | null;
    outcome: KnowledgeAuditLogEntry['outcome'];
    ip: string;
    detail: string;
  }): Promise<KnowledgeAuditLogEntry> {
    const fullEntry: KnowledgeAuditLogEntry = {
      id: `aud_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`,
      timestamp: new Date().toISOString(),
      actorId: entry.actorId,
      actorName: entry.actorName,
      actorRole: entry.actorRole,
      action: entry.action,
      targetDocumentId: entry.targetDocumentId ?? null,
      outcome: entry.outcome,
      ip: entry.ip || 'unknown',
      detail: entry.detail.slice(0, 400),
    };

    this.writeChain = this.writeChain.then(async () => {
      const filePath = resolveAuditFilePath();
      await fs.mkdir(path.dirname(filePath), { recursive: true });
      const existing = await this.readAllInternal();
      const updated = [fullEntry, ...existing].slice(0, this.maxEntries);
      const tmpPath = `${filePath}.${crypto.randomUUID()}.tmp`;
      await fs.writeFile(tmpPath, JSON.stringify(updated, null, 2), 'utf-8');
      await fs.rename(tmpPath, filePath);
    });

    await this.writeChain;
    return fullEntry;
  }

  async list(limit = 100): Promise<KnowledgeAuditLogEntry[]> {
    await this.writeChain;
    const entries = await this.readAllInternal();
    const bounded = Math.min(Math.max(limit, 1), 500);
    return entries.slice(0, bounded);
  }
}
