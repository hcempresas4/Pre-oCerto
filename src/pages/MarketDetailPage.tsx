import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Building2,
  Clock,
  ExternalLink,
  Mail,
  MapPin,
  Navigation,
  Phone,
  Search,
  Tag,
} from 'lucide-react';
import { OfferCard } from '../components/OfferCard';
import { ProductImage } from '../components/ProductImage';
import { getOfferConfirmationInfo } from '../lib/availability';
import { formatKwanza, formatPromoPeriod, timestampToDate } from '../lib/formatters';
import { PRICE_FIRST_MESSAGES } from '../lib/geo';
import { buildMarketLocationSummary } from '../services/marketService';
import type {
  AppRoute,
  CategoryDefinition,
  OfferWithProduct,
  SpecificMarket,
} from '../types/domain';

interface MarketDetailPageProps {
  marketId: string;
  markets: SpecificMarket[];
  offers: OfferWithProduct[];
  categories: CategoryDefinition[];
  favoriteIds: Set<string>;
  onToggleFavorite: (item: OfferWithProduct) => void;
  onNavigate: (route: AppRoute) => void;
}

export const MarketDetailPage: React.FC<MarketDetailPageProps> = ({
  marketId,
  markets,
  offers,
  categories,
  favoriteIds,
  onToggleFavorite,
  onNavigate,
}) => {
  const market = markets.find((m) => m.id === marketId);

  const [query, setQuery] = useState('');
  const [categoryId, setCategoryId] = useState('all');
  const [subcategory, setSubcategory] = useState('all');
  const [onlyPromo, setOnlyPromo] = useState(false);
  const [sortBy, setSortBy] = useState<'price_asc' | 'savings_desc' | 'price_desc' | 'recent'>('price_asc');

  const marketOffers = useMemo(() => {
    const now = new Date();
    return offers.filter((item) => {
      const belongs = item.offer.marketId === marketId || item.offer.storeId === marketId;
      if (!belongs) return false;
      return getOfferConfirmationInfo(item.offer, now).isVisibleAsAvailable;
    });
  }, [offers, marketId]);

  const marketActivePromos = useMemo(
    () =>
      marketOffers
        .filter((item) => item.promoActive === true && item.savingsKz > 0)
        .sort((a, b) => a.effectivePriceKz - b.effectivePriceKz),
    [marketOffers]
  );

  const categoriesWithOffers = useMemo(() => {
    const ids = new Set<string>();
    for (const item of marketOffers) {
      const cId = item.product?.categoryId || item.offer.categoryId;
      if (cId) ids.add(cId);
    }
    return categories.filter((c) => ids.has(c.id));
  }, [marketOffers, categories]);

  const selectedCategory = categories.find((c) => c.id === categoryId);

  const filteredOffers = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = marketOffers.filter((entry) => {
      const { offer, product, promoActive } = entry;
      if (categoryId !== 'all') {
        const cId = product?.categoryId || offer.categoryId;
        if (cId !== categoryId) return false;
      }
      if (subcategory !== 'all') {
        const target = subcategory.toLowerCase();
        const sub = (product?.subcategory || offer.subcategory || '').toLowerCase();
        const subSub = (product?.subSubcategory || offer.subSubcategory || '').toLowerCase();
        if (sub !== target && subSub !== target) return false;
      }
      if (onlyPromo && !(promoActive === true && entry.savingsKz > 0)) return false;
      if (q) {
        const text = [
          product?.name || '',
          product?.brand || '',
          product?.model || '',
          product?.subcategory || offer.subcategory || '',
          offer.storeName,
          offer.internalStoreName || '',
          offer.spaceNumber || '',
          offer.block || '',
          offer.corridor || '',
          offer.section || '',
          offer.internalReference || '',
        ]
          .join(' ')
          .toLowerCase();
        if (!q.split(/\s+/).filter(Boolean).every((t) => text.includes(t))) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'price_asc') return a.effectivePriceKz - b.effectivePriceKz;
      if (sortBy === 'price_desc') return b.effectivePriceKz - a.effectivePriceKz;
      if (sortBy === 'savings_desc') return b.savingsPercent - a.savingsPercent || a.effectivePriceKz - b.effectivePriceKz;
      return (timestampToDate(b.offer.updatedAt)?.getTime() || 0) - (timestampToDate(a.offer.updatedAt)?.getTime() || 0);
    });
  }, [marketOffers, categoryId, subcategory, onlyPromo, query, sortBy]);

  if (!market) {
    return (
      <div className="mx-auto max-w-4xl px-4 md:px-6 py-12 space-y-4">
        <button
          type="button"
          onClick={() => onNavigate({ view: 'markets' })}
          className="inline-flex min-h-[40px] items-center gap-1.5 text-sm font-medium text-[#475569] hover:text-[#0B2545]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Voltar aos Mercados
        </button>
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-8 text-center space-y-2">
          <h1 className="font-display text-xl font-bold text-[#0B2545]">Mercado não encontrado</h1>
          <p className="text-sm text-[#64748B]">Este mercado pode estar inativo ou ter sido removido.</p>
        </div>
      </div>
    );
  }

  const fullAddress = [
    market.street,
    market.buildingRef,
    market.neighborhood,
    market.district,
    market.municipality,
    market.province,
  ]
    .filter(Boolean)
    .join(', ');

  const hasCoords = typeof market.latitude === 'number' && typeof market.longitude === 'number';
  const mapsUrl = hasCoords
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${market.latitude},${market.longitude}`)}`
    : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${market.name}, ${market.municipality}, ${market.province}, Angola`)}`;

  // Highlight cheapest offer per equivalence key inside this market
  const cheapestByEq = new Map<string, number>();
  for (const item of filteredOffers) {
    const key = item.product?.equivalenceKey || item.offer.equivalenceKey;
    const prev = cheapestByEq.get(key);
    if (prev === undefined || item.effectivePriceKz < prev) {
      cheapestByEq.set(key, item.effectivePriceKz);
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 md:px-6 py-6 md:py-10 space-y-6">
      <button
        type="button"
        onClick={() => onNavigate({ view: 'markets' })}
        className="inline-flex min-h-[38px] items-center gap-1.5 text-sm font-medium text-[#475569] hover:text-[#0B2545]"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Todos os mercados específicos
      </button>

      {/* Official Market Header */}
      <section className="rounded-2xl border border-[#E2E8F0] bg-white overflow-hidden">
        <div className="grid grid-cols-1 md:grid-cols-[280px_1fr]">
          <div className="aspect-[16/9] md:aspect-auto bg-[#F1F5F9] overflow-hidden">
            {market.imageUrl ? (
              <ProductImage
                src={market.imageUrl}
                alt={market.name}
                fallbackLabel={market.name}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full min-h-[180px] w-full flex-col items-center justify-center bg-gradient-to-br from-[#0B2545] to-[#1D4ED8] text-white p-6 text-center">
                <Building2 className="h-12 w-12 opacity-90" aria-hidden="true" />
                <span className="mt-2 text-xs font-medium opacity-85">Mercado Específico</span>
              </div>
            )}
          </div>

          <div className="p-5 md:p-6 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#EFF6FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#1D4ED8]">
                  <Building2 className="h-3 w-3" aria-hidden="true" />
                  Mercado Específico · Compra presencial
                </span>
                <h1 className="mt-2 font-display text-2xl sm:text-3xl font-bold text-[#0B2545]">
                  {market.name}
                </h1>
              </div>

              <a
                href={mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#1D4ED8] px-4 text-xs font-semibold text-white hover:bg-[#1E40AF] transition-colors whitespace-nowrap"
              >
                <Navigation className="h-4 w-4" aria-hidden="true" />
                Abrir no Google Maps
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </div>

            {market.description && (
              <p className="text-sm text-[#475569] leading-relaxed">{market.description}</p>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-[#475569] pt-2 border-t border-[#F1F5F9]">
              <p className="flex items-start gap-2">
                <MapPin className="h-4 w-4 text-[#1D4ED8] shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  <strong className="text-[#0B2545]">Localização:</strong> {fullAddress}
                  {hasCoords ? ` (${market.latitude?.toFixed(5)}, ${market.longitude?.toFixed(5)})` : ''}
                </span>
              </p>

              {market.openingHours && (
                <p className="flex items-start gap-2">
                  <Clock className="h-4 w-4 text-[#059669] shrink-0 mt-0.5" aria-hidden="true" />
                  <span>
                    <strong className="text-[#0B2545]">Horário:</strong> {market.openingHours}
                  </span>
                </p>
              )}

              {market.contactPhone && (
                <p className="flex items-start gap-2">
                  <Phone className="h-4 w-4 text-[#475569] shrink-0 mt-0.5" aria-hidden="true" />
                  <span>
                    <strong className="text-[#0B2545]">Contacto:</strong> {market.contactPhone}
                  </span>
                </p>
              )}

              {market.contactEmail && (
                <p className="flex items-start gap-2">
                  <Mail className="h-4 w-4 text-[#475569] shrink-0 mt-0.5" aria-hidden="true" />
                  <span>
                    <strong className="text-[#0B2545]">Email:</strong> {market.contactEmail}
                  </span>
                </p>
              )}
            </div>

            {market.howToGetThere && (
              <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3 text-xs text-[#475569]">
                <strong className="text-[#0B2545]">Como chegar: </strong>
                {market.howToGetThere}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Highlighted Active Promotions inside this Market (only shown when real active promos exist) */}
      {marketActivePromos.length > 0 && (
        <section className="rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5] p-4 md:p-5 space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#047857]">
                <Tag className="h-3.5 w-3.5" aria-hidden="true" />
                {marketActivePromos.length} {marketActivePromos.length === 1 ? 'promoção ativa' : 'promoções ativas'}
              </p>
              <h2 className="mt-0.5 font-display text-lg sm:text-xl font-bold text-[#0B2545]">
                Promoções ativas neste mercado
              </h2>
              <p className="text-xs text-[#334155]">
                Poupe mais encontrando os melhores preços dentro de {market.name}.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOnlyPromo(true)}
              className="min-h-[38px] rounded-xl bg-[#059669] px-4 text-xs font-semibold text-white hover:bg-[#047857] whitespace-nowrap"
            >
              Filtrar só promoções
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {marketActivePromos.slice(0, 3).map((item) => {
              const promoPeriod = formatPromoPeriod(item.offer.promoStartAt, item.offer.promoEndAt);
              return (
                <button
                  key={`mkt-hl-${item.offer.id}`}
                  type="button"
                  onClick={() => onNavigate({ view: 'product', productId: item.offer.productId })}
                  className="flex flex-col rounded-xl border border-[#A7F3D0] bg-white p-3.5 text-left hover:border-[#059669] transition-colors"
                >
                  <span className="text-xs font-semibold text-[#047857] tabular-nums">
                    -{item.savingsPercent}%{promoPeriod ? ` · ${promoPeriod}` : ''}
                  </span>
                  <span className="mt-1 font-display text-sm font-bold text-[#0B2545] line-clamp-1">
                    {item.product?.name || 'Produto em promoção'}
                  </span>
                  <div className="mt-2 flex items-baseline gap-2 tabular-nums">
                    <span className="font-display text-lg font-extrabold text-[#047857]">
                      {formatKwanza(item.effectivePriceKz)}
                    </span>
                    <span className="text-xs text-[#64748B] line-through">
                      {formatKwanza(item.offer.normalPriceKz)}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Exclusive In-Market Search & Filters */}
      <section className="rounded-2xl border border-[#E2E8F0] bg-white p-4 md:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-bold text-[#0B2545]">
              Pesquisar dentro de {market.name}
            </h2>
            <p className="text-xs text-[#64748B]">
              Compare preços entre bancas e lojas internas antes de comprar.
            </p>
          </div>
          <span className="text-xs font-medium text-[#64748B] tabular-nums">
            {filteredOffers.length} {filteredOffers.length === 1 ? 'resultado disponível' : 'resultados disponíveis'}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="relative md:col-span-5">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#64748B]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={PRICE_FIRST_MESSAGES.searchPlaceholderForMarket(market.name)}
              className="w-full min-h-[42px] rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] pl-10 pr-3 text-sm text-[#0F172A] placeholder:text-[#94A3B8]"
            />
          </div>

          <div className="md:col-span-3">
            <select
              value={categoryId}
              onChange={(e) => {
                setCategoryId(e.target.value);
                setSubcategory('all');
              }}
              aria-label="Filtrar por categoria"
              className="w-full min-h-[42px] rounded-xl border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A]"
            >
              <option value="all">Todas as categorias ({categoriesWithOffers.length})</option>
              {categoriesWithOffers.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              value={subcategory}
              onChange={(e) => setSubcategory(e.target.value)}
              disabled={categoryId === 'all'}
              aria-label="Filtrar por subcategoria"
              className="w-full min-h-[42px] rounded-xl border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] disabled:bg-[#F1F5F9] disabled:text-[#94A3B8]"
            >
              <option value="all">Subcategoria</option>
              {(selectedCategory?.subcategories || []).map((sub) => (
                <option key={sub} value={sub}>
                  {sub}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'price_asc' | 'savings_desc' | 'price_desc' | 'recent')}
              aria-label="Ordenar resultados"
              className="w-full min-h-[42px] rounded-xl border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A]"
            >
              <option value="price_asc">Menor preço</option>
              <option value="savings_desc">Maior desconto</option>
              <option value="price_desc">Maior preço</option>
              <option value="recent">Mais recentes</option>
            </select>
          </div>
        </div>

        <label className="inline-flex items-center gap-2 text-xs font-medium text-[#475569] cursor-pointer">
          <input
            type="checkbox"
            checked={onlyPromo}
            onChange={(e) => setOnlyPromo(e.target.checked)}
            className="h-4 w-4 rounded border-[#CBD5E1] text-[#1D4ED8]"
          />
          <Tag className="h-3.5 w-3.5 text-[#059669]" aria-hidden="true" />
          Mostrar apenas promoções ativas neste mercado
        </label>
      </section>

      {/* Catalog results with internal location */}
      {filteredOffers.length === 0 ? (
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-10 text-center space-y-2">
          <Building2 className="mx-auto h-8 w-8 text-[#94A3B8]" aria-hidden="true" />
          <h3 className="font-display text-lg font-bold text-[#0B2545]">
            {marketOffers.length === 0
              ? `Ainda sem produtos publicados em ${market.name}`
              : 'Nenhum produto corresponde aos filtros'}
          </h3>
          <p className="text-sm text-[#64748B] max-w-md mx-auto">
            {marketOffers.length === 0
              ? 'Os colaboradores autorizados deste mercado e o administrador principal podem publicar preços reais diretamente aqui.'
              : 'Altere a pesquisa ou remova os filtros de categoria/promoção.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredOffers.map((item) => {
            const internalSummary = buildMarketLocationSummary(item.offer);
            const eqKey = item.product?.equivalenceKey || item.offer.equivalenceKey;
            const lowestInMarket = cheapestByEq.get(eqKey);
            const isBestInMarket =
              lowestInMarket !== undefined &&
              item.effectivePriceKz === lowestInMarket &&
              filteredOffers.filter((x) => (x.product?.equivalenceKey || x.offer.equivalenceKey) === eqKey).length > 1;

            return (
              <div key={item.offer.id} className="flex flex-col space-y-2">
                <OfferCard
                  item={item}
                  isBestPrice={isBestInMarket}
                  isFavorite={Boolean(item.product && favoriteIds.has(item.product.id))}
                  onToggleFavorite={onToggleFavorite}
                  onOpenProduct={(id) => onNavigate({ view: 'product', productId: id })}
                  onOpenStore={(id) => onNavigate({ view: 'market', marketId: id })}
                />
                {(internalSummary || item.offer.internalReference) && (
                  <div className="rounded-xl border border-[#DBEAFE] bg-[#EFF6FF] px-3 py-2 text-[11px] text-[#0B2545]">
                    <p className="font-semibold text-[#1D4ED8]">Localização interna em {market.name}</p>
                    {internalSummary && <p className="mt-0.5">{internalSummary}</p>}
                    {item.offer.internalReference && (
                      <p className="mt-0.5 text-[#475569]">Ref.: {item.offer.internalReference}</p>
                    )}
                    {isBestInMarket && (
                      <p className="mt-1 font-semibold text-[#047857]">
                        Menor preço neste mercado ({formatKwanza(item.effectivePriceKz)})
                      </p>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
