import React, { useEffect, useState } from 'react';
import {
  Bell,
  Building2,
  Calculator,
  ChevronRight,
  ClipboardCheck,
  Clock,
  LogOut,
  MapPin,
  Send,
  ShieldCheck,
  Store as StoreIcon,
  User as UserIcon,
} from 'lucide-react';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { ANGOLA_PROVINCES, getMunicipalitiesForProvince } from '../data/angolaLocations';
import { PRODUCT_CATEGORIES } from '../data/categories';
import { getRoleLabel } from '../lib/formatters';
import { ACCOUNT_TIERS } from '../lib/permissions';
import { validateProductRequestInput, validateProfileInput } from '../lib/validation';
import { isAdminAccount } from '../services/authService';
import {
  listMyProductRequests,
  submitProductRequest,
  updateConsumerProfile,
} from '../services/consumerService';
import type { AppRoute, CategoryDefinition, ProductRequest, UserProfile } from '../types/domain';

interface ProfilePageProps {
  user: {
    uid: string;
    email: string | null;
    emailVerified?: boolean;
    displayName: string | null;
    photoURL: string | null;
  } | null;
  profile: UserProfile | null;
  categories?: CategoryDefinition[];
  authBusy: boolean;
  authError: string | null;
  onSignIn: () => void;
  onSignOut: () => void;
  onRefreshProfile: () => Promise<void>;
  onOpenLocation: () => void;
  locationLabel: string;
  unreadNotificationsCount: number;
  historyCount: number;
  onNavigate: (route: AppRoute) => void;
  onToast: (message: string, tone?: 'success' | 'error') => void;
}

export const ProfilePage: React.FC<ProfilePageProps> = ({
  user,
  profile,
  categories,
  authBusy,
  authError,
  onSignIn,
  onSignOut,
  onRefreshProfile,
  onOpenLocation,
  locationLabel,
  unreadNotificationsCount,
  historyCount,
  onNavigate,
  onToast,
}) => {
  const activeCategories = categories && categories.length > 0 ? categories : PRODUCT_CATEGORIES;
  const [displayName, setDisplayName] = useState(profile?.displayName || user?.displayName || '');
  const [phone, setPhone] = useState(profile?.phone || '');
  const [province, setProvince] = useState(profile?.province || 'all');
  const [municipality, setMunicipality] = useState(profile?.municipality || 'all');
  const [locationConsent, setLocationConsent] = useState(Boolean(profile?.locationConsent));
  const [promoAlertsEnabled, setPromoAlertsEnabled] = useState(profile?.promoAlertsEnabled !== false);
  const [savingProfile, setSavingProfile] = useState(false);

  const [reqTitle, setReqTitle] = useState('');
  const [reqBrand, setReqBrand] = useState('');
  const [reqModel, setReqModel] = useState('');
  const [reqCategory, setReqCategory] = useState(PRODUCT_CATEGORIES[0].id);
  const [reqDetails, setReqDetails] = useState('');
  const [submittingReq, setSubmittingReq] = useState(false);
  const [myRequests, setMyRequests] = useState<ProductRequest[]>([]);

  useEffect(() => {
    setDisplayName(profile?.displayName || user?.displayName || '');
    setPhone(profile?.phone || '');
    setProvince(profile?.province || 'all');
    setMunicipality(profile?.municipality || 'all');
    setLocationConsent(Boolean(profile?.locationConsent));
    setPromoAlertsEnabled(profile?.promoAlertsEnabled !== false);
  }, [profile, user]);

  useEffect(() => {
    if (!user) {
      setMyRequests([]);
      return;
    }
    let active = true;
    listMyProductRequests(user.uid)
      .then((items) => {
        if (active) setMyRequests(items);
      })
      .catch(() => {
        // Non-blocking fetch
      });
    return () => {
      active = false;
    };
  }, [user]);

  const municipalities = province !== 'all' ? getMunicipalitiesForProvince(province) : [];

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    const validationError = validateProfileInput({
      displayName,
      phone,
      province: province === 'all' ? '' : province,
      municipality: municipality === 'all' ? '' : municipality,
    });
    if (validationError) {
      onToast(validationError, 'error');
      return;
    }

    setSavingProfile(true);
    try {
      await updateConsumerProfile(user.uid, {
        displayName,
        phone,
        province: province === 'all' ? '' : province,
        municipality: province === 'all' || municipality === 'all' ? '' : municipality,
        locationConsent,
        promoAlertsEnabled,
      });
      await onRefreshProfile();
      onToast('Perfil atualizado com sucesso.', 'success');
    } catch {
      onToast('Não foi possível guardar os dados do perfil.', 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onToast('Inicie sessão para enviar pedidos de produtos.', 'error');
      return;
    }

    const validationError = validateProductRequestInput({
      title: reqTitle,
      categoryId: reqCategory,
      brand: reqBrand,
      model: reqModel,
      details: reqDetails,
    });
    if (validationError) {
      onToast(validationError, 'error');
      return;
    }

    setSubmittingReq(true);
    try {
      await submitProductRequest(user.uid, {
        title: reqTitle,
        categoryId: reqCategory,
        brand: reqBrand,
        model: reqModel,
        province: province === 'all' ? '' : province,
        municipality: province === 'all' || municipality === 'all' ? '' : municipality,
        details: reqDetails,
      });
      setReqTitle('');
      setReqBrand('');
      setReqModel('');
      setReqDetails('');
      const refreshed = await listMyProductRequests(user.uid);
      setMyRequests(refreshed);
      onToast('Pedido registado para análise futura.', 'success');
    } catch {
      onToast('Não foi possível registar o pedido.', 'error');
    } finally {
      setSubmittingReq(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl px-4 md:px-6 py-6 md:py-10 space-y-8">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0B2545]">Perfil e conta</h1>
        <p className="mt-1.5 text-sm text-[#475569]">
          Gira os seus dados de consumidor, histórico, notificações e preferências de localização.
        </p>
      </div>

      {/* Authentication Card */}
      {!user ? (
        <section className="rounded-2xl border border-[#E2E8F0] bg-white p-6 md:p-8">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-6">
            <div className="max-w-lg">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#1D4ED8]">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                Autenticação segura Google
              </div>
              <h2 className="mt-2 font-display text-xl font-bold text-[#0B2545]">
                Entre como Consumidor
              </h2>
              <p className="mt-1.5 text-sm text-[#475569] leading-relaxed">
                Guarde produtos favoritos, consulte o histórico de pesquisas, receba notificações e
                sugira produtos que procura nas lojas físicas de Angola.
              </p>
              {authError && <p className="mt-3 text-sm font-medium text-red-700">{authError}</p>}
            </div>

            <button
              type="button"
              onClick={onSignIn}
              disabled={authBusy}
              className="inline-flex min-h-[48px] items-center justify-center gap-2.5 rounded-xl bg-[#1D4ED8] px-6 text-sm font-semibold text-white hover:bg-[#1E40AF] transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <UserIcon className="h-4 w-4" aria-hidden="true" />
              {authBusy ? 'A autenticar...' : 'Entrar com o Google'}
            </button>
          </div>
        </section>
      ) : (
        <>
          {/* Account Summary */}
          <section className="rounded-2xl border border-[#E2E8F0] bg-white p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex items-center gap-4 min-w-0">
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={profile?.displayName || user.displayName || 'Fotografia de perfil'}
                  referrerPolicy="no-referrer"
                  className="h-14 w-14 rounded-full object-cover border border-[#E2E8F0] shrink-0"
                />
              ) : (
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[#EFF6FF] text-[#1D4ED8]">
                  <UserIcon className="h-6 w-6" aria-hidden="true" />
                </div>
              )}
              <div className="min-w-0">
                <h2 className="font-display text-lg font-bold text-[#0B2545] truncate">
                  {profile?.displayName || user.displayName || 'Consumidor'}
                </h2>
                <p className="text-sm text-[#475569] truncate">{user.email}</p>
                <p className="mt-0.5 text-xs font-medium text-[#1D4ED8]">
                  Conta {getRoleLabel(profile?.role || 'consumer')}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onSignOut}
              disabled={authBusy}
              className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl border border-[#CBD5E1] px-4 text-sm font-semibold text-[#475569] hover:bg-[#F1F5F9] whitespace-nowrap shrink-0"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              Terminar sessão
            </button>
          </section>

          {/* Quick Consumer Area Links */}
          <section className="divide-y divide-[#E2E8F0] rounded-2xl border border-[#E2E8F0] bg-white overflow-hidden">
            <button
              type="button"
              onClick={() => onNavigate({ view: 'shopping_lists' })}
              className="flex w-full min-h-[60px] items-center justify-between gap-4 px-5 py-3.5 text-left hover:bg-[#F8FAFC] transition-colors"
            >
              <span className="flex items-center gap-3">
                <Calculator className="h-5 w-5 text-[#059669]" aria-hidden="true" />
                <span>
                  <span className="block text-sm font-semibold text-[#0B2545]">
                    Quanto posso poupar? (Listas)
                  </span>
                  <span className="block text-xs text-[#64748B]">
                    Compare o total da sua lista entre lojas físicas e poupança potencial
                  </span>
                </span>
              </span>
              <ChevronRight className="h-5 w-5 text-[#94A3B8]" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => onNavigate({ view: 'history' })}
              className="flex w-full min-h-[60px] items-center justify-between gap-4 px-5 py-3.5 text-left hover:bg-[#F8FAFC] transition-colors"
            >
              <span className="flex items-center gap-3">
                <Clock className="h-5 w-5 text-[#1D4ED8]" aria-hidden="true" />
                <span>
                  <span className="block text-sm font-semibold text-[#0B2545]">
                    Histórico de pesquisas
                  </span>
                  <span className="block text-xs text-[#64748B] tabular-nums">
                    {historyCount} {historyCount === 1 ? 'registo' : 'registos'}
                  </span>
                </span>
              </span>
              <ChevronRight className="h-5 w-5 text-[#94A3B8]" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => onNavigate({ view: 'notifications' })}
              className="flex w-full min-h-[60px] items-center justify-between gap-4 px-5 py-3.5 text-left hover:bg-[#F8FAFC] transition-colors"
            >
              <span className="flex items-center gap-3">
                <Bell className="h-5 w-5 text-[#1D4ED8]" aria-hidden="true" />
                <span>
                  <span className="block text-sm font-semibold text-[#0B2545]">Notificações</span>
                  <span className="block text-xs text-[#64748B] tabular-nums">
                    {unreadNotificationsCount > 0
                      ? `${unreadNotificationsCount} por ler`
                      : 'Tudo lido'}
                  </span>
                </span>
              </span>
              <ChevronRight className="h-5 w-5 text-[#94A3B8]" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={onOpenLocation}
              className="flex w-full min-h-[60px] items-center justify-between gap-4 px-5 py-3.5 text-left hover:bg-[#F8FAFC] transition-colors"
            >
              <span className="flex items-center gap-3">
                <MapPin className="h-5 w-5 text-[#1D4ED8]" aria-hidden="true" />
                <span>
                  <span className="block text-sm font-semibold text-[#0B2545]">
                    Localização de pesquisa
                  </span>
                  <span className="block text-xs text-[#64748B]">{locationLabel}</span>
                </span>
              </span>
              <ChevronRight className="h-5 w-5 text-[#94A3B8]" aria-hidden="true" />
            </button>
          </section>

          {/* Etapa 2 Workspaces & Store Application */}
          <section className="divide-y divide-[#E2E8F0] rounded-2xl border border-[#E2E8F0] bg-white overflow-hidden">
            {isAdminAccount(user, profile) && (
              <button
                type="button"
                onClick={() => onNavigate({ view: 'admin_panel' })}
                className="flex w-full min-h-[60px] items-center justify-between gap-4 px-5 py-3.5 text-left hover:bg-[#F8FAFC] transition-colors"
              >
                <span className="flex items-center gap-3">
                  <ShieldCheck className="h-5 w-5 text-[#0B2545]" aria-hidden="true" />
                  <span>
                    <span className="block text-sm font-semibold text-[#0B2545]">
                      Central de Administração e Aprovações
                    </span>
                    <span className="block text-xs text-[#64748B]">
                      Validar lojas, submissões de cooperadores, autorizações e auditoria
                    </span>
                  </span>
                </span>
                <ChevronRight className="h-5 w-5 text-[#94A3B8]" aria-hidden="true" />
              </button>
            )}

            {profile?.role === 'store' && (
              <button
                type="button"
                onClick={() => onNavigate({ view: 'store_panel' })}
                className="flex w-full min-h-[60px] items-center justify-between gap-4 px-5 py-3.5 text-left hover:bg-[#F8FAFC] transition-colors"
              >
                <span className="flex items-center gap-3">
                  <StoreIcon className="h-5 w-5 text-[#059669]" aria-hidden="true" />
                  <span>
                    <span className="block text-sm font-semibold text-[#0B2545]">
                      Painel da Loja verificada
                    </span>
                    <span className="block text-xs text-[#64748B]">
                      Publicar produtos diretamente, promoções e histórico de preços
                    </span>
                  </span>
                </span>
                <ChevronRight className="h-5 w-5 text-[#94A3B8]" aria-hidden="true" />
              </button>
            )}

            {(isAdminAccount(user, profile) || Boolean(profile?.marketCollaboratorAuthId)) && (
              <button
                type="button"
                onClick={() => onNavigate({ view: 'market_panel' })}
                className="flex w-full min-h-[60px] items-center justify-between gap-4 px-5 py-3.5 text-left hover:bg-[#F8FAFC] transition-colors"
              >
                <span className="flex items-center gap-3">
                  <Building2 className="h-5 w-5 text-[#1D4ED8]" aria-hidden="true" />
                  <span>
                    <span className="block text-sm font-semibold text-[#0B2545]">
                      Painel dos Mercados Específicos
                    </span>
                    <span className="block text-xs text-[#64748B]">
                      {isAdminAccount(user, profile)
                        ? 'Publicação direta em todos os mercados com localização interna'
                        : 'Publicar e atualizar preços nos seus mercados atribuídos'}
                    </span>
                  </span>
                </span>
                <ChevronRight className="h-5 w-5 text-[#94A3B8]" aria-hidden="true" />
              </button>
            )}

            {(profile?.role === 'cooperator' || isAdminAccount(user, profile)) && (
              <button
                type="button"
                onClick={() => onNavigate({ view: 'cooperator_panel' })}
                className="flex w-full min-h-[60px] items-center justify-between gap-4 px-5 py-3.5 text-left hover:bg-[#F8FAFC] transition-colors"
              >
                <span className="flex items-center gap-3">
                  <ClipboardCheck className="h-5 w-5 text-[#1D4ED8]" aria-hidden="true" />
                  <span>
                    <span className="block text-sm font-semibold text-[#0B2545]">
                      Painel do Cooperador
                    </span>
                    <span className="block text-xs text-[#64748B]">
                      {isAdminAccount(user, profile)
                        ? 'Todas as funções de colaborador com publicação direta no Mercado Geral'
                        : 'Submeter preços para aprovação, confirmar stock e ver estado das recolhas'}
                    </span>
                  </span>
                </span>
                <ChevronRight className="h-5 w-5 text-[#94A3B8]" aria-hidden="true" />
              </button>
            )}

            <button
              type="button"
              onClick={() => onNavigate({ view: 'store_apply' })}
              className="flex w-full min-h-[60px] items-center justify-between gap-4 px-5 py-3.5 text-left hover:bg-[#F8FAFC] transition-colors"
            >
              <span className="flex items-center gap-3">
                <StoreIcon className="h-5 w-5 text-[#1D4ED8]" aria-hidden="true" />
                <span>
                  <span className="block text-sm font-semibold text-[#0B2545]">
                    {profile?.role === 'store'
                      ? 'Consultar candidatura da loja'
                      : 'Candidatar loja física a verificada'}
                  </span>
                  <span className="block text-xs text-[#64748B]">
                    Submeta documentos legais para análise da equipa PreçoCerto
                  </span>
                </span>
              </span>
              <ChevronRight className="h-5 w-5 text-[#94A3B8]" aria-hidden="true" />
            </button>
          </section>

          {/* Edit Consumer Profile */}
          <section className="rounded-2xl border border-[#E2E8F0] bg-white p-6">
            <h2 className="font-display text-lg font-bold text-[#0B2545]">Dados básicos</h2>
            <form onSubmit={handleSaveProfile} className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="prof-name" className="block text-sm font-medium text-[#0B2545]">
                  Nome
                </label>
                <input
                  id="prof-name"
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  maxLength={100}
                  required
                  className="mt-1.5 w-full min-h-[44px] rounded-xl border border-[#CBD5E1] px-3.5 text-sm text-[#0F172A]"
                />
              </div>

              <div>
                <label htmlFor="prof-phone" className="block text-sm font-medium text-[#0B2545]">
                  Telefone (opcional)
                </label>
                <input
                  id="prof-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  maxLength={32}
                  placeholder="+244 9XX XXX XXX"
                  className="mt-1.5 w-full min-h-[44px] rounded-xl border border-[#CBD5E1] px-3.5 text-sm text-[#0F172A]"
                />
              </div>

              <div>
                <label htmlFor="prof-province" className="block text-sm font-medium text-[#0B2545]">
                  Província habitual
                </label>
                <select
                  id="prof-province"
                  value={province}
                  onChange={(e) => {
                    setProvince(e.target.value);
                    setMunicipality('all');
                  }}
                  className="mt-1.5 w-full min-h-[44px] rounded-xl border border-[#CBD5E1] bg-white px-3.5 text-sm text-[#0F172A]"
                >
                  <option value="all">Não definida</option>
                  {ANGOLA_PROVINCES.map((p) => (
                    <option key={p.name} value={p.name}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="prof-municipality" className="block text-sm font-medium text-[#0B2545]">
                  Município habitual
                </label>
                <select
                  id="prof-municipality"
                  value={municipality}
                  onChange={(e) => setMunicipality(e.target.value)}
                  disabled={province === 'all'}
                  className="mt-1.5 w-full min-h-[44px] rounded-xl border border-[#CBD5E1] bg-white px-3.5 text-sm text-[#0F172A] disabled:bg-[#F1F5F9] disabled:text-[#64748B]"
                >
                  <option value="all">Todos os municípios</option>
                  {municipalities.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2 space-y-2.5">
                <label className="flex cursor-pointer items-center gap-2.5 text-sm text-[#334155]">
                  <input
                    type="checkbox"
                    checked={locationConsent}
                    onChange={(e) => setLocationConsent(e.target.checked)}
                    className="h-4 w-4 accent-[#1D4ED8]"
                  />
                  Aceito que a minha província habitual seja usada para melhorar os filtros de pesquisa.
                </label>
                <label className="flex cursor-pointer items-center gap-2.5 text-sm text-[#334155]">
                  <input
                    type="checkbox"
                    checked={promoAlertsEnabled}
                    onChange={(e) => setPromoAlertsEnabled(e.target.checked)}
                    className="h-4 w-4 accent-[#059669]"
                  />
                  Receber notificações quando produtos que pesquisei entrarem em promoção real.
                </label>
              </div>

              <div className="sm:col-span-2 flex justify-end">
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="min-h-[44px] rounded-xl bg-[#0B2545] px-6 text-sm font-semibold text-white hover:bg-[#13355E] disabled:opacity-60"
                >
                  {savingProfile ? 'A guardar...' : 'Guardar alterações'}
                </button>
              </div>
            </form>
          </section>

          {/* Product Request Form (foundation for Etapas 2-4 "Produtos procurados") */}
          <section className="rounded-2xl border border-[#E2E8F0] bg-white p-6">
            <h2 className="font-display text-lg font-bold text-[#0B2545]">
              Sugerir produto procurado
            </h2>
            <p className="mt-1 text-sm text-[#475569]">
              Não encontrou o artigo que procura? Registe o pedido na base de dados para ser
              priorizado pelas lojas verificadas e cooperadores.
            </p>
            <form onSubmit={handleSubmitRequest} className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label htmlFor="req-title" className="block text-sm font-medium text-[#0B2545]">
                  Nome do produto
                </label>
                <input
                  id="req-title"
                  type="text"
                  value={reqTitle}
                  onChange={(e) => setReqTitle(e.target.value)}
                  maxLength={140}
                  required
                  placeholder="Ex.: Samsung Galaxy A15 128 GB"
                  className="mt-1.5 w-full min-h-[44px] rounded-xl border border-[#CBD5E1] px-3.5 text-sm text-[#0F172A]"
                />
              </div>
              <div>
                <label htmlFor="req-cat" className="block text-sm font-medium text-[#0B2545]">
                  Categoria
                </label>
                <select
                  id="req-cat"
                  value={reqCategory}
                  onChange={(e) => setReqCategory(e.target.value)}
                  className="mt-1.5 w-full min-h-[44px] rounded-xl border border-[#CBD5E1] bg-white px-3.5 text-sm text-[#0F172A]"
                >
                  {activeCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.shortName}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="req-brand" className="block text-sm font-medium text-[#0B2545]">
                  Marca (opcional)
                </label>
                <input
                  id="req-brand"
                  type="text"
                  value={reqBrand}
                  onChange={(e) => setReqBrand(e.target.value)}
                  maxLength={80}
                  className="mt-1.5 w-full min-h-[44px] rounded-xl border border-[#CBD5E1] px-3.5 text-sm text-[#0F172A]"
                />
              </div>
              <div>
                <label htmlFor="req-model" className="block text-sm font-medium text-[#0B2545]">
                  Modelo / capacidade (opcional)
                </label>
                <input
                  id="req-model"
                  type="text"
                  value={reqModel}
                  onChange={(e) => setReqModel(e.target.value)}
                  maxLength={80}
                  placeholder="Ex.: 128 GB, 25 kg, 125 cc"
                  className="mt-1.5 w-full min-h-[44px] rounded-xl border border-[#CBD5E1] px-3.5 text-sm text-[#0F172A]"
                />
              </div>
              <div>
                <label htmlFor="req-details" className="block text-sm font-medium text-[#0B2545]">
                  Notas adicionais (opcional)
                </label>
                <input
                  id="req-details"
                  type="text"
                  value={reqDetails}
                  onChange={(e) => setReqDetails(e.target.value)}
                  maxLength={400}
                  className="mt-1.5 w-full min-h-[44px] rounded-xl border border-[#CBD5E1] px-3.5 text-sm text-[#0F172A]"
                />
              </div>
              <div className="sm:col-span-2 flex justify-end">
                <button
                  type="submit"
                  disabled={submittingReq}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#1D4ED8] px-5 text-sm font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-60"
                >
                  <Send className="h-4 w-4" aria-hidden="true" />
                  {submittingReq ? 'A enviar...' : 'Registar pedido'}
                </button>
              </div>
            </form>

            {myRequests.length > 0 && (
              <div className="mt-6 pt-5 border-t border-[#F1F5F9]">
                <h3 className="text-sm font-semibold text-[#0B2545]">Os seus pedidos recentes</h3>
                <ul className="mt-3 divide-y divide-[#F1F5F9] text-sm">
                  {myRequests.slice(0, 5).map((req) => (
                    <li key={req.id} className="py-2.5 flex items-center justify-between gap-3">
                      <span className="text-[#0F172A] truncate">{req.title}</span>
                      <span className="text-xs font-medium text-[#64748B] whitespace-nowrap">
                        {req.status === 'pending' ? 'Pendente' : req.status}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        </>
      )}

      {/* 4 Account Types Architecture Roadmap */}
      <section className="space-y-4">
        <div>
          <h2 className="font-display text-lg font-bold text-[#0B2545]">
            Tipos de conta preparados na arquitetura
          </h2>
          <p className="mt-1 text-sm text-[#475569]">
            O sistema de permissões Firebase já contempla os quatro perfis previstos para a evolução
            da plataforma.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {ACCOUNT_TIERS.map((tier) => (
            <div
              key={tier.role}
              className="rounded-2xl border border-[#E2E8F0] bg-white p-5 flex flex-col gap-2"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-base font-semibold text-[#0B2545]">
                  {tier.title}
                </h3>
                <span
                  className={`text-xs font-medium whitespace-nowrap ${
                    tier.availableNow ? 'text-[#047857]' : 'text-[#64748B]'
                  }`}
                >
                  {tier.availableNow ? 'Ativo agora' : tier.stage}
                </span>
              </div>
              <p className="text-sm text-[#475569] leading-relaxed">{tier.summary}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Public Store Application callout when signed out */}
      {!user && (
        <section className="rounded-2xl border border-[#E2E8F0] bg-white p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="max-w-lg">
            <h2 className="font-display text-base font-bold text-[#0B2545]">
              Tem uma loja física legalizada em Angola?
            </h2>
            <p className="mt-1 text-sm text-[#475569]">
              Candidate o seu estabelecimento ao selo de verificação documental PreçoCerto e
              publique preços diretamente no catálogo.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate({ view: 'store_apply' })}
            className="min-h-[44px] rounded-xl bg-[#0B2545] px-5 text-sm font-semibold text-white hover:bg-[#13355E] whitespace-nowrap shrink-0"
          >
            Candidatar loja física
          </button>
        </section>
      )}

      <PWAInstallButton variant="card" />
    </div>
  );
};
