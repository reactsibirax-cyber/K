# Revisão de textos e consistência PT-BR — Projeto K (W15)

> **Escopo:** somente revisão documental. Nenhum código foi alterado.
> **Arquivos lidos:** `app/(auth)/login.tsx`, `app/(auth)/register.tsx`,
> `app/(tabs)/index.tsx`, `app/(tabs)/directs.tsx`, `app/(tabs)/lives.tsx` e
> `src/components/SocialAuthSection.tsx`. Para confirmar inconsistências de
> termos entre telas, também foram conferidos `app/(tabs)/_layout.tsx` (abas),
> `app/(tabs)/create.tsx`, `app/create-story.tsx`, `app/chat/[id].tsx` e
> `src/components/ProfileView.tsx` via busca textual.

## Achado principal (divergência em relação ao enunciado)

O enunciado desta tarefa menciona o cabeçalho de `app/(tabs)/directs.tsx` como
"Mensagens", mas **no código atual o cabeçalho exibe "Directs"** (linha 156) —
e a aba também se chama "Directs" (`app/(tabs)/_layout.tsx`, linha 52). Ou seja:
a troca para "Mensagens" ainda **não** foi aplicada no texto visível. É o item
P0 nº 1 da tabela 2.

## Legenda de prioridade

- **[P0]** visível ao usuário em inglês, termo da navegação ou erro cru que pode
  vazar em inglês na tela.
- **[P1]** inconsistência de termo ou placeholder/erro que confunde.
- **[P2]** polimento de microcopy, pontuação e tom.

Distinção importante: **anglicismo consagrado** (ex.: *feed*, *stories*, *live*,
*SMS*) pode ser mantido **se** o glossário da marca o aprovar — o problema é
usá-lo de forma inconsistente. **Inglês residual/jargão técnico**
(*Directs*, *Host*, *Q&A*, *WebRTC/LiveKit*, *Demo*, *@username*) deve sair.

---

## 1. Textos em inglês que sobraram (visíveis ao usuário)

| Arquivo | Trecho atual | Sugestão |
|---|---|---|
| `app/(tabs)/directs.tsx` (l. 156) | Cabeçalho: `Directs` | **[P0]** `Mensagens` |
| `app/(tabs)/_layout.tsx` (l. 52) — conferência | Título da aba: `Directs` | **[P0]** `Mensagens` (manter `directs` só como nome de rota/componente interno) |
| `app/chat/[id].tsx` (l. 271) — conferência | `accessibilityLabel="Voltar para Directs"` | **[P0]** `Voltar para Mensagens` |
| `app/(tabs)/lives.tsx` (l. 205) | Fallback do autor: `'Host'` | **[P0]** `Anfitrião` |
| `app/(tabs)/lives.tsx` (l. 70) | Título padrão: `'Live na K'` | **[P1]** `Ao vivo no K` (ou manter `Live` se o glossário aprovar — ver tabela 2) |
| `app/(tabs)/lives.tsx` (l. 249) | Placeholder: `Ex: Bastidores do ensaio, Q&A...` | **[P0]** `Ex.: Bastidores do ensaio, perguntas e respostas…` |
| `app/(tabs)/lives.tsx` (l. 256–259) | `Sua câmera e chat ao vivo serão iniciados imediatamente (pronto para stream WebRTC/LiveKit).` | **[P0]** Remover o jargão técnico: `Sua câmera será ligada assim que você entrar ao vivo. Quem assistir poderá comentar.` |
| `app/(tabs)/directs.tsx` (l. 321) | Placeholder: `Buscar por nome ou @username...` | **[P1]** `Buscar por nome ou @usuário…` |
| `app/(auth)/login.tsx` (l. 76) | `Conecte-se ao seu círculo, stories e transmissões ao vivo.` | **[P1]** Padronizar caixa/termo: `…seu círculo, Stories e lives ao vivo.` — ou, se o glossário for PT-BR estrito: `…seus amigos, momentos e transmissões ao vivo.` |
| `app/(auth)/login.tsx` (l. 147) e `app/(tabs)/index.tsx` (l. 139) | `Entrar no Modo Demo` / subtítulo `Modo Demo` | **[P1]** `Demo` é inglês e o botão não deveria existir em produção. Se ficar (build interna): `Entrar na demonstração` / `Demonstração`. Ideal: ocultar em produção. |
| `app/(tabs)/_layout.tsx` (l. 31), `app/(tabs)/index.tsx` (l. 161, 195) | `Feed`, `Carregando feed...`, `Seu feed está vazio` | **[P2]** *Feed* é anglicismo consagrado; manter **ou** trocar tudo para `Início`/`Para você` + `Carregando seu início…`. Não misturar os dois. |
| `app/(auth)/login.tsx` (l. 55) | `Falha ao entrar no modo demo.` | **[P1]** Se o modo for mantido: `Não foi possível entrar na demonstração. Tente de novo.` (ver tabela 3) |
| `src/components/SocialAuthSection.tsx` (l. 27, comentário) | `fluxo de SMS OTP por celular` | Sem ação visual (é comentário de código), mas `OTP` não deve aparecer em texto ao usuário — hoje não aparece; manter assim. |

**Observação:** os erros lançados por serviços (`err.message`) são exibidos crus
nas telas (ver tabela 3). Mensagens do provedor de autenticação podem vir em
inglês (ex.: *"Invalid login credentials"*) e aparecer diretamente ao usuário —
esse é o maior risco de "inglês vazando" fora das strings fixas acima.

---

## 2. Inconsistências de termos — glossário recomendado

| Arquivo | Trecho atual | Sugestão |
|---|---|---|
| `app/(tabs)/directs.tsx` (l. 156, 219) + `_layout.tsx` (l. 52) | `Directs` (cabeçalho/aba) vs `mensagem direta`, `Nova conversa`, `Buscar conversas...` no corpo | **[P0]** Termo canônico visível: **`Mensagens`** em cabeçalho, aba e acessibilidade. `Directs` apenas interno (rota, componente, tipos). |
| `app/(tabs)/directs.tsx` (l. 167) | Botão `Nova` (sozinho) vs modal `Nova conversa` (l. 303) | **[P1]** Botão: `Nova conversa` (o botão atual não diz "nova o quê"). |
| `app/(tabs)/_layout.tsx` (l. 38) vs `app/(tabs)/create.tsx` (l. 143, 284) vs `app/(tabs)/index.tsx` (l. 198) | Aba `Postar` vs botões `Publicar` / `Publicar no K` vs texto `publique sua primeira foto ou vídeo` | **[P1]** Escolher **um** verbo canônico para publicar. Recomendado: **`Publicar`** (já usado nos CTAs e no vazio do feed) → aba `Publicar`, CTA `Publicar`, vazio `publique…`. Alternativa válida: manter `Postar` na aba (curto/coloquial) e trocar todos os CTAs para `Postar`/`Postar no K`. O que não pode: os três ao mesmo tempo. |
| `app/(auth)/register.tsx` (l. 77, 164, 172–175) vs `app/(auth)/login.tsx` (l. 155–158) | Título `Criar conta no K`, CTA `Cadastrar`, rodapé `Já possui conta? Entrar`; login: `Ainda não tem conta? Criar conta` | **[P1]** Canônico da ação de cadastro: **`Criar conta`** (título, CTA e link). Trocar o CTA `Cadastrar` por `Criar conta`. Simétrico no login: `Ainda não tem conta? Criar conta` (já está assim). |
| `app/(auth)/login.tsx` (l. 74, 133) | Título `Entrar no K`, CTA apenas `Entrar` | **[P2]** Ok manter CTA curto `Entrar`; alternativa simétrica ao cadastro: `Entrar no K`. Decidir um padrão título/CTA e repetir. |
| `app/(tabs)/lives.tsx` (l. 95, 105–109, 234, 245, 275) | `Lives` (título), `Iniciar Live`, `Iniciar transmissão`, `Título da Live`, `Entrar ao vivo`, `Live na K`; erro `Não foi possível iniciar a transmissão.` vs `carregar as lives ativas.` | **[P1]** Quatro nomes para a mesma coisa na mesma tela. Canônico recomendado: substantivo **`live`** (anglicismo consagrado) para o formato e **`ao vivo`** para o estado: título `Ao vivo`, botão `Iniciar live`, modal `Entrar ao vivo`, badge `AO VIVO` (já correto). Eliminar `transmissão` dos rótulos (manter só se o glossário optar por PT-BR estrito: `Transmissões ao vivo` em tudo). |
| `app/(tabs)/index.tsx` (l. 198) vs `src/components/ProfileView.tsx` (l. 338, 342, 394) — conferência | `Siga criadores…` vs estatísticas `Seguidores` / `Seguindo` e botão `Seguindo` | **[P2]** `Seguidores`/`Seguindo` estão consistentes entre si. O problema é `criadores` no vazio do feed: termo indefinido para quem acabou de entrar. Sugestão: `Siga pessoas e veja suas publicações aqui.` (ver tabela 3). |
| `app/(auth)/login.tsx` (l. 76) vs `app/(auth)/register.tsx` (l. 79) vs `app/create-story.tsx` (l. 324) — conferência | Login fala `stories`; cadastro fala `compartilhar momentos`; outra tela usa `Publicar Story` | **[P2]** Um nome só para o formato de 24h: **`Stories`** (consagrado) em login, cadastro e CTA (`Publicar nos Stories`), ou `momentos` em tudo — não alternar sinônimos como se fossem o mesmo recurso. |
| `app/(auth)/register.tsx` (l. 36, 112) vs `app/(tabs)/directs.tsx` (l. 321) | `@usuário` (erro), `usuário (ex: marina.luz)` (placeholder, sem @), `@username` (busca) | **[P1]** Canônico: **`@usuário`**, sempre com @, nos três lugares (ver tabela 3). |
| `app/(auth)/register.tsx` (l. 101) | Placeholder `Nome completo` (campo `displayName`, opcional no código — cai para o usuário se vazio, l. 48) | **[P1]** `Nome de exibição (opcional)` — diz o que o campo é e que pode ficar vazio. |
| `src/components/SocialAuthSection.tsx` (l. 20–24, 101, 140, usado em login **e** cadastro) | Divisor `ou continue com` e botões `Continuar com …` nas duas telas | **[P1]** No cadastro, "continuar" está errado (é criar conta). Componente precisa de variante: login → `ou entre com` / `Entrar com …`; cadastro → `ou cadastre-se com` / `Criar conta com …` (detalhes na tabela 4). |
| `app/(tabs)/index.tsx` (l. 204) | Botão de recuperação rotulado `Atualizar` tanto para erro quanto para lista vazia | **[P2]** Erro → `Tentar novamente`; vazio → ação diferente (explorar pessoas/publicar). `Atualizar` sugere só recarregar a mesma lista vazia. |
| Gerais (login/cadastro/feed/directs/lives) | Reticências `...` em placeholders e `Carregando feed...`; `ex:` sem ponto; caixa `Modo Demo`, `Celular` no meio da frase | **[P2]** Padronizar: `…` (um caractere), `ex.:`, caixa de frase nos textos corridos (`celular`, `demonstração`) e caixa de título só em nomes próprios/títulos curtos. |

---

## 3. Mensagens de erro e placeholders que podem melhorar

| Arquivo | Trecho atual | Sugestão |
|---|---|---|
| `app/(auth)/login.tsx` (l. 42), `register.tsx` (l. 58), `index.tsx` (l. 54), `directs.tsx` (l. 76, 141), `lives.tsx` (l. 44, 81), `SocialAuthSection.tsx` (l. 47, 65, 84) | Padrão repetido: `err instanceof Error ? err.message : 'Não foi possível …'` — a mensagem crua do provedor/serviço vai para a tela | **[P0]** Mapear erros conhecidos para PT-BR na camada de serviço/contexto e nunca exibir `err.message` cru. Manter fallback amigável com próximo passo (abaixo). Risco atual: textos do Supabase em inglês e mensagens técnicas. |
| `app/(auth)/login.tsx` (l. 32) | `Preencha e-mail e senha para entrar.` | **[P1]** Aceitável, mas genérico. Sugestão: `Informe seu e-mail e sua senha para continuar.` E adicionar o que falta: link **`Esqueceu sua senha?`** (hoje inexistente na tela). |
| `app/(auth)/login.tsx` (l. 42) | Fallback: `Não foi possível entrar.` | **[P1]** `Não foi possível entrar. Confira seu e-mail e sua senha e tente de novo.` |
| `app/(auth)/login.tsx` (l. 55) | `Falha ao entrar no modo demo.` (verbo diferente do item acima) | **[P1]** Uniformizar o padrão de erro: sempre `Não foi possível … . … tente de novo.` Ex.: `Não foi possível entrar na demonstração. Tente de novo em alguns instantes.` |
| `app/(auth)/login.tsx` (l. 92, 106) | Placeholders secos `E-mail` / `Senha`, sem rótulo visível nem ajuda | **[P2]** Manter placeholder curto, mas adicionar rótulos acessíveis (`accessibilityLabel="E-mail"` etc.) e, no de senha, o link de recuperação. |
| `app/(auth)/register.tsx` (l. 36) | Erro único para três validações: `Informe um @usuário válido, e-mail e senha com pelo menos 6 caracteres.` | **[P1]** Separar por campo (ajuda sob o campo): usuário → `Use letras, números, . ou _ (ex.: marina.luz).`; senha → `Sua senha precisa de pelo menos 6 caracteres.`; e-mail → `Informe um e-mail válido.` |
| `app/(auth)/register.tsx` (l. 34, 112) | Placeholder `usuário (ex: marina.luz)` — sem @, embora o erro exija `@usuário`; caracteres inválidos são removidos em silêncio (`replace`) | **[P1]** ` @usuário (ex.: @marina.luz)` e deixar as regras explícitas na ajuda do campo (item acima), para a "limpeza" silenciosa não parecer erro. |
| `app/(auth)/register.tsx` (l. 52) | `Conta criada! Verifique seu e-mail para confirmar o cadastro.` | **[P2]** Boa, mas sem próximo passo: `Conta criada! Enviamos um link de confirmação para seu e-mail. Se não encontrar, verifique a caixa de spam.` |
| `app/(auth)/register.tsx` (l. 138) | `Senha (mínimo 6 caracteres)` (placeholder longo, some ao digitar) | **[P2]** Placeholder `Senha` + ajuda fixa abaixo do campo: `Pelo menos 6 caracteres.` |
| `app/(tabs)/index.tsx` (l. 161) | `Carregando feed...` | **[P2]** `Carregando seu início…` (se adotar o termo da tabela 2) ou manter `Carregando…` apenas. |
| `app/(tabs)/index.tsx` (l. 194–205) | Título `Ops! Algo deu errado` / `Seu feed está vazio`; corpo = `error` cru **ou** `Siga criadores ou publique sua primeira foto ou vídeo.`; botão `Atualizar` | **[P1]** Separar os dois estados: erro → título `Não foi possível carregar`, corpo PT-BR mapeado (nunca o cru), botão `Tentar novamente`. Vazio → `Nada por aqui ainda` + `Siga pessoas para ver as publicações delas aqui — ou compartilhe sua primeira foto ou vídeo.` |
| `app/(tabs)/directs.tsx` (l. 178, 321) | `Buscar conversas...` / `Buscar por nome ou @username...` | **[P2]** `Buscar em Mensagens…` / `Buscar por nome ou @usuário…` (um padrão só, com `…`). |
| `app/(tabs)/directs.tsx` (l. 217–220) | `Nenhuma conversa ainda` + `Toque em "Nova" para enviar uma mensagem direta.` — o mesmo vazio serve para "sem conversas" e para "busca sem resultados" | **[P1]** Diferenciar: sem conversas → `Nenhuma conversa ainda` / `Toque em "Nova conversa" para mandar a primeira mensagem.`; busca vazia → `Nenhum resultado para sua busca` / `Confira o nome ou tente outro termo.` |
| `app/(tabs)/directs.tsx` (l. 339) | `Nenhum usuário disponível encontrado.` | **[P2]** `Ninguém por aqui ainda` / `Verifique a grafia ou tente buscar por outro nome ou @usuário.` |
| `app/(tabs)/directs.tsx` (l. 275) | Preview vazio: `Iniciar conversa...` (parece mensagem digitada) | **[P2]** `Sem mensagens ainda` |
| `app/(tabs)/directs.tsx` (l. 77, 143) | `Não foi possível carregar suas conversas.` / `Não foi possível iniciar a conversa.` (sem ação de recuperação) | **[P2]** Textos ok; adicionar botão `Tentar novamente` ao banner de erro. |
| `app/(tabs)/lives.tsx` (l. 249) | `Ex: Bastidores do ensaio, Q&A...` | **[P1]** `Ex.: Bastidores do ensaio, perguntas e respostas…` |
| `app/(tabs)/lives.tsx` (l. 256–259) | Aviso técnico `... (pronto para stream WebRTC/LiveKit).` + `serão iniciados imediatamente` | **[P0/P1]** Trocar por orientação ao usuário: `Ao entrar, sua câmera liga e quem estiver por aqui pode assistir e comentar. Você pode encerrar quando quiser.` |
| `app/(tabs)/lives.tsx` (l. 45, 82) | `Não foi possível carregar as lives ativas.` vs `Não foi possível iniciar a transmissão.` | **[P1]** Uniformizar com o termo canônico (tabela 2): `Não foi possível carregar as lives ao vivo.` / `Não foi possível entrar ao vivo. Tente de novo.` |
| `app/(tabs)/lives.tsx` (l. 208) | `• iniciou {tempo}` (minúscula após o marcador; sem capitalização/pontuação padronizada) | **[P2]** `• Começou {tempo}` — ou manter o fragmento, mas padronizar a caixa com o nome do anfitrião. |
| `src/components/SocialAuthSection.tsx` (l. 56, 162) | `Informe seu número com DDI (ex: +5511999999999).` / `Informe seu número com código do país (ex: +5511999999999).` | **[P1]** `DDI` é jargão; o exemplo colado é difícil de ler. Sugestão: `Informe seu celular com o código do país (ex.: +55 11 99999-9999).` |
| `src/components/SocialAuthSection.tsx` (l. 170) | Placeholder do celular: `+5511999999999` | **[P2]** `+55 11 99999-9999` (legível, com espaços) — e rótulo acessível `Celular com código do país`. |
| `src/components/SocialAuthSection.tsx` (l. 47, 65, 84) | `Falha na autenticação social.` / `Não foi possível enviar o SMS.` / `Código inválido.` | **[P1]** Tom e próximo passo: `Não foi possível continuar com {provedor}. Tente de novo.`; `Não foi possível enviar o código agora. Confira o número e tente de novo.`; `Código inválido ou expirado. Confira os dígitos ou peça um novo código.` |
| `src/components/SocialAuthSection.tsx` (l. 181–184) | Placeholder `Código de 6 dígitos`, mas `maxLength={8}` | **[P1]** Inconsistência funcional/textual: alinhar placeholder, validação e `maxLength` (6 se o código é de 6). |
| `src/components/SocialAuthSection.tsx` (modal inteiro) | Sem reenvio de código, sem prazo de expiração, sem limite de tentativas na copy | **[P1]** Adicionar: `Não recebeu? Enviar de novo` (com espera regressiva se aplicável) e, no subtítulo após enviar (l. 161), `O código expira em alguns minutos.` |

---

## 4. Sugestões de microcopy — tela de login ("Entrar no K")

Tom inferido da marca pelos textos atuais: acolhedor, próximo ("seu círculo",
"compartilhar momentos"), sem jargão técnico, chamadas curtas. As sugestões
seguem esse tom: uma promessa curta no topo, benefício/segurança discreto nos
provedores e nenhum termo técnico na tela.

| Arquivo | Trecho atual | Sugestão |
|---|---|---|
| `app/(auth)/login.tsx` (l. 74–77) | Título `Entrar no K` + subtítulo `Conecte-se ao seu círculo, stories e transmissões ao vivo.` | Manter o título. Subtítulo em PT-BR consistente com o glossário: `Reencontre seu círculo, veja Stories e acompanhe lives — tudo no seu ritmo.` (versão curta, se preferir: `Seu círculo, seus momentos e suas lives, em um só lugar.`) |
| `src/components/SocialAuthSection.tsx` (l. 101) | Divisor: `ou continue com` | No login: `ou entre com`. No cadastro (mesmo componente): `ou crie sua conta com`. Adicionar microcopy de apoio abaixo do divisor, uma vez só: `Sem senha — a gente confirma com você.` |
| `src/components/SocialAuthSection.tsx` (l. 21) | `Continuar com Google` | Já está bom. Alternativa alinhada ao título: `Entrar com Google`. Manter um dos dois padrões em todos os botões. |
| `src/components/SocialAuthSection.tsx` (l. 22) | `Continuar com Apple (iCloud)` | **[P1]** Remover `(iCloud)`: `Continuar com Apple`. (iCloud é o armazenamento; a conta usada é o ID Apple — o parêntese confunde e polui o botão.) |
| `src/components/SocialAuthSection.tsx` (l. 23) | `Continuar com Meta (Facebook)` | **[P1]** Escolher **um** nome reconhecível: `Continuar com Facebook` (o que o usuário procura) — ou `Continuar com Meta`, sem o parêntese. As duas marcas juntas parecem erro de tradução. |
| `src/components/SocialAuthSection.tsx` (l. 140) | `Continuar com Celular (SMS)` | **[P1]** Caixa de frase + benefício: `Continuar com o celular` e, como microcopy do botão/modal, `Enviaremos um código por SMS.` (`SMS` é sigla consagrada, pode ficar.) |
| `src/components/SocialAuthSection.tsx` (l. 153, 161–162) | Título `Entrar com Celular (SMS)`; subtítulo `Enviamos um código de verificação para {phone}.` / `Informe seu número com código do país (ex: +5511999999999).` | Título: `Entrar pelo celular`. Subtítulo (antes): `Informe seu celular com o código do país (ex.: +55 11 99999-9999).` Subtítulo (depois): `Enviamos um código para {phone}. Ele expira em alguns minutos.` |
| `src/components/SocialAuthSection.tsx` (l. 201) | CTA do modal: `Enviar código SMS` / `Verificar código` | **[P2]** `Enviar código por SMS` / `Confirmar código` (paralelismo: enviar → confirmar). |
| `src/components/SocialAuthSection.tsx` (após os botões) | *(inexistente)* | **[P2]** Linha de reassuração, muito comum em login social e útil no BR: `Nada é publicado sem a sua permissão.` — fica entre os botões e o rodapé `Ainda não tem conta?`. |
| `app/(auth)/login.tsx` (após o formulário) | *(inexistente na tela)* | **[P1]** Link **`Esqueceu sua senha?`** logo abaixo do campo de senha — hoje quem esqueceu a senha não tem caminho na tela. |
| `app/(auth)/login.tsx` (l. 147) | `Entrar no Modo Demo` | **[P2]** Se for mantido apenas em builds internas, renomear para não treinar o usuário final com jargão: `Ver demonstração`. Em produção, ocultar. |
| `app/(auth)/login.tsx` / `register.tsx` (rodapé) | Login: `Ainda não tem conta? Criar conta`; Cadastro: `Já possui conta? Entrar` | Manter a simetria (está boa). Sugestão de polimento: cadastro → `Já tem uma conta? Entrar` (paralelo a "Ainda não tem conta?"). |
| `app/(auth)/register.tsx` (via `SocialAuthSection`) | Botões sociais rotulados `Continuar com …` também no cadastro | **[P1]** Variante do componente: no cadastro, `Criar conta com Google/Apple/Facebook/celular` — a ação ali é criar conta, não continuar. |

**Ordem sugerida dos provedores (login):** Google → Apple → Facebook →
celular (atual), mantida. Motivo: é a ordem afetiva/reconhecível no Brasil;
trocar `Apple (iCloud)` e `Meta (Facebook)` resolve a poluição sem mexer na
ordem. Se um dia houver dado de uso, o celular pode subir (é o método mais
inclusivo no BR) — mas isso é decisão de produto, não de texto.

---

## Resumo executivo

1. **"Directs" ainda está na tela** (cabeçalho, aba e acessibilidade) — trocar
   para `Mensagens` é o P0 mais visível. O enunciado da tarefa já pressupõe
   "Mensagens", ou seja, a mudança foi decidida, mas não aplicada.
2. **Três verbos para publicar** (`Postar`, `Publicar`, `publique`) e dois para
   cadastrar (`Criar conta`, `Cadastrar`): definir `Publicar`/`Criar conta`
   como canônicos e aplicar em abas, CTAs e vazios.
3. **"Live" tem quatro nomes na mesma tela** (`Lives`, `Iniciar Live`,
   `Iniciar transmissão`, `Entrar ao vivo`, `transmissão` nos erros): fixar
   `live`/`ao vivo` como par canônico.
4. **Maior risco de inglês vazando não é string fixa**: é `err.message` cru
   exibido em todas as telas. Mapear erros do provedor para PT-BR antes de
   exibir; hoje qualquer mensagem técnica/em inglês do backend aparece ao
   usuário.
5. **Jargão técnico exposto ao usuário**: `stream WebRTC/LiveKit`, `Q&A`,
   `DDI`, `Host`, `Demo`, `autenticação social`, `(iCloud)` — todos têm
   equivalente simples em PT-BR (indicados nas tabelas).
6. **Login social** está funcional e em PT-BR, mas pede: remover `(iCloud)` e
   o parêntese dobrado em `Meta (Facebook)`, corrigir a caixa de `Celular`,
   variante de texto para cadastro ("criar conta com…") e a linha de
   reassuração `Nada é publicado sem a sua permissão.`
7. **Lacunas de microcopy**: login sem "Esqueceu sua senha?"; OTP por celular
   sem reenvio/expiração; busca de Mensagens sem estado "nenhum resultado";
   botão `Nova` sem objeto; placeholder `usuário` sem `@` contradizendo o
   próprio erro.
