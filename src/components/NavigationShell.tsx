import React from 'react';
import { Heart, Home, MapPin, Search, Tag, User } from 'lucide-react';
import type { AppRoute, UserProfile } from '../types/domain';
import { BrandLogo } from './BrandLogo';

interface NavigationShellProps {
  route: AppRoute;
  onNavigate: (next: AppRoute) => void;
  locationLabel: string;
  onOpenLocation: () => void;
  userName?: string | null;
  profile?: UserProfile | null;
  isSignedIn: boolean;
  children: React.ReactNode;
}

const DESKTOP_LINKS: { label: string; view: AppRoute['view']; target: AppRoute }[] = [
  { label: 'Início', view: 'home', target: { view: 'home' } },
  { label: 'Pesquisar', view: 'search', target: { view: 'search' } },
  { label: 'Promoções', view: 'promotions', target: { view: 'promotions' } },
  { label: 'Mercados', view: 'markets', target: { view: 'markets' } },
  { label: 'Categorias', view: 'categories', target: { view: 'categories' } },
  { label: 'Comparar', view: 'compare', target: { view: 'compare' } },
];

export const NavigationShell: React.FC<NavigationShellProps> = ({
  route,
  onNavigate,
  locationLabel,
  onOpenLocation,
  userName,
  profile,
  isSignedIn,
  children,
}) => {
  const shortUserName = (profile?.displayName || userName || 'Perfil').split(' ')[0];

  const isMobileTabActive = (tab: 'home' | 'search' | 'promotions' | 'favorites' | 'profile') => {
    if (tab === 'home') return route.view === 'home' || route.view === 'categories';
    if (tab === 'search') {
      return (
        route.view === 'search' ||
        route.view === 'markets' ||
        route.view === 'market' ||
        route.view === 'product' ||
        route.view === 'compare' ||
        route.view === 'store'
      );
    }
    if (tab === 'promotions') return route.view === 'promotions';
    if (tab === 'favorites') return route.view === 'favorites';
    return (
      route.view === 'profile' ||
      route.view === 'history' ||
      route.view === 'notifications' ||
      route.view === 'market_panel'
    );
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F8FB] text-[#0F172A]">
      {/* Desktop / Tablet Top Bar — strict 3-zone contract */}
      <header className="hidden md:block sticky top-0 z-30 h-16 bg-white/95 backdrop-blur-md border-b border-[#E2E8F0]">
        <div className="mx-auto flex h-full max-w-6xl items-center justify-between gap-6 px-6">
          {/* Zone 1: Brand wordmark */}
          <button
            type="button"
            onClick={() => onNavigate({ view: 'home' })}
            className="whitespace-nowrap shrink-0 focus-visible:outline-offset-4"
            aria-label="Ir para o início do PreçoCerto"
          >
            <BrandLogo />
          </button>

          {/* Zone 2: 6 concise single-line nav links */}
          <nav className="flex items-center gap-5 lg:gap-6" aria-label="Navegação principal">
            {DESKTOP_LINKS.map((link) => {
              const active = route.view === link.view;
              return (
                <button
                  key={link.view}
                  type="button"
                  onClick={() => onNavigate(link.target)}
                  className={`relative py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'text-[#0B2545] after:absolute after:inset-x-0 after:-bottom-[19px] after:h-[2px] after:bg-[#1D4ED8]'
                      : link.view === 'promotions'
                        ? 'text-[#047857] hover:text-[#065F46] font-semibold'
                        : 'text-[#475569] hover:text-[#0B2545]'
                  }`}
                >
                  {link.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => onNavigate({ view: 'profile' })}
              className={`min-h-[40px] rounded-xl px-4 py-2 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                isSignedIn
                  ? 'border border-[#CBD5E1] bg-white text-[#0B2545] hover:bg-[#F1F5F9]'
                  : 'bg-[#1D4ED8] text-white hover:bg-[#1E40AF]'
              }`}
            >
              {isSignedIn ? shortUserName : 'Entrar'}
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Compact Sticky Top Bar (48px) */}
      <header className="md:hidden sticky top-0 z-30 h-12 bg-white/95 backdrop-blur-md border-b border-[#E2E8F0] pt-safe">
        <div className="flex h-full items-center justify-between gap-3 px-4">
          <button
            type="button"
            onClick={() => onNavigate({ view: 'home' })}
            className="whitespace-nowrap shrink-0"
            aria-label="Início PreçoCerto"
          >
            <BrandLogo compact />
          </button>

          <button
            type="button"
            onClick={onOpenLocation}
            className="inline-flex min-h-[36px] max-w-[160px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-[#0B2545] hover:bg-[#F1F5F9] whitespace-nowrap"
            aria-label="Alterar província ou município"
          >
            <MapPin className="h-3.5 w-3.5 shrink-0 text-[#1D4ED8]" aria-hidden="true" />
            <span className="truncate">{locationLabel}</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 pb-20 md:pb-10">{children}</main>

      {/* Mobile Bottom Tab Bar (56px — combined sticky = 104px <= 15% of viewport) */}
      <nav
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-14 bg-white/95 backdrop-blur-md border-t border-[#E2E8F0] pb-safe"
        aria-label="Navegação inferior"
      >
        <div className="grid h-14 grid-cols-5 items-center">
          {(
            [
              { id: 'home', label: 'Início', icon: Home, target: { view: 'home' as const } },
              { id: 'search', label: 'Pesquisar', icon: Search, target: { view: 'search' as const } },
              { id: 'promotions', label: 'Promoções', icon: Tag, target: { view: 'promotions' as const } },
              { id: 'favorites', label: 'Favoritos', icon: Heart, target: { view: 'favorites' as const } },
              { id: 'profile', label: 'Perfil', icon: User, target: { view: 'profile' as const } },
            ] as const
          ).map((item) => {
            const active = isMobileTabActive(item.id);
            const Icon = item.icon;
            const activeColor = item.id === 'promotions' ? 'text-[#059669]' : 'text-[#1D4ED8]';
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.target)}
                aria-current={active ? 'page' : undefined}
                className={`flex h-full min-h-[44px] flex-col items-center justify-center gap-0.5 transition-colors ${
                  active ? activeColor : 'text-[#64748B] hover:text-[#0B2545]'
                }`}
              >
                <Icon
                  className={`h-[19px] w-[19px] ${active && item.id === 'favorites' ? 'fill-[#1D4ED8]' : ''}`}
                  strokeWidth={active ? 2.4 : 2}
                  aria-hidden="true"
                />
                <span className={`text-[10px] leading-none whitespace-nowrap ${active ? 'font-semibold' : 'font-medium'}`}>
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
