import { describe, expect, it } from 'vitest';
import { IdManager } from '../../../core/src/ids/id-manager.ts';
import { PlatformError } from '../../../core/src/errors/platform-error.ts';

describe('IdManager', () => {
  it('generates valid prefixed IDs and correlation IDs', () => {
    const evtId = IdManager.generatePrefixedId('evt');
    const corrId = IdManager.generateCorrelationId();

    expect(evtId.startsWith('evt_')).toBe(true);
    expect(corrId.startsWith('corr_')).toBe(true);
    expect(IdManager.isValidId(evtId)).toBe(true);
    expect(IdManager.isValidId(corrId)).toBe(true);
  });

  it('rejects oversized, empty, or path-traversal IDs', () => {
    expect(IdManager.isValidId('ab')).toBe(false);
    expect(IdManager.isValidId('../etc/passwd')).toBe(false);
    expect(IdManager.isValidId('x'.repeat(129))).toBe(false);
    expect(() => IdManager.assertValidId('bad/id', 'serviceId')).toThrow(PlatformError);
  });
});
