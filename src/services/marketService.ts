import {
  collection,
  deleteDoc,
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
import { INITIAL_SPECIFIC_MARKETS } from '../data/categories';
import { timestampToDate } from '../lib/formatters';
import { buildEquivalenceKey, makeEntityId, thirtyDaysFromNow } from '../lib/media';
import { sanitizeText } from '../lib/validation';
import type {
  AvailabilityStatus,
  InternalProductLocation,
  MarketCollaboratorAuth,
  Offer,
  SpecificMarket,
} from '../types/domain';
import { notifyPromoWatchers } from './promoAlertService';
import { recordAuditLog } from './storeService';

function toMarketSlug(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

export async function listActiveMarkets(): Promise<SpecificMarket[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'markets'), where('status', '==', 'active'), limit(60))
    );
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<SpecificMarket, 'id'>) }))
      .sort((a, b) => a.name.localeCompare(b.name, 'pt'));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'markets');
  }
}

export async function listAllMarketsAdmin(): Promise<SpecificMarket[]> {
  try {
    const snap = await getDocs(query(collection(db, 'markets'), limit(100)));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<SpecificMarket, 'id'>) }))
      .sort((a, b) => a.name.localeCompare(b.name, 'pt'));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'markets');
  }
}

export async function fetchMarketById(marketId: string): Promise<SpecificMarket | null> {
  try {
    const snap = await getDoc(doc(db, 'markets', marketId));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as Omit<SpecificMarket, 'id'>) };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `markets/${marketId}`);
  }
}

export async function seedInitialMarketsAdmin(
  adminUid: string,
  adminEmail: string
): Promise<number> {
  let created = 0;
  try {
    for (const seed of INITIAL_SPECIFIC_MARKETS) {
      const ref = doc(db, 'markets', seed.id);
      const existing = await getDoc(ref);
      if (existing.exists()) continue;

      const payload: Record<string, unknown> = {
        id: seed.id,
        name: sanitizeText(seed.name, 120),
        description: sanitizeText(seed.description, 800),
        province: sanitizeText(seed.province, 64),
        municipality: sanitizeText(seed.municipality, 64),
        status: 'active',
        createdBy: adminUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (seed.district) payload.district = sanitizeText(seed.district, 80);
      if (seed.neighborhood) payload.neighborhood = sanitizeText(seed.neighborhood, 80);
      if (seed.street) payload.street = sanitizeText(seed.street, 160);
      if (seed.buildingRef) payload.buildingRef = sanitizeText(seed.buildingRef, 160);
      if (seed.howToGetThere) payload.howToGetThere = sanitizeText(seed.howToGetThere, 500);
      if (seed.openingHours) payload.openingHours = sanitizeText(seed.openingHours, 160);

      await setDoc(ref, payload);
      created += 1;
    }

    if (created > 0) {
      await recordAuditLog({
        entityType: 'market',
        entityId: 'initial-markets-seed',
        action: 'mercados_iniciais_criados',
        status: 'active',
        actorUid: adminUid,
        actorRole: 'admin',
        actorEmail: adminEmail,
        changesSummary: `${created} mercados iniciais criados`,
      });
    }

    return created;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'markets');
  }
}

export interface SaveMarketInput {
  id?: string;
  name: string;
  description?: string;
  imageUrl?: string;
  province: string;
  municipality: string;
  district?: string;
  neighborhood?: string;
  street?: string;
  buildingRef?: string;
  howToGetThere?: string;
  latitude?: number;
  longitude?: number;
  contactPhone?: string;
  contactEmail?: string;
  openingHours?: string;
  status: 'active' | 'inactive';
  adminUid: string;
  adminEmail: string;
}

export async function saveMarketAdmin(input: SaveMarketInput): Promise<string> {
  const isEdit = Boolean(input.id);
  const marketId = input.id ? toMarketSlug(input.id) : toMarketSlug(input.name) || makeEntityId('mkt');
  const safeId = marketId.length >= 2 ? marketId : makeEntityId('mkt');

  try {
    const payload: Record<string, unknown> = {
      id: safeId,
      name: sanitizeText(input.name, 120),
      province: sanitizeText(input.province, 64),
      municipality: sanitizeText(input.municipality, 64),
      status: input.status,
      updatedAt: serverTimestamp(),
    };
    if (input.description?.trim()) payload.description = sanitizeText(input.description, 800);
    if (input.imageUrl?.trim()) payload.imageUrl = input.imageUrl.trim().slice(0, 280000);
    if (input.district?.trim()) payload.district = sanitizeText(input.district, 80);
    if (input.neighborhood?.trim()) payload.neighborhood = sanitizeText(input.neighborhood, 80);
    if (input.street?.trim()) payload.street = sanitizeText(input.street, 160);
    if (input.buildingRef?.trim()) payload.buildingRef = sanitizeText(input.buildingRef, 160);
    if (input.howToGetThere?.trim()) payload.howToGetThere = sanitizeText(input.howToGetThere, 500);
    if (typeof input.latitude === 'number' && Number.isFinite(input.latitude)) {
      payload.latitude = input.latitude;
    }
    if (typeof input.longitude === 'number' && Number.isFinite(input.longitude)) {
      payload.longitude = input.longitude;
    }
    if (input.contactPhone?.trim()) payload.contactPhone = sanitizeText(input.contactPhone, 40);
    if (input.contactEmail?.trim()) payload.contactEmail = sanitizeText(input.contactEmail, 160);
    if (input.openingHours?.trim()) payload.openingHours = sanitizeText(input.openingHours, 160);

    if (isEdit) {
      await updateDoc(doc(db, 'markets', safeId), payload);
    } else {
      payload.createdBy = input.adminUid;
      payload.createdAt = serverTimestamp();
      await setDoc(doc(db, 'markets', safeId), payload);
    }

    await recordAuditLog({
      entityType: 'market',
      entityId: safeId,
      action: isEdit ? 'mercado_editado' : 'mercado_criado',
      status: input.status,
      actorUid: input.adminUid,
      actorRole: 'admin',
      actorEmail: input.adminEmail,
      changesSummary: `${input.name} (${input.municipality}, ${input.province})`,
    });

    return safeId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `markets/${safeId}`);
  }
}

export async function toggleMarketStatusAdmin(
  market: SpecificMarket,
  nextStatus: 'active' | 'inactive',
  adminUid: string,
  adminEmail: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'markets', market.id), {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
    await recordAuditLog({
      entityType: 'market',
      entityId: market.id,
      action: nextStatus === 'active' ? 'mercado_ativado' : 'mercado_desativado',
      previousStatus: market.status,
      newStatus: nextStatus,
      actorUid: adminUid,
      actorRole: 'admin',
      actorEmail: adminEmail,
      changesSummary: market.name,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `markets/${market.id}`);
  }
}

export async function listMarketCollaboratorsAdmin(): Promise<MarketCollaboratorAuth[]> {
  try {
    const snap = await getDocs(query(collection(db, 'marketCollaborators'), limit(100)));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<MarketCollaboratorAuth, 'id'>) }))
      .sort((a, b) => (timestampToDate(b.createdAt)?.getTime() || 0) - (timestampToDate(a.createdAt)?.getTime() || 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'marketCollaborators');
  }
}

export async function fetchMyMarketCollaboratorAuth(
  collabId?: string
): Promise<MarketCollaboratorAuth | null> {
  if (!collabId) return null;
  try {
    const snap = await getDoc(doc(db, 'marketCollaborators', collabId));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as Omit<MarketCollaboratorAuth, 'id'>) };
  } catch {
    return null;
  }
}

export async function saveMarketCollaboratorAdmin(params: {
  id?: string;
  fullName: string;
  email: string;
  assignedMarketIds: string[];
  notes?: string;
  status?: 'active' | 'suspended';
  adminUid: string;
  adminEmail: string;
}): Promise<string> {
  const isEdit = Boolean(params.id);
  const collabId = params.id || makeEntityId('mcol');
  const normalizedEmail = params.email.trim().toLowerCase();
  const cleanMarkets = Array.from(new Set(params.assignedMarketIds.filter(Boolean))).slice(0, 50);

  try {
    const payload: Record<string, unknown> = {
      id: collabId,
      fullName: sanitizeText(params.fullName, 120),
      email: sanitizeText(normalizedEmail, 160),
      status: params.status || 'active',
      assignedMarketIds: cleanMarkets,
      updatedAt: serverTimestamp(),
    };
    if (params.notes?.trim()) payload.notes = sanitizeText(params.notes, 300);

    if (isEdit) {
      await updateDoc(doc(db, 'marketCollaborators', collabId), payload);
    } else {
      payload.authorizedByUid = params.adminUid;
      payload.authorizedByEmail = sanitizeText(params.adminEmail, 160);
      payload.createdAt = serverTimestamp();
      await setDoc(doc(db, 'marketCollaborators', collabId), payload);
    }

    await recordAuditLog({
      entityType: 'market_collaborator',
      entityId: collabId,
      action: isEdit ? 'colaborador_mercado_editado' : 'colaborador_mercado_autorizado',
      status: params.status || 'active',
      actorUid: params.adminUid,
      actorRole: 'admin',
      actorEmail: params.adminEmail,
      changesSummary: `${params.fullName} (${normalizedEmail}) — ${cleanMarkets.length} mercado(s)`,
    });

    return collabId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `marketCollaborators/${collabId}`);
  }
}

export async function toggleMarketCollaboratorStatusAdmin(
  collab: MarketCollaboratorAuth,
  nextStatus: 'active' | 'suspended',
  adminUid: string,
  adminEmail: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'marketCollaborators', collab.id), {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
    await recordAuditLog({
      entityType: 'market_collaborator',
      entityId: collab.id,
      action: nextStatus === 'active' ? 'colaborador_mercado_reativado' : 'colaborador_mercado_suspenso',
      previousStatus: collab.status,
      newStatus: nextStatus,
      actorUid: adminUid,
      actorRole: 'admin',
      actorEmail: adminEmail,
      changesSummary: `${collab.fullName} (${collab.email})`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `marketCollaborators/${collab.id}`);
  }
}

export function buildMarketLocationSummary(offer: Pick<Offer, 'internalStoreName' | 'spaceNumber' | 'block' | 'floor' | 'corridor' | 'section'>): string {
  const parts: string[] = [];
  if (offer.internalStoreName) parts.push(`Loja ${offer.internalStoreName}`);
  if (offer.spaceNumber) parts.push(`Espaço ${offer.spaceNumber}`);
  if (offer.block) parts.push(`Bloco ${offer.block}`);
  if (offer.floor) parts.push(`Piso ${offer.floor}`);
  if (offer.corridor) parts.push(`Corredor ${offer.corridor}`);
  if (offer.section) parts.push(`Secção ${offer.section}`);
  return parts.join(' · ');
}

export function canCollaboratorPublishToMarket(
  isAdmin: boolean,
  collab: MarketCollaboratorAuth | null,
  marketId: string
): boolean {
  if (isAdmin) return true;
  if (!collab || collab.status !== 'active') return false;
  return collab.assignedMarketIds.includes(marketId);
}

export interface PublishMarketProductInput {
  market: SpecificMarket;
  productName: string;
  categoryId: string;
  subcategory?: string;
  subSubcategory?: string;
  brand: string;
  model: string;
  referenceCode?: string;
  sizeOrCapacity?: string;
  imageDataUrl?: string;
  normalPriceKz: number;
  hasPromotion: boolean;
  promoPriceKz?: number;
  promoStartAt?: string;
  promoEndAt?: string;
  availabilityStatus: AvailabilityStatus;
  storePhone?: string;
  internalLocation: InternalProductLocation;
  actorUid: string;
  actorEmail: string;
  actorRole: 'admin' | 'cooperator' | 'consumer' | 'store';
}

export async function publishMarketProductDirect(
  input: PublishMarketProductInput
): Promise<{ productId: string; offerId: string }> {
  const productId = makeEntityId('prd');
  const offerId = makeEntityId('ofr');
  const eqKey = buildEquivalenceKey({
    brand: input.brand,
    model: input.model,
    sizeOrCapacity: input.sizeOrCapacity,
    referenceCode: input.referenceCode,
  });

  const displayStoreName = input.internalLocation.internalStoreName?.trim()
    ? `${input.internalLocation.internalStoreName.trim()} (${input.market.name})`
    : input.market.name;

  const hasValidPromo =
    input.hasPromotion &&
    typeof input.promoPriceKz === 'number' &&
    input.promoPriceKz > 0 &&
    input.promoPriceKz < input.normalPriceKz;

  const addressParts = [
    input.market.street,
    input.market.neighborhood,
    input.market.district,
    input.market.municipality,
    input.market.province,
  ].filter(Boolean);

  try {
    const productPayload: Record<string, unknown> = {
      id: productId,
      name: sanitizeText(input.productName, 160),
      categoryId: sanitizeText(input.categoryId, 64),
      brand: sanitizeText(input.brand, 80),
      model: sanitizeText(input.model, 80),
      equivalenceKey: eqKey,
      marketId: input.market.id,
      marketName: sanitizeText(input.market.name, 120),
      publicationOrigin: 'specific_market',
      status: 'active',
      createdBy: input.actorUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (input.subcategory?.trim()) productPayload.subcategory = sanitizeText(input.subcategory, 80);
    if (input.subSubcategory?.trim()) productPayload.subSubcategory = sanitizeText(input.subSubcategory, 80);
    if (input.referenceCode?.trim()) productPayload.referenceCode = sanitizeText(input.referenceCode, 80);
    if (input.sizeOrCapacity?.trim()) productPayload.sizeOrCapacity = sanitizeText(input.sizeOrCapacity, 80);
    if (input.imageDataUrl) productPayload.imageUrl = input.imageDataUrl.slice(0, 280000);

    await setDoc(doc(db, 'products', productId), productPayload);

    const offerPayload: Record<string, unknown> = {
      id: offerId,
      productId,
      equivalenceKey: eqKey,
      storeId: input.market.id,
      storeName: sanitizeText(displayStoreName, 120),
      storeAddress: sanitizeText(addressParts.join(', ') || input.market.name, 240),
      isStoreVerified: false,
      categoryId: sanitizeText(input.categoryId, 64),
      marketId: input.market.id,
      marketName: sanitizeText(input.market.name, 120),
      province: sanitizeText(input.market.province, 64),
      municipality: sanitizeText(input.market.municipality, 64),
      normalPriceKz: Math.round(input.normalPriceKz),
      hasPromotion: hasValidPromo,
      availabilityStatus: input.availabilityStatus,
      publicationOrigin: 'specific_market',
      status: 'active',
      createdBy: input.actorUid,
      collectedAt: new Date().toISOString().slice(0, 10),
      lastConfirmedAt: serverTimestamp(),
      expiresConfirmAt: Timestamp.fromDate(thirtyDaysFromNow()),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    if (input.subcategory?.trim()) offerPayload.subcategory = sanitizeText(input.subcategory, 80);
    if (input.subSubcategory?.trim()) offerPayload.subSubcategory = sanitizeText(input.subSubcategory, 80);
    if (input.storePhone?.trim()) offerPayload.storePhone = sanitizeText(input.storePhone, 32);
    if (hasValidPromo) {
      offerPayload.promoPriceKz = Math.round(input.promoPriceKz!);
      if (input.promoStartAt) offerPayload.promoStartAt = input.promoStartAt;
      if (input.promoEndAt) offerPayload.promoEndAt = input.promoEndAt;
    }

    const loc = input.internalLocation;
    if (loc.internalStoreName?.trim()) offerPayload.internalStoreName = sanitizeText(loc.internalStoreName, 120);
    if (loc.spaceNumber?.trim()) offerPayload.spaceNumber = sanitizeText(loc.spaceNumber, 60);
    if (loc.block?.trim()) offerPayload.block = sanitizeText(loc.block, 60);
    if (loc.floor?.trim()) offerPayload.floor = sanitizeText(loc.floor, 60);
    if (loc.corridor?.trim()) offerPayload.corridor = sanitizeText(loc.corridor, 60);
    if (loc.section?.trim()) offerPayload.section = sanitizeText(loc.section, 80);
    if (loc.internalReference?.trim()) offerPayload.internalReference = sanitizeText(loc.internalReference, 240);

    await setDoc(doc(db, 'offers', offerId), offerPayload);

    const histId = makeEntityId('ph');
    const histPayload: Record<string, unknown> = {
      id: histId,
      offerId,
      productId,
      productName: sanitizeText(input.productName, 160),
      storeId: input.market.id,
      storeName: sanitizeText(displayStoreName, 120),
      newPriceKz: Math.round(input.normalPriceKz),
      changedByUid: input.actorUid,
      changedByRole: input.actorRole,
      note: `Publicação direta no mercado ${input.market.name}`,
      createdAt: serverTimestamp(),
    };
    if (hasValidPromo) histPayload.promoPriceKz = Math.round(input.promoPriceKz!);
    await setDoc(doc(db, 'priceHistory', histId), histPayload);

    await recordAuditLog({
      entityType: 'offer',
      entityId: offerId,
      action: 'publicacao_mercado_especifico',
      status: 'active',
      actorUid: input.actorUid,
      actorRole: input.actorRole,
      actorEmail: input.actorEmail,
      changesSummary: `${input.productName} em ${input.market.name} — ${Math.round(input.normalPriceKz)} Kz`,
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
        imageUrl: input.imageDataUrl,
        normalPriceKz: Math.round(input.normalPriceKz),
        promoPriceKz: Math.round(input.promoPriceKz!),
        hasPromotion: true,
        promoStartAt: input.promoStartAt,
        promoEndAt: input.promoEndAt,
        availabilityStatus: input.availabilityStatus,
        storeName: sanitizeText(displayStoreName, 120),
        marketId: input.market.id,
        marketName: sanitizeText(input.market.name, 120),
        actorUid: input.actorUid,
      });
    }

    return { productId, offerId };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `offers/${offerId}`);
  }
}

export async function confirmMarketOfferAvailability(params: {
  offer: Offer;
  availabilityStatus?: AvailabilityStatus;
  actorUid: string;
  actorEmail: string;
  actorRole: 'admin' | 'cooperator' | 'consumer' | 'store';
}): Promise<void> {
  const { offer } = params;
  const nextAvail = params.availabilityStatus || 'available';
  try {
    await updateDoc(doc(db, 'offers', offer.id), {
      availabilityStatus: nextAvail,
      lastConfirmedAt: serverTimestamp(),
      expiresConfirmAt: Timestamp.fromDate(thirtyDaysFromNow()),
      updatedAt: serverTimestamp(),
    });
    await recordAuditLog({
      entityType: 'offer',
      entityId: offer.id,
      action: 'confirmacao_disponibilidade_mercado',
      status: nextAvail,
      actorUid: params.actorUid,
      actorRole: params.actorRole,
      actorEmail: params.actorEmail,
      changesSummary: `${offer.marketName || offer.storeName} — renovado por 30 dias`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `offers/${offer.id}`);
  }
}

export async function updateMarketOfferDetails(params: {
  offer: Offer;
  normalPriceKz: number;
  hasPromotion: boolean;
  promoPriceKz?: number;
  availabilityStatus: AvailabilityStatus;
  internalLocation: InternalProductLocation;
  actorUid: string;
  actorEmail: string;
  actorRole: 'admin' | 'cooperator' | 'consumer' | 'store';
}): Promise<void> {
  const { offer, internalLocation } = params;
  const hasValidPromo =
    params.hasPromotion &&
    typeof params.promoPriceKz === 'number' &&
    params.promoPriceKz > 0 &&
    params.promoPriceKz < params.normalPriceKz;

  const displayStoreName = internalLocation.internalStoreName?.trim()
    ? `${internalLocation.internalStoreName.trim()} (${offer.marketName || offer.storeName})`
    : offer.marketName || offer.storeName;

  try {
    const updateData: Record<string, unknown> = {
      storeName: sanitizeText(displayStoreName, 120),
      normalPriceKz: Math.round(params.normalPriceKz),
      hasPromotion: hasValidPromo,
      availabilityStatus: params.availabilityStatus,
      lastConfirmedAt: serverTimestamp(),
      expiresConfirmAt: Timestamp.fromDate(thirtyDaysFromNow()),
      updatedAt: serverTimestamp(),
    };
    if (hasValidPromo) updateData.promoPriceKz = Math.round(params.promoPriceKz!);
    if (internalLocation.internalStoreName !== undefined) {
      updateData.internalStoreName = sanitizeText(internalLocation.internalStoreName, 120);
    }
    if (internalLocation.spaceNumber !== undefined) {
      updateData.spaceNumber = sanitizeText(internalLocation.spaceNumber, 60);
    }
    if (internalLocation.block !== undefined) {
      updateData.block = sanitizeText(internalLocation.block, 60);
    }
    if (internalLocation.floor !== undefined) {
      updateData.floor = sanitizeText(internalLocation.floor, 60);
    }
    if (internalLocation.corridor !== undefined) {
      updateData.corridor = sanitizeText(internalLocation.corridor, 60);
    }
    if (internalLocation.section !== undefined) {
      updateData.section = sanitizeText(internalLocation.section, 80);
    }
    if (internalLocation.internalReference !== undefined) {
      updateData.internalReference = sanitizeText(internalLocation.internalReference, 240);
    }

    await updateDoc(doc(db, 'offers', offer.id), updateData);

    if (offer.normalPriceKz !== Math.round(params.normalPriceKz)) {
      const histId = makeEntityId('ph');
      await setDoc(doc(db, 'priceHistory', histId), {
        id: histId,
        offerId: offer.id,
        productId: offer.productId,
        storeId: offer.marketId || offer.storeId,
        storeName: sanitizeText(displayStoreName, 120),
        previousPriceKz: Math.round(offer.normalPriceKz),
        newPriceKz: Math.round(params.normalPriceKz),
        changedByUid: params.actorUid,
        changedByRole: params.actorRole,
        note: 'Preço atualizado no mercado específico',
        createdAt: serverTimestamp(),
      });
    }

    await recordAuditLog({
      entityType: 'offer',
      entityId: offer.id,
      action: 'oferta_mercado_editada',
      status: params.availabilityStatus,
      actorUid: params.actorUid,
      actorRole: params.actorRole,
      actorEmail: params.actorEmail,
      changesSummary: `${offer.marketName || offer.storeName} — ${Math.round(params.normalPriceKz)} Kz`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `offers/${offer.id}`);
  }
}

export async function deleteMarketOfferAdmin(
  offer: Offer,
  adminUid: string,
  adminEmail: string
): Promise<void> {
  try {
    await deleteDoc(doc(db, 'offers', offer.id));
    await recordAuditLog({
      entityType: 'offer',
      entityId: offer.id,
      action: 'oferta_removida_admin',
      status: 'deleted',
      actorUid: adminUid,
      actorRole: 'admin',
      actorEmail: adminEmail,
      changesSummary: `${offer.storeName} (${offer.marketName || 'Geral'}) — ${offer.normalPriceKz} Kz`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `offers/${offer.id}`);
  }
}
