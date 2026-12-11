import { getApp, getApps, initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);

// Pass explicit firestoreDatabaseId from provisioning config
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

export const signInWithGoogle = () => signInWithPopup(auth, googleProvider);
export const logOut = () => signOut(auth);

export type FirestoreConnectivityState = 'checking' | 'connected' | 'offline';

export async function testFirestoreConnection(): Promise<FirestoreConnectivityState> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return 'connected';
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Firestore client is offline. Check firebase-applet-config.json.');
      return 'offline';
    }
    // Permission-denied or not-found confirms the server responded over the network
    return 'connected';
  }
}

if (typeof window !== 'undefined') {
  void testFirestoreConnection();
}
