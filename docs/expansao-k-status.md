# Expansão K — implementação e rollout

## Integrado no app

- Configurações da conta: abre a edição de perfil já existente, altera senha pelo Supabase Auth, gerencia Amigos Próximos e encerra a sessão.
- Publicações próprias: editar legenda/localização e excluir com confirmação. Publicações novas não oferecem audiência Amigos Próximos; a lista fica restrita a Stories.
- Perfil de outra conta: ações de bloquear, denunciar e adicionar aos Amigos Próximos aparecem quando os follows são recíprocos. O Supabase valida a reciprocidade, bloqueios e denúncias por RPC/RLS.
- Stories: no celular, a tela de criação solicita permissão e abre a câmera; mantém seleção da galeria quando não há permissão, além de foto, vídeo, grade, stickers em camadas, menção ligada ao perfil, link oficial Spotify e tintas visuais leves. Novos Stories de Amigos Próximos usam bucket privado e URL assinada de curta duração após a leitura autorizada.
- K Social: composer para publicações de texto, threads, citações e enquetes; o feed mostra contexto, voto próprio e ação de repost. Votos não revelam dados de outros votantes.
- K Radar: interesses e descoberta por opt-in, desligados por padrão; recomendações só incluem perfis que optaram por aparecer.
- Communities: catálogo, criação, entrada pública/pedido privado, análise de pedidos, gestão de membros/moderadores e banimentos, com autorização efetiva no backend.

## Migrations Supabase

Arquivos locais, nesta ordem: `001_initial_k.sql`, `002_notifications.sql`, `003_k_expansion.sql`, `004_security_hardening.sql`, `005_radar_communities.sql`, `006_private_close_friend_story_media.sql`, `007_story_overlays_and_filters.sql`, `008_social_poll_vote_range.sql`.

As migrations não foram executadas no projeto Supabase remoto e não foram testadas em um banco descartável. Antes de aplicar, confira o histórico de migrations e o schema existente. A 004 reseta preferências antigas do Radar para opt-out porque não há consentimento auditável. Não aplique arquivos já registrados de novo.

Após a tentativa de execução no projeto de produção, a consulta de verificação mostrou as tabelas base `profiles`, `posts` e `stories`, mas as tabelas de expansão como `subscriptions`, `polls`, `communities` e `radar_preferences` estão ausentes. A 003 tinha referências inválidas `NEW.<tabela>.<coluna>` nas policies de `post_threads`, `polls` e `story_media`; elas foram corrigidas localmente. A primeira tentativa do bundle transacional parou em `can_post_to_community` por um parêntese ausente; a função foi corrigida e as quatro funções auxiliares de Communities foram verificadas quanto ao balanceamento dos parênteses. O arquivo atualizado é `supabase/rollout_k_expansion_20261218.sql`. O SQL Editor não registra os nomes individuais na tabela de histórico interna do Supabase; o controle formal deve ser feito pelo fluxo de migrations/CLI, não por inserção manual.

### Atenção: Stories antigos

Stories de Amigos Próximos enviados antes da migration 006 continuam no bucket público e os links antigos continuam acessíveis. Para fechar essa exposição, é necessário copiar os objetos com uma tarefa segura de servidor, gravar `media_path`, limpar `media_url` e excluir os objetos públicos antigos. Essa migração de objetos ainda não foi feita. Links assinados novos valem 180 segundos e podem ser compartilhados até expirarem.

## Pendências de escopo e dependências

- Proximidade no Radar continua indisponível. Nenhuma localização exata é coletada ou exibida; falta definir consentimento bilateral e região grosseira sem reidentificação.
- Stories ainda não têm Boomerang real, efeitos faciais, filtros de pixels, música embutida, menções com notificações, geolocalização aproximada nem composição completa/arrastável de stickers. Spotify só abre links oficiais; não há áudio, catálogo ou playback.
- Assuntos em alta precisam de regra e agregação de backend definidas; não há ranking inventado.
- K Plus/Studio, carteira, recargas, assinatura de perfis e painel global de moderação ainda não estão prontos para uso real. A autenticação de contas usa Supabase Auth; a confirmação de assinatura precisa vir de backend confiável.
- O preço de K Plus será definido pelo K e cada criador define o preço do próprio perfil, conforme combinado. A integração de pagamento aguarda a documentação técnica acessível do Paradise Pags que confirme BRL/PIX, endpoints, autenticação, recorrência, assinatura/idempotência de webhooks e liquidação. A URL enviada não pôde ser aberta neste ambiente. Ainda faltam também termos de comissão/saque para criadores. A chave enviada na conversa não foi usada nem armazenada; ela deve ser revogada antes de gerar outra. Segredos novos ficam só em Supabase Edge Function Secrets, nunca no app.

## Configuração e validação

- O projeto local tem URL e chave pública Supabase configuradas no `.env` (valores não são mostrados neste documento). Isso confirma a detecção de configuração, não a conectividade ou o estado do banco remoto.
- Verificações locais após integração: `npx tsc --noEmit` passou; lint direcionado aos arquivos novos passou (Story Viewer legado continua com 7 erros de regra React refs); `npx expo export --platform web` passou e gerou `dist/`.
- O lint completo ainda registra erros preexistentes em arquivos não relacionados (incluindo refs de animação do Story Viewer/PostCard e efeitos React em telas existentes). Não há script `test` no `package.json`.
- Não declare pagamento ou migration remota como testados até executar em ambiente Supabase/Paradise Pay de sandbox.
