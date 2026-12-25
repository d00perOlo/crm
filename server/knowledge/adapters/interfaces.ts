import type {
  PersistenceArchitectureStatus,
  ServerKnowledgeDocument,
  ServerKnowledgeStoreData,
} from '../types.ts';

export interface DocumentBlobStorageAdapter {
  readonly driverName: string;
  ensureReady(): Promise<void>;
  saveBlob(storedFileName: string, buffer: Buffer): Promise<string>;
  readBlob(storedFileName: string): Promise<Buffer>;
  deleteBlob(storedFileName: string): Promise<void>;
}

export interface MetadataStoreAdapter {
  readonly driverName: string;
  loadStore(): Promise<ServerKnowledgeStoreData | null>;
  saveStore(store: ServerKnowledgeStoreData): Promise<void>;
}

export interface ExternalDocumentRegistryAdapter {
  readonly driverName: string;
  registerDocumentMetadata(doc: ServerKnowledgeDocument): Promise<{
    airtableSyncStatus: ServerKnowledgeDocument['airtableSyncStatus'];
    note: string;
  }>;
  syncDocumentUpdate(doc: ServerKnowledgeDocument): Promise<void>;
  removeDocumentEntry(documentId: string): Promise<void>;
}

export interface KnowledgePersistenceBundle {
  blobStorage: DocumentBlobStorageAdapter;
  metadataStore: MetadataStoreAdapter;
  externalRegistry: ExternalDocumentRegistryAdapter;
  describeArchitecture(): PersistenceArchitectureStatus;
}
