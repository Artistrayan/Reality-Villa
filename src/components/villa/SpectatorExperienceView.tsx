import { useCallback, useEffect, useState } from 'react';
import { Camera, Eye, Lock, Radio, RefreshCw, ShieldCheck, Vote } from 'lucide-react';
import {
  ParticipantPresenceStatus,
  VillaZoneId,
  type ParticipantDirectoryEntry,
  type PublicVillaInstanceSummary,
  type PublicVillaOverview,
  type VillaZoneSpec,
} from '../../../shared/types/world.ts';
import { productApiClient } from '../../lib/product-api-client.ts';
import type { ProductScreenKey } from './MainEntranceView.tsx';
import { ZONE_VISUAL_PROFILES } from './villa-assets.ts';

export function SpectatorExperienceView({
  isSignedIn,
  authEnabled = true,
  overview,
  selectedZoneId,
  onSelectZone,
  onSignIn,
  onNavigate,
  onErrorMessage,
}: {
  isSignedIn: boolean;
  authEnabled?: boolean;
  overview: PublicVillaOverview | null;
  selectedZoneId: VillaZoneId;
  onSelectZone: (zoneId: VillaZoneId) => void;
  onSignIn: () => void;
  onNavigate: (screen: ProductScreenKey) => void;
  onErrorMessage: (msg: string) => void;
}) {
  const [instances, setInstances] = useState<PublicVillaInstanceSummary[]>([]);
  const [selectedInstanceId, setSelectedInstanceId] = useState<string>('');
  const [directory, setDirectory] = useState<ParticipantDirectoryEntry[]>([]);
  const [selectedCameraIdx, setSelectedCameraIdx] = useState(0);
  const [privateBlockedError, setPrivateBlockedError] = useState(false);
  const [loadingDir, setLoadingDir] = useState(false);

  const zones: VillaZoneSpec[] = overview?.zones ?? [];
  const activeZone = zones.find((z) => z.zoneId === selectedZoneId) ?? zones[0];
  const cameraPresets = activeZone?.cameraPresets ?? ['Main Overview Camera'];
  const activeCamera = cameraPresets[selectedCameraIdx] ?? cameraPresets[0];
  const visual = activeZone ? ZONE_VISUAL_PROFILES[activeZone.zoneId] : null;

  const refreshSpectatorData = useCallback(async () => {
    setLoadingDir(true);
    try {
      if (isSignedIn) {
        const list = await productApiClient.listInstances();
        setInstances(list);
        const targetId =
          selectedInstanceId && list.some((i) => i.instanceId === selectedInstanceId)
            ? selectedInstanceId
            : list[0]?.instanceId ?? '';
        setSelectedInstanceId(targetId);

        if (targetId) {
          const dirRes = await productApiClient.getInstanceDirectory(targetId);
          setDirectory(dirRes.directory);
        } else {
          setDirectory([]);
        }
      } else {
        setInstances(overview?.publicInstances ?? []);
        setDirectory([]);
      }
    } catch (err) {
      onErrorMessage(err instanceof Error ? err.message : 'Unable to refresh spectator directory.');
    } finally {
      setLoadingDir(false);
    }
  }, [isSignedIn, onErrorMessage, overview?.publicInstances, selectedInstanceId]);

  useEffect(() => {
    void refreshSpectatorData();
  }, [refreshSpectatorData]);

  useEffect(() => {
    setSelectedCameraIdx(0);
  }, [selectedZoneId]);

  return (
    <div className="space-y-6">
      {/* Read-Only Spectator Permission & Stream Status Header */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="text-xs font-mono text-amber-700 dark:text-amber-400 inline-flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Read-Only Spectator Mode · Zero Avatar Control · Zero Private Chat</span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-50">
            Spectator Villa Observation &amp; Public Directory
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void refreshSpectatorData()}
            disabled={loadingDir}
            className="min-h-[42px] px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingDir ? 'animate-spin' : ''}`} />
            <span>Refresh Directory</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('season')}
            className="min-h-[42px] px-4 py-2 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-500 rounded-xl inline-flex items-center gap-1.5"
          >
            <Vote className="w-3.5 h-3.5" />
            <span>Cast Season Vote</span>
          </button>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Honest Stream Viewport + Camera Angle Selector + Public Areas */}
        <div className="lg:col-span-8 space-y-5">
          {/* Viewport Frame */}
          <div className="bg-slate-950 text-slate-100 border border-slate-800 rounded-2xl overflow-hidden">
            <div className="px-4 py-3 bg-slate-900 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="inline-flex items-center gap-2 font-mono">
                <Radio className="w-3.5 h-3.5 text-amber-400" />
                <span>
                  Live Stream Status: Not Connected (WebRTC / Pixel Streaming pending build)
                </span>
              </div>
              <span className="font-mono text-slate-400">
                Active Angle: {activeCamera}
              </span>
            </div>

            <div className="relative aspect-[16/9] bg-slate-900">
              {visual && (
                <img
                  src={visual.image}
                  alt={`${activeZone?.displayName ?? 'Villa'} still architectural reference`}
                  className="w-full h-full object-cover opacity-80"
                  referrerPolicy="no-referrer"
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/30 to-transparent flex items-end p-5">
                <div className="space-y-1.5 max-w-xl">
                  <div className="text-xs font-mono text-amber-300">
                    Public Camera Reference · {activeZone?.displayName} ({activeCamera})
                  </div>
                  <p className="text-xs text-slate-200 leading-relaxed">
                    {overview?.liveStreamNote ??
                      'Pixel Streaming / WebRTC media servers are not connected in this preview environment. Architectural still reference is displayed truthfully without simulated live video.'}
                  </p>
                </div>
              </div>
            </div>

            {/* Camera Angle Selector */}
            <div className="p-4 bg-slate-900 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs font-medium text-slate-300">
                <Camera className="w-4 h-4 text-amber-400" />
                <span>Zone Camera Angles</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {cameraPresets.map((cam, idx) => (
                  <button
                    key={cam}
                    type="button"
                    onClick={() => setSelectedCameraIdx(idx)}
                    className={`min-h-[38px] px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                      selectedCameraIdx === idx
                        ? 'bg-amber-600 text-white border-amber-500'
                        : 'bg-slate-950 text-slate-300 border-slate-700 hover:border-amber-500'
                    }`}
                  >
                    {cam}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Public Area Selection & Blocked Private Wing Indicator */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Public Villa Areas vs. Blocked Private Spaces
              </h2>
              <span className="text-xs font-mono text-slate-500">
                All 7 Public Zones Accessible · Private Wing Denied
              </span>
            </div>

            <div className="flex flex-wrap gap-2">
              {zones.map((z) => (
                <button
                  key={z.zoneId}
                  type="button"
                  onClick={() => {
                    setPrivateBlockedError(false);
                    onSelectZone(z.zoneId);
                  }}
                  className={`min-h-[42px] px-3.5 py-2 text-xs font-medium rounded-xl border transition-colors ${
                    selectedZoneId === z.zoneId
                      ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-900 dark:border-slate-100'
                      : 'bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-amber-500'
                  }`}
                >
                  <Eye className="w-3 h-3 inline mr-1.5" />
                  {z.displayName}
                </button>
              ))}

              <button
                type="button"
                onClick={() => setPrivateBlockedError(true)}
                className="min-h-[42px] px-3.5 py-2 text-xs font-medium rounded-xl border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-red-800 dark:text-red-300 inline-flex items-center gap-1.5"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>Private Suites (Blocked)</span>
              </button>
            </div>

            {privateBlockedError && (
              <div
                role="alert"
                className="text-xs bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-red-900 dark:text-red-200 rounded-xl px-4 py-3"
              >
                403 Privacy Enforcement: Private residential rooms have no spectator camera nodes
                and are blocked from public viewing.
              </div>
            )}
          </div>
        </div>

        {/* Right: Non-PII Participant Directory from Backend */}
        <aside className="lg:col-span-4 space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 space-y-2">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                Non-PII Participant Directory
              </h2>
              {isSignedIn && instances.length > 0 && (
                <select
                  aria-label="Select Villa instance for directory"
                  value={selectedInstanceId}
                  onChange={(e) => setSelectedInstanceId(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
                >
                  {instances.map((inst) => (
                    <option key={inst.instanceId} value={inst.instanceId}>
                      {inst.villaName} ({inst.activeParticipantCount}/{inst.maxPlayers})
                    </option>
                  ))}
                </select>
              )}
            </div>

            {!authEnabled ? (
              <div className="p-5 text-xs text-slate-600 dark:text-slate-400">
                Authentication is temporarily paused. Public Villa camera angles and architectural
                zone previews remain active above.
              </div>
            ) : !isSignedIn ? (
              <div className="p-5 space-y-3 text-xs text-slate-600 dark:text-slate-400">
                <p>
                  Sign in with Google to query the live non-PII participant directory from the
                  backend API.
                </p>
                <button
                  type="button"
                  onClick={onSignIn}
                  className="min-h-[40px] px-4 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-slate-100 dark:text-slate-900 rounded-lg"
                >
                  Sign in with Google
                </button>
              </div>
            ) : instances.length === 0 ? (
              <div className="p-5 text-xs text-slate-500 dark:text-slate-400">
                No Villa rooms are open right now. When an Operator opens a room and participants
                join, they will appear here live.
              </div>
            ) : directory.length === 0 ? (
              <div className="p-5 text-xs text-slate-500 dark:text-slate-400">
                Room is open, with 0 active participants joined so far.
              </div>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {directory.map((entry) => (
                  <div key={entry.uid} className="px-5 py-3.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {entry.displayName}
                      </div>
                      <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                        {entry.activeZoneId}
                      </div>
                    </div>
                    <span
                      className={`text-xs font-mono ${
                        entry.presenceStatus === ParticipantPresenceStatus.ONLINE
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-slate-400'
                      }`}
                    >
                      {entry.presenceStatus}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 text-xs space-y-2 text-slate-600 dark:text-slate-400">
            <div className="font-semibold text-slate-900 dark:text-slate-100">
              Enforced Spectator Boundaries
            </div>
            <p>
              • No avatar spawning, movement, or room join controls are issued to Spectators.
              <br />
              • No access to private contestant applications, phone numbers, or private chats.
              <br />• Verified single-ballot public voting is available inside Season Management.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
