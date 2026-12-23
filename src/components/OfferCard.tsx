import React from 'react';
import { Building2, Heart, MapPin, ShieldCheck, Tag } from 'lucide-react';
import {
  formatKwanza,
  formatPromoPeriod,
  formatUpdatedAt,
  getAvailabilityLabel,
} from '../lib/formatters';
import { formatDistance } from '../lib/geo';
import { buildMarketLocationSummary } from '../services/marketService';
import type { OfferWithProduct } from '../types/domain';
import { ProductImage } from './ProductImage';

interface OfferCardProps {
  item: OfferWithProduct;
  isBestPrice?: boolean;
  isFavorite?: boolean;
  onOpenProduct: (productId: string) => void;
  onOpenStore: (storeId: string) => void;
  onToggleFavorite?: (item: OfferWithProduct) => void;
  showPromoDates?: boolean;
}

export const OfferCard: React.FC<OfferCardProps> = ({
  item,
  isBestPrice = false,
  isFavorite = false,
  onOpenProduct,
  onOpenStore,
  onToggleFavorite,
  showPromoDates = false,
}) => {
  const {
    offer,
    product,
    effectivePriceKz,
    savingsKz,
    savingsPercent,
    promoActive,
    distanceKm,
    distanceApprox,
  } = item;
  const availability = getAvailabilityLabel(offer.availabilityStatus);
  const title = product?.name || 'Produto em catálogo';
  const specLine = [product?.brand, product?.model, product?.sizeOrCapacity]
    .filter(Boolean)
    .join(' · ');
  const isSpecificMarket = offer.publicationOrigin === 'specific_market' && Boolean(offer.marketName);
  const internalSummary = isSpecificMarket ? buildMarketLocationSummary(offer) : '';
  const hasRealPromo = (promoActive === true) && savingsKz > 0;
  const distanceLabel = formatDistance(distanceKm, distanceApprox);
  const promoPeriod = showPromoDates && hasRealPromo
    ? formatPromoPeriod(offer.promoStartAt, offer.promoEndAt)
    : null;

  return (
    <article className="group flex flex-col overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white transition-transform duration-200 hover:-translate-y-0.5 hover:border-[#CBD5E1]">
      {/* Product Photo */}
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#F1F5F9]">
        <button
          type="button"
          onClick={() => onOpenProduct(offer.productId)}
          className="block h-full w-full text-left"
          aria-label={`Ver detalhes de ${title}`}
        >
          <ProductImage
            src={product?.imageUrl}
            alt={title}
            fallbackLabel={product?.brand || title}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        </button>

        {onToggleFavorite && (
          <button
            type="button"
            onClick={() => onToggleFavorite(item)}
            aria-label={isFavorite ? 'Remover dos favoritos' : 'Guardar nos favoritos'}
            aria-pressed={isFavorite}
            className="absolute right-2.5 top-2.5 flex h-10 w-10 items-center justify-center rounded-full bg-white/95 text-[#0B2545] shadow-sm transition-colors hover:bg-white"
          >
            <Heart
              className={`h-4 w-4 ${isFavorite ? 'fill-[#DC2626] text-[#DC2626]' : ''}`}
              aria-hidden="true"
            />
          </button>
        )}

        {/* Single crisp corner label only for genuine discount or best price */}
        {(hasRealPromo || isBestPrice) && (
          <span className="pointer-events-none absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-md bg-[#059669] px-2 py-1 text-[11px] font-bold text-white tabular-nums shadow-sm">
            {hasRealPromo ? (
              <>
                <Tag className="h-3 w-3" aria-hidden="true" />
                -{savingsPercent}% Promoção
              </>
            ) : (
              'Melhor preço'
            )}
          </span>
        )}
      </div>

      {/* Card Body — Price-First Visual Hierarchy */}
      <div className="flex flex-1 flex-col p-4">
        {/* Dominant Price Block */}
        <div className="pb-3 border-b border-[#F1F5F9]">
          <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
            <span
              className={`font-display text-2xl sm:text-[26px] font-extrabold leading-none tracking-tight tabular-nums ${
                isBestPrice || hasRealPromo ? 'text-[#047857]' : 'text-[#0B2545]'
              }`}
            >
              {formatKwanza(effectivePriceKz)}
            </span>
            {hasRealPromo && (
              <span className="text-xs font-medium text-[#64748B] line-through tabular-nums">
                {formatKwanza(offer.normalPriceKz)}
              </span>
            )}
          </div>
          {hasRealPromo && (
            <p className="mt-1 text-[11px] font-semibold text-[#047857] tabular-nums">
              Poupa {formatKwanza(savingsKz)}
              {promoPeriod ? ` · ${promoPeriod}` : ''}
            </p>
          )}
          {!hasRealPromo && isBestPrice && (
            <p className="mt-1 text-[11px] font-semibold text-[#047857]">
              Menor preço encontrado entre equivalentes
            </p>
          )}
        </div>

        {/* Product Title & Specs */}
        <button
          type="button"
          onClick={() => onOpenProduct(offer.productId)}
          className="mt-2.5 text-left"
        >
          <h3 className="font-display text-[14px] sm:text-[15px] font-semibold leading-snug text-[#0B2545] line-clamp-2 group-hover:text-[#1D4ED8] transition-colors">
            {title}
          </h3>
        </button>
        {specLine && (
          <p className="mt-1 text-xs text-[#64748B] line-clamp-1">{specLine}</p>
        )}

        {/* Store / Specific Market & Distance */}
        <div className="mt-auto pt-3 space-y-1.5 text-xs">
          <div className="flex items-start justify-between gap-2">
            <button
              type="button"
              onClick={() => onOpenStore(offer.storeId)}
              className="inline-flex min-w-0 items-center gap-1 font-semibold text-[#0B2545] hover:text-[#1D4ED8] transition-colors text-left"
            >
              {isSpecificMarket ? (
                <Building2 className="h-3.5 w-3.5 shrink-0 text-[#1D4ED8]" aria-hidden="true" />
              ) : offer.isStoreVerified ? (
                <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#059669]" aria-hidden="true" />
              ) : null}
              <span className="truncate">
                {isSpecificMarket ? offer.marketName : offer.storeName}
              </span>
            </button>

            {distanceLabel && (
              <span className="shrink-0 font-semibold text-[#1D4ED8] tabular-nums whitespace-nowrap">
                {distanceLabel}
              </span>
            )}
          </div>

          {isSpecificMarket && (
            <p className="text-[11px] font-medium text-[#1D4ED8] line-clamp-1">
              Mercado Específico{internalSummary ? ` · ${internalSummary}` : ''}
            </p>
          )}

          <div className="flex items-center justify-between gap-2 text-[11px] text-[#64748B]">
            <span className="inline-flex items-center gap-1 min-w-0 truncate">
              <MapPin className="h-3 w-3 shrink-0 text-[#94A3B8]" aria-hidden="true" />
              <span className="truncate">{offer.municipality}, {offer.province}</span>
            </span>
            <span
              className={`shrink-0 font-medium ${
                availability.tone === 'emerald'
                  ? 'text-[#047857]'
                  : availability.tone === 'amber'
                    ? 'text-amber-700'
                    : 'text-[#64748B]'
              }`}
            >
              {availability.label}
            </span>
          </div>

          <p className="text-[11px] text-[#94A3B8]">
            Atualizado: {formatUpdatedAt(offer.updatedAt)}
          </p>
        </div>
      </div>
    </article>
  );
};
