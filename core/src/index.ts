export {
  createCorePlatform,
  type CorePlatformContainer,
  type CorePlatformOptions,
} from './api/v1-router.ts';
export { PlatformConfigService, type PublicBrandConfig } from './config/platform-config.ts';
export { PlatformError, buildErrorEnvelope, buildSuccessEnvelope } from './errors/platform-error.ts';
export {
  PlatformEventBus,
  type DeadLetterRecord,
  type DispatchedEventRecord,
} from './events/event-bus.ts';
export { IdManager } from './ids/id-manager.ts';
export {
  IdentityService,
  resolveBootstrapAdminEmail,
  validateDecodedClaimsForProject,
  type AuthenticatedContext,
} from './identity/firebase-verifier.ts';
export { AuditLoggerService } from './logging/audit-logger.ts';
export {
  createCorsMiddleware,
  createRateLimiter,
  getAllowedOrigins,
  securityHeadersMiddleware,
} from './middleware/security.ts';
export { AccessControlService } from './rbac/access-control.ts';
export {
  ServiceRegistryService,
  assertSafeServiceUrl,
  assertSafeServiceUrlAndResolve,
  isBlockedIpAddress,
} from './registry/service-registry.ts';
export { FirestoreRestClient } from './storage/firestore-rest.ts';
export { FirestoreCoreStorage } from './storage/firestore-storage-provider.ts';
