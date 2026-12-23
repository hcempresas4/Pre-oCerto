/**
 * Especificação de testes das regras de segurança do PreçoCerto (Etapa 1).
 * Executar com @firebase/rules-unit-testing e emulador Firestore.
 */

export const DIRTY_DOZEN_CASES = [
  { id: 1, name: 'Escalada de privilégio na criação de perfil (role: admin)', expected: 'PERMISSION_DENIED' },
  { id: 2, name: 'Auto-promoção de role em update (consumer -> store)', expected: 'PERMISSION_DENIED' },
  { id: 3, name: 'Leitura de PII alheio em /users/{otherUid}', expected: 'PERMISSION_DENIED' },
  { id: 4, name: 'Campo sombra (isVerified) em update de perfil', expected: 'PERMISSION_DENIED' },
  { id: 5, name: 'Injeção de ID poisoned em favoritos', expected: 'PERMISSION_DENIED' },
  { id: 6, name: 'Falsificação de userId ao criar favorito', expected: 'PERMISSION_DENIED' },
  { id: 7, name: 'Timestamp falsificado no histórico de pesquisas', expected: 'PERMISSION_DENIED' },
  { id: 8, name: 'Alteração de título/corpo de notificação pelo utilizador', expected: 'PERMISSION_DENIED' },
  { id: 9, name: 'Criação de oferta por consumidor não autorizado', expected: 'PERMISSION_DENIED' },
  { id: 10, name: 'Listagem pública de lojas pendentes', expected: 'PERMISSION_DENIED' },
  { id: 11, name: 'Pedido de produto criado diretamente como published', expected: 'PERMISSION_DENIED' },
  { id: 12, name: 'Acesso administrativo com email_verified=false', expected: 'PERMISSION_DENIED' },
] as const;
