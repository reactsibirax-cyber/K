# K — Rede Social

**K** (`k-social`) é uma rede social estilo Instagram, feita com **Expo / React Native** e voltada principalmente para **web**. Tema escuro: fundo preto (`#09090B`) com acento roxo neon (`#8B5CF6` → `#EC4899`), definido em `src/theme/tokens.ts`.

Inclui feed, stories, lives, directs/chat, criação de posts e stories, amigos próximos e perfil — telas em `app/(tabs)/`, `app/(auth)/` e na raiz de `app/`.

- **Nome:** K (`app.json` → `expo.name`)
- **Slug:** `k-social` · **Scheme:** `k` · **Versão:** `1.0.0`
- **Stack:** Expo `~58.1.4` (SDK 58), expo-router, React 19.3, React Native 0.88.2, react-native-web, Supabase (`@supabase/supabase-js`)
- **Bundle/Android/iOS:** `com.ksocial.app`

---

## Como rodar

### Pré-requisitos

- **Node.js LTS atual** (20 ou superior recomendado) e npm — conferem com o `package-lock.json` do projeto. Não há `bun.lock`, então use **npm**.

### Instalar e iniciar

```bash
npm install
npx expo start --web
```

- Porta padrão do Metro/Expo: **8081** — acesse `http://localhost:8081` (se a porta estiver ocupada, o Expo sugere outra no terminal).
- Alternativa: `npm run web` (script definido no `package.json`).

> **Windows — atenção:** o PowerShell pode bloquear o `npx.ps1` por política de execução (`UnauthorizedAccess` / scripts desabilitados). Nesse caso rode pelo **Prompt de Comando (cmd)**, onde `npx` funciona sem esse bloqueio:
>
> ```bat
> npm install
> npx expo start --web
> ```
>
> Não é necessário alterar a política de execução do PowerShell só para este projeto.

### Comandos úteis

| Comando | Para quê |
|---|---|
| `npx expo start --web` | Dev server web (porta 8081) |
| `npm run web` / `npm start` | Atalhos do `package.json` (`expo start --web` / `expo start`) |
| `npx tsc --noEmit` | Typecheck TypeScript (deve passar sem erros) |
| `npm run lint` | Lint do projeto com ESLint |
| `npx expo export --platform web` | Build web para publicar (gera `dist/`) |

> Typecheck roda direto via `npx tsc`, **não** há script `typecheck` no `package.json`.

---

## Modo Demo (sem backend)

Sem configurar o Supabase, o app roda **100% offline com dados mockados** — ideal para testar a interface na hora:

1. **Não tenha um `.env` válido**: apague/renomeie o arquivo `.env` (ex.: `.env.bak`) **ou** deixe os valores placeholder de `.env.example` (`your-project-id` / `your-anon-key`). A lógica em `src/lib/supabase.ts` (`isSupabaseConfigured`) detecta a ausência/placeholder e ativa o modo demo automaticamente.
2. Suba o app (`npx expo start --web`) e, na tela de login, toque em **"Entrar no Modo Demo"** — o botão fica em `app/(auth)/login.tsx`.
3. Os dados mockados (perfis, posts, stories, conversas, lives) ficam em **`src/services/demoData.ts`** e são usados pelos serviços (`src/services/*Service.ts`) quando o Supabase não está configurado. O cabeçalho do feed exibe o selo "Modo Demo".

Nenhum dado do modo demo é persistido em banco — ele serve só para pré-visualização.

---

## Supabase real

Para usar backend real (auth + banco):

1. Crie um projeto em [supabase.com](https://supabase.com).
2. Copie `.env.example` para `.env` e preencha com as chaves do projeto (**Settings → API** no painel):
   ```env
   EXPO_PUBLIC_SUPABASE_URL=https://your-project-id.supabase.co
   EXPO_PUBLIC_SUPABASE_ANON_KEY=your-anon-key-here
   ```
   > As variáveis `EXPO_PUBLIC_*` são **embutidas no build** pelo Expo. Se trocá-las, reinicie o dev server (e, em produção, rode o export de novo).
3. No painel do Supabase, aplique em ordem somente as migrations ainda não registradas no histórico do seu projeto: `001_initial_k.sql`, `002_notifications.sql`, `003_k_expansion.sql`, `004_security_hardening.sql`, `005_radar_communities.sql`, `006_private_close_friend_story_media.sql`, `007_story_overlays_and_filters.sql` e `008_social_poll_vote_range.sql`. Em banco já existente, inspecione o histórico e o schema antes de aplicar; não reexecute migrations marcadas como concluídas. As migrations 004–008 são incrementais e alteram segurança, Radar, Communities, Stories e enquetes.
4. Reinicie o app — com o `.env` válido, `isSupabaseConfigured` passa a `true` e os serviços deixam de usar o demo. Contas, perfis, publicações, interações e mídia usam o projeto Supabase configurado; o modo demo é apenas uma prévia local sem persistência.

Consulte [o status da expansão K e os passos de rollout](docs/expansao-k-status.md) antes de aplicar migrations ou habilitar recursos pagos.

---

## Login social (configuração no painel Supabase)

O código já suporta e-mail/senha, **Google, Apple (iCloud), Meta/Facebook e Telefone (SMS OTP)** — ver `src/services/authService.ts` (`signInWithOAuth`, `signInWithPhoneOtp`) e `src/components/SocialAuthSection.tsx` (botões na tela de login/cadastro). Falta apenas cadastrar as credenciais de cada provedor. Em todos os casos: painel Supabase → **Authentication → Providers**, habilite o provedor, cole **Client ID / Secret** (e demais campos) e salve.

### URLs de redirecionamento permitidas

Em **Authentication → URL Configuration**:

- **Site URL:** `http://localhost:8081`
- **Redirect URLs** (adicionar todas as que usar):
  - `http://localhost:8081/**`
  - `https://SEU-DOMINIO/**` (domínio de produção)
  - `k://auth/callback` (app iOS/Android — o `scheme` é `k`, ver `app.json`)

### Google

1. **Google Cloud Console** → APIs e serviços credenciais → criar **ID de cliente OAuth (tipo "Aplicativo da Web")**.
2. Em **URIs de redirecionamento autorizadas**, cadastre:
   `https://<seu-projeto>.supabase.co/auth/v1/callback`
3. Copie **Client ID** e **Client Secret** para **Authentication → Providers → Google** no Supabase e habilite.

### Apple / iCloud

Exige **conta paga do Apple Developer Program** e domínio verificado:

1. **Apple Developer** → Certificates, Identifiers & Profiles: crie um **Services ID** (Sign in with Apple para web), uma **Key** com Sign in with Apple (baixa o arquivo **`.p8`** — guarde-o, ele só pode ser baixado uma vez) e registre o **domínio verificado** (o domínio da sua web; para localhost o login com Apple pela web pode não funcionar fora de um domínio válido).
2. No Supabase (**Providers → Apple**), informe: **Client ID** (= Services ID), **Secret Key (conteúdo do `.p8`)**, **Key ID** e **Team ID**.

### Meta / Facebook

1. **Meta for Developers** (`developers.facebook.com`) → criar app → produto **Facebook Login**.
2. Em **Facebook Login → Configurações**, cadastre como **URIs de redirecionamento OAuth válidas**:
   `https://<seu-projeto>.supabase.co/auth/v1/callback`
3. No Supabase (**Providers → Facebook**), cole **App ID** e **App Secret** e habilite.

### Telefone (SMS)

1. No Supabase, **Authentication → Providers → Phone**: habilite e configure um provedor de SMS — **Twilio** (Account SID, Auth Token e número/remetente) é o caminho padrão deste projeto.
2. O app envia o código com `signInWithOtp({ phone })` e confirma com `verifyOtp(..., type: 'sms')` (fluxo já pronto em `authService.ts` / `SocialAuthSection.tsx`). Use número no formato internacional, ex.: `+5511999999999`.

### E-mail/senha (nativo)

1. **Authentication → Providers → Email**: habilite (padrão do Supabase). O cadastro/login já usa `signUp`/`signInWithPassword`.
2. Para testes rápidos, pode-se desativar a confirmação por e-mail em **Authentication → Providers → Email** ("Confirm email") — em produção, mantenha a confirmação ligada.

---

## Estrutura de pastas

```text
app/                        Rotas (Expo Router) — cada arquivo é uma tela
  (auth)/                   login, register
  (tabs)/                   index (feed), directs, create, lives, two
  chat/[id].tsx             conversa individual
  live/[id].tsx             live individual
  create-story.tsx          criar story
  story-viewer.tsx          visualizador de stories
  close-friends.tsx         amigos próximos
  modal.tsx, _layout.tsx    layout raiz / navegação
src/
  components/               PostCard, StoriesBar, ProfileView, CommentsModal,
                            SocialAuthSection, Avatar, KLogo...
  services/                 authService, feedService, chatService, liveService,
                            socialService + demoData (dados mockados)
  context/                  AuthContext (sessão/perfil global)
  lib/                      supabase.ts (cliente + detecção do modo demo)
  theme/                    tokens.ts (cores preto/roxo neon, tipografia, layout)
  types/                    database.ts (tipos das tabelas/perfis)
  utils/                    socialHelpers
supabase/migrations/        001_initial_k.sql, 002_notifications.sql
assets/                     ícone, splash, favicon
```

> Nota: as rotas ficam em **`app/` na raiz** (conforme o `package.json`: `"expo-router/entry"` e o diretório real do projeto), e o código reutilizável em `src/`.

---

## Build web para publicar

```bash
npx expo export --platform web
```

Isso gera a pasta **`dist/`** com HTML/CSS/JS estático (`"output": "single"` no `app.json`). Publique o conteúdo de `dist/` em qualquer host estático (Netlify, Vercel, Cloudflare Pages, S3 etc.).

Importante:

- **Variáveis `EXPO_PUBLIC_*` são embutidas no export**: configure o `.env` **antes** de rodar o export; mudou a chave, exporte de novo.
- Depois de publicar, cadastre o domínio final nas **Redirect URLs** do Supabase (`https://SEU-DOMINIO/**`) e, para o login com Apple, como domínio verificado na Apple.
- Para servir localmente a build: `npx serve dist` (ou qualquer servidor estático) — não é o dev server do Metro.
