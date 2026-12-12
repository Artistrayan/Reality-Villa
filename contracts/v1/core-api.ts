import type {
  AccountStatus,
  ApiEnvelope,
  AuditEvent,
  AuditEventInput,
  HealthProbeReport,
  PermissionScope,
  PlatformSettings,
  ServiceRegistration,
  UserPrivateProfile,
  UserPublicProfile,
  UserRole,
} from '../../shared/types/core.ts';

export type PlannedModuleId =
  | 'core'
  | 'villa-world'
  | 'multiplayer'
  | 'avatar'
  | 'voice'
  | 'spectator'
  | 'camera-streaming'
  | 'season-management'
  | 'voting'
  | 'administration'
  | 'android-client';

export interface ModuleManifest {
  moduleId: PlannedModuleId;
  displayName: string;
  version: string;
  contractVersion: '1.0.0';
  ownerBoundary: string;
  dependsOn: PlannedModuleId[];
  exposedCapabilities: string[];
}

export interface DecodedTokenClaims {
  uid: string;
  email?: string;
  email_verified?: boolean;
  name?: string;
  aud?: string | string[];
  iss?: string;
  [key: string]: unknown;
}

export interface VerifiedActor {
  uid: string;
  email: string;
  emailVerified: boolean;
  displayName: string;
  role: UserRole;
  status: AccountStatus;
}

export interface AccessEvaluationRequest {
  actor: VerifiedActor;
  permission: PermissionScope;
  resourceOwnerUid?: string;
}

export interface AccessEvaluationResult {
  allowed: boolean;
  reason: string;
  evaluatedRole: UserRole;
  requiredPermission: PermissionScope;
}

export interface VersionedDocument<T> {
  data: T;
  versionToken?: string;
}

export interface BatchWriteOperation {
  type: 'create' | 'update' | 'delete';
  collectionPath: string;
  docId: string;
  data?: Record<string, unknown>;
  updateMaskFields?: string[];
  serverTimestampFields?: string[];
  expectedVersionToken?: string;
}

/**
 * Persistence abstraction decoupling Core and Stage 2-10 modules from Firestore vs PostgreSQL.
 * Swapping FirestoreCoreStorage for a PostgreSQL adapter preserves all Core logic and contracts.
 */
export interface ICoreStorageProvider {
  readonly engine: 'firestore' | 'postgresql' | 'local-file';
  getDocument<T>(collectionPath: string, docId: string, authContext?: string): Promise<T | null>;
  getDocumentWithVersion<T>(
    collectionPath: string,
    docId: string,
    authContext?: string,
  ): Promise<VersionedDocument<T> | null>;
  listDocuments<T>(collectionPath: string, authContext?: string, pageSize?: number): Promise<T[]>;
  queryByField<T>(
    collectionPath: string,
    fieldPath: string,
    value: string | number | boolean,
    authContext?: string,
    limit?: number,
  ): Promise<T[]>;
  createDocumentWithServerTimestamps<T>(
    collectionPath: string,
    docId: string,
    data: Record<string, unknown>,
    serverTimestampFields: string[],
    authContext?: string,
  ): Promise<T>;
  updateDocumentWithServerTimestamp<T>(
    collectionPath: string,
    docId: string,
    updates: Record<string, unknown>,
    serverTimestampFields: string[],
    authContext?: string,
  ): Promise<T>;
  deleteDocument(collectionPath: string, docId: string, authContext?: string): Promise<void>;
  commitBatch(operations: BatchWriteOperation[], authContext?: string): Promise<void>;
  pingReachability(): Promise<{ reachable: boolean; latencyMs: number; message: string }>;
}

export interface IIdentityContract {
  verifyBearerToken(
    authHeader: string | undefined,
  ): Promise<{ decoded: DecodedTokenClaims; idToken: string }>;
  syncAndResolveActor(decoded: DecodedTokenClaims, authContext: string): Promise<VerifiedActor>;
  getFullProfile(
    uid: string,
    authContext: string,
  ): Promise<{
    publicProfile: UserPublicProfile | null;
    privateProfile: UserPrivateProfile | null;
  }>;
  updateOwnDisplayName(
    uid: string,
    displayName: string,
    authContext: string,
  ): Promise<UserPublicProfile>;
  listPublicUsers(authContext: string): Promise<UserPublicProfile[]>;
  assignRoleAndStatus(
    actor: VerifiedActor,
    targetUid: string,
    nextRole: UserRole,
    nextStatus: AccountStatus,
    authContext: string,
  ): Promise<{ previousRole: UserRole; updated: UserPublicProfile }>;
}

export interface IAccessControlContract {
  getPermissionsForRole(role: UserRole): PermissionScope[];
  getRoleMatrix(): Record<UserRole, PermissionScope[]>;
  hasPermission(role: UserRole, permission: PermissionScope): boolean;
  evaluate(request: AccessEvaluationRequest): AccessEvaluationResult;
  assertAccess(request: AccessEvaluationRequest): void;
  assertRoleAssignmentAllowed(
    actorRole: UserRole,
    targetCurrentRole: UserRole,
    nextRole: UserRole,
  ): void;
}

export interface PublicBrandMetadata {
  brandName: string;
  brandSlug: string;
  environment: 'development' | 'staging' | 'production';
  apiVersion: string;
}

export interface IConfigContract {
  getPublicBrandConfig(): PublicBrandMetadata;
  getSettings(actor: VerifiedActor, authContext: string): Promise<PlatformSettings>;
  updateSettings(
    actor: VerifiedActor,
    rawInput: unknown,
    authContext: string,
  ): Promise<PlatformSettings>;
}

export interface IServiceRegistryContract {
  listServices(authContext: string): Promise<ServiceRegistration[]>;
  registerService(
    actor: VerifiedActor,
    rawInput: unknown,
    authContext: string,
  ): Promise<ServiceRegistration>;
  probeService(serviceId: string, authContext: string): Promise<ServiceRegistration>;
}

export interface IAuditLoggerContract {
  logStructured(entry: Record<string, unknown>): void;
  record(
    actor: VerifiedActor,
    correlationId: string,
    rawInput: AuditEventInput,
    authContext: string,
  ): Promise<AuditEvent>;
  listForActor(
    actor: VerifiedActor,
    canReadAll: boolean,
    authContext: string,
    limit?: number,
  ): Promise<AuditEvent[]>;
}

export interface PlatformEventMap {
  'core.identity.authenticated': { uid: string; role: UserRole; at: string };
  'core.rbac.role_changed': {
    targetUid: string;
    previousRole: UserRole;
    nextRole: UserRole;
    changedBy: string;
    at: string;
  };
  'core.config.updated': {
    brandName: string;
    brandSlug: string;
    maintenanceMode: boolean;
    updatedBy: string;
    at: string;
  };
  'core.service.registered': {
    serviceId: string;
    moduleName: string;
    version: string;
    at: string;
  };
  'core.service.health_checked': {
    serviceId: string;
    status: string;
    latencyMs: number | null;
    at: string;
  };
  'core.audit.recorded': {
    eventId: string;
    module: string;
    action: string;
    severity: string;
    at: string;
  };
  // Reserved Stage 2-10 contracts (consumers subscribe without coupling to Core internals)
  'villa.world.zone_loaded': { villaId: string; zoneId: string; at: string };
  'multiplayer.session.player_joined': { villaId: string; uid: string; at: string };
  'season.state.transitioned': { seasonId: string; state: string; at: string };
  'voting.ballot.cast': { electionId: string; voterUid: string; at: string };
}

export type PlatformEventName = keyof PlatformEventMap;

export interface EventPublishOptions {
  idempotencyKey?: string;
  maxRetries?: number;
}

export interface EventEnvelope<K extends PlatformEventName = PlatformEventName> {
  eventId: string;
  event: K;
  sequence: number;
  correlationId: string;
  idempotencyKey: string;
  occurredAt: string;
  payload: PlatformEventMap[K];
}

export type PlatformEventHandler<K extends PlatformEventName> = (
  payload: PlatformEventMap[K],
  correlationId: string,
  envelope?: EventEnvelope<K>,
) => void | Promise<void>;

export interface IEventBusContract {
  readonly mode: 'in-memory-non-durable';
  publish<K extends PlatformEventName>(
    event: K,
    payload: PlatformEventMap[K],
    correlationId: string,
    options?: EventPublishOptions,
  ): Promise<void>;
  subscribe<K extends PlatformEventName>(event: K, handler: PlatformEventHandler<K>): () => void;
}

export type CoreApiResponse<T> = ApiEnvelope<T>;
export type CoreHealthResponse = ApiEnvelope<HealthProbeReport>;
