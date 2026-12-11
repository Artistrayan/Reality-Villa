import { describe, expect, it } from 'vitest';
import { PlatformEventBus } from '../../../core/src/events/event-bus.ts';

describe('PlatformEventBus (Envelopes, Idempotency, Retry & Dead Letters)', () => {
  it('explicitly declares in-memory-non-durable mode and delivers ordered sequence envelopes', async () => {
    const bus = new PlatformEventBus();
    expect(bus.mode).toBe('in-memory-non-durable');

    const sequences: number[] = [];
    const unsub = bus.subscribe('core.config.updated', (_payload, _corr, envelope) => {
      if (envelope) sequences.push(envelope.sequence);
    });

    await bus.publish(
      'core.config.updated',
      {
        brandName: 'Brand A',
        brandSlug: 'brand-a',
        maintenanceMode: false,
        updatedBy: 'uid_1',
        at: new Date().toISOString(),
      },
      'corr_1',
    );
    await bus.publish(
      'core.config.updated',
      {
        brandName: 'Brand B',
        brandSlug: 'brand-b',
        maintenanceMode: false,
        updatedBy: 'uid_1',
        at: new Date().toISOString(),
      },
      'corr_2',
    );

    expect(sequences).toEqual([1, 2]);
    unsub();
  });

  it('deduplicates duplicate idempotencyKey deliveries', async () => {
    const bus = new PlatformEventBus();
    let count = 0;
    bus.subscribe('core.service.registered', () => {
      count += 1;
    });

    const payload = {
      serviceId: 'svc_1',
      moduleName: 'villa-world',
      version: '1.0.0',
      at: new Date().toISOString(),
    };

    await bus.publish('core.service.registered', payload, 'corr_a', {
      idempotencyKey: 'idem_svc_1',
    });
    await bus.publish('core.service.registered', payload, 'corr_a', {
      idempotencyKey: 'idem_svc_1',
    });

    expect(count).toBe(1);
    expect(bus.getRecentDispatches()[0]?.deduplicated).toBe(true);
  });

  it('retries transient failures and captures persistent failures in dead letters', async () => {
    const bus = new PlatformEventBus();
    let attempts = 0;

    bus.subscribe('core.service.health_checked', () => {
      attempts += 1;
      if (attempts < 2) {
        throw new Error('Transient handler error');
      }
    });

    bus.subscribe('core.service.health_checked', () => {
      throw new Error('Permanent handler failure');
    });

    await bus.publish(
      'core.service.health_checked',
      {
        serviceId: 'svc_1',
        status: 'healthy',
        latencyMs: 12,
        at: new Date().toISOString(),
      },
      'corr_retry',
      { maxRetries: 1 },
    );

    expect(attempts).toBe(2);
    expect(bus.getDeadLetters().length).toBe(1);
    expect(bus.getDeadLetters()[0]?.error).toContain('Permanent handler failure');
  });
});
