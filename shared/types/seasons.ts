import { z } from 'zod';
import { ID_PATTERN, SLUG_PATTERN } from './core.ts';

export const SEASON_API_VERSION = '1.0.0' as const;

export enum SeasonStatus {
  DRAFT = 'draft',
  APPLICATIONS_OPEN = 'applications_open',
  ACTIVE = 'active',
  VOTING = 'voting',
  COMPLETED = 'completed',
  ARCHIVED = 'archived',
}

export enum AdmissionStatus {
  DRAFT = 'draft',
  SUBMITTED = 'submitted',
  UNDER_REVIEW = 'under_review',
  ACCEPTED = 'accepted',
  WAITLISTED = 'waitlisted',
  REJECTED = 'rejected',
}

export enum VotingStatus {
  NOT_OPEN = 'not_open',
  OPEN = 'open',
  CLOSED = 'closed',
}

export enum PhoneVerificationStatus {
  NOT_CONNECTED = 'provider_not_connected',
  UNVERIFIED = 'unverified',
}

export enum ProfileVisibility {
  PUBLIC_SHOWCASE = 'public_showcase',
  CONTESTANTS_ONLY = 'contestants_only',
  PRIVATE = 'private',
}

export const PHONE_NUMBER_PATTERN = /^\+?[0-9\-\s]{7,20}$/;

export const SeasonUpsertInputSchema = z.object({
  seasonId: z.string().regex(ID_PATTERN),
  title: z.string().trim().min(3).max(100),
  slug: z.string().trim().regex(SLUG_PATTERN).min(2).max(64),
  status: z.nativeEnum(SeasonStatus),
  isDevelopmentConfig: z.boolean().default(true),
  applicationOpenAt: z.string().datetime(),
  applicationCloseAt: z.string().datetime(),
  startsAt: z.string().datetime(),
  endsAt: z.string().datetime(),
  maxParticipants: z.number().int().min(2).max(32),
  votingEnabled: z.boolean().default(false),
  votingStatus: z.nativeEnum(VotingStatus).default(VotingStatus.NOT_OPEN),
  eliminatedParticipantUids: z.array(z.string().regex(ID_PATTERN)).max(32).default([]),
  prizeSummary: z.string().trim().min(4).max(500),
  rulesSummary: z.string().trim().min(10).max(1500),
});

export type SeasonUpsertInput = z.infer<typeof SeasonUpsertInputSchema>;

export interface SeasonRecord extends SeasonUpsertInput {
  acceptedParticipantUids: string[];
  updatedBy: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface SeasonPublicRosterEntry {
  uid: string;
  displayName: string;
  eliminated: boolean;
}

export const SeasonApplicationInputSchema = z.object({
  fullName: z.string().trim().min(2).max(80),
  age: z.number().int().min(18, 'Minimum age requirement is 18 years.').max(99),
  cityRegion: z.string().trim().min(2).max(80),
  phoneNumber: z
    .string()
    .trim()
    .regex(PHONE_NUMBER_PATTERN, 'Enter a valid international phone format (7-20 digits).')
    .optional()
    .or(z.literal('')),
  relationshipIntention: z.enum([
    'serious_connection',
    'social_competition',
    'creative_collaboration',
    'undecided',
  ]),
  bio: z.string().trim().min(10).max(500),
  broadcastConsentAccepted: z.literal(true, {
    error: 'Broadcast & Villa rules consent must be explicitly accepted.',
  }),
  submitImmediately: z.boolean().default(true),
});

export type SeasonApplicationInput = z.infer<typeof SeasonApplicationInputSchema>;

export interface SeasonApplication {
  applicationId: string;
  seasonId: string;
  applicantUid: string;
  fullName: string;
  age: number;
  cityRegion: string;
  phoneNumber?: string;
  phoneVerificationStatus: PhoneVerificationStatus;
  relationshipIntention:
    | 'serious_connection'
    | 'social_competition'
    | 'creative_collaboration'
    | 'undecided';
  bio: string;
  broadcastConsentAccepted: boolean;
  status: AdmissionStatus;
  reviewNotes?: string;
  reviewedBy?: string;
  submittedAt?: string;
  createdAt?: string;
  updatedAt?: string;
}

export const AdmissionReviewInputSchema = z.object({
  decision: z.enum([
    AdmissionStatus.UNDER_REVIEW,
    AdmissionStatus.ACCEPTED,
    AdmissionStatus.WAITLISTED,
    AdmissionStatus.REJECTED,
  ]),
  reviewNotes: z.string().trim().max(280).optional(),
  promoteToContestantRole: z.boolean().default(true),
});

export type AdmissionReviewInput = z.infer<typeof AdmissionReviewInputSchema>;

export const SeasonVoteInputSchema = z.object({
  candidateUid: z.string().regex(ID_PATTERN),
});

export type SeasonVoteInput = z.infer<typeof SeasonVoteInputSchema>;

export interface SeasonVoteRecord {
  voteId: string;
  seasonId: string;
  voterUid: string;
  candidateUid: string;
  createdAt?: string;
}

export interface SeasonVoteTally {
  candidateUid: string;
  candidateName: string;
  votes: number;
}

export interface SeasonVoteSummary {
  seasonId: string;
  votingEnabled: boolean;
  votingStatus: VotingStatus;
  totalVotes: number;
  tallies: SeasonVoteTally[];
  callerBallot: SeasonVoteRecord | null;
}

export const UserPreferencesUpdateInputSchema = z.object({
  profileVisibility: z.nativeEnum(ProfileVisibility),
  broadcastRecordingConsent: z.boolean(),
  privacyPolicyAccepted: z.boolean(),
  notifySeasonUpdates: z.boolean(),
  notifyVotingAlerts: z.boolean(),
  notifyVillaInvites: z.boolean(),
  preferredAvatarPreset: z.string().regex(ID_PATTERN).max(64).optional(),
  preferredOutfitId: z.string().regex(ID_PATTERN).max(64).optional(),
});

export type UserPreferencesUpdateInput = z.infer<typeof UserPreferencesUpdateInputSchema>;

export interface UserPreferences extends UserPreferencesUpdateInput {
  uid: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface ParticipationHistoryItem {
  type: 'season_application' | 'villa_presence' | 'season_vote';
  referenceId: string;
  label: string;
  status: string;
  timestamp?: string;
}

export interface AccountOverviewPayload {
  preferences: UserPreferences;
  history: ParticipationHistoryItem[];
}
