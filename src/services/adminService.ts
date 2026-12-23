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
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../config/firebase';
import { timestampToDate } from '../lib/formatters';
import { makeEntityId, thirtyDaysFromNow } from '../lib/media';
import { sanitizeText } from '../lib/validation';
import type {
  AuditLog,
  AuthorizedCooperator,
  CooperatorSubmission,
  NotificationType,
  Offer,
  Product,
  Store,
  StoreApplication,
  StoreApplicationStatus,
  UserProfile,
} from '../types/domain';
import { notifyPromoWatchers } from './promoAlertService';
import { fulfillMatchingSoughtProducts } from './soughtService';
import { recordAuditLog } from './storeService';

async function sendUserNotification(params: {
  userId: string;
  title: string;
  body: string;
  type: NotificationType;
  relatedId?: string;
  targetView?: string;
  targetId?: string;
  imageUrl?: string;
}): Promise<void> {
  const notifId = makeEntityId('ntf');
  try {
    const payload: Record<string, unknown> = {
      userId: params.userId,
      title: sanitizeText(params.title, 120),
      body: sanitizeText(params.body, 500),
      type: params.type,
      read: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (params.relatedId) payload.relatedId = params.relatedId;
    if (params.targetView) payload.targetView = params.targetView;
    if (params.targetId) payload.targetId = params.targetId;
    if (params.imageUrl && params.imageUrl.length <= 280000) payload.imageUrl = params.imageUrl;
    await setDoc(doc(db, 'users', params.userId, 'notifications', notifId), payload);
  } catch {
    // Non-blocking notification
  }
}

export async function listAllUsersAdmin(): Promise<UserProfile[]> {
  try {
    const snap = await getDocs(query(collection(db, 'users'), limit(200)));
    return snap.docs.map((d) => d.data() as UserProfile);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }
}

export async function listAllProductsAdmin(): Promise<Product[]> {
  try {
    const snap = await getDocs(query(collection(db, 'products'), limit(150)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Product, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'products');
  }
}

export async function listAllStoreApplications(): Promise<StoreApplication[]> {
  try {
    const snap = await getDocs(query(collection(db, 'storeApplications'), limit(60)));
    return snap.docs
      .map((d) => d.data() as StoreApplication)
      .sort((a, b) => (timestampToDate(b.updatedAt)?.getTime() || 0) - (timestampToDate(a.updatedAt)?.getTime() || 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'storeApplications');
  }
}

export async function listAllAuthorizedCooperators(): Promise<AuthorizedCooperator[]> {
  try {
    const snap = await getDocs(query(collection(db, 'authorizedCooperators'), limit(80)));
    return snap.docs
      .map((d) => d.data() as AuthorizedCooperator)
      .sort((a, b) => (timestampToDate(b.createdAt)?.getTime() || 0) - (timestampToDate(a.createdAt)?.getTime() || 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'authorizedCooperators');
  }
}

export async function listAllCooperatorSubmissions(): Promise<CooperatorSubmission[]> {
  try {
    const snap = await getDocs(query(collection(db, 'cooperatorSubmissions'), limit(100)));
    return snap.docs
      .map((d) => d.data() as CooperatorSubmission)
      .sort((a, b) => (timestampToDate(b.updatedAt)?.getTime() || 0) - (timestampToDate(a.updatedAt)?.getTime() || 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'cooperatorSubmissions');
  }
}

export async function listAllStoresAdmin(): Promise<Store[]> {
  try {
    const snap = await getDocs(query(collection(db, 'stores'), limit(80)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Store, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'stores');
  }
}

export async function listAllOffersAdmin(): Promise<Offer[]> {
  try {
    const snap = await getDocs(query(collection(db, 'offers'), limit(120)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Offer, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'offers');
  }
}

export async function listAuditLogsAdmin(): Promise<AuditLog[]> {
  try {
    const snap = await getDocs(query(collection(db, 'auditLogs'), limit(120)));
    return snap.docs
      .map((d) => d.data() as AuditLog)
      .sort((a, b) => (timestampToDate(b.createdAt)?.getTime() || 0) - (timestampToDate(a.createdAt)?.getTime() || 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'auditLogs');
  }
}

export async function authorizeCooperatorEmail(params: {
  fullName: string;
  email: string;
  notes?: string;
  adminUid: string;
  adminEmail: string;
}): Promise<string> {
  const normalizedEmail = params.email.trim().toLowerCase();
  const authId = makeEntityId('coop');
  const path = `authorizedCooperators/${authId}`;

  try {
    const payload: Record<string, unknown> = {
      id: authId,
      fullName: sanitizeText(params.fullName, 120),
      email: sanitizeText(normalizedEmail, 160),
      status: 'active',
      authorizedByUid: params.adminUid,
      authorizedByEmail: sanitizeText(params.adminEmail, 160),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (params.notes?.trim()) payload.notes = sanitizeText(params.notes, 300);

    await setDoc(doc(db, 'authorizedCooperators', authId), payload);

    await recordAuditLog({
      entityType: 'cooperator_auth',
      entityId: authId,
      action: 'cooperador_autorizado',
      status: 'active',
      actorUid: params.adminUid,
      actorRole: 'admin',
      actorEmail: params.adminEmail,
      changesSummary: `${params.fullName} (${normalizedEmail})`,
    });

    return authId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function toggleCooperatorAuthStatus(
  auth: AuthorizedCooperator,
  nextStatus: 'active' | 'revoked',
  adminUid: string,
  adminEmail: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'authorizedCooperators', auth.id), {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });

    if (auth.claimedByUid) {
      await updateDoc(doc(db, 'users', auth.claimedByUid), {
        role: nextStatus === 'active' ? 'cooperator' : 'consumer',
        updatedAt: serverTimestamp(),
      });
    }

    await recordAuditLog({
      entityType: 'cooperator_auth',
      entityId: auth.id,
      action: nextStatus === 'active' ? 'cooperador_reativado' : 'cooperador_revogado',
      status: nextStatus,
      actorUid: adminUid,
      actorRole: 'admin',
      actorEmail: adminEmail,
      changesSummary: `${auth.fullName} (${auth.email})`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `authorizedCooperators/${auth.id}`);
  }
}

export async function decideStoreApplication(params: {
  application: StoreApplication;
  status: StoreApplicationStatus;
  reviewNote: string;
  adminUid: string;
  adminEmail: string;
}): Promise<string | undefined> {
  const { application, status, reviewNote, adminUid, adminEmail } = params;
  try {
    let createdStoreId = application.approvedStoreId;

    if (status === 'approved' && !createdStoreId) {
      createdStoreId = makeEntityId('str');
      const storePayload: Record<string, unknown> = {
        id: createdStoreId,
        name: sanitizeText(application.commercialName, 120),
        legalName: sanitizeText(application.legalName, 160),
        nif: sanitizeText(application.nif, 40),
        province: sanitizeText(application.province, 64),
        municipality: sanitizeText(application.municipality, 64),
        address: sanitizeText(application.address, 240),
        phone: sanitizeText(application.phone, 32),
        ownerId: application.ownerId,
        verificationStatus: 'approved',
        categoryIds: (application.categoryIds || []).slice(0, 10),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (application.neighborhood) storePayload.neighborhood = sanitizeText(application.neighborhood, 80);
      if (application.openingHours) storePayload.openingHours = sanitizeText(application.openingHours, 120);
      if (application.description) storePayload.description = sanitizeText(application.description, 600);

      await setDoc(doc(db, 'stores', createdStoreId), storePayload);

      await updateDoc(doc(db, 'users', application.ownerId), {
        role: 'store',
        storeId: createdStoreId,
        updatedAt: serverTimestamp(),
      });
    } else if (status === 'suspended' && createdStoreId) {
      await updateDoc(doc(db, 'stores', createdStoreId), {
        verificationStatus: 'suspended',
        updatedAt: serverTimestamp(),
      });
    } else if (status === 'approved' && createdStoreId) {
      await updateDoc(doc(db, 'stores', createdStoreId), {
        verificationStatus: 'approved',
        updatedAt: serverTimestamp(),
      });
    }

    const appUpdate: Record<string, unknown> = {
      status,
      reviewNote: sanitizeText(reviewNote || '', 500),
      reviewedByUid: adminUid,
      reviewedByEmail: sanitizeText(adminEmail, 160),
      reviewedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (createdStoreId) appUpdate.approvedStoreId = createdStoreId;

    await updateDoc(doc(db, 'storeApplications', application.id), appUpdate);

    await sendUserNotification({
      userId: application.ownerId,
      title: `Candidatura de loja: ${application.commercialName}`,
      body:
        status === 'approved'
          ? 'A sua loja foi verificada e aprovada pela equipa PreçoCerto. O Painel da Loja já está ativo.'
          : reviewNote || `Estado atualizado para ${status}.`,
      type: status === 'correction_requested' ? 'correction_requested' : status === 'approved' ? 'submission_approved' : status === 'rejected' ? 'submission_rejected' : 'account',
      relatedId: createdStoreId || application.id,
      targetView: status === 'approved' ? 'store_panel' : 'store_apply',
      targetId: createdStoreId || application.id,
    });

    await recordAuditLog({
      entityType: 'store_application',
      entityId: application.id,
      action: `candidatura_${status}`,
      status,
      previousStatus: application.status,
      newStatus: status,
      actorUid: adminUid,
      actorRole: 'admin',
      actorEmail: adminEmail,
      reason: reviewNote || undefined,
      changesSummary: `Loja: ${application.commercialName}`,
    });

    return createdStoreId;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `storeApplications/${application.id}`);
  }
}

export async function decideCooperatorSubmission(params: {
  submission: CooperatorSubmission;
  decision: 'approved' | 'rejected' | 'correction_requested';
  reviewNote: string;
  adminUid: string;
  adminEmail: string;
}): Promise<void> {
  const { submission, decision, reviewNote, adminUid, adminEmail } = params;
  try {
    if (decision === 'approved') {
      const hasValidPromo =
        submission.hasPromotion &&
        typeof submission.promoPriceKz === 'number' &&
        submission.promoPriceKz > 0 &&
        submission.promoPriceKz < submission.normalPriceKz;

      if (submission.actionType === 'edit' && submission.targetOfferId) {
        // Apply approved revision onto the existing live offer
        const offerUpdate: Record<string, unknown> = {
          normalPriceKz: Math.round(submission.normalPriceKz),
          hasPromotion: hasValidPromo,
          availabilityStatus: submission.availabilityStatus,
          storeName: sanitizeText(submission.storeName, 120),
          storeAddress: sanitizeText(submission.address, 240),
          province: sanitizeText(submission.province, 64),
          municipality: sanitizeText(submission.municipality, 64),
          collectedAt: submission.collectedAt,
          lastConfirmedAt: serverTimestamp(),
          expiresConfirmAt: Timestamp.fromDate(thirtyDaysFromNow()),
          updatedAt: serverTimestamp(),
        };
        if (hasValidPromo) offerUpdate.promoPriceKz = Math.round(submission.promoPriceKz!);
        if (submission.allowPhoneDisplay && submission.storePhone) {
          offerUpdate.storePhone = sanitizeText(submission.storePhone, 32);
        }

        await updateDoc(doc(db, 'offers', submission.targetOfferId), offerUpdate);

        if (submission.targetProductId) {
          const prodUpdate: Record<string, unknown> = {
            name: sanitizeText(submission.productName, 160),
            brand: sanitizeText(submission.brand, 80),
            model: sanitizeText(submission.model, 80),
            equivalenceKey: submission.equivalenceKey,
            updatedAt: serverTimestamp(),
          };
          if (submission.sizeOrCapacity) prodUpdate.sizeOrCapacity = submission.sizeOrCapacity;
          if (submission.imageDataUrl) prodUpdate.imageUrl = submission.imageDataUrl;
          else if (submission.imageUrl) prodUpdate.imageUrl = submission.imageUrl;
          await updateDoc(doc(db, 'products', submission.targetProductId), prodUpdate);
        }

        const histId = makeEntityId('ph');
        const histPayload: Record<string, unknown> = {
          id: histId,
          offerId: submission.targetOfferId,
          productId: submission.targetProductId || submission.targetOfferId,
          productName: sanitizeText(submission.productName, 160),
          storeId: `ext-${submission.id}`,
          storeName: sanitizeText(submission.storeName, 120),
          newPriceKz: Math.round(submission.normalPriceKz),
          changedByUid: submission.cooperatorUid,
          changedByRole: 'cooperator',
          note: `Alteração aprovada por ${adminEmail}`,
          createdAt: serverTimestamp(),
        };
        if (submission.previousPriceKz) histPayload.previousPriceKz = Math.round(submission.previousPriceKz);
        if (hasValidPromo) histPayload.promoPriceKz = Math.round(submission.promoPriceKz!);
        await setDoc(doc(db, 'priceHistory', histId), histPayload);

        if (hasValidPromo) {
          void notifyPromoWatchers({
            offerId: submission.targetOfferId,
            productId: submission.targetProductId || submission.targetOfferId,
            productName: submission.productName,
            brand: submission.brand,
            model: submission.model,
            sizeOrCapacity: submission.sizeOrCapacity,
            referenceCode: submission.referenceCode,
            imageUrl: submission.imageDataUrl || submission.imageUrl,
            normalPriceKz: Math.round(submission.normalPriceKz),
            promoPriceKz: Math.round(submission.promoPriceKz!),
            hasPromotion: true,
            availabilityStatus: submission.availabilityStatus,
            storeName: submission.storeName,
            actorUid: adminUid,
          });
        }
      } else {
        // New publication: create canonical product + active offer
        const productId = makeEntityId('prd');
        const offerId = makeEntityId('ofr');
        const storeRefId = `ext-${submission.id.slice(0, 24)}`;

        const productPayload: Record<string, unknown> = {
          id: productId,
          name: sanitizeText(submission.productName, 160),
          categoryId: sanitizeText(submission.categoryId, 64),
          brand: sanitizeText(submission.brand, 80),
          model: sanitizeText(submission.model, 80),
          equivalenceKey: submission.equivalenceKey,
          publicationOrigin: 'cooperator',
          status: 'active',
          createdBy: submission.cooperatorUid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (submission.subcategory) productPayload.subcategory = submission.subcategory;
        if (submission.referenceCode) productPayload.referenceCode = submission.referenceCode;
        if (submission.sizeOrCapacity) productPayload.sizeOrCapacity = submission.sizeOrCapacity;
        if (submission.specifications) productPayload.specifications = submission.specifications;
        if (submission.imageDataUrl) productPayload.imageUrl = submission.imageDataUrl;
        else if (submission.imageUrl) productPayload.imageUrl = submission.imageUrl;

        await setDoc(doc(db, 'products', productId), productPayload);

        const offerPayload: Record<string, unknown> = {
          id: offerId,
          productId,
          equivalenceKey: submission.equivalenceKey,
          storeId: storeRefId,
          storeName: sanitizeText(submission.storeName, 120),
          storeAddress: sanitizeText(submission.address, 240),
          isStoreVerified: false,
          province: sanitizeText(submission.province, 64),
          municipality: sanitizeText(submission.municipality, 64),
          normalPriceKz: Math.round(submission.normalPriceKz),
          hasPromotion: hasValidPromo,
          availabilityStatus: submission.availabilityStatus,
          publicationOrigin: 'cooperator',
          status: 'active',
          createdBy: submission.cooperatorUid,
          collectedAt: submission.collectedAt,
          lastConfirmedAt: serverTimestamp(),
          expiresConfirmAt: Timestamp.fromDate(thirtyDaysFromNow()),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (submission.allowPhoneDisplay && submission.storePhone) {
          offerPayload.storePhone = sanitizeText(submission.storePhone, 32);
        }
        if (hasValidPromo) offerPayload.promoPriceKz = Math.round(submission.promoPriceKz!);

        await setDoc(doc(db, 'offers', offerId), offerPayload);

        const histId = makeEntityId('ph');
        await setDoc(doc(db, 'priceHistory', histId), {
          id: histId,
          offerId,
          productId,
          productName: sanitizeText(submission.productName, 160),
          storeId: storeRefId,
          storeName: sanitizeText(submission.storeName, 120),
          newPriceKz: Math.round(submission.normalPriceKz),
          changedByUid: submission.cooperatorUid,
          changedByRole: 'cooperator',
          note: `Submissão aprovada por ${adminEmail}`,
          createdAt: serverTimestamp(),
        });

        // Notify matching sought-product watchers ONCE (only after admin approval + available stock)
        const effectivePrice = hasValidPromo
          ? Math.round(submission.promoPriceKz!)
          : Math.round(submission.normalPriceKz);
        await fulfillMatchingSoughtProducts({
          productId,
          offerId,
          productName: submission.productName,
          brand: submission.brand,
          model: submission.model,
          sizeOrCapacity: submission.sizeOrCapacity,
          referenceCode: submission.referenceCode,
          imageUrl: submission.imageDataUrl || submission.imageUrl,
          storeName: submission.storeName,
          province: submission.province,
          municipality: submission.municipality,
          effectivePriceKz: effectivePrice,
          availabilityStatus: submission.availabilityStatus,
          actorUid: adminUid,
          actorRole: 'admin',
          actorEmail: adminEmail,
        });

        if (hasValidPromo) {
          void notifyPromoWatchers({
            offerId,
            productId,
            productName: submission.productName,
            brand: submission.brand,
            model: submission.model,
            sizeOrCapacity: submission.sizeOrCapacity,
            referenceCode: submission.referenceCode,
            imageUrl: submission.imageDataUrl || submission.imageUrl,
            normalPriceKz: Math.round(submission.normalPriceKz),
            promoPriceKz: Math.round(submission.promoPriceKz!),
            hasPromotion: true,
            availabilityStatus: submission.availabilityStatus,
            storeName: submission.storeName,
            actorUid: adminUid,
          });
        }
      }
    }

    await updateDoc(doc(db, 'cooperatorSubmissions', submission.id), {
      status: decision,
      reviewNote: sanitizeText(reviewNote || '', 500),
      reviewedByUid: adminUid,
      reviewedByEmail: sanitizeText(adminEmail, 160),
      reviewedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await sendUserNotification({
      userId: submission.cooperatorUid,
      title: `Submissão ${decision === 'approved' ? 'aprovada' : decision === 'rejected' ? 'rejeitada' : 'com pedido de correção'}`,
      body: `${submission.productName}: ${
        decision === 'approved'
          ? 'A publicação está agora visível para os consumidores.'
          : reviewNote || 'Consulte os detalhes no Painel do Cooperador.'
      }`,
      type:
        decision === 'approved'
          ? 'submission_approved'
          : decision === 'rejected'
          ? 'submission_rejected'
          : 'correction_requested',
      relatedId: submission.id,
      targetView: 'cooperator_panel',
      targetId: submission.id,
    });

    await recordAuditLog({
      entityType: 'cooperator_submission',
      entityId: submission.id,
      action: `submissao_${decision}`,
      status: decision,
      previousStatus: submission.status,
      newStatus: decision,
      actorUid: adminUid,
      actorRole: 'admin',
      actorEmail: adminEmail,
      reason: reviewNote || undefined,
      changesSummary: `${submission.productName} (${submission.actionType}) — ${submission.normalPriceKz} Kz`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `cooperatorSubmissions/${submission.id}`);
  }
}

export async function toggleStoreStatusAdmin(
  store: Store,
  nextStatus: 'approved' | 'suspended',
  adminUid: string,
  adminEmail: string,
  reason?: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'stores', store.id), {
      verificationStatus: nextStatus,
      updatedAt: serverTimestamp(),
    });
    await recordAuditLog({
      entityType: 'store',
      entityId: store.id,
      action: nextStatus === 'suspended' ? 'loja_suspensa' : 'loja_reativada',
      status: nextStatus,
      actorUid: adminUid,
      actorRole: 'admin',
      actorEmail: adminEmail,
      reason: reason || undefined,
      changesSummary: store.name,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `stores/${store.id}`);
  }
}

export async function toggleOfferStatusAdmin(
  offer: Offer,
  nextStatus: 'active' | 'archived',
  adminUid: string,
  adminEmail: string,
  reason?: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'offers', offer.id), {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
    await recordAuditLog({
      entityType: 'offer',
      entityId: offer.id,
      action: nextStatus === 'archived' ? 'oferta_ocultada_admin' : 'oferta_reativada_admin',
      status: nextStatus,
      actorUid: adminUid,
      actorRole: 'admin',
      actorEmail: adminEmail,
      reason: reason || undefined,
      changesSummary: `${offer.storeName} — ${offer.normalPriceKz} Kz`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `offers/${offer.id}`);
  }
}
