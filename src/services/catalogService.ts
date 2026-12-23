import { collection, doc, getDoc, getDocs, limit, query, where } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../config/firebase';
import { getOfferConfirmationInfo, getPromotionStatus } from '../lib/availability';
import { timestampToDate } from '../lib/formatters';
import type { Offer, OfferWithProduct, Product, Store } from '../types/domain';

export interface CatalogSnapshot {
  products: Product[];
  offers: Offer[];
  stores: Store[];
}

export function computeOfferPricing(
  offer: Offer,
  now: Date = new Date()
): {
  effectivePriceKz: number;
  savingsKz: number;
  savingsPercent: number;
  promoActive: boolean;
  promoExpired: boolean;
  promoScheduled: boolean;
} {
  const promoStatus = getPromotionStatus(offer, now);
  const hasValidPromo = promoStatus.isActiveNow;

  const effectivePriceKz = hasValidPromo ? offer.promoPriceKz! : offer.normalPriceKz;
  const savingsKz = hasValidPromo ? offer.normalPriceKz - offer.promoPriceKz! : 0;
  const savingsPercent =
    hasValidPromo && offer.normalPriceKz > 0
      ? Math.round((savingsKz / offer.normalPriceKz) * 100)
      : 0;

  return {
    effectivePriceKz,
    savingsKz,
    savingsPercent,
    promoActive: promoStatus.isActiveNow,
    promoExpired: promoStatus.isExpired,
    promoScheduled: promoStatus.isScheduled,
  };
}

export function enrichOffers(
  offers: Offer[],
  products: Product[],
  stores: Store[]
): OfferWithProduct[] {
  const productMap = new Map<string, Product>(products.map((p) => [p.id, p]));
  const storeMap = new Map<string, Store>(stores.map((s) => [s.id, s]));

  return offers.map((offer) => {
    const pricing = computeOfferPricing(offer);
    return {
      offer,
      product: productMap.get(offer.productId),
      store: storeMap.get(offer.storeId),
      ...pricing,
    };
  });
}

export async function loadActiveCatalog(): Promise<CatalogSnapshot> {
  try {
    const [productsSnap, offersSnap, storesSnap] = await Promise.all([
      getDocs(query(collection(db, 'products'), where('status', '==', 'active'), limit(80))),
      getDocs(query(collection(db, 'offers'), where('status', '==', 'active'), limit(120))),
      getDocs(query(collection(db, 'stores'), where('verificationStatus', '==', 'approved'), limit(40))),
    ]);

    const products = productsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Product, 'id'>) }));
    const offers = offersSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Offer, 'id'>) }));
    const stores = storesSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Store, 'id'>) }));

    return { products, offers, stores };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'products|offers|stores');
  }
}

export async function fetchStoreById(storeId: string): Promise<Store | null> {
  const path = `stores/${storeId}`;
  try {
    const snap = await getDoc(doc(db, 'stores', storeId));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as Omit<Store, 'id'>) };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchProductById(productId: string): Promise<Product | null> {
  const path = `products/${productId}`;
  try {
    const snap = await getDoc(doc(db, 'products', productId));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as Omit<Product, 'id'>) };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export type OfferSortMode =
  | 'best_nearby'
  | 'price_asc'
  | 'distance_asc'
  | 'price_desc'
  | 'recent'
  | 'savings_desc'
  | 'ending_soon';

export interface SearchFilters {
  query?: string;
  categoryId?: string;
  subcategory?: string;
  marketId?: string;
  environment?: 'all' | 'general' | 'specific_market';
  province?: string;
  municipality?: string;
  onlyPromo?: boolean;
  includeUnavailable?: boolean;
  maxDistanceKm?: number | 'all';
  sortBy?: OfferSortMode;
}

export interface ProximityFilterResult {
  primary: OfferWithProduct[];
  distantCheaper: OfferWithProduct[];
  outOfRadiusCount: number;
}

function matchesNonDistanceFilters(
  entry: OfferWithProduct,
  filters: SearchFilters,
  q: string,
  now: Date
): boolean {
  const { offer, product, promoActive } = entry;
  if (!filters.includeUnavailable) {
    const info = getOfferConfirmationInfo(offer, now);
    if (!info.isVisibleAsAvailable) return false;
  }
  if (filters.environment === 'general' && offer.publicationOrigin === 'specific_market') {
    return false;
  }
  if (filters.environment === 'specific_market' && offer.publicationOrigin !== 'specific_market') {
    return false;
  }
  if (filters.marketId && filters.marketId !== 'all') {
    if (offer.marketId !== filters.marketId && offer.storeId !== filters.marketId) return false;
  }
  if (filters.categoryId && filters.categoryId !== 'all') {
    const itemCat = product?.categoryId || offer.categoryId;
    if (itemCat !== filters.categoryId) return false;
  }
  if (filters.subcategory && filters.subcategory !== 'all') {
    const targetSub = filters.subcategory.toLowerCase();
    const prodSub = (product?.subcategory || offer.subcategory || '').toLowerCase();
    const prodSubSub = (product?.subSubcategory || offer.subSubcategory || '').toLowerCase();
    if (prodSub !== targetSub && prodSubSub !== targetSub) return false;
  }
  if (filters.province && filters.province !== 'all') {
    if (offer.province !== filters.province) return false;
  }
  if (filters.municipality && filters.municipality !== 'all') {
    if (offer.municipality !== filters.municipality) return false;
  }
  if (filters.onlyPromo && !(promoActive === true && entry.savingsKz > 0)) {
    return false;
  }
  if (q) {
    const specsText = product?.specifications
      ? Object.entries(product.specifications)
          .map(([k, v]) => `${k} ${v}`)
          .join(' ')
      : '';
    const haystack = [
      product?.name || '',
      product?.brand || '',
      product?.model || '',
      product?.referenceCode || '',
      product?.sizeOrCapacity || '',
      product?.subcategory || offer.subcategory || '',
      product?.subSubcategory || offer.subSubcategory || '',
      specsText,
      offer.storeName,
      offer.marketName || '',
      offer.internalStoreName || '',
      offer.section || '',
      offer.block || '',
      offer.corridor || '',
      offer.province,
      offer.municipality,
    ]
      .join(' ')
      .toLowerCase();

    const terms = q.split(/\s+/).filter(Boolean);
    if (!terms.every((term) => haystack.includes(term))) return false;
  }
  return true;
}

function compareOffers(a: OfferWithProduct, b: OfferWithProduct, sortBy: OfferSortMode): number {
  const distA = typeof a.distanceKm === 'number' ? a.distanceKm : Number.POSITIVE_INFINITY;
  const distB = typeof b.distanceKm === 'number' ? b.distanceKm : Number.POSITIVE_INFINITY;

  if (sortBy === 'price_asc') {
    return a.effectivePriceKz - b.effectivePriceKz || distA - distB;
  }
  if (sortBy === 'price_desc') {
    return b.effectivePriceKz - a.effectivePriceKz || distA - distB;
  }
  if (sortBy === 'distance_asc') {
    return distA - distB || a.effectivePriceKz - b.effectivePriceKz;
  }
  if (sortBy === 'best_nearby') {
    // Menor preço válido primeiro; desempata por proximidade.
    // Quando ambos têm distância conhecida, penaliza suavemente apenas grandes deslocações
    // mantendo a transparência de preço baixo em primeiro lugar.
    const scoreA = a.effectivePriceKz;
    const scoreB = b.effectivePriceKz;
    if (scoreA !== scoreB) {
      // Pequena vantagem de proximidade apenas para preços praticamente idênticos (até 2%)
      const diffPct = Math.abs(scoreA - scoreB) / Math.max(scoreA, scoreB, 1);
      if (diffPct <= 0.02 && Number.isFinite(distA) && Number.isFinite(distB) && distA !== distB) {
        return distA - distB;
      }
      return scoreA - scoreB;
    }
    return distA - distB;
  }
  if (sortBy === 'savings_desc') {
    return b.savingsPercent - a.savingsPercent || a.effectivePriceKz - b.effectivePriceKz;
  }
  if (sortBy === 'ending_soon') {
    const endA = a.offer.promoEndAt ? new Date(a.offer.promoEndAt).getTime() : Number.POSITIVE_INFINITY;
    const endB = b.offer.promoEndAt ? new Date(b.offer.promoEndAt).getTime() : Number.POSITIVE_INFINITY;
    if (endA !== endB) return endA - endB;
    return a.effectivePriceKz - b.effectivePriceKz;
  }
  const dateA = timestampToDate(a.offer.updatedAt)?.getTime() || 0;
  const dateB = timestampToDate(b.offer.updatedAt)?.getTime() || 0;
  return dateB - dateA;
}

/**
 * Filtra e ordena ofertas respeitando o raio de distância opcional.
 * Nunca esconde silenciosamente uma oferta equivalente mais barata fora do raio:
 * devolve essas oportunidades em `distantCheaper`.
 */
export function filterAndSortOffersWithProximity(
  items: OfferWithProduct[],
  filters: SearchFilters
): ProximityFilterResult {
  const q = (filters.query || '').trim().toLowerCase();
  const now = new Date();
  const sortBy: OfferSortMode = filters.sortBy || 'price_asc';

  const baseMatches = items.filter((entry) => matchesNonDistanceFilters(entry, filters, q, now));

  const maxDist =
    typeof filters.maxDistanceKm === 'number' && Number.isFinite(filters.maxDistanceKm)
      ? filters.maxDistanceKm
      : null;

  if (maxDist === null) {
    return {
      primary: [...baseMatches].sort((a, b) => compareOffers(a, b, sortBy)),
      distantCheaper: [],
      outOfRadiusCount: 0,
    };
  }

  const inside: OfferWithProduct[] = [];
  const outside: OfferWithProduct[] = [];

  for (const item of baseMatches) {
    if (typeof item.distanceKm === 'number' && item.distanceKm <= maxDist) {
      inside.push(item);
    } else if (typeof item.distanceKm === 'number') {
      outside.push(item);
    } else {
      // Sem coordenadas conhecidas: mantém visível para não ocultar ofertas reais
      inside.push(item);
    }
  }

  const sortedPrimary = [...inside].sort((a, b) => compareOffers(a, b, sortBy));

  // Calcula o menor preço dentro do raio por equivalenceKey (ou global se não houver nada dentro)
  const lowestInsideByKey = new Map<string, number>();
  for (const item of inside) {
    const key = item.product?.equivalenceKey || item.offer.equivalenceKey;
    const cur = lowestInsideByKey.get(key);
    if (cur === undefined || item.effectivePriceKz < cur) {
      lowestInsideByKey.set(key, item.effectivePriceKz);
    }
  }

  const distantCheaper = outside
    .filter((item) => {
      if (inside.length === 0) return true;
      const key = item.product?.equivalenceKey || item.offer.equivalenceKey;
      const localBest = lowestInsideByKey.get(key);
      return localBest === undefined || item.effectivePriceKz < localBest;
    })
    .sort((a, b) => a.effectivePriceKz - b.effectivePriceKz);

  return {
    primary: sortedPrimary,
    distantCheaper,
    outOfRadiusCount: outside.length,
  };
}

export function filterAndSortOffers(
  items: OfferWithProduct[],
  filters: SearchFilters
): OfferWithProduct[] {
  return filterAndSortOffersWithProximity(items, filters).primary;
}

/**
 * Compara exclusivamente ofertas que partilham a mesma equivalenceKey
 * (garantindo que produtos com especificações diferentes nunca sejam tratados como iguais).
 */
export function getEquivalentOffers(
  items: OfferWithProduct[],
  equivalenceKey: string
): OfferWithProduct[] {
  return items
    .filter(({ offer, product }) => {
      const key = product?.equivalenceKey || offer.equivalenceKey;
      return key === equivalenceKey;
    })
    .sort((a, b) => a.effectivePriceKz - b.effectivePriceKz);
}
