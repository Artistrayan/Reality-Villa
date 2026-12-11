import { z } from 'zod';

export const CORE_API_VERSION = '1.0.0' as const;

export const ID_PATTERN = /^[a-zA-Z0-9_-]{3,128}$/;
export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export enum UserRole {
  SUPER_ADMIN = 'super_admin',
  ADMIN = 'admin',
  MODERATOR = 'moderator',
  OPERATOR = 'operator',
  CONTESTANT = 'contestant',
  SPECTATOR = 'spectator',
}

export enum AccountStatus {
  ACTIVE = 'active',
  SUSPENDED = 'suspended',
  PENDING = 'pending',
}

export enum PermissionScope {
  PLATFORM_READ = 'platform:read',
  PLATFORM_CONFIG_WRITE = 'platform:config:write',
  IDENTITY_SELF_READ = 'identity:self:read',
  IDENTITY_SELF_WRITE = 'identity:self:write',
  IDENTITY_ADMIN_READ = 'identity:admin:read',
  IDENTITY_ROLE_ASSIGN = 'identity:role:assign',
  SERVICE_REGISTRY_READ = 'service:registry:read',
  SERVICE_REGISTRY_WRITE = 'service:registry:write',
  SERVICE_HEALTH_PROBE = 'service:health:probe',
  AUDIT_READ_OWN = 'audit:read:own',
  AUDIT_READ_ALL = 'audit:read:all',
  AUDIT_WRITE = 'audit:write',
}

export enum ServiceStatus {
  HEALTHY = 'healthy',
  DEGRADED = 'degraded',
  UNREACHABLE = 'unreachable',
  REGISTERED = 'registered',
}

export enum AuditSeverity {
  INFO = 'info',
  WARN = 'warn',
  ERROR = 'error',
  CRITICAL = 'critical',
}

export enum StandardErrorCode {
  BAD_REQUEST = 'CORE_BAD_REQUEST',
  VALIDATION_FAILED = 'CORE_VALIDATION_FAILED',
  UNAUTHORIZED = 'CORE_UNAUTHORIZED',
  FORBIDDEN = 'CORE_FORBIDDEN',
  NOT_FOUND = 'CORE_NOT_FOUND',
  CONFLICT = 'CORE_CONFLICT',
  UPSTREAM_UNAVAILABLE = 'CORE_UPSTREAM_UNAVAILABLE',
  INTERNAL_ERROR = 'CORE_INTERNAL_ERROR',
}

export const UserPublicProfileSchema = z.object({
  uid: z.string().regex(ID_PATTERN),
  displayName: z.string().trim().min(1).max(80),
  role: z.nativeEnum(UserRole),
  status: z.nativeEnum(AccountStatus),
  createdAt: z.string().optional(),
  updatedAt: z.string().optional(),
});

export type UserPublicProfile = z.infer<typeof UserPublicProfileSchema>;

export const UserPrivateProfileSchema = z.object({
  uid: z.string().regex(ID_PATTERN),
  email: z.string().email().max(254),
  emailVerified: z.boolean(),
  lastLoginAt: z.string().optional(),
  createdAt: z.string().optional(),
  updatedAt: z.string().optional(),
});

export type UserPrivateProfile = z.infer<typeof UserPrivateProfileSchema>;

export const PlatformSettingsSchema = z.object({
  settingId: z.string().regex(ID_PATTERN),
  brandName: z.string().trim().min(2).max(80),
  brandSlug: z.string().trim().regex(SLUG_PATTERN).min(2).max(64),
  environment: z.enum(['development', 'staging', 'production']),
  apiVersion: z.string().trim().min(1).max(24),
  maintenanceMode: z.boolean(),
  defaultLocale: z.enum(['fa', 'en']),
  allowedModuleIds: z.array(z.string().regex(ID_PATTERN)).max(24),
  updatedBy: z.string().regex(ID_PATTERN),
  createdAt: z.string().optional(),
  updatedAt: z.string().optional(),
});

export type PlatformSettings = z.infer<typeof PlatformSettingsSchema>;

export const PlatformSettingsUpdateInputSchema = z.object({
  brandName: z.string().trim().min(2).max(80),
  brandSlug: z.string().trim().regex(SLUG_PATTERN).min(2).max(64),
  maintenanceMode: z.boolean(),
  defaultLocale: z.enum(['fa', 'en']),
  allowedModuleIds: z.array(z.string().regex(ID_PATTERN)).max(24),
});

export type PlatformSettingsUpdateInput = z.infer<typeof PlatformSettingsUpdateInputSchema>;

export const ServiceRegistrationInputSchema = z.object({
  serviceId: z.string().regex(ID_PATTERN),
  moduleName: z.string().trim().min(2).max(64),
  version: z.string().trim().min(1).max(32),
  baseUrl: z.string().url().max(256),
  healthPath: z.string().trim().min(1).max(128).startsWith('/'),
  capabilities: z.array(z.string().trim().min(1).max(64)).max(16),
});

export type ServiceRegistrationInput = z.infer<typeof ServiceRegistrationInputSchema>;

export interface ServiceRegistration extends ServiceRegistrationInput {
  status: ServiceStatus;
  ownerUid: string;
  lastCheckedAt: string | null;
  lastLatencyMs: number | null;
  createdAt?: string;
  updatedAt?: string;
}

export const AuditEventInputSchema = z.object({
  module: z.string().trim().min(2).max(48),
  action: z.string().trim().min(2).max(64),
  severity: z.nativeEnum(AuditSeverity),
  resourceType: z.string().trim().min(2).max(48),
  resourceId: z.string().trim().min(1).max(128),
  outcome: z.enum(['success', 'failure', 'denied']),
  summary: z.string().trim().min(1).max(280),
});

export type AuditEventInput = z.infer<typeof AuditEventInputSchema>;

export interface AuditEvent extends AuditEventInput {
  eventId: string;
  correlationId: string;
  actorUid: string;
  actorRole: UserRole;
  createdAt?: string;
}

export interface ApiEnvelope<T> {
  ok: boolean;
  apiVersion: string;
  correlationId: string;
  timestamp: string;
  data?: T;
  error?: {
    code: StandardErrorCode;
    message: string;
    details?: Record<string, unknown>;
  };
}

export interface HealthProbeReport {
  status: 'healthy' | 'degraded' | 'unhealthy';
  service: string;
  apiVersion: string;
  environment: string;
  uptimeSeconds: number;
  checks: {
    id: string;
    status: 'pass' | 'fail';
    latencyMs: number;
    message: string;
  }[];
  timestamp: string;
}
