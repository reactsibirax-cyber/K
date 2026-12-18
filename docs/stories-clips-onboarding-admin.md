# Ativar Stories, K Clips, perfil e moderação

## Banco de dados

No SQL Editor do Supabase, execute uma vez o arquivo:

    supabase/rollout_story_clips_onboarding_admin_20261218.sql

Ele inclui filtros de Story, curtidas e visualizações, avisos internos de nova publicação/live, perfil inicial com aniversário privado, pedidos de verificação e K Clips com hashtags. As migrations individuais correspondentes continuam em supabase/migrations/011 até 015.

## Definir quem administra

Não há senha administrativa no navegador. O painel /admin só aparece para contas com profiles.is_admin = true, e as operações verificam a função no servidor. Pelo SQL Editor do Supabase, promova a conta proprietária substituindo o e-mail:

    UPDATE public.profiles
    SET is_admin = true
    WHERE id = (
      SELECT id FROM auth.users WHERE email = 'SEU_EMAIL_DE_LOGIN'
    );

Confira que a consulta alterou uma linha e depois entre novamente no K. A senha fixa que foi enviada na conversa não foi incluída no código; como ela apareceu em texto aqui, troque-a se estiver sendo usada em outro lugar.

## Banir ou liberar contas

O painel pede à Edge Function user-moderation para aplicar/remover o bloqueio no Supabase Auth. Publique a função a partir da pasta do projeto (supabase/functions/user-moderation) e confirme no painel do Supabase que ela tem SUPABASE_URL, SUPABASE_ANON_KEY e SUPABASE_SERVICE_ROLE_KEY configuradas como segredos da função. A chave de serviço não deve ter prefixo EXPO_PUBLIC nem ir para o app web.

## Como verificar manualmente

1. Entre com uma conta sem perfil concluído: o K deve pedir @ disponível, nome, aniversário, foto e bio antes de abrir o feed.
2. Abra um Story, curta e envie uma resposta; a resposta deve chegar no Direct com indicação de que veio do Story.
3. Abra um Story da sua conta para consultar os espectadores.
4. Crie um K Clip com #hashtag, encontre-o na aba K Clips e filtre pela hashtag.
5. Envie uma solicitação de selo; depois aprove ou recuse em /admin.
6. Em /admin, teste banir e liberar uma conta de teste após publicar a Edge Function.

As notificações novas ficam na caixa de atividade dentro do K. Alertas push em segundo plano exigem tokens push e serviço de entrega, que ainda não estão configurados.

## Limites de recursos externos

- O botão de live e os avisos internos de live não transmitem áudio/vídeo. O módulo atual grava uma sessão/status e comentários; uma transmissão real precisa de um provedor WebRTC/streaming escolhido e configurado.
- A câmera web precisa de HTTPS e permissão do navegador. Boomerang no navegador só funciona quando MediaRecorder e canvas.captureStream são suportados.
- A busca de catálogo Spotify não foi conectada: a conta ainda não tem Business aprovado. A política do Spotify também restringe sincronizar gravações de áudio com vídeo. Use um catálogo com licença para mídia sincronizada caso essa função seja necessária.
