import { useState } from 'react';
import {
  Activity,
  FileCode2,
  KeyRound,
  LayoutGrid,
  RefreshCw,
  Server,
  Settings,
  ShieldCheck,
  Users,
} from 'lucide-react';
import type { PublicBrandConfig } from '../../../core/src/config/platform-config.ts';
import type { DispatchedEventRecord } from '../../../core/src/events/event-bus.ts';
import {
  AccountStatus,
  PermissionScope,
  UserRole,
  type AuditEvent,
  type HealthProbeReport,
  type PlatformSettings,
  type ServiceRegistration,
  type UserPublicProfile,
} from '../../../shared/types/core.ts';
import type { IdentityMePayload } from '../../lib/core-api-client.ts';
import { ProductShowcase } from '../ds/ProductShowcase.tsx';

export type ConsoleTabId = 'overview' | 'config' | 'identity' | 'services' | 'audit' | 'design';

export function CoreOperationsConsole({
  brandDisplay,
  brandSlug,
  isSignedIn,
  loadingPublic,
  loadingAuthData,
  actionBusy,
  publicConfig,
  healthReport,
  openApiPaths,
  identityData,
  settings,
  usersList,
  rbacMatrix,
  services,
  auditEvents,
  busDispatches,
  eventBusMode,
  displayNameInput,
  setDisplayNameInput,
  brandNameInput,
  setBrandNameInput,
  brandSlugInput,
  setBrandSlugInput,
  localeInput,
  setLocaleInput,
  maintenanceInput,
  setMaintenanceInput,
  allowedModulesInput,
  setAllowedModulesInput,
  svcIdInput,
  setSvcIdInput,
  svcModuleInput,
  setSvcModuleInput,
  svcVersionInput,
  setSvcVersionInput,
  svcUrlInput,
  setSvcUrlInput,
  svcHealthPathInput,
  setSvcHealthPathInput,
  svcCapsInput,
  setSvcCapsInput,
  onSignIn,
  onRefreshHealth,
  onSaveDisplayName,
  onSavePlatformSettings,
  onAssignRole,
  onRegisterService,
  onRegisterSelfCore,
  onProbeService,
  authEnabled = true,
}: {
  brandDisplay: string;
  brandSlug: string;
  isSignedIn: boolean;
  authEnabled?: boolean;
  loadingPublic: boolean;
  loadingAuthData: boolean;
  actionBusy: boolean;
  publicConfig: PublicBrandConfig | null;
  healthReport: HealthProbeReport | null;
  openApiPaths: string[];
  identityData: IdentityMePayload | null;
  settings: PlatformSettings | null;
  usersList: UserPublicProfile[];
  rbacMatrix: Record<UserRole, PermissionScope[]> | null;
  services: ServiceRegistration[];
  auditEvents: AuditEvent[];
  busDispatches: DispatchedEventRecord[];
  eventBusMode: string;
  displayNameInput: string;
  setDisplayNameInput: (v: string) => void;
  brandNameInput: string;
  setBrandNameInput: (v: string) => void;
  brandSlugInput: string;
  setBrandSlugInput: (v: string) => void;
  localeInput: 'fa' | 'en';
  setLocaleInput: (v: 'fa' | 'en') => void;
  maintenanceInput: boolean;
  setMaintenanceInput: (v: boolean) => void;
  allowedModulesInput: string;
  setAllowedModulesInput: (v: string) => void;
  svcIdInput: string;
  setSvcIdInput: (v: string) => void;
  svcModuleInput: string;
  setSvcModuleInput: (v: string) => void;
  svcVersionInput: string;
  setSvcVersionInput: (v: string) => void;
  svcUrlInput: string;
  setSvcUrlInput: (v: string) => void;
  svcHealthPathInput: string;
  setSvcHealthPathInput: (v: string) => void;
  svcCapsInput: string;
  setSvcCapsInput: (v: string) => void;
  onSignIn: () => void;
  onRefreshHealth: () => void;
  onSaveDisplayName: (e: React.FormEvent) => void;
  onSavePlatformSettings: (e: React.FormEvent) => void;
  onAssignRole: (targetUid: string, role: UserRole, status: AccountStatus) => void;
  onRegisterService: (e: React.FormEvent) => void;
  onRegisterSelfCore: () => void;
  onProbeService: (serviceId: string) => void;
}) {
  const [activeTab, setActiveTab] = useState<ConsoleTabId>('overview');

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
    <div className="space-y-6">
      {/* Sub-navigation for Core Platform Admin Console */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-2 flex flex-wrap gap-1.5">
        {(
          [
            { id: 'overview', label: 'Core Health', icon: Activity },
            { id: 'config', label: 'Brand Config', icon: Settings },
            { id: 'identity', label: 'Identity & RBAC', icon: Users },
            { id: 'services', label: 'Service Registry', icon: Server },
            { id: 'audit', label: 'Audit & Contracts', icon: FileCode2 },
            { id: 'design', label: 'Design System', icon: LayoutGrid },
          ] as const
        ).map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setActiveTab(id)}
            className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-medium inline-flex items-center gap-2 transition-colors ${
              activeTab === id
                ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Icon className="w-3.5 h-3.5 shrink-0" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {activeTab === 'design' && (
        <ProductShowcase
          brandName={brandDisplay}
          brandSlug={brandSlug}
          isSignedIn={isSignedIn}
          authEnabled={authEnabled}
          onSignIn={onSignIn}
          onOpenCoreConsole={() => setActiveTab('overview')}
        />
      )}

      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-50">
                Platform Readiness &amp; Identity Status
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Live backend runtime probes and verified session attributes.
              </p>
            </div>
            <button
              type="button"
              onClick={onRefreshHealth}
              disabled={loadingPublic || loadingAuthData}
              className="min-h-[40px] px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors inline-flex items-center gap-2"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Run Health Check</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-1">
              <div className="text-xs text-slate-500 dark:text-slate-400">System Health</div>
              <div className="text-lg font-semibold text-slate-900 dark:text-slate-50 capitalize">
                {healthReport ? healthReport.status : 'Checking...'}
              </div>
              <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                Uptime {healthReport?.uptimeSeconds ?? 0}s
              </div>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-1">
              <div className="text-xs text-slate-500 dark:text-slate-400">Configurable Brand</div>
              <div className="text-lg font-semibold text-slate-900 dark:text-slate-50 truncate">
                {brandDisplay}
              </div>
              <div className="text-xs font-mono text-slate-500 dark:text-slate-400">{brandSlug}</div>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-1">
              <div className="text-xs text-slate-500 dark:text-slate-400">Active Role</div>
              <div className="text-lg font-semibold text-slate-900 dark:text-slate-50 font-mono">
                {!authEnabled ? 'Auth Disabled' : identityData?.actor.role ?? 'Unauthenticated'}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {!authEnabled
                  ? 'Authentication & Firebase paused'
                  : identityData
                    ? `${identityData.permissions.length} permissions`
                    : 'Sign in required'}
              </div>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-1">
              <div className="text-xs text-slate-500 dark:text-slate-400">Registered Services</div>
              <div className="text-lg font-semibold text-slate-900 dark:text-slate-50 font-mono">
                {isSignedIn ? services.length : '—'}
              </div>
              <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                {openApiPaths.length} v1 endpoints
              </div>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                Dependency Readiness Probes
              </h3>
              <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                {healthReport?.timestamp ?? ''}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="px-5 py-3 font-medium">Check ID</th>
                    <th className="px-5 py-3 font-medium">Status</th>
                    <th className="px-5 py-3 font-medium text-right">Latency</th>
                    <th className="px-5 py-3 font-medium">Diagnostic</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {(healthReport?.checks ?? []).map((chk) => (
                    <tr key={chk.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="px-5 py-3 font-mono text-xs text-slate-900 dark:text-slate-100">
                        {chk.id}
                      </td>
                      <td className="px-5 py-3">
                        <span
                          className={`text-xs font-medium ${
                            chk.status === 'pass'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-red-700 dark:text-red-400'
                          }`}
                        >
                          {chk.status === 'pass' ? 'Pass — Nominal' : 'Fail — Degraded'}
                        </span>
                      </td>
                      <td className="px-5 py-3 font-mono text-xs text-slate-700 dark:text-slate-300 text-right">
                        {chk.latencyMs}ms
                      </td>
                      <td className="px-5 py-3 text-xs text-slate-600 dark:text-slate-400">
                        {chk.message}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {identityData && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-50">
                  Verified Operator Profile
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                  UID: {identityData.actor.uid} · Email: {identityData.actor.email}
                </p>
              </div>
              <form onSubmit={onSaveDisplayName} className="flex flex-wrap items-end gap-4">
                <div className="flex-1 min-w-[240px] space-y-1.5">
                  <label
                    htmlFor="displayName"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Display Name
                  </label>
                  <input
                    id="displayName"
                    type="text"
                    value={displayNameInput}
                    onChange={(e) => setDisplayNameInput(e.target.value)}
                    maxLength={80}
                    required
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <button
                  type="submit"
                  disabled={actionBusy}
                  className="px-4 py-2 text-sm font-medium text-white bg-slate-900 dark:bg-slate-100 dark:text-slate-900 rounded-lg disabled:opacity-50"
                >
                  Save Display Name
                </button>
              </form>
            </div>
          )}
        </div>
      )}

      {activeTab === 'config' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-6">
          <div>
            <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-50">
              Global Platform Configuration
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Brand configuration persisted via Core Platform settings ({publicConfig?.environment ?? 'development'}).
            </p>
          </div>

          {!authEnabled ? (
            <p className="text-sm text-amber-800 dark:text-amber-300">
              Authentication and Firebase are temporarily disabled (`CORE_AUTH_ENABLED=false`).
              Admin settings mutation is paused while public brand config remains served locally.
            </p>
          ) : !isSignedIn ? (
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Sign in with an administrator account to inspect and modify persisted global settings.
            </p>
          ) : (
            <form onSubmit={onSavePlatformSettings} className="space-y-5 max-w-2xl">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="brandName"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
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
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg disabled:bg-slate-100 dark:disabled:bg-slate-800"
                  />
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor="brandSlug"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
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
                    className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg disabled:bg-slate-100 dark:disabled:bg-slate-800"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="defaultLocale"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Default Locale
                  </label>
                  <select
                    id="defaultLocale"
                    value={localeInput}
                    onChange={(e) => setLocaleInput(e.target.value as 'fa' | 'en')}
                    disabled={!canWriteConfig || actionBusy}
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg disabled:bg-slate-100 dark:disabled:bg-slate-800"
                  >
                    <option value="fa">Persian (fa)</option>
                    <option value="en">English (en)</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor="allowedModules"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Enabled Module IDs (comma-separated)
                  </label>
                  <input
                    id="allowedModules"
                    type="text"
                    value={allowedModulesInput}
                    onChange={(e) => setAllowedModulesInput(e.target.value)}
                    disabled={!canWriteConfig || actionBusy}
                    className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg disabled:bg-slate-100 dark:disabled:bg-slate-800"
                  />
                </div>
              </div>

              <label className="flex items-center gap-3 text-sm text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={maintenanceInput}
                  onChange={(e) => setMaintenanceInput(e.target.checked)}
                  disabled={!canWriteConfig || actionBusy}
                  className="h-4 w-4 rounded border-slate-300"
                />
                <span>Enable Platform Maintenance Mode</span>
              </label>

              {settings && (
                <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                  Last updated by {settings.updatedBy} · {settings.updatedAt || 'Initial'}
                </div>
              )}

              {canWriteConfig ? (
                <button
                  type="submit"
                  disabled={actionBusy}
                  className="px-5 py-2.5 text-sm font-medium text-white bg-slate-900 dark:bg-slate-100 dark:text-slate-900 rounded-lg disabled:opacity-50"
                >
                  Save Global Configuration
                </button>
              ) : (
                <div className="text-xs text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-900 rounded-lg px-3 py-2">
                  Read-only view: role &quot;{identityData?.actor.role}&quot; lacks{' '}
                  <span className="font-mono">platform:config:write</span>.
                </div>
              )}
            </form>
          )}
        </div>
      )}

      {activeTab === 'identity' && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">
                Registered Identity Directory
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Non-PII operational records (`users_public`). Email PII remains isolated in
                `users_private`.
              </p>
            </div>

            {!authEnabled ? (
              <div className="p-6 text-sm text-amber-800 dark:text-amber-300">
                Identity &amp; Firebase Authentication are temporarily disabled (preserved for future activation).
              </div>
            ) : !isSignedIn ? (
              <div className="p-6 text-sm text-slate-600 dark:text-slate-400">
                Sign in to inspect identity records.
              </div>
            ) : usersList.length === 0 ? (
              <div className="p-6 text-sm text-slate-600 dark:text-slate-400">
                No directory records visible for your current permission level.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="px-5 py-3 font-medium">UID</th>
                      <th className="px-5 py-3 font-medium">Display Name</th>
                      <th className="px-5 py-3 font-medium">Role</th>
                      <th className="px-5 py-3 font-medium">Status</th>
                      <th className="px-5 py-3 font-medium text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {usersList.map((u) => (
                      <tr key={u.uid} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="px-5 py-3 font-mono text-xs text-slate-600 dark:text-slate-400">
                          {u.uid}
                        </td>
                        <td className="px-5 py-3 font-medium text-slate-900 dark:text-slate-100">
                          {u.displayName}
                        </td>
                        <td className="px-5 py-3 font-mono text-xs text-slate-800 dark:text-slate-200">
                          {u.role}
                        </td>
                        <td className="px-5 py-3 text-xs text-slate-700 dark:text-slate-300">
                          {u.status}
                        </td>
                        <td className="px-5 py-3 text-right">
                          {canAssignRoles && u.uid !== identityData?.actor.uid ? (
                            <select
                              aria-label={`Assign role for ${u.displayName}`}
                              value={u.role}
                              disabled={actionBusy}
                              onChange={(e) =>
                                onAssignRole(u.uid, e.target.value as UserRole, u.status)
                              }
                              className="px-2.5 py-1 text-xs font-mono bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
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
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-slate-700 dark:text-slate-300" />
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-50">
                  Authoritative RBAC Permission Matrix
                </h3>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {Object.entries(rbacMatrix).map(([role, scopes]) => (
                  <div
                    key={role}
                    className="border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-2"
                  >
                    <div className="text-sm font-semibold font-mono text-slate-900 dark:text-slate-100">
                      {role}
                    </div>
                    <ul className="space-y-1 text-xs font-mono text-slate-600 dark:text-slate-400">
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

      {activeTab === 'services' && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">
                  Modular Service Registry
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Persisted module endpoints with DNS-rebinding SSRF validation and live health
                  probing.
                </p>
              </div>
              {canWriteServices && (
                <button
                  type="button"
                  onClick={onRegisterSelfCore}
                  disabled={actionBusy}
                  className="px-3.5 py-2 text-xs font-medium text-white bg-slate-900 dark:bg-slate-100 dark:text-slate-900 rounded-lg"
                >
                  Register &amp; Probe Core Self
                </button>
              )}
            </div>

            {!authEnabled ? (
              <div className="p-6 text-sm text-amber-800 dark:text-amber-300">
                Service registry inspection requires authentication, which is temporarily disabled.
              </div>
            ) : !isSignedIn ? (
              <div className="p-6 text-sm text-slate-600 dark:text-slate-400">
                Sign in to inspect service registry.
              </div>
            ) : services.length === 0 ? (
              <div className="p-6 text-sm text-slate-600 dark:text-slate-400">
                No services registered yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="px-5 py-3 font-medium">Service ID</th>
                      <th className="px-5 py-3 font-medium">Module / Version</th>
                      <th className="px-5 py-3 font-medium">Endpoint</th>
                      <th className="px-5 py-3 font-medium">Status</th>
                      <th className="px-5 py-3 font-medium text-right">Latency</th>
                      <th className="px-5 py-3 font-medium text-right">Probe</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {services.map((svc) => (
                      <tr
                        key={svc.serviceId}
                        className="hover:bg-slate-50 dark:hover:bg-slate-800/40"
                      >
                        <td className="px-5 py-3 font-mono text-xs text-slate-900 dark:text-slate-100">
                          {svc.serviceId}
                        </td>
                        <td className="px-5 py-3 text-xs text-slate-700 dark:text-slate-300">
                          {svc.moduleName} · <span className="font-mono">v{svc.version}</span>
                        </td>
                        <td className="px-5 py-3 font-mono text-xs text-slate-600 dark:text-slate-400 truncate max-w-[260px]">
                          {svc.baseUrl}
                          {svc.healthPath}
                        </td>
                        <td className="px-5 py-3 text-xs font-medium">
                          <span
                            className={
                              svc.status === 'healthy'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : svc.status === 'unreachable'
                                  ? 'text-red-700 dark:text-red-400'
                                  : 'text-amber-700 dark:text-amber-400'
                            }
                          >
                            {svc.status}
                          </span>
                        </td>
                        <td className="px-5 py-3 font-mono text-xs text-right text-slate-700 dark:text-slate-300">
                          {svc.lastLatencyMs !== null && svc.lastLatencyMs !== undefined
                            ? `${svc.lastLatencyMs}ms`
                            : '—'}
                        </td>
                        <td className="px-5 py-3 text-right">
                          {canProbeServices && (
                            <button
                              type="button"
                              onClick={() => onProbeService(svc.serviceId)}
                              disabled={actionBusy}
                              className="px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800"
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
              onSubmit={onRegisterService}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4 max-w-3xl"
            >
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-50">
                Register Module Endpoint
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="svcId"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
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
                    className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor="svcModule"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Module Name
                  </label>
                  <input
                    id="svcModule"
                    type="text"
                    placeholder="villa-world"
                    value={svcModuleInput}
                    onChange={(e) => setSvcModuleInput(e.target.value)}
                    required
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor="svcVersion"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Semver
                  </label>
                  <input
                    id="svcVersion"
                    type="text"
                    value={svcVersionInput}
                    onChange={(e) => setSvcVersionInput(e.target.value)}
                    required
                    className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="svcBaseUrl"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Public Base URL (HTTPS)
                  </label>
                  <input
                    id="svcBaseUrl"
                    type="url"
                    placeholder="https://module.example.com"
                    value={svcUrlInput}
                    onChange={(e) => setSvcUrlInput(e.target.value)}
                    required
                    className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor="svcHealth"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Health Path
                  </label>
                  <input
                    id="svcHealth"
                    type="text"
                    value={svcHealthPathInput}
                    onChange={(e) => setSvcHealthPathInput(e.target.value)}
                    required
                    className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <label
                  htmlFor="svcCaps"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Capabilities (comma-separated)
                </label>
                <input
                  id="svcCaps"
                  type="text"
                  value={svcCapsInput}
                  onChange={(e) => setSvcCapsInput(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
                />
              </div>
              <button
                type="submit"
                disabled={actionBusy}
                className="px-4 py-2 text-sm font-medium text-white bg-slate-900 dark:bg-slate-100 dark:text-slate-900 rounded-lg disabled:opacity-50"
              >
                Register Service
              </button>
            </form>
          )}
        </div>
      )}

      {activeTab === 'audit' && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">
                  Immutable System Audit Log
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Persisted `audit_events` collection enforced by server-timestamp immutability rules.
                </p>
              </div>
              <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                Bus Mode: {eventBusMode}
              </span>
            </div>

            {!authEnabled ? (
              <div className="p-6 text-sm text-amber-800 dark:text-amber-300">
                Audit log inspection requires authentication, which is temporarily disabled.
              </div>
            ) : !isSignedIn ? (
              <div className="p-6 text-sm text-slate-600 dark:text-slate-400">
                Sign in to inspect audit events.
              </div>
            ) : auditEvents.length === 0 ? (
              <div className="p-6 text-sm text-slate-600 dark:text-slate-400">
                No audit events recorded yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="px-5 py-3 font-medium">Timestamp</th>
                      <th className="px-5 py-3 font-medium">Action</th>
                      <th className="px-5 py-3 font-medium">Actor</th>
                      <th className="px-5 py-3 font-medium">Outcome</th>
                      <th className="px-5 py-3 font-medium">Summary</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {auditEvents.map((evt) => (
                      <tr
                        key={evt.eventId}
                        className="hover:bg-slate-50 dark:hover:bg-slate-800/40"
                      >
                        <td className="px-5 py-3 font-mono text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          {evt.createdAt || '—'}
                        </td>
                        <td className="px-5 py-3 font-mono text-xs text-slate-900 dark:text-slate-100">
                          {evt.module}.{evt.action}
                        </td>
                        <td className="px-5 py-3 font-mono text-xs text-slate-600 dark:text-slate-400">
                          {evt.actorRole}
                        </td>
                        <td className="px-5 py-3 text-xs font-medium text-slate-800 dark:text-slate-200">
                          {evt.outcome}
                        </td>
                        <td className="px-5 py-3 text-xs text-slate-700 dark:text-slate-300">
                          {evt.summary}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-slate-700 dark:text-slate-300" />
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-50">
                  OpenAPI v1 Contract Endpoints
                </h3>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Served live at <span className="font-mono">/api/v1/core/openapi.json</span>
              </p>
              <ul className="space-y-1.5 text-xs font-mono text-slate-700 dark:text-slate-300">
                {openApiPaths.map((p) => (
                  <li
                    key={p}
                    className="py-1 border-b border-slate-100 dark:border-slate-800 last:border-b-0"
                  >
                    /api/v1/core{p}
                  </li>
                ))}
              </ul>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-50">
                Recent Event Bus Dispatches (Admin)
              </h3>
              {busDispatches.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No in-process dispatches visible for current role or lifecycle.
                </p>
              ) : (
                <ul className="space-y-2 text-xs">
                  {busDispatches.map((d, idx) => (
                    <li
                      key={`${d.correlationId}-${idx}`}
                      className="py-1.5 border-b border-slate-100 dark:border-slate-800 last:border-b-0 flex items-center justify-between gap-4"
                    >
                      <span className="font-mono text-slate-900 dark:text-slate-100">
                        {d.event} (#{d.sequence})
                      </span>
                      <span className="font-mono text-slate-500 dark:text-slate-400">
                        {d.dispatchedAt}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
