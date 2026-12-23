import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Bell, Clock, MapPin, Search, SlidersHorizontal, X } from 'lucide-react';
import { ConfirmationNotice } from '../components/ConfirmationNotice';
import { OfferCard } from '../components/OfferCard';
import { ANGOLA_PROVINCES, getMunicipalitiesForProvince } from '../data/angolaLocations';
import { PRODUCT_CATEGORIES } from '../data/categories';
import { DISTANCE_RADIUS_OPTIONS, PRICE_FIRST_MESSAGES } from '../lib/geo';
import {
  filterAndSortOffersWithProximity,
  type OfferSortMode,
} from '../services/catalogService';
import { recordPromoSearchInterest } from '../services/promoAlertService';
import { recordNoResultSearch } from '../services/soughtService';
import type {
  AppRoute,
  CategoryDefinition,
  LocationPreference,
  OfferWithProduct,
  SearchHistoryEntry,
  SpecificMarket,
} from '../types/domain';

interface SearchPageProps {
  offers: OfferWithProduct[];
  categories?: CategoryDefinition[];
  markets?: SpecificMarket[];
  loading: boolean;
  initialQuery?: string;
  initialCategoryId?: string;
  initialSubcategory?: string;
  initialMarketId?: string;
  initialEnvironment?: 'all' | 'general' | 'specific_market';
  initialOnlyPromo?: boolean;
  location: LocationPreference;
  onChangeLocation: (province: string, municipality: string) => void;
  favoriteIds: Set<string>;
  onToggleFavorite: (item: OfferWithProduct) => void;
  recentHistory: SearchHistoryEntry[];
  onRecordSearch: (term: string, categoryId: string, province: string, municipality: string) => void;
  userUid?: string;
  promoAlertsEnabled?: boolean;
  onSignIn?: () => void;
  onNavigate: (route: AppRoute) => void;
}

export const SearchPage: React.FC<SearchPageProps> = ({
  offers,
  categories,
  markets = [],
  loading,
  initialQuery = '',
  initialCategoryId = 'all',
  initialSubcategory = 'all',
  initialMarketId = 'all',
  initialEnvironment = 'all',
  initialOnlyPromo = false,
  location,
  onChangeLocation,
  favoriteIds,
  onToggleFavorite,
  recentHistory,
  onRecordSearch,
  userUid,
  promoAlertsEnabled,
  onSignIn,
  onNavigate,
}) => {
  const activeCategories = categories && categories.length > 0 ? categories : PRODUCT_CATEGORIES;
  const hasUserLocation =
    location.source !== 'none' || location.province !== 'all' || typeof location.latitude === 'number';
  const [queryText, setQueryText] = useState(initialQuery);
  const [categoryId, setCategoryId] = useState(initialCategoryId);
  const [subcategory, setSubcategory] = useState(initialSubcategory);
  const [marketId, setMarketId] = useState(initialMarketId);
  const [environment, setEnvironment] = useState<'all' | 'general' | 'specific_market'>(initialEnvironment);
  const [onlyPromo, setOnlyPromo] = useState(initialOnlyPromo);
  const [maxDistanceKm, setMaxDistanceKm] = useState<number | 'all'>('all');
  const [sortBy, setSortBy] = useState<OfferSortMode>(hasUserLocation ? 'best_nearby' : 'price_asc');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [submittedTerm, setSubmittedTerm] = useState(initialQuery.trim());
  const [watchStatus, setWatchStatus] = useState<'idle' | 'saving' | 'saved' | 'exists'>('idle');
  const [visibleCount, setVisibleCount] = useState(12);
  const lastLoggedRef = useRef<string>('');
  const lastPromoInterestRef = useRef<string>('');

  useEffect(() => {
    setVisibleCount(12);
  }, [queryText, categoryId, subcategory, marketId, environment, location.province, location.municipality, onlyPromo, maxDistanceKm, sortBy]);

  const selectedCategoryObj = activeCategories.find((c) => c.id === categoryId);
  const availableSubcategories = selectedCategoryObj?.subcategories || [];

  const municipalities =
    location.province !== 'all' ? getMunicipalitiesForProvince(location.province) : [];

  const activeMarketObj = markets.find((m) => m.id === marketId);

  const {
    primary: results,
    distantCheaper,
    outOfRadiusCount,
  } = useMemo(
    () =>
      filterAndSortOffersWithProximity(offers, {
        query: queryText,
        categoryId,
        subcategory,
        marketId,
        environment,
        province: location.province,
        municipality: location.municipality,
        onlyPromo,
        maxDistanceKm,
        sortBy,
      }),
    [offers, queryText, categoryId, subcategory, marketId, environment, location.province, location.municipality, onlyPromo, maxDistanceKm, sortBy]
  );

  const lowestByKey = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of [...results, ...distantCheaper]) {
      const key = item.product?.equivalenceKey || item.offer.equivalenceKey;
      const cur = map.get(key);
      if (cur === undefined || item.effectivePriceKz < cur) {
        map.set(key, item.effectivePriceKz);
      }
    }
    return map;
  }, [results, distantCheaper]);

  const triggerSoughtCapture = async (term: string) => {
    const cleaned = term.trim();
    if (!userUid || cleaned.length < 2) return;
    const dedupeKey = `${userUid}|${cleaned.toLowerCase()}|${location.province}|${location.municipality}`;
    if (lastLoggedRef.current === dedupeKey) return;
    lastLoggedRef.current = dedupeKey;
    setWatchStatus('saving');
    try {
      const res = await recordNoResultSearch({
        userId: userUid,
        query: cleaned,
        categoryId,
        province: location.province,
        municipality: location.municipality,
      });
      if (res) {
        setWatchStatus(res.alreadyWatching ? 'exists' : 'saved');
      } else {
        setWatchStatus('idle');
      }
    } catch {
      setWatchStatus('idle');
    }
  };

  const triggerPromoInterestCapture = (term: string) => {
    const cleaned = term.trim();
    if (!userUid || promoAlertsEnabled === false || cleaned.length < 2) return;
    const key = `${userUid}|${cleaned.toLowerCase()}`;
    if (lastPromoInterestRef.current === key) return;
    lastPromoInterestRef.current = key;
    void recordPromoSearchInterest({
      userId: userUid,
      query: cleaned,
      categoryId,
      province: location.province,
      municipality: location.municipality,
      promoAlertsEnabled,
    });
  };

  useEffect(() => {
    if (loading || !submittedTerm || !userUid) return;
    triggerPromoInterestCapture(submittedTerm);
    if (results.length === 0) {
      void triggerSoughtCapture(submittedTerm);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, submittedTerm, results.length, userUid, location.province, location.municipality]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = queryText.trim();
    setSubmittedTerm(cleaned);
    if (cleaned) {
      onRecordSearch(cleaned, categoryId, location.province, location.municipality);
      if (userUid) {
        triggerPromoInterestCapture(cleaned);
        if (results.length === 0) {
          void triggerSoughtCapture(cleaned);
        }
      }
    }
  };

  const resetFilters = () => {
    setQueryText('');
    setCategoryId('all');
    setSubcategory('all');
    setMarketId('all');
    setEnvironment('all');
    setOnlyPromo(false);
    setMaxDistanceKm('all');
    setSortBy(hasUserLocation ? 'best_nearby' : 'price_asc');
    onChangeLocation('all', 'all');
  };

  const activeFiltersCount =
    (categoryId !== 'all' ? 1 : 0) +
    (subcategory !== 'all' ? 1 : 0) +
    (marketId !== 'all' ? 1 : 0) +
    (environment !== 'all' ? 1 : 0) +
    (location.province !== 'all' ? 1 : 0) +
    (location.municipality !== 'all' ? 1 : 0) +
    (maxDistanceKm !== 'all' ? 1 : 0) +
    (onlyPromo ? 1 : 0);

  return (
    <div className="mx-auto max-w-6xl px-4 md:px-6 py-6 md:py-10 space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0B2545]">
          {activeMarketObj
            ? `Encontre o menor preço em ${activeMarketObj.name}`
            : 'Descubra onde comprar mais barato'}
        </h1>
        <p className="mt-1.5 text-sm text-[#475569]">
          {PRICE_FIRST_MESSAGES.tagline} Ordenamos automaticamente pelo menor preço válido entre
          produtos equivalentes.
        </p>
      </div>

      {/* Search Form */}
      <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-2.5" role="search">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-[#64748B]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder={PRICE_FIRST_MESSAGES.searchPlaceholderForMarket(activeMarketObj?.name)}
            className="w-full min-h-[48px] rounded-xl border border-[#CBD5E1] bg-white pl-11 pr-10 text-sm text-[#0F172A] placeholder:text-[#64748B] focus:border-[#1D4ED8]"
          />
          {queryText && (
            <button
              type="button"
              onClick={() => setQueryText('')}
              aria-label="Limpar pesquisa"
              className="absolute right-2 top-1/2 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-lg text-[#64748B] hover:bg-[#F1F5F9]"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setFiltersOpen((prev) => !prev)}
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-[#CBD5E1] bg-white px-4 text-sm font-semibold text-[#0B2545] hover:bg-[#F1F5F9] lg:hidden whitespace-nowrap"
          >
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            Filtros{activeFiltersCount > 0 ? ` (${activeFiltersCount})` : ''}
          </button>
          <button
            type="submit"
            className="flex-1 sm:flex-initial min-h-[48px] rounded-xl bg-[#1D4ED8] px-6 text-sm font-semibold text-white hover:bg-[#1E40AF] transition-colors whitespace-nowrap"
          >
            Pesquisar
          </button>
        </div>
      </form>

      {/* Filters Toolbar */}
      <div
        className={`${
          filtersOpen ? 'grid' : 'hidden lg:grid'
        } grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-4`}
      >
        <div>
          <label htmlFor="filter-cat" className="block text-xs font-medium text-[#475569]">
            Categoria
          </label>
          <select
            id="filter-cat"
            value={categoryId}
            onChange={(e) => {
              setCategoryId(e.target.value);
              setSubcategory('all');
            }}
            className="mt-1 w-full min-h-[42px] rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A]"
          >
            <option value="all">Todas ({activeCategories.length})</option>
            {activeCategories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.shortName}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="filter-subcat" className="block text-xs font-medium text-[#475569]">
            Subcategoria
          </label>
          <select
            id="filter-subcat"
            value={subcategory}
            onChange={(e) => setSubcategory(e.target.value)}
            disabled={availableSubcategories.length === 0}
            className="mt-1 w-full min-h-[42px] rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] disabled:bg-[#F1F5F9] disabled:text-[#64748B]"
          >
            <option value="all">Todas</option>
            {availableSubcategories.map((sub) => (
              <option key={sub} value={sub}>
                {sub}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="filter-env" className="block text-xs font-medium text-[#475569]">
            Ambiente
          </label>
          <select
            id="filter-env"
            value={environment}
            onChange={(e) => {
              const val = e.target.value as 'all' | 'general' | 'specific_market';
              setEnvironment(val);
              if (val === 'general') setMarketId('all');
            }}
            className="mt-1 w-full min-h-[42px] rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A]"
          >
            <option value="all">Todos</option>
            <option value="general">Mercado Geral</option>
            <option value="specific_market">Mercados Específicos</option>
          </select>
        </div>

        <div>
          <label htmlFor="filter-market" className="block text-xs font-medium text-[#475569]">
            Mercado Específico
          </label>
          <select
            id="filter-market"
            value={marketId}
            onChange={(e) => {
              setMarketId(e.target.value);
              if (e.target.value !== 'all') setEnvironment('specific_market');
            }}
            disabled={markets.length === 0}
            className="mt-1 w-full min-h-[42px] rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] disabled:bg-[#F1F5F9] disabled:text-[#64748B]"
          >
            <option value="all">Todos os mercados</option>
            {markets.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="filter-prov" className="block text-xs font-medium text-[#475569]">
            Província
          </label>
          <select
            id="filter-prov"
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
          <label htmlFor="filter-mun" className="block text-xs font-medium text-[#475569]">
            Município
          </label>
          <select
            id="filter-mun"
            value={location.municipality}
            onChange={(e) => onChangeLocation(location.province, e.target.value)}
            disabled={location.province === 'all'}
            className="mt-1 w-full min-h-[42px] rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] disabled:bg-[#F1F5F9] disabled:text-[#64748B]"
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
          <label htmlFor="filter-dist" className="block text-xs font-medium text-[#475569]">
            Distância
          </label>
          <select
            id="filter-dist"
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
          <label htmlFor="filter-sort" className="block text-xs font-medium text-[#475569]">
            Ordenar por
          </label>
          <select
            id="filter-sort"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as OfferSortMode)}
            className="mt-1 w-full min-h-[42px] rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A]"
          >
            <option value="best_nearby">Menor preço perto de mim</option>
            <option value="price_asc">Menor preço (Kz)</option>
            <option value="distance_asc">Mais próximos</option>
            <option value="price_desc">Maior preço (Kz)</option>
            <option value="recent">Mais recentes</option>
          </select>
        </div>

        <div className="sm:col-span-2 flex flex-col justify-end gap-2">
          <label className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-lg border border-[#CBD5E1] px-3 text-sm text-[#0B2545] hover:bg-[#F8FAFC]">
            <input
              type="checkbox"
              checked={onlyPromo}
              onChange={(e) => setOnlyPromo(e.target.checked)}
              className="h-4 w-4 accent-[#059669]"
            />
            Apenas promoções ativas
          </label>
        </div>
      </div>

      {/* Recent Searches Quick Links */}
      {recentHistory.length > 0 && !queryText && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[#475569]">
          <span className="inline-flex items-center gap-1.5 font-medium text-[#0B2545]">
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            Pesquisas recentes:
          </span>
          {recentHistory.slice(0, 5).map((entry) => (
            <button
              key={entry.id}
              type="button"
              onClick={() => setQueryText(entry.term)}
              className="font-medium text-[#1D4ED8] hover:underline"
            >
              {entry.term}
            </button>
          ))}
        </div>
      )}

      {/* Results Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-3 text-sm">
        <p className="text-[#475569]">
          <strong className="font-semibold text-[#0B2545] tabular-nums">{results.length}</strong>{' '}
          {results.length === 1 ? 'resultado encontrado' : 'resultados encontrados'}
          {location.province !== 'all' && (
            <span className="ml-2 inline-flex items-center gap-1 text-[#0B2545]">
              <MapPin className="h-3.5 w-3.5 text-[#1D4ED8]" aria-hidden="true" />
              {location.municipality !== 'all'
                ? `${location.municipality}, ${location.province}`
                : location.province}
            </span>
          )}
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

      {/* Results Grid / Empty State */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-80 rounded-2xl border border-[#E2E8F0] bg-white animate-pulse" />
          ))}
        </div>
      ) : results.length > 0 ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {results.slice(0, visibleCount).map((item) => {
              const key = item.product?.equivalenceKey || item.offer.equivalenceKey;
              return (
                <OfferCard
                  key={item.offer.id}
                  item={item}
                  isBestPrice={item.effectivePriceKz === lowestByKey.get(key)}
                  isFavorite={favoriteIds.has(item.offer.productId)}
                  onOpenProduct={(id) => onNavigate({ view: 'product', productId: id })}
                  onOpenStore={() => {
                    if (item.offer.publicationOrigin === 'specific_market' && item.offer.marketId) {
                      onNavigate({ view: 'market', marketId: item.offer.marketId });
                    } else {
                      onNavigate({ view: 'store', storeId: item.offer.storeId });
                    }
                  }}
                  onToggleFavorite={onToggleFavorite}
                />
              );
            })}
          </div>
          {results.length > visibleCount && (
            <div className="flex flex-col items-center gap-2">
              <p className="text-xs text-[#64748B]">
                A mostrar {Math.min(visibleCount, results.length)} de {results.length} ofertas
              </p>
              <button
                type="button"
                onClick={() => setVisibleCount((prev) => prev + 12)}
                className="min-h-[44px] rounded-xl border border-[#CBD5E1] bg-white px-6 text-sm font-semibold text-[#0B2545] hover:bg-[#F1F5F9] transition-colors"
              >
                Carregar mais ofertas
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-8 md:p-12 text-center space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#1D4ED8]">
            <Search className="h-6 w-6" aria-hidden="true" />
          </div>
          <h2 className="font-display text-lg font-bold text-[#0B2545]">
            {queryText.trim().length >= 2
              ? 'Produto não encontrado. Ainda não temos este produto no PreçoCerto.'
              : offers.length === 0
              ? 'Ainda não existem ofertas publicadas'
              : 'Nenhum resultado para estes filtros'}
          </h2>
          <p className="mx-auto max-w-md text-sm text-[#475569] leading-relaxed">
            {queryText.trim().length >= 2
              ? userUid
                ? watchStatus === 'saved'
                  ? 'A sua pesquisa foi registada automaticamente em Produtos procurados. Receberá uma única notificação assim que a primeira loja publicar este produto disponível.'
                  : watchStatus === 'exists'
                  ? 'Esta pesquisa já está associada à sua conta. Receberá uma única notificação assim que o primeiro produto equivalente ficar disponível.'
                  : 'A registar o seu interesse automaticamente para alertar lojas verificadas e cooperadores...'
                : 'Inicie sessão com o Google para registar automaticamente este produto em Produtos procurados e receber uma única notificação quando estiver disponível.'
              : offers.length === 0
              ? 'O PreçoCerto não exibe preços fictícios. Assim que lojas físicas verificadas publicarem preços reais no catálogo, poderá pesquisar e ordenar do mais barato para o mais caro.'
              : 'Experimente procurar por outro termo, remover o filtro de promoção ou alargar para toda Angola.'}
          </p>

          {queryText.trim().length >= 2 && userUid && (watchStatus === 'saved' || watchStatus === 'exists') && (
            <div className="mx-auto inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-[#ECFDF5] px-4 py-2 text-xs font-semibold text-[#047857]">
              <Bell className="h-4 w-4" aria-hidden="true" />
              Aviso único ativado para "{submittedTerm || queryText.trim()}"
            </div>
          )}

          <div className="pt-2 flex flex-wrap justify-center gap-3">
            {queryText.trim().length >= 2 && !userUid && onSignIn && (
              <button
                type="button"
                onClick={onSignIn}
                className="min-h-[44px] rounded-xl bg-[#1D4ED8] px-5 text-sm font-semibold text-white hover:bg-[#1E40AF]"
              >
                Entrar com o Google para ser avisado
              </button>
            )}
            {activeFiltersCount > 0 && (
              <button
                type="button"
                onClick={resetFilters}
                className="min-h-[44px] rounded-xl border border-[#CBD5E1] px-5 text-sm font-semibold text-[#0B2545] hover:bg-[#F1F5F9]"
              >
                Alargar para toda Angola
              </button>
            )}
            {maxDistanceKm !== 'all' && (
              <button
                type="button"
                onClick={() => setMaxDistanceKm('all')}
                className="min-h-[44px] rounded-xl bg-[#1D4ED8] px-5 text-sm font-semibold text-white hover:bg-[#1E40AF]"
              >
                Remover limite de distância
              </button>
            )}
            {queryText.trim().length >= 2 && userUid && (
              <button
                type="button"
                onClick={() => onNavigate({ view: 'notifications' })}
                className="min-h-[44px] rounded-xl border border-[#CBD5E1] px-5 text-sm font-semibold text-[#0B2545] hover:bg-[#F1F5F9]"
              >
                Ver centro de notificações
              </button>
            )}
          </div>
        </div>
      )}

      {/* Honest discovery section: cheaper equivalent offers outside selected radius */}
      {!loading && distantCheaper.length > 0 && (
        <section className="space-y-4 border-t border-[#E2E8F0] pt-6">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="font-display text-lg sm:text-xl font-bold text-[#0B2545]">
                Oportunidades mais distantes com menor preço
              </h2>
              <p className="mt-1 text-sm text-[#475569]">
                Fora do raio de {maxDistanceKm} km selecionado, existem {outOfRadiusCount}{' '}
                {outOfRadiusCount === 1 ? 'oferta' : 'ofertas'} — destacamos aqui as mais baratas
                para que nunca perca um bom negócio.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setMaxDistanceKm('all')}
              className="text-xs font-semibold text-[#1D4ED8] hover:underline whitespace-nowrap"
            >
              Ver todas sem limite
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {distantCheaper.slice(0, 4).map((item) => (
              <OfferCard
                key={`dist-${item.offer.id}`}
                item={item}
                isBestPrice
                isFavorite={favoriteIds.has(item.offer.productId)}
                onOpenProduct={(id) => onNavigate({ view: 'product', productId: id })}
                onOpenStore={() => {
                  if (item.offer.publicationOrigin === 'specific_market' && item.offer.marketId) {
                    onNavigate({ view: 'market', marketId: item.offer.marketId });
                  } else {
                    onNavigate({ view: 'store', storeId: item.offer.storeId });
                  }
                }}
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
