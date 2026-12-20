# Superfã com Pix Recorrente (Paradise)

## 1. Segredos no Supabase (NUNCA no código do app)
Gere um token qualquer para o webhook (ex.: 32+ caracteres aleatórios) e rode:

```bash
supabase secrets set PARADISE_API_KEY=SUA_CHAVE_SECRETA_DA_PARADISE
supabase secrets set PARADISE_WEBHOOK_TOKEN=UM_TOKEN_LONGO_E_ALEATORIO
# opcional (padrão: https://oferta-processamento.org.ua)
supabase secrets set PARADISE_API_BASE=https://oferta-processamento.org.ua
```

## 2. Publicar as funções
```bash
supabase functions deploy superfan-checkout
supabase functions deploy superfan-cancel
supabase functions deploy paradise-webhook --no-verify-jwt
```

## 3. Webhook no painel da Paradise
No portal da Paradise, configure a URL de postback:

```
https://SEU-PROJETO.functions.supabase.co/paradise-webhook?token=O_MESMO_TOKEN_DO_PASSO_1
```

## 4. Banco
Rode o `K-banco-completo.sql` (inclui a migration 027) e instale a nova dependência: `npm install`.

## 5. Primeiro teste
Ative o Superfã no seu perfil (preço mínimo R$ 5,00), assine com outra conta e pague o Pix.
Se o pagamento não ativar a assinatura, veja os logs da função `paradise-webhook` no painel do Supabase:
a ativação só acontece depois que a Paradise confirma a transação pela API.

## Segurança
- A chave secreta só existe no servidor. Se ela já foi colada em alguma conversa, troque-a no painel da Paradise.
- O CPF vai direto para a Paradise e não é salvo no banco.
- Webhook: token na URL + confirmação do status e do valor direto na API da Paradise antes de liberar o acesso.
