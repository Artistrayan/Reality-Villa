export interface PlatformFeatureFlags {
  firebaseEnabled: boolean;
  authEnabled: boolean;
}

function parseBoolFlag(raw: unknown, fallback: boolean): boolean {
  if (typeof raw !== 'string') return fallback;
  const normalized = raw.trim().toLowerCase();
  if (normalized === 'true' || normalized === '1' || normalized === 'yes') return true;
  if (normalized === 'false' || normalized === '0' || normalized === 'no') return false;
  return fallback;
}

/**
 * Resolves whether Firebase and Authentication are active.
 * Defaults to false while temporarily paused; set CORE_FIREBASE_ENABLED=true and
 * CORE_AUTH_ENABLED=true (plus VITE_FIREBASE_ENABLED=true / VITE_AUTH_ENABLED=true on Web)
 * to re-enable full Firebase Auth + Firestore without changing source files.
 */
export function getServerFeatureFlags(
  env: Record<string, string | undefined> = typeof process !== 'undefined' ? process.env : {},
): PlatformFeatureFlags {
  const firebaseEnabled = parseBoolFlag(env['CORE_FIREBASE_ENABLED'], false);
  const authEnabled = firebaseEnabled && parseBoolFlag(env['CORE_AUTH_ENABLED'], true);
  return { firebaseEnabled, authEnabled };
}

export function getClientFeatureFlags(): PlatformFeatureFlags {
  const metaEnv = (import.meta as { env?: Record<string, string | undefined> }).env ?? {};
  const firebaseEnabled = parseBoolFlag(metaEnv['VITE_FIREBASE_ENABLED'], false);
  const authEnabled = firebaseEnabled && parseBoolFlag(metaEnv['VITE_AUTH_ENABLED'], true);
  return { firebaseEnabled, authEnabled };
}
