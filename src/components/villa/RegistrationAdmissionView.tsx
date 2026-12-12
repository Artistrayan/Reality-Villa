import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  PhoneOff,
  RefreshCw,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import { PermissionScope } from '../../../shared/types/core.ts';
import {
  AdmissionStatus,
  PhoneVerificationStatus,
  type SeasonApplication,
  type SeasonRecord,
} from '../../../shared/types/seasons.ts';
import type { IdentityMePayload } from '../../lib/core-api-client.ts';
import { productApiClient } from '../../lib/product-api-client.ts';

const STATUS_TIMELINE: AdmissionStatus[] = [
  AdmissionStatus.DRAFT,
  AdmissionStatus.SUBMITTED,
  AdmissionStatus.UNDER_REVIEW,
  AdmissionStatus.ACCEPTED,
];

export function RegistrationAdmissionView({
  isSignedIn,
  authEnabled = true,
  identityData,
  seasons,
  onSignIn,
  onStatusMessage,
  onErrorMessage,
}: {
  isSignedIn: boolean;
  authEnabled?: boolean;
  identityData: IdentityMePayload | null;
  seasons: SeasonRecord[];
  onSignIn: () => void;
  onStatusMessage: (msg: string) => void;
  onErrorMessage: (msg: string) => void;
}) {
  const [selectedSeasonId, setSelectedSeasonId] = useState<string>(seasons[0]?.seasonId ?? '');
  const [myApplication, setMyApplication] = useState<SeasonApplication | null>(null);
  const [adminApplications, setAdminApplications] = useState<SeasonApplication[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);

  // Form State
  const [fullName, setFullName] = useState('');
  const [age, setAge] = useState(24);
  const [cityRegion, setCityRegion] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [intention, setIntention] = useState<SeasonApplication['relationshipIntention']>(
    'social_competition',
  );
  const [bio, setBio] = useState('');
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [reviewNotesMap, setReviewNotesMap] = useState<Record<string, string>>({});

  const canReviewAdmissions = Boolean(
    identityData?.permissions.includes(PermissionScope.IDENTITY_ADMIN_READ) ||
      identityData?.permissions.includes(PermissionScope.IDENTITY_ROLE_ASSIGN),
  );

  useEffect(() => {
    if (!selectedSeasonId && seasons[0]?.seasonId) {
      setSelectedSeasonId(seasons[0].seasonId);
    }
  }, [seasons, selectedSeasonId]);

  useEffect(() => {
    if (identityData?.actor.displayName && !fullName) {
      setFullName(identityData.actor.displayName);
    }
  }, [identityData?.actor.displayName, fullName]);

  const loadAdmissionState = useCallback(async () => {
    if (!isSignedIn || !selectedSeasonId) return;
    setLoading(true);
    try {
      const own = await productApiClient.getMyApplication(selectedSeasonId);
      setMyApplication(own);
      if (own) {
        setFullName(own.fullName);
        setAge(own.age);
        setCityRegion(own.cityRegion);
        setPhoneNumber(own.phoneNumber ?? '');
        setIntention(own.relationshipIntention);
        setBio(own.bio);
        setConsentAccepted(own.broadcastConsentAccepted);
      }

      if (canReviewAdmissions) {
        const list = await productApiClient.listApplications(selectedSeasonId);
        setAdminApplications(list);
      } else {
        setAdminApplications([]);
      }
    } catch (err) {
      onErrorMessage(err instanceof Error ? err.message : 'Unable to load admission records.');
    } finally {
      setLoading(false);
    }
  }, [canReviewAdmissions, isSignedIn, onErrorMessage, selectedSeasonId]);

  useEffect(() => {
    void loadAdmissionState();
  }, [loadAdmissionState]);

  const handleSaveOrSubmit = async (submitImmediately: boolean) => {
    if (!selectedSeasonId) return;
    if (!consentAccepted) {
      onErrorMessage('Broadcast and Villa rules consent must be checked before saving.');
      return;
    }
    setBusy(true);
    try {
      const saved = await productApiClient.submitApplication(selectedSeasonId, {
        fullName: fullName.trim(),
        age: Number(age),
        cityRegion: cityRegion.trim(),
        phoneNumber: phoneNumber.trim(),
        relationshipIntention: intention,
        bio: bio.trim(),
        broadcastConsentAccepted: true,
        submitImmediately,
      });
      setMyApplication(saved);
      onStatusMessage(
        submitImmediately
          ? `Application submitted to "${selectedSeasonId}" (Status: ${saved.status}).`
          : `Application draft saved for "${selectedSeasonId}".`,
      );
      await loadAdmissionState();
    } catch (err) {
      onErrorMessage(err instanceof Error ? err.message : 'Application save failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleDecision = async (
    applicantUid: string,
    decision:
      | AdmissionStatus.UNDER_REVIEW
      | AdmissionStatus.ACCEPTED
      | AdmissionStatus.WAITLISTED
      | AdmissionStatus.REJECTED,
  ) => {
    if (!selectedSeasonId) return;
    setBusy(true);
    try {
      const res = await productApiClient.reviewApplication(selectedSeasonId, applicantUid, {
        decision,
        reviewNotes: reviewNotesMap[applicantUid]?.trim() || undefined,
        promoteToContestantRole: decision === AdmissionStatus.ACCEPTED,
      });
      onStatusMessage(`Application for ${res.application.fullName} updated to "${decision}".`);
      await loadAdmissionState();
    } catch (err) {
      onErrorMessage(err instanceof Error ? err.message : 'Review decision failed.');
    } finally {
      setBusy(false);
    }
  };

  const finalized =
    myApplication?.status === AdmissionStatus.ACCEPTED ||
    myApplication?.status === AdmissionStatus.REJECTED;

  return (
    <div className="space-y-6">
      {/* Header */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="text-xs font-mono text-amber-700 dark:text-amber-400">
            Contestant Onboarding &amp; Server-Validated Eligibility
          </div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-50">
            Season Registration &amp; Admission
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {seasons.length > 0 && (
            <select
              aria-label="Target season for application"
              value={selectedSeasonId}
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
          {isSignedIn && (
            <button
              type="button"
              onClick={() => void loadAdmissionState()}
              disabled={loading}
              className="min-h-[42px] px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh Status</span>
            </button>
          )}
        </div>
      </section>

      {!authEnabled ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center space-y-3">
          <UserPlus className="w-8 h-8 mx-auto text-amber-600" />
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50">
            Contestant Applications Temporarily Paused
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
            Firebase &amp; Authentication are currently disabled (preserved for later activation).
            Verified applications require an active user identity once re-enabled.
          </p>
        </div>
      ) : !isSignedIn ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center space-y-4">
          <UserPlus className="w-8 h-8 mx-auto text-amber-600" />
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50">
            Sign in with Google to Apply
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
            Contestant applications bind securely to your verified account ID so you can save drafts
            and track admission decisions.
          </p>
          <button
            type="button"
            onClick={onSignIn}
            className="min-h-[44px] px-5 py-2.5 text-sm font-semibold text-white bg-slate-900 dark:bg-slate-100 dark:text-slate-900 rounded-xl"
          >
            Sign in with Google
          </button>
        </div>
      ) : seasons.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 text-sm text-slate-600 dark:text-slate-400">
          No open season is configured yet. An administrator must configure a season with status{' '}
          <span className="font-mono">applications_open</span> before contestants can apply.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Application Form */}
          <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5">
            {/* Admission Status Tracker */}
            <div className="space-y-2 pb-4 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-900 dark:text-slate-100 inline-flex items-center gap-1.5">
                  <ClipboardCheck className="w-4 h-4 text-amber-600" />
                  <span>Admission Pipeline Status</span>
                </span>
                <span className="font-mono text-amber-700 dark:text-amber-400">
                  {myApplication ? myApplication.status : 'not_started'}
                </span>
              </div>

              <div className="grid grid-cols-4 gap-2 pt-1">
                {STATUS_TIMELINE.map((step) => {
                  const active = myApplication?.status === step;
                  return (
                    <div
                      key={step}
                      className={`px-2.5 py-2 rounded-lg text-[11px] font-mono text-center border ${
                        active
                          ? 'bg-amber-600 text-white border-amber-500 font-semibold'
                          : 'bg-slate-50 dark:bg-slate-950 text-slate-500 border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      {step}
                    </div>
                  );
                })}
              </div>

              {myApplication?.reviewNotes && (
                <div className="text-xs text-slate-600 dark:text-slate-300 pt-1">
                  Reviewer Note: {myApplication.reviewNotes}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label
                  htmlFor="appFullName"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Full Name
                </label>
                <input
                  id="appFullName"
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  disabled={finalized || busy}
                  required
                  className="w-full min-h-[42px] px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl disabled:opacity-60"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="appAge"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Age (18+ Enforced)
                </label>
                <input
                  id="appAge"
                  type="number"
                  min={18}
                  max={99}
                  value={age}
                  onChange={(e) => setAge(Number(e.target.value))}
                  disabled={finalized || busy}
                  required
                  className="w-full min-h-[42px] px-3 py-2 text-sm font-mono bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl disabled:opacity-60"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label
                  htmlFor="appCity"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  City / Region
                </label>
                <input
                  id="appCity"
                  type="text"
                  placeholder="e.g. Tehran / Istanbul / London"
                  value={cityRegion}
                  onChange={(e) => setCityRegion(e.target.value)}
                  disabled={finalized || busy}
                  required
                  className="w-full min-h-[42px] px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl disabled:opacity-60"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="appIntention"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Participation Intention
                </label>
                <select
                  id="appIntention"
                  value={intention}
                  onChange={(e) =>
                    setIntention(e.target.value as SeasonApplication['relationshipIntention'])
                  }
                  disabled={finalized || busy}
                  className="w-full min-h-[42px] px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl disabled:opacity-60"
                >
                  <option value="social_competition">Social Strategy &amp; Competition</option>
                  <option value="serious_connection">Meaningful Social Connection</option>
                  <option value="creative_collaboration">Creative Residency &amp; Showcases</option>
                  <option value="undecided">Exploring Season Experience</option>
                </select>
              </div>
            </div>

            {/* Honest Phone Verification Integration Point */}
            <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <label
                  htmlFor="appPhone"
                  className="font-medium text-slate-700 dark:text-slate-300"
                >
                  Optional Contact Phone (Stored Private)
                </label>
                <span className="font-mono text-amber-700 dark:text-amber-400 inline-flex items-center gap-1">
                  <PhoneOff className="w-3.5 h-3.5" />
                  <span>
                    SMS Provider Not Connected —{' '}
                    {myApplication?.phoneVerificationStatus ?? PhoneVerificationStatus.NOT_CONNECTED}
                  </span>
                </span>
              </div>
              <input
                id="appPhone"
                type="tel"
                placeholder="+98 912 000 0000"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                disabled={finalized || busy}
                className="w-full min-h-[40px] px-3 py-2 text-xs font-mono bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg disabled:opacity-60"
              />
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                No fake OTP verification is performed here. Numbers are stored strictly in private
                review records and remain marked Unverified until an SMS provider is wired.
              </p>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="appBio"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Introduction &amp; Villa Fit (Min 10 characters)
              </label>
              <textarea
                id="appBio"
                rows={3}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                disabled={finalized || busy}
                required
                className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl disabled:opacity-60"
              />
            </div>

            <label className="flex items-start gap-3 text-xs text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={consentAccepted}
                onChange={(e) => setConsentAccepted(e.target.checked)}
                disabled={finalized || busy}
                className="mt-0.5 h-4 w-4 rounded border-slate-300"
              />
              <span>
                I confirm I am 18 years or older, agree to the Reality Villa Broadcast &amp; Conduct
                Rules, and acknowledge that private residential wings remain excluded from spectator
                viewing.
              </span>
            </label>

            {finalized ? (
              <div className="text-xs font-medium text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" />
                <span>Application has been finalized ({myApplication?.status}).</span>
              </div>
            ) : (
              <div className="flex flex-wrap gap-3 pt-1">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleSaveOrSubmit(false)}
                  className="min-h-[44px] px-4 py-2 text-xs font-medium text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
                >
                  Save Draft
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleSaveOrSubmit(true)}
                  className="min-h-[44px] px-5 py-2 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-500 rounded-xl disabled:opacity-50"
                >
                  Submit Application
                </button>
              </div>
            )}
          </div>

          {/* Right Column: Rules Checklist + Admin Review Console */}
          <div className="lg:col-span-5 space-y-6">
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3 text-xs">
              <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-50">
                <ShieldCheck className="w-4 h-4 text-amber-600" />
                <span>Server-Enforced Admission Checks</span>
              </div>
              <ul className="space-y-1.5 text-slate-600 dark:text-slate-400">
                <li>• Applicant UID comes strictly from verified Firebase ID token.</li>
                <li>• Minimum age 18 and explicit broadcast consent required by Zod schema.</li>
                <li>• Applications cannot be read by other contestants or spectators.</li>
                <li>• Accepted candidates are automatically promoted to the Contestant role.</li>
              </ul>
            </section>

            {canReviewAdmissions && (
              <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                    Admin Admission Review Queue
                  </h2>
                  <span className="text-xs font-mono text-slate-500">
                    {adminApplications.length} record(s)
                  </span>
                </div>

                {adminApplications.length === 0 ? (
                  <div className="p-5 text-xs text-slate-500">
                    No applications submitted for this season yet.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-200 dark:divide-slate-800">
                    {adminApplications.map((app) => (
                      <div key={app.applicationId} className="p-4 space-y-2.5 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-900 dark:text-slate-100">
                            {app.fullName} ({app.age} · {app.cityRegion})
                          </span>
                          <span className="font-mono text-amber-700 dark:text-amber-400">
                            {app.status}
                          </span>
                        </div>
                        <p className="text-slate-600 dark:text-slate-400">{app.bio}</p>
                        <input
                          type="text"
                          placeholder="Optional reviewer note..."
                          value={reviewNotesMap[app.applicantUid] ?? ''}
                          onChange={(e) =>
                            setReviewNotesMap((prev) => ({
                              ...prev,
                              [app.applicantUid]: e.target.value,
                            }))
                          }
                          className="w-full px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
                        />
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              void handleDecision(app.applicantUid, AdmissionStatus.UNDER_REVIEW)
                            }
                            className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            Review
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              void handleDecision(app.applicantUid, AdmissionStatus.ACCEPTED)
                            }
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white hover:bg-emerald-500"
                          >
                            Accept &amp; Promote
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              void handleDecision(app.applicantUid, AdmissionStatus.WAITLISTED)
                            }
                            className="px-2.5 py-1.5 rounded-lg bg-amber-600 text-white hover:bg-amber-500"
                          >
                            Waitlist
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              void handleDecision(app.applicantUid, AdmissionStatus.REJECTED)
                            }
                            className="px-2.5 py-1.5 rounded-lg bg-red-600 text-white hover:bg-red-500"
                          >
                            Reject
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
