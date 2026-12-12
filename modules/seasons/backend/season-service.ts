import type { ICoreStorageProvider, VerifiedActor } from '../../../contracts/v1/core-api.ts';
import type {
  IAccountPreferencesContract,
  ISeasonManagementContract,
} from '../../../contracts/v1/seasons-api.ts';
import { PlatformError } from '../../../core/src/errors/platform-error.ts';
import { IdManager } from '../../../core/src/ids/id-manager.ts';
import {
  AccountStatus,
  StandardErrorCode,
  UserRole,
  type UserPublicProfile,
} from '../../../shared/types/core.ts';
import {
  AdmissionReviewInputSchema,
  AdmissionStatus,
  PhoneVerificationStatus,
  ProfileVisibility,
  SeasonApplicationInputSchema,
  SeasonStatus,
  SeasonUpsertInputSchema,
  SeasonVoteInputSchema,
  UserPreferencesUpdateInputSchema,
  VotingStatus,
  type AccountOverviewPayload,
  type ParticipationHistoryItem,
  type SeasonApplication,
  type SeasonPublicRosterEntry,
  type SeasonRecord,
  type SeasonVoteRecord,
  type SeasonVoteSummary,
  type UserPreferences,
} from '../../../shared/types/seasons.ts';
import type { VillaParticipant } from '../../../shared/types/world.ts';

interface StoredSeasonRecord extends SeasonRecord {
  acceptedRoster?: { uid: string; displayName: string }[];
}

export function buildSeasonDocId(seasonId: string, uid: string): string {
  const combined = `${seasonId}_${uid}`;
  return IdManager.assertValidId(combined.slice(0, 128), 'compoundId');
}

export class SeasonManagementService
  implements ISeasonManagementContract, IAccountPreferencesContract
{
  private readonly store: ICoreStorageProvider;
  private readonly seasonLocks = new Map<string, Promise<void>>();
  private cachedPublicSeasons: StoredSeasonRecord[] = [];
  private readonly cachedVoteCounts = new Map<string, Map<string, number>>();

  constructor(store: ICoreStorageProvider) {
    this.store = store;
  }

  private async withSeasonLock<T>(seasonId: string, fn: () => Promise<T>): Promise<T> {
    const previous = this.seasonLocks.get(seasonId) ?? Promise.resolve();
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const tail = previous.then(() => gate);
    this.seasonLocks.set(seasonId, tail);

    await previous;
    try {
      return await fn();
    } finally {
      release();
      if (this.seasonLocks.get(seasonId) === tail) {
        this.seasonLocks.delete(seasonId);
      }
    }
  }

  private cacheSeason(season: StoredSeasonRecord): void {
    const idx = this.cachedPublicSeasons.findIndex((s) => s.seasonId === season.seasonId);
    if (idx >= 0) {
      this.cachedPublicSeasons[idx] = season;
    } else {
      this.cachedPublicSeasons = [season, ...this.cachedPublicSeasons].slice(0, 20);
    }
  }

  async listPublicSeasons(authContext?: string): Promise<SeasonRecord[]> {
    if (authContext) {
      try {
        const list = await this.listSeasons(authContext);
        return list;
      } catch {
        // Fallback safely to non-PII cached season list if caller token lacks access
      }
    }
    return this.cachedPublicSeasons.map((s) => ({ ...s }));
  }

  async listSeasons(authContext: string): Promise<SeasonRecord[]> {
    const list = await this.store.listDocuments<StoredSeasonRecord>('seasons', authContext, 20);
    this.cachedPublicSeasons = list;
    return list;
  }

  async upsertSeason(
    actor: VerifiedActor,
    seasonId: string,
    rawInput: unknown,
    authContext: string,
  ): Promise<SeasonRecord> {
    const safeSeasonId = IdManager.assertValidId(seasonId, 'seasonId');
    const parsed = SeasonUpsertInputSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new PlatformError(
        StandardErrorCode.VALIDATION_FAILED,
        400,
        'Invalid season configuration payload.',
        { issues: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`) },
      );
    }

    if (parsed.data.seasonId !== safeSeasonId) {
      throw new PlatformError(
        StandardErrorCode.BAD_REQUEST,
        400,
        'Season ID in path must match payload seasonId.',
      );
    }

    if (new Date(parsed.data.applicationCloseAt) < new Date(parsed.data.applicationOpenAt)) {
      throw new PlatformError(
        StandardErrorCode.VALIDATION_FAILED,
        400,
        'Application close timestamp must not precede open timestamp.',
      );
    }

    if (new Date(parsed.data.endsAt) < new Date(parsed.data.startsAt)) {
      throw new PlatformError(
        StandardErrorCode.VALIDATION_FAILED,
        400,
        'Season end timestamp must not precede start timestamp.',
      );
    }

    return this.withSeasonLock(safeSeasonId, async () => {
      const existing = await this.store.getDocument<StoredSeasonRecord>(
        'seasons',
        safeSeasonId,
        authContext,
      );

      if (!existing) {
        const created = await this.store.createDocumentWithServerTimestamps<StoredSeasonRecord>(
          'seasons',
          safeSeasonId,
          {
            ...parsed.data,
            acceptedParticipantUids: [],
            acceptedRoster: [],
            updatedBy: actor.uid,
          },
          ['createdAt', 'updatedAt'],
          authContext,
        );
        this.cacheSeason(created);
        return created;
      }

      const updates: Record<string, unknown> = {
        title: parsed.data.title,
        slug: parsed.data.slug,
        status: parsed.data.status,
        isDevelopmentConfig: parsed.data.isDevelopmentConfig,
        applicationOpenAt: parsed.data.applicationOpenAt,
        applicationCloseAt: parsed.data.applicationCloseAt,
        startsAt: parsed.data.startsAt,
        endsAt: parsed.data.endsAt,
        maxParticipants: parsed.data.maxParticipants,
        votingEnabled: parsed.data.votingEnabled,
        votingStatus: parsed.data.votingStatus,
        eliminatedParticipantUids: parsed.data.eliminatedParticipantUids,
        prizeSummary: parsed.data.prizeSummary,
        rulesSummary: parsed.data.rulesSummary,
        updatedBy: actor.uid,
      };

      const updated = await this.store.updateDocumentWithServerTimestamp<StoredSeasonRecord>(
        'seasons',
        safeSeasonId,
        updates,
        ['updatedAt'],
        authContext,
      );
      this.cacheSeason(updated);
      return updated;
    });
  }

  async getSeasonRoster(
    seasonId: string,
    authContext: string,
  ): Promise<{ season: SeasonRecord; roster: SeasonPublicRosterEntry[] }> {
    const safeSeasonId = IdManager.assertValidId(seasonId, 'seasonId');
    const season = await this.store.getDocument<StoredSeasonRecord>(
      'seasons',
      safeSeasonId,
      authContext,
    );
    if (!season) {
      throw new PlatformError(StandardErrorCode.NOT_FOUND, 404, 'Season not found.');
    }

    const rosterLookup = new Map<string, string>(
      (season.acceptedRoster ?? []).map((entry) => [entry.uid, entry.displayName]),
    );
    const eliminatedSet = new Set(season.eliminatedParticipantUids ?? []);
    const roster: SeasonPublicRosterEntry[] = (season.acceptedParticipantUids ?? []).map((uid) => ({
      uid,
      displayName: rosterLookup.get(uid) || uid,
      eliminated: eliminatedSet.has(uid),
    }));

    return { season, roster };
  }

  async getOwnApplication(
    seasonId: string,
    actor: VerifiedActor,
    authContext: string,
  ): Promise<SeasonApplication | null> {
    const safeSeasonId = IdManager.assertValidId(seasonId, 'seasonId');
    const docId = buildSeasonDocId(safeSeasonId, actor.uid);
    return this.store.getDocument<SeasonApplication>('season_applications', docId, authContext);
  }

  async submitApplication(
    seasonId: string,
    actor: VerifiedActor,
    rawInput: unknown,
    authContext: string,
  ): Promise<SeasonApplication> {
    const safeSeasonId = IdManager.assertValidId(seasonId, 'seasonId');
    const parsed = SeasonApplicationInputSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new PlatformError(
        StandardErrorCode.VALIDATION_FAILED,
        400,
        'Season application validation failed.',
        { issues: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`) },
      );
    }

    const season = await this.store.getDocument<StoredSeasonRecord>(
      'seasons',
      safeSeasonId,
      authContext,
    );
    if (!season) {
      throw new PlatformError(StandardErrorCode.NOT_FOUND, 404, 'Target season not found.');
    }
    if (
      season.status !== SeasonStatus.APPLICATIONS_OPEN &&
      season.status !== SeasonStatus.ACTIVE
    ) {
      throw new PlatformError(
        StandardErrorCode.CONFLICT,
        409,
        `Season '${safeSeasonId}' is currently '${season.status}' and not accepting applications.`,
      );
    }

    const docId = buildSeasonDocId(safeSeasonId, actor.uid);
    const existing = await this.store.getDocument<SeasonApplication>(
      'season_applications',
      docId,
      authContext,
    );

    if (
      existing &&
      (existing.status === AdmissionStatus.ACCEPTED ||
        existing.status === AdmissionStatus.REJECTED)
    ) {
      throw new PlatformError(
        StandardErrorCode.CONFLICT,
        409,
        `Application already finalized as '${existing.status}'.`,
      );
    }

    const nextStatus = parsed.data.submitImmediately
      ? AdmissionStatus.SUBMITTED
      : AdmissionStatus.DRAFT;

    const cleanPhone = parsed.data.phoneNumber?.trim();
    const phoneStatus = cleanPhone
      ? PhoneVerificationStatus.NOT_CONNECTED
      : PhoneVerificationStatus.UNVERIFIED;

    if (!existing) {
      const payload: Record<string, unknown> = {
        applicationId: docId,
        seasonId: safeSeasonId,
        applicantUid: actor.uid,
        fullName: parsed.data.fullName,
        age: parsed.data.age,
        cityRegion: parsed.data.cityRegion,
        phoneVerificationStatus: phoneStatus,
        relationshipIntention: parsed.data.relationshipIntention,
        bio: parsed.data.bio,
        broadcastConsentAccepted: true,
        status: nextStatus,
      };
      if (cleanPhone) {
        payload['phoneNumber'] = cleanPhone;
      }

      return this.store.createDocumentWithServerTimestamps<SeasonApplication>(
        'season_applications',
        docId,
        payload,
        parsed.data.submitImmediately
          ? ['submittedAt', 'createdAt', 'updatedAt']
          : ['createdAt', 'updatedAt'],
        authContext,
      );
    }

    const updates: Record<string, unknown> = {
      fullName: parsed.data.fullName,
      age: parsed.data.age,
      cityRegion: parsed.data.cityRegion,
      phoneVerificationStatus: phoneStatus,
      relationshipIntention: parsed.data.relationshipIntention,
      bio: parsed.data.bio,
      broadcastConsentAccepted: true,
      status: nextStatus,
      ...(cleanPhone ? { phoneNumber: cleanPhone } : {}),
    };

    return this.store.updateDocumentWithServerTimestamp<SeasonApplication>(
      'season_applications',
      docId,
      updates,
      parsed.data.submitImmediately ? ['submittedAt', 'updatedAt'] : ['updatedAt'],
      authContext,
    );
  }

  async listApplications(seasonId: string, authContext: string): Promise<SeasonApplication[]> {
    const safeSeasonId = IdManager.assertValidId(seasonId, 'seasonId');
    return this.store.queryByField<SeasonApplication>(
      'season_applications',
      'seasonId',
      safeSeasonId,
      authContext,
      100,
    );
  }

  async reviewApplication(
    seasonId: string,
    applicantUid: string,
    actor: VerifiedActor,
    rawInput: unknown,
    authContext: string,
  ): Promise<{ application: SeasonApplication; season: SeasonRecord }> {
    const safeSeasonId = IdManager.assertValidId(seasonId, 'seasonId');
    const safeUid = IdManager.assertValidId(applicantUid, 'applicantUid');
    const parsed = AdmissionReviewInputSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new PlatformError(
        StandardErrorCode.VALIDATION_FAILED,
        400,
        'Invalid admission review payload.',
        { issues: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`) },
      );
    }

    return this.withSeasonLock(safeSeasonId, async () => {
      const season = await this.store.getDocument<StoredSeasonRecord>(
        'seasons',
        safeSeasonId,
        authContext,
      );
      if (!season) {
        throw new PlatformError(StandardErrorCode.NOT_FOUND, 404, 'Season not found.');
      }

      const appId = buildSeasonDocId(safeSeasonId, safeUid);
      const application = await this.store.getDocument<SeasonApplication>(
        'season_applications',
        appId,
        authContext,
      );
      if (!application) {
        throw new PlatformError(StandardErrorCode.NOT_FOUND, 404, 'Season application not found.');
      }

      const currentAccepted = new Set(season.acceptedParticipantUids ?? []);
      const currentRoster = new Map<string, string>(
        (season.acceptedRoster ?? []).map((r) => [r.uid, r.displayName]),
      );

      if (parsed.data.decision === AdmissionStatus.ACCEPTED) {
        if (!currentAccepted.has(safeUid) && currentAccepted.size >= season.maxParticipants) {
          throw new PlatformError(
            StandardErrorCode.CONFLICT,
            409,
            `Season '${safeSeasonId}' has reached maximum participant capacity (${season.maxParticipants}).`,
          );
        }
        currentAccepted.add(safeUid);
        currentRoster.set(safeUid, application.fullName);
      } else if (parsed.data.decision === AdmissionStatus.REJECTED) {
        currentAccepted.delete(safeUid);
        currentRoster.delete(safeUid);
      }

      const updatedApplication =
        await this.store.updateDocumentWithServerTimestamp<SeasonApplication>(
          'season_applications',
          appId,
          {
            status: parsed.data.decision,
            reviewedBy: actor.uid,
            ...(parsed.data.reviewNotes !== undefined
              ? { reviewNotes: parsed.data.reviewNotes }
              : {}),
          },
          ['updatedAt'],
          authContext,
        );

      const nextAcceptedUids = [...currentAccepted];
      const nextAcceptedRoster = nextAcceptedUids.map((uid) => ({
        uid,
        displayName: currentRoster.get(uid) || uid,
      }));

      const updatedSeason = await this.store.updateDocumentWithServerTimestamp<StoredSeasonRecord>(
        'seasons',
        safeSeasonId,
        {
          acceptedParticipantUids: nextAcceptedUids,
          acceptedRoster: nextAcceptedRoster,
          updatedBy: actor.uid,
        },
        ['updatedAt'],
        authContext,
      );
      this.cacheSeason(updatedSeason);

      if (
        parsed.data.decision === AdmissionStatus.ACCEPTED &&
        parsed.data.promoteToContestantRole
      ) {
        const applicantPublic = await this.store.getDocument<UserPublicProfile>(
          'users_public',
          safeUid,
          authContext,
        );
        if (applicantPublic && applicantPublic.role === UserRole.SPECTATOR) {
          await this.store.updateDocumentWithServerTimestamp<UserPublicProfile>(
            'users_public',
            safeUid,
            { role: UserRole.CONTESTANT, status: AccountStatus.ACTIVE },
            ['updatedAt'],
            authContext,
          );
        }
      }

      return { application: updatedApplication, season: updatedSeason };
    });
  }

  async castVote(
    seasonId: string,
    actor: VerifiedActor,
    rawInput: unknown,
    authContext: string,
  ): Promise<SeasonVoteRecord> {
    const safeSeasonId = IdManager.assertValidId(seasonId, 'seasonId');
    const parsed = SeasonVoteInputSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new PlatformError(
        StandardErrorCode.VALIDATION_FAILED,
        400,
        'Invalid vote ballot payload.',
        { issues: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`) },
      );
    }

    const season = await this.store.getDocument<StoredSeasonRecord>(
      'seasons',
      safeSeasonId,
      authContext,
    );
    if (!season) {
      throw new PlatformError(StandardErrorCode.NOT_FOUND, 404, 'Season not found.');
    }

    if (!season.votingEnabled || season.votingStatus !== VotingStatus.OPEN) {
      throw new PlatformError(
        StandardErrorCode.CONFLICT,
        409,
        `Voting for season '${safeSeasonId}' is currently '${season.votingStatus}'.`,
      );
    }

    const candidateUid = parsed.data.candidateUid;
    if (!season.acceptedParticipantUids.includes(candidateUid)) {
      throw new PlatformError(
        StandardErrorCode.BAD_REQUEST,
        400,
        'Selected candidate is not an active accepted participant in this season.',
      );
    }

    if ((season.eliminatedParticipantUids ?? []).includes(candidateUid)) {
      throw new PlatformError(
        StandardErrorCode.CONFLICT,
        409,
        'Selected candidate has already been eliminated and cannot receive votes.',
      );
    }

    const voteId = buildSeasonDocId(safeSeasonId, actor.uid);
    const created = await this.store.createDocumentWithServerTimestamps<SeasonVoteRecord>(
      'season_votes',
      voteId,
      {
        voteId,
        seasonId: safeSeasonId,
        voterUid: actor.uid,
        candidateUid,
      },
      ['createdAt'],
      authContext,
    );

    let seasonCounts = this.cachedVoteCounts.get(safeSeasonId);
    if (!seasonCounts) {
      seasonCounts = new Map();
      this.cachedVoteCounts.set(safeSeasonId, seasonCounts);
    }
    seasonCounts.set(candidateUid, (seasonCounts.get(candidateUid) ?? 0) + 1);

    return created;
  }

  async getVoteSummary(
    seasonId: string,
    actor: VerifiedActor,
    includeLiveTallies: boolean,
    authContext: string,
  ): Promise<SeasonVoteSummary> {
    const safeSeasonId = IdManager.assertValidId(seasonId, 'seasonId');
    const season = await this.store.getDocument<StoredSeasonRecord>(
      'seasons',
      safeSeasonId,
      authContext,
    );
    if (!season) {
      throw new PlatformError(StandardErrorCode.NOT_FOUND, 404, 'Season not found.');
    }

    const voteId = buildSeasonDocId(safeSeasonId, actor.uid);
    const callerBallot = await this.store.getDocument<SeasonVoteRecord>(
      'season_votes',
      voteId,
      authContext,
    );

    const counts = new Map<string, number>();
    if (includeLiveTallies) {
      const votes = await this.store.queryByField<SeasonVoteRecord>(
        'season_votes',
        'seasonId',
        safeSeasonId,
        authContext,
        100,
      );
      for (const v of votes) {
        counts.set(v.candidateUid, (counts.get(v.candidateUid) ?? 0) + 1);
      }
      this.cachedVoteCounts.set(safeSeasonId, counts);
    } else {
      const cached = this.cachedVoteCounts.get(safeSeasonId);
      if (cached) {
        for (const [k, v] of cached.entries()) counts.set(k, v);
      } else if (callerBallot) {
        counts.set(callerBallot.candidateUid, 1);
      }
    }

    const rosterLookup = new Map<string, string>(
      (season.acceptedRoster ?? []).map((r) => [r.uid, r.displayName]),
    );

    const tallies = (season.acceptedParticipantUids ?? []).map((uid) => ({
      candidateUid: uid,
      candidateName: rosterLookup.get(uid) || uid,
      votes: counts.get(uid) ?? 0,
    }));

    const totalVotes = tallies.reduce((sum, item) => sum + item.votes, 0);

    return {
      seasonId: safeSeasonId,
      votingEnabled: season.votingEnabled,
      votingStatus: season.votingStatus,
      totalVotes,
      tallies,
      callerBallot,
    };
  }

  async getAccountOverview(
    actor: VerifiedActor,
    authContext: string,
  ): Promise<AccountOverviewPayload> {
    const [storedPrefs, applications, participations, votes] = await Promise.all([
      this.store.getDocument<UserPreferences>('user_preferences', actor.uid, authContext),
      this.store.queryByField<SeasonApplication>(
        'season_applications',
        'applicantUid',
        actor.uid,
        authContext,
        20,
      ),
      this.store.queryByField<VillaParticipant>(
        'villa_participants',
        'uid',
        actor.uid,
        authContext,
        20,
      ),
      this.store.queryByField<SeasonVoteRecord>(
        'season_votes',
        'voterUid',
        actor.uid,
        authContext,
        20,
      ),
    ]);

    const preferences: UserPreferences = storedPrefs ?? {
      uid: actor.uid,
      profileVisibility: ProfileVisibility.PUBLIC_SHOWCASE,
      broadcastRecordingConsent: false,
      privacyPolicyAccepted: false,
      notifySeasonUpdates: true,
      notifyVotingAlerts: true,
      notifyVillaInvites: true,
    };

    const history: ParticipationHistoryItem[] = [
      ...applications.map((app) => ({
        type: 'season_application' as const,
        referenceId: app.seasonId,
        label: `Season Application (${app.seasonId})`,
        status: app.status,
        timestamp: app.updatedAt || app.submittedAt || app.createdAt,
      })),
      ...participations.map((p) => ({
        type: 'villa_presence' as const,
        referenceId: p.instanceId,
        label: `Villa Room ${p.instanceId} (${p.activeZoneId})`,
        status: p.presenceStatus,
        timestamp: p.lastHeartbeatAt || p.joinedAt,
      })),
      ...votes.map((v) => ({
        type: 'season_vote' as const,
        referenceId: v.seasonId,
        label: `Verified Ballot Cast (${v.seasonId})`,
        status: 'recorded',
        timestamp: v.createdAt,
      })),
    ];

    return { preferences, history };
  }

  async updatePreferences(
    actor: VerifiedActor,
    rawInput: unknown,
    authContext: string,
  ): Promise<UserPreferences> {
    const parsed = UserPreferencesUpdateInputSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new PlatformError(
        StandardErrorCode.VALIDATION_FAILED,
        400,
        'Invalid account preferences payload.',
        { issues: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`) },
      );
    }

    const existing = await this.store.getDocument<UserPreferences>(
      'user_preferences',
      actor.uid,
      authContext,
    );

    const fields: Record<string, unknown> = {
      uid: actor.uid,
      profileVisibility: parsed.data.profileVisibility,
      broadcastRecordingConsent: parsed.data.broadcastRecordingConsent,
      privacyPolicyAccepted: parsed.data.privacyPolicyAccepted,
      notifySeasonUpdates: parsed.data.notifySeasonUpdates,
      notifyVotingAlerts: parsed.data.notifyVotingAlerts,
      notifyVillaInvites: parsed.data.notifyVillaInvites,
      ...(parsed.data.preferredAvatarPreset
        ? { preferredAvatarPreset: parsed.data.preferredAvatarPreset }
        : {}),
      ...(parsed.data.preferredOutfitId ? { preferredOutfitId: parsed.data.preferredOutfitId } : {}),
    };

    if (!existing) {
      return this.store.createDocumentWithServerTimestamps<UserPreferences>(
        'user_preferences',
        actor.uid,
        fields,
        ['createdAt', 'updatedAt'],
        authContext,
      );
    }

    return this.store.updateDocumentWithServerTimestamp<UserPreferences>(
      'user_preferences',
      actor.uid,
      fields,
      ['updatedAt'],
      authContext,
    );
  }
}
