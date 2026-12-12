import type { VerifiedActor } from './core-api.ts';
import type {
  AccountOverviewPayload,
  SeasonApplication,
  SeasonPublicRosterEntry,
  SeasonRecord,
  SeasonVoteRecord,
  SeasonVoteSummary,
  UserPreferences,
} from '../../shared/types/seasons.ts';

export interface ISeasonManagementContract {
  listPublicSeasons(authContext?: string): Promise<SeasonRecord[]>;
  listSeasons(authContext: string): Promise<SeasonRecord[]>;
  upsertSeason(
    actor: VerifiedActor,
    seasonId: string,
    rawInput: unknown,
    authContext: string,
  ): Promise<SeasonRecord>;
  getSeasonRoster(
    seasonId: string,
    authContext: string,
  ): Promise<{ season: SeasonRecord; roster: SeasonPublicRosterEntry[] }>;
  getOwnApplication(
    seasonId: string,
    actor: VerifiedActor,
    authContext: string,
  ): Promise<SeasonApplication | null>;
  submitApplication(
    seasonId: string,
    actor: VerifiedActor,
    rawInput: unknown,
    authContext: string,
  ): Promise<SeasonApplication>;
  listApplications(seasonId: string, authContext: string): Promise<SeasonApplication[]>;
  reviewApplication(
    seasonId: string,
    applicantUid: string,
    actor: VerifiedActor,
    rawInput: unknown,
    authContext: string,
  ): Promise<{ application: SeasonApplication; season: SeasonRecord }>;
  castVote(
    seasonId: string,
    actor: VerifiedActor,
    rawInput: unknown,
    authContext: string,
  ): Promise<SeasonVoteRecord>;
  getVoteSummary(
    seasonId: string,
    actor: VerifiedActor,
    includeLiveTallies: boolean,
    authContext: string,
  ): Promise<SeasonVoteSummary>;
}

export interface IAccountPreferencesContract {
  getAccountOverview(actor: VerifiedActor, authContext: string): Promise<AccountOverviewPayload>;
  updatePreferences(
    actor: VerifiedActor,
    rawInput: unknown,
    authContext: string,
  ): Promise<UserPreferences>;
}
