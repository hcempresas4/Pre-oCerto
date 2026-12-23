import {
  collection,
  doc,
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
import { timestampToDate } from '../lib/formatters';
import { buildEquivalenceKey, makeEntityId, thirtyDaysFromNow } from '../lib/media';
import { sanitizeText } from '../lib/validation';
import type {
  AvailabilityStatus,
  CooperatorSubmission,
  Offer,
  SubmissionActionType,
} from '../types/domain';
import { notifyPromoWatchers } from './promoAlertService';
import { fulfillMatchingSoughtProducts } from './soughtService';
import { recordAuditLog } from './storeService';

export interface CooperatorSubmissionInput {
  cooperatorUid: string;
  cooperatorName: string;
  cooperatorEmail: string;
  actionType: SubmissionActionType;
  targetOfferId?: string;
  targetProductId?: string;
  previousPriceKz?: number;
  productName: string;
  categoryId: string;
  subcategory?: string;
  brand: string;
  model: string;
  referenceCode?: string;
  sizeOrCapacity?: string;
  specifications?: Record<string, string>;
  imageDataUrl?: string;
  imageUrl?: string;
  evidenceDataUrl?: string;
  normalPriceKz: number;
  promoPriceKz?: number;
  hasPromotion: boolean;
  storeName: string;
  province: string;
  municipality: string;
  address: string;
  storePhone?: string;
  allowPhoneDisplay: boolean;
  collectedAt: string;
  availabilityStatus: AvailabilityStatus;
}

export async function createCooperatorSubmission(
  input: CooperatorSubmissionInput
): Promise<string> {
  const submissionId = makeEntityId('csub');
  const path = `cooperatorSubmissions/${submissionId}`;
  const equivalenceKey = buildEquivalenceKey({
    brand: input.brand,
    model: input.model,
    sizeOrCapacity: input.sizeOrCapacity,
    referenceCode: input.referenceCode,
  });

  try {
    const hasValidPromo =
      input.hasPromotion &&
      typeof input.promoPriceKz === 'number' &&
      input.promoPriceKz > 0 &&
      input.promoPriceKz < input.normalPriceKz;

    const payload: Record<string, unknown> = {
      id: submissionId,
      cooperatorUid: input.cooperatorUid,
      cooperatorName: sanitizeText(input.cooperatorName, 120),
      cooperatorEmail: sanitizeText(input.cooperatorEmail, 160),
      actionType: input.actionType,
      status: 'pending',
      productName: sanitizeText(input.productName, 160),
      categoryId: sanitizeText(input.categoryId, 64),
      brand: sanitizeText(input.brand, 80),
      model: sanitizeText(input.model, 80),
      equivalenceKey,
      normalPriceKz: Math.round(input.normalPriceKz),
      hasPromotion: hasValidPromo,
      storeName: sanitizeText(input.storeName, 120),
      province: sanitizeText(input.province, 64),
      municipality: sanitizeText(input.municipality, 64),
      address: sanitizeText(input.address, 240),
      allowPhoneDisplay: Boolean(input.allowPhoneDisplay),
      collectedAt: sanitizeText(input.collectedAt, 32),
      availabilityStatus: input.availabilityStatus,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    if (input.targetOfferId) payload.targetOfferId = input.targetOfferId;
    if (input.targetProductId) payload.targetProductId = input.targetProductId;
    if (typeof input.previousPriceKz === 'number' && input.previousPriceKz > 0) {
      payload.previousPriceKz = Math.round(input.previousPriceKz);
    }
    if (input.subcategory?.trim()) payload.subcategory = sanitizeText(input.subcategory, 80);
    if (input.referenceCode?.trim()) payload.referenceCode = sanitizeText(input.referenceCode, 80);
    if (input.sizeOrCapacity?.trim()) payload.sizeOrCapacity = sanitizeText(input.sizeOrCapacity, 80);
    if (input.specifications && Object.keys(input.specifications).length > 0) {
      payload.specifications = input.specifications;
    }
    if (input.imageDataUrl && input.imageDataUrl.length <= 280000) {
      payload.imageDataUrl = input.imageDataUrl;
    }
    if (input.imageUrl && input.imageUrl.length <= 500) {
      payload.imageUrl = input.imageUrl;
    }
    if (input.evidenceDataUrl && input.evidenceDataUrl.length <= 280000) {
      payload.evidenceDataUrl = input.evidenceDataUrl;
    }
    if (hasValidPromo) payload.promoPriceKz = Math.round(input.promoPriceKz!);
    if (input.storePhone?.trim()) payload.storePhone = sanitizeText(input.storePhone, 32);

    await setDoc(doc(db, 'cooperatorSubmissions', submissionId), payload);

    await recordAuditLog({
      entityType: 'cooperator_submission',
      entityId: submissionId,
      action: input.actionType === 'edit' ? 'proposta_alteracao_submetida' : 'nova_submissao_cooperador',
      status: 'pending',
      actorUid: input.cooperatorUid,
      actorRole: 'cooperator',
      actorEmail: input.cooperatorEmail,
      changesSummary: `${input.productName} (${input.storeName}) — ${Math.round(input.normalPriceKz)} Kz`,
    });

    return submissionId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function resubmitCooperatorCorrection(
  submissionId: string,
  input: Omit<CooperatorSubmissionInput, 'actionType' | 'targetOfferId' | 'targetProductId' | 'previousPriceKz'>
): Promise<void> {
  const path = `cooperatorSubmissions/${submissionId}`;
  const equivalenceKey = buildEquivalenceKey({
    brand: input.brand,
    model: input.model,
    sizeOrCapacity: input.sizeOrCapacity,
    referenceCode: input.referenceCode,
  });

  try {
    const hasValidPromo =
      input.hasPromotion &&
      typeof input.promoPriceKz === 'number' &&
      input.promoPriceKz > 0 &&
      input.promoPriceKz < input.normalPriceKz;

    const payload: Record<string, unknown> = {
      status: 'pending',
      productName: sanitizeText(input.productName, 160),
      categoryId: sanitizeText(input.categoryId, 64),
      brand: sanitizeText(input.brand, 80),
      model: sanitizeText(input.model, 80),
      equivalenceKey,
      normalPriceKz: Math.round(input.normalPriceKz),
      hasPromotion: hasValidPromo,
      storeName: sanitizeText(input.storeName, 120),
      province: sanitizeText(input.province, 64),
      municipality: sanitizeText(input.municipality, 64),
      address: sanitizeText(input.address, 240),
      allowPhoneDisplay: Boolean(input.allowPhoneDisplay),
      collectedAt: sanitizeText(input.collectedAt, 32),
      availabilityStatus: input.availabilityStatus,
      updatedAt: serverTimestamp(),
    };
    if (input.subcategory !== undefined) payload.subcategory = sanitizeText(input.subcategory, 80);
    if (input.referenceCode !== undefined) payload.referenceCode = sanitizeText(input.referenceCode, 80);
    if (input.sizeOrCapacity !== undefined) payload.sizeOrCapacity = sanitizeText(input.sizeOrCapacity, 80);
    if (input.specifications) payload.specifications = input.specifications;
    if (input.imageDataUrl && input.imageDataUrl.length <= 280000) payload.imageDataUrl = input.imageDataUrl;
    if (input.evidenceDataUrl && input.evidenceDataUrl.length <= 280000) payload.evidenceDataUrl = input.evidenceDataUrl;
    if (hasValidPromo) payload.promoPriceKz = Math.round(input.promoPriceKz!);
    if (input.storePhone !== undefined) payload.storePhone = sanitizeText(input.storePhone, 32);

    await updateDoc(doc(db, 'cooperatorSubmissions', submissionId), payload);

    await recordAuditLog({
      entityType: 'cooperator_submission',
      entityId: submissionId,
      action: 'correcao_reenviada_cooperador',
      status: 'pending',
      actorUid: input.cooperatorUid,
      actorRole: 'cooperator',
      actorEmail: input.cooperatorEmail,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function listMyCooperatorSubmissions(uid: string): Promise<CooperatorSubmission[]> {
  try {
    const q = query(
      collection(db, 'cooperatorSubmissions'),
      where('cooperatorUid', '==', uid),
      limit(80)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as CooperatorSubmission)
      .sort((a, b) => (timestampToDate(b.updatedAt)?.getTime() || 0) - (timestampToDate(a.updatedAt)?.getTime() || 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'cooperatorSubmissions');
  }
}

export async function listMyPublishedCooperatorOffers(uid: string): Promise<Offer[]> {
  try {
    const q = query(
      collection(db, 'offers'),
      where('createdBy', '==', uid),
      limit(60)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Offer, 'id'>) }))
      .filter((o) => o.publicationOrigin === 'cooperator' && o.status === 'active');
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'offers');
  }
}

/**
 * Confirmação simples de disponibilidade sem alteração de preço/especificação:
 * não exige nova aprovação administrativa.
 */
export async function confirmCooperatorOfferAvailability(
  offer: Offer,
  cooperatorUid: string,
  cooperatorEmail: string,
  availabilityStatus: AvailabilityStatus,
  actorRole: 'cooperator' | 'admin' = 'cooperator'
): Promise<void> {
  const path = `offers/${offer.id}`;
  try {
    await updateDoc(doc(db, 'offers', offer.id), {
      availabilityStatus,
      lastConfirmedAt: serverTimestamp(),
      expiresConfirmAt: Timestamp.fromDate(thirtyDaysFromNow()),
      updatedAt: serverTimestamp(),
    });
    await recordAuditLog({
      entityType: 'offer',
      entityId: offer.id,
      action:
        actorRole === 'admin'
          ? 'disponibilidade_confirmada_admin'
          : 'disponibilidade_confirmada_cooperador',
      status: availabilityStatus,
      actorUid: cooperatorUid,
      actorRole,
      actorEmail: cooperatorEmail,
      changesSummary: `Disponibilidade confirmada sem alteração de preço (${offer.normalPriceKz} Kz)`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Publicação direta no Mercado Geral exclusiva do Administrador Principal (hcempresas4@gmail.com),
 * dispensando aprovação prévia e publicando diretamente no catálogo ativo.
 */
export async function publishGeneralProductDirect(
  input: Omit<CooperatorSubmissionInput, 'actionType' | 'targetOfferId' | 'targetProductId' | 'previousPriceKz'>
): Promise<{ productId: string; offerId: string }> {
  const productId = makeEntityId('prod');
  const offerId = makeEntityId('offer');
  const historyId = makeEntityId('ph');
  const equivalenceKey = buildEquivalenceKey({
    brand: input.brand,
    model: input.model,
    sizeOrCapacity: input.sizeOrCapacity,
    referenceCode: input.referenceCode,
  });

  const hasValidPromo =
    input.hasPromotion &&
    typeof input.promoPriceKz === 'number' &&
    input.promoPriceKz > 0 &&
    input.promoPriceKz < input.normalPriceKz;
  const effectivePriceKz = hasValidPromo ? Math.round(input.promoPriceKz!) : Math.round(input.normalPriceKz);
  const storeSlug = sanitizeText(input.storeName, 60)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'loja';

  const cleanImage = input.imageDataUrl && input.imageDataUrl.length <= 280000
    ? input.imageDataUrl
    : input.imageUrl && input.imageUrl.length <= 500
      ? input.imageUrl
      : undefined;

  const productPayload: Record<string, unknown> = {
    id: productId,
    name: sanitizeText(input.productName, 160),
    categoryId: sanitizeText(input.categoryId, 64),
    brand: sanitizeText(input.brand, 80),
    model: sanitizeText(input.model, 80),
    equivalenceKey,
    status: 'active',
    createdBy: input.cooperatorUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (input.subcategory?.trim()) productPayload.subcategory = sanitizeText(input.subcategory, 80);
  if (input.referenceCode?.trim()) productPayload.referenceCode = sanitizeText(input.referenceCode, 80);
  if (input.sizeOrCapacity?.trim()) productPayload.sizeOrCapacity = sanitizeText(input.sizeOrCapacity, 80);
  if (cleanImage) productPayload.imageUrl = cleanImage;
  if (input.specifications && Object.keys(input.specifications).length > 0) {
    productPayload.specifications = input.specifications;
  }

  const offerPayload: Record<string, unknown> = {
    id: offerId,
    productId,
    equivalenceKey,
    storeId: `admin-geral-${storeSlug}`,
    storeName: sanitizeText(input.storeName, 120),
    isStoreVerified: false,
    province: sanitizeText(input.province, 64),
    municipality: sanitizeText(input.municipality, 64),
    storeAddress: sanitizeText(input.address, 240),
    categoryId: sanitizeText(input.categoryId, 64),
    normalPriceKz: Math.round(input.normalPriceKz),
    hasPromotion: hasValidPromo,
    availabilityStatus: input.availabilityStatus,
    publicationOrigin: 'admin',
    status: 'active',
    createdBy: input.cooperatorUid,
    approvedBy: input.cooperatorUid,
    approvedAt: serverTimestamp(),
    lastConfirmedAt: serverTimestamp(),
    expiresConfirmAt: Timestamp.fromDate(thirtyDaysFromNow()),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (input.subcategory?.trim()) offerPayload.subcategory = sanitizeText(input.subcategory, 80);
  if (hasValidPromo) offerPayload.promoPriceKz = Math.round(input.promoPriceKz!);
  if (input.allowPhoneDisplay && input.storePhone?.trim()) {
    offerPayload.storePhone = sanitizeText(input.storePhone, 32);
  }

  const historyPayload: Record<string, unknown> = {
    id: historyId,
    offerId,
    productId,
    storeId: offerPayload.storeId,
    storeName: offerPayload.storeName,
    normalPriceKz: Math.round(input.normalPriceKz),
    effectivePriceKz,
    hasPromotion: hasValidPromo,
    recordedByUid: input.cooperatorUid,
    recordedByRole: 'admin',
    recordedAt: serverTimestamp(),
  };
  if (hasValidPromo) historyPayload.promoPriceKz = Math.round(input.promoPriceKz!);

  try {
    await setDoc(doc(db, 'products', productId), productPayload);
    await setDoc(doc(db, 'offers', offerId), offerPayload);
    await setDoc(doc(db, 'priceHistory', historyId), historyPayload);

    await recordAuditLog({
      entityType: 'offer',
      entityId: offerId,
      action: 'publicacao_direta_admin_geral',
      status: 'active',
      actorUid: input.cooperatorUid,
      actorRole: 'admin',
      actorEmail: input.cooperatorEmail,
      changesSummary: `${input.productName} (${input.storeName}) — ${effectivePriceKz} Kz publicado diretamente`,
    });

    await fulfillMatchingSoughtProducts({
      productId,
      offerId,
      productName: sanitizeText(input.productName, 160),
      brand: sanitizeText(input.brand, 80),
      model: sanitizeText(input.model, 80),
      sizeOrCapacity: input.sizeOrCapacity,
      referenceCode: input.referenceCode,
      imageUrl: cleanImage,
      storeName: sanitizeText(input.storeName, 120),
      province: sanitizeText(input.province, 64),
      municipality: sanitizeText(input.municipality, 64),
      effectivePriceKz,
      availabilityStatus: input.availabilityStatus,
      actorUid: input.cooperatorUid,
      actorRole: 'admin',
      actorEmail: input.cooperatorEmail,
    });

    if (hasValidPromo) {
      void notifyPromoWatchers({
        offerId,
        productId,
        productName: sanitizeText(input.productName, 160),
        brand: sanitizeText(input.brand, 80),
        model: sanitizeText(input.model, 80),
        sizeOrCapacity: input.sizeOrCapacity,
        referenceCode: input.referenceCode,
        imageUrl: cleanImage,
        normalPriceKz: Math.round(input.normalPriceKz),
        promoPriceKz: Math.round(input.promoPriceKz!),
        hasPromotion: true,
        availabilityStatus: input.availabilityStatus,
        storeName: sanitizeText(input.storeName, 120),
        actorUid: input.cooperatorUid,
      });
    }

    return { productId, offerId };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `offers/${offerId}`);
  }
}

export async function updateGeneralOfferDirectAdmin(params: {
  offer: Offer;
  productId?: string;
  normalPriceKz: number;
  hasPromotion: boolean;
  promoPriceKz?: number;
  availabilityStatus: AvailabilityStatus;
  storeName: string;
  province: string;
  municipality: string;
  address: string;
  storePhone?: string;
  allowPhoneDisplay: boolean;
  actorUid: string;
  actorEmail: string;
}): Promise<void> {
  const path = `offers/${params.offer.id}`;
  const hasValidPromo =
    params.hasPromotion &&
    typeof params.promoPriceKz === 'number' &&
    params.promoPriceKz > 0 &&
    params.promoPriceKz < params.normalPriceKz;
  const effectivePriceKz = hasValidPromo
    ? Math.round(params.promoPriceKz!)
    : Math.round(params.normalPriceKz);
  const priceChanged =
    Math.round(params.normalPriceKz) !== params.offer.normalPriceKz ||
    hasValidPromo !== params.offer.hasPromotion ||
    (hasValidPromo ? Math.round(params.promoPriceKz!) : undefined) !== params.offer.promoPriceKz;

  const updatePayload: Record<string, unknown> = {
    storeName: sanitizeText(params.storeName, 120),
    province: sanitizeText(params.province, 64),
    municipality: sanitizeText(params.municipality, 64),
    storeAddress: sanitizeText(params.address, 240),
    normalPriceKz: Math.round(params.normalPriceKz),
    hasPromotion: hasValidPromo,
    availabilityStatus: params.availabilityStatus,
    status: 'active',
    lastConfirmedAt: serverTimestamp(),
    expiresConfirmAt: Timestamp.fromDate(thirtyDaysFromNow()),
    updatedAt: serverTimestamp(),
  };
  if (hasValidPromo) {
    updatePayload.promoPriceKz = Math.round(params.promoPriceKz!);
  }
  if (params.allowPhoneDisplay && params.storePhone?.trim()) {
    updatePayload.storePhone = sanitizeText(params.storePhone, 32);
  }

  try {
    await updateDoc(doc(db, 'offers', params.offer.id), updatePayload);
    if (priceChanged) {
      const historyId = makeEntityId('ph');
      const historyPayload: Record<string, unknown> = {
        id: historyId,
        offerId: params.offer.id,
        productId: params.productId || params.offer.productId,
        storeId: params.offer.storeId,
        storeName: sanitizeText(params.storeName, 120),
        previousPriceKz: params.offer.normalPriceKz,
        normalPriceKz: Math.round(params.normalPriceKz),
        effectivePriceKz,
        hasPromotion: hasValidPromo,
        recordedByUid: params.actorUid,
        recordedByRole: 'admin',
        recordedAt: serverTimestamp(),
      };
      if (hasValidPromo) historyPayload.promoPriceKz = Math.round(params.promoPriceKz!);
      await setDoc(doc(db, 'priceHistory', historyId), historyPayload);
    }
    await recordAuditLog({
      entityType: 'offer',
      entityId: params.offer.id,
      action: 'oferta_atualizada_direto_admin',
      status: 'active',
      actorUid: params.actorUid,
      actorRole: 'admin',
      actorEmail: params.actorEmail,
      changesSummary: `${params.storeName}: ${params.offer.normalPriceKz} Kz → ${Math.round(params.normalPriceKz)} Kz`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
