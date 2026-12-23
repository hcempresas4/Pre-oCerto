import type { Offer, Product, Store } from '../types/domain';

const CACHE_KEY = 'precocerto_catalog_cache_v1';
const MAX_CACHE_AGE_MS = 1000 * 60 * 60 * 24 * 7; // 7 days max retention

export interface CachedCatalogPayload {
  savedAtIso: string;
  products: Product[];
  offers: Offer[];
  stores: Store[];
}

export function saveCatalogCache(data: { products: Product[]; offers: Offer[]; stores: Store[] }): void {
  try {
    // Strip heavy base64 images from offline metadata cache to keep localStorage fast & small
    const compactProducts = data.products.slice(0, 60).map((p) => ({
      ...p,
      imageUrl: p.imageUrl && p.imageUrl.startsWith('data:') ? undefined : p.imageUrl,
    }));
    const compactStores = data.stores.slice(0, 40).map((s) => ({
      ...s,
      coverImageUrl:
        s.coverImageUrl && s.coverImageUrl.startsWith('data:') ? undefined : s.coverImageUrl,
    }));
    const payload: CachedCatalogPayload = {
      savedAtIso: new Date().toISOString(),
      products: compactProducts,
      offers: data.offers.slice(0, 100),
      stores: compactStores,
    };
    window.localStorage.setItem(CACHE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadCatalogCache(): CachedCatalogPayload | null {
  try {
    const raw = window.localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedCatalogPayload;
    if (!parsed?.savedAtIso || !Array.isArray(parsed.offers) || !Array.isArray(parsed.products)) {
      return null;
    }
    const ageMs = Date.now() - new Date(parsed.savedAtIso).getTime();
    if (Number.isNaN(ageMs) || ageMs > MAX_CACHE_AGE_MS) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function formatCacheTimestamp(iso: string | null): string {
  if (!iso) return 'desconhecida';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'desconhecida';
  return new Intl.DateTimeFormat('pt-AO', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}
