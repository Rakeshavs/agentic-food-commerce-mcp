import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import {
  GoogleAuthProvider,
  PhoneAuthProvider,
  PhoneMultiFactorGenerator,
  RecaptchaVerifier,
  getMultiFactorResolver,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type MultiFactorError,
  type MultiFactorResolver,
  type User as FirebaseUser,
} from 'firebase/auth';
import { getFirebaseAuth, isFirebaseConfigured } from '../lib/firebase';

interface AuthContextValue {
  firebaseUser: FirebaseUser | null;
  firebaseReady: boolean;
  firebaseEnabled: boolean;
  mfaResolver: MultiFactorResolver | null;
  mfaVerificationId: string | null;
  signInWithGoogle: () => Promise<string | null>;
  signInWithEmail: (email: string, password: string) => Promise<string | null>;
  startSmsMfa: (containerId: string) => Promise<void>;
  resolveSmsMfa: (verificationCode: string) => Promise<string>;
  clearMfa: () => void;
  firebaseSignOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

/**
 * Unified reactive Firebase Authentication Provider.
 * Follows strict modular SDK invariants:
 * - Only `onAuthStateChanged` manages Firebase user state.
 * - Never mutates the Firebase user object.
 * - Supports Identity Platform SMS Multi-Factor Authentication (MFA) resolver flow.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [firebaseReady, setFirebaseReady] = useState(false);
  const [mfaResolver, setMfaResolver] = useState<MultiFactorResolver | null>(null);
  const [mfaVerificationId, setMfaVerificationId] = useState<string | null>(null);

  useEffect(() => {
    const auth = getFirebaseAuth();
    if (!auth) {
      setFirebaseReady(true);
      return;
    }
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setFirebaseReady(true);
    });
    return () => unsub();
  }, []);

  const handleMfaError = (err: unknown): null => {
    const auth = getFirebaseAuth();
    const code = (err as { code?: string })?.code;
    if (auth && code === 'auth/multi-factor-auth-required') {
      const resolver = getMultiFactorResolver(auth, err as MultiFactorError);
      setMfaResolver(resolver);
      return null;
    }
    throw err;
  };

  const signInWithGoogle = async (): Promise<string | null> => {
    const auth = getFirebaseAuth();
    if (!auth) throw new Error('Firebase is not configured yet (add VITE_FIREBASE_* to .env).');
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      const cred = await signInWithPopup(auth, provider);
      return await cred.user.getIdToken();
    } catch (err) {
      return handleMfaError(err);
    }
  };

  const signInWithEmail = async (email: string, password: string): Promise<string | null> => {
    const auth = getFirebaseAuth();
    if (!auth) throw new Error('Firebase is not configured yet (add VITE_FIREBASE_* to .env).');
    try {
      const cred = await signInWithEmailAndPassword(auth, email, password);
      return await cred.user.getIdToken();
    } catch (err) {
      return handleMfaError(err);
    }
  };

  const startSmsMfa = async (containerId: string): Promise<void> => {
    const auth = getFirebaseAuth();
    if (!auth || !mfaResolver) {
      throw new Error('No pending MFA challenge.');
    }
    const phoneHint = mfaResolver.hints.find(
      (h) => h.factorId === PhoneMultiFactorGenerator.FACTOR_ID
    );
    if (!phoneHint) {
      throw new Error('No SMS MFA factor enrolled for this account.');
    }
    const verifier = new RecaptchaVerifier(auth, containerId, { size: 'invisible' });
    const phoneAuthProvider = new PhoneAuthProvider(auth);
    const verificationId = await phoneAuthProvider.verifyPhoneNumber(
      { multiFactorHint: phoneHint, session: mfaResolver.session },
      verifier
    );
    setMfaVerificationId(verificationId);
  };

  const resolveSmsMfa = async (verificationCode: string): Promise<string> => {
    if (!mfaResolver || !mfaVerificationId) {
      throw new Error('Missing MFA verification session.');
    }
    const cred = PhoneAuthProvider.credential(mfaVerificationId, verificationCode);
    const assertion = PhoneMultiFactorGenerator.assertion(cred);
    const userCred = await mfaResolver.resolveSignIn(assertion);
    setMfaResolver(null);
    setMfaVerificationId(null);
    return await userCred.user.getIdToken();
  };

  const clearMfa = () => {
    setMfaResolver(null);
    setMfaVerificationId(null);
  };

  const firebaseSignOut = async () => {
    const auth = getFirebaseAuth();
    if (auth) await signOut(auth);
    clearMfa();
  };

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        firebaseReady,
        firebaseEnabled: isFirebaseConfigured,
        mfaResolver,
        mfaVerificationId,
        signInWithGoogle,
        signInWithEmail,
        startSmsMfa,
        resolveSmsMfa,
        clearMfa,
        firebaseSignOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
