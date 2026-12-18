# K — 20 frentes e gates de revisão

O ambiente desta execução permite até quatro agentes simultâneos, insuficientes para os 20 especialistas, 20 revisores e duas funções de direção solicitadas. Nenhum subagente foi criado. Este plano registra as 20 frentes, o gate independente de cada uma e a integração final, sem atribuir execução fictícia.

Cada frente tem um responsável técnico e um revisor designado como papéis de trabalho. O revisor só aprova a frente depois de conferir o critério abaixo. A coordenação geral acompanha dependências; a integração final consolida código, documentação e validações.

| # | Frente | Gate do revisor | Estado nesta entrega |
|---|---|---|---|
| 1 | Marca e símbolo K | Conferir símbolo isolado, sem wordmark, sobre o fundo escuro | Feito: K prateado em SVG, sem placa |
| 2 | Dashboard e feed | Confirmar cabeçalho preservado, atualização e paginação | Feito: dashboard preservado; acesso à atividade adicionado |
| 3 | Autenticação | Conferir e-mail, Google, Meta, SMS e Apple, callbacks e configuração externa | Auditado; credenciais dos provedores ainda dependem do painel Supabase |
| 4 | Banco de dados | Revisar integridade, índices, RLS e gatilhos da migration 002 | Implementado; requer aplicação no Supabase do usuário |
| 5 | Feed | Revisar paginação, estados vazios, curtidas e comentários | Código existente preservado; typecheck e export web aprovados |
| 6 | Publicações | Conferir criação, mídia, validação e tratamento de falhas | Auditoria da implementação existente; sem alteração nesta frente |
| 7 | Stories | Conferir criação, expiração, visualização e audiência | Auditoria da implementação existente; sem alteração nesta frente |
| 8 | Vídeos curtos / Reels | Confirmar rota de vídeo vertical, reprodução e publicação | Não há pilar Reels independente no projeto atual |
| 9 | Curtidas e comentários | Conferir atualização otimista, persistência e políticas | Recursos existentes preservados; notificação de nova interação adicionada |
| 10 | Perfis | Conferir edição, avatar, estatísticas e navegação | Auditoria da implementação existente; sem alteração nesta frente |
| 11 | Seguidores | Conferir seguir/deixar de seguir, bloqueio e consistência | Recursos existentes preservados; novo seguidor gera atividade |
| 12 | Mensagens | Conferir conversas, envio e leitura | Recurso existente preservado; nova mensagem gera atividade |
| 13 | Notificações | Conferir lista, estado lido/não lido, RLS e gatilhos | Implementado para curtidas, comentários, seguidores e mensagens |
| 14 | Pesquisa e exploração | Conferir busca, sugestões e navegação de resultados | Auditoria da implementação existente; sem alteração nesta frente |
| 15 | Lives | Conferir iniciar, comentar, encerrar e estados vazios | Auditoria da implementação existente; sem alteração nesta frente |
| 16 | Upload de mídia | Conferir seleção, tipos aceitos, armazenamento e políticas | Auditoria da implementação existente; sem alteração nesta frente |
| 17 | Privacidade e segurança | Revisar RLS, acesso ao conteúdo e proteção das credenciais | RLS da nova tabela revisada; `.env` preservado e não lido |
| 18 | Configurações | Conferir preferências, conta e saída | Sem alteração; confirmar se a tela é necessária numa próxima etapa |
| 19 | Desempenho e responsividade | Revisar listas, imagens, layouts e telas estreitas | Export web aprovado; revisão manual em dispositivo não realizada |
| 20 | Testes e integração | Executar typecheck, lint direcionado e export web | Typecheck, lint direcionado e export aprovados; lint amplo ainda aponta erros preexistentes |

## Integração final

- Manter o Expo Router e a estrutura React Native/TypeScript/Supabase existentes.
- Preservar o `.env` e `node_modules` no destino do usuário.
- Aplicar `supabase/migrations/002_notifications.sql` após a migration inicial antes de usar as notificações com backend real.
- Revalidar TypeScript e export web após integrar alterações.
- Fazer revisão geral dos gates 1, 2, 4, 13 e 20, que foram alterados nesta entrega.

## Limites desta execução

- A integração não altera credenciais nem configura provedores externos. Google, Meta, Apple e SMS ainda precisam de credenciais e URLs permitidas no Supabase.
- O preview local não ficou acessível pelo navegador embutido; nenhuma captura de tela do app foi registrada.
- Não foi aplicada migration ao projeto remoto do Supabase.
