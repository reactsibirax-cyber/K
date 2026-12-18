# K-Social — Checklist de Integração (Supervisor Geral S5)

> Papel S5: **não edita código dos outros agentes**. Este documento congela contratos,
> define a ordem de merge das entregas paralelas (arquivos disjuntos) e o roteiro final de QA.
> Conflito entre este checklist e o código entregue: **para a integração e escala ao Supervisor Geral** — não improvisar contrato paralelo.

## 0. Base verificada (leitura em 18/12/2026)

Fonte: `package.json`, `app/_layout.tsx`, `app/(tabs)/_layout.tsx` (+ conferência de existência em `src/` e `app/`).

| Item | Valor verificado |
|---|---|
| Expo | `expo ~58.1.4`, `expo-router ~58.1.1` (SDK 58 — não usar API de memória; conferir docs versionadas) |
| Runtime | `react 19.3.0`, `react-native 0.88.2`, `react-native-web ~0.21.4` |
| Entry | `main: expo-router/entry` |
| Scripts | apenas `start` / `android` / `ios` / `web` (`expo start`). **Não há script de lint/typecheck** no `package.json` |
| Supabase | `@supabase/supabase-js ^2.120.1`; modo demo quando `EXPO_PUBLIC_SUPABASE_URL`/`EXPO_PUBLIC_SUPABASE_ANON_KEY` ausentes ou placeholder (`src/lib/supabase.ts:12-16`, `isSupabaseConfigured`) |
| Root guard | `app/_layout.tsx:20-35`: sem `profile` e fora de `(auth)`/`auth` → `replace('/(auth)/login')`; com `profile` dentro de `(auth)`/`auth` → `replace('/(tabs)')` |
| Root stack | `(auth)`, `(tabs)`, `user/[id]`, `story-viewer`, `create-story`, `close-friends`, `chat/[id]`, `live/[id]`, `modal` |
| Tabs atuais | `index` Feed, `create` Postar, `lives` Lives, `directs` Directs, `profile` Perfil; `two` residual com `href: null` |

### Estado atual das entregas (snapshot — entregas paralelas ainda pendentes)

| Contrato/rota | Existe hoje? | Onde / observação |
|---|---|---|
| `resetPassword(email)` | ✅ Sim | `authService.resetPassword` (`src/services/authService.ts:202`). **Não** exposto pelo `AuthContext` (só `session/profile/loading/isDemoMode/refreshProfile/signOut`) |
| `searchProfiles(...)` | ❌ Não com esse nome | Equivalente próximo: `searchAvailableProfiles(query, currentUserId)` em `src/utils/socialHelpers.ts:54` |
| `getSuggestedProfiles(...)` | ❌ Não encontrado em `src/` | Entrega nova de um agente (search/explore) |
| `/explore` | ❌ Sem arquivo | Nem `app/(tabs)/explore.tsx`, nem `app/explore.tsx` |
| `/profile` (tab) | ⚠️ Declarado sem arquivo | `Tabs.Screen name="profile"` existe em `app/(tabs)/_layout.tsx:56-62`, mas `app/(tabs)/profile.tsx` não estava no glob no snapshot |
| `/user/[id]` | ⚠️ Declarado sem arquivo | `Stack.Screen name="user/[id]"` em `app/_layout.tsx:54`, mas `app/user/[id].tsx` não estava no glob |
| `/auth/callback` | ❌ Sem arquivo | Só é *referenciado* como redirect (ver §2.4) |
| `ThemeProvider`/`KDarkTheme` | 🔴 **Quebrado** | Usados em `app/_layout.tsx:95,100` **sem import/declaração**; `src/theme/tokens.ts` exporta `theme`, não `KDarkTheme`. Bloqueia o `tsc` antes de qualquer entrega (ver R-01) |

---

## 1. Ordem de integração das entregas

Integrar **nesta ordem**; cada fase só avança com o gate da fase anterior verde. Não mergear tela consumidora antes do serviço/rota que ela consome (com typed routes do Expo Router 58, `router.push('/user/...')` pode nem compilar sem o arquivo da rota).

| Fase | Entrega (dono = papel) | Arquivos típicos | Gate de saída |
|---|---|---|---|
| **0. Congelar** | Este checklist + 1 dono por arquivo | `docs/supervision/integration-checklist.md` | Contratos do §2 aceitos; nenhum arquivo com 2 donos |
| **1. Fundação** | Tipos + cliente demo + tokens (sem mudança visual) | `src/types/database.ts`, `src/lib/supabase.ts`, `src/theme/tokens.ts` | `Profile` e `isSupabaseConfigured` estáveis; qualquer mudança aqui = revalidar todos os services |
| **2. Services** | Auth + Social (congelar assinaturas do §2.1–2.3) | `src/services/authService.ts`, `src/services/socialService.ts` (+ `src/utils/socialHelpers.ts` se for a casa do search), `src/context/AuthContext.tsx` **só se** o dono do contexto adicionar wrapper | Assinaturas idênticas às do §2; demo **e** Supabase real com mesmo retorno |
| **3. Navegação raiz** | Corrigir P0 do layout raiz + registrar rotas novas + regra do callback (§2.4) | `app/_layout.tsx` (**dono único**), `app/auth/callback.tsx` (novo) | `tsc` sem o erro `ThemeProvider`; guard não sequestra `/auth/callback` com sessão ativa |
| **4. Tabs** | Registrar `explore` (se tab) e confirmar `profile` | `app/(tabs)/_layout.tsx` (**dono único**), `app/(tabs)/explore.tsx`, `app/(tabs)/profile.tsx` | 5–6 tabs legíveis; nenhuma `Tabs.Screen` sem arquivo; `two` continua `href: null` ou sai |
| **5. Telas** | Consumidores, da mais isolada para a mais dependente: callback → `user/[id]` → `profile` → `explore` → login/esqueci-senha → links no feed | `app/user/[id].tsx`, `app/(tabs)/profile.tsx`, `app/(tabs)/explore.tsx`, `app/(auth)/login.tsx` | Cada tela só importa contrato já congelado na Fase 2 |
| **6. Componentes compartilhados** | Só após telas estabilizarem (raio de impacto alto) | `src/components/ProfileView.tsx`, `PostCard.tsx`, `Avatar.tsx`, `SocialAuthSection.tsx` | Props de `ProfileView` (`{userId, showBackButton?}`) preservadas ou todos os consumidores atualizados pelo mesmo dono |
| **7. QA final** | Roteiro do §4, executado pelo Supervisor Geral (não por agente dono da tela) | — | §4 inteiro verde + `.env` restaurado |

**Regras de merge**

1. Um arquivo = um dono por rodada. `app/_layout.tsx`, `app/(tabs)/_layout.tsx`, `src/context/AuthContext.tsx` e `package.json`/`app.json` são **arquivos de um dono só** — pedido de mudança nesses arquivos volta ao dono, não vira edição paralela.
2. Dependência nova só via `npx expo install <pkg>` (versão do SDK 58) e com aceite do Supervisor Geral. Nunca `npm install` solto.
3. Mudou assinatura de service/rota/componente ⇒ mesma entrega atualiza **todos** os consumidores; entrega parcial não entra.

---

## 2. Mapa de contratos entre agentes

### 2.1 `searchProfiles` (dono: agente Search/Explore — entrega nova)

Contrato canônico a congelar (uma casa só):

```ts
searchProfiles(query: string, currentUserId: string): Promise<Profile[]>
```

- **Casa canônica recomendada:** `socialService.searchProfiles` em `src/services/socialService.ts`, absorvendo a semântica de `searchAvailableProfiles` (`src/utils/socialHelpers.ts:54-95`). Se a entrega oficial for manter o helper, o helper vira a implementação e `socialService` apenas re-exporta — **nunca os dois com comportamento divergente**.
- Semântica obrigatória (já presente no helper atual): exclui `currentUserId`; busca por substring case-insensitive em `username` **e** `display_name`; vazio ⇒ lista geral; demo filtra `demoProfiles` respeitando bloqueio via `socialService.getProfileById`; real usa `.neq('id', currentUserId).order('display_name').limit(30)` com `ilike`.
- Consumidores: `/explore` (busca com debounce local), Close Friends, nova conversa. Nenhum consumidor chama Supabase direto.
- ⚠️ Higiene do filtro real (R-06): hoje `cleanQuery` entra cru em `.or('username.ilike.%'+q+'%,...')` — vírgula/`%`/`_` na query quebra o filtro PostgREST. Sanitizar antes de interpolar.

### 2.2 `getSuggestedProfiles` (dono: agente Search/Explore — entrega nova)

```ts
getSuggestedProfiles(currentUserId: string, limit?: number): Promise<Profile[]>
```

- V1 congelada: exclui o usuário atual; ordena por `followers_count` desc; demo = `demoProfiles` menos atual; real = tabela `profiles` (excluir já-seguidos via `follows` é **v2**, não bloquear a entrega).
- `limit` default a fixar na entrega (sugestão: `10`) e documentar na assinatura entregue.
- Consumidor único v1: seção “Sugeridos” do `/explore` (e, se o agente de Profile pedir, o mesmo service — sem criar segundo *getSuggested*).
- Inconsistência a evitar: `searchAvailableProfiles` recebe `currentUserId` explícito, enquanto outros métodos de `socialService` resolvem o usuário internamente (`getOptionalUser`). A entrega escolhe **um** padrão e aplica aos dois métodos.

### 2.3 `resetPassword` (dono: agente Auth — **já existe, não duplicar**)

```ts
authService.resetPassword(email: string): Promise<void>
```

- Implementação atual (`src/services/authService.ts:202-215`): valida e-mail vazio (lança `Error` PT-BR), no-op silencioso no modo demo, senão `supabase.auth.resetPasswordForEmail(email, { redirectTo: getOAuthRedirectUrl() })`.
- `getOAuthRedirectUrl()` (`:37-42`): **web** → `window.location.origin` (`/`); **nativo** → `Linking.createURL('auth/callback')`.
- `AuthContext` **não** expõe `resetPassword` hoje. Decisão congelada: a tela de login/esqueci-senha importa `authService` direto (como já fazem signIn/signUp nas telas) **ou** o dono de `AuthContext.tsx` adiciona o wrapper — um dos dois, registrado na entrega. Proibido os dois caminhos com mensagens de erro diferentes.
- Par obrigatório: `updatePassword(newPassword)` já existe (`:217-228`) e é o destino pós-recovery do callback; nenhum agente cria `updateUser` paralelo.
- Consumidor: link “esqueci minha senha” em `app/(auth)/login.tsx` (tela sem rota de reset hoje — só `login`/`register` em `(auth)`).

### 2.4 Rotas

| Rota (URL) | Arquivo Expo Router | Dono | Estado no snapshot | Contrato do consumidor |
|---|---|---|---|---|
| `/explore` | **Decisão pendente:** `app/(tabs)/explore.tsx` (recomendado, URL `/explore`) ou `app/explore.tsx` (stack, mesma URL) | Agente Explore + dono de `app/(tabs)/_layout.tsx` se for tab | ❌ Inexistente | Consome `searchProfiles` + `getSuggestedProfiles`; resultado → `router.push('/user/'+id)`. Se virar 6ª tab, conferir legibilidade da tab bar (hoje 5 tabs) |
| `/profile` | `app/(tabs)/profile.tsx` | Agente Profile | ⚠️ `Tabs.Screen` declarado, arquivo ausente | Perfil **próprio**: `ProfileView` com `userId = profile.id` do `useAuth()`; tab Perfil em `app/(tabs)/_layout.tsx:56-62` |
| `/user/[id]` | `app/user/[id].tsx` (registrada na stack raiz, `app/_layout.tsx:54`) | Agente Profile/User | ⚠️ Stack declarada, arquivo ausente | `useLocalSearchParams<{ id: string }>()` → `ProfileView({ userId: id, showBackButton: true })`; id inválido/demo inexistente ⇒ estado “não encontrado” ou `router.back()`, nunca crash. Chamadores: avatar/nome no feed, posts, `/explore`, directs |
| `/auth/callback` | `app/auth/callback.tsx` (**novo**) — pasta `auth/`, **não** `(auth)/` | Agente Auth + dono do `app/_layout.tsx` | ❌ Inexistente, mas é o `redirectTo` nativo de OAuth (`authService:41,126-134`) e do `resetPassword` (`:212`) | Ler `code`/`error` da query e tokens do hash; `exchangeCodeForSession(code)` ou `setSession(access_token, refresh_token)`; se recovery (`type=recovery`/evento `PASSWORD_RECOVERY`) → tela de nova senha (`updatePassword`); senão → `/(tabs)`. Pré-condição do dono da raiz: **isentar `auth/callback` do segundo ramo do guard** (`profile && inAuthGroup → replace('/(tabs)')`, `app/_layout.tsx:32-34`) — hoje, com sessão restaurada, o guard sequestra o callback antes de ele concluir |

Divergência web × nativo a registrar na entrega do callback: na web, OAuth e reset voltam para a **origem** (`/`) e a sessão é concluída por `detectSessionInUrl` (`src/lib/supabase.ts:50`); no nativo, o retorno é `/auth/callback` via deep link. O callback físico é obrigatório no nativo; na web ele só é alcançado por deep link manual — tratar os dois fluxos sem assumir um só.

Fluxos já existentes que não mudam: `/` = `app/(tabs)/index.tsx` (feed), `/(auth)/login`, `/(auth)/register`, stack `chat/[id]`, `live/[id]`, `story-viewer`, `create-story`, `close-friends`, `modal`.

---

## 3. Riscos de conflito

| # | Risco | Sev. | Evidência | Mitigação / dono |
|---|---|---|---|---|
| R-01 | `ThemeProvider`/`KDarkTheme` indefinidos quebram `tsc` e o bundle | 🔴 P0 | `app/_layout.tsx:95,100` sem import; tokens exporta `theme` | Dono do layout raiz corrige (importar de `expo-router`/tema K ou remover o wrapper) **antes** da Fase 5. S5 não corrige |
| R-02 | Guard da raiz sequestra `/auth/callback` após `exchangeCodeForSession` (sessão ativa ⇒ `replace('/(tabs)')`) e ignora o evento: `onAuthStateChange` descarta `_event` (`AuthContext.tsx:79`), perdendo `PASSWORD_RECOVERY` | 🔴 P0 | `app/_layout.tsx:28-34`; `src/context/AuthContext.tsx:79` | Dono da raiz isenta `auth/callback`; dono do AuthContext decide tratar recovery. Sem isso, reset de senha nativo não fecha o ciclo |
| R-03 | Rotas declaradas sem arquivo (`profile`, `user/[id]`) viram tela de erro em runtime e podem quebrar tipagem de `router.push` | 🟠 P1 | `app/(tabs)/_layout.tsx:57`; `app/_layout.tsx:54` vs glob sem os arquivos | Fase 4 exige arquivo para cada `Screen` registrada; conferir a cada merge |
| R-04 | **Duplicação de services**: `searchProfiles` novo × `searchAvailableProfiles` existente × possível `getSuggestedProfiles` em `socialHelpers` | 🟠 P1 | `src/utils/socialHelpers.ts:54` já implementa a busca | §2.1/§2.2 congelam casa única; helper legado é removido, delegado ou vira re-export documentado |
| R-05 | Dois donos nos mesmos arquivos-quentes: layouts, `AuthContext`, `login.tsx`, `demoData.ts`, `tokens.ts` | 🟠 P1 | Estrutura de 20 agentes paralelos | Um dono por arquivo (§1); mudanças nesses arquivos só pelo dono, com diff revisado pelo S5 |
| R-06 | Query crua no `.or(ilike...)` quebra com vírgula/`%`/`_` digitados pelo usuário | 🟡 P2 | `src/utils/socialHelpers.ts:84-88` | Sanitizar `cleanQuery` na entrega do search; testar query com vírgula no smoke |
| R-07 | Modo demo mascara tudo: `isSupabaseConfigured=false` ⇒ cliente placeholder, `resetPassword` no-op com “sucesso” falso, `demoSignedIn=true` inicial faz o guard pular o login | 🟡 P2 | `supabase.ts:12-16,42-44`; `authService.ts:35,207-209`; `AuthContext.tsx:43-49` | QA demo (§4) valida navegação/UI, **não** valida fluxo real de e-mail/OAuth. Fluxo real exige `.env` válido — manter fora do export demo |
| R-08 | `demoData.ts` é singleton mutável compartilhado (`demoProfiles` mutado por `signUp`/`updateProfile`/follow) | 🟡 P2 | `authService.ts:70,276`; `socialService.ts:38-41` | Nenhum agente novo muta `demoProfiles` fora dos services existentes; QA reinicia o processo entre cenários se o estado vazar |
| R-09 | Export web com `.env` real embutido (variáveis `EXPO_PUBLIC_*` são embutidas no build) ou, inverso, esquecer de restaurar o `.env` após renomear | 🟠 P1 | `src/lib/supabase.ts:5-6` lê `process.env.EXPO_PUBLIC_*` | Roteiro do §4.2 com restauração garantida (try/finally) e conferência final da existência do `.env` |
| R-10 | Nova tab `explore` estoura a tab bar (5 → 6 itens, rótulos PT-BR) | 🟡 P2 | `app/(tabs)/_layout.tsx:28-69` | Decisão registrada (§2.4); se tab, testar largura no browser mobile do smoke |
| R-11 | Deep link `/user/<id>` e `/auth/callback` retornam 404 em servidor estático comum ao servir `dist/` | 🟡 P2 | SPA exportada (`expo export --platform web`) | No smoke, navegar pelo app primeiro; refresh direto só vale com servidor com fallback SPA (ex.: `expo start --web`) — registrar a limitação, não reprovar a entrega por ela |

---

## 4. Roteiro final de QA (Supervisor Geral S5, após as Fases 1–6)

Pré-condições: árvore sem arquivos de dois donos pendentes; R-01 corrigido pelo dono da raiz; `.env` presente e íntegro (**anotar o nome exato**: `.env`).

### 4.1 Typecheck — via `cmd /c`

```bat
cmd /c "npx tsc --noEmit"
```

- Esperado: exit `0`, nenhuma saída de erro. Erro em `app/_layout.tsx` (`ThemeProvider`/`KDarkTheme`) ⇒ devolve ao dono da raiz (R-01), **não** prossegue para 4.2.
- Não há script `lint` no `package.json`; se o Supervisor Geral optar por `npx expo lint`, registrar como passo **extra** (pode baixar pacote/config) — não é gate deste roteiro.

### 4.2 Build web em modo demo — renomear `.env` temporariamente

```bat
:: 1) Esconder o .env (força isSupabaseConfigured=false => demo)
cmd /c "if exist .env ren .env .env.bak-supervisor"

:: 2) Export web
cmd /c "npx expo export --platform web"

:: 3) RESTAURAR — obrigatório mesmo se o passo 2 falhar
cmd /c "if exist .env.bak-supervisor ren .env.bak-supervisor .env"
```

- Conferir após o passo 3: `.env` voltou a existir com o nome original e `.env.bak-supervisor` **não** restou. Se o passo 2 falhar, restaurar antes de diagnosticar.
- Esperado: `dist/` gerado com `index.html`; bundle **sem** URL/chave Supabase reais (modo demo com client placeholder, `supabase.ts:43-44`).
- Servir para o smoke (escolher um): `cmd /c "npx expo start --web --port 8081"` (fallback SPA incluso, recomendado para deep links) ou servidor estático sobre `dist/` (limitação R-11).

### 4.3 Smoke test no browser (login / feed / perfil)

Registrar Pass/Fail por linha, com o nome do agente dono em caso de falha. Em demo, qualquer e-mail/senha servem (`authService.signIn:92-95`) e o perfil inicial já vem logado (`demoSignedIn=true`, `authService.ts:35`) — o caminho de login só é exercitável após `signOut`.

| # | Passo | Esperado |
|---|---|---|
| S1 | Abrir `/` (cold load) | Splash → guard decide sem flash de erro: demo logado ⇒ feed `index`; deslogado ⇒ `/(auth)/login` |
| S2 | Login: e-mail/senha quaisquer → entrar | Feed carrega (`StoriesBar`, posts demo); tab bar com os destinos esperados |
| S3 | “Esqueci minha senha” com e-mail válido e com e-mail vazio | Válido: sem crash (demo = no-op, mensagem de confirmação da tela); vazio: erro PT-BR de `resetPassword`, sem chamada de rede |
| S4 | Feed: curtir/comentar um post se a entrega expuser a ação | Sem crash; estado visual reage |
| S5 | Tocar avatar/nome de um post ou story | Abre `/user/<id-demo>` com `ProfileView` do autor e botão voltar funcional |
| S6 | Voltar do `/user/[id]` | Retorna ao feed **sem** remontar como rota nova/perder scroll além do aceitável |
| S7 | `/explore` (se entregue): digitar substring de `username` demo (incl. uma query com vírgula) | Lista filtra; sem resultados ⇒ estado vazio; query estranha não quebra o `.or(ilike)` (R-06) |
| S8 | `/explore` vazio/sem query | Seção de sugeridos (`getSuggestedProfiles`) exclui o usuário atual |
| S9 | Tocar resultado da busca/sugerido | Abre `/user/<id>` correto (mesmo contrato de S5) |
| S10 | Tab `profile` | `ProfileView` do usuário demo (`DEMO_CURRENT_USER_ID`); contadores coerentes |
| S11 | Icone/contador de seguir em `/user/[id]` (se a entrega incluir follow) | Seguir/deixar de seguir alterna sem erro |
| S12 | URL direta `/user/<id-demo>` + refresh, via `expo start --web` | Recarrega a mesma tela (não `+not-found`) |
| S13 | URL direta `/auth/callback` (sem `code`) | Não trava em loop nem em tela branca: redirect gracioso ou estado de erro tratado. **Não** valida troca real de código/senha em demo (R-07) |
| S14 | Sair (signOut) → volta ao login; entrar de novo | Guard alterna `/login` ↔ `/(tabs)` sem loop de `router.replace` |
| S15 | Resize para largura mobile (~390px) | Tab bar legível (incl. `explore` se for tab — R-10); sem overflow cortando ação primária |

**Critérios de aceite da integração:** 4.1 exit 0 · 4.2 export exit 0 **e** `.env` restaurado · S1–S15 sem falha P0/P1 aberta (falha de dono identificado volta para a fila do agente, com este checklist anexado).

---

## 5. Registro rápido para o Supervisor Geral (preencher na integração)

| Entrega | Dono (papel/agente) | Arquivos tocados | Contrato do §2 respeitado? | Gate |
|---|---|---|---|---|
| _preencher_ |  |  | ☐ |  |
