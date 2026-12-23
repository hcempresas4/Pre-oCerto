import type { Offer } from '../types/domain';
import { timestampToDate } from './formatters';

export const AVAILABILITY_WARNING_DAY = 25;
export const AVAILABILITY_EXPIRY_DAY = 30;
export const MS_PER_DAY = 1000 * 60 * 60 * 24;

export type ConfirmationLifecycleState =
  | 'available'
  | 'expiring_soon'
  | 'awaiting_confirmation'
  | 'expired';

export interface OfferConfirmationInfo {
  state: ConfirmationLifecycleState;
  label: string;
  tone: 'emerald' | 'amber' | 'red' | 'slate';
  daysSinceConfirmation: number;
  daysRemaining: number;
  needsWarning25: boolean;
  needsWarning30: boolean;
  isExpired: boolean;
  isOutOfStock: boolean;
  isVisibleAsAvailable: boolean;
}

/**
 * Evaluates the 30-day confirmation lifecycle for an offer.
 * Accepts an optional `now` date so tests can verify 25/30/31-day transitions
 * without changing production deadlines.
 */
export function getOfferConfirmationInfo(
  offer: Pick<Offer, 'lastConfirmedAt' | 'updatedAt' | 'availabilityStatus' | 'status'>,
  now: Date = new Date()
): OfferConfirmationInfo {
  const baseDate = timestampToDate(offer.lastConfirmedAt) || timestampToDate(offer.updatedAt) || now;
  const elapsedMs = Math.max(0, now.getTime() - baseDate.getTime());
  const daysSinceConfirmation = Math.floor(elapsedMs / MS_PER_DAY);
  const daysRemaining = Math.max(0, AVAILABILITY_EXPIRY_DAY - daysSinceConfirmation);
  const isOutOfStock = offer.availabilityStatus === 'out_of_stock';

  if (offer.status === 'expired' || daysSinceConfirmation > AVAILABILITY_EXPIRY_DAY) {
    return {
      state: 'expired',
      label: 'Indisponível (expirado +30 dias)',
      tone: 'red',
      daysSinceConfirmation,
      daysRemaining: 0,
      needsWarning25: false,
      needsWarning30: true,
      isExpired: true,
      isOutOfStock,
      isVisibleAsAvailable: false,
    };
  }

  if (daysSinceConfirmation >= AVAILABILITY_EXPIRY_DAY) {
    return {
      state: 'awaiting_confirmation',
      label: 'Aguardando confirmação (30 dias)',
      tone: 'red',
      daysSinceConfirmation,
      daysRemaining: 0,
      needsWarning25: true,
      needsWarning30: true,
      isExpired: false,
      isOutOfStock,
      isVisibleAsAvailable: !isOutOfStock,
    };
  }

  if (daysSinceConfirmation >= AVAILABILITY_WARNING_DAY) {
    return {
      state: 'expiring_soon',
      label: `Próximo da confirmação (${daysRemaining} ${daysRemaining === 1 ? 'dia' : 'dias'})`,
      tone: 'amber',
      daysSinceConfirmation,
      daysRemaining,
      needsWarning25: true,
      needsWarning30: false,
      isExpired: false,
      isOutOfStock,
      isVisibleAsAvailable: !isOutOfStock,
    };
  }

  return {
    state: 'available',
    label: isOutOfStock ? 'Indisponível (esgotado)' : 'Disponível',
    tone: isOutOfStock ? 'slate' : 'emerald',
    daysSinceConfirmation,
    daysRemaining,
    needsWarning25: false,
    needsWarning30: false,
    isExpired: false,
    isOutOfStock,
    isVisibleAsAvailable: !isOutOfStock,
  };
}

/**
 * Parses an ISO date string (YYYY-MM-DD) or Firestore timestamp into start/end-of-day Date.
 */
function parseBoundaryDate(value: unknown, mode: 'start' | 'end'): Date | null {
  if (!value) return null;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      return new Date(`${trimmed}T${mode === 'start' ? '00:00:00.000' : '23:59:59.999'}Z`);
    }
    const parsed = new Date(trimmed);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  return timestampToDate(value);
}

export interface PromotionStatus {
  isActiveNow: boolean;
  isScheduled: boolean;
  isExpired: boolean;
}

/**
 * Evaluates whether an offer's promotion is currently active.
 * Automatically reverts to normalPriceKz when promoEndAt passes.
 */
export function getPromotionStatus(
  offer: Pick<Offer, 'hasPromotion' | 'normalPriceKz' | 'promoPriceKz' | 'promoStartAt' | 'promoEndAt'>,
  now: Date = new Date()
): PromotionStatus {
  const hasValidNumbers =
    offer.hasPromotion &&
    typeof offer.promoPriceKz === 'number' &&
    offer.promoPriceKz > 0 &&
    offer.promoPriceKz < offer.normalPriceKz;

  if (!hasValidNumbers) {
    return { isActiveNow: false, isScheduled: false, isExpired: false };
  }

  const startDate = parseBoundaryDate(offer.promoStartAt, 'start');
  const endDate = parseBoundaryDate(offer.promoEndAt, 'end');

  if (startDate && now.getTime() < startDate.getTime()) {
    return { isActiveNow: false, isScheduled: true, isExpired: false };
  }

  if (endDate && now.getTime() > endDate.getTime()) {
    return { isActiveNow: false, isScheduled: false, isExpired: true };
  }

  return { isActiveNow: true, isScheduled: false, isExpired: false };
}

/**
 * Generates a deterministic cycle key from lastConfirmedAt so 25/30-day alerts
 * are sent at most once per 30-day confirmation cycle.
 */
export function getConfirmationCycleKey(lastConfirmedAt: unknown): string {
  const date = timestampToDate(lastConfirmedAt);
  if (!date) return 'unknown';
  return date.toISOString().slice(0, 10).replace(/-/g, '');
}
