import type {
  AvailabilityStatus,
  PrivateDocType,
  PublicationOrigin,
  StoreApplicationStatus,
  SubmissionStatus,
  UserRole,
} from '../types/domain';

export function formatKwanza(value?: number | null): string {
  if (typeof value !== 'number' || Number.isNaN(value) || value <= 0) {
    return '— Kz';
  }
  const formatted = new Intl.NumberFormat('pt-AO', {
    maximumFractionDigits: 0,
  }).format(Math.round(value));
  return `${formatted} Kz`;
}

export function timestampToDate(value: unknown): Date | null {
  if (!value) return null;
  if (value instanceof Date) return value;
  if (
    typeof value === 'object' &&
    value !== null &&
    'toDate' in value &&
    typeof (value as { toDate: () => Date }).toDate === 'function'
  ) {
    return (value as { toDate: () => Date }).toDate();
  }
  if (typeof value === 'string' || typeof value === 'number') {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  return null;
}

export function formatUpdatedAt(value: unknown): string {
  const date = timestampToDate(value);
  if (!date) return 'Data indisponível';
  return new Intl.DateTimeFormat('pt-AO', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export function getDaysSince(value: unknown): number | null {
  const date = timestampToDate(value);
  if (!date) return null;
  const diffMs = Date.now() - date.getTime();
  return Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)));
}

export function isConfirmationExpiring(lastConfirmedAt: unknown): boolean {
  const days = getDaysSince(lastConfirmedAt);
  return days !== null && days >= 25;
}

export function getAvailabilityLabel(status: AvailabilityStatus): {
  label: string;
  tone: 'emerald' | 'amber' | 'slate';
} {
  switch (status) {
    case 'available':
      return { label: 'Disponível na loja', tone: 'emerald' };
    case 'low_stock':
      return { label: 'Stock limitado', tone: 'amber' };
    case 'out_of_stock':
      return { label: 'Esgotado', tone: 'slate' };
    case 'needs_confirmation':
      return { label: 'Confirmar na loja', tone: 'amber' };
  }
}

export function getOriginLabel(origin: PublicationOrigin): string {
  switch (origin) {
    case 'verified_store':
      return 'Loja verificada';
    case 'cooperator':
      return 'Cooperador';
    case 'admin':
      return 'Equipa PreçoCerto';
    case 'specific_market':
      return 'Mercado Específico';
  }
}

export function getRoleLabel(role: UserRole): string {
  switch (role) {
    case 'consumer':
      return 'Consumidor';
    case 'cooperator':
      return 'Cooperador';
    case 'store':
      return 'Loja verificada';
    case 'admin':
      return 'Administrador';
  }
}

export function getStoreApplicationStatusLabel(status: StoreApplicationStatus): {
  label: string;
  tone: string;
} {
  switch (status) {
    case 'pending':
      return { label: 'Pendente', tone: 'text-amber-700' };
    case 'under_review':
      return { label: 'Em análise', tone: 'text-[#1D4ED8]' };
    case 'correction_requested':
      return { label: 'Correção solicitada', tone: 'text-amber-800' };
    case 'approved':
      return { label: 'Aprovada', tone: 'text-[#047857]' };
    case 'rejected':
      return { label: 'Rejeitada', tone: 'text-red-700' };
    case 'suspended':
      return { label: 'Suspensa', tone: 'text-red-700' };
  }
}

export function getSubmissionStatusLabel(status: SubmissionStatus): {
  label: string;
  tone: string;
} {
  switch (status) {
    case 'pending':
      return { label: 'Pendente', tone: 'text-amber-700' };
    case 'approved':
      return { label: 'Aprovado', tone: 'text-[#047857]' };
    case 'rejected':
      return { label: 'Rejeitado', tone: 'text-red-700' };
    case 'correction_requested':
      return { label: 'Correção solicitada', tone: 'text-amber-800' };
  }
}

export function getPrivateDocLabel(docType: PrivateDocType): string {
  switch (docType) {
    case 'store_photo':
      return 'Fotografia do estabelecimento';
    case 'license_alvara':
      return 'Alvará / Autorização de atividade';
    case 'owner_id':
      return 'Documento de identificação do responsável';
    case 'legitimacy_doc':
      return 'Documento de legitimidade / representação';
    case 'price_evidence':
      return 'Evidência / Etiqueta de preço';
  }
}

export function getSoughtStatusLabel(status: 'searching' | 'partially_fulfilled' | 'found'): {
  label: string;
  tone: string;
} {
  switch (status) {
    case 'searching':
      return { label: 'À procura', tone: 'text-amber-700' };
    case 'partially_fulfilled':
      return { label: 'Parcialmente atendido', tone: 'text-[#1D4ED8]' };
    case 'found':
      return { label: 'Encontrado', tone: 'text-[#047857]' };
  }
}

export function getReportReasonLabel(
  reason: 'wrong_price' | 'nonexistent_product' | 'misleading_info' | 'wrong_store_info'
): string {
  switch (reason) {
    case 'wrong_price':
      return 'Preço incorreto';
    case 'nonexistent_product':
      return 'Produto inexistente';
    case 'misleading_info':
      return 'Informação enganosa';
    case 'wrong_store_info':
      return 'Loja com informação incorreta';
  }
}

export function getReportStatusLabel(
  status: 'pending' | 'under_review' | 'resolved' | 'dismissed'
): { label: string; tone: string } {
  switch (status) {
    case 'pending':
      return { label: 'Pendente', tone: 'text-amber-700' };
    case 'under_review':
      return { label: 'Em análise', tone: 'text-[#1D4ED8]' };
    case 'resolved':
      return { label: 'Resolvida', tone: 'text-[#047857]' };
    case 'dismissed':
      return { label: 'Arquivada', tone: 'text-[#64748B]' };
  }
}

export function getNotificationTypeLabel(type: string): string {
  switch (type) {
    case 'product_found':
      return 'Produto encontrado';
    case 'submission_approved':
      return 'Publicação aprovada';
    case 'submission_rejected':
      return 'Publicação rejeitada';
    case 'correction_requested':
      return 'Correção solicitada';
    case 'product_to_confirm':
      return 'Produto a confirmar';
    case 'product_unavailable':
      return 'Produto indisponível';
    case 'admin_notice':
      return 'Aviso administrativo';
    case 'price_alert':
      return 'Alerta de preço';
    case 'promo_alert':
      return 'Promoção';
    case 'availability':
      return 'Disponibilidade';
    case 'account':
      return 'Conta';
    default:
      return 'Sistema';
  }
}

export function formatPromoPeriod(startAt?: string, endAt?: string): string | null {
  const fmt = (raw?: string) => {
    if (!raw) return null;
    const d = new Date(raw.length === 10 ? `${raw}T12:00:00` : raw);
    if (Number.isNaN(d.getTime())) return null;
    return new Intl.DateTimeFormat('pt-AO', { day: '2-digit', month: 'short' }).format(d);
  };
  const s = fmt(startAt);
  const e = fmt(endAt);
  if (s && e) return `De ${s} até ${e}`;
  if (e) return `Válida até ${e}`;
  if (s) return `Desde ${s}`;
  return null;
}

export function buildExternalMapsUrl(params: {
  latitude?: number;
  longitude?: number;
  address: string;
  municipality: string;
  province: string;
}): string {
  if (typeof params.latitude === 'number' && typeof params.longitude === 'number') {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
      `${params.latitude},${params.longitude}`
    )}`;
  }
  const query = `${params.address}, ${params.municipality}, ${params.province}, Angola`;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}
