import type {
  BatchWriteOperation,
  ICoreStorageProvider,
  VersionedDocument,
} from '../../../contracts/v1/core-api.ts';
import { StandardErrorCode } from '../../../shared/types/core.ts';
import { PlatformError } from '../errors/platform-error.ts';
import { FirestoreRestClient } from './firestore-rest.ts';

export class FirestoreCoreStorage implements ICoreStorageProvider {
  readonly engine = 'firestore' as const;
  private readonly client: FirestoreRestClient;

  constructor(client: FirestoreRestClient = new FirestoreRestClient()) {
    this.client = client;
  }

  private assertToken(authContext?: string): string {
    if (!authContext) {
      throw new PlatformError(
        StandardErrorCode.UNAUTHORIZED,
        401,
        'Database operation requires a verified user Bearer token.',
      );
    }
    return authContext;
  }

  getDocument<T>(collectionPath: string, docId: string, authContext?: string): Promise<T | null> {
    return this.client.getDocument<T>(collectionPath, docId, this.assertToken(authContext));
  }

  getDocumentWithVersion<T>(
    collectionPath: string,
    docId: string,
    authContext?: string,
  ): Promise<VersionedDocument<T> | null> {
    return this.client.getDocumentWithVersion<T>(
      collectionPath,
      docId,
      this.assertToken(authContext),
    );
  }

  listDocuments<T>(collectionPath: string, authContext?: string, pageSize?: number): Promise<T[]> {
    return this.client.listDocuments<T>(collectionPath, this.assertToken(authContext), pageSize);
  }

  queryByField<T>(
    collectionPath: string,
    fieldPath: string,
    value: string | number | boolean,
    authContext?: string,
    limit?: number,
  ): Promise<T[]> {
    return this.client.queryByField<T>(
      collectionPath,
      fieldPath,
      value,
      this.assertToken(authContext),
      limit,
    );
  }

  createDocumentWithServerTimestamps<T>(
    collectionPath: string,
    docId: string,
    data: Record<string, unknown>,
    serverTimestampFields: string[],
    authContext?: string,
  ): Promise<T> {
    return this.client.createDocumentWithServerTimestamps<T>(
      collectionPath,
      docId,
      data,
      serverTimestampFields,
      this.assertToken(authContext),
    );
  }

  updateDocumentWithServerTimestamp<T>(
    collectionPath: string,
    docId: string,
    updates: Record<string, unknown>,
    serverTimestampFields: string[],
    authContext?: string,
  ): Promise<T> {
    return this.client.updateDocumentWithServerTimestamp<T>(
      collectionPath,
      docId,
      updates,
      serverTimestampFields,
      this.assertToken(authContext),
    );
  }

  deleteDocument(collectionPath: string, docId: string, authContext?: string): Promise<void> {
    return this.client.deleteDocument(collectionPath, docId, this.assertToken(authContext));
  }

  commitBatch(operations: BatchWriteOperation[], authContext?: string): Promise<void> {
    return this.client.commitBatch(operations, this.assertToken(authContext));
  }

  pingReachability(): Promise<{ reachable: boolean; latencyMs: number; message: string }> {
    return this.client.pingReachability();
  }
}
