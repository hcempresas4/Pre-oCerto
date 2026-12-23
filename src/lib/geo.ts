import { ANGOLA_PROVINCES } from '../data/angolaLocations';
import type { LocationPreference, OfferWithProduct, SpecificMarket } from '../types/domain';

export interface Coordinates {
  lat: number;
  lng: number;
  isApprox: boolean;
}

/**
 * Coordenadas aproximadas dos principais municípios e polos comerciais de Angola.
 * Usadas apenas quando o consumidor ou a loja não possui coordenadas GPS exactas,
 * sempre marcadas com `isApprox: true` para transparência total.
 */
const MUNICIPALITY_COORDS: Record<string, { lat: number; lng: number }> = {
  // Luanda
  'luanda': { lat: -8.839, lng: 13.2894 },
  'belas': { lat: -8.9833, lng: 13.195 },
  'cacuaco': { lat: -8.7794, lng: 13.3728 },
  'cazenga': { lat: -8.837, lng: 13.3448 },
  'icolo e bengo': { lat: -9.0517, lng: 13.6691 },
  'kilamba kiaxi': { lat: -8.8842, lng: 13.2665 },
  'quicama': { lat: -9.75, lng: 13.5 },
  'talatona': { lat: -8.9182, lng: 13.1945 },
  'viana': { lat: -8.9036, lng: 13.374 },
  // Outros grandes polos
  'lobito': { lat: -12.3644, lng: 13.536 },
  'catumbela': { lat: -12.43, lng: 13.5469 },
  'benguela': { lat: -12.5763, lng: 13.4055 },
  'lubango': { lat: -14.9172, lng: 13.4925 },
  'huambo': { lat: -12.7761, lng: 15.7392 },
  'cabinda': { lat: -5.55, lng: 12.2 },
  'mocamedes': { lat: -15.1961, lng: 12.1522 },
  'sumbe': { lat: -11.2061, lng: 13.8437 },
  'malanje': { lat: -9.5402, lng: 16.341 },
  'uige': { lat: -7.6087, lng: 15.0613 },
  'soyo': { lat: -6.1349, lng: 12.3689 },
  'mbanza kongo': { lat: -6.267, lng: 14.2401 },
  'cuito': { lat: -12.3833, lng: 16.9333 },
  'ondjiva': { lat: -17.0667, lng: 15.7333 },
  'dundo': { lat: -7.38, lng: 20.8347 },
  'saurimo': { lat: -9.6608, lng: 20.3916 },
  'luena': { lat: -11.7833, lng: 19.9167 },
  'caxito': { lat: -8.5785, lng: 13.6643 },
  'ndalatando': { lat: -9.2978, lng: 14.9116 },
  'menongue': { lat: -14.6585, lng: 17.691 },
};

function normalizeKey(value?: string): string {
  if (!value) return '';
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/**
 * Calcula a distância em quilómetros entre duas coordenadas geográficas (Haversine).
 */
export function distanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.max(0, R * c);
}

/**
 * Resolve coordenadas reais (preferencial) ou centróide aproximado de município/província.
 */
export function resolveLocationCoords(params: {
  latitude?: number;
  longitude?: number;
  municipality?: string;
  province?: string;
}): Coordinates | null {
  if (
    typeof params.latitude === 'number' &&
    typeof params.longitude === 'number' &&
    Number.isFinite(params.latitude) &&
    Number.isFinite(params.longitude)
  ) {
    return { lat: params.latitude, lng: params.longitude, isApprox: false };
  }

  const munKey = normalizeKey(params.municipality);
  if (munKey && munKey !== 'all' && MUNICIPALITY_COORDS[munKey]) {
    const c = MUNICIPALITY_COORDS[munKey];
    return { lat: c.lat, lng: c.lng, isApprox: true };
  }

  const provKey = normalizeKey(params.province);
  if (provKey && provKey !== 'all') {
    const found = ANGOLA_PROVINCES.find((p) => normalizeKey(p.name) === provKey);
    if (found) {
      return { lat: found.lat, lng: found.lng, isApprox: true };
    }
  }

  return null;
}

export function formatDistance(km?: number, isApprox?: boolean): string | null {
  if (typeof km !== 'number' || !Number.isFinite(km) || km < 0) return null;
  const prefix = isApprox ? '~' : '';
  if (km < 1) {
    const meters = Math.max(50, Math.round(km * 1000 / 50) * 50);
    return `${prefix}${meters} m`;
  }
  if (km < 10) {
    return `${prefix}${km.toFixed(1).replace('.', ',')} km`;
  }
  return `${prefix}${Math.round(km)} km`;
}

export const DISTANCE_RADIUS_OPTIONS: { value: number | 'all'; label: string }[] = [
  { value: 'all', label: 'Sem limite' },
  { value: 5, label: 'Até 5 km' },
  { value: 10, label: 'Até 10 km' },
  { value: 25, label: 'Até 25 km' },
  { value: 50, label: 'Até 50 km' },
];

/**
 * Enriquece as ofertas com distância estimada/exacta relativamente à localização do consumidor.
 */
export function attachDistancesToOffers(
  offers: OfferWithProduct[],
  userLocation: LocationPreference,
  markets: SpecificMarket[] = []
): OfferWithProduct[] {
  const userCoords = resolveLocationCoords({
    latitude: userLocation.latitude,
    longitude: userLocation.longitude,
    municipality: userLocation.municipality,
    province: userLocation.province,
  });

  if (!userCoords) {
    return offers;
  }

  const marketById = new Map<string, SpecificMarket>();
  for (const m of markets) {
    marketById.set(m.id, m);
  }

  return offers.map((item) => {
    const market = item.offer.marketId ? marketById.get(item.offer.marketId) : undefined;
    const targetCoords = resolveLocationCoords({
      latitude: market?.latitude ?? item.store?.latitude,
      longitude: market?.longitude ?? item.store?.longitude,
      municipality: item.offer.municipality || market?.municipality || item.store?.municipality,
      province: item.offer.province || market?.province || item.store?.province,
    });

    if (!targetCoords) {
      return item;
    }

    const km = distanceKm(userCoords.lat, userCoords.lng, targetCoords.lat, targetCoords.lng);
    return {
      ...item,
      distanceKm: km,
      distanceApprox: userCoords.isApprox || targetCoords.isApprox,
    };
  });
}

/**
 * Mensagens comerciais dinâmicas orientadas para o menor preço.
 */
export const PRICE_FIRST_MESSAGES = {
  tagline: 'Encontre o preço certo no lugar certo.',
  subMessages: [
    'Não compre antes de comparar.',
    'Descubra onde comprar mais barato.',
    'O melhor preço pode estar mais perto do que imagina.',
    'Poupe mais encontrando melhores preços.',
    'Descubra as melhores oportunidades nos mercados de Angola.',
  ],
  searchPlaceholderForMarket(marketName?: string): string {
    if (!marketName) {
      return 'Procurar preços baixos perto de si (ex.: arroz 25 kg, Galaxy A15)';
    }
    const lower = marketName.toLowerCase();
    if (lower.includes('kikolo')) {
      return 'Procurar preços baixos no Kikolo Shopping.';
    }
    if (lower.includes('século') || lower.includes('seculo')) {
      return 'Descubra as melhores promoções na Cidade do Século.';
    }
    if (lower.includes('china')) {
      return 'Encontrar o melhor preço na Cidade da China.';
    }
    if (lower.includes('lindeza')) {
      return 'Compare preços antes de comprar no Mercado Lindeza.';
    }
    return `Procurar preços baixos em ${marketName}.`;
  },
  marketPromoHeadline(marketName: string): string {
    const lower = marketName.toLowerCase();
    if (lower.includes('século') || lower.includes('seculo')) {
      return 'Promoções na Cidade do Século!';
    }
    if (lower.includes('kikolo')) {
      return 'Descubra os preços especiais no Kikolo Shopping.';
    }
    if (lower.includes('china')) {
      return 'Oportunidades ativas na Cidade da China.';
    }
    if (lower.includes('lindeza')) {
      return 'Preços especiais no Mercado Lindeza.';
    }
    return `Promoções ativas em ${marketName}.`;
  },
};
