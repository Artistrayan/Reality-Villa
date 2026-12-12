import { useState } from 'react';
import { Eye, Layers, MonitorSmartphone, Shield, UserCheck } from 'lucide-react';
import designTokens from '../../../design/tokens.json';
import avatarParticipantImg from '../../assets/images/avatar_participant_studio_1796957341945.jpg';
import villaAerialImg from '../../assets/images/villa_aerial_masterplan_1796957342491.jpg';
import villaEntertainmentImg from '../../assets/images/villa_entertainment_hall_1796957342083.jpg';
import villaHeroImg from '../../assets/images/villa_hero_sunset_1796957342542.jpg';
import villaLoungeImg from '../../assets/images/villa_lounge_interior_1796957340744.jpg';
import villaPoolDeckImg from '../../assets/images/villa_pool_deck_1796957341532.jpg';

interface VillaZoneSpec {
  id: string;
  name: string;
  subtitle: string;
  image: string;
  aspect: '16:9' | '4:3';
  lighting: string;
  interactions: string;
  cameraAccess: string;
}

const VILLA_ZONES: VillaZoneSpec[] = [
  {
    id: 'zone_pool_deck',
    name: '01. Infinity Pool & Firepit Terrace',
    subtitle: 'Outdoor twilight gathering hub with planar water shader and spatial campfire audio.',
    image: villaPoolDeckImg,
    aspect: '4:3',
    lighting: 'Dusk directional fill + recessed underwater point lights',
    interactions: 'Sunken seating nodes · Spatial firepit warmth zone · Deck lounge chairs',
    cameraAccess: '3 Fixed Panorama Cams · Bounded Free Orbit Cam',
  },
  {
    id: 'zone_living_lounge',
    name: '02. Living Lounge & Dining Pavilion',
    subtitle: 'Primary interior social crossroads with frameless terrace sightlines.',
    image: villaLoungeImg,
    aspect: '4:3',
    lighting: 'Warm indirect cove strips + exterior blue-hour bounce',
    interactions: 'Sculptural sofa seating · 8-seat walnut dining · Sliding glass threshold',
    cameraAccess: '2 Ceiling Rail Cams · 1 Dining Table Cam',
  },
  {
    id: 'zone_entertainment',
    name: '03. Acoustic Entertainment Lounge',
    subtitle: 'Sound-isolated screening and group activity room with acoustic attenuation.',
    image: villaEntertainmentImg,
    aspect: '4:3',
    lighting: '2700K vertical walnut slat wash + controlled screen luminance',
    interactions: 'Modular slate seating · Shared media screen · Acoustic doorway occlusion',
    cameraAccess: '1 Wide Screening Cam · Opt-in Event Audio Feed',
  },
  {
    id: 'zone_masterplan',
    name: '04. Hillside Compound Masterplan',
    subtitle: 'Expandable seven-zone architectural layout linking garden, kitchen, and terraces.',
    image: villaAerialImg,
    aspect: '16:9',
    lighting: 'Golden-to-blue twilight skybox with baked global illumination',
    interactions: 'NavMesh stone pathways · Expandable zone portals for future seasons',
    cameraAccess: 'Master Establishing Crane Cam · Zone Teleport Anchors',
  },
];

const ANDROID_QUALITY_TIERS = [
  {
    tier: 'Low',
    target: 'Entry Android · 4GB RAM',
    fps: '30 FPS',
    scale: '70%',
    drawCalls: '<= 450',
    vram: '512 MB',
    notes: 'Baked lightmaps, planar reflection disabled, simple water Fresnel.',
  },
  {
    tier: 'Medium',
    target: 'Mid-Range Android · 6–8GB RAM',
    fps: '45–60 FPS',
    scale: '85%',
    drawCalls: '<= 750',
    vram: '900 MB',
    notes: '1024px cascaded shadow map, instanced botanical LODs, Opus spatial audio.',
  },
  {
    tier: 'High',
    target: 'Flagship Mobile / Desktop',
    fps: '60 FPS',
    scale: '100%',
    drawCalls: '<= 1,200',
    vram: '1.5 GB',
    notes: '2048px soft shadows, water normal refraction, high-res character shaders.',
  },
  {
    tier: 'Ultra',
    target: 'Cloud GPU Streamer (Spectator)',
    fps: '60 FPS',
    scale: '100%+',
    drawCalls: '<= 2,000',
    vram: '3.0 GB+',
    notes: 'Full specular water reflections, volumetric dusk fog, multi-feed encoding.',
  },
] as const;

type ProductPillarKey = 'user_app' | 'contestant' | 'spectator' | 'admin';

const PILLAR_FLOWS: Record<
  ProductPillarKey,
  {
    title: string;
    status: string;
    entry: string;
    screens: string[];
    states: { state: string; behavior: string }[];
  }
> = {
  user_app: {
    title: 'User Application & Onboarding Flow',
    status: 'Identity & Profile Live in Stage 1 · Season Application Blueprinted for Stage 8',
    entry: 'Top Bar Sign-In -> Google OAuth Popup -> Core Identity Sync',
    screens: [
      'Landing & Zone Preview',
      'Google Sign-In',
      'Profile & Display Name (Live)',
      'Presence Goal Submission (Stage 8)',
      'Season Application & Review Status (Stage 8)',
      'Account Security & Audit (Live)',
    ],
    states: [
      { state: 'Loading', behavior: 'Geometry-matched skeleton blocks and inline button pending lock.' },
      { state: 'Empty', behavior: 'Clear explanation with single primary action to start application or edit profile.' },
      { state: 'Error / Offline', behavior: 'Inline recoverable alert banner with Retry; preserves unsaved draft.' },
      { state: 'Permission Denied', behavior: 'Explicit RBAC role guidance without exposing private PII.' },
    ],
  },
  contestant: {
    title: 'Contestant 3D Villa Experience',
    status: 'Design & Spatial Spec Ready · Pending Stages 2–5 (UE5, Multiplayer, Avatar, Voice)',
    entry: 'Approved Season Slot -> Hardware Tier Check -> Dedicated Server Spawn',
    screens: [
      '3D Villa Entry & Pre-Flight Check',
      'Custom Avatar & Resort Outfit',
      'Virtual Stick / WASD Locomotion',
      'Contextual Object Interaction',
      'Proximity Spatial Voice & Mic HUD',
      'Disconnect Countdown & Auto-Rejoin',
    ],
    states: [
      { state: 'Loading', behavior: 'Asset streaming progress over villa twilight reference frame.' },
      { state: 'Offline / Drop', behavior: 'Non-blocking reconnect overlay with 30s session lease & manual Lobby exit.' },
      { state: 'Mic Muted', behavior: 'Explicit hardware mute indicator paired with spatial radius ring.' },
      { state: 'Disabled Zone', behavior: 'Physical glass/boundary barrier with subtle status prompt.' },
    ],
  },
  spectator: {
    title: 'Spectator Live Broadcast & Voting',
    status: 'Design & Camera Spec Ready · Pending Stages 6–9 (Spectator, Streaming, Voting)',
    entry: 'Active Villa Directory -> Quality Selector (360p/720p/1080p) -> Read-Only HUD',
    screens: [
      'Live Villa Stream Viewport',
      'Zone Switcher (Pool / Garden / Kitchen / Lounge)',
      'Fixed & Bounded Free Camera',
      'Zone Spatial Audio Channel',
      'Verified Single-Ballot Voting',
      'Authorized Results Breakdown',
    ],
    states: [
      { state: 'Loading', behavior: 'WebRTC signaling handshake spinner over zone still frame.' },
      { state: 'Restricted Zone', behavior: 'Server-side camera occlusion prevents wall clipping into private spaces.' },
      { state: 'Vote Locked', behavior: 'Disabled ballot button with cryptographic receipt timestamp after cast.' },
      { state: 'Stream Degraded', behavior: 'Automatic adaptive bitrate step-down with manual quality selector.' },
    ],
  },
  admin: {
    title: 'Administration & Operations Console',
    status: 'Core Modules Live in Stage 1 · Season/Voting/Violation Modules Pending Stages 8–10',
    entry: 'Verified Admin Role (`admin` / `super_admin`) -> Core Console Workspace',
    screens: [
      'Overview & Health Probes (Live)',
      'Global Brand & Config (Live)',
      'Users & RBAC Hierarchy (Live)',
      'Service Registry & SSRF Probe (Live)',
      'Immutable Audit Trail (Live)',
      'Seasons, Capacity, Voting & Moderation (Stages 8–10)',
    ],
    states: [
      { state: 'Loading', behavior: 'Tabular numeric placeholders matching exact row height.' },
      { state: 'Empty', behavior: 'Zero-state table prompt with one-click Register Core Self action.' },
      { state: 'Forbidden (403)', behavior: 'Role-hierarchy guard blocks privilege escalation with audited denial.' },
      { state: 'Degraded DB (503)', behavior: 'Health probe highlights failing check while preserving console navigation.' },
    ],
  },
};

function SafeImage({
  src,
  alt,
  className,
}: {
  src: string;
  alt: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`bg-slate-200 dark:bg-slate-800 flex items-center justify-center p-6 text-center ${className || ''}`}
      >
        <span className="text-xs font-medium text-slate-600 dark:text-slate-300">{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={src.startsWith('/') ? `${import.meta.env.BASE_URL}${src.slice(1)}` : src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

export function ProductShowcase({
  brandName,
  brandSlug,
  onOpenCoreConsole,
  onSignIn,
  isSignedIn,
  authEnabled = true,
}: {
  brandName: string;
  brandSlug: string;
  onOpenCoreConsole: () => void;
  onSignIn: () => void;
  isSignedIn: boolean;
  authEnabled?: boolean;
}) {
  const [selectedZoneId, setSelectedZoneId] = useState<string>(VILLA_ZONES[0].id);
  const [selectedTier, setSelectedTier] = useState<string>('Medium');
  const [selectedPillar, setSelectedPillar] = useState<ProductPillarKey>('user_app');

  const activeZone = VILLA_ZONES.find((z) => z.id === selectedZoneId) ?? VILLA_ZONES[0];
  const activeTier =
    ANDROID_QUALITY_TIERS.find((t) => t.tier === selectedTier) ?? ANDROID_QUALITY_TIERS[1];
  const activeFlow = PILLAR_FLOWS[selectedPillar];

  return (
    <div className="space-y-12">
      {/* Hero Architectural Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
        <div className="lg:col-span-5 p-8 lg:p-10 flex flex-col justify-between gap-8">
          <div className="space-y-4">
            <div className="text-xs font-medium text-amber-700 dark:text-amber-400">
              {brandSlug} · Architectural Design System & Core v{designTokens.version}
            </div>
            <h1 className="text-3xl lg:text-4xl font-bold tracking-tight text-slate-900 dark:text-slate-50 text-balance leading-tight">
              {brandName}: Spatial Social Reality Platform
            </h1>
            <p className="text-sm lg:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
              Dual-track engineering and architectural product design. Stage 1 Core Platform
              identity, RBAC, white-label configuration, service registry, and audit trails are
              operational alongside the full 3D villa spatial specification.
            </p>
          </div>

          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              {isSignedIn || !authEnabled ? (
                <button
                  type="button"
                  onClick={onOpenCoreConsole}
                  className="px-5 py-2.5 text-sm font-medium text-white bg-slate-900 dark:bg-slate-100 dark:text-slate-900 rounded-lg hover:bg-slate-800 dark:hover:bg-white transition-colors whitespace-nowrap shrink-0"
                >
                  Open Core Operations Console
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onSignIn}
                  className="px-5 py-2.5 text-sm font-medium text-white bg-slate-900 dark:bg-slate-100 dark:text-slate-900 rounded-lg hover:bg-slate-800 dark:hover:bg-white transition-colors whitespace-nowrap shrink-0"
                >
                  Sign in with Google
                </button>
              )}
              <a
                href="#villa-zones"
                className="px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
              >
                Explore Villa Blueprint
              </a>
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Stage 1 Core Live · Stages 2–10 Blueprints Ready for Sequential Build
            </div>
          </div>
        </div>

        <div className="lg:col-span-7 relative min-h-[320px] lg:min-h-[440px]">
          <SafeImage
            src={villaHeroImg}
            alt="Architectural sunset view of the modern glass and travertine villa overlooking the infinity pool"
            className="w-full h-full object-cover"
          />
        </div>
      </section>

      {/* Architectural Zones Blueprint Explorer */}
      <section id="villa-zones" className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-2xl font-semibold text-slate-900 dark:text-slate-50">
              01. 3D Villa Architectural Zones
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Spatial blueprint for Unreal Engine 5 &amp; Android mobile tiers (Stages 2–7).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
            {VILLA_ZONES.map((zone, idx) => (
              <button
                key={zone.id}
                type="button"
                onClick={() => setSelectedZoneId(zone.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  selectedZoneId === zone.id
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50 shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Zone {idx + 1}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
          <div className="lg:col-span-7 min-h-[280px] lg:h-[380px]">
            <SafeImage
              src={activeZone.image}
              alt={activeZone.name}
              className="w-full h-full object-cover"
            />
          </div>
          <div className="lg:col-span-5 p-6 lg:p-8 flex flex-col justify-between gap-6">
            <div className="space-y-3">
              <div className="text-xs font-mono text-amber-700 dark:text-amber-400">
                {activeZone.id} · Blueprint Stage 2
              </div>
              <h3 className="text-xl font-semibold text-slate-900 dark:text-slate-50">
                {activeZone.name}
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {activeZone.subtitle}
              </p>
            </div>

            <div className="space-y-3 pt-4 border-t border-slate-200 dark:border-slate-800 text-xs">
              <div>
                <div className="font-medium text-slate-900 dark:text-slate-100">Lighting Model</div>
                <div className="text-slate-600 dark:text-slate-400">{activeZone.lighting}</div>
              </div>
              <div>
                <div className="font-medium text-slate-900 dark:text-slate-100">
                  Interactive Objects
                </div>
                <div className="text-slate-600 dark:text-slate-400">{activeZone.interactions}</div>
              </div>
              <div>
                <div className="font-medium text-slate-900 dark:text-slate-100">
                  Spectator Cameras
                </div>
                <div className="text-slate-600 dark:text-slate-400">{activeZone.cameraAccess}</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Avatar Studio + Android Hardware Tier Matrix */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden flex flex-col">
          <div className="aspect-square w-full overflow-hidden">
            <SafeImage
              src={avatarParticipantImg}
              alt="Participant 3D character avatar studio look reference"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="p-5 space-y-1.5 border-t border-slate-200 dark:border-slate-800">
            <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
              Stage 4 Avatar Shader Target
            </div>
            <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Mobile-Calibrated Humanoid Rig
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Modular wardrobe layers, blendspace locomotion, and LOD0–LOD3 mesh budgets.
            </p>
          </div>
        </div>

        <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 lg:p-8 flex flex-col justify-between gap-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-slate-900 dark:text-slate-100">
                <MonitorSmartphone className="w-4 h-4" />
                <h2 className="text-lg font-semibold">
                  02. Android &amp; Desktop Quality Tiers
                </h2>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Graphics settings engineered for mid-range Android thermal and battery limits.
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
              {ANDROID_QUALITY_TIERS.map((t) => (
                <button
                  key={t.tier}
                  type="button"
                  onClick={() => setSelectedTier(t.tier)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    selectedTier === t.tier
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50 shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {t.tier}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-4 border-y border-slate-200 dark:border-slate-800">
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">Frame Target</div>
              <div className="text-lg font-semibold font-mono text-slate-900 dark:text-slate-100">
                {activeTier.fps}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">Render Scale</div>
              <div className="text-lg font-semibold font-mono text-slate-900 dark:text-slate-100">
                {activeTier.scale}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">Draw Calls</div>
              <div className="text-lg font-semibold font-mono text-slate-900 dark:text-slate-100">
                {activeTier.drawCalls}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">VRAM Budget</div>
              <div className="text-lg font-semibold font-mono text-slate-900 dark:text-slate-100">
                {activeTier.vram}
              </div>
            </div>
          </div>

          <div className="space-y-1.5 text-sm">
            <div className="font-medium text-slate-900 dark:text-slate-100">
              Hardware Profile: {activeTier.target}
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400">{activeTier.notes}</p>
          </div>
        </div>
      </section>

      {/* End-to-End UX Flows & State Matrix */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 lg:p-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-50">
              03. End-to-End Product Flows &amp; State Coverage
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Inspect entry points, connected routes, and edge-case behaviors across all 4 pillars.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
            {(
              [
                ['user_app', 'User App', UserCheck],
                ['contestant', 'Contestant 3D', Layers],
                ['spectator', 'Spectator', Eye],
                ['admin', 'Admin Panel', Shield],
              ] as const
            ).map(([key, label, Icon]) => (
              <button
                key={key}
                type="button"
                onClick={() => setSelectedPillar(key)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                  selectedPillar === key
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50 shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 pt-2">
          <div className="lg:col-span-6 space-y-4">
            <div className="space-y-1">
              <div className="text-xs font-mono text-amber-700 dark:text-amber-400">
                {activeFlow.status}
              </div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {activeFlow.title}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                Entry: {activeFlow.entry}
              </p>
            </div>
            <ol className="space-y-2 text-sm text-slate-700 dark:text-slate-300">
              {activeFlow.screens.map((screen, idx) => (
                <li
                  key={screen}
                  className="py-2 border-b border-slate-100 dark:border-slate-800 last:border-b-0 flex items-center gap-3"
                >
                  <span className="font-mono text-xs text-slate-400">0{idx + 1}.</span>
                  <span>{screen}</span>
                </li>
              ))}
            </ol>
          </div>

          <div className="lg:col-span-6 space-y-3">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Required Interaction States
            </div>
            <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl">
              {activeFlow.states.map((st) => (
                <div key={st.state} className="p-3.5 space-y-1">
                  <div className="text-xs font-semibold font-mono text-slate-900 dark:text-slate-100">
                    {st.state}
                  </div>
                  <div className="text-xs text-slate-600 dark:text-slate-400">{st.behavior}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Design System Token Inspector */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 lg:p-8 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-50">
              04. Active Design Tokens (`design/tokens.json`)
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Single source of visual truth shared across Web Console and future Android client.
            </p>
          </div>
          <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
            Tokens v{designTokens.version} · Grid {designTokens.grid.columnsDesktop}-col /{' '}
            {designTokens.spacing.unit} unit
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
          {[
            { label: 'Brand Primary', hex: designTokens.color.brand.primary.value },
            { label: 'Spatial Accent', hex: designTokens.color.brand.accent.value },
            { label: 'Light Canvas', hex: designTokens.color.light.canvas.value },
            { label: 'Dark Canvas', hex: designTokens.color.dark.canvas.value },
            { label: 'Success', hex: designTokens.color.semantic.success.value },
            { label: 'Danger', hex: designTokens.color.semantic.danger.value },
          ].map((swatch) => (
            <div
              key={swatch.label}
              className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden"
            >
              <div className="h-14 w-full" style={{ backgroundColor: swatch.hex }} />
              <div className="p-3 space-y-0.5">
                <div className="text-xs font-medium text-slate-900 dark:text-slate-100">
                  {swatch.label}
                </div>
                <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                  {swatch.hex}
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
