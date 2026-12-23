import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Footer } from './components/Footer';
import { LocationModal } from './components/LocationModal';
import { NavigationShell } from './components/NavigationShell';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallBanner } from './components/PWAInstallBanner';
import { AuthProvider, useAuth } from './hooks/useAuth';
import { useLocationPreference } from './hooks/useLocationPreference';
import { loadCatalogCache, saveCatalogCache } from './lib/catalogCache';
import { attachDistancesToOffers } from './lib/geo';
import { showLocalPWANotification } from './lib/pushNotifications';
import { AdminPanelPage } from './pages/AdminPanelPage';
import { CategoriesPage } from './pages/CategoriesPage';
import { ComparePage } from './pages/ComparePage';
import { CooperatorPanelPage } from './pages/CooperatorPanelPage';
import { FavoritesPage } from './pages/FavoritesPage';
import { HistoryPage } from './pages/HistoryPage';
import { HomePage } from './pages/HomePage';
import { MarketCollaboratorPanelPage } from './pages/MarketCollaboratorPanelPage';
import { MarketDetailPage } from './pages/MarketDetailPage';
import { MarketsPage } from './pages/MarketsPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { ProductDetailPage } from './pages/ProductDetailPage';
import { ProfilePage } from './pages/ProfilePage';
import { PromotionsPage } from './pages/PromotionsPage';
import { SearchPage } from './pages/SearchPage';
import { ShoppingListsPage } from './pages/ShoppingListsPage';
import { StoreApplyPage } from './pages/StoreApplyPage';
import { StorePage } from './pages/StorePage';
import { StorePanelPage } from './pages/StorePanelPage';
import { PRODUCT_CATEGORIES } from './data/categories';
import { isAdminAccount } from './services/authService';
import { enrichOffers, loadActiveCatalog } from './services/catalogService';
import { loadActiveCategoriesWithFallback } from './services/categoryService';
import {
  deleteNotification,
  deleteSearchHistoryEntry,
  listFavorites,
  listNotifications,
  listSearchHistory,
  markNotificationRead,
  recordSearchHistory,
  removeFavorite,
  saveFavorite,
  updatePromoAlertsPreference,
} from './services/consumerService';
import { listActiveMarkets } from './services/marketService';
import type {
  AppRoute,
  CategoryDefinition,
  FavoriteItem,
  Offer,
  Product,
  SearchHistoryEntry,
  SpecificMarket,
  Store,
  UserNotification,
} from './types/domain';

interface ToastState {
  message: string;
  tone: 'success' | 'error';
}

const PrecoCertoApp: React.FC = () => {
  const { user, profile, authReady, authBusy, authError, signIn, signOut, refreshProfile } =
    useAuth();
  const locationCtrl = useLocationPreference(profile?.province, profile?.municipality);

  const [route, setRoute] = useState<AppRoute>({ view: 'home' });
  const [locationModalOpen, setLocationModalOpen] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  // Catalog state from Firestore
  const [products, setProducts] = useState<Product[]>([]);
  const [rawOffers, setRawOffers] = useState<Offer[]>([]);
  const [stores, setStores] = useState<Store[]>([]);
  const [categories, setCategories] = useState<CategoryDefinition[]>(PRODUCT_CATEGORIES);
  const [markets, setMarkets] = useState<SpecificMarket[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [isUsingCache, setIsUsingCache] = useState(false);
  const [cachedAtIso, setCachedAtIso] = useState<string | null>(null);

  // Consumer private Firestore state
  const [favorites, setFavorites] = useState<FavoriteItem[]>([]);
  const [history, setHistory] = useState<SearchHistoryEntry[]>([]);
  const [notifications, setNotifications] = useState<UserNotification[]>([]);
  const [consumerLoading, setConsumerLoading] = useState(false);

  const showToast = useCallback((message: string, tone: 'success' | 'error' = 'success') => {
    setToast({ message, tone });
    window.setTimeout(() => {
      setToast((current) => (current?.message === message ? null : current));
    }, 3200);
  }, []);

  const navigate = useCallback((next: AppRoute) => {
    setRoute(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const fetchCatalog = useCallback(async () => {
    setCatalogLoading(true);
    setCatalogError(null);
    try {
      const [snap, loadedCategories, loadedMarkets] = await Promise.all([
        loadActiveCatalog(),
        loadActiveCategoriesWithFallback().catch(() => PRODUCT_CATEGORIES),
        listActiveMarkets().catch(() => []),
      ]);
      setProducts(snap.products);
      setRawOffers(snap.offers);
      setStores(snap.stores);
      setCategories(loadedCategories);
      setMarkets(loadedMarkets);
      setIsUsingCache(false);
      setCachedAtIso(null);
      saveCatalogCache(snap);
    } catch {
      const cached = loadCatalogCache();
      if (cached) {
        setProducts(cached.products);
        setRawOffers(cached.offers);
        setStores(cached.stores);
        setIsUsingCache(true);
        setCachedAtIso(cached.savedAtIso);
        setCatalogError(
          'Sem ligação em tempo real. A mostrar cópia guardada — os preços podem estar desatualizados.'
        );
      } else {
        setCatalogError(
          'Não foi possível carregar o catálogo em tempo real. Verifique a sua ligação e tente novamente.'
        );
      }
    } finally {
      setCatalogLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchCatalog();
  }, [fetchCatalog]);

  // Auto-resync catalog when internet returns
  useEffect(() => {
    const handleOnline = () => {
      void fetchCatalog();
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [fetchCatalog]);

  const fetchConsumerData = useCallback(async (uid: string) => {
    setConsumerLoading(true);
    try {
      const [favList, histList, notifList] = await Promise.all([
        listFavorites(uid),
        listSearchHistory(uid),
        listNotifications(uid),
      ]);
      setFavorites(favList);
      setHistory(histList);
      setNotifications(notifList);
    } catch {
      // Handled gracefully without crashing consumer browsing
    } finally {
      setConsumerLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!authReady) return;
    if (!user) {
      setFavorites([]);
      setHistory([]);
      setNotifications([]);
      return;
    }
    void fetchConsumerData(user.uid);
  }, [authReady, user, fetchConsumerData]);

  const enrichedOffers = useMemo(
    () => enrichOffers(rawOffers, products, stores),
    [rawOffers, products, stores]
  );

  const enrichedOffersWithDistance = useMemo(
    () => attachDistancesToOffers(enrichedOffers, locationCtrl.location, markets),
    [enrichedOffers, locationCtrl.location, markets]
  );

  const promoAlertsEnabled = profile?.promoAlertsEnabled !== false;

  const favoriteIds = useMemo(
    () => new Set(favorites.map((item) => item.productId)),
    [favorites]
  );

  const offerCountByCategory = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of enrichedOffersWithDistance) {
      const catId = item.product?.categoryId;
      if (!catId) continue;
      map.set(catId, (map.get(catId) || 0) + 1);
    }
    return map;
  }, [enrichedOffersWithDistance]);

  const unreadNotificationsCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  // Trigger a deduplicated local browser notification once per unread promo_alert when permission is granted.
  useEffect(() => {
    if (!user || !promoAlertsEnabled) return;
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    if (Notification.permission !== 'granted') return;

    const unreadPromos = notifications.filter((n) => n.type === 'promo_alert' && !n.read);
    if (unreadPromos.length === 0) return;

    const storageKey = 'precocerto_pushed_promos_v1';
    let shownIds: string[] = [];
    try {
      const parsed = JSON.parse(window.localStorage.getItem(storageKey) || '[]');
      if (Array.isArray(parsed)) {
        shownIds = parsed.filter((id): id is string => typeof id === 'string');
      }
    } catch {
      shownIds = [];
    }

    const shownSet = new Set(shownIds);
    const fresh = unreadPromos.filter((n) => !shownSet.has(n.id));
    if (fresh.length === 0) return;

    for (const notif of fresh.slice(0, 3)) {
      shownSet.add(notif.id);
      void showLocalPWANotification({
        title: notif.title || 'Nova promoção no PreçoCerto',
        body: notif.body,
        tag: notif.id,
      });
    }

    try {
      window.localStorage.setItem(storageKey, JSON.stringify(Array.from(shownSet).slice(-200)));
    } catch {
      // Ignore storage quota errors
    }
  }, [user, promoAlertsEnabled, notifications]);

  const handleRecordSearch = useCallback(
    async (term: string, categoryId: string, province: string, municipality: string) => {
      if (!user || !term.trim()) return;
      try {
        await recordSearchHistory(user.uid, {
          term,
          categoryId,
          province,
          municipality,
        });
        const refreshed = await listSearchHistory(user.uid);
        setHistory(refreshed);
      } catch {
        // Non-blocking search history log
      }
    },
    [user]
  );

  const handleToggleFavorite = useCallback(
    async (target: { product?: Product }) => {
      const product = target.product;
      if (!product) return;
      if (!user) {
        showToast('Inicie sessão com o Google para guardar favoritos.', 'error');
        navigate({ view: 'profile' });
        return;
      }

      const alreadySaved = favoriteIds.has(product.id);
      try {
        if (alreadySaved) {
          await removeFavorite(user.uid, product.id);
          setFavorites((prev) => prev.filter((f) => f.productId !== product.id));
          showToast('Produto removido dos favoritos.', 'success');
        } else {
          await saveFavorite(user.uid, product);
          const refreshed = await listFavorites(user.uid);
          setFavorites(refreshed);
          showToast('Produto guardado nos favoritos.', 'success');
        }
      } catch {
        showToast('Não foi possível atualizar os favoritos.', 'error');
      }
    },
    [user, favoriteIds, navigate, showToast]
  );

  const handleRemoveFavoriteById = useCallback(
    async (productId: string) => {
      if (!user) return;
      try {
        await removeFavorite(user.uid, productId);
        setFavorites((prev) => prev.filter((f) => f.productId !== productId));
        showToast('Removido dos favoritos.', 'success');
      } catch {
        showToast('Não foi possível remover o favorito.', 'error');
      }
    },
    [user, showToast]
  );

  const handleDeleteHistory = useCallback(
    async (entryId: string) => {
      if (!user) return;
      try {
        await deleteSearchHistoryEntry(user.uid, entryId);
        setHistory((prev) => prev.filter((entry) => entry.id !== entryId));
      } catch {
        showToast('Não foi possível apagar a pesquisa.', 'error');
      }
    },
    [user, showToast]
  );

  const handleMarkNotificationRead = useCallback(
    async (id: string, read: boolean) => {
      if (!user) return;
      try {
        await markNotificationRead(user.uid, id, read);
        setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read } : n)));
      } catch {
        showToast('Não foi possível atualizar a notificação.', 'error');
      }
    },
    [user, showToast]
  );

  const handleDeleteNotification = useCallback(
    async (id: string) => {
      if (!user) return;
      try {
        await deleteNotification(user.uid, id);
        setNotifications((prev) => prev.filter((n) => n.id !== id));
      } catch {
        showToast('Não foi possível apagar a notificação.', 'error');
      }
    },
    [user, showToast]
  );

  const handleTogglePromoAlerts = useCallback(
    async (enabled: boolean) => {
      if (!user) return;
      try {
        await updatePromoAlertsPreference(user.uid, enabled);
        await refreshProfile();
        showToast(
          enabled
            ? 'Alertas de promoções ativados.'
            : 'Alertas de promoções desativados.',
          'success'
        );
      } catch {
        showToast('Não foi possível atualizar a preferência de alertas.', 'error');
      }
    },
    [user, refreshProfile, showToast]
  );

  return (
    <NavigationShell
      route={route}
      onNavigate={navigate}
      locationLabel={locationCtrl.displayLabel}
      onOpenLocation={() => setLocationModalOpen(true)}
      userName={user?.displayName}
      profile={profile}
      isSignedIn={Boolean(user)}
    >
      <PWAInstallBanner />

      {route.view === 'home' && (
        <HomePage
          offers={enrichedOffersWithDistance}
          stores={stores}
          categories={categories}
          markets={markets}
          loading={catalogLoading}
          error={catalogError}
          onRetry={() => void fetchCatalog()}
          locationLabel={locationCtrl.displayLabel}
          onOpenLocation={() => setLocationModalOpen(true)}
          favoriteIds={favoriteIds}
          onToggleFavorite={(item) => void handleToggleFavorite(item)}
          onNavigate={navigate}
          onSubmitSearch={(term) => {
            if (term) {
              void handleRecordSearch(
                term,
                'all',
                locationCtrl.location.province,
                locationCtrl.location.municipality
              );
            }
            navigate({ view: 'search', query: term });
          }}
        />
      )}

      {route.view === 'promotions' && (
        <PromotionsPage
          key={`${route.categoryId || 'all'}-${route.marketId || 'all'}`}
          offers={enrichedOffersWithDistance}
          categories={categories}
          markets={markets}
          loading={catalogLoading}
          initialCategoryId={route.categoryId}
          initialMarketId={route.marketId}
          location={locationCtrl.location}
          onChangeLocation={locationCtrl.setManualLocation}
          onOpenLocation={() => setLocationModalOpen(true)}
          favoriteIds={favoriteIds}
          onToggleFavorite={(item) => void handleToggleFavorite(item)}
          onNavigate={navigate}
        />
      )}

      {route.view === 'markets' && (
        <MarketsPage
          markets={markets}
          offers={enrichedOffersWithDistance}
          loading={catalogLoading}
          canOpenMarketPanel={isAdminAccount(user, profile) || Boolean(profile?.marketCollaboratorAuthId)}
          onNavigate={navigate}
        />
      )}

      {route.view === 'market' && (
        <MarketDetailPage
          marketId={route.marketId}
          markets={markets}
          offers={enrichedOffersWithDistance}
          categories={categories}
          favoriteIds={favoriteIds}
          onToggleFavorite={(item) => void handleToggleFavorite(item)}
          onNavigate={navigate}
        />
      )}

      {route.view === 'market_panel' && (
        <MarketCollaboratorPanelPage
          user={
            user
              ? {
                  uid: user.uid,
                  email: user.email,
                  emailVerified: user.emailVerified,
                  displayName: user.displayName,
                }
              : null
          }
          profile={profile}
          markets={markets}
          categories={categories}
          offers={enrichedOffersWithDistance}
          initialMarketId={route.marketId}
          onRefreshCatalog={fetchCatalog}
          onNavigate={navigate}
          onToast={showToast}
        />
      )}

      {route.view === 'search' && (
        <SearchPage
          key={`${route.query || ''}-${route.categoryId || 'all'}-${route.subcategory || 'all'}-${route.marketId || 'all'}-${route.environment || 'all'}-${route.onlyPromo ? '1' : '0'}`}
          offers={enrichedOffersWithDistance}
          categories={categories}
          markets={markets}
          loading={catalogLoading}
          initialQuery={route.query}
          initialCategoryId={route.categoryId}
          initialSubcategory={route.subcategory}
          initialMarketId={route.marketId}
          initialEnvironment={route.environment}
          initialOnlyPromo={route.onlyPromo}
          location={locationCtrl.location}
          onChangeLocation={locationCtrl.setManualLocation}
          favoriteIds={favoriteIds}
          onToggleFavorite={(item) => void handleToggleFavorite(item)}
          recentHistory={history}
          onRecordSearch={(term, cat, prov, mun) => void handleRecordSearch(term, cat, prov, mun)}
          userUid={user?.uid}
          promoAlertsEnabled={promoAlertsEnabled}
          onSignIn={() => void signIn()}
          onNavigate={navigate}
        />
      )}

      {route.view === 'categories' && (
        <CategoriesPage
          categories={categories}
          offerCountByCategory={offerCountByCategory}
          onNavigate={navigate}
        />
      )}

      {route.view === 'product' && (
        <ProductDetailPage
          productId={route.productId}
          products={products}
          categories={categories}
          offers={enrichedOffersWithDistance}
          isFavorite={favoriteIds.has(route.productId)}
          onToggleFavorite={(item) => void handleToggleFavorite(item)}
          user={
            user
              ? { uid: user.uid, email: user.email, displayName: user.displayName }
              : null
          }
          onSignIn={() => void signIn()}
          onToast={showToast}
          onNavigate={navigate}
        />
      )}

      {route.view === 'compare' && (
        <ComparePage
          offers={enrichedOffersWithDistance}
          initialEquivalenceKey={route.equivalenceKey}
          onNavigate={navigate}
        />
      )}

      {route.view === 'store' && (
        <StorePage
          storeId={route.storeId}
          stores={stores}
          offers={enrichedOffersWithDistance}
          favoriteIds={favoriteIds}
          onToggleFavorite={(item) => void handleToggleFavorite(item)}
          user={
            user
              ? { uid: user.uid, email: user.email, displayName: user.displayName }
              : null
          }
          onSignIn={() => void signIn()}
          onToast={showToast}
          onNavigate={navigate}
        />
      )}

      {route.view === 'favorites' && (
        <FavoritesPage
          isSignedIn={Boolean(user)}
          authBusy={authBusy}
          onSignIn={() => void signIn()}
          favorites={favorites}
          loading={consumerLoading}
          onRemoveFavorite={(id) => void handleRemoveFavoriteById(id)}
          onNavigate={navigate}
        />
      )}

      {route.view === 'shopping_lists' && (
        <ShoppingListsPage
          profile={profile}
          offers={enrichedOffersWithDistance}
          location={locationCtrl.location}
          onRequireSignIn={async () => {
            await signIn();
          }}
          onNavigate={navigate}
        />
      )}

      {route.view === 'history' && (
        <HistoryPage
          isSignedIn={Boolean(user)}
          onSignIn={() => void signIn()}
          entries={history}
          loading={consumerLoading}
          onDeleteEntry={(id) => void handleDeleteHistory(id)}
          onReplaySearch={(entry) => {
            if (entry.province) {
              locationCtrl.setManualLocation(entry.province, entry.municipality || 'all');
            }
            navigate({
              view: 'search',
              query: entry.term,
              categoryId: entry.categoryId || 'all',
            });
          }}
          onNavigate={navigate}
        />
      )}

      {route.view === 'notifications' && (
        <NotificationsPage
          isSignedIn={Boolean(user)}
          onSignIn={() => void signIn()}
          notifications={notifications}
          loading={consumerLoading}
          onMarkRead={(id, read) => void handleMarkNotificationRead(id, read)}
          onDelete={(id) => void handleDeleteNotification(id)}
          promoAlertsEnabled={promoAlertsEnabled}
          onTogglePromoAlerts={(enabled) => void handleTogglePromoAlerts(enabled)}
          onNavigate={navigate}
        />
      )}

      {route.view === 'profile' && (
        <ProfilePage
          user={
            user
              ? {
                  uid: user.uid,
                  email: user.email,
                  emailVerified: user.emailVerified,
                  displayName: user.displayName,
                  photoURL: user.photoURL,
                }
              : null
          }
          profile={profile}
          categories={categories}
          authBusy={authBusy}
          authError={authError}
          onSignIn={() => void signIn()}
          onSignOut={() => void signOut()}
          onRefreshProfile={refreshProfile}
          onOpenLocation={() => setLocationModalOpen(true)}
          locationLabel={locationCtrl.displayLabel}
          unreadNotificationsCount={unreadNotificationsCount}
          historyCount={history.length}
          onNavigate={navigate}
          onToast={showToast}
        />
      )}

      {route.view === 'store_apply' && (
        <StoreApplyPage
          user={
            user
              ? {
                  uid: user.uid,
                  email: user.email,
                  displayName: user.displayName,
                }
              : null
          }
          authBusy={authBusy}
          onSignIn={() => void signIn()}
          onNavigate={navigate}
          onToast={showToast}
        />
      )}

      {route.view === 'store_panel' && (
        <StorePanelPage
          user={user ? { uid: user.uid, email: user.email } : null}
          profile={profile}
          offers={enrichedOffersWithDistance}
          notifications={notifications}
          onRefreshCatalog={fetchCatalog}
          onNavigate={navigate}
          onToast={showToast}
        />
      )}

      {route.view === 'cooperator_panel' && (
        <CooperatorPanelPage
          user={
            user
              ? {
                  uid: user.uid,
                  email: user.email,
                  emailVerified: user.emailVerified,
                  displayName: user.displayName,
                }
              : null
          }
          profile={profile}
          categories={categories}
          offers={enrichedOffersWithDistance}
          notifications={notifications}
          onRefreshCatalog={fetchCatalog}
          onNavigate={navigate}
          onToast={showToast}
        />
      )}

      {route.view === 'admin_panel' && (
        <AdminPanelPage
          user={
            user
              ? {
                  uid: user.uid,
                  email: user.email,
                  emailVerified: user.emailVerified,
                  displayName: user.displayName,
                }
              : null
          }
          profile={profile}
          onRefreshCatalog={fetchCatalog}
          onNavigate={navigate}
          onToast={showToast}
        />
      )}

      <Footer onNavigate={navigate} />

      <LocationModal
        open={locationModalOpen}
        onClose={() => setLocationModalOpen(false)}
        location={locationCtrl.location}
        gpsStatus={locationCtrl.gpsStatus}
        gpsMessage={locationCtrl.gpsMessage}
        onSaveManual={locationCtrl.setManualLocation}
        onClear={locationCtrl.clearLocation}
        onRequestGps={locationCtrl.requestGpsLocation}
      />

      <OfflineIndicator
        isUsingCache={isUsingCache}
        cachedAtIso={cachedAtIso}
        onRetry={() => void fetchCatalog()}
      />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed top-16 md:top-20 left-1/2 -translate-x-1/2 z-50 rounded-xl px-4 py-2.5 text-sm font-medium shadow-lg whitespace-nowrap animate-rise ${
            toast.tone === 'error'
              ? 'bg-red-700 text-white'
              : 'bg-[#0B2545] text-white'
          }`}
        >
          {toast.message}
        </div>
      )}
    </NavigationShell>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <PrecoCertoApp />
      </AuthProvider>
    </ErrorBoundary>
  );
}
