import crypto from 'node:crypto';
import { ID_PATTERN, StandardErrorCode } from '../../../shared/types/core.ts';
import { PlatformError } from '../errors/platform-error.ts';

export class IdManager {
  static isValidId(value: string): boolean {
    return ID_PATTERN.test(value);
  }

  static assertValidId(value: string, label = 'id'): string {
    if (!this.isValidId(value)) {
      throw new PlatformError(
        StandardErrorCode.VALIDATION_FAILED,
        400,
        `Invalid ${label}: must be 3-128 alphanumeric, underscore, or hyphen characters.`,
      );
    }
    return value;
  }

  static generatePrefixedId(prefix: string): string {
    const cleanPrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 16) || 'id';
    const timePart = Date.now().toString(36);
    const randomPart = crypto.randomBytes(6).toString('hex');
    return `${cleanPrefix}_${timePart}_${randomPart}`;
  }

  static generateCorrelationId(): string {
    return this.generatePrefixedId('corr');
  }
}
