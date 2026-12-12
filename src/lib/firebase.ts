import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type Auth,
  type User,
} from 'firebase/auth';
import { doc, getDocFromServer, getFirestore, type Firestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { getClientFeatureFlags } from '../../shared/config/platform-features.ts';

const flags = getClientFeatureFlags();

export const firebaseClientEnabled = flags.firebaseEnabled;
export const authClientEnabled = flags.authEnabled;

let appInstance: FirebaseApp | null = null;
let dbInstance: Firestore | null = null;
let authInstance: Auth | null = null;
let googleProviderInstance: GoogleAuthProvider | null = null;

if (firebaseClientEnabled) {
  appInstance = getApps().length ? getApp() : initializeApp(firebaseConfig);
  dbInstance = getFirestore(appInstance, firebaseConfig.firestoreDatabaseId);
  if (authClientEnabled) {
    authInstance = getAuth(appInstance);
    googleProviderInstance = new GoogleAuthProvider();
  }
}

export const db = dbInstance;
export const auth = authInstance;
export const googleProvider = googleProviderInstance;

export async function signInWithGoogle() {
  if (!firebaseClientEnabled || !authClientEnabled || !authInstance || !googleProviderInstance) {
    throw new Error(
      'Firebase Authentication is temporarily disabled (VITE_FIREBASE_ENABLED=false).',
    );
  }
  return signInWithPopup(authInstance, googleProviderInstance);
}

export async function logOut(): Promise<void> {
  if (!authInstance) return;
  await signOut(authInstance);
}

export function subscribeAuthState(callback: (user: User | null) => void): () => void {
  if (!firebaseClientEnabled || !authClientEnabled || !authInstance) {
    callback(null);
    return () => undefined;
  }
  return onAuthStateChanged(authInstance, callback);
}

export type FirestoreConnectivityState = 'checking' | 'connected' | 'offline' | 'disabled';

export async function testFirestoreConnection(): Promise<FirestoreConnectivityState> {
  if (!firebaseClientEnabled || !dbInstance) {
    return 'disabled';
  }
  try {
    await getDocFromServer(doc(dbInstance, 'test', 'connection'));
    return 'connected';
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Firestore client is offline. Check firebase-applet-config.json.');
      return 'offline';
    }
    return 'connected';
  }
}

if (typeof window !== 'undefined' && firebaseClientEnabled) {
  void testFirestoreConnection();
}
