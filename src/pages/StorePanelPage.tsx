import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  CheckCircle2,
  History,
  Plus,
  Search,
  ShieldCheck,
  Store as StoreIcon,
  Tag,
  Upload,
} from 'lucide-react';
import { ProductImage } from '../components/ProductImage';
import { getCategoryById, PRODUCT_CATEGORIES } from '../data/categories';
import { getOfferConfirmationInfo } from '../lib/availability';
import {
  formatKwanza,
  formatUpdatedAt,
  getSoughtStatusLabel,
} from '../lib/formatters';
import { compressImageFile } from '../lib/media';
import { syncAvailabilityReminders } from '../services/availabilityAlertService';
import { listSoughtProducts } from '../services/soughtService';
import {
  fetchOwnedStore,
  listSoughtProductRequests,
  listStorePriceHistory,
  publishDirectStoreProduct,
  updateOwnedStoreProfile,
  updateStoreOffer,
} from '../services/storeService';
import type {
  AppRoute,
  AvailabilityStatus,
  OfferWithProduct,
  PriceHistoryEntry,
  ProductRequest,
  SoughtProduct,
  Store,
  UserNotification,
  UserProfile,
} from '../types/domain';

type StoreTab =
  | 'dashboard'
  | 'add'
  | 'products'
  | 'promotions'
  | 'confirm'
  | 'history'
  | 'requests'
  | 'settings'
  | 'notifications';

interface StorePanelPageProps {
  user: { uid: string; email: string | null } | null;
  profile: UserProfile | null;
  offers: OfferWithProduct[];
  notifications: UserNotification[];
  onRefreshCatalog: () => Promise<void>;
  onNavigate: (route: AppRoute) => void;
  onToast: (message: string, tone?: 'success' | 'error') => void;
}

const TAB_ITEMS: { id: StoreTab; label: string }[] = [
  { id: 'dashboard', label: 'Resumo' },
  { id: 'add', label: 'Adicionar' },
  { id: 'products', label: 'Produtos' },
  { id: 'promotions', label: 'Promoções' },
  { id: 'confirm', label: 'A confirmar' },
  { id: 'history', label: 'Histórico' },
  { id: 'requests', label: 'Procurados' },
  { id: 'settings', label: 'Dados da loja' },
  { id: 'notifications', label: 'Notificações' },
];

export const StorePanelPage: React.FC<StorePanelPageProps> = ({
  user,
  profile,
  offers,
  notifications,
  onRefreshCatalog,
  onNavigate,
  onToast,
}) => {
  const [tab, setTab] = useState<StoreTab>('dashboard');
  const [store, setStore] = useState<Store | null>(null);
  const [loadingStore, setLoadingStore] = useState(true);
  const [priceHistory, setPriceHistory] = useState<PriceHistoryEntry[]>([]);
  const [soughtProducts, setSoughtProducts] = useState<SoughtProduct[]>([]);
  const [requests, setRequests] = useState<ProductRequest[]>([]);
  const [filterText, setFilterText] = useState('');

  // Add product form
  const [pName, setPName] = useState('');
  const [pCat, setPCat] = useState(PRODUCT_CATEGORIES[0].id);
  const [pSub, setPSub] = useState('');
  const [pBrand, setPBrand] = useState('');
  const [pModel, setPModel] = useState('');
  const [pRef, setPRef] = useState('');
  const [pSize, setPSize] = useState('');
  const [pNormal, setPNormal] = useState('');
  const [pPromo, setPPromo] = useState('');
  const [pHasPromo, setPHasPromo] = useState(false);
  const [pPromoStart, setPPromoStart] = useState('');
  const [pPromoEnd, setPPromoEnd] = useState('');
  const [pAvail, setPAvail] = useState<AvailabilityStatus>('available');
  const [pImage, setPImage] = useState('');
  const [publishing, setPublishing] = useState(false);

  // Batch confirmation state
  const [selectedConfirmIds, setSelectedConfirmIds] = useState<string[]>([]);
  const [batchConfirming, setBatchConfirming] = useState(false);

  // Edit offer modal state
  const [editingOffer, setEditingOffer] = useState<OfferWithProduct | null>(null);
  const [editNormal, setEditNormal] = useState('');
  const [editPromo, setEditPromo] = useState('');
  const [editHasPromo, setEditHasPromo] = useState(false);
  const [editPromoStart, setEditPromoStart] = useState('');
  const [editPromoEnd, setEditPromoEnd] = useState('');
  const [editAvail, setEditAvail] = useState<AvailabilityStatus>('available');
  const [savingOffer, setSavingOffer] = useState(false);

  // Store settings form
  const [sAddress, setSAddress] = useState('');
  const [sNeigh, setSNeigh] = useState('');
  const [sPhone, setSPhone] = useState('');
  const [sHours, setSHours] = useState('');
  const [sDesc, setSDesc] = useState('');
  const [sCover, setSCover] = useState('');
  const [savingStore, setSavingStore] = useState(false);

  const loadPanelData = useCallback(async () => {
    if (!user) {
      setLoadingStore(false);
      return;
    }
    setLoadingStore(true);
    try {
      const owned = await fetchOwnedStore(user.uid, profile?.storeId);
      setStore(owned);
      if (owned) {
        setSAddress(owned.address || '');
        setSNeigh(owned.neighborhood || '');
        setSPhone(owned.phone || '');
        setSHours(owned.openingHours || '');
        setSDesc(owned.description || '');
        setSCover(owned.coverImageUrl || '');
      }
      const [hist, sought, reqs] = await Promise.all([
        listStorePriceHistory(user.uid).catch(() => []),
        listSoughtProducts(80).catch(() => []),
        listSoughtProductRequests().catch(() => []),
      ]);
      setPriceHistory(hist);
      setSoughtProducts(sought);
      setRequests(reqs);
    } finally {
      setLoadingStore(false);
    }
  }, [user, profile?.storeId]);

  useEffect(() => {
    void loadPanelData();
  }, [loadPanelData]);

  const myOffers = useMemo(() => {
    if (!store) return [];
    return offers.filter((item) => item.offer.storeId === store.id);
  }, [offers, store]);

  const filteredOffers = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    if (!q) return myOffers;
    return myOffers.filter(
      (i) =>
        (i.product?.name || '').toLowerCase().includes(q) ||
        (i.product?.brand || '').toLowerCase().includes(q) ||
        (i.product?.model || '').toLowerCase().includes(q)
    );
  }, [myOffers, filterText]);

  const promoOffers = useMemo(() => myOffers.filter((i) => i.offer.hasPromotion), [myOffers]);
  const confirmOffers = useMemo(
    () =>
      myOffers.filter((i) => {
        const info = getOfferConfirmationInfo(i.offer);
        return info.needsWarning25 || info.needsWarning30 || info.isExpired;
      }),
    [myOffers]
  );

  useEffect(() => {
    if (!user || !store || myOffers.length === 0) return;
    void syncAvailabilityReminders({
      userId: user.uid,
      offers: myOffers.map((item) => ({ offer: item.offer, productName: item.product?.name })),
      targetView: 'store_panel',
    });
  }, [user, store?.id, myOffers.length]);

  if (!user) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12 text-center">
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-8">
          <StoreIcon className="mx-auto h-8 w-8 text-[#1D4ED8]" />
          <h1 className="mt-3 font-display text-xl font-bold text-[#0B2545]">Painel da Loja</h1>
          <p className="mt-2 text-sm text-[#475569]">
            Inicie sessão com a conta Google vinculada à sua loja verificada.
          </p>
        </div>
      </div>
    );
  }

  if (loadingStore) {
    return (
      <div className="mx-auto max-w-6xl px-4 md:px-6 py-10 space-y-4">
        <div className="h-24 rounded-2xl border border-[#E2E8F0] bg-white animate-pulse" />
        <div className="h-64 rounded-2xl border border-[#E2E8F0] bg-white animate-pulse" />
      </div>
    );
  }

  if (!store || store.verificationStatus !== 'approved') {
    return (
      <div className="mx-auto max-w-3xl px-4 md:px-6 py-10 space-y-6">
        <button
          type="button"
          onClick={() => onNavigate({ view: 'profile' })}
          className="inline-flex min-h-[40px] items-center gap-1.5 text-sm font-medium text-[#475569] hover:text-[#0B2545]"
        >
          <ArrowLeft className="h-4 w-4" />
          Voltar ao perfil
        </button>
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-8 text-center">
          <StoreIcon className="mx-auto h-9 w-9 text-[#1D4ED8]" />
          <h1 className="mt-3 font-display text-xl font-bold text-[#0B2545]">
            {store?.verificationStatus === 'suspended'
              ? 'A sua loja encontra-se suspensa'
              : 'Ainda não tem uma loja verificada ativa'}
          </h1>
          <p className="mt-2 text-sm text-[#475569] max-w-md mx-auto">
            {store?.verificationStatus === 'suspended'
              ? 'Contacte a administração do PreçoCerto para esclarecer a situação do estabelecimento.'
              : 'Submeta a candidatura da sua loja física para verificação documental pela equipa PreçoCerto.'}
          </p>
          <button
            type="button"
            onClick={() => onNavigate({ view: 'store_apply' })}
            className="mt-5 min-h-[44px] rounded-xl bg-[#1D4ED8] px-6 text-sm font-semibold text-white hover:bg-[#1E40AF]"
          >
            Candidatar loja física
          </button>
        </div>
      </div>
    );
  }

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user.email) return;
    const normalVal = Number(pNormal);
    const promoVal = pHasPromo ? Number(pPromo) : undefined;
    if (!Number.isFinite(normalVal) || normalVal <= 0) {
      onToast('Indique um preço normal válido em Kwanzas.', 'error');
      return;
    }
    if (pHasPromo && (!promoVal || promoVal <= 0 || promoVal >= normalVal)) {
      onToast('O preço promocional deve ser inferior ao preço normal.', 'error');
      return;
    }

    setPublishing(true);
    try {
      await publishDirectStoreProduct({
        store,
        ownerUid: user.uid,
        ownerEmail: user.email,
        name: pName,
        categoryId: pCat,
        subcategory: pSub,
        brand: pBrand,
        model: pModel,
        referenceCode: pRef,
        sizeOrCapacity: pSize,
        imageUrl: pImage || undefined,
        normalPriceKz: normalVal,
        promoPriceKz: promoVal,
        hasPromotion: pHasPromo,
        promoStartAt: pHasPromo ? pPromoStart || undefined : undefined,
        promoEndAt: pHasPromo ? pPromoEnd || undefined : undefined,
        availabilityStatus: pAvail,
      });
      setPName('');
      setPSub('');
      setPBrand('');
      setPModel('');
      setPRef('');
      setPSize('');
      setPNormal('');
      setPPromo('');
      setPHasPromo(false);
      setPPromoStart('');
      setPPromoEnd('');
      setPImage('');
      await Promise.all([onRefreshCatalog(), loadPanelData()]);
      setTab('products');
      onToast('Produto publicado diretamente no catálogo!', 'success');
    } catch {
      onToast('Não foi possível publicar o produto. Verifique os dados.', 'error');
    } finally {
      setPublishing(false);
    }
  };

  const openEditOffer = (item: OfferWithProduct) => {
    setEditingOffer(item);
    setEditNormal(String(item.offer.normalPriceKz));
    setEditHasPromo(item.offer.hasPromotion);
    setEditPromo(item.offer.promoPriceKz ? String(item.offer.promoPriceKz) : '');
    setEditPromoStart(item.offer.promoStartAt || '');
    setEditPromoEnd(item.offer.promoEndAt || '');
    setEditAvail(item.offer.availabilityStatus);
  };

  const handleSaveOfferEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingOffer || !user.email) return;
    const normalVal = Number(editNormal);
    const promoVal = editHasPromo ? Number(editPromo) : undefined;
    if (!Number.isFinite(normalVal) || normalVal <= 0) {
      onToast('Indique um preço válido em Kwanzas.', 'error');
      return;
    }
    if (editHasPromo && (!promoVal || promoVal <= 0 || promoVal >= normalVal)) {
      onToast('O preço promocional deve ser menor que o preço normal.', 'error');
      return;
    }
    setSavingOffer(true);
    try {
      await updateStoreOffer({
        offer: editingOffer.offer,
        productName: editingOffer.product?.name,
        ownerUid: user.uid,
        ownerEmail: user.email,
        normalPriceKz: normalVal,
        promoPriceKz: promoVal,
        hasPromotion: editHasPromo,
        promoStartAt: editHasPromo ? editPromoStart || undefined : undefined,
        promoEndAt: editHasPromo ? editPromoEnd || undefined : undefined,
        availabilityStatus: editAvail,
        status: 'active',
      });
      setEditingOffer(null);
      await Promise.all([onRefreshCatalog(), loadPanelData()]);
      onToast('Preço e disponibilidade atualizados.', 'success');
    } catch {
      onToast('Não foi possível atualizar a oferta.', 'error');
    } finally {
      setSavingOffer(false);
    }
  };

  const handleQuickConfirm = async (item: OfferWithProduct) => {
    if (!user.email) return;
    try {
      await updateStoreOffer({
        offer: item.offer,
        productName: item.product?.name,
        ownerUid: user.uid,
        ownerEmail: user.email,
        normalPriceKz: item.offer.normalPriceKz,
        promoPriceKz: item.offer.promoPriceKz,
        hasPromotion: item.offer.hasPromotion,
        promoStartAt: item.offer.promoStartAt,
        promoEndAt: item.offer.promoEndAt,
        availabilityStatus: item.offer.availabilityStatus,
        status: 'active',
        note: 'Confirmação de disponibilidade de 30 dias',
      });
      setSelectedConfirmIds((prev) => prev.filter((id) => id !== item.offer.id));
      await onRefreshCatalog();
      onToast('Disponibilidade confirmada por mais 30 dias.', 'success');
    } catch {
      onToast('Não foi possível confirmar a disponibilidade.', 'error');
    }
  };

  const handleBatchConfirm = async (itemsToConfirm: OfferWithProduct[]) => {
    if (!user.email || itemsToConfirm.length === 0) return;
    setBatchConfirming(true);
    try {
      for (const item of itemsToConfirm) {
        await updateStoreOffer({
          offer: item.offer,
          productName: item.product?.name,
          ownerUid: user.uid,
          ownerEmail: user.email,
          normalPriceKz: item.offer.normalPriceKz,
          promoPriceKz: item.offer.promoPriceKz,
          hasPromotion: item.offer.hasPromotion,
          promoStartAt: item.offer.promoStartAt,
          promoEndAt: item.offer.promoEndAt,
          availabilityStatus: item.offer.availabilityStatus === 'out_of_stock' ? 'out_of_stock' : 'available',
          status: 'active',
          note: 'Confirmação em lote (ciclo de 30 dias)',
        });
      }
      setSelectedConfirmIds([]);
      await Promise.all([onRefreshCatalog(), loadPanelData()]);
      onToast(`${itemsToConfirm.length} produto(s) confirmados por mais 30 dias.`, 'success');
    } catch {
      onToast('Erro ao confirmar parte dos produtos selecionados.', 'error');
    } finally {
      setBatchConfirming(false);
    }
  };

  const handleSaveStoreSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user.email) return;
    setSavingStore(true);
    try {
      await updateOwnedStoreProfile(store.id, user.uid, user.email, {
        address: sAddress,
        neighborhood: sNeigh,
        phone: sPhone,
        openingHours: sHours,
        description: sDesc,
        coverImageUrl: sCover || undefined,
      });
      await Promise.all([onRefreshCatalog(), loadPanelData()]);
      onToast('Dados da loja atualizados.', 'success');
    } catch {
      onToast('Não foi possível guardar os dados da loja.', 'error');
    } finally {
      setSavingStore(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 md:px-6 py-6 md:py-10 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#047857]">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            Loja verificada · Publicação direta
          </div>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-[#0B2545]">
            {store.name}
          </h1>
          <p className="mt-0.5 text-sm text-[#475569]">
            {store.municipality}, {store.province} · {store.address}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onNavigate({ view: 'store', storeId: store.id })}
            className="min-h-[42px] rounded-xl border border-[#CBD5E1] bg-white px-4 text-xs font-semibold text-[#0B2545] hover:bg-[#F1F5F9]"
          >
            Ver página pública
          </button>
          <button
            type="button"
            onClick={() => setTab('add')}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#1D4ED8] px-4 text-xs font-semibold text-white hover:bg-[#1E40AF]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Adicionar produto
          </button>
        </div>
      </div>

      {/* Horizontal scrollable tab bar */}
      <nav className="flex gap-1 overflow-x-auto scrollbar-none border-b border-[#E2E8F0] pb-px" aria-label="Secções do painel da loja">
        {TAB_ITEMS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`relative min-h-[42px] px-3.5 text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
              tab === t.id
                ? 'text-[#0B2545] after:absolute after:inset-x-0 after:bottom-0 after:h-[2px] after:bg-[#1D4ED8]'
                : 'text-[#64748B] hover:text-[#0B2545]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </nav>

      {/* Dashboard */}
      {tab === 'dashboard' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5">
              <p className="text-xs text-[#64748B]">Produtos ativos</p>
              <p className="mt-1 font-display text-2xl font-bold text-[#0B2545] tabular-nums">
                {myOffers.length}
              </p>
            </div>
            <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5">
              <p className="text-xs text-[#64748B]">Promoções ativas</p>
              <p className="mt-1 font-display text-2xl font-bold text-[#047857] tabular-nums">
                {promoOffers.length}
              </p>
            </div>
            <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5">
              <p className="text-xs text-[#64748B]">A confirmar (30 dias)</p>
              <p className="mt-1 font-display text-2xl font-bold text-amber-700 tabular-nums">
                {confirmOffers.length}
              </p>
            </div>
            <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5">
              <p className="text-xs text-[#64748B]">Produtos procurados</p>
              <p className="mt-1 font-display text-2xl font-bold text-[#1D4ED8] tabular-nums">
                {requests.length}
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-6">
            <h2 className="font-display text-base font-bold text-[#0B2545]">
              Gestão rápida da loja verificada
            </h2>
            <p className="mt-1 text-sm text-[#475569] leading-relaxed">
              Todas as publicações feitas aqui ficam imediatamente disponíveis para os consumidores
              com o selo de verificação do PreçoCerto. O histórico de alterações de preços é
              mantido automaticamente e não pode ser apagado.
            </p>
          </div>
        </div>
      )}

      {/* Direct Add Product */}
      {tab === 'add' && (
        <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5 md:p-8">
          <h2 className="font-display text-lg font-bold text-[#0B2545]">
            Adicionar produto (publicação direta)
          </h2>
          <p className="mt-1 text-xs text-[#64748B]">
            Associado automaticamente a <strong>{store.name}</strong> ({store.municipality},{' '}
            {store.province}). Sem necessidade de repetir os dados da loja.
          </p>

          <form onSubmit={handlePublish} className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label htmlFor="sp-name" className="block text-sm font-medium text-[#0B2545]">
                Nome do produto *
              </label>
              <input
                id="sp-name"
                type="text"
                required
                maxLength={160}
                value={pName}
                onChange={(e) => setPName(e.target.value)}
                placeholder="Ex.: Samsung Galaxy A15 128 GB"
                className="mt-1.5 w-full min-h-[44px] rounded-xl border border-[#CBD5E1] px-3.5 text-sm"
              />
            </div>

            <div>
              <label htmlFor="sp-cat" className="block text-sm font-medium text-[#0B2545]">
                Categoria *
              </label>
              <select
                id="sp-cat"
                value={pCat}
                onChange={(e) => setPCat(e.target.value)}
                className="mt-1.5 w-full min-h-[44px] rounded-xl border border-[#CBD5E1] bg-white px-3.5 text-sm"
              >
                {PRODUCT_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="sp-sub" className="block text-sm font-medium text-[#0B2545]">
                Subcategoria
              </label>
              <input
                id="sp-sub"
                type="text"
                maxLength={80}
                value={pSub}
                onChange={(e) => setPSub(e.target.value)}
                className="mt-1.5 w-full min-h-[44px] rounded-xl border border-[#CBD5E1] px-3.5 text-sm"
              />
            </div>

            <div>
              <label htmlFor="sp-brand" className="block text-sm font-medium text-[#0B2545]">
                Marca *
              </label>
              <input
                id="sp-brand"
                type="text"
                required
                maxLength={80}
                value={pBrand}
                onChange={(e) => setPBrand(e.target.value)}
                className="mt-1.5 w-full min-h-[44px] rounded-xl border border-[#CBD5E1] px-3.5 text-sm"
              />
            </div>

            <div>
              <label htmlFor="sp-model" className="block text-sm font-medium text-[#0B2545]">
                Modelo *
              </label>
              <input
                id="sp-model"
                type="text"
                required
                maxLength={80}
                value={pModel}
                onChange={(e) => setPModel(e.target.value)}
                className="mt-1.5 w-full min-h-[44px] rounded-xl border border-[#CBD5E1] px-3.5 text-sm"
              />
            </div>

            <div>
              <label htmlFor="sp-size" className="block text-sm font-medium text-[#0B2545]">
                Peso, tamanho ou capacidade
              </label>
              <input
                id="sp-size"
                type="text"
                maxLength={80}
                value={pSize}
                onChange={(e) => setPSize(e.target.value)}
                placeholder="Ex.: 128 GB, 25 kg, 125 cc"
                className="mt-1.5 w-full min-h-[44px] rounded-xl border border-[#CBD5E1] px-3.5 text-sm"
              />
            </div>

            <div>
              <label htmlFor="sp-ref" className="block text-sm font-medium text-[#0B2545]">
                Referência técnica
              </label>
              <input
                id="sp-ref"
                type="text"
                maxLength={80}
                value={pRef}
                onChange={(e) => setPRef(e.target.value)}
                className="mt-1.5 w-full min-h-[44px] rounded-xl border border-[#CBD5E1] px-3.5 text-sm"
              />
            </div>

            <div>
              <label htmlFor="sp-price" className="block text-sm font-medium text-[#0B2545]">
                Preço normal (Kz) *
              </label>
              <input
                id="sp-price"
                type="number"
                min={1}
                required
                value={pNormal}
                onChange={(e) => setPNormal(e.target.value)}
                className="mt-1.5 w-full min-h-[44px] rounded-xl border border-[#CBD5E1] px-3.5 text-sm tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="sp-avail" className="block text-sm font-medium text-[#0B2545]">
                Disponibilidade
              </label>
              <select
                id="sp-avail"
                value={pAvail}
                onChange={(e) => setPAvail(e.target.value as AvailabilityStatus)}
                className="mt-1.5 w-full min-h-[44px] rounded-xl border border-[#CBD5E1] bg-white px-3.5 text-sm"
              >
                <option value="available">Disponível na loja</option>
                <option value="low_stock">Stock limitado</option>
                <option value="out_of_stock">Esgotado</option>
              </select>
            </div>

            <div className="sm:col-span-2 space-y-3">
              <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-[#0B2545]">
                <input
                  type="checkbox"
                  checked={pHasPromo}
                  onChange={(e) => setPHasPromo(e.target.checked)}
                  className="h-4 w-4 accent-[#059669]"
                />
                Aplicar preço promocional
              </label>

              {pHasPromo && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
                  <div>
                    <label className="block text-xs font-medium text-[#475569] mb-1">
                      Preço promocional (Kz) *
                    </label>
                    <input
                      type="number"
                      min={1}
                      required
                      value={pPromo}
                      onChange={(e) => setPPromo(e.target.value)}
                      placeholder="Ex.: 15000"
                      className="min-h-[42px] w-full rounded-xl border border-[#CBD5E1] bg-white px-3 text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#475569] mb-1">
                      Início (opcional)
                    </label>
                    <input
                      type="date"
                      value={pPromoStart}
                      onChange={(e) => setPPromoStart(e.target.value)}
                      className="min-h-[42px] w-full rounded-xl border border-[#CBD5E1] bg-white px-3 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#475569] mb-1">
                      Fim / expiração (opcional)
                    </label>
                    <input
                      type="date"
                      value={pPromoEnd}
                      onChange={(e) => setPPromoEnd(e.target.value)}
                      className="min-h-[42px] w-full rounded-xl border border-[#CBD5E1] bg-white px-3 text-sm"
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="sm:col-span-2">
              <label className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-4 text-xs font-semibold text-[#0B2545] hover:bg-[#F1F5F9]">
                <Upload className="h-4 w-4 text-[#1D4ED8]" aria-hidden="true" />
                {pImage ? 'Fotografia carregada (alterar)' : 'Carregar fotografia do produto (opcional)'}
                <input
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    try {
                      const compressed = await compressImageFile(file, 800, 0.65, 220_000);
                      setPImage(compressed.dataUrl);
                      onToast('Fotografia pronta para publicação.', 'success');
                    } catch (err) {
                      onToast(err instanceof Error ? err.message : 'Erro na imagem.', 'error');
                    }
                  }}
                />
              </label>
            </div>

            <div className="sm:col-span-2 flex justify-end pt-2">
              <button
                type="submit"
                disabled={publishing}
                className="min-h-[48px] rounded-xl bg-[#059669] px-6 text-sm font-semibold text-white hover:bg-[#047857] disabled:opacity-60"
              >
                {publishing ? 'A publicar...' : 'Publicar no catálogo'}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Products & Promotions */}
      {(tab === 'products' || tab === 'promotions' || tab === 'confirm') && (
        <section className="space-y-4">
          {tab === 'products' && (
            <div className="relative max-w-md">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
              <input
                type="search"
                value={filterText}
                onChange={(e) => setFilterText(e.target.value)}
                placeholder="Filtrar os meus produtos..."
                className="w-full min-h-[44px] rounded-xl border border-[#CBD5E1] bg-white pl-10 pr-4 text-sm"
              />
            </div>
          )}

          {(() => {
            const list =
              tab === 'promotions'
                ? promoOffers
                : tab === 'confirm'
                  ? confirmOffers
                  : filteredOffers;

            if (list.length === 0) {
              return (
                <div className="rounded-2xl border border-[#E2E8F0] bg-white p-8 text-center text-sm text-[#475569]">
                  {tab === 'promotions'
                    ? 'Sem promoções ativas nesta loja.'
                    : tab === 'confirm'
                      ? 'Todos os produtos estão dentro da validade de 30 dias.'
                      : 'Ainda não publicou produtos neste catálogo.'}
                </div>
              );
            }

            const selectedItems = list.filter((i) => selectedConfirmIds.includes(i.offer.id));

            return (
              <div className="space-y-3">
                {tab === 'confirm' && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3">
                    <label className="inline-flex items-center gap-2 text-xs font-medium text-[#0B2545] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={list.length > 0 && selectedItems.length === list.length}
                        onChange={(e) =>
                          setSelectedConfirmIds(e.target.checked ? list.map((i) => i.offer.id) : [])
                        }
                        className="h-4 w-4 accent-[#059669]"
                      />
                      Selecionar todos ({list.length})
                    </label>
                    <button
                      type="button"
                      disabled={selectedItems.length === 0 || batchConfirming}
                      onClick={() => void handleBatchConfirm(selectedItems)}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#059669] px-4 text-xs font-semibold text-white hover:bg-[#047857] disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {batchConfirming
                        ? 'A confirmar...'
                        : `Confirmar selecionados (${selectedItems.length})`}
                    </button>
                  </div>
                )}

                <div className="divide-y divide-[#E2E8F0] rounded-2xl border border-[#E2E8F0] bg-white overflow-hidden">
                  {list.map((item) => {
                    const confirmInfo = getOfferConfirmationInfo(item.offer);
                    const isChecked = selectedConfirmIds.includes(item.offer.id);
                    return (
                      <div
                        key={item.offer.id}
                        className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
                      >
                        <div className="flex items-start gap-3 min-w-0">
                          {tab === 'confirm' && (
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={(e) =>
                                setSelectedConfirmIds((prev) =>
                                  e.target.checked
                                    ? [...prev, item.offer.id]
                                    : prev.filter((id) => id !== item.offer.id)
                                )
                              }
                              aria-label={`Selecionar ${item.product?.name || 'produto'}`}
                              className="mt-1 h-4 w-4 accent-[#059669] shrink-0"
                            />
                          )}
                          <div className="min-w-0 space-y-1">
                            <h3 className="font-display text-sm sm:text-base font-semibold text-[#0B2545] truncate">
                              {item.product?.name || 'Produto'}
                            </h3>
                            <p className="text-xs text-[#64748B]">
                              {item.product?.brand} · {item.product?.model} ·{' '}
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
                              </span>{' '}
                              · Atualizado em{' '}
                              {formatUpdatedAt(item.offer.updatedAt || item.offer.lastConfirmedAt)}
                            </p>
                            {item.offer.hasPromotion && (item.offer.promoStartAt || item.offer.promoEndAt) && (
                              <p className="text-[11px] text-[#475569]">
                                Promoção: {item.offer.promoStartAt || 'imediato'} até{' '}
                                {item.offer.promoEndAt || 'sem fim definido'}
                                {item.promoExpired ? ' (expirada — voltou ao preço normal)' : ''}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-3 shrink-0">
                          <div className="text-left sm:text-right mr-2">
                            <p className="font-display text-base font-bold text-[#047857] tabular-nums">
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
                            onClick={() => void handleQuickConfirm(item)}
                            className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-emerald-200 bg-[#ECFDF5] px-3 text-xs font-semibold text-[#047857] hover:bg-emerald-100"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Confirmar
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditOffer(item)}
                            className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-[#CBD5E1] bg-white px-3 text-xs font-semibold text-[#0B2545] hover:bg-[#F1F5F9]"
                          >
                            <Tag className="h-3.5 w-3.5" />
                            Gerir preço
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })()}
        </section>
      )}

      {/* Price History (Immutable) */}
      {tab === 'history' && (
        <section className="space-y-3">
          <div className="flex items-center gap-2 text-sm text-[#475569]">
            <History className="h-4 w-4 text-[#1D4ED8]" />
            Registo imutável de alterações de preço (não pode ser apagado).
          </div>
          {priceHistory.length === 0 ? (
            <div className="rounded-2xl border border-[#E2E8F0] bg-white p-8 text-center text-sm text-[#475569]">
              Ainda não existem alterações de preço registadas.
            </div>
          ) : (
            <div className="divide-y divide-[#E2E8F0] rounded-2xl border border-[#E2E8F0] bg-white overflow-hidden">
              {priceHistory.map((h) => (
                <div key={h.id} className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-sm">
                  <div>
                    <p className="font-semibold text-[#0B2545]">{h.productName || h.productId}</p>
                    <p className="text-xs text-[#64748B]">
                      {h.note || 'Atualização de preço'} · {formatUpdatedAt(h.createdAt)}
                    </p>
                  </div>
                  <div className="text-xs sm:text-sm font-semibold tabular-nums text-[#0B2545]">
                    {h.previousPriceKz ? `${formatKwanza(h.previousPriceKz)} → ` : ''}
                    <span className="text-[#047857]">{formatKwanza(h.newPriceKz)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Sought Products (Smart-grouped demand + Create from search) */}
      {tab === 'requests' && (
        <section className="space-y-4">
          <div>
            <h2 className="font-display text-lg font-bold text-[#0B2545]">
              Produtos procurados por consumidores
            </h2>
            <p className="mt-1 text-sm text-[#475569]">
              Pesquisas sem resultados agrupadas automaticamente. Clique em "Criar este produto"
              para publicar diretamente a sua oferta e avisar os interessados (várias lojas podem
              responder à mesma procura).
            </p>
          </div>

          {soughtProducts.length === 0 && requests.length === 0 ? (
            <div className="rounded-2xl border border-[#E2E8F0] bg-white p-8 text-center text-sm text-[#475569]">
              Ainda sem procuras registadas por consumidores.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {soughtProducts.map((sp) => {
                const st = getSoughtStatusLabel(sp.status);
                const cat = getCategoryById(sp.categoryId);
                return (
                  <article
                    key={sp.id}
                    className="rounded-2xl border border-[#E2E8F0] bg-white p-4 flex flex-col gap-3"
                  >
                    <div className="flex gap-3">
                      {sp.referenceImageUrl && (
                        <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-[#E2E8F0] bg-[#F1F5F9]">
                          <ProductImage
                            src={sp.referenceImageUrl}
                            alt={sp.displayName}
                            fallbackLabel={sp.displayName}
                            className="h-full w-full object-cover"
                          />
                        </div>
                      )}
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3 className="font-display text-sm sm:text-base font-bold text-[#0B2545] truncate">
                            {sp.displayName}
                          </h3>
                          <span className={`text-[11px] font-semibold whitespace-nowrap ${st.tone}`}>
                            {st.label}
                          </span>
                        </div>
                        <p className="text-xs text-[#475569]">
                          {cat?.shortName || 'Categoria por definir'}
                          {sp.brand ? ` · ${sp.brand}` : ''}
                          {sp.characteristics ? ` · ${sp.characteristics}` : ''}
                        </p>
                        <p className="text-xs text-[#64748B]">
                          Local: {sp.municipality ? `${sp.municipality}, ` : ''}
                          {sp.province || 'Toda Angola'} ·{' '}
                          <strong className="text-[#0B2545] tabular-nums">{sp.searchCount}</strong>{' '}
                          {sp.searchCount === 1 ? 'pesquisa' : 'pesquisas'} · Último interesse:{' '}
                          {formatUpdatedAt(sp.lastInterestAt)}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-3 border-t border-[#F1F5F9] pt-3">
                      <span className="text-[11px] text-[#64748B]">
                        {sp.matchedPriceKz
                          ? `1ª oferta: ${formatKwanza(sp.matchedPriceKz)}`
                          : 'Ainda sem ofertas'}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setPName(sp.displayName);
                          if (sp.categoryId) setPCat(sp.categoryId);
                          setPBrand(sp.brand || '');
                          setPModel(sp.model || sp.displayName);
                          setPSize(sp.sizeOrCapacity || '');
                          setPRef('');
                          setPAvail('available');
                          setTab('add');
                          onToast('Dados preenchidos a partir da procura. Complete o preço e publique.', 'success');
                        }}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-3.5 text-xs font-semibold text-white hover:bg-[#1E40AF] whitespace-nowrap"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        Criar este produto
                      </button>
                    </div>
                  </article>
                );
              })}

              {requests.map((r) => (
                <article
                  key={`legacy-${r.id}`}
                  className="rounded-2xl border border-[#E2E8F0] bg-white p-4 flex flex-col justify-between gap-3"
                >
                  <div>
                    <p className="font-display text-sm font-semibold text-[#0B2545]">{r.title}</p>
                    <p className="mt-0.5 text-xs text-[#64748B]">
                      Pedido manual · {r.brand ? `${r.brand} · ` : ''}
                      {r.model ? `${r.model} · ` : ''}
                      {r.province || 'Angola'} · {formatUpdatedAt(r.createdAt)}
                    </p>
                  </div>
                  <div className="flex justify-end border-t border-[#F1F5F9] pt-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        setPName(r.title);
                        if (r.categoryId) setPCat(r.categoryId);
                        setPBrand(r.brand || '');
                        setPModel(r.model || r.title);
                        setPAvail('available');
                        setTab('add');
                      }}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-[#0B2545] px-3 text-xs font-semibold text-white hover:bg-[#13355E]"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      Criar este produto
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Store Settings */}
      {tab === 'settings' && (
        <section className="rounded-2xl border border-[#E2E8F0] bg-white p-6">
          <h2 className="font-display text-lg font-bold text-[#0B2545]">Dados públicos da loja</h2>
          <form onSubmit={handleSaveStoreSettings} className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label htmlFor="st-addr" className="block text-sm font-medium text-[#0B2545]">
                Endereço físico *
              </label>
              <input
                id="st-addr"
                type="text"
                required
                value={sAddress}
                onChange={(e) => setSAddress(e.target.value)}
                className="mt-1.5 w-full min-h-[44px] rounded-xl border border-[#CBD5E1] px-3.5 text-sm"
              />
            </div>
            <div>
              <label htmlFor="st-neigh" className="block text-sm font-medium text-[#0B2545]">
                Bairro
              </label>
              <input
                id="st-neigh"
                type="text"
                value={sNeigh}
                onChange={(e) => setSNeigh(e.target.value)}
                className="mt-1.5 w-full min-h-[44px] rounded-xl border border-[#CBD5E1] px-3.5 text-sm"
              />
            </div>
            <div>
              <label htmlFor="st-phone" className="block text-sm font-medium text-[#0B2545]">
                Telefone
              </label>
              <input
                id="st-phone"
                type="tel"
                value={sPhone}
                onChange={(e) => setSPhone(e.target.value)}
                className="mt-1.5 w-full min-h-[44px] rounded-xl border border-[#CBD5E1] px-3.5 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="st-hours" className="block text-sm font-medium text-[#0B2545]">
                Horário
              </label>
              <input
                id="st-hours"
                type="text"
                value={sHours}
                onChange={(e) => setSHours(e.target.value)}
                className="mt-1.5 w-full min-h-[44px] rounded-xl border border-[#CBD5E1] px-3.5 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="st-desc" className="block text-sm font-medium text-[#0B2545]">
                Descrição
              </label>
              <textarea
                id="st-desc"
                rows={3}
                value={sDesc}
                onChange={(e) => setSDesc(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm"
              />
            </div>
            <div className="sm:col-span-2 flex justify-end">
              <button
                type="submit"
                disabled={savingStore}
                className="min-h-[44px] rounded-xl bg-[#0B2545] px-6 text-sm font-semibold text-white hover:bg-[#13355E] disabled:opacity-60"
              >
                {savingStore ? 'A guardar...' : 'Guardar dados da loja'}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Notifications */}
      {tab === 'notifications' && (
        <section className="space-y-3">
          {notifications.length === 0 ? (
            <div className="rounded-2xl border border-[#E2E8F0] bg-white p-8 text-center text-sm text-[#475569]">
              <Bell className="mx-auto h-6 w-6 text-[#94A3B8] mb-2" />
              Sem notificações de momento.
            </div>
          ) : (
            <div className="divide-y divide-[#E2E8F0] rounded-2xl border border-[#E2E8F0] bg-white overflow-hidden">
              {notifications.map((n) => (
                <div key={n.id} className="p-4">
                  <p className="font-semibold text-sm text-[#0B2545]">{n.title}</p>
                  <p className="mt-0.5 text-sm text-[#475569]">{n.body}</p>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Edit Offer Modal */}
      {editingOffer && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#07192F]/40 p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveOfferEdit}
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-white border border-[#E2E8F0] p-6 space-y-4 animate-rise"
          >
            <h3 className="font-display text-lg font-bold text-[#0B2545]">
              Gerir preço e promoção
            </h3>
            <p className="text-xs text-[#64748B]">{editingOffer.product?.name}</p>

            <div>
              <label className="block text-sm font-medium text-[#0B2545]">Preço normal (Kz)</label>
              <input
                type="number"
                min={1}
                required
                value={editNormal}
                onChange={(e) => setEditNormal(e.target.value)}
                className="mt-1 w-full min-h-[44px] rounded-xl border border-[#CBD5E1] px-3.5 text-sm tabular-nums"
              />
            </div>

            <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-[#0B2545]">
              <input
                type="checkbox"
                checked={editHasPromo}
                onChange={(e) => setEditHasPromo(e.target.checked)}
                className="h-4 w-4 accent-[#059669]"
              />
              Em promoção
            </label>

            {editHasPromo && (
              <div className="space-y-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                <div>
                  <label className="block text-xs font-medium text-[#475569] mb-1">
                    Preço promocional (Kz)
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={editPromo}
                    onChange={(e) => setEditPromo(e.target.value)}
                    placeholder="Preço promocional (Kz)"
                    className="w-full min-h-[42px] rounded-xl border border-[#CBD5E1] bg-white px-3.5 text-sm tabular-nums"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-medium text-[#475569] mb-1">Início</label>
                    <input
                      type="date"
                      value={editPromoStart}
                      onChange={(e) => setEditPromoStart(e.target.value)}
                      className="w-full min-h-[40px] rounded-xl border border-[#CBD5E1] bg-white px-2.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#475569] mb-1">Fim</label>
                    <input
                      type="date"
                      value={editPromoEnd}
                      onChange={(e) => setEditPromoEnd(e.target.value)}
                      className="w-full min-h-[40px] rounded-xl border border-[#CBD5E1] bg-white px-2.5 text-xs"
                    />
                  </div>
                </div>
              </div>
            )}

            <div>
              <label className="block text-sm font-medium text-[#0B2545]">Disponibilidade</label>
              <select
                value={editAvail}
                onChange={(e) => setEditAvail(e.target.value as AvailabilityStatus)}
                className="mt-1 w-full min-h-[44px] rounded-xl border border-[#CBD5E1] bg-white px-3.5 text-sm"
              >
                <option value="available">Disponível na loja</option>
                <option value="low_stock">Stock limitado</option>
                <option value="out_of_stock">Esgotado</option>
              </select>
            </div>

            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => setEditingOffer(null)}
                className="min-h-[44px] rounded-xl border border-[#CBD5E1] px-4 text-sm font-semibold text-[#475569]"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingOffer}
                className="flex-1 min-h-[44px] rounded-xl bg-[#1D4ED8] text-sm font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-60"
              >
                {savingOffer ? 'A guardar...' : 'Guardar alteração'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
