import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  FileText,
  Lock,
  ShieldCheck,
  Store as StoreIcon,
  Upload,
} from 'lucide-react';
import { ANGOLA_PROVINCES, getMunicipalitiesForProvince } from '../data/angolaLocations';
import { PRODUCT_CATEGORIES } from '../data/categories';
import { formatUpdatedAt, getPrivateDocLabel, getStoreApplicationStatusLabel } from '../lib/formatters';
import { compressImageFile } from '../lib/media';
import {
  listMyStoreApplications,
  resubmitStoreApplication,
  submitStoreApplication,
} from '../services/storeService';
import type { AppRoute, PrivateDocType, StoreApplication } from '../types/domain';

interface StoreApplyPageProps {
  user: { uid: string; email: string | null; displayName: string | null } | null;
  authBusy: boolean;
  onSignIn: () => void;
  onNavigate: (route: AppRoute) => void;
  onToast: (message: string, tone?: 'success' | 'error') => void;
}

interface PendingDocItem {
  docType: PrivateDocType;
  fileName: string;
  mimeType?: string;
  dataUrl?: string;
  externalUrl?: string;
}

const DOC_SLOTS: { type: PrivateDocType; title: string; required: boolean; hint: string }[] = [
  {
    type: 'store_photo',
    title: 'Fotografia do estabelecimento',
    required: true,
    hint: 'Fachada ou interior visível da loja física (JPG, PNG ou WebP).',
  },
  {
    type: 'license_alvara',
    title: 'Alvará ou autorização da atividade',
    required: true,
    hint: 'Fotografia legível do documento legal da atividade comercial.',
  },
  {
    type: 'owner_id',
    title: 'Identificação do responsável',
    required: true,
    hint: 'Bilhete de Identidade ou passaporte do representante legal.',
  },
  {
    type: 'legitimacy_doc',
    title: 'Documento de legitimidade',
    required: false,
    hint: 'Procuração, pacto social ou comprovativo de representação (se aplicável).',
  },
];

export const StoreApplyPage: React.FC<StoreApplyPageProps> = ({
  user,
  authBusy,
  onSignIn,
  onNavigate,
  onToast,
}) => {
  const [applications, setApplications] = useState<StoreApplication[]>([]);
  const [loadingApps, setLoadingApps] = useState(false);

  const [commercialName, setCommercialName] = useState('');
  const [legalName, setLegalName] = useState('');
  const [nif, setNif] = useState('');
  const [phone, setPhone] = useState('');
  const [province, setProvince] = useState('Luanda');
  const [municipality, setMunicipality] = useState('Luanda');
  const [neighborhood, setNeighborhood] = useState('');
  const [address, setAddress] = useState('');
  const [openingHours, setOpeningHours] = useState('Seg–Sáb, 08h00–18h00');
  const [description, setDescription] = useState('');
  const [selectedCategories, setSelectedCategories] = useState<string[]>([PRODUCT_CATEGORIES[0].id]);
  const [docs, setDocs] = useState<PendingDocItem[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [editingCorrectionId, setEditingCorrectionId] = useState<string | null>(null);

  const loadMine = async (uid: string) => {
    setLoadingApps(true);
    try {
      const list = await listMyStoreApplications(uid);
      setApplications(list);
    } catch {
      // Non-blocking read
    } finally {
      setLoadingApps(false);
    }
  };

  useEffect(() => {
    if (!user) {
      setApplications([]);
      return;
    }
    void loadMine(user.uid);
  }, [user]);

  const municipalities = getMunicipalitiesForProvince(province);

  const toggleCategory = (catId: string) => {
    setSelectedCategories((prev) =>
      prev.includes(catId) ? prev.filter((id) => id !== catId) : [...prev, catId]
    );
  };

  const handleFileSelect = async (docType: PrivateDocType, file: File | null) => {
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, 960, 0.65, 260_000);
      setDocs((prev) => [
        ...prev.filter((d) => d.docType !== docType),
        {
          docType,
          fileName: compressed.fileName,
          mimeType: compressed.mimeType,
          dataUrl: compressed.dataUrl,
        },
      ]);
      onToast(`${getPrivateDocLabel(docType)} anexado com segurança.`, 'success');
    } catch (error) {
      onToast(
        error instanceof Error ? error.message : 'Não foi possível processar a imagem selecionada.',
        'error'
      );
    }
  };

  const startCorrection = (app: StoreApplication) => {
    setEditingCorrectionId(app.id);
    setCommercialName(app.commercialName);
    setLegalName(app.legalName);
    setNif(app.nif);
    setPhone(app.phone);
    setProvince(app.province);
    setMunicipality(app.municipality);
    setNeighborhood(app.neighborhood || '');
    setAddress(app.address);
    setOpeningHours(app.openingHours || '');
    setDescription(app.description || '');
    setSelectedCategories(app.categoryIds || [PRODUCT_CATEGORIES[0].id]);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !user.email) {
      onToast('Inicie sessão com o Google para enviar a candidatura.', 'error');
      return;
    }
    if (selectedCategories.length === 0) {
      onToast('Selecione pelo menos uma categoria comercial.', 'error');
      return;
    }

    if (!editingCorrectionId) {
      const hasPhoto = docs.some((d) => d.docType === 'store_photo');
      const hasAlvara = docs.some((d) => d.docType === 'license_alvara');
      const hasId = docs.some((d) => d.docType === 'owner_id');
      if (!hasPhoto || !hasAlvara || !hasId) {
        onToast(
          'Anexe a fotografia do estabelecimento, o alvará e o documento de identificação.',
          'error'
        );
        return;
      }
    }

    setSubmitting(true);
    try {
      if (editingCorrectionId) {
        await resubmitStoreApplication(editingCorrectionId, user.uid, user.email, {
          commercialName,
          legalName,
          nif,
          phone,
          province,
          municipality,
          neighborhood,
          address,
          openingHours,
          description,
          categoryIds: selectedCategories,
        });
        setEditingCorrectionId(null);
        onToast('Correções reenviadas para nova análise administrativa.', 'success');
      } else {
        await submitStoreApplication({
          ownerId: user.uid,
          ownerEmail: user.email,
          commercialName,
          legalName,
          nif,
          phone,
          province,
          municipality,
          neighborhood,
          address,
          openingHours,
          description,
          categoryIds: selectedCategories,
          documents: docs,
        });
        setCommercialName('');
        setLegalName('');
        setNif('');
        setPhone('');
        setNeighborhood('');
        setAddress('');
        setDescription('');
        setDocs([]);
        onToast('Candidatura submetida com sucesso. Acompanhe o estado abaixo.', 'success');
      }
      await loadMine(user.uid);
    } catch {
      onToast('Não foi possível submeter a candidatura. Verifique os campos e tente novamente.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl px-4 md:px-6 py-6 md:py-10 space-y-8">
      <button
        type="button"
        onClick={() => onNavigate({ view: 'home' })}
        className="inline-flex min-h-[40px] items-center gap-1.5 text-sm font-medium text-[#475569] hover:text-[#0B2545]"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Voltar ao início
      </button>

      <div>
        <p className="text-xs font-semibold text-[#1D4ED8]">Candidatura de estabelecimentos</p>
        <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-[#0B2545]">
          Registe a sua loja física no PreçoCerto
        </h1>
        <p className="mt-2 text-sm text-[#475569] leading-relaxed max-w-2xl">
          Lojas aprovadas recebem o selo de verificação do PreçoCerto e podem publicar preços e
          promoções diretamente no catálogo, sem aprovação individual por produto.
        </p>
      </div>

      {/* Transparency note */}
      <div className="flex items-start gap-3 rounded-xl border border-[#CBD5E1] bg-white p-4 text-sm text-[#334155]">
        <Lock className="h-4 w-4 shrink-0 text-[#1D4ED8] mt-0.5" aria-hidden="true" />
        <div className="space-y-1">
          <p className="font-semibold text-[#0B2545]">
            Documentos privados e selo de verificação editorial
          </p>
          <p className="text-xs sm:text-sm text-[#475569] leading-relaxed">
            O alvará, a identificação do responsável e os comprovativos ficam guardados em área
            estritamente privada, acessíveis apenas a administradores autorizados. O selo de loja
            verificada representa a análise documental feita pelo PreçoCerto e não constitui uma
            certificação oficial do Estado angolano.
          </p>
        </div>
      </div>

      {!user ? (
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-8 text-center">
          <StoreIcon className="mx-auto h-8 w-8 text-[#1D4ED8]" aria-hidden="true" />
          <h2 className="mt-3 font-display text-lg font-bold text-[#0B2545]">
            Inicie sessão para submeter a candidatura
          </h2>
          <p className="mt-1.5 text-sm text-[#475569] max-w-md mx-auto">
            A conta Google utilizada ficará vinculada como responsável legal do painel da loja após
            aprovação administrativa.
          </p>
          <button
            type="button"
            onClick={onSignIn}
            disabled={authBusy}
            className="mt-5 min-h-[46px] rounded-xl bg-[#1D4ED8] px-6 text-sm font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-60"
          >
            {authBusy ? 'A ligar...' : 'Entrar com o Google'}
          </button>
        </div>
      ) : (
        <>
          {/* Existing applications tracker */}
          {!loadingApps && applications.length > 0 && (
            <section className="space-y-3">
              <h2 className="font-display text-lg font-bold text-[#0B2545]">
                As suas candidaturas
              </h2>
              <div className="divide-y divide-[#E2E8F0] rounded-2xl border border-[#E2E8F0] bg-white overflow-hidden">
                {applications.map((app) => {
                  const statusInfo = getStoreApplicationStatusLabel(app.status);
                  return (
                    <div key={app.id} className="p-5 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                          <h3 className="font-display text-base font-semibold text-[#0B2545]">
                            {app.commercialName}
                          </h3>
                          <span className={`text-xs font-semibold ${statusInfo.tone}`}>
                            {statusInfo.label}
                          </span>
                        </div>
                        <p className="text-xs text-[#64748B]">
                          {app.legalName} · NIF {app.nif} · {app.municipality}, {app.province}
                        </p>
                        <p className="text-xs text-[#64748B]">
                          Submetida em {formatUpdatedAt(app.createdAt)}
                        </p>
                        {app.reviewNote && (
                          <p className="mt-2 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] px-3 py-2 text-xs text-[#334155]">
                            <strong>Nota da administração:</strong> {app.reviewNote}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap gap-2 shrink-0">
                        {app.status === 'correction_requested' && (
                          <button
                            type="button"
                            onClick={() => startCorrection(app)}
                            className="min-h-[40px] rounded-xl bg-[#1D4ED8] px-4 text-xs font-semibold text-white hover:bg-[#1E40AF]"
                          >
                            Corrigir candidatura
                          </button>
                        )}
                        {app.status === 'approved' && (
                          <button
                            type="button"
                            onClick={() => onNavigate({ view: 'store_panel' })}
                            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#059669] px-4 text-xs font-semibold text-white hover:bg-[#047857]"
                          >
                            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                            Abrir Painel da Loja
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Application form */}
          <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5 md:p-8">
            <div className="flex items-center justify-between gap-4">
              <h2 className="font-display text-lg font-bold text-[#0B2545]">
                {editingCorrectionId ? 'Reenviar correções da candidatura' : 'Formulário de candidatura'}
              </h2>
              {editingCorrectionId && (
                <button
                  type="button"
                  onClick={() => setEditingCorrectionId(null)}
                  className="text-xs font-semibold text-[#64748B] hover:text-[#0B2545]"
                >
                  Cancelar edição
                </button>
              )}
            </div>

            <form onSubmit={handleSubmit} className="mt-5 space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="sa-comm" className="block text-sm font-medium text-[#0B2545]">
                    Nome comercial *
                  </label>
                  <input
                    id="sa-comm"
                    type="text"
                    required
                    maxLength={120}
                    value={commercialName}
                    onChange={(e) => setCommercialName(e.target.value)}
                    placeholder="Nome visível ao público"
                    className="mt-1.5 w-full min-h-[44px] rounded-xl border border-[#CBD5E1] px-3.5 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="sa-legal" className="block text-sm font-medium text-[#0B2545]">
                    Nome da empresa *
                  </label>
                  <input
                    id="sa-legal"
                    type="text"
                    required
                    maxLength={160}
                    value={legalName}
                    onChange={(e) => setLegalName(e.target.value)}
                    placeholder="Denominação legal (Lda, S.A., etc.)"
                    className="mt-1.5 w-full min-h-[44px] rounded-xl border border-[#CBD5E1] px-3.5 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="sa-nif" className="block text-sm font-medium text-[#0B2545]">
                    NIF *
                  </label>
                  <input
                    id="sa-nif"
                    type="text"
                    required
                    maxLength={40}
                    value={nif}
                    onChange={(e) => setNif(e.target.value)}
                    placeholder="Número de Identificação Fiscal"
                    className="mt-1.5 w-full min-h-[44px] rounded-xl border border-[#CBD5E1] px-3.5 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="sa-phone" className="block text-sm font-medium text-[#0B2545]">
                    Telefone de contacto *
                  </label>
                  <input
                    id="sa-phone"
                    type="tel"
                    required
                    maxLength={32}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+244 9XX XXX XXX"
                    className="mt-1.5 w-full min-h-[44px] rounded-xl border border-[#CBD5E1] px-3.5 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="sa-prov" className="block text-sm font-medium text-[#0B2545]">
                    Província *
                  </label>
                  <select
                    id="sa-prov"
                    value={province}
                    onChange={(e) => {
                      const next = e.target.value;
                      setProvince(next);
                      const firstMun = getMunicipalitiesForProvince(next)[0] || next;
                      setMunicipality(firstMun);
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
                  <label htmlFor="sa-mun" className="block text-sm font-medium text-[#0B2545]">
                    Município *
                  </label>
                  <select
                    id="sa-mun"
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
                <div>
                  <label htmlFor="sa-neigh" className="block text-sm font-medium text-[#0B2545]">
                    Bairro / Zona
                  </label>
                  <input
                    id="sa-neigh"
                    type="text"
                    maxLength={80}
                    value={neighborhood}
                    onChange={(e) => setNeighborhood(e.target.value)}
                    placeholder="Ex.: Maianga, Talatona"
                    className="mt-1.5 w-full min-h-[44px] rounded-xl border border-[#CBD5E1] px-3.5 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="sa-hours" className="block text-sm font-medium text-[#0B2545]">
                    Horário de funcionamento
                  </label>
                  <input
                    id="sa-hours"
                    type="text"
                    maxLength={120}
                    value={openingHours}
                    onChange={(e) => setOpeningHours(e.target.value)}
                    className="mt-1.5 w-full min-h-[44px] rounded-xl border border-[#CBD5E1] px-3.5 text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="sa-addr" className="block text-sm font-medium text-[#0B2545]">
                    Endereço físico completo *
                  </label>
                  <input
                    id="sa-addr"
                    type="text"
                    required
                    maxLength={240}
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Rua, número, referência próxima"
                    className="mt-1.5 w-full min-h-[44px] rounded-xl border border-[#CBD5E1] px-3.5 text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="sa-desc" className="block text-sm font-medium text-[#0B2545]">
                    Descrição do estabelecimento
                  </label>
                  <textarea
                    id="sa-desc"
                    rows={3}
                    maxLength={600}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Breve resumo dos produtos vendidos e atendimento presencial."
                    className="mt-1.5 w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm"
                  />
                </div>
              </div>

              <div>
                <p className="text-sm font-medium text-[#0B2545]">Categorias comercializadas *</p>
                <div className="mt-2 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {PRODUCT_CATEGORIES.map((cat) => {
                    const selected = selectedCategories.includes(cat.id);
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => toggleCategory(cat.id)}
                        className={`min-h-[42px] rounded-xl border px-3 text-xs font-semibold transition-colors ${
                          selected
                            ? 'border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8]'
                            : 'border-[#CBD5E1] bg-white text-[#475569] hover:bg-[#F8FAFC]'
                        }`}
                      >
                        {cat.shortName}
                      </button>
                    );
                  })}
                </div>
              </div>

              {!editingCorrectionId && (
                <div className="space-y-3 pt-4 border-t border-[#F1F5F9]">
                  <div>
                    <h3 className="font-display text-base font-semibold text-[#0B2545]">
                      Fotografias e documentação privada
                    </h3>
                    <p className="mt-1 text-xs text-[#64748B]">
                      As imagens são comprimidas localmente e armazenadas numa área privada do
                      Firestore (sem ativar armazenamento pago).
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {DOC_SLOTS.map((slot) => {
                      const attached = docs.find((d) => d.docType === slot.type);
                      return (
                        <div
                          key={slot.type}
                          className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 flex flex-col justify-between gap-3"
                        >
                          <div>
                            <p className="text-sm font-semibold text-[#0B2545]">
                              {slot.title}
                              {slot.required ? ' *' : ''}
                            </p>
                            <p className="mt-0.5 text-xs text-[#64748B]">{slot.hint}</p>
                          </div>

                          <label className="inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-2 rounded-lg border border-[#CBD5E1] bg-white px-3 text-xs font-semibold text-[#0B2545] hover:bg-[#F1F5F9]">
                            {attached ? (
                              <>
                                <FileText className="h-4 w-4 text-[#059669]" aria-hidden="true" />
                                <span className="truncate max-w-[180px]">{attached.fileName}</span>
                              </>
                            ) : (
                              <>
                                <Upload className="h-4 w-4 text-[#1D4ED8]" aria-hidden="true" />
                                <span>Carregar imagem</span>
                              </>
                            )}
                            <input
                              type="file"
                              accept="image/*"
                              className="sr-only"
                              onChange={(e) =>
                                void handleFileSelect(slot.type, e.target.files?.[0] || null)
                              }
                            />
                          </label>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={submitting}
                  className="min-h-[48px] rounded-xl bg-[#1D4ED8] px-6 text-sm font-semibold text-white hover:bg-[#1E40AF] transition-colors disabled:opacity-60"
                >
                  {submitting
                    ? 'A enviar...'
                    : editingCorrectionId
                      ? 'Reenviar candidatura'
                      : 'Submeter candidatura'}
                </button>
              </div>
            </form>
          </section>
        </>
      )}
    </div>
  );
};
