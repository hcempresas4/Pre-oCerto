import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  Check,
  CheckCheck,
  Store as StoreIcon,
  Trash2,
} from 'lucide-react';
import { ProductImage } from '../components/ProductImage';
import { formatKwanza, formatUpdatedAt, getNotificationTypeLabel } from '../lib/formatters';
import {
  getPushPermissionState,
  requestBrowserNotificationPermission,
  type PushPermissionState,
} from '../lib/pushNotifications';
import type { AppRoute, UserNotification } from '../types/domain';

interface NotificationsPageProps {
  isSignedIn: boolean;
  onSignIn: () => void;
  notifications: UserNotification[];
  loading: boolean;
  onMarkRead: (id: string, read: boolean) => void;
  onDelete: (id: string) => void;
  promoAlertsEnabled?: boolean;
  onTogglePromoAlerts?: (enabled: boolean) => void;
  onNavigate: (route: AppRoute) => void;
}

type FilterMode = 'all' | 'unread' | 'promo_alert' | 'product_found' | 'submissions' | 'admin';

export const NotificationsPage: React.FC<NotificationsPageProps> = ({
  isSignedIn,
  onSignIn,
  notifications,
  loading,
  onMarkRead,
  onDelete,
  promoAlertsEnabled = true,
  onTogglePromoAlerts,
  onNavigate,
}) => {
  const [filter, setFilter] = useState<FilterMode>('all');
  const [pushPermission, setPushPermission] = useState<PushPermissionState>(() =>
    getPushPermissionState()
  );

  const handleEnablePush = async () => {
    const result = await requestBrowserNotificationPermission();
    setPushPermission(result);
  };

  const filtered = useMemo(() => {
    switch (filter) {
      case 'unread':
        return notifications.filter((n) => !n.read);
      case 'promo_alert':
        return notifications.filter((n) => n.type === 'promo_alert');
      case 'product_found':
        return notifications.filter((n) => n.type === 'product_found');
      case 'submissions':
        return notifications.filter(
          (n) =>
            n.type === 'submission_approved' ||
            n.type === 'submission_rejected' ||
            n.type === 'correction_requested' ||
            n.type === 'product_to_confirm' ||
            n.type === 'product_unavailable'
        );
      case 'admin':
        return notifications.filter(
          (n) => n.type === 'admin_notice' || n.type === 'account' || n.type === 'system'
        );
      default:
        return notifications;
    }
  }, [notifications, filter]);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const openRelated = (note: UserNotification) => {
    if (!note.read) {
      onMarkRead(note.id, true);
    }
    if (note.targetView === 'product' && note.targetId) {
      onNavigate({ view: 'product', productId: note.targetId });
    } else if (note.targetView === 'store_panel') {
      onNavigate({ view: 'store_panel' });
    } else if (note.targetView === 'cooperator_panel') {
      onNavigate({ view: 'cooperator_panel' });
    } else if (note.targetView === 'store_apply') {
      onNavigate({ view: 'store_apply' });
    } else if (note.targetView === 'store' && note.targetId) {
      onNavigate({ view: 'store', storeId: note.targetId });
    } else if (note.targetView === 'market' && note.targetId) {
      onNavigate({ view: 'market', marketId: note.targetId });
    } else if (note.relatedId && (note.type === 'product_found' || note.type === 'promo_alert')) {
      onNavigate({ view: 'product', productId: note.relatedId });
    }
  };

  const handleMarkAllRead = () => {
    for (const n of notifications) {
      if (!n.read) onMarkRead(n.id, true);
    }
  };

  return (
    <div className="mx-auto max-w-4xl px-4 md:px-6 py-6 md:py-10 space-y-6">
      <button
        type="button"
        onClick={() => onNavigate({ view: 'profile' })}
        className="inline-flex min-h-[40px] items-center gap-1.5 text-sm font-medium text-[#475569] hover:text-[#0B2545]"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Voltar ao perfil
      </button>

      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0B2545]">
            Centro de Notificações
          </h1>
          <p className="mt-1.5 text-sm text-[#475569]">
            Produtos procurados encontrados, estado das publicações, confirmações e avisos da administração.
          </p>
        </div>

        {isSignedIn && unreadCount > 0 && (
          <button
            type="button"
            onClick={handleMarkAllRead}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-4 text-xs font-semibold text-[#0B2545] hover:bg-[#F1F5F9] self-start sm:self-auto"
          >
            <CheckCheck className="h-4 w-4 text-[#1D4ED8]" aria-hidden="true" />
            Marcar todas como lidas ({unreadCount})
          </button>
        )}
      </div>

      {/* Browser / PWA notification permission control */}
      <section className="rounded-2xl border border-[#E2E8F0] bg-white p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="font-display text-sm font-bold text-[#0B2545]">
            Alertas no dispositivo (PWA)
          </h2>
          <p className="text-xs text-[#475569] leading-relaxed max-w-xl">
            {pushPermission === 'granted'
              ? 'Alertas locais no navegador estão ativados. Avisos de produto encontrado continuam limitados a uma única vez.'
              : pushPermission === 'denied'
                ? 'As notificações foram bloqueadas nas definições do navegador.'
                : pushPermission === 'unsupported'
                  ? 'Este navegador não suporta notificações push locais.'
                  : 'Ative os alertas do navegador para receber lembretes de 25/30 dias e avisos diretamente no telemóvel ou computador.'}
          </p>
          <p className="text-[11px] text-[#64748B]">
            Nota: alertas em segundo plano com a aplicação fechada requerem configuração externa de
            Firebase Cloud Messaging (VAPID) e servidor de envio.
          </p>
        </div>

        {pushPermission === 'default' && (
          <button
            type="button"
            onClick={() => void handleEnablePush()}
            className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-xl bg-[#1D4ED8] px-4 text-xs font-semibold text-white hover:bg-[#1E40AF] shrink-0"
          >
            <Bell className="h-3.5 w-3.5" aria-hidden="true" />
            Ativar alertas
          </button>
        )}
        {pushPermission === 'granted' && (
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#047857] shrink-0">
            <Check className="h-4 w-4" aria-hidden="true" />
            Ativado
          </span>
        )}
      </section>

      {isSignedIn && onTogglePromoAlerts && (
        <section className="rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-0.5">
            <h2 className="font-display text-sm font-bold text-[#0B2545]">
              Alertas de promoções para produtos pesquisados
            </h2>
            <p className="text-xs text-[#334155]">
              Avisamos quando um produto equivalente que pesquisou entrar em promoção real numa
              loja verificada ou mercado específico.
            </p>
          </div>
          <label className="inline-flex items-center gap-2.5 cursor-pointer shrink-0">
            <input
              type="checkbox"
              checked={promoAlertsEnabled}
              onChange={(e) => onTogglePromoAlerts(e.target.checked)}
              className="h-4 w-4 accent-[#059669]"
            />
            <span className="text-xs font-semibold text-[#0B2545]">
              {promoAlertsEnabled ? 'Ativo' : 'Desativado'}
            </span>
          </label>
        </section>
      )}

      {!isSignedIn ? (
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-8 text-center">
          <p className="text-sm text-[#475569]">
            Inicie sessão com o Google para consultar as suas notificações e receber avisos de
            produtos encontrados.
          </p>
          <button
            type="button"
            onClick={onSignIn}
            className="mt-5 min-h-[44px] rounded-xl bg-[#1D4ED8] px-6 text-sm font-semibold text-white hover:bg-[#1E40AF]"
          >
            Entrar com o Google
          </button>
        </div>
      ) : loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-24 rounded-2xl border border-[#E2E8F0] bg-white animate-pulse" />
          ))}
        </div>
      ) : (
        <>
          {/* Filters */}
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: 'all', label: `Todas (${notifications.length})` },
                { id: 'unread', label: `Por ler (${unreadCount})` },
                { id: 'promo_alert', label: 'Promoções' },
                { id: 'product_found', label: 'Produtos encontrados' },
                { id: 'submissions', label: 'Publicações e stock' },
                { id: 'admin', label: 'Avisos e conta' },
              ] as { id: FilterMode; label: string }[]
            ).map((chip) => (
              <button
                key={chip.id}
                type="button"
                onClick={() => setFilter(chip.id)}
                className={`min-h-[38px] rounded-xl px-3.5 text-xs font-semibold border transition-colors ${
                  filter === chip.id
                    ? 'bg-[#0B2545] text-white border-[#0B2545]'
                    : 'bg-white text-[#475569] border-[#CBD5E1] hover:bg-[#F8FAFC]'
                }`}
              >
                {chip.label}
              </button>
            ))}
          </div>

          {filtered.length === 0 ? (
            <div className="rounded-2xl border border-[#E2E8F0] bg-white p-8 text-center">
              <Bell className="mx-auto h-7 w-7 text-[#94A3B8]" aria-hidden="true" />
              <h2 className="mt-3 font-display text-base font-semibold text-[#0B2545]">
                Sem notificações neste filtro
              </h2>
              <p className="mt-1 text-sm text-[#475569]">
                Quando pesquisar um produto ainda inexistente, avisaremos uma única vez assim que a
                primeira oferta ficar disponível.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filtered.map((note) => {
                const isFound = note.type === 'product_found';
                const isPromo = note.type === 'promo_alert';
                const hasTarget = Boolean(
                  (note.targetView && (note.targetId || note.targetView.includes('panel') || note.targetView === 'store_apply')) ||
                    ((isFound || isPromo) && note.relatedId)
                );

                return (
                  <article
                    key={note.id}
                    className={`rounded-2xl border p-5 flex flex-col sm:flex-row sm:items-start gap-4 transition-colors ${
                      note.read
                        ? 'border-[#E2E8F0] bg-white'
                        : 'border-[#BFDBFE] bg-[#F8FAFC]'
                    }`}
                  >
                    {note.imageUrl && (
                      <div className="h-20 w-20 shrink-0 overflow-hidden rounded-xl border border-[#E2E8F0] bg-[#F1F5F9]">
                        <ProductImage
                          src={note.imageUrl}
                          alt={note.title}
                          fallbackLabel={note.title}
                          className="h-full w-full object-cover"
                        />
                      </div>
                    )}

                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                        <span
                          className={`text-[11px] font-semibold ${
                            isFound || isPromo
                              ? 'text-[#047857]'
                              : note.type === 'submission_rejected'
                              ? 'text-red-700'
                              : note.type === 'correction_requested'
                              ? 'text-amber-800'
                              : 'text-[#1D4ED8]'
                          }`}
                        >
                          {getNotificationTypeLabel(note.type)}
                        </span>
                        {!note.read && (
                          <span className="text-[11px] font-semibold text-[#1D4ED8]">· Nova</span>
                        )}
                        <span className="text-[11px] text-[#64748B]">
                          · {formatUpdatedAt(note.createdAt)}
                        </span>
                      </div>

                      <h2 className="font-display text-sm sm:text-base font-bold text-[#0B2545]">
                        {note.title}
                      </h2>
                      <p className="text-sm text-[#475569] leading-relaxed">{note.body}</p>

                      {(isFound || isPromo) && (note.priceKz || note.storeName || note.marketName) && (
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-xs">
                          {note.priceKz && (
                            <span className="font-bold text-[#047857] text-sm tabular-nums">
                              {formatKwanza(note.priceKz)}
                            </span>
                          )}
                          {isPromo && note.normalPriceKz && note.normalPriceKz > (note.priceKz || 0) && (
                            <span className="text-[#64748B] line-through tabular-nums">
                              {formatKwanza(note.normalPriceKz)}
                            </span>
                          )}
                          {(note.marketName || note.storeName) && (
                            <span className="inline-flex items-center gap-1 text-[#0B2545] font-medium">
                              <StoreIcon className="h-3.5 w-3.5 text-[#64748B]" aria-hidden="true" />
                              {note.marketName || note.storeName}
                            </span>
                          )}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-2 pt-2">
                        {hasTarget && (
                          <button
                            type="button"
                            onClick={() => openRelated(note)}
                            className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold text-white whitespace-nowrap ${
                              isFound || isPromo
                                ? 'bg-[#059669] hover:bg-[#047857]'
                                : 'bg-[#1D4ED8] hover:bg-[#1E40AF]'
                            }`}
                          >
                            {isPromo ? 'Ver promoção' : isFound ? 'Consultar produto' : 'Abrir secção'}
                            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onMarkRead(note.id, !note.read)}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 text-xs font-medium text-[#0B2545] hover:bg-[#F1F5F9] whitespace-nowrap"
                        >
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          {note.read ? 'Marcar por ler' : 'Marcar como lida'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onDelete(note.id)}
                          aria-label="Apagar notificação"
                          className="flex h-[38px] w-[38px] items-center justify-center rounded-lg text-[#64748B] hover:bg-red-50 hover:text-red-700"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
};
