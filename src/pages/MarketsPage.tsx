import React, { useMemo, useState } from 'react';
import { ArrowRight, Building2, MapPin, Search, ShieldCheck } from 'lucide-react';
import { ProductImage } from '../components/ProductImage';
import { getOfferConfirmationInfo } from '../lib/availability';
import type { AppRoute, OfferWithProduct, SpecificMarket } from '../types/domain';

interface MarketsPageProps {
  markets: SpecificMarket[];
  offers: OfferWithProduct[];
  loading: boolean;
  canOpenMarketPanel: boolean;
  onNavigate: (route: AppRoute) => void;
}

export const MarketsPage: React.FC<MarketsPageProps> = ({
  markets,
  offers,
  loading,
  canOpenMarketPanel,
  onNavigate,
}) => {
  const [query, setQuery] = useState('');
  const [provinceFilter, setProvinceFilter] = useState('all');

  const provinces = useMemo(() => {
    const set = new Set<string>(markets.map((m) => m.province));
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt'));
  }, [markets]);

  const productCountByMarket = useMemo(() => {
    const now = new Date();
    const map = new Map<string, number>();
    for (const item of offers) {
      if (item.offer.publicationOrigin !== 'specific_market' && !item.offer.marketId) continue;
      const mId = item.offer.marketId || item.offer.storeId;
      if (!getOfferConfirmationInfo(item.offer, now).isVisibleAsAvailable) continue;
      map.set(mId, (map.get(mId) || 0) + 1);
    }
    return map;
  }, [offers]);

  const filteredMarkets = useMemo(() => {
    const q = query.trim().toLowerCase();
    return markets.filter((m) => {
      if (provinceFilter !== 'all' && m.province !== provinceFilter) return false;
      if (!q) return true;
      return [m.name, m.description || '', m.municipality, m.province, m.district || '', m.neighborhood || '']
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [markets, query, provinceFilter]);

  return (
    <div className="mx-auto max-w-6xl px-4 md:px-6 py-6 md:py-10 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 rounded-lg bg-[#EFF6FF] px-2.5 py-1 text-xs font-semibold text-[#1D4ED8]">
            <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
            Mercados Específicos
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0B2545]">
            Explorar mercados e centros comerciais
          </h1>
          <p className="max-w-2xl text-sm text-[#475569] leading-relaxed">
            Pesquise preços dentro de mercados específicos com localização interna detalhada (loja,
            espaço, bloco, piso, corredor e secção) gerida por colaboradores autorizados.
          </p>
        </div>

        {canOpenMarketPanel && (
          <button
            type="button"
            onClick={() => onNavigate({ view: 'market_panel' })}
            className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-[#0B2545] px-4 text-xs font-semibold text-white hover:bg-[#13355E] self-start sm:self-auto whitespace-nowrap shrink-0"
          >
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            Painel dos Mercados
          </button>
        )}
      </div>

      {/* Search & province filter */}
      <div className="flex flex-col sm:flex-row gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-4">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#64748B]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Pesquisar mercado pelo nome, município ou zona (ex.: Kikolo, Cidade da China)..."
            className="w-full min-h-[44px] rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] pl-10 pr-4 text-sm text-[#0F172A] placeholder:text-[#94A3B8]"
          />
        </div>

        {provinces.length > 1 && (
          <select
            value={provinceFilter}
            onChange={(e) => setProvinceFilter(e.target.value)}
            aria-label="Filtrar mercados por província"
            className="min-h-[44px] rounded-xl border border-[#CBD5E1] bg-white px-3.5 text-sm text-[#0F172A] sm:w-48"
          >
            <option value="all">Todas as províncias</option>
            {provinces.map((prov) => (
              <option key={prov} value={prov}>
                {prov}
              </option>
            ))}
          </select>
        )}
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5" aria-busy="true">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-52 rounded-2xl border border-[#E2E8F0] bg-white animate-pulse" />
          ))}
        </div>
      ) : filteredMarkets.length === 0 ? (
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-10 text-center space-y-2">
          <Building2 className="mx-auto h-8 w-8 text-[#94A3B8]" aria-hidden="true" />
          <h2 className="font-display text-lg font-bold text-[#0B2545]">
            {markets.length === 0 ? 'Nenhum mercado específico cadastrado' : 'Nenhum mercado encontrado'}
          </h2>
          <p className="text-sm text-[#64748B] max-w-md mx-auto">
            {markets.length === 0
              ? 'O administrador principal pode inicializar os mercados (Kikolo Shopping, Lindeza, Cidade da China, Cidade do Século) ou criar novos no Painel Administrativo.'
              : 'Tente pesquisar por outro nome ou limpar os filtros.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {filteredMarkets.map((market) => {
            const count = productCountByMarket.get(market.id) || 0;
            const locText = [market.district || market.neighborhood, market.municipality, market.province]
              .filter(Boolean)
              .join(', ');
            return (
              <article
                key={market.id}
                className="group flex flex-col sm:flex-row rounded-2xl border border-[#E2E8F0] bg-white overflow-hidden hover:border-[#1D4ED8] transition-colors"
              >
                <div className="sm:w-44 aspect-[16/9] sm:aspect-auto bg-[#F1F5F9] shrink-0 overflow-hidden">
                  {market.imageUrl ? (
                    <ProductImage
                      src={market.imageUrl}
                      alt={market.name}
                      fallbackLabel={market.name}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full min-h-[120px] w-full flex-col items-center justify-center bg-gradient-to-br from-[#0B2545] to-[#1D4ED8] text-white p-4 text-center">
                      <Building2 className="h-8 w-8 opacity-90" aria-hidden="true" />
                      <span className="mt-1.5 text-[11px] font-medium opacity-80">Mercado Específico</span>
                    </div>
                  )}
                </div>

                <div className="flex flex-1 flex-col p-5">
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="font-display text-lg font-bold text-[#0B2545]">{market.name}</h2>
                    <span className="text-xs font-semibold text-[#047857] bg-[#ECFDF5] px-2 py-0.5 rounded-md whitespace-nowrap tabular-nums">
                      {count} {count === 1 ? 'produto' : 'produtos'}
                    </span>
                  </div>

                  <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-medium text-[#475569]">
                    <MapPin className="h-3.5 w-3.5 text-[#1D4ED8] shrink-0" aria-hidden="true" />
                    <span>{locText}</span>
                  </p>

                  {market.description && (
                    <p className="mt-2 text-xs text-[#64748B] line-clamp-2 leading-relaxed">
                      {market.description}
                    </p>
                  )}

                  <div className="mt-auto pt-4 flex items-center justify-between gap-3">
                    {market.openingHours ? (
                      <span className="text-[11px] text-[#64748B] truncate">{market.openingHours}</span>
                    ) : (
                      <span className="text-[11px] text-[#94A3B8]">Compra presencial</span>
                    )}
                    <button
                      type="button"
                      onClick={() => onNavigate({ view: 'market', marketId: market.id })}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#EFF6FF] px-3.5 text-xs font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE] transition-colors whitespace-nowrap shrink-0"
                    >
                      Entrar no mercado
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
