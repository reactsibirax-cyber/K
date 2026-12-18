# Supervisão S6 — Mobile Nativo Android/iOS — Checklist de revisão (W16/W17/W18)

> **Papel:** Supervisor S6 (somente revisão). Este arquivo é o critério para a revisão
> posterior, feita via follow-up nesta sessão. Nenhum item deve ser marcado como
> aprovado por memória: reabra os arquivos, confronte valores e execute os comandos
> da Seção 9. Em caso de dúvida sobre API do Expo 58, consulte a doc versionada
> (`https://docs.expo.dev/versions/v58.0.0/` e `https://docs.expo.dev/llms.txt`) —
> a versão maior do `expo` no `package.json` é `~58.1.4` (baseline abaixo).

- **Status:** aguardando entrega de W16, W17 e W18 para revisão.
- **Severidade:** `[BLOQUEANTE]` reprova a entrega · `[ALTO]` reprova salvo justificativa
  aceita pelo supervisor · `[MÉDIO]` registrar como pendência.
- **Evidência obrigatória por item:** `arquivo:linha`, trecho de config, saída de comando
  ou registro na matriz de aparelhos reais (Seção 8). Marcar `[x]` só com evidência.

---

## 0. Baseline no momento da criação deste checklist (para detectar regressões)

Levado de `app.json` / `package.json` atuais (SDK 58) — a revisão deve confirmar que
W16 **preserva** o que já está correto e adiciona o que falta:

| Campo | Valor atual (baseline) | Situação |
|---|---|---|
| `expo.name` / `slug` / `version` | `K` / `k-social` / `1.0.0` | preservar |
| `expo.scheme` | `k` → deep link `k://auth/callback` | preservar (Seção 5) |
| `expo.orientation` / `userInterfaceStyle` | `portrait` / `dark` | preservar |
| `expo.platforms` | `ios`, `android`, `web` | preservar |
| `ios.bundleIdentifier` | `com.ksocial.app` | preservar |
| `ios.supportsTablet` | `true` | já existe — confirmar mantido ou justificativa (W16) |
| `ios.usesAppleSignIn` | **ausente** | W16 deve adicionar `true` |
| `ios` entitlement Sign in with Apple | **ausente** | esperado via plugin em build (`com.apple.developer.applesignin`) |
| `android.package` | `com.ksocial.app` | preservar (idêntico ao bundle iOS) |
| `android.adaptiveIcon` | foreground/background/monochrome `#09090B` | preservar |
| `android.predictiveBackGestureEnabled` | `false` | preservar |
| `android.googleServicesFile` | **ausente** | só adicionar se Firebase/FCM for usado (Seção 4) |
| `plugins` | `expo-router`, `expo-splash-screen`, `expo-image`, `expo-video` | faltam `expo-image-picker` e `expo-apple-authentication` |
| `experiments.typedRoutes` | `true` | preservar |
| `eas.json` | **não existe** | W16 deve criar com `dev`/`preview`/`production` |
| `expo-image-picker` em `package.json` | `~58.0.10` (já instalado) | falta só o plugin + strings PT-BR |
| `expo-apple-authentication` em `package.json` | **ausente** | W16 deve instalar via `expo install` (versão SDK 58, ex. `~58.0.3`) |
| `src/services/appleAuthNative.ts` | **não existe** | W17 deve criar |
| `docs/mobile-android-ios.md` | **não existe** (`docs/` nem existe ainda) | W18 deve criar |
| `src/services/authService.ts` | OAuth atual: `Linking.createURL('auth/callback')` + `WebBrowser.openAuthSessionAsync` + `exchangeCodeForSession` (PKCE) / tokens em hash | W17 não deve quebrar esse fluxo |
| `src/components/ProfileView.tsx` | já usa `ImagePicker.requestMediaLibraryPermissionsAsync()` + `launchImageLibraryAsync` (avatar) | W16 deve cobrir a permissão nativa dessa tela; câmera, se usada, idem |

---

## 1. W16 — `app.json`, `eas.json` e pacotes (`expo install`)

### 1.1 Plugins (`app.json.expo.plugins`)
- [ ] `[BLOQUEANTE]` `expo-image-picker` presente em `plugins`, como string ou tupla
      `["expo-image-picker", { ... }]`, com `photosPermission` em **PT-BR** (Seção 6).
- [ ] `[BLOQUEANTE]` `expo-apple-authentication` presente em `plugins`.
- [ ] `[BLOQUEANTE]` Plugins existentes preservados sem alteração de config:
      `expo-router`, `expo-splash-screen` (image/resizeMode/backgroundColor),
      `expo-image`, `expo-video`.
- [ ] `[MÉDIO]` Nenhuma pasta `ios/` ou `android/` criada/editada à mão (projeto CNG);
      comportamento nativo só via `app.json`/plugins. Se existirem, conferir que foram
      geradas por prebuild/EAS e não editadas.

### 1.2 iOS (`app.json.expo.ios`)
- [ ] `[BLOQUEANTE]` `ios.usesAppleSignIn: true` (par do plugin `expo-apple-authentication`;
      sem os dois, o entitlement não é gerado).
- [ ] `[ALTO]` `ios.supportsTablet` mantido `true` (baseline) **ou** alterado com
      justificativa explícita em W18 + layout testado em iPad (Seção 8).
- [ ] `[BLOQUEANTE]` `bundleIdentifier: "com.ksocial.app"` inalterado.
- [ ] `[ALTO]` Em build/prebuild gerado: `Info.plist` contém `NSPhotoLibraryUsageDescription`
      (e `NSCameraUsageDescription` se câmera for usada) em PT-BR e o entitlement
      `com.apple.developer.applesignin` está presente. Evidência: artefato de build ou
      saída de `npx expo config`/prebuild em pasta temporária — **não** commitar `ios/` à mão.

### 1.3 Android (`app.json.expo.android`)
- [ ] `[BLOQUEANTE]` `package: "com.ksocial.app"` inalterado; `adaptiveIcon` e
      `predictiveBackGestureEnabled: false` preservados.
- [ ] `[ALTO]` `android.googleServicesFile` **ausente** com justificativa documentada
      (fluxo OAuth via navegador não exige), **ou** presente apontando para arquivo
      existente e coerente (Seção 4). Ausência/presença sem justificativa = reprova.

### 1.4 `eas.json` (profiles `development`/`preview`/`production` sob `build`)
- [ ] `[BLOQUEANTE]` Arquivo existe, JSON válido, com os três profiles nomeados exatamente
      `development`, `preview`, `production` (nomes que W18 deve citar ipsis litteris).
- [ ] `[BLOQUEANTE]` `development`: `developmentClient: true` e `distribution: "internal"`
      (build instalável em aparelho para testar features nativas — Seção 2).
- [ ] `[ALTO]` `preview`: instalável em aparelho real (`distribution: "internal"`, buildType
      Android `apk` se aplicável) sem development client.
- [ ] `[ALTO]` `production`: sem `developmentClient`; `autoIncrement` e/ou canal de
      `updates` definidos de forma coerente; `submit.production` presente **ou** ausência
      justificada em W18 (build-only nesta etapa).
- [ ] `[MÉDIO]` `cli.version` (se presente) compatível com `eas-cli@latest`; nenhum segredo,
      `.p8`, senha ou token no arquivo.
- [ ] `[ALTO]` Conferência sem login quando possível: `npx expo config --platform ios --json`
      e `--platform android` resolvem sem erro (Seções 9). Se `eas-cli` exigir login,
      registrar "não executado por falta de sessão" em vez de aprovar por inspeção visual.

### 1.5 Pacotes instalados via `expo install`
- [ ] `[BLOQUEANTE]` `expo-apple-authentication` em `package.json` em versão SDK 58
      (resolvida pelo Expo, ex. `~58.0.3`) — **não** versão `latest` solta/manual.
- [ ] `[ALTO]` `expo-image-picker` permanece `~58.0.10`; nenhum pacote foi instalado com
      `npm install`/`yarn add`/`bun add` em versão incompatível. Uso correto:
      `npx expo install <pacote>` (repositório usa `package-lock.json`, sem `bun.lock`).
- [ ] `[ALTO]` `package-lock.json` atualizado em conjunto; sem upgrade/downgrade em massa
      de pacotes alheios à tarefa (diff do `package.json` restrito ao escopo).
- [ ] `[MÉDIO]` Se W17 usar `expo-crypto` (nonce/hash), ele também consta em `package.json`
      via `expo install` na versão do SDK 58 — ausência reprova o item 2.2.
- [ ] `[BLOQUEANTE]` `npx expo install --check` sem incompatibilidades (Seção 9).

---

## 2. W17 — Novo `src/services/appleAuthNative.ts` (Sign in with Apple nativo)

### 2.1 Guarda de plataforma e disponibilidade
- [ ] `[BLOQUEANTE]` Em `Platform.OS !== 'ios'` a função **não** chama API nativa Apple nem
      quebra no Android/Web (retorno definido: `null` ou fallback demo/documentado).
- [ ] `[BLOQUEANTE]` Antes de `signInAsync`, verifica `AppleAuthentication.isAvailableAsync()`
      e trata `false` com erro tratado em PT-BR (nunca crash `undefined is not a function`).
- [ ] `[ALTO]` Scopes solicitados limitados a `FULL_NAME` e `EMAIL`.

### 2.2 Nonce SHA-256 (ponto crítico de segurança)
- [ ] `[BLOQUEANTE]` Nonce bruto gerado com fonte criptográfica segura
      (`expo-crypto`: `getRandomBytesAsync`/`randomUUID` ou equivalente do SDK 58).
      `Math.random`, `Date.now` ou string fixa **reprovam**.
- [ ] `[BLOQUEANTE]` Fluxo correto: envia ao Apple o **hash SHA-256** do nonce
      (`hashedNonce`, via `expo-crypto` `digestStringAsync(CryptoDigestAlgorithm.SHA256, …)`)
      e envia ao Supabase o **nonce bruto**. Inversão dos dois = `[BLOQUEANTE]`
      ("Invalid nonce" no provedor Apple do Supabase).
- [ ] `[BLOQUEANTE]` Confere o contrato atual do `@supabase/supabase-js` instalado:
      `supabase.auth.signInWithIdToken({ provider: 'apple', token, nonce })`
      (conferir assinatura na doc versionada/tipos do pacote, não de memória).

### 2.3 Troca de token, perfil e erros
- [ ] `[BLOQUEANTE]` `identityToken` ausente/null após `signInAsync` → erro tratado em PT-BR,
      sem chamar o Supabase.
- [ ] `[BLOQUEANTE]` Erro do `signInWithIdToken` propagado via `assertNoError` (ou padrão
      equivalente de `serviceHelpers`) com mensagem PT-BR; sucesso retorna o `Profile`
      por `getCurrentProfile()` (ou contrato equivalente documentado e tipado).
- [ ] `[ALTO]` Nome/e-mail da Apple tratados como opcionais: a Apple só os devolve no
      **primeiro** login. Código não pode depender deles (null-safe) nem sobrescrever
      `display_name`/`username` existentes com vazio em logins seguintes.
- [ ] `[ALTO]` Retorno tipado (sem `any` vazando na API pública do serviço).

### 2.4 Fallback demo
- [ ] `[BLOQUEANTE]` Com `!isSupabaseConfigured`, comportamento idêntico ao padrão de
      `authService.ts`: marca demo (`demoSignedIn`) e retorna
      `demoProfiles[DEMO_CURRENT_USER_ID]`, **sem** chamar Apple nem Supabase.
- [ ] `[ALTO]` Fallback demo nunca é ativável com Supabase configurado (sem sessão fake em produção).

### 2.5 Cancelamento silencioso
- [ ] `[BLOQUEANTE]` Cancelamento pelo usuário (`ERR_CANCELED` do `expo-apple-authentication`)
      retorna `null` **silenciosamente**: sem `throw`, sem alerta/toast, sem `console.error`.
- [ ] `[ALTO]` Demais erros da folha Apple (timeout, falha de rede, indisponível) lançam
      `Error` com mensagem PT-BR amigável, sem vazar token/nonce.

### 2.6 Segurança e integração
- [ ] `[BLOQUEANTE]` Nenhum `console.log` de `identityToken`, `nonce` bruto/hasheado,
      `authorizationCode` ou credencial; nenhum token persistido manualmente
      (AsyncStorage etc.) — sessão é do Supabase.
- [ ] `[ALTO]` Ponto de integração definido e não-regressivo: botão Apple no iOS usa o caminho
      nativo (ou W17 declara explicitamente que a integração na UI é tarefa posterior,
      com o serviço pronto e testável). Android/Web seguem no OAuth atual de `authService`.
- [ ] `[ALTO]` Se o import estático de `expo-apple-authentication` quebrar bundle/Expo Go,
      deve haver guarda/import dinâmico documentado — conferir comportamento no Expo Go (Seção 2.7).

### 2.7 Expo Go vs dev build (W17)
- [ ] `[ALTO]` W18 declara onde o Sign in with Apple nativo funciona: **dev build/
      production** (requer entitlement + `usesAppleSignIn`). No Expo Go, o comportamento
      esperado é degradação graciosa (botão indisponível/fallback documentado), nunca crash.
- [ ] `[BLOQUEANTE]` Teste de aceite do login Apple só vale em **iPhone real com dev build**
      (Seção 8) — simulador/Expo Go não aprovam este item.

---

## 3. Regra da Apple — "Sign in with Apple" obrigatório com login social (Guideline 4.8)

- [ ] `[BLOQUEANTE]` Como o K oferece login social (Google/Facebook em
      `signInWithOAuth`/`SocialAuthSection`), o iOS **precisa** oferecer Sign in with Apple
      como mecanismo equivalente e igualmente proeminente. Esconder o botão Apple atrás
      de fluxo web no iOS nativo = risco de rejeição 4.8.
- [ ] `[ALTO]` Botão Apple no iOS com paridade visual/hierarquia com os demais sociais,
      rotulagem PT-BR localizada ("Continuar com Apple" ou equivalente do sistema),
      sem imitar branding de forma enganosa; respeita escolha "Ocultar meu e-mail" da Apple.
- [ ] `[MÉDIO]` W18 registra a análise 4.8 (por que se aplica ao K) em 2–3 linhas, citando
      Google/Facebook como gatilho — reviewer da App Store não aceita "em breve".

---

## 4. Android — `google-services.json` e fingerprints SHA (Google)

Distinguir os dois fluxos; documentação genérica sem separar = `[ALTO]`:

- [ ] `[BLOQUEANTE]` W18/W16 declaram qual fluxo o K usa:
  **(a)** OAuth Google via `WebBrowser.openAuthSessionAsync` (atual) → **não** exige
  `google-services.json` nem SHA; exige apenas redirect `k://auth/callback` no Supabase.
  **(b)** Google Sign-In nativo/Firebase → exige os itens abaixo.
- [ ] `[BLOQUEANTE]` Se (b): `android.googleServicesFile` em `app.json` aponta para arquivo
  existente, cujo `package_name` é `com.ksocial.app` (conferir o JSON, não só o caminho).
- [ ] `[BLOQUEANTE]` Se (b): fingerprints **SHA-1 e SHA-256** do keystore de **desenvolvimento**
  (EAS) **e** da chave de **upload/produção** (Play Console) registrados no cliente OAuth
  Android do Google Cloud. Obter via credenciais EAS (`eas credentials`) — valores
  documentados em W18 como tabela; nunca inventar fingerprint.
- [ ] `[ALTO]` Se (b): `serverClientId`/web client ID configurado onde o fluxo nativo exige.
  Se (a): justificar a ausência em W18 (ver 1.3) e não criar `google-services.json` decorativo.
- [ ] `[MÉDIO]` Sintoma "developer_error"/10 no Google Sign-In = SHA/client ID divergente;
  W18 traz troubleshooting correspondente apenas se o fluxo (b) for o adotado.

---

## 5. Deep link `k://auth/callback`

- [ ] `[BLOQUEANTE]` `expo.scheme: "k"` preservado; `Linking.createURL('auth/callback')`
      gera `k://auth/callback` em dev build/standalone (no Expo Go gera `exp://…`, o que
      deve estar documentado como limitação do Expo Go, não do app).
- [ ] `[BLOQUEANTE]` `k://auth/callback` consta na allowlist de **Redirect URLs** do Supabase
      Auth (incluir também scheme de preview, se `eas.json` usar scheme distinto — conferir).
- [ ] `[ALTO]` `openAuthSessionAsync(url, redirectTo)` usa exatamente o mesmo `redirectTo`
      retornado ao provedor; retorno trata `?code=` (PKCE → `exchangeCodeForSession`),
      tokens em fragmento (legado) e `error`/`error_description` — sem regredir `authService.ts`.
- [ ] `[ALTO]` Em build gerado: iOS registra o URL scheme `k` no `Info.plist` e o Android
      gera intent-filter para `k://auth/callback` (evidência via artefato/prebuild, Seção 1.2).
- [ ] `[ALTO]` Teste real: deep link frio (app fechado) e quente (app aberto) retornam à
      tela de login concluindo a sessão — Android via `adb shell am start -a android.intent.action.VIEW -d "k://auth/callback"`,
      iOS via dev build. Registrar na Seção 8.
- [ ] `[MÉDIO]` Rota `auth/callback` do Expo Router (se existir) não conflita com a
      interceptação do `openAuthSessionAsync`; scheme curto `k` documentado como risco
      de colisão aceito/monitorado.

---

## 6. Permissões de foto/câmera em PT-BR

- [ ] `[BLOQUEANTE]` `photosPermission` do plugin `expo-image-picker` em PT-BR, específico
      ao uso real (ex.: "O K precisa acessar suas fotos para você escolher uma imagem de
      perfil ou publicação."). String genérica em inglês ("permission to access photos") = reprova.
- [ ] `[BLOQUEANTE]` `cameraPermission` PT-BR **somente se** houver
      `launchCameraAsync`/tirar foto no app; se não houver uso de câmera, declarar
      `cameraPermission: false` (ou ausência justificada) e não solicitar permissão inútil.
- [ ] `[ALTO]` Strings conferidas no artefato gerado: `NSPhotoLibraryUsageDescription`
      (e `NSCameraUsageDescription`, se aplicável) no `Info.plist` do build iOS; permissões
      Android coerentes no manifesto gerado (mídia/dispensáveis conforme Photo Picker).
- [ ] `[ALTO]` Runtime: `requestMediaLibraryPermissionsAsync()` (e `requestCameraPermissionsAsync()`
      se câmera) **antes** de abrir picker/câmera; negação tratada em PT-BR orientando o
      usuário aos Ajustes/Configurações, sem loop de prompt.
- [ ] `[MÉDIO]` Estados `denied`/`canAskAgain: false` (nunca perguntar de novo) e acesso
      limitado de fotos no iOS (`limited`) cobertos; `ProfileView` (avatar) continua
      funcionando e sem regressão de mensagem ("Permita o acesso à galeria…").

---

## 7. W18 — `docs/mobile-android-ios.md` (conteúdo mínimo)

- [ ] `[BLOQUEANTE]` Arquivo existe em `docs/mobile-android-ios.md` e bate com a realidade
      de `app.json`/`eas.json` (nomes de profile, bundle/package, scheme conferidos literalmente).
- [ ] `[BLOQUEANTE]` Tabela **Expo Go vs dev build** por feature (Sign in with Apple, image
      picker, deep link/OAuth), dizendo o que funciona em cada ambiente e onde degradar.
- [ ] `[ALTO]` Passo a passo EAS com comandos da stack do repo (`package-lock.json` → `npx`;
      sem `bunx`): configurar, `build --profile development|preview|production` por
      plataforma, credenciais (`eas credentials`), instalação em aparelho real.
- [ ] `[ALTO]` Pré-requisitos externos sem segredo commitado (placeholders `<…>`):
      Apple Developer (App ID com Sign in with Apple, Services ID, Key ID, chave `.p8`,
      Team ID no Supabase) e Google (clientes OAuth, fingerprints — Seção 4).
- [ ] `[ALTO]` Seção de deep link: allowlist `k://auth/callback` no Supabase e como testar
      (`adb`/dev build iOS), incluindo diferença Expo Go (`exp://`).
- [ ] `[ALTO]` Tabela de permissões PT-BR (foto/câmera: onde aparecem, gatilho, negação).
- [ ] `[MÉDIO]` Troubleshooting dos erros típicos cobertos nesta revisão: `ERR_CANCELED`,
      "Invalid nonce", entitlement Apple ausente, SHA divergente/`developer_error`,
      redirect mismatch no Supabase.
- [ ] `[BLOQUEANTE]` Nenhuma chave `.p8`, senha, `service_role`, token ou fingerprint
      "de exemplo" que pareça real; nenhuma instrução de editar `ios/`/`android/` à mão.

---

## 8. Matriz de teste em aparelhos reais (preencher na revisão)

Emulador/simulador **não** substituem iPhone real para Apple ID nem Android real para
deep link. Cada linha: aparelho · SO · profile/versão do build · resultado · evidência.

| # | Aparelho (mínimo) | Cenários obrigatórios | Critério |
|---|---|---|---|
| 1 | iPhone real, iOS atual | Instalar dev build; login Apple (1ª vez e retorno); cancelar folha Apple; abrir galeria (avatar); negar permissão de fotos | `[BLOQUEANTE]` Apple entra, cancela em silêncio, permissão PT-BR |
| 2 | iPad (pois `supportsTablet: true`) **ou** justificativa de remoção | Cold start; login social; layout portrait sem corte | `[ALTO]` Sem quebra de layout |
| 3 | Android real (Samsung/Xiaomi/Pixel), Android 14+ | Instalar dev/preview; OAuth Google via navegador; deep link `k://auth/callback` frio e quente; picker de fotos | `[BLOQUEANTE]` Retorno do OAuth conclui sessão |
| 4 | Android real, tela menor/resolução distinta | Cold start; login e-mail/senha; logout; temas dark | `[MÉDIO]` Sem overflow/corte |
| 5 | Expo Go (qualquer aparelho) | Abrir app; confirmar degradação graciosa onde dev build é exigido | `[ALTO]` Sem crash; limitação documentada |

- [ ] `[BLOQUEANTE]` Linhas 1 e 3 executadas com evidência (print/vídeo/data/build).
- [ ] `[ALTO]` Logout + re-login (incl. Apple) após teste, sem sessão presa do provedor.

---

## 9. Comandos de verificação do supervisor (não destrutivos)

Executar na raiz do projeto e anexar saídas relevantes ao veredito (Seção 10):

```bash
npx tsc --noEmit
npx expo lint
npx expo-doctor
npx expo install --check
npx expo config --platform ios --json
npx expo config --platform android --json
```

- [ ] `[BLOQUEANTE]` Typecheck e lint sem erros novos; `expo-doctor` sem erros bloqueantes
      de config/plugins (warnings registrados, não ignorados em silêncio).
- [ ] `[MÉDIO]` Não rodar `eas build`/`eas submit` interativo nem `expo prebuild` destrutivo
      sem confirmação — revisão S6 é leitura + comandos não destrutivos.

---

## 10. Veredito (preencher no follow-up de revisão)

| Entrega | Veredito | Bloqueantes abertos | Evidência principal |
|---|---|---|---|
| W16 — `app.json`/`eas.json`/pacotes | ☐ Aprovado ☐ Reprovado | | |
| W17 — `src/services/appleAuthNative.ts` | ☐ Aprovado ☐ Reprovado | | |
| W18 — `docs/mobile-android-ios.md` | ☐ Aprovado ☐ Reprovado | | |
| Aparelhos reais (Seção 8) | ☐ Aprovado ☐ Reprovado ☐ Pendente | | |

**Regra de aprovação:** qualquer item `[BLOQUEANTE]` aberto reprova a entrega
correspondente. `[ALTO]` aberto exige justificativa aceita e registrada aqui.
Correções voltam ao executor — o supervisor não edita código/config.
