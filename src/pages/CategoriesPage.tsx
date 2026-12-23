import React, { useMemo, useState } from 'react';
import { ArrowRight, ChevronDown, ChevronUp, Search } from 'lucide-react';
import { CategoryIcon } from '../components/CategoryIcon';
import { PRODUCT_CATEGORIES } from '../data/categories';
import type { AppRoute, CategoryDefinition } from '../types/domain';

interface CategoriesPageProps {
  categories?: CategoryDefinition[];
  offerCountByCategory: Map<string, number>;
  onNavigate: (route: AppRoute) => void;
}

export const CategoriesPage: React.FC<CategoriesPageProps> = ({
  categories = PRODUCT_CATEGORIES,
  offerCountByCategory,
  onNavigate,
}) => {
  const [query, setQuery] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return categories;
    return categories.filter(
      (cat) =>
        cat.name.toLowerCase().includes(q) ||
        cat.shortName.toLowerCase().includes(q) ||
        cat.description.toLowerCase().includes(q) ||
        cat.subcategories.some((s) => s.toLowerCase().includes(q))
    );
  }, [categories, query]);

  return (
    <div className="mx-auto max-w-6xl px-4 md:px-6 py-6 md:py-10 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0B2545]">
            Categorias e subcategorias ({categories.length})
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-[#475569] leading-relaxed">
            Compare preços antes de comprar. O melhor preço pode estar mais perto do que imagina —
            explore as categorias comerciais de Angola e encontre oportunidades equivalentes.
          </p>
        </div>

        <div className="relative w-full sm:w-80">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#64748B]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Procurar categoria ou produto (ex.: cimento, arroz)..."
            className="w-full min-h-[42px] rounded-xl border border-[#CBD5E1] bg-white pl-10 pr-4 text-sm text-[#0F172A] placeholder:text-[#94A3B8]"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-10 text-center space-y-2">
          <p className="font-display text-base font-bold text-[#0B2545]">
            Nenhuma categoria encontrada
          </p>
          <p className="text-sm text-[#64748B]">Tente outro termo de pesquisa.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((category) => {
            const count = offerCountByCategory.get(category.id) || 0;
            const isExpanded = expandedId === category.id || query.trim().length > 0;
            const visibleSubs = isExpanded
              ? category.subcategories
              : category.subcategories.slice(0, 4);
            const hasMore = category.subcategories.length > 4 && !isExpanded;

            return (
              <article
                key={category.id}
                className="flex flex-col rounded-2xl border border-[#E2E8F0] bg-white p-5 hover:border-[#BFDBFE] transition-colors"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#1D4ED8]">
                      <CategoryIcon iconKey={category.iconKey} className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <h2 className="font-display text-base font-bold text-[#0B2545] leading-snug">
                        {category.name}
                      </h2>
                      <p className="mt-0.5 text-[11px] font-medium text-[#64748B] tabular-nums">
                        {category.subcategories.length} subcategorias · {count}{' '}
                        {count === 1 ? 'oferta' : 'ofertas'}
                      </p>
                    </div>
                  </div>
                </div>

                <p className="mt-3 text-xs text-[#475569] leading-relaxed line-clamp-2">
                  {category.description}
                </p>

                <div className="mt-3 flex flex-wrap gap-1.5">
                  {visibleSubs.map((sub) => (
                    <button
                      key={sub}
                      type="button"
                      onClick={() =>
                        onNavigate({
                          view: 'search',
                          categoryId: category.id,
                          subcategory: sub,
                        })
                      }
                      className="rounded-lg bg-[#F1F5F9] px-2.5 py-1 text-[11px] font-medium text-[#334155] hover:bg-[#DBEAFE] hover:text-[#1D4ED8] transition-colors"
                    >
                      {sub}
                    </button>
                  ))}
                  {hasMore && (
                    <button
                      type="button"
                      onClick={() => setExpandedId(category.id)}
                      className="inline-flex items-center gap-0.5 rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#1D4ED8] hover:bg-[#EFF6FF]"
                    >
                      +{category.subcategories.length - 4}
                      <ChevronDown className="h-3 w-3" aria-hidden="true" />
                    </button>
                  )}
                  {expandedId === category.id && category.subcategories.length > 4 && !query.trim() && (
                    <button
                      type="button"
                      onClick={() => setExpandedId(null)}
                      className="inline-flex items-center gap-0.5 rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#475569]"
                    >
                      Recolher
                      <ChevronUp className="h-3 w-3" aria-hidden="true" />
                    </button>
                  )}
                </div>

                <div className="mt-auto pt-4 flex items-center justify-between gap-2 border-t border-[#F1F5F9]">
                  <span className="text-[11px] text-[#64748B] truncate">
                    Ex.: {category.schemaExample.name}
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigate({ view: 'search', categoryId: category.id })}
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-xl bg-[#EFF6FF] px-3 text-xs font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE] whitespace-nowrap shrink-0"
                  >
                    Explorar
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
