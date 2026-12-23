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
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../config/firebase';
import { PRODUCT_CATEGORIES, mergeCategoriesWithDefaults } from '../data/categories';
import { sanitizeText } from '../lib/validation';
import type { CategoryDefinition, ManagedCategory } from '../types/domain';
import { recordAuditLog } from './storeService';

function toCategorySlug(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

export async function listManagedCategories(): Promise<ManagedCategory[]> {
  try {
    const snap = await getDocs(query(collection(db, 'categories'), limit(120)));
    if (snap.empty) {
      return [];
    }
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<ManagedCategory, 'id'>) }))
      .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'categories');
  }
}

export async function loadActiveCategoriesWithFallback(): Promise<CategoryDefinition[]> {
  try {
    const managed = await listManagedCategories();
    if (managed.length === 0) return PRODUCT_CATEGORIES;
    return mergeCategoriesWithDefaults(managed).filter((c) => c.active !== false);
  } catch {
    return PRODUCT_CATEGORIES;
  }
}

export async function seedDefaultCategoriesAdmin(
  adminUid: string,
  adminEmail: string
): Promise<number> {
  let count = 0;
  try {
    for (let i = 0; i < PRODUCT_CATEGORIES.length; i++) {
      const base = PRODUCT_CATEGORIES[i];
      const payload: Record<string, unknown> = {
        id: base.id,
        name: sanitizeText(base.name, 100),
        shortName: sanitizeText(base.shortName, 50),
        description: sanitizeText(base.description, 300),
        iconKey: base.iconKey,
        subcategories: base.subcategories.slice(0, 60),
        active: true,
        sortOrder: i + 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (base.imageUrl) payload.imageUrl = base.imageUrl;
      await setDoc(doc(db, 'categories', base.id), payload);
      count += 1;
    }

    await recordAuditLog({
      entityType: 'category',
      entityId: 'default-24-categories',
      action: 'categorias_iniciais_registadas',
      status: 'active',
      actorUid: adminUid,
      actorRole: 'admin',
      actorEmail: adminEmail,
      changesSummary: `${count} categorias comerciais importadas`,
    });
    return count;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'categories');
  }
}

export async function saveCategoryAdmin(params: {
  id?: string;
  name: string;
  shortName: string;
  description?: string;
  imageUrl?: string;
  iconKey?: string;
  parentCategoryId?: string;
  level?: number;
  subcategories: string[];
  nestedSubcategories?: Record<string, string[]>;
  active: boolean;
  sortOrder: number;
  adminUid: string;
  adminEmail: string;
}): Promise<string> {
  const catId = params.id ? toCategorySlug(params.id) : toCategorySlug(params.shortName || params.name);
  const safeId = catId.length >= 2 ? catId : `cat-${Date.now().toString(36)}`;
  const cleanSubs = Array.from(
    new Set(
      params.subcategories
        .map((s) => sanitizeText(s, 60))
        .filter(Boolean)
    )
  ).slice(0, 60);

  try {
    const payload: Record<string, unknown> = {
      id: safeId,
      name: sanitizeText(params.name, 100),
      shortName: sanitizeText(params.shortName, 50),
      subcategories: cleanSubs,
      active: params.active,
      sortOrder: Math.max(0, Math.min(1000, Math.round(params.sortOrder))),
      updatedAt: serverTimestamp(),
    };
    if (params.description?.trim()) payload.description = sanitizeText(params.description, 300);
    if (params.imageUrl?.trim()) payload.imageUrl = params.imageUrl.trim().slice(0, 280000);
    if (params.iconKey?.trim()) payload.iconKey = sanitizeText(params.iconKey, 40);
    if (params.parentCategoryId?.trim()) payload.parentCategoryId = sanitizeText(params.parentCategoryId, 64);
    if (typeof params.level === 'number') payload.level = Math.max(0, Math.min(5, Math.round(params.level)));
    if (params.nestedSubcategories) payload.nestedSubcategories = params.nestedSubcategories;

    if (params.id) {
      await updateDoc(doc(db, 'categories', safeId), payload);
    } else {
      payload.createdAt = serverTimestamp();
      await setDoc(doc(db, 'categories', safeId), payload);
    }

    await recordAuditLog({
      entityType: 'category',
      entityId: safeId,
      action: params.id ? 'categoria_editada' : 'categoria_criada',
      status: params.active ? 'active' : 'inactive',
      actorUid: params.adminUid,
      actorRole: 'admin',
      actorEmail: params.adminEmail,
      changesSummary: `${params.name} (${cleanSubs.length} subcategorias)`,
    });

    return safeId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `categories/${safeId}`);
  }
}

export async function toggleCategoryActiveAdmin(
  cat: ManagedCategory,
  nextActive: boolean,
  adminUid: string,
  adminEmail: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'categories', cat.id), {
      active: nextActive,
      updatedAt: serverTimestamp(),
    });
    await recordAuditLog({
      entityType: 'category',
      entityId: cat.id,
      action: nextActive ? 'categoria_ativada' : 'categoria_desativada',
      previousStatus: cat.active ? 'active' : 'inactive',
      newStatus: nextActive ? 'active' : 'inactive',
      actorUid: adminUid,
      actorRole: 'admin',
      actorEmail: adminEmail,
      changesSummary: cat.name,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `categories/${cat.id}`);
  }
}

/**
 * Remove a definição da categoria sem apagar produtos existentes (mantêm o categoryId histórico).
 */
export async function deleteCategoryAdmin(
  cat: ManagedCategory,
  adminUid: string,
  adminEmail: string
): Promise<void> {
  try {
    await deleteDoc(doc(db, 'categories', cat.id));
    await recordAuditLog({
      entityType: 'category',
      entityId: cat.id,
      action: 'categoria_eliminada',
      status: 'deleted',
      actorUid: adminUid,
      actorRole: 'admin',
      actorEmail: adminEmail,
      changesSummary: `${cat.name} (produtos existentes preservados)`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `categories/${cat.id}`);
  }
}
