import { useState } from 'react';
import { ArrowRight, Compass, Eye, ShieldCheck, Sparkles, UserCheck, Box } from 'lucide-react';
import type { SeasonRecord } from '../../../shared/types/seasons.ts';
import type { PublicVillaOverview } from '../../../shared/types/world.ts';
import { VILLA_AERIAL_IMAGE, VILLA_HERO_IMAGE, ZONE_VISUAL_PROFILES } from './villa-assets.ts';
import { Villa3DViewer } from './Villa3DViewer.tsx';

export type ProductScreenKey =
  | 'entrance'
  | 'world'
  | 'participant'
  | 'spectator'
  | 'season'
  | 'apply'
  | 'account'
  | 'console';

export function MainEntranceView({
  brandName,
  isSignedIn,
  authEnabled = true,
  userRole,
  publicOverview,
  publicSeasons,
  onNavigate,
  onSignIn,
}: {
  brandName: string;
  isSignedIn: boolean;
  authEnabled?: boolean;
  userRole?: string;
  publicOverview: PublicVillaOverview | null;
  publicSeasons: SeasonRecord[];
  onNavigate: (screen: ProductScreenKey) => void;
  onSignIn: () => void;
}) {
  const [show3DPreview, setShow3DPreview] = useState(false);
  const activeSeason = publicSeasons[0] ?? null;
  const zones = publicOverview?.zones ?? [];
  const activeRoomsCount = publicOverview?.publicInstances.length ?? 0;

  return (
    <div className="space-y-10">
      {show3DPreview && <Villa3DViewer onClose={() => setShow3DPreview(false)} />}

      {/* Full-Bleed Architectural Entrance Hero */}
      <section className="relative rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-950 text-white min-h-[460px] lg:min-h-[540px] flex items-end">
        <img
          src={VILLA_HERO_IMAGE}
          alt="Reality Villa sunset hillside architectural compound overlooking the infinity pool"
          className="absolute inset-0 w-full h-full object-cover opacity-55"
          referrerPolicy="no-referrer"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/75 to-slate-950/20" />

        <div className="relative z-10 w-full p-6 sm:p-10 lg:p-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-end">
          <div className="lg:col-span-7 space-y-5">
            <div className="text-xs font-mono tracking-wide uppercase text-amber-400">
              {brandName} · Interactive Spatial Social Platform (UE 5.9 + Android + Web)
            </div>
            <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-balance leading-[1.1]">
              Step Inside {brandName}
            </h1>
            <p className="text-sm sm:text-base text-slate-200 max-w-2xl leading-relaxed">
              A persistent architectural villa built for live contestant presence across 7
              connected zones, read-only spectator observation, verified season admission, and
              single-ballot public voting.
            </p>

            {/* Primary Entrance CTAs */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => setShow3DPreview(true)}
                className="min-h-[44px] px-5 py-2.5 text-sm font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl transition-colors inline-flex items-center gap-2 whitespace-nowrap shadow-lg"
              >
                <Box className="w-4 h-4" />
                <span>🚀 Enter 3D Villa Explorer</span>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('world')}
                className="min-h-[44px] px-4 py-2.5 text-sm font-semibold bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 rounded-xl transition-colors inline-flex items-center gap-2 whitespace-nowrap"
              >
                <Compass className="w-4 h-4" />
                <span>Villa Schematic</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('participant')}
                className="min-h-[44px] px-4 py-2.5 text-sm font-medium bg-white/10 hover:bg-white/20 text-white border border-white/25 rounded-xl transition-colors inline-flex items-center gap-2 whitespace-nowrap backdrop-blur-sm"
              >
                <UserCheck className="w-4 h-4" />
                <span>Participant Access</span>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('spectator')}
                className="min-h-[44px] px-4 py-2.5 text-sm font-medium bg-white/10 hover:bg-white/20 text-white border border-white/25 rounded-xl transition-colors inline-flex items-center gap-2 whitespace-nowrap backdrop-blur-sm"
              >
                <Eye className="w-4 h-4" />
                <span>Spectator Access</span>
              </button>

              {authEnabled && !isSignedIn && (
                <button
                  type="button"
                  onClick={onSignIn}
                  className="min-h-[44px] px-4 py-2.5 text-sm font-medium text-slate-200 hover:text-white underline underline-offset-4 whitespace-nowrap"
                >
                  Sign in with Google
                </button>
              )}
            </div>
          </div>

          {/* Right Live Season & Readiness Snapshot */}
          <div className="lg:col-span-5 bg-slate-900/90 backdrop-blur-md border border-slate-700/80 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-mono text-amber-400">Live Platform Snapshot</span>
              <span className="font-mono text-slate-400">
                {!authEnabled
                  ? 'Auth Disabled (Preview)'
                  : isSignedIn
                    ? `Role: ${userRole ?? 'spectator'}`
                    : 'Guest Session'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="bg-slate-950/80 border border-slate-800 rounded-lg p-3 space-y-1">
                <div className="text-slate-400">Season Status</div>
                <div className="text-sm font-semibold text-white">
                  {activeSeason ? activeSeason.title : 'Not Configured Yet'}
                </div>
                <div className="font-mono text-[11px] text-amber-300">
                  {activeSeason
                    ? `${activeSeason.status} · ${activeSeason.acceptedParticipantUids.length}/${activeSeason.maxParticipants} admitted`
                    : 'Admin setup required'}
                </div>
              </div>

              <div className="bg-slate-950/80 border border-slate-800 rounded-lg p-3 space-y-1">
                <div className="text-slate-400">Active Villa Rooms</div>
                <div className="text-sm font-semibold text-white">
                  {activeRoomsCount > 0 ? `${activeRoomsCount} Active Room(s)` : '0 Rooms Open'}
                </div>
                <div className="font-mono text-[11px] text-slate-400">
                  {zones.length || 7} UE 5.9 Sublevels Ready
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800 text-xs">
              <button
                type="button"
                onClick={() => onNavigate('season')}
                className="text-amber-300 hover:text-amber-200 font-medium inline-flex items-center gap-1.5"
              >
                <span>Open Season Overview &amp; Voting</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('apply')}
                className="text-slate-200 hover:text-white font-medium"
              >
                Apply for Admission
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Architectural Zones Preview Strip */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-50">
              Seven Architectural Villa Environments
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Explore each spatial zone before stepping into the live room or spectator feed.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('world')}
            className="min-h-[40px] px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            Inspect Full Villa World
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {(zones.length > 0 ? zones.slice(0, 4) : []).map((z) => {
            const visual = ZONE_VISUAL_PROFILES[z.zoneId];
            return (
              <button
                key={z.zoneId}
                type="button"
                onClick={() => onNavigate('world')}
                className="text-left group bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden hover:border-amber-500 transition-colors"
              >
                <div className="aspect-[4/3] w-full overflow-hidden bg-slate-200 dark:bg-slate-800">
                  <img
                    src={visual.image}
                    alt={z.displayName}
                    className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                    referrerPolicy="no-referrer"
                  />
                </div>
                <div className="p-4 space-y-1">
                  <div className="text-[11px] font-mono text-amber-700 dark:text-amber-400">
                    {visual.architecturalCode}
                  </div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {z.displayName}
                  </div>
                  <div className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                    {visual.elevationSummary}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Rules, Privacy & Honest Engineering Overview */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 lg:p-8 items-center">
        <div className="lg:col-span-7 space-y-4">
          <div className="flex items-center gap-2 text-amber-700 dark:text-amber-400 text-xs font-mono">
            <ShieldCheck className="w-4 h-4" />
            <span>Eligibility, Privacy &amp; Broadcast Safety</span>
          </div>
          <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-50">
            Clear Separation Between Public Broadcast &amp; Private Data
          </h2>
          <ul className="space-y-2 text-sm text-slate-600 dark:text-slate-300">
            <li>
              1. <strong>Age &amp; Consent Verified:</strong> Contestants must be 18+ and
              explicitly accept recording and Villa conduct rules prior to admission.
            </li>
            <li>
              2. <strong>Private Suites Excluded:</strong> Spectators only observe public Villa
              zones; private residential wings are blocked by server rules and camera occlusion.
            </li>
            <li>
              3. <strong>Isolated Identity PII:</strong> Email and phone records remain isolated
              in restricted collections and never leak into public directories.
            </li>
            <li>
              4. <strong>Transparent Runtime State:</strong> WebRTC video and SMS OTP integrations
              are explicitly marked as un-connected until external providers are wired.
            </li>
          </ul>
          <div className="flex flex-wrap gap-3 pt-2">
            <button
              type="button"
              onClick={() => onNavigate('apply')}
              className="min-h-[44px] px-4 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-slate-100 dark:text-slate-900 rounded-lg hover:bg-slate-800 dark:hover:bg-white transition-colors inline-flex items-center gap-2"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Start Contestant Application</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('account')}
              className="min-h-[44px] px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              Manage Privacy &amp; Account
            </button>
          </div>
        </div>
        <div className="lg:col-span-5 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 aspect-[16/10]">
          <img
            src={VILLA_AERIAL_IMAGE}
            alt="Aerial masterplan overview of the Reality Villa compound"
            className="w-full h-full object-cover"
            referrerPolicy="no-referrer"
          />
        </div>
      </section>
    </div>
  );
}
