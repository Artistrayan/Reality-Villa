import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  Activity,
  FileCode2,
  KeyRound,
  RefreshCw,
  Server,
  Settings,
  ShieldCheck,
  Users,
} from 'lucide-react';
import type { PublicBrandConfig } from '../core/src/config/platform-config.ts';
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
import { coreApiClient, type IdentityMePayload } from './lib/core-api-client.ts';
import { auth, logOut, signInWithGoogle } from './lib/firebase.ts';

type ConsoleSection = 'overview' | 'config' | 'identity' | 'services' | 'audit';

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [activeSection, setActiveSection] = useState<ConsoleSection>('overview');

  const [publicConfig, setPublicConfig] = useState<PublicBrandConfig | null>(null);
  const [healthReport, setHealthReport] = useState<HealthProbeReport | null>(null);
  const [openApiPaths, setOpenApiPaths] = useState<string[]>([]);

  const [identityData, setIdentityData] = useState<IdentityMePayload | null>(null);
  const [settings, setSettings] = useState<PlatformSettings | null>(null);
  const [usersList, setUsersList] = useState<UserPublicProfile[]>([]);
  const [rbacMatrix, setRbacMatrix] = useState<Record<UserRole, PermissionScope[]> | null>(null);
  const [services, setServices] = useState<ServiceRegistration[]>([]);
  const [auditEvents, setAuditEvents] = useState<AuditEvent[]>([]);
  const [busDispatches, setBusDispatches] = useState<DispatchedEventRecord[]>([]);

  const [loadingPublic, setLoadingPublic] = useState(true);
  const [loadingAuthData, setLoadingAuthData] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);

  // Editable form states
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

  const loadPublicBootstrap = useCallback(async () => {
    setLoadingPublic(true);
    try {
      const [cfg, health, spec] = await Promise.all([
        coreApiClient.getPublicConfig(),
        coreApiClient.getHealth(),
        coreApiClient.getOpenApiSpec(),
      ]);
      setPublicConfig(cfg);
      setHealthReport(health);
      const pathsObj = (spec['paths'] as Record<string, unknown> | undefined) || {};
      setOpenApiPaths(Object.keys(pathsObj));
      document.title = `${cfg.brandName} — Core Platform`;
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to reach Core Platform API.');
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

      const [cfg, matrix, auditRes] = await Promise.all([
        coreApiClient.getPlatformSettings(),
        coreApiClient.getRbacMatrix(),
        coreApiClient.listAuditEvents(),
      ]);

      setSettings(cfg);
      setBrandNameInput(cfg.brandName);
      setBrandSlugInput(cfg.brandSlug);
      setLocaleInput(cfg.defaultLocale);
      setMaintenanceInput(cfg.maintenanceMode);
      setAllowedModulesInput(cfg.allowedModuleIds.join(', '));
      setPublicConfig({
        brandName: cfg.brandName,
        brandSlug: cfg.brandSlug,
        environment: cfg.environment,
        apiVersion: cfg.apiVersion,
      });
      document.title = `${cfg.brandName} — Core Platform`;

      setRbacMatrix(matrix);
      setAuditEvents(auditRes.events);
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
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (user) {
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
      setPublicConfig({
        brandName: updated.brandName,
        brandSlug: updated.brandSlug,
        environment: updated.environment,
        apiVersion: updated.apiVersion,
      });
      document.title = `${updated.brandName} — Core Platform`;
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
  const canWriteConfig = Boolean(
    identityData?.permissions.includes(PermissionScope.PLATFORM_CONFIG_WRITE),
  );
  const canAssignRoles = Boolean(
    identityData?.permissions.includes(PermissionScope.IDENTITY_ROLE_ASSIGN),
  );
  const canWriteServices = Boolean(
    identityData?.permissions.includes(PermissionScope.SERVICE_REGISTRY_WRITE),
  );
  const canProbeServices = Boolean(
    identityData?.permissions.includes(PermissionScope.SERVICE_HEALTH_PROBE),
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Three-Zone Top Bar Contract */}
      <header className="bg-white border-b border-slate-200 px-6 py-3.5 flex items-center justify-between gap-8 sticky top-0 z-20">
        <a
          href="#overview"
          onClick={(e) => {
            e.preventDefault();
            setActiveSection('overview');
          }}
          className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
        >
          {brandDisplay}
        </a>

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
          {(
            [
              ['overview', 'Overview'],
              ['config', 'Config'],
              ['identity', 'Identity'],
              ['services', 'Services'],
              ['audit', 'Audit'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveSection(id)}
              className={`whitespace-nowrap shrink-0 transition-colors py-1 border-b-2 ${
                activeSection === id
                  ? 'text-slate-900 border-slate-900'
                  : 'border-transparent hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          {firebaseUser ? (
            <button
              type="button"
              onClick={handleSignOut}
              disabled={actionBusy}
              className="px-4 py-2 text-xs font-medium text-slate-900 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              Sign out
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSignIn}
              disabled={actionBusy || !authReady}
              className="px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              Sign in with Google
            </button>
          )}
        </div>
      </header>

      <div className="flex-1 flex flex-col md:flex-row max-w-[1440px] w-full mx-auto">
        {/* Sidebar Navigation */}
        <aside className="w-full md:w-64 bg-white border-b md:border-b-0 md:border-r border-slate-200 p-4 flex flex-col gap-1 shrink-0">
          <div className="px-3 py-2 text-xs font-medium text-slate-500">Core Platform v1</div>
          {(
            [
              { id: 'overview', label: 'Overview & Health', icon: Activity },
              { id: 'config', label: 'Brand & Global Config', icon: Settings },
              { id: 'identity', label: 'Identity & RBAC', icon: Users },
              { id: 'services', label: 'Service Registry', icon: Server },
              { id: 'audit', label: 'Audit & Contracts', icon: FileCode2 },
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveSection(id)}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors text-left ${
                activeSection === id
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{label}</span>
            </button>
          ))}

          <div className="mt-auto pt-6 border-t border-slate-200 px-3 space-y-1.5 text-xs text-slate-500">
            <div>
              Environment:{' '}
              <span className="font-mono text-slate-800">
                {publicConfig?.environment ?? 'development'}
              </span>
            </div>
            <div>
              API Version:{' '}
              <span className="font-mono text-slate-800">
                {publicConfig?.apiVersion ?? '1.0.0'}
              </span>
            </div>
            <div>
              Slug:{' '}
              <span className="font-mono text-slate-800">
                {publicConfig?.brandSlug ?? 'reality-villa'}
              </span>
            </div>
          </div>
        </aside>

        {/* Main Workspace */}
        <main className="flex-1 p-6 md:p-8 space-y-6 min-w-0">
          {errorMessage && (
            <div
              role="alert"
              className="bg-red-50 border border-red-200 text-red-900 rounded-lg px-4 py-3 text-sm flex items-center justify-between gap-4"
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
              className="bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-lg px-4 py-3 text-sm flex items-center justify-between gap-4"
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

          {/* Unauthenticated Gate */}
          {!firebaseUser && (
            <section className="bg-white border border-slate-200 rounded-xl p-6 md:p-8 space-y-6">
              <div className="max-w-2xl space-y-2">
                <h1 className="text-2xl font-bold tracking-tight text-slate-900 text-balance">
                  {brandDisplay} Core Platform Console
                </h1>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Stage 1 authoritative platform foundation providing verified Firebase identity,
                  role-based access control, replaceable brand configuration, SSRF-hardened service
                  registry, immutable audit logging, and versioned module contracts.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={handleSignIn}
                  disabled={actionBusy || !authReady}
                  className="px-5 py-2.5 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors disabled:opacity-50"
                >
                  Sign in with Google to Manage Core
                </button>
                <button
                  type="button"
                  onClick={() => void loadPublicBootstrap()}
                  disabled={loadingPublic}
                  className="px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 transition-colors inline-flex items-center gap-2"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>Refresh Health</span>
                </button>
              </div>
            </section>
          )}

          {/* Section: Overview & Health */}
          {activeSection === 'overview' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-xl font-semibold text-slate-900">
                    Platform Readiness & Identity Status
                  </h2>
                  <p className="text-sm text-slate-600">
                    Live backend runtime probes and verified session attributes.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    void loadPublicBootstrap();
                    if (firebaseUser) void loadAuthenticatedWorkspace();
                  }}
                  disabled={loadingPublic || loadingAuthData}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 transition-colors inline-flex items-center gap-2"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Run Health Check</span>
                </button>
              </div>

              {/* KPI Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
                  <div className="text-xs text-slate-500">System Health</div>
                  <div className="text-lg font-semibold text-slate-900 capitalize">
                    {healthReport ? healthReport.status : 'Checking...'}
                  </div>
                  <div className="text-xs font-mono text-slate-500">
                    Uptime {healthReport?.uptimeSeconds ?? 0}s
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
                  <div className="text-xs text-slate-500">Configurable Brand</div>
                  <div className="text-lg font-semibold text-slate-900 truncate">
                    {brandDisplay}
                  </div>
                  <div className="text-xs font-mono text-slate-500">
                    {publicConfig?.brandSlug ?? 'reality-villa'}
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
                  <div className="text-xs text-slate-500">Active Role</div>
                  <div className="text-lg font-semibold text-slate-900 font-mono">
                    {identityData?.actor.role ?? 'Unauthenticated'}
                  </div>
                  <div className="text-xs text-slate-500">
                    {identityData ? `${identityData.permissions.length} permissions` : 'Sign in required'}
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
                  <div className="text-xs text-slate-500">Registered Services</div>
                  <div className="text-lg font-semibold text-slate-900 font-mono">
                    {firebaseUser ? services.length : '—'}
                  </div>
                  <div className="text-xs font-mono text-slate-500">
                    {openApiPaths.length} v1 endpoints
                  </div>
                </div>
              </div>

              {/* Dependency Health Checks Table */}
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-900">Dependency Readiness Probes</h3>
                  <span className="text-xs font-mono text-slate-500">
                    {healthReport?.timestamp ?? ''}
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                      <tr>
                        <th className="px-5 py-3 font-medium">Check ID</th>
                        <th className="px-5 py-3 font-medium">Status</th>
                        <th className="px-5 py-3 font-medium text-right">Latency</th>
                        <th className="px-5 py-3 font-medium">Diagnostic</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {(healthReport?.checks ?? []).map((chk) => (
                        <tr key={chk.id} className="hover:bg-slate-50">
                          <td className="px-5 py-3 font-mono text-xs text-slate-900">{chk.id}</td>
                          <td className="px-5 py-3">
                            <span
                              className={`text-xs font-medium ${
                                chk.status === 'pass' ? 'text-emerald-700' : 'text-red-700'
                              }`}
                            >
                              {chk.status === 'pass' ? 'Pass — Nominal' : 'Fail — Degraded'}
                            </span>
                          </td>
                          <td className="px-5 py-3 font-mono text-xs text-slate-700 text-right">
                            {chk.latencyMs}ms
                          </td>
                          <td className="px-5 py-3 text-xs text-slate-600">{chk.message}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Authenticated Self Profile Editor */}
              {identityData && (
                <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <h3 className="text-base font-semibold text-slate-900">
                        Verified Operator Profile
                      </h3>
                      <p className="text-xs text-slate-500 font-mono">
                        UID: {identityData.actor.uid} · Email: {identityData.actor.email}
                      </p>
                    </div>
                  </div>
                  <form onSubmit={handleSaveDisplayName} className="flex flex-wrap items-end gap-4">
                    <div className="flex-1 min-w-[240px] space-y-1.5">
                      <label htmlFor="displayName" className="block text-xs font-medium text-slate-700">
                        Display Name
                      </label>
                      <input
                        id="displayName"
                        type="text"
                        value={displayNameInput}
                        onChange={(e) => setDisplayNameInput(e.target.value)}
                        maxLength={80}
                        required
                        className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={actionBusy}
                      className="px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors disabled:opacity-50"
                    >
                      Save Display Name
                    </button>
                  </form>
                </div>
              )}
            </div>
          )}

          {/* Section: Brand & Global Config */}
          {activeSection === 'config' && (
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
              <div>
                <h2 className="text-xl font-semibold text-slate-900">
                  Global Platform Configuration
                </h2>
                <p className="text-sm text-slate-600">
                  Replace the temporary project name across Core APIs and clients without source
                  code refactoring.
                </p>
              </div>

              {!firebaseUser ? (
                <p className="text-sm text-slate-600">
                  Sign in with an administrator account to inspect and modify persisted global settings.
                </p>
              ) : (
                <form onSubmit={handleSavePlatformSettings} className="space-y-5 max-w-2xl">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label htmlFor="brandName" className="block text-xs font-medium text-slate-700">
                        Platform Brand Name
                      </label>
                      <input
                        id="brandName"
                        type="text"
                        value={brandNameInput}
                        onChange={(e) => setBrandNameInput(e.target.value)}
                        minLength={2}
                        maxLength={80}
                        disabled={!canWriteConfig || actionBusy}
                        required
                        className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900 disabled:bg-slate-100"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label htmlFor="brandSlug" className="block text-xs font-medium text-slate-700">
                        Brand Slug (URL-safe)
                      </label>
                      <input
                        id="brandSlug"
                        type="text"
                        value={brandSlugInput}
                        onChange={(e) => setBrandSlugInput(e.target.value)}
                        minLength={2}
                        maxLength={64}
                        pattern="^[a-z0-9]+(-[a-z0-9]+)*$"
                        disabled={!canWriteConfig || actionBusy}
                        required
                        className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900 disabled:bg-slate-100"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label htmlFor="defaultLocale" className="block text-xs font-medium text-slate-700">
                        Default Locale
                      </label>
                      <select
                        id="defaultLocale"
                        value={localeInput}
                        onChange={(e) => setLocaleInput(e.target.value as 'fa' | 'en')}
                        disabled={!canWriteConfig || actionBusy}
                        className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900 disabled:bg-slate-100"
                      >
                        <option value="fa">Persian (fa)</option>
                        <option value="en">English (en)</option>
                      </select>
                    </div>
                    <div className="space-y-1.5">
                      <label htmlFor="allowedModules" className="block text-xs font-medium text-slate-700">
                        Enabled Module IDs (comma-separated)
                      </label>
                      <input
                        id="allowedModules"
                        type="text"
                        value={allowedModulesInput}
                        onChange={(e) => setAllowedModulesInput(e.target.value)}
                        disabled={!canWriteConfig || actionBusy}
                        className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900 disabled:bg-slate-100"
                      />
                    </div>
                  </div>

                  <label className="flex items-center gap-3 text-sm text-slate-700">
                    <input
                      type="checkbox"
                      checked={maintenanceInput}
                      onChange={(e) => setMaintenanceInput(e.target.checked)}
                      disabled={!canWriteConfig || actionBusy}
                      className="h-4 w-4 rounded border-slate-300 text-slate-900"
                    />
                    <span>Enable Platform Maintenance Mode</span>
                  </label>

                  {settings && (
                    <div className="text-xs font-mono text-slate-500">
                      Last updated by {settings.updatedBy} · {settings.updatedAt || 'Initial'}
                    </div>
                  )}

                  {canWriteConfig ? (
                    <button
                      type="submit"
                      disabled={actionBusy}
                      className="px-5 py-2.5 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors disabled:opacity-50"
                    >
                      Save Global Configuration
                    </button>
                  ) : (
                    <div className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                      Read-only view: role &quot;{identityData?.actor.role}&quot; lacks{' '}
                      <span className="font-mono">platform:config:write</span>.
                    </div>
                  )}
                </form>
              )}
            </div>
          )}

          {/* Section: Identity & RBAC */}
          {activeSection === 'identity' && (
            <div className="space-y-6">
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">
                      Registered Identity Directory
                    </h2>
                    <p className="text-xs text-slate-500">
                      Non-PII operational records (`users_public`). Email PII remains isolated in `users_private`.
                    </p>
                  </div>
                </div>

                {!firebaseUser ? (
                  <div className="p-6 text-sm text-slate-600">Sign in to inspect identity records.</div>
                ) : usersList.length === 0 ? (
                  <div className="p-6 text-sm text-slate-600">
                    No directory records visible for your current permission level.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                      <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                        <tr>
                          <th className="px-5 py-3 font-medium">UID</th>
                          <th className="px-5 py-3 font-medium">Display Name</th>
                          <th className="px-5 py-3 font-medium">Role</th>
                          <th className="px-5 py-3 font-medium">Status</th>
                          <th className="px-5 py-3 font-medium text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {usersList.map((u) => (
                          <tr key={u.uid} className="hover:bg-slate-50">
                            <td className="px-5 py-3 font-mono text-xs text-slate-600">{u.uid}</td>
                            <td className="px-5 py-3 font-medium text-slate-900">{u.displayName}</td>
                            <td className="px-5 py-3 font-mono text-xs text-slate-800">{u.role}</td>
                            <td className="px-5 py-3 text-xs text-slate-700">{u.status}</td>
                            <td className="px-5 py-3 text-right">
                              {canAssignRoles && u.uid !== identityData?.actor.uid ? (
                                <select
                                  aria-label={`Assign role for ${u.displayName}`}
                                  value={u.role}
                                  disabled={actionBusy}
                                  onChange={(e) =>
                                    void handleAssignRole(
                                      u.uid,
                                      e.target.value as UserRole,
                                      u.status,
                                    )
                                  }
                                  className="px-2.5 py-1 text-xs font-mono bg-white border border-slate-300 rounded-md"
                                >
                                  {Object.values(UserRole).map((roleVal) => (
                                    <option key={roleVal} value={roleVal}>
                                      {roleVal}
                                    </option>
                                  ))}
                                </select>
                              ) : (
                                <span className="text-xs text-slate-400">
                                  {u.uid === identityData?.actor.uid ? 'Self' : 'Locked'}
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {rbacMatrix && (
                <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-slate-700" />
                    <h3 className="text-base font-semibold text-slate-900">
                      Authoritative RBAC Permission Matrix
                    </h3>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {Object.entries(rbacMatrix).map(([role, scopes]) => (
                      <div key={role} className="border border-slate-200 rounded-lg p-4 space-y-2">
                        <div className="text-sm font-semibold font-mono text-slate-900">{role}</div>
                        <ul className="space-y-1 text-xs font-mono text-slate-600">
                          {scopes.map((s) => (
                            <li key={s}>{s}</li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Section: Service Registry */}
          {activeSection === 'services' && (
            <div className="space-y-6">
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">
                      Modular Service Registry
                    </h2>
                    <p className="text-xs text-slate-500">
                      Persisted module endpoints with SSRF validation and live health probing.
                    </p>
                  </div>
                  {canWriteServices && (
                    <button
                      type="button"
                      onClick={() => void handleRegisterSelfCore()}
                      disabled={actionBusy}
                      className="px-3.5 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors"
                    >
                      Register & Probe Core Self
                    </button>
                  )}
                </div>

                {!firebaseUser ? (
                  <div className="p-6 text-sm text-slate-600">Sign in to inspect service registry.</div>
                ) : services.length === 0 ? (
                  <div className="p-6 text-sm text-slate-600">
                    No services registered yet. Register Core Platform or a new module endpoint below.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                      <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                        <tr>
                          <th className="px-5 py-3 font-medium">Service ID</th>
                          <th className="px-5 py-3 font-medium">Module / Version</th>
                          <th className="px-5 py-3 font-medium">Endpoint</th>
                          <th className="px-5 py-3 font-medium">Status</th>
                          <th className="px-5 py-3 font-medium text-right">Latency</th>
                          <th className="px-5 py-3 font-medium text-right">Probe</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {services.map((svc) => (
                          <tr key={svc.serviceId} className="hover:bg-slate-50">
                            <td className="px-5 py-3 font-mono text-xs text-slate-900">
                              {svc.serviceId}
                            </td>
                            <td className="px-5 py-3 text-xs text-slate-700">
                              {svc.moduleName} · <span className="font-mono">v{svc.version}</span>
                            </td>
                            <td className="px-5 py-3 font-mono text-xs text-slate-600 truncate max-w-[260px]">
                              {svc.baseUrl}
                              {svc.healthPath}
                            </td>
                            <td className="px-5 py-3 text-xs font-medium">
                              <span
                                className={
                                  svc.status === 'healthy'
                                    ? 'text-emerald-700'
                                    : svc.status === 'unreachable'
                                      ? 'text-red-700'
                                      : 'text-amber-700'
                                }
                              >
                                {svc.status}
                              </span>
                            </td>
                            <td className="px-5 py-3 font-mono text-xs text-right text-slate-700">
                              {svc.lastLatencyMs !== null && svc.lastLatencyMs !== undefined
                                ? `${svc.lastLatencyMs}ms`
                                : '—'}
                            </td>
                            <td className="px-5 py-3 text-right">
                              {canProbeServices && (
                                <button
                                  type="button"
                                  onClick={() => void handleProbeService(svc.serviceId)}
                                  disabled={actionBusy}
                                  className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-100"
                                >
                                  Probe
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {canWriteServices && (
                <form
                  onSubmit={handleRegisterService}
                  className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 max-w-3xl"
                >
                  <h3 className="text-base font-semibold text-slate-900">
                    Register Module Endpoint
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="space-y-1.5">
                      <label htmlFor="svcId" className="block text-xs font-medium text-slate-700">
                        Service ID
                      </label>
                      <input
                        id="svcId"
                        type="text"
                        placeholder="villa-world-svc"
                        value={svcIdInput}
                        onChange={(e) => setSvcIdInput(e.target.value)}
                        pattern="^[a-zA-Z0-9_-]{3,128}$"
                        required
                        className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label htmlFor="svcModule" className="block text-xs font-medium text-slate-700">
                        Module Name
                      </label>
                      <input
                        id="svcModule"
                        type="text"
                        placeholder="villa-world"
                        value={svcModuleInput}
                        onChange={(e) => setSvcModuleInput(e.target.value)}
                        required
                        className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label htmlFor="svcVersion" className="block text-xs font-medium text-slate-700">
                        Semver
                      </label>
                      <input
                        id="svcVersion"
                        type="text"
                        value={svcVersionInput}
                        onChange={(e) => setSvcVersionInput(e.target.value)}
                        required
                        className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label htmlFor="svcBaseUrl" className="block text-xs font-medium text-slate-700">
                        Public Base URL (HTTPS)
                      </label>
                      <input
                        id="svcBaseUrl"
                        type="url"
                        placeholder="https://module.example.com"
                        value={svcUrlInput}
                        onChange={(e) => setSvcUrlInput(e.target.value)}
                        required
                        className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label htmlFor="svcHealth" className="block text-xs font-medium text-slate-700">
                        Health Path
                      </label>
                      <input
                        id="svcHealth"
                        type="text"
                        value={svcHealthPathInput}
                        onChange={(e) => setSvcHealthPathInput(e.target.value)}
                        required
                        className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="svcCaps" className="block text-xs font-medium text-slate-700">
                      Capabilities (comma-separated)
                    </label>
                    <input
                      id="svcCaps"
                      type="text"
                      value={svcCapsInput}
                      onChange={(e) => setSvcCapsInput(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={actionBusy}
                    className="px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors disabled:opacity-50"
                  >
                    Register Service
                  </button>
                </form>
              )}
            </div>
          )}

          {/* Section: Audit & Contracts */}
          {activeSection === 'audit' && (
            <div className="space-y-6">
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200">
                  <h2 className="text-base font-semibold text-slate-900">
                    Immutable System Audit Log
                  </h2>
                  <p className="text-xs text-slate-500">
                    Persisted `audit_events` collection enforced by server-timestamp immutability rules.
                  </p>
                </div>

                {!firebaseUser ? (
                  <div className="p-6 text-sm text-slate-600">Sign in to inspect audit events.</div>
                ) : auditEvents.length === 0 ? (
                  <div className="p-6 text-sm text-slate-600">No audit events recorded yet.</div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                      <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                        <tr>
                          <th className="px-5 py-3 font-medium">Timestamp</th>
                          <th className="px-5 py-3 font-medium">Action</th>
                          <th className="px-5 py-3 font-medium">Actor</th>
                          <th className="px-5 py-3 font-medium">Outcome</th>
                          <th className="px-5 py-3 font-medium">Summary</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {auditEvents.map((evt) => (
                          <tr key={evt.eventId} className="hover:bg-slate-50">
                            <td className="px-5 py-3 font-mono text-xs text-slate-500 whitespace-nowrap">
                              {evt.createdAt || '—'}
                            </td>
                            <td className="px-5 py-3 font-mono text-xs text-slate-900">
                              {evt.module}.{evt.action}
                            </td>
                            <td className="px-5 py-3 font-mono text-xs text-slate-600">
                              {evt.actorRole}
                            </td>
                            <td className="px-5 py-3 text-xs font-medium text-slate-800">
                              {evt.outcome}
                            </td>
                            <td className="px-5 py-3 text-xs text-slate-700">{evt.summary}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
                  <div className="flex items-center gap-2">
                    <KeyRound className="w-4 h-4 text-slate-700" />
                    <h3 className="text-base font-semibold text-slate-900">
                      OpenAPI v1 Contract Endpoints
                    </h3>
                  </div>
                  <p className="text-xs text-slate-500">
                    Served live at <span className="font-mono">/api/v1/core/openapi.json</span>
                  </p>
                  <ul className="space-y-1.5 text-xs font-mono text-slate-700">
                    {openApiPaths.map((p) => (
                      <li key={p} className="py-1 border-b border-slate-100 last:border-b-0">
                        /api/v1/core{p}
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
                  <h3 className="text-base font-semibold text-slate-900">
                    Recent Event Bus Dispatches
                  </h3>
                  {busDispatches.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      No in-process events dispatched in the current server lifecycle yet.
                    </p>
                  ) : (
                    <ul className="space-y-2 text-xs">
                      {busDispatches.map((d, idx) => (
                        <li
                          key={`${d.correlationId}-${idx}`}
                          className="py-1.5 border-b border-slate-100 last:border-b-0 flex items-center justify-between gap-4"
                        >
                          <span className="font-mono text-slate-900">{d.event}</span>
                          <span className="font-mono text-slate-500">{d.dispatchedAt}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
