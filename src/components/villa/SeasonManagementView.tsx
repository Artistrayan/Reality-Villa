import { useCallback, useEffect, useState } from 'react';
import {
  Award,
  Calendar,
  CheckCircle2,
  PlusCircle,
  RefreshCw,
  ShieldAlert,
  Users,
  Vote,
} from 'lucide-react';
import { PermissionScope } from '../../../shared/types/core.ts';
import {
  SeasonStatus,
  VotingStatus,
  type SeasonPublicRosterEntry,
  type SeasonRecord,
  type SeasonVoteSummary,
} from '../../../shared/types/seasons.ts';
import type { IdentityMePayload } from '../../lib/core-api-client.ts';
import { productApiClient } from '../../lib/product-api-client.ts';
import type { ProductScreenKey } from './MainEntranceView.tsx';

function formatIsoShort(iso?: string): string {
  if (!iso) return 'Not set';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toISOString().slice(0, 10);
}

export function SeasonManagementView({
  isSignedIn,
  authEnabled = true,
  identityData,
  publicSeasons,
  onSeasonsUpdated,
  onSignIn,
  onNavigate,
  onStatusMessage,
  onErrorMessage,
}: {
  isSignedIn: boolean;
  authEnabled?: boolean;
  identityData: IdentityMePayload | null;
  publicSeasons: SeasonRecord[];
  onSeasonsUpdated: (seasons: SeasonRecord[]) => void;
  onSignIn: () => void;
  onNavigate: (screen: ProductScreenKey) => void;
  onStatusMessage: (msg: string) => void;
  onErrorMessage: (msg: string) => void;
}) {
  const [seasons, setSeasons] = useState<SeasonRecord[]>(publicSeasons);
  const [selectedSeasonId, setSelectedSeasonId] = useState<string>(
    publicSeasons[0]?.seasonId ?? '',
  );
  const [roster, setRoster] = useState<SeasonPublicRosterEntry[]>([]);
  const [voteSummary, setVoteSummary] = useState<SeasonVoteSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [showEditor, setShowEditor] = useState(false);

  // Admin Season Configuration form fields
  const [seasonIdInput, setSeasonIdInput] = useState('season_01');
  const [titleInput, setTitleInput] = useState('Reality Villa — Season 01');
  const [slugInput, setSlugInput] = useState('season-01');
  const [statusInput, setStatusInput] = useState<SeasonStatus>(SeasonStatus.APPLICATIONS_OPEN);
  const [isDevConfigInput, setIsDevConfigInput] = useState(true);
  const [maxParticipantsInput, setMaxParticipantsInput] = useState(12);
  const [votingEnabledInput, setVotingEnabledInput] = useState(false);
  const [votingStatusInput, setVotingStatusInput] = useState<VotingStatus>(VotingStatus.NOT_OPEN);
  const [prizeSummaryInput, setPrizeSummaryInput] = useState(
    'Season Grand Prize Pool & Featured Studio Residency (Development Configuration)',
  );
  const [rulesSummaryInput, setRulesSummaryInput] = useState(
    'Participants must be 18+, keep private residential wings unstreamed, and follow community conduct guidelines.',
  );

  const canManageSeasons = Boolean(
    identityData?.permissions.includes(PermissionScope.PLATFORM_CONFIG_WRITE),
  );

  useEffect(() => {
    setSeasons(publicSeasons);
    if (!selectedSeasonId && publicSeasons[0]?.seasonId) {
      setSelectedSeasonId(publicSeasons[0].seasonId);
    }
  }, [publicSeasons, selectedSeasonId]);

  const loadSeasonDetail = useCallback(async () => {
    setLoading(true);
    try {
      const list = isSignedIn
        ? await productApiClient.listSeasons()
        : await productApiClient.getPublicSeasons();
      setSeasons(list);
      onSeasonsUpdated(list);

      const targetId =
        selectedSeasonId && list.some((s) => s.seasonId === selectedSeasonId)
          ? selectedSeasonId
          : list[0]?.seasonId ?? '';
      setSelectedSeasonId(targetId);

      if (targetId && isSignedIn) {
        const [rosterRes, voteRes] = await Promise.all([
          productApiClient.getSeasonRoster(targetId),
          productApiClient.getVoteSummary(targetId),
        ]);
        setRoster(rosterRes.roster);
        setVoteSummary(voteRes);
      } else {
        setRoster([]);
        setVoteSummary(null);
      }
    } catch (err) {
      onErrorMessage(err instanceof Error ? err.message : 'Unable to load season details.');
    } finally {
      setLoading(false);
    }
  }, [isSignedIn, onErrorMessage, onSeasonsUpdated, selectedSeasonId]);

  useEffect(() => {
    if (isSignedIn) {
      void loadSeasonDetail();
    }
  }, [isSignedIn, selectedSeasonId, loadSeasonDetail]);

  const activeSeason = seasons.find((s) => s.seasonId === selectedSeasonId) ?? seasons[0] ?? null;

  const populateEditorFromActive = () => {
    if (activeSeason) {
      setSeasonIdInput(activeSeason.seasonId);
      setTitleInput(activeSeason.title);
      setSlugInput(activeSeason.slug);
      setStatusInput(activeSeason.status);
      setIsDevConfigInput(activeSeason.isDevelopmentConfig);
      setMaxParticipantsInput(activeSeason.maxParticipants);
      setVotingEnabledInput(activeSeason.votingEnabled);
      setVotingStatusInput(activeSeason.votingStatus);
      setPrizeSummaryInput(activeSeason.prizeSummary);
      setRulesSummaryInput(activeSeason.rulesSummary);
    }
    setShowEditor((prev) => !prev);
  };

  const handleSaveSeason = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const now = Date.now();
      const dayMs = 86_400_000;
      const saved = await productApiClient.upsertSeason(seasonIdInput.trim(), {
        seasonId: seasonIdInput.trim(),
        title: titleInput.trim(),
        slug: slugInput.trim().toLowerCase(),
        status: statusInput,
        isDevelopmentConfig: isDevConfigInput,
        applicationOpenAt: activeSeason?.applicationOpenAt ?? new Date(now).toISOString(),
        applicationCloseAt:
          activeSeason?.applicationCloseAt ?? new Date(now + 14 * dayMs).toISOString(),
        startsAt: activeSeason?.startsAt ?? new Date(now + 15 * dayMs).toISOString(),
        endsAt: activeSeason?.endsAt ?? new Date(now + 45 * dayMs).toISOString(),
        maxParticipants: maxParticipantsInput,
        votingEnabled: votingEnabledInput,
        votingStatus: votingStatusInput,
        eliminatedParticipantUids: activeSeason?.eliminatedParticipantUids ?? [],
        prizeSummary: prizeSummaryInput.trim(),
        rulesSummary: rulesSummaryInput.trim(),
      });
      setSelectedSeasonId(saved.seasonId);
      setShowEditor(false);
      onStatusMessage(`Saved season "${saved.title}" (${saved.status}).`);
      await loadSeasonDetail();
    } catch (err) {
      onErrorMessage(err instanceof Error ? err.message : 'Failed to save season.');
    } finally {
      setBusy(false);
    }
  };

  const handleCastVote = async (candidateUid: string) => {
    if (!activeSeason) return;
    setBusy(true);
    try {
      const receipt = await productApiClient.castVote(activeSeason.seasonId, candidateUid);
      onStatusMessage(
        `Single-ballot vote recorded cleanly for ${candidateUid} (Receipt: ${receipt.voteId}).`,
      );
      await loadSeasonDetail();
    } catch (err) {
      onErrorMessage(err instanceof Error ? err.message : 'Vote submission failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="text-xs font-mono text-amber-700 dark:text-amber-400">
            Season Lifecycle, Contestant Roster &amp; Single-Ballot Voting
          </div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-50">
            Season Management &amp; Public Voting
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {seasons.length > 0 && (
            <select
              aria-label="Select season"
              value={activeSeason?.seasonId ?? ''}
              onChange={(e) => setSelectedSeasonId(e.target.value)}
              className="min-h-[42px] px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
            >
              {seasons.map((s) => (
                <option key={s.seasonId} value={s.seasonId}>
                  {s.title} ({s.status})
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={() => void loadSeasonDetail()}
            disabled={loading}
            className="min-h-[42px] px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          {canManageSeasons && (
            <button
              type="button"
              onClick={populateEditorFromActive}
              className="min-h-[42px] px-4 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-slate-100 dark:text-slate-900 rounded-xl inline-flex items-center gap-1.5"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>{showEditor ? 'Close Season Editor' : 'Create / Edit Season'}</span>
            </button>
          )}
        </div>
      </section>

      {/* Admin Inline Season Editor */}
      {canManageSeasons && showEditor && (
        <form
          onSubmit={handleSaveSeason}
          className="bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-800 rounded-2xl p-6 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">
              Admin Season Configuration
            </h2>
            <span className="text-xs font-mono text-amber-700 dark:text-amber-400">
              Persisted to Firestore <span className="font-mono">seasons</span>
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1">
              <label
                htmlFor="seasonIdInput"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Season ID
              </label>
              <input
                id="seasonIdInput"
                type="text"
                value={seasonIdInput}
                onChange={(e) => setSeasonIdInput(e.target.value)}
                pattern="^[a-zA-Z0-9_-]{3,128}$"
                required
                className="w-full px-3 py-2 text-xs font-mono bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="seasonTitleInput"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Season Title
              </label>
              <input
                id="seasonTitleInput"
                type="text"
                value={titleInput}
                onChange={(e) => setTitleInput(e.target.value)}
                minLength={3}
                required
                className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="seasonSlugInput"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                URL Slug
              </label>
              <input
                id="seasonSlugInput"
                type="text"
                value={slugInput}
                onChange={(e) => setSlugInput(e.target.value)}
                pattern="^[a-z0-9]+(-[a-z0-9]+)*$"
                required
                className="w-full px-3 py-2 text-xs font-mono bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div className="space-y-1">
              <label
                htmlFor="seasonStatusInput"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Season Status
              </label>
              <select
                id="seasonStatusInput"
                value={statusInput}
                onChange={(e) => setStatusInput(e.target.value as SeasonStatus)}
                className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
              >
                {Object.values(SeasonStatus).map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="seasonMaxInput"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Max Participants
              </label>
              <input
                id="seasonMaxInput"
                type="number"
                min={2}
                max={32}
                value={maxParticipantsInput}
                onChange={(e) => setMaxParticipantsInput(Number(e.target.value))}
                className="w-full px-3 py-2 text-xs font-mono bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="votingStatusSelect"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Voting Window
              </label>
              <select
                id="votingStatusSelect"
                value={votingStatusInput}
                onChange={(e) => setVotingStatusInput(e.target.value as VotingStatus)}
                className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
              >
                {Object.values(VotingStatus).map((vs) => (
                  <option key={vs} value={vs}>
                    {vs}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col justify-end gap-2 pb-1 text-xs">
              <label className="inline-flex items-center gap-2 text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={votingEnabledInput}
                  onChange={(e) => setVotingEnabledInput(e.target.checked)}
                />
                <span>Voting Enabled</span>
              </label>
              <label className="inline-flex items-center gap-2 text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={isDevConfigInput}
                  onChange={(e) => setIsDevConfigInput(e.target.checked)}
                />
                <span>Flag as Development Config</span>
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label
                htmlFor="prizeSummaryInput"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Prize &amp; Incentive Summary
              </label>
              <textarea
                id="prizeSummaryInput"
                rows={2}
                value={prizeSummaryInput}
                onChange={(e) => setPrizeSummaryInput(e.target.value)}
                required
                className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
              />
            </div>
            <div className="space-y-1">
              <label
                htmlFor="rulesSummaryInput"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Season Conduct &amp; Rules
              </label>
              <textarea
                id="rulesSummaryInput"
                rows={2}
                value={rulesSummaryInput}
                onChange={(e) => setRulesSummaryInput(e.target.value)}
                required
                className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={busy}
            className="min-h-[42px] px-5 py-2 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-500 rounded-xl disabled:opacity-50"
          >
            Save Season Record
          </button>
        </form>
      )}

      {/* Honest Empty State if 0 seasons exist */}
      {!activeSeason ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 space-y-4">
          <div className="flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div className="space-y-1.5">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">
                No Season Configured in Firestore Yet
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
                {authEnabled
                  ? 'This screen reads directly from the seasons collection rather than inventing fake contestants or fake seasons. An administrator can create Season 01 above, or sign in with an operator account.'
                  : 'Firebase and Authentication are temporarily disabled (preserved for later activation), and no season has been published to local storage yet.'}
              </p>
            </div>
          </div>
          {authEnabled && !isSignedIn && (
            <button
              type="button"
              onClick={onSignIn}
              className="min-h-[42px] px-4 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-slate-100 dark:text-slate-900 rounded-xl"
            >
              Sign in with Google
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          {/* Development Config Disclosure */}
          {activeSeason.isDevelopmentConfig && (
            <div
              role="status"
              className="bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-800 rounded-xl px-4 py-3 text-xs text-amber-950 dark:text-amber-200"
            >
              <strong>Development Config Active:</strong> This season metadata is flagged{' '}
              <span className="font-mono">isDevelopmentConfig=true</span> for live integration
              testing prior to official broadcast launch.
            </div>
          )}

          {/* KPI Summary Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-1">
              <div className="text-xs text-slate-500 dark:text-slate-400">Season Status</div>
              <div className="text-lg font-semibold font-mono text-slate-900 dark:text-slate-50">
                {activeSeason.status}
              </div>
              <div className="text-xs font-mono text-slate-500">ID: {activeSeason.seasonId}</div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-1">
              <div className="text-xs text-slate-500 dark:text-slate-400">Admitted Roster</div>
              <div className="text-lg font-semibold font-mono text-slate-900 dark:text-slate-50">
                {activeSeason.acceptedParticipantUids.length} / {activeSeason.maxParticipants}
              </div>
              <div className="text-xs text-slate-500">
                {activeSeason.eliminatedParticipantUids.length} eliminated
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-1">
              <div className="text-xs text-slate-500 dark:text-slate-400">Schedule Window</div>
              <div className="text-sm font-semibold font-mono text-slate-900 dark:text-slate-50 inline-flex items-center gap-1.5">
                <Calendar className="w-4 h-4 text-amber-600" />
                <span>
                  {formatIsoShort(activeSeason.startsAt)} → {formatIsoShort(activeSeason.endsAt)}
                </span>
              </div>
              <div className="text-xs text-slate-500">
                Apps close {formatIsoShort(activeSeason.applicationCloseAt)}
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-1">
              <div className="text-xs text-slate-500 dark:text-slate-400">Voting Status</div>
              <div className="text-lg font-semibold font-mono text-slate-900 dark:text-slate-50">
                {activeSeason.votingEnabled ? activeSeason.votingStatus : 'disabled'}
              </div>
              <div className="text-xs text-slate-500">
                {voteSummary ? `${voteSummary.totalVotes} verified ballot(s)` : 'Sign in to vote'}
              </div>
            </div>
          </div>

          {/* Prize & Rules Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-2">
              <div className="flex items-center gap-2 text-xs font-mono text-amber-700 dark:text-amber-400">
                <Award className="w-4 h-4" />
                <span>Prize &amp; Broadcast Reward Structure</span>
              </div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">
                {activeSeason.title}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {activeSeason.prizeSummary}
              </p>
            </section>

            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-3">
              <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                Season Eligibility &amp; House Rules
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {activeSeason.rulesSummary}
              </p>
              <button
                type="button"
                onClick={() => onNavigate('apply')}
                className="min-h-[40px] px-4 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-slate-100 dark:text-slate-900 rounded-lg"
              >
                Open Registration &amp; Admission
              </button>
            </section>
          </div>

          {/* Roster & Single-Ballot Voting Panel */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <section className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-amber-600" />
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                    Admitted Season Participants
                  </h2>
                </div>
                <span className="text-xs font-mono text-slate-500">
                  {activeSeason.acceptedParticipantUids.length} admitted
                </span>
              </div>

              {!isSignedIn ? (
                <div className="p-6 text-xs text-slate-600 dark:text-slate-400 space-y-3">
                  <p>Sign in with Google to view the full season roster and cast your ballot.</p>
                  <button
                    type="button"
                    onClick={onSignIn}
                    className="min-h-[40px] px-4 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-slate-100 dark:text-slate-900 rounded-lg"
                  >
                    Sign in with Google
                  </button>
                </div>
              ) : roster.length === 0 ? (
                <div className="p-6 text-xs text-slate-500 dark:text-slate-400">
                  No applicants have been admitted to this season yet.
                </div>
              ) : (
                <div className="divide-y divide-slate-200 dark:divide-slate-800">
                  {roster.map((entry) => (
                    <div
                      key={entry.uid}
                      className="px-5 py-3.5 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                          {entry.displayName}
                        </div>
                        <div className="text-[11px] font-mono text-slate-500">
                          {entry.uid}
                        </div>
                      </div>
                      <span
                        className={`text-xs font-mono ${
                          entry.eliminated
                            ? 'text-red-600 dark:text-red-400'
                            : 'text-emerald-700 dark:text-emerald-400'
                        }`}
                      >
                        {entry.eliminated ? 'eliminated' : 'active'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Single-Ballot Voting Section */}
            <section className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Vote className="w-4 h-4 text-amber-600" />
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                    Verified Single-Ballot Public Voting
                  </h2>
                </div>
                <span className="text-xs font-mono text-slate-500">1 Vote / Account / Season</span>
              </div>

              {!isSignedIn ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Authentication is enforced by Firestore rules and backend contracts to prevent
                  duplicate voting. Sign in to participate.
                </p>
              ) : voteSummary?.callerBallot ? (
                <div className="bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 rounded-xl p-4 space-y-1 text-xs">
                  <div className="font-semibold text-emerald-900 dark:text-emerald-200 inline-flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Ballot Locked &amp; Recorded</span>
                  </div>
                  <div className="font-mono text-emerald-800 dark:text-emerald-300">
                    Candidate: {voteSummary.callerBallot.candidateUid} · Receipt:{' '}
                    {voteSummary.callerBallot.voteId}
                  </div>
                </div>
              ) : !activeSeason.votingEnabled || activeSeason.votingStatus !== VotingStatus.OPEN ? (
                <div className="text-xs text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                  Voting for this season is currently{' '}
                  <span className="font-mono font-semibold">{activeSeason.votingStatus}</span>.
                </div>
              ) : null}

              {isSignedIn && voteSummary && voteSummary.tallies.length > 0 && (
                <div className="space-y-3 pt-2">
                  {voteSummary.tallies.map((t) => {
                    const isEliminated = activeSeason.eliminatedParticipantUids.includes(
                      t.candidateUid,
                    );
                    const pct =
                      voteSummary.totalVotes > 0
                        ? Math.round((t.votes / voteSummary.totalVotes) * 100)
                        : 0;
                    const canVoteThis =
                      activeSeason.votingEnabled &&
                      activeSeason.votingStatus === VotingStatus.OPEN &&
                      !voteSummary.callerBallot &&
                      !isEliminated;

                    return (
                      <div
                        key={t.candidateUid}
                        className="border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                              {t.candidateName}
                            </div>
                            <div className="text-[11px] font-mono text-slate-500">
                              {t.votes} vote(s) · {pct}%{isEliminated ? ' · Eliminated' : ''}
                            </div>
                          </div>

                          {canVoteThis && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleCastVote(t.candidateUid)}
                              className="min-h-[38px] px-3.5 py-1.5 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-500 rounded-lg disabled:opacity-50"
                            >
                              Vote
                            </button>
                          )}
                        </div>
                        <div className="h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-amber-600 transition-all"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
