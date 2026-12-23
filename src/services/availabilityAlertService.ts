import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '../config/firebase';
import { getConfirmationCycleKey, getOfferConfirmationInfo } from '../lib/availability';
import { showLocalPWANotification } from '../lib/pushNotifications';
import { sanitizeText } from '../lib/validation';
import type { Offer } from '../types/domain';

/**
 * Checks owned offers and generates deterministic, deduplicated 25-day and 30-day
 * availability reminder notifications in Firestore without requiring paid Cloud Functions.
 */
export async function syncAvailabilityReminders(params: {
  userId: string;
  offers: { offer: Offer; productName?: string }[];
  targetView: 'store_panel' | 'cooperator_panel' | 'market_panel';
}): Promise<number> {
  let created = 0;

  for (const item of params.offers.slice(0, 25)) {
    const info = getOfferConfirmationInfo(item.offer);
    if (!info.needsWarning25 && !info.needsWarning30) continue;

    const cycleKey = getConfirmationCycleKey(item.offer.lastConfirmedAt || item.offer.updatedAt);
    const label = sanitizeText(item.productName || item.offer.storeName, 70);

    const warnType = info.needsWarning30 ? 'warn30' : 'warn25';
    const notifId = `${warnType}_${item.offer.id}_${cycleKey}`;
    const notifRef = doc(db, 'users', params.userId, 'notifications', notifId);

    try {
      const existing = await getDoc(notifRef);
      if (existing.exists()) continue;

      const isExpired = info.isExpired;
      const title = info.needsWarning30
        ? isExpired
          ? `Produto indisponível (+30 dias): ${label}`
          : `Último aviso (30 dias): ${label}`
        : `Confirme em ${info.daysRemaining} dias: ${label}`;

      const body = info.needsWarning30
        ? isExpired
          ? `O prazo de 30 dias expirou. "${label}" deixou de aparecer como disponível nas pesquisas até nova confirmação.`
          : `O prazo de 30 dias termina hoje. Confirme a disponibilidade de "${label}" para o manter visível nas pesquisas.`
        : `Passaram ${info.daysSinceConfirmation} dias desde a última confirmação de "${label}". Renove a disponibilidade no painel.`;

      await setDoc(notifRef, {
        userId: params.userId,
        title: sanitizeText(title, 120),
        body: sanitizeText(body, 500),
        type: isExpired ? 'product_unavailable' : 'product_to_confirm',
        read: false,
        relatedId: item.offer.id,
        targetView: params.targetView,
        targetId: item.offer.id,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      created += 1;

      void showLocalPWANotification({
        title,
        body,
        tag: notifId,
      });
    } catch {
      // Non-blocking per-offer reminder sync
    }
  }

  return created;
}
