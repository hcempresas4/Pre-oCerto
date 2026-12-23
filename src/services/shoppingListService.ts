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
import { makeEntityId } from '../lib/media';
import { sanitizeText } from '../lib/validation';
import type { ShoppingList, ShoppingListItem } from '../types/domain';

function sanitizeItems(items: ShoppingListItem[]): ShoppingListItem[] {
  return items.slice(0, 50).map((item) => ({
    productId: sanitizeText(item.productId, 128),
    equivalenceKey: sanitizeText(item.equivalenceKey, 140),
    productName: sanitizeText(item.productName, 160),
    ...(item.brand ? { brand: sanitizeText(item.brand, 80) } : {}),
    ...(item.sizeOrCapacity ? { sizeOrCapacity: sanitizeText(item.sizeOrCapacity, 80) } : {}),
    ...(item.imageUrl && item.imageUrl.length <= 500 ? { imageUrl: item.imageUrl } : {}),
    quantity: Math.max(1, Math.min(999, Math.round(item.quantity || 1))),
  }));
}

export async function listUserShoppingLists(uid: string): Promise<ShoppingList[]> {
  try {
    const q = query(
      collection(db, 'users', uid, 'shoppingLists'),
      where('userId', '==', uid),
      limit(25)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as ShoppingList)
      .sort(
        (a, b) =>
          (timestampToDate(b.updatedAt)?.getTime() || 0) -
          (timestampToDate(a.updatedAt)?.getTime() || 0)
      );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `users/${uid}/shoppingLists`);
  }
}

export async function createShoppingList(params: {
  userId: string;
  name: string;
  items?: ShoppingListItem[];
  transportPerStoreKz?: number;
}): Promise<ShoppingList> {
  const listId = makeEntityId('lst');
  const path = `users/${params.userId}/shoppingLists/${listId}`;
  const cleanName = sanitizeText(params.name, 100) || 'Lista de compras';
  const cleanItems = sanitizeItems(params.items || []);

  try {
    const payload: Record<string, unknown> = {
      id: listId,
      userId: params.userId,
      name: cleanName,
      items: cleanItems,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (typeof params.transportPerStoreKz === 'number' && params.transportPerStoreKz >= 0) {
      payload.transportPerStoreKz = Math.round(params.transportPerStoreKz);
    }

    await setDoc(doc(db, 'users', params.userId, 'shoppingLists', listId), payload);

    return {
      id: listId,
      userId: params.userId,
      name: cleanName,
      items: cleanItems,
      transportPerStoreKz: params.transportPerStoreKz,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateShoppingList(params: {
  userId: string;
  listId: string;
  name: string;
  items: ShoppingListItem[];
  transportPerStoreKz?: number;
}): Promise<void> {
  const path = `users/${params.userId}/shoppingLists/${params.listId}`;
  try {
    const payload: Record<string, unknown> = {
      name: sanitizeText(params.name, 100) || 'Lista de compras',
      items: sanitizeItems(params.items),
      updatedAt: serverTimestamp(),
    };
    if (typeof params.transportPerStoreKz === 'number' && params.transportPerStoreKz >= 0) {
      payload.transportPerStoreKz = Math.min(10000000, Math.round(params.transportPerStoreKz));
    }
    await updateDoc(doc(db, 'users', params.userId, 'shoppingLists', params.listId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteShoppingList(userId: string, listId: string): Promise<void> {
  const path = `users/${userId}/shoppingLists/${listId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'shoppingLists', listId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
