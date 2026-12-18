# S2 — Auth/Login: Checklist de Revisão (W06, W07, W08, W13)

> **Supervisor:** S2 (Auth/Login) · **Projeto:** K — Expo 58 / Supabase · **Data:** 18/12/2026
> **Método:** somente leitura do código atual (nenhum código foi editado por esta supervisão).
> **Uso:** o revisor marca `[x]`, anexa evidência (arquivo:linha, plataforma, passo reproduzido)
> e classifica cada item como **OK**, **AJUSTAR** (P1) ou **BLOQUEANTE** (P0).
> Na rodada de follow-up, preencher a seção final com o relatório de W06/W07/W08/W13 e lapidar este documento.

## Arquivos inspecionados (baseline)

| Arquivo | Papel |
|---|---|
| `src/services/authService.ts` | e-mail/senha, OAuth, SMS OTP, perfil |
| `src/components/SocialAuthSection.tsx` | botões Google/Apple/Meta + modal SMS OTP |
| `app/(auth)/login.tsx` | tela de login |
| `app/(auth)/register.tsx` | tela de cadastro (reusa `SocialAuthSection`) |
| `src/lib/supabase.ts` | criação do client + `isSupabaseConfigured` |
| `app/_layout.tsx` | guard de rota + declaração antecipada de `auth/callback` |
| `src/context/AuthContext.tsx` | sessão/perfil/`refreshProfile` |
| `src/services/serviceHelpers.ts` | `assertNoError`/`toServiceError` (origem das mensagens) |

## Baseline observado em 18/12/2026 (evidência, não opinião)

| Tema | Estado atual | Evidência |
|---|---|---|
| E-mail/senha | ✅ existe (`signIn`, `signUp`) | `authService.ts:60-104` |
| OAuth Google/Apple/Meta | ✅ existe (`google\|apple\|facebook`) | `authService.ts:13,106-171`; `SocialAuthSection.tsx:20-24` |
| SMS OTP | ✅ existe envio + verificação | `authService.ts:173-198` |
| `resetPassword` | ❌ **não existe** (nenhum `resetPasswordForEmail`/`updateUser` em `src/` ou `app/`) | grep = 0 ocorrências |
| "Esqueci minha senha" no login | ❌ **não existe** nenhum link/fluxo | `login.tsx` inteiro |
| `app/auth/callback.tsx` | ❌ **não existe** (mas `app/_layout.tsx:53` já declara `Stack.Screen name="auth/callback"` e `:28` trata `segments[0]==='auth'` como grupo auth) | glob `app/**/callback*` = 0 |
| Redirect OAuth **web** | ⚠️ `window.location.origin` (raiz, sem `/auth/callback`) | `authService.ts:38-40` |
| Redirect OAuth **nativo** | `Linking.createURL('auth/callback')` → `k://auth/callback` (scheme `k` em `app.json:8`; em Expo Go vira `exp://…`) | `authService.ts:41` |
| Redirect no `signUp` | ⚠️ sem `emailRedirectTo` (link de confirmação vai ao Site URL padrão do Supabase) | `authService.ts:74-83` |
| Troca de código OAuth | feita **dentro** do `authService` no nativo (`exchangeCodeForSession` ou `setSession` via hash) | `authService.ts:150-168` |
| `WebBrowser.maybeCompleteAuthSession()` | ⚠️ não chamado em lugar nenhum | grep em `src/`+`app/` = 0 |
| Detecção de sessão na URL (web) | ✅ `detectSessionInUrl` só web não-SSR | `supabase.ts:50` |
| Fallback demo | ✅ `isSupabaseConfigured` (URL+anon key reais, sem placeholders); todos os métodos ramificam | `supabase.ts:12-16`; `authService.ts` todo |
| Mensagens de erro | ⚠️ fallbacks são PT-BR, mas `toServiceError` devolve a mensagem **crua do Supabase** (EN) quando ela é um `Error` | `serviceHelpers.ts:13-20` |
| Erro OAuth do provedor | ⚠️ `throw new Error(oauthError)` cru (query/hash), sem tradução | `authService.ts:44-57,145-148` |

---

## 1. W06 — `authService`: `resetPassword` + OAuth

### 1.1 Reset de senha (novo — hoje ausente)

- [ ] Existe método público de solicitação (ex.: `resetPassword(email)` / `resetPasswordForEmail`) com assinatura clara e única, usada pela UI do W08 — sem a UI chamar `supabase.auth.*` direto.
- [ ] Faz `trim()` (e consistência de caixa) no e-mail antes de chamar o Supabase.
- [ ] **`redirectTo` do reset usa o MESMO helper/estratégia do OAuth** (web: `${origin}/auth/callback`; nativo: `k://auth/callback`) — não inventar uma terceira URL divergente. O *callback* precisa conseguir distinguir recovery (ver W13).
- [ ] Existe o segundo passo: após o link, `updateUser({ password })` (nome/assinatura definidos, ex.: `updatePassword(newPassword)`) acessível à tela de nova senha — solicitar e-mail sozinho não basta.
- [ ] **Demo:** sem Supabase configurado, resolve com sucesso **sem rede e sem autenticar sozinho** (mesmo padrão de `signInWithPhoneOtp` em `authService.ts:174-176`): não setar `demoSignedIn` só por pedir reset.
- [ ] Erros mapeados para PT-BR (ver §5): e-mail inválido, rate-limit/envio repetido, link expirado/usado.
- [ ] Rate-limit/cooldown tratado na camada certa: a UI não permite rajada de cliques (ver W08) e o erro de limite do Supabase vira mensagem PT-BR amigável.

### 1.2 OAuth — fluxo geral

- [ ] `OAuthProvider` continua exatamente `'google' | 'apple' | 'facebook'` (Meta = provider `facebook` no Supabase) e os três estão habilitados/configurados no dashboard (client id/secret, Apple: Service ID + domínio web) — registrar evidência externa, não presumir.
- [ ] Um **único** helper gera a URL de redirect para OAuth, confirmação de e-mail (`signUp`) e reset — eliminando as divergências atuais (web=origin, signUp=sem redirect). Conferir a URL **compilada** em runtime: dev build `k://auth/callback`, Expo Go `exp://…/auth/callback`, web `https://<domínio>/auth/callback`.
- [ ] Web: após `signInWithOAuth` com redirect, a sessão é detectada na volta (`detectSessionInUrl`) **e** o `code` PKCE é trocado — testar Google, Apple e Meta na web, um a um.
- [ ] Nativo: `skipBrowserRedirect:true` + `WebBrowser.openAuthSessionAsync(data.url, redirectTo)` mantidos; `result.type === 'dismiss'/'cancel'` **não** vira erro nem sucesso — retorna `null` e a UI fica silenciosa (ver W07).
- [ ] **Dono único da troca:** se a rota `app/auth/callback.tsx` (W13) passar a trocar o código, remover/coordenar a troca duplicada em `authService.ts:152-168` (`exchangeCodeForSession` de código já usado falha). Um código PKCE = uma troca.
- [ ] Chamado `WebBrowser.maybeCompleteAuthSession()` no ponto de entrada do app (hoje ausente) **ou** justificativa documentada de por que `openAuthSessionAsync` basta em Android/iOS.
- [ ] Casos-limite de retorno cobertos sem cair em sucesso falso:
  - [ ] retorno sem `code` e sem `access_token/refresh_token` no hash → erro PT-BR, não "sucesso" com `getCurrentProfile()` nulo;
  - [ ] `error`/`error_description` na query **ou** no hash → erro PT-BR (hoje cru, `authService.ts:147`);
  - [ ] sessão criada mas perfil inexistente (`getCurrentProfile()` = `null`) → comportamento definido (trigger de `profiles` no Supabase ou erro tratável), sem loop login↔tabs.
- [ ] `flowType` do client confirmado e explícito se necessário (`supabase.ts:46-51` não declara; padrão do `supabase-js` v2 é PKCE) — a estratégia de callback (code vs hash) depende disso.
- [ ] Verifier PKCE sobrevive ao redirect nos dois alvos (AsyncStorage no nativo; storage web em `supabase.ts:21-40`) — testar em aba anônima/web nova sessão.
- [ ] Scopes/queryParams por provedor revisados (ex.: Meta/Facebook e Apple pedem escopos mínimos?) ou ausência justificada.

### 1.3 SMS OTP (já existe — só revisão)

- [ ] `signInWithPhoneOtp`/`verifyPhoneOtp` mantêm `trim()`; formato E.164 exigido na UI (W07), serviço não aceita número sem DDI silenciosamente.
- [ ] Erros PT-BR: envio falhou, código inválido, código expirado, tentativas excedidas.
- [ ] Demo coerente: enviar = sucesso silencioso; verificar = autentica demo (`authService.ts:174-197`) — comportamento documentado, não acidental.

### 1.4 E-mail/senha (já existe — regressão)

- [ ] `signUp` passa `emailRedirectTo` via mesmo helper do item 1.2 e o fluxo "verifique seu e-mail" do `register.tsx:51-53` continua coerente.
- [ ] `signIn`/`signUp` continuam com `trim()` de e-mail e `username` normalizado; erros EN do Supabase não vazam crus (ver §5).

---

## 2. W07 — `SocialAuthSection`

### Botões sociais

- [ ] Rótulos PT-BR corretos e completos: "Continuar com Google", "Continuar com Apple (iCloud)", "Continuar com Meta (Facebook)", "Continuar com Celular (SMS)".
- [ ] `` (badge Apple, linha 22) renderiza em Android/Web ou é substituído por ícone/glifo seguro; badges `G`/`f` aceitos ou trocados por marcas — decisão registrada.
- [ ] Estado de loading por provedor: spinner só no botão ativo (`loadingProvider`, linhas 31/107-127); demais botões desabilitados **com feedback visual** (hoje só `disabled`, sem opacidade) e sem duplo-disparo.
- [ ] Cancelamento do OAuth pelo usuário: **nenhuma** mensagem de erro e nenhum flicker de navegação (hoje `handleOAuth` chama `refreshProfile()` mesmo quando o serviço retorna `null` — validar).
- [ ] Sucesso: `refreshProfile()` + guard da raiz (`app/_layout.tsx:32-34`) levam a `/(tabs)` — sem `router.replace` duplicado no componente.
- [ ] Erro: `onError` recebe mensagem PT-BR já tratada (W06) e limpa a anterior no início (`onError('')`, linha 42); login e register exibem no mesmo `errorBox`.
- [ ] Acessibilidade: `accessibilityRole="button"`/label nos `Pressable`, área de toque ≥ 44–48px (altura 46 ok), foco/ordem de leitura coerentes.
- [ ] Uso no **register** (`register.tsx:169`): OAuth ali cria conta sem coletar `@usuário` — perfil default/trigger do Supabase conferido (dependência externa registrada, não bloquear a UI por isso).

### Modal de SMS OTP

- [ ] Validação de telefone **antes** de enviar: E.164 (`+55…`), mensagem PT-BR com exemplo já existente (`SocialAuthSection.tsx:56,162`).
- [ ] Código: comprimento esperado consistente (placeholder diz "6 dígitos", `maxLength={8}` — alinhar), `keyboardType="number-pad"`, `autoComplete`/`textContentType="one-time-code"` onde suportado.
- [ ] Botão **reenviar código** com cooldown visível, e opção de **trocar o número** depois de `otpSent` (hoje `editable={!otpSent}` prende o número até fechar o modal).
- [ ] Erros dentro do modal (`phoneError`) em PT-BR; erro de envio ≠ erro de verificação (textos distintos).
- [ ] Loading cobre envio **e** verificação sem permitir duplo clique; após verificar com sucesso, modal fecha e `refreshProfile()` roda (linhas 80-82).
- [ ] Fechar (X / `onRequestClose`) limpa código e erro, preservando decisão sobre manter o número digitado (`resetPhoneModal`, linhas 90-95).
- [ ] Modal utilizável em telas pequenas/teclado aberto (largura `layout.maxContentWidth - 120`, `KeyboardAvoidingView` ausente no modal — validar).
- [ ] Em **demo**: enviar → "código enviado"; qualquer código → entra como demo. Testar de ponta a ponta com `.env` removido.

---

## 3. W08 — Login: "Esqueci minha senha"

### Entrada e solicitação

- [ ] Link/botão visível **"Esqueci minha senha"** em `app/(auth)/login.tsx`, PT-BR, com área de toque adequada, desabilitado enquanto `loading` do login.
- [ ] Ao acionar: usa o e-mail já digitado como ponto de partida (sem re-digitar se preenchido); campo vazio/formato inválido → erro PT-BR **antes** de qualquer chamada.
- [ ] Chama somente o método do W06 (`authService.resetPassword…`); nenhum `supabase.auth.resetPasswordForEmail` direto na tela.
- [ ] Durante o envio: loading no botão/fluxo, inputs desabilitados, erro anterior limpo; duplo clique impossível.
- [ ] Sucesso: caixa de **informação** PT-BR no padrão do `infoMessage` de `register.tsx:89-93` — ex.: "Enviamos um link para redefinir sua senha. Verifique seu e-mail (incluindo spam). O link expira em …".
- [ ] **Mensagem genérica de sucesso** mesmo para e-mail inexistente (não vazar existência de conta) — comportamento do Supabase confirmado e preservado na UI.
- [ ] Erro (rede, rate-limit): `errorBox` PT-BR, formulário continua reutilizável.
- [ ] Reenvio ("não recebi o e-mail") com cooldown, se implementado, sem permitir rajada.

### Conclusão do reset (depende de W06+W13)

- [ ] O link do e-mail cai no callback (`k://auth/callback` no nativo; `https://…/auth/callback` na web) e é reconhecido como **recovery** (parâmetro `type=recovery` / evento `PASSWORD_RECOVERY`), não como login comum.
- [ ] Existe tela/fluxo de **nova senha**: campo + confirmação, mostrar/ocultar senha, mínimo alinhado à política (referência atual: 6 caracteres em `register.tsx:35`), loading/erro/sucesso PT-BR.
- [ ] Apósdefinir: sessão tratada conforme decisão (segue logado → `/(tabs)`, ou exige novo login) — decisão registrada e testada nos dois redirects possíveis.
- [ ] Link expirado/já usado: mensagem PT-BR clara + volta ao login com opção de pedir novo link (no login, não prender o usuário no callback).

### Modo demo

- [ ] Sem Supabase configurado: pedir reset mostra o mesmo sucesso PT-BR, sem rede, sem erro, **sem autenticar** e sem quebrar o botão "Entrar no Modo Demo" (`login.tsx:137-149`).

### Regressão no login

- [ ] Login e-mail/senha, mostrar/ocultar senha, botão demo (só em demo) e link "Criar conta" intactos; `SocialAuthSection` continua montado abaixo do formulário.

---

## 4. W13 — `app/auth/callback.tsx` (redirect web vs nativo)

> Contexto: a rota **não existe**, mas `app/_layout.tsx:28` já trata o segmento `auth` como área de auth e a linha 53 já declara a tela — a casca está pronta, falta o arquivo. O path tem de ser exatamente `app/auth/callback.tsx` (fora do grupo `(auth)`), para a URL ser `/auth/callback` / `k://auth/callback`.

### Rota e navegação

- [ ] Arquivo criado em `app/auth/callback.tsx`; `Stack.Screen name="auth/callback"` continua resolvendo e `npx tsc --noEmit` aceita as rotas tipadas resultantes.
- [ ] **Corrida com o guard da raiz resolvida:** sem perfil e fora do grupo auth a raiz faz `router.replace('/(auth)/login')` (`app/_layout.tsx:30-31`), e `segments[0]==='auth'` já está na exceção — testar o deep link a **frio** (app fechado) para garantir que o guard não expulsa o usuário antes da troca do código terminar; idem para `profile && inAuthGroup → /(tabs)` depois do sucesso.
- [ ] Tela de callback tem loading próprio (spinner PT-BR "Entrando…"/"Concluindo autenticação…") — nunca tela em branco nem `+not-found`.

### Web vs nativo — dono único da troca

- [ ] Matriz de fluxos fechada e sem troca duplicada de `code`:

  | Fluxo | Redirect esperado | Quem troca o código |
  |---|---|---|
  | OAuth web | `https://<domínio>/auth/callback?code=…` | callback **ou** `detectSessionInUrl` — um só |
  | OAuth nativo | `k://auth/callback` via `openAuthSessionAsync` | `authService` (atual) — callback não repete |
  | Reset de senha (web+nativo) | callback com `type=recovery` | callback roteia p/ nova senha (S2/W08) |
  | Confirmação de e-mail (`signUp`) | callback conforme helper W06 | sucesso → login/tabs conforme sessão |

- [ ] Web deixa de redirecionar para a raiz (`window.location.origin`): `getOAuthRedirectUrl` passa a apontar para `/auth/callback` (ou justificativa formal em contrário, com a sessão web funcionando sem a rota).
- [ ] Parâmetros tratados nos dois formatos: `?code=` (PKCE), `#access_token/refresh_token` (implícito/hash) e `error`/`error_description` em query **e** hash.
- [ ] Erro do provedor / parâmetros ausentes → redireciona ao login com mensagem PT-BR (genérica ao usuário; detalhe técnico só em log de desenvolvimento, **nunca** tokens/códigos em log).
- [ ] Recovery não é consumido como login: detecta `type=recovery`/`PASSWORD_RECOVERY` e segue para o fluxo de nova senha (W08), sem mandar o usuário às tabs antes de definir a senha.
- [ ] Sucesso OAuth/recuperação concluída → `refreshProfile()`/`onAuthStateChange` do `AuthContext` atualizam a sessão e o guard leva a `/(tabs)` uma única vez.

### Configuração externa (evidência fora do repo — registrar pendência)

- [ ] No dashboard do Supabase (Authentication → URL Configuration), Redirect URLs incluem: `k://auth/callback`, `exp://…/auth/callback` (Expo Go, se usado), `https://<domínio-web>/auth/callback` e a URL de reset — prints/valores anotados no relatório do W13.
- [ ] Site URL do projeto não é a única porta de entrada dos links de e-mail.

### Modo demo

- [ ] Sem Supabase configurado, abrir `k://auth/callback` (ou `/auth/callback` web) não quebra: sem tentar `exchangeCodeForSession` no client placeholder, sem loop de redirect — segue para login/demo com destino definido e documentado.

---

## 5. Transversal — mensagens PT-BR, loading/erro, fallback demo

### Fallback demo (matriz a confirmar método a método)

| Método | Demo hoje | Esperado pós-W06/W08/W13 |
|---|---|---|
| `signUp`/`signIn` | ✅ perfil demo | idem |
| `signInWithOAuth` | ✅ perfil demo (qualquer provedor) | idem, sem abrir browser |
| `signInWithPhoneOtp` | ✅ no-op silencioso | idem |
| `verifyPhoneOtp` | ✅ perfil demo | idem |
| `resetPassword` (novo) | ❌ não existe | ✅ sucesso silencioso, sem autenticar |
| `updatePassword` (novo) | ❌ não existe | ✅ no-op de sucesso em demo |
| Callback (novo) | ❌ não existe | ✅ destino gracioso, sem rede |

- [ ] `isSupabaseConfigured` continua sendo a única fonte da verdade (`supabase.ts:12-16`); nenhum método novo lê `process.env` por conta própria.
- [ ] Testar as 3 condições: `.env` ausente, placeholders (`your-project-id`/`your-anon-key`) e URL válida com rede indisponível (erro PT-BR, sem fallback demo indevido quando configurado).

### Catálogo de mensagens (toda mensagem visível ao usuário em PT-BR)

- [ ] Mapear ao menos: credenciais inválidas · e-mail não confirmado · conta já existe · rate-limit (e-mail/SMS) · código SMS inválido/expirado · link de reset expirado · OAuth cancelado (silencioso) · erro genérico de rede.
- [ ] `assertNoError`/`toServiceError` (`serviceHelpers.ts:34-41,9-29`): o fallback PT-BR hoje **nunca** é usado quando o Supabase devolve `AuthError` com `message` em EN — W06 deve mapear os códigos/erros conhecidos ou envolver a mensagem; conferir login, register, OAuth, OTP, reset e callback.
- [ ] `extractOAuthError` não exibe texto cru do provedor ao usuário (traduzir/genérico).

### Estados de loading/erro (matriz por tela)

| Superfície | Loading | Erro | Sucesso/info |
|---|---|---|---|
| Login e-mail/senha | botão + spinner; demo/social coordenados | `errorBox` | navegação pelo guard |
| Social (botões) | spinner no provedor ativo | `onError` do pai | idem |
| Modal SMS | enviar ≠ verificar | `phoneError` no modal | fecha + `refreshProfile` |
| Esqueci senha (W08) | botão de envio | `errorBox` | caixa info PT-BR |
| Callback (W13) | spinner "concluindo…" | volta ao login c/ msg | guard → `/(tabs)` ou nova senha |

- [ ] Nenhum botão de auth permite duplo envio; `loading` local de uma superfície não deixa outra concorrente clicável no mesmo gesto (avaliar login × social × SMS simultâneos).
- [ ] Campos com erro não são limpos silenciosamente; senha nunca volta preenchida após erro de troca/reset.

### Segurança mínima

- [ ] Tokens (`access_token`, `code`) e código OTP nunca em log/`console`; mensagens de erro ao usuário sempre genéricas PT-BR.
- [ ] Reset não revela se o e-mail existe; SMS exige DDI; nenhuma credencial nova hardcoded.

---

## 6. Plano de testes manuais (evidência obrigatória no relatório)

1. **Demo sem `.env`:** e-mail/senha, botão demo, Google/Apple/Meta, SMS (enviar→qualquer código), esqueci senha, callback frio — tudo sem rede e sem crash.
2. **Configurado, web:** login e-mail/senha; OAuth Google/Apple/Meta (sucesso, cancelamento e erro); link de confirmação de cadastro; reset completo (pedir → e-mail → nova senha → entrar); link expirado.
3. **Configurado, nativo (dev build `k://…`):** os mesmos fluxos; cancelamento no browser in-app; deep link a frio `k://auth/callback`.
4. **SMS:** número sem DDI, número válido, código errado, código certo, reenvio após cooldown.
5. **Regressões:** register com confirmação de e-mail, logout, sessão restaurada ao reabrir o app.
6. **Comandos:** `npx tsc --noEmit` e `npx expo lint` limpos (ou desvios listados).

## Critérios de bloqueio (P0) para aceite S2

- [ ] `resetPassword` + segundo passo (`updatePassword`) funcionam web e nativo. *(W06/W08)*
- [ ] `app/auth/callback.tsx` existe, sem troca duplicada de código e sem corrida com o guard. *(W13)*
- [ ] Redirect único e consistente (OAuth = e-mail = reset) nos dois alvos. *(W06/W13)*
- [ ] Nenhuma mensagem crua em EN visível ao usuário nos fluxos acima. *(W06–W08/W13)*
- [ ] Demo continua funcionando de ponta a ponta sem Supabase. *(todos)*

---

## 7. Registro do follow-up (preencher na lapidação — aguardando relatórios)

| Item | W06 | W07 | W08 | W13 |
|---|---|---|---|---|
| Arquivos alterados | _a preencher_ | _a preencher_ | _a preencher_ | _a preencher_ |
| Plataformas testadas (web/iOS/Android/Expo Go) | _a preencher_ | _a preencher_ | _a preencher_ | _a preencher_ |
| Pendências de dashboard Supabase | _a preencher_ | — | — | _a preencher_ |
| Desvios desta checklist (justificativa) | _a preencher_ | _a preencher_ | _a preencher_ | _a preencher_ |
| Veredicto S2 (OK / AJUSTAR / BLOQUEANTE) | _a preencher_ | _a preencher_ | _a preencher_ | _a preencher_ |
