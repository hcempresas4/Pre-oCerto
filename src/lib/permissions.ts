import type { UserRole } from '../types/domain';

export type Permission =
  | 'catalog:read'
  | 'favorites:manage'
  | 'history:manage'
  | 'requests:create'
  | 'offers:submit_pending'
  | 'store:manage_own'
  | 'approvals:review'
  | 'admin:full';

const ROLE_PERMISSIONS: Record<UserRole, Permission[]> = {
  consumer: ['catalog:read', 'favorites:manage', 'history:manage', 'requests:create'],
  cooperator: [
    'catalog:read',
    'favorites:manage',
    'history:manage',
    'requests:create',
    'offers:submit_pending',
  ],
  store: [
    'catalog:read',
    'favorites:manage',
    'history:manage',
    'requests:create',
    'store:manage_own',
  ],
  admin: [
    'catalog:read',
    'favorites:manage',
    'history:manage',
    'requests:create',
    'offers:submit_pending',
    'store:manage_own',
    'approvals:review',
    'admin:full',
  ],
};

export function hasPermission(role: UserRole | undefined, permission: Permission): boolean {
  if (!role) return permission === 'catalog:read';
  return ROLE_PERMISSIONS[role].includes(permission);
}

export interface AccountTierInfo {
  role: UserRole;
  title: string;
  stage: string;
  summary: string;
  availableNow: boolean;
}

export const ACCOUNT_TIERS: AccountTierInfo[] = [
  {
    role: 'consumer',
    title: 'Consumidor',
    stage: 'Etapa 1',
    summary: 'Pesquisar produtos, comparar preços equivalentes em Kwanzas, guardar favoritos e consultar lojas verificadas.',
    availableNow: true,
  },
  {
    role: 'cooperator',
    title: 'Cooperador',
    stage: 'Etapa 2',
    summary: 'Recolher preços presenciais por autorização manual de email Google. Todas as publicações e alterações aguardam aprovação administrativa.',
    availableNow: true,
  },
  {
    role: 'store',
    title: 'Loja verificada',
    stage: 'Etapa 2',
    summary: 'Publicação direta no catálogo após verificação documental do estabelecimento, gestão de promoções e histórico de preços.',
    availableNow: true,
  },
  {
    role: 'admin',
    title: 'Administrador',
    stage: 'Etapa 2 e 3',
    summary: 'Aprovar lojas e cooperadores, rever publicações pendentes, consultar documentos privados, auditar decisões e fiscalizar o catálogo.',
    availableNow: true,
  },
];
