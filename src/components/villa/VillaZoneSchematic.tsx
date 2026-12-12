import type { ParticipantDirectoryEntry, VillaZoneId, VillaZoneSpec } from '../../../shared/types/world.ts';
import { ZONE_VISUAL_PROFILES } from './villa-assets.ts';

export function VillaZoneSchematic({
  zones,
  selectedZoneId,
  onSelectZone,
  participants = [],
  privateWingBlockedNotice,
  onClickPrivateWing,
}: {
  zones: VillaZoneSpec[];
  selectedZoneId: VillaZoneId;
  onSelectZone: (zoneId: VillaZoneId) => void;
  participants?: ParticipantDirectoryEntry[];
  privateWingBlockedNotice?: boolean;
  onClickPrivateWing?: () => void;
}) {
  return (
    <div className="bg-slate-950 text-slate-100 rounded-xl border border-slate-800 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-mono text-slate-300">
          Architectural Spatial Plan · 7 Public Zones + Restricted Wing
        </span>
        <span className="font-mono text-amber-400">
          UE 5.9 Sublevel Coordinates (cm)
        </span>
      </div>

      <div className="relative w-full aspect-[16/9] bg-slate-900 rounded-lg border border-slate-800 overflow-hidden">
        <svg
          viewBox="0 0 100 60"
          className="w-full h-full"
          role="img"
          aria-label="Interactive Reality Villa architectural compound floorplan across 7 zones"
        >
          {/* Subtle architectural blueprint grid */}
          <defs>
            <pattern id="villaGrid" width="5" height="5" patternUnits="userSpaceOnUse">
              <path d="M 5 0 L 0 0 0 5" fill="none" stroke="rgba(148,163,184,0.08)" strokeWidth="0.2" />
            </pattern>
          </defs>
          <rect width="100" height="60" fill="url(#villaGrid)" />

          {/* Main Villa Envelope */}
          <rect x="10" y="10" width="44" height="30" rx="1.5" fill="rgba(30,41,59,0.75)" stroke="#334155" strokeWidth="0.4" />
          {/* Terrace & Pool Basin */}
          <rect x="54" y="16" width="22" height="36" rx="1.5" fill="rgba(15,23,42,0.85)" stroke="#334155" strokeWidth="0.4" />
          <rect x="58" y="34" width="14" height="14" rx="1" fill="rgba(2,132,199,0.22)" stroke="#0284c7" strokeWidth="0.35" />
          {/* Entertainment Wing */}
          <rect x="10" y="42" width="24" height="12" rx="1.5" fill="rgba(30,41,59,0.75)" stroke="#334155" strokeWidth="0.4" />
          {/* Garden Perimeter */}
          <rect x="78" y="12" width="16" height="40" rx="1.5" fill="rgba(22,101,52,0.16)" stroke="#166534" strokeWidth="0.35" strokeDasharray="1 0.8" />
          {/* Private Restricted Wing */}
          <g
            onClick={onClickPrivateWing}
            className={onClickPrivateWing ? 'cursor-pointer' : undefined}
          >
            <rect
              x="10"
              y="2"
              width="24"
              height="6"
              rx="1"
              fill={privateWingBlockedNotice ? 'rgba(220,38,38,0.25)' : 'rgba(127,29,29,0.25)'}
              stroke="#dc2626"
              strokeWidth="0.35"
              strokeDasharray="1 0.6"
            />
            <text x="22" y="5.8" textAnchor="middle" fill="#fca5a5" fontSize="2.1" fontFamily="monospace">
              PRIVATE SUITES (BLOCKED)
            </text>
          </g>
        </svg>

        {/* Interactive Zone Hotspots */}
        {zones.map((zone) => {
          const visual = ZONE_VISUAL_PROFILES[zone.zoneId];
          const isSelected = zone.zoneId === selectedZoneId;
          const zoneOccupants = participants.filter(
            (p) => p.activeZoneId === zone.zoneId && p.presenceStatus === 'online',
          );
          return (
            <button
              key={zone.zoneId}
              type="button"
              onClick={() => onSelectZone(zone.zoneId)}
              style={{
                left: `${visual.mapPosition.x}%`,
                top: `${visual.mapPosition.y}%`,
              }}
              className={`absolute -translate-x-1/2 -translate-y-1/2 min-h-[36px] px-2.5 py-1 rounded-lg text-[11px] font-medium transition-all border whitespace-nowrap ${
                isSelected
                  ? 'bg-amber-600 text-white border-amber-400 shadow-lg z-10'
                  : 'bg-slate-900/90 text-slate-200 border-slate-700 hover:border-amber-500 hover:text-white'
              }`}
            >
              <span>{zone.displayName}</span>
              {zoneOccupants.length > 0 && (
                <span className="ml-1.5 font-mono text-[10px] text-emerald-300">
                  ({zoneOccupants.length})
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
