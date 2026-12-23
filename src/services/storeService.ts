import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../config/firebase';
import { buildEquivalenceKey, makeEntityId, thirtyDaysFromNow } from '../lib/media';
import { sanitizeText } from '../lib/validation';
import { timestampToDate } from '../lib/formatters';
import type {
  AuditEntityType,
  AvailabilityStatus,
  Offer,
  PriceHistoryEntry,
  PrivateDocType,
  PrivateDocument,
  Product,
  ProductRequest,
  Store,
  StoreApplication,
} from '../types/domain';
import { notifyPromoWatchers } from './promoAlertService';
import { fulfillMatchingSoughtProducts } from './soughtService';

export async function recordAuditLog(params: {
  entityType: AuditEntityType;
  entityId: string;
  action: string;
  status?: string;
  previousStatus?: string;
  newStatus?: string;
  actorUid: string;
  actorRole: 'consumer' | 'cooperator' | 'store' | 'admin';
  actorEmail?: string;
  reason?: string;
  changesSummary?: string;
}): Promise<void> {
  const logId = makeEntityId('aud');
  try {
    const payload: Record<string, unknown> = {
      id: logId,
      entityType: params.entityType,
      entityId: params.entityId,
      action: sanitizeText(params.action, 64),
      actorUid: params.actorUid,
      actorRole: params.actorRole,
      createdAt: serverTimestamp(),
    };
    if (params.status) payload.status = sanitizeText(params.status, 40);
    if (params.previousStatus) payload.previousStatus = sanitizeText(params.previousStatus, 40);
    if (params.newStatus) payload.newStatus = sanitizeText(params.newStatus, 40);
    if (params.actorEmail) payload.actorEmail = sanitizeText(params.actorEmail, 160);
    if (params.reason) payload.reason = sanitizeText(params.reason, 500);
    if (params.changesSummary) payload.changesSummary = sanitizeText(params.changesSummary, 500);
    await setDoc(doc(db, 'auditLogs', logId), payload);
  } catch {
    // Audit log best-effort when invoked post-action
  }
}

export async function submitStoreApplication(params: {
  ownerId: string;
  ownerEmail: string;
  commercialName: string;
  legalName: string;
  nif: string;
  phone: string;
  province: string;
  municipality: string;
  neighborhood?: string;
  address: string;
  openingHours?: string;
  description?: string;
  categoryIds: string[];
  documents: { docType: PrivateDocType; fileName: string; mimeType?: string; dataUrl?: string; externalUrl?: string }[];
}): Promise<string> {
  const appId = makeEntityId('sapp');
  const path = `storeApplications/${appId}`;
  try {
    const payload: Record<string, unknown> = {
      id: appId,
      ownerId: params.ownerId,
      ownerEmail: sanitizeText(params.ownerEmail, 160),
      commercialName: sanitizeText(params.commercialName, 120),
      legalName: sanitizeText(params.legalName, 160),
      nif: sanitizeText(params.nif, 40),
      phone: sanitizeText(params.phone, 32),
      province: sanitizeText(params.province, 64),
      municipality: sanitizeText(params.municipality, 64),
      address: sanitizeText(params.address, 240),
      categoryIds: params.categoryIds.slice(0, 10),
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (params.neighborhood?.trim()) payload.neighborhood = sanitizeText(params.neighborhood, 80);
    if (params.openingHours?.trim()) payload.openingHours = sanitizeText(params.openingHours, 120);
    if (params.description?.trim()) payload.description = sanitizeText(params.description, 600);

    await setDoc(doc(db, 'storeApplications', appId), payload);

    for (const item of params.documents) {
      const docId = makeEntityId('doc');
      const docPayload: Record<string, unknown> = {
        id: docId,
        ownerId: params.ownerId,
        docType: item.docType,
        fileName: sanitizeText(item.fileName, 160),
        createdAt: serverTimestamp(),
      };
      if (item.mimeType) docPayload.mimeType = sanitizeText(item.mimeType, 80);
      if (item.dataUrl && item.dataUrl.length <= 350000) docPayload.dataUrl = item.dataUrl;
      if (item.externalUrl && item.externalUrl.length <= 500) docPayload.externalUrl = item.externalUrl;
      await setDoc(doc(db, 'storeApplications', appId, 'documents', docId), docPayload);
    }

    await recordAuditLog({
      entityType: 'store_application',
      entityId: appId,
      action: 'candidatura_submetida',
      status: 'pending',
      actorUid: params.ownerId,
      actorRole: 'consumer',
      actorEmail: params.ownerEmail,
      changesSummary: `Candidatura para ${payload.commercialName} (${payload.province})`,
    });

    return appId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function resubmitStoreApplication(
  appId: string,
  ownerId: string,
  ownerEmail: string,
  updates: {
    commercialName: string;
    legalName: string;
    nif: string;
    phone: string;
    province: string;
    municipality: string;
    neighborhood?: string;
    address: string;
    openingHours?: string;
    description?: string;
    categoryIds: string[];
  }
): Promise<void> {
  const path = `storeApplications/${appId}`;
  try {
    const payload: Record<string, unknown> = {
      commercialName: sanitizeText(updates.commercialName, 120),
      legalName: sanitizeText(updates.legalName, 160),
      nif: sanitizeText(updates.nif, 40),
      phone: sanitizeText(updates.phone, 32),
      province: sanitizeText(updates.province, 64),
      municipality: sanitizeText(updates.municipality, 64),
      address: sanitizeText(updates.address, 240),
      categoryIds: updates.categoryIds.slice(0, 10),
      status: 'pending',
      updatedAt: serverTimestamp(),
    };
    if (updates.neighborhood !== undefined) payload.neighborhood = sanitizeText(updates.neighborhood, 80);
    if (updates.openingHours !== undefined) payload.openingHours = sanitizeText(updates.openingHours, 120);
    if (updates.description !== undefined) payload.description = sanitizeText(updates.description, 600);

    await updateDoc(doc(db, 'storeApplications', appId), payload);
    await recordAuditLog({
      entityType: 'store_application',
      entityId: appId,
      action: 'correcao_reenviada',
      status: 'pending',
      actorUid: ownerId,
      actorRole: 'consumer',
      actorEmail: ownerEmail,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function listMyStoreApplications(ownerId: string): Promise<StoreApplication[]> {
  const path = 'storeApplications';
  try {
    const q = query(collection(db, 'storeApplications'), where('ownerId', '==', ownerId), limit(10));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as StoreApplication)
      .sort((a, b) => (timestampToDate(b.createdAt)?.getTime() || 0) - (timestampToDate(a.createdAt)?.getTime() || 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listApplicationDocuments(appId: string): Promise<PrivateDocument[]> {
  const path = `storeApplications/${appId}/documents`;
  try {
    const snap = await getDocs(query(collection(db, 'storeApplications', appId, 'documents'), limit(20)));
    return snap.docs.map((d) => d.data() as PrivateDocument);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchOwnedStore(ownerId: string, preferredStoreId?: string): Promise<Store | null> {
  try {
    if (preferredStoreId) {
      const snap = await getDoc(doc(db, 'stores', preferredStoreId));
      if (snap.exists() && snap.data().ownerId === ownerId) {
        return { id: snap.id, ...(snap.data() as Omit<Store, 'id'>) };
      }
    }
    const q = query(collection(db, 'stores'), where('ownerId', '==', ownerId), limit(5));
    const snap = await getDocs(q);
    if (snap.empty) return null;
    const first = snap.docs[0];
    return { id: first.id, ...(first.data() as Omit<Store, 'id'>) };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'stores');
  }
}

export async function updateOwnedStoreProfile(
  storeId: string,
  ownerId: string,
  ownerEmail: string,
  updates: {
    description?: string;
    neighborhood?: string;
    address: string;
    phone?: string;
    openingHours?: string;
    coverImageUrl?: string;
    categoryIds?: string[];
  }
): Promise<void> {
  const path = `stores/${storeId}`;
  try {
    const payload: Record<string, unknown> = {
      address: sanitizeText(updates.address, 240),
      updatedAt: serverTimestamp(),
    };
    if (updates.description !== undefined) payload.description = sanitizeText(updates.description, 600);
    if (updates.neighborhood !== undefined) payload.neighborhood = sanitizeText(updates.neighborhood, 80);
    if (updates.phone !== undefined) payload.phone = sanitizeText(updates.phone, 32);
    if (updates.openingHours !== undefined) payload.openingHours = sanitizeText(updates.openingHours, 120);
    if (updates.coverImageUrl && updates.coverImageUrl.length <= 280000) {
      payload.coverImageUrl = updates.coverImageUrl;
    }
    if (updates.categoryIds) payload.categoryIds = updates.categoryIds.slice(0, 10);

    await updateDoc(doc(db, 'stores', storeId), payload);
    await recordAuditLog({
      entityType: 'store',
      entityId: storeId,
      action: 'dados_loja_atualizados',
      actorUid: ownerId,
      actorRole: 'store',
      actorEmail: ownerEmail,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function publishDirectStoreProduct(params: {
  store: Store;
  ownerUid: string;
  ownerEmail: string;
  name: string;
  categoryId: string;
  subcategory?: string;
  brand: string;
  model: string;
  referenceCode?: string;
  sizeOrCapacity?: string;
  specifications?: Record<string, string>;
  imageUrl?: string;
  normalPriceKz: number;
  promoPriceKz?: number;
  hasPromotion: boolean;
  promoStartAt?: string;
  promoEndAt?: string;
  availabilityStatus: AvailabilityStatus;
}): Promise<{ productId: string; offerId: string }> {
  const productId = makeEntityId('prd');
  const offerId = makeEntityId('ofr');
  const equivalenceKey = buildEquivalenceKey({
    brand: params.brand,
    model: params.model,
    sizeOrCapacity: params.sizeOrCapacity,
    referenceCode: params.referenceCode,
  });

  try {
    const productPayload: Record<string, unknown> = {
      id: productId,
      name: sanitizeText(params.name, 160),
      categoryId: sanitizeText(params.categoryId, 64),
      brand: sanitizeText(params.brand, 80),
      model: sanitizeText(params.model, 80),
      equivalenceKey,
      ownerStoreId: params.store.id,
      publicationOrigin: 'verified_store',
      status: 'active',
      createdBy: params.ownerUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (params.subcategory?.trim()) productPayload.subcategory = sanitizeText(params.subcategory, 80);
    if (params.referenceCode?.trim()) productPayload.referenceCode = sanitizeText(params.referenceCode, 80);
    if (params.sizeOrCapacity?.trim()) productPayload.sizeOrCapacity = sanitizeText(params.sizeOrCapacity, 80);
    if (params.imageUrl && params.imageUrl.length <= 280000) productPayload.imageUrl = params.imageUrl;
    if (params.specifications && Object.keys(params.specifications).length > 0) {
      productPayload.specifications = params.specifications;
    }

    await setDoc(doc(db, 'products', productId), productPayload);

    const hasValidPromo =
      params.hasPromotion &&
      typeof params.promoPriceKz === 'number' &&
      params.promoPriceKz > 0 &&
      params.promoPriceKz < params.normalPriceKz;

    const offerPayload: Record<string, unknown> = {
      id: offerId,
      productId,
      equivalenceKey,
      storeId: params.store.id,
      storeName: params.store.name,
      storeAddress: params.store.address,
      isStoreVerified: true,
      province: params.store.province,
      municipality: params.store.municipality,
      normalPriceKz: Math.round(params.normalPriceKz),
      hasPromotion: hasValidPromo,
      availabilityStatus: params.availabilityStatus,
      publicationOrigin: 'verified_store',
      status: 'active',
      createdBy: params.ownerUid,
      lastConfirmedAt: serverTimestamp(),
      expiresConfirmAt: Timestamp.fromDate(thirtyDaysFromNow()),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (params.store.phone) offerPayload.storePhone = params.store.phone;
    if (hasValidPromo) {
      offerPayload.promoPriceKz = Math.round(params.promoPriceKz!);
      if (params.promoStartAt?.trim()) offerPayload.promoStartAt = params.promoStartAt.trim().slice(0, 32);
      if (params.promoEndAt?.trim()) offerPayload.promoEndAt = params.promoEndAt.trim().slice(0, 32);
    }

    await setDoc(doc(db, 'offers', offerId), offerPayload);

    const histId = makeEntityId('ph');
    const histPayload: Record<string, unknown> = {
      id: histId,
      offerId,
      productId,
      productName: sanitizeText(params.name, 160),
      storeId: params.store.id,
      storeName: params.store.name,
      newPriceKz: Math.round(params.normalPriceKz),
      changedByUid: params.ownerUid,
      changedByRole: 'store',
      note: 'Publicação direta por loja verificada',
      createdAt: serverTimestamp(),
    };
    if (hasValidPromo) histPayload.promoPriceKz = Math.round(params.promoPriceKz!);
    await setDoc(doc(db, 'priceHistory', histId), histPayload);

    await recordAuditLog({
      entityType: 'offer',
      entityId: offerId,
      action: 'publicacao_direta_loja',
      status: 'active',
      newStatus: 'active',
      actorUid: params.ownerUid,
      actorRole: 'store',
      actorEmail: params.ownerEmail,
      changesSummary: `${params.name} — ${Math.round(params.normalPriceKz)} Kz`,
    });

    // Trigger strict once-only "Produto encontrado" notification for matching sought searches
    const effectivePrice = hasValidPromo ? Math.round(params.promoPriceKz!) : Math.round(params.normalPriceKz);
    await fulfillMatchingSoughtProducts({
      productId,
      offerId,
      productName: params.name,
      brand: params.brand,
      model: params.model,
      sizeOrCapacity: params.sizeOrCapacity,
      referenceCode: params.referenceCode,
      imageUrl: params.imageUrl,
      storeName: params.store.name,
      province: params.store.province,
      municipality: params.store.municipality,
      effectivePriceKz: effectivePrice,
      availabilityStatus: params.availabilityStatus,
      actorUid: params.ownerUid,
      actorRole: 'store',
      actorEmail: params.ownerEmail,
    });

    if (hasValidPromo) {
      void notifyPromoWatchers({
        offerId,
        productId,
        productName: params.name,
        brand: params.brand,
        model: params.model,
        sizeOrCapacity: params.sizeOrCapacity,
        referenceCode: params.referenceCode,
        imageUrl: params.imageUrl,
        normalPriceKz: Math.round(params.normalPriceKz),
        promoPriceKz: Math.round(params.promoPriceKz!),
        hasPromotion: true,
        promoStartAt: params.promoStartAt,
        promoEndAt: params.promoEndAt,
        availabilityStatus: params.availabilityStatus,
        storeName: params.store.name,
        actorUid: params.ownerUid,
      });
    }

    return { productId, offerId };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `offers/${offerId}`);
  }
}

export async function updateStoreOffer(params: {
  offer: Offer;
  productName?: string;
  ownerUid: string;
  ownerEmail: string;
  normalPriceKz: number;
  promoPriceKz?: number;
  hasPromotion: boolean;
  promoStartAt?: string;
  promoEndAt?: string;
  availabilityStatus: AvailabilityStatus;
  status: 'active' | 'archived';
  note?: string;
}): Promise<void> {
  const path = `offers/${params.offer.id}`;
  try {
    const hasValidPromo =
      params.hasPromotion &&
      typeof params.promoPriceKz === 'number' &&
      params.promoPriceKz > 0 &&
      params.promoPriceKz < params.normalPriceKz;

    const payload: Record<string, unknown> = {
      normalPriceKz: Math.round(params.normalPriceKz),
      hasPromotion: hasValidPromo,
      availabilityStatus: params.availabilityStatus,
      status: params.status,
      lastConfirmedAt: serverTimestamp(),
      expiresConfirmAt: Timestamp.fromDate(thirtyDaysFromNow()),
      updatedAt: serverTimestamp(),
    };
    if (hasValidPromo) {
      payload.promoPriceKz = Math.round(params.promoPriceKz!);
      if (params.promoStartAt?.trim()) payload.promoStartAt = params.promoStartAt.trim().slice(0, 32);
      if (params.promoEndAt?.trim()) payload.promoEndAt = params.promoEndAt.trim().slice(0, 32);
    }

    await updateDoc(doc(db, 'offers', params.offer.id), payload);

    const priceChanged =
      params.normalPriceKz !== params.offer.normalPriceKz ||
      (hasValidPromo ? params.promoPriceKz : undefined) !== params.offer.promoPriceKz;

    if (priceChanged) {
      const histId = makeEntityId('ph');
      const histPayload: Record<string, unknown> = {
        id: histId,
        offerId: params.offer.id,
        productId: params.offer.productId,
        storeId: params.offer.storeId,
        storeName: params.offer.storeName,
        previousPriceKz: params.offer.normalPriceKz,
        newPriceKz: Math.round(params.normalPriceKz),
        changedByUid: params.ownerUid,
        changedByRole: 'store',
        note: sanitizeText(params.note || 'Atualização de preço pela loja', 300),
        createdAt: serverTimestamp(),
      };
      if (params.productName) histPayload.productName = sanitizeText(params.productName, 160);
      if (hasValidPromo) histPayload.promoPriceKz = Math.round(params.promoPriceKz!);
      await setDoc(doc(db, 'priceHistory', histId), histPayload);
    }

    await recordAuditLog({
      entityType: 'offer',
      entityId: params.offer.id,
      action: priceChanged ? 'preco_atualizado_loja' : 'disponibilidade_confirmada_loja',
      status: params.status,
      actorUid: params.ownerUid,
      actorRole: 'store',
      actorEmail: params.ownerEmail,
      changesSummary: `${params.offer.normalPriceKz} Kz -> ${Math.round(params.normalPriceKz)} Kz`,
    });

    if (hasValidPromo && priceChanged && params.status === 'active') {
      void getDoc(doc(db, 'products', params.offer.productId))
        .then((pSnap) => {
          if (!pSnap.exists()) return;
          const p = pSnap.data() as Product;
          return notifyPromoWatchers({
            offerId: params.offer.id,
            productId: params.offer.productId,
            productName: p.name || params.productName || 'Produto',
            brand: p.brand || '',
            model: p.model || '',
            sizeOrCapacity: p.sizeOrCapacity,
            referenceCode: p.referenceCode,
            imageUrl: p.imageUrl,
            normalPriceKz: Math.round(params.normalPriceKz),
            promoPriceKz: Math.round(params.promoPriceKz!),
            hasPromotion: true,
            promoStartAt: params.promoStartAt,
            promoEndAt: params.promoEndAt,
            availabilityStatus: params.availabilityStatus,
            storeName: params.offer.storeName,
            actorUid: params.ownerUid,
          });
        })
        .catch(() => {});
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function listStorePriceHistory(ownerUid: string): Promise<PriceHistoryEntry[]> {
  try {
    const q = query(
      collection(db, 'priceHistory'),
      where('changedByUid', '==', ownerUid),
      limit(60)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as PriceHistoryEntry)
      .sort((a, b) => (timestampToDate(b.createdAt)?.getTime() || 0) - (timestampToDate(a.createdAt)?.getTime() || 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'priceHistory');
  }
}

export async function listSoughtProductRequests(): Promise<ProductRequest[]> {
  try {
    const q = query(collection(db, 'productRequests'), limit(40));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as ProductRequest) }))
      .sort((a, b) => (timestampToDate(b.createdAt)?.getTime() || 0) - (timestampToDate(a.createdAt)?.getTime() || 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'productRequests');
  }
}
