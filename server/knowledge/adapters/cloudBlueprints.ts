import { DocumentValidationError } from '../documentProcessor.ts';
import type {
  GoogleCloudIntegrationStatus,
  PersistenceArchitectureStatus,
  ServerKnowledgeDocument,
  ServerKnowledgeStoreData,
} from '../types.ts';
import type {
  DocumentBlobStorageAdapter,
  ExternalDocumentRegistryAdapter,
  KnowledgePersistenceBundle,
  MetadataStoreAdapter,
} from './interfaces.ts';
import {
  DeferredAirtableRegistryAdapter,
  LocalFilesystemBlobStorageAdapter,
  LocalJsonMetadataStoreAdapter,
} from './localAdapters.ts';

function hasEnvValue(name: string): boolean {
  return Boolean(process.env[name]?.trim());
}

export function isGcsBucketConfigured(): boolean {
  return hasEnvValue('GCS_KNOWLEDGE_BUCKET');
}

export function isGoogleServiceAccountConfigured(): boolean {
  return (
    hasEnvValue('GOOGLE_SERVICE_ACCOUNT_EMAIL') &&
    hasEnvValue('GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY')
  );
}

export function getGoogleCloudConfigStatus(): GoogleCloudIntegrationStatus {
  const storageDriver = (process.env.KNOWLEDGE_STORAGE_DRIVER || 'local').trim().toLowerCase();
  const gcsStorageRequested = storageDriver === 'gcs' || storageDriver === 'gcs_strict';
  const gcsBucketConfigured = isGcsBucketConfigured();
  const serviceAccountConfigured = isGoogleServiceAccountConfigured();
  const gcsStorageActive =
    gcsStorageRequested && gcsBucketConfigured && serviceAccountConfigured;
  const fallbackToLocalActive = gcsStorageRequested && !gcsStorageActive;

  let statusMessage: string;
  if (gcsStorageActive) {
    statusMessage =
      'Zmienne Google Cloud są skonfigurowane — aktywny adapter blueprintu GCS (SDK chmurowe nie jest jeszcze włączone).';
  } else if (fallbackToLocalActive) {
    const missing: string[] = [];
    if (!gcsBucketConfigured) missing.push('GCS_KNOWLEDGE_BUCKET');
    if (!serviceAccountConfigured) {
      missing.push('GOOGLE_SERVICE_ACCOUNT_EMAIL / GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY');
    }
    statusMessage = `Funkcje chmurowe GCS wyłączone (brak: ${missing.join(', ')}). Aktywny bezpieczny tryb lokalny.`;
  } else if (gcsBucketConfigured && serviceAccountConfigured) {
    statusMessage =
      'Zmienne Google Cloud obecne, ale aktywny jest lokalny sterownik (KNOWLEDGE_STORAGE_DRIVER=local).';
  } else {
    statusMessage =
      'Integracje Google Cloud są opcjonalne i nie zostały skonfigurowane. Funkcje GCS w Knowledge Center są wyłączone.';
  }

  return {
    gcsBucketConfigured,
    serviceAccountConfigured,
    gcsStorageRequested,
    gcsStorageActive,
    gcsFeaturesEnabled: gcsStorageActive,
    fallbackToLocalActive,
    activeBlobDriver: gcsStorageActive ? 'GCS_BUCKET_BLUEPRINT' : 'LOCAL_FS_SANDBOXED',
    statusMessage,
  };
}

let warnedMissingGcsConfig = false;

/**
 * Migration blueprint for Google Cloud Storage (GCS) bucket storage.
 * Initialized only when KNOWLEDGE_STORAGE_DRIVER=gcs|gcs_strict and required env vars exist.
 */
export class GcsBlobStorageBlueprintAdapter implements DocumentBlobStorageAdapter {
  readonly driverName = 'GCS_BUCKET_BLUEPRINT';
  private readonly bucketName: string;

  constructor(bucketName = (process.env.GCS_KNOWLEDGE_BUCKET || '').trim()) {
    this.bucketName = bucketName;
  }

  private assertConfigured(): void {
    if (!this.bucketName || !isGoogleServiceAccountConfigured()) {
      throw new DocumentValidationError(
        'Funkcje Google Cloud Storage w Knowledge Center są wyłączone — brak wymaganej konfiguracji (GCS_KNOWLEDGE_BUCKET, GOOGLE_SERVICE_ACCOUNT_EMAIL, GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY).',
        503
      );
    }
  }

  async ensureReady(): Promise<void> {
    this.assertConfigured();
    throw new DocumentValidationError(
      'Sterownik GCS jest przygotowany jako blueprint migracyjny — SDK chmurowe nie zostało jeszcze włączone.',
      503
    );
  }

  async saveBlob(storedFileName: string, _buffer: Buffer): Promise<string> {
    this.assertConfigured();
    return `gs://${this.bucketName}/documents/${storedFileName}`;
  }

  async readBlob(_storedFileName: string): Promise<Buffer> {
    this.assertConfigured();
    throw new DocumentValidationError(
      'Sterownik GCS nie jest jeszcze aktywny w tym środowisku.',
      503
    );
  }

  async deleteBlob(_storedFileName: string): Promise<void> {
    this.assertConfigured();
    throw new DocumentValidationError(
      'Sterownik GCS nie jest jeszcze aktywny w tym środowisku.',
      503
    );
  }
}

/**
 * Migration blueprint for Cloud SQL (PostgreSQL) / Firestore metadata + document_versions table.
 * Driver activation target: KNOWLEDGE_METADATA_DRIVER=cloudsql | firestore.
 */
export class CloudMetadataStoreBlueprintAdapter implements MetadataStoreAdapter {
  readonly driverName = 'CLOUD_SQL_FIRESTORE_BLUEPRINT';

  async loadStore(): Promise<ServerKnowledgeStoreData | null> {
    throw new DocumentValidationError(
      'Sterownik Cloud SQL / Firestore dla metadanych Knowledge Center oczekuje na konfigurację bazy chmurowej.',
      503
    );
  }

  async saveStore(_store: ServerKnowledgeStoreData): Promise<void> {
    throw new DocumentValidationError(
      'Sterownik Cloud SQL / Firestore dla metadanych Knowledge Center oczekuje na konfigurację bazy chmurowej.',
      503
    );
  }
}

/**
 * Migration blueprint for Airtable MILVITA_KNOWLEDGE_REGISTRY synchronization via Make webhook or PAT.
 * Driver activation target: KNOWLEDGE_REGISTRY_DRIVER=airtable (deferred per Etap 2).
 */
export class AirtableRegistryBlueprintAdapter implements ExternalDocumentRegistryAdapter {
  readonly driverName = 'AIRTABLE_MILVITA_BLUEPRINT';

  async registerDocumentMetadata(_doc: ServerKnowledgeDocument): Promise<{
    airtableSyncStatus: ServerKnowledgeDocument['airtableSyncStatus'];
    note: string;
  }> {
    return {
      airtableSyncStatus: 'READY_FOR_SYNC',
      note: 'Gotowy schemat rekordu Airtable (Title, FileType, Categories, Agents, Version, ValidUntil, OcrStatus).',
    };
  }

  async syncDocumentUpdate(_doc: ServerKnowledgeDocument): Promise<void> {
    // Blueprint: Upsert record into Airtable table KNOWLEDGE_REGISTRY via Make / Airtable API
  }

  async removeDocumentEntry(_documentId: string): Promise<void> {
    // Blueprint: Mark record ARCHIVED in Airtable table KNOWLEDGE_REGISTRY
  }
}

export function getPersistenceAdapters(): KnowledgePersistenceBundle {
  const metadataDriver = (process.env.KNOWLEDGE_METADATA_DRIVER || 'local').trim().toLowerCase();
  const registryDriver = (process.env.KNOWLEDGE_REGISTRY_DRIVER || 'deferred_airtable').trim().toLowerCase();
  const gcsStatus = getGoogleCloudConfigStatus();

  if (gcsStatus.fallbackToLocalActive && !warnedMissingGcsConfig) {
    warnedMissingGcsConfig = true;
    console.warn(`[KNOWLEDGE STORAGE] ${gcsStatus.statusMessage}`);
  }

  // Initialize GCS adapter ONLY when explicitly requested AND all required credentials are configured.
  // Never block startup of Knowledge Center or other modules when Google Cloud vars are missing.
  const blobStorage: DocumentBlobStorageAdapter = gcsStatus.gcsStorageActive
    ? new GcsBlobStorageBlueprintAdapter()
    : new LocalFilesystemBlobStorageAdapter();

  const metadataStore: MetadataStoreAdapter =
    metadataDriver === 'cloudsql_strict'
      ? new CloudMetadataStoreBlueprintAdapter()
      : new LocalJsonMetadataStoreAdapter();

  const externalRegistry: ExternalDocumentRegistryAdapter =
    registryDriver === 'airtable_blueprint'
      ? new AirtableRegistryBlueprintAdapter()
      : new DeferredAirtableRegistryAdapter();

  return {
    blobStorage,
    metadataStore,
    externalRegistry,
    describeArchitecture(): PersistenceArchitectureStatus {
      return {
        blobStorageDriver: blobStorage.driverName,
        metadataStoreDriver: metadataStore.driverName,
        registryDriver: externalRegistry.driverName,
        googleCloud: getGoogleCloudConfigStatus(),
        migrationTargets: {
          blobStorage: 'Google Cloud Storage (opcjonalne — wymaga GCS_KNOWLEDGE_BUCKET i konta serwisowego)',
          metadataDatabase: 'Cloud SQL PostgreSQL / Firestore (documents + document_versions + chunks)',
          milvitaRegistry: 'Airtable MILVITA_KNOWLEDGE_REGISTRY (synchronizacja przez Make na kolejnym etapie)',
        },
      };
    },
  };
}
