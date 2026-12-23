import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Edit3,
  Eye,
  FileText,
  Flag,
  FolderPlus,
  History,
  Lock,
  Package,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Store as StoreIcon,
  Trash2,
  UserPlus,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { CATEGORY_ICON_KEYS, CategoryIcon } from '../components/CategoryIcon';
import { ProductImage } from '../components/ProductImage';
import { ANGOLA_PROVINCES, getMunicipalitiesForProvince } from '../data/angolaLocations';
import {
  formatKwanza,
  formatUpdatedAt,
  getPrivateDocLabel,
  getReportReasonLabel,
  getReportStatusLabel,
  getSoughtStatusLabel,
  getStoreApplicationStatusLabel,
  getSubmissionStatusLabel,
} from '../lib/formatters';
import { getPromotionStatus } from '../lib/availability';
import {
  authorizeCooperatorEmail,
  decideCooperatorSubmission,
  decideStoreApplication,
  listAllAuthorizedCooperators,
  listAllCooperatorSubmissions,
  listAllOffersAdmin,
  listAllProductsAdmin,
  listAllStoreApplications,
  listAllStoresAdmin,
  listAllUsersAdmin,
  listAuditLogsAdmin,
  toggleCooperatorAuthStatus,
  toggleOfferStatusAdmin,
  toggleStoreStatusAdmin,
} from '../services/adminService';
import { isAdminAccount } from '../services/authService';
import {
  deleteCategoryAdmin,
  listManagedCategories,
  saveCategoryAdmin,
  seedDefaultCategoriesAdmin,
  toggleCategoryActiveAdmin,
} from '../services/categoryService';
import {
  deleteMarketOfferAdmin,
  listAllMarketsAdmin,
  listMarketCollaboratorsAdmin,
  saveMarketAdmin,
  saveMarketCollaboratorAdmin,
  seedInitialMarketsAdmin,
  toggleMarketCollaboratorStatusAdmin,
  toggleMarketStatusAdmin,
} from '../services/marketService';
import { listAllReportsAdmin, resolveReportAdmin } from '../services/reportService';
import { listSoughtProducts } from '../services/soughtService';
import { listApplicationDocuments } from '../services/storeService';
import type {
  AppRoute,
  AuditLog,
  AuthorizedCooperator,
  CooperatorSubmission,
  ManagedCategory,
  MarketCollaboratorAuth,
  Offer,
  PrivateDocument,
  Product,
  Report,
  ReportStatus,
  SoughtProduct,
  SpecificMarket,
  Store,
  StoreApplication,
  StoreApplicationStatus,
  SubmissionStatus,
  UserProfile,
} from '../types/domain';

type AdminTab =
  | 'dashboard'
  | 'submissions'
  | 'applications'
  | 'cooperators'
  | 'markets'
  | 'market_collabs'
  | 'sought'
  | 'reports'
  | 'categories'
  | 'moderation'
  | 'audit';

interface AdminPanelPageProps {
  user: { uid: string; email: string | null; emailVerified?: boolean; displayName: string | null } | null;
  profile: UserProfile | null;
  onRefreshCatalog: () => Promise<void>;
  onNavigate: (route: AppRoute) => void;
  onToast: (message: string, tone?: 'success' | 'error') => void;
}

const ADMIN_TABS: { id: AdminTab; label: string }[] = [
  { id: 'dashboard', label: 'Resumo' },
  { id: 'submissions', label: 'Aprovações' },
  { id: 'applications', label: 'Candidaturas' },
  { id: 'cooperators', label: 'Cooperadores' },
  { id: 'markets', label: 'Mercados' },
  { id: 'market_collabs', label: 'Colab. Mercados' },
  { id: 'sought', label: 'Produtos Procurados' },
  { id: 'reports', label: 'Denúncias' },
  { id: 'categories', label: 'Categorias' },
  { id: 'moderation', label: 'Produtos e Lojas' },
  { id: 'audit', label: 'Auditoria' },
];

export const AdminPanelPage: React.FC<AdminPanelPageProps> = ({
  user,
  profile,
  onRefreshCatalog,
  onNavigate,
  onToast,
}) => {
  const isAdmin = isAdminAccount(user, profile);

  const [tab, setTab] = useState<AdminTab>('dashboard');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [usersList, setUsersList] = useState<UserProfile[]>([]);
  const [productsList, setProductsList] = useState<Product[]>([]);
  const [applications, setApplications] = useState<StoreApplication[]>([]);
  const [cooperators, setCooperators] = useState<AuthorizedCooperator[]>([]);
  const [submissions, setSubmissions] = useState<CooperatorSubmission[]>([]);
  const [stores, setStores] = useState<Store[]>([]);
  const [offers, setOffers] = useState<Offer[]>([]);
  const [soughtProducts, setSoughtProducts] = useState<SoughtProduct[]>([]);
  const [reports, setReports] = useState<Report[]>([]);
  const [categories, setCategories] = useState<ManagedCategory[]>([]);
  const [marketsList, setMarketsList] = useState<SpecificMarket[]>([]);
  const [marketCollabs, setMarketCollabs] = useState<MarketCollaboratorAuth[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);

  const [subFilter, setSubFilter] = useState<SubmissionStatus | 'all'>('pending');
  const [appFilter, setAppFilter] = useState<StoreApplicationStatus | 'all'>('pending');
  const [reportFilter, setReportFilter] = useState<ReportStatus | 'all'>('pending');
  const [soughtFilter, setSoughtFilter] = useState<'all' | 'searching' | 'partially_fulfilled' | 'found'>('all');

  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [reportNotes, setReportNotes] = useState<Record<string, string>>({});
  const [moderationQuery, setModerationQuery] = useState('');

  // Private documents viewer modal
  const [docsModalApp, setDocsModalApp] = useState<StoreApplication | null>(null);
  const [docsLoading, setDocsLoading] = useState(false);
  const [docsList, setDocsList] = useState<PrivateDocument[]>([]);

  // Image lightbox modal
  const [previewImage, setPreviewImage] = useState<{ src: string; title: string } | null>(null);

  // Manual cooperator authorization form
  const [coopFullName, setCoopFullName] = useState('');
  const [coopEmail, setCoopEmail] = useState('');
  const [coopNotes, setCoopNotes] = useState('');
  const [coopSubmitting, setCoopSubmitting] = useState(false);

  // Category editor form (24 categories + iconKey + imageUrl + nestedSubcategories)
  const [catEditId, setCatEditId] = useState<string | null>(null);
  const [catName, setCatName] = useState('');
  const [catShortName, setCatShortName] = useState('');
  const [catDescription, setCatDescription] = useState('');
  const [catIconKey, setCatIconKey] = useState('shopping-basket');
  const [catImageUrl, setCatImageUrl] = useState('');
  const [catSubcategories, setCatSubcategories] = useState('');
  const [catNestedText, setCatNestedText] = useState('');
  const [catSortOrder, setCatSortOrder] = useState('1');
  const [catActive, setCatActive] = useState(true);
  const [catSaving, setCatSaving] = useState(false);
  const [catDeleteConfirmId, setCatDeleteConfirmId] = useState<string | null>(null);

  // Specific Markets editor form
  const [mktEditId, setMktEditId] = useState<string | null>(null);
  const [mktName, setMktName] = useState('');
  const [mktDescription, setMktDescription] = useState('');
  const [mktImageUrl, setMktImageUrl] = useState('');
  const [mktProvince, setMktProvince] = useState('Luanda');
  const [mktMunicipality, setMktMunicipality] = useState('Luanda');
  const [mktDistrict, setMktDistrict] = useState('');
  const [mktNeighborhood, setMktNeighborhood] = useState('');
  const [mktStreet, setMktStreet] = useState('');
  const [mktBuildingRef, setMktBuildingRef] = useState('');
  const [mktHowToGetThere, setMktHowToGetThere] = useState('');
  const [mktLat, setMktLat] = useState('');
  const [mktLng, setMktLng] = useState('');
  const [mktPhone, setMktPhone] = useState('');
  const [mktEmail, setMktEmail] = useState('');
  const [mktHours, setMktHours] = useState('');
  const [mktStatus, setMktStatus] = useState<'active' | 'inactive'>('active');
  const [mktSaving, setMktSaving] = useState(false);

  // Market Collaborator editor form
  const [mcEditId, setMcEditId] = useState<string | null>(null);
  const [mcFullName, setMcFullName] = useState('');
  const [mcEmail, setMcEmail] = useState('');
  const [mcNotes, setMcNotes] = useState('');
  const [mcMarketIds, setMcMarketIds] = useState<string[]>([]);
  const [mcSaving, setMcSaving] = useState(false);

  // Confirm delete offer inline (no window.confirm)
  const [offerDeleteConfirmId, setOfferDeleteConfirmId] = useState<string | null>(null);

  const loadAdminData = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    try {
      const [
        usersData,
        prodsData,
        appsData,
        coopData,
        subData,
        storeData,
        offerData,
        soughtData,
        reportData,
        catData,
        mktData,
        mcData,
        logData,
      ] = await Promise.all([
        listAllUsersAdmin(),
        listAllProductsAdmin(),
        listAllStoreApplications(),
        listAllAuthorizedCooperators(),
        listAllCooperatorSubmissions(),
        listAllStoresAdmin(),
        listAllOffersAdmin(),
        listSoughtProducts(100),
        listAllReportsAdmin(),
        listManagedCategories(),
        listAllMarketsAdmin().catch(() => []),
        listMarketCollaboratorsAdmin().catch(() => []),
        listAuditLogsAdmin(),
      ]);
      setUsersList(usersData);
      setProductsList(prodsData);
      setApplications(appsData);
      setCooperators(coopData);
      setSubmissions(subData);
      setStores(storeData);
      setOffers(offerData);
      setSoughtProducts(soughtData);
      setReports(reportData);
      setCategories(catData);
      setMarketsList(mktData);
      setMarketCollabs(mcData);
      setAuditLogs(logData);
    } catch {
      onToast('Não foi possível carregar os dados da administração.', 'error');
    } finally {
      setLoading(false);
    }
  }, [isAdmin, onToast]);

  useEffect(() => {
    void loadAdminData();
  }, [loadAdminData]);

  const counts = useMemo(() => {
    const activeOffersList = offers.filter((o) => o.status === 'active');
    const availableProducts = activeOffersList.filter(
      (o) => o.availabilityStatus === 'available' || o.availabilityStatus === 'low_stock'
    ).length;
    const unavailableProducts = activeOffersList.filter(
      (o) => o.availabilityStatus === 'out_of_stock' || o.availabilityStatus === 'needs_confirmation'
    ).length;
    const activePromos = activeOffersList.filter(
      (o) =>
        (o.availabilityStatus === 'available' || o.availabilityStatus === 'low_stock') &&
        getPromotionStatus(o).isActiveNow
    ).length;

    return {
      totalConsumers: usersList.filter((u) => u.role === 'consumer').length,
      totalStores: stores.length,
      pendingApps: applications.filter((a) => a.status === 'pending' || a.status === 'under_review').length,
      approvedStores: stores.filter((s) => s.verificationStatus === 'approved').length,
      activeCoops: cooperators.filter((c) => c.status === 'active').length,
      totalProducts: productsList.length,
      pendingSubs: submissions.filter((s) => s.status === 'pending').length,
      soughtCount: soughtProducts.length,
      soughtSearching: soughtProducts.filter((s) => s.status === 'searching').length,
      soughtFound: soughtProducts.filter((s) => s.status === 'found').length,
      availableProducts,
      unavailableProducts,
      activePromos,
      pendingReports: reports.filter((r) => r.status === 'pending' || r.status === 'under_review').length,
      activeOffers: activeOffersList.length,
    };
  }, [usersList, productsList, applications, submissions, cooperators, stores, offers, soughtProducts, reports]);

  const coopPerformance = useMemo(() => {
    const map = new Map<
      string,
      { total: number; approved: number; pending: number; rejected: number; correction: number }
    >();
    for (const sub of submissions) {
      const key = sub.cooperatorEmail.toLowerCase();
      const current = map.get(key) || {
        total: 0,
        approved: 0,
        pending: 0,
        rejected: 0,
        correction: 0,
      };
      current.total += 1;
      if (sub.status === 'approved') current.approved += 1;
      else if (sub.status === 'pending') current.pending += 1;
      else if (sub.status === 'rejected') current.rejected += 1;
      else if (sub.status === 'correction_requested') current.correction += 1;
      map.set(key, current);
    }
    return map;
  }, [submissions]);

  const filteredSubmissions = useMemo(
    () => (subFilter === 'all' ? submissions : submissions.filter((s) => s.status === subFilter)),
    [submissions, subFilter]
  );

  const filteredApplications = useMemo(
    () => (appFilter === 'all' ? applications : applications.filter((a) => a.status === appFilter)),
    [applications, appFilter]
  );

  const filteredReports = useMemo(
    () => (reportFilter === 'all' ? reports : reports.filter((r) => r.status === reportFilter)),
    [reports, reportFilter]
  );

  const filteredSought = useMemo(
    () =>
      soughtFilter === 'all'
        ? soughtProducts
        : soughtProducts.filter((s) => s.status === soughtFilter),
    [soughtProducts, soughtFilter]
  );

  const filteredStores = useMemo(() => {
    const q = moderationQuery.trim().toLowerCase();
    if (!q) return stores;
    return stores.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.province.toLowerCase().includes(q) ||
        s.municipality.toLowerCase().includes(q)
    );
  }, [stores, moderationQuery]);

  const filteredOffers = useMemo(() => {
    const q = moderationQuery.trim().toLowerCase();
    if (!q) return offers.slice(0, 60);
    return offers
      .filter(
        (o) =>
          o.storeName.toLowerCase().includes(q) ||
          o.province.toLowerCase().includes(q) ||
          o.municipality.toLowerCase().includes(q) ||
          o.equivalenceKey.toLowerCase().includes(q)
      )
      .slice(0, 60);
  }, [offers, moderationQuery]);

  const filteredProducts = useMemo(() => {
    const q = moderationQuery.trim().toLowerCase();
    if (!q) return productsList.slice(0, 60);
    return productsList
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.brand.toLowerCase().includes(q) ||
          p.model.toLowerCase().includes(q) ||
          p.categoryId.toLowerCase().includes(q)
      )
      .slice(0, 60);
  }, [productsList, moderationQuery]);

  const openDocumentsModal = async (app: StoreApplication) => {
    setDocsModalApp(app);
    setDocsLoading(true);
    setDocsList([]);
    try {
      const items = await listApplicationDocuments(app.id);
      setDocsList(items);
    } catch {
      onToast('Não foi possível abrir os documentos privados.', 'error');
    } finally {
      setDocsLoading(false);
    }
  };

  const handleAuthorizeCooperator = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const cleanName = coopFullName.trim();
    const cleanEmail = coopEmail.trim().toLowerCase();
    if (!cleanName || !cleanEmail.includes('@')) {
      onToast('Indique o nome completo e um email Google válido.', 'error');
      return;
    }
    if (cooperators.some((c) => c.email.toLowerCase() === cleanEmail && c.status === 'active')) {
      onToast('Este email Google já possui autorização ativa.', 'error');
      return;
    }

    setCoopSubmitting(true);
    try {
      await authorizeCooperatorEmail({
        fullName: cleanName,
        email: cleanEmail,
        notes: coopNotes,
        adminUid: user.uid,
        adminEmail: user.email || '',
      });
      setCoopFullName('');
      setCoopEmail('');
      setCoopNotes('');
      onToast('Cooperador autorizado com sucesso.', 'success');
      await loadAdminData();
    } catch {
      onToast('Não foi possível registar a autorização.', 'error');
    } finally {
      setCoopSubmitting(false);
    }
  };

  const handleToggleCoopStatus = async (item: AuthorizedCooperator) => {
    if (!user) return;
    const nextStatus = item.status === 'active' ? 'revoked' : 'active';
    setBusyId(item.id);
    try {
      await toggleCooperatorAuthStatus(item, nextStatus, user.uid, user.email || '');
      onToast(
        nextStatus === 'active' ? 'Autorização reativada.' : 'Acesso de cooperador revogado.',
        'success'
      );
      await loadAdminData();
    } catch {
      onToast('Não foi possível alterar o estado do cooperador.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleDecideApplication = async (
    app: StoreApplication,
    status: StoreApplicationStatus
  ) => {
    if (!user) return;
    const note = (reviewNotes[app.id] || '').trim();
    if ((status === 'rejected' || status === 'correction_requested' || status === 'suspended') && !note) {
      onToast('Escreva uma observação ou motivo antes de confirmar esta decisão.', 'error');
      return;
    }
    setBusyId(app.id);
    try {
      await decideStoreApplication({
        application: app,
        status,
        reviewNote: note,
        adminUid: user.uid,
        adminEmail: user.email || '',
      });
      onToast(`Candidatura atualizada: ${getStoreApplicationStatusLabel(status).label}.`, 'success');
      setReviewNotes((prev) => ({ ...prev, [app.id]: '' }));
      await Promise.all([loadAdminData(), onRefreshCatalog()]);
    } catch {
      onToast('Não foi possível registar a decisão da candidatura.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleDecideSubmission = async (
    submission: CooperatorSubmission,
    decision: 'approved' | 'rejected' | 'correction_requested'
  ) => {
    if (!user) return;
    const note = (reviewNotes[submission.id] || '').trim();
    if ((decision === 'rejected' || decision === 'correction_requested') && !note) {
      onToast('Indique o motivo da rejeição ou os ajustes necessários.', 'error');
      return;
    }
    setBusyId(submission.id);
    try {
      await decideCooperatorSubmission({
        submission,
        decision,
        reviewNote: note,
        adminUid: user.uid,
        adminEmail: user.email || '',
      });
      onToast(
        decision === 'approved'
          ? 'Publicação aprovada e visível para os consumidores.'
          : decision === 'rejected'
          ? 'Submissão rejeitada.'
          : 'Correção solicitada ao cooperador.',
        'success'
      );
      setReviewNotes((prev) => ({ ...prev, [submission.id]: '' }));
      await Promise.all([loadAdminData(), onRefreshCatalog()]);
    } catch {
      onToast('Não foi possível processar a submissão.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleResolveReport = async (report: Report, status: ReportStatus) => {
    if (!user) return;
    const note = (reportNotes[report.id] || '').trim();
    if ((status === 'resolved' || status === 'dismissed') && !note) {
      onToast('Registe uma nota de resolução antes de concluir a denúncia.', 'error');
      return;
    }
    setBusyId(report.id);
    try {
      await resolveReportAdmin({
        report,
        status,
        resolutionNote: note,
        adminUid: user.uid,
        adminEmail: user.email || '',
      });
      onToast(`Denúncia atualizada: ${getReportStatusLabel(status).label}.`, 'success');
      setReportNotes((prev) => ({ ...prev, [report.id]: '' }));
      await loadAdminData();
    } catch {
      onToast('Não foi possível atualizar a denúncia.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleSeedCategories = async () => {
    if (!user) return;
    setCatSaving(true);
    try {
      const total = await seedDefaultCategoriesAdmin(user.uid, user.email || '');
      onToast(`${total} categorias comerciais sincronizadas com o Firestore.`, 'success');
      await Promise.all([loadAdminData(), onRefreshCatalog()]);
    } catch {
      onToast('Não foi possível inicializar as 24 categorias.', 'error');
    } finally {
      setCatSaving(false);
    }
  };

  const handleResetCategoryForm = () => {
    setCatEditId(null);
    setCatName('');
    setCatShortName('');
    setCatDescription('');
    setCatIconKey('shopping-basket');
    setCatImageUrl('');
    setCatSubcategories('');
    setCatNestedText('');
    setCatSortOrder(String(categories.length + 1));
    setCatActive(true);
  };

  const handleEditCategory = (cat: ManagedCategory) => {
    setCatEditId(cat.id);
    setCatName(cat.name);
    setCatShortName(cat.shortName);
    setCatDescription(cat.description || '');
    setCatIconKey(cat.iconKey || 'shopping-basket');
    setCatImageUrl(cat.imageUrl || '');
    setCatSubcategories((cat.subcategories || []).join(', '));
    const nestedLines = cat.nestedSubcategories
      ? Object.entries(cat.nestedSubcategories)
          .map(([sub, items]) => `${sub}: ${items.join(', ')}`)
          .join('\n')
      : '';
    setCatNestedText(nestedLines);
    setCatSortOrder(String(cat.sortOrder || 0));
    setCatActive(cat.active);
  };

  const parseNestedText = (raw: string): Record<string, string[]> => {
    const map: Record<string, string[]> = {};
    for (const line of raw.split('\n')) {
      const idx = line.indexOf(':');
      if (idx <= 0) continue;
      const key = line.slice(0, idx).trim();
      const vals = line
        .slice(idx + 1)
        .split(',')
        .map((v) => v.trim())
        .filter(Boolean);
      if (key && vals.length > 0) map[key] = vals;
    }
    return map;
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!catName.trim() || !catShortName.trim()) {
      onToast('Preencha o nome completo e o nome curto da categoria.', 'error');
      return;
    }
    const parsedSubs = catSubcategories
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const parsedNested = parseNestedText(catNestedText);
    setCatSaving(true);
    try {
      await saveCategoryAdmin({
        id: catEditId || undefined,
        name: catName.trim(),
        shortName: catShortName.trim(),
        description: catDescription.trim(),
        iconKey: catIconKey,
        imageUrl: catImageUrl.trim() || undefined,
        subcategories: parsedSubs,
        nestedSubcategories: Object.keys(parsedNested).length > 0 ? parsedNested : undefined,
        active: catActive,
        sortOrder: Number(catSortOrder) || 0,
        adminUid: user.uid,
        adminEmail: user.email || '',
      });
      onToast(catEditId ? 'Categoria atualizada.' : 'Categoria criada.', 'success');
      handleResetCategoryForm();
      await Promise.all([loadAdminData(), onRefreshCatalog()]);
    } catch {
      onToast('Não foi possível guardar a categoria.', 'error');
    } finally {
      setCatSaving(false);
    }
  };

  const handleToggleCategoryActive = async (cat: ManagedCategory) => {
    if (!user) return;
    setBusyId(cat.id);
    try {
      await toggleCategoryActiveAdmin(cat, !cat.active, user.uid, user.email || '');
      onToast(!cat.active ? 'Categoria ativada.' : 'Categoria desativada.', 'success');
      await Promise.all([loadAdminData(), onRefreshCatalog()]);
    } catch {
      onToast('Não foi possível alterar o estado da categoria.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteCategory = async (cat: ManagedCategory) => {
    if (!user) return;
    setBusyId(cat.id);
    try {
      await deleteCategoryAdmin(cat, user.uid, user.email || '');
      setCatDeleteConfirmId(null);
      onToast('Categoria removida. Produtos existentes foram preservados.', 'success');
      await Promise.all([loadAdminData(), onRefreshCatalog()]);
    } catch {
      onToast('Não foi possível remover a categoria.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleSeedMarkets = async () => {
    if (!user) return;
    setMktSaving(true);
    try {
      const count = await seedInitialMarketsAdmin(user.uid, user.email || '');
      onToast(
        count > 0
          ? `${count} mercado(s) inicial(is) de Luanda registado(s).`
          : 'Os mercados iniciais já estavam registados.',
        'success'
      );
      await Promise.all([loadAdminData(), onRefreshCatalog()]);
    } catch {
      onToast('Não foi possível registar os mercados iniciais.', 'error');
    } finally {
      setMktSaving(false);
    }
  };

  const handleResetMarketForm = () => {
    setMktEditId(null);
    setMktName('');
    setMktDescription('');
    setMktImageUrl('');
    setMktProvince('Luanda');
    setMktMunicipality('Luanda');
    setMktDistrict('');
    setMktNeighborhood('');
    setMktStreet('');
    setMktBuildingRef('');
    setMktHowToGetThere('');
    setMktLat('');
    setMktLng('');
    setMktPhone('');
    setMktEmail('');
    setMktHours('');
    setMktStatus('active');
  };

  const handleEditMarket = (mkt: SpecificMarket) => {
    setMktEditId(mkt.id);
    setMktName(mkt.name);
    setMktDescription(mkt.description || '');
    setMktImageUrl(mkt.imageUrl || '');
    setMktProvince(mkt.province);
    setMktMunicipality(mkt.municipality);
    setMktDistrict(mkt.district || '');
    setMktNeighborhood(mkt.neighborhood || '');
    setMktStreet(mkt.street || '');
    setMktBuildingRef(mkt.buildingRef || '');
    setMktHowToGetThere(mkt.howToGetThere || '');
    setMktLat(mkt.latitude !== undefined ? String(mkt.latitude) : '');
    setMktLng(mkt.longitude !== undefined ? String(mkt.longitude) : '');
    setMktPhone(mkt.contactPhone || '');
    setMktEmail(mkt.contactEmail || '');
    setMktHours(mkt.openingHours || '');
    setMktStatus(mkt.status);
  };

  const handleSaveMarket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !mktName.trim()) {
      onToast('Indique o nome oficial do mercado.', 'error');
      return;
    }
    setMktSaving(true);
    try {
      const latNum = mktLat.trim() ? Number(mktLat) : undefined;
      const lngNum = mktLng.trim() ? Number(mktLng) : undefined;
      await saveMarketAdmin({
        id: mktEditId || undefined,
        name: mktName.trim(),
        description: mktDescription.trim() || undefined,
        imageUrl: mktImageUrl.trim() || undefined,
        province: mktProvince,
        municipality: mktMunicipality,
        district: mktDistrict.trim() || undefined,
        neighborhood: mktNeighborhood.trim() || undefined,
        street: mktStreet.trim() || undefined,
        buildingRef: mktBuildingRef.trim() || undefined,
        howToGetThere: mktHowToGetThere.trim() || undefined,
        latitude: latNum !== undefined && Number.isFinite(latNum) ? latNum : undefined,
        longitude: lngNum !== undefined && Number.isFinite(lngNum) ? lngNum : undefined,
        contactPhone: mktPhone.trim() || undefined,
        contactEmail: mktEmail.trim() || undefined,
        openingHours: mktHours.trim() || undefined,
        status: mktStatus,
        adminUid: user.uid,
        adminEmail: user.email || '',
      });
      onToast(mktEditId ? 'Mercado atualizado.' : 'Mercado criado.', 'success');
      handleResetMarketForm();
      await Promise.all([loadAdminData(), onRefreshCatalog()]);
    } catch {
      onToast('Não foi possível guardar os dados do mercado.', 'error');
    } finally {
      setMktSaving(false);
    }
  };

  const handleToggleMarketStatus = async (mkt: SpecificMarket) => {
    if (!user) return;
    const next = mkt.status === 'active' ? 'inactive' : 'active';
    setBusyId(mkt.id);
    try {
      await toggleMarketStatusAdmin(mkt, next, user.uid, user.email || '');
      onToast(next === 'active' ? 'Mercado ativado.' : 'Mercado desativado.', 'success');
      await Promise.all([loadAdminData(), onRefreshCatalog()]);
    } catch {
      onToast('Não foi possível alterar o estado do mercado.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleResetMcForm = () => {
    setMcEditId(null);
    setMcFullName('');
    setMcEmail('');
    setMcNotes('');
    setMcMarketIds([]);
  };

  const handleEditMc = (collab: MarketCollaboratorAuth) => {
    setMcEditId(collab.id);
    setMcFullName(collab.fullName);
    setMcEmail(collab.email);
    setMcNotes(collab.notes || '');
    setMcMarketIds(collab.assignedMarketIds || []);
  };

  const handleToggleMcMarket = (marketId: string) => {
    setMcMarketIds((prev) =>
      prev.includes(marketId) ? prev.filter((id) => id !== marketId) : [...prev, marketId]
    );
  };

  const handleSaveMarketCollab = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!mcFullName.trim() || !mcEmail.trim()) {
      onToast('Indique o nome e o email Google do colaborador.', 'error');
      return;
    }
    if (mcMarketIds.length === 0) {
      onToast('Atribua pelo menos um mercado ao colaborador.', 'error');
      return;
    }
    setMcSaving(true);
    try {
      await saveMarketCollaboratorAdmin({
        id: mcEditId || undefined,
        fullName: mcFullName.trim(),
        email: mcEmail.trim(),
        assignedMarketIds: mcMarketIds,
        notes: mcNotes.trim() || undefined,
        adminUid: user.uid,
        adminEmail: user.email || '',
      });
      onToast(
        mcEditId ? 'Atribuições de mercado atualizadas.' : 'Colaborador de mercado autorizado.',
        'success'
      );
      handleResetMcForm();
      await loadAdminData();
    } catch {
      onToast('Não foi possível guardar a autorização do colaborador.', 'error');
    } finally {
      setMcSaving(false);
    }
  };

  const handleToggleMcStatus = async (collab: MarketCollaboratorAuth) => {
    if (!user) return;
    const next = collab.status === 'active' ? 'suspended' : 'active';
    setBusyId(collab.id);
    try {
      await toggleMarketCollaboratorStatusAdmin(collab, next, user.uid, user.email || '');
      onToast(next === 'active' ? 'Colaborador reativado.' : 'Colaborador suspenso.', 'success');
      await loadAdminData();
    } catch {
      onToast('Não foi possível alterar o estado do colaborador.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteOffer = async (offer: Offer) => {
    if (!user) return;
    setBusyId(offer.id);
    try {
      await deleteMarketOfferAdmin(offer, user.uid, user.email || '');
      setOfferDeleteConfirmId(null);
      onToast('Oferta eliminada definitivamente.', 'success');
      await Promise.all([loadAdminData(), onRefreshCatalog()]);
    } catch {
      onToast('Não foi possível eliminar a oferta.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleStoreStatus = async (store: Store) => {
    if (!user) return;
    const nextStatus = store.verificationStatus === 'approved' ? 'suspended' : 'approved';
    setBusyId(store.id);
    try {
      await toggleStoreStatusAdmin(store, nextStatus, user.uid, user.email || '');
      onToast(nextStatus === 'suspended' ? 'Loja suspensa.' : 'Loja reativada.', 'success');
      await Promise.all([loadAdminData(), onRefreshCatalog()]);
    } catch {
      onToast('Não foi possível atualizar o estado da loja.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleOfferStatus = async (offer: Offer) => {
    if (!user) return;
    const nextStatus = offer.status === 'active' ? 'archived' : 'active';
    setBusyId(offer.id);
    try {
      await toggleOfferStatusAdmin(offer, nextStatus, user.uid, user.email || '');
      onToast(nextStatus === 'archived' ? 'Oferta ocultada do catálogo.' : 'Oferta reativada.', 'success');
      await Promise.all([loadAdminData(), onRefreshCatalog()]);
    } catch {
      onToast('Não foi possível atualizar o estado da oferta.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  if (!user || !isAdmin) {
    return (
      <div className="mx-auto max-w-2xl px-4 md:px-6 py-12 space-y-6">
        <button
          type="button"
          onClick={() => onNavigate({ view: 'profile' })}
          className="inline-flex min-h-[40px] items-center gap-1.5 text-sm font-medium text-[#475569] hover:text-[#0B2545]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Voltar ao perfil
        </button>
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-8 text-center space-y-3">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-red-700">
            <Lock className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="font-display text-xl font-bold text-[#0B2545]">Acesso restrito</h1>
          <p className="text-sm text-[#475569] max-w-md mx-auto">
            O Painel Administrativo é exclusivo para contas de administração verificadas do
            PreçoCerto.
          </p>
        </div>
      </div>
    );
  }

  const totalOffersForBar = Math.max(1, counts.availableProducts + counts.unavailableProducts);
  const availPct = Math.round((counts.availableProducts / totalOffersForBar) * 100);
  const unavailPct = 100 - availPct;

  const totalSoughtForBar = Math.max(1, counts.soughtCount);
  const searchingPct = Math.round((counts.soughtSearching / totalSoughtForBar) * 100);
  const foundPct = Math.round((counts.soughtFound / totalSoughtForBar) * 100);
  const partialPct = Math.max(0, 100 - searchingPct - foundPct);

  return (
    <div className="mx-auto max-w-6xl px-4 md:px-6 py-6 md:py-10 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <button
            type="button"
            onClick={() => onNavigate({ view: 'profile' })}
            className="inline-flex min-h-[36px] items-center gap-1.5 text-xs font-medium text-[#475569] hover:text-[#0B2545]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Voltar ao perfil
          </button>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-[#0B2545]">
            Painel Administrativo PreçoCerto
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            Gestão de lojas, cooperadores, aprovações, produtos procurados, denúncias, categorias e auditoria.
          </p>
        </div>

        <div className="flex flex-wrap gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => onNavigate({ view: 'cooperator_panel' })}
            className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-[#059669] px-3.5 text-xs font-semibold text-white hover:bg-[#047857]"
          >
            <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
            Publicar direto (Geral)
          </button>
          <button
            type="button"
            onClick={() => onNavigate({ view: 'market_panel' })}
            className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-[#1D4ED8] px-3.5 text-xs font-semibold text-white hover:bg-[#1E40AF]"
          >
            <Building2 className="h-4 w-4" aria-hidden="true" />
            Publicar em Mercado
          </button>
          <button
            type="button"
            onClick={() => void loadAdminData()}
            disabled={loading}
            className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl border border-[#CBD5E1] bg-white px-4 text-xs font-semibold text-[#0B2545] hover:bg-[#F1F5F9]"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            Atualizar
          </button>
        </div>
      </div>

      {/* Tabs */}
      <nav
        className="flex gap-1.5 overflow-x-auto pb-1 border-b border-[#E2E8F0]"
        aria-label="Secções de administração"
      >
        {ADMIN_TABS.map((item) => {
          const active = tab === item.id;
          const badge =
            item.id === 'submissions'
              ? counts.pendingSubs
              : item.id === 'applications'
              ? counts.pendingApps
              : item.id === 'reports'
              ? counts.pendingReports
              : item.id === 'sought'
              ? counts.soughtSearching
              : 0;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`min-h-[42px] shrink-0 whitespace-nowrap rounded-t-xl px-3.5 text-sm font-semibold transition-colors border-b-2 ${
                active
                  ? 'border-[#1D4ED8] text-[#1D4ED8] bg-white'
                  : 'border-transparent text-[#475569] hover:text-[#0B2545]'
              }`}
            >
              {item.label}
              {badge > 0 && (
                <span className="ml-1.5 inline-flex items-center justify-center rounded-md bg-amber-100 px-1.5 py-0.5 text-[11px] font-bold text-amber-800 tabular-nums">
                  {badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4" aria-busy="true">
          {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
            <div key={n} className="h-24 rounded-2xl border border-[#E2E8F0] bg-white animate-pulse" />
          ))}
        </div>
      ) : (
        <>
          {/* DASHBOARD */}
          {tab === 'dashboard' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5">
                {[
                  { label: 'Total de consumidores', value: counts.totalConsumers, target: 'dashboard' as AdminTab, tone: 'text-[#0B2545]' },
                  { label: 'Total de lojas', value: counts.totalStores, target: 'moderation' as AdminTab, tone: 'text-[#0B2545]' },
                  { label: 'Lojas pendentes', value: counts.pendingApps, target: 'applications' as AdminTab, tone: counts.pendingApps > 0 ? 'text-amber-700' : 'text-[#0B2545]' },
                  { label: 'Lojas aprovadas', value: counts.approvedStores, target: 'moderation' as AdminTab, tone: 'text-[#047857]' },
                  { label: 'Cooperadores ativos', value: counts.activeCoops, target: 'cooperators' as AdminTab, tone: 'text-[#0B2545]' },
                  { label: 'Total de produtos', value: counts.totalProducts, target: 'moderation' as AdminTab, tone: 'text-[#0B2545]' },
                  { label: 'Publicações pendentes', value: counts.pendingSubs, target: 'submissions' as AdminTab, tone: counts.pendingSubs > 0 ? 'text-amber-700' : 'text-[#0B2545]' },
                  { label: 'Produtos procurados', value: counts.soughtCount, target: 'sought' as AdminTab, tone: 'text-[#1D4ED8]' },
                  { label: 'Produtos disponíveis', value: counts.availableProducts, target: 'moderation' as AdminTab, tone: 'text-[#047857]' },
                  { label: 'Promoções ativas', value: counts.activePromos, target: 'moderation' as AdminTab, tone: 'text-[#047857]' },
                  { label: 'Produtos indisponíveis', value: counts.unavailableProducts, target: 'moderation' as AdminTab, tone: 'text-[#475569]' },
                  { label: 'Denúncias pendentes', value: counts.pendingReports, target: 'reports' as AdminTab, tone: counts.pendingReports > 0 ? 'text-red-700' : 'text-[#0B2545]' },
                  { label: 'Categorias registadas', value: categories.length, target: 'categories' as AdminTab, tone: 'text-[#0B2545]' },
                ].map((kpi) => (
                  <button
                    key={kpi.label}
                    type="button"
                    onClick={() => setTab(kpi.target)}
                    className="rounded-2xl border border-[#E2E8F0] bg-white p-4 text-left hover:border-[#1D4ED8] transition-colors"
                  >
                    <p className="text-xs font-medium text-[#64748B]">{kpi.label}</p>
                    <p className={`mt-1.5 font-display text-2xl font-bold tabular-nums ${kpi.tone}`}>
                      {kpi.value}
                    </p>
                  </button>
                ))}
              </div>

              {/* Clean Visual Indicators */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-4">
                  <div className="flex items-center gap-2 text-[#0B2545]">
                    <BarChart3 className="h-5 w-5 text-[#059669]" aria-hidden="true" />
                    <h2 className="font-display text-base font-bold">Disponibilidade do catálogo ativo</h2>
                  </div>
                  <div className="space-y-2">
                    <div className="flex h-3 w-full overflow-hidden rounded-full bg-[#F1F5F9]">
                      <div
                        className="bg-[#059669] transition-all"
                        style={{ width: `${counts.activeOffers > 0 ? availPct : 0}%` }}
                      />
                      <div
                        className="bg-[#94A3B8] transition-all"
                        style={{ width: `${counts.activeOffers > 0 ? unavailPct : 0}%` }}
                      />
                    </div>
                    <div className="flex flex-wrap justify-between gap-2 text-xs text-[#475569]">
                      <span>
                        <strong className="text-[#047857] tabular-nums">{counts.availableProducts}</strong> disponíveis / stock limitado ({counts.activeOffers > 0 ? availPct : 0}%)
                      </span>
                      <span>
                        <strong className="text-[#0B2545] tabular-nums">{counts.unavailableProducts}</strong> esgotados / a confirmar ({counts.activeOffers > 0 ? unavailPct : 0}%)
                      </span>
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-4">
                  <div className="flex items-center gap-2 text-[#0B2545]">
                    <Search className="h-5 w-5 text-[#1D4ED8]" aria-hidden="true" />
                    <h2 className="font-display text-base font-bold">Estado dos produtos procurados</h2>
                  </div>
                  <div className="space-y-2">
                    <div className="flex h-3 w-full overflow-hidden rounded-full bg-[#F1F5F9]">
                      <div
                        className="bg-[#059669] transition-all"
                        style={{ width: `${counts.soughtCount > 0 ? foundPct : 0}%` }}
                      />
                      <div
                        className="bg-[#1D4ED8] transition-all"
                        style={{ width: `${counts.soughtCount > 0 ? partialPct : 0}%` }}
                      />
                      <div
                        className="bg-amber-400 transition-all"
                        style={{ width: `${counts.soughtCount > 0 ? searchingPct : 0}%` }}
                      />
                    </div>
                    <div className="flex flex-wrap justify-between gap-2 text-xs text-[#475569]">
                      <span>
                        <strong className="text-[#047857] tabular-nums">{counts.soughtFound}</strong> encontrados
                      </span>
                      <span>
                        <strong className="text-amber-700 tabular-nums">{counts.soughtSearching}</strong> ainda à procura
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-2xl border border-[#E2E8F0] bg-white p-6 space-y-3">
                  <div className="flex items-center gap-2 text-[#0B2545]">
                    <ClipboardCheck className="h-5 w-5 text-[#1D4ED8]" aria-hidden="true" />
                    <h2 className="font-display text-base font-bold">Central de aprovações</h2>
                  </div>
                  <p className="text-sm text-[#475569] leading-relaxed">
                    Nenhuma publicação ou edição de preço submetida por cooperadores fica visível
                    aos consumidores sem aprovação. Aprovar produtos disponíveis dispara
                    automaticamente o alerta único aos consumidores que os procuravam.
                  </p>
                  <button
                    type="button"
                    onClick={() => setTab('submissions')}
                    className="inline-flex min-h-[40px] items-center rounded-xl bg-[#1D4ED8] px-4 text-xs font-semibold text-white hover:bg-[#1E40AF]"
                  >
                    Rever submissões ({counts.pendingSubs})
                  </button>
                </div>

                <div className="rounded-2xl border border-[#E2E8F0] bg-white p-6 space-y-3">
                  <div className="flex items-center gap-2 text-[#0B2545]">
                    <Users className="h-5 w-5 text-[#059669]" aria-hidden="true" />
                    <h2 className="font-display text-base font-bold">Acesso de cooperadores</h2>
                  </div>
                  <p className="text-sm text-[#475569] leading-relaxed">
                    Não existe candidatura pública para cooperadores. Autorize manualmente o email
                    Google exato e acompanhe o desempenho de cada cooperador no painel.
                  </p>
                  <button
                    type="button"
                    onClick={() => setTab('cooperators')}
                    className="inline-flex min-h-[40px] items-center rounded-xl bg-[#0B2545] px-4 text-xs font-semibold text-white hover:bg-[#13355E]"
                  >
                    Gerir cooperadores
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* COOPERATOR SUBMISSIONS APPROVAL */}
          {tab === 'submissions' && (
            <div className="space-y-5">
              <div className="flex flex-wrap gap-2">
                {(['pending', 'correction_requested', 'approved', 'rejected', 'all'] as const).map((status) => (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setSubFilter(status)}
                    className={`min-h-[38px] rounded-xl px-3.5 text-xs font-semibold border transition-colors ${
                      subFilter === status
                        ? 'bg-[#0B2545] text-white border-[#0B2545]'
                        : 'bg-white text-[#475569] border-[#CBD5E1] hover:bg-[#F8FAFC]'
                    }`}
                  >
                    {status === 'all' ? 'Todas' : getSubmissionStatusLabel(status).label}
                  </button>
                ))}
              </div>

              {filteredSubmissions.length === 0 ? (
                <div className="rounded-2xl border border-[#E2E8F0] bg-white p-8 text-center text-sm text-[#475569]">
                  Nenhuma submissão de cooperador neste estado.
                </div>
              ) : (
                <div className="space-y-4">
                  {filteredSubmissions.map((sub) => {
                    const statusInfo = getSubmissionStatusLabel(sub.status);
                    const isBusy = busyId === sub.id;
                    const prodImg = sub.imageDataUrl || sub.imageUrl;
                    return (
                      <article
                        key={sub.id}
                        className="rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-4"
                      >
                        <div className="flex flex-col md:flex-row gap-4">
                          <div className="flex gap-3 shrink-0">
                            <button
                              type="button"
                              onClick={() => prodImg && setPreviewImage({ src: prodImg, title: sub.productName })}
                              className="h-24 w-24 overflow-hidden rounded-xl border border-[#E2E8F0] bg-[#F1F5F9] shrink-0"
                            >
                              <ProductImage
                                src={prodImg}
                                alt={sub.productName}
                                fallbackLabel={sub.productName}
                                className="h-full w-full object-cover"
                              />
                            </button>
                            {sub.evidenceDataUrl && (
                              <button
                                type="button"
                                onClick={() =>
                                  setPreviewImage({
                                    src: sub.evidenceDataUrl!,
                                    title: `Evidência de preço — ${sub.productName}`,
                                  })
                                }
                                className="relative h-24 w-24 overflow-hidden rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] shrink-0"
                                title="Ver evidência da etiqueta"
                              >
                                <img
                                  src={sub.evidenceDataUrl}
                                  alt="Evidência da etiqueta de preço"
                                  className="h-full w-full object-cover"
                                />
                                <span className="absolute inset-x-0 bottom-0 bg-[#0B2545]/80 text-[10px] font-medium text-white py-0.5 text-center">
                                  Etiqueta
                                </span>
                              </button>
                            )}
                          </div>

                          <div className="flex-1 min-w-0 space-y-1.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <h3 className="font-display text-base font-bold text-[#0B2545]">
                                {sub.productName}
                              </h3>
                              <span className={`text-xs font-semibold ${statusInfo.tone}`}>
                                {statusInfo.label} · {sub.actionType === 'edit' ? 'Edição de preço/dados' : 'Novo produto'}
                              </span>
                            </div>

                            <p className="text-xs text-[#475569]">
                              {sub.brand} · {sub.model}
                              {sub.sizeOrCapacity ? ` · ${sub.sizeOrCapacity}` : ''}
                              {sub.referenceCode ? ` · Ref. ${sub.referenceCode}` : ''}
                            </p>

                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1">
                              <span className="text-base font-bold text-[#047857] tabular-nums">
                                {formatKwanza(sub.normalPriceKz)}
                              </span>
                              {sub.hasPromotion && sub.promoPriceKz && (
                                <span className="text-xs font-semibold text-[#1D4ED8] tabular-nums">
                                  Promo: {formatKwanza(sub.promoPriceKz)}
                                </span>
                              )}
                              {sub.actionType === 'edit' && sub.previousPriceKz && (
                                <span className="text-xs text-[#64748B] tabular-nums">
                                  (Anterior publicado: {formatKwanza(sub.previousPriceKz)})
                                </span>
                              )}
                            </div>

                            <div className="text-xs text-[#475569] space-y-0.5 pt-1">
                              <p>
                                <strong className="text-[#0B2545]">Estabelecimento (não verificado):</strong>{' '}
                                {sub.storeName} — {sub.address}, {sub.municipality}, {sub.province}
                                {sub.allowPhoneDisplay && sub.storePhone ? ` · Tel: ${sub.storePhone}` : ''}
                              </p>
                              <p>
                                <strong className="text-[#0B2545]">Cooperador:</strong>{' '}
                                {sub.cooperatorName} ({sub.cooperatorEmail}) · Recolha: {sub.collectedAt}
                              </p>
                              {sub.reviewedByEmail && (
                                <p className="text-[#64748B]">
                                  Analisado por {sub.reviewedByEmail}
                                  {sub.reviewedAt ? ` · ${formatUpdatedAt(sub.reviewedAt)}` : ''}
                                </p>
                              )}
                              {sub.reviewNote && (
                                <p className="text-amber-800">
                                  <strong>Nota anterior:</strong> {sub.reviewNote}
                                </p>
                              )}
                            </div>
                          </div>
                        </div>

                        {sub.status !== 'approved' && (
                          <div className="border-t border-[#F1F5F9] pt-4 space-y-3">
                            <input
                              type="text"
                              value={reviewNotes[sub.id] || ''}
                              onChange={(e) =>
                                setReviewNotes((prev) => ({ ...prev, [sub.id]: e.target.value }))
                              }
                              maxLength={400}
                              placeholder="Observação para o cooperador (obrigatória para rejeitar ou pedir correção)"
                              className="w-full min-h-[42px] rounded-xl border border-[#CBD5E1] px-3.5 text-sm text-[#0F172A]"
                            />
                            <div className="flex flex-wrap gap-2">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleDecideSubmission(sub, 'approved')}
                                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#059669] px-4 text-xs font-semibold text-white hover:bg-[#047857] disabled:opacity-60"
                              >
                                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                                Aprovar e publicar
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleDecideSubmission(sub, 'correction_requested')}
                                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-4 text-xs font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-60"
                              >
                                Solicitar correção
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleDecideSubmission(sub, 'rejected')}
                                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-4 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-60"
                              >
                                <XCircle className="h-4 w-4" aria-hidden="true" />
                                Rejeitar
                              </button>
                            </div>
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* STORE APPLICATIONS */}
          {tab === 'applications' && (
            <div className="space-y-5">
              <div className="flex flex-wrap gap-2">
                {(['pending', 'under_review', 'correction_requested', 'approved', 'rejected', 'suspended', 'all'] as const).map(
                  (status) => (
                    <button
                      key={status}
                      type="button"
                      onClick={() => setAppFilter(status)}
                      className={`min-h-[38px] rounded-xl px-3.5 text-xs font-semibold border transition-colors ${
                        appFilter === status
                          ? 'bg-[#0B2545] text-white border-[#0B2545]'
                          : 'bg-white text-[#475569] border-[#CBD5E1] hover:bg-[#F8FAFC]'
                      }`}
                    >
                      {status === 'all' ? 'Todas' : getStoreApplicationStatusLabel(status).label}
                    </button>
                  )
                )}
              </div>

              {filteredApplications.length === 0 ? (
                <div className="rounded-2xl border border-[#E2E8F0] bg-white p-8 text-center text-sm text-[#475569]">
                  Nenhuma candidatura de loja neste estado.
                </div>
              ) : (
                <div className="space-y-4">
                  {filteredApplications.map((app) => {
                    const statusInfo = getStoreApplicationStatusLabel(app.status);
                    const isBusy = busyId === app.id;
                    return (
                      <article
                        key={app.id}
                        className="rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-4"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="font-display text-lg font-bold text-[#0B2545]">
                                {app.commercialName}
                              </h3>
                              <span className={`text-xs font-semibold ${statusInfo.tone}`}>
                                {statusInfo.label}
                              </span>
                            </div>
                            <p className="text-sm text-[#475569]">
                              {app.legalName} · NIF: <span className="font-mono">{app.nif}</span>
                            </p>
                            <p className="text-xs text-[#64748B]">
                              {app.address}
                              {app.neighborhood ? `, ${app.neighborhood}` : ''} · {app.municipality},{' '}
                              {app.province} · Tel: {app.phone}
                            </p>
                            <p className="text-xs text-[#64748B]">
                              Conta responsável: {app.ownerEmail}
                              {app.openingHours ? ` · Horário: ${app.openingHours}` : ''}
                            </p>
                            {app.reviewNote && (
                              <p className="text-xs text-amber-800 pt-1">
                                <strong>Nota de revisão:</strong> {app.reviewNote}
                              </p>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() => void openDocumentsModal(app)}
                            className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-4 text-xs font-semibold text-[#0B2545] hover:bg-[#F1F5F9] shrink-0"
                          >
                            <FileText className="h-4 w-4 text-[#1D4ED8]" aria-hidden="true" />
                            Documentos privados
                          </button>
                        </div>

                        <div className="border-t border-[#F1F5F9] pt-4 space-y-3">
                          <input
                            type="text"
                            value={reviewNotes[app.id] || ''}
                            onChange={(e) =>
                              setReviewNotes((prev) => ({ ...prev, [app.id]: e.target.value }))
                            }
                            maxLength={400}
                            placeholder="Nota de análise ou motivo (obrigatória para correção, rejeição ou suspensão)"
                            className="w-full min-h-[42px] rounded-xl border border-[#CBD5E1] px-3.5 text-sm text-[#0F172A]"
                          />
                          <div className="flex flex-wrap gap-2">
                            {app.status !== 'under_review' && app.status !== 'approved' && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleDecideApplication(app, 'under_review')}
                                className="min-h-[40px] rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] px-4 text-xs font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE] disabled:opacity-60"
                              >
                                Em análise
                              </button>
                            )}
                            {app.status !== 'approved' && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleDecideApplication(app, 'approved')}
                                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#059669] px-4 text-xs font-semibold text-white hover:bg-[#047857] disabled:opacity-60"
                              >
                                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                                Aprovar loja
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleDecideApplication(app, 'correction_requested')}
                              className="min-h-[40px] rounded-xl border border-amber-300 bg-amber-50 px-4 text-xs font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-60"
                            >
                              Solicitar correção
                            </button>
                            {app.status !== 'rejected' && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleDecideApplication(app, 'rejected')}
                                className="min-h-[40px] rounded-xl border border-red-200 bg-red-50 px-4 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-60"
                              >
                                Rejeitar
                              </button>
                            )}
                            {app.status === 'approved' && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleDecideApplication(app, 'suspended')}
                                className="min-h-[40px] rounded-xl border border-red-300 bg-white px-4 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60"
                              >
                                Suspender
                              </button>
                            )}
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* MANUAL COOPERATOR AUTHORIZATION + PERFORMANCE */}
          {tab === 'cooperators' && (
            <div className="space-y-6">
              <section className="rounded-2xl border border-[#E2E8F0] bg-white p-6 space-y-4">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#0B2545]">
                    Autorizar novo cooperador
                  </h2>
                  <p className="mt-1 text-sm text-[#475569]">
                    Não existe formulário público para cooperadores. O utilizador só recebe acesso
                    quando iniciar sessão com o mesmo email Google verificado aqui registado.
                  </p>
                </div>

                <form onSubmit={handleAuthorizeCooperator} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="coop-name" className="block text-sm font-medium text-[#0B2545]">
                      Nome completo
                    </label>
                    <input
                      id="coop-name"
                      type="text"
                      required
                      maxLength={120}
                      value={coopFullName}
                      onChange={(e) => setCoopFullName(e.target.value)}
                      placeholder="Ex.: António Manuel"
                      className="mt-1.5 w-full min-h-[44px] rounded-xl border border-[#CBD5E1] px-3.5 text-sm text-[#0F172A]"
                    />
                  </div>

                  <div>
                    <label htmlFor="coop-email" className="block text-sm font-medium text-[#0B2545]">
                      Email Google autorizado
                    </label>
                    <input
                      id="coop-email"
                      type="email"
                      required
                      maxLength={160}
                      value={coopEmail}
                      onChange={(e) => setCoopEmail(e.target.value)}
                      placeholder="nome@gmail.com"
                      className="mt-1.5 w-full min-h-[44px] rounded-xl border border-[#CBD5E1] px-3.5 text-sm text-[#0F172A]"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label htmlFor="coop-notes" className="block text-sm font-medium text-[#0B2545]">
                      Notas internas / zona de recolha (opcional)
                    </label>
                    <input
                      id="coop-notes"
                      type="text"
                      maxLength={300}
                      value={coopNotes}
                      onChange={(e) => setCoopNotes(e.target.value)}
                      placeholder="Ex.: Recolha no município de Talatona e Viana"
                      className="mt-1.5 w-full min-h-[44px] rounded-xl border border-[#CBD5E1] px-3.5 text-sm text-[#0F172A]"
                    />
                  </div>

                  <div className="sm:col-span-2 flex justify-end">
                    <button
                      type="submit"
                      disabled={coopSubmitting}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#1D4ED8] px-5 text-sm font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-60"
                    >
                      <UserPlus className="h-4 w-4" aria-hidden="true" />
                      {coopSubmitting ? 'A autorizar...' : 'Registar autorização'}
                    </button>
                  </div>
                </form>
              </section>

              <section className="rounded-2xl border border-[#E2E8F0] bg-white overflow-hidden">
                <div className="border-b border-[#E2E8F0] px-5 py-4">
                  <h3 className="font-display text-base font-bold text-[#0B2545]">
                    Cooperadores autorizados e desempenho ({cooperators.length})
                  </h3>
                </div>
                {cooperators.length === 0 ? (
                  <p className="p-6 text-sm text-[#475569]">
                    Ainda nenhum cooperador foi autorizado manualmente.
                  </p>
                ) : (
                  <ul className="divide-y divide-[#F1F5F9]">
                    {cooperators.map((item) => {
                      const stats = coopPerformance.get(item.email.toLowerCase()) || {
                        total: 0,
                        approved: 0,
                        pending: 0,
                        rejected: 0,
                        correction: 0,
                      };
                      return (
                        <li
                          key={item.id}
                          className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 px-5 py-4"
                        >
                          <div className="space-y-1 min-w-0">
                            <p className="font-semibold text-sm text-[#0B2545]">{item.fullName}</p>
                            <p className="text-xs text-[#475569] truncate">{item.email}</p>
                            <p className="text-xs text-[#64748B]">
                              Estado:{' '}
                              <span
                                className={
                                  item.status === 'active'
                                    ? 'font-semibold text-[#047857]'
                                    : 'font-semibold text-red-700'
                                }
                              >
                                {item.status === 'active' ? 'Ativo' : 'Revogado'}
                              </span>
                              {item.claimedByUid ? ' · Conta vinculada' : ' · Aguarda primeiro login'}
                            </p>
                            <p className="text-xs text-[#475569] tabular-nums">
                              Submissões: <strong>{stats.total}</strong> · Aprovadas:{' '}
                              <span className="text-[#047857] font-semibold">{stats.approved}</span> · Pendentes:{' '}
                              <span className="text-amber-700 font-semibold">{stats.pending}</span> · Correções:{' '}
                              <span>{stats.correction}</span> · Rejeitadas:{' '}
                              <span className="text-red-700">{stats.rejected}</span>
                            </p>
                            {item.notes && <p className="text-xs text-[#64748B]">{item.notes}</p>}
                          </div>
                          <button
                            type="button"
                            disabled={busyId === item.id}
                            onClick={() => void handleToggleCoopStatus(item)}
                            className={`min-h-[38px] rounded-xl px-4 text-xs font-semibold border shrink-0 disabled:opacity-60 ${
                              item.status === 'active'
                                ? 'border-red-200 text-red-700 hover:bg-red-50'
                                : 'border-[#059669] text-[#047857] hover:bg-[#ECFDF5]'
                            }`}
                          >
                            {item.status === 'active' ? 'Revogar acesso' : 'Reativar'}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            </div>
          )}

          {/* SOUGHT PRODUCTS (SMART GROUPED DEMAND) */}
          {tab === 'sought' && (
            <div className="space-y-5">
              <div className="flex flex-wrap gap-2">
                {(['all', 'searching', 'partially_fulfilled', 'found'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setSoughtFilter(st)}
                    className={`min-h-[38px] rounded-xl px-3.5 text-xs font-semibold border transition-colors ${
                      soughtFilter === st
                        ? 'bg-[#0B2545] text-white border-[#0B2545]'
                        : 'bg-white text-[#475569] border-[#CBD5E1] hover:bg-[#F8FAFC]'
                    }`}
                  >
                    {st === 'all' ? 'Todos' : getSoughtStatusLabel(st).label}
                  </button>
                ))}
              </div>

              {filteredSought.length === 0 ? (
                <div className="rounded-2xl border border-[#E2E8F0] bg-white p-8 text-center text-sm text-[#475569]">
                  Nenhum produto procurado neste estado.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {filteredSought.map((sought) => {
                    const st = getSoughtStatusLabel(sought.status);
                    return (
                      <article
                        key={sought.id}
                        className="rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-2.5"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <h3 className="font-display text-base font-bold text-[#0B2545]">
                            {sought.displayName}
                          </h3>
                          <span className={`text-xs font-semibold shrink-0 ${st.tone}`}>
                            {st.label}
                          </span>
                        </div>
                        <p className="text-xs text-[#475569]">
                          {sought.brand ? `${sought.brand} · ` : ''}
                          {sought.model ? `${sought.model} · ` : ''}
                          {sought.sizeOrCapacity ? `${sought.sizeOrCapacity} · ` : ''}
                          {sought.municipality || sought.province
                            ? `${sought.municipality || ''}${sought.municipality && sought.province ? ', ' : ''}${sought.province || ''}`
                            : 'Todo o país'}
                        </p>
                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#0B2545] tabular-nums">
                          <span>
                            Interessados: <strong>{sought.interestedCount}</strong>
                          </span>
                          <span>
                            Pesquisas: <strong>{sought.searchCount}</strong>
                          </span>
                          <span className="text-[#64748B]">
                            Última procura: {formatUpdatedAt(sought.lastInterestAt)}
                          </span>
                        </div>
                        {sought.rawQueries && sought.rawQueries.length > 0 && (
                          <p className="text-[11px] text-[#64748B]">
                            Termos agrupados: {sought.rawQueries.slice(0, 5).join(' · ')}
                          </p>
                        )}
                        <p className="text-[11px] font-mono text-[#94A3B8] truncate">
                          Chave: {sought.groupKey}
                        </p>
                        {sought.matchedStoreName && sought.matchedPriceKz && (
                          <div className="pt-2 border-t border-[#F1F5F9] flex items-center justify-between gap-2 text-xs">
                            <span className="text-[#047857] font-semibold">
                              1.ª oferta: {sought.matchedStoreName} · {formatKwanza(sought.matchedPriceKz)}
                            </span>
                            {sought.matchedProductId && (
                              <button
                                type="button"
                                onClick={() =>
                                  onNavigate({ view: 'product', productId: sought.matchedProductId! })
                                }
                                className="font-semibold text-[#1D4ED8] hover:underline"
                              >
                                Ver produto
                              </button>
                            )}
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* REPORTS / DENÚNCIAS */}
          {tab === 'reports' && (
            <div className="space-y-5">
              <div className="flex flex-wrap gap-2">
                {(['pending', 'under_review', 'resolved', 'dismissed', 'all'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setReportFilter(st)}
                    className={`min-h-[38px] rounded-xl px-3.5 text-xs font-semibold border transition-colors ${
                      reportFilter === st
                        ? 'bg-[#0B2545] text-white border-[#0B2545]'
                        : 'bg-white text-[#475569] border-[#CBD5E1] hover:bg-[#F8FAFC]'
                    }`}
                  >
                    {st === 'all' ? 'Todas' : getReportStatusLabel(st).label}
                  </button>
                ))}
              </div>

              {filteredReports.length === 0 ? (
                <div className="rounded-2xl border border-[#E2E8F0] bg-white p-8 text-center text-sm text-[#475569]">
                  Nenhuma denúncia neste estado.
                </div>
              ) : (
                <div className="space-y-4">
                  {filteredReports.map((rep) => {
                    const st = getReportStatusLabel(rep.status);
                    const isBusy = busyId === rep.id;
                    return (
                      <article
                        key={rep.id}
                        className="rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-3"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-2">
                              <Flag className="h-4 w-4 text-red-600 shrink-0" aria-hidden="true" />
                              <h3 className="font-display text-base font-bold text-[#0B2545]">
                                {rep.targetLabel}
                              </h3>
                            </div>
                            <p className="text-xs text-[#64748B]">
                              Motivo: <strong className="text-[#0B2545]">{getReportReasonLabel(rep.reasonType)}</strong> · Alvo: {rep.targetType} ·{' '}
                              {formatUpdatedAt(rep.createdAt)}
                            </p>
                          </div>
                          <span className={`text-xs font-semibold ${st.tone}`}>{st.label}</span>
                        </div>

                        <p className="text-sm text-[#334155] leading-relaxed">{rep.description}</p>
                        <p className="text-xs text-[#64748B]">
                          Reportado por: {rep.reporterName || rep.reporterEmail || rep.reporterUid}
                        </p>

                        {rep.resolutionNote && (
                          <p className="text-xs text-[#047857] bg-[#ECFDF5] rounded-xl px-3 py-2">
                            <strong>Resolução:</strong> {rep.resolutionNote}
                            {rep.resolvedByEmail ? ` (${rep.resolvedByEmail})` : ''}
                          </p>
                        )}

                        {rep.status !== 'resolved' && rep.status !== 'dismissed' && (
                          <div className="border-t border-[#F1F5F9] pt-3 space-y-3">
                            <input
                              type="text"
                              value={reportNotes[rep.id] || ''}
                              onChange={(e) =>
                                setReportNotes((prev) => ({ ...prev, [rep.id]: e.target.value }))
                              }
                              maxLength={400}
                              placeholder="Nota de análise ou decisão (obrigatória para resolver ou arquivar)"
                              className="w-full min-h-[42px] rounded-xl border border-[#CBD5E1] px-3.5 text-sm text-[#0F172A]"
                            />
                            <div className="flex flex-wrap gap-2">
                              {rep.status !== 'under_review' && (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleResolveReport(rep, 'under_review')}
                                  className="min-h-[38px] rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] px-4 text-xs font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE] disabled:opacity-60"
                                >
                                  Em análise
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleResolveReport(rep, 'resolved')}
                                className="min-h-[38px] rounded-xl bg-[#059669] px-4 text-xs font-semibold text-white hover:bg-[#047857] disabled:opacity-60"
                              >
                                Marcar resolvida
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleResolveReport(rep, 'dismissed')}
                                className="min-h-[38px] rounded-xl border border-[#CBD5E1] bg-white px-4 text-xs font-semibold text-[#475569] hover:bg-[#F8FAFC] disabled:opacity-60"
                              >
                                Arquivar
                              </button>
                            </div>
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* SPECIFIC MARKETS MANAGEMENT */}
          {tab === 'markets' && (
            <div className="space-y-6">
              <section className="rounded-2xl border border-[#E2E8F0] bg-white p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div>
                    <h2 className="font-display text-lg font-bold text-[#0B2545]">
                      {mktEditId ? 'Editar mercado específico' : 'Criar novo mercado específico'}
                    </h2>
                    <p className="mt-1 text-sm text-[#475569]">
                      Apenas a administração principal edita os dados oficiais dos mercados e centros comerciais.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={mktSaving}
                      onClick={() => void handleSeedMarkets()}
                      className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-[#1D4ED8] bg-[#EFF6FF] px-4 text-xs font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE] disabled:opacity-60"
                    >
                      <Building2 className="h-4 w-4" aria-hidden="true" />
                      Cadastrar mercados iniciais (Luanda)
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate({ view: 'market_panel' })}
                      className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[#059669] px-4 text-xs font-semibold text-white hover:bg-[#047857]"
                    >
                      Publicar produto em mercado
                    </button>
                  </div>
                </div>

                <form onSubmit={handleSaveMarket} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  <div className="sm:col-span-2 lg:col-span-2">
                    <label className="block text-sm font-medium text-[#0B2545]">Nome oficial *</label>
                    <input
                      type="text"
                      required
                      value={mktName}
                      onChange={(e) => setMktName(e.target.value)}
                      placeholder="Ex.: Kikolo Shopping"
                      className="mt-1 w-full min-h-[42px] rounded-xl border border-[#CBD5E1] px-3.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-[#0B2545]">Estado</label>
                    <select
                      value={mktStatus}
                      onChange={(e) => setMktStatus(e.target.value as 'active' | 'inactive')}
                      className="mt-1 w-full min-h-[42px] rounded-xl border border-[#CBD5E1] bg-white px-3.5 text-sm"
                    >
                      <option value="active">Ativo</option>
                      <option value="inactive">Inativo</option>
                    </select>
                  </div>
                  <div className="sm:col-span-2 lg:col-span-3">
                    <label className="block text-sm font-medium text-[#0B2545]">Descrição</label>
                    <input
                      type="text"
                      value={mktDescription}
                      onChange={(e) => setMktDescription(e.target.value)}
                      placeholder="Breve descrição comercial e tipos de produtos"
                      className="mt-1 w-full min-h-[42px] rounded-xl border border-[#CBD5E1] px-3.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-[#0B2545]">Província *</label>
                    <select
                      value={mktProvince}
                      onChange={(e) => {
                        setMktProvince(e.target.value);
                        setMktMunicipality(getMunicipalitiesForProvince(e.target.value)[0] || '');
                      }}
                      className="mt-1 w-full min-h-[42px] rounded-xl border border-[#CBD5E1] bg-white px-3.5 text-sm"
                    >
                      {ANGOLA_PROVINCES.map((p) => (
                        <option key={p.name} value={p.name}>{p.name}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-[#0B2545]">Município *</label>
                    <select
                      value={mktMunicipality}
                      onChange={(e) => setMktMunicipality(e.target.value)}
                      className="mt-1 w-full min-h-[42px] rounded-xl border border-[#CBD5E1] bg-white px-3.5 text-sm"
                    >
                      {getMunicipalitiesForProvince(mktProvince).map((m) => (
                        <option key={m} value={m}>{m}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-[#0B2545]">Distrito / Bairro</label>
                    <input
                      type="text"
                      value={mktNeighborhood}
                      onChange={(e) => setMktNeighborhood(e.target.value)}
                      placeholder="Ex.: Benfica / Kikolo"
                      className="mt-1 w-full min-h-[42px] rounded-xl border border-[#CBD5E1] px-3.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-[#0B2545]">Rua / Estrada</label>
                    <input
                      type="text"
                      value={mktStreet}
                      onChange={(e) => setMktStreet(e.target.value)}
                      className="mt-1 w-full min-h-[42px] rounded-xl border border-[#CBD5E1] px-3.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-[#0B2545]">Referência / Edifício</label>
                    <input
                      type="text"
                      value={mktBuildingRef}
                      onChange={(e) => setMktBuildingRef(e.target.value)}
                      className="mt-1 w-full min-h-[42px] rounded-xl border border-[#CBD5E1] px-3.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-[#0B2545]">Horário</label>
                    <input
                      type="text"
                      value={mktHours}
                      onChange={(e) => setMktHours(e.target.value)}
                      placeholder="Ex.: Seg–Sáb 08h00–18h00"
                      className="mt-1 w-full min-h-[42px] rounded-xl border border-[#CBD5E1] px-3.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-[#0B2545]">Telefone</label>
                    <input
                      type="tel"
                      value={mktPhone}
                      onChange={(e) => setMktPhone(e.target.value)}
                      className="mt-1 w-full min-h-[42px] rounded-xl border border-[#CBD5E1] px-3.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-[#0B2545]">Latitude</label>
                    <input
                      type="text"
                      value={mktLat}
                      onChange={(e) => setMktLat(e.target.value)}
                      placeholder="-8.8383"
                      className="mt-1 w-full min-h-[42px] rounded-xl border border-[#CBD5E1] px-3.5 text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-[#0B2545]">Longitude</label>
                    <input
                      type="text"
                      value={mktLng}
                      onChange={(e) => setMktLng(e.target.value)}
                      placeholder="13.2344"
                      className="mt-1 w-full min-h-[42px] rounded-xl border border-[#CBD5E1] px-3.5 text-sm tabular-nums"
                    />
                  </div>
                  <div className="sm:col-span-2 lg:col-span-2">
                    <label className="block text-sm font-medium text-[#0B2545]">Como chegar</label>
                    <input
                      type="text"
                      value={mktHowToGetThere}
                      onChange={(e) => setMktHowToGetThere(e.target.value)}
                      placeholder="Orientações de acesso e transporte"
                      className="mt-1 w-full min-h-[42px] rounded-xl border border-[#CBD5E1] px-3.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-[#0B2545]">URL da imagem (opcional)</label>
                    <input
                      type="url"
                      value={mktImageUrl}
                      onChange={(e) => setMktImageUrl(e.target.value)}
                      placeholder="https://..."
                      className="mt-1 w-full min-h-[42px] rounded-xl border border-[#CBD5E1] px-3.5 text-sm"
                    />
                  </div>
                  <div className="sm:col-span-2 lg:col-span-3 flex flex-wrap justify-end gap-2">
                    {mktEditId && (
                      <button
                        type="button"
                        onClick={handleResetMarketForm}
                        className="min-h-[42px] rounded-xl border border-[#CBD5E1] px-4 text-sm font-semibold text-[#475569]"
                      >
                        Cancelar edição
                      </button>
                    )}
                    <button
                      type="submit"
                      disabled={mktSaving}
                      className="min-h-[42px] rounded-xl bg-[#1D4ED8] px-5 text-sm font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-60"
                    >
                      {mktSaving ? 'A guardar...' : mktEditId ? 'Atualizar mercado' : 'Criar mercado'}
                    </button>
                  </div>
                </form>
              </section>

              <section className="rounded-2xl border border-[#E2E8F0] bg-white overflow-hidden">
                <div className="border-b border-[#E2E8F0] px-5 py-4">
                  <h3 className="font-display text-base font-bold text-[#0B2545]">
                    Mercados registados ({marketsList.length})
                  </h3>
                </div>
                {marketsList.length === 0 ? (
                  <p className="p-6 text-sm text-[#475569]">
                    Nenhum mercado registado. Clique em &ldquo;Cadastrar mercados iniciais (Luanda)&rdquo; acima.
                  </p>
                ) : (
                  <ul className="divide-y divide-[#F1F5F9]">
                    {marketsList.map((mkt) => {
                      const offerCount = offers.filter(
                        (o) => o.publicationOrigin === 'specific_market' && o.marketId === mkt.id
                      ).length;
                      return (
                        <li key={mkt.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-4">
                          <div className="space-y-0.5 min-w-0">
                            <p className="text-sm font-semibold text-[#0B2545]">
                              {mkt.name}{' '}
                              <span className={`text-xs font-semibold ${mkt.status === 'active' ? 'text-[#047857]' : 'text-red-700'}`}>
                                ({mkt.status === 'active' ? 'Ativo' : 'Inativo'})
                              </span>
                            </p>
                            <p className="text-xs text-[#64748B]">
                              {mkt.municipality}, {mkt.province} · {offerCount} oferta(s)
                              {mkt.openingHours ? ` · ${mkt.openingHours}` : ''}
                            </p>
                          </div>
                          <div className="flex flex-wrap gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => onNavigate({ view: 'market', marketId: mkt.id })}
                              className="min-h-[36px] rounded-xl border border-[#CBD5E1] px-3 text-xs font-semibold text-[#1D4ED8] hover:bg-[#EFF6FF]"
                            >
                              Ver página
                            </button>
                            <button
                              type="button"
                              onClick={() => handleEditMarket(mkt)}
                              className="min-h-[36px] rounded-xl border border-[#CBD5E1] px-3 text-xs font-semibold text-[#0B2545] hover:bg-[#F8FAFC]"
                            >
                              Editar
                            </button>
                            <button
                              type="button"
                              disabled={busyId === mkt.id}
                              onClick={() => void handleToggleMarketStatus(mkt)}
                              className={`min-h-[36px] rounded-xl px-3 text-xs font-semibold border ${
                                mkt.status === 'active'
                                  ? 'border-amber-300 text-amber-900 hover:bg-amber-50'
                                  : 'border-[#059669] text-[#047857] hover:bg-[#ECFDF5]'
                              }`}
                            >
                              {mkt.status === 'active' ? 'Desativar' : 'Ativar'}
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            </div>
          )}

          {/* MARKET COLLABORATORS MANAGEMENT */}
          {tab === 'market_collabs' && (
            <div className="space-y-6">
              <section className="rounded-2xl border border-[#E2E8F0] bg-white p-6 space-y-4">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#0B2545]">
                    {mcEditId ? 'Editar colaborador de mercado' : 'Autorizar colaborador de mercado'}
                  </h2>
                  <p className="mt-1 text-sm text-[#475569]">
                    Colaboradores autorizados podem publicar diretamente apenas nos mercados que lhes foram atribuídos.
                  </p>
                </div>

                <form onSubmit={handleSaveMarketCollab} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-[#0B2545]">Nome completo *</label>
                    <input
                      type="text"
                      required
                      value={mcFullName}
                      onChange={(e) => setMcFullName(e.target.value)}
                      className="mt-1 w-full min-h-[42px] rounded-xl border border-[#CBD5E1] px-3.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-[#0B2545]">Email Google *</label>
                    <input
                      type="email"
                      required
                      value={mcEmail}
                      onChange={(e) => setMcEmail(e.target.value)}
                      placeholder="colaborador@gmail.com"
                      className="mt-1 w-full min-h-[42px] rounded-xl border border-[#CBD5E1] px-3.5 text-sm"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-sm font-medium text-[#0B2545]">Notas internas</label>
                    <input
                      type="text"
                      value={mcNotes}
                      onChange={(e) => setMcNotes(e.target.value)}
                      placeholder="Ex.: Equipa de campo Kikolo / Cidade da China"
                      className="mt-1 w-full min-h-[42px] rounded-xl border border-[#CBD5E1] px-3.5 text-sm"
                    />
                  </div>
                  <div className="sm:col-span-2 space-y-2">
                    <p className="text-sm font-medium text-[#0B2545]">Mercados atribuídos *</p>
                    {marketsList.length === 0 ? (
                      <p className="text-xs text-amber-800">
                        Crie ou inicialize os mercados primeiro na aba &ldquo;Mercados&rdquo;.
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                        {marketsList.map((m) => (
                          <label
                            key={m.id}
                            className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium cursor-pointer ${
                              mcMarketIds.includes(m.id)
                                ? 'border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8]'
                                : 'border-[#CBD5E1] bg-white text-[#0B2545]'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={mcMarketIds.includes(m.id)}
                              onChange={() => handleToggleMcMarket(m.id)}
                              className="h-4 w-4 accent-[#1D4ED8]"
                            />
                            {m.name}
                          </label>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="sm:col-span-2 flex flex-wrap justify-end gap-2">
                    {mcEditId && (
                      <button
                        type="button"
                        onClick={handleResetMcForm}
                        className="min-h-[42px] rounded-xl border border-[#CBD5E1] px-4 text-sm font-semibold text-[#475569]"
                      >
                        Cancelar
                      </button>
                    )}
                    <button
                      type="submit"
                      disabled={mcSaving}
                      className="min-h-[42px] rounded-xl bg-[#1D4ED8] px-5 text-sm font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-60"
                    >
                      {mcSaving ? 'A guardar...' : mcEditId ? 'Atualizar atribuições' : 'Autorizar colaborador'}
                    </button>
                  </div>
                </form>
              </section>

              <section className="rounded-2xl border border-[#E2E8F0] bg-white overflow-hidden">
                <div className="border-b border-[#E2E8F0] px-5 py-4">
                  <h3 className="font-display text-base font-bold text-[#0B2545]">
                    Colaboradores autorizados ({marketCollabs.length})
                  </h3>
                </div>
                {marketCollabs.length === 0 ? (
                  <p className="p-6 text-sm text-[#475569]">Ainda nenhum colaborador de mercado autorizado.</p>
                ) : (
                  <ul className="divide-y divide-[#F1F5F9]">
                    {marketCollabs.map((c) => {
                      const assignedNames = c.assignedMarketIds
                        .map((id) => marketsList.find((m) => m.id === id)?.name || id)
                        .join(', ');
                      return (
                        <li key={c.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-4">
                          <div className="space-y-0.5 min-w-0">
                            <p className="text-sm font-semibold text-[#0B2545]">
                              {c.fullName}{' '}
                              <span className={`text-xs font-semibold ${c.status === 'active' ? 'text-[#047857]' : 'text-red-700'}`}>
                                ({c.status === 'active' ? 'Ativo' : 'Suspenso'})
                              </span>
                            </p>
                            <p className="text-xs text-[#475569]">{c.email}</p>
                            <p className="text-xs text-[#64748B]">Mercados: {assignedNames || 'Nenhum'}</p>
                          </div>
                          <div className="flex flex-wrap gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleEditMc(c)}
                              className="min-h-[36px] rounded-xl border border-[#CBD5E1] px-3 text-xs font-semibold text-[#0B2545] hover:bg-[#F8FAFC]"
                            >
                              Editar mercados
                            </button>
                            <button
                              type="button"
                              disabled={busyId === c.id}
                              onClick={() => void handleToggleMcStatus(c)}
                              className={`min-h-[36px] rounded-xl px-3 text-xs font-semibold border ${
                                c.status === 'active'
                                  ? 'border-red-200 text-red-700 hover:bg-red-50'
                                  : 'border-[#059669] text-[#047857] hover:bg-[#ECFDF5]'
                              }`}
                            >
                              {c.status === 'active' ? 'Suspender' : 'Reativar'}
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            </div>
          )}

          {/* CATEGORIES MANAGEMENT */}
          {tab === 'categories' && (
            <div className="space-y-6">
              <section className="rounded-2xl border border-[#E2E8F0] bg-white p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div>
                    <h2 className="font-display text-lg font-bold text-[#0B2545]">
                      {catEditId ? 'Editar categoria' : 'Nova categoria'}
                    </h2>
                    <p className="mt-1 text-sm text-[#475569]">
                      Organize as 24 categorias comerciais, ícones, imagens, subcategorias e subníveis dinâmicos.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={catSaving}
                    onClick={() => void handleSeedCategories()}
                    className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-[#1D4ED8] bg-[#EFF6FF] px-4 text-xs font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE] disabled:opacity-60 self-start"
                  >
                    <FolderPlus className="h-4 w-4" aria-hidden="true" />
                    Inicializar 24 categorias
                  </button>
                </div>

                <form onSubmit={handleSaveCategory} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="cat-name" className="block text-sm font-medium text-[#0B2545]">
                      Nome completo
                    </label>
                    <input
                      id="cat-name"
                      type="text"
                      required
                      maxLength={100}
                      value={catName}
                      onChange={(e) => setCatName(e.target.value)}
                      placeholder="Ex.: Eletrodomésticos"
                      className="mt-1.5 w-full min-h-[42px] rounded-xl border border-[#CBD5E1] px-3.5 text-sm text-[#0F172A]"
                    />
                  </div>
                  <div>
                    <label htmlFor="cat-short" className="block text-sm font-medium text-[#0B2545]">
                      Nome curto
                    </label>
                    <input
                      id="cat-short"
                      type="text"
                      required
                      maxLength={50}
                      value={catShortName}
                      onChange={(e) => setCatShortName(e.target.value)}
                      placeholder="Ex.: Eletro"
                      className="mt-1.5 w-full min-h-[42px] rounded-xl border border-[#CBD5E1] px-3.5 text-sm text-[#0F172A]"
                    />
                  </div>
                  <div>
                    <label htmlFor="cat-icon" className="block text-sm font-medium text-[#0B2545]">
                      Ícone
                    </label>
                    <div className="mt-1.5 flex items-center gap-2">
                      <span className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#1D4ED8]">
                        <CategoryIcon iconKey={catIconKey} className="h-5 w-5" />
                      </span>
                      <select
                        id="cat-icon"
                        value={catIconKey}
                        onChange={(e) => setCatIconKey(e.target.value)}
                        className="w-full min-h-[42px] rounded-xl border border-[#CBD5E1] bg-white px-3 text-sm"
                      >
                        {CATEGORY_ICON_KEYS.map((key) => (
                          <option key={key} value={key}>
                            {key}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div>
                    <label htmlFor="cat-img" className="block text-sm font-medium text-[#0B2545]">
                      URL da imagem (opcional)
                    </label>
                    <input
                      id="cat-img"
                      type="url"
                      value={catImageUrl}
                      onChange={(e) => setCatImageUrl(e.target.value)}
                      placeholder="https://..."
                      className="mt-1.5 w-full min-h-[42px] rounded-xl border border-[#CBD5E1] px-3.5 text-sm text-[#0F172A]"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor="cat-desc" className="block text-sm font-medium text-[#0B2545]">
                      Descrição (opcional)
                    </label>
                    <input
                      id="cat-desc"
                      type="text"
                      maxLength={300}
                      value={catDescription}
                      onChange={(e) => setCatDescription(e.target.value)}
                      placeholder="Breve descrição da categoria"
                      className="mt-1.5 w-full min-h-[42px] rounded-xl border border-[#CBD5E1] px-3.5 text-sm text-[#0F172A]"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor="cat-subs" className="block text-sm font-medium text-[#0B2545]">
                      Subcategorias (separadas por vírgula)
                    </label>
                    <input
                      id="cat-subs"
                      type="text"
                      value={catSubcategories}
                      onChange={(e) => setCatSubcategories(e.target.value)}
                      placeholder="Ex.: Arcas, Geleiras, Fogões, Micro-ondas"
                      className="mt-1.5 w-full min-h-[42px] rounded-xl border border-[#CBD5E1] px-3.5 text-sm text-[#0F172A]"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor="cat-nested" className="block text-sm font-medium text-[#0B2545]">
                      Sub-subcategorias opcionais (uma por linha: Subcategoria: item 1, item 2)
                    </label>
                    <textarea
                      id="cat-nested"
                      rows={2}
                      value={catNestedText}
                      onChange={(e) => setCatNestedText(e.target.value)}
                      placeholder="Ex.: Telemóveis: Smartphones, Telemóveis básicos, Acessórios"
                      className="mt-1.5 w-full rounded-xl border border-[#CBD5E1] p-3 text-sm text-[#0F172A]"
                    />
                  </div>
                  <div>
                    <label htmlFor="cat-order" className="block text-sm font-medium text-[#0B2545]">
                      Ordem de apresentação
                    </label>
                    <input
                      id="cat-order"
                      type="number"
                      min={0}
                      max={1000}
                      value={catSortOrder}
                      onChange={(e) => setCatSortOrder(e.target.value)}
                      className="mt-1.5 w-full min-h-[42px] rounded-xl border border-[#CBD5E1] px-3.5 text-sm text-[#0F172A] tabular-nums"
                    />
                  </div>
                  <label className="flex items-center gap-2.5 self-end pb-2 text-sm text-[#0B2545]">
                    <input
                      type="checkbox"
                      checked={catActive}
                      onChange={(e) => setCatActive(e.target.checked)}
                      className="h-4 w-4 rounded border-[#CBD5E1] text-[#1D4ED8]"
                    />
                    Categoria ativa
                  </label>
                  <div className="sm:col-span-2 flex flex-wrap justify-end gap-2">
                    {catEditId && (
                      <button
                        type="button"
                        onClick={handleResetCategoryForm}
                        className="min-h-[42px] rounded-xl border border-[#CBD5E1] px-4 text-sm font-semibold text-[#475569] hover:bg-[#F8FAFC]"
                      >
                        Cancelar edição
                      </button>
                    )}
                    <button
                      type="submit"
                      disabled={catSaving}
                      className="min-h-[42px] rounded-xl bg-[#1D4ED8] px-5 text-sm font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-60"
                    >
                      {catSaving ? 'A guardar...' : catEditId ? 'Atualizar categoria' : 'Criar categoria'}
                    </button>
                  </div>
                </form>
              </section>

              <section className="rounded-2xl border border-[#E2E8F0] bg-white overflow-hidden">
                <div className="border-b border-[#E2E8F0] px-5 py-4">
                  <h3 className="font-display text-base font-bold text-[#0B2545]">
                    Categorias geridas ({categories.length})
                  </h3>
                </div>
                {categories.length === 0 ? (
                  <p className="p-6 text-sm text-[#475569]">
                    Ainda não existem categorias persistidas no Firestore. Use &ldquo;Inicializar 24 categorias&rdquo; ou crie uma nova acima.
                  </p>
                ) : (
                  <ul className="divide-y divide-[#F1F5F9]">
                    {categories.map((cat) => (
                      <li
                        key={cat.id}
                        className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 px-5 py-4"
                      >
                        <div className="flex items-start gap-3 min-w-0">
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#1D4ED8]">
                            <CategoryIcon iconKey={cat.iconKey} className="h-4 w-4" />
                          </span>
                          <div className="space-y-0.5 min-w-0">
                            <p className="text-sm font-semibold text-[#0B2545]">
                              {cat.name}{' '}
                              <span className="text-xs font-normal text-[#64748B]">
                                (#{cat.sortOrder} · {cat.active ? 'Ativa' : 'Inativa'})
                              </span>
                            </p>
                            <p className="text-xs text-[#64748B] truncate">
                              {cat.subcategories?.length || 0} subcategorias:{' '}
                              {cat.subcategories?.length ? cat.subcategories.slice(0, 6).join(', ') : 'Nenhuma'}
                              {(cat.subcategories?.length || 0) > 6 ? '…' : ''}
                            </p>
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleEditCategory(cat)}
                            className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-[#CBD5E1] px-3 text-xs font-semibold text-[#0B2545] hover:bg-[#F8FAFC]"
                          >
                            <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                            Editar
                          </button>
                          <button
                            type="button"
                            disabled={busyId === cat.id}
                            onClick={() => void handleToggleCategoryActive(cat)}
                            className={`min-h-[36px] rounded-xl px-3 text-xs font-semibold border disabled:opacity-60 ${
                              cat.active
                                ? 'border-amber-300 text-amber-900 hover:bg-amber-50'
                                : 'border-[#059669] text-[#047857] hover:bg-[#ECFDF5]'
                            }`}
                          >
                            {cat.active ? 'Desativar' : 'Ativar'}
                          </button>
                          {catDeleteConfirmId === cat.id ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={busyId === cat.id}
                                onClick={() => void handleDeleteCategory(cat)}
                                className="min-h-[36px] rounded-xl bg-red-600 px-3 text-xs font-semibold text-white hover:bg-red-700"
                              >
                                Confirmar
                              </button>
                              <button
                                type="button"
                                onClick={() => setCatDeleteConfirmId(null)}
                                className="min-h-[36px] rounded-xl border border-[#CBD5E1] px-2 text-xs text-[#475569]"
                              >
                                Não
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setCatDeleteConfirmId(cat.id)}
                              className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-red-200 px-2.5 text-xs font-semibold text-red-700 hover:bg-red-50"
                              aria-label={`Remover categoria ${cat.name}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          )}

          {/* MODERATION (STORES, PRODUCTS & OFFERS) */}
          {tab === 'moderation' && (
            <div className="space-y-6">
              <div>
                <input
                  type="search"
                  value={moderationQuery}
                  onChange={(e) => setModerationQuery(e.target.value)}
                  placeholder="Filtrar por loja, produto, marca, província ou município..."
                  className="w-full max-w-lg min-h-[44px] rounded-xl border border-[#CBD5E1] bg-white px-4 text-sm text-[#0F172A]"
                />
              </div>

              <section className="rounded-2xl border border-[#E2E8F0] bg-white overflow-hidden">
                <div className="border-b border-[#E2E8F0] px-5 py-4 flex items-center gap-2">
                  <StoreIcon className="h-4 w-4 text-[#1D4ED8]" aria-hidden="true" />
                  <h2 className="font-display text-base font-bold text-[#0B2545]">
                    Lojas verificadas ({filteredStores.length})
                  </h2>
                </div>
                {filteredStores.length === 0 ? (
                  <p className="p-6 text-sm text-[#475569]">Nenhuma loja encontrada.</p>
                ) : (
                  <ul className="divide-y divide-[#F1F5F9]">
                    {filteredStores.map((store) => (
                      <li
                        key={store.id}
                        className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 px-5 py-4"
                      >
                        <div>
                          <p className="text-sm font-semibold text-[#0B2545]">{store.name}</p>
                          <p className="text-xs text-[#64748B]">
                            {store.municipality}, {store.province} · NIF: {store.nif || '—'} ·{' '}
                            <span
                              className={
                                store.verificationStatus === 'approved'
                                  ? 'text-[#047857] font-semibold'
                                  : 'text-red-700 font-semibold'
                              }
                            >
                              {store.verificationStatus === 'approved' ? 'Aprovada' : 'Suspensa'}
                            </span>
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={busyId === store.id}
                          onClick={() => void handleToggleStoreStatus(store)}
                          className={`min-h-[38px] rounded-xl px-4 text-xs font-semibold border shrink-0 disabled:opacity-60 ${
                            store.verificationStatus === 'approved'
                              ? 'border-red-200 text-red-700 hover:bg-red-50'
                              : 'border-[#059669] text-[#047857] hover:bg-[#ECFDF5]'
                          }`}
                        >
                          {store.verificationStatus === 'approved' ? 'Suspender loja' : 'Reativar loja'}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="rounded-2xl border border-[#E2E8F0] bg-white overflow-hidden">
                <div className="border-b border-[#E2E8F0] px-5 py-4 flex items-center gap-2">
                  <Package className="h-4 w-4 text-[#059669]" aria-hidden="true" />
                  <h2 className="font-display text-base font-bold text-[#0B2545]">
                    Produtos no catálogo ({filteredProducts.length})
                  </h2>
                </div>
                {filteredProducts.length === 0 ? (
                  <p className="p-6 text-sm text-[#475569]">Nenhum produto encontrado.</p>
                ) : (
                  <ul className="divide-y divide-[#F1F5F9]">
                    {filteredProducts.map((prod) => (
                      <li
                        key={prod.id}
                        className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 px-5 py-3.5"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#0B2545] truncate">
                            {prod.name}
                          </p>
                          <p className="text-xs text-[#64748B] truncate">
                            {prod.brand} · {prod.model} · Categoria: {prod.categoryId} · Origem:{' '}
                            {prod.publicationOrigin === 'cooperator' ? 'Cooperador' : 'Loja verificada'}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onNavigate({ view: 'product', productId: prod.id })}
                          className="text-xs font-semibold text-[#1D4ED8] hover:underline self-start sm:self-auto shrink-0"
                        >
                          Ver ficha
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="rounded-2xl border border-[#E2E8F0] bg-white overflow-hidden">
                <div className="border-b border-[#E2E8F0] px-5 py-4 flex items-center gap-2">
                  <ShieldAlert className="h-4 w-4 text-[#0B2545]" aria-hidden="true" />
                  <h2 className="font-display text-base font-bold text-[#0B2545]">
                    Ofertas e preços ({filteredOffers.length})
                  </h2>
                </div>
                {filteredOffers.length === 0 ? (
                  <p className="p-6 text-sm text-[#475569]">Nenhuma oferta encontrada.</p>
                ) : (
                  <ul className="divide-y divide-[#F1F5F9]">
                    {filteredOffers.map((offer) => (
                      <li
                        key={offer.id}
                        className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 px-5 py-4"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#0B2545] truncate">
                            {offer.storeName} ·{' '}
                            <span className="tabular-nums text-[#047857]">
                              {formatKwanza(
                                offer.hasPromotion && offer.promoPriceKz
                                  ? offer.promoPriceKz
                                  : offer.normalPriceKz
                              )}
                            </span>
                          </p>
                          <p className="text-xs text-[#64748B] truncate">
                            {offer.equivalenceKey} · {offer.municipality}, {offer.province} · Origem:{' '}
                            {offer.publicationOrigin === 'specific_market'
                              ? `Mercado Específico (${offer.marketName || offer.marketId || 'Mercado'})`
                              : offer.publicationOrigin === 'cooperator'
                                ? 'Cooperador'
                                : offer.publicationOrigin === 'admin'
                                  ? 'Publicação direta (Admin)'
                                  : 'Loja verificada'}{' '}
                            · {offer.status === 'active' ? 'Ativa' : 'Oculta'}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={busyId === offer.id}
                            onClick={() => void handleToggleOfferStatus(offer)}
                            className={`min-h-[38px] rounded-xl px-4 text-xs font-semibold border disabled:opacity-60 ${
                              offer.status === 'active'
                                ? 'border-amber-300 text-amber-900 hover:bg-amber-50'
                                : 'border-[#059669] text-[#047857] hover:bg-[#ECFDF5]'
                            }`}
                          >
                            {offer.status === 'active' ? 'Ocultar oferta' : 'Reativar oferta'}
                          </button>
                          {offerDeleteConfirmId === offer.id ? (
                            <>
                              <button
                                type="button"
                                disabled={busyId === offer.id}
                                onClick={() => void handleDeleteOffer(offer)}
                                className="min-h-[38px] rounded-xl bg-red-600 px-3 text-xs font-semibold text-white hover:bg-red-700"
                              >
                                Confirmar remoção
                              </button>
                              <button
                                type="button"
                                onClick={() => setOfferDeleteConfirmId(null)}
                                className="min-h-[38px] rounded-xl border border-[#CBD5E1] px-2.5 text-xs text-[#475569]"
                              >
                                Não
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setOfferDeleteConfirmId(offer.id)}
                              className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-red-200 px-3 text-xs font-semibold text-red-700 hover:bg-red-50"
                              aria-label={`Eliminar oferta ${offer.storeName}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              Eliminar
                            </button>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          )}

          {/* IMMUTABLE AUDIT LOGS */}
          {tab === 'audit' && (
            <section className="rounded-2xl border border-[#E2E8F0] bg-white overflow-hidden">
              <div className="border-b border-[#E2E8F0] px-5 py-4 flex items-center gap-2">
                <History className="h-4 w-4 text-[#1D4ED8]" aria-hidden="true" />
                <h2 className="font-display text-base font-bold text-[#0B2545]">
                  Registos imutáveis de auditoria ({auditLogs.length})
                </h2>
              </div>
              {auditLogs.length === 0 ? (
                <p className="p-6 text-sm text-[#475569]">Sem eventos de auditoria registados.</p>
              ) : (
                <ul className="divide-y divide-[#F1F5F9]">
                  {auditLogs.map((log) => (
                    <li key={log.id} className="px-5 py-3.5 text-xs space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-[#0B2545]">
                          {log.action} ·{' '}
                          <span className="font-mono text-[#64748B]">{log.entityType}</span>
                        </span>
                        <span className="text-[#64748B]">{formatUpdatedAt(log.createdAt)}</span>
                      </div>
                      {(log.previousStatus || log.newStatus) && (
                        <p className="text-[#1D4ED8] font-medium">
                          Estado: {log.previousStatus || '—'} → {log.newStatus || log.status || '—'}
                        </p>
                      )}
                      <p className="text-[#475569]">
                        Ator: {log.actorEmail || log.actorUid} ({log.actorRole})
                        {log.changesSummary ? ` · ${log.changesSummary}` : ''}
                      </p>
                      {log.reason && <p className="text-amber-800">Motivo: {log.reason}</p>}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </>
      )}

      {/* Private Documents Modal */}
      {docsModalApp && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Documentos privados da candidatura"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#07192F]/60 p-4"
        >
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-6 space-y-4 shadow-xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="font-display text-lg font-bold text-[#0B2545]">
                  Documentos privados — {docsModalApp.commercialName}
                </h2>
                <p className="text-xs text-[#64748B]">
                  Acesso restrito exclusivamente à administração e ao titular da candidatura.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDocsModalApp(null)}
                aria-label="Fechar janela"
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#E2E8F0] text-[#475569] hover:bg-[#F1F5F9]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {docsLoading ? (
              <p className="py-6 text-sm text-[#475569]">A carregar documentos privados...</p>
            ) : docsList.length === 0 ? (
              <p className="py-6 text-sm text-[#475569]">
                Nenhum ficheiro encontrado nesta candidatura.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {docsList.map((docItem) => (
                  <div
                    key={docItem.id}
                    className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 space-y-2"
                  >
                    <p className="text-xs font-semibold text-[#0B2545]">
                      {getPrivateDocLabel(docItem.docType)}
                    </p>
                    <p className="text-[11px] text-[#64748B] truncate">{docItem.fileName}</p>
                    {docItem.dataUrl ? (
                      <button
                        type="button"
                        onClick={() =>
                          setPreviewImage({
                            src: docItem.dataUrl!,
                            title: `${getPrivateDocLabel(docItem.docType)} — ${docItem.fileName}`,
                          })
                        }
                        className="relative block h-40 w-full overflow-hidden rounded-lg border border-[#E2E8F0] bg-white"
                      >
                        <img
                          src={docItem.dataUrl}
                          alt={docItem.fileName}
                          className="h-full w-full object-contain"
                        />
                        <span className="inline-flex items-center gap-1 rounded bg-[#0B2545]/80 px-2 py-0.5 text-[10px] font-medium text-white absolute bottom-2 right-2">
                          <Eye className="h-3 w-3" aria-hidden="true" />
                          Ampliar
                        </span>
                      </button>
                    ) : docItem.externalUrl ? (
                      <a
                        href={docItem.externalUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D4ED8] hover:underline"
                      >
                        Abrir documento externo
                      </a>
                    ) : (
                      <p className="text-xs text-[#64748B]">Sem pré-visualização disponível.</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Image Preview Modal */}
      {previewImage && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={previewImage.title}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-[#07192F]/80 p-4"
          onClick={() => setPreviewImage(null)}
        >
          <div
            className="max-w-3xl w-full rounded-2xl bg-white p-4 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm font-semibold text-[#0B2545] truncate">{previewImage.title}</p>
              <button
                type="button"
                onClick={() => setPreviewImage(null)}
                aria-label="Fechar pré-visualização"
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E2E8F0] text-[#475569]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <img
              src={previewImage.src}
              alt={previewImage.title}
              className="max-h-[75vh] w-full object-contain rounded-xl bg-[#F1F5F9]"
            />
          </div>
        </div>
      )}
    </div>
  );
};
