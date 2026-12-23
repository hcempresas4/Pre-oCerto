# Security Specification — PreçoCerto (Etapa 1)

## 1. Data Invariants
1. **Isolamento de PII e Funções RBAC**: Cada utilizador apenas pode ler e atualizar o seu próprio documento em `/users/{userId}` (campos `displayName`, `phone`, `province`, `municipality`, `locationConsent`, `photoURL`, `updatedAt`). O campo `role` nasce obrigatoriamente como `'consumer'` (exceto administração verificada) e nunca pode ser alterado pelo próprio utilizador.
2. **Acesso Estrito a Subcoleções do Utilizador**: `favorites`, `searchHistory` e `notifications` exigem que o `request.auth.uid` coincida com o `{userId}` do caminho e com `resource.data.userId`, validando também `exists(/databases/$(database)/documents/users/{userId})`.
3. **Integridade de Catálogo e Lojas**: Apenas administradores verificados podem criar, aprovar ou arquivar lojas (`/stores`), produtos (`/products`) e ofertas (`/offers`). Leituras públicas em `list` exigem `verificationStatus == 'approved'` (lojas) ou `status == 'active'` (produtos e ofertas).
4. **Integridade Temporal**: `createdAt` e `updatedAt` exigem estritamente `request.time`.
5. **Prevenção de Campos Sombra e Poisoning**: Todas as criações impõem `keys().hasAll(...)` + `keys().hasOnly(...)`, limites `.size()` em todas as strings e arrays, e `isValidId()` em todos os parâmetros de caminho de documento único.

## 2. The "Dirty Dozen" Payloads (Rejeitados com `PERMISSION_DENIED`)
1. **Escalada de Privilégio na Criação**: `users/{uid}` com `role: "admin"` por utilizador comum.
2. **Auto-Promoção em Update**: `users/{uid}` alterando `role` de `"consumer"` para `"store"`.
3. **Leitura de PII Alheio**: `get /users/{otherUid}` por outro utilizador autenticado.
4. **Campo Sombra no Perfil**: `update /users/{uid}` incluindo `isVerified: true`.
5. **Injeção de ID Poisoned**: `create /users/{uid}/favorites/{1.5KB_string}` contendo caracteres inválidos.
6. **Falsificação de Dono em Favoritos**: `create /users/{uid}/favorites/prod-1` com `userId: "{otherUid}"`.
7. **Timestamp Falsificado**: `create /users/{uid}/searchHistory/s1` com `createdAt: "2020-01-01T00:00:00Z"`.
8. **Alteração Indevida de Notificação**: `update /users/{uid}/notifications/n1` tentando mudar `title` ou `body` em vez de apenas `read`.
9. **Publicação Não Autorizada de Oferta**: `create /offers/o1` por um consumidor com `normalPriceKz: 100`.
10. **Listagem de Lojas Pendentes**: `list /stores` sem filtro `verificationStatus == 'approved'` por visitante.
11. **Pedido de Produto Já Aprovado**: `create /productRequests/r1` com `status: "published"` por consumidor.
12. **Email de Admin Não Verificado**: operação admin com `token.email` correspondente mas `email_verified: false`.
