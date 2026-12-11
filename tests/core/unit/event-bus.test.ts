import { describe, expect, it } from 'vitest';
import { PlatformEventBus } from '../../../core/src/events/event-bus.ts';

describe('PlatformEventBus', () => {
  it('delivers typed events, supports unsubscribe, and isolates handler failures', async () => {
    const bus = new PlatformEventBus();
    const received: string[] = [];

    const unsub1 = bus.subscribe('core.config.updated', (payload, correlationId) => {
      received.push(`${payload.brandName}:${correlationId}`);
    });
    bus.subscribe('core.config.updated', () => {
      throw new Error('Non-fatal listener failure');
    });

    await bus.publish(
      'core.config.updated',
      {
        brandName: 'Custom Brand',
        brandSlug: 'custom-brand',
        maintenanceMode: false,
        updatedBy: 'uid_admin',
        at: new Date().toISOString(),
      },
      'corr_test_1',
    );

    expect(received).toEqual(['Custom Brand:corr_test_1']);
    expect(bus.getRecentDispatches().length).toBe(1);

    unsub1();
    await bus.publish(
      'core.config.updated',
      {
        brandName: 'Custom Brand 2',
        brandSlug: 'custom-brand-2',
        maintenanceMode: true,
        updatedBy: 'uid_admin',
        at: new Date().toISOString(),
      },
      'corr_test_2',
    );
    expect(received).toEqual(['Custom Brand:corr_test_1']);
  });
});
