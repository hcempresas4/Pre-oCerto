import React from 'react';
import { ArrowRight } from 'lucide-react';
import type { CategoryDefinition } from '../types/domain';
import { ProductImage } from './ProductImage';

interface CatalogSchemaCardProps {
  category: CategoryDefinition;
  onExplore: (categoryId: string) => void;
}

export const CatalogSchemaCard: React.FC<CatalogSchemaCardProps> = ({ category, onExplore }) => {
  const specEntries = Object.entries(category.schemaExample.specs);

  return (
    <article className="flex flex-col rounded-2xl border border-[#E2E8F0] bg-white overflow-hidden">
      <div className="aspect-[4/3] w-full bg-[#F1F5F9] overflow-hidden">
        <ProductImage
          src={category.imageUrl}
          alt={`Exemplo de categoria ${category.name}`}
          fallbackLabel={category.shortName}
        />
      </div>
      <div className="flex flex-1 flex-col p-4">
        <p className="text-xs text-[#64748B]">
          Exemplo de ficha · {category.shortName}
        </p>
        <h3 className="mt-1 font-display text-base font-semibold text-[#0B2545]">
          {category.schemaExample.name}
        </h3>
        <p className="mt-0.5 text-xs text-[#475569]">
          {category.schemaExample.brand} · {category.schemaExample.model} · {category.schemaExample.sizeOrCapacity}
        </p>

        <dl className="mt-3 pt-3 border-t border-[#F1F5F9] space-y-1.5 text-xs">
          {specEntries.map(([label, value]) => (
            <div key={label} className="flex items-center justify-between gap-2">
              <dt className="text-[#64748B]">{label}</dt>
              <dd className="font-medium text-[#0F172A] tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>

        <div className="mt-auto pt-4 flex items-center justify-between gap-2 border-t border-[#F1F5F9]">
          <span className="text-xs text-[#64748B] tabular-nums">
            — Kz · Aguarda loja
          </span>
          <button
            type="button"
            onClick={() => onExplore(category.id)}
            className="inline-flex min-h-[36px] items-center gap-1 text-xs font-semibold text-[#1D4ED8] hover:text-[#1E40AF] whitespace-nowrap"
          >
            Pesquisar
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </article>
  );
};
