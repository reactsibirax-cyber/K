# S4 — Web/Desktop UX: Checklist de Revisão W11 + W10

> **Supervisor:** S4 (Web/Desktop UX) · **Escopo:** W11 (sidebar desktop + aba Explorar) e W10 (feed sem header duplicado + painel de sugestões)
> **Tema alvo:** preto `#09090B` + roxo neon `#8B5CF6` (`src/theme/tokens.ts`)
> **Natureza:** documento de revisão/aprovação. Nenhum item abaixo autoriza editar código por este checklist — divergências viram apontamentos para o(s) responsável(is) por W10/W11.
> **Como usar:** marcar `[x]` só com evidência (print/vídeo/DevTools). `P0` = bloqueador, `P1` = deve corrigir antes da entrega, `P2` = melhoria.

---

## 0. Baseline observado na leitura (antes de W10/W11)

Verificado em `app/(tabs)/_layout.tsx`, `app/(tabs)/index.tsx` e `src/theme/tokens.ts`:

| # | Fato atual | Referência | Implicação para a revisão |
|---|---|---|---|
| B1 | Navegação é **só bottom bar** (`Tabs` do Expo Router, `headerShown: false`), 5 abas: Feed, Postar, Lives, Directs, Perfil + rota residual `two` oculta (`href: null`) | `_layout.tsx:9-71` | W11 precisa esconder essa barra na web ≥1024px **sem** deixar item focável, e criar a aba **Explorar** (não existe rota/aba hoje) |
| B2 | Altura da bottom bar: 84px no iOS (`paddingBottom: 24` p/ safe-area), senão `layout.tabBarHeight` = **60px**; fundo `surface #121216`, borda superior `borderSubtle` | `_layout.tsx:14-21`, `tokens.ts:96` | Conferir altura/alvo de toque após inserir a 6ª aba (Explorar) |
| B3 | Label da aba: `fontSize.xs` = **11px**, `semibold`; ativa `accent #8B5CF6`, inativa `textMuted #71717A` | `_layout.tsx:12-13,22-25`, `tokens.ts:20,24,68` | Contraste crítico — ver §6 (inativa reprova AA p/ texto pequeno sobre `surface`) |
| B4 | Header do feed **sempre visível**: logo K + ações `Sparkles` (→ `/close-friends`) e `PlusSquare` (→ `/(tabs)/create`), altura 56px | `index.tsx:138-156,237-246`, `tokens.ts:95` | É este header que o W10 deve remover na web desktop (duplicaria a sidebar) — sem perder as 2 ações |
| B5 | Feed centralizado em `maxContentWidth` = **600px**, com borda esquerda/direita `borderSubtle` | `index.tsx:227-236`, `tokens.ts:94` | Com sidebar + sugestões, os 600px precisam continuar legíveis e sem overflow (conta em §4) |
| B6 | Estado vazio/erro com botão "Atualizar" (`accent`, texto branco 13px bold); loading com `ActivityIndicator` roxo | `index.tsx:158-209,272-283` | Conferir esses estados também no desktop (§9) |
| B7 | **Não existem** tokens de breakpoint, largura de sidebar ou de painel de sugestões (`layout` só tem `maxContentWidth`, `headerHeight`, `tabBarHeight`, `avatarSize`) | `tokens.ts:93-104` | Se W10/W11 criarem constantes locais, apontar como P2 (tokenizar depois) — não é bloqueador deste checklist |

---

## 1. Matriz de viewports (rodar tudo, sem exceção)

Testar redimensionando a janela **com a app aberta** (não só recarregando) e recarregando em cada tamanho. Anotar navegador + SO em cada evidência.

| Viewport (px) | Janela representa | Esperado (resumo) |
|---|---|---|
| **390 × 844** | Mobile web (e paridade com nativo) | Bottom bar visível (6 abas), header do feed visível, sem sidebar, sem sugestões |
| **1023 × 768** | 1px abaixo do breakpoint W11 | **Ainda** bottom bar + header (fronteira — se trocar antes, P0) |
| **1024 × 768** | Breakpoint W11 (web) | Sidebar visível, bottom bar some, header do feed some (W10), sugestões **ainda não** |
| **1279 × 800** | 1px abaixo do breakpoint W10 | Sidebar + feed, **sem** painel de sugestões |
| **1280 × 800** | Breakpoint W10 | Painel de sugestões aparece sem espremer/estourar o feed |
| **1440 × 900** | Desktop amplo padrão | Sidebar + feed (600px) + sugestões coexistindo, respiros coerentes |【】【】【】【】【】

- [ ] **P0** Nenhuma largura mostra sidebar e bottom bar ao mesmo tempo (nem por 1 frame no resize).
- [ ] **P0** Nenhuma largura mostra logo K duplicado (sidebar **e** header do feed).
- [ ] **P1** Zoom do navegador a 200% em 1280px (≈640px CSS) volta para o modo mobile (bottom bar + header) sem corte de conteúdo; idem a 150%.
- [ ] **P1** Emulador nativo iOS/Android (inclusive tablet ≥1024px) **não** ganha sidebar — sidebar é exclusiva da web, conforme escopo W11.
- [ ] **P2** Scrollbar clássica do SO (~15px) não causa "pisca" de breakpoint nem overflow: testar 1024px com scrollbar visível.

---

## 2. W11 — Sidebar desktop (web ≥1024px) + bottom bar mobile + aba Explorar

### 2.1 Sidebar na web ≥1024px

- [ ] **P0** Sidebar fixa à esquerda, largura estável durante o resize (e entre navegações de aba); o feed rola **sem** arrastar a sidebar junto.
- [ ] **P0** Conteúdo principal deslocado exatamente pela largura da sidebar: nada sob a sidebar, nada de faixa preta vazia residual.
- [ ] **P1** Itens de navegação completos e na mesma ordem da bottom bar: Feed/Início (`Home`), **Explorar** (novo — ícone a conferir, ex. bússola/lupa), Postar (`PlusSquare`/criar), Lives (`Radio`), Directs (`MessageCircle`, com badge de não-lidas se houver), Perfil (`User`/avatar).
- [ ] **P1** Logo "K" aparece **uma única vez** na sidebar (wordmark legível em 1024px; se 1024–1279px for só-ícone/colapsada, conferenciar truncamento e `title`/tooltip).
- [ ] **P1** Estado ativo distinguível sem depender só de cor: ícone + rótulo em `accent`/branco, peso maior, fundo `accentSoft` ou indicador lateral; conferir com captura em cada aba.
- [ ] **P1** Rótulos não truncam nem quebram em 2 linhas em 1024px; nomes longos de usuário (se exibidos) usam ellipsis sem empurrar o layout.
- [ ] **P2** Hover web: fundo `surfaceElevated #1A1A22` (token existente), cursor `pointer`, transição suave; ação essencial **nunca** só no hover.
- [ ] **P2** Se houver botão "Mais"/configurações no rodapé da sidebar, ele não fica cortado pela borda inferior em alturas baixas (768px).

### 2.2 Bottom bar mobile/web <1024px (+ nativo)

- [ ] **P0** Bottom bar **some** na web ≥1024px de forma real (`display:none`/não renderizada): não apenas fora da tela, não focável por Tab, não clicável (§8).
- [ ] **P0** Em 390px, as **6 abas** (incl. Explorar) cabem sem rótulo truncado/cortado: alvo ≈65px por aba; rótulo 11px em 1 linha, ícone não espreme o texto.
- [ ] **P1** Ordem lógica na bottom bar: Feed → **Explorar** (2ª posição, como no padrão Instagram) → Postar → Lives → Directs → Perfil; mesma ordem na sidebar e na ordem de Tab.
- [ ] **P1** Altura preservada: 60px web/Android, 84px iOS com `paddingBottom` de safe-area — conteúdo do feed nunca fica sob a barra ao rolar até o fim.
- [ ] **P1** Badge de Directs (se exibido) não sobrepõe o ícone vizinho em telas estreitas nem "vaza" para fora da barra.
- [ ] **P2** Rota residual `two` continua oculta do menu (console/URL direta tratada ou redirecionada, sem aba fantasma).

### 2.3 Aba Explorar (nova em W11)

- [ ] **P0** Rota acessível por sidebar, bottom bar, URL direta e botão Voltar do navegador; refresh (F5) na URL mantém a aba.
- [ ] **P1** Grade responsiva: 3 colunas em 390px sem overflow; em ≥1024px a grade acompanha a coluna central (não estica a tela toda de forma desproporcional).
- [ ] **P1** Toque/clique numa célula abre o post/detalhe; Voltar retorna à grade **na mesma posição de scroll**.
- [ ] **P1** Estados loading/vazio/erro da Explorar seguem o padrão do feed (spinner `accent`, título `textPrimary`, texto `textSecondary`).
- [ ] **P2** Imagens da grade com `resizeMode` correto: nada de imagem distorcida ou com faixa/rotação errada no desktop.

---

## 3. W10 — Feed sem header duplicado (desktop) + painel de sugestões ≥1280px

### 3.1 Header do feed (`index.tsx:138-156`)

- [ ] **P0** Na web ≥1024px o header do feed **não aparece** (logo, borda inferior e fundo `surface` somem juntos); não fica faixa vazia de 56px.
- [ ] **P0** Nenhuma das ações do header se perde sem substituto: `Sparkles` (Amigos Próximos) e `PlusSquare` (criar post) continuam alcançáveis em ≤2 cliques (sidebar e/ou painel), com a mesma rota de hoje.
- [ ] **P1** Em <1024px e no nativo o header volta **idêntico** ao atual (logo + "Modo Demo" quando aplicável, 2 ações, borda inferior).
- [ ] **P1** Transição no resize 1023↔1024px não pisca/duplica logo nem desloca o `StoriesBar` (1º elemento da lista) de forma visível.
- [ ] **P2** Se o `KLogo` da sidebar e o do header tiverem tamanhos/subtítulo diferentes, ambos conferidos em captura lado a lado (390 vs 1440).

### 3.2 Painel de sugestões (web ≥1280px)

- [ ] **P0** Painel **só** ≥1280px: invisível e não focável em 1024–1279px; aparece em 1280px exatos sem empurrar o feed para fora da tela (ver conta em §4).
- [ ] **P0** Painel fixo à direita **não rola junto** com o feed (ou rola de forma independente e contida, se for a decisão — registrar qual vale).
- [ ] **P1** Estrutura mínima conferida: usuário atual (avatar, nome, "Ver"/trocar conta se houver), título "Sugerido para você", lista de 3–5 sugestões (avatar, nome, motivo/@), botão **Seguir/Seguindo** por item e "Ver tudo".
- [ ] **P1** Botão Seguir alterna de estado ao clicar (texto/cor mudam) e mantém alvo de toque ≥44px de altura (§5); duplo clique não quebra.
- [ ] **P1** Nomes/handles longos truncam com ellipsis — nada empurra o botão Seguir para fora do painel em nenhum dos itens.
- [ ] **P1** Links de rodapé do painel (links legais60px"), se existirem: conferir contraste §6 ( costumam ser `textMuted` 11–12px — risco alto de reprovação).
- [ ] **P2** Painel usa fundo transparente/`background` (não um bloco `surface` destoante) e separação apenas por respiro/borda `borderSubtle`, coerente com as bordas atuais do feed.

### 3.3 Coluna do feed (600px) com os três elementos

- [ ] **P0** Feed mantém `maxContentWidth` 600px e **continua legível**: em 1280px a soma sidebar + feed + sugestões + respiros cabe sem corte (medir `scrollWidth`, §7).
- [ ] **P1** Em 1440px o feed fica centralizado **entre** sidebar e painel (não grudado na sidebar nem centrado na janela ignorando os dois).
- [ ] **P1** Stories, cards e modal de comentários mantêm largura/alinhamento atuais no desktop (modal não nasce sob a sidebar — conferir `z-index`/overlay, §9).

---

## 4. Contas rápidas de layout (conferir com DevTools/React Native Web)

| Largura | Lado a lado | Risco |
|---|---|---|
| 390px | bottom bar 6 abas × ~65px | rótulo truncado (2.2) |
| 1024px | sidebar (~240–280px) + feed 600px | sobra ~144–184px — circuito apertado p/ respiros; P0 se houver corte |
| 1280px | sidebar + feed 600px + sugestões (~320–360px) | soma se aproxima do limite: **teste de overflow obrigatório** |
| 1440px | idem 1280 | respiro assimétrico ou feed "solto" |

- [ ] **P0** Medir em cada largura: `document.documentElement.scrollWidth <= window.innerWidth`.
- [ ] **P1** Respiros (padding entre sidebar/feed e feed/painel) consistentes com a escala `spacing` (8/12/16/24) — sem valores soltos visíveis (ex.: 37px).
- [ ] **P2** Bordas verticais do feed (`borderLeft/Right borderSubtle`, hoje em `centeredShell`) em 1440px: ainda fazem sentido com painel ao lado ou duplicam uma linha indesejada — registrar decisão.

---

## 5. Alvos de toque e mouse

Referência: alvo mínimo de projeto **44 × 44px** (WCAG 2.5.8 AA exige 24px; 44px é o alvo desta revisão). Medir a caixa clicável renderizada, não só o ícone.

- [ ] **P0** Cada aba da bottom bar (390px, 6 abas): ≥44px de altura e área clicável sem sobrepor a vizinha.
- [ ] **P0** Cada item da sidebar: ≥44px de altura (alvo 48px em desktop é aceitável e preferível p/ mouse).
- [ ] **P1** Ícones do header mobile (`headerIconBtn`, hoje ícone 20–22px + `padding: 4` + `hitSlop: 8` ≈ 28–30px visuais): apontar divergência visual vs. área efetiva; no desktop, equivalentes na sidebar/painel devem ter caixa visual ≥44px ou `hitSlop` documentado.
- [ ] **P1** Botões Seguir/Seguindo do painel e "Ver tudo": ≥44px de altura, espaçamento ≥8px entre alvos clicáveis vizinhos.
- [ ] **P1** Ações do post (curtir/comentar/compatilhar/salvar — `PostCard`): áreas ≥44px também na web desktop, com feedback de hover **e** de clique.
- [ ] **P2** Cursor `pointer` em todo elemento clicável web; nenhum clique exige hover prévio; duplo clique em imagem (curtir) não dispara seleção de texto acidental.

---

## 6. Contraste (WCAG AA) — tokens calculados sobre os fundos reais

Razões calculadas a partir de `tokens.ts` (fórmula WCAG 2.x). AA: texto normal (<18pt, ou <14pt bold) ≥ **4,5:1**; texto grande ≥ 3:1; ícones/componentes ≥ 3:1.

| Par (token sobre fundo) | Razão | AA texto normal | Onde aparece |
|---|---|---|---|
| `textPrimary #FAFAFA` / `background #09090B` | 19,06:1 | ✅ | títulos, nomes |
| `textPrimary` / `surface #121216` | 17,90:1 | ✅ | header, bottom bar ativa |
| `textSecondary #A1A1AA` / `background` | 7,76:1 | ✅ | subtítulos, motivos de sugestão |
| `textSecondary` / `surface` | 7,29:1 | ✅ | textos de painel |
| `textMuted #71717A` / `background` | 4,12:1 | ❌ | rótulos inativos especificados |
| `textMuted` / `surface #121216` | **3,87:1** | ❌ | **rótulo inativo da aba (11px) — P0 em W11** |
| `accent #8B5CF6` / `background` | 4,70:1 | ✅ (no limite) | aba ativa s/ fundo preto |
| `accent` / `surface` | 4,41:1 | ❌ (no limite) | **aba ativa 11px sobre `surface` — P0/P1** |
| Branco `#FFF` / `accent` | 4,23:1 | ❌ | botão "Atualizar" 13px bold (`index.tsx:279-283`) e botão Seguir, se branco s/ roxo |
| `closeFriends #22C55E` / `surface` | 8,20:1 | ✅ | ícone Amigos Próximos |

- [ ] **P0** Rótulos da bottom bar/sidebar **inativos** em 11–13px: se `textMuted` sobre `surface` (3,87:1), **reprovar** — exigir alternativa (ex.: `textSecondary` 7,29:1) ou fundo `background` puro com o par correspondente ainda aprovado.
- [ ] **P0** Rótulo/ícone **ativo** em `accent` sobre `surface`: 4,41:1 reprova p/ texto pequeno — só aprova se o elemento tiver fundo `background`, texto grande, ou reforço não textual (indicador) registrado.
- [ ] **P1** Botões primários roxos com texto branco (Seguir, Atualizar): 4,23:1 reprova p/ 13px — verificar tamanho/peso final e apontar.
- [ ] **P1** Rodapé de links do painel e "Ver tudo" (tipicamente `textMuted` ≤12px): medir o par real renderizado, não o presumido.
- [ ] **P1** Estado ativo/inativo e Seguir/Seguindo distinguíveis **sem depender só da cor** (ícone, peso, fundo, texto).
- [ ] **P2** Bordas `borderSubtle #1E1E26` sobre `#09090B` são sutis por design (divisor decorativo): só reprovar se forem o **único** indicativo de algo (foco, separação de área clicável).

---

## 7. Overflow horizontal e cortes

- [ ] **P0** `scrollWidth <= innerWidth` em 390 / 1023 / 1024 / 1279 / 1280 / 1440 — nenhuma barra de rolagem horizontal na janela.
- [ ] **P0** Conteúdo não fica sob sidebar/painel nem z-index de overlay cobre a navegação com área invisível clicável.
- [ ] **P1** Rolagem horizontal existe **só onde deve**: `StoriesBar` interna (com fade/borda, sem vazar); grade da Explorar sem scroll-x.
- [ ] **P1** Mídia de post (`PostCard`) com `max-width: 100%` da coluna de 600px; imagem/vídeo nunca ultrapassa as bordas do feed em 390px nem em 1440px.
- [ ] **P1** Textos longos (handle `@`, hashtag, nome de sugestão, legenda) quebram ou truncam dentro da própria coluna — testar com um post/handle artificialmente longo.
- [ ] **P1** Ao redimensionar rápido (arrastar borda 900→1500→390), nada "trava" em layout intermediário nem pisca durante ≥1s.
- [ ] **P2** Zoom 200% (§1) e texto do SO ampliado: sem overflow novo.

---

## 8. Teclado, foco e navegação web

- [ ] **P0** Ordem de **Tab** = ordem visual: sidebar (logo/link → itens) → ações do feed → posts (curtir/comentar/…) → painel de sugestões. Bottom bar oculta (≥1024px web) **não** entra na ordem.
- [ ] **P0** Foco **visível** em todo elemento interativo: anel/contorno ≥2px em `accent` (contraste ≥3:1 contra fundo adjacente), com offset, nunca `outline: none` nu.
- [ ] **P1** **Enter/Espaço** ativam o item focado (abas, Seguir, curtir, fechar modal); **Esc** fecha o `CommentsModal` e devolve o foco ao botão que o abriu.
- [ ] **P1** Sem armadilha de foco fora de modal; ao fechar modal, foco não vai para `<body>` perdido nem para elemento atrás do overlay.
- [ ] **P1** Aba ativa expõe estado programático (`aria-current="page"` ou equivalente da lib de navegação) em sidebar **e** bottom bar; leitor de tela anuncia aba/página trocada.
- [ ] **P1** Links/abas geram `<a href>` reais na web: clique do meio/Ctrl+clique abre nova aba, botão direito → "copiar link" funciona; URL de cada aba (incl. Explorar) é compartilhável e sobrevive a F5.
- [ ] **P1** Voltar/Avançar do navegador percorre o histórico de abas sem travar nem sair da app.
- [ ] **P1** Troca de aba por teclado não rola a página para o topo de forma desorientadora; posição de scroll do feed volta/preserva conforme regra vigente (registrar).
- [ ] **P2** Tour completo **só com teclado** (sem mouse) do Feed à Explorar ao Perfil, com prints de cada foco — evidência obrigatória deste item.

---

## 9. Estados, overlays e regressões

- [ ] **P1** Loading inicial, "carregando mais" (rodapé) e pull-to-refresh* do feed íntegros no desktop; *no desktop, conferir também scroll com roda do mouse até o fim (`onEndReached`) paginando sem duplicar posts.
- [ ] **P1** Estados vazio e de erro do feed (§0/B6) renderizam centrados na coluna de 600px em 1440px (não na janela inteira) — inclusive em 1024px com sidebar.
- [ ] **P1** `CommentsModal` abre **acima** de sidebar/painel (`overlay` tokenizado), com fundo escurecido cobrindo tudo e botão fechar alcançável por teclado (§8).
- [ ] **P1** Nativo não regrediu: bottom bar, header e safe-area iOS (84px) iguais após W10/W11; nenhuma sidebar aparece em emulador Android/iOS.
- [ ] **P2** Nenhum `console.error` novo no resize/troca de breakpoint (React Navigation/Web) durante os testes desta matriz.

---

## 10. Critérios de aceite

**Bloqueadores (P0) — qualquer um reprova W10/W11:**

1. Sidebar e bottom bar simultâneas (ou logo duplicado no desktop) em qualquer largura.
2. Overflow horizontal em 1280px ou 1440px, ou feed cortado pelo painel de sugestões.
3. Perda das ações Amigos Próximos / criar post no desktop após remover o header.
4. Elemento oculto (bottom bar em ≥1024px / painel em <1280px) focável por Tab ou clicável.
5. Rótulo de navegação (ativo ou inativo) com contraste < 4,5:1 para texto pequeno sobre seu fundo real.
6. Aba Explorar inacessível por URL/Voltar, ou alvo de toque de navegação < 44px em 390px.

**Aprovação com ressalvas:** apenas P1/P2 pendentes registrados, com responsável e prazo.

---

## 11. Roteiro de execução e evidências

1. Chrome + Edge nesta matriz completa (são Chromium — 1 deles pode ser só amostragem + Firefox). Safari web (1 rodada em 390/1024/1440) e Firefox (1 rodada) como conferência P1.
2. DevTools ligado para `scrollWidth`, caixa de foco e medição de alvos; gravar o tour de teclado (§8).
3. Prints nomeados: `390-bottombar-explorar`, `1024-sidebar-sem-header`, `1280-painel-sugestoes`, `1440-layout-completo`, `foco-teclado-sidebar`, `foco-teclado-painel`. Vídeo curto do resize 390→1440 atravessando os dois breakpoints.

## 12. Registro de resultado

| Data | Viewport | Navegador/SO | Item (§) | Resultado (✅/❌) | Evidência (print/vídeo/DevTools) | Observação |
|---|---|---|---|---|---|---|
|  | 390×844 |  |  |  |  |  |
|  | 1024×768 |  |  |  |  |  |
|  | 1280×800 |  |  |  |  |  |
|  | 1440×900 |  |  |  |  |  |
|  | Teclado (tour) |  | §8 |  |  |  |
