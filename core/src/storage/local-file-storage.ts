import fs from 'node:fs';
import path from 'node:path';
import type {
  BatchWriteOperation,
  ICoreStorageProvider,
  VersionedDocument,
} from '../../../contracts/v1/core-api.ts';
import { StandardErrorCode } from '../../../shared/types/core.ts';
import { PlatformError } from '../errors/platform-error.ts';

interface PersistedSnapshot {
  seq: number;
  collections: Record<string, Record<string, Record<string, unknown>>>;
  versions: Record<string, string>;
}

/**
 * File-backed local storage provider used only when Firebase/Firestore is temporarily disabled.
 * Keeps FirestoreCoreStorage intact so Firestore can be re-enabled anytime via CORE_FIREBASE_ENABLED=true.
 */
export class LocalFileStorage implements ICoreStorageProvider {
  readonly engine = 'local-file' as const;
  private readonly filePath: string;
  private readonly collections = new Map<string, Map<string, Record<string, unknown>>>();
  private readonly versions = new Map<string, string>();
  private seq = 0;

  constructor(filePath = path.resolve(process.cwd(), '.local-data', 'core-store.json')) {
    this.filePath = filePath;
    this.loadFromDisk();
  }

  private loadFromDisk(): void {
    try {
      if (!fs.existsSync(this.filePath)) return;
      const raw = fs.readFileSync(this.filePath, 'utf8');
      const parsed = JSON.parse(raw) as PersistedSnapshot;
      this.seq = Number(parsed.seq || 0);
      for (const [colName, docs] of Object.entries(parsed.collections ?? {})) {
        const colMap = new Map<string, Record<string, unknown>>();
        for (const [docId, record] of Object.entries(docs)) {
          colMap.set(docId, record);
        }
        this.collections.set(colName, colMap);
      }
      for (const [key, ver] of Object.entries(parsed.versions ?? {})) {
        this.versions.set(key, ver);
      }
    } catch {
      // Start clean if local snapshot does not exist or cannot be parsed
    }
  }

  private flushToDisk(): void {
    try {
      const dir = path.dirname(this.filePath);
      fs.mkdirSync(dir, { recursive: true });
      const collectionsObj: PersistedSnapshot['collections'] = {};
      for (const [colName, map] of this.collections.entries()) {
        collectionsObj[colName] = Object.fromEntries(map.entries());
      }
      const snapshot: PersistedSnapshot = {
        seq: this.seq,
        collections: collectionsObj,
        versions: Object.fromEntries(this.versions.entries()),
      };
      fs.writeFileSync(this.filePath, JSON.stringify(snapshot, null, 2), 'utf8');
    } catch {
      // Non-fatal in read-only filesystems; in-memory state remains active
    }
  }

  private col(name: string): Map<string, Record<string, unknown>> {
    let map = this.collections.get(name);
    if (!map) {
      map = new Map();
      this.collections.set(name, map);
    }
    return map;
  }

  private bumpVersion(collectionPath: string, docId: string): string {
    this.seq += 1;
    const token = `local_v_${this.seq}`;
    this.versions.set(`${collectionPath}/${docId}`, token);
    return token;
  }

  async getDocument<T>(collectionPath: string, docId: string): Promise<T | null> {
    const versioned = await this.getDocumentWithVersion<T>(collectionPath, docId);
    return versioned ? versioned.data : null;
  }

  async getDocumentWithVersion<T>(
    collectionPath: string,
    docId: string,
  ): Promise<VersionedDocument<T> | null> {
    const doc = this.col(collectionPath).get(docId);
    if (!doc) return null;
    return {
      data: { ...doc } as T,
      versionToken: this.versions.get(`${collectionPath}/${docId}`),
    };
  }

  async listDocuments<T>(collectionPath: string, _authContext?: string, pageSize = 50): Promise<T[]> {
    const limit = Math.min(Math.max(pageSize, 1), 100);
    return [...this.col(collectionPath).values()].slice(0, limit).map((d) => ({ ...d }) as T);
  }

  async queryByField<T>(
    collectionPath: string,
    fieldPath: string,
    value: string | number | boolean,
    _authContext?: string,
    limit = 50,
  ): Promise<T[]> {
    const clamped = Math.min(Math.max(limit, 1), 100);
    return [...this.col(collectionPath).values()]
      .filter((d) => d[fieldPath] === value)
      .slice(0, clamped)
      .map((d) => ({ ...d }) as T);
  }

  async createDocumentWithServerTimestamps<T>(
    collectionPath: string,
    docId: string,
    data: Record<string, unknown>,
    serverTimestampFields: string[],
  ): Promise<T> {
    if (this.col(collectionPath).has(docId)) {
      throw new PlatformError(StandardErrorCode.CONFLICT, 409, 'Document already exists.');
    }
    const now = new Date().toISOString();
    const record: Record<string, unknown> = { ...data };
    for (const field of serverTimestampFields) {
      record[field] = now;
    }
    this.col(collectionPath).set(docId, record);
    this.bumpVersion(collectionPath, docId);
    this.flushToDisk();
    return { ...record } as T;
  }

  async updateDocumentWithServerTimestamp<T>(
    collectionPath: string,
    docId: string,
    updates: Record<string, unknown>,
    serverTimestampFields: string[],
  ): Promise<T> {
    const existing = this.col(collectionPath).get(docId);
    if (!existing) {
      throw new PlatformError(StandardErrorCode.NOT_FOUND, 404, 'Document not found.');
    }
    const now = new Date().toISOString();
    const next: Record<string, unknown> = { ...existing, ...updates };
    for (const field of serverTimestampFields) {
      next[field] = now;
    }
    this.col(collectionPath).set(docId, next);
    this.bumpVersion(collectionPath, docId);
    this.flushToDisk();
    return { ...next } as T;
  }

  async deleteDocument(collectionPath: string, docId: string): Promise<void> {
    this.col(collectionPath).delete(docId);
    this.versions.delete(`${collectionPath}/${docId}`);
    this.flushToDisk();
  }

  async commitBatch(operations: BatchWriteOperation[]): Promise<void> {
    for (const op of operations) {
      if (op.type === 'update' && op.expectedVersionToken) {
        const current = this.versions.get(`${op.collectionPath}/${op.docId}`);
        if (current !== op.expectedVersionToken) {
          throw new PlatformError(
            StandardErrorCode.CONFLICT,
            409,
            'Concurrent state modification detected; operation aborted.',
          );
        }
      }
    }

    const now = new Date().toISOString();
    for (const op of operations) {
      if (op.type === 'delete') {
        this.col(op.collectionPath).delete(op.docId);
        this.versions.delete(`${op.collectionPath}/${op.docId}`);
      } else if (op.type === 'create') {
        const record: Record<string, unknown> = { ...(op.data ?? {}) };
        for (const f of op.serverTimestampFields ?? []) record[f] = now;
        this.col(op.collectionPath).set(op.docId, record);
        this.bumpVersion(op.collectionPath, op.docId);
      } else if (op.type === 'update') {
        const prev = this.col(op.collectionPath).get(op.docId) ?? {};
        const next: Record<string, unknown> = { ...prev, ...(op.data ?? {}) };
        for (const f of op.serverTimestampFields ?? []) next[f] = now;
        this.col(op.collectionPath).set(op.docId, next);
        this.bumpVersion(op.collectionPath, op.docId);
      }
    }
    this.flushToDisk();
  }

  async pingReachability(): Promise<{ reachable: boolean; latencyMs: number; message: string }> {
    return {
      reachable: true,
      latencyMs: 0,
      message: 'Firebase temporarily disabled; local JSON storage active.',
    };
  }
}
