import React, { useState } from 'react';
import {
  ArrowRight,
  Building2,
  Calculator,
  MapPin,
  Scale,
  Search,
  ShieldCheck,
  Store as StoreIcon,
  Tag,
} from 'lucide-react';
import { CatalogSchemaCard } from '../components/CatalogSchemaCard';
import { CategoryIcon } from '../components/CategoryIcon';
import { ConfirmationNotice } from '../components/ConfirmationNotice';
import { OfferCard } from '../components/OfferCard';
import { ProductImage } from '../components/ProductImage';
import { PWAInstallButton } from '../components/PWAInstallButton';
import {
  HERO_LUANDA_IMAGE,
  PRODUCT_CATEGORIES,
  VERIFIED_STORE_IMAGE,
} from '../data/categories';
import { formatKwanza, timestampToDate } from '../lib/formatters';
import { PRICE_FIRST_MESSAGES } from '../lib/geo';
import type {
  AppRoute,
  CategoryDefinition,
  OfferWithProduct,
  SpecificMarket,
  Store,
} from '../types/domain';

interface HomePageProps {
  offers: OfferWithProduct[];
  stores: Store[];
  categories?: CategoryDefinition[];
  markets?: SpecificMarket[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  locationLabel: string;
  onOpenLocation: () => void;
  favoriteIds: Set<string>;
  onToggleFavorite: (item: OfferWithProduct) => void;
  onNavigate: (route: AppRoute) => void;
  onSubmitSearch: (term: string) => void;
}

export const HomePage: React.FC<HomePageProps> = ({
  offers,
  stores,
  categories,
  markets = [],
  loading,
  error,
  onRetry,
  locationLabel,
  onOpenLocation,
  favoriteIds,
  onToggleFavorite,
  onNavigate,
  onSubmitSearch,
}) => {
  const [searchInput, setSearchInput] = useState('');
  const [marketQuery, setMarketQuery] = useState('');
  const activeCategories = categories && categories.length > 0 ? categories : PRODUCT_CATEGORIES;
  const featuredCategories = activeCategories.slice(0, 8);
  const filteredMarkets = markets
    .filter((m) =>
      marketQuery.trim()
        ? `${m.name} ${m.municipality} ${m.province}`.toLowerCase().includes(marketQuery.trim().toLowerCase())
        : true
    )
    .slice(0, 4);

  const openOfferOrigin = (item: OfferWithProduct) => {
    if (item.offer.publicationOrigin === 'specific_market' && item.offer.marketId) {
      onNavigate({ view: 'market', marketId: item.offer.marketId });
      return;
    }
    onNavigate({ view: 'store', storeId: item.offer.storeId });
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmitSearch(searchInput.trim());
  };

  // Compute lowest price per equivalenceKey to mark genuine best-price offers
  const lowestByKey = new Map<string, number>();
  for (const item of offers) {
    const key = item.product?.equivalenceKey || item.offer.equivalenceKey;
    const current = lowestByKey.get(key);
    if (current === undefined || item.effectivePriceKz < current) {
      lowestByKey.set(key, item.effectivePriceKz);
    }
  }

  const popularOffers = [...offers]
    .sort((a, b) => a.effectivePriceKz - b.effectivePriceKz)
    .slice(0, 4);

  const recentOffers = [...offers]
    .sort(
      (a, b) =>
        (timestampToDate(b.offer.updatedAt)?.getTime() || 0) -
        (timestampToDate(a.offer.updatedAt)?.getTime() || 0)
    )
    .slice(0, 4);

  const bestOpportunities = offers
    .filter((item) => {
      const key = item.product?.equivalenceKey || item.offer.equivalenceKey;
      return item.effectivePriceKz === lowestByKey.get(key);
    })
    .slice(0, 4);

  const promoOffers = offers
    .filter((item) => item.promoActive === true && item.savingsKz > 0)
    .sort((a, b) => a.effectivePriceKz - b.effectivePriceKz)
    .slice(0, 4);

  // Secção dinâmica de promoções dos mercados específicos:
  // APENAS renderizada quando existem promoções reais e dentro da validade.
  const marketPromotions = markets
    .map((market) => {
      const promos = offers
        .filter(
          (item) =>
            item.offer.publicationOrigin === 'specific_market' &&
            item.offer.marketId === market.id &&
            item.promoActive === true &&
            item.savingsKz > 0
        )
        .sort((a, b) => b.savingsPercent - a.savingsPercent || a.effectivePriceKz - b.effectivePriceKz);
      return { market, promos };
    })
    .filter((entry) => entry.promos.length > 0);

  const featuredStores = stores.slice(0, 3);
  const hasLiveOffers = offers.length > 0;

  return (
    <div className="space-y-12 md:space-y-14 pb-8">
      {/* Hero with bright Luanda retail backdrop & prominent search bar */}
      <section className="border-b border-[#E2E8F0] bg-white">
        <div className="mx-auto max-w-6xl px-4 md:px-6 py-8 md:py-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            <div className="lg:col-span-7 flex flex-col justify-center">
              <p className="text-xs font-semibold tracking-wide text-[#047857]">
                Angola · Compare preços antes de comprar · Kwanzas (Kz)
              </p>
              <h1 className="mt-2.5 font-display text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-tight text-[#0B2545] leading-[1.12]">
                {PRICE_FIRST_MESSAGES.tagline}
              </h1>
              <p className="mt-3.5 max-w-xl text-[15px] sm:text-base text-[#475569] leading-relaxed">
                Descubra onde comprar mais barato. O melhor preço pode estar mais perto do que
                imagina — pesquise produtos equivalentes e poupe nas lojas físicas e mercados de
                Angola.
              </p>

              {/* Prominent Search Form */}
              <form
                onSubmit={handleSearch}
                className="mt-6 flex flex-col sm:flex-row items-stretch gap-2.5"
                role="search"
                aria-label="Pesquisar os melhores preços no PreçoCerto"
              >
                <div className="relative flex-1">
                  <Search
                    className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-[#64748B]"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    placeholder={PRICE_FIRST_MESSAGES.searchPlaceholderForMarket()}
                    className="w-full min-h-[50px] rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] pl-11 pr-4 text-[15px] text-[#0F172A] placeholder:text-[#64748B] focus:bg-white focus:border-[#1D4ED8]"
                  />
                </div>
                <button
                  type="submit"
                  className="min-h-[50px] rounded-xl bg-[#1D4ED8] px-6 text-sm font-semibold text-white hover:bg-[#1E40AF] transition-colors whitespace-nowrap shrink-0"
                >
                  Encontrar menor preço
                </button>
              </form>

              <div className="mt-3.5 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[#475569]">
                <button
                  type="button"
                  onClick={onOpenLocation}
                  className="inline-flex min-h-[32px] items-center gap-1.5 font-medium text-[#0B2545] hover:text-[#1D4ED8] transition-colors"
                >
                  <MapPin className="h-3.5 w-3.5 text-[#1D4ED8]" aria-hidden="true" />
                  Localização: {locationLabel}
                </button>
                <span className="hidden sm:inline text-[#CBD5E1]" aria-hidden="true">
                  ·
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#059669]" aria-hidden="true" />
                  Lojas físicas verificadas
                </span>
                <span className="hidden sm:inline text-[#CBD5E1]" aria-hidden="true">
                  ·
                </span>
                <PWAInstallButton variant="inline" />
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="relative h-56 sm:h-72 lg:h-full min-h-[240px] w-full overflow-hidden rounded-2xl border border-[#E2E8F0] bg-[#F1F5F9]">
                <ProductImage
                  src={HERO_LUANDA_IMAGE}
                  alt="Galeria comercial moderna e luminosa em Luanda, Angola"
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#07192F]/80 via-[#07192F]/35 to-transparent p-5">
                  <p className="text-xs font-medium text-white/90">Compra presencial</p>
                  <p className="mt-0.5 font-display text-base font-semibold text-white">
                    Sem checkout online nem taxas escondidas
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Error Banner */}
      {error && (
        <section className="mx-auto max-w-6xl px-4 md:px-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <p>{error}</p>
            <button
              type="button"
              onClick={onRetry}
              className="min-h-[40px] rounded-lg bg-white border border-amber-300 px-4 text-xs font-semibold text-amber-900 hover:bg-amber-100 whitespace-nowrap"
            >
              Tentar novamente
            </button>
          </div>
        </section>
      )}

      {/* Categories (Compact Curated 8 + Ver todas as 24) */}
      <section className="mx-auto max-w-6xl px-4 md:px-6">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-[#0B2545]">
              Categorias
            </h2>
            <p className="mt-1 text-sm text-[#475569]">
              {activeCategories.length} categorias comerciais organizadas para Angola.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate({ view: 'categories' })}
            className="inline-flex min-h-[40px] items-center gap-1 text-sm font-semibold text-[#1D4ED8] hover:text-[#1E40AF] whitespace-nowrap shrink-0"
          >
            Ver todas ({activeCategories.length})
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-5 grid grid-cols-2 lg:grid-cols-4 gap-4 md:gap-5">
          {featuredCategories.map((category) => (
            <button
              key={category.id}
              type="button"
              onClick={() => onNavigate({ view: 'search', categoryId: category.id })}
              className="group flex flex-col overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white text-left transition-transform duration-200 hover:-translate-y-0.5"
            >
              {category.imageUrl ? (
                <div className="aspect-[4/3] w-full overflow-hidden bg-[#F1F5F9]">
                  <ProductImage
                    src={category.imageUrl}
                    alt={category.name}
                    fallbackLabel={category.shortName}
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                </div>
              ) : (
                <div className="flex aspect-[4/3] w-full items-center justify-center bg-gradient-to-br from-[#EFF6FF] to-[#F8FAFC] text-[#1D4ED8]">
                  <CategoryIcon iconKey={category.iconKey} className="h-10 w-10" />
                </div>
              )}
              <div className="p-3.5 sm:p-4">
                <h3 className="font-display text-sm sm:text-[15px] font-semibold text-[#0B2545] group-hover:text-[#1D4ED8] transition-colors">
                  {category.shortName}
                </h3>
                <p className="mt-1 text-xs text-[#64748B] line-clamp-2">
                  {category.subcategories.slice(0, 3).join(' · ')}
                </p>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Dynamic Market Promotions Showcase — ONLY visible when real active promos exist */}
      {!loading && marketPromotions.length > 0 && (
        <section className="mx-auto max-w-6xl px-4 md:px-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#047857]">
                <Tag className="h-3.5 w-3.5" aria-hidden="true" />
                Oportunidades nos mercados de Angola
              </p>
              <h2 className="mt-1 font-display text-xl sm:text-2xl font-bold text-[#0B2545]">
                Promoções nos Mercados Específicos
              </h2>
              <p className="mt-1 text-sm text-[#475569]">
                Não compre antes de comparar. Veja os descontos ativos e válidos hoje.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate({ view: 'promotions' })}
              className="inline-flex min-h-[40px] items-center gap-1 text-sm font-semibold text-[#047857] hover:text-[#065F46] whitespace-nowrap shrink-0 self-start sm:self-auto"
            >
              Ver todas as promoções
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {marketPromotions.slice(0, 4).map(({ market, promos }) => (
              <article
                key={`mkt-promo-${market.id}`}
                className="flex flex-col overflow-hidden rounded-2xl border border-[#A7F3D0] bg-white"
              >
                <div className="relative h-36 sm:h-40 w-full overflow-hidden bg-[#0B2545]">
                  {market.imageUrl ? (
                    <ProductImage
                      src={market.imageUrl}
                      alt={market.name}
                      fallbackLabel={market.name}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#0B2545] via-[#13355E] to-[#047857] text-white/90">
                      <Building2 className="h-12 w-12" aria-hidden="true" />
                    </div>
                  )}
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#07192F]/90 via-[#07192F]/50 to-transparent p-4">
                    <p className="text-[11px] font-semibold text-emerald-300 tabular-nums">
                      {promos.length} {promos.length === 1 ? 'promoção ativa' : 'promoções ativas'} · {market.municipality}
                    </p>
                    <h3 className="mt-0.5 font-display text-lg font-bold text-white leading-snug">
                      {PRICE_FIRST_MESSAGES.marketPromoHeadline(market.name)}
                    </h3>
                  </div>
                </div>

                <div className="flex flex-1 flex-col p-4 gap-3">
                  <ul className="divide-y divide-[#F1F5F9]">
                    {promos.slice(0, 2).map((item) => (
                      <li key={`mp-item-${item.offer.id}`} className="py-2 first:pt-0 last:pb-0">
                        <button
                          type="button"
                          onClick={() => onNavigate({ view: 'product', productId: item.offer.productId })}
                          className="flex w-full items-center justify-between gap-3 text-left group"
                        >
                          <span className="min-w-0 flex-1 text-sm font-medium text-[#0B2545] truncate group-hover:text-[#1D4ED8]">
                            {item.product?.name || 'Produto em promoção'}
                          </span>
                          <span className="shrink-0 text-right tabular-nums">
                            <span className="block text-sm font-bold text-[#047857]">
                              {formatKwanza(item.effectivePriceKz)}
                            </span>
                            <span className="block text-[11px] text-[#64748B] line-through">
                              {formatKwanza(item.offer.normalPriceKz)}
                            </span>
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>

                  <div className="mt-auto flex flex-wrap items-center gap-2 pt-2 border-t border-[#F1F5F9]">
                    <button
                      type="button"
                      onClick={() => onNavigate({ view: 'promotions', marketId: market.id })}
                      className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#059669] px-4 text-xs font-semibold text-white hover:bg-[#047857] transition-colors whitespace-nowrap"
                    >
                      <Tag className="h-3.5 w-3.5" aria-hidden="true" />
                      Ver promoções
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate({ view: 'market', marketId: market.id })}
                      className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-xl border border-[#CBD5E1] bg-white px-4 text-xs font-semibold text-[#0B2545] hover:bg-[#F1F5F9] transition-colors whitespace-nowrap"
                    >
                      Abrir {market.name}
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* Explorar Mercados Específicos */}
      {markets.length > 0 && (
        <section className="mx-auto max-w-6xl px-4 md:px-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <h2 className="font-display text-xl sm:text-2xl font-bold text-[#0B2545]">
                Explorar Mercados Específicos
              </h2>
              <p className="mt-1 text-sm text-[#475569]">
                Pesquise preços e localize bancas, lojas internas ou pavilhões nos grandes centros comerciais e mercados.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate({ view: 'markets' })}
              className="inline-flex min-h-[40px] items-center gap-1 text-sm font-semibold text-[#1D4ED8] hover:text-[#1E40AF] whitespace-nowrap shrink-0 self-start sm:self-auto"
            >
              Ver todos os mercados
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="mt-4 max-w-md relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" aria-hidden="true" />
            <input
              type="search"
              value={marketQuery}
              onChange={(e) => setMarketQuery(e.target.value)}
              placeholder="Filtrar mercado (ex.: Kikolo, Lindeza, Cidade da China)"
              className="w-full min-h-[42px] rounded-xl border border-[#CBD5E1] bg-white pl-10 pr-3 text-sm text-[#0F172A] placeholder:text-[#64748B]"
            />
          </div>

          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {filteredMarkets.map((market) => {
              const marketCount = offers.filter(
                (item) => item.offer.publicationOrigin === 'specific_market' && item.offer.marketId === market.id
              ).length;
              return (
                <button
                  key={market.id}
                  type="button"
                  onClick={() => onNavigate({ view: 'market', marketId: market.id })}
                  className="group flex flex-col justify-between rounded-2xl border border-[#E2E8F0] bg-white p-4 text-left hover:border-[#BFDBFE] hover:shadow-sm transition-all"
                >
                  <div className="space-y-1.5">
                    <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#1D4ED8]">
                      <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Mercado Específico
                    </div>
                    <h3 className="font-display text-base font-bold text-[#0B2545] group-hover:text-[#1D4ED8] transition-colors">
                      {market.name}
                    </h3>
                    <p className="text-xs text-[#64748B] line-clamp-1">
                      {market.municipality}, {market.province}
                    </p>
                  </div>
                  <div className="mt-3 pt-2.5 border-t border-[#F1F5F9] flex items-center justify-between text-xs">
                    <span className="font-medium text-[#475569] tabular-nums">
                      {marketCount} {marketCount === 1 ? 'oferta ativa' : 'ofertas ativas'}
                    </span>
                    <span className="font-semibold text-[#1D4ED8]">Abrir</span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Live Firestore Catalog Sections vs Honest Stage 1 Empty State */}
      {loading ? (
        <section className="mx-auto max-w-6xl px-4 md:px-6" aria-busy="true">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {[1, 2, 3, 4].map((n) => (
              <div
                key={n}
                className="h-80 rounded-2xl border border-[#E2E8F0] bg-white animate-pulse"
              />
            ))}
          </div>
        </section>
      ) : hasLiveOffers ? (
        <>
          {/* Popular Products */}
          <section className="mx-auto max-w-6xl px-4 md:px-6">
            <div className="flex items-end justify-between gap-4">
              <div>
                <h2 className="font-display text-xl sm:text-2xl font-bold text-[#0B2545]">
                  Produtos populares
                </h2>
                <p className="mt-1 text-sm text-[#475569]">
                  Artigos consultados com preços atualizados em Kwanzas.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate({ view: 'search' })}
                className="inline-flex min-h-[40px] items-center gap-1 text-sm font-semibold text-[#1D4ED8] whitespace-nowrap"
              >
                Ver catálogo
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {popularOffers.map((item) => {
                const key = item.product?.equivalenceKey || item.offer.equivalenceKey;
                return (
                  <OfferCard
                    key={item.offer.id}
                    item={item}
                    isBestPrice={item.effectivePriceKz === lowestByKey.get(key)}
                    isFavorite={favoriteIds.has(item.offer.productId)}
                    onOpenProduct={(id) => onNavigate({ view: 'product', productId: id })}
                    onOpenStore={() => openOfferOrigin(item)}
                    onToggleFavorite={onToggleFavorite}
                  />
                );
              })}
            </div>
          </section>

          {/* Best Opportunities */}
          <section className="mx-auto max-w-6xl px-4 md:px-6">
            <div className="flex items-end justify-between gap-4">
              <div>
                <h2 className="font-display text-xl sm:text-2xl font-bold text-[#0B2545]">
                  Melhores oportunidades
                </h2>
                <p className="mt-1 text-sm text-[#475569]">
                  Menor preço encontrado entre produtos equivalentes.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate({ view: 'compare' })}
                className="inline-flex min-h-[40px] items-center gap-1 text-sm font-semibold text-[#047857] whitespace-nowrap"
              >
                Comparar preços
                <Scale className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {bestOpportunities.map((item) => (
                <OfferCard
                  key={`best-${item.offer.id}`}
                  item={item}
                  isBestPrice
                  isFavorite={favoriteIds.has(item.offer.productId)}
                  onOpenProduct={(id) => onNavigate({ view: 'product', productId: id })}
                  onOpenStore={() => openOfferOrigin(item)}
                  onToggleFavorite={onToggleFavorite}
                />
              ))}
            </div>
          </section>

          {/* Promotions */}
          {promoOffers.length > 0 && (
            <section className="mx-auto max-w-6xl px-4 md:px-6">
              <div className="flex items-end justify-between gap-4">
                <div>
                  <h2 className="font-display text-xl sm:text-2xl font-bold text-[#0B2545]">
                    Promoções ativas
                  </h2>
                  <p className="mt-1 text-sm text-[#475569]">
                    Ofertas presenciais com redução verificada face ao preço normal.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate({ view: 'promotions' })}
                  className="inline-flex min-h-[40px] items-center gap-1 text-sm font-semibold text-[#047857] whitespace-nowrap"
                >
                  Ver promoções
                  <Tag className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
              <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                {promoOffers.map((item) => (
                  <OfferCard
                    key={`promo-${item.offer.id}`}
                    item={item}
                    isFavorite={favoriteIds.has(item.offer.productId)}
                    onOpenProduct={(id) => onNavigate({ view: 'product', productId: id })}
                    onOpenStore={() => openOfferOrigin(item)}
                    onToggleFavorite={onToggleFavorite}
                  />
                ))}
              </div>
            </section>
          )}

          {/* Recent Products */}
          <section className="mx-auto max-w-6xl px-4 md:px-6">
            <div className="flex items-end justify-between gap-4">
              <div>
                <h2 className="font-display text-xl sm:text-2xl font-bold text-[#0B2545]">
                  Produtos recentes
                </h2>
                <p className="mt-1 text-sm text-[#475569]">
                  Últimas atualizações submetidas e confirmadas.
                </p>
              </div>
            </div>
            <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {recentOffers.map((item) => (
                <OfferCard
                  key={`rec-${item.offer.id}`}
                  item={item}
                  isFavorite={favoriteIds.has(item.offer.productId)}
                  onOpenProduct={(id) => onNavigate({ view: 'product', productId: id })}
                  onOpenStore={(id) => onNavigate({ view: 'store', storeId: id })}
                  onToggleFavorite={onToggleFavorite}
                />
              ))}
            </div>
          </section>
        </>
      ) : (
        <section className="mx-auto max-w-6xl px-4 md:px-6">
          <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
            <div>
              <h2 className="font-display text-xl sm:text-2xl font-bold text-[#0B2545]">
                Estrutura do catálogo em preparação
              </h2>
              <p className="mt-1 text-sm text-[#475569] max-w-2xl">
                Não publicamos preços fictícios. Abaixo encontra exemplos da estrutura real que o
                PreçoCerto usa para comparar produtos equivalentes assim que as lojas verificadas
                publicarem ofertas.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate({ view: 'search' })}
              className="inline-flex min-h-[40px] items-center gap-1 text-sm font-semibold text-[#1D4ED8] whitespace-nowrap shrink-0"
            >
              Abrir pesquisa
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {featuredCategories.slice(0, 4).map((category) => (
              <CatalogSchemaCard
                key={`schema-${category.id}`}
                category={category}
                onExplore={(categoryId) => onNavigate({ view: 'search', categoryId })}
              />
            ))}
          </div>

          <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-4 border-t border-[#E2E8F0] pt-6 text-sm">
            <div>
              <h3 className="font-display font-semibold text-[#0B2545]">Produtos populares e recentes</h3>
              <p className="mt-1 text-[#475569]">
                Aparecerão automaticamente aqui assim que existirem ofertas ativas aprovadas no Firestore.
              </p>
            </div>
            <div>
              <h3 className="font-display font-semibold text-[#0B2545]">Melhores oportunidades</h3>
              <p className="mt-1 text-[#475569]">
                O sistema destaca em verde-esmeralda o menor preço apenas entre artigos com a mesma chave de equivalência.
              </p>
            </div>
            <div>
              <h3 className="font-display font-semibold text-[#0B2545]">Promoções reais</h3>
              <p className="mt-1 text-[#475569]">
                Cada promoção exige preço normal superior ao promocional, loja legalizada e data de atualização.
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Verified Stores Showcase */}
      <section className="mx-auto max-w-6xl px-4 md:px-6">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-[#0B2545]">
              Lojas verificadas em destaque
            </h2>
            <p className="mt-1 text-sm text-[#475569]">
              Estabelecimentos físicos legalizados com morada e navegação externa.
            </p>
          </div>
        </div>

        {featuredStores.length > 0 ? (
          <div className="mt-5 grid grid-cols-1 md:grid-cols-3 gap-5">
            {featuredStores.map((store) => (
              <button
                key={store.id}
                type="button"
                onClick={() => onNavigate({ view: 'store', storeId: store.id })}
                className="group flex flex-col overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white text-left transition-transform duration-200 hover:-translate-y-0.5"
              >
                <div className="aspect-[16/9] w-full overflow-hidden bg-[#F1F5F9]">
                  <ProductImage
                    src={store.coverImageUrl || VERIFIED_STORE_IMAGE}
                    alt={store.name}
                    fallbackLabel={store.name}
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                  />
                </div>
                <div className="p-4">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-[#047857]">
                    <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    Loja verificada
                  </div>
                  <h3 className="mt-1 font-display text-base font-semibold text-[#0B2545] group-hover:text-[#1D4ED8] transition-colors">
                    {store.name}
                  </h3>
                  <p className="mt-1 text-xs text-[#64748B]">
                    {store.municipality}, {store.province}
                  </p>
                </div>
              </button>
            ))}
          </div>
        ) : (
          <div className="mt-5 grid grid-cols-1 lg:grid-cols-12 gap-6 rounded-2xl border border-[#E2E8F0] bg-white overflow-hidden">
            <div className="lg:col-span-5 h-52 lg:h-auto bg-[#F1F5F9]">
              <ProductImage
                src={VERIFIED_STORE_IMAGE}
                alt="Interior de loja física organizada e luminosa"
                className="h-full w-full object-cover"
              />
            </div>
            <div className="lg:col-span-7 p-6 md:p-8 flex flex-col justify-center">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#1D4ED8]">
                <StoreIcon className="h-4 w-4" aria-hidden="true" />
                Diretório pronto para adesão
              </div>
              <h3 className="mt-2 font-display text-xl font-bold text-[#0B2545]">
                Ainda sem lojas físicas publicadas
              </h3>
              <p className="mt-2 text-sm text-[#475569] leading-relaxed max-w-xl">
                A verificação documental de estabelecimentos físicos já está aberta. As lojas
                aprovadas publicam preços em Kwanzas diretamente no catálogo, com morada, horários
                e confirmação periódica de stock.
              </p>
              <div className="mt-5 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onNavigate({ view: 'store_apply' })}
                  className="min-h-[44px] rounded-xl bg-[#0B2545] px-5 text-sm font-semibold text-white hover:bg-[#13355E] transition-colors whitespace-nowrap"
                >
                  Candidatar loja física
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate({ view: 'categories' })}
                  className="min-h-[44px] rounded-xl border border-[#CBD5E1] px-5 text-sm font-semibold text-[#0B2545] hover:bg-[#F1F5F9] transition-colors whitespace-nowrap"
                >
                  Explorar categorias
                </button>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Quanto posso poupar? CTA */}
      <section className="mx-auto max-w-6xl px-4 md:px-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5] p-5 md:p-6">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#059669] text-white">
              <Calculator className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="font-display text-base sm:text-lg font-bold text-[#0B2545]">
                Quanto posso poupar na minha lista de compras?
              </h2>
              <p className="mt-0.5 text-sm text-[#334155]">
                Compare o custo total numa só loja física versus dividir pelos preços mais baixos,
                com opção de incluir o seu custo de deslocação.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate({ view: 'shopping_lists' })}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#059669] px-5 text-sm font-semibold text-white hover:bg-[#047857] transition-colors whitespace-nowrap shrink-0"
          >
            Calcular poupança
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </section>

      {/* Notice & PWA Install */}
      <section className="mx-auto max-w-6xl px-4 md:px-6 space-y-4">
        <ConfirmationNotice />
        <PWAInstallButton variant="card" />
      </section>
    </div>
  );
};
