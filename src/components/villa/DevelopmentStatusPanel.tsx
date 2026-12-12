import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Clock, RefreshCw, XCircle } from 'lucide-react';
import {
  authClientEnabled,
  firebaseClientEnabled,
  testFirestoreConnection,
  type FirestoreConnectivityState,
} from '../../lib/firebase.ts';
import { productApiClient, type ModuleHealthSnapshot } from '../../lib/product-api-client.ts';

interface CapabilityStatusRow {
  area: string;
  status: 'Implemented' | 'Partially Implemented' | 'Not Implemented' | 'Disabled (Preserved)';
  evidence: string;
}

const CAPABILITY_MATRIX: CapabilityStatusRow[] = [
  {
    area: 'Firebase Firestore & Google Authentication',
    status: firebaseClientEnabled && authClientEnabled ? 'Implemented' : 'Disabled (Preserved)',
    evidence:
      firebaseClientEnabled && authClientEnabled
        ? 'Live Firebase Auth + Firestore REST + hardened 12-collection rules.'
        : 'Temporarily paused via feature flags; local JSON storage active with all Firebase files & rules preserved.',
  },
  {
    area: 'Core Platform (Config, Health, OpenAPI, Events)',
    status: 'Implemented',
    evidence: 'Live /api/v1/core backend active cleanly.',
  },
  {
    area: 'Seasons, Admission Review & Single-Ballot Voting',
    status: authClientEnabled ? 'Implemented' : 'Disabled (Preserved)',
    evidence: authClientEnabled
      ? 'Live /api/v1/seasons backend endpoints, age/consent validation, and voter receipt locking.'
      : 'Season public view active; user-authenticated applications & voting paused until Auth is re-enabled.',
  },
  {
    area: 'Participant Presence & Zone Switching',
    status: 'Implemented',
    evidence: 'Live /api/v1/world rooms, online/offline presence, Spectator write blocks, and audit logs.',
  },
  {
    area: '3D Villa Visual Scene (Unreal Engine 5.9)',
    status: 'Partially Implemented',
    evidence: 'UE 5.9 C++ project, Server targets, 7 zone sublevels, and web preview active; .uproject Cloud CI binary build pending.',
  },
  {
    area: 'Android Native Client Packaging (APK/AAB)',
    status: 'Partially Implemented',
    evidence: 'GitHub Actions Android workflow and mobile UI ready; signed APK build not verified in sandbox.',
  },
  {
    area: 'Live WebRTC / Pixel Streaming Video Feed',
    status: 'Not Implemented',
    evidence: 'Signaling and media server disconnected; Spectator view displays architectural preview & live directory.',
  },
  {
    area: 'SMS Phone OTP Verification Provider',
    status: 'Not Implemented',
    evidence: 'No SMS gateway connected; submitted phone numbers remain honestly flagged as Unverified.',
  },
];

export function DevelopmentStatusPanel({
  onClose,
}: {
  onClose?: () => void;
}) {
  const [health, setHealth] = useState<ModuleHealthSnapshot | null>(null);
  const [firestoreState, setFirestoreState] = useState<FirestoreConnectivityState>('checking');
  const [checking, setChecking] = useState(false);
  const [probeError, setProbeError] = useState<string | null>(null);

  const runLiveChecks = useCallback(async () => {
    setChecking(true);
    setProbeError(null);
    try {
      const [snapshot, fsStatus] = await Promise.all([
        productApiClient.probeAllModules(),
        testFirestoreConnection(),
      ]);
      setHealth(snapshot);
      setFirestoreState(fsStatus);
    } catch (err) {
      setProbeError(err instanceof Error ? err.message : 'Unable to probe backend modules.');
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    void runLiveChecks();
  }, [runLiveChecks]);

  const backendConnected = Boolean(health?.coreHealthy && health?.worldHealthy && health?.seasonsHealthy);

  return (
    <section
      aria-label="Development Status Panel"
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="text-xs font-mono text-amber-700 dark:text-amber-400">
            Transparent Engineering &amp; Build Verification
          </div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50">
            System Implementation &amp; Toolchain Status
          </h2>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void runLiveChecks()}
            disabled={checking}
            className="min-h-[40px] px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors inline-flex items-center gap-2"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`} />
            <span>Re-probe Backend</span>
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] px-3.5 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Close
            </button>
          )}
        </div>
      </div>

      {probeError && (
        <div className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-lg px-4 py-2.5">
          Backend probe error: {probeError}
        </div>
      )}

      {/* Truthful Infrastructure Status Readout */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 space-y-1">
          <div className="text-xs text-slate-500 dark:text-slate-400">Backend APIs</div>
          <div className="text-sm font-semibold flex items-center gap-1.5">
            {backendConnected ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            ) : (
              <XCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
            )}
            <span>{backendConnected ? 'Connected' : 'Disconnected'}</span>
          </div>
          <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
            Core · World ({health?.worldZoneCount ?? 0}z) · Seasons
          </div>
        </div>

        <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 space-y-1">
          <div className="text-xs text-slate-500 dark:text-slate-400">Firebase &amp; Auth</div>
          <div className="text-sm font-semibold capitalize">
            {firestoreState === 'disabled' ? 'Disabled (Preserved)' : firestoreState}
          </div>
          <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
            {firebaseClientEnabled ? '12 rule-enforced collections' : 'Local storage fallback'}
          </div>
        </div>

        <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 space-y-1">
          <div className="text-xs text-slate-500 dark:text-slate-400">Unreal 5.9 Source</div>
          <div className="text-sm font-semibold text-emerald-700 dark:text-emerald-400">
            Available
          </div>
          <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
            modules/villa-world/
          </div>
        </div>

        <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 space-y-1">
          <div className="text-xs text-slate-500 dark:text-slate-400">Unreal Build Verified</div>
          <div className="text-sm font-semibold text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
            <Clock className="w-4 h-4 shrink-0" />
            <span>No (Pending CI)</span>
          </div>
          <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
            UE 5.9 UBT not in container
          </div>
        </div>

        <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 space-y-1">
          <div className="text-xs text-slate-500 dark:text-slate-400">Android Package</div>
          <div className="text-sm font-semibold text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
            <Clock className="w-4 h-4 shrink-0" />
            <span>Unverified</span>
          </div>
          <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
            APK/AAB requires CI/SDK
          </div>
        </div>
      </div>

      {/* Capability Table */}
      <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
            <tr>
              <th className="px-4 py-2.5 font-medium">Subsystem</th>
              <th className="px-4 py-2.5 font-medium">Honest State</th>
              <th className="px-4 py-2.5 font-medium">Verification Evidence</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
            {CAPABILITY_MATRIX.map((row) => (
              <tr key={row.area}>
                <td className="px-4 py-2.5 font-medium text-slate-900 dark:text-slate-100">
                  {row.area}
                </td>
                <td className="px-4 py-2.5 font-mono whitespace-nowrap">
                  <span
                    className={
                      row.status === 'Implemented'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : row.status === 'Partially Implemented' || row.status === 'Disabled (Preserved)'
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-slate-500 dark:text-slate-400'
                    }
                  >
                    {row.status}
                  </span>
                </td>
                <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">{row.evidence}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
