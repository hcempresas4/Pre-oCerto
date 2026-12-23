import React, { useMemo, useState } from 'react';
import { Calculator, ExternalLink, Scale, ShieldCheck, Store as StoreIcon } from 'lucide-react';
import { ConfirmationNotice } from '../components/ConfirmationNotice';
import { PRODUCT_CATEGORIES } from '../data/categories';
import { buildExternalMapsUrl, formatKwanza, formatUpdatedAt } from '../lib/formatters';
import { getEquivalentOffers } from '../services/catalogService';
import type { AppRoute, OfferWithProduct } from '../types/domain';

interface ComparePageProps {
  offers: OfferWithProduct[];
  initialEquivalenceKey?: string;
  onNavigate: (route: AppRoute) => void;
}

export const ComparePage: React.FC<ComparePageProps> = ({
  offers,
  initialEquivalenceKey,
  onNavigate,
}) => {
  const groups = useMemo(() => {
    const map = new Map<string, { label: string; count: number }>();
    for (const item of offers) {
      const key = item.product?.equivalenceKey || item.offer.equivalenceKey;
      const existing = map.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        const label = item.product
          ? `${item.product.name}${item.product.sizeOrCapacity ? ` · ${item.product.sizeOrCapacity}` : ''}`
          : key;
        map.set(key, { label, count: 1 });
      }
    }
    return Array.from(map.entries()).map(([key, info]) => ({ key, ...info }));
  }, [offers]);

  const [selectedKey, setSelectedKey] = useState(
    initialEquivalenceKey || groups[0]?.key || ''
  );

  const compared = useMemo(
    () => (selectedKey ? getEquivalentOffers(offers, selectedKey) : []),
    [offers, selectedKey]
  );

  const lowest = compared[0]?.effectivePriceKz;
  const highest = compared[compared.length - 1]?.effectivePriceKz;
  const maxSavings = lowest && highest && highest > lowest ? highest - lowest : 0;

  return (
    <div className="mx-auto max-w-6xl px-4 md:px-6 py-6 md:py-10 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0B2545]">
            Comparação de produtos equivalentes
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-[#475569] leading-relaxed">
            Para proteger o consumidor, o PreçoCerto compara apenas artigos com marca, modelo,
            capacidade, peso ou referência equivalentes.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate({ view: 'shopping_lists' })}
          className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] px-4 text-xs font-semibold text-[#047857] hover:bg-emerald-100 whitespace-nowrap shrink-0"
        >
          <Calculator className="h-4 w-4" aria-hidden="true" />
          Quanto posso poupar?
        </button>
      </div>

      {groups.length === 0 ? (
        <div className="space-y-6">
          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-6 md:p-8">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#ECFDF5] text-[#059669]">
                <Scale className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h2 className="font-display text-lg font-bold text-[#0B2545]">
                  Motor de equivalência pronto para ofertas reais
                </h2>
                <p className="mt-1.5 text-sm text-[#475569] leading-relaxed max-w-2xl">
                  Ainda não existem ofertas ativas suficientes na base de dados para gerar uma tabela
                  comparativa. Assim que duas ou mais lojas publicarem o mesmo produto equivalente, a
                  diferença de preço em Kwanzas aparece aqui automaticamente.
                </p>
              </div>
            </div>

            <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-4 border-t border-[#F1F5F9] pt-6">
              {PRODUCT_CATEGORIES.slice(0, 3).map((cat) => (
                <div key={cat.id} className="space-y-1">
                  <p className="text-xs font-semibold text-[#1D4ED8]">{cat.shortName}</p>
                  <p className="font-display text-sm font-semibold text-[#0B2545]">
                    {cat.schemaExample.name} ({cat.schemaExample.sizeOrCapacity})
                  </p>
                  <p className="font-mono text-[11px] text-[#64748B] truncate">
                    {cat.schemaExample.equivalenceKey}
                  </p>
                </div>
              ))}
            </div>
          </div>
          <ConfirmationNotice />
        </div>
      ) : (
        <>
          <div className="flex flex-col sm:flex-row sm:items-end gap-4">
            <div className="flex-1 max-w-xl">
              <label htmlFor="equiv-select" className="block text-sm font-medium text-[#0B2545]">
                Selecionar produto equivalente
              </label>
              <select
                id="equiv-select"
                value={selectedKey}
                onChange={(e) => setSelectedKey(e.target.value)}
                className="mt-1.5 w-full min-h-[46px] rounded-xl border border-[#CBD5E1] bg-white px-4 text-sm text-[#0F172A]"
              >
                {groups.map((g) => (
                  <option key={g.key} value={g.key}>
                    {g.label} ({g.count} {g.count === 1 ? 'loja' : 'lojas'})
                  </option>
                ))}
              </select>
            </div>
            {maxSavings > 0 && (
              <div className="rounded-xl border border-emerald-200 bg-[#ECFDF5] px-4 py-2.5 text-sm text-[#047857]">
                Poupança máxima possível:{' '}
                <strong className="font-bold tabular-nums">{formatKwanza(maxSavings)}</strong>
              </div>
            )}
          </div>

          <div className="overflow-x-auto rounded-2xl border border-[#E2E8F0] bg-white">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#475569]">
                <tr>
                  <th className="px-5 py-3.5">Estabelecimento</th>
                  <th className="px-5 py-3.5">Localização</th>
                  <th className="px-5 py-3.5">Preço (Kz)</th>
                  <th className="px-5 py-3.5">Diferença</th>
                  <th className="px-5 py-3.5">Atualização</th>
                  <th className="px-5 py-3.5 text-right">Navegação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {compared.map((item, idx) => {
                  const diff = lowest ? item.effectivePriceKz - lowest : 0;
                  const isVerified =
                    item.offer.isStoreVerified !== false &&
                    item.offer.publicationOrigin !== 'cooperator';
                  const mapsUrl = buildExternalMapsUrl({
                    latitude: item.store?.latitude,
                    longitude: item.store?.longitude,
                    address: item.store?.address || item.offer.storeAddress || item.offer.storeName,
                    municipality: item.offer.municipality,
                    province: item.offer.province,
                  });
                  return (
                    <tr key={item.offer.id} className="hover:bg-[#F8FAFC]">
                      <td className="px-5 py-4">
                        {isVerified ? (
                          <button
                            type="button"
                            onClick={() => onNavigate({ view: 'store', storeId: item.offer.storeId })}
                            className="inline-flex items-center gap-1.5 font-semibold text-[#0B2545] hover:text-[#1D4ED8]"
                          >
                            <ShieldCheck className="h-4 w-4 text-[#1D4ED8]" aria-hidden="true" />
                            {item.offer.storeName}
                          </button>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 font-semibold text-[#0B2545]">
                            <StoreIcon className="h-4 w-4 text-[#64748B]" aria-hidden="true" />
                            {item.offer.storeName}
                            <span className="text-[11px] font-normal text-[#64748B]">
                              · Cooperador
                            </span>
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-4 text-[#475569]">
                        {item.offer.municipality}, {item.offer.province}
                      </td>
                      <td className="px-5 py-4 font-bold tabular-nums text-[#0B2545]">
                        <span className={idx === 0 ? 'text-[#047857]' : ''}>
                          {formatKwanza(item.effectivePriceKz)}
                        </span>
                      </td>
                      <td className="px-5 py-4 tabular-nums text-xs">
                        {idx === 0 ? (
                          <span className="font-semibold text-[#047857]">Melhor preço</span>
                        ) : (
                          <span className="text-[#475569]">+{formatKwanza(diff)}</span>
                        )}
                      </td>
                      <td className="px-5 py-4 text-xs text-[#64748B]">
                        {formatUpdatedAt(item.offer.updatedAt || item.offer.lastConfirmedAt)}
                      </td>
                      <td className="px-5 py-4 text-right">
                        <a
                          href={mapsUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D4ED8] hover:underline whitespace-nowrap"
                        >
                          Abrir mapa
                          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                        </a>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <ConfirmationNotice />
        </>
      )}
    </div>
  );
};
