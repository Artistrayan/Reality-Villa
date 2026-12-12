import { useCallback, useEffect, useState } from 'react';
import { Bell, History, KeyRound, Lock, RefreshCw, ShieldCheck, UserCog } from 'lucide-react';
import {
  ProfileVisibility,
  type ParticipationHistoryItem,
  type UserPreferences,
} from '../../../shared/types/seasons.ts';
import { coreApiClient, type IdentityMePayload } from '../../lib/core-api-client.ts';
import { productApiClient } from '../../lib/product-api-client.ts';

export function UserAccountView({
  isSignedIn,
  authEnabled = true,
  identityData,
  onSignIn,
  onRefreshIdentity,
  onStatusMessage,
  onErrorMessage,
}: {
  isSignedIn: boolean;
  authEnabled?: boolean;
  identityData: IdentityMePayload | null;
  onSignIn: () => void;
  onRefreshIdentity: () => Promise<void>;
  onStatusMessage: (msg: string) => void;
  onErrorMessage: (msg: string) => void;
}) {
  const [displayName, setDisplayName] = useState(identityData?.actor.displayName ?? '');
  const [prefs, setPrefs] = useState<UserPreferences | null>(null);
  const [history, setHistory] = useState<ParticipationHistoryItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (identityData?.actor.displayName) {
      setDisplayName(identityData.actor.displayName);
    }
  }, [identityData?.actor.displayName]);

  const loadAccountOverview = useCallback(async () => {
    if (!isSignedIn) return;
    setLoading(true);
    try {
      const overview = await productApiClient.getAccountOverview();
      setPrefs(overview.preferences);
      setHistory(overview.history);
    } catch (err) {
      onErrorMessage(err instanceof Error ? err.message : 'Failed to load account preferences.');
    } finally {
      setLoading(false);
    }
  }, [isSignedIn, onErrorMessage]);

  useEffect(() => {
    void loadAccountOverview();
  }, [loadAccountOverview]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await coreApiClient.updateDisplayName(displayName.trim());
      await onRefreshIdentity();
      onStatusMessage('Account display name updated cleanly.');
    } catch (err) {
      onErrorMessage(err instanceof Error ? err.message : 'Unable to update display name.');
    } finally {
      setBusy(false);
    }
  };

  const handleSavePreferences = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prefs) return;
    setBusy(true);
    try {
      const updated = await productApiClient.updatePreferences({
        profileVisibility: prefs.profileVisibility,
        broadcastRecordingConsent: prefs.broadcastRecordingConsent,
        privacyPolicyAccepted: prefs.privacyPolicyAccepted,
        notifySeasonUpdates: prefs.notifySeasonUpdates,
        notifyVotingAlerts: prefs.notifyVotingAlerts,
        notifyVillaInvites: prefs.notifyVillaInvites,
      });
      setPrefs(updated);
      onStatusMessage('Privacy, consent, and notification preferences saved to Firestore.');
    } catch (err) {
      onErrorMessage(err instanceof Error ? err.message : 'Unable to save preferences.');
    } finally {
      setBusy(false);
    }
  };

  if (!authEnabled) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center space-y-3">
        <UserCog className="w-8 h-8 mx-auto text-amber-600" />
        <h1 className="text-xl font-bold text-slate-900 dark:text-slate-50">
          Account &amp; Authentication Temporarily Disabled
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
          Firebase &amp; Authentication are paused via feature flags and preserved intact for future
          activation. Personal profiles, visibility settings, and history resume once enabled.
        </p>
      </div>
    );
  }

  if (!isSignedIn) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center space-y-4">
        <UserCog className="w-8 h-8 mx-auto text-amber-600" />
        <h1 className="text-xl font-bold text-slate-900 dark:text-slate-50">
          Account, Privacy &amp; Consent Settings
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
          Sign in with your verified Google account to manage visibility preferences, recording
          consent, notification flags, and view participation history.
        </p>
        <button
          type="button"
          onClick={onSignIn}
          className="min-h-[44px] px-5 py-2.5 text-sm font-semibold text-white bg-slate-900 dark:bg-slate-100 dark:text-slate-900 rounded-xl"
        >
          Sign in with Google
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="text-xs font-mono text-amber-700 dark:text-amber-400">
            Identity Security, Consent &amp; Preferences
          </div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-50">
            User Account &amp; Privacy Settings
          </h1>
        </div>

        <button
          type="button"
          onClick={() => void loadAccountOverview()}
          disabled={loading}
          className="min-h-[42px] px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Sync Account</span>
        </button>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Profile & Security */}
        <div className="lg:col-span-6 space-y-6">
          <form
            onSubmit={handleSaveProfile}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4"
          >
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-50">
              <ShieldCheck className="w-4 h-4 text-amber-600" />
              <span>Public Identity &amp; Display Name</span>
            </div>

            <div className="text-xs font-mono text-slate-500 dark:text-slate-400 space-y-1">
              <div>UID: {identityData?.actor.uid}</div>
              <div>Verified Email (Private): {identityData?.actor.email || 'None'}</div>
              <div>
                Authoritative Role:{' '}
                <span className="text-slate-900 dark:text-slate-100 font-semibold">
                  {identityData?.actor.role}
                </span>{' '}
                · Account Status: {identityData?.actor.status}
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="acctDisplayName"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Display Name
              </label>
              <input
                id="acctDisplayName"
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                maxLength={80}
                required
                className="w-full min-h-[42px] px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className="min-h-[42px] px-4 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-slate-100 dark:text-slate-900 rounded-xl disabled:opacity-50"
            >
              Update Display Name
            </button>
          </form>

          {/* Security & Active RBAC Scopes */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-50">
              <KeyRound className="w-4 h-4 text-amber-600" />
              <span>Account Security &amp; Granted RBAC Scopes</span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Sessions are backed by Google Firebase ID JWT tokens verified on every API call. Role
              promotions are blocked from client writes via Firestore security rules.
            </p>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {(identityData?.permissions ?? []).map((perm) => (
                <span
                  key={perm}
                  className="px-2 py-1 text-[11px] font-mono bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-md"
                >
                  {perm}
                </span>
              ))}
            </div>
          </section>
        </div>

        {/* Right: Privacy Preferences + Participation History */}
        <div className="lg:col-span-6 space-y-6">
          <form
            onSubmit={handleSavePreferences}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4"
          >
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-50">
              <Lock className="w-4 h-4 text-amber-600" />
              <span>Privacy, Consent &amp; Notifications</span>
            </div>

            {!prefs ? (
              <div className="text-xs text-slate-500">Loading saved preferences…</div>
            ) : (
              <>
                <div className="space-y-1.5">
                  <label
                    htmlFor="visibilitySelect"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Profile Visibility Level
                  </label>
                  <select
                    id="visibilitySelect"
                    value={prefs.profileVisibility}
                    onChange={(e) =>
                      setPrefs({
                        ...prefs,
                        profileVisibility: e.target.value as ProfileVisibility,
                      })
                    }
                    className="w-full min-h-[42px] px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
                  >
                    <option value={ProfileVisibility.PUBLIC_SHOWCASE}>
                      Public Showcase (Display Name visible in Villa &amp; Seasons)
                    </option>
                    <option value={ProfileVisibility.CONTESTANTS_ONLY}>
                      Contestants Only (Restricted to active season members)
                    </option>
                    <option value={ProfileVisibility.PRIVATE}>
                      Private (Minimal directory visibility)
                    </option>
                  </select>
                </div>

                <div className="space-y-2.5 text-xs text-slate-700 dark:text-slate-300 pt-1">
                  <label className="flex items-center gap-2.5">
                    <input
                      type="checkbox"
                      checked={prefs.broadcastRecordingConsent}
                      onChange={(e) =>
                        setPrefs({ ...prefs, broadcastRecordingConsent: e.target.checked })
                      }
                    />
                    <span>Consent to public Villa zone broadcast recording</span>
                  </label>
                  <label className="flex items-center gap-2.5">
                    <input
                      type="checkbox"
                      checked={prefs.privacyPolicyAccepted}
                      onChange={(e) =>
                        setPrefs({ ...prefs, privacyPolicyAccepted: e.target.checked })
                      }
                    />
                    <span>Privacy &amp; Private-Space Isolation Policy acknowledged</span>
                  </label>

                  <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
                    <div className="font-semibold text-slate-900 dark:text-slate-100 inline-flex items-center gap-1.5">
                      <Bell className="w-3.5 h-3.5 text-amber-600" />
                      <span>Notifications</span>
                    </div>
                    <label className="flex items-center gap-2.5">
                      <input
                        type="checkbox"
                        checked={prefs.notifySeasonUpdates}
                        onChange={(e) =>
                          setPrefs({ ...prefs, notifySeasonUpdates: e.target.checked })
                        }
                      />
                      <span>Season admission &amp; schedule announcements</span>
                    </label>
                    <label className="flex items-center gap-2.5">
                      <input
                        type="checkbox"
                        checked={prefs.notifyVotingAlerts}
                        onChange={(e) =>
                          setPrefs({ ...prefs, notifyVotingAlerts: e.target.checked })
                        }
                      />
                      <span>Public voting window alerts</span>
                    </label>
                    <label className="flex items-center gap-2.5">
                      <input
                        type="checkbox"
                        checked={prefs.notifyVillaInvites}
                        onChange={(e) =>
                          setPrefs({ ...prefs, notifyVillaInvites: e.target.checked })
                        }
                      />
                      <span>Villa room opening &amp; session alerts</span>
                    </label>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[42px] px-4 py-2 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-500 rounded-xl disabled:opacity-50"
                >
                  Save Privacy &amp; Preferences
                </button>
              </>
            )}
          </form>

          {/* Real Participation History */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <History className="w-4 h-4 text-amber-600" />
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                  Verified Participation History
                </h2>
              </div>
              <span className="text-xs font-mono text-slate-500">{history.length} item(s)</span>
            </div>

            {history.length === 0 ? (
              <div className="p-5 text-xs text-slate-500 dark:text-slate-400">
                No season applications, Villa room presences, or ballots recorded for this account
                yet.
              </div>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {history.map((item, idx) => (
                  <div
                    key={`${item.type}-${item.referenceId}-${idx}`}
                    className="px-5 py-3 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-slate-900 dark:text-slate-100 truncate">
                        {item.label}
                      </div>
                      <div className="font-mono text-[11px] text-slate-500">
                        {item.type} · {item.timestamp || 'recorded'}
                      </div>
                    </div>
                    <span className="font-mono text-amber-700 dark:text-amber-400 shrink-0">
                      {item.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
