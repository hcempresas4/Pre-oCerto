import { signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../config/firebase';
import { BLUEPRINT_LIMITS, sanitizeText } from '../lib/validation';
import type { UserProfile } from '../types/domain';

export const BOOTSTRAP_ADMIN_EMAIL = 'hcempresas4@gmail.com';

export function isAdminAccount(user: { email?: string | null; emailVerified?: boolean } | null, profile: UserProfile | null): boolean {
  if (profile?.role === 'admin') return true;
  if (user?.email && user.emailVerified && user.email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL) {
    return true;
  }
  return false;
}

export async function signInWithGoogle(): Promise<User> {
  const credential = await signInWithPopup(auth, googleProvider);
  await ensureUserProfile(credential.user);
  return credential.user;
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

/**
 * Verifica no backend (regras Firestore) se o email Google verificado consta
 * em authorizedCooperators e promove automaticamente a conta para 'cooperator'.
 */
async function tryClaimCooperatorRole(user: User, profile: UserProfile): Promise<UserProfile> {
  if (profile.role !== 'consumer' || !user.email || !user.emailVerified) {
    return profile;
  }
  const normalizedEmail = user.email.trim().toLowerCase();
  try {
    const authQ = query(
      collection(db, 'authorizedCooperators'),
      where('email', '==', normalizedEmail),
      limit(5)
    );
    const snap = await getDocs(authQ);
    const activeAuth = snap.docs.find((d) => d.data().status === 'active');
    if (!activeAuth) {
      return profile;
    }

    await updateDoc(doc(db, 'users', user.uid), {
      role: 'cooperator',
      cooperatorAuthId: activeAuth.id,
      updatedAt: serverTimestamp(),
    });

    try {
      await updateDoc(doc(db, 'authorizedCooperators', activeAuth.id), {
        claimedByUid: user.uid,
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Non-blocking audit stamp
    }

    const refreshed = await getDoc(doc(db, 'users', user.uid));
    return refreshed.exists() ? (refreshed.data() as UserProfile) : profile;
  } catch {
    return profile;
  }
}

/**
 * Verifica no backend (regras Firestore) se o email Google verificado consta
 * em marketCollaborators e associa marketCollaboratorAuthId ao perfil do utilizador.
 * Não altera o role nem concede permissões de administrador.
 */
async function tryClaimMarketCollaborator(user: User, profile: UserProfile): Promise<UserProfile> {
  if (!user.email || !user.emailVerified) {
    return profile;
  }
  const normalizedEmail = user.email.trim().toLowerCase();
  try {
    const q = query(
      collection(db, 'marketCollaborators'),
      where('email', '==', normalizedEmail),
      limit(5)
    );
    const snap = await getDocs(q);
    const activeDoc = snap.docs.find((d) => d.data().status === 'active');
    if (!activeDoc) {
      return profile;
    }

    if (profile.marketCollaboratorAuthId !== activeDoc.id) {
      await updateDoc(doc(db, 'users', user.uid), {
        marketCollaboratorAuthId: activeDoc.id,
        updatedAt: serverTimestamp(),
      });
    }

    if (activeDoc.data().claimedByUid !== user.uid) {
      try {
        await updateDoc(doc(db, 'marketCollaborators', activeDoc.id), {
          claimedByUid: user.uid,
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Non-blocking audit stamp
      }
    }

    const refreshed = await getDoc(doc(db, 'users', user.uid));
    return refreshed.exists() ? (refreshed.data() as UserProfile) : profile;
  } catch {
    return profile;
  }
}

export async function ensureUserProfile(user: User): Promise<UserProfile> {
  const path = `users/${user.uid}`;
  try {
    const userRef = doc(db, 'users', user.uid);
    const snapshot = await getDoc(userRef);

    if (snapshot.exists()) {
      const existingProfile = snapshot.data() as UserProfile;
      const afterCoop = await tryClaimCooperatorRole(user, existingProfile);
      return await tryClaimMarketCollaborator(user, afterCoop);
    }

    const email = (user.email || '').trim().slice(0, 160);
    const rawName = user.displayName || email.split('@')[0] || 'Consumidor';
    const displayName = sanitizeText(rawName, BLUEPRINT_LIMITS.userDisplayNameMax) || 'Consumidor';

    const payload: Record<string, unknown> = {
      uid: user.uid,
      email,
      displayName,
      role: 'consumer',
      accountStatus: 'active',
      locationConsent: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    if (user.photoURL && user.photoURL.length <= 500) {
      payload.photoURL = user.photoURL;
    }

    await setDoc(userRef, payload);

    try {
      const welcomeRef = doc(db, 'users', user.uid, 'notifications', 'welcome');
      await setDoc(welcomeRef, {
        userId: user.uid,
        title: 'Bem-vindo ao PreçoCerto',
        body: 'Compare preços em Kwanzas de produtos equivalentes e confirme sempre o valor e a disponibilidade diretamente na loja física antes de se deslocar.',
        type: 'system',
        read: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Non-blocking welcome notification
    }

    const createdSnap = await getDoc(userRef);
    const createdProfile = createdSnap.data() as UserProfile;
    const afterCoop = await tryClaimCooperatorRole(user, createdProfile);
    return await tryClaimMarketCollaborator(user, afterCoop);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    return snap.data() as UserProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}
