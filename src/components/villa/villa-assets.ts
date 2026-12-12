import avatarParticipantImg from '../../assets/images/avatar_participant_studio_1796957341945.jpg';
import villaAerialImg from '../../assets/images/villa_aerial_masterplan_1796957342491.jpg';
import villaEntertainmentImg from '../../assets/images/villa_entertainment_hall_1796957342083.jpg';
import villaHeroImg from '../../assets/images/villa_hero_sunset_1796957342542.jpg';
import villaLoungeImg from '../../assets/images/villa_lounge_interior_1796957340744.jpg';
import villaPoolDeckImg from '../../assets/images/villa_pool_deck_1796957341532.jpg';
import { VillaZoneId } from '../../../shared/types/world.ts';

export const VILLA_HERO_IMAGE = villaHeroImg;
export const VILLA_AERIAL_IMAGE = villaAerialImg;
export const AVATAR_STUDIO_IMAGE = avatarParticipantImg;

export interface ZoneVisualProfile {
  zoneId: VillaZoneId;
  image: string;
  architecturalCode: string;
  elevationSummary: string;
  interactionActions: { id: string; label: string; description: string }[];
  mapPosition: { x: number; y: number };
}

export const ZONE_VISUAL_PROFILES: Record<VillaZoneId, ZoneVisualProfile> = {
  [VillaZoneId.POOL_DECK]: {
    zoneId: VillaZoneId.POOL_DECK,
    image: villaPoolDeckImg,
    architecturalCode: 'Z-01 · EXT-HYDRO',
    elevationSummary: 'Infinity edge basin, sunken basalt firepit, and cushioned teak deck.',
    interactionActions: [
      { id: 'sit_firepit', label: 'Gather at Sunken Firepit', description: 'Join twilight spatial audio radius.' },
      { id: 'pool_lounger', label: 'Take Infinity Lounger', description: 'Set seated idle stance overlooking canyon.' },
    ],
    mapPosition: { x: 66, y: 68 },
  },
  [VillaZoneId.GARDEN]: {
    zoneId: VillaZoneId.GARDEN,
    image: villaAerialImg,
    architecturalCode: 'Z-02 · EXT-BOTANICAL',
    elevationSummary: 'Olive grove courtyard, illuminated limestone stepping stones, and pergola.',
    interactionActions: [
      { id: 'walk_pergola', label: 'Walk Olive Pergola', description: 'Enter semi-shaded garden conversation node.' },
      { id: 'garden_bench', label: 'Sit at Stone Bench', description: 'Set quiet duet conversation stance.' },
    ],
    mapPosition: { x: 82, y: 50 },
  },
  [VillaZoneId.LIVING_LOUNGE]: {
    zoneId: VillaZoneId.LIVING_LOUNGE,
    image: villaLoungeImg,
    architecturalCode: 'Z-03 · INT-CENTRAL',
    elevationSummary: 'Double-height travertine salon with retracting glass walls to the terrace.',
    interactionActions: [
      { id: 'main_sofa', label: 'Join Sectional Sofa', description: 'Primary group gathering broadcast spot.' },
      { id: 'hearth_stand', label: 'Stand Near Hearth', description: 'Open floor voice proximity.' },
    ],
    mapPosition: { x: 38, y: 48 },
  },
  [VillaZoneId.OPEN_KITCHEN]: {
    zoneId: VillaZoneId.OPEN_KITCHEN,
    image: villaLoungeImg,
    architecturalCode: 'Z-04 · INT-CULINARY',
    elevationSummary: 'Monolithic honed-stone island opening directly onto dining and lounge.',
    interactionActions: [
      { id: 'island_bar', label: 'Stand at Stone Island', description: 'Morning coffee & social prep zone.' },
      { id: 'espresso_node', label: 'Prepare Beverage', description: 'Trigger counter-side interaction loop.' },
    ],
    mapPosition: { x: 24, y: 30 },
  },
  [VillaZoneId.DINING]: {
    zoneId: VillaZoneId.DINING,
    image: villaLoungeImg,
    architecturalCode: 'Z-05 · INT-BANQUET',
    elevationSummary: 'Ten-seat smoked walnut banquet table for group meals and evening ceremonies.',
    interactionActions: [
      { id: 'dining_seat', label: 'Take Banquet Seat', description: 'Tabletop spatial audio & ceremony stance.' },
      { id: 'host_toast', label: 'Address Dining Table', description: 'Highlight speaker spotlight posture.' },
    ],
    mapPosition: { x: 42, y: 26 },
  },
  [VillaZoneId.TERRACE]: {
    zoneId: VillaZoneId.TERRACE,
    image: villaHeroImg,
    architecturalCode: 'Z-06 · EXT-PANORAMA',
    elevationSummary: 'Cantilevered sunset deck framing horizon sightlines above the pool basin.',
    interactionActions: [
      { id: 'terrace_rail', label: 'Lean at Horizon Rail', description: 'Panoramic twilight overlook stance.' },
      { id: 'alcove_chairs', label: 'Two-Chair Alcove', description: 'Focused one-on-one conversation node.' },
    ],
    mapPosition: { x: 60, y: 40 },
  },
  [VillaZoneId.ENTERTAINMENT_LOUNGE]: {
    zoneId: VillaZoneId.ENTERTAINMENT_LOUNGE,
    image: villaEntertainmentImg,
    architecturalCode: 'Z-07 · INT-MEDIA',
    elevationSummary: 'Acoustic walnut-slat media hall with modular pit seating and screening wall.',
    interactionActions: [
      { id: 'screening_pit', label: 'Sit in Media Pit', description: 'Shared challenge & screening view.' },
      { id: 'stage_podium', label: 'Step onto Screening Stage', description: 'Present challenge or group vote intro.' },
    ],
    mapPosition: { x: 20, y: 72 },
  },
};

export const AVATAR_PRESETS = [
  { id: 'avatar_architect_01', label: 'Minimalist Slate Rig', detail: 'UE 5.9 LOD0-LOD3 humanoid rig' },
  { id: 'avatar_host_02', label: 'Editorial Studio Rig', detail: 'Calibrated facial blendshapes & cloth' },
  { id: 'avatar_social_03', label: 'Warm Twilight Rig', detail: 'Mobile-optimized skeletal mesh' },
] as const;

export const OUTFIT_CATALOG = [
  { id: 'outfit_resort_linen', label: 'Resort Linen Sand', palette: 'Warm Travertine / Sand' },
  { id: 'outfit_evening_slate', label: 'Architectural Obsidian', palette: 'Deep Slate / Bronze' },
  { id: 'outfit_terrace_silk', label: 'Sunset Amber Silk', palette: 'Ochre / Ivory' },
] as const;

export const DEFAULT_LOCAL_ZONES = [
  {
    zoneId: VillaZoneId.POOL_DECK,
    displayName: 'Pool & Firepit',
    streamingLevelName: '/Game/Maps/Zones/L_Zone_PoolFirepit',
    accessTier: 'public' as const,
  },
  {
    zoneId: VillaZoneId.GARDEN,
    displayName: 'Garden',
    streamingLevelName: '/Game/Maps/Zones/L_Zone_Garden',
    accessTier: 'public' as const,
  },
  {
    zoneId: VillaZoneId.LIVING_LOUNGE,
    displayName: 'Living Lounge',
    streamingLevelName: '/Game/Maps/Zones/L_Zone_LivingLounge',
    accessTier: 'public' as const,
  },
  {
    zoneId: VillaZoneId.OPEN_KITCHEN,
    displayName: 'Open Kitchen',
    streamingLevelName: '/Game/Maps/Zones/L_Zone_OpenKitchen',
    accessTier: 'public' as const,
  },
  {
    zoneId: VillaZoneId.DINING,
    displayName: 'Dining',
    streamingLevelName: '/Game/Maps/Zones/L_Zone_Dining',
    accessTier: 'public' as const,
  },
  {
    zoneId: VillaZoneId.TERRACE,
    displayName: 'Terrace',
    streamingLevelName: '/Game/Maps/Zones/L_Zone_Terrace',
    accessTier: 'public' as const,
  },
  {
    zoneId: VillaZoneId.ENTERTAINMENT_LOUNGE,
    displayName: 'Entertainment Lounge',
    streamingLevelName: '/Game/Maps/Zones/L_Zone_EntertainmentLounge',
    accessTier: 'public' as const,
  },
];
