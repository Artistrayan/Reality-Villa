import express, { type NextFunction, type Request, type Response, type Router } from 'express';
import type { CorePlatformContainer } from '../../../core/src/api/v1-router.ts';
import type { VerifiedActor } from '../../../contracts/v1/core-api.ts';
import {
  coreErrorMiddleware,
  PlatformError,
  sendSuccess,
} from '../../../core/src/errors/platform-error.ts';
import { IdManager } from '../../../core/src/ids/id-manager.ts';
import {
  createCorsMiddleware,
  createRateLimiter,
  securityHeadersMiddleware,
} from '../../../core/src/middleware/security.ts';
import {
  AccountStatus,
  AuditSeverity,
  PermissionScope,
  StandardErrorCode,
  UserRole,
} from '../../../shared/types/core.ts';
import { WORLD_API_VERSION } from '../../../shared/types/world.ts';
import { VillaWorldService } from './world-service.ts';

interface WorldAuthedRequest extends Request {
  coreActor?: VerifiedActor;
  coreIdToken?: string;
}

export interface WorldModuleContainer {
  router: Router;
  world: VillaWorldService;
}

export function createWorldModuleRouter(core: CorePlatformContainer): WorldModuleContainer {
  const world = new VillaWorldService(core.store);
  const router = express.Router();

  router.use(securityHeadersMiddleware);
  router.use((req: Request, res: Response, next: NextFunction) => {
    const incomingCorr = req.header('x-correlation-id');
    const correlationId =
      incomingCorr && IdManager.isValidId(incomingCorr)
        ? incomingCorr
        : IdManager.generateCorrelationId();
    res.locals['correlationId'] = correlationId;
    res.setHeader('X-Correlation-Id', correlationId);
    res.setHeader('X-API-Version', WORLD_API_VERSION);
    next();
  });

  router.use(createCorsMiddleware());

  const windowMs = Number(process.env['CORE_RATE_LIMIT_WINDOW_MS'] || 60000);
  const maxReqs = Number(process.env['CORE_RATE_LIMIT_MAX_REQUESTS'] || 120);
  router.use(createRateLimiter({ windowMs, maxRequests: maxReqs, keyPrefix: 'world-api' }));

  const mutationLimiter = createRateLimiter({
    windowMs,
    maxRequests: Math.max(10, Math.floor(maxReqs / 2)),
    keyPrefix: 'world-mutation',
  });

  router.use(express.json({ limit: '64kb' }));

  const requireAuth = async (
    req: WorldAuthedRequest,
    _res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      if (!core.authEnabled) {
        throw new PlatformError(
          StandardErrorCode.UPSTREAM_UNAVAILABLE,
          503,
          'Authentication is temporarily disabled on this server (CORE_AUTH_ENABLED=false).',
        );
      }
      const { decoded, idToken } = await core.identity.verifyBearerToken(req.headers.authorization);
      const actor = await core.identity.syncAndResolveActor(decoded, idToken);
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

  const recordDeniedAudit = async (
    actor: VerifiedActor,
    idToken: string,
    correlationId: string,
    path: string,
    summary: string,
  ): Promise<void> => {
    try {
      await core.audit.record(
        actor,
        correlationId,
        {
          module: 'villa-world',
          action: 'world_permission_denied',
          severity: AuditSeverity.WARN,
          resourceType: 'api_route',
          resourceId: path || 'world',
          outcome: 'denied',
          summary: summary.slice(0, 280),
        },
        idToken,
      );
    } catch {
      core.audit.logStructured({
        module: 'villa-world',
        action: 'world_permission_denied',
        severity: 'warn',
        outcome: 'denied',
        correlationId,
        actorUid: actor.uid,
        resourceId: path || 'world',
      });
    }
  };

  const requirePermission =
    (permission: PermissionScope) =>
    async (req: WorldAuthedRequest, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.coreActor || !req.coreIdToken) {
          throw new PlatformError(StandardErrorCode.UNAUTHORIZED, 401, 'Authentication required.');
        }
        core.rbac.assertAccess({ actor: req.coreActor, permission });
        next();
      } catch (error) {
        if (error instanceof PlatformError && error.httpStatus === 403 && req.coreActor && req.coreIdToken) {
          const correlationId = String(res.locals['correlationId'] || IdManager.generateCorrelationId());
          await recordDeniedAudit(
            req.coreActor,
            req.coreIdToken,
            correlationId,
            req.path || 'world',
            `Denied '${req.coreActor.role}' missing '${permission}' on ${req.method} ${req.path}.`,
          );
        }
        next(error);
      }
    };

  const forbidSpectatorAvatarControl = async (
    req: WorldAuthedRequest,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const actor = req.coreActor;
      const idToken = req.coreIdToken;
      if (!actor || !idToken) {
        throw new PlatformError(StandardErrorCode.UNAUTHORIZED, 401, 'Authentication required.');
      }
      if (actor.role === UserRole.SPECTATOR) {
        const correlationId = String(res.locals['correlationId'] || IdManager.generateCorrelationId());
        await recordDeniedAudit(
          actor,
          idToken,
          correlationId,
          req.path || 'world',
          `Spectator '${actor.uid}' blocked from participant avatar control on ${req.method} ${req.path}.`,
        );
        throw new PlatformError(
          StandardErrorCode.FORBIDDEN,
          403,
          'Spectator accounts are read-only and cannot control a Villa participant avatar.',
        );
      }
      next();
    } catch (error) {
      next(error);
    }
  };

  router.get('/health', (_req: Request, res: Response) => {
    const correlationId = String(res.locals['correlationId']);
    sendSuccess(
      res,
      200,
      {
        status: 'healthy',
        module: 'villa-world',
        apiVersion: WORLD_API_VERSION,
        zoneCount: world.listZones().length,
      },
      correlationId,
    );
  });

  router.get('/openapi.json', (_req: Request, res: Response) => {
    const publicCfg = core.config.getPublicBrandConfig();
    res.json({
      openapi: '3.1.0',
      info: {
        title: `${publicCfg.brandName} — Villa World & Multiplayer API`,
        version: WORLD_API_VERSION,
        description:
          'Authoritative endpoints for 7 Villa spatial zones, Dedicated Server rooms/instances, non-PII spectator directory, and player online/offline presence.',
      },
      servers: [{ url: '/api/v1/world' }],
      components: {
        securitySchemes: {
          bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
        },
      },
      paths: {
        '/health': { get: { summary: 'Villa World module liveness', responses: { '200': { description: 'OK' } } } },
        '/public-overview': {
          get: {
            summary: 'Public non-PII 7-zone architectural overview and room status',
            responses: { '200': { description: 'Public overview' } },
          },
        },
        '/zones': {
          get: {
            summary: 'List authoritative 7 Villa spatial zones and streaming groups',
            security: [{ bearerAuth: [] }],
            responses: { '200': { description: 'Zones catalog' }, '401': { description: 'Unauthorized' } },
          },
        },
        '/instances': {
          get: {
            summary: 'List Villa room instances',
            security: [{ bearerAuth: [] }],
            responses: { '200': { description: 'Instances list' } },
          },
          post: {
            summary: 'Create a Villa room instance (operator/admin)',
            security: [{ bearerAuth: [] }],
            responses: { '201': { description: 'Created instance' }, '403': { description: 'Forbidden' } },
          },
        },
        '/instances/{instanceId}': {
          get: {
            summary: 'Inspect a Villa room instance and participant state',
            security: [{ bearerAuth: [] }],
            responses: { '200': { description: 'Instance details' }, '404': { description: 'Not found' } },
          },
        },
        '/instances/{instanceId}/directory': {
          get: {
            summary: 'Non-PII participant directory for Spectator and Participant views',
            security: [{ bearerAuth: [] }],
            responses: { '200': { description: 'Directory entries' }, '404': { description: 'Not found' } },
          },
        },
        '/instances/{instanceId}/state': {
          patch: {
            summary: 'Transition room lifecycle status or dedicated server endpoint',
            security: [{ bearerAuth: [] }],
            responses: { '200': { description: 'Updated instance' } },
          },
        },
        '/instances/{instanceId}/join': {
          post: {
            summary: 'Register authenticated participant join and online presence (non-spectator)',
            security: [{ bearerAuth: [] }],
            responses: { '200': { description: 'Joined instance' }, '403': { description: 'Spectator blocked' }, '409': { description: 'Full or closed' } },
          },
        },
        '/instances/{instanceId}/heartbeat': {
          post: {
            summary: 'Report active participant zone and online presence heartbeat',
            security: [{ bearerAuth: [] }],
            responses: { '200': { description: 'Updated heartbeat' } },
          },
        },
        '/instances/{instanceId}/leave': {
          post: {
            summary: 'Mark participant offline on disconnect or operator kick',
            security: [{ bearerAuth: [] }],
            responses: { '200': { description: 'Disconnected participant' } },
          },
        },
      },
    });
  });

  router.get('/public-overview', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const correlationId = String(res.locals['correlationId']);
      let idToken: string | undefined;
      if (req.headers.authorization?.startsWith('Bearer ')) {
        try {
          const verified = await core.identity.verifyBearerToken(req.headers.authorization);
          idToken = verified.idToken;
        } catch {
          idToken = undefined;
        }
      }
      const overview = await world.getPublicOverview(idToken);
      sendSuccess(res, 200, overview, correlationId);
    } catch (error) {
      next(error);
    }
  });

  router.get(
    '/zones',
    requireAuth,
    requirePermission(PermissionScope.PLATFORM_READ),
    (_req: WorldAuthedRequest, res: Response) => {
      const correlationId = String(res.locals['correlationId']);
      sendSuccess(res, 200, { zones: world.listZones() }, correlationId);
    },
  );

  router.get(
    '/instances',
    requireAuth,
    requirePermission(PermissionScope.PLATFORM_READ),
    async (req: WorldAuthedRequest, res: Response, next: NextFunction) => {
      try {
        const correlationId = String(res.locals['correlationId']);
        const instances = await world.listInstances(req.coreIdToken!);
        sendSuccess(res, 200, { instances }, correlationId);
      } catch (error) {
        next(error);
      }
    },
  );

  router.post(
    '/instances',
    mutationLimiter,
    requireAuth,
    requirePermission(PermissionScope.SERVICE_HEALTH_PROBE),
    async (req: WorldAuthedRequest, res: Response, next: NextFunction) => {
      try {
        const correlationId = String(res.locals['correlationId']);
        const actor = req.coreActor!;
        const idToken = req.coreIdToken!;
        const created = await world.createInstance(actor, req.body, idToken);

        await core.audit.record(
          actor,
          correlationId,
          {
            module: 'villa-world',
            action: 'villa_instance_created',
            severity: AuditSeverity.INFO,
            resourceType: 'villa_instances',
            resourceId: created.instanceId,
            outcome: 'success',
            summary: `Created room '${created.roomCode}' (${created.villaName}) max ${created.maxPlayers} players.`,
          },
          idToken,
        );

        sendSuccess(res, 201, created, correlationId);
      } catch (error) {
        next(error);
      }
    },
  );

  router.get(
    '/instances/:instanceId/directory',
    requireAuth,
    requirePermission(PermissionScope.PLATFORM_READ),
    async (req: WorldAuthedRequest, res: Response, next: NextFunction) => {
      try {
        const correlationId = String(res.locals['correlationId']);
        const instanceId = String(req.params['instanceId'] || '');
        const result = await world.getInstanceDirectory(
          instanceId,
          req.coreActor!,
          req.coreIdToken!,
        );
        sendSuccess(res, 200, result, correlationId);
      } catch (error) {
        next(error);
      }
    },
  );

  router.get(
    '/instances/:instanceId',
    requireAuth,
    requirePermission(PermissionScope.PLATFORM_READ),
    async (req: WorldAuthedRequest, res: Response, next: NextFunction) => {
      try {
        const correlationId = String(res.locals['correlationId']);
        const instanceId = String(req.params['instanceId'] || '');
        const actor = req.coreActor!;
        const includeFullRoster = core.rbac.hasPermission(
          actor.role,
          PermissionScope.SERVICE_HEALTH_PROBE,
        );
        const result = await world.getInstanceWithParticipants(
          instanceId,
          actor,
          includeFullRoster,
          req.coreIdToken!,
        );
        sendSuccess(res, 200, result, correlationId);
      } catch (error) {
        next(error);
      }
    },
  );

  router.patch(
    '/instances/:instanceId/state',
    mutationLimiter,
    requireAuth,
    requirePermission(PermissionScope.SERVICE_HEALTH_PROBE),
    async (req: WorldAuthedRequest, res: Response, next: NextFunction) => {
      try {
        const correlationId = String(res.locals['correlationId']);
        const instanceId = String(req.params['instanceId'] || '');
        const actor = req.coreActor!;
        const idToken = req.coreIdToken!;
        const updated = await world.updateInstanceState(actor, instanceId, req.body, idToken);

        await core.audit.record(
          actor,
          correlationId,
          {
            module: 'villa-world',
            action: 'villa_instance_state_updated',
            severity: AuditSeverity.INFO,
            resourceType: 'villa_instances',
            resourceId: updated.instanceId,
            outcome: 'success',
            summary: `Updated instance '${updated.instanceId}' state to '${updated.status}'.`,
          },
          idToken,
        );

        sendSuccess(res, 200, updated, correlationId);
      } catch (error) {
        next(error);
      }
    },
  );

  router.post(
    '/instances/:instanceId/join',
    mutationLimiter,
    requireAuth,
    requirePermission(PermissionScope.IDENTITY_SELF_WRITE),
    forbidSpectatorAvatarControl,
    async (req: WorldAuthedRequest, res: Response, next: NextFunction) => {
      try {
        const correlationId = String(res.locals['correlationId']);
        const instanceId = String(req.params['instanceId'] || '');
        const actor = req.coreActor!;
        const idToken = req.coreIdToken!;
        const joined = await world.joinInstance(actor, instanceId, req.body, idToken);

        await core.events.publish(
          'multiplayer.session.player_joined',
          {
            villaId: joined.instance.instanceId,
            uid: actor.uid,
            at: new Date().toISOString(),
          },
          correlationId,
        );

        await core.audit.record(
          actor,
          correlationId,
          {
            module: 'villa-world',
            action: 'villa_participant_joined',
            severity: AuditSeverity.INFO,
            resourceType: 'villa_participants',
            resourceId: joined.participant.participantId,
            outcome: 'success',
            summary: `Participant '${actor.uid}' joined instance '${joined.instance.instanceId}' in '${joined.participant.activeZoneId}'.`,
          },
          idToken,
        );

        sendSuccess(res, 200, joined, correlationId);
      } catch (error) {
        next(error);
      }
    },
  );

  router.post(
    '/instances/:instanceId/heartbeat',
    requireAuth,
    requirePermission(PermissionScope.IDENTITY_SELF_WRITE),
    forbidSpectatorAvatarControl,
    async (req: WorldAuthedRequest, res: Response, next: NextFunction) => {
      try {
        const correlationId = String(res.locals['correlationId']);
        const instanceId = String(req.params['instanceId'] || '');
        const actor = req.coreActor!;
        const result = await world.heartbeatParticipant(
          actor,
          instanceId,
          req.body,
          req.coreIdToken!,
        );

        if (result.zoneChanged) {
          await core.events.publish(
            'villa.world.zone_loaded',
            {
              villaId: result.participant.instanceId,
              zoneId: result.participant.activeZoneId,
              at: new Date().toISOString(),
            },
            correlationId,
          );
        }

        sendSuccess(res, 200, result, correlationId);
      } catch (error) {
        next(error);
      }
    },
  );

  router.post(
    '/instances/:instanceId/leave',
    mutationLimiter,
    requireAuth,
    requirePermission(PermissionScope.IDENTITY_SELF_WRITE),
    async (req: WorldAuthedRequest, res: Response, next: NextFunction) => {
      try {
        const correlationId = String(res.locals['correlationId']);
        const instanceId = String(req.params['instanceId'] || '');
        const actor = req.coreActor!;
        const idToken = req.coreIdToken!;
        const requestedTargetUid =
          req.body && typeof (req.body as { targetUid?: unknown }).targetUid === 'string'
            ? String((req.body as { targetUid: string }).targetUid)
            : actor.uid;

        if (requestedTargetUid !== actor.uid) {
          core.rbac.assertAccess({
            actor,
            permission: PermissionScope.SERVICE_HEALTH_PROBE,
          });
        } else if (actor.role === UserRole.SPECTATOR) {
          await recordDeniedAudit(
            actor,
            idToken,
            correlationId,
            req.path || 'world',
            `Spectator '${actor.uid}' blocked from participant leave control.`,
          );
          throw new PlatformError(
            StandardErrorCode.FORBIDDEN,
            403,
            'Spectator accounts do not have participant sessions.',
          );
        }

        const result = await world.leaveInstance(actor, instanceId, requestedTargetUid, idToken);

        await core.audit.record(
          actor,
          correlationId,
          {
            module: 'villa-world',
            action: 'villa_participant_disconnected',
            severity: AuditSeverity.INFO,
            resourceType: 'villa_participants',
            resourceId: result.participant.participantId,
            outcome: 'success',
            summary: `Participant '${requestedTargetUid}' marked offline in instance '${instanceId}'.`,
          },
          idToken,
        );

        sendSuccess(res, 200, result, correlationId);
      } catch (error) {
        next(error);
      }
    },
  );

  router.use(coreErrorMiddleware);

  return { router, world };
}
