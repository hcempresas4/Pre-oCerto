import type { OfferWithProduct, ShoppingListItem } from '../types/domain';
import { getOfferConfirmationInfo } from './availability';

export interface StoreBasketSummary {
  storeId: string;
  storeName: string;
  municipality: string;
  province: string;
  isStoreVerified: boolean;
  coveredItemsCount: number;
  totalItemsCount: number;
  missingItems: ShoppingListItem[];
  subtotalKz: number;
  estimatedTotalWithTransportKz: number;
  lineDetails: {
    equivalenceKey: string;
    productName: string;
    quantity: number;
    unitPriceKz: number;
    lineTotalKz: number;
  }[];
  hasAllItems: boolean;
}

export interface SplitPurchasePick {
  equivalenceKey: string;
  productName: string;
  quantity: number;
  storeId: string;
  storeName: string;
  municipality: string;
  province: string;
  unitPriceKz: number;
  lineTotalKz: number;
}

export interface SavingsCalculationResult {
  totalRequestedItems: number;
  storeSummaries: StoreBasketSummary[];
  bestFullStore: StoreBasketSummary | null;
  worstFullStore: StoreBasketSummary | null;
  singleStoreMaxDifferenceKz: number;
  splitPicks: SplitPurchasePick[];
  splitStoresCount: number;
  splitSubtotalKz: number;
  splitTransportTotalKz: number;
  splitTotalWithTransportKz: number;
  missingEverywhere: ShoppingListItem[];
  potentialSavingsVsWorstKz: number;
  potentialSavingsSplitVsBestStoreKz: number;
  recommendedStrategy: 'single_store' | 'split_stores' | 'insufficient_data';
}

/**
 * Computes transparent savings comparisons across physical stores for a shopping list.
 * Never fabricates transport costs: transportPerStoreKz is strictly optional user input.
 */
export function calculateShoppingListSavings(params: {
  items: ShoppingListItem[];
  offers: OfferWithProduct[];
  transportPerStoreKz?: number;
  province?: string;
  municipality?: string;
  now?: Date;
}): SavingsCalculationResult {
  const { items, offers, province, municipality, now = new Date() } = params;
  const transportCost =
    typeof params.transportPerStoreKz === 'number' && params.transportPerStoreKz > 0
      ? Math.round(params.transportPerStoreKz)
      : 0;

  if (items.length === 0) {
    return {
      totalRequestedItems: 0,
      storeSummaries: [],
      bestFullStore: null,
      worstFullStore: null,
      singleStoreMaxDifferenceKz: 0,
      splitPicks: [],
      splitStoresCount: 0,
      splitSubtotalKz: 0,
      splitTransportTotalKz: 0,
      splitTotalWithTransportKz: 0,
      missingEverywhere: [],
      potentialSavingsVsWorstKz: 0,
      potentialSavingsSplitVsBestStoreKz: 0,
      recommendedStrategy: 'insufficient_data',
    };
  }

  // Only include genuinely available, non-expired offers
  const eligibleOffers = offers.filter((entry) => {
    if (province && province !== 'all' && entry.offer.province !== province) return false;
    if (municipality && municipality !== 'all' && entry.offer.municipality !== municipality) {
      return false;
    }
    const info = getOfferConfirmationInfo(entry.offer, now);
    return info.isVisibleAsAvailable;
  });

  // Group eligible offers by storeId and equivalenceKey
  const byStore = new Map<
    string,
    {
      storeName: string;
      municipality: string;
      province: string;
      isStoreVerified: boolean;
      bestByKey: Map<string, OfferWithProduct>;
    }
  >();

  for (const entry of eligibleOffers) {
    const eqKey = entry.product?.equivalenceKey || entry.offer.equivalenceKey;
    const sId = entry.offer.storeId;
    if (!byStore.has(sId)) {
      byStore.set(sId, {
        storeName: entry.offer.storeName,
        municipality: entry.offer.municipality,
        province: entry.offer.province,
        isStoreVerified: entry.offer.isStoreVerified !== false && entry.offer.publicationOrigin !== 'cooperator',
        bestByKey: new Map(),
      });
    }
    const group = byStore.get(sId)!;
    const current = group.bestByKey.get(eqKey);
    if (!current || entry.effectivePriceKz < current.effectivePriceKz) {
      group.bestByKey.set(eqKey, entry);
    }
  }

  const storeSummaries: StoreBasketSummary[] = [];
  for (const [storeId, info] of byStore.entries()) {
    const lineDetails: StoreBasketSummary['lineDetails'] = [];
    const missingItems: ShoppingListItem[] = [];
    let subtotalKz = 0;

    for (const item of items) {
      const qty = Math.max(1, Math.round(item.quantity));
      const matched = info.bestByKey.get(item.equivalenceKey);
      if (matched) {
        const lineTotalKz = matched.effectivePriceKz * qty;
        subtotalKz += lineTotalKz;
        lineDetails.push({
          equivalenceKey: item.equivalenceKey,
          productName: item.productName,
          quantity: qty,
          unitPriceKz: matched.effectivePriceKz,
          lineTotalKz,
        });
      } else {
        missingItems.push(item);
      }
    }

    if (lineDetails.length > 0) {
      storeSummaries.push({
        storeId,
        storeName: info.storeName,
        municipality: info.municipality,
        province: info.province,
        isStoreVerified: info.isStoreVerified,
        coveredItemsCount: lineDetails.length,
        totalItemsCount: items.length,
        missingItems,
        subtotalKz,
        estimatedTotalWithTransportKz: subtotalKz + transportCost,
        lineDetails,
        hasAllItems: missingItems.length === 0,
      });
    }
  }

  // Sort: full-basket stores first by total cost, then partial stores by coverage & cost
  storeSummaries.sort((a, b) => {
    if (a.hasAllItems !== b.hasAllItems) return a.hasAllItems ? -1 : 1;
    if (!a.hasAllItems && b.coveredItemsCount !== a.coveredItemsCount) {
      return b.coveredItemsCount - a.coveredItemsCount;
    }
    return a.estimatedTotalWithTransportKz - b.estimatedTotalWithTransportKz;
  });

  const fullStores = storeSummaries.filter((s) => s.hasAllItems);
  const bestFullStore = fullStores[0] || null;
  const worstFullStore = fullStores.length > 1 ? fullStores[fullStores.length - 1] : null;
  const singleStoreMaxDifferenceKz =
    bestFullStore && worstFullStore ? Math.max(0, worstFullStore.subtotalKz - bestFullStore.subtotalKz) : 0;

  // Optimal split across multiple stores (cheapest available offer per item)
  const splitPicks: SplitPurchasePick[] = [];
  const missingEverywhere: ShoppingListItem[] = [];
  const distinctStores = new Set<string>();
  let splitSubtotalKz = 0;

  for (const item of items) {
    const qty = Math.max(1, Math.round(item.quantity));
    const matches = eligibleOffers
      .filter((e) => (e.product?.equivalenceKey || e.offer.equivalenceKey) === item.equivalenceKey)
      .sort((a, b) => a.effectivePriceKz - b.effectivePriceKz);

    if (matches.length === 0) {
      missingEverywhere.push(item);
      continue;
    }

    const best = matches[0];
    const lineTotalKz = best.effectivePriceKz * qty;
    splitSubtotalKz += lineTotalKz;
    distinctStores.add(best.offer.storeId);
    splitPicks.push({
      equivalenceKey: item.equivalenceKey,
      productName: item.productName,
      quantity: qty,
      storeId: best.offer.storeId,
      storeName: best.offer.storeName,
      municipality: best.offer.municipality,
      province: best.offer.province,
      unitPriceKz: best.effectivePriceKz,
      lineTotalKz,
    });
  }

  const splitStoresCount = distinctStores.size;
  const splitTransportTotalKz = splitStoresCount * transportCost;
  const splitTotalWithTransportKz = splitSubtotalKz + splitTransportTotalKz;

  const potentialSavingsVsWorstKz =
    worstFullStore && bestFullStore
      ? Math.max(0, worstFullStore.estimatedTotalWithTransportKz - bestFullStore.estimatedTotalWithTransportKz)
      : 0;

  const potentialSavingsSplitVsBestStoreKz =
    bestFullStore && missingEverywhere.length === 0
      ? Math.max(0, bestFullStore.estimatedTotalWithTransportKz - splitTotalWithTransportKz)
      : 0;

  let recommendedStrategy: SavingsCalculationResult['recommendedStrategy'] = 'insufficient_data';
  if (splitPicks.length > 0) {
    if (bestFullStore && missingEverywhere.length === 0) {
      recommendedStrategy =
        splitStoresCount > 1 && splitTotalWithTransportKz < bestFullStore.estimatedTotalWithTransportKz
          ? 'split_stores'
          : 'single_store';
    } else if (splitStoresCount > 1) {
      recommendedStrategy = 'split_stores';
    } else {
      recommendedStrategy = 'single_store';
    }
  }

  return {
    totalRequestedItems: items.length,
    storeSummaries,
    bestFullStore,
    worstFullStore,
    singleStoreMaxDifferenceKz,
    splitPicks,
    splitStoresCount,
    splitSubtotalKz,
    splitTransportTotalKz,
    splitTotalWithTransportKz,
    missingEverywhere,
    potentialSavingsVsWorstKz,
    potentialSavingsSplitVsBestStoreKz,
    recommendedStrategy,
  };
}
