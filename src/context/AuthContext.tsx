import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  testConnection,
} from '../lib/firebase';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  type AppLanguage,
  type RegistrationRequest,
  type SchoolSettings,
  type UserProfile,
  type UserRole,
} from '../types/school';

interface AuthContextValue {
  user: User | null;
  userProfile: UserProfile | null;
  settings: SchoolSettings | null;
  myRequest: RegistrationRequest | null;
  authReady: boolean;
  isAdmin: boolean;
  effectiveRole: UserRole;
  previewRole: UserRole | null;
  setPreviewRole: (role: UserRole | null) => void;
  language: AppLanguage;
  setLanguage: (lang: AppLanguage) => void;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  submitRegistrationRequest: (payload: {
    fullName: string;
    phone: string;
    requestedRole: 'student' | 'teacher' | 'parent' | 'finance';
    classId?: string;
    className?: string;
    gender?: 'Male' | 'Female' | 'Other';
    guardianName?: string;
    guardianPhone?: string;
    address?: string;
  }) => Promise<void>;
  authError: string | null;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [isAdminMarker, setIsAdminMarker] = useState(false);
  const [settings, setSettings] = useState<SchoolSettings | null>(null);
  const [myRequest, setMyRequest] = useState<RegistrationRequest | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [previewRole, setPreviewRole] = useState<UserRole | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [language, setLanguageState] = useState<AppLanguage>(() => {
    const saved = localStorage.getItem('gefersa_lang');
    return saved === 'om' ? 'om' : 'en';
  });

  const setLanguage = (lang: AppLanguage) => {
    setLanguageState(lang);
    localStorage.setItem('gefersa_lang', lang);
  };

  useEffect(() => {
    void testConnection();
  }, []);

  useEffect(() => {
    let unsubAdmin: (() => void) | null = null;
    let unsubUser: (() => void) | null = null;
    let unsubSettings: (() => void) | null = null;
    let unsubRequest: (() => void) | null = null;

    const unsubAuth = onAuthStateChanged(auth, async (firebaseUser) => {
      if (unsubAdmin) { unsubAdmin(); unsubAdmin = null; }
      if (unsubUser) { unsubUser(); unsubUser = null; }
      if (unsubSettings) { unsubSettings(); unsubSettings = null; }
      if (unsubRequest) { unsubRequest(); unsubRequest = null; }

      setUser(firebaseUser);
      setPreviewRole(null);

      if (!firebaseUser) {
        setUserProfile(null);
        setIsAdminMarker(false);
        setSettings(null);
        setMyRequest(null);
        setAuthReady(true);
        return;
      }

      const email = (firebaseUser.email || '').toLowerCase();
      const isBootstrapAdmin =
        firebaseUser.emailVerified && email === BOOTSTRAPPED_ADMIN_EMAIL;

      try {
        // Check admin marker doc and listen for live admin grants/revocations
        const adminRef = doc(db, 'admins', firebaseUser.uid);
        let adminSnap = await getDoc(adminRef);
        if (!adminSnap.exists() && isBootstrapAdmin) {
          try {
            await setDoc(adminRef, {
              uid: firebaseUser.uid,
              email: firebaseUser.email || BOOTSTRAPPED_ADMIN_EMAIL,
              createdAt: serverTimestamp(),
            });
            adminSnap = await getDoc(adminRef);
          } catch (err) {
            handleFirestoreError(err, OperationType.WRITE, `admins/${firebaseUser.uid}`);
          }
        }
        const hasAdminDoc = adminSnap.exists();
        setIsAdminMarker(isBootstrapAdmin || hasAdminDoc);

        unsubAdmin = onSnapshot(
          adminRef,
          (snap) => {
            setIsAdminMarker(isBootstrapAdmin || snap.exists());
          },
          (err) => {
            handleFirestoreError(err, OperationType.GET, `admins/${firebaseUser.uid}`);
          }
        );

        // Ensure user profile exists
        const userRef = doc(db, 'users', firebaseUser.uid);
        const userSnap = await getDoc(userRef);
        if (!userSnap.exists()) {
          const initialRole: UserRole =
            isBootstrapAdmin || hasAdminDoc ? 'admin' : 'student';
          const initialStatus =
            isBootstrapAdmin || hasAdminDoc ? 'active' : 'pending';
          try {
            await setDoc(userRef, {
              uid: firebaseUser.uid,
              email: firebaseUser.email || '',
              displayName: firebaseUser.displayName || email.split('@')[0] || 'User',
              role: initialRole,
              status: initialStatus,
              photoUrl: firebaseUser.photoURL || '',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } catch (err) {
            handleFirestoreError(err, OperationType.WRITE, `users/${firebaseUser.uid}`);
          }
        }

        // Subscribe to current user profile
        unsubUser = onSnapshot(
          userRef,
          (snap) => {
            if (snap.exists()) {
              const data = snap.data() as Omit<UserProfile, 'id'>;
              setUserProfile({ id: snap.id, ...data });
              if (data.status === 'active' || data.role === 'admin') {
                sessionStorage.removeItem('gefersa_reg_draft');
              }
            }
            setAuthReady(true);
          },
          (err) => {
            handleFirestoreError(err, OperationType.GET, `users/${firebaseUser.uid}`);
          }
        );

        // Subscribe to school settings
        const settingsRef = doc(db, 'settings', 'school');
        unsubSettings = onSnapshot(
          settingsRef,
          (snap) => {
            if (snap.exists()) {
              setSettings({ id: snap.id, ...(snap.data() as Omit<SchoolSettings, 'id'>) });
            } else {
              setSettings(null);
            }
          },
          (err) => {
            handleFirestoreError(err, OperationType.GET, 'settings/school');
          }
        );

        // Subscribe to applicant's own registration request
        const reqRef = doc(db, 'registration_requests', firebaseUser.uid);
        unsubRequest = onSnapshot(
          reqRef,
          (snap) => {
            if (snap.exists()) {
              setMyRequest({ id: snap.id, ...(snap.data() as Omit<RegistrationRequest, 'id'>) });
            } else {
              setMyRequest(null);
            }
          },
          (err) => {
            handleFirestoreError(err, OperationType.GET, `registration_requests/${firebaseUser.uid}`);
          }
        );
      } catch (err) {
        console.error('Auth initialization failed:', err);
        setAuthReady(true);
      }
    });

    return () => {
      unsubAuth();
      if (unsubAdmin) unsubAdmin();
      if (unsubUser) unsubUser();
      if (unsubSettings) unsubSettings();
      if (unsubRequest) unsubRequest();
    };
  }, []);

  const signInWithGoogle = async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code || '')
          : '';
      const msg = err instanceof Error ? err.message : 'Unable to sign in with Google.';
      if (code === 'auth/unauthorized-domain' || msg.includes('auth/unauthorized-domain')) {
        const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
        setAuthError(
          language === 'om'
            ? `Doonmeenii "${host}" Firebase Authentication keessatti hin eeyyamamne. Firebase Console → Authentication → Settings → Authorized domains keessatti "${host}" dabalaa.`
            : `Domain "${host}" is not authorized for Google Sign-In yet. Add "${host}" in Firebase Console → Authentication → Settings → Authorized domains.`
        );
      } else if (code === 'auth/popup-blocked' || msg.includes('auth/popup-blocked')) {
        setAuthError(
          language === 'om'
            ? 'Biraawuzariin keessan foddaa Google Sign-In (popup) cufeera. Maaloo popup eeyyamaa irra deebi’aa yaalaa.'
            : 'Your browser blocked the Google Sign-In popup. Please allow popups for this site and try again.'
        );
      } else if (code !== 'auth/popup-closed-by-user' && !msg.includes('popup-closed-by-user')) {
        setAuthError(msg);
      }
    }
  };

  const signOut = async () => {
    sessionStorage.removeItem('gefersa_reg_draft');
    setPreviewRole(null);
    await firebaseSignOut(auth);
  };

  const submitRegistrationRequest = async (payload: {
    fullName: string;
    phone: string;
    requestedRole: 'student' | 'teacher' | 'parent' | 'finance';
    classId?: string;
    className?: string;
    gender?: 'Male' | 'Female' | 'Other';
    guardianName?: string;
    guardianPhone?: string;
    address?: string;
  }) => {
    if (!user) return;
    const reqRef = doc(db, 'registration_requests', user.uid);
    try {
      const existingSnap = await getDoc(reqRef);
      if (existingSnap.exists()) {
        setMyRequest({
          id: existingSnap.id,
          ...(existingSnap.data() as Omit<RegistrationRequest, 'id'>),
        });
        return;
      }
      await setDoc(reqRef, {
        applicantUid: user.uid,
        fullName: payload.fullName.trim().slice(0, 120),
        email: (user.email || '').slice(0, 200),
        phone: payload.phone.trim().slice(0, 30),
        requestedRole: payload.requestedRole,
        classId: (payload.classId || '').slice(0, 128),
        className: (payload.className || '').slice(0, 80),
        gender: payload.gender || 'Other',
        guardianName: (payload.guardianName || '').trim().slice(0, 140),
        guardianPhone: (payload.guardianPhone || '').trim().slice(0, 30),
        address: (payload.address || '').trim().slice(0, 250),
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `registration_requests/${user.uid}`);
    }
  };

  const isAdmin =
    isAdminMarker ||
    (userProfile?.role === 'admin' && userProfile?.status === 'active');

  const baseRole: UserRole = isAdmin
    ? 'admin'
    : userProfile?.role || 'student';

  const effectiveRole: UserRole =
    isAdmin && previewRole ? previewRole : baseRole;

  return (
    <AuthContext.Provider
      value={{
        user,
        userProfile,
        settings,
        myRequest,
        authReady,
        isAdmin,
        effectiveRole,
        previewRole,
        setPreviewRole,
        language,
        setLanguage,
        signInWithGoogle,
        signOut,
        submitRegistrationRequest,
        authError,
        clearAuthError: () => setAuthError(null),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
