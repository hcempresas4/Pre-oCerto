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
import { db, handleFirestoreError, OperationType } from '../config/firebase';
import { formatKwanza, timestampToDate } from '../lib/formatters';
import { doesProductMatchSought, parseSearchForGrouping } from '../lib/smartGrouping';
import { sanitizeText } from '../lib/validation';
import type { AvailabilityStatus, SoughtProduct, SoughtWatcher } from '../types/domain';
import { recordAuditLog } from './storeService';

export interface RecordNoResultResult {
  soughtId: string;
  groupKey: string;
  alreadyWatching: boolean;
  createdNewGroup: boolean;
}

/**
 * Automatically records a zero-result consumer search into "Produtos procurados"
 * with deterministic smart grouping and duplicate-per-consumer protection.
 */
export async function recordNoResultSearch(params: {
  userId: string;
  query: string;
  categoryId?: string;
  province?: string;
  municipality?: string;
}): Promise<RecordNoResultResult | null> {
  const cleaned = params.query.trim();
  if (cleaned.length < 2) return null;

  const parsed = parseSearchForGrouping({
    query: cleaned,
    categoryId: params.categoryId,
    province: params.province,
    municipality: params.municipality,
  });

  const soughtRef = doc(db, 'soughtProducts', parsed.soughtId);
  const watcherRef = doc(db, 'soughtProducts', parsed.soughtId, 'watchers', params.userId);

  try {
    const [soughtSnap, watcherSnap] = await Promise.all([getDoc(soughtRef), getDoc(watcherRef)]);

    if (!soughtSnap.exists()) {
      const payload: Record<string, unknown> = {
        id: parsed.soughtId,
        groupKey: parsed.groupKey,
        displayName: sanitizeText(parsed.displayName, 160),
        rawQueries: [sanitizeText(cleaned, 120)],
        searchCount: 1,
        interestedCount: 1,
        status: 'searching',
        lastInterestAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (parsed.brand) payload.brand = sanitizeText(parsed.brand, 80);
      if (parsed.model) payload.model = sanitizeText(parsed.model, 80);
      if (parsed.sizeOrCapacity) payload.sizeOrCapacity = sanitizeText(parsed.sizeOrCapacity, 80);
      if (parsed.characteristics) payload.characteristics = sanitizeText(parsed.characteristics, 240);
      if (parsed.categoryId) payload.categoryId = sanitizeText(parsed.categoryId, 64);
      if (parsed.province) payload.province = sanitizeText(parsed.province, 64);
      if (parsed.municipality) payload.municipality = sanitizeText(parsed.municipality, 64);

      await setDoc(soughtRef, payload);

      await setDoc(watcherRef, {
        userId: params.userId,
        soughtId: parsed.soughtId,
        queryText: sanitizeText(cleaned, 160),
        ...(parsed.province ? { province: sanitizeText(parsed.province, 64) } : {}),
        ...(parsed.municipality ? { municipality: sanitizeText(parsed.municipality, 64) } : {}),
        notified: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      return {
        soughtId: parsed.soughtId,
        groupKey: parsed.groupKey,
        alreadyWatching: false,
        createdNewGroup: true,
      };
    }

    // Group already exists. Check if this consumer already registered interest.
    if (watcherSnap.exists()) {
      return {
        soughtId: parsed.soughtId,
        groupKey: parsed.groupKey,
        alreadyWatching: true,
        createdNewGroup: false,
      };
    }

    const existing = soughtSnap.data() as SoughtProduct;
    const rawList = Array.isArray(existing.rawQueries) ? [...existing.rawQueries] : [];
    const normalizedLower = cleaned.toLowerCase();
    if (!rawList.some((q) => q.toLowerCase() === normalizedLower) && rawList.length < 12) {
      rawList.push(sanitizeText(cleaned, 120));
    }

    await setDoc(watcherRef, {
      userId: params.userId,
      soughtId: parsed.soughtId,
      queryText: sanitizeText(cleaned, 160),
      ...(parsed.province ? { province: sanitizeText(parsed.province, 64) } : {}),
      ...(parsed.municipality ? { municipality: sanitizeText(parsed.municipality, 64) } : {}),
      notified: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await updateDoc(soughtRef, {
      searchCount: (existing.searchCount || 1) + 1,
      interestedCount: (existing.interestedCount || 1) + 1,
      rawQueries: rawList,
      lastInterestAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return {
      soughtId: parsed.soughtId,
      groupKey: parsed.groupKey,
      alreadyWatching: false,
      createdNewGroup: false,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `soughtProducts/${parsed.soughtId}`);
  }
}

export async function listSoughtProducts(maxItems = 80): Promise<SoughtProduct[]> {
  try {
    const snap = await getDocs(query(collection(db, 'soughtProducts'), limit(maxItems)));
    return snap.docs
      .map((d) => d.data() as SoughtProduct)
      .sort((a, b) => {
        if ((b.interestedCount || 0) !== (a.interestedCount || 0)) {
          return (b.interestedCount || 0) - (a.interestedCount || 0);
        }
        return (
          (timestampToDate(b.lastInterestAt)?.getTime() || 0) -
          (timestampToDate(a.lastInterestAt)?.getTime() || 0)
        );
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'soughtProducts');
  }
}

/**
 * Called ONLY when an offer becomes genuinely available to consumers:
 *  - Verified store direct publish (available/low_stock)
 *  - Admin approval of a cooperator submission (available/low_stock)
 *
 * STRICT RULE: Sends AT MOST ONE "product_found" notification per (consumer, soughtProduct)
 * using deterministic notification ID `found_${sought.id}` and watcher.notified lock.
 */
export async function fulfillMatchingSoughtProducts(params: {
  productId: string;
  offerId: string;
  productName: string;
  brand: string;
  model: string;
  sizeOrCapacity?: string;
  referenceCode?: string;
  imageUrl?: string;
  storeName: string;
  province: string;
  municipality: string;
  effectivePriceKz: number;
  availabilityStatus: AvailabilityStatus;
  actorUid: string;
  actorRole: 'store' | 'admin';
  actorEmail?: string;
}): Promise<{ matchedGroups: number; notifiedUsers: number }> {
  // Never notify for out_of_stock or needs_confirmation products
  if (params.availabilityStatus !== 'available' && params.availabilityStatus !== 'low_stock') {
    return { matchedGroups: 0, notifiedUsers: 0 };
  }

  let matchedGroups = 0;
  let notifiedUsers = 0;

  try {
    const soughtSnap = await getDocs(query(collection(db, 'soughtProducts'), limit(100)));
    const candidates = soughtSnap.docs
      .map((d) => d.data() as SoughtProduct)
      .filter((s) =>
        doesProductMatchSought(s, {
          name: params.productName,
          brand: params.brand,
          model: params.model,
          sizeOrCapacity: params.sizeOrCapacity,
          referenceCode: params.referenceCode,
          province: params.province,
          municipality: params.municipality,
        })
      );

    for (const sought of candidates) {
      matchedGroups += 1;
      const previousStatus = sought.status;
      const nextStatus =
        sought.province && sought.municipality
          ? 'found'
          : sought.status === 'found'
          ? 'found'
          : 'partially_fulfilled';

      // Notify every un-notified watcher ONCE
      try {
        const watchersSnap = await getDocs(
          query(
            collection(db, 'soughtProducts', sought.id, 'watchers'),
            where('notified', '==', false),
            limit(100)
          )
        );

        for (const wDoc of watchersSnap.docs) {
          const watcher = wDoc.data() as SoughtWatcher;
          if (watcher.notified) continue;

          const notifId = `found_${sought.id}`;
          const notifRef = doc(db, 'users', watcher.userId, 'notifications', notifId);

          try {
            // Check first so we avoid unnecessary failed writes if already notified concurrently
            const existingNotif = await getDoc(notifRef);
            if (!existingNotif.exists()) {
              const notifPayload: Record<string, unknown> = {
                userId: watcher.userId,
                title: `Produto encontrado: ${sanitizeText(params.productName, 85)}`,
                body: `O produto "${sanitizeText(watcher.queryText, 60)}" está agora disponível em ${sanitizeText(
                  params.storeName,
                  80
                )} por ${formatKwanza(params.effectivePriceKz)}.`,
                type: 'product_found',
                read: false,
                relatedId: params.productId,
                targetView: 'product',
                targetId: params.productId,
                soughtId: sought.id,
                priceKz: Math.round(params.effectivePriceKz),
                storeName: sanitizeText(params.storeName, 120),
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              };
              if (params.imageUrl && params.imageUrl.length <= 280000) {
                notifPayload.imageUrl = params.imageUrl;
              }
              await setDoc(notifRef, notifPayload);
              notifiedUsers += 1;
            }

            // Lock watcher to notified=true forever
            await updateDoc(doc(db, 'soughtProducts', sought.id, 'watchers', watcher.userId), {
              notified: true,
              notifiedAt: serverTimestamp(),
              matchedProductId: params.productId,
              matchedOfferId: params.offerId,
              updatedAt: serverTimestamp(),
            });
          } catch {
            // Duplicate notification or concurrent lock already applied — safe to continue
          }
        }
      } catch {
        // Non-blocking watcher scan
      }

      // Only update matched metadata if this is the first fulfillment or missing image
      const soughtUpdate: Record<string, unknown> = {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      };
      if (!sought.matchedProductId) {
        soughtUpdate.matchedProductId = params.productId;
        soughtUpdate.matchedOfferId = params.offerId;
        soughtUpdate.matchedStoreName = sanitizeText(params.storeName, 120);
        soughtUpdate.matchedPriceKz = Math.round(params.effectivePriceKz);
      }
      if (!sought.referenceImageUrl && params.imageUrl && params.imageUrl.length <= 280000) {
        soughtUpdate.referenceImageUrl = params.imageUrl;
      }

      try {
        await updateDoc(doc(db, 'soughtProducts', sought.id), soughtUpdate);
        if (previousStatus !== nextStatus) {
          await recordAuditLog({
            entityType: 'sought_product',
            entityId: sought.id,
            action: 'procura_atendida',
            status: nextStatus,
            previousStatus,
            newStatus: nextStatus,
            actorUid: params.actorUid,
            actorRole: params.actorRole,
            actorEmail: params.actorEmail,
            changesSummary: `${params.productName} (${params.storeName}) — ${Math.round(
              params.effectivePriceKz
            )} Kz`,
          });
        }
      } catch {
        // Non-blocking status sync
      }
    }
  } catch {
    // Non-blocking fulfillment hook so publishing itself still completes cleanly
  }

  return { matchedGroups, notifiedUsers };
}
