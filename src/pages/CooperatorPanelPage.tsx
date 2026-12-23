import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  CheckCircle2,
  Edit3,
  Plus,
  ShieldAlert,
  Upload,
} from 'lucide-react';
import { ProductImage } from '../components/ProductImage';
import { ANGOLA_PROVINCES, getMunicipalitiesForProvince } from '../data/angolaLocations';
import { getCategoryById, PRODUCT_CATEGORIES } from '../data/categories';
import { getOfferConfirmationInfo } from '../lib/availability';
import {
  formatKwanza,
  formatUpdatedAt,
  getSoughtStatusLabel,
  getSubmissionStatusLabel,
} from '../lib/formatters';
import { compressImageFile } from '../lib/media';
import { isAdminAccount } from '../services/authService';
import { syncAvailabilityReminders } from '../services/availabilityAlertService';
import {
  confirmCooperatorOfferAvailability,
  createCooperatorSubmission,
  listMyCooperatorSubmissions,
  listMyPublishedCooperatorOffers,
  publishGeneralProductDirect,
  resubmitCooperatorCorrection,
  updateGeneralOfferDirectAdmin,
} from '../services/cooperatorService';
import { listSoughtProducts } from '../services/soughtService';
import { listSoughtProductRequests } from '../services/storeService';
import type {
  AppRoute,
  AvailabilityStatus,
  CategoryDefinition,
  CooperatorSubmission,
  Offer,
  OfferWithProduct,
  ProductRequest,
  SoughtProduct,
  UserNotification,
  UserProfile,
} from '../types/domain';

type CoopTab =
  | 'dashboard'
  | 'add'
  | 'requests'
  | 'all'
  | 'pending'
  | 'approved'
  | 'rejected'
  | 'correction'
  | 'confirm'
  | 'notifications';

interface CooperatorPanelPageProps {
  user: { uid: string; email: string | null; emailVerified?: boolean; displayName: string | null } | null;
  profile: UserProfile | null;
  categories?: CategoryDefinition[];
  offers: OfferWithProduct[];
  notifications: UserNotification[];
  onRefreshCatalog: () => Promise<void>;
  onNavigate: (route: AppRoute) => void;
  onToast: (message: string, tone?: 'success' | 'error') => void;
}

const COOP_TABS: { id: CoopTab; label: string }[] = [
  { id: 'dashboard', label: 'Resumo' },
  { id: 'add', label: 'Adicionar' },
  { id: 'all', label: 'Minhas publicações' },
  { id: 'pending', label: 'Pendentes' },
  { id: 'approved', label: 'Aprovadas' },
  { id: 'correction', label: 'Correções' },
  { id: 'rejected', label: 'Rejeitadas' },
  { id: 'confirm', label: 'A confirmar' },
  { id: 'requests', label: 'Procurados' },
  { id: 'notifications', label: 'Notificações' },
];

export const CooperatorPanelPage: React.FC<CooperatorPanelPageProps> = ({
  user,
  profile,
  categories,
  offers,
  notifications,
  onRefreshCatalog,
  onNavigate,
  onToast,
}) => {
  const isAdmin = isAdminAccount(user, profile);
  const activeCategories = categories && categories.length > 0 ? categories : PRODUCT_CATEGORIES;
  const [tab, setTab] = useState<CoopTab>(isAdmin ? 'add' : 'dashboard');
  const [submissions, setSubmissions] = useState<CooperatorSubmission[]>([]);
  const [publishedOffers, setPublishedOffers] = useState<Offer[]>([]);
  const [soughtProducts, setSoughtProducts] = useState<SoughtProduct[]>([]);
  const [requests, setRequests] = useState<ProductRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedConfirmIds, setSelectedConfirmIds] = useState<string[]>([]);
  const [batchConfirming, setBatchConfirming] = useState(false);

  // Submission / edit-revision form state
  const [editingCorrectionId, setEditingCorrectionId] = useState<string | null>(null);
  const [revisingOffer, setRevisingOffer] = useState<Offer | null>(null);
  const [productName, setProductName] = useState('');
  const [categoryId, setCategoryId] = useState(PRODUCT_CATEGORIES[0].id);
  const [subcategory, setSubcategory] = useState('');
  const [brand, setBrand] = useState('');
  const [model, setModel] = useState('');
  const [referenceCode, setReferenceCode] = useState('');
  const [sizeOrCapacity, setSizeOrCapacity] = useState('');
  const [normalPriceKz, setNormalPriceKz] = useState('');
  const [hasPromo, setHasPromo] = useState(false);
  const [promoPriceKz, setPromoPriceKz] = useState('');
  const [storeName, setStoreName] = useState('');
  const [province, setProvince] = useState('Luanda');
  const [municipality, setMunicipality] = useState('Luanda');
  const [address, setAddress] = useState('');
  const [storePhone, setStorePhone] = useState('');
  const [allowPhoneDisplay, setAllowPhoneDisplay] = useState(false);
  const [collectedAt, setCollectedAt] = useState(new Date().toISOString().slice(0, 10));
  const [availabilityStatus, setAvailabilityStatus] = useState<AvailabilityStatus>('available');
  const [imageDataUrl, setImageDataUrl] = useState('');
  const [evidenceDataUrl, setEvidenceDataUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [subs, pub, sought, reqs] = await Promise.all([
        listMyCooperatorSubmissions(user.uid),
        listMyPublishedCooperatorOffers(user.uid),
        listSoughtProducts(80).catch(() => []),
        listSoughtProductRequests().catch(() => []),
      ]);
      setSubmissions(subs);
      setPublishedOffers(pub);
      setSoughtProducts(sought);
      setRequests(reqs);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (!user || publishedOffers.length === 0) return;
    const productNameById = new Map(offers.map((i) => [i.offer.id, i.product?.name]));
    void syncAvailabilityReminders({
      userId: user.uid,
      offers: publishedOffers.map((o) => ({ offer: o, productName: productNameById.get(o.id) })),
      targetView: 'cooperator_panel',
    });
  }, [user, publishedOffers.length]);

  const counts = useMemo(
    () => ({
      total: submissions.length,
      pending: submissions.filter((s) => s.status === 'pending').length,
      approved: submissions.filter((s) => s.status === 'approved').length,
      rejected: submissions.filter((s) => s.status === 'rejected').length,
      correction: submissions.filter((s) => s.status === 'correction_requested').length,
      confirm: publishedOffers.filter((o) => {
        const info = getOfferConfirmationInfo(o);
        return info.needsWarning25 || info.needsWarning30 || info.isExpired;
      }).length,
    }),
    [submissions, publishedOffers]
  );

  const resetForm = () => {
    setEditingCorrectionId(null);
    setRevisingOffer(null);
    setProductName('');
    setSubcategory('');
    setBrand('');
    setModel('');
    setReferenceCode('');
    setSizeOrCapacity('');
    setNormalPriceKz('');
    setHasPromo(false);
    setPromoPriceKz('');
    setStoreName('');
    setAddress('');
    setStorePhone('');
    setAllowPhoneDisplay(false);
    setCollectedAt(new Date().toISOString().slice(0, 10));
    setAvailabilityStatus('available');
    setImageDataUrl('');
    setEvidenceDataUrl('');
  };

  if (!user || (profile?.role !== 'cooperator' && !isAdmin)) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12">
        <button
          type="button"
          onClick={() => onNavigate({ view: 'profile' })}
          className="inline-flex min-h-[40px] items-center gap-1.5 text-sm font-medium text-[#475569] hover:text-[#0B2545]"
        >
          <ArrowLeft className="h-4 w-4" />
          Voltar ao perfil
        </button>
        <div className="mt-6 rounded-2xl border border-[#E2E8F0] bg-white p-8 text-center">
          <ShieldAlert className="mx-auto h-8 w-8 text-amber-700" />
          <h1 className="mt-3 font-display text-xl font-bold text-[#0B2545]">
            Acesso restrito a cooperadores autorizados
          </h1>
          <p className="mt-2 text-sm text-[#475569] leading-relaxed max-w-md mx-auto">
            Não existe candidatura pública para cooperadores. Apenas emails Google autorizados
            manualmente pela administração recebem acesso a este painel.
          </p>
        </div>
      </div>
    );
  }

  const municipalities = getMunicipalitiesForProvince(province);

  const startCorrection = (sub: CooperatorSubmission) => {
    resetForm();
    setEditingCorrectionId(sub.id);
    setProductName(sub.productName);
    setCategoryId(sub.categoryId);
    setSubcategory(sub.subcategory || '');
    setBrand(sub.brand);
    setModel(sub.model);
    setReferenceCode(sub.referenceCode || '');
    setSizeOrCapacity(sub.sizeOrCapacity || '');
    setNormalPriceKz(String(sub.normalPriceKz));
    setHasPromo(sub.hasPromotion);
    setPromoPriceKz(sub.promoPriceKz ? String(sub.promoPriceKz) : '');
    setStoreName(sub.storeName);
    setProvince(sub.province);
    setMunicipality(sub.municipality);
    setAddress(sub.address);
    setStorePhone(sub.storePhone || '');
    setAllowPhoneDisplay(sub.allowPhoneDisplay);
    setCollectedAt(sub.collectedAt);
    setAvailabilityStatus(sub.availabilityStatus);
    setImageDataUrl(sub.imageDataUrl || '');
    setEvidenceDataUrl(sub.evidenceDataUrl || '');
    setTab('add');
  };

  const startEditApprovedOffer = (offer: Offer) => {
    const linked = offers.find((o) => o.offer.id === offer.id)?.product;
    resetForm();
    setRevisingOffer(offer);
    setProductName(linked?.name || offer.storeName);
    setCategoryId(linked?.categoryId || PRODUCT_CATEGORIES[0].id);
    setSubcategory(linked?.subcategory || '');
    setBrand(linked?.brand || '');
    setModel(linked?.model || '');
    setReferenceCode(linked?.referenceCode || '');
    setSizeOrCapacity(linked?.sizeOrCapacity || '');
    setNormalPriceKz(String(offer.normalPriceKz));
    setHasPromo(offer.hasPromotion);
    setPromoPriceKz(offer.promoPriceKz ? String(offer.promoPriceKz) : '');
    setStoreName(offer.storeName);
    setProvince(offer.province);
    setMunicipality(offer.municipality);
    setAddress(offer.storeAddress || '');
    setStorePhone(offer.storePhone || '');
    setAllowPhoneDisplay(Boolean(offer.storePhone));
    setAvailabilityStatus(offer.availabilityStatus);
    setTab('add');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user.email) return;
    const priceVal = Number(normalPriceKz);
    const promoVal = hasPromo ? Number(promoPriceKz) : undefined;
    if (!Number.isFinite(priceVal) || priceVal <= 0) {
      onToast('Indique um preço válido em Kwanzas.', 'error');
      return;
    }
    if (hasPromo && (!promoVal || promoVal <= 0 || promoVal >= priceVal)) {
      onToast('O preço promocional deve ser menor que o preço normal.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const common = {
        cooperatorUid: user.uid,
        cooperatorName: profile?.displayName || user.displayName || 'Cooperador',
        cooperatorEmail: user.email,
        productName,
        categoryId,
        subcategory,
        brand,
        model,
        referenceCode,
        sizeOrCapacity,
        imageDataUrl: imageDataUrl || undefined,
        evidenceDataUrl: evidenceDataUrl || undefined,
        normalPriceKz: priceVal,
        promoPriceKz: promoVal,
        hasPromotion: hasPromo,
        storeName,
        province,
        municipality,
        address,
        storePhone,
        allowPhoneDisplay,
        collectedAt,
        availabilityStatus,
      };

      if (editingCorrectionId) {
        await resubmitCooperatorCorrection(editingCorrectionId, common);
        onToast('Correção reenviada para aprovação administrativa.', 'success');
      } else if (revisingOffer && isAdmin) {
        await updateGeneralOfferDirectAdmin({
          offer: revisingOffer,
          productId: revisingOffer.productId,
          normalPriceKz: priceVal,
          hasPromotion: hasPromo,
          promoPriceKz: promoVal,
          availabilityStatus,
          storeName,
          province,
          municipality,
          address,
          storePhone,
          allowPhoneDisplay,
          actorUid: user.uid,
          actorEmail: user.email,
        });
        await onRefreshCatalog();
        onToast('Publicação atualizada diretamente no catálogo.', 'success');
      } else if (revisingOffer) {
        await createCooperatorSubmission({
          ...common,
          actionType: 'edit',
          targetOfferId: revisingOffer.id,
          targetProductId: revisingOffer.productId,
          previousPriceKz: revisingOffer.normalPriceKz,
        });
        onToast(
          'Proposta de alteração enviada. O preço atual continua visível até aprovação.',
          'success'
        );
      } else if (isAdmin) {
        await publishGeneralProductDirect(common);
        await onRefreshCatalog();
        onToast('Produto publicado diretamente no catálogo geral.', 'success');
      } else {
        await createCooperatorSubmission({ ...common, actionType: 'new' });
        onToast('Submissão enviada para aprovação administrativa.', 'success');
      }

      resetForm();
      await loadData();
      setTab(isAdmin ? 'dashboard' : 'pending');
    } catch {
      onToast('Não foi possível enviar a submissão. Verifique os campos.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmOnly = async (offer: Offer) => {
    if (!user.email) return;
    try {
      await confirmCooperatorOfferAvailability(
        offer,
        user.uid,
        user.email,
        offer.availabilityStatus,
        isAdmin ? 'admin' : 'cooperator'
      );
      setSelectedConfirmIds((prev) => prev.filter((id) => id !== offer.id));
      await Promise.all([onRefreshCatalog(), loadData()]);
      onToast('Disponibilidade confirmada sem necessidade de nova aprovação.', 'success');
    } catch {
      onToast('Não foi possível confirmar a disponibilidade.', 'error');
    }
  };

  const handleBatchConfirmOnly = async (offersToConfirm: Offer[]) => {
    if (!user.email || offersToConfirm.length === 0) return;
    setBatchConfirming(true);
    try {
      for (const offer of offersToConfirm) {
        await confirmCooperatorOfferAvailability(
          offer,
          user.uid,
          user.email,
          offer.availabilityStatus,
          isAdmin ? 'admin' : 'cooperator'
        );
      }
      setSelectedConfirmIds([]);
      await Promise.all([onRefreshCatalog(), loadData()]);
      onToast(`${offersToConfirm.length} publicação(ões) confirmadas por mais 30 dias.`, 'success');
    } catch {
      onToast('Erro ao confirmar parte das publicações.', 'error');
    } finally {
      setBatchConfirming(false);
    }
  };

  const filteredSubs =
    tab === 'pending'
      ? submissions.filter((s) => s.status === 'pending')
      : tab === 'approved'
        ? submissions.filter((s) => s.status === 'approved')
        : tab === 'rejected'
          ? submissions.filter((s) => s.status === 'rejected')
          : tab === 'correction'
            ? submissions.filter((s) => s.status === 'correction_requested')
            : submissions;

  return (
    <div className="mx-auto max-w-6xl px-4 md:px-6 py-6 md:py-10 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <p className={`text-xs font-semibold ${isAdmin ? 'text-[#047857]' : 'text-[#1D4ED8]'}`}>
            {isAdmin
              ? 'Administrador Principal · Publicação direta sem aprovação prévia'
              : 'Cooperador autorizado · Sujeito a aprovação'}
          </p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-[#0B2545]">
            Painel do Cooperador
          </h1>
          <p className="mt-0.5 text-sm text-[#475569]">
            {profile?.displayName || user.displayName || 'Administrador'} ({user.email})
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            resetForm();
            setTab('add');
          }}
          className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-[#1D4ED8] px-4 text-xs font-semibold text-white hover:bg-[#1E40AF] self-start"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Nova recolha de preço
        </button>
      </div>

      {/* Tabs */}
      <nav className="flex gap-1 overflow-x-auto scrollbar-none border-b border-[#E2E8F0] pb-px">
        {COOP_TABS.map((t) => (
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

      {loading ? (
        <div className="h-48 rounded-2xl border border-[#E2E8F0] bg-white animate-pulse" />
      ) : (
        <>
          {tab === 'dashboard' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
                <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5">
                  <p className="text-xs text-[#64748B]">Total</p>
                  <p className="mt-1 font-display text-2xl font-bold text-[#0B2545] tabular-nums">
                    {counts.total}
                  </p>
                </div>
                <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5">
                  <p className="text-xs text-[#64748B]">Pendentes</p>
                  <p className="mt-1 font-display text-2xl font-bold text-amber-700 tabular-nums">
                    {counts.pending}
                  </p>
                </div>
                <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5">
                  <p className="text-xs text-[#64748B]">Aprovadas</p>
                  <p className="mt-1 font-display text-2xl font-bold text-[#047857] tabular-nums">
                    {counts.approved}
                  </p>
                </div>
                <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5">
                  <p className="text-xs text-[#64748B]">Correções</p>
                  <p className="mt-1 font-display text-2xl font-bold text-amber-800 tabular-nums">
                    {counts.correction}
                  </p>
                </div>
                <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5">
                  <p className="text-xs text-[#64748B]">Rejeitadas</p>
                  <p className="mt-1 font-display text-2xl font-bold text-red-700 tabular-nums">
                    {counts.rejected}
                  </p>
                </div>
              </div>

              <div className="rounded-2xl border border-[#E2E8F0] bg-white p-6 text-sm text-[#475569] leading-relaxed">
                <h2 className="font-display text-base font-bold text-[#0B2545]">
                  Regras de publicação para cooperadores
                </h2>
                <ul className="mt-2 space-y-1.5 list-disc pl-5">
                  <li>Todas as novas publicações e alterações de preço aguardam aprovação administrativa.</li>
                  <li>Enquanto uma alteração estiver pendente, os consumidores continuam a ver o preço aprovado anterior.</li>
                  <li>A confirmação simples de disponibilidade não altera o preço e não exige nova aprovação.</li>
                  <li>O cooperador nunca pode declarar que um estabelecimento é loja verificada.</li>
                </ul>
              </div>
            </div>
          )}

          {tab === 'add' && (
            <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5 md:p-8">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#0B2545]">
                    {revisingOffer
                      ? isAdmin
                        ? 'Atualizar publicação diretamente'
                        : 'Propor alteração de publicação aprovada'
                      : editingCorrectionId
                        ? 'Corrigir submissão solicitada'
                        : isAdmin
                          ? 'Publicar preço diretamente no catálogo geral'
                          : 'Submeter recolha de preço'}
                  </h2>
                  {revisingOffer && !isAdmin && (
                    <p className="mt-1 text-xs text-amber-800">
                      Preço atualmente visível ao público: {formatKwanza(revisingOffer.normalPriceKz)}.
                      Manter-se-á visível até a administração aprovar a nova proposta.
                    </p>
                  )}
                  {isAdmin && (
                    <p className="mt-1 text-xs text-[#047857]">
                      Enquanto administrador principal ({user.email}), todas as publicações e edições ficam imediatamente ativas para os consumidores.
                    </p>
                  )}
                </div>
                {(revisingOffer || editingCorrectionId) && (
                  <button
                    type="button"
                    onClick={resetForm}
                    className="text-xs font-semibold text-[#64748B] hover:text-[#0B2545]"
                  >
                    Cancelar
                  </button>
                )}
              </div>

              <form onSubmit={handleSubmit} className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-sm font-medium text-[#0B2545]">Nome do produto *</label>
                  <input
                    type="text"
                    required
                    value={productName}
                    onChange={(e) => setProductName(e.target.value)}
                    placeholder="Ex.: Arroz de 25 kg"
                    className="mt-1.5 w-full min-h-[44px] rounded-xl border border-[#CBD5E1] px-3.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-[#0B2545]">Categoria *</label>
                  <select
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    className="mt-1.5 w-full min-h-[44px] rounded-xl border border-[#CBD5E1] bg-white px-3.5 text-sm"
                  >
                    {activeCategories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-[#0B2545]">Subcategoria</label>
                  <input
                    type="text"
                    list="coop-subcat-list"
                    value={subcategory}
                    onChange={(e) => setSubcategory(e.target.value)}
                    placeholder="Selecione ou escreva"
                    className="mt-1.5 w-full min-h-[44px] rounded-xl border border-[#CBD5E1] px-3.5 text-sm"
                  />
                  <datalist id="coop-subcat-list">
                    {(activeCategories.find((c) => c.id === categoryId)?.subcategories || []).map((sub) => (
                      <option key={sub} value={sub} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="block text-sm font-medium text-[#0B2545]">Marca *</label>
                  <input
                    type="text"
                    required
                    value={brand}
                    onChange={(e) => setBrand(e.target.value)}
                    className="mt-1.5 w-full min-h-[44px] rounded-xl border border-[#CBD5E1] px-3.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-[#0B2545]">Modelo *</label>
                  <input
                    type="text"
                    required
                    value={model}
                    onChange={(e) => setModel(e.target.value)}
                    className="mt-1.5 w-full min-h-[44px] rounded-xl border border-[#CBD5E1] px-3.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-[#0B2545]">Quantidade / capacidade</label>
                  <input
                    type="text"
                    value={sizeOrCapacity}
                    onChange={(e) => setSizeOrCapacity(e.target.value)}
                    placeholder="Ex.: 128 GB, 25 kg, 125 cc"
                    className="mt-1.5 w-full min-h-[44px] rounded-xl border border-[#CBD5E1] px-3.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-[#0B2545]">Referência</label>
                  <input
                    type="text"
                    value={referenceCode}
                    onChange={(e) => setReferenceCode(e.target.value)}
                    className="mt-1.5 w-full min-h-[44px] rounded-xl border border-[#CBD5E1] px-3.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-[#0B2545]">Preço em Kz *</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={normalPriceKz}
                    onChange={(e) => setNormalPriceKz(e.target.value)}
                    className="mt-1.5 w-full min-h-[44px] rounded-xl border border-[#CBD5E1] px-3.5 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-[#0B2545]">Data da recolha *</label>
                  <input
                    type="date"
                    required
                    value={collectedAt}
                    onChange={(e) => setCollectedAt(e.target.value)}
                    className="mt-1.5 w-full min-h-[44px] rounded-xl border border-[#CBD5E1] px-3.5 text-sm"
                  />
                </div>

                <div className="sm:col-span-2 flex flex-wrap items-center gap-4">
                  <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-[#0B2545]">
                    <input
                      type="checkbox"
                      checked={hasPromo}
                      onChange={(e) => setHasPromo(e.target.checked)}
                      className="h-4 w-4 accent-[#059669]"
                    />
                    Preço promocional observado
                  </label>
                  {hasPromo && (
                    <input
                      type="number"
                      min={1}
                      required
                      value={promoPriceKz}
                      onChange={(e) => setPromoPriceKz(e.target.value)}
                      placeholder="Preço promocional (Kz)"
                      className="min-h-[42px] w-52 rounded-xl border border-[#CBD5E1] px-3.5 text-sm tabular-nums"
                    />
                  )}
                </div>

                <div className="sm:col-span-2 pt-3 border-t border-[#F1F5F9]">
                  <h3 className="font-display text-sm font-bold text-[#0B2545]">
                    Dados do estabelecimento (obrigatório em cada publicação)
                  </h3>
                  <p className="text-xs text-[#64748B]">
                    Estes registos não conferem selo de loja verificada.
                  </p>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-sm font-medium text-[#0B2545]">
                    Nome do estabelecimento *
                  </label>
                  <input
                    type="text"
                    required
                    value={storeName}
                    onChange={(e) => setStoreName(e.target.value)}
                    className="mt-1.5 w-full min-h-[44px] rounded-xl border border-[#CBD5E1] px-3.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-[#0B2545]">Província *</label>
                  <select
                    value={province}
                    onChange={(e) => {
                      setProvince(e.target.value);
                      setMunicipality(getMunicipalitiesForProvince(e.target.value)[0] || e.target.value);
                    }}
                    className="mt-1.5 w-full min-h-[44px] rounded-xl border border-[#CBD5E1] bg-white px-3.5 text-sm"
                  >
                    {ANGOLA_PROVINCES.map((p) => (
                      <option key={p.name} value={p.name}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-[#0B2545]">Município *</label>
                  <select
                    value={municipality}
                    onChange={(e) => setMunicipality(e.target.value)}
                    className="mt-1.5 w-full min-h-[44px] rounded-xl border border-[#CBD5E1] bg-white px-3.5 text-sm"
                  >
                    {municipalities.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-sm font-medium text-[#0B2545]">Endereço completo *</label>
                  <input
                    type="text"
                    required
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    className="mt-1.5 w-full min-h-[44px] rounded-xl border border-[#CBD5E1] px-3.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-[#0B2545]">Contacto da loja</label>
                  <input
                    type="tel"
                    value={storePhone}
                    onChange={(e) => setStorePhone(e.target.value)}
                    placeholder="+244 9XX XXX XXX"
                    className="mt-1.5 w-full min-h-[44px] rounded-xl border border-[#CBD5E1] px-3.5 text-sm"
                  />
                </div>
                <div className="flex items-end pb-2">
                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[#334155]">
                    <input
                      type="checkbox"
                      checked={allowPhoneDisplay}
                      onChange={(e) => setAllowPhoneDisplay(e.target.checked)}
                      className="h-4 w-4 accent-[#1D4ED8]"
                    />
                    A loja autorizou divulgar o contacto
                  </label>
                </div>

                <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                  <label className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-4 text-xs font-semibold text-[#0B2545]">
                    <Upload className="h-4 w-4 text-[#1D4ED8]" />
                    {imageDataUrl ? 'Foto do produto anexada' : 'Foto do produto (opcional)'}
                    <input
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        try {
                          const c = await compressImageFile(file, 800, 0.65, 220_000);
                          setImageDataUrl(c.dataUrl);
                        } catch (err) {
                          onToast(err instanceof Error ? err.message : 'Erro na foto.', 'error');
                        }
                      }}
                    />
                  </label>

                  <label className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-4 text-xs font-semibold text-[#0B2545]">
                    <Upload className="h-4 w-4 text-[#059669]" />
                    {evidenceDataUrl ? 'Etiqueta/evidência anexada' : 'Foto da etiqueta (opcional)'}
                    <input
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        try {
                          const c = await compressImageFile(file, 800, 0.65, 220_000);
                          setEvidenceDataUrl(c.dataUrl);
                        } catch (err) {
                          onToast(err instanceof Error ? err.message : 'Erro na evidência.', 'error');
                        }
                      }}
                    />
                  </label>
                </div>

                <div className="sm:col-span-2 flex justify-end pt-2">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="min-h-[48px] rounded-xl bg-[#1D4ED8] px-6 text-sm font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-60"
                  >
                    {submitting ? 'A enviar...' : 'Enviar para aprovação'}
                  </button>
                </div>
              </form>
            </section>
          )}

          {(tab === 'all' ||
            tab === 'pending' ||
            tab === 'approved' ||
            tab === 'rejected' ||
            tab === 'correction') && (
            <section className="space-y-4">
              {filteredSubs.length === 0 ? (
                <div className="rounded-2xl border border-[#E2E8F0] bg-white p-8 text-center text-sm text-[#475569]">
                  Sem submissões neste estado.
                </div>
              ) : (
                <div className="divide-y divide-[#E2E8F0] rounded-2xl border border-[#E2E8F0] bg-white overflow-hidden">
                  {filteredSubs.map((sub) => {
                    const st = getSubmissionStatusLabel(sub.status);
                    return (
                      <div key={sub.id} className="p-4 sm:p-5 space-y-2">
                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                          <div>
                            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                              <h3 className="font-display text-sm sm:text-base font-semibold text-[#0B2545]">
                                {sub.productName}
                              </h3>
                              <span className={`text-xs font-semibold ${st.tone}`}>{st.label}</span>
                              {sub.actionType === 'edit' && (
                                <span className="text-xs font-medium text-[#1D4ED8]">
                                  Proposta de alteração
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-[#64748B]">
                              {sub.storeName} · {sub.municipality}, {sub.province} · Recolha:{' '}
                              {sub.collectedAt}
                            </p>
                          </div>

                          <div className="text-left sm:text-right">
                            <p className="font-display text-base font-bold text-[#0B2545] tabular-nums">
                              {formatKwanza(sub.normalPriceKz)}
                            </p>
                            {sub.previousPriceKz && (
                              <p className="text-xs text-[#64748B] tabular-nums">
                                Anterior: {formatKwanza(sub.previousPriceKz)}
                              </p>
                            )}
                          </div>
                        </div>

                        {sub.reviewNote && (
                          <p className="rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] px-3 py-2 text-xs text-[#334155]">
                            <strong>Decisão administrativa:</strong> {sub.reviewNote}
                          </p>
                        )}

                        {sub.status === 'correction_requested' && (
                          <button
                            type="button"
                            onClick={() => startCorrection(sub)}
                            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-3.5 text-xs font-semibold text-white hover:bg-[#1E40AF]"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            Corrigir e reenviar
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {tab === 'approved' && publishedOffers.length > 0 && (
                <div className="space-y-3 pt-4">
                  <h3 className="font-display text-base font-bold text-[#0B2545]">
                    Publicações ativas (propor alteração de preço ou confirmar)
                  </h3>
                  <div className="divide-y divide-[#E2E8F0] rounded-2xl border border-[#E2E8F0] bg-white overflow-hidden">
                    {publishedOffers.map((offer) => (
                      <div
                        key={offer.id}
                        className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                      >
                        <div>
                          <p className="font-semibold text-sm text-[#0B2545]">{offer.storeName}</p>
                          <p className="text-xs text-[#64748B] tabular-nums">
                            Publicado: {formatKwanza(offer.normalPriceKz)} · Atualizado em{' '}
                            {formatUpdatedAt(offer.updatedAt || offer.lastConfirmedAt)}
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => void handleConfirmOnly(offer)}
                            className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-emerald-200 bg-[#ECFDF5] px-3 text-xs font-semibold text-[#047857]"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Confirmar stock
                          </button>
                          <button
                            type="button"
                            onClick={() => startEditApprovedOffer(offer)}
                            className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-[#CBD5E1] bg-white px-3 text-xs font-semibold text-[#0B2545]"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            Propor alteração
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>
          )}

          {tab === 'confirm' && (
            <section className="space-y-3">
              <div className="rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] px-4 py-3 text-xs text-[#0B2545]">
                A confirmação rápida renova a disponibilidade por 30 dias sem alterar o preço.
                Qualquer alteração de preço continua sujeita à aprovação administrativa.
              </div>
              {publishedOffers.length === 0 ? (
                <div className="rounded-2xl border border-[#E2E8F0] bg-white p-8 text-center text-sm text-[#475569]">
                  Sem publicações ativas para confirmar.
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3">
                    <label className="inline-flex items-center gap-2 text-xs font-medium text-[#0B2545] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={
                          publishedOffers.length > 0 &&
                          selectedConfirmIds.length === publishedOffers.length
                        }
                        onChange={(e) =>
                          setSelectedConfirmIds(
                            e.target.checked ? publishedOffers.map((o) => o.id) : []
                          )
                        }
                        className="h-4 w-4 accent-[#059669]"
                      />
                      Selecionar todas ({publishedOffers.length})
                    </label>
                    <button
                      type="button"
                      disabled={selectedConfirmIds.length === 0 || batchConfirming}
                      onClick={() =>
                        void handleBatchConfirmOnly(
                          publishedOffers.filter((o) => selectedConfirmIds.includes(o.id))
                        )
                      }
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#059669] px-4 text-xs font-semibold text-white hover:bg-[#047857] disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {batchConfirming
                        ? 'A confirmar...'
                        : `Confirmar selecionadas (${selectedConfirmIds.length})`}
                    </button>
                  </div>

                  <div className="divide-y divide-[#E2E8F0] rounded-2xl border border-[#E2E8F0] bg-white overflow-hidden">
                    {publishedOffers.map((offer) => {
                      const info = getOfferConfirmationInfo(offer);
                      const checked = selectedConfirmIds.includes(offer.id);
                      const linkedName = offers.find((o) => o.offer.id === offer.id)?.product?.name;
                      return (
                        <div
                          key={offer.id}
                          className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                        >
                          <div className="flex items-start gap-3 min-w-0">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) =>
                                setSelectedConfirmIds((prev) =>
                                  e.target.checked
                                    ? [...prev, offer.id]
                                    : prev.filter((id) => id !== offer.id)
                                )
                              }
                              aria-label={`Selecionar ${linkedName || offer.storeName}`}
                              className="mt-1 h-4 w-4 accent-[#059669] shrink-0"
                            />
                            <div className="min-w-0">
                              <p className="font-semibold text-sm text-[#0B2545] truncate">
                                {linkedName || offer.storeName}
                              </p>
                              <p className="text-xs text-[#64748B]">
                                {offer.storeName} · {formatKwanza(offer.normalPriceKz)} ·{' '}
                                <span
                                  className={
                                    info.tone === 'red'
                                      ? 'text-red-700 font-semibold'
                                      : info.tone === 'amber'
                                        ? 'text-amber-700 font-semibold'
                                        : 'text-[#047857]'
                                  }
                                >
                                  {info.label}
                                </span>
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleConfirmOnly(offer)}
                            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#059669] px-4 text-xs font-semibold text-white hover:bg-[#047857] shrink-0"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Confirmar disponibilidade
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </section>
          )}

          {tab === 'requests' && (
            <section className="space-y-4">
              <div>
                <h2 className="font-display text-lg font-bold text-[#0B2545]">
                  Produtos procurados
                </h2>
                <p className="mt-1 text-sm text-[#475569]">
                  Submeta um preço recolhido numa loja física para responder à procura dos
                  consumidores. Todas as publicações seguem para aprovação administrativa.
                </p>
              </div>

              {soughtProducts.length === 0 && requests.length === 0 ? (
                <div className="rounded-2xl border border-[#E2E8F0] bg-white p-8 text-center text-sm text-[#475569]">
                  Ainda não existem produtos procurados por consumidores.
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
                              {sp.municipality ? `${sp.municipality}, ` : ''}
                              {sp.province || 'Toda Angola'} ·{' '}
                              <strong className="text-[#0B2545] tabular-nums">{sp.searchCount}</strong>{' '}
                              {sp.searchCount === 1 ? 'pesquisa' : 'pesquisas'} ·{' '}
                              {formatUpdatedAt(sp.lastInterestAt)}
                            </p>
                          </div>
                        </div>

                        <div className="flex justify-end border-t border-[#F1F5F9] pt-3">
                          <button
                            type="button"
                            onClick={() => {
                              resetForm();
                              setProductName(sp.displayName);
                              if (sp.categoryId) setCategoryId(sp.categoryId);
                              setBrand(sp.brand || '');
                              setModel(sp.model || sp.displayName);
                              setSizeOrCapacity(sp.sizeOrCapacity || '');
                              if (sp.province) {
                                setProvince(sp.province);
                                setMunicipality(sp.municipality || getMunicipalitiesForProvince(sp.province)[0] || '');
                              }
                              setTab('add');
                              onToast('Dados preenchidos. Complete o estabelecimento, preço e envie para aprovação.', 'success');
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
                        <p className="font-semibold text-sm text-[#0B2545]">{r.title}</p>
                        <p className="text-xs text-[#64748B]">
                          Pedido manual · {r.brand ? `${r.brand} · ` : ''}
                          {r.province || 'Angola'} · {formatUpdatedAt(r.createdAt)}
                        </p>
                      </div>
                      <div className="flex justify-end border-t border-[#F1F5F9] pt-2.5">
                        <button
                          type="button"
                          onClick={() => {
                            resetForm();
                            setProductName(r.title);
                            if (r.categoryId) setCategoryId(r.categoryId);
                            setBrand(r.brand || '');
                            setModel(r.model || r.title);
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
        </>
      )}
    </div>
  );
};
