import React, { useMemo, useState } from 'react';
import { ArrowRight, Building2, MapPin, SlidersHorizontal, Tag } from 'lucide-react';
import { ConfirmationNotice } from '../components/ConfirmationNotice';
import { OfferCard } from '../components/OfferCard';
import { ANGOLA_PROVINCES, getMunicipalitiesForProvince } from '../data/angolaLocations';
import { PRODUCT_CATEGORIES } from '../data/categories';
import { DISTANCE_RADIUS_OPTIONS, PRICE_FIRST_MESSAGES } from '../lib/geo';
import {
  filterAndSortOffersWithProximity,
  type OfferSortMode,
} from '../services/catalogService';
import type {
  AppRoute,
  CategoryDefinition,
  LocationPreference,
  OfferWithProduct,
  SpecificMarket,
} from '../types/domain';

interface PromotionsPageProps {
  offers: OfferWithProduct[];
  categories?: CategoryDefinition[];
  markets?: SpecificMarket[];
  loading: boolean;
  initialCategoryId?: string;
  initialMarketId?: string;
  location: LocationPreference;
  onChangeLocation: (province: string, municipality: string) => void;
  onOpenLocation: () => void;
  favoriteIds: Set<string>;
  onToggleFavorite: (item: OfferWithProduct) => void;
  onNavigate: (route: AppRoute) => void;
}

export const PromotionsPage: React.FC<PromotionsPageProps> = ({
  offers,
  categories,
  markets = [],
  loading,
  initialCategoryId = 'all',
  initialMarketId = 'all',
  location,
  onChangeLocation,
  onOpenLocation,
  favoriteIds,
  onToggleFavorite,
  onNavigate,
}) => {
  const activeCategories = categories && categories.length > 0 ? categories : PRODUCT_CATEGORIES;
  const hasUserLocation =
    location.source !== 'none' || location.province !== 'all' || typeof location.latitude === 'number';

  const [categoryId, setCategoryId] = useState(initialCategoryId);
  const [marketId, setMarketId] = useState(initialMarketId);
  const [maxDistanceKm, setMaxDistanceKm] = useState<number | 'all'>('all');
  const [sortBy, setSortBy] = useState<OfferSortMode>(hasUserLocation ? 'best_nearby' : 'price_asc');
  const [filtersOpen, setFiltersOpen] = useState(false);

  const municipalities =
    location.province !== 'all' ? getMunicipalitiesForProvince(location.province) : [];

  // Conta promoções ativas por mercado específico (apenas com data válida e desconto real)
  const marketPromoSummary = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of offers) {
      if (
        item.offer.publicationOrigin === 'specific_market' &&
        item.offer.marketId &&
        item.promoActive === true &&
        item.savingsKz > 0
      ) {
        map.set(item.offer.marketId, (map.get(item.offer.marketId) || 0) + 1);
      }
    }
    return markets
      .filter((m) => (map.get(m.id) || 0) > 0)
      .map((m) => ({ market: m, count: map.get(m.id) || 0 }));
  }, [offers, markets]);

  const { primary, distantCheaper, outOfRadiusCount } = useMemo(
    () =>
      filterAndSortOffersWithProximity(offers, {
        categoryId,
        marketId,
        province: location.province,
        municipality: location.municipality,
        onlyPromo: true,
        maxDistanceKm,
        sortBy,
      }),
    [offers, categoryId, marketId, location.province, location.municipality, maxDistanceKm, sortBy]
  );

  const lowestByKey = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of [...primary, ...distantCheaper]) {
      const key = item.product?.equivalenceKey || item.offer.equivalenceKey;
      const cur = map.get(key);
      if (cur === undefined || item.effectivePriceKz < cur) {
        map.set(key, item.effectivePriceKz);
      }
    }
    return map;
  }, [primary, distantCheaper]);

  const openOrigin = (item: OfferWithProduct) => {
    if (item.offer.publicationOrigin === 'specific_market' && item.offer.marketId) {
      onNavigate({ view: 'market', marketId: item.offer.marketId });
    } else {
      onNavigate({ view: 'store', storeId: item.offer.storeId });
    }
  };

  const resetFilters = () => {
    setCategoryId('all');
    setMarketId('all');
    setMaxDistanceKm('all');
    setSortBy(hasUserLocation ? 'best_nearby' : 'price_asc');
    onChangeLocation('all', 'all');
  };

  const activeFiltersCount =
    (categoryId !== 'all' ? 1 : 0) +
    (marketId !== 'all' ? 1 : 0) +
    (location.province !== 'all' ? 1 : 0) +
    (location.municipality !== 'all' ? 1 : 0) +
    (maxDistanceKm !== 'all' ? 1 : 0);

  return (
    <div className="mx-auto max-w-6xl px-4 md:px-6 py-6 md:py-10 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#E2E8F0] pb-6">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#047857]">
            <Tag className="h-3.5 w-3.5" aria-hidden="true" />
            Promoções ativas em Angola
          </p>
          <h1 className="mt-1.5 font-display text-2xl sm:text-3xl font-bold text-[#0B2545]">
            Descubra onde comprar mais barato.
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-[#475569] leading-relaxed">
            {PRICE_FIRST_MESSAGES.tagline} Apenas promoções reais com preço normal superior ao
            promocional e dentro da validade registada.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenLocation}
          className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-4 text-xs font-semibold text-[#0B2545] hover:bg-[#F1F5F9] self-start sm:self-auto whitespace-nowrap shrink-0"
        >
          <MapPin className="h-3.5 w-3.5 text-[#1D4ED8]" aria-hidden="true" />
          {location.province === 'all'
            ? 'Definir localização'
            : location.municipality !== 'all'
              ? `${location.municipality}, ${location.province}`
              : location.province}
        </button>
      </div>

      {/* Quick Specific Market Promo Filter Strip (only shown when active promos exist in markets) */}
      {marketPromoSummary.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setMarketId('all')}
            className={`min-h-[38px] rounded-xl px-3.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              marketId === 'all'
                ? 'bg-[#0B2545] text-white'
                : 'border border-[#CBD5E1] bg-white text-[#0B2545] hover:bg-[#F8FAFC]'
            }`}
          >
            Todos os locais
          </button>
          {marketPromoSummary.map(({ market, count }) => (
            <button
              key={market.id}
              type="button"
              onClick={() => setMarketId(marketId === market.id ? 'all' : market.id)}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                marketId === market.id
                  ? 'bg-[#059669] text-white'
                  : 'border border-[#CBD5E1] bg-white text-[#0B2545] hover:border-[#059669]'
              }`}
            >
              <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
              {market.name}
              <span className="tabular-nums opacity-80">({count})</span>
            </button>
          ))}
        </div>
      )}

      {/* Mobile Filter Toggle */}
      <div className="flex items-center justify-between lg:hidden">
        <button
          type="button"
          onClick={() => setFiltersOpen((prev) => !prev)}
          className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[#CBD5E1] bg-white px-4 text-sm font-semibold text-[#0B2545]"
        >
          <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
          Filtros{activeFiltersCount > 0 ? ` (${activeFiltersCount})` : ''}
        </button>
        {activeFiltersCount > 0 && (
          <button
            type="button"
            onClick={resetFilters}
            className="text-xs font-semibold text-[#1D4ED8] hover:underline"
          >
            Limpar filtros
          </button>
        )}
      </div>

      {/* Filters Toolbar */}
      <div
        className={`${
          filtersOpen ? 'grid' : 'hidden lg:grid'
        } grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-4`}
      >
        <div>
          <label htmlFor="promo-cat" className="block text-xs font-medium text-[#475569]">
            Categoria
          </label>
          <select
            id="promo-cat"
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            className="mt-1 w-full min-h-[42px] rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A]"
          >
            <option value="all">Todas</option>
            {activeCategories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.shortName}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="promo-market" className="block text-xs font-medium text-[#475569]">
            Mercado
          </label>
          <select
            id="promo-market"
            value={marketId}
            onChange={(e) => setMarketId(e.target.value)}
            disabled={markets.length === 0}
            className="mt-1 w-full min-h-[42px] rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] disabled:bg-[#F1F5F9]"
          >
            <option value="all">Todos</option>
            {markets.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="promo-prov" className="block text-xs font-medium text-[#475569]">
            Província
          </label>
          <select
            id="promo-prov"
            value={location.province}
            onChange={(e) => onChangeLocation(e.target.value, 'all')}
            className="mt-1 w-full min-h-[42px] rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A]"
          >
            <option value="all">Toda Angola</option>
            {ANGOLA_PROVINCES.map((p) => (
              <option key={p.name} value={p.name}>
                {p.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="promo-mun" className="block text-xs font-medium text-[#475569]">
            Município
          </label>
          <select
            id="promo-mun"
            value={location.municipality}
            onChange={(e) => onChangeLocation(location.province, e.target.value)}
            disabled={location.province === 'all'}
            className="mt-1 w-full min-h-[42px] rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] disabled:bg-[#F1F5F9]"
          >
            <option value="all">Todos</option>
            {municipalities.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="promo-dist" className="block text-xs font-medium text-[#475569]">
            Distância
          </label>
          <select
            id="promo-dist"
            value={maxDistanceKm === 'all' ? 'all' : String(maxDistanceKm)}
            onChange={(e) =>
              setMaxDistanceKm(e.target.value === 'all' ? 'all' : Number(e.target.value))
            }
            disabled={!hasUserLocation}
            className="mt-1 w-full min-h-[42px] rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] disabled:bg-[#F1F5F9] disabled:text-[#64748B]"
          >
            {DISTANCE_RADIUS_OPTIONS.map((opt) => (
              <option key={String(opt.value)} value={String(opt.value)}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="promo-sort" className="block text-xs font-medium text-[#475569]">
            Ordenar por
          </label>
          <select
            id="promo-sort"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as OfferSortMode)}
            className="mt-1 w-full min-h-[42px] rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A]"
          >
            <option value="best_nearby">Menor preço perto de mim</option>
            <option value="price_asc">Menor preço promocional</option>
            <option value="savings_desc">Maior desconto (%)</option>
            <option value="distance_asc">Mais próximos</option>
            <option value="ending_soon">Termina em breve</option>
            <option value="recent">Mais recentes</option>
          </select>
        </div>
      </div>

      {/* Results Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
        <p className="text-[#475569]">
          <strong className="font-semibold text-[#0B2545] tabular-nums">{primary.length}</strong>{' '}
          {primary.length === 1 ? 'promoção ativa' : 'promoções ativas'}
          {maxDistanceKm !== 'all' && ` num raio de ${maxDistanceKm} km`}
        </p>
        {activeFiltersCount > 0 && (
          <button
            type="button"
            onClick={resetFilters}
            className="text-xs font-semibold text-[#1D4ED8] hover:underline"
          >
            Limpar filtros
          </button>
        )}
      </div>

      {/* Main Results */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-80 rounded-2xl border border-[#E2E8F0] bg-white animate-pulse" />
          ))}
        </div>
      ) : primary.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {primary.map((item) => {
            const key = item.product?.equivalenceKey || item.offer.equivalenceKey;
            return (
              <OfferCard
                key={item.offer.id}
                item={item}
                isBestPrice={item.effectivePriceKz === lowestByKey.get(key)}
                isFavorite={favoriteIds.has(item.offer.productId)}
                showPromoDates
                onOpenProduct={(id) => onNavigate({ view: 'product', productId: id })}
                onOpenStore={() => openOrigin(item)}
                onToggleFavorite={onToggleFavorite}
              />
            );
          })}
        </div>
      ) : (
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-8 md:p-12 text-center space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#ECFDF5] text-[#059669]">
            <Tag className="h-6 w-6" aria-hidden="true" />
          </div>
          <h2 className="font-display text-lg font-bold text-[#0B2545]">
            Sem promoções ativas para estes filtros
          </h2>
          <p className="mx-auto max-w-md text-sm text-[#475569] leading-relaxed">
            O PreçoCerto exibe apenas promoções reais e dentro do prazo de validade. Não publicamos
            descontos fictícios.
            {outOfRadiusCount > 0 && ' Veja abaixo oportunidades mais distantes encontradas.'}
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-1">
            {maxDistanceKm !== 'all' && (
              <button
                type="button"
                onClick={() => setMaxDistanceKm('all')}
                className="min-h-[44px] rounded-xl bg-[#1D4ED8] px-5 text-sm font-semibold text-white hover:bg-[#1E40AF]"
              >
                Alargar raio de pesquisa
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate({ view: 'search' })}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-5 text-sm font-semibold text-[#0B2545] hover:bg-[#F1F5F9]"
            >
              Comparar todos os preços
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* Oportunidades mais distantes com menor preço */}
      {distantCheaper.length > 0 && (
        <section className="space-y-4 border-t border-[#E2E8F0] pt-6">
          <div>
            <h2 className="font-display text-lg sm:text-xl font-bold text-[#0B2545]">
              Oportunidades mais distantes
            </h2>
            <p className="mt-1 text-sm text-[#475569]">
              Encontrámos promoções mais baratas fora do raio de {maxDistanceKm} km selecionado.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {distantCheaper.map((item) => (
              <OfferCard
                key={`dist-${item.offer.id}`}
                item={item}
                isBestPrice
                isFavorite={favoriteIds.has(item.offer.productId)}
                showPromoDates
                onOpenProduct={(id) => onNavigate({ view: 'product', productId: id })}
                onOpenStore={() => openOrigin(item)}
                onToggleFavorite={onToggleFavorite}
              />
            ))}
          </div>
        </section>
      )}

      <ConfirmationNotice compact />
    </div>
  );
};
