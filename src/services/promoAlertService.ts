import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { db } from '../config/firebase';
import { getPromotionStatus } from '../lib/availability';
import { parseSearchForGrouping } from '../lib/smartGrouping';
import { sanitizeText } from '../lib/validation';
import type { AvailabilityStatus, PromoInterestWatcher } from '../types/domain';

function safeKey(raw: string, maxLen = 64): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, maxLen);
}

function hashShort(str: string): string {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

/**
 * Constrói uma chave de interesse determinística e estrita por variante técnica
 * (marca + modelo + capacidade/tamanho/referência). Garante que 64GB nunca
 * colide com 128GB nem 125cc com 150cc.
 */
export function buildPromoInterestKey(input: {
  query: string;
  brand?: string;
  model?: string;
  sizeOrCapacity?: string;
  referenceCode?: string;
}): { interestId: string; groupKey: string; parsed: ReturnType<typeof parseSearchForGrouping> } {
  const combined = [input.brand, input.model, input.sizeOrCapacity, input.referenceCode]
    .filter(Boolean)
    .join(' ')
    .trim();
  const parsed = parseSearchForGrouping({ query: combined || input.query });
  const groupKey = parsed.groupKey || safeKey(input.query, 80) || 'produto';
  const interestId = `pi_${hashShort(groupKey)}_${safeKey(groupKey, 48)}`;
  return { interestId, groupKey, parsed };
}

/**
 * Verifica de forma rigorosa se um produto em promoção corresponde ao interesse
 * pesquisado pelo consumidor, respeitando especificações técnicas (capacidade,
 * tamanho, potência, etc.).
 */
export function doesOfferMatchPromoInterest(
  interest: { groupKey: string; queryText: string },
  product: {
    name: string;
    brand: string;
    model: string;
    sizeOrCapacity?: string;
    referenceCode?: string;
  }
): boolean {
  const parsedProduct = buildPromoInterestKey({
    query: product.name,
    brand: product.brand,
    model: product.model,
    sizeOrCapacity: product.sizeOrCapacity,
    referenceCode: product.referenceCode,
  });

  if (interest.groupKey === parsedProduct.groupKey) {
    return true;
  }

  const parsedQuery = parseSearchForGrouping({ query: interest.queryText });
  if (parsedQuery.tokens.length === 0) return false;

  const specRegex = /^\d+(gb|tb|mb|kg|g|l|ml|cc|btu|w|v|pol)$/;
  const querySpecs = parsedQuery.tokens.filter((t) => specRegex.test(t));
  const prodSpecs = parsedProduct.parsed.tokens.filter((t) => specRegex.test(t));

  // Se o consumidor pesquisou com especificação técnica, o produto tem de coincidir exactamente
  if (querySpecs.length > 0 && !querySpecs.every((s) => prodSpecs.includes(s))) {
    return false;
  }

  // Se o produto tem especificação numérica distinta e a pesquisa menciona marca+modelo iguais mas outra capacidade
  if (querySpecs.length > 0 && prodSpecs.length > 0 && querySpecs.length !== prodSpecs.length) {
    const prodSetCheck = new Set(prodSpecs);
    if (!querySpecs.every((s) => prodSetCheck.has(s))) return false;
  }

  const fullProdParsed = parseSearchForGrouping({
    query: `${product.name} ${product.brand} ${product.model} ${product.sizeOrCapacity || ''} ${product.referenceCode || ''}`,
  });
  const prodSet = new Set(fullProdParsed.tokens);

  let hits = 0;
  for (const tok of parsedQuery.tokens) {
    if (prodSet.has(tok)) hits++;
  }
  return hits / parsedQuery.tokens.length >= 0.8;
}

/**
 * Regista de forma leve e deduplicada o interesse de promoção para um produto
 * pesquisado por um consumidor autenticado (com resultados ou sem resultados).
 */
export async function recordPromoSearchInterest(params: {
  userId: string;
  query: string;
  categoryId?: string;
  province?: string;
  municipality?: string;
  promoAlertsEnabled?: boolean;
}): Promise<string | null> {
  if (params.promoAlertsEnabled === false) return null;
  const cleaned = sanitizeText(params.query, 160);
  if (!params.userId || cleaned.length < 2) return null;

  const { interestId, groupKey, parsed } = buildPromoInterestKey({
    query: cleaned,
  });

  if (!groupKey || groupKey.length < 2) return null;

  try {
    const interestRef = doc(db, 'promoInterests', interestId);
    const interestSnap = await getDoc(interestRef);

    if (!interestSnap.exists()) {
      const payload: Record<string, unknown> = {
        id: interestId,
        groupKey,
        displayName: cleaned,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (parsed.brand) payload.brand = sanitizeText(parsed.brand, 80);
      if (parsed.model) payload.model = sanitizeText(parsed.model, 80);
      if (parsed.sizeOrCapacity) payload.sizeOrCapacity = sanitizeText(parsed.sizeOrCapacity, 80);
      if (params.categoryId && params.categoryId !== 'all') {
        payload.categoryId = sanitizeText(params.categoryId, 64);
      }
      await setDoc(interestRef, payload);
    }

    const watcherRef = doc(db, 'promoInterests', interestId, 'watchers', params.userId);
    const watcherPayload: Record<string, unknown> = {
      userId: params.userId,
      interestId,
      queryText: cleaned,
      groupKey,
      active: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (params.province && params.province !== 'all') {
      watcherPayload.province = sanitizeText(params.province, 64);
    }
    if (params.municipality && params.municipality !== 'all') {
      watcherPayload.municipality = sanitizeText(params.municipality, 64);
    }

    const existingWatcher = await getDoc(watcherRef);
    if (!existingWatcher.exists()) {
      await setDoc(watcherRef, watcherPayload);
    }
    return interestId;
  } catch {
    // Registo de interesse nunca bloqueia a pesquisa do consumidor
    return null;
  }
}

/**
 * Dispara notificações deduplicadas para consumidores interessados num produto
 * equivalente que entrou em promoção real e ativa (data válida + stock disponível).
 */
export async function notifyPromoWatchers(params: {
  offerId: string;
  productId: string;
  productName: string;
  brand: string;
  model: string;
  sizeOrCapacity?: string;
  referenceCode?: string;
  imageUrl?: string;
  normalPriceKz: number;
  promoPriceKz?: number;
  hasPromotion: boolean;
  promoStartAt?: string;
  promoEndAt?: string;
  availabilityStatus: AvailabilityStatus;
  storeName: string;
  marketId?: string;
  marketName?: string;
  actorUid: string;
}): Promise<number> {
  // Apenas promoções genuínas, ativas na data atual e com produto disponível
  if (
    params.availabilityStatus !== 'available' &&
    params.availabilityStatus !== 'low_stock'
  ) {
    return 0;
  }

  const promoStatus = getPromotionStatus({
    normalPriceKz: params.normalPriceKz,
    promoPriceKz: params.promoPriceKz,
    hasPromotion: params.hasPromotion,
    promoStartAt: params.promoStartAt,
    promoEndAt: params.promoEndAt,
  });

  if (!promoStatus.isActiveNow || typeof params.promoPriceKz !== 'number') {
    return 0;
  }

  const { interestId, groupKey } = buildPromoInterestKey({
    query: params.productName,
    brand: params.brand,
    model: params.model,
    sizeOrCapacity: params.sizeOrCapacity,
    referenceCode: params.referenceCode,
  });

  const cycleToken = safeKey(
    `${params.promoStartAt || ''}_${params.promoEndAt || ''}_${Math.round(params.promoPriceKz)}`,
    36
  );
  const notifId = `promo_${safeKey(params.offerId, 40)}_${cycleToken}`.slice(0, 120);
  const originLabel = params.marketName
    ? `${params.marketName}`
    : params.storeName;

  let sentCount = 0;
  try {
    // 1. Procura exata pelo interestId (mais rápida e económica em leituras)
    const candidateWatchers = new Map<string, PromoInterestWatcher>();

    const exactSnap = await getDocs(
      query(
        collection(db, 'promoInterests', interestId, 'watchers'),
        where('active', '==', true),
        limit(100)
      )
    );
    for (const d of exactSnap.docs) {
      const w = d.data() as PromoInterestWatcher;
      candidateWatchers.set(w.userId, w);
    }

    // 2. Complemento por groupKey caso existam documentos de pesquisa ligeiramente diferentes
    if (groupKey.length >= 2) {
      const interestSnap = await getDocs(
        query(collection(db, 'promoInterests'), where('groupKey', '==', groupKey), limit(10))
      );
      for (const idoc of interestSnap.docs) {
        if (idoc.id === interestId) continue;
        const wSnap = await getDocs(
          query(
            collection(db, 'promoInterests', idoc.id, 'watchers'),
            where('active', '==', true),
            limit(50)
          )
        );
        for (const wd of wSnap.docs) {
          const w = wd.data() as PromoInterestWatcher;
          if (!candidateWatchers.has(w.userId)) {
            candidateWatchers.set(w.userId, w);
          }
        }
      }
    }

    const bodyText = sanitizeText(
      `Boa notícia! O ${params.productName} está em promoção em ${originLabel}. Veja o novo preço no PreçoCerto.`,
      500
    );

    for (const watcher of candidateWatchers.values()) {
      if (watcher.userId === params.actorUid) continue;
      if (
        !doesOfferMatchPromoInterest(
          { groupKey: watcher.groupKey, queryText: watcher.queryText },
          {
            name: params.productName,
            brand: params.brand,
            model: params.model,
            sizeOrCapacity: params.sizeOrCapacity,
            referenceCode: params.referenceCode,
          }
        )
      ) {
        continue;
      }

      // Evita duplicação através do ID determinístico `promo_{offerId}_{cycleToken}`
      try {
        const notifRef = doc(db, 'users', watcher.userId, 'notifications', notifId);
        const notifPayload: Record<string, unknown> = {
          userId: watcher.userId,
          title: sanitizeText(`Promoção: ${params.productName}`, 120),
          body: bodyText,
          type: 'promo_alert',
          read: false,
          relatedId: params.offerId,
          targetView: 'product',
          targetId: params.productId,
          priceKz: Math.round(params.promoPriceKz),
          normalPriceKz: Math.round(params.normalPriceKz),
          storeName: sanitizeText(params.storeName, 120),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (params.imageUrl && params.imageUrl.length <= 280000) {
          notifPayload.imageUrl = params.imageUrl;
        }
        if (params.marketId) notifPayload.marketId = params.marketId;
        if (params.marketName) notifPayload.marketName = sanitizeText(params.marketName, 120);
        if (params.promoEndAt) notifPayload.promoEndAt = sanitizeText(params.promoEndAt, 32);

        await setDoc(notifRef, notifPayload);
        sentCount += 1;
      } catch {
        // Deduplicação ou permissão recusada (ex.: utilizador desativou alertas ou já recebeu)
      }
    }
  } catch {
    // Notificação de promoção não deve bloquear a publicação da oferta
  }

  return sentCount;
}
