import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { DocumentValidationError } from '../documentProcessor.ts';
import type { ServerKnowledgeDocument, ServerKnowledgeStoreData } from '../types.ts';
import type {
  DocumentBlobStorageAdapter,
  ExternalDocumentRegistryAdapter,
  MetadataStoreAdapter,
} from './interfaces.ts';

function resolveDataRootDir(): string {
  return process.env.MILVITA_DATA_DIR
    ? path.resolve(process.env.MILVITA_DATA_DIR)
    : path.resolve(process.cwd(), 'data');
}

export class LocalFilesystemBlobStorageAdapter implements DocumentBlobStorageAdapter {
  readonly driverName = 'LOCAL_FS_SANDBOXED';

  private getUploadsDir(): string {
    return path.resolve(resolveDataRootDir(), 'knowledge_uploads');
  }

  private resolveSafePath(storedFileName: string): string {
    const uploadsDir = this.getUploadsDir();
    const safeBase = path.basename(storedFileName);
    const resolved = path.resolve(uploadsDir, safeBase);
    if (!resolved.startsWith(uploadsDir + path.sep)) {
      throw new DocumentValidationError('Niedozwolona ścieżka pliku w repozytorium.', 400);
    }
    return resolved;
  }

  async ensureReady(): Promise<void> {
    await fs.mkdir(this.getUploadsDir(), { recursive: true });
  }

  async saveBlob(storedFileName: string, buffer: Buffer): Promise<string> {
    await this.ensureReady();
    const targetPath = this.resolveSafePath(storedFileName);
    await fs.writeFile(targetPath, buffer);
    return targetPath;
  }

  async readBlob(storedFileName: string): Promise<Buffer> {
    const targetPath = this.resolveSafePath(storedFileName);
    return fs.readFile(targetPath);
  }

  async deleteBlob(storedFileName: string): Promise<void> {
    try {
      const targetPath = this.resolveSafePath(storedFileName);
      await fs.unlink(targetPath);
    } catch {
      // File may already be deleted
    }
  }
}

export class LocalJsonMetadataStoreAdapter implements MetadataStoreAdapter {
  readonly driverName = 'LOCAL_JSON_ATOMIC';

  private getStorePath(): string {
    return path.resolve(resolveDataRootDir(), 'knowledge_store.json');
  }

  async loadStore(): Promise<ServerKnowledgeStoreData | null> {
    const storePath = this.getStorePath();
    try {
      const raw = await fs.readFile(storePath, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<ServerKnowledgeStoreData>;
      return {
        fileSearchStoreName:
          typeof parsed.fileSearchStoreName === 'string' ? parsed.fileSearchStoreName : null,
        documents: Array.isArray(parsed.documents) ? parsed.documents : [],
        chunks: Array.isArray(parsed.chunks) ? parsed.chunks : [],
        updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
      };
    } catch {
      return null;
    }
  }

  async saveStore(store: ServerKnowledgeStoreData): Promise<void> {
    const storePath = this.getStorePath();
    await fs.mkdir(path.dirname(storePath), { recursive: true });
    store.updatedAt = new Date().toISOString();
    const tmpPath = `${storePath}.${crypto.randomUUID()}.tmp`;
    await fs.writeFile(tmpPath, JSON.stringify(store, null, 2), 'utf-8');
    await fs.rename(tmpPath, storePath);
  }
}

export class DeferredAirtableRegistryAdapter implements ExternalDocumentRegistryAdapter {
  readonly driverName = 'DEFERRED_AIRTABLE_REGISTRY';

  async registerDocumentMetadata(doc: ServerKnowledgeDocument): Promise<{
    airtableSyncStatus: ServerKnowledgeDocument['airtableSyncStatus'];
    note: string;
  }> {
    return {
      airtableSyncStatus: doc.isReferenceSeed ? 'DEFERRED_DEMO' : 'PENDING_MIGRATION',
      note: 'Rejestr Airtable MILVITA_DOCUMENTS oczekuje na etap integracji Make/Airtable.',
    };
  }

  async syncDocumentUpdate(_doc: ServerKnowledgeDocument): Promise<void> {
    // No external Airtable API calls until Make/Airtable integration stage
  }

  async removeDocumentEntry(_documentId: string): Promise<void> {
    // No external Airtable API calls until Make/Airtable integration stage
  }
}
