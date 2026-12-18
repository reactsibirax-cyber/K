# K — Mobile nativo (Android/iOS): Expo Go, Development Build, EAS, OAuth e deep links

> Documento operacional (somente documentação). Nenhum código ou configuração foi alterado por este documento.
> Base atual do projeto (conferida em `app.json` e `package.json`): Expo `~58.1.4`, React Native `0.88.2`, React `19.3.0`, `@supabase/supabase-js ^2.120.1`, `slug: "k-social"`, `scheme: "k"`, `version: "1.0.0"`, iOS `bundleIdentifier: "com.ksocial.app"`, Android `package: "com.ksocial.app"`, plataformas `ios`/`android`/`web`. Plugins atuais no `app.json`: `expo-router`, `expo-splash-screen`, `expo-image`, `expo-video`. **Ainda não constam**: `expo-dev-client`, `expo-apple-authentication`, biblioteca nativa de Google Sign-In, `eas.json`, `google-services.json` e `GoogleService-Info.plist`.

## 1. Expo Go vs Development Build

|  | Expo Go | Development Build (dev build) |
| --- | --- | --- |
| O que é | App pronto da Expo, com um conjunto **fixo** de módulos nativos embutidos. Seu JS roda dentro dele. | Binário do próprio K (`com.ksocial.app`), compilado com `expo-dev-client`, conectado ao Metro via `npx expo start`. |
| Módulos nativos | Somente os que a Expo embutiu naquela versão do Expo Go. Não inclui módulos arbitrários, SDKs de terceiros nem código nativo customizado. | Inclui **todos** os módulos nativos instalados no projeto e as config plugins do `app.json`. |
| Identidade do app | O bundle/package é o do Expo Go (`host.exp.exponent`), não `com.ksocial.app`. | `com.ksocial.app` em Android e iOS — a mesma identidade de produção. |
| URL scheme / deep link | Suporte a links de entrada é limitado; o scheme efetivo é o do Expo Go, não `k://`. | `k://` (scheme do `app.json`) funciona como em produção — essencial para testar callback de OAuth. |
| Uso recomendado | Protótipo rápido de UI/JS sem módulos novos. | Tudo que toca nativo, OAuth, permissões, câmera/fotos em fluxo real e qualquer coisa que vá para a loja. |

### Por que módulos como Google Sign-In nativo exigem dev build

Bibliotecas de Google Sign-In nativo (ex.: `@react-native-google-signin/google-signin`, `react-native-nitro-google-signin`) injetam código Kotlin/Swift e exigem config plugin: elas **não funcionam no Expo Go** — é obrigatória uma dev build. O mesmo vale para qualquer módulo cuja parte nativa não esteja no conjunto embutido do Expo Go, ou que precise de capability/identifier do próprio app (ver Apple abaixo).

**Precisão sobre `expo-apple-authentication` no SDK 58:** a página do SDK 58 lista esse módulo como incluído no Expo Go (iOS). Mesmo assim, o teste no Expo Go **não valida o fluxo real**: lá os identifiers/valores recebidos são os do Expo Go, não os de `com.ksocial.app`. Number, `aud` do `identityToken` e a capability têm de ser validados na dev build com o bundle final — e, para publicar, o plugin + `ios.usesAppleSignIn` no `app.json` são necessários de qualquer forma. A biblioteca também **não está instalada no projeto hoje**.

### Quando rebuild é necessário

Não é preciso rebuildar a cada mudança de JS/TS. Rebuild (nova dev build) é necessário ao: instalar/atualizar biblioteca com código nativo; mudar o `app.json` (scheme, plugins, permissões, bundle/`package`); mudar capabilities do iOS; ou atualizar o SDK do Expo. Nessas horas, após `npx expo prebuild --clean` (se houver diretórios nativos gerados), gere uma nova dev build (seção 2). Regra do projeto: não editar `ios/`/`android/` gerados à mão (CNG) — configurar via `app.json`/plugins.

Pré-requisito atual: instalar o dev client com `npx expo install expo-dev-client` (fora do escopo deste documento). Sem ele, `npx expo start` continua mirando o Expo Go.

## 2. Comandos EAS (Expo Build / Expo Submit)

Os comandos são os mesmos; usa-se `eas …` com o EAS CLI logado (`eas login`). Como alternativa sem instalação global: `npx eas-cli@latest …` (ou `bunx eas-cli …` em projeto Bun). O primeiro `eas build` sem `eas.json` pergunta se deve criar um com profiles `development`/`production` — hoje o projeto **não tem** `eas.json`.

### Development build (testar no aparelho)

```bash
npx eas-cli@latest login

# Android (dev build)
npx eas-cli@latest build --platform android --profile development

# iOS em iPhone físico (exige conta Apple Developer paga — ver seção 4)
npx eas-cli@latest build --platform ios --profile development

# iOS Simulator: requer profile separado com "ios": { "simulator": true } no eas.json
# (build de simulator não instala em iPhone físico e vice-versa)

# as duas plataformas de uma vez
npx eas-cli@latest build --platform all --profile development
```

Depois de instalar a dev build no aparelho, rode `npx expo start` na raiz: com `expo-dev-client` presente, a tela do app K (launcher do dev client) conecta ao Metro — e `k://auth/callback` passa a ser testável de verdade. Alternativa local equivalente (exige Android Studio/Xcode no Mac): `npx expo run:android` / `npx expo run:ios --device`.

### Build de loja e envio (`eas submit`)

```bash
# Builds de produção: Android gera .aab; iOS gera .ipa assinado
npx eas-cli@latest build --platform android --profile production
npx eas-cli@latest build --platform ios --profile production
npx eas-cli@latest build --platform all --profile production

# Enviar a build de produção mais recente para a loja
npx eas-cli@latest submit --platform android
npx eas-cli@latest submit --platform ios

# Ou enviar um binário local já assinado
npx eas-cli@latest submit --platform android --path ./app.aab
npx eas-cli@latest submit --platform ios --path ./app.ipa
```

Notas:

- `eas submit` só **sobe o binário**: Android vai para a track escolhida no Play Console (app novo começa na internal testing); iOS vai ao App Store Connect e aparece no **TestFlight** após processamento — não publica sozinho na App Store (é preciso completar metadados e enviar para App Review).
- Cada novo envio exige `android.versionCode`/`ios.buildNumber` inéditos (ou `autoIncrement` via version source remota no `eas.json`).
- Android exige conta Google Play Developer (taxa única); iOS exige Apple Developer Program pago.
- Build de produção **não** se instala direto no aparelho (exceção: profile Android com `buildType: "apk"`, para testes internos). Para testar o binário final, distribuir via Play Internal Testing / TestFlight.

## 3. Android

### `google-services.json`

- Fica na **raiz do projeto** e é referenciado no `app.json` (configuração futura, ainda ausente hoje):

```json
{ "expo": { "android": { "package": "com.ksocial.app", "googleServicesFile": "./google-services.json" } } }
```

- É gerado no Firebase/Google Cloud para o app Android `com.ksocial.app`. Pode ir para o repositório (o arquivo não contém segredo por si só) ou ser entregue ao EAS Build como secret file/secrets — em nenhum caso commitar **chaves de conta de serviço** do Google.
- Sem uma biblioteca de Google nativo/Firebase instalada, o arquivo sozinho não faz nada: quem o consome é o plugin da biblioteca escolhida (instalação futura).

### SHA-1/SHA-256 do keystore do EAS → Google Cloud (OAuth do Google)

1. Gere o keystore com o EAS (ao primeiro `eas build` interativo, escolha gerar novo keystore; ele fica guardado nos servidores da Expo).
2. Obtenha as impressões digitais:

```bash
npx eas-cli@latest credentials -p android
# fluxo interativo: Android Keystore → copie/veja SHA-1 e SHA-256 exibidos
```

3. No Google Cloud Console → **APIs e serviços → Credenciais → ID de cliente OAuth → Android**: cadastre pacote `com.ksocial.app` + SHA-1 (e SHA-256, quando solicitado). É esse par (package + SHA-1) que o Google usa para validar o app no fluxo nativo.
4. **Produção tem duas assinaturas**: a de *upload* (keystore do EAS) e a de *app signing* da Play (App Signing by Google Play). Depois do primeiro upload à Play, copie também o SHA-1/SHA-256 de **App signing key certificate** em Play Console → Release → Setup → App integrity → e cadastre no mesmo cliente OAuth. Sem isso, o Google Sign-In tende a falhar só na versão publicada.

Observação Supabase: o SHA importa para o fluxo **nativo** (biblioteca Google devolve `idToken`; o app chama `supabase.auth.signInWithIdToken({ provider: 'google', token })`, e o `aud` esperado é o **Web Client ID** configurado como `serverClientId`/no provider Google do Supabase). Para o fluxo web (`signInWithOAuth` no browser), quem valida é o redirect/client web — não confundir os dois cadastros.

### Permissões de foto (Android 13+)

- No Android 13 (API 33)+ a permissão granular de imagens é `READ_MEDIA_IMAGES` (e `READ_MEDIA_VIDEO` para vídeos); no Android 14+ o usuário pode conceder acesso parcial (`READ_MEDIA_VISUAL_USER_SELECTED`). O `expo-image-picker` (já em `~58.0.10` no `package.json`, mas **sem entrada de plugin no `app.json` atual**) pede a permissão via `ImagePicker.requestMediaLibraryPermissionsAsync()` / hook `useMediaLibraryPermissions()` e ela aparece na UI do sistema. Para abrir a galeria com o Photo Picker do sistema nem sempre é preciso amplo acesso prévio — ainda assim, peça permissão antes de `launchImageLibraryAsync` para o fluxo ser previsível (principalmente com vídeo/`allowsEditing: false` no iOS, e para câmeras em stories/live).
- Textos de permissão devem ser configurados no plugin (ainda não feito hoje):

```json
[
  "expo-image-picker",
  {
    "photosPermission": "O K acessa suas fotos para você publicar posts e stories.",
    "cameraPermission": "O K usa a câmera para você tirar fotos e gravar stories/live.",
    "microphonePermission": "O K usa o microfone para gravar vídeos, stories e lives com áudio."
  }
]
```

- Por padrão o plugin adiciona `RECORD_AUDIO` no Android (necessário se stories/live gravarem áudio); para bloquear, `microphonePermission: false`. No `app.json` atual **não há** bloco `android.permissions` customizado — permissões entram pelo merge dos manifestos dos plugins no prebuild.

## 4. iOS

### Conta paga e capability

- **Apple Developer Program pago** é obrigatório para: dev build em iPhone via EAS, TestFlight e App Store (assinatura/distribuição). Exceção: dev build local via Xcode num Mac com provisioning gratuito não exige a conta, mas não serve para distribuição.
- Web/iPhone físico: no simulador o Sign in with Apple é limitado — valide em iPhone físico.
- Capability **Sign in with Apple** no App ID `com.ksocial.app` (configuração futura, ainda ausente): `ios.usesAppleSignIn: true` e/ou o plugin `expo-apple-authentication` (`npx expo install expo-apple-authentication`, fora do escopo atual). Com CNG, o entitlement `com.apple.developer.applesignin = Default` é gerado pelo plugin/prebuild — não editar `ios/` à mão.

### Service ID (web) vs App ID (nativo) — não misturar

|  | Web (`signInWithOAuth`) | Nativo (dev build/loja) |
| --- | --- | --- |
| Identifier Apple | **Service ID** (ex.: `com.ksocial.app.web`) criado em developer.apple.com → Identifiers, com Sign in with Apple ligado, domínios e Return URLs do Supabase | **App ID** = bundle `com.ksocial.app`, com a capability Sign in with Apple |
| Credencial | Chave `.p8` + Key ID + Team ID cadastrados no provider Apple do Supabase | `expo-apple-authentication` → `credential.identityToken` (JWT) |
| `aud` do token | o Service ID | o bundle ID (`com.ksocial.app`) |

Fluxo nativo com Supabase:

```ts
const credential = await AppleAuthentication.signInAsync({
  requestedScopes: [
    AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
    AppleAuthentication.AppleAuthenticationScope.EMAIL,
  ],
});
if (credential.identityToken) {
  await supabase.auth.signInWithIdToken({ provider: 'apple', token: credential.identityToken });
}
```

Detalhes: nome/e-mail só vêm **na primeira** autenticação (persistir no cadastro do usuário); e-mail oculto (`@privaterelay.appleid.com`) é normal quando o usuário escolhe ocultar. Se usar `nonce`, envie-o também ao Supabase conforme a doc do provider.

### `GoogleService-Info.plist`

Só se o K usar Google nativo/Firebase no iOS (ex.: Google Sign-In nativo via Firebase). O arquivo vai para a **raiz do projeto** e é referenciado no `app.json` futuro (`"ios": { "googleServicesFile": "./GoogleService-Info.plist" }`), sendo copiado pelo plugin no prebuild; build na nuvem precisa do arquivo acessível (repo ou secret file do EAS). Fluxos manuais sem Firebase usam o reversed client id como URL scheme — seguir a doc da biblioteca escolhida.

### Privacidade/permissões no Info.plist

Com CNG, as chaves são inseridas pelos plugins — não editar `ios/Info.plist` gerado. Para câmera/galeria/microfone (stories/live), textos via plugin do `expo-image-picker` (ver seção 3, mesmo bloco): geram `NSPhotoLibraryUsageDescription`, `NSCameraUsageDescription` e `NSMicrophoneUsageDescription`. Sem a chave, o iOS **termina o app** ao pedir o recurso. Além disso, declarar no App Store Connect (App Privacy) fotos/câmera/microfone e dados de conta coletados; `supportsTablet: true` no `app.json` atual implica testar em iPad antes de submeter.

## 5. Deep links

### Scheme customizado (desde já)

O `app.json` atual já declara `"scheme": "k"`, logo o retorno de OAuth no app é:

```
k://auth/callback
```

Cadastrar **todas** as URLs na allowlist de Redirect URLs do Supabase (Auth → URL Configuration), por exemplo:

- `k://auth/callback` (Android/iOS, dev build e loja)
- `http://localhost:8081/auth/callback` (web em dev)
- `https://SEU-DOMINIO/auth/callback` (web em produção e universal links, quando o domínio existir)

A rota `/auth/callback` do Expo Router é quem recebe a sessão (tokens no fragment/query conforme o fluxo) e limpa a URL. Teste deeplink **somente em dev build** — no Expo Go o suporte a links de entrada é limitado e o scheme é o do Expo Go.

### Universal/App Links (quando houver domínio web)

Pré-requisito: domínio HTTPS sob nosso controle servindo os arquivos de associação. Aí, o mesmo `https://SEU-DOMINIO/auth/callback` abre o app em vez do browser (e cai para o site se o app não estiver instalado):

- **iOS**: no `app.json` futuro, `ios.associatedDomains: ["applinks:SEU-DOMINIO"]`; publicar `https://SEU-DOMINIO/.well-known/apple-app-site-association` (JSON, sem extensão) com `applinks.apps = []` e `details` contendo `appID: "<TEAMID>.com.ksocial.app"` e `paths: ["/auth/callback"]` (paths conforme a rota real).
- **Android**: no `app.json` futuro, `android.intentFilters` com `autoVerify: true`, `action: VIEW`, `category: BROWSABLE`/`DEFAULT`, `data: { scheme: "https", host: "SEU-DOMINIO", pathPrefix: "/auth/" }`; publicar `https://SEU-DOMINIO/.well-known/assetlinks.json` contendo `package_name: "com.ksocial.app"` e os `sha256_cert_fingerprints` da **upload key (EAS)** e da **app signing key (Play)** — sem os dois, a verificação falha na versão da loja.

## 6. Regra da Apple: botão "Sign in with Apple" é obrigatório

Pela diretriz 4.8 dos App Store Review Guidelines, se o app oferece login com serviços de terceiros (Google, Meta/Facebook) ou por telefone, ele **precisa** oferecer "Sign in with Apple" como opção equivalente, com destaque semelhante ao dos outros botões sociais. Como o K prevê login social (Google/Meta) e por telefone, o botão Apple é obrigatório no iOS (na prática, a Apple reprova sem ele). Diretrizes práticas:

- Usar o botão oficial `AppleAuthentication.AppleAuthenticationButton` (não personalizar cor/raio fora do permitido; altura ≥ 44).
- Não exigir do usuário Apple dados que não são pedidos aos outros provedores; tratar e-mail relay e ausência de nome/e-mail em logins seguintes.
- Exceções oficiais (app existente só com login próprio, apps de e-mail, etc.) não se aplicam ao K.

## 7. Matriz mínima de teste

Pré-condições: dev builds Android/iOS instalados (não Expo Go), contas de teste Google/Apple/Meta/telefone, Supabase com providers e redirect URLs configurados, SHA-1/256 cadastrados (Android), capability Apple ativa (iOS), e permissões ainda não concedidas (primeira execução).

Legenda: ✅ testar · — não se aplica · (web) variante web quando existir.

| Cenário | Web desktop | Web mobile | Android físico (dev build) | iPhone físico (dev build) |
| --- | --- | --- | --- | --- |
| Login Google | ✅ | ✅ | ✅ | ✅ |
| Login Apple | ✅ (Service ID) | ✅ (Service ID) | — | ✅ (nativo, `signInWithIdToken`) |
| Login Meta (Facebook) | ✅ | ✅ | ✅ | ✅ |
| Login por telefone (OTP/SMS) | ✅ | ✅ | ✅ | ✅ |
| Login/cadastro por e-mail (confirmação/magic link) | ✅ | ✅ | ✅ (callback `k://`) | ✅ (callback `k://`) |
| Publicar foto da galeria | ✅ | ✅ | ✅ `READ_MEDIA_IMAGES` | ✅ `NSPhotoLibraryUsageDescription` |
| Foto da câmera (publicar/stories) | ✅ `getUserMedia` | ✅ | ✅ permissão negada/concedida | ✅ permissão negada/concedida |
| Stories (foto/vídeo da galeria e câmera) | ✅ | ✅ | ✅ (áudio/microfone) | ✅ (áudio/microfone) |
| Live (câmera + microfone) | ✅ | ✅ | ✅ | ✅ |
| Deep link de retorno OAuth (`k://auth/callback` / universal link) | ✅ redirect web | ✅ | ✅ | ✅ (e `https://…/auth/callback` quando houver domínio) |
| Sessão persiste após fechar/reabrir + logout | ✅ | ✅ | ✅ | ✅ |

Regras de aprovação: nenhum fluxo pode depender do Expo Go; câmera/live reprovam em simulador por limitação da plataforma (exige aparelho físico); repita a matriz na build de loja via Play Internal Testing/TestFlight antes da submissão, conferindo também a assinatura de app signing (Play) no login Google.

## Pendências (fora do escopo deste documento)

Instalar `expo-dev-client` (e, quando for implementar) `expo-apple-authentication` e a biblioteca de Google nativo; criar `eas.json`; adicionar plugins/permissões e `usesAppleSignIn`/`googleServicesFile` (Android/iOS) no `app.json`; colocar `google-services.json`/`GoogleService-Info.plist` na raiz; cadastrar SHA-1/SHA-256 (upload + app signing) no Google Cloud; criar Service ID + chave `.p8` e a capability no Apple Developer; e cadastrar as redirect URLs no Supabase.

Referências (Expo SDK 58): https://docs.expo.dev/develop/development-builds/introduction.md · https://docs.expo.dev/versions/v58.0.0/sdk/apple-authentication.md · https://docs.expo.dev/versions/v58.0.0/sdk/imagepicker.md · https://docs.expo.dev/guides/google-authentication.md · https://docs.expo.dev/deploy/build-project.md · https://docs.expo.dev/deploy/submit-to-app-stores.md · https://docs.expo.dev/linking/overview.md
