import express, { type NextFunction, type Request, type Response, type Router } from 'express';
import { z } from 'zod';
import type { VerifiedActor } from '../../../contracts/v1/core-api.ts';
import {
  AccountStatus,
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
import { AccessControlService } from '../rbac/access-control.ts';
import { ServiceRegistryService } from '../registry/service-registry.ts';
import { FirestoreRestClient } from '../storage/firestore-rest.ts';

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

export interface CorePlatformContainer {
  router: Router;
  store: FirestoreRestClient;
  identity: IdentityService;
  rbac: AccessControlService;
  config: PlatformConfigService;
  events: PlatformEventBus;
  audit: AuditLoggerService;
  registry: ServiceRegistryService;
  buildHealthReport: () => Promise<HealthProbeReport>;
}

export function createCorePlatform(): CorePlatformContainer {
  const startedAtMs = Date.now();
  const store = new FirestoreRestClient();
  const identity = new IdentityService(store);
  const rbac = new AccessControlService();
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
        id: 'firestore-rest',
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
  router.use(express.json({ limit: '256kb' }));

  // Correlation ID + API version headers on every request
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

  const requireAuth = async (
    req: CoreAuthedRequest,
    _res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const { decoded, idToken } = await identity.verifyBearerToken(req.headers.authorization);
      const actor = await identity.syncAndResolveActor(decoded, idToken);
      req.coreActor = actor;
      req.coreIdToken = idToken;
      next();
    } catch (error) {
      next(error);
    }
  };

  const requirePermission =
    (permission: PermissionScope) =>
    (req: CoreAuthedRequest, _res: Response, next: NextFunction): void => {
      try {
        if (!req.coreActor) {
          throw new PlatformError(StandardErrorCode.UNAUTHORIZED, 401, 'Authentication required.');
        }
        rbac.assertAccess({ actor: req.coreActor, permission });
        next();
      } catch (error) {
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
      paths: {
        '/health': { get: { summary: 'System health and dependency readiness report' } },
        '/health/live': { get: { summary: 'Process liveness check' } },
        '/health/ready': { get: { summary: 'Dependency readiness check' } },
        '/config/public': { get: { summary: 'Public configurable platform branding' } },
        '/config': {
          get: { summary: 'Read full global platform settings (authenticated)' },
          put: { summary: 'Update global platform branding and controls (admin)' },
        },
        '/identity/me': {
          get: { summary: 'Verify token and retrieve synchronized profile + permissions' },
          patch: { summary: 'Update caller display name' },
        },
        '/identity/users': { get: { summary: 'List operational user profiles (admin/moderator)' } },
        '/identity/users/{uid}/role': { patch: { summary: 'Assign user role and status (admin)' } },
        '/rbac/matrix': { get: { summary: 'Retrieve canonical role-permission matrix' } },
        '/services': {
          get: { summary: 'List registered module services' },
          post: { summary: 'Register or update a module service endpoint (admin)' },
        },
        '/services/{serviceId}/probe': { post: { summary: 'Probe live service health endpoint (admin/operator)' } },
        '/audit': { get: { summary: 'List recent immutable audit events' } },
      },
    });
  });

  // Public Configuration (Brand Name & Environment)
  router.get('/config/public', (_req: Request, res: Response) => {
    const correlationId = String(res.locals['correlationId']);
    sendSuccess(res, 200, config.getPublicBrandConfig(), correlationId);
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
            severity: 'info' as never,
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
  router.get('/identity/me', requireAuth, async (req: CoreAuthedRequest, res: Response, next: NextFunction) => {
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
  });

  router.patch(
    '/identity/me',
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
            severity: 'info' as never,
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
        const { previousRole, updated } = await identity.assignRoleAndStatus(
          actor,
          targetUid,
          parsed.data.role,
          parsed.data.status,
          idToken,
        );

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
            severity: 'warn' as never,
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
            severity: 'info' as never,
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
            severity: probed.status === 'healthy' ? ('info' as never) : ('warn' as never),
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

  // Audit Log
  router.get(
    '/audit',
    requireAuth,
    requirePermission(PermissionScope.AUDIT_READ_OWN),
    async (req: CoreAuthedRequest, res: Response, next: NextFunction) => {
      try {
        const correlationId = String(res.locals['correlationId']);
        const eventsList = await audit.listRecent(req.coreIdToken!, 50);
        sendSuccess(
          res,
          200,
          {
            events: eventsList,
            recentBusDispatches: events.getRecentDispatches().slice(0, 20),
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
    buildHealthReport,
  };
}
