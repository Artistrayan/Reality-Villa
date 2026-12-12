import { useCallback, useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Activity,
  Calendar,
  Compass,
  Eye,
  Home,
  Menu,
  Moon,
  Sun,
  UserCheck,
  UserCog,
  X,
} from 'lucide-react';
import type { DispatchedEventRecord } from '../core/src/events/event-bus.ts';
import {
  AccountStatus,
  PermissionScope,
  UserRole,
  type AuditEvent,
  type HealthProbeReport,
  type PlatformSettings,
  type ServiceRegistration,
  type UserPublicProfile,
} from '../shared/types/core.ts';
import type { SeasonRecord } from '../shared/types/seasons.ts';
import { VillaZoneId, type PublicVillaOverview } from '../shared/types/world.ts';
import { CoreOperationsConsole } from './components/console/CoreOperationsConsole.tsx';
import { DevelopmentStatusPanel } from './components/villa/DevelopmentStatusPanel.tsx';
import { MainEntranceView, type ProductScreenKey } from './components/villa/MainEntranceView.tsx';
import { ParticipantExperienceView } from './components/villa/ParticipantExperienceView.tsx';
import { RegistrationAdmissionView } from './components/villa/RegistrationAdmissionView.tsx';
import { SeasonManagementView } from './components/villa/SeasonManagementView.tsx';
import { SpectatorExperienceView } from './components/villa/SpectatorExperienceView.tsx';
import { UserAccountView } from './components/villa/UserAccountView.tsx';
import { VillaWorldView } from './components/villa/VillaWorldView.tsx';
import {
  coreApiClient,
  type IdentityMePayload,
  type PublicBrandWithFlags,
} from './lib/core-api-client.ts';
import {
  authClientEnabled,
  firebaseClientEnabled,
  logOut,
  signInWithGoogle,
  subscribeAuthState,
} from './lib/firebase.ts';
import { productApiClient } from './lib/product-api-client.ts';

const TOP_NAV_ITEMS: { id: ProductScreenKey; label: string }[] = [
  { id: 'entrance', label: 'Entrance' },
  { id: 'world', label: 'Villa World' },
  { id: 'participant', label: 'Participant' },
  { id: 'spectator', label: 'Spectator' },
  { id: 'season', label: 'Season' },
  { id: 'apply', label: 'Apply' },
  { id: 'console', label: 'Console' },
];

export default function App() {
  const [darkMode, setDarkMode] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [activeScreen, setActiveScreen] = useState<ProductScreenKey>('entrance');
  const [selectedZoneId, setSelectedZoneId] = useState<VillaZoneId>(VillaZoneId.LIVING_LOUNGE);
  const [showDevStatus, setShowDevStatus] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Public product & core state
  const [publicConfig, setPublicConfig] = useState<PublicBrandWithFlags | null>(null);
  const [healthReport, setHealthReport] = useState<HealthProbeReport | null>(null);
  const [openApiPaths, setOpenApiPaths] = useState<string[]>([]);
  const [publicOverview, setPublicOverview] = useState<PublicVillaOverview | null>(null);
  const [publicSeasons, setPublicSeasons] = useState<SeasonRecord[]>([]);

  // Authenticated Core + Product state
  const [identityData, setIdentityData] = useState<IdentityMePayload | null>(null);
  const [settings, setSettings] = useState<PlatformSettings | null>(null);
  const [usersList, setUsersList] = useState<UserPublicProfile[]>([]);
  const [rbacMatrix, setRbacMatrix] = useState<Record<UserRole, PermissionScope[]> | null>(null);
  const [services, setServices] = useState<ServiceRegistration[]>([]);
  const [auditEvents, setAuditEvents] = useState<AuditEvent[]>([]);
  const [busDispatches, setBusDispatches] = useState<DispatchedEventRecord[]>([]);
  const [eventBusMode, setEventBusMode] = useState<string>('in-memory-non-durable');

  const [loadingPublic, setLoadingPublic] = useState(true);
  const [loadingAuthData, setLoadingAuthData] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);

  // Core Console form states
  const [displayNameInput, setDisplayNameInput] = useState('');
  const [brandNameInput, setBrandNameInput] = useState('');
  const [brandSlugInput, setBrandSlugInput] = useState('');
  const [localeInput, setLocaleInput] = useState<'fa' | 'en'>('fa');
  const [maintenanceInput, setMaintenanceInput] = useState(false);
  const [allowedModulesInput, setAllowedModulesInput] = useState('core');

  const [svcIdInput, setSvcIdInput] = useState('');
  const [svcModuleInput, setSvcModuleInput] = useState('');
  const [svcVersionInput, setSvcVersionInput] = useState('1.0.0');
  const [svcUrlInput, setSvcUrlInput] = useState('');
  const [svcHealthPathInput, setSvcHealthPathInput] = useState('/health');
  const [svcCapsInput, setSvcCapsInput] = useState('health,contracts');

  const [isOffline, setIsOffline] = useState(
    typeof navigator !== 'undefined' ? !navigator.onLine : false,
  );

  useEffect(() => {
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) root.classList.add('dark');
    else root.classList.remove('dark');
  }, [darkMode]);

  const navigateTo = useCallback((screen: ProductScreenKey) => {
    setActiveScreen(screen);
    setMobileMenuOpen(false);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  const loadPublicBootstrap = useCallback(async () => {
    setLoadingPublic(true);
    try {
      const [cfg, health, spec, worldOverview, seasonsList] = await Promise.all([
        coreApiClient.getPublicConfig(),
        coreApiClient.getHealth(),
        coreApiClient.getOpenApiSpec(),
        productApiClient.getPublicWorldOverview(),
        productApiClient.getPublicSeasons(),
      ]);
      setPublicConfig(cfg);
      setHealthReport(health);
      const pathsObj = (spec['paths'] as Record<string, unknown> | undefined) || {};
      setOpenApiPaths(Object.keys(pathsObj));
      setPublicOverview(worldOverview);
      setPublicSeasons(seasonsList);
      document.title = `${cfg.brandName}`;
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to reach Reality Villa API.');
    } finally {
      setLoadingPublic(false);
    }
  }, []);

  const loadAuthenticatedWorkspace = useCallback(async () => {
    setLoadingAuthData(true);
    setErrorMessage(null);
    try {
      const me = await coreApiClient.getIdentityMe();
      setIdentityData(me);
      setDisplayNameInput(me.actor.displayName);

      const hasPermission = (p: PermissionScope) => me.permissions.includes(p);

      const [cfg, matrix, auditRes, seasonsList] = await Promise.all([
        coreApiClient.getPlatformSettings(),
        coreApiClient.getRbacMatrix(),
        coreApiClient.listAuditEvents(),
        productApiClient.listSeasons().catch(() => [] as SeasonRecord[]),
      ]);

      setSettings(cfg);
      setBrandNameInput(cfg.brandName);
      setBrandSlugInput(cfg.brandSlug);
      setLocaleInput(cfg.defaultLocale);
      setMaintenanceInput(cfg.maintenanceMode);
      setAllowedModulesInput(cfg.allowedModuleIds.join(', '));
      setPublicConfig((prev) => ({
        brandName: cfg.brandName,
        brandSlug: cfg.brandSlug,
        environment: cfg.environment,
        apiVersion: cfg.apiVersion,
        firebaseEnabled: prev?.firebaseEnabled ?? firebaseClientEnabled,
        authEnabled: prev?.authEnabled ?? authClientEnabled,
      }));
      if (seasonsList.length > 0) {
        setPublicSeasons(seasonsList);
      }
      document.title = `${cfg.brandName}`;

      setRbacMatrix(matrix);
      setAuditEvents(auditRes.events);
      setEventBusMode(auditRes.eventBusMode);
      setBusDispatches(auditRes.recentBusDispatches);

      if (hasPermission(PermissionScope.IDENTITY_ADMIN_READ)) {
        const users = await coreApiClient.listUsers();
        setUsersList(users);
      } else {
        setUsersList([]);
      }

      if (hasPermission(PermissionScope.SERVICE_REGISTRY_READ)) {
        const svcList = await coreApiClient.listServices();
        setServices(svcList);
      } else {
        setServices([]);
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to load workspace data.');
    } finally {
      setLoadingAuthData(false);
    }
  }, []);

  useEffect(() => {
    void loadPublicBootstrap();
  }, [loadPublicBootstrap]);

  useEffect(() => {
    const unsubscribe = subscribeAuthState((user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (user && authClientEnabled) {
        void loadAuthenticatedWorkspace();
      } else {
        setIdentityData(null);
        setSettings(null);
        setUsersList([]);
        setServices([]);
        setAuditEvents([]);
      }
    });
    return unsubscribe;
  }, [loadAuthenticatedWorkspace]);

  const handleSignIn = async () => {
    setErrorMessage(null);
    setFeedbackMessage(null);
    setActionBusy(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Google Sign-In failed.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleSignOut = async () => {
    setErrorMessage(null);
    setFeedbackMessage(null);
    await logOut();
  };

  const handleSaveDisplayName = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setFeedbackMessage(null);
    setActionBusy(true);
    try {
      await coreApiClient.updateDisplayName(displayNameInput);
      setFeedbackMessage('Display name updated and audited.');
      await loadAuthenticatedWorkspace();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to update display name.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleSavePlatformSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setFeedbackMessage(null);
    setActionBusy(true);
    try {
      const moduleIds = allowedModulesInput
        .split(',')
        .map((m) => m.trim())
        .filter((m) => m.length >= 3);

      const updated = await coreApiClient.updatePlatformSettings({
        brandName: brandNameInput.trim(),
        brandSlug: brandSlugInput.trim().toLowerCase(),
        maintenanceMode: maintenanceInput,
        defaultLocale: localeInput,
        allowedModuleIds: moduleIds.length > 0 ? moduleIds : ['core'],
      });

      setSettings(updated);
      setPublicConfig((prev) => ({
        brandName: updated.brandName,
        brandSlug: updated.brandSlug,
        environment: updated.environment,
        apiVersion: updated.apiVersion,
        firebaseEnabled: prev?.firebaseEnabled ?? firebaseClientEnabled,
        authEnabled: prev?.authEnabled ?? authClientEnabled,
      }));
      document.title = `${updated.brandName}`;
      setFeedbackMessage(`Global configuration saved for "${updated.brandName}".`);
      await loadAuthenticatedWorkspace();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to update global settings.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleAssignRole = async (
    targetUid: string,
    role: UserRole,
    status: AccountStatus,
  ) => {
    setErrorMessage(null);
    setFeedbackMessage(null);
    setActionBusy(true);
    try {
      const updated = await coreApiClient.assignUserRole(targetUid, role, status);
      setFeedbackMessage(`Updated role for ${updated.displayName} to ${updated.role}.`);
      await loadAuthenticatedWorkspace();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to assign user role.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleRegisterService = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setFeedbackMessage(null);
    setActionBusy(true);
    try {
      const capabilities = svcCapsInput
        .split(',')
        .map((c) => c.trim())
        .filter(Boolean);

      const saved = await coreApiClient.registerService({
        serviceId: svcIdInput.trim(),
        moduleName: svcModuleInput.trim(),
        version: svcVersionInput.trim(),
        baseUrl: svcUrlInput.trim(),
        healthPath: svcHealthPathInput.trim(),
        capabilities,
      });
      setFeedbackMessage(`Service "${saved.serviceId}" registered.`);
      setSvcIdInput('');
      setSvcModuleInput('');
      setSvcUrlInput('');
      await loadAuthenticatedWorkspace();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to register service.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleRegisterSelfCore = async () => {
    setErrorMessage(null);
    setFeedbackMessage(null);
    setActionBusy(true);
    try {
      const origin = window.location.origin;
      await coreApiClient.registerService({
        serviceId: 'core-platform',
        moduleName: 'core',
        version: publicConfig?.apiVersion || '1.0.0',
        baseUrl: origin,
        healthPath: '/api/v1/core/health',
        capabilities: ['identity', 'rbac', 'config', 'events', 'registry', 'audit'],
      });
      await coreApiClient.probeService('core-platform');
      setFeedbackMessage('Registered and probed Core Platform self-service.');
      await loadAuthenticatedWorkspace();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to register Core service.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleProbeService = async (serviceId: string) => {
    setErrorMessage(null);
    setFeedbackMessage(null);
    setActionBusy(true);
    try {
      const result = await coreApiClient.probeService(serviceId);
      setFeedbackMessage(
        `Probed "${result.serviceId}": ${result.status} (${result.lastLatencyMs ?? 0}ms).`,
      );
      await loadAuthenticatedWorkspace();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to probe service.');
    } finally {
      setActionBusy(false);
    }
  };

  const brandDisplay = publicConfig?.brandName || 'Reality Villa';
  const brandSlug = publicConfig?.brandSlug || 'reality-villa';

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      {/* Three-Zone Responsive Top Bar */}
      <header className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 py-3 flex items-center justify-between gap-4 sticky top-0 z-30">
        {/* Left: Brand */}
        <a
          href="#entrance"
          onClick={(e) => {
            e.preventDefault();
            navigateTo('entrance');
          }}
          className="text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-slate-50 whitespace-nowrap shrink-0"
        >
          {brandDisplay}
        </a>

        {/* Center: Clean Text Screen Navigation (No Pill Borders) */}
        <nav
          aria-label="Primary sections"
          className="hidden lg:flex items-center gap-5 text-sm font-medium text-slate-600 dark:text-slate-300"
        >
          {TOP_NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => navigateTo(item.id)}
              className={`whitespace-nowrap shrink-0 transition-colors py-1 border-b-2 ${
                activeScreen === item.id
                  ? 'text-slate-900 dark:text-white border-amber-600 dark:border-amber-400 font-semibold'
                  : 'border-transparent hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        {/* Right: Utilities & Auth */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowDevStatus((prev) => !prev)}
            className={`min-h-[38px] px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors inline-flex items-center gap-1.5 whitespace-nowrap ${
              showDevStatus
                ? 'bg-amber-600 text-white border-amber-500'
                : 'text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Activity className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Status</span>
          </button>

          <button
            type="button"
            onClick={() => navigateTo('account')}
            aria-label="User Account & Privacy"
            className={`min-h-[38px] px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors inline-flex items-center gap-1.5 ${
              activeScreen === 'account'
                ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-900 dark:border-slate-100'
                : 'text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <UserCog className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">Account</span>
          </button>

          <button
            type="button"
            onClick={() => setDarkMode((d) => !d)}
            aria-label={darkMode ? 'Switch to light theme' : 'Switch to dark theme'}
            className="min-h-[38px] px-2.5 py-1.5 text-xs text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
          </button>

          {!authClientEnabled ? (
            <span className="min-h-[38px] px-3 py-1.5 text-xs font-medium text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 rounded-lg inline-flex items-center whitespace-nowrap">
              Auth Paused
            </span>
          ) : firebaseUser ? (
            <button
              type="button"
              onClick={handleSignOut}
              disabled={actionBusy}
              className="min-h-[38px] px-3.5 py-1.5 text-xs font-medium text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              Sign out
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSignIn}
              disabled={actionBusy || !authReady}
              className="min-h-[38px] px-3.5 py-1.5 text-xs font-semibold text-white bg-slate-900 dark:bg-slate-100 dark:text-slate-900 rounded-lg hover:bg-slate-800 dark:hover:bg-white whitespace-nowrap disabled:opacity-50"
            >
              Sign in
            </button>
          )}
        </div>
      </header>

      {/* Main Content Container */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-24 lg:pb-10 space-y-6">
        {(!firebaseClientEnabled || !authClientEnabled) && (
          <div
            role="status"
            className="bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 rounded-xl px-4 py-3 text-xs sm:text-sm"
          >
            Firebase &amp; Authentication are temporarily disabled (all Firebase config, rules, and
            auth modules remain intact for re-activation). Public villa views and local server API
            storage are active.
          </div>
        )}

        {isOffline && (
          <div
            role="alert"
            className="bg-amber-50 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-800 text-amber-950 dark:text-amber-200 rounded-xl px-4 py-3 text-xs sm:text-sm"
          >
            Offline mode detected: network connection unavailable. Write actions are disabled until
            connectivity returns.
          </div>
        )}

        {errorMessage && (
          <div
            role="alert"
            className="bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900 text-red-900 dark:text-red-200 rounded-xl px-4 py-3 text-xs sm:text-sm flex items-center justify-between gap-4"
          >
            <span>{errorMessage}</span>
            <button
              type="button"
              onClick={() => setErrorMessage(null)}
              className="text-xs font-medium underline shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        {feedbackMessage && (
          <div
            role="status"
            className="bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-900 text-emerald-900 dark:text-emerald-200 rounded-xl px-4 py-3 text-xs sm:text-sm flex items-center justify-between gap-4"
          >
            <span>{feedbackMessage}</span>
            <button
              type="button"
              onClick={() => setFeedbackMessage(null)}
              className="text-xs font-medium underline shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        {showDevStatus && <DevelopmentStatusPanel onClose={() => setShowDevStatus(false)} />}

        {activeScreen === 'entrance' && (
          <MainEntranceView
            brandName={brandDisplay}
            isSignedIn={Boolean(firebaseUser)}
            authEnabled={authClientEnabled}
            userRole={identityData?.actor.role}
            publicOverview={publicOverview}
            publicSeasons={publicSeasons}
            onNavigate={navigateTo}
            onSignIn={() => void handleSignIn()}
          />
        )}

        {activeScreen === 'world' && (
          <VillaWorldView
            overview={publicOverview}
            selectedZoneId={selectedZoneId}
            onSelectZone={setSelectedZoneId}
            onNavigate={navigateTo}
          />
        )}

        {activeScreen === 'participant' && (
          <ParticipantExperienceView
            isSignedIn={Boolean(firebaseUser)}
            authEnabled={authClientEnabled}
            identityData={identityData}
            zones={publicOverview?.zones ?? []}
            seasons={publicSeasons}
            onSignIn={() => void handleSignIn()}
            onNavigate={navigateTo}
            onStatusMessage={(msg) => setFeedbackMessage(msg)}
            onErrorMessage={(msg) => setErrorMessage(msg)}
          />
        )}

        {activeScreen === 'spectator' && (
          <SpectatorExperienceView
            isSignedIn={Boolean(firebaseUser)}
            authEnabled={authClientEnabled}
            overview={publicOverview}
            selectedZoneId={selectedZoneId}
            onSelectZone={setSelectedZoneId}
            onSignIn={() => void handleSignIn()}
            onNavigate={navigateTo}
            onErrorMessage={(msg) => setErrorMessage(msg)}
          />
        )}

        {activeScreen === 'season' && (
          <SeasonManagementView
            isSignedIn={Boolean(firebaseUser)}
            authEnabled={authClientEnabled}
            identityData={identityData}
            publicSeasons={publicSeasons}
            onSeasonsUpdated={setPublicSeasons}
            onSignIn={() => void handleSignIn()}
            onNavigate={navigateTo}
            onStatusMessage={(msg) => setFeedbackMessage(msg)}
            onErrorMessage={(msg) => setErrorMessage(msg)}
          />
        )}

        {activeScreen === 'apply' && (
          <RegistrationAdmissionView
            isSignedIn={Boolean(firebaseUser)}
            authEnabled={authClientEnabled}
            identityData={identityData}
            seasons={publicSeasons}
            onSignIn={() => void handleSignIn()}
            onStatusMessage={(msg) => setFeedbackMessage(msg)}
            onErrorMessage={(msg) => setErrorMessage(msg)}
          />
        )}

        {activeScreen === 'account' && (
          <UserAccountView
            isSignedIn={Boolean(firebaseUser)}
            authEnabled={authClientEnabled}
            identityData={identityData}
            onSignIn={() => void handleSignIn()}
            onRefreshIdentity={loadAuthenticatedWorkspace}
            onStatusMessage={(msg) => setFeedbackMessage(msg)}
            onErrorMessage={(msg) => setErrorMessage(msg)}
          />
        )}

        {activeScreen === 'console' && (
          <CoreOperationsConsole
            brandDisplay={brandDisplay}
            brandSlug={brandSlug}
            isSignedIn={Boolean(firebaseUser)}
            authEnabled={authClientEnabled}
            loadingPublic={loadingPublic}
            loadingAuthData={loadingAuthData}
            actionBusy={actionBusy}
            publicConfig={publicConfig}
            healthReport={healthReport}
            openApiPaths={openApiPaths}
            identityData={identityData}
            settings={settings}
            usersList={usersList}
            rbacMatrix={rbacMatrix}
            services={services}
            auditEvents={auditEvents}
            busDispatches={busDispatches}
            eventBusMode={eventBusMode}
            displayNameInput={displayNameInput}
            setDisplayNameInput={setDisplayNameInput}
            brandNameInput={brandNameInput}
            setBrandNameInput={setBrandNameInput}
            brandSlugInput={brandSlugInput}
            setBrandSlugInput={setBrandSlugInput}
            localeInput={localeInput}
            setLocaleInput={setLocaleInput}
            maintenanceInput={maintenanceInput}
            setMaintenanceInput={setMaintenanceInput}
            allowedModulesInput={allowedModulesInput}
            setAllowedModulesInput={setAllowedModulesInput}
            svcIdInput={svcIdInput}
            setSvcIdInput={setSvcIdInput}
            svcModuleInput={svcModuleInput}
            setSvcModuleInput={setSvcModuleInput}
            svcVersionInput={svcVersionInput}
            setSvcVersionInput={setSvcVersionInput}
            svcUrlInput={svcUrlInput}
            setSvcUrlInput={setSvcUrlInput}
            svcHealthPathInput={svcHealthPathInput}
            setSvcHealthPathInput={setSvcHealthPathInput}
            svcCapsInput={svcCapsInput}
            setSvcCapsInput={setSvcCapsInput}
            onSignIn={() => void handleSignIn()}
            onRefreshHealth={() => {
              void loadPublicBootstrap();
              if (firebaseUser && authClientEnabled) void loadAuthenticatedWorkspace();
            }}
            onSaveDisplayName={(e) => void handleSaveDisplayName(e)}
            onSavePlatformSettings={(e) => void handleSavePlatformSettings(e)}
            onAssignRole={(uid, role, status) => void handleAssignRole(uid, role, status)}
            onRegisterService={(e) => void handleRegisterService(e)}
            onRegisterSelfCore={() => void handleRegisterSelfCore()}
            onProbeService={(svcId) => void handleProbeService(svcId)}
          />
        )}
      </main>

      {/* Mobile "More" Drawer Sheet */}
      {mobileMenuOpen && (
        <div className="lg:hidden fixed inset-x-0 bottom-16 z-40 mx-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl p-3 shadow-xl space-y-1.5">
          <div className="flex items-center justify-between px-2 py-1 text-xs font-mono text-slate-500">
            <span>All Platform Screens</span>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close mobile menu"
              className="p-1"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                { id: 'season', label: 'Season & Voting', icon: Calendar },
                { id: 'apply', label: 'Apply / Admission', icon: UserCheck },
                { id: 'account', label: 'Account & Privacy', icon: UserCog },
                { id: 'console', label: 'Core Console', icon: Activity },
              ] as const
            ).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => navigateTo(id)}
                className={`min-h-[44px] px-3 py-2 text-xs font-medium rounded-xl border flex items-center gap-2 ${
                  activeScreen === id
                    ? 'bg-amber-600 text-white border-amber-500'
                    : 'bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-800'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{label}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Mobile Android Thumb-Reach Bottom Bar (<= 15% Viewport Height, >= 44px Hitboxes) */}
      <nav
        aria-label="Mobile quick navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 grid grid-cols-5 px-1 py-1"
      >
        {(
          [
            { id: 'entrance', label: 'Entrance', icon: Home },
            { id: 'world', label: 'World', icon: Compass },
            { id: 'participant', label: 'Villa', icon: UserCheck },
            { id: 'spectator', label: 'Watch', icon: Eye },
          ] as const
        ).map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => navigateTo(id)}
            className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium rounded-lg ${
              activeScreen === id
                ? 'text-amber-600 dark:text-amber-400 font-semibold'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Icon className="w-4 h-4" />
            <span>{label}</span>
          </button>
        ))}

        <button
          type="button"
          onClick={() => setMobileMenuOpen((prev) => !prev)}
          className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium rounded-lg ${
            mobileMenuOpen ||
            activeScreen === 'season' ||
            activeScreen === 'apply' ||
            activeScreen === 'account' ||
            activeScreen === 'console'
              ? 'text-amber-600 dark:text-amber-400 font-semibold'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          <Menu className="w-4 h-4" />
          <span>More</span>
        </button>
      </nav>
    </div>
  );
}
