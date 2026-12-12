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
} from '../../../shared/types/core.ts';
import { SEASON_API_VERSION } from '../../../shared/types/seasons.ts';
import { SeasonManagementService } from './season-service.ts';

interface SeasonAuthedRequest extends Request {
  coreActor?: VerifiedActor;
  coreIdToken?: string;
}

export interface SeasonModuleContainer {
  router: Router;
  seasons: SeasonManagementService;
}

export function createSeasonModuleRouter(core: CorePlatformContainer): SeasonModuleContainer {
  const seasons = new SeasonManagementService(core.store);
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
    res.setHeader('X-API-Version', SEASON_API_VERSION);
    next();
  });

  router.use(createCorsMiddleware());

  const windowMs = Number(process.env['CORE_RATE_LIMIT_WINDOW_MS'] || 60000);
  const maxReqs = Number(process.env['CORE_RATE_LIMIT_MAX_REQUESTS'] || 120);
  router.use(createRateLimiter({ windowMs, maxRequests: maxReqs, keyPrefix: 'season-api' }));

  const mutationLimiter = createRateLimiter({
    windowMs,
    maxRequests: Math.max(10, Math.floor(maxReqs / 2)),
    keyPrefix: 'season-mutation',
  });

  router.use(express.json({ limit: '64kb' }));

  const requireAuth = async (
    req: SeasonAuthedRequest,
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

  const requirePermission =
    (permission: PermissionScope) =>
    async (req: SeasonAuthedRequest, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.coreActor || !req.coreIdToken) {
          throw new PlatformError(StandardErrorCode.UNAUTHORIZED, 401, 'Authentication required.');
        }
        core.rbac.assertAccess({ actor: req.coreActor, permission });
        next();
      } catch (error) {
        if (error instanceof PlatformError && error.httpStatus === 403 && req.coreActor && req.coreIdToken) {
          const correlationId = String(res.locals['correlationId'] || IdManager.generateCorrelationId());
          try {
            await core.audit.record(
              req.coreActor,
              correlationId,
              {
                module: 'seasons',
                action: 'season_permission_denied',
                severity: AuditSeverity.WARN,
                resourceType: 'api_route',
                resourceId: req.path || 'seasons',
                outcome: 'denied',
                summary: `Denied '${req.coreActor.role}' missing '${permission}' on ${req.method} ${req.path}.`,
              },
              req.coreIdToken,
            );
          } catch {
            core.audit.logStructured({
              module: 'seasons',
              action: 'season_permission_denied',
              severity: 'warn',
              outcome: 'denied',
              correlationId,
              actorUid: req.coreActor.uid,
              resourceId: req.path || 'seasons',
            });
          }
        }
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
        module: 'seasons',
        apiVersion: SEASON_API_VERSION,
        phoneVerificationProvider: 'not_connected',
      },
      correlationId,
    );
  });

  router.get('/openapi.json', (_req: Request, res: Response) => {
    const publicCfg = core.config.getPublicBrandConfig();
    res.json({
      openapi: '3.1.0',
      info: {
        title: `${publicCfg.brandName} — Seasons, Admission, Voting & Account API`,
        version: SEASON_API_VERSION,
        description:
          'Authoritative endpoints for Reality Villa season lifecycle, contestant applications, admission decisions, single-ballot voting, and user account preferences.',
      },
      servers: [{ url: '/api/v1/seasons' }],
      components: {
        securitySchemes: {
          bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
        },
      },
      paths: {
        '/health': { get: { summary: 'Seasons module health', responses: { '200': { description: 'OK' } } } },
        '/public': { get: { summary: 'Public non-PII season overview', responses: { '200': { description: 'Seasons list' } } } },
        '/': { get: { summary: 'List seasons (authenticated)', security: [{ bearerAuth: [] }], responses: { '200': { description: 'Seasons list' } } } },
        '/account/me': { get: { summary: 'Get user preferences and real participation history', security: [{ bearerAuth: [] }], responses: { '200': { description: 'Account overview' } } } },
        '/account/preferences': { put: { summary: 'Save user privacy and notification preferences', security: [{ bearerAuth: [] }], responses: { '200': { description: 'Saved preferences' } } } },
        '/{seasonId}': { put: { summary: 'Create or update season (admin)', security: [{ bearerAuth: [] }], responses: { '200': { description: 'Saved season' } } } },
        '/{seasonId}/roster': { get: { summary: 'Get non-PII season participant roster', security: [{ bearerAuth: [] }], responses: { '200': { description: 'Roster' } } } },
        '/{seasonId}/my-application': { get: { summary: 'Get caller application status', security: [{ bearerAuth: [] }], responses: { '200': { description: 'Application or null' } } } },
        '/{seasonId}/apply': { post: { summary: 'Submit or save draft season application', security: [{ bearerAuth: [] }], responses: { '200': { description: 'Application saved' } } } },
        '/{seasonId}/applications': { get: { summary: 'List season applications (admin/moderator)', security: [{ bearerAuth: [] }], responses: { '200': { description: 'Applications list' } } } },
        '/{seasonId}/applications/{applicantUid}/decision': { patch: { summary: 'Review and admit/waitlist/reject applicant (admin)', security: [{ bearerAuth: [] }], responses: { '200': { description: 'Updated application' } } } },
        '/{seasonId}/vote': { post: { summary: 'Cast single verified ballot for accepted participant', security: [{ bearerAuth: [] }], responses: { '201': { description: 'Ballot cast' }, '409': { description: 'Duplicate vote or voting closed' } } } },
        '/{seasonId}/votes/summary': { get: { summary: 'Retrieve caller ballot receipt and aggregate vote tallies', security: [{ bearerAuth: [] }], responses: { '200': { description: 'Vote summary' } } } },
      },
    });
  });

  router.get('/public', async (req: Request, res: Response, next: NextFunction) => {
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
      const list = await seasons.listPublicSeasons(idToken);
      sendSuccess(res, 200, { seasons: list }, correlationId);
    } catch (error) {
      next(error);
    }
  });

  router.get(
    '/account/me',
    requireAuth,
    requirePermission(PermissionScope.IDENTITY_SELF_READ),
    async (req: SeasonAuthedRequest, res: Response, next: NextFunction) => {
      try {
        const correlationId = String(res.locals['correlationId']);
        const payload = await seasons.getAccountOverview(req.coreActor!, req.coreIdToken!);
        sendSuccess(res, 200, payload, correlationId);
      } catch (error) {
        next(error);
      }
    },
  );

  router.put(
    '/account/preferences',
    mutationLimiter,
    requireAuth,
    requirePermission(PermissionScope.IDENTITY_SELF_WRITE),
    async (req: SeasonAuthedRequest, res: Response, next: NextFunction) => {
      try {
        const correlationId = String(res.locals['correlationId']);
        const actor = req.coreActor!;
        const idToken = req.coreIdToken!;
        const saved = await seasons.updatePreferences(actor, req.body, idToken);

        await core.audit.record(
          actor,
          correlationId,
          {
            module: 'seasons',
            action: 'user_preferences_updated',
            severity: AuditSeverity.INFO,
            resourceType: 'user_preferences',
            resourceId: actor.uid,
            outcome: 'success',
            summary: `Updated account privacy visibility '${saved.profileVisibility}' and notification preferences.`,
          },
          idToken,
        );

        sendSuccess(res, 200, saved, correlationId);
      } catch (error) {
        next(error);
      }
    },
  );

  router.get(
    '/',
    requireAuth,
    requirePermission(PermissionScope.PLATFORM_READ),
    async (req: SeasonAuthedRequest, res: Response, next: NextFunction) => {
      try {
        const correlationId = String(res.locals['correlationId']);
        const list = await seasons.listSeasons(req.coreIdToken!);
        sendSuccess(res, 200, { seasons: list }, correlationId);
      } catch (error) {
        next(error);
      }
    },
  );

  router.put(
    '/:seasonId',
    mutationLimiter,
    requireAuth,
    requirePermission(PermissionScope.PLATFORM_CONFIG_WRITE),
    async (req: SeasonAuthedRequest, res: Response, next: NextFunction) => {
      try {
        const correlationId = String(res.locals['correlationId']);
        const seasonId = String(req.params['seasonId'] || '');
        const actor = req.coreActor!;
        const idToken = req.coreIdToken!;
        const saved = await seasons.upsertSeason(actor, seasonId, req.body, idToken);

        await core.events.publish(
          'season.state.transitioned',
          {
            seasonId: saved.seasonId,
            state: saved.status,
            at: new Date().toISOString(),
          },
          correlationId,
        );

        await core.audit.record(
          actor,
          correlationId,
          {
            module: 'seasons',
            action: 'season_upserted',
            severity: AuditSeverity.INFO,
            resourceType: 'seasons',
            resourceId: saved.seasonId,
            outcome: 'success',
            summary: `Saved season '${saved.seasonId}' (${saved.status}, max ${saved.maxParticipants}, devConfig=${saved.isDevelopmentConfig}).`,
          },
          idToken,
        );

        sendSuccess(res, 200, saved, correlationId);
      } catch (error) {
        next(error);
      }
    },
  );

  router.get(
    '/:seasonId/roster',
    requireAuth,
    requirePermission(PermissionScope.PLATFORM_READ),
    async (req: SeasonAuthedRequest, res: Response, next: NextFunction) => {
      try {
        const correlationId = String(res.locals['correlationId']);
        const seasonId = String(req.params['seasonId'] || '');
        const data = await seasons.getSeasonRoster(seasonId, req.coreIdToken!);
        sendSuccess(res, 200, data, correlationId);
      } catch (error) {
        next(error);
      }
    },
  );

  router.get(
    '/:seasonId/my-application',
    requireAuth,
    requirePermission(PermissionScope.IDENTITY_SELF_READ),
    async (req: SeasonAuthedRequest, res: Response, next: NextFunction) => {
      try {
        const correlationId = String(res.locals['correlationId']);
        const seasonId = String(req.params['seasonId'] || '');
        const application = await seasons.getOwnApplication(
          seasonId,
          req.coreActor!,
          req.coreIdToken!,
        );
        sendSuccess(res, 200, { application }, correlationId);
      } catch (error) {
        next(error);
      }
    },
  );

  router.post(
    '/:seasonId/apply',
    mutationLimiter,
    requireAuth,
    requirePermission(PermissionScope.IDENTITY_SELF_WRITE),
    async (req: SeasonAuthedRequest, res: Response, next: NextFunction) => {
      try {
        const correlationId = String(res.locals['correlationId']);
        const seasonId = String(req.params['seasonId'] || '');
        const actor = req.coreActor!;
        const idToken = req.coreIdToken!;
        const application = await seasons.submitApplication(seasonId, actor, req.body, idToken);

        await core.audit.record(
          actor,
          correlationId,
          {
            module: 'seasons',
            action: 'season_application_saved',
            severity: AuditSeverity.INFO,
            resourceType: 'season_applications',
            resourceId: application.applicationId,
            outcome: 'success',
            summary: `Saved application for '${seasonId}' with status '${application.status}'.`,
          },
          idToken,
        );

        sendSuccess(res, 200, application, correlationId);
      } catch (error) {
        next(error);
      }
    },
  );

  router.get(
    '/:seasonId/applications',
    requireAuth,
    requirePermission(PermissionScope.IDENTITY_ADMIN_READ),
    async (req: SeasonAuthedRequest, res: Response, next: NextFunction) => {
      try {
        const correlationId = String(res.locals['correlationId']);
        const seasonId = String(req.params['seasonId'] || '');
        const applications = await seasons.listApplications(seasonId, req.coreIdToken!);
        sendSuccess(res, 200, { applications }, correlationId);
      } catch (error) {
        next(error);
      }
    },
  );

  router.patch(
    '/:seasonId/applications/:applicantUid/decision',
    mutationLimiter,
    requireAuth,
    requirePermission(PermissionScope.IDENTITY_ROLE_ASSIGN),
    async (req: SeasonAuthedRequest, res: Response, next: NextFunction) => {
      try {
        const correlationId = String(res.locals['correlationId']);
        const seasonId = String(req.params['seasonId'] || '');
        const applicantUid = String(req.params['applicantUid'] || '');
        const actor = req.coreActor!;
        const idToken = req.coreIdToken!;

        const result = await seasons.reviewApplication(
          seasonId,
          applicantUid,
          actor,
          req.body,
          idToken,
        );

        await core.audit.record(
          actor,
          correlationId,
          {
            module: 'seasons',
            action: 'season_application_reviewed',
            severity: AuditSeverity.WARN,
            resourceType: 'season_applications',
            resourceId: result.application.applicationId,
            outcome: 'success',
            summary: `Reviewed applicant '${applicantUid}' in '${seasonId}' -> '${result.application.status}'.`,
          },
          idToken,
        );

        sendSuccess(res, 200, result, correlationId);
      } catch (error) {
        next(error);
      }
    },
  );

  router.post(
    '/:seasonId/vote',
    mutationLimiter,
    requireAuth,
    requirePermission(PermissionScope.IDENTITY_SELF_WRITE),
    async (req: SeasonAuthedRequest, res: Response, next: NextFunction) => {
      try {
        const correlationId = String(res.locals['correlationId']);
        const seasonId = String(req.params['seasonId'] || '');
        const actor = req.coreActor!;
        const idToken = req.coreIdToken!;
        const vote = await seasons.castVote(seasonId, actor, req.body, idToken);

        await core.events.publish(
          'voting.ballot.cast',
          {
            electionId: vote.seasonId,
            voterUid: vote.voterUid,
            at: new Date().toISOString(),
          },
          correlationId,
        );

        await core.audit.record(
          actor,
          correlationId,
          {
            module: 'seasons',
            action: 'season_ballot_cast',
            severity: AuditSeverity.INFO,
            resourceType: 'season_votes',
            resourceId: vote.voteId,
            outcome: 'success',
            summary: `Recorded single ballot '${vote.voteId}' for candidate '${vote.candidateUid}'.`,
          },
          idToken,
        );

        sendSuccess(res, 201, vote, correlationId);
      } catch (error) {
        next(error);
      }
    },
  );

  router.get(
    '/:seasonId/votes/summary',
    requireAuth,
    requirePermission(PermissionScope.PLATFORM_READ),
    async (req: SeasonAuthedRequest, res: Response, next: NextFunction) => {
      try {
        const correlationId = String(res.locals['correlationId']);
        const seasonId = String(req.params['seasonId'] || '');
        const actor = req.coreActor!;
        const includeLiveTallies = core.rbac.hasPermission(
          actor.role,
          PermissionScope.IDENTITY_ADMIN_READ,
        );
        const summary = await seasons.getVoteSummary(
          seasonId,
          actor,
          includeLiveTallies,
          req.coreIdToken!,
        );
        sendSuccess(res, 200, summary, correlationId);
      } catch (error) {
        next(error);
      }
    },
  );

  router.use(coreErrorMiddleware);

  return { router, seasons };
}
