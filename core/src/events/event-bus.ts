import type {
  EventEnvelope,
  EventPublishOptions,
  IEventBusContract,
  PlatformEventHandler,
  PlatformEventMap,
  PlatformEventName,
} from '../../../contracts/v1/core-api.ts';
import { IdManager } from '../ids/id-manager.ts';

export interface DispatchedEventRecord {
  eventId: string;
  event: PlatformEventName;
  sequence: number;
  correlationId: string;
  idempotencyKey: string;
  dispatchedAt: string;
  subscriberCount: number;
  deduplicated: boolean;
}

export interface DeadLetterRecord {
  eventId: string;
  event: PlatformEventName;
  correlationId: string;
  failedAt: string;
  attempts: number;
  error: string;
}

export class PlatformEventBus implements IEventBusContract {
  /**
   * Explicit durability contract: in-memory single-process bus only.
   * Events are NOT persisted across process restarts; upgrade to Redis Streams / Cloud Pub/Sub for durable delivery.
   */
  readonly mode = 'in-memory-non-durable' as const;

  private readonly handlers = new Map<
    PlatformEventName,
    Set<PlatformEventHandler<PlatformEventName>>
  >();
  private readonly recentEvents: DispatchedEventRecord[] = [];
  private readonly deadLetters: DeadLetterRecord[] = [];
  private readonly seenIdempotencyKeys = new Map<string, number>();
  private sequenceCounter = 0;
  private readonly maxHistory = 100;
  private readonly idempotencyTtlMs = 5 * 60 * 1000;

  subscribe<K extends PlatformEventName>(
    event: K,
    handler: PlatformEventHandler<K>,
  ): () => void {
    let set = this.handlers.get(event);
    if (!set) {
      set = new Set();
      this.handlers.set(event, set);
    }
    const typedHandler = handler as PlatformEventHandler<PlatformEventName>;
    set.add(typedHandler);
    return () => {
      set?.delete(typedHandler);
    };
  }

  private pruneIdempotencyCache(now: number): void {
    for (const [key, expiresAt] of this.seenIdempotencyKeys.entries()) {
      if (expiresAt <= now) {
        this.seenIdempotencyKeys.delete(key);
      }
    }
  }

  async publish<K extends PlatformEventName>(
    event: K,
    payload: PlatformEventMap[K],
    correlationId: string,
    options: EventPublishOptions = {},
  ): Promise<void> {
    const now = Date.now();
    this.pruneIdempotencyCache(now);

    const eventId = IdManager.generatePrefixedId('bus');
    const idempotencyKey = options.idempotencyKey || `${event}:${correlationId}:${eventId}`;

    if (options.idempotencyKey && this.seenIdempotencyKeys.has(idempotencyKey)) {
      this.recentEvents.unshift({
        eventId,
        event,
        sequence: this.sequenceCounter,
        correlationId,
        idempotencyKey,
        dispatchedAt: new Date(now).toISOString(),
        subscriberCount: 0,
        deduplicated: true,
      });
      if (this.recentEvents.length > this.maxHistory) {
        this.recentEvents.length = this.maxHistory;
      }
      return;
    }

    if (options.idempotencyKey) {
      this.seenIdempotencyKeys.set(idempotencyKey, now + this.idempotencyTtlMs);
    }

    this.sequenceCounter += 1;
    const envelope: EventEnvelope<K> = {
      eventId,
      event,
      sequence: this.sequenceCounter,
      correlationId,
      idempotencyKey,
      occurredAt: new Date(now).toISOString(),
      payload,
    };

    const set = this.handlers.get(event);
    const listeners = set ? [...set] : [];
    const maxAttempts = Math.min(Math.max((options.maxRetries ?? 1) + 1, 1), 3);

    this.recentEvents.unshift({
      eventId,
      event,
      sequence: envelope.sequence,
      correlationId,
      idempotencyKey,
      dispatchedAt: envelope.occurredAt,
      subscriberCount: listeners.length,
      deduplicated: false,
    });
    if (this.recentEvents.length > this.maxHistory) {
      this.recentEvents.length = this.maxHistory;
    }

    for (const listener of listeners) {
      let lastError: unknown = null;
      let delivered = false;
      for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
        try {
          await listener(
            payload,
            correlationId,
            envelope as EventEnvelope<PlatformEventName>,
          );
          delivered = true;
          break;
        } catch (error) {
          lastError = error;
        }
      }
      if (!delivered) {
        const message = lastError instanceof Error ? lastError.message : String(lastError);
        this.deadLetters.unshift({
          eventId,
          event,
          correlationId,
          failedAt: new Date().toISOString(),
          attempts: maxAttempts,
          error: message,
        });
        if (this.deadLetters.length > this.maxHistory) {
          this.deadLetters.length = this.maxHistory;
        }
        console.error(
          JSON.stringify({
            level: 'error',
            module: 'core.event-bus',
            event,
            eventId,
            correlationId,
            attempts: maxAttempts,
            error: message,
          }),
        );
      }
    }
  }

  getRecentDispatches(): DispatchedEventRecord[] {
    return [...this.recentEvents];
  }

  getDeadLetters(): DeadLetterRecord[] {
    return [...this.deadLetters];
  }
}
