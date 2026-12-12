import { useCallback, useEffect, useState } from 'react';
import { LogOut, MapPin, PlusCircle, RefreshCw, ShieldAlert, UserCheck } from 'lucide-react';
import { PermissionScope, UserRole } from '../../../shared/types/core.ts';
import type { SeasonRecord } from '../../../shared/types/seasons.ts';
import {
  ParticipantPresenceStatus,
  VillaQualityTier,
  VillaZoneId,
  type ParticipantDirectoryEntry,
  type VillaInstance,
  type VillaParticipant,
  type VillaZoneSpec,
} from '../../../shared/types/world.ts';
import type { IdentityMePayload } from '../../lib/core-api-client.ts';
import { productApiClient } from '../../lib/product-api-client.ts';
import type { ProductScreenKey } from './MainEntranceView.tsx';
import {
  AVATAR_PRESETS,
  AVATAR_STUDIO_IMAGE,
  OUTFIT_CATALOG,
  ZONE_VISUAL_PROFILES,
} from './villa-assets.ts';

export function ParticipantExperienceView({
  isSignedIn,
  authEnabled = true,
  identityData,
  zones,
  seasons,
  onSignIn,
  onNavigate,
  onStatusMessage,
  onErrorMessage,
}: {
  isSignedIn: boolean;
  authEnabled?: boolean;
  identityData: IdentityMePayload | null;
  zones: VillaZoneSpec[];
  seasons: SeasonRecord[];
  onSignIn: () => void;
  onNavigate: (screen: ProductScreenKey) => void;
  onStatusMessage: (msg: string) => void;
  onErrorMessage: (msg: string) => void;
}) {
  const [instances, setInstances] = useState<VillaInstance[]>([]);
  const [selectedInstanceId, setSelectedInstanceId] = useState<string>('');
  const [directory, setDirectory] = useState<ParticipantDirectoryEntry[]>([]);
  const [ownParticipant, setOwnParticipant] = useState<VillaParticipant | null>(null);
  const [selectedZone, setSelectedZone] = useState<VillaZoneId>(VillaZoneId.LIVING_LOUNGE);
  const [selectedAvatar, setSelectedAvatar] = useState<string>(AVATAR_PRESETS[0].id);
  const [selectedOutfit, setSelectedOutfit] = useState<string>(OUTFIT_CATALOG[0].id);
  const [selectedQuality, setSelectedQuality] = useState<VillaQualityTier>(VillaQualityTier.MEDIUM);
  const [lastInteractionNote, setLastInteractionNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Operator/Admin inline room creator
  const [newRoomName, setNewRoomName] = useState('Sunset Hillside Room 01');
  const [newRoomCode, setNewRoomCode] = useState('VILLA01');

  const actorRole = identityData?.actor.role ?? UserRole.SPECTATOR;
  const isSpectator = actorRole === UserRole.SPECTATOR;
  const canCreateRoom = Boolean(
    identityData?.permissions.includes(PermissionScope.SERVICE_HEALTH_PROBE),
  );

  const loadRoomData = useCallback(async () => {
    if (!isSignedIn) return;
    try {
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
        const meInRoom = dirRes.directory.find((d) => d.uid === identityData?.actor.uid);
        if (meInRoom) {
          setSelectedZone(meInRoom.activeZoneId);
          if (meInRoom.avatarPresetId) setSelectedAvatar(meInRoom.avatarPresetId);
          if (meInRoom.outfitId) setSelectedOutfit(meInRoom.outfitId);
          setOwnParticipant((prev) => ({
            participantId: `${targetId}_${meInRoom.uid}`,
            instanceId: targetId,
            uid: meInRoom.uid,
            displayName: meInRoom.displayName,
            role: meInRoom.role,
            presenceStatus: meInRoom.presenceStatus,
            activeZoneId: meInRoom.activeZoneId,
            clientPlatform: prev?.clientPlatform ?? 'web',
            qualityTier: prev?.qualityTier ?? selectedQuality,
            avatarPresetId: meInRoom.avatarPresetId,
            outfitId: meInRoom.outfitId,
          }));
        } else {
          setOwnParticipant(null);
        }
      } else {
        setDirectory([]);
        setOwnParticipant(null);
      }
    } catch (err) {
      onErrorMessage(err instanceof Error ? err.message : 'Unable to load Villa instances.');
    }
  }, [identityData?.actor.uid, isSignedIn, onErrorMessage, selectedInstanceId, selectedQuality]);

  useEffect(() => {
    void loadRoomData();
  }, [loadRoomData]);

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const slugId = `villa_${Date.now().toString(36)}`;
      const created = await productApiClient.createInstance({
        instanceId: slugId,
        roomCode: newRoomCode.trim().toUpperCase(),
        villaName: newRoomName.trim(),
        maxPlayers: 16,
        initialZoneId: VillaZoneId.LIVING_LOUNGE,
      });
      setSelectedInstanceId(created.instanceId);
      onStatusMessage(`Created active Villa room "${created.villaName}" (${created.roomCode}).`);
      await loadRoomData();
    } catch (err) {
      onErrorMessage(err instanceof Error ? err.message : 'Failed to create room instance.');
    } finally {
      setBusy(false);
    }
  };

  const handleJoinRoom = async () => {
    if (!selectedInstanceId) return;
    setBusy(true);
    try {
      const res = await productApiClient.joinInstance(selectedInstanceId, {
        initialZoneId: selectedZone,
        clientPlatform: 'web',
        qualityTier: selectedQuality,
        avatarPresetId: selectedAvatar,
        outfitId: selectedOutfit,
      });
      setOwnParticipant(res.participant);
      onStatusMessage(
        `Joined Villa room "${res.instance.villaName}" in ${selectedZone} as ${res.participant.displayName}.`,
      );
      await loadRoomData();
    } catch (err) {
      onErrorMessage(err instanceof Error ? err.message : 'Join rejected.');
    } finally {
      setBusy(false);
    }
  };

  const handleMoveZone = async (zoneId: VillaZoneId) => {
    setSelectedZone(zoneId);
    if (!selectedInstanceId || ownParticipant?.presenceStatus !== ParticipantPresenceStatus.ONLINE) {
      return;
    }
    setBusy(true);
    try {
      const res = await productApiClient.heartbeatParticipant(selectedInstanceId, {
        activeZoneId: zoneId,
        qualityTier: selectedQuality,
        avatarPresetId: selectedAvatar,
        outfitId: selectedOutfit,
      });
      setOwnParticipant(res.participant);
      setLastInteractionNote(null);
      onStatusMessage(`Presence moved to ${zoneId}.`);
      await loadRoomData();
    } catch (err) {
      onErrorMessage(err instanceof Error ? err.message : 'Zone transition failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleInteractionAction = async (label: string) => {
    setLastInteractionNote(label);
    if (!selectedInstanceId || ownParticipant?.presenceStatus !== ParticipantPresenceStatus.ONLINE) {
      return;
    }
    setBusy(true);
    try {
      await productApiClient.heartbeatParticipant(selectedInstanceId, {
        activeZoneId: selectedZone,
        qualityTier: selectedQuality,
        avatarPresetId: selectedAvatar,
        outfitId: selectedOutfit,
      });
      onStatusMessage(`Action triggered in ${selectedZone}: ${label}.`);
    } catch (err) {
      onErrorMessage(err instanceof Error ? err.message : 'Action heartbeat failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleLeaveVilla = async () => {
    if (!selectedInstanceId) return;
    setBusy(true);
    try {
      const res = await productApiClient.leaveInstance(selectedInstanceId);
      setOwnParticipant(res.participant);
      setLastInteractionNote(null);
      onStatusMessage(`Disconnected from ${res.instance.villaName}. Presence marked offline.`);
      await loadRoomData();
    } catch (err) {
      onErrorMessage(err instanceof Error ? err.message : 'Leave failed.');
    } finally {
      setBusy(false);
    }
  };

  const activeSeason = seasons[0] ?? null;
  const isSeasonMember = Boolean(
    activeSeason &&
      identityData?.actor.uid &&
      activeSeason.acceptedParticipantUids.includes(identityData.actor.uid),
  );
  const currentVisual = ZONE_VISUAL_PROFILES[selectedZone];
  const onlineNow = ownParticipant?.presenceStatus === ParticipantPresenceStatus.ONLINE;

  if (!authEnabled) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center space-y-4">
        <UserCheck className="w-8 h-8 mx-auto text-amber-600" />
        <h1 className="text-xl font-bold text-slate-900 dark:text-slate-50">
          Participant Room Actions Temporarily Paused
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 max-w-lg mx-auto">
          Firebase &amp; Authentication are temporarily disabled (preserved for later activation).
          You can still inspect all 7 Villa World environments and Spectator architectural previews.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('world')}
          className="min-h-[44px] px-5 py-2.5 text-sm font-semibold text-white bg-amber-600 hover:bg-amber-500 rounded-xl"
        >
          Open Villa World Preview
        </button>
      </div>
    );
  }

  if (!isSignedIn) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center space-y-4">
        <UserCheck className="w-8 h-8 mx-auto text-amber-600" />
        <h1 className="text-xl font-bold text-slate-900 dark:text-slate-50">
          Participant Villa Access Requires Verified Sign-In
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 max-w-lg mx-auto">
          Sign in with your verified Google account to check season admission, customize your
          avatar preset, and join active Villa rooms.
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
      {/* Header Profile & Presence Card */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        <div className="lg:col-span-3 flex items-center gap-4">
          <img
            src={AVATAR_STUDIO_IMAGE}
            alt="Participant 3D character avatar preset preview"
            className="w-20 h-20 rounded-xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
            referrerPolicy="no-referrer"
          />
          <div className="space-y-1 min-w-0">
            <div className="text-base font-bold text-slate-900 dark:text-slate-50 truncate">
              {identityData?.actor.displayName}
            </div>
            <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
              Role: {actorRole}
            </div>
            <div
              className={`text-xs font-semibold ${
                onlineNow
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {onlineNow ? `Online · ${selectedZone}` : 'Offline (Not in Room)'}
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 grid grid-cols-2 gap-3 text-xs">
          <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-3 space-y-1">
            <div className="text-slate-500 dark:text-slate-400">Season Membership</div>
            <div className="font-semibold text-slate-900 dark:text-slate-100">
              {activeSeason
                ? isSeasonMember
                  ? `Admitted · ${activeSeason.title}`
                  : `Not Admitted · ${activeSeason.title}`
                : 'No Season Configured'}
            </div>
          </div>
          <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-3 space-y-1">
            <div className="text-slate-500 dark:text-slate-400">Private-Space Isolation</div>
            <div className="font-semibold text-slate-900 dark:text-slate-100">
              Private Suites Unstreamed
            </div>
          </div>
        </div>

        <div className="lg:col-span-4 flex flex-wrap justify-end gap-2">
          <button
            type="button"
            onClick={() => void loadRoomData()}
            disabled={busy}
            className="min-h-[44px] px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Sync Presence</span>
          </button>

          {!isSpectator && (
            <>
              {onlineNow ? (
                <button
                  type="button"
                  onClick={() => void handleLeaveVilla()}
                  disabled={busy}
                  className="min-h-[44px] px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-xl inline-flex items-center gap-1.5"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Leave Villa</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleJoinRoom()}
                  disabled={busy || !selectedInstanceId}
                  className="min-h-[44px] px-4 py-2 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-500 rounded-xl disabled:opacity-50"
                >
                  Join Selected Villa Room
                </button>
              )}
            </>
          )}
        </div>
      </section>

      {/* RBAC Guard Banner for Spectators */}
      {isSpectator && (
        <div
          role="alert"
          className="bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-800 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-1 text-xs">
              <div className="font-semibold text-amber-950 dark:text-amber-200">
                Spectator Role Active — Participant Controls Locked by Server RBAC
              </div>
              <p className="text-amber-900 dark:text-amber-300">
                Accounts with role <span className="font-mono">spectator</span> cannot spawn an
                avatar or enter Villa rooms as contestants. Submit an application to be admitted as a
                participant, or switch to the Spectator View.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate('apply')}
              className="min-h-[40px] px-4 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-slate-100 dark:text-slate-900 rounded-lg"
            >
              Apply for Admission
            </button>
            <button
              type="button"
              onClick={() => onNavigate('spectator')}
              className="min-h-[40px] px-4 py-2 text-xs font-medium border border-amber-400 dark:border-amber-700 rounded-lg text-amber-950 dark:text-amber-200"
            >
              Open Spectator View
            </button>
          </div>
        </div>
      )}

      {/* Room Selection & Operator Room Creation */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-6">
          {/* Room Picker + Avatar/Outfit Customization */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">
                1. Villa Instance &amp; Avatar Customization
              </h2>
              <span className="text-xs font-mono text-slate-500">
                {instances.length} room(s) available
              </span>
            </div>

            {instances.length === 0 ? (
              <div className="text-xs text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
                <p>No active Villa room instances exist in Firestore yet.</p>
                {canCreateRoom && (
                  <form onSubmit={handleCreateRoom} className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2">
                    <input
                      type="text"
                      value={newRoomName}
                      onChange={(e) => setNewRoomName(e.target.value)}
                      placeholder="Room Name"
                      required
                      className="px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
                    />
                    <input
                      type="text"
                      value={newRoomCode}
                      onChange={(e) => setNewRoomCode(e.target.value)}
                      placeholder="CODE01"
                      pattern="^[A-Z0-9]{4,16}$"
                      required
                      className="px-3 py-2 text-xs font-mono bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
                    />
                    <button
                      type="submit"
                      disabled={busy}
                      className="min-h-[40px] px-3 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-slate-100 dark:text-slate-900 rounded-lg inline-flex items-center justify-center gap-1.5"
                    >
                      <PlusCircle className="w-3.5 h-3.5" />
                      <span>Create Room</span>
                    </button>
                  </form>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                <div>
                  <label
                    htmlFor="participantRoomSelect"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    Active Dedicated Server Room
                  </label>
                  <select
                    id="participantRoomSelect"
                    value={selectedInstanceId}
                    onChange={(e) => setSelectedInstanceId(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl"
                  >
                    {instances.map((inst) => (
                      <option key={inst.instanceId} value={inst.instanceId}>
                        {inst.villaName} ({inst.roomCode}) — {inst.activeParticipantCount}/
                        {inst.maxPlayers} online [{inst.status}]
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label
                      htmlFor="avatarPresetSelect"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                    >
                      Avatar Rig Preset
                    </label>
                    <select
                      id="avatarPresetSelect"
                      value={selectedAvatar}
                      onChange={(e) => setSelectedAvatar(e.target.value)}
                      disabled={isSpectator}
                      className="w-full min-h-[42px] px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
                    >
                      {AVATAR_PRESETS.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="outfitPresetSelect"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                    >
                      Resort Wardrobe
                    </label>
                    <select
                      id="outfitPresetSelect"
                      value={selectedOutfit}
                      onChange={(e) => setSelectedOutfit(e.target.value)}
                      disabled={isSpectator}
                      className="w-full min-h-[42px] px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
                    >
                      {OUTFIT_CATALOG.map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="qualityTierSelect"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                    >
                      Client Render Tier
                    </label>
                    <select
                      id="qualityTierSelect"
                      value={selectedQuality}
                      onChange={(e) => setSelectedQuality(e.target.value as VillaQualityTier)}
                      disabled={isSpectator}
                      className="w-full min-h-[42px] px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
                    >
                      <option value={VillaQualityTier.LOW}>Low (Mobile Battery)</option>
                      <option value={VillaQualityTier.MEDIUM}>Medium (Balanced)</option>
                      <option value={VillaQualityTier.HIGH}>High (Flagship)</option>
                    </select>
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* Current Zone Switcher & Interaction Actions */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50 inline-flex items-center gap-2">
                <MapPin className="w-4 h-4 text-amber-600" />
                <span>2. Move Across 7 Villa Areas &amp; Interact</span>
              </h2>
              <span className="text-xs font-mono text-slate-500">
                {onlineNow ? 'Live Heartbeat Synced' : 'Join room to publish zone moves'}
              </span>
            </div>

            <div className="flex flex-wrap gap-2">
              {zones.map((z) => (
                <button
                  key={z.zoneId}
                  type="button"
                  disabled={busy || isSpectator}
                  onClick={() => void handleMoveZone(z.zoneId)}
                  className={`min-h-[42px] px-3.5 py-2 text-xs font-medium rounded-xl border transition-colors ${
                    selectedZone === z.zoneId
                      ? 'bg-amber-600 text-white border-amber-500'
                      : 'bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-amber-500'
                  } disabled:opacity-50`}
                >
                  {z.displayName}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
              {currentVisual.interactionActions.map((act) => (
                <button
                  key={act.id}
                  type="button"
                  disabled={busy || isSpectator || !onlineNow}
                  onClick={() => void handleInteractionAction(act.label)}
                  className="min-h-[52px] text-left p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-amber-500 transition-colors disabled:opacity-50"
                >
                  <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {act.label}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {act.description}
                  </div>
                </button>
              ))}
            </div>

            {lastInteractionNote && (
              <div className="text-xs font-mono text-emerald-700 dark:text-emerald-400">
                Active Interaction Node: {lastInteractionNote}
              </div>
            )}
          </section>
        </div>

        {/* Live Participant List in Instance */}
        <section className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                Room Participant List (Non-PII)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Authoritative presence from <span className="font-mono">villa_participants</span>
              </p>
            </div>
            <span className="text-xs font-mono text-slate-500">{directory.length} record(s)</span>
          </div>

          {directory.length === 0 ? (
            <div className="p-6 text-xs text-slate-500 dark:text-slate-400">
              No participants have joined this Villa instance yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {directory.map((p) => (
                <div key={p.uid} className="px-5 py-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                      {p.displayName}
                    </div>
                    <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      {p.activeZoneId} · {p.role}
                    </div>
                  </div>
                  <span
                    className={`text-xs font-mono shrink-0 ${
                      p.presenceStatus === ParticipantPresenceStatus.ONLINE
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-slate-400'
                    }`}
                  >
                    {p.presenceStatus}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
