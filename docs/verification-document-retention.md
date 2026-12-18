# Documentos de verificação manual

O bucket `verification-documents` é privado, limita imagens a 8 MB e não oferece URL pública. A linha do pedido guarda apenas o caminho interno. A revisão deve ser feita por uma pessoa administradora, sem OCR, reconhecimento facial ou decisão automática.

## Publicação e agendamento

1. Aplique `017_private_verification_documents.sql` depois das migrations anteriores.
2. Defina `K_VERIFICATION_CLEANUP_TOKEN` como um segredo longo e aleatório no ambiente das Edge Functions. Não reutilize a chave do Supabase. Rotacione esse token se ele for exposto.
3. Publique a Edge Function `verification-document-cleanup` usando `supabase/config.toml`. A configuração desativa a validação JWT do gateway somente nessa função; o próprio handler exige o token dedicado em `Authorization: Bearer …`. A service role fica apenas no ambiente gerenciado da função.
4. Habilite `pg_cron` e `pg_net` no Supabase. Guarde no Vault o URL do projeto, uma chave pública `anon`/publishable e o token dedicado. Agende `POST /functions/v1/verification-document-cleanup` a cada 5 minutos; envie o token dedicado em `Authorization` e a chave pública em `apikey`. Não coloque a service role no SQL de agendamento, no app nem em arquivos versionados.
5. Confira as execuções e respostas do Cron. A função percorre todos os pedidos em páginas ordenadas por ID; cada execução pode processar mais de 500 pedidos. Ela apaga objetos já analisados e pedidos pendentes vencidos em 29 dias, usando a Storage API. Se um objeto já tiver sido removido pela tela administrativa, confirma a ausência no Storage antes de limpar o caminho no banco.

O Supabase documenta este fluxo com [pg_cron, pg_net e Vault](https://supabase.com/docs/guides/functions/schedule-functions). A chamada via `pg_net` mantém dados da requisição na fila até o envio; por isso, use o token dedicado de curta finalidade no Cron, não a service role. Veja também [controle de acesso do Storage](https://supabase.com/docs/guides/storage/security/access-control).

## Após a decisão administrativa

O painel deve criar um signed URL curto somente para um admin autorizado, exibir a imagem para revisão manual, chamar `admin_review_verification`, remover o objeto com `supabase.storage.from('verification-documents').remove([documentPath])` e então chamar `admin_clear_verification_document`. Se a remoção falhar, não limpe o caminho registrado: o job tentará novamente. O Cron é a retaguarda para falhas transitórias.

Não registre signed URLs, caminhos, imagens, documentos nem conteúdo do pedido nos logs.

## Ativação em produção

A expiração automática depende de publicar a função, definir o token e ativar o Cron. Antes de aceitar documentos em produção, teste acesso cruzado entre duas contas, expiração do signed URL, remoção após análise e histórico do Cron. O formulário atualmente exige uma imagem para enviar o pedido; explique finalidade, quem pode acessá-la e prazo de exclusão antes de habilitar o fluxo, especialmente por o serviço poder atender adolescentes.
