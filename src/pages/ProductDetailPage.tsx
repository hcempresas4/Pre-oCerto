import React, { useState } from 'react';
import {
  ArrowLeft,
  Building2,
  ExternalLink,
  Flag,
  Heart,
  MapPin,
  Scale,
  ShieldCheck,
  ShoppingBasket,
  Store as StoreIcon,
} from 'lucide-react';
import { ConfirmationNotice } from '../components/ConfirmationNotice';
import { ProductImage } from '../components/ProductImage';
import { ReportModal } from '../components/ReportModal';
import { getCategoryById } from '../data/categories';
import { getOfferConfirmationInfo } from '../lib/availability';
import {
  buildExternalMapsUrl,
  formatKwanza,
  formatUpdatedAt,
  getOriginLabel,
} from '../lib/formatters';
import { getEquivalentOffers } from '../services/catalogService';
import {
  createShoppingList,
  listUserShoppingLists,
  updateShoppingList,
} from '../services/shoppingListService';
import { buildMarketLocationSummary } from '../services/marketService';
import type {
  AppRoute,
  CategoryDefinition,
  OfferWithProduct,
  Product,
  ReportTargetType,
} from '../types/domain';

interface ProductDetailPageProps {
  productId: string;
  products: Product[];
  categories?: CategoryDefinition[];
  offers: OfferWithProduct[];
  isFavorite: boolean;
  onToggleFavorite: (item: { product: Product }) => void;
  user?: { uid: string; email: string | null; displayName: string | null } | null;
  onSignIn?: () => void;
  onToast?: (message: string, tone?: 'success' | 'error') => void;
  onNavigate: (route: AppRoute) => void;
}

export const ProductDetailPage: React.FC<ProductDetailPageProps> = ({
  productId,
  products,
  categories,
  offers,
  isFavorite,
  onToggleFavorite,
  user = null,
  onSignIn = () => {},
  onToast = () => {},
  onNavigate,
}) => {
  const [reportTarget, setReportTarget] = useState<{
    type: ReportTargetType;
    id: string;
    label: string;
  } | null>(null);
  const [addingToList, setAddingToList] = useState(false);
  const product = products.find((p) => p.id === productId);

  if (!product) {
    return (
      <div className="mx-auto max-w-4xl px-4 md:px-6 py-10">
        <button
          type="button"
          onClick={() => onNavigate({ view: 'search' })}
          className="inline-flex min-h-[40px] items-center gap-1.5 text-sm font-medium text-[#475569] hover:text-[#0B2545]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Voltar à pesquisa
        </button>
        <div className="mt-6 rounded-2xl border border-[#E2E8F0] bg-white p-8 text-center">
          <h1 className="font-display text-lg font-bold text-[#0B2545]">
            Produto não encontrado
          </h1>
          <p className="mt-2 text-sm text-[#475569]">
            Este artigo pode ter sido arquivado ou ainda não estar publicado no catálogo ativo.
          </p>
        </div>
      </div>
    );
  }

  const category = getCategoryById(product.categoryId, categories);
  const equivalentOffers = getEquivalentOffers(offers, product.equivalenceKey);
  const lowestPrice = equivalentOffers[0]?.effectivePriceKz;
  const specEntries = product.specifications ? Object.entries(product.specifications) : [];

  const handleAddToShoppingList = async () => {
    if (!user) {
      onSignIn();
      return;
    }
    setAddingToList(true);
    try {
      const lists = await listUserShoppingLists(user.uid);
      const newItem = {
        productId: product.id,
        equivalenceKey: product.equivalenceKey,
        productName: product.name,
        brand: product.brand,
        sizeOrCapacity: product.sizeOrCapacity,
        imageUrl: product.imageUrl && !product.imageUrl.startsWith('data:') ? product.imageUrl : undefined,
        quantity: 1,
      };
      if (lists.length === 0) {
        await createShoppingList({
          userId: user.uid,
          name: 'Lista de compras',
          items: [newItem],
        });
      } else {
        const target = lists[0];
        const exists = target.items.find((i) => i.equivalenceKey === product.equivalenceKey);
        const nextItems = exists
          ? target.items.map((i) =>
              i.equivalenceKey === product.equivalenceKey
                ? { ...i, quantity: Math.min(999, i.quantity + 1) }
                : i
            )
          : [...target.items, newItem];
        await updateShoppingList({
          userId: user.uid,
          listId: target.id,
          name: target.name,
          items: nextItems,
          transportPerStoreKz: target.transportPerStoreKz,
        });
      }
      onToast(`"${product.name}" adicionado à sua lista de compras.`, 'success');
    } catch {
      onToast('Não foi possível adicionar à lista de compras.', 'error');
    } finally {
      setAddingToList(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 md:px-6 py-6 md:py-10 space-y-8">
      <button
        type="button"
        onClick={() => onNavigate({ view: 'search' })}
        className="inline-flex min-h-[40px] items-center gap-1.5 text-sm font-medium text-[#475569] hover:text-[#0B2545]"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Voltar aos resultados
      </button>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-5">
          <div className="aspect-[4/3] w-full overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white">
            <ProductImage
              src={product.imageUrl}
              alt={product.name}
              fallbackLabel={product.name}
              className="h-full w-full object-cover"
            />
          </div>
        </div>

        <div className="lg:col-span-7 space-y-5">
          <div>
            <p className="text-xs text-[#64748B]">
              {category?.name || product.categoryId}
              {product.subcategory ? ` · ${product.subcategory}` : ''} ·{' '}
              {getOriginLabel(product.publicationOrigin)}
            </p>
            <h1 className="mt-1.5 font-display text-2xl sm:text-3xl font-bold text-[#0B2545]">
              {product.name}
            </h1>
            <p className="mt-1 text-sm text-[#475569]">
              {product.brand} · {product.model}
              {product.sizeOrCapacity ? ` · ${product.sizeOrCapacity}` : ''}
              {product.referenceCode ? ` · Ref. ${product.referenceCode}` : ''}
            </p>
          </div>

          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5">
            <p className="text-xs text-[#64748B]">
              Menor preço entre {equivalentOffers.length}{' '}
              {equivalentOffers.length === 1 ? 'loja equivalente' : 'lojas equivalentes'}
            </p>
            <p className="mt-1 font-display text-3xl font-bold text-[#047857] tabular-nums">
              {lowestPrice ? formatKwanza(lowestPrice) : '— Kz'}
            </p>

            <div className="mt-4 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => onToggleFavorite({ product })}
                className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-5 text-sm font-semibold transition-colors whitespace-nowrap ${
                  isFavorite
                    ? 'bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE]'
                    : 'bg-[#1D4ED8] text-white hover:bg-[#1E40AF]'
                }`}
              >
                <Heart className={`h-4 w-4 ${isFavorite ? 'fill-[#1D4ED8]' : ''}`} aria-hidden="true" />
                {isFavorite ? 'Guardado nos favoritos' : 'Guardar nos favoritos'}
              </button>

              <button
                type="button"
                onClick={() =>
                  onNavigate({
                    view: 'compare',
                    equivalenceKey: product.equivalenceKey,
                    productId: product.id,
                  })
                }
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#CBD5E1] bg-white px-5 text-sm font-semibold text-[#0B2545] hover:bg-[#F1F5F9] whitespace-nowrap"
              >
                <Scale className="h-4 w-4" aria-hidden="true" />
                Comparar equivalentes
              </button>

              <button
                type="button"
                onClick={() => void handleAddToShoppingList()}
                disabled={addingToList}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] px-4 text-sm font-semibold text-[#047857] hover:bg-emerald-100 disabled:opacity-60 whitespace-nowrap"
              >
                <ShoppingBasket className="h-4 w-4" aria-hidden="true" />
                {addingToList ? 'A adicionar...' : 'Adicionar à lista'}
              </button>

              <button
                type="button"
                onClick={() =>
                  setReportTarget({ type: 'product', id: product.id, label: product.name })
                }
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 text-xs font-semibold text-[#475569] hover:text-red-700 hover:border-red-200 whitespace-nowrap"
              >
                <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                Denunciar
              </button>
            </div>
          </div>

          {specEntries.length > 0 && (
            <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5">
              <h2 className="font-display text-base font-semibold text-[#0B2545]">
                Especificações técnicas
              </h2>
              <dl className="mt-3 divide-y divide-[#F1F5F9] text-sm">
                {specEntries.map(([key, val]) => (
                  <div key={key} className="flex items-center justify-between gap-4 py-2.5">
                    <dt className="text-[#64748B] capitalize">{key}</dt>
                    <dd className="font-medium text-[#0F172A] tabular-nums">{String(val)}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}

          <ConfirmationNotice />
        </div>
      </div>

      {/* Store Offers Comparison */}
      <section className="space-y-4">
        <h2 className="font-display text-xl font-bold text-[#0B2545]">
          Preços em lojas físicas
        </h2>

        {equivalentOffers.length === 0 ? (
          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-6 text-sm text-[#475569]">
            Ainda não há ofertas ativas associadas a esta especificação exata.
          </div>
        ) : (
          <div className="divide-y divide-[#E2E8F0] rounded-2xl border border-[#E2E8F0] bg-white overflow-hidden">
            {equivalentOffers.map((item, idx) => {
              const confirmInfo = getOfferConfirmationInfo(item.offer);
              const mapsUrl = item.store
                ? buildExternalMapsUrl({
                    latitude: item.store.latitude,
                    longitude: item.store.longitude,
                    address: item.store.address,
                    municipality: item.store.municipality,
                    province: item.store.province,
                  })
                : buildExternalMapsUrl({
                    address: item.offer.storeName,
                    municipality: item.offer.municipality,
                    province: item.offer.province,
                  });

              return (
                <div
                  key={item.offer.id}
                  className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 p-5"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      {item.offer.publicationOrigin === 'specific_market' && item.offer.marketId ? (
                        <button
                          type="button"
                          onClick={() => onNavigate({ view: 'market', marketId: item.offer.marketId! })}
                          className="inline-flex items-center gap-1.5 font-display text-base font-semibold text-[#1D4ED8] hover:underline"
                        >
                          <Building2 className="h-4 w-4" aria-hidden="true" />
                          {item.offer.marketName || item.offer.storeName}
                          <span className="rounded bg-[#EFF6FF] px-1.5 py-0.5 text-[11px] font-semibold text-[#1D4ED8]">
                            Mercado Específico
                          </span>
                        </button>
                      ) : item.offer.isStoreVerified !== false &&
                        item.offer.publicationOrigin !== 'cooperator' &&
                        item.offer.publicationOrigin !== 'admin' ? (
                        <button
                          type="button"
                          onClick={() => onNavigate({ view: 'store', storeId: item.offer.storeId })}
                          className="inline-flex items-center gap-1.5 font-display text-base font-semibold text-[#0B2545] hover:text-[#1D4ED8]"
                        >
                          <ShieldCheck className="h-4 w-4 text-[#1D4ED8]" aria-hidden="true" />
                          {item.offer.storeName}
                        </button>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 font-display text-base font-semibold text-[#0B2545]">
                          <StoreIcon className="h-4 w-4 text-[#64748B]" aria-hidden="true" />
                          {item.offer.storeName}
                          <span className="text-xs font-normal text-[#64748B]">
                            · {item.offer.publicationOrigin === 'admin' ? 'Publicado pela equipa PreçoCerto' : 'Registado por cooperador'}
                          </span>
                        </span>
                      )}
                      {idx === 0 && (
                        <span className="text-xs font-semibold text-[#047857]">Melhor preço</span>
                      )}
                    </div>
                    {item.offer.publicationOrigin === 'specific_market' && buildMarketLocationSummary(item.offer) && (
                      <p className="text-xs font-medium text-[#1D4ED8]">
                        Localização interna: {buildMarketLocationSummary(item.offer)}
                        {item.offer.internalReference ? ` · Ref.: ${item.offer.internalReference}` : ''}
                      </p>
                    )}
                    <p className="text-xs text-[#475569] inline-flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5 text-[#64748B]" aria-hidden="true" />
                      {item.offer.storeAddress ? `${item.offer.storeAddress} · ` : ''}
                      {item.offer.municipality}, {item.offer.province} ·{' '}
                      <span
                        className={
                          confirmInfo.tone === 'red'
                            ? 'text-red-700 font-semibold'
                            : confirmInfo.tone === 'amber'
                              ? 'text-amber-700 font-semibold'
                              : 'text-[#047857]'
                        }
                      >
                        {confirmInfo.label}
                      </span>
                    </p>
                    <p className="text-xs text-[#64748B]">
                      Atualizado em {formatUpdatedAt(item.offer.updatedAt || item.offer.lastConfirmedAt)}
                      {item.promoExpired ? ' · Promoção expirada (preço normal reposto)' : ''}
                    </p>
                  </div>

                  <div className="flex items-center justify-between md:justify-end gap-5">
                    <div className="text-left md:text-right">
                      <p
                        className={`font-display text-xl font-bold tabular-nums ${
                          idx === 0 ? 'text-[#047857]' : 'text-[#0B2545]'
                        }`}
                      >
                        {formatKwanza(item.effectivePriceKz)}
                      </p>
                      {item.promoActive && item.savingsKz > 0 && (
                        <p className="text-xs text-[#64748B] line-through tabular-nums">
                          {formatKwanza(item.offer.normalPriceKz)}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setReportTarget({
                          type: 'offer',
                          id: item.offer.id,
                          label: `${product.name} — ${item.offer.storeName} (${formatKwanza(item.effectivePriceKz)})`,
                        })
                      }
                      aria-label={`Denunciar preço de ${item.offer.storeName}`}
                      className="inline-flex h-[42px] w-[42px] items-center justify-center rounded-xl border border-[#E2E8F0] text-[#64748B] hover:text-red-700 hover:border-red-200"
                    >
                      <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <a
                      href={mapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#CBD5E1] px-4 text-xs font-semibold text-[#0B2545] hover:bg-[#F1F5F9] whitespace-nowrap"
                    >
                      Rota
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <ReportModal
        open={Boolean(reportTarget)}
        onClose={() => setReportTarget(null)}
        targetType={reportTarget?.type || 'product'}
        targetId={reportTarget?.id || ''}
        targetLabel={reportTarget?.label || ''}
        user={user}
        onRequireSignIn={onSignIn}
        onToast={onToast}
      />
    </div>
  );
};
