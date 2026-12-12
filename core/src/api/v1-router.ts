import express, { type NextFunction, type Request, type Response, type Router } from 'express';
import { z } from 'zod';
import type { ICoreStorageProvider, VerifiedActor } from '../../../contracts/v1/core-api.ts';
import {
  AccountStatus,
  AuditSeverity,
  CORE_API_VERSION,
  PermissionScope,
  StandardErrorCode,
  UserRole,
  type HealthProbeReport,
} from '../../../shared/types/core.ts';
import { PlatformConfigService } from '../config/platform-config.ts';
import {
  PlatformError,
  coreErrorMiddleware,
  sendSuccess,
} from '../errors/platform-error.ts';
import { PlatformEventBus } from '../events/event-bus.ts';
import { IdManager } from '../ids/id-manager.ts';
import { IdentityService } from '../identity/firebase-verifier.ts';
import { AuditLoggerService } from '../logging/audit-logger.ts';
import {
  createCorsMiddleware,
  createRateLimiter,
  securityHeadersMiddleware,
} from '../middleware/security.ts';
import { AccessControlService } from '../rbac/access-control.ts';
import { ServiceRegistryService } from '../registry/service-registry.ts';
import { FirestoreCoreStorage } from '../storage/firestore-storage-provider.ts';

interface CoreAuthedRequest extends Request {
  coreActor?: VerifiedActor;
  coreIdToken?: string;
}

const RoleAssignmentSchema = z.object({
  role: z.nativeEnum(UserRole),
  status: z.nativeEnum(AccountStatus),
});

const DisplayNameUpdateSchema = z.object({
  displayName: z.string().trim().min(1).max(80),
});

export interface CorePlatformOptions {
  storage?: ICoreStorageProvider;
  rateLimitMax?: number;
  rateLimitWindowMs?: number;
  firebaseEnabled?: boolean;
  authEnabled?: boolean;
}

export interface CorePlatformContainer {
  router: Router;
  store: ICoreStorageProvider;
  identity: IdentityService;
  rbac: AccessControlService;
  config: PlatformConfigService;
  events: PlatformEventBus;
  audit: AuditLoggerService;
  registry: ServiceRegistryService;
  firebaseEnabled: boolean;
  authEnabled: boolean;
  buildHealthReport: () => Promise<HealthProbeReport>;
}

export function createCorePlatform(options: CorePlatformOptions = {}): CorePlatformContainer {
  const startedAtMs = Date.now();
  const store = options.storage ?? new FirestoreCoreStorage();
  const firebaseEnabled = options.firebaseEnabled ?? store.engine === 'firestore';
  const authEnabled = options.authEnabled ?? true;
  const rbac = new AccessControlService();
  const identity = new IdentityService(store, rbac);
  const config = new PlatformConfigService(store);
  const events = new PlatformEventBus();
  const audit = new AuditLoggerService(store);

  const buildHealthReport = async (): Promise<HealthProbeReport> => {
    const publicCfg = config.getPublicBrandConfig();
    const firestorePing = await store.pingReachability();
    const checks: HealthProbeReport['checks'] = [
      {
        id: 'core-process',
        status: 'pass',
        latencyMs: 0,
        message: 'Core Platform runtime active.',
      },
      {
        id: `storage-${store.engine}`,
        status: firestorePing.reachable ? 'pass' : 'fail',
        latencyMs: firestorePing.latencyMs,
        message: firestorePing.message,
      },
    ];

    const allPass = checks.every((c) => c.status === 'pass');

    return {
      status: allPass ? 'healthy' : 'degraded',
      service: 'core-platform',
      apiVersion: CORE_API_VERSION,
      environment: publicCfg.environment,
      uptimeSeconds: Math.floor((Date.now() - startedAtMs) / 1000),
      checks,
      timestamp: new Date().toISOString(),
    };
  };

  const registry = new ServiceRegistryService(store, buildHealthReport);

  const router = express.Router();

  // Security headers, correlation ID, API version, CORS, and rate limiting
  router.use(securityHeadersMiddleware);
  router.use((req: Request, res: Response, next: NextFunction) => {
    const incomingCorr = req.header('x-correlation-id');
    const correlationId =
      incomingCorr && IdManager.isValidId(incomingCorr)
        ? incomingCorr
        : IdManager.generateCorrelationId();

    res.locals['correlationId'] = correlationId;
    res.setHeader('X-Correlation-Id', correlationId);
    res.setHeader('X-API-Version', CORE_API_VERSION);
    next();
  });

  router.use(createCorsMiddleware());

  const windowMs =
    options.rateLimitWindowMs ?? Number(process.env['CORE_RATE_LIMIT_WINDOW_MS'] || 60000);
  const maxReqs =
    options.rateLimitMax ?? Number(process.env['CORE_RATE_LIMIT_MAX_REQUESTS'] || 120);
  const apiLimiter = createRateLimiter({ windowMs, maxRequests: maxReqs, keyPrefix: 'core-api' });
  router.use(apiLimiter);

  const strictMutationLimiter = createRateLimiter({
    windowMs,
    maxRequests: Math.max(5, Math.floor(maxReqs / 4)),
    keyPrefix: 'core-mutation',
  });

  router.use(express.json({ limit: '64kb' }));

  const recordDeniedAuditSafely = async (
    req: CoreAuthedRequest,
    correlationId: string,
    action: string,
    resourceType: string,
    resourceId: string,
    summary: string,
  ): Promise<void> => {
    if (!req.coreActor || !req.coreIdToken) return;
    try {
      await audit.record(
        req.coreActor,
        correlationId,
        {
          module: 'core',
          action,
          severity: AuditSeverity.WARN,
          resourceType,
          resourceId,
          outcome: 'denied',
          summary: summary.slice(0, 280),
        },
        req.coreIdToken,
      );
    } catch {
      // Structured stdout fallback if audit storage is degraded during a denial
      audit.logStructured({
        module: 'core',
        action,
        severity: 'warn',
        outcome: 'denied',
        correlationId,
        actorUid: req.coreActor.uid,
        resourceType,
        resourceId,
      });
    }
  };

  const requireAuth = async (
    req: CoreAuthedRequest,
    _res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      if (!authEnabled) {
        throw new PlatformError(
          StandardErrorCode.UPSTREAM_UNAVAILABLE,
          503,
          'Authentication is temporarily disabled on this server (CORE_AUTH_ENABLED=false).',
        );
      }
      const { decoded, idToken } = await identity.verifyBearerToken(req.headers.authorization);
      const actor = await identity.syncAndResolveActor(decoded, idToken);
      if (actor.status !== AccountStatus.ACTIVE) {
        throw new PlatformError(
          StandardErrorCode.FORBIDDEN,
          403,
          `Account status '${actor.status}' is not active.`,
        );
      }
      req.coreActor = actor;
      req.coreIdToken = idToken;
      next();
    } catch (error) {
      next(error);
    }
  };

  const requirePermission =
    (permission: PermissionScope) =>
    async (req: CoreAuthedRequest, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.coreActor) {
          throw new PlatformError(StandardErrorCode.UNAUTHORIZED, 401, 'Authentication required.');
        }
        rbac.assertAccess({ actor: req.coreActor, permission });
        next();
      } catch (error) {
        if (error instanceof PlatformError && error.httpStatus === 403 && req.coreActor) {
          const correlationId = String(res.locals['correlationId'] || IdManager.generateCorrelationId());
          await recordDeniedAuditSafely(
            req,
            correlationId,
            'rbac_permission_denied',
            'api_route',
            req.path || 'core',
            `Denied '${req.coreActor.role}' missing '${permission}' on ${req.method} ${req.path}.`,
          );
        }
        next(error);
      }
    };

  // Health & Liveness / Readiness
  router.get('/health/live', (_req: Request, res: Response) => {
    const correlationId = String(res.locals['correlationId']);
    sendSuccess(
      res,
      200,
      {
        status: 'alive',
        apiVersion: CORE_API_VERSION,
        storageEngine: store.engine,
        firebaseEnabled,
        authEnabled,
        eventBusMode: events.mode,
        rateLimiterMode: apiLimiter.mode,
        uptimeSeconds: Math.floor((Date.now() - startedAtMs) / 1000),
      },
      correlationId,
    );
  });

  router.get('/health/ready', async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const correlationId = String(res.locals['correlationId']);
      const report = await buildHealthReport();
      sendSuccess(res, report.status === 'healthy' ? 200 : 503, report, correlationId);
    } catch (error) {
      next(error);
    }
  });

  router.get('/health', async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const correlationId = String(res.locals['correlationId']);
      const report = await buildHealthReport();
      sendSuccess(res, report.status === 'healthy' ? 200 : 503, report, correlationId);
    } catch (error) {
      next(error);
    }
  });

  // OpenAPI 3.1 Contract Discovery
  router.get('/openapi.json', (_req: Request, res: Response) => {
    const publicCfg = config.getPublicBrandConfig();
    res.json({
      openapi: '3.1.0',
      info: {
        title: `${publicCfg.brandName} — Core Platform API`,
        version: CORE_API_VERSION,
        description:
          'Authoritative Core Platform module APIs: identity, RBAC, global config, service registry, audit logging, and health probes.',
      },
      servers: [{ url: '/api/v1/core' }],
      components: {
        securitySchemes: {
          bearerAuth: {
            type: 'http',
            scheme: 'bearer',
            bearerFormat: 'JWT',
          },
        },
        responses: {
          Unauthorized: { description: 'Missing, invalid, or wrong-project Firebase ID token' },
          Forbidden: { description: 'Insufficient RBAC permissions or unverified email' },
          ValidationError: { description: 'Request failed Zod schema validation' },
          RateLimited: { description: 'Too many requests within rate-limit window (429)' },
        },
      },
      paths: {
        '/health': {
          get: {
            summary: 'System health and dependency readiness report',
            responses: { '200': { description: 'Healthy' }, '503': { description: 'Degraded' } },
          },
        },
        '/health/live': {
          get: {
            summary: 'Process liveness check',
            responses: { '200': { description: 'Alive' } },
          },
        },
        '/health/ready': {
          get: {
            summary: 'Dependency readiness check',
            responses: { '200': { description: 'Ready' }, '503': { description: 'Degraded' } },
          },
        },
        '/config/public': {
          get: {
            summary: 'Public configurable platform branding',
            responses: { '200': { description: 'Public brand metadata' } },
          },
        },
        '/config': {
          get: {
            summary: 'Read full global platform settings',
            security: [{ bearerAuth: [] }],
            responses: {
              '200': { description: 'Global settings' },
              '401': { $ref: '#/components/responses/Unauthorized' },
              '403': { $ref: '#/components/responses/Forbidden' },
            },
          },
          put: {
            summary: 'Update global platform branding and controls (admin)',
            security: [{ bearerAuth: [] }],
            requestBody: {
              required: true,
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    required: [
                      'brandName',
                      'brandSlug',
                      'maintenanceMode',
                      'defaultLocale',
                      'allowedModuleIds',
                    ],
                  },
                },
              },
            },
            responses: {
              '200': { description: 'Updated settings' },
              '400': { $ref: '#/components/responses/ValidationError' },
              '401': { $ref: '#/components/responses/Unauthorized' },
              '403': { $ref: '#/components/responses/Forbidden' },
            },
          },
        },
        '/identity/me': {
          get: {
            summary: 'Verify token and retrieve synchronized profile + permissions',
            security: [{ bearerAuth: [] }],
            responses: {
              '200': { description: 'Verified actor profile' },
              '401': { $ref: '#/components/responses/Unauthorized' },
              '403': { $ref: '#/components/responses/Forbidden' },
            },
          },
          patch: {
            summary: 'Update caller display name',
            security: [{ bearerAuth: [] }],
            requestBody: {
              required: true,
              content: {
                'application/json': {
                  schema: { type: 'object', required: ['displayName'] },
                },
              },
            },
            responses: {
              '200': { description: 'Updated profile' },
              '400': { $ref: '#/components/responses/ValidationError' },
              '401': { $ref: '#/components/responses/Unauthorized' },
            },
          },
        },
        '/identity/users': {
          get: {
            summary: 'List operational user profiles (admin/moderator)',
            security: [{ bearerAuth: [] }],
            responses: {
              '200': { description: 'User list' },
              '401': { $ref: '#/components/responses/Unauthorized' },
              '403': { $ref: '#/components/responses/Forbidden' },
            },
          },
        },
        '/identity/users/{uid}/role': {
          patch: {
            summary: 'Assign user role and status (admin/super_admin hierarchy)',
            security: [{ bearerAuth: [] }],
            parameters: [{ name: 'uid', in: 'path', required: true, schema: { type: 'string' } }],
            requestBody: {
              required: true,
              content: {
                'application/json': {
                  schema: { type: 'object', required: ['role', 'status'] },
                },
              },
            },
            responses: {
              '200': { description: 'Updated role' },
              '400': { $ref: '#/components/responses/ValidationError' },
              '401': { $ref: '#/components/responses/Unauthorized' },
              '403': { $ref: '#/components/responses/Forbidden' },
            },
          },
        },
        '/rbac/matrix': {
          get: {
            summary: 'Retrieve canonical role-permission matrix',
            security: [{ bearerAuth: [] }],
            responses: {
              '200': { description: 'Role matrix' },
              '401': { $ref: '#/components/responses/Unauthorized' },
            },
          },
        },
        '/services': {
          get: {
            summary: 'List registered module services',
            security: [{ bearerAuth: [] }],
            responses: {
              '200': { description: 'Registered services' },
              '401': { $ref: '#/components/responses/Unauthorized' },
              '403': { $ref: '#/components/responses/Forbidden' },
            },
          },
          post: {
            summary: 'Register or update a module service endpoint (admin)',
            security: [{ bearerAuth: [] }],
            requestBody: {
              required: true,
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    required: ['serviceId', 'moduleName', 'version', 'baseUrl', 'healthPath', 'capabilities'],
                  },
                },
              },
            },
            responses: {
              '201': { description: 'Registered service' },
              '400': { $ref: '#/components/responses/ValidationError' },
              '401': { $ref: '#/components/responses/Unauthorized' },
              '403': { $ref: '#/components/responses/Forbidden' },
            },
          },
        },
        '/services/{serviceId}/probe': {
          post: {
            summary: 'Probe live service health endpoint (SSRF-guarded)',
            security: [{ bearerAuth: [] }],
            parameters: [{ name: 'serviceId', in: 'path', required: true, schema: { type: 'string' } }],
            responses: {
              '200': { description: 'Probe result' },
              '401': { $ref: '#/components/responses/Unauthorized' },
              '403': { $ref: '#/components/responses/Forbidden' },
              '404': { description: 'Service not found' },
            },
          },
        },
        '/audit': {
          get: {
            summary: 'List immutable audit events scoped to role permissions',
            security: [{ bearerAuth: [] }],
            responses: {
              '200': { description: 'Audit event entries' },
              '401': { $ref: '#/components/responses/Unauthorized' },
              '403': { $ref: '#/components/responses/Forbidden' },
            },
          },
        },
      },
    });
  });

  // Public Configuration (Brand Name & Environment)
  router.get('/config/public', (_req: Request, res: Response) => {
    const correlationId = String(res.locals['correlationId']);
    sendSuccess(
      res,
      200,
      {
        ...config.getPublicBrandConfig(),
        firebaseEnabled,
        authEnabled,
      },
      correlationId,
    );
  });

  // Authenticated Global Configuration
  router.get(
    '/config',
    requireAuth,
    requirePermission(PermissionScope.PLATFORM_READ),
    async (req: CoreAuthedRequest, res: Response, next: NextFunction) => {
      try {
        const correlationId = String(res.locals['correlationId']);
        const settings = await config.getSettings(req.coreActor!, req.coreIdToken!);
        sendSuccess(res, 200, settings, correlationId);
      } catch (error) {
        next(error);
      }
    },
  );

  router.put(
    '/config',
    strictMutationLimiter,
    requireAuth,
    requirePermission(PermissionScope.PLATFORM_CONFIG_WRITE),
    async (req: CoreAuthedRequest, res: Response, next: NextFunction) => {
      try {
        const correlationId = String(res.locals['correlationId']);
        const actor = req.coreActor!;
        const idToken = req.coreIdToken!;
        const updated = await config.updateSettings(actor, req.body, idToken);

        await events.publish(
          'core.config.updated',
          {
            brandName: updated.brandName,
            brandSlug: updated.brandSlug,
            maintenanceMode: updated.maintenanceMode,
            updatedBy: actor.uid,
            at: new Date().toISOString(),
          },
          correlationId,
        );

        await audit.record(
          actor,
          correlationId,
          {
            module: 'core',
            action: 'platform_config_updated',
            severity: AuditSeverity.INFO,
            resourceType: 'platform_settings',
            resourceId: updated.settingId,
            outcome: 'success',
            summary: `Updated platform settings for brand '${updated.brandName}' (${updated.brandSlug}).`,
          },
          idToken,
        );

        sendSuccess(res, 200, updated, correlationId);
      } catch (error) {
        next(error);
      }
    },
  );

  // Identity & Profile Routes
  router.get(
    '/identity/me',
    requireAuth,
    requirePermission(PermissionScope.IDENTITY_SELF_READ),
    async (req: CoreAuthedRequest, res: Response, next: NextFunction) => {
      try {
        const correlationId = String(res.locals['correlationId']);
        const actor = req.coreActor!;
        const idToken = req.coreIdToken!;
        const profile = await identity.getFullProfile(actor.uid, idToken);
        const permissions = rbac.getPermissionsForRole(actor.role);

        await events.publish(
          'core.identity.authenticated',
          { uid: actor.uid, role: actor.role, at: new Date().toISOString() },
          correlationId,
        );

        sendSuccess(
          res,
          200,
          {
            actor,
            permissions,
            publicProfile: profile.publicProfile,
            privateProfile: profile.privateProfile,
          },
          correlationId,
        );
      } catch (error) {
        next(error);
      }
    },
  );

  router.patch(
    '/identity/me',
    strictMutationLimiter,
    requireAuth,
    requirePermission(PermissionScope.IDENTITY_SELF_WRITE),
    async (req: CoreAuthedRequest, res: Response, next: NextFunction) => {
      try {
        const correlationId = String(res.locals['correlationId']);
        const parsed = DisplayNameUpdateSchema.safeParse(req.body);
        if (!parsed.success) {
          throw new PlatformError(
            StandardErrorCode.VALIDATION_FAILED,
            400,
            'Display name must be 1 to 80 characters.',
          );
        }

        const actor = req.coreActor!;
        const idToken = req.coreIdToken!;
        const updated = await identity.updateOwnDisplayName(
          actor.uid,
          parsed.data.displayName,
          idToken,
        );

        await audit.record(
          actor,
          correlationId,
          {
            module: 'core',
            action: 'profile_display_name_updated',
            severity: AuditSeverity.INFO,
            resourceType: 'users_public',
            resourceId: actor.uid,
            outcome: 'success',
            summary: `Updated display name to '${updated.displayName}'.`,
          },
          idToken,
        );

        sendSuccess(res, 200, updated, correlationId);
      } catch (error) {
        next(error);
      }
    },
  );

  router.get(
    '/identity/users',
    requireAuth,
    requirePermission(PermissionScope.IDENTITY_ADMIN_READ),
    async (req: CoreAuthedRequest, res: Response, next: NextFunction) => {
      try {
        const correlationId = String(res.locals['correlationId']);
        const users = await identity.listPublicUsers(req.coreIdToken!);
        sendSuccess(res, 200, { users }, correlationId);
      } catch (error) {
        next(error);
      }
    },
  );

  router.patch(
    '/identity/users/:uid/role',
    strictMutationLimiter,
    requireAuth,
    requirePermission(PermissionScope.IDENTITY_ROLE_ASSIGN),
    async (req: CoreAuthedRequest, res: Response, next: NextFunction) => {
      try {
        const correlationId = String(res.locals['correlationId']);
        const targetUid = String(req.params['uid'] || '');
        const parsed = RoleAssignmentSchema.safeParse(req.body);
        if (!parsed.success) {
          throw new PlatformError(
            StandardErrorCode.VALIDATION_FAILED,
            400,
            'Invalid role or account status.',
          );
        }

        const actor = req.coreActor!;
        const idToken = req.coreIdToken!;
        let assignmentResult: { previousRole: UserRole; updated: Awaited<ReturnType<typeof identity.assignRoleAndStatus>>['updated'] };
        try {
          assignmentResult = await identity.assignRoleAndStatus(
            actor,
            targetUid,
            parsed.data.role,
            parsed.data.status,
            idToken,
          );
        } catch (err) {
          if (err instanceof PlatformError && err.httpStatus === 403) {
            await recordDeniedAuditSafely(
              req,
              correlationId,
              'rbac_role_escalation_denied',
              'users_public',
              targetUid,
              `Denied role change to '${parsed.data.role}' by '${actor.role}': ${err.message}`,
            );
          }
          throw err;
        }
        const { previousRole, updated } = assignmentResult;

        await events.publish(
          'core.rbac.role_changed',
          {
            targetUid,
            previousRole,
            nextRole: updated.role,
            changedBy: actor.uid,
            at: new Date().toISOString(),
          },
          correlationId,
        );

        await audit.record(
          actor,
          correlationId,
          {
            module: 'core',
            action: 'rbac_role_assigned',
            severity: AuditSeverity.WARN,
            resourceType: 'users_public',
            resourceId: targetUid,
            outcome: 'success',
            summary: `Changed role from '${previousRole}' to '${updated.role}' (status '${updated.status}').`,
          },
          idToken,
        );

        sendSuccess(res, 200, updated, correlationId);
      } catch (error) {
        next(error);
      }
    },
  );

  // RBAC Matrix
  router.get('/rbac/matrix', requireAuth, (_req: CoreAuthedRequest, res: Response) => {
    const correlationId = String(res.locals['correlationId']);
    sendSuccess(res, 200, { matrix: rbac.getRoleMatrix() }, correlationId);
  });

  // Service Registry & Probing
  router.get(
    '/services',
    requireAuth,
    requirePermission(PermissionScope.SERVICE_REGISTRY_READ),
    async (req: CoreAuthedRequest, res: Response, next: NextFunction) => {
      try {
        const correlationId = String(res.locals['correlationId']);
        const services = await registry.listServices(req.coreIdToken!);
        sendSuccess(res, 200, { services }, correlationId);
      } catch (error) {
        next(error);
      }
    },
  );

  router.post(
    '/services',
    strictMutationLimiter,
    requireAuth,
    requirePermission(PermissionScope.SERVICE_REGISTRY_WRITE),
    async (req: CoreAuthedRequest, res: Response, next: NextFunction) => {
      try {
        const correlationId = String(res.locals['correlationId']);
        const actor = req.coreActor!;
        const idToken = req.coreIdToken!;
        const saved = await registry.registerService(actor, req.body, idToken);

        await events.publish(
          'core.service.registered',
          {
            serviceId: saved.serviceId,
            moduleName: saved.moduleName,
            version: saved.version,
            at: new Date().toISOString(),
          },
          correlationId,
        );

        await audit.record(
          actor,
          correlationId,
          {
            module: 'core',
            action: 'service_registered',
            severity: AuditSeverity.INFO,
            resourceType: 'service_registrations',
            resourceId: saved.serviceId,
            outcome: 'success',
            summary: `Registered module '${saved.moduleName}' v${saved.version} at ${saved.baseUrl}.`,
          },
          idToken,
        );

        sendSuccess(res, 201, saved, correlationId);
      } catch (error) {
        next(error);
      }
    },
  );

  router.post(
    '/services/:serviceId/probe',
    strictMutationLimiter,
    requireAuth,
    requirePermission(PermissionScope.SERVICE_HEALTH_PROBE),
    async (req: CoreAuthedRequest, res: Response, next: NextFunction) => {
      try {
        const correlationId = String(res.locals['correlationId']);
        const serviceId = String(req.params['serviceId'] || '');
        const actor = req.coreActor!;
        const idToken = req.coreIdToken!;
        const probed = await registry.probeService(serviceId, idToken);

        await events.publish(
          'core.service.health_checked',
          {
            serviceId: probed.serviceId,
            status: probed.status,
            latencyMs: probed.lastLatencyMs,
            at: new Date().toISOString(),
          },
          correlationId,
        );

        await audit.record(
          actor,
          correlationId,
          {
            module: 'core',
            action: 'service_probed',
            severity: probed.status === 'healthy' ? AuditSeverity.INFO : AuditSeverity.WARN,
            resourceType: 'service_registrations',
            resourceId: probed.serviceId,
            outcome: 'success',
            summary: `Probed '${probed.serviceId}': ${probed.status} (${probed.lastLatencyMs ?? 0}ms).`,
          },
          idToken,
        );

        sendSuccess(res, 200, probed, correlationId);
      } catch (error) {
        next(error);
      }
    },
  );

  // Audit Log (scoped cleanly by role permissions)
  router.get(
    '/audit',
    requireAuth,
    requirePermission(PermissionScope.AUDIT_READ_OWN),
    async (req: CoreAuthedRequest, res: Response, next: NextFunction) => {
      try {
        const correlationId = String(res.locals['correlationId']);
        const actor = req.coreActor!;
        const canReadAll = rbac.hasPermission(actor.role, PermissionScope.AUDIT_READ_ALL);
        const eventsList = await audit.listForActor(actor, canReadAll, req.coreIdToken!, 50);

        sendSuccess(
          res,
          200,
          {
            events: eventsList,
            eventBusMode: events.mode,
            recentBusDispatches: canReadAll ? events.getRecentDispatches().slice(0, 20) : [],
          },
          correlationId,
        );
      } catch (error) {
        next(error);
      }
    },
  );

  router.use(coreErrorMiddleware);

  return {
    router,
    store,
    identity,
    rbac,
    config,
    events,
    audit,
    registry,
    firebaseEnabled,
    authEnabled,
    buildHealthReport,
  };
}
