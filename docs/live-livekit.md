# Live com vídeo (LiveKit)

A live usa o LiveKit para transmitir vídeo e áudio. No navegador funciona; no app nativo ainda não.

## 1. Criar o projeto LiveKit
1. Crie uma conta em https://cloud.livekit.io (tem plano gratuito) e um projeto.
2. Em *Settings > Keys*, crie uma chave. Anote: **URL** (wss://...), **API Key** e **API Secret**.

## 2. Guardar as chaves no Supabase (nunca no app)
```bash
supabase secrets set LIVEKIT_URL=wss://SEU-PROJETO.livekit.cloud
supabase secrets set LIVEKIT_API_KEY=SUA_API_KEY
supabase secrets set LIVEKIT_API_SECRET=SEU_API_SECRET
supabase functions deploy livekit-token
```

## 3. Banco de dados
Rode `supabase/migrations/020_live_guests.sql` no SQL Editor (já está no arquivo K-tudo-funcionar.sql).

## 4. Instalar e rodar
```bash
npm install
npx expo start --web
```

## Como usar
- Feed > ícone de transmissão > iniciar live. Permita câmera e microfone no navegador.
- O anfitrião vê os botões de microfone, câmera, virar câmera e convidar pessoas.
- Convidado: abre a live na lista de Lives; em até ~8 s passa a transmitir também.
- Limite de 3 convidados no palco.
