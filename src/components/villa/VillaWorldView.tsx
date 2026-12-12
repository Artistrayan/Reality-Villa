import { useState } from 'react';
import { Eye, Lock, MonitorSmartphone, UserCheck, Box } from 'lucide-react';
import { VillaZoneId, type PublicVillaOverview, type VillaZoneSpec } from '../../../shared/types/world.ts';
import type { ProductScreenKey } from './MainEntranceView.tsx';
import { VillaZoneSchematic } from './VillaZoneSchematic.tsx';
import { ZONE_VISUAL_PROFILES } from './villa-assets.ts';
import { Villa3DViewer } from './Villa3DViewer.tsx';

const QUALITY_TIERS = [
  {
    id: 'Low',
    device: 'Entry Android (4GB RAM)',
    fps: '30 FPS',
    scale: '70%',
    drawCalls: '<= 450',
    notes: 'Baked lightmaps, planar reflection disabled, simple water Fresnel.',
  },
  {
    id: 'Medium',
    device: 'Mid-Range Android (6–8GB RAM)',
    fps: '45–60 FPS',
    scale: '85%',
    drawCalls: '<= 750',
    notes: '1024px cascaded shadow map, instanced botanical LODs, Opus spatial audio.',
  },
  {
    id: 'High',
    device: 'Flagship Android / Desktop',
    fps: '60 FPS',
    scale: '100%',
    drawCalls: '<= 1,200',
    notes: '2048px soft shadows, water refraction normals, full character shaders.',
  },
] as const;

export function VillaWorldView({
  overview,
  selectedZoneId,
  onSelectZone,
  onNavigate,
}: {
  overview: PublicVillaOverview | null;
  selectedZoneId: VillaZoneId;
  onSelectZone: (zoneId: VillaZoneId) => void;
  onNavigate: (screen: ProductScreenKey) => void;
}) {
  const [selectedTier, setSelectedTier] = useState<'Low' | 'Medium' | 'High'>('Medium');
  const [privateNotice, setPrivateNotice] = useState(false);
  const [show3DPreview, setShow3DPreview] = useState(false);

  const zones: VillaZoneSpec[] = overview?.zones ?? [];
  const activeZone = zones.find((z) => z.zoneId === selectedZoneId) ?? zones[0];
  const visual = activeZone ? ZONE_VISUAL_PROFILES[activeZone.zoneId] : null;
  const activeTier = QUALITY_TIERS.find((t) => t.id === selectedTier) ?? QUALITY_TIERS[1];

  return (
    <div className="space-y-8">
      {show3DPreview && <Villa3DViewer onClose={() => setShow3DPreview(false)} initialZoneId={selectedZoneId} />}

      {/* Honest Web-Based Preview Notice */}
      <div className="bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="text-xs font-mono font-semibold text-amber-900 dark:text-amber-300">
            Interactive 3D Browser Preview (Three.js Samsung Galaxy A34 Optimized)
          </div>
          <p className="text-xs text-amber-900/90 dark:text-amber-200/90">
            Explore all 7 authoritative Unreal Engine 5.9 level streaming zones in real-time 3D right in your browser.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShow3DPreview(true)}
            className="min-h-[40px] px-4 py-2 text-xs font-bold bg-amber-500 hover:bg-amber-600 text-slate-950 rounded-lg inline-flex items-center gap-1.5 shadow-md"
          >
            <Box className="w-4 h-4" />
            <span>Enter 3D Browser Preview</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('participant')}
            className="min-h-[40px] px-3.5 py-2 text-xs font-semibold bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg hover:bg-slate-800 dark:hover:bg-white inline-flex items-center gap-1.5"
          >
            <UserCheck className="w-3.5 h-3.5" />
            <span>Enter as Participant</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('spectator')}
            className="min-h-[40px] px-3.5 py-2 text-xs font-medium text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Observe as Spectator</span>
          </button>
        </div>
      </div>

      {/* 7-Area Interactive Selector Bar */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-50">
            Villa World — Spatial Zones ({zones.length}/7)
          </h1>
          <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
            Target Engine: UE {overview?.unrealEngineTarget ?? '5.9'}
          </span>
        </div>

        <div className="flex flex-wrap gap-2">
          {zones.map((z) => {
            const active = z.zoneId === activeZone?.zoneId;
            return (
              <button
                key={z.zoneId}
                type="button"
                onClick={() => {
                  setPrivateNotice(false);
                  onSelectZone(z.zoneId);
                }}
                className={`min-h-[44px] px-4 py-2 text-xs font-medium rounded-xl border transition-colors ${
                  active
                    ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-900 dark:border-slate-100'
                    : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-amber-500'
                }`}
              >
                {z.displayName}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setPrivateNotice(true)}
            className="min-h-[44px] px-4 py-2 text-xs font-medium rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30 text-red-800 dark:text-red-300 inline-flex items-center gap-1.5"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>Private Residential Wing</span>
          </button>
        </div>

        {privateNotice && (
          <div
            role="status"
            className="text-xs bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-red-900 dark:text-red-200 rounded-xl px-4 py-3"
          >
            Private Residential Suites are intentionally excluded from public streaming cameras and
            non-resident telemetry to protect contestant privacy.
          </div>
        )}
      </div>

      {/* Main Zone Architectural Inspector */}
      {activeZone && visual && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
          <div className="lg:col-span-7 relative min-h-[280px] lg:min-h-[400px] bg-slate-900">
            <img
              src={visual.image}
              alt={`${activeZone.displayName} architectural design preview`}
              className="w-full h-full object-cover"
              referrerPolicy="no-referrer"
            />
            <div className="absolute bottom-3 left-3 bg-slate-950/85 backdrop-blur-sm text-slate-100 px-3 py-1.5 rounded-lg text-[11px] font-mono border border-slate-700">
              {visual.architecturalCode} · {activeZone.streamingLevelName}
            </div>
          </div>

          <div className="lg:col-span-5 p-6 space-y-5 flex flex-col justify-between">
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs font-mono text-amber-700 dark:text-amber-400">
                <span>{activeZone.zoneId}</span>
                <span>Group: {activeZone.streamingGroup}</span>
              </div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-slate-50">
                {activeZone.displayName}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {visual.elevationSummary}
              </p>
            </div>

            <div className="space-y-3 pt-4 border-t border-slate-200 dark:border-slate-800 text-xs">
              <div>
                <div className="font-semibold text-slate-900 dark:text-slate-100">
                  Lighting Profile
                </div>
                <div className="text-slate-600 dark:text-slate-400">{activeZone.lightingProfile}</div>
              </div>
              <div>
                <div className="font-semibold text-slate-900 dark:text-slate-100">
                  UE 5.9 Anchor &amp; Mobile Cull Budget
                </div>
                <div className="font-mono text-slate-600 dark:text-slate-400">
                  ({activeZone.anchorCm.x}, {activeZone.anchorCm.y}, {activeZone.anchorCm.z}) cm ·
                  Radius {activeZone.boundsRadiusCm} cm · Cull {activeZone.mobileCullDistanceCm} cm
                </div>
              </div>
              <div>
                <div className="font-semibold text-slate-900 dark:text-slate-100">
                  Interactive Nodes
                </div>
                <div className="text-slate-600 dark:text-slate-400">
                  {activeZone.interactiveNodes.join(' · ')}
                </div>
              </div>
              <div>
                <div className="font-semibold text-slate-900 dark:text-slate-100">
                  Configured Spectator Camera Angles
                </div>
                <div className="text-slate-600 dark:text-slate-400">
                  {activeZone.cameraPresets.join(' · ')}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Interactive Compound Blueprint + Android Mobile Performance Matrix */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7">
          <VillaZoneSchematic
            zones={zones}
            selectedZoneId={activeZone?.zoneId ?? VillaZoneId.LIVING_LOUNGE}
            onSelectZone={(z) => {
              setPrivateNotice(false);
              onSelectZone(z);
            }}
            privateWingBlockedNotice={privateNotice}
            onClickPrivateWing={() => setPrivateNotice(true)}
          />
        </div>

        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <MonitorSmartphone className="w-4 h-4 text-slate-700 dark:text-slate-300" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Android Scalability Profile
              </h3>
            </div>
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
              {QUALITY_TIERS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSelectedTier(t.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                    selectedTier === t.id
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {t.id}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3 py-3 border-y border-slate-200 dark:border-slate-800">
            <div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">FPS Target</div>
              <div className="text-base font-semibold font-mono">{activeTier.fps}</div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Render Scale</div>
              <div className="text-base font-semibold font-mono">{activeTier.scale}</div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Draw Calls</div>
              <div className="text-base font-semibold font-mono">{activeTier.drawCalls}</div>
            </div>
          </div>

          <div className="text-xs space-y-1">
            <div className="font-medium text-slate-900 dark:text-slate-100">{activeTier.device}</div>
            <p className="text-slate-600 dark:text-slate-400">{activeTier.notes}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
