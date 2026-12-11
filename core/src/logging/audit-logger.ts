import type {
  IAuditLoggerContract,
  ICoreStorageProvider,
  VerifiedActor,
} from '../../../contracts/v1/core-api.ts';
import {
  AuditEventInputSchema,
  StandardErrorCode,
  type AuditEvent,
  type AuditEventInput,
} from '../../../shared/types/core.ts';
import { PlatformError } from '../errors/platform-error.ts';
import { IdManager } from '../ids/id-manager.ts';

export class AuditLoggerService implements IAuditLoggerContract {
  private readonly store: ICoreStorageProvider;

  constructor(store: ICoreStorageProvider) {
    this.store = store;
  }

  logStructured(entry: Record<string, unknown>): void {
    const level = typeof entry['severity'] === 'string' ? entry['severity'] : 'info';
    const line = JSON.stringify({
      timestamp: new Date().toISOString(),
      ...entry,
    });
    if (level === 'error' || level === 'critical') {
      console.error(line);
    } else {
      console.log(line);
    }
  }

  async record(
    actor: VerifiedActor,
    correlationId: string,
    rawInput: AuditEventInput,
    idToken: string,
  ): Promise<AuditEvent> {
    const parsed = AuditEventInputSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new PlatformError(
        StandardErrorCode.VALIDATION_FAILED,
        400,
        'Invalid audit event payload.',
      );
    }

    const eventId = IdManager.generatePrefixedId('evt');
    const safeCorrelationId = IdManager.isValidId(correlationId)
      ? correlationId
      : IdManager.generateCorrelationId();

    const record: AuditEvent = {
      eventId,
      correlationId: safeCorrelationId,
      actorUid: actor.uid,
      actorRole: actor.role,
      ...parsed.data,
    };

    this.logStructured({
      module: record.module,
      action: record.action,
      severity: record.severity,
      outcome: record.outcome,
      correlationId: record.correlationId,
      actorUid: record.actorUid,
      resourceType: record.resourceType,
      resourceId: record.resourceId,
    });

    return this.store.createDocumentWithServerTimestamps<AuditEvent>(
      'audit_events',
      eventId,
      record as unknown as Record<string, unknown>,
      ['createdAt'],
      idToken,
    );
  }

  async listForActor(
    actor: VerifiedActor,
    canReadAll: boolean,
    idToken: string,
    limit = 50,
  ): Promise<AuditEvent[]> {
    const events = canReadAll
      ? await this.store.listDocuments<AuditEvent>('audit_events', idToken, limit)
      : await this.store.queryByField<AuditEvent>(
          'audit_events',
          'actorUid',
          actor.uid,
          idToken,
          limit,
        );

    return events.sort((a, b) => {
      const ta = a.createdAt ? Date.parse(a.createdAt) : 0;
      const tb = b.createdAt ? Date.parse(b.createdAt) : 0;
      return tb - ta;
    });
  }
}
