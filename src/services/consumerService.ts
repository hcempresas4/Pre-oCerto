import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../config/firebase';
import { timestampToDate } from '../lib/formatters';
import { BLUEPRINT_LIMITS, isValidFirestoreId, sanitizeText } from '../lib/validation';
import type {
  FavoriteItem,
  Product,
  ProductRequest,
  SearchHistoryEntry,
  UserNotification,
} from '../types/domain';

function makeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now()}-${rand}`;
}

export async function updateConsumerProfile(
  uid: string,
  updates: {
    displayName: string;
    phone?: string;
    province?: string;
    municipality?: string;
    locationConsent: boolean;
    promoAlertsEnabled?: boolean;
  }
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const payload: Record<string, unknown> = {
      displayName: sanitizeText(updates.displayName, BLUEPRINT_LIMITS.userDisplayNameMax),
      locationConsent: Boolean(updates.locationConsent),
      updatedAt: serverTimestamp(),
    };
    if (typeof updates.promoAlertsEnabled === 'boolean') {
      payload.promoAlertsEnabled = updates.promoAlertsEnabled;
    }
    if (typeof updates.phone === 'string') {
      payload.phone = sanitizeText(updates.phone, BLUEPRINT_LIMITS.userPhoneMax);
    }
    if (typeof updates.province === 'string') {
      payload.province = sanitizeText(updates.province, BLUEPRINT_LIMITS.provinceMax);
    }
    if (typeof updates.municipality === 'string') {
      payload.municipality = sanitizeText(updates.municipality, BLUEPRINT_LIMITS.municipalityMax);
    }
    await updateDoc(doc(db, 'users', uid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updatePromoAlertsPreference(
  uid: string,
  enabled: boolean
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      promoAlertsEnabled: Boolean(enabled),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function listFavorites(uid: string): Promise<FavoriteItem[]> {
  const path = `users/${uid}/favorites`;
  try {
    const q = query(collection(db, 'users', uid, 'favorites'), where('userId', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as FavoriteItem)
      .sort((a, b) => (timestampToDate(b.createdAt)?.getTime() || 0) - (timestampToDate(a.createdAt)?.getTime() || 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveFavorite(uid: string, product: Product, note?: string): Promise<void> {
  if (!isValidFirestoreId(product.id)) {
    throw new Error('Identificador de produto inválido.');
  }
  const path = `users/${uid}/favorites/${product.id}`;
  try {
    const payload: Record<string, unknown> = {
      userId: uid,
      productId: product.id,
      productName: sanitizeText(product.name, 160),
      categoryId: sanitizeText(product.categoryId, 64),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (product.brand) payload.brand = sanitizeText(product.brand, 80);
    if (product.model) payload.model = sanitizeText(product.model, 80);
    if (product.imageUrl && product.imageUrl.length <= 500) payload.imageUrl = product.imageUrl;
    if (note && note.trim()) payload.note = sanitizeText(note, BLUEPRINT_LIMITS.favoriteNoteMax);

    await setDoc(doc(db, 'users', uid, 'favorites', product.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function removeFavorite(uid: string, productId: string): Promise<void> {
  const path = `users/${uid}/favorites/${productId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'favorites', productId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listSearchHistory(uid: string): Promise<SearchHistoryEntry[]> {
  const path = `users/${uid}/searchHistory`;
  try {
    const q = query(collection(db, 'users', uid, 'searchHistory'), where('userId', '==', uid), limit(40));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<SearchHistoryEntry, 'id'>) }))
      .sort((a, b) => (timestampToDate(b.createdAt)?.getTime() || 0) - (timestampToDate(a.createdAt)?.getTime() || 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function recordSearchHistory(
  uid: string,
  entry: {
    term: string;
    categoryId?: string;
    province?: string;
    municipality?: string;
  }
): Promise<void> {
  const cleanedTerm = sanitizeText(entry.term, BLUEPRINT_LIMITS.searchTermMax);
  if (!cleanedTerm) return;

  const entryId = makeDocId('srch');
  const path = `users/${uid}/searchHistory/${entryId}`;
  try {
    const payload: Record<string, unknown> = {
      userId: uid,
      term: cleanedTerm,
      createdAt: serverTimestamp(),
    };
    if (entry.categoryId && entry.categoryId !== 'all') {
      payload.categoryId = sanitizeText(entry.categoryId, 64);
    }
    if (entry.province && entry.province !== 'all') {
      payload.province = sanitizeText(entry.province, 64);
    }
    if (entry.municipality && entry.municipality !== 'all') {
      payload.municipality = sanitizeText(entry.municipality, 64);
    }

    await setDoc(doc(db, 'users', uid, 'searchHistory', entryId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteSearchHistoryEntry(uid: string, entryId: string): Promise<void> {
  const path = `users/${uid}/searchHistory/${entryId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'searchHistory', entryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listNotifications(uid: string): Promise<UserNotification[]> {
  const path = `users/${uid}/notifications`;
  try {
    const q = query(collection(db, 'users', uid, 'notifications'), where('userId', '==', uid), limit(40));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<UserNotification, 'id'>) }))
      .sort((a, b) => (timestampToDate(b.createdAt)?.getTime() || 0) - (timestampToDate(a.createdAt)?.getTime() || 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function markNotificationRead(uid: string, notificationId: string, read = true): Promise<void> {
  const path = `users/${uid}/notifications/${notificationId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'notifications', notificationId), {
      read,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteNotification(uid: string, notificationId: string): Promise<void> {
  const path = `users/${uid}/notifications/${notificationId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'notifications', notificationId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function submitProductRequest(
  uid: string,
  input: {
    title: string;
    categoryId: string;
    brand?: string;
    model?: string;
    province?: string;
    municipality?: string;
    details?: string;
  }
): Promise<string> {
  const requestId = makeDocId('req');
  const path = `productRequests/${requestId}`;
  try {
    const payload: Record<string, unknown> = {
      userId: uid,
      title: sanitizeText(input.title, BLUEPRINT_LIMITS.requestTitleMax),
      categoryId: sanitizeText(input.categoryId, 64),
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (input.brand?.trim()) payload.brand = sanitizeText(input.brand, BLUEPRINT_LIMITS.requestBrandMax);
    if (input.model?.trim()) payload.model = sanitizeText(input.model, BLUEPRINT_LIMITS.requestModelMax);
    if (input.province?.trim()) payload.province = sanitizeText(input.province, BLUEPRINT_LIMITS.provinceMax);
    if (input.municipality?.trim()) payload.municipality = sanitizeText(input.municipality, BLUEPRINT_LIMITS.municipalityMax);
    if (input.details?.trim()) payload.details = sanitizeText(input.details, BLUEPRINT_LIMITS.requestDetailsMax);

    await setDoc(doc(db, 'productRequests', requestId), payload);
    return requestId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function listMyProductRequests(uid: string): Promise<ProductRequest[]> {
  const path = 'productRequests';
  try {
    const q = query(collection(db, 'productRequests'), where('userId', '==', uid), limit(30));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as ProductRequest) }))
      .sort((a, b) => (timestampToDate(b.createdAt)?.getTime() || 0) - (timestampToDate(a.createdAt)?.getTime() || 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
