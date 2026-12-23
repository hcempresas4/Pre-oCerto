import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Building2,
  CalendarClock,
  CheckCircle2,
  Edit3,
  Lock,
  PlusCircle,
  RefreshCw,
  ShieldCheck,
  Tag,
  X,
} from 'lucide-react';
import { CategoryPicker } from '../components/CategoryPicker';
import { ProductImage } from '../components/ProductImage';
import { getOfferConfirmationInfo } from '../lib/availability';
import { formatKwanza } from '../lib/formatters';
import { compressImageFile } from '../lib/media';
import { isAdminAccount } from '../services/authService';
import { syncAvailabilityReminders } from '../services/availabilityAlertService';
import {
  buildMarketLocationSummary,
  confirmMarketOfferAvailability,
  fetchMyMarketCollaboratorAuth,
  publishMarketProductDirect,
  updateMarketOfferDetails,
} from '../services/marketService';
import type {
  AppRoute,
  AvailabilityStatus,
  CategoryDefinition,
  MarketCollaboratorAuth,
  OfferWithProduct,
  SpecificMarket,
  UserProfile,
} from '../types/domain';

interface MarketCollaboratorPanelPageProps {
  user: { uid: string; email: string | null; emailVerified?: boolean; displayName: string | null } | null;
  profile: UserProfile | null;
  markets: SpecificMarket[];
  categories: CategoryDefinition[];
  offers: OfferWithProduct[];
  initialMarketId?: string;
  onRefreshCatalog: () => Promise<void>;
  onNavigate: (route: AppRoute) => void;
  onToast: (message: string, tone?: 'success' | 'error') => void;
}

type PanelTab = 'publish' | 'mine' | 'confirmations';

export const MarketCollaboratorPanelPage: React.FC<MarketCollaboratorPanelPageProps> = ({
  user,
  profile,
  markets,
  categories,
  offers,
  initialMarketId,
  onRefreshCatalog,
  onNavigate,
  onToast,
}) => {
  const isAdmin = isAdminAccount(user, profile);
  const [collabAuth, setCollabAuth] = useState<MarketCollaboratorAuth | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [tab, setTab] = useState<PanelTab>('publish');
  const [busy, setBusy] = useState(false);

  // Publish form state
  const [selectedMarketId, setSelectedMarketId] = useState(initialMarketId || '');
  const [productName, setProductName] = useState('');
  const [categoryId, setCategoryId] = useState(categories[0]?.id || 'alimentacao');
  const [subcategory, setSubcategory] = useState('');
  const [subSubcategory, setSubSubcategory] = useState('');
  const [brand, setBrand] = useState('');
  const [model, setModel] = useState('');
  const [sizeOrCapacity, setSizeOrCapacity] = useState('');
  const [referenceCode, setReferenceCode] = useState('');
  const [normalPriceKz, setNormalPriceKz] = useState('');
  const [hasPromotion, setHasPromotion] = useState(false);
  const [promoPriceKz, setPromoPriceKz] = useState('');
  const [promoStartAt, setPromoStartAt] = useState('');
  const [promoEndAt, setPromoEndAt] = useState('');
  const [availabilityStatus, setAvailabilityStatus] = useState<AvailabilityStatus>('available');
  const [storePhone, setStorePhone] = useState('');
  const [imageDataUrl, setImageDataUrl] = useState<string | undefined>();

  // Optional internal location fields
  const [internalStoreName, setInternalStoreName] = useState('');
  const [spaceNumber, setSpaceNumber] = useState('');
  const [block, setBlock] = useState('');
  const [floor, setFloor] = useState('');
  const [corridor, setCorridor] = useState('');
  const [section, setSection] = useState('');
  const [internalReference, setInternalReference] = useState('');

  // Quick edit modal state
  const [editingItem, setEditingItem] = useState<OfferWithProduct | null>(null);
  const [editPrice, setEditPrice] = useState('');
  const [editPromo, setEditPromo] = useState(false);
  const [editPromoPrice, setEditPromoPrice] = useState('');
  const [editAvail, setEditAvail] = useState<AvailabilityStatus>('available');
  const [editInternalStore, setEditInternalStore] = useState('');
  const [editSpace, setEditSpace] = useState('');
  const [editBlock, setEditBlock] = useState('');
  const [editFloor, setEditFloor] = useState('');
  const [editCorridor, setEditCorridor] = useState('');
  const [editSection, setEditSection] = useState('');
  const [editRef, setEditRef] = useState('');

  const loadCollabAuth = useCallback(async () => {
    setAuthLoading(true);
    try {
      if (profile?.marketCollaboratorAuthId) {
        const docData = await fetchMyMarketCollaboratorAuth(profile.marketCollaboratorAuthId);
        setCollabAuth(docData);
      } else {
        setCollabAuth(null);
      }
    } finally {
      setAuthLoading(false);
    }
  }, [profile?.marketCollaboratorAuthId]);

  useEffect(() => {
    void loadCollabAuth();
  }, [loadCollabAuth]);

  const allowedMarkets = useMemo(() => {
    if (isAdmin) return markets;
    if (!collabAuth || collabAuth.status !== 'active') return [];
    const allowedSet = new Set(collabAuth.assignedMarketIds);
    return markets.filter((m) => allowedSet.has(m.id));
  }, [isAdmin, collabAuth, markets]);

  useEffect(() => {
    if (allowedMarkets.length > 0 && !allowedMarkets.some((m) => m.id === selectedMarketId)) {
      setSelectedMarketId(allowedMarkets[0].id);
    }
  }, [allowedMarkets, selectedMarketId]);

  const myMarketOffers = useMemo(() => {
    if (!user) return [];
    return offers.filter((entry) => {
      if (entry.offer.publicationOrigin !== 'specific_market') return false;
      if (isAdmin) return true;
      return entry.offer.createdBy === user.uid;
    });
  }, [offers, user, isAdmin]);

  const offersNeedingAttention = useMemo(() => {
    const now = new Date();
    return myMarketOffers.filter((entry) => {
      const info = getOfferConfirmationInfo(entry.offer, now);
      return info.needsWarning25 || info.needsWarning30 || info.isExpired || entry.offer.availabilityStatus === 'needs_confirmation';
    });
  }, [myMarketOffers]);

  useEffect(() => {
    if (!user || myMarketOffers.length === 0) return;
    void syncAvailabilityReminders({
      userId: user.uid,
      offers: myMarketOffers.map((e) => ({ offer: e.offer, productName: e.product?.name })),
      targetView: 'market_panel',
    });
  }, [user, myMarketOffers]);

  const handleImagePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const prepared = await compressImageFile(file);
      setImageDataUrl(prepared.dataUrl);
    } catch {
      onToast('Não foi possível processar a imagem. Utilize JPG ou PNG até 5 MB.', 'error');
    }
  };

  const resetPublishForm = () => {
    setProductName('');
    setBrand('');
    setModel('');
    setSizeOrCapacity('');
    setReferenceCode('');
    setNormalPriceKz('');
    setHasPromotion(false);
    setPromoPriceKz('');
    setPromoStartAt('');
    setPromoEndAt('');
    setAvailabilityStatus('available');
    setStorePhone('');
    setImageDataUrl(undefined);
    setInternalStoreName('');
    setSpaceNumber('');
    setBlock('');
    setFloor('');
    setCorridor('');
    setSection('');
    setInternalReference('');
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const market = allowedMarkets.find((m) => m.id === selectedMarketId);
    if (!market) {
      onToast('Selecione um mercado autorizado.', 'error');
      return;
    }
    const priceNum = Number(normalPriceKz);
    const promoNum = Number(promoPriceKz);
    if (!productName.trim() || !brand.trim() || !model.trim() || !Number.isFinite(priceNum) || priceNum <= 0) {
      onToast('Preencha nome do produto, marca, modelo e preço normal válido em Kz.', 'error');
      return;
    }
    if (hasPromotion && (!Number.isFinite(promoNum) || promoNum <= 0 || promoNum >= priceNum)) {
      onToast('O preço promocional deve ser inferior ao preço normal.', 'error');
      return;
    }

    setBusy(true);
    try {
      await publishMarketProductDirect({
        market,
        productName: productName.trim(),
        categoryId,
        subcategory: subcategory || undefined,
        subSubcategory: subSubcategory || undefined,
        brand: brand.trim(),
        model: model.trim(),
        referenceCode: referenceCode.trim() || undefined,
        sizeOrCapacity: sizeOrCapacity.trim() || undefined,
        imageDataUrl,
        normalPriceKz: priceNum,
        hasPromotion,
        promoPriceKz: hasPromotion ? promoNum : undefined,
        promoStartAt: hasPromotion && promoStartAt ? promoStartAt : undefined,
        promoEndAt: hasPromotion && promoEndAt ? promoEndAt : undefined,
        availabilityStatus,
        storePhone: storePhone.trim() || undefined,
        internalLocation: {
          internalStoreName: internalStoreName.trim() || undefined,
          spaceNumber: spaceNumber.trim() || undefined,
          block: block.trim() || undefined,
          floor: floor.trim() || undefined,
          corridor: corridor.trim() || undefined,
          section: section.trim() || undefined,
          internalReference: internalReference.trim() || undefined,
        },
        actorUid: user.uid,
        actorEmail: user.email || '',
        actorRole: isAdmin ? 'admin' : profile?.role || 'cooperator',
      });
      resetPublishForm();
      await onRefreshCatalog();
      onToast(`Produto publicado diretamente em ${market.name}.`, 'success');
      setTab('mine');
    } catch {
      onToast('Não foi possível publicar o produto neste mercado.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirm = async (entry: OfferWithProduct) => {
    if (!user) return;
    setBusy(true);
    try {
      await confirmMarketOfferAvailability({
        offer: entry.offer,
        availabilityStatus: 'available',
        actorUid: user.uid,
        actorEmail: user.email || '',
        actorRole: isAdmin ? 'admin' : profile?.role || 'cooperator',
      });
      await onRefreshCatalog();
      onToast('Disponibilidade renovada por mais 30 dias.', 'success');
    } catch {
      onToast('Não foi possível confirmar a disponibilidade.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const openEditModal = (entry: OfferWithProduct) => {
    setEditingItem(entry);
    setEditPrice(String(entry.offer.normalPriceKz));
    setEditPromo(entry.offer.hasPromotion);
    setEditPromoPrice(entry.offer.promoPriceKz ? String(entry.offer.promoPriceKz) : '');
    setEditAvail(entry.offer.availabilityStatus);
    setEditInternalStore(entry.offer.internalStoreName || '');
    setEditSpace(entry.offer.spaceNumber || '');
    setEditBlock(entry.offer.block || '');
    setEditFloor(entry.offer.floor || '');
    setEditCorridor(entry.offer.corridor || '');
    setEditSection(entry.offer.section || '');
    setEditRef(entry.offer.internalReference || '');
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !editingItem) return;
    const priceNum = Number(editPrice);
    const promoNum = Number(editPromoPrice);
    if (!Number.isFinite(priceNum) || priceNum <= 0) {
      onToast('Indique um preço válido em Kwanzas.', 'error');
      return;
    }
    if (editPromo && (!Number.isFinite(promoNum) || promoNum <= 0 || promoNum >= priceNum)) {
      onToast('O preço promocional deve ser inferior ao preço normal.', 'error');
      return;
    }
    setBusy(true);
    try {
      await updateMarketOfferDetails({
        offer: editingItem.offer,
        normalPriceKz: priceNum,
        hasPromotion: editPromo,
        promoPriceKz: editPromo ? promoNum : undefined,
        availabilityStatus: editAvail,
        internalLocation: {
          internalStoreName: editInternalStore.trim(),
          spaceNumber: editSpace.trim(),
          block: editBlock.trim(),
          floor: editFloor.trim(),
          corridor: editCorridor.trim(),
          section: editSection.trim(),
          internalReference: editRef.trim(),
        },
        actorUid: user.uid,
        actorEmail: user.email || '',
        actorRole: isAdmin ? 'admin' : profile?.role || 'cooperator',
      });
      setEditingItem(null);
      await onRefreshCatalog();
      onToast('Publicação atualizada com sucesso.', 'success');
    } catch {
      onToast('Não foi possível atualizar a publicação.', 'error');
    } finally {
      setBusy(false);
    }
  };

  if (authLoading) {
    return (
      <div className="mx-auto max-w-4xl px-4 md:px-6 py-10">
        <div className="h-40 rounded-2xl border border-[#E2E8F0] bg-white animate-pulse" />
      </div>
    );
  }

  const hasAccess = isAdmin || (collabAuth?.status === 'active' && allowedMarkets.length > 0);

  if (!user || !hasAccess) {
    return (
      <div className="mx-auto max-w-2xl px-4 md:px-6 py-12 space-y-5">
        <button
          type="button"
          onClick={() => onNavigate({ view: 'markets' })}
          className="inline-flex min-h-[38px] items-center gap-1.5 text-sm font-medium text-[#475569] hover:text-[#0B2545]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Voltar aos Mercados
        </button>
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-8 text-center space-y-3">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-50 text-amber-700">
            <Lock className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="font-display text-xl font-bold text-[#0B2545]">
            Acesso restrito a colaboradores de mercados
          </h1>
          <p className="text-sm text-[#475569] max-w-md mx-auto">
            Apenas o administrador principal e colaboradores autorizados para mercados específicos
            podem publicar diretamente nesta área.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 md:px-6 py-6 md:py-10 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <button
            type="button"
            onClick={() => onNavigate({ view: 'markets' })}
            className="inline-flex min-h-[34px] items-center gap-1.5 text-xs font-medium text-[#475569] hover:text-[#0B2545]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Voltar aos Mercados
          </button>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-[#0B2545]">
            Painel dos Mercados Específicos
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            {isAdmin
              ? 'Modo Administrador Principal — pode publicar e gerir em todos os mercados.'
              : `Colaborador autorizado: ${collabAuth?.fullName} · ${allowedMarkets.length} mercado(s) atribuído(s).`}
          </p>
        </div>

        <button
          type="button"
          onClick={() => void onRefreshCatalog()}
          className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-xl border border-[#CBD5E1] bg-white px-4 text-xs font-semibold text-[#0B2545] hover:bg-[#F1F5F9] self-start sm:self-auto"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          Atualizar lista
        </button>
      </div>

      {/* Assigned markets summary */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#E2E8F0] bg-white p-4">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0B2545] mr-1">
          <ShieldCheck className="h-4 w-4 text-[#059669]" aria-hidden="true" />
          Mercados autorizados:
        </span>
        {allowedMarkets.map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => onNavigate({ view: 'market', marketId: m.id })}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#EFF6FF] px-2.5 py-1 text-xs font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE]"
          >
            <Building2 className="h-3 w-3" aria-hidden="true" />
            {m.name}
          </button>
        ))}
      </div>

      {/* Tabs */}
      <div className="flex gap-2 overflow-x-auto border-b border-[#E2E8F0] pb-1">
        {(
          [
            { id: 'publish', label: 'Publicar produto', icon: PlusCircle },
            { id: 'mine', label: `Publicações (${myMarketOffers.length})`, icon: Tag },
            { id: 'confirmations', label: `Confirmar 30 dias (${offersNeedingAttention.length})`, icon: CalendarClock },
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex min-h-[42px] items-center gap-2 whitespace-nowrap rounded-t-xl border-b-2 px-4 text-sm font-semibold transition-colors ${
                active
                  ? 'border-[#1D4ED8] bg-white text-[#1D4ED8]'
                  : 'border-transparent text-[#475569] hover:text-[#0B2545]'
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* TAB: PUBLISH */}
      {tab === 'publish' && (
        <form
          onSubmit={handlePublish}
          className="rounded-2xl border border-[#E2E8F0] bg-white p-5 md:p-6 space-y-6"
        >
          <div className="space-y-1">
            <h2 className="font-display text-lg font-bold text-[#0B2545]">
              Publicação direta em mercado específico
            </h2>
            <p className="text-xs text-[#64748B]">
              As publicações nos mercados atribuídos ficam imediatamente visíveis e ficam registadas
              com a sua conta e data para auditoria do administrador principal.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#0B2545]">Mercado específico *</label>
              <select
                value={selectedMarketId}
                onChange={(e) => setSelectedMarketId(e.target.value)}
                required
                className="w-full min-h-[42px] rounded-xl border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A]"
              >
                {allowedMarkets.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} — {m.municipality}, {m.province}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#0B2545]">Nome do produto *</label>
              <input
                type="text"
                value={productName}
                onChange={(e) => setProductName(e.target.value)}
                required
                maxLength={160}
                placeholder="Ex.: Samsung Galaxy A15 128 GB"
                className="w-full min-h-[42px] rounded-xl border border-[#CBD5E1] px-3 text-sm text-[#0F172A]"
              />
            </div>
          </div>

          <CategoryPicker
            categories={categories}
            categoryId={categoryId}
            subcategory={subcategory}
            subSubcategory={subSubcategory}
            onChangeCategory={setCategoryId}
            onChangeSubcategory={setSubcategory}
            onChangeSubSubcategory={setSubSubcategory}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#0B2545]">Marca *</label>
              <input
                type="text"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                required
                maxLength={80}
                className="w-full min-h-[40px] rounded-xl border border-[#CBD5E1] px-3 text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#0B2545]">Modelo *</label>
              <input
                type="text"
                value={model}
                onChange={(e) => setModel(e.target.value)}
                required
                maxLength={80}
                className="w-full min-h-[40px] rounded-xl border border-[#CBD5E1] px-3 text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#0B2545]">Peso / Capacidade / Tam.</label>
              <input
                type="text"
                value={sizeOrCapacity}
                onChange={(e) => setSizeOrCapacity(e.target.value)}
                maxLength={80}
                placeholder="Ex.: 25 kg, 128 GB"
                className="w-full min-h-[40px] rounded-xl border border-[#CBD5E1] px-3 text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#0B2545]">Código / Referência</label>
              <input
                type="text"
                value={referenceCode}
                onChange={(e) => setReferenceCode(e.target.value)}
                maxLength={80}
                className="w-full min-h-[40px] rounded-xl border border-[#CBD5E1] px-3 text-sm"
              />
            </div>
          </div>

          {/* Pricing & Promo */}
          <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-4">
            <h3 className="text-sm font-bold text-[#0B2545]">Preço em Kwanzas (Kz) e disponibilidade</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#0B2545]">Preço normal (Kz) *</label>
                <input
                  type="number"
                  min={1}
                  step="1"
                  value={normalPriceKz}
                  onChange={(e) => setNormalPriceKz(e.target.value)}
                  required
                  className="w-full min-h-[40px] rounded-xl border border-[#CBD5E1] bg-white px-3 text-sm tabular-nums"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#0B2545]">Disponibilidade</label>
                <select
                  value={availabilityStatus}
                  onChange={(e) => setAvailabilityStatus(e.target.value as AvailabilityStatus)}
                  className="w-full min-h-[40px] rounded-xl border border-[#CBD5E1] bg-white px-3 text-sm"
                >
                  <option value="available">Disponível</option>
                  <option value="low_stock">Stock limitado</option>
                  <option value="out_of_stock">Indisponível</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#0B2545]">Contacto da loja interna (opcional)</label>
                <input
                  type="text"
                  value={storePhone}
                  onChange={(e) => setStorePhone(e.target.value)}
                  maxLength={32}
                  placeholder="+244 9XX XXX XXX"
                  className="w-full min-h-[40px] rounded-xl border border-[#CBD5E1] bg-white px-3 text-sm"
                />
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#0B2545] cursor-pointer">
              <input
                type="checkbox"
                checked={hasPromotion}
                onChange={(e) => setHasPromotion(e.target.checked)}
                className="h-4 w-4 rounded border-[#CBD5E1] text-[#1D4ED8]"
              />
              Produto em promoção
            </label>

            {hasPromotion && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[#475569]">Preço promocional (Kz) *</label>
                  <input
                    type="number"
                    min={1}
                    value={promoPriceKz}
                    onChange={(e) => setPromoPriceKz(e.target.value)}
                    required
                    className="w-full min-h-[40px] rounded-xl border border-[#CBD5E1] bg-white px-3 text-sm tabular-nums"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[#475569]">Início (opcional)</label>
                  <input
                    type="date"
                    value={promoStartAt}
                    onChange={(e) => setPromoStartAt(e.target.value)}
                    className="w-full min-h-[40px] rounded-xl border border-[#CBD5E1] bg-white px-3 text-sm"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[#475569]">Fim (opcional)</label>
                  <input
                    type="date"
                    value={promoEndAt}
                    onChange={(e) => setPromoEndAt(e.target.value)}
                    className="w-full min-h-[40px] rounded-xl border border-[#CBD5E1] bg-white px-3 text-sm"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Optional Internal Market Location */}
          <div className="rounded-xl border border-[#DBEAFE] bg-[#EFF6FF]/60 p-4 space-y-3">
            <div>
              <h3 className="text-sm font-bold text-[#0B2545]">
                Localização interna no mercado (opcional)
              </h3>
              <p className="text-xs text-[#475569]">
                Ajude o consumidor a encontrar exatamente a loja, espaço ou banca dentro do mercado.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
              <input
                type="text"
                value={internalStoreName}
                onChange={(e) => setInternalStoreName(e.target.value)}
                maxLength={120}
                placeholder="Nome da loja interna"
                className="min-h-[40px] rounded-xl border border-[#CBD5E1] bg-white px-3 text-sm"
              />
              <input
                type="text"
                value={spaceNumber}
                onChange={(e) => setSpaceNumber(e.target.value)}
                maxLength={60}
                placeholder="N.º do espaço / loja"
                className="min-h-[40px] rounded-xl border border-[#CBD5E1] bg-white px-3 text-sm"
              />
              <input
                type="text"
                value={block}
                onChange={(e) => setBlock(e.target.value)}
                maxLength={60}
                placeholder="Bloco (ex.: B)"
                className="min-h-[40px] rounded-xl border border-[#CBD5E1] bg-white px-3 text-sm"
              />
              <input
                type="text"
                value={floor}
                onChange={(e) => setFloor(e.target.value)}
                maxLength={60}
                placeholder="Piso (ex.: Rés-do-chão, 1.º)"
                className="min-h-[40px] rounded-xl border border-[#CBD5E1] bg-white px-3 text-sm"
              />
              <input
                type="text"
                value={corridor}
                onChange={(e) => setCorridor(e.target.value)}
                maxLength={60}
                placeholder="Corredor (ex.: 4)"
                className="min-h-[40px] rounded-xl border border-[#CBD5E1] bg-white px-3 text-sm"
              />
              <input
                type="text"
                value={section}
                onChange={(e) => setSection(e.target.value)}
                maxLength={80}
                placeholder="Secção (ex.: Electrónica)"
                className="min-h-[40px] rounded-xl border border-[#CBD5E1] bg-white px-3 text-sm"
              />
            </div>
            <input
              type="text"
              value={internalReference}
              onChange={(e) => setInternalReference(e.target.value)}
              maxLength={240}
              placeholder="Ponto de referência interno (ex.: Próximo da entrada norte, frente à farmácia)"
              className="w-full min-h-[40px] rounded-xl border border-[#CBD5E1] bg-white px-3 text-sm"
            />
          </div>

          <div className="space-y-2">
            <label className="text-xs font-semibold text-[#0B2545]">Fotografia do produto (opcional)</label>
            <div className="flex flex-wrap items-center gap-4">
              <input
                type="file"
                accept="image/*"
                onChange={handleImagePick}
                className="text-xs text-[#475569] file:mr-3 file:rounded-lg file:border-0 file:bg-[#EFF6FF] file:px-3 file:py-2 file:text-xs file:font-semibold file:text-[#1D4ED8]"
              />
              {imageDataUrl && (
                <img
                  src={imageDataUrl}
                  alt="Pré-visualização do produto"
                  className="h-16 w-16 rounded-xl object-cover border border-[#E2E8F0]"
                />
              )}
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={busy}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#059669] px-6 text-sm font-semibold text-white hover:bg-[#047857] disabled:opacity-60"
            >
              <PlusCircle className="h-4 w-4" aria-hidden="true" />
              {busy ? 'A publicar...' : 'Publicar no mercado'}
            </button>
          </div>
        </form>
      )}

      {/* TAB: MINE */}
      {tab === 'mine' && (
        <div className="space-y-4">
          {myMarketOffers.length === 0 ? (
            <div className="rounded-2xl border border-[#E2E8F0] bg-white p-10 text-center text-sm text-[#475569]">
              Ainda não existem produtos publicados por si em mercados específicos.
            </div>
          ) : (
            myMarketOffers.map((entry) => {
              const info = getOfferConfirmationInfo(entry.offer);
              const internalLoc = buildMarketLocationSummary(entry.offer);
              return (
                <article
                  key={entry.offer.id}
                  className="flex flex-col sm:flex-row sm:items-center gap-4 rounded-2xl border border-[#E2E8F0] bg-white p-4"
                >
                  <div className="h-20 w-20 rounded-xl bg-[#F1F5F9] overflow-hidden shrink-0">
                    <ProductImage
                      src={entry.product?.imageUrl}
                      alt={entry.product?.name || entry.offer.storeName}
                      fallbackLabel={entry.product?.name || 'Produto'}
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-display text-base font-bold text-[#0B2545] truncate">
                        {entry.product?.name || 'Produto'}
                      </h3>
                      <span className="rounded-md bg-[#EFF6FF] px-2 py-0.5 text-[11px] font-semibold text-[#1D4ED8]">
                        {entry.offer.marketName || 'Mercado Específico'}
                      </span>
                    </div>
                    <p className="text-sm font-bold text-[#047857] tabular-nums">
                      {formatKwanza(entry.effectivePriceKz)}
                      {entry.promoActive && (
                        <span className="ml-2 text-xs font-normal text-[#64748B] line-through">
                          {formatKwanza(entry.offer.normalPriceKz)}
                        </span>
                      )}
                    </p>
                    {internalLoc && <p className="text-xs text-[#475569]">{internalLoc}</p>}
                    <p
                      className={`text-[11px] font-semibold ${
                        info.tone === 'emerald'
                          ? 'text-[#047857]'
                          : info.tone === 'amber'
                            ? 'text-amber-700'
                            : info.tone === 'red'
                              ? 'text-red-700'
                              : 'text-[#64748B]'
                      }`}
                    >
                      {info.label}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditModal(entry)}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3 text-xs font-semibold text-[#0B2545] hover:bg-[#F1F5F9]"
                    >
                      <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                      Editar
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleConfirm(entry)}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#ECFDF5] px-3 text-xs font-semibold text-[#047857] hover:bg-[#D1FAE5]"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Confirmar 30d
                    </button>
                  </div>
                </article>
              );
            })
          )}
        </div>
      )}

      {/* TAB: 30-DAY CONFIRMATIONS */}
      {tab === 'confirmations' && (
        <div className="space-y-4">
          {offersNeedingAttention.length === 0 ? (
            <div className="rounded-2xl border border-[#E2E8F0] bg-white p-10 text-center space-y-2">
              <CheckCircle2 className="mx-auto h-8 w-8 text-[#059669]" aria-hidden="true" />
              <p className="text-sm font-semibold text-[#0B2545]">
                Todos os seus produtos em mercados específicos estão dentro do prazo de 30 dias.
              </p>
            </div>
          ) : (
            offersNeedingAttention.map((entry) => {
              const info = getOfferConfirmationInfo(entry.offer);
              return (
                <div
                  key={entry.offer.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-amber-200 bg-amber-50/50 p-4"
                >
                  <div className="space-y-1">
                    <h3 className="font-display text-base font-bold text-[#0B2545]">
                      {entry.product?.name || 'Produto'}
                    </h3>
                    <p className="text-xs text-[#475569]">
                      {entry.offer.marketName} · {formatKwanza(entry.effectivePriceKz)}
                    </p>
                    <p
                      className={`text-xs font-semibold ${
                        info.tone === 'emerald'
                          ? 'text-[#047857]'
                          : info.tone === 'amber'
                            ? 'text-amber-700'
                            : info.tone === 'red'
                              ? 'text-red-700'
                              : 'text-[#64748B]'
                      }`}
                    >
                      {info.label} ({info.daysSinceConfirmation} dias desde a última confirmação)
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleConfirm(entry)}
                    className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-xl bg-[#059669] px-4 text-xs font-semibold text-white hover:bg-[#047857] shrink-0"
                  >
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    Confirmar disponibilidade
                  </button>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Edit Modal */}
      {editingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleSaveEdit}
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-[#0B2545]">
                Editar publicação no mercado
              </h2>
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#F1F5F9]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <p className="text-xs text-[#64748B]">
              {editingItem.product?.name} · {editingItem.offer.marketName}
            </p>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#0B2545]">Preço normal (Kz)</label>
                <input
                  type="number"
                  min={1}
                  value={editPrice}
                  onChange={(e) => setEditPrice(e.target.value)}
                  required
                  className="w-full min-h-[40px] rounded-xl border border-[#CBD5E1] px-3 text-sm tabular-nums"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#0B2545]">Disponibilidade</label>
                <select
                  value={editAvail}
                  onChange={(e) => setEditAvail(e.target.value as AvailabilityStatus)}
                  className="w-full min-h-[40px] rounded-xl border border-[#CBD5E1] px-3 text-sm"
                >
                  <option value="available">Disponível</option>
                  <option value="low_stock">Stock limitado</option>
                  <option value="out_of_stock">Indisponível</option>
                </select>
              </div>
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#0B2545]">
              <input
                type="checkbox"
                checked={editPromo}
                onChange={(e) => setEditPromo(e.target.checked)}
              />
              Em promoção
            </label>
            {editPromo && (
              <input
                type="number"
                min={1}
                value={editPromoPrice}
                onChange={(e) => setEditPromoPrice(e.target.value)}
                placeholder="Preço promocional (Kz)"
                required
                className="w-full min-h-[40px] rounded-xl border border-[#CBD5E1] px-3 text-sm tabular-nums"
              />
            )}
            <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-[#F1F5F9]">
              <input
                type="text"
                value={editInternalStore}
                onChange={(e) => setEditInternalStore(e.target.value)}
                placeholder="Loja interna"
                className="min-h-[38px] rounded-xl border border-[#CBD5E1] px-3 text-xs"
              />
              <input
                type="text"
                value={editSpace}
                onChange={(e) => setEditSpace(e.target.value)}
                placeholder="N.º espaço"
                className="min-h-[38px] rounded-xl border border-[#CBD5E1] px-3 text-xs"
              />
              <input
                type="text"
                value={editBlock}
                onChange={(e) => setEditBlock(e.target.value)}
                placeholder="Bloco"
                className="min-h-[38px] rounded-xl border border-[#CBD5E1] px-3 text-xs"
              />
              <input
                type="text"
                value={editFloor}
                onChange={(e) => setEditFloor(e.target.value)}
                placeholder="Piso"
                className="min-h-[38px] rounded-xl border border-[#CBD5E1] px-3 text-xs"
              />
              <input
                type="text"
                value={editCorridor}
                onChange={(e) => setEditCorridor(e.target.value)}
                placeholder="Corredor"
                className="min-h-[38px] rounded-xl border border-[#CBD5E1] px-3 text-xs"
              />
              <input
                type="text"
                value={editSection}
                onChange={(e) => setEditSection(e.target.value)}
                placeholder="Secção"
                className="min-h-[38px] rounded-xl border border-[#CBD5E1] px-3 text-xs"
              />
            </div>
            <input
              type="text"
              value={editRef}
              onChange={(e) => setEditRef(e.target.value)}
              placeholder="Ponto de referência interno"
              className="w-full min-h-[38px] rounded-xl border border-[#CBD5E1] px-3 text-xs"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="min-h-[40px] rounded-xl border border-[#CBD5E1] px-4 text-xs font-semibold text-[#475569]"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={busy}
                className="min-h-[40px] rounded-xl bg-[#1D4ED8] px-5 text-xs font-semibold text-white hover:bg-[#1E40AF]"
              >
                Guardar alterações
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
