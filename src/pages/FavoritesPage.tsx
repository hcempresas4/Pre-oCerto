import React from 'react';
import { Heart, Search, Trash2 } from 'lucide-react';
import { ProductImage } from '../components/ProductImage';
import { getCategoryById } from '../data/categories';
import { formatUpdatedAt } from '../lib/formatters';
import type { AppRoute, FavoriteItem } from '../types/domain';

interface FavoritesPageProps {
  isSignedIn: boolean;
  authBusy: boolean;
  onSignIn: () => void;
  favorites: FavoriteItem[];
  loading: boolean;
  onRemoveFavorite: (productId: string) => void;
  onNavigate: (route: AppRoute) => void;
}

export const FavoritesPage: React.FC<FavoritesPageProps> = ({
  isSignedIn,
  authBusy,
  onSignIn,
  favorites,
  loading,
  onRemoveFavorite,
  onNavigate,
}) => {
  if (!isSignedIn) {
    return (
      <div className="mx-auto max-w-2xl px-4 md:px-6 py-12">
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-8 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#1D4ED8]">
            <Heart className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="mt-4 font-display text-xl font-bold text-[#0B2545]">
            Guarde os seus produtos favoritos
          </h1>
          <p className="mt-2 text-sm text-[#475569] leading-relaxed">
            Inicie sessão com o Google para sincronizar os seus favoritos na nuvem e acompanhá-los
            em qualquer dispositivo.
          </p>
          <button
            type="button"
            onClick={onSignIn}
            disabled={authBusy}
            className="mt-6 min-h-[46px] rounded-xl bg-[#1D4ED8] px-6 text-sm font-semibold text-white hover:bg-[#1E40AF] transition-colors disabled:opacity-60"
          >
            {authBusy ? 'A ligar...' : 'Entrar com o Google'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-4 md:px-6 py-6 md:py-10 space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0B2545]">Favoritos</h1>
        <p className="mt-1.5 text-sm text-[#475569]">
          Produtos guardados na sua conta para acompanhar preços e lojas.
        </p>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-24 rounded-2xl border border-[#E2E8F0] bg-white animate-pulse" />
          ))}
        </div>
      ) : favorites.length === 0 ? (
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-8 md:p-12 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#F1F5F9] text-[#64748B]">
            <Heart className="h-6 w-6" aria-hidden="true" />
          </div>
          <h2 className="mt-4 font-display text-lg font-bold text-[#0B2545]">
            Ainda não guardou nenhum produto
          </h2>
          <p className="mt-2 text-sm text-[#475569]">
            Quando encontrar um artigo do seu interesse, toque no ícone de coração para o guardar aqui.
          </p>
          <button
            type="button"
            onClick={() => onNavigate({ view: 'search' })}
            className="mt-6 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#1D4ED8] px-5 text-sm font-semibold text-white hover:bg-[#1E40AF]"
          >
            <Search className="h-4 w-4" aria-hidden="true" />
            Pesquisar produtos
          </button>
        </div>
      ) : (
        <div className="divide-y divide-[#E2E8F0] rounded-2xl border border-[#E2E8F0] bg-white overflow-hidden">
          {favorites.map((fav) => {
            const cat = getCategoryById(fav.categoryId);
            return (
              <div
                key={fav.productId}
                className="flex items-center gap-4 p-4 hover:bg-[#F8FAFC] transition-colors"
              >
                <button
                  type="button"
                  onClick={() => onNavigate({ view: 'product', productId: fav.productId })}
                  className="h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-[#F1F5F9] border border-[#E2E8F0]"
                >
                  <ProductImage
                    src={fav.imageUrl}
                    alt={fav.productName}
                    fallbackLabel={fav.productName}
                  />
                </button>
                <div className="min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => onNavigate({ view: 'product', productId: fav.productId })}
                    className="block text-left font-display text-base font-semibold text-[#0B2545] hover:text-[#1D4ED8] truncate"
                  >
                    {fav.productName}
                  </button>
                  <p className="mt-0.5 text-xs text-[#64748B] truncate">
                    {fav.brand || 'Marca'}
                    {fav.model ? ` · ${fav.model}` : ''} · {cat?.shortName || fav.categoryId}
                  </p>
                  <p className="mt-1 text-xs text-[#64748B]">
                    Guardado em {formatUpdatedAt(fav.createdAt)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onRemoveFavorite(fav.productId)}
                  aria-label={`Remover ${fav.productName} dos favoritos`}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#64748B] hover:bg-red-50 hover:text-red-700 transition-colors"
                >
                  <Trash2 className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
