import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Calculator,
  Check,
  Edit3,
  MapPin,
  Minus,
  Plus,
  Search,
  ShieldCheck,
  ShoppingBasket,
  Store,
  Trash2,
  X,
} from 'lucide-react';
import { ANGOLA_PROVINCES, getMunicipalitiesForProvince } from '../data/angolaLocations';
import { getOfferConfirmationInfo } from '../lib/availability';
import { formatKwanza } from '../lib/formatters';
import { calculateShoppingListSavings } from '../lib/savingsCalculator';
import {
  createShoppingList,
  deleteShoppingList,
  listUserShoppingLists,
  updateShoppingList,
} from '../services/shoppingListService';
import type {
  AppRoute,
  LocationPreference,
  OfferWithProduct,
  ShoppingList,
  ShoppingListItem,
  UserProfile,
} from '../types/domain';
import { ProductImage } from '../components/ProductImage';

interface ShoppingListsPageProps {
  profile: UserProfile | null;
  offers: OfferWithProduct[];
  location: LocationPreference;
  onRequireSignIn: () => Promise<void>;
  onNavigate: (route: AppRoute) => void;
}

export const ShoppingListsPage: React.FC<ShoppingListsPageProps> = ({
  profile,
  offers,
  location,
  onRequireSignIn,
  onNavigate,
}) => {
  const [lists, setLists] = useState<ShoppingList[]>([]);
  const [selectedListId, setSelectedListId] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const [newListName, setNewListName] = useState('');
  const [renaming, setRenaming] = useState(false);
  const [renameDraft, setRenameDraft] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [guestItems, setGuestItems] = useState<ShoppingListItem[]>([]);
  const [guestTransport, setGuestTransport] = useState<string>('');

  const [transportInput, setTransportInput] = useState<string>('');
  const [provinceFilter, setProvinceFilter] = useState<string>(location.province || 'all');
  const [municipalityFilter, setMunicipalityFilter] = useState<string>(location.municipality || 'all');

  const [productQuery, setProductQuery] = useState('');
  const [showPicker, setShowPicker] = useState(false);

  const loadLists = async (uid: string) => {
    setLoading(true);
    setFeedback(null);
    try {
      const fetched = await listUserShoppingLists(uid);
      setLists(fetched);
      if (fetched.length > 0) {
        setSelectedListId((prev) =>
          prev && fetched.some((l) => l.id === prev) ? prev : fetched[0].id
        );
      } else {
        setSelectedListId('');
      }
    } catch (error) {
      setFeedback({
        tone: 'error',
        text: error instanceof Error ? error.message : 'Não foi possível carregar as suas listas.',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (profile?.uid) {
      void loadLists(profile.uid);
    } else {
      setLists([]);
      setSelectedListId('');
    }
  }, [profile?.uid]);

  const activeList = useMemo(
    () => lists.find((l) => l.id === selectedListId) || null,
    [lists, selectedListId]
  );

  useEffect(() => {
    if (activeList) {
      setTransportInput(
        typeof activeList.transportPerStoreKz === 'number' && activeList.transportPerStoreKz > 0
          ? String(activeList.transportPerStoreKz)
          : ''
      );
      setRenameDraft(activeList.name);
      setRenaming(false);
    }
  }, [activeList?.id]);

  const activeItems = profile ? activeList?.items || [] : guestItems;
  const activeTransportStr = profile ? transportInput : guestTransport;
  const parsedTransport = useMemo(() => {
    const cleaned = Number(activeTransportStr.replace(/[^\d]/g, ''));
    return Number.isFinite(cleaned) && cleaned > 0 ? cleaned : 0;
  }, [activeTransportStr]);

  const municipalities = useMemo(
    () => (provinceFilter !== 'all' ? getMunicipalitiesForProvince(provinceFilter) : []),
    [provinceFilter]
  );

  // Unique available products grouped by equivalenceKey for picking
  const pickableProducts = useMemo(() => {
    const now = new Date();
    const map = new Map<
      string,
      {
        productId: string;
        equivalenceKey: string;
        productName: string;
        brand?: string;
        sizeOrCapacity?: string;
        imageUrl?: string;
        minPriceKz: number;
        storesCount: number;
      }
    >();

    for (const entry of offers) {
      if (!entry.product) continue;
      const info = getOfferConfirmationInfo(entry.offer, now);
      if (!info.isVisibleAsAvailable) continue;
      const eqKey = entry.product.equivalenceKey || entry.offer.equivalenceKey;
      const existing = map.get(eqKey);
      if (!existing) {
        map.set(eqKey, {
          productId: entry.product.id,
          equivalenceKey: eqKey,
          productName: entry.product.name,
          brand: entry.product.brand,
          sizeOrCapacity: entry.product.sizeOrCapacity,
          imageUrl: entry.product.imageUrl,
          minPriceKz: entry.effectivePriceKz,
          storesCount: 1,
        });
      } else {
        existing.minPriceKz = Math.min(existing.minPriceKz, entry.effectivePriceKz);
        existing.storesCount += 1;
      }
    }

    const q = productQuery.trim().toLowerCase();
    return Array.from(map.values())
      .filter((item) => {
        if (!q) return true;
        return `${item.productName} ${item.brand || ''} ${item.sizeOrCapacity || ''}`
          .toLowerCase()
          .includes(q);
      })
      .sort((a, b) => a.productName.localeCompare(b.productName, 'pt'));
  }, [offers, productQuery]);

  const savingsResult = useMemo(
    () =>
      calculateShoppingListSavings({
        items: activeItems,
        offers,
        transportPerStoreKz: parsedTransport,
        province: provinceFilter,
        municipality: municipalityFilter,
      }),
    [activeItems, offers, parsedTransport, provinceFilter, municipalityFilter]
  );

  const persistListUpdate = async (
    nextItems: ShoppingListItem[],
    nextName?: string,
    nextTransportKz?: number
  ) => {
    if (!profile || !activeList) {
      setGuestItems(nextItems);
      return;
    }
    const targetName = nextName ?? activeList.name;
    const targetTransport =
      nextTransportKz !== undefined ? nextTransportKz : parsedTransport;

    setLists((prev) =>
      prev.map((l) =>
        l.id === activeList.id
          ? { ...l, name: targetName, items: nextItems, transportPerStoreKz: targetTransport }
          : l
      )
    );

    setSaving(true);
    setFeedback(null);
    try {
      await updateShoppingList({
        userId: profile.uid,
        listId: activeList.id,
        name: targetName,
        items: nextItems,
        transportPerStoreKz: targetTransport,
      });
    } catch (error) {
      setFeedback({
        tone: 'error',
        text: error instanceof Error ? error.message : 'Erro ao guardar alterações da lista.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleCreateList = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newListName.trim();
    if (!clean) return;
    if (!profile) {
      await onRequireSignIn();
      return;
    }
    setSaving(true);
    setFeedback(null);
    try {
      const created = await createShoppingList({
        userId: profile.uid,
        name: clean,
        items: [],
      });
      setLists((prev) => [created, ...prev]);
      setSelectedListId(created.id);
      setNewListName('');
      setShowPicker(true);
      setFeedback({ tone: 'success', text: `Lista "${created.name}" criada.` });
    } catch (error) {
      setFeedback({
        tone: 'error',
        text: error instanceof Error ? error.message : 'Não foi possível criar a lista.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleRenameSubmit = async () => {
    if (!activeList) return;
    const clean = renameDraft.trim();
    if (!clean) return;
    await persistListUpdate(activeList.items, clean);
    setRenaming(false);
    setFeedback({ tone: 'success', text: 'Nome da lista atualizado.' });
  };

  const handleDeleteList = async (listId: string) => {
    if (!profile) return;
    setSaving(true);
    setFeedback(null);
    try {
      await deleteShoppingList(profile.uid, listId);
      const remaining = lists.filter((l) => l.id !== listId);
      setLists(remaining);
      setSelectedListId(remaining[0]?.id || '');
      setConfirmDeleteId(null);
      setFeedback({ tone: 'success', text: 'Lista removida.' });
    } catch (error) {
      setFeedback({
        tone: 'error',
        text: error instanceof Error ? error.message : 'Não foi possível remover a lista.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleAddProduct = async (product: (typeof pickableProducts)[number]) => {
    if (profile && !activeList) {
      setSaving(true);
      try {
        const firstItem: ShoppingListItem = {
          productId: product.productId,
          equivalenceKey: product.equivalenceKey,
          productName: product.productName,
          brand: product.brand,
          sizeOrCapacity: product.sizeOrCapacity,
          imageUrl: product.imageUrl && !product.imageUrl.startsWith('data:') ? product.imageUrl : undefined,
          quantity: 1,
        };
        const created = await createShoppingList({
          userId: profile.uid,
          name: 'Lista de compras',
          items: [firstItem],
        });
        setLists([created]);
        setSelectedListId(created.id);
        setFeedback({ tone: 'success', text: `${product.productName} adicionado à nova lista.` });
      } catch (error) {
        setFeedback({
          tone: 'error',
          text: error instanceof Error ? error.message : 'Erro ao criar lista.',
        });
      } finally {
        setSaving(false);
      }
      return;
    }

    const existing = activeItems.find((i) => i.equivalenceKey === product.equivalenceKey);
    const nextItems = existing
      ? activeItems.map((i) =>
          i.equivalenceKey === product.equivalenceKey
            ? { ...i, quantity: Math.min(999, i.quantity + 1) }
            : i
        )
      : [
          ...activeItems,
          {
            productId: product.productId,
            equivalenceKey: product.equivalenceKey,
            productName: product.productName,
            brand: product.brand,
            sizeOrCapacity: product.sizeOrCapacity,
            imageUrl:
              product.imageUrl && !product.imageUrl.startsWith('data:')
                ? product.imageUrl
                : undefined,
            quantity: 1,
          },
        ];

    await persistListUpdate(nextItems);
  };

  const handleChangeQty = async (eqKey: string, delta: number) => {
    const nextItems = activeItems
      .map((i) => (i.equivalenceKey === eqKey ? { ...i, quantity: i.quantity + delta } : i))
      .filter((i) => i.quantity > 0);
    await persistListUpdate(nextItems);
  };

  const handleRemoveItem = async (eqKey: string) => {
    const nextItems = activeItems.filter((i) => i.equivalenceKey !== eqKey);
    await persistListUpdate(nextItems);
  };

  const handleSaveTransport = async () => {
    if (!profile || !activeList) return;
    await persistListUpdate(activeList.items, activeList.name, parsedTransport);
    setFeedback({ tone: 'success', text: 'Custo de deslocação atualizado para o cálculo.' });
  };

  return (
    <div className="mx-auto max-w-6xl px-4 md:px-6 py-6 md:py-10 space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#047857]">
            <Calculator className="h-4 w-4" aria-hidden="true" />
            <span>Comparador de listas em lojas físicas</span>
          </div>
          <h1 className="mt-1 font-display text-2xl md:text-3xl font-bold text-[#0B2545]">
            Quanto posso poupar?
          </h1>
          <p className="mt-1.5 text-sm text-[#475569] max-w-2xl">
            Monte a sua lista de compras e compare o total numa única loja física versus dividir
            entre lojas mais baratas — com total transparência e sem estimativas inventadas.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowPicker((prev) => !prev)}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#1D4ED8] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1E40AF] transition-colors shrink-0"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Adicionar produtos
        </button>
      </div>

      {!profile && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-[#BFDBFE] bg-[#EFF6FF] p-4">
          <div className="text-sm text-[#0B2545]">
            <strong>Modo de simulação rápida.</strong> Entre com Google para guardar múltiplas
            listas de compras e aceder em qualquer dispositivo.
          </div>
          <button
            type="button"
            onClick={() => void onRequireSignIn()}
            className="min-h-[40px] rounded-xl bg-[#0B2545] px-4 text-xs font-semibold text-white hover:bg-[#13355E] shrink-0"
          >
            Entrar para guardar
          </button>
        </div>
      )}

      {feedback && (
        <div
          role={feedback.tone === 'error' ? 'alert' : 'status'}
          className={`flex items-center justify-between gap-2 rounded-xl border px-4 py-3 text-sm ${
            feedback.tone === 'error'
              ? 'border-red-200 bg-red-50 text-red-700'
              : 'border-[#A7F3D0] bg-[#ECFDF5] text-[#047857]'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs font-semibold opacity-80 hover:opacity-100"
            aria-label="Fechar aviso"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* List management bar (signed in) */}
      {profile && (
        <section className="rounded-2xl border border-[#E2E8F0] bg-white p-4 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {loading ? (
                <span className="text-xs text-[#64748B]">A carregar listas...</span>
              ) : lists.length === 0 ? (
                <span className="text-sm text-[#475569]">Ainda não tem listas guardadas.</span>
              ) : (
                lists.map((list) => (
                  <button
                    key={list.id}
                    type="button"
                    onClick={() => setSelectedListId(list.id)}
                    className={`min-h-[38px] rounded-xl border px-3.5 py-1.5 text-sm font-medium transition-colors ${
                      list.id === selectedListId
                        ? 'border-[#0B2545] bg-[#0B2545] text-white'
                        : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#0B2545] hover:bg-[#F1F5F9]'
                    }`}
                  >
                    {list.name}
                    <span className="ml-1.5 text-xs opacity-75">({list.items.length})</span>
                  </button>
                ))
              )}
            </div>

            <form onSubmit={handleCreateList} className="flex gap-2">
              <input
                type="text"
                value={newListName}
                onChange={(e) => setNewListName(e.target.value)}
                placeholder="Nova lista (ex.: Compras do mês)"
                maxLength={100}
                className="min-h-[40px] w-full sm:w-56 rounded-xl border border-[#CBD5E1] px-3 text-sm text-[#0B2545] focus:border-[#1D4ED8] focus:outline-none"
              />
              <button
                type="submit"
                disabled={!newListName.trim() || saving}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#0B2545] px-3.5 text-xs font-semibold text-white hover:bg-[#13355E] disabled:opacity-50 shrink-0"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Criar
              </button>
            </form>
          </div>

          {activeList && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#F1F5F9]">
              {renaming ? (
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={renameDraft}
                    onChange={(e) => setRenameDraft(e.target.value)}
                    maxLength={100}
                    className="min-h-[36px] rounded-lg border border-[#CBD5E1] px-3 text-sm text-[#0B2545]"
                  />
                  <button
                    type="button"
                    onClick={() => void handleRenameSubmit()}
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-[#059669] px-3 text-xs font-semibold text-white"
                  >
                    <Check className="h-3.5 w-3.5" />
                    Guardar
                  </button>
                  <button
                    type="button"
                    onClick={() => setRenaming(false)}
                    className="min-h-[36px] rounded-lg border border-[#CBD5E1] px-3 text-xs font-medium text-[#475569]"
                  >
                    Cancelar
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <span className="font-display font-semibold text-[#0B2545]">
                    {activeList.name}
                  </span>
                  <button
                    type="button"
                    onClick={() => setRenaming(true)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#1D4ED8] hover:underline"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    Renomear
                  </button>
                </div>
              )}

              {confirmDeleteId === activeList.id ? (
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-red-700 font-medium">Eliminar esta lista?</span>
                  <button
                    type="button"
                    onClick={() => void handleDeleteList(activeList.id)}
                    className="rounded-lg bg-red-600 px-2.5 py-1.5 font-semibold text-white hover:bg-red-700"
                  >
                    Confirmar
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(null)}
                    className="rounded-lg border border-[#CBD5E1] px-2.5 py-1.5 font-medium text-[#475569]"
                  >
                    Cancelar
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(activeList.id)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-red-700 hover:underline"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Apagar lista
                </button>
              )}
            </div>
          )}
        </section>
      )}

      {/* Product Picker Drawer/Panel */}
      {showPicker && (
        <section className="rounded-2xl border border-[#CBD5E1] bg-white p-4 md:p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-base font-bold text-[#0B2545]">
              Adicionar produto disponível do catálogo
            </h2>
            <button
              type="button"
              onClick={() => setShowPicker(false)}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-[#475569] hover:bg-[#F1F5F9]"
              aria-label="Fechar seletor"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="relative">
            <Search
              className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#64748B]"
              aria-hidden="true"
            />
            <input
              type="text"
              value={productQuery}
              onChange={(e) => setProductQuery(e.target.value)}
              placeholder="Pesquisar por nome, marca ou capacidade..."
              className="min-h-[44px] w-full rounded-xl border border-[#CBD5E1] pl-10 pr-4 text-sm text-[#0B2545] focus:border-[#1D4ED8] focus:outline-none"
            />
          </div>

          {pickableProducts.length === 0 ? (
            <p className="text-sm text-[#64748B] py-4 text-center">
              Nenhum produto disponível corresponde à pesquisa.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 max-h-80 overflow-y-auto pr-1">
              {pickableProducts.slice(0, 24).map((item) => {
                const inList = activeItems.find((i) => i.equivalenceKey === item.equivalenceKey);
                return (
                  <div
                    key={item.equivalenceKey}
                    className="flex items-center gap-3 rounded-xl border border-[#E2E8F0] p-2.5"
                  >
                    <div className="h-12 w-12 shrink-0 rounded-lg bg-[#F1F5F9] overflow-hidden">
                      <ProductImage
                        src={item.imageUrl}
                        alt={item.productName}
                        fallbackLabel={item.productName}
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-[#0B2545] truncate">
                        {item.productName}
                      </p>
                      <p className="text-[11px] text-[#64748B] truncate">
                        Desde {formatKwanza(item.minPriceKz)} · {item.storesCount}{' '}
                        {item.storesCount === 1 ? 'oferta' : 'ofertas'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleAddProduct(item)}
                      className="inline-flex h-9 shrink-0 items-center justify-center rounded-lg bg-[#1D4ED8] px-2.5 text-xs font-semibold text-white hover:bg-[#1E40AF]"
                    >
                      {inList ? `+1 (${inList.quantity})` : 'Adicionar'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Main layout: Items + Savings Comparison */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left column: Items & optional filters */}
        <div className="lg:col-span-5 space-y-4">
          <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5">
            <div className="flex items-center justify-between gap-2 mb-4">
              <h2 className="font-display text-base font-bold text-[#0B2545] flex items-center gap-2">
                <ShoppingBasket className="h-4 w-4 text-[#1D4ED8]" aria-hidden="true" />
                Itens da lista ({activeItems.length})
              </h2>
              {saving && <span className="text-[11px] text-[#64748B]">A guardar...</span>}
            </div>

            {activeItems.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#CBD5E1] p-6 text-center">
                <p className="text-sm font-medium text-[#0B2545]">A sua lista está vazia</p>
                <p className="mt-1 text-xs text-[#64748B]">
                  Adicione produtos disponíveis para comparar os preços entre lojas físicas.
                </p>
                <button
                  type="button"
                  onClick={() => setShowPicker(true)}
                  className="mt-4 inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#0B2545] px-4 text-xs font-semibold text-white hover:bg-[#13355E]"
                >
                  <Plus className="h-4 w-4" />
                  Escolher produtos
                </button>
              </div>
            ) : (
              <ul className="divide-y divide-[#F1F5F9]">
                {activeItems.map((item) => (
                  <li key={item.equivalenceKey} className="py-3 flex items-center gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-[#0B2545] truncate">
                        {item.productName}
                      </p>
                      <p className="text-xs text-[#64748B] truncate">
                        {[item.brand, item.sizeOrCapacity].filter(Boolean).join(' · ') ||
                          'Referência equivalente'}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleChangeQty(item.equivalenceKey, -1)}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#CBD5E1] text-[#0B2545] hover:bg-[#F1F5F9]"
                        aria-label={`Diminuir quantidade de ${item.productName}`}
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="w-7 text-center text-sm font-semibold tabular-nums text-[#0B2545]">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleChangeQty(item.equivalenceKey, 1)}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#CBD5E1] text-[#0B2545] hover:bg-[#F1F5F9]"
                        aria-label={`Aumentar quantidade de ${item.productName}`}
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleRemoveItem(item.equivalenceKey)}
                        className="ml-1 flex h-8 w-8 items-center justify-center rounded-lg text-[#64748B] hover:text-red-700 hover:bg-red-50"
                        aria-label={`Remover ${item.productName}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-4">
            <h3 className="font-display text-sm font-bold text-[#0B2545]">
              Parâmetros opcionais da comparação
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#475569] mb-1">Província</label>
                <select
                  value={provinceFilter}
                  onChange={(e) => {
                    setProvinceFilter(e.target.value);
                    setMunicipalityFilter('all');
                  }}
                  className="min-h-[40px] w-full rounded-xl border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B2545]"
                >
                  <option value="all">Todas as províncias</option>
                  {ANGOLA_PROVINCES.map((p) => (
                    <option key={p.name} value={p.name}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#475569] mb-1">Município</label>
                <select
                  value={municipalityFilter}
                  onChange={(e) => setMunicipalityFilter(e.target.value)}
                  disabled={provinceFilter === 'all'}
                  className="min-h-[40px] w-full rounded-xl border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B2545] disabled:bg-[#F1F5F9]"
                >
                  <option value="all">Todos os municípios</option>
                  {municipalities.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#475569] mb-1">
                Custo estimado de deslocação por loja (Kz — opcional)
              </label>
              <div className="flex gap-2">
                <input
                  type="number"
                  min={0}
                  step={100}
                  inputMode="numeric"
                  value={activeTransportStr}
                  onChange={(e) =>
                    profile ? setTransportInput(e.target.value) : setGuestTransport(e.target.value)
                  }
                  placeholder="Ex.: 1000 (deixe vazio para ignorar)"
                  className="min-h-[40px] flex-1 rounded-xl border border-[#CBD5E1] px-3 text-sm text-[#0B2545] tabular-nums"
                />
                {profile && activeList && (
                  <button
                    type="button"
                    onClick={() => void handleSaveTransport()}
                    className="min-h-[40px] rounded-xl border border-[#CBD5E1] px-3 text-xs font-semibold text-[#0B2545] hover:bg-[#F1F5F9]"
                  >
                    Aplicar
                  </button>
                )}
              </div>
              <p className="mt-1 text-[11px] text-[#64748B]">
                O PreçoCerto nunca inventa custos de transporte: este valor é apenas utilizado se
                for inserido por si.
              </p>
            </div>
          </section>
        </div>

        {/* Right column: Comparison Results */}
        <div className="lg:col-span-7 space-y-4">
          {activeItems.length === 0 ? (
            <section className="rounded-2xl border border-[#E2E8F0] bg-white p-8 text-center">
              <Calculator className="mx-auto h-8 w-8 text-[#94A3B8]" aria-hidden="true" />
              <h2 className="mt-3 font-display text-lg font-bold text-[#0B2545]">
                Adicione produtos para ver a comparação
              </h2>
              <p className="mt-1 text-sm text-[#64748B]">
                Vamos comparar automaticamente o custo total por loja física e a combinação mais
                económica entre lojas.
              </p>
            </section>
          ) : (
            <>
              {/* Key KPI summary */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5] p-4">
                  <p className="text-xs font-medium text-[#047857]">Melhor opção numa só loja</p>
                  <p className="mt-1 font-display text-xl font-bold text-[#0B2545] tabular-nums">
                    {savingsResult.bestFullStore
                      ? formatKwanza(savingsResult.bestFullStore.estimatedTotalWithTransportKz)
                      : 'Sem loja completa'}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#047857] truncate">
                    {savingsResult.bestFullStore
                      ? savingsResult.bestFullStore.storeName
                      : 'Nenhuma loja tem todos os itens'}
                  </p>
                </div>

                <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4">
                  <p className="text-xs font-medium text-[#475569]">Compra dividida otimizada</p>
                  <p className="mt-1 font-display text-xl font-bold text-[#0B2545] tabular-nums">
                    {savingsResult.splitPicks.length > 0
                      ? formatKwanza(savingsResult.splitTotalWithTransportKz)
                      : '—'}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#64748B]">
                    {savingsResult.splitStoresCount}{' '}
                    {savingsResult.splitStoresCount === 1 ? 'loja' : 'lojas'}
                    {parsedTransport > 0
                      ? ` · inclui ${formatKwanza(savingsResult.splitTransportTotalKz)} deslocação`
                      : ''}
                  </p>
                </div>

                <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4">
                  <p className="text-xs font-medium text-[#475569]">Poupança potencial</p>
                  <p className="mt-1 font-display text-xl font-bold text-[#047857] tabular-nums">
                    {formatKwanza(
                      Math.max(
                        savingsResult.potentialSavingsVsWorstKz,
                        savingsResult.potentialSavingsSplitVsBestStoreKz
                      )
                    )}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#64748B]">
                    {savingsResult.potentialSavingsSplitVsBestStoreKz > 0
                      ? 'Dividindo vs melhor loja única'
                      : savingsResult.potentialSavingsVsWorstKz > 0
                        ? 'Melhor vs loja mais cara'
                        : 'Adicione mais lojas ou itens'}
                  </p>
                </div>
              </div>

              {/* Recommendation note */}
              {savingsResult.recommendedStrategy !== 'insufficient_data' && (
                <div className="rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] px-4 py-3 text-sm text-[#0B2545]">
                  {savingsResult.recommendedStrategy === 'split_stores' ? (
                    <span>
                      <strong>Compensa dividir a compra:</strong> comprar cada produto na loja
                      física mais barata
                      {parsedTransport > 0 ? ' (já com o custo de deslocação que inseriu)' : ''}{' '}
                      permite poupar{' '}
                      <strong>
                        {formatKwanza(savingsResult.potentialSavingsSplitVsBestStoreKz)}
                      </strong>{' '}
                      face à melhor loja completa.
                    </span>
                  ) : (
                    <span>
                      <strong>Mais conveniente numa só loja:</strong>{' '}
                      {savingsResult.bestFullStore?.storeName || 'a loja indicada'} oferece a melhor
                      opção global com base nos preços atualmente confirmados.
                    </span>
                  )}
                </div>
              )}

              {/* Store-by-store comparison */}
              <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-3">
                <h2 className="font-display text-base font-bold text-[#0B2545]">
                  Comparação por loja física
                </h2>

                {savingsResult.storeSummaries.length === 0 ? (
                  <p className="text-sm text-[#64748B]">
                    Não encontrámos ofertas disponíveis para os itens desta lista na área
                    selecionada.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {savingsResult.storeSummaries.map((storeSummary, idx) => {
                      const isBestFull = idx === 0 && storeSummary.hasAllItems;
                      return (
                        <div
                          key={storeSummary.storeId}
                          className={`rounded-xl border p-4 ${
                            isBestFull
                              ? 'border-[#059669] bg-[#ECFDF5]/40'
                              : 'border-[#E2E8F0] bg-white'
                          }`}
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                {storeSummary.isStoreVerified ? (
                                  <ShieldCheck
                                    className="h-4 w-4 text-[#1D4ED8] shrink-0"
                                    aria-hidden="true"
                                  />
                                ) : (
                                  <Store
                                    className="h-4 w-4 text-[#64748B] shrink-0"
                                    aria-hidden="true"
                                  />
                                )}
                                <button
                                  type="button"
                                  onClick={() =>
                                    storeSummary.isStoreVerified &&
                                    onNavigate({ view: 'store', storeId: storeSummary.storeId })
                                  }
                                  className="font-display text-sm font-bold text-[#0B2545] hover:text-[#1D4ED8] truncate"
                                >
                                  {storeSummary.storeName}
                                </button>
                                {isBestFull && (
                                  <span className="text-[11px] font-semibold text-[#047857]">
                                    · Melhor completa
                                  </span>
                                )}
                              </div>
                              <p className="mt-0.5 flex items-center gap-1 text-xs text-[#64748B]">
                                <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                                {storeSummary.municipality}, {storeSummary.province} ·{' '}
                                {storeSummary.coveredItemsCount} de {storeSummary.totalItemsCount}{' '}
                                {storeSummary.totalItemsCount === 1 ? 'item' : 'itens'}
                              </p>
                            </div>

                            <div className="text-right">
                              <p className="font-display text-lg font-bold text-[#0B2545] tabular-nums">
                                {formatKwanza(storeSummary.estimatedTotalWithTransportKz)}
                              </p>
                              {parsedTransport > 0 && (
                                <p className="text-[11px] text-[#64748B] tabular-nums">
                                  Produtos: {formatKwanza(storeSummary.subtotalKz)} + deslocação
                                </p>
                              )}
                            </div>
                          </div>

                          {storeSummary.missingItems.length > 0 && (
                            <p className="mt-2.5 text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                              Sem oferta disponível aqui:{' '}
                              {storeSummary.missingItems.map((m) => m.productName).join(', ')}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Split purchase breakdown */}
              {savingsResult.splitPicks.length > 0 && (
                <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display text-base font-bold text-[#0B2545]">
                      Detalhe da compra dividida
                    </h2>
                    <span className="font-display text-sm font-bold text-[#047857] tabular-nums">
                      Total: {formatKwanza(savingsResult.splitTotalWithTransportKz)}
                    </span>
                  </div>
                  <div className="divide-y divide-[#F1F5F9]">
                    {savingsResult.splitPicks.map((pick) => (
                      <div
                        key={pick.equivalenceKey}
                        className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-sm"
                      >
                        <div className="min-w-0">
                          <p className="font-medium text-[#0B2545]">
                            {pick.quantity}× {pick.productName}
                          </p>
                          <p className="text-xs text-[#64748B]">
                            {pick.storeName} · {pick.municipality}, {pick.province}
                          </p>
                        </div>
                        <div className="text-right tabular-nums">
                          <p className="font-semibold text-[#0B2545]">
                            {formatKwanza(pick.lineTotalKz)}
                          </p>
                          <p className="text-[11px] text-[#64748B]">
                            {formatKwanza(pick.unitPriceKz)} / un.
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Missing everywhere */}
              {savingsResult.missingEverywhere.length > 0 && (
                <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-800">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <p className="font-semibold">
                      Itens sem oferta disponível na área selecionada:
                    </p>
                    <p className="mt-0.5">
                      {savingsResult.missingEverywhere.map((m) => m.productName).join(', ')}. Tente
                      alargar para todas as províncias.
                    </p>
                  </div>
                </div>
              )}

              <p className="text-[11px] text-[#64748B] leading-relaxed">
                Cálculo baseado exclusivamente nos preços publicados e confirmados nos últimos 30
                dias. Não constitui garantia de stock nem inclui entregas ou checkout online.
                Confirme sempre os valores na loja física antes de pagar.
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
