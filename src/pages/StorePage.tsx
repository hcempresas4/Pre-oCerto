import React, { useState } from 'react';
import {
  ArrowLeft,
  Clock,
  ExternalLink,
  Flag,
  MapPin,
  Phone,
  ShieldCheck,
} from 'lucide-react';
import { ConfirmationNotice } from '../components/ConfirmationNotice';
import { OfferCard } from '../components/OfferCard';
import { ProductImage } from '../components/ProductImage';
import { ReportModal } from '../components/ReportModal';
import { VERIFIED_STORE_IMAGE } from '../data/categories';
import { buildExternalMapsUrl } from '../lib/formatters';
import type { AppRoute, OfferWithProduct, Store } from '../types/domain';

interface StorePageProps {
  storeId: string;
  stores: Store[];
  offers: OfferWithProduct[];
  favoriteIds: Set<string>;
  onToggleFavorite: (item: OfferWithProduct) => void;
  user?: { uid: string; email: string | null; displayName: string | null } | null;
  onSignIn?: () => void;
  onToast?: (message: string, tone?: 'success' | 'error') => void;
  onNavigate: (route: AppRoute) => void;
}

export const StorePage: React.FC<StorePageProps> = ({
  storeId,
  stores,
  offers,
  favoriteIds,
  onToggleFavorite,
  user = null,
  onSignIn = () => {},
  onToast = () => {},
  onNavigate,
}) => {
  const [reportOpen, setReportOpen] = useState(false);
  const store = stores.find((s) => s.id === storeId);
  const storeOffers = offers
    .filter((item) => item.offer.storeId === storeId)
    .sort((a, b) => a.effectivePriceKz - b.effectivePriceKz);

  if (!store) {
    return (
      <div className="mx-auto max-w-4xl px-4 md:px-6 py-10">
        <button
          type="button"
          onClick={() => onNavigate({ view: 'home' })}
          className="inline-flex min-h-[40px] items-center gap-1.5 text-sm font-medium text-[#475569] hover:text-[#0B2545]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Voltar ao início
        </button>
        <div className="mt-6 rounded-2xl border border-[#E2E8F0] bg-white p-8 text-center">
          <h1 className="font-display text-lg font-bold text-[#0B2545]">Loja não encontrada</h1>
          <p className="mt-2 text-sm text-[#475569]">
            Esta loja pode ainda estar em processo de verificação ou não estar disponível.
          </p>
        </div>
      </div>
    );
  }

  const mapsUrl = buildExternalMapsUrl({
    latitude: store.latitude,
    longitude: store.longitude,
    address: store.address,
    municipality: store.municipality,
    province: store.province,
  });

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

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 rounded-2xl border border-[#E2E8F0] bg-white overflow-hidden">
        <div className="lg:col-span-5 h-56 lg:h-auto bg-[#F1F5F9]">
          <ProductImage
            src={store.coverImageUrl || VERIFIED_STORE_IMAGE}
            alt={store.name}
            fallbackLabel={store.name}
            className="h-full w-full object-cover"
          />
        </div>
        <div className="lg:col-span-7 p-6 md:p-8 flex flex-col justify-center">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#047857]">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            Loja física verificada
          </div>
          <p className="mt-1 text-[11px] text-[#64748B]">
            Selo atribuído após análise documental pela equipa PreçoCerto; não constitui certificação
            oficial do Estado.
          </p>
          <h1 className="mt-1.5 font-display text-2xl sm:text-3xl font-bold text-[#0B2545]">
            {store.name}
          </h1>
          {store.description && (
            <p className="mt-2 text-sm text-[#475569] leading-relaxed">{store.description}</p>
          )}

          <dl className="mt-5 space-y-2.5 text-sm text-[#334155]">
            <div className="flex items-start gap-2.5">
              <MapPin className="h-4 w-4 shrink-0 text-[#1D4ED8] mt-0.5" aria-hidden="true" />
              <dd>
                {store.address}
                {store.neighborhood ? `, ${store.neighborhood}` : ''} · {store.municipality},{' '}
                {store.province}
              </dd>
            </div>
            {store.openingHours && (
              <div className="flex items-start gap-2.5">
                <Clock className="h-4 w-4 shrink-0 text-[#64748B] mt-0.5" aria-hidden="true" />
                <dd>{store.openingHours}</dd>
              </div>
            )}
            {store.phone && (
              <div className="flex items-start gap-2.5">
                <Phone className="h-4 w-4 shrink-0 text-[#64748B] mt-0.5" aria-hidden="true" />
                <dd>
                  <a href={`tel:${store.phone}`} className="font-medium text-[#0B2545] hover:underline">
                    {store.phone}
                  </a>
                </dd>
              </div>
            )}
          </dl>

          <div className="mt-6 flex flex-wrap gap-3">
            <a
              href={mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[#1D4ED8] px-5 text-sm font-semibold text-white hover:bg-[#1E40AF] transition-colors whitespace-nowrap"
            >
              Abrir navegação externa
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
            </a>
            <button
              type="button"
              onClick={() => setReportOpen(true)}
              className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 text-xs font-semibold text-[#475569] hover:text-red-700 hover:border-red-200 whitespace-nowrap"
            >
              <Flag className="h-3.5 w-3.5" aria-hidden="true" />
              Denunciar loja
            </button>
          </div>
        </div>
      </div>

      <ConfirmationNotice />

      <section className="space-y-4">
        <h2 className="font-display text-xl font-bold text-[#0B2545]">
          Ofertas publicadas por esta loja ({storeOffers.length})
        </h2>
        {storeOffers.length === 0 ? (
          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-6 text-sm text-[#475569]">
            Esta loja ainda não possui ofertas ativas publicadas.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {storeOffers.map((item) => (
              <OfferCard
                key={item.offer.id}
                item={item}
                isFavorite={favoriteIds.has(item.offer.productId)}
                onOpenProduct={(id) => onNavigate({ view: 'product', productId: id })}
                onOpenStore={(id) => onNavigate({ view: 'store', storeId: id })}
                onToggleFavorite={onToggleFavorite}
              />
            ))}
          </div>
        )}
      </section>

      <ReportModal
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        targetType="store"
        targetId={store.id}
        targetLabel={store.name}
        user={user}
        onRequireSignIn={onSignIn}
        onToast={onToast}
      />
    </div>
  );
};
