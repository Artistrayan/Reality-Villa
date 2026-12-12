import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { AccountStatus, PermissionScope, UserRole } from '../../shared/types/core.ts';
import { SeasonStatus, VotingStatus, type SeasonRecord } from '../../shared/types/seasons.ts';
import {
  VillaStreamingGroup,
  VillaZoneId,
  type PublicVillaOverview,
  type VillaZoneSpec,
} from '../../shared/types/world.ts';
import { DevelopmentStatusPanel } from '../../src/components/villa/DevelopmentStatusPanel.tsx';
import { MainEntranceView } from '../../src/components/villa/MainEntranceView.tsx';
import { RegistrationAdmissionView } from '../../src/components/villa/RegistrationAdmissionView.tsx';
import { SeasonManagementView } from '../../src/components/villa/SeasonManagementView.tsx';
import { SpectatorExperienceView } from '../../src/components/villa/SpectatorExperienceView.tsx';
import { UserAccountView } from '../../src/components/villa/UserAccountView.tsx';
import { VillaWorldView } from '../../src/components/villa/VillaWorldView.tsx';

const TEST_ZONES: VillaZoneSpec[] = [
  {
    zoneId: VillaZoneId.POOL_DECK,
    displayName: 'Pool & Firepit',
    streamingGroup: VillaStreamingGroup.EXTERIOR_HYDRO,
    streamingLevelName: '/Game/Maps/Zones/L_Zone_PoolFirepit',
    accessTier: 'public',
    lightingProfile: 'Warm Twilight Pool Reflection',
    interactiveNodes: ['Sunken Firepit'],
    cameraPresets: ['Poolside Gimbal', 'Firepit Arc'],
    anchorCm: { x: 1800, y: 950, z: 100 },
    boundsRadiusCm: 2400,
    mobileCullDistanceCm: 11000,
    maxRecommendedConcurrentPlayers: 16,
  },
  {
    zoneId: VillaZoneId.GARDEN,
    displayName: 'Garden',
    streamingGroup: VillaStreamingGroup.EXTERIOR_HYDRO,
    streamingLevelName: '/Game/Maps/Zones/L_Zone_Garden',
    accessTier: 'public',
    lightingProfile: 'Dappled Grove Sunset',
    interactiveNodes: ['Olive Pergola'],
    cameraPresets: ['Pergola Path'],
    anchorCm: { x: 3400, y: -400, z: 120 },
    boundsRadiusCm: 2800,
    mobileCullDistanceCm: 10000,
    maxRecommendedConcurrentPlayers: 12,
  },
  {
    zoneId: VillaZoneId.LIVING_LOUNGE,
    displayName: 'Living Lounge',
    streamingGroup: VillaStreamingGroup.CENTRAL_INTERIOR,
    streamingLevelName: '/Game/Maps/Zones/L_Zone_LivingLounge',
    accessTier: 'public',
    lightingProfile: 'Travertine Daylight',
    interactiveNodes: ['Sectional Sofa'],
    cameraPresets: ['Atrium Overview'],
    anchorCm: { x: 0, y: 0, z: 120 },
    boundsRadiusCm: 1800,
    mobileCullDistanceCm: 8000,
    maxRecommendedConcurrentPlayers: 16,
  },
  {
    zoneId: VillaZoneId.OPEN_KITCHEN,
    displayName: 'Open Kitchen',
    streamingGroup: VillaStreamingGroup.CENTRAL_INTERIOR,
    streamingLevelName: '/Game/Maps/Zones/L_Zone_OpenKitchen',
    accessTier: 'public',
    lightingProfile: 'Architectural Task Spot',
    interactiveNodes: ['Stone Island'],
    cameraPresets: ['Island Bar Cam'],
    anchorCm: { x: -1100, y: -600, z: 120 },
    boundsRadiusCm: 1400,
    mobileCullDistanceCm: 7500,
    maxRecommendedConcurrentPlayers: 10,
  },
  {
    zoneId: VillaZoneId.DINING,
    displayName: 'Dining',
    streamingGroup: VillaStreamingGroup.CENTRAL_INTERIOR,
    streamingLevelName: '/Game/Maps/Zones/L_Zone_Dining',
    accessTier: 'public',
    lightingProfile: 'Warm Pendant Ceremony',
    interactiveNodes: ['Banquet Table'],
    cameraPresets: ['Banquet Wide'],
    anchorCm: { x: -500, y: 800, z: 120 },
    boundsRadiusCm: 1400,
    mobileCullDistanceCm: 7500,
    maxRecommendedConcurrentPlayers: 12,
  },
  {
    zoneId: VillaZoneId.TERRACE,
    displayName: 'Terrace',
    streamingGroup: VillaStreamingGroup.EXTERIOR_HYDRO,
    streamingLevelName: '/Game/Maps/Zones/L_Zone_Terrace',
    accessTier: 'public',
    lightingProfile: 'Golden Hour Horizon',
    interactiveNodes: ['Cantilever Rail'],
    cameraPresets: ['Horizon Sweep'],
    anchorCm: { x: 1100, y: -1200, z: 320 },
    boundsRadiusCm: 1900,
    mobileCullDistanceCm: 12000,
    maxRecommendedConcurrentPlayers: 14,
  },
  {
    zoneId: VillaZoneId.ENTERTAINMENT_LOUNGE,
    displayName: 'Entertainment Lounge',
    streamingGroup: VillaStreamingGroup.ENTERTAINMENT_WING,
    streamingLevelName: '/Game/Maps/Zones/L_Zone_EntertainmentLounge',
    accessTier: 'public',
    lightingProfile: 'Acoustic Media Dimming',
    interactiveNodes: ['Screening Pit'],
    cameraPresets: ['Stage Wide'],
    anchorCm: { x: -2200, y: 1400, z: 120 },
    boundsRadiusCm: 2000,
    mobileCullDistanceCm: 7000,
    maxRecommendedConcurrentPlayers: 16,
  },
];

const TEST_OVERVIEW: PublicVillaOverview = {
  previewMode: 'web_design_preview',
  unrealEngineTarget: '5.9',
  unrealBuildVerified: false,
  liveStreamStatus: 'not_connected',
  liveStreamNote: 'WebRTC / Pixel Streaming signaling server not connected.',
  zones: TEST_ZONES,
  publicInstances: [],
};

const TEST_SEASON: SeasonRecord = {
  seasonId: 'season_01',
  title: 'Reality Villa Season 01',
  slug: 'season-01',
  status: SeasonStatus.APPLICATIONS_OPEN,
  isDevelopmentConfig: true,
  applicationOpenAt: '2026-12-01T00:00:00.000Z',
  applicationCloseAt: '2026-12-30T00:00:00.000Z',
  startsAt: '2027-01-01T00:00:00.000Z',
  endsAt: '2027-02-01T00:00:00.000Z',
  maxParticipants: 12,
  votingEnabled: false,
  votingStatus: VotingStatus.NOT_OPEN,
  eliminatedParticipantUids: [],
  acceptedParticipantUids: [],
  prizeSummary: 'Grand Residency Development Configuration',
  rulesSummary: 'Participants must be 18+ and abide by public-zone broadcast rules.',
  updatedBy: 'admin_test',
};

const TEST_IDENTITY = {
  actor: {
    uid: 'user_test_1',
    displayName: 'Test Contestant',
    email: 'test@example.com',
    emailVerified: true,
    role: UserRole.CONTESTANT,
    status: AccountStatus.ACTIVE,
  },
  permissions: [PermissionScope.IDENTITY_SELF_READ, PermissionScope.IDENTITY_SELF_WRITE],
  publicProfile: null,
  privateProfile: null,
};

describe('Reality Villa Interactive Web Screens (SSR Render & Truthful State)', () => {
  it('renders MainEntranceView with genuine navigation CTAs and season snapshot', () => {
    const html = renderToStaticMarkup(
      <MainEntranceView
        brandName="Reality Villa"
        isSignedIn={false}
        publicOverview={TEST_OVERVIEW}
        publicSeasons={[TEST_SEASON]}
        onNavigate={() => undefined}
        onSignIn={() => undefined}
      />,
    );

    expect(html).toContain('Step Inside Reality Villa');
    expect(html).toContain('🚀 Enter 3D Villa Explorer');
    expect(html).toContain('Participant Access');
    expect(html).toContain('Spectator Access');
    expect(html).toContain('Reality Villa Season 01');
  });

  it('renders VillaWorldView as an honest Web-Based Design Preview covering all 7 zones', () => {
    const html = renderToStaticMarkup(
      <VillaWorldView
        overview={TEST_OVERVIEW}
        selectedZoneId={VillaZoneId.POOL_DECK}
        onSelectZone={() => undefined}
        onNavigate={() => undefined}
      />,
    );

    expect(html).toContain('Interactive 3D Browser Preview (Three.js Samsung Galaxy A34 Optimized)');
    for (const z of TEST_ZONES) {
      expect(html).toContain(z.displayName.replace(/&/g, '&amp;'));
    }
    expect(html).toContain('Private Residential Wing');
    expect(html).toContain('Android Scalability Profile');
  });

  it('renders SpectatorExperienceView honestly with WebRTC Not Connected and Private Suites blocked', () => {
    const html = renderToStaticMarkup(
      <SpectatorExperienceView
        isSignedIn={false}
        overview={TEST_OVERVIEW}
        selectedZoneId={VillaZoneId.LIVING_LOUNGE}
        onSelectZone={() => undefined}
        onSignIn={() => undefined}
        onNavigate={() => undefined}
        onErrorMessage={() => undefined}
      />,
    );

    expect(html).toContain('Live Stream Status: Not Connected');
    expect(html).toContain('Private Suites (Blocked)');
    expect(html).toContain('Zero Avatar Control');
  });

  it('renders SeasonManagementView with explicit Development Config notice and honest voting state', () => {
    const html = renderToStaticMarkup(
      <SeasonManagementView
        isSignedIn={true}
        identityData={TEST_IDENTITY}
        publicSeasons={[TEST_SEASON]}
        onSeasonsUpdated={() => undefined}
        onSignIn={() => undefined}
        onNavigate={() => undefined}
        onStatusMessage={() => undefined}
        onErrorMessage={() => undefined}
      />,
    );

    expect(html).toContain('Development Config Active');
    expect(html).toContain('Verified Single-Ballot Public Voting');
  });

  it('renders RegistrationAdmissionView with explicit SMS Provider Not Connected status', () => {
    const html = renderToStaticMarkup(
      <RegistrationAdmissionView
        isSignedIn={true}
        identityData={TEST_IDENTITY}
        seasons={[TEST_SEASON]}
        onSignIn={() => undefined}
        onStatusMessage={() => undefined}
        onErrorMessage={() => undefined}
      />,
    );

    expect(html).toContain('SMS Provider Not Connected');
    expect(html).toContain('Age (18+ Enforced)');
    expect(html).toContain('Submit Application');
  });

  it('renders UserAccountView and DevelopmentStatusPanel with truthful build/verification readouts', () => {
    const accountHtml = renderToStaticMarkup(
      <UserAccountView
        isSignedIn={true}
        identityData={TEST_IDENTITY}
        onSignIn={() => undefined}
        onRefreshIdentity={async () => undefined}
        onStatusMessage={() => undefined}
        onErrorMessage={() => undefined}
      />,
    );
    const devHtml = renderToStaticMarkup(<DevelopmentStatusPanel />);

    expect(accountHtml).toContain('User Account &amp; Privacy Settings');
    expect(accountHtml).toContain('Verified Participation History');
    expect(devHtml).toContain('No (Pending CI)');
    expect(devHtml).toContain('Live WebRTC / Pixel Streaming Video Feed');
    expect(devHtml).toContain('Not Implemented');
  });

  it('renders all screens cleanly when authEnabled={false} without exposing active sign-in gates', async () => {
    const { ParticipantExperienceView } = await import(
      '../../src/components/villa/ParticipantExperienceView.tsx'
    );
    const entranceHtml = renderToStaticMarkup(
      <MainEntranceView
        brandName="Reality Villa"
        isSignedIn={false}
        authEnabled={false}
        publicOverview={TEST_OVERVIEW}
        publicSeasons={[TEST_SEASON]}
        onNavigate={() => undefined}
        onSignIn={() => undefined}
      />,
    );
    const participantHtml = renderToStaticMarkup(
      <ParticipantExperienceView
        isSignedIn={false}
        authEnabled={false}
        identityData={null}
        zones={TEST_ZONES}
        seasons={[TEST_SEASON]}
        onSignIn={() => undefined}
        onNavigate={() => undefined}
        onStatusMessage={() => undefined}
        onErrorMessage={() => undefined}
      />,
    );
    const spectatorHtml = renderToStaticMarkup(
      <SpectatorExperienceView
        isSignedIn={false}
        authEnabled={false}
        overview={TEST_OVERVIEW}
        selectedZoneId={VillaZoneId.LIVING_LOUNGE}
        onSelectZone={() => undefined}
        onSignIn={() => undefined}
        onNavigate={() => undefined}
        onErrorMessage={() => undefined}
      />,
    );
    const seasonHtml = renderToStaticMarkup(
      <SeasonManagementView
        isSignedIn={false}
        authEnabled={false}
        identityData={null}
        publicSeasons={[TEST_SEASON]}
        onSeasonsUpdated={() => undefined}
        onSignIn={() => undefined}
        onNavigate={() => undefined}
        onStatusMessage={() => undefined}
        onErrorMessage={() => undefined}
      />,
    );
    const applyHtml = renderToStaticMarkup(
      <RegistrationAdmissionView
        isSignedIn={false}
        authEnabled={false}
        identityData={null}
        seasons={[TEST_SEASON]}
        onSignIn={() => undefined}
        onStatusMessage={() => undefined}
        onErrorMessage={() => undefined}
      />,
    );
    const accountHtml = renderToStaticMarkup(
      <UserAccountView
        isSignedIn={false}
        authEnabled={false}
        identityData={null}
        onSignIn={() => undefined}
        onRefreshIdentity={async () => undefined}
        onStatusMessage={() => undefined}
        onErrorMessage={() => undefined}
      />,
    );

    expect(entranceHtml).not.toContain('Sign in with Google');
    expect(participantHtml).toContain('temporarily disabled');
    expect(spectatorHtml).toContain('temporarily paused');
    expect(seasonHtml).not.toContain('Sign in to Vote');
    expect(applyHtml).toContain('currently disabled');
    expect(accountHtml).toContain('Temporarily Disabled');
  });
});
