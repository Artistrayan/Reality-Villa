import type {
  IEventBusContract,
  PlatformEventHandler,
  PlatformEventMap,
  PlatformEventName,
} from '../../../contracts/v1/core-api.ts';

export interface DispatchedEventRecord {
  event: PlatformEventName;
  correlationId: string;
  dispatchedAt: string;
  subscriberCount: number;
}

export class PlatformEventBus implements IEventBusContract {
  private readonly handlers = new Map<PlatformEventName, Set<PlatformEventHandler<PlatformEventName>>>();
  private readonly recentEvents: DispatchedEventRecord[] = [];
  private readonly maxHistory = 100;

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

  async publish<K extends PlatformEventName>(
    event: K,
    payload: PlatformEventMap[K],
    correlationId: string,
  ): Promise<void> {
    const set = this.handlers.get(event);
    const listeners = set ? [...set] : [];

    this.recentEvents.unshift({
      event,
      correlationId,
      dispatchedAt: new Date().toISOString(),
      subscriberCount: listeners.length,
    });
    if (this.recentEvents.length > this.maxHistory) {
      this.recentEvents.length = this.maxHistory;
    }

    await Promise.all(
      listeners.map(async (listener) => {
        try {
          await listener(payload, correlationId);
        } catch (error) {
          console.error(
            JSON.stringify({
              level: 'error',
              module: 'core.event-bus',
              event,
              correlationId,
              error: error instanceof Error ? error.message : String(error),
            }),
          );
        }
      }),
    );
  }

  getRecentDispatches(): DispatchedEventRecord[] {
    return [...this.recentEvents];
  }
}
