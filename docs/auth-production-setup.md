# Configurar entrada com Google e Apple

O cadastro e a entrada no K usam os mesmos botões OAuth: Google ou Apple (Conta Apple/iCloud). O Supabase cria o usuário na primeira autorização e reutiliza a conta nas próximas entradas. O perfil do K é criado pelo gatilho `on_auth_user_created` da migração inicial.

## Supabase

1. Abra **Authentication → URL Configuration**.
2. Defina **Site URL** como `https://corvok.netlify.app`.
3. Em **Redirect URLs**, adicione `https://corvok.netlify.app/auth/callback` e `https://corvok.netlify.app/**`.
4. Em **Authentication → Providers**, ative Google e Apple depois de configurar as credenciais de cada um.
5. Desative **Phone** se não quiser habilitar autenticação por SMS no projeto.

O projeto local envia o navegador de volta para `https://corvok.netlify.app/auth/callback`. A publicação atualizada do site é necessária para o fluxo novo funcionar na versão online.

## Google

1. No Google Cloud Console, crie um OAuth Client do tipo **Web application**.
2. Adicione `https://corvok.netlify.app` como origem JavaScript autorizada.
3. Em URI de redirecionamento autorizado, cole o callback Supabase exibido na configuração do provedor Google. O formato é `https://<project-ref>.supabase.co/auth/v1/callback`.
4. Copie o Client ID e o Client Secret para **Supabase → Authentication → Providers → Google** e salve.

Se o consentimento OAuth estiver em modo de teste, adicione seu e-mail como usuário de teste no Google Cloud Console.

## Apple / iCloud

Para oferecer “Continuar com Apple” pelo navegador, no Apple Developer crie um **App ID** com Sign in with Apple ativado e um **Services ID** associado a ele. No Services ID, cadastre o domínio `corvok.netlify.app` e como Return URL o callback Supabase mostrado no painel do provedor, no formato `https://<project-ref>.supabase.co/auth/v1/callback`. Crie uma chave Sign in with Apple e, no provedor Apple do Supabase, informe o Services ID (Client ID), Team ID, Key ID e o segredo gerado com o arquivo `.p8`. A chave privada deve ficar somente no Apple Developer/Supabase, nunca no app. O segredo Apple expira e precisa ser renovado periodicamente; acompanhe a validade indicada pelo painel. Não use o Client ID do Google. [Passos oficiais da Apple](https://developer.apple.com/help/account/capabilities/configure-sign-in-with-apple-for-the-web/).

## Recuperação de acesso

Como o K não cria senha própria, o usuário recupera o acesso pela conta Google ou Apple. Use a recuperação de conta do respectivo provedor. O K não envia códigos SMS nem e-mails de redefinição de senha.

## Segurança

Nunca coloque Client Secret, chave `service_role` ou outros segredos em `EXPO_PUBLIC_*`, no aplicativo ou no repositório. As credenciais OAuth do provedor são guardadas apenas no painel do Supabase. A URL de retorno do Google/Apple é o callback Supabase; a URL de retorno do Supabase para o app K é uma configuração separada.
