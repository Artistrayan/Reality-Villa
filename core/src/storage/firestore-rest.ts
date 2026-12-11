import type { BatchWriteOperation, VersionedDocument } from '../../../contracts/v1/core-api.ts';
import firebaseConfig from '../../../firebase-applet-config.json' with { type: 'json' };
import { StandardErrorCode } from '../../../shared/types/core.ts';
import { PlatformError } from '../errors/platform-error.ts';

type FirestoreValue =
  | { stringValue: string }
  | { booleanValue: boolean }
  | { integerValue: string }
  | { doubleValue: number }
  | { timestampValue: string }
  | { nullValue: null }
  | { arrayValue: { values?: FirestoreValue[] } }
  | { mapValue: { fields?: Record<string, FirestoreValue> } };

interface FirestoreRestDocument {
  name: string;
  fields?: Record<string, FirestoreValue>;
  createTime?: string;
  updateTime?: string;
}

function toFirestoreValue(val: unknown): FirestoreValue {
  if (val === null || val === undefined) {
    return { nullValue: null };
  }
  if (typeof val === 'string') {
    return { stringValue: val };
  }
  if (typeof val === 'boolean') {
    return { booleanValue: val };
  }
  if (typeof val === 'number') {
    if (Number.isInteger(val)) {
      return { integerValue: String(val) };
    }
    return { doubleValue: val };
  }
  if (val instanceof Date) {
    return { timestampValue: val.toISOString() };
  }
  if (Array.isArray(val)) {
    return { arrayValue: { values: val.map((item) => toFirestoreValue(item)) } };
  }
  if (typeof val === 'object') {
    const fields: Record<string, FirestoreValue> = {};
    for (const [k, v] of Object.entries(val)) {
      if (v !== undefined) {
        fields[k] = toFirestoreValue(v);
      }
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(val) };
}

function fromFirestoreValue(val: FirestoreValue): unknown {
  if ('stringValue' in val) return val.stringValue;
  if ('booleanValue' in val) return val.booleanValue;
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return val.doubleValue;
  if ('timestampValue' in val) return val.timestampValue;
  if ('nullValue' in val) return null;
  if ('arrayValue' in val) {
    return (val.arrayValue.values ?? []).map((item) => fromFirestoreValue(item));
  }
  if ('mapValue' in val) {
    const obj: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val.mapValue.fields ?? {})) {
      obj[k] = fromFirestoreValue(v);
    }
    return obj;
  }
  return null;
}

function decodeDocument<T>(doc: FirestoreRestDocument): T {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(doc.fields ?? {})) {
    result[key] = fromFirestoreValue(value);
  }
  return result as T;
}

export class FirestoreRestClient {
  private readonly projectId = firebaseConfig.projectId;
  private readonly databaseId = firebaseConfig.firestoreDatabaseId || '(default)';
  private readonly requestTimeoutMs = 10000;

  private get baseRoot(): string {
    return `projects/${this.projectId}/databases/${this.databaseId}/documents`;
  }

  private get baseUrl(): string {
    return `https://firestore.googleapis.com/v1/${this.baseRoot}`;
  }

  private docResourceName(collectionPath: string, docId: string): string {
    return `${this.baseRoot}/${collectionPath}/${docId}`;
  }

  private async fetchWithTimeout(url: string, init: RequestInit): Promise<globalThis.Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.requestTimeoutMs);
    try {
      return await fetch(url, { ...init, signal: controller.signal });
    } catch (error) {
      throw new PlatformError(
        StandardErrorCode.UPSTREAM_UNAVAILABLE,
        503,
        'Database connection failed or timed out.',
        { reason: error instanceof Error ? error.name : 'network_error' },
        { cause: error },
      );
    } finally {
      clearTimeout(timer);
    }
  }

  async getDocument<T>(
    collectionPath: string,
    docId: string,
    idToken: string,
  ): Promise<T | null> {
    const versioned = await this.getDocumentWithVersion<T>(collectionPath, docId, idToken);
    return versioned ? versioned.data : null;
  }

  async getDocumentWithVersion<T>(
    collectionPath: string,
    docId: string,
    idToken: string,
  ): Promise<VersionedDocument<T> | null> {
    const url = `${this.baseUrl}/${encodeURIComponent(collectionPath)}/${encodeURIComponent(docId)}`;
    const response = await this.fetchWithTimeout(url, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
    });

    if (response.status === 404) {
      return null;
    }

    if (!response.ok) {
      const errBody = await response.text();
      if (response.status === 403) {
        throw new PlatformError(
          StandardErrorCode.FORBIDDEN,
          403,
          'Access denied by database security rules.',
        );
      }
      throw new PlatformError(
        StandardErrorCode.UPSTREAM_UNAVAILABLE,
        502,
        `Database read failed (${response.status}).`,
        { detail: errBody.slice(0, 200) },
      );
    }

    const doc = (await response.json()) as FirestoreRestDocument;
    return {
      data: decodeDocument<T>(doc),
      versionToken: doc.updateTime,
    };
  }

  async listDocuments<T>(
    collectionPath: string,
    idToken: string,
    pageSize = 50,
  ): Promise<T[]> {
    const clampedPageSize = Math.min(Math.max(pageSize, 1), 100);
    const url = `${this.baseUrl}/${encodeURIComponent(collectionPath)}?pageSize=${clampedPageSize}`;
    const response = await this.fetchWithTimeout(url, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
    });

    if (!response.ok) {
      if (response.status === 403) {
        throw new PlatformError(
          StandardErrorCode.FORBIDDEN,
          403,
          'Collection list denied by database security rules.',
        );
      }
      throw new PlatformError(
        StandardErrorCode.UPSTREAM_UNAVAILABLE,
        502,
        `Database list failed (${response.status}).`,
      );
    }

    const body = (await response.json()) as { documents?: FirestoreRestDocument[] };
    return (body.documents ?? []).map((doc) => decodeDocument<T>(doc));
  }

  async queryByField<T>(
    collectionPath: string,
    fieldPath: string,
    value: string | number | boolean,
    idToken: string,
    limit = 50,
  ): Promise<T[]> {
    const clampedLimit = Math.min(Math.max(limit, 1), 100);
    const url = `${this.baseUrl}:runQuery`;
    const body = {
      structuredQuery: {
        from: [{ collectionId: collectionPath }],
        where: {
          fieldFilter: {
            field: { fieldPath },
            op: 'EQUAL',
            value: toFirestoreValue(value),
          },
        },
        limit: clampedLimit,
      },
    };

    const response = await this.fetchWithTimeout(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${idToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      if (response.status === 403) {
        throw new PlatformError(
          StandardErrorCode.FORBIDDEN,
          403,
          'Filtered database query denied by security rules.',
        );
      }
      throw new PlatformError(
        StandardErrorCode.UPSTREAM_UNAVAILABLE,
        502,
        `Database query failed (${response.status}).`,
      );
    }

    const rows = (await response.json()) as { document?: FirestoreRestDocument }[];
    return rows
      .filter((row): row is { document: FirestoreRestDocument } => Boolean(row.document))
      .map((row) => decodeDocument<T>(row.document));
  }

  async createDocumentWithServerTimestamps<T>(
    collectionPath: string,
    docId: string,
    data: Record<string, unknown>,
    serverTimestampFields: string[],
    idToken: string,
  ): Promise<T> {
    const fields: Record<string, FirestoreValue> = {};
    for (const [k, v] of Object.entries(data)) {
      if (v !== undefined && !serverTimestampFields.includes(k)) {
        fields[k] = toFirestoreValue(v);
      }
    }

    const payload = {
      writes: [
        {
          update: {
            name: this.docResourceName(collectionPath, docId),
            fields,
          },
          currentDocument: { exists: false },
          updateTransforms: serverTimestampFields.map((fieldPath) => ({
            fieldPath,
            setToServerValue: 'REQUEST_TIME',
          })),
        },
      ],
    };

    const response = await this.fetchWithTimeout(`${this.baseUrl}:commit`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${idToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const text = await response.text();
      if (response.status === 409 || text.includes('ALREADY_EXISTS')) {
        throw new PlatformError(StandardErrorCode.CONFLICT, 409, 'Document already exists.');
      }
      if (response.status === 403) {
        throw new PlatformError(
          StandardErrorCode.FORBIDDEN,
          403,
          'Database create rejected by security rules.',
        );
      }
      throw new PlatformError(
        StandardErrorCode.UPSTREAM_UNAVAILABLE,
        502,
        `Database create failed (${response.status}).`,
        { detail: text.slice(0, 240) },
      );
    }

    const result = (await response.json()) as {
      commitTime?: string;
      writeResults?: { updateTime?: string }[];
    };
    const commitTime = result.writeResults?.[0]?.updateTime ?? result.commitTime ?? new Date().toISOString();
    const hydrated: Record<string, unknown> = { ...data };
    for (const field of serverTimestampFields) {
      hydrated[field] = commitTime;
    }
    return hydrated as T;
  }

  async updateDocumentWithServerTimestamp<T>(
    collectionPath: string,
    docId: string,
    updates: Record<string, unknown>,
    serverTimestampFields: string[],
    idToken: string,
  ): Promise<T> {
    const fields: Record<string, FirestoreValue> = {};
    const fieldPaths: string[] = [];

    for (const [k, v] of Object.entries(updates)) {
      if (v !== undefined && !serverTimestampFields.includes(k)) {
        fields[k] = toFirestoreValue(v);
        fieldPaths.push(k);
      }
    }

    const payload = {
      writes: [
        {
          update: {
            name: this.docResourceName(collectionPath, docId),
            fields,
          },
          updateMask: { fieldPaths },
          currentDocument: { exists: true },
          updateTransforms: serverTimestampFields.map((fieldPath) => ({
            fieldPath,
            setToServerValue: 'REQUEST_TIME',
          })),
        },
      ],
    };

    const response = await this.fetchWithTimeout(`${this.baseUrl}:commit`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${idToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const text = await response.text();
      if (response.status === 404 || text.includes('NOT_FOUND')) {
        throw new PlatformError(StandardErrorCode.NOT_FOUND, 404, 'Document not found.');
      }
      if (response.status === 403) {
        throw new PlatformError(
          StandardErrorCode.FORBIDDEN,
          403,
          'Database update rejected by security rules.',
        );
      }
      throw new PlatformError(
        StandardErrorCode.UPSTREAM_UNAVAILABLE,
        502,
        `Database update failed (${response.status}).`,
        { detail: text.slice(0, 240) },
      );
    }

    const refreshed = await this.getDocument<T>(collectionPath, docId, idToken);
    if (!refreshed) {
      throw new PlatformError(StandardErrorCode.NOT_FOUND, 404, 'Updated document not found.');
    }
    return refreshed;
  }

  async deleteDocument(collectionPath: string, docId: string, idToken: string): Promise<void> {
    const url = `${this.baseUrl}/${encodeURIComponent(collectionPath)}/${encodeURIComponent(docId)}`;
    const response = await this.fetchWithTimeout(url, {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
    });
    if (!response.ok && response.status !== 404) {
      if (response.status === 403) {
        throw new PlatformError(StandardErrorCode.FORBIDDEN, 403, 'Delete denied by security rules.');
      }
      throw new PlatformError(
        StandardErrorCode.UPSTREAM_UNAVAILABLE,
        502,
        `Database delete failed (${response.status}).`,
      );
    }
  }

  async commitBatch(operations: BatchWriteOperation[], idToken: string): Promise<void> {
    if (operations.length === 0) return;

    const writes = operations.map((op) => {
      const name = this.docResourceName(op.collectionPath, op.docId);
      if (op.type === 'delete') {
        return { delete: name };
      }
      const tsFields = op.serverTimestampFields ?? [];
      const fields: Record<string, FirestoreValue> = {};
      for (const [k, v] of Object.entries(op.data ?? {})) {
        if (v !== undefined && !tsFields.includes(k)) {
          fields[k] = toFirestoreValue(v);
        }
      }
      const write: Record<string, unknown> = {
        update: { name, fields },
        currentDocument:
          op.type === 'update' && op.expectedVersionToken
            ? { updateTime: op.expectedVersionToken }
            : { exists: op.type === 'update' },
      };
      if (op.type === 'update' && op.updateMaskFields && op.updateMaskFields.length > 0) {
        write['updateMask'] = { fieldPaths: op.updateMaskFields };
      }
      if (tsFields.length > 0) {
        write['updateTransforms'] = tsFields.map((fieldPath) => ({
          fieldPath,
          setToServerValue: 'REQUEST_TIME',
        }));
      }
      return write;
    });

    const response = await this.fetchWithTimeout(`${this.baseUrl}:commit`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${idToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ writes }),
    });

    if (!response.ok) {
      const text = await response.text();
      if (
        response.status === 409 ||
        text.includes('FAILED_PRECONDITION') ||
        text.includes('ABORTED') ||
        text.includes('ALREADY_EXISTS')
      ) {
        throw new PlatformError(
          StandardErrorCode.CONFLICT,
          409,
          'Concurrent state modification detected; operation aborted.',
        );
      }
      if (response.status === 403) {
        throw new PlatformError(
          StandardErrorCode.FORBIDDEN,
          403,
          'Atomic batch commit rejected by security rules.',
        );
      }
      throw new PlatformError(
        StandardErrorCode.UPSTREAM_UNAVAILABLE,
        502,
        `Atomic batch commit failed (${response.status}).`,
        { detail: text.slice(0, 240) },
      );
    }
  }

  async pingReachability(): Promise<{ reachable: boolean; latencyMs: number; message: string }> {
    const start = performance.now();
    try {
      const url = `${this.baseUrl}/platform_settings/global`;
      const response = await this.fetchWithTimeout(url, { method: 'GET' });
      const latencyMs = Math.round(performance.now() - start);
      if (
        response.status === 200 ||
        response.status === 401 ||
        response.status === 403 ||
        response.status === 404
      ) {
        return {
          reachable: true,
          latencyMs,
          message: `Firestore endpoint active (HTTP ${response.status}).`,
        };
      }
      return {
        reachable: false,
        latencyMs,
        message: `Unexpected Firestore status ${response.status}.`,
      };
    } catch (error) {
      return {
        reachable: false,
        latencyMs: Math.round(performance.now() - start),
        message: error instanceof Error ? error.message : 'Network unreachable',
      };
    }
  }
}
