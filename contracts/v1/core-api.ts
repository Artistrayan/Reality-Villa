import type {
  AccountStatus,
  ApiEnvelope,
  AuditEvent,
  AuditEventInput,
  HealthProbeReport,
  PermissionScope,
  PlatformSettings,
  PlatformSettingsUpdateInput,
  ServiceRegistration,
  ServiceRegistrationInput,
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

export interface IIdentityContract {
  verifyToken(bearerToken: string): Promise<VerifiedActor>;
  getProfile(uid: string): Promise<{ publicProfile: UserPublicProfile; privateProfile: UserPrivateProfile | null }>;
  assignRole(actor: VerifiedActor, targetUid: string, nextRole: UserRole): Promise<UserPublicProfile>;
}

export interface IAccessControlContract {
  hasPermission(role: UserRole, permission: PermissionScope): boolean;
  evaluate(request: AccessEvaluationRequest): AccessEvaluationResult;
}

export interface IConfigContract {
  getPlatformSettings(): Promise<PlatformSettings>;
  updatePlatformSettings(actor: VerifiedActor, input: PlatformSettingsUpdateInput): Promise<PlatformSettings>;
}

export interface IServiceRegistryContract {
  listServices(): Promise<ServiceRegistration[]>;
  registerService(actor: VerifiedActor, input: ServiceRegistrationInput): Promise<ServiceRegistration>;
  probeService(actor: VerifiedActor, serviceId: string): Promise<ServiceRegistration>;
}

export interface IAuditLoggerContract {
  record(actor: VerifiedActor, correlationId: string, input: AuditEventInput): Promise<AuditEvent>;
  listRecent(actor: VerifiedActor, limit?: number): Promise<AuditEvent[]>;
}

export interface PlatformEventMap {
  'core.identity.authenticated': { uid: string; role: UserRole; at: string };
  'core.rbac.role_changed': { targetUid: string; previousRole: UserRole; nextRole: UserRole; changedBy: string; at: string };
  'core.config.updated': { brandName: string; brandSlug: string; maintenanceMode: boolean; updatedBy: string; at: string };
  'core.service.registered': { serviceId: string; moduleName: string; version: string; at: string };
  'core.service.health_checked': { serviceId: string; status: string; latencyMs: number | null; at: string };
  'core.audit.recorded': { eventId: string; module: string; action: string; severity: string; at: string };
  // Reserved Stage 2-10 contracts (consumers subscribe without coupling to Core internals)
  'villa.world.zone_loaded': { villaId: string; zoneId: string; at: string };
  'multiplayer.session.player_joined': { villaId: string; uid: string; at: string };
  'season.state.transitioned': { seasonId: string; state: string; at: string };
  'voting.ballot.cast': { electionId: string; voterUid: string; at: string };
}

export type PlatformEventName = keyof PlatformEventMap;

export type PlatformEventHandler<K extends PlatformEventName> = (
  payload: PlatformEventMap[K],
  correlationId: string,
) => void | Promise<void>;

export interface IEventBusContract {
  publish<K extends PlatformEventName>(event: K, payload: PlatformEventMap[K], correlationId: string): Promise<void>;
  subscribe<K extends PlatformEventName>(event: K, handler: PlatformEventHandler<K>): () => void;
}

export type CoreApiResponse<T> = ApiEnvelope<T>;
export type CoreHealthResponse = ApiEnvelope<HealthProbeReport>;
