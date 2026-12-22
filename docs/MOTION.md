# PRESCRIPT — Guia Oficial do Sistema de Movimento & UX (Fase 0 + Auditoria Fase 1)

> **Status:** Aguardando aprovação da Fase 0 antes de iniciar qualquer refatoração de código (`motion.css`, `motion.js` e componentes).  
> **Escopo:** Padronização completa das animações e interações do aplicativo **Prescript** preservando 100% da lógica de negócio, dados, IDs, atalhos (`Alt+R`, `Ctrl+P`, `Ctrl+K`, `Ctrl+H`, `Ctrl+Z`, `Esc`), impressão da folha A4 e estética Liquid Glass (`--g-*`, `--s-*`, `--r-*`, `--t-*`, paleta 100% azul com acento `#7cc8ff`). Vanilla JS/CSS puro.

---

## 0. Regra de Precedência (Resolução de Conflitos)

Quando dois princípios ou leis entrarem em conflito em qualquer componente do Prescript, aplica-se rigorosamente esta hierarquia:

1. **Segurança clínica e clareza:** nenhuma animação pode atrasar, esconder, deslocar ou dificultar uma ação clínica, um alerta de dose/controle especial ou um dado do paciente (ex.: nome, posologia, folha A4).
2. **Leis de UX de desempenho e usabilidade:** Limiar de Doherty (`<= 400 ms`, feedback `<= 100 ms`), Lei de Fitts (`>= 40x40 px` mouse / `>= 44x44 px` toque), Lei de Hick (`<= 7` opções visíveis) e Lei de Miller (blocos de 5–9).
3. **Frequência de uso (Orçamento por Tier):** ações Tier 0 cortam `anticipation`, `stagger` e `exaggeration`; ações repetidas > 3× na sessão sofrem adaptação automática (`-30%` de duração).
4. **Os 12 princípios clássicos da animação:** aplicados com intensidade proporcional ao Tier (0 → mínimo; 3 → pleno).
5. **Appeal, Postel e Jakob:** identidade líquida azul-safira, tolerância na entrada e convenções clínicas conhecidas.

---

## 1. Constantes Globais & Tokens de Movimento (`:root` em `motion.css` e topo de `motion.js`)

### 1.1 Constantes de Ajuste (`motion.js`)
```js
const MOTION_CONFIG = {
  MOTION_SCALE: 1,              // 1 (Completo) | 0.5 (Reduzido) | 0 (Mínimo / reduced-motion)
  MOVIMENTO_ADAPTATIVO: true,   // Após REPETICOES_PARA_ADAPTAR: -30% duração, sem anticipation/stagger
  REPETICOES_PARA_ADAPTAR: 3,   // Repetições na sessão antes de encurtar a ação
  SLOWMO_FATOR: 5,              // Ativado por ?slowmo=5 ou atalho dev Ctrl+Shift+M
  HIT_AREA_MOUSE: 40,           // px mínimos clicáveis com ponteiro fino
  HIT_AREA_TOQUE: 44,           // px mínimos clicáveis em toque (pointer: coarse)
  STAGGER_MS: 24,               // 20–30 ms por item
  MAX_STAGGER_ITENS: 8,         // teto: 8 * 24 = 192 ms (<= 240 ms)
  DOHERTY_FEEDBACK_MS: 100,     // resposta visual tátil máxima por clique
  DOHERTY_LOADER_APOS_MS: 300,  // só exibe skeleton/loader se a espera passar de 300 ms
  FPS_ALVO: 55,                 // meta mínima; auto-degrada se FPS médio < 45 por 2 s
};
```

### 1.2 Tokens de Duração, Curva, Squash e Elevação (`motion.css`)
- **Fator global:** `--motion-scale: 1;` (ajustado em Configurações → Aparência & Tema → **Movimento**: `Completo (1)` | `Reduzido (0.5)` | `Mínimo (0)` e pelo modo `?slowmo=5` que multiplica as durações por `5`).
- **Durações (únicas permitidas fora de loops contínuos):**
  - `--dur-instant: calc(80ms * var(--motion-scale));` — feedback tátil de pressão (`pointerdown`), foco de teclado.
  - `--dur-fast: calc(120ms * var(--motion-scale));` — hover, micro-estados Tier 0, fechamentos curtos.
  - `--dur-base: calc(200ms * var(--motion-scale));` — componentes Tier 1 (dropdown, chip, segmentado, popover).
  - `--dur-slow: calc(320ms * var(--motion-scale));` — visões, diálogos Tier 2, arcos, erro/sucesso.
  - `--dur-xslow: calc(480ms * var(--motion-scale));` — transições expressivas raras (lote, tema).
  - `--dur-hero: calc(800ms * var(--motion-scale));` — exclusivo para introdução (`#boot`) e marcos Tier 3.
  - **Regra de saída:** `--dur-exit-fast: calc(80ms * var(--motion-scale))`, `--dur-exit-base: calc(130ms * var(--motion-scale))`, `--dur-exit-slow: calc(210ms * var(--motion-scale))` (60% a 66% da duração de entrada).
- **Curvas (Slow In / Slow Out):**
  - `--ease-standard: cubic-bezier(0.4, 0, 0.2, 1);` — mover dentro da tela.
  - `--ease-decel: cubic-bezier(0.05, 0.7, 0.1, 1);` — **ENTRAR** na tela (desaceleração orgânica).
  - `--ease-accel: cubic-bezier(0.3, 0, 0.8, 0.15);` — **SAIR** da tela (aceleração limpa).
  - `--ease-emphasized: cubic-bezier(0.2, 0, 0, 1);` — transições espaciais grandes (visões, painéis).
  - **Proibido:** `linear` fora de loops contínuos (spinner, barra indeterminada, shimmer) e `ease` genérico do navegador.
- **Molas físicas (solver RK4/semi-implícito em `motion.js` + fallback CSS `linear()`):**
  - `spring-snappy`: `{ k: 520, c: 36, m: 1 }` → $\zeta = 0{,}79$, overshoot `1,8%` (UI frequente Tier 1, destaque de busca, botões).
  - `spring-standard`: `{ k: 380, c: 30, m: 1 }` → $\zeta = 0{,}77$, overshoot `2,3%` (diálogos, toggles, popovers).
  - `spring-bouncy`: `{ k: 320, c: 22, m: 1 }` → $\zeta = 0{,}62$, overshoot `8,7%` *(ajustado de `c=20` para `22` garantindo estritamente $\zeta \in [0{,}6; 0{,}9]$ e overshoot $\le 12\%$; momentos de destaque Tier 2/3)*.
  - `spring-heavy`: `{ k: 200, c: 27.5, m: 1.2 }` → $\zeta = 0{,}89$, overshoot `0,2%` *(ajustado de `c=28` para `27.5` garantindo $\zeta \le 0{,}9$; painéis grandes e gavetas)*.
- **Squash (preservando volume $s_y = 1 / s_x$):**
  - `--squash-sm: 0.03;` (`scaleX(1.03) scaleY(0.9709)`)
  - `--squash-md: 0.08;` (`scaleX(1.08) scaleY(0.9259)`)
  - `--squash-lg: 0.15;` (`scaleX(1.15) scaleY(0.8696)` — exclusivo para toggle, sucesso e introdução).
- **Stagger:** `--stagger-step: 24ms;`, máximo `8` itens, total `<= 192ms` (`<= 240ms`).
- **Elevação (Solid Drawing — luz fixa do canto superior esquerdo):**
  - `--elev-e0`: superfície em repouso (sem sombra externa; filete especular superior `rgba(255,255,255,0.08)`).
  - `--elev-e1`: cards/controles elevados (`4px 8px 20px -6px rgba(2,6,23,0.42)`, brilho superior esquerdo `rgba(186,230,253,0.18)`).
  - `--elev-e2`: popovers, autocomplete, toasts, HUD (`8px 18px 40px -10px rgba(2,6,23,0.58)`, borda especular `rgba(186,230,253,0.28)`).
  - `--elev-e3`: diálogos/modais, Configurações, item arrastado (`12px 28px 64px -12px rgba(2,6,23,0.72)`, rim superior esquerdo `rgba(255,255,255,0.42)`).

---

## 2. FASE 0 — Estudo Aplicado dos 12 Princípios Clássicos da Animação

### 2.1 Squash and Stretch (Compressão e Estiramento)
- **(a) Definição:** Deformação elástica durante aceleração ou impacto mantendo a área/volume constante ($s_y = 1 / s_x$), transmitindo peso e resposta física viva.
- **(b) Aplicação concreta no Prescript:**
  - Thumb de vidro do toggle **Manter-me conectado** (`#login-keep-connected`) e switches em Configurações (`.sp-switch`): estica `+15%` no eixo X durante o curso (`scaleX(1.15) scaleY(0.87)`) e comprime levemente ao assentar.
  - Botões primários (`#add-btn`, `#btn-print`, botões principais de modais): ao pressionar (`pointerdown`), achata em `scaleX(1.02) scaleY(0.98)` (ou `1.02 / 0.96` com volume aproximado) e solta com `spring-snappy`.
  - Card de evento arrastado na **Agenda** (`.ag-event.is-dragging`): estiramento dinâmico proporcional à velocidade (até `--squash-md`, eixo da direção).
  - **Toasts** (`.cyber-toast`): micro-compressão (`--squash-sm`) ao "pousar" no canto superior direito.
  - **Lente/gota da introdução** (`#boot .pi-lens-core`): estiramento fluido na entrada Tier 3 (`--squash-lg`).
- **(c) Valores/tokens:** `--squash-sm (0.03)`, `--squash-md (0.08)`, `--squash-lg (0.15)`, `--dur-instant (80ms)`, `spring-snappy`, `spring-standard`. Fórmula obrigatória `sy = 1 / sx`.
- **(d) Anti-padrões a evitar:** Nunca aplicar squash em blocos de texto, linhas de tabela, monografias do Manual, nomes de pacientes, nem na folha A4 impressa; nunca distorcer sem preservar volume; nunca aplicar em ações disparadas por atalho de teclado.
- **(e) Como será testado:** Inspeção em câmera lenta (`?slowmo=5`, Auditoria H) medindo `getComputedStyle(el).transform` nos quadros de pressão/curso/pouso e validando $|s_x \cdot s_y - 1| < 0{,}04$; checagem em `prefers-reduced-motion` garantindo escala `1`.

### 2.2 Anticipation (Antecipação / Wind-up)
- **(a) Definição:** Pequeno movimento na direção oposta imediatamente antes da ação principal (60–90 ms), preparando o olhar do usuário para o que vai acontecer.
- **(b) Aplicação concreta no Prescript:**
  - **Botões primários** (`#btn-print`, `#add-btn`, confirmar lote — Tier 1/2): afundam levemente (`translateY(1.5px) scale(1.02, 0.96)`) no `pointerdown` antes do disparo no `pointerup`.
  - **Diálogos e janelas** (`#settings-pro-modal`, LME, SOS Internamento — Tier 2): recuam `3px` em Y (`translateY(-3px) scale(0.97)`) durante `65ms` antes de expandir com `spring-standard`.
  - **Remoção de item da receita** (`.item-row.is-removing` — Tier 1): contrai `2%` (`scale(0.98)`) por `60ms` antes de deslizar/recolher e acionar o toast "Desfazer".
  - **Toggle "Manter conectado"** (Tier 2): thumb estica `+15%` e fica mais translúcido antes de atravessar o trilho.
- **(c) Valores/tokens:** `--dur-instant (80ms)` (faixa real `60–80ms`), `--ease-accel`, `MOVIMENTO_ADAPTATIVO` remove anticipation após 3 repetições.
- **(d) Anti-padrões a evitar:** **Proibido em Tier 0** (digitar, hover, foco, steppers `+/-`, abas, selecionar linha de busca); nunca atrasar o disparo lógico da ação (a lógica clínica dispara no clique, o wind-up ocorre no `pointerdown` ou nos primeiros 60ms visuais sem bloquear entrada).
- **(e) Como será testado:** Gravação em `?slowmo=5` verificando pose de antecipação visível em Tier 1–3 e ausente em Tier 0; teste de movimento adaptativo (4ª repetição sem wind-up).

### 2.3 Staging (Encenação e Foco Único)
- **(a) Definição:** Direcionar a atenção para um único ponto de ação por vez, mantendo o restante estável e revelando elementos em hierarquia clara.
- **(b) Aplicação concreta no Prescript:**
  - **Ordem de revelação universal:** Contêiner (`0ms`) → Conteúdo principal (`+40ms`) → Ações/elementos secundários (`+80ms`).
  - **Modais/Diálogos** (Configurações, LME, SOS, Favoritos, Relatórios): scrim `rgba(7, 12, 26, 0.55)` em fade rápido (`--dur-fast` / `160ms`, **sem animar `backdrop-filter`**), janela no centro como foco único.
  - **Adicionar medicamento (`#add-btn`):** durante o voo em arco do item até `#ui-items-list`, os demais campos permanecem estáticos.
  - **Troca de visão:** `#prescript-nav-sidebar` fica perfeitamente imóvel como âncora espacial; apenas o conteúdo da visão muda.
- **(c) Valores/tokens:** `--scrim-bg: rgba(7, 12, 26, 0.55)`, `--stage-content-delay: 40ms`, `--stage-secondary-delay: 80ms`. Limite estrito: máximo `1` animação primária + `1` secundária simultâneas.
- **(d) Anti-padrões a evitar:** Animar todos os cards da tela ao mesmo tempo; animar `backdrop-filter: blur(...)` no scrim; roubar foco visual durante digitação de dose ou nome do paciente.
- **(e) Como será testado:** Revisão em câmera lenta 5× conferindo contagem máxima de 1 primária + 1 secundária por transição e auditoria CSS confirmando zero animação em `backdrop-filter`.

### 2.4 Straight Ahead × Pose to Pose
- **(a) Definição:** **Pose to Pose** define estados-chave explícitos interpolados por curva/mola (ideal para UI determinística); **Straight Ahead** simula física quadro a quadro (ideal para arrasto e inércia).
- **(b) Aplicação concreta no Prescript:**
  - **Pose to Pose:** todas as transições de interface (troca de visão, modais, dropdown de medicamentos, barra lateral, toggle, toast, erro, sucesso) seguem o ciclo documentado de 5 poses (`repouso → antecipação → ação → overshoot → assentamento`) via `Motion.runPoses(...)`.
  - **Straight Ahead:** reordenação drag-and-drop de itens da receita (`rx-reorder.js`), arrastar/redimensionar eventos na **Agenda** (`agenda-ui.js`), arrastar janela do **Chat de Suporte** (`suporte-chat.js`), pan/zoom da folha A4 (`preview-zoom.js`) e rastro óptico do menu inicial (`prescript-cursor-fx.js`).
- **(c) Valores/tokens:** Sequenciador `Motion.poses(el, poses, opts)` + solver físico `Motion.spring(state, target, preset)` em `motion.js`, sempre interrompível e redirecionável a partir da posição/velocidade atuais.
- **(d) Anti-padrões a evitar:** Misturar keyframes rígidos não canceláveis em gestos de arraste; reiniciar animações a partir do estado "zerado" quando interrompidas no meio (causa salto visual).
- **(e) Como será testado:** Auditoria F (10 cliques rápidos seguidos em barra lateral, dropdown, segmentado, modais e toggles verificando continuidade sem pulo nem estado travado) e auditoria H (poses visíveis em 5×).

### 2.5 Follow Through e Overlapping Action (Continuidade e Sobreposição)
- **(a) Definição:** Partes secundárias continuam se movendo e assentam ligeiramente após o elemento principal parar, criando fluidez orgânica sem rigidez mecânica.
- **(b) Aplicação concreta no Prescript:**
  - **Botões primários e itens do menu:** ícone interno (`.sidebar-nav-icon`, `.btn-print-icon-box`) assenta `+45–55ms` depois do corpo do botão.
  - **Diálogos e painéis:** conteúdo interno segue o contêiner com atraso de `+40ms`; sombra e brilho especular acompanham a elevação em sobreposição.
  - **Listas (Pacientes, Medicamentos, Moradores RT):** entrada em cascata (`--stagger-step: 24ms`, máx. 8 itens).
  - **Soltar arraste** (Agenda, reordenar receita, janela do chat): inércia suave ao soltar, assentando no slot final via `spring-snappy` ($\zeta \in [0{,}7; 0{,}8]$).
- **(c) Valores/tokens:** `--follow-icon-delay: 48ms`, `--stage-content-delay: 40ms`, `--stagger-step: 24ms`, `MAX_STAGGER_ITENS: 8`, `spring-snappy` ($\zeta=0{,}79$) / `spring-standard` ($\zeta=0{,}77$).
- **(d) Anti-padrões a evitar:** Stagger longo (`> 240ms` total) em listas com 50 medicamentos; atraso no conteúdo que impeça o usuário de ler ou clicar imediatamente.
- **(e) Como será testado:** Câmera lenta 5× conferindo defasagem de `+40–60ms` entre contêiner, ícone e conteúdo; verificação de que `totalStagger <= 240ms`.

### 2.6 Slow In e Slow Out (Aceleração e Desaceleração)
- **(a) Definição:** Nenhum objeto real começa ou para em velocidade constante: movimentos aceleram ao partir e desaceleram ao chegar.
- **(b) Aplicação concreta no Prescript:**
  - **Entrar** (popovers, dropdown, toasts, visões, diálogos): `--ease-decel` (entra rápido, pousa macio).
  - **Sair** (fechar modal, dispensar toast, remover item, recolher rótulos): `--ease-accel` em `60–70%` do tempo de entrada.
  - **Mover na tela** (pílula do segmentado, destaque ativo na lista, barra de zoom): `--ease-standard` ou mola física.
  - **Transições amplas** (troca de visão, painel Configurações): `--ease-emphasized`.
  - **Únicas exceções `linear` permitidas:** spinners de carregamento (`.loader`, `#boot .pi-orbit-svg`), barras indeterminadas e shimmer de skeleton (`.ps-bone`).
- **(c) Valores/tokens:** `--ease-standard`, `--ease-decel`, `--ease-accel`, `--ease-emphasized`.
- **(d) Anti-padrões a evitar:** Uso de `linear` em transições finitas (ex.: `width 100ms linear` encontrado na Auditoria Fase 1 em `#boot .pi-filament-fill`); uso do `ease` padrão do navegador (213 ocorrências encontradas na Fase 1).
- **(e) Como será testado:** Auditorias A e B (busca automatizada em todas as stylesheets confirmando `0` ocorrências de `ease` solto e `0` `linear` fora de animações infinitas).

### 2.7 Arcs (Trajetórias em Arco)
- **(a) Definição:** Deslocamentos longos (`>= 24 px`) seguem curvas suaves em vez de linhas retas robóticas; deslocamentos curtos (`< 24 px`) permanecem retos.
- **(b) Aplicação concreta no Prescript:**
  - **Adicionar medicamento (`#med-search` / `#add-btn` → `#ui-items-list`):** ghost chip voa em arco parabólico (`360ms`, X com `--ease-decel`, Y com `--ease-standard` ou `offset-path` quadrático) até a nova linha da lista.
  - **Selecionar item na lista de medicamentos (`.ac-item` → chip no campo `#med-search-field`):** micro-voo em arco (`320ms`).
  - **Carregar receita do Prontuário → Prescrição (`Usar última`):** arco sutil da linha até o cabeçalho da prescrição (`360ms`).
  - **Favoritar medicamento (`#btn-fav-filter` / estrela):** pulso + micro-arco até o ícone de favoritos (`340ms`).
  - **Popovers ancorados no gatilho** e **toasts**: leve arco na chegada (`translateX` + `translateY` com curvas distintas).
- **(c) Valores/tokens:** `Motion.flyArc(fromEl, toEl, opts)` (`320–420ms`, `arcHeight: 28–48px`), eixos X/Y desacoplados (`--ease-decel` em X, `--ease-standard` em Y).
- **(d) Anti-padrões a evitar:** Trajetórias curvas em micro-deslocamentos (`< 24px`, como hover de texto ou stepper); bloquear o clique ou o foco do próximo campo enquanto o arco voa (o dado já entra imediatamente na receita e o foco vai ao próximo campo).
- **(e) Como será testado:** Câmera lenta 5× rastreando a curva $(x(t), y(t))$ do voo de "Adicionar medicamento" e verificando desvio parabólico real e não bloqueio de interação.

### 2.8 Secondary Action (Ação Secundária)
- **(a) Definição:** Micro-reforços visuais ou táteis que confirmam e enriquecem a ação principal sem competir por protagonismo.
- **(b) Aplicação concreta no Prescript:**
  - **Contador de itens (`#items-count-badge`):** efeito odômetro ("rola" verticalmente ao incrementar/decrementar).
  - **Barra "Imprimir e registrar" (`#btn-print`):** quando o 1º medicamento entra, a barra "acende" com varredura especular azul-safira (`240ms`); ao concluir impressão, check SVG se desenha (`stroke-dashoffset` em `--dur-slow` `320ms`).
  - **Botões primários (`#add-btn`, `#btn-print`):** varredura especular sutil + onda radial discreta no ponto do clique.
  - **Vibração tátil curta:** `navigator.vibrate?.(8)` em toggles, adicionar medicamento e sucesso em dispositivos compatíveis.
  - **Tooltips** (barra lateral recolhida, ícones auxiliares): atraso intencional de `400ms` antes de aparecer (não atrapalha passagens rápidas do cursor).
- **(c) Valores/tokens:** `--dur-fast (120ms)`, `--dur-base (200ms)`, `--dur-slow (320ms)`, `--tooltip-delay: 400ms`, `Motion.haptic(8)`.
- **(d) Anti-padrões a evitar:** Ripple em todo botão pequeno de tabela/stepper; ação secundária mais chamativa ou longa que a principal; tooltip instantâneo que pisca ao cruzar a tela.
- **(e) Como será testado:** Inspeção visual em 1× e 5× verificando odômetro no `#items-count-badge`, desenho do check na impressão e delay de `400ms` em tooltips.

### 2.9 Timing (Ritmo "Snappy" e Peso)
- **(a) Definição:** A duração comunica massa e importância: elementos pequenos e frequentes são ultrarrápidos; painéis grandes e eventos raros têm peso maior, sempre sem lentidão artificial.
- **(b) Aplicação concreta no Prescript:**
  - Micro-interações (hover, foco, pressão, steppers): `80–120 ms` (`--dur-instant`, `--dur-fast`).
  - Componentes (autocomplete, segmentado, chips, popovers, reordenar): `160–240 ms` (`--dur-base`).
  - Troca de visão e diálogos (Prescrição/Pacientes/Agenda/Manual/RT, Configurações, LME): `260–360 ms` (`--dur-slow`).
  - Momentos raros (introdução `#boot`, conclusão de lote): `480–850 ms` (`--dur-xslow`, `--dur-hero`).
  - Saídas sempre `60–70%` da duração da entrada.
- **(c) Valores/tokens:** Exclusivamente `--dur-instant`, `--dur-fast`, `--dur-base`, `--dur-slow`, `--dur-xslow`, `--dur-hero` e `--dur-exit-*`.
- **(d) Anti-padrões a evitar:** Durações `> 400ms` em ações frequentes (ex.: 536 regras `> 400ms` detectadas na Fase 1); pausas artificiais (`setTimeout` cosmético atrasando abertura de tela).
- **(e) Como será testado:** Auditoria G (durações medidas por Tier dentro do teto) e Auditoria D (`INP p75 <= 200ms`, feedback `<= 100ms`).

### 2.10 Exaggeration (Feedback Exagerado Calibrado ao Contexto Clínico)
- **(a) Definição:** Acentuar deliberadamente sinais críticos (erro, sucesso, ação destrutiva) para leitura imediata, mantendo sobriedade profissional no fluxo contínuo.
- **(b) Aplicação concreta no Prescript:**
  - **Erro de validação** (imprimir sem paciente, dose inválida, senha incorreta): tremida horizontal de `6px`, `3 ciclos`, `320ms` + borda vinho dessaturado `#c9768a` + foco automático no campo + mensagem textual clara.
  - **Sucesso de impressão / salvamento:** pulso de escala `1.06` + desenho do check em `320ms` + toast com pouso suave.
  - **Ação destrutiva confirmada** (`#clear-all`, excluir evento/paciente): leve encolhimento (`scale(0.95)`) + pulso visual curto antes de limpar + toast com "Desfazer".
  - **Botão primário solto:** overshoot sutil de `4–8%`.
- **(c) Valores/tokens:** `@keyframes mShakeError` (`6px`, 3 ciclos, `--dur-slow`), `--color-error-clinical: #c9768a`, `--dur-slow (320ms)`, `spring-snappy` / `spring-bouncy`.
- **(d) Anti-padrões a evitar:** Confete, partículas explosivas, balançar o aplicativo inteiro, bounce infantil em listas de pacientes ou campos de texto.
- **(e) Como será testado:** Disparo de erro sem paciente e impressão em 1× e 5× verificando amplitude exata (`6px`, 3 ciclos, `320ms`) e fallback reduced-motion (somente borda `#c9768a` + texto).

### 2.11 Solid Drawing (Volume, Luz Consistente e 3D Sutil)
- **(a) Definição:** Tratar superfícies de vidro como objetos físicos coerentes: mesma direção de luz, sombras proporcionais à elevação e ordem de camadas (`z-index`) respeitada.
- **(b) Aplicação concreta no Prescript:**
  - **Luz única vinda do canto superior esquerdo** em todos os cards Liquid Glass (`#prescript-nav-sidebar`, `#prescription-pro-sidebar`, modais, popovers, toasts).
  - **Elevação sincronizada (`e0` → `e3`):** ao levantar um item (drag na receita/Agenda, abrir modal/popover), a sombra cresce e suaviza (via opacidade de pseudo-elemento `::before`/`::after` — **nunca** animando `box-shadow` diretamente em elementos grandes!) enquanto o brilho especular superior esquerdo intensifica.
  - **Perspectiva sutil (`perspective: 1200px`, `rotateX/Y <= 6°`):** restrita apenas a momentos de destaque (card de login `#prescript-login-card` e entrada Tier 3).
- **(c) Valores/tokens:** `--elev-e0`, `--elev-e1`, `--elev-e2`, `--elev-e3`, `--light-angle: 135deg`, `--perspective-hero: 1200px`.
- **(d) Anti-padrões a evitar:** Animar `box-shadow` diretamente em cards grandes (98 ocorrências encontradas na Fase 1); cartões de vidro deslizando sem pista de elevação; rotação 3D em formulários clínicos.
- **(e) Como será testado:** Auditoria B (zero animação de `box-shadow` em elementos grandes) + inspeção visual da coerência da luz superior esquerda nos 4 níveis `e0–e3`.

### 2.12 Appeal (Identidade do Movimento — "Líquida e Precisa")
- **(a) Definição:** Coerência estética e personalidade reconhecível que gera calma, confiança clínica e prazer tátil no uso diário.
- **(b) Aplicação concreta no Prescript:**
  - Assinatura **"vidro óptico fluido + precisão cirúrgica"**: pílula ativa Liquid Glass deslizante, brilho especular azul-gelo (`#7cc8ff`) que reage ao movimento sem ofuscar o texto, transições direcionais alinhadas à hierarquia espacial da barra lateral e mesma gramática física em todas as telas (Prescrição, Internamento, Prontuário, Residências, Agenda, Manual e Configurações).
- **(c) Valores/tokens:** Paleta 100% azul (`#7cc8ff` / `var(--accent)`), molas unificadas (`spring-*`), curvas unificadas (`--ease-*`). Temas mudam apenas cores; o movimento permanece idêntico.
- **(d) Anti-padrões a evitar:** Misturar estilos (ex.: um modal dar bounce elástico, outro cortar seco e outro girar); poluição luminosa sobre dados do paciente.
- **(e) Como será testado:** Checklist cruzado entre as 6 visões principais e os temas (`Modern Executive`, `Executive Blue`, `Dark Charcoal`, `Classic Light`, `True Black`) garantindo física idêntica.

---

## 3. FASE 0 — Estudo Aplicado das 7 Leis de UX

### 3.1 Lei de Fitts (Áreas de Clique Maiores e Alvos Estáveis)
- **(a) Definição:** O tempo para atingir um alvo depende da distância e do tamanho do alvo; alvos maiores, mais próximos e imóveis reduzem drasticamente erros e fadiga motora.
- **(b) Aplicação concreta no Prescript:**
  - Todo elemento interativo passa a ter área clicável `>= 40x40 px` com mouse e `>= 44x44 px` em toque (`@media (pointer: coarse)`), usando tamanho real ou pseudo-elemento expansor invisível (`::after { inset: -8px }`) sem sobrepor vizinhos.
  - Corrige os **71 alvos `< 40px`** detectados na tela de Prescrição (ex.: `#sidebar-collapse-btn` `32→40px`, `.spin-btn-circle` `28→40px` via hit-area, `#btn-voice-prescribe`/`#btn-fav-filter`/`#btn-copy-prescription`/`#clear-all` `32→40px`, botões do HUD de zoom `pz-btn` `28/36→40px`, `#sidebar-profile-more-btn` `23→40px`, botões de fechar modais `40x40px`), além de Pacientes (49), Agenda (123) e Manual (104).
  - Espaçamento `>= 8px` entre alvos adjacentes; botões primários (`#add-btn`, `#btn-print`) `>= 44px` de altura em posição fixa e previsível; linhas inteiras da sidebar, listas e tabelas clicáveis; alças de arrasto `32–40px`; popovers ancorados junto ao gatilho.
  - **Alvo estável:** hover pode escalar visualmente (`scale(1.03)`) sem alterar layout/posição da área clicável; nenhum botão/linha foge sob o cursor.
- **(c) Valores/tokens:** `--hit-min-mouse: 40px`, `--hit-min-touch: 44px`, `--hit-gap-min: 8px`, classe utilitária `.m-hit-expand` (`::after`).
- **(d) Anti-padrões a evitar:** Ícones clicáveis de 23–28px sem expansão de hit-area; botões que se deslocam durante animação de layout; dois botões destrutivos colados sem folga.
- **(e) Como será testado:** Auditoria C (script exato do prompt retornando lista vazia ou apenas exceções documentadas com `::after` expandido verificado via geometria).

### 3.2 Lei de Hick (Menos Escolhas Visíveis, Decisão Mais Rápida)
- **(a) Definição:** O tempo de decisão cresce logaritmicamente com o número de opções simultâneas; agrupar, priorizar e revelar progressivamente acelera o raciocínio clínico.
- **(b) Aplicação concreta no Prescript:**
  - Máximo de **7 opções visíveis** por menu, controle segmentado ou grupo de ações:
    - Controle segmentado `#pro-mode-segmented`: 3 opções (`Lote`, `Frações`, `Data`).
    - Menu principal da barra lateral: agrupado semanticamente em **Atendimento** (`Prescrição`, `Internamento`, `Pacientes`, `Residências`, `Agenda`, `Medicamentos` — 6 itens) e **Ferramentas & Sistema** (`Relatórios`, `Favoritos`, `Notificações`, `Configurações`, `Ajuda` — 5 itens, com divisor visual claro).
    - Menu de filtros do Prontuário: 5 chips (`Todos`, `Hoje`, `7 dias`, `30 dias`, `Fixados`).
  - **Revelação progressiva:** `#ward-inline-bar` só aparece em Internamento; opções de lote/frações/data só abrem quando ativadas; paleta `Ctrl+K` absorve ações secundárias; exatamente **1 ação primária** por tela (`Imprimir e registrar` na Prescrição).
  - Presets de 1 clique e defaults inteligentes (último uso / posologias frequentes / favoritos no topo da busca).
- **(c) Valores/tokens:** `MAX_OPCOES_GRUPO: 7`; hierarquia visual de 1 CTA primário por visão.
- **(d) Anti-padrões a evitar:** Barras com 10+ botões soltos sem agrupamento; múltiplos botões primários azuis fortes competindo na mesma tela.
- **(e) Como será testado:** Auditoria K inspecionando todos os menus, barras de ferramentas, segmentados e grupos de botões confirmando `<= 7` opções por grupo.

### 3.3 Lei de Miller (Blocos de Informação de 5–9 Itens)
- **(a) Definição:** A memória de trabalho retém cerca de $7 \pm 2$ blocos; agrupar itens e formatar números em blocos reduz carga cognitiva e erros de prescrição.
- **(b) Aplicação concreta no Prescript:**
  - **Configurações (`settings-pro.js`):** mantém 12 páginas rigidamente agrupadas em **4 grupos de 3** (`Sistema & Design`, `Corpo Clínico`, `Prescrição & Integração`, `Banco & Segurança`), adicionando a opção **Movimento** (`Completo | Reduzido | Mínimo`) dentro de `Aparência & Tema`.
  - **Formatação em blocos (chunking):** CNS formatado `3-4-4-4` (`700 0000 0000 0000`), CPF `3-3-3-2`, telefone `(75) 3612-6600`, datas `dd/mm/aaaa`.
  - **Listas longas:** Prontuário agrupado por período (`Hoje`, `Esta semana`, `Anteriores`), Manual agrupado por classe terapêutica, busca de medicamentos com `content-visibility: auto` e limite paginado/virtualizado.
  - **Reconhecer em vez de lembrar:** paciente ativo, unidade atual, favoritos e recentes sempre visíveis sem depender de memória.
- **(c) Valores/tokens:** Helpers `Motion.formatCNS()`, `Motion.formatDateCanonical()`, `content-visibility: auto` em listas longas.
- **(d) Anti-padrões a evitar:** Sequências contínuas de 15 dígitos de CNS sem espaços; listas planas sem cabeçalhos; formulários monolíticos sem seções.
- **(e) Como será testado:** Auditoria K conferindo grupos de Configurações (4×3), formatação em blocos de CNS/datas/telefone e seções no formulário.

### 3.4 Limiar de Doherty (Resposta em até 400 ms)
- **(a) Definição:** A produtividade e o estado de fluxo se mantêm quando o sistema responde abaixo de 400 ms, com confirmação visual imediata em até 100 ms.
- **(b) Aplicação concreta no Prescript:**
  - `0–100 ms`: resposta tátil instantânea (`--dur-instant: 80ms`) em qualquer clique/tecla sem loader.
  - `100–400 ms`: transições de componente/visão suaves (`160–360ms`).
  - `> 400 ms`: skeleton ou progresso exibido **somente após 300 ms** (`DOHERTY_LOADER_APOS_MS`) via `Motion.withSmartLoader(promise, opts)` — evita flash de skeleton em cargas rápidas.
  - `> 1 s`: barra de progresso com mensagem contextual; `> 10 s`: botão de cancelar.
  - **UI otimista e não bloqueante:** nenhuma animação usa `pointer-events: none` no container pai nem bloqueia o próximo clique; entradas/saídas são interrompíveis; zero `setTimeout` artificial atrasando ações.
- **(c) Valores/tokens:** `DOHERTY_FEEDBACK_MS = 100`, `DOHERTY_LOADER_APOS_MS = 300`, `INP p75 <= 200ms`.
- **(d) Anti-padrões a evitar:** Skeleton piscando por 80ms em operações locais instantâneas; `longtask > 50ms` durante transições; travar clique enquanto animação termina.
- **(e) Como será testado:** Auditoria D com `PerformanceObserver` (`event` para INP e `longtask` > 50ms) durante interações reais em Chrome DevTools/CDP.

### 3.5 Lei de Postel (Liberal na Entrada, Conservador na Saída)
- **(a) Definição:** Aceitar entradas humanas variadas e imperfeitas com tolerância, normalizando sempre para saídas canônicas previsíveis — tanto em dados quanto em gestos.
- **(b) Aplicação concreta no Prescript:**
  - **Normalizador clínico (`Motion.postel`):**
    - **Datas** (campo de data da receita / Agenda): aceita `"12/11"`, `"12 11 26"`, `"12-11-2026"`, `"hoje"`, `"amanhã"` → normaliza para `dd/mm/aaaa` na folha A4 e exibe feedback discreto inline `"Entendi: 12 de novembro de 2026"`.
    - **Doses** (steppers / modo rápido / observação): aceita `"1cp"`, `"1 comp"`, `"0,5"`, `"0.5"`, `"1/2"` → normaliza unidade canônica (`mg`, `mL`, `mcg`, `comprimido`) e exibe `"Entendi: ..."` quando interpretado.
    - **Nomes de paciente** (`#patient-name`): aceita maiúsculas/minúsculas/espaços extras colados → limpa espaços e formata Title Case preservando preposições (`da`, `de`, `do`, `dos`, `das`, `e`).
    - **CNS / CPF:** aceita com ou sem pontuação/espaços → formata em blocos (`3-4-4-4` / `3-3-3-2`).
    - **Busca de medicação:** tolera acentos, maiúsculas e pequenos erros de digitação (fuzzy leve).
  - **Tolerância no movimento:** cliques duplos/repetidos em `#add-btn`, `#btn-print` e abas são idempotentes (guarda anti-duplicação); animações interrompidas nunca deixam `opacity: 0` ou classes presas; fallbacks seguros quando `startViewTransition`, `backdrop-filter` ou `vibrate` não existem.
- **(c) Valores/tokens:** Módulo `Motion.postel` com feedback inline `.m-postel-hint` (`--dur-fast`, `--ease-decel`).
- **(d) Anti-padrões a evitar:** Rejeitar `"0.5"` porque só aceitava `"0,5"`; duplicar item na receita por duplo clique acidental; quebrar layout quando `startViewTransition` não existe.
- **(e) Como será testado:** Auditoria J testando todas as variações de entrada (`"12/11"`, `"12 11 26"`, `"1cp"`, `"0.5"`, CNS sem máscara, texto colado com espaços extras) + duplo clique rápido em `#add-btn`.

### 3.6 Lei de Jakob (Convenções Consagradas)
- **(a) Definição:** Usuários passam a maior parte do tempo em outros apps; respeitar padrões mentais estabelecidos elimina curva de aprendizado.
- **(b) Aplicação concreta no Prescript:**
  - **Teclado universal consistente em todas as telas:** `Esc` fecha modal/popover/dropdown ativo (pilha LIFO gerenciada por `Motion.escStack`), `Enter` confirma, `Tab`/`Shift+Tab` percorre com anel de foco visível `<= 80ms`, `Ctrl+Z` desfaz última remoção/ação suportada, `Ctrl+K` (`Cmd+K` no Mac) abre busca/comandos, `Alt+R` relatórios, `Ctrl+P` imprime.
  - **Espacialidade convencional:** clicar fora fecha popovers/menus; ação primária à direita ou no rodapé de diálogos; `X` fecha no canto superior direito; engrenagem = Configurações; sino = Notificações; popovers nascem no gatilho; em mobile (`<= 768px`), sheets sobem de baixo e toasts aceitam swipe para dispensar.
- **(c) Valores/tokens:** Gerenciador unificado de `Esc` e `Ctrl+Z` em `motion.js` + media queries mobile sheet em `motion.css`.
- **(d) Anti-padrões a evitar:** `Esc` fechar duas coisas ao mesmo tempo ou não fechar o dropdown aberto; botão primário do lado esquerdo do diálogo; inovar em gestos básicos de formulário.
- **(e) Como será testado:** Auditoria L testando `Esc`, `Enter`, `Tab`, `Ctrl+Z`, `Ctrl+K` em Prescrição, Pacientes, Agenda, Manual, Residências e Configurações + verificação de viewport mobile.

### 3.7 Frequência de Uso (Orçamento de Movimento & Movimento Adaptativo)
- **(a) Definição:** Quanto mais frequente uma ação no plantão, menor deve ser a duração e a ornamentação do movimento; ações raras podem ser mais expressivas.
- **(b) Aplicação concreta no Prescript:**
  - **Tier 0** (`<= 120ms`, sem anticipation/stagger, squash mínimo): digitar, hover, foco (`<= 80ms`), selecionar linha, steppers `+/-`, abas, favoritar.
  - **Tier 1** (`160–240ms`, anticipation `<= 60ms`, `spring-snappy`, stagger curto): autocomplete, adicionar item, trocar visão, abrir popovers, trocar morador RT.
  - **Tier 2** (`240–360ms`, follow through, arcs e secondary completos): diálogos, Configurações, imprimir, trocar tema, chat de suporte, erro, toggle.
  - **Tier 3** (`480–900ms`, expressivo completo): introdução (`#boot`), 1º uso, conclusão de impressão em lote.
  - **Movimento Adaptativo (`MOVIMENTO_ADAPTATIVO = true`):** `Motion.freq.track(actionKey)` conta repetições na sessão (`sessionStorage`/memória). A partir da 4ª repetição (`> 3`), reduz `30%` da duração (`scale = 0.7`) e desliga `anticipation` e `stagger` para aquela ação específica. Atalhos de teclado sempre disparam a variante curta (`isShortcut: true`).
- **(c) Valores/tokens:** `Motion.freq` + atributos `data-motion-tier="0|1|2|3"` e `data-motion-adapted="true"`.
- **(d) Anti-padrões a evitar:** Animação de 500ms cada vez que o médico clica `+` no stepper ou troca de paciente pela 20ª vez no turno.
- **(e) Como será testado:** Auditoria G verificando durações por Tier, teste automatizado de 4 repetições confirmando `-30%` e remoção de anticipation/stagger na 4ª vez, e confirmação da variante curta via atalho.

---

## 4. Tabela Completa de Componentes (Item 4 — Todos os 26 Componentes)

| # | Componente | Tier & Justificativa | Gatilho | Poses (Pose-to-Pose / Straight-Ahead) | Duração / Curva ou Mola | Princípios APLICADOS | Princípios NÃO aplicados (e por quê) | Fallback `prefers-reduced-motion` |
|---|---|---|---|---|---|---|---|---|
| 1 | **Introdução (`#boot`)** | **Tier 3** — rara (1× ao abrir sessão) | Boot do app (`PrescriptIntro`) | Repouso → entrada lente/gota → verificação módulos → saída (`800ms` / `Esc` `160ms`) | `--dur-hero (800ms)` / `--ease-emphasized` + `spring-bouncy` | Squash (`--squash-lg`), Staging, Follow Through, Slow In/Out, Secondary, Timing, Solid Drawing, Appeal | Exaggeration excessiva (evitar tom lúdico em app clínico) | Crossfade `120ms` direto ao login, sem partículas/escala |
| 2 | **Card de Login & Seleção de Perfil (`#prescript-login-card`)** | **Tier 2** — ocasional (início/troca turno) | Abertura do menu / alternar Estado A ↔ B | Repouso → recuo `3px` → entrada com perspectiva `<= 4°` → assenta | `--dur-slow (320ms)` / `spring-standard`; saída `200ms` (`--ease-accel`) | Anticipation, Staging, Pose to Pose, Follow Through, Slow In/Out, Solid Drawing, Appeal | Arcs (deslocamento central curto), Exaggeration | Fade de opacidade `120ms`, perspectiva `0°` |
| 3 | **Tela de Loading (`#loading-screen`)** | **Tier 2** — ocasional (transição pós-login) | Pós-autenticação (>300ms Doherty) | Entrada scrim → anel contínuo + barra progresso (`scaleX`) → toast de sessão | Entrada `--dur-base (200ms)` `--ease-decel`; anel `linear` (loop); saída `140ms` `--ease-accel` | Staging, Slow In/Out (entrada/saída), Secondary (toast), Timing, Appeal | Anticipation, Squash, Exaggeration (não atrasar entrada no trabalho) | Barra estática/fade `120ms`, anel sem rotação brusca |
| 4 | **Barra Lateral (`#prescript-nav-sidebar`: recolher/expandir, pílula ativa, tooltips, selo)** | **Tier 1** (pílula/hover) / **Tier 2** (recolher/expandir) | Clique `«`, clique item, hover >400ms | Pílula: posição A → estiramento sutil → `spring-snappy` → assenta; Recolher: `transform/clip`, rótulos saem 60% mais rápido que entram | Pílula `spring-snappy`; recolher `--dur-slow (320ms)` `--ease-emphasized` (rótulos saída `120ms`); tooltip delay `400ms` + `120ms` | Squash (`--squash-sm` na pílula), Staging (âncora fixa), Pose to Pose, Follow Through (ícone +45ms), Slow In/Out, Secondary (tooltip/selo), Solid Drawing, Appeal | Animação de `width` (proibida); Anticipation no hover (Tier 0) | Troca instantânea da pílula (`opacity 100ms`), sem deslizamento/escala |
| 5 | **Troca de Visões (Prescrição, Internamento, Pacientes, Residências, Agenda, Manual)** | **Tier 1** — frequente no plantão | Clique na sidebar ou atalho (`Ctrl+H`, etc.) | Pose A (atual) → Pose B (nova) com deslocamento direcional `16px` + crossfade + `blur(6→0)` opcional só no conteúdo (View Transitions API c/ fallback interrompível) | `--dur-base` a `280ms` (`--ease-decel`/`--ease-accel`); colunas em cascata `24ms` (adaptativo) | Staging, Pose to Pose, Follow Through (colunas +40ms), Slow In/Out, Timing, Appeal | Exaggeration, Squash, Anticipation longa (não atrasar troca clínica) | Crossfade puro `120ms`, `translate: 0`, `blur: 0` |
| 6 | **Controle Segmentado (`#pro-mode-segmented`: Lote / Frações / Data)** | **Tier 0** — muito frequente | Clique ou `Space`/`Enter` | Pílula desliza `A → B` via `transform` (FLIP) + micro-pulso no indicador azul | `--dur-fast (120ms)` / `spring-snappy` | Slow In/Out, Timing, Follow Through (dot indicador), Appeal | Anticipation, Stagger, Exaggeration (Tier 0 exige resposta imediata) | Mudança imediata de cor/borda (`80ms` opacity) |
| 7 | **Busca de Medicação & Dropdown (`#med-search-field`, `.ac-portal`)** | **Tier 1** (abrir/selecionar) / **Tier 0** (navegar `↑↓`) | Foco/digitação, setas, clique/Enter | Abrir: `scale(.98→1) translateY(-4→0)` `160ms` (`--ease-decel`), stagger `16ms` só 1ª abertura; destaque desliza com `spring-snappy`; fechar `100ms` (`--ease-accel`); selecionar: arco `340ms` até chip + foco em "Manhã" | Abrir `160ms`; fechar `100ms`; destaque `spring-snappy`; voo `340ms` | Staging, Pose to Pose, Follow Through, Slow In/Out, Arcs (seleção→chip), Timing, Solid Drawing (`e2`), Appeal | Anticipation na abertura (Doherty: busca precisa abrir na hora); Squash em texto | Aparece/desaparece em `80ms` opacity, sem voo em arco |
| 8 | **Steppers & Presets de Posologia (`.spin-btn-circle`, presets)** | **Tier 0** — muitíssimo frequente | Clique `+/-` ou tecla `↑↓` | Pressão `80ms` (`scale(0.95)`) → número rola em `100ms` (`--ease-decel`) | `--dur-instant (80ms)` / `--dur-fast (120ms)` | Timing (snappy), Secondary (odômetro do número), Solid Drawing | Anticipation, Stagger, Arcs, Exaggeration (Tier 0 puro) | Troca instantânea do valor + destaque de cor |
| 9 | **Botão "Adicionar medicamento" (`#add-btn`) & Voo do Item** | **Tier 1** — frequente (a cada medicação) | Clique ou `Enter` | Pressão `80ms` `scale(1.02, 0.96)` → solta `spring-snappy` (overshoot 4%) → ghost voa em arco (`360ms`) do campo até `#ui-items-list` → assenta + contador rola + `#btn-print` acende | Pressão `80ms`; voo `360ms` (X `--ease-decel`, Y `--ease-standard`); varredura `240ms` | Squash & Stretch (botão), Anticipation (pressão), Staging, Pose to Pose, Follow Through (ícone +50ms), Slow In/Out, Arcs, Secondary (contador + `#btn-print` + `vibrate(8)`), Timing, Appeal | Exaggeration alta (evitar bounce excessivo em fluxo repetido; adaptativo após 3×) | Fade do novo item `120ms` na lista, sem voo em arco nem squash |
| 10 | **Lista de Itens da Receita (`#ui-items-list`: entrar, sair, reordenar, contador)** | **Tier 1** (entrar/sair) / **Straight Ahead** (reordenar) | Adicionar, remover (`×`), arrastar alça | Entrar: `scale(.97→1) translateY(8→0)` + overshoot 4%; Sair: encolhe `2%` (`60ms` anticipation) → `opacity 0 + translateX(-16px)` (`140ms` `--ease-accel`) + FLIP nos irmãos; Reordenar: drag `e3` + FLIP `spring-snappy` | Entrar `220ms`; sair `60ms + 140ms`; FLIP `spring-snappy`; contador `140ms` | Anticipation (remoção), Straight Ahead (arraste), Pose to Pose (entrar/sair), Follow Through (FLIP + inércia), Slow In/Out, Secondary (contador rola), Solid Drawing (`e1→e3` no arraste) | Squash em texto da prescrição | Fade `100ms` e reposicionamento direto sem FLIP longo |
| 11 | **Barra "Imprimir e registrar" (`#btn-print`)** | **Tier 1** (acender) / **Tier 2** (imprimir) | 1º item adicionado; clique / `Ctrl+P` | Desabilitada → habilitada: "acende" com varredura especular `240ms`; Pressionar `80ms` `scale(1.02, 0.96)`; Soltar `spring-snappy`; Sucesso: check SVG `320ms` + pulso `1.06` | Pressão `80ms`; acender `240ms`; sucesso `320ms` (`--dur-slow`) | Squash & Stretch, Anticipation, Follow Through (ícone +50ms), Slow In/Out, Secondary (varredura + check + `vibrate(8)`), Exaggeration (pulso 1.06), Solid Drawing, Appeal | Stagger; em `Ctrl+P` só varredura/check sem squash | Mudança de cor + ícone check imediato (`100ms` opacity) |
| 12 | **Fluxo de Impressão & Lote (`lote-pro.js`)** | **Tier 2** (simples) / **Tier 3** (conclusão de lote) | Imprimir 1 receita ou lote múltiplo | Progresso de lote (`scaleX`) → conclusão com pulso `1.06`, check `320ms` e toast com pouso (`--dur-xslow 480ms` em lote) | Simples `320ms`; lote `480ms` (`--dur-xslow`) | Staging, Pose to Pose, Follow Through, Slow In/Out, Secondary (check + progresso), Exaggeration (calibrada no lote), Appeal | Qualquer animação dentro de `@media print` (100% desativada na impressão!) | Status textual + check estático (`100ms`) |
| 13 | **Folha A4 no Preview (`#preview-container`, `preview-zoom.js`)** | **Tier 0** (zoom/pan) / **Tier 1** (troca página/conteúdo) | Troca de página, modo Internamento/Guia, roda do mouse/drag | Troca de página: deslize direcional `14px` + fade `220ms` (`--ease-decel`); Pan/Zoom: Straight Ahead via inércia `rAF` (desabilitada se travado); Conteúdo: micro-highlight azul `180ms` na linha alterada | Página `220ms` (`--dur-base`); pan/zoom `rAF` contínuo | Straight Ahead (pan/zoom), Pose to Pose (troca folha), Slow In/Out, Solid Drawing (elevação do papel), Timing | Squash/Stretch (nunca distorcer o documento médico A4!), Blur | Troca imediata com fade `100ms`, zoom sem inércia |
| 14 | **Toasts & "Desfazer" (`.cyber-toast`)** | **Tier 2** — feedback de evento | Ação concluída, erro ou remoção c/ Desfazer | Entra em leve arco superior-direito (`240ms`, `--ease-decel`) → micro-pouso (`--squash-sm` `scale(1.03, 0.97)` → `1`); sai em `150ms` (`--ease-accel`); swipe-to-dismiss no mobile | Entrada `240ms`; saída `150ms`; barra de tempo via `scaleX` | Squash & Stretch (pouso leve), Staging, Pose to Pose, Follow Through, Slow In/Out, Arcs, Secondary (ícone/Desfazer), Solid Drawing (`e2`) | Exaggeration excessiva; bloqueio de cliques no app | Fade `120ms` no canto sem arco/compressão |
| 15 | **Chat de Suporte (`#chatWindow`, `suporte-chat.js`)** | **Tier 2** — ocasional | Clique Ajuda/botão bolha, arrastar, minimizar | Nasce a partir do gatilho (`transform-origin` no botão, `scale(.88→1)` `280ms`, `spring-standard`); arrastar: Straight Ahead (`e3`) + inércia ao soltar; minimizar: retrai até bolha (`180ms` `--ease-accel`) | Abrir `280ms`; fechar/minimizar `180ms` | Anticipation leve, Staging, Pose to Pose (abrir/fechar), Straight Ahead (arrastar), Follow Through, Slow In/Out, Solid Drawing (`e2→e3`), Appeal | Stagger longo nas mensagens antigas | Fade `120ms`, arrasto direto sem inércia |
| 16 | **Diálogos & Janelas (LME, Configurações estilo macOS, SOS, Relatórios, Favoritos)** | **Tier 2** — ocasional | Clique sidebar/botão, `Alt+R` | Scrim `rgba(7,12,26,.55)` `160ms`; janela recua `3px` (`60ms` anticipation) → entra com `spring-standard` (`scale .96→1`, `translateY 12→0`); conteúdo segue `+40ms`; fechar `60%` (`180ms` `--ease-accel`) | Scrim `160ms`; abrir `300ms` (`spring-standard`); fechar `180ms` | Anticipation, Staging, Pose to Pose, Follow Through (`+40ms`), Slow In/Out, Solid Drawing (`e3`), Appeal | Animação de `backdrop-filter` no scrim; `width`/`height` | Fade `120ms` do scrim e janela sem escala/recuo |
| 17 | **Troca de Tema (Global — `theme-engine.js`)** | **Tier 2** — ocasional | Seleção de tema em Configurações | View Transitions API (crossfade suave `280ms` `--ease-standard`) ou fallback de transição apenas em `background-color`/`color`/`border-color` (`240ms`, **sem `transition: all`**) | `260ms` (`--dur-slow` curta) | Staging, Slow In/Out, Appeal | Alterar física/tempos por tema (o sistema de movimento é idêntico em todos os temas) | Troca instantânea (`0ms`) sem flash |
| 18 | **Agenda (`#agenda-workspace`: visões, criar/arrastar evento, linha "agora")** | **Tier 1** (trocar dia/semana/mês) / **Straight Ahead** (arrastar evento) | Clique segmentado, drag de evento, modal criar | Troca visão: crossfade direcional `220ms`; arrastar evento: `e3` + estiramento direcional `--squash-md` + solta com `spring-snappy` no slot; linha "agora": pulso sutil do ponto (único loop discreto) | Visão `220ms`; criar evento `280ms` (`spring-standard`); arraste `rAF` | Squash & Stretch (evento arrastado), Straight Ahead (drag), Pose to Pose (visões), Follow Through (assentamento no horário), Slow In/Out, Solid Drawing (`e3`) | Stagger em todas as células de hora (poluição visual) | Troca `100ms` opacity; drag sem stretch; ponto "agora" estático |
| 19 | **Prontuário (`#panel-view-prontuario`: push lista → paciente, carregar receita → prescrição)** | **Tier 1** — frequente | Clique no paciente, botão voltar, "Usar última" | Push lista → detalhe: deslize horizontal `16px` (`240ms`, `--ease-emphasized`) + stagger máx. 6 cartões (`24ms`); voltar inverte direção (`160ms`); "Usar última": arco `340ms` + retorno à prescrição | Push `240ms`; voltar `160ms`; carregar receita `340ms` | Staging, Pose to Pose, Follow Through (cartões), Slow In/Out, Arcs (carregar receita), Timing, Appeal | Exaggeration, Squash em cards de paciente | Crossfade `100ms` sem deslocamento horizontal |
| 20 | **Toggle "Manter conectado" (`#login-keep-connected`) & Switches (`.sp-switch`)** | **Tier 2** — raro/ocasional | Clique ou `Space` | Pressão: thumb estica `+15%` e fica mais translúcido (`65ms` anticipation) → atravessa com `spring-standard` (estica no meio, comprime ao chegar, $s_y=1/s_x$) → trilho inunda de cor a partir do thumb (`320ms`) + `vibrate(8)` | Curso `spring-standard` (~280ms); trilho `320ms` (`--dur-slow`) | Squash & Stretch (`--squash-lg`), Anticipation, Pose to Pose, Follow Through (trilho), Slow In/Out, Secondary (`vibrate(8)`), Solid Drawing, Appeal | Stagger | Troca de posição do thumb sem stretch (`100ms` opacity/color) |
| 21 | **Validações de Erro (`.is-error`, `#patient-inline-error`)** | **Tier 2** — evento de atenção clínica | Impressão sem paciente, campo inválido, erro admin | Tremida horizontal `6px`, 3 ciclos (`320ms`, `--ease-standard`) + borda `#c9768a` + mensagem entra (`160ms` `--ease-decel`) + foco imediato no campo | `320ms` (`--dur-slow`) | Staging (foco no campo), Pose to Pose, Slow In/Out, Exaggeration (6px × 3), Secondary (mensagem + borda) | Bloquear digitação durante a tremida | Somente borda `#c9768a`, foco imediato e mensagem textual (`80ms`) |
| 22 | **Confirmações Inline (limpar receita, excluir morador/evento)** | **Tier 1 / Tier 2** — segurança clínica | Clique em ação destrutiva | Botão expande confirmação inline via `clip-path`/`transform` (`180ms`, `--ease-decel`, sem animar `width`); confirmação executa leve encolhimento (`scale .95` `120ms`) + toast "Desfazer" | Abrir `180ms`; confirmar `120ms`; cancelar `120ms` | Anticipation (confirmação), Staging, Pose to Pose, Slow In/Out, Exaggeration (encolhimento curto), Timing | Animação de `width` (Fitts: vizinhos não podem se mover) | Troca direta do estado do botão (`80ms` opacity) |
| 23 | **Skeletons (`prescript-skeleton.js`)** | **Tier 2** — exibido só se espera `> 300ms` (Doherty) | Carga de workspace ou dados remotos >300ms | Shimmer contínuo (`1.4s linear infinite` — exceção permitida); saída com crossfade `180ms` (`--ease-accel`) e remoção imediata do DOM | Atraso inicial `300ms` (Doherty); saída `180ms` | Staging, Slow In/Out (saída), Timing | `will-change` permanente após saída; exibição em operações `< 300ms` | Fundo estático suave sem shimmer em movimento (`100ms` fade) |
| 24 | **Estados Vazios (`.empty-list-placeholder`, `.pront-history-empty-card`)** | **Tier 1** — contextual | Lista zerada ou Pacientes sem receita selecionada | Entrada calma `translateY(10→0) scale(.98→1)` (`240ms`, `--ease-decel`); sem movimento contínuo | `240ms` (`--dur-base`) | Staging, Slow In/Out, Appeal (calma clínica) | Loop infinito flutuando (distração visual) | Fade `100ms` |
| 25 | **Menus de Contexto, Popovers & Tooltips (`.profile-glass-context-menu`, `#pz-limit-popover`, tooltips)** | **Tier 1** (menus/popovers) / **Tier 0** (tooltips) | Clique direito, botão gatilho, hover >400ms | Nascem ancorados no gatilho (`transform-origin` dinâmico): `scale(.95→1) translateY(4→0)` `160ms` (`--ease-decel`); fecham em `100ms` (`--ease-accel`); tooltips após `400ms` | Abrir `160ms`; fechar `100ms`; tooltip delay `400ms` | Staging, Pose to Pose, Slow In/Out, Secondary (tooltip), Solid Drawing (`e2`), Jakob (ancorado no gatilho) | Anticipation, Exaggeration | Fade `80ms` sem escala |
| 26 | **Rolagem (Barra Fina & Fades de Borda)** | **Tier 0** — contínuo | Scroll em listas e painéis | Thumb discreto (fade `120ms` ao rolar), máscaras de fade superior/inferior por opacidade (`120ms`), `overscroll-behavior: contain` | `120ms` (`--dur-fast`, `--ease-standard`) | Slow In/Out, Solid Drawing, Appeal | Scroll-jacking (nunca sequestrar rolagem nativa) | Sem transição na barra, mantém `overscroll-behavior: contain` |

---

## 5. FASE 1 — Auditoria Real do Estado Atual (Executada em `http://localhost:3000/`)

> Coletado diretamente no Chrome em execução (`scratch/fase1_audit.js`) executando o script oficial da Fase 1 e o script de áreas de clique (7C) sobre os **80 stylesheets** e **24 scripts JS** ativos do Prescript.

### 5.1 Resumo Quantitativo da Auditoria
| Métrica Auditada | Valor Atual (Baseline) | Meta Pós-Refatoração |
|---|---:|---:|
| Regras CSS com `transition` | **960** | 100% com tokens |
| Regras CSS com `animation` | **320** | 100% com tokens |
| Blocos `@keyframes` | **219** | Consolidados e padronizados |
| **Ocorrências sinalizadas pelo script da Fase 1 (`bad`)** | **150** | **0** (excluindo loops `linear` legítimos) |
| └─ `transition: all` | **88** | **0** |
| └─ Propriedades de layout animadas (`width`, `height`, `top`, `left`, `margin`, `padding`) | **44** | **0** |
| └─ `linear` (em transições + loops) | **19** | **0** fora de loops contínuos |
| └─ `box-shadow` animado diretamente | **98** | **0** em elementos grandes |
| └─ Easing `ease` padrão do navegador | **213** | **0** |
| └─ Durações `> 400 ms` | **536** | Apenas Tier 3 / loops contínuos |
| └─ Durações soltas (sem `var(--dur-*)`) | **971** | **0** (100% tokens no `:root`) |
| Blocos `@media (prefers-reduced-motion)` | **27** (parcial) | Cobertura global unificada (`--motion-scale: 0`) |
| Chamadas `requestAnimationFrame` em JS | **64** (em 16 arquivos) | Centralizadas / pausadas em `document.hidden` |
| Web Animations API (`.animate(`) / View Transitions / `vibrate` | **0 / 0 / 0** | Implementados com fallback seguro |
| **Alvos interativos `< 40 px` (Fitts — baseline)** | **Prescrição: 71 · Pacientes: 49 · Agenda: 123 · Manual: 104** | **0** (ou `::after` expandido `>= 40px` / `44px` toque) |

### 5.2 Distribuição das 150 Regras Proibidas (`bad`) por Stylesheet
| Arquivo CSS | Ocorrências `bad` | Principais Defeitos Encontrados |
|---|---:|---|
| `prescription-liquid-glass.css` | **57** | `transition: all` em campos/botões/cards, `box-shadow`, `ease` padrão, valores soltos |
| `enterprise.css` | **27** | `transition: all var(--ds-duration-base)` em `.card`, `#patient-name`, `input`, `.item-row`, `.btn-print`, `.btn-icon`, `.ctx-item` |
| `liquid-glass.css` | **21** | `transition: all`, `width`/`height`/`padding` em botões/sidebar, `box-shadow`, `ease` solto |
| `agenda.css` | **13** | `width`/`height`/`top`/`left` em colunas/drawers/eventos, `transition: all`, `ease` |
| `styles.css` | **6** | `.right-sidebar` (`width 0.3s`), `.control-toggle::after` (`all`), `.stats-progress-fill` (`width 0.6s`), `.stats-rank-fill-bg` (`width 0.5s`), spinners `linear` |
| `preview-zoom.css` | **3** | `width` na barra de preenchimento de zoom (`fillEl`), valores soltos |
| `settings-pro.css` | **3** | `transition: all`, `height`/`width` em controles internos |
| `prescript-intro.css` | **2** | `#boot .pi-filament-fill` (`width 100ms linear` — layout + linear indevido!), `.pi-orbit-svg` (`linear` loop válido) |
| `prontuario-panel.css` | **2** | `height`/`padding` em expansão e valores soltos |
| `lme-studio.css` | **2** | `transition: all` / `width` |
| `residencia-terapeutica.css` | **2** | `width` / `padding` |
| `sidebar-motion-fx.css` | **2** | `width 240ms`, `height 240ms` na pílula ativa/ghost (trocar para `transform: scaleX/scaleY` ou FLIP) |
| Outros (`manual-medicamentos.css`, `rx-reorder.css`, `loading-design-system.css`, inline `#27/#28/#29/#42/#48`) | **10** | `transition: all`, `width`, `top/left` e `linear` |

### 5.3 Inventário das Animações Atuais por Componente (Amostra Consolidada dos 26 Componentes)
| Componente | Gatilho Atual | Propriedades Animadas Atualmente | Duração Atual | Easing Atual | Freq. Estimada | Defeitos Identificados |
|---|---|---|---|---|---|---|
| Introdução (`#boot`, `prescript-intro.css/js`) | Boot | `width` (filamento), `transform`, `opacity` | `100ms–2400ms` | `linear`, `ease-out` | Rara (Tier 3) | `width 100ms linear` (layout + linear), valores soltos |
| Card Login & Parallax (`liquid-lens.css/js`, `prescript-parallax-bg.js`) | Hover, clique, transição | `transform`, `opacity`, `filter`, WebGL2 | `300ms–900ms` | `ease`, `cubic-bezier` solto | Ocasional (Tier 2) | Valores soltos, sem pausa unificada com `--motion-scale` |
| Barra Lateral (`liquid-glass.css`, `sidebar-motion-fx.css/js`) | Hover, clique, recolher | `width`, `height`, `transform`, `opacity`, `box-shadow` | `160–360ms` | `cubic-bezier` solto, `ease` | Muito alta (Tier 0/1/2) | `width`/`height` na pílula e no recolher, `ease` solto, `sidebar-collapse-btn` 32×32px (<40px) |
| Troca de Visões (`sidebar-motion-fx.css`, `agenda.css`, `prontuario-panel.css`) | Clique sidebar | `transform`, `opacity` | `240–380ms` | `cubic-bezier` solto | Frequente (Tier 1) | Sem View Transitions API, valores soltos, sem adaptação por frequência |
| Formulário & Campos (`enterprise.css`, `prescription-liquid-glass.css`) | Focus, hover, input | `all`, `box-shadow`, `border-color`, `background` | `150–250ms` | `ease`, tokens `--ds-*` antigos | Muitíssimo alta (Tier 0) | `transition: all` (88×), `box-shadow` direto, steppers 28×28px (<40px), sem Postel |
| Busca de Medicação (`med-autocomplete.css/js`) | Digitar, `↑↓`, selecionar | `opacity`, `transform`, `background` | `140–200ms` | `cubic-bezier` solto | Frequente (Tier 1) | Sem voo em arco ao selecionar, sem mola real no destaque ativo, valores soltos |
| Botões Primários (`#add-btn`, `#btn-print`) | Hover, clique | `all`, `box-shadow`, `transform` | `180–300ms` | `ease`, `--ds-ease-spring` | Frequente (Tier 1/2) | `transition: all`, sem squash com volume `sy=1/sx`, sem arco no item adicionado, sem check desenhado |
| Lista de Itens (`rx-reorder.css/js`, `enterprise.css`) | Adicionar, remover, arrastar | `all`, `transform`, `top`/`left` | `150–260ms` | `ease` | Frequente (Tier 1) | `transition: all`, sem anticipation de remoção, sem odômetro no contador |
| Preview A4 & Zoom (`preview-zoom.css/js`) | Wheel, drag, página | `transform` (`rAF`), `width` (barra), `opacity` | `rAF` / `180ms` | `ease` | Alta (Tier 0/1) | `width` na barra de zoom, `pz-btn` 28/36px (<40px), `pz-lp-tick` 21×19px |
| Configurações (`settings-pro.css/js`) | Abrir, trocar aba, switch | `all`, `transform`, `opacity`, `background` | `180–320ms` | `ease`, solto | Ocasional (Tier 2) | Sem controle "Movimento (Completo/Reduzido/Mínimo)", sem squash no switch, `transition: all` |
| Agenda (`agenda.css/js`) | Trocar visão, abrir drawer, drag | `width`, `height`, `top`, `left`, `transform` | `130–240ms` | `--ag-ease` solto | Frequente (Tier 1) | 13 regras com layout/all, 123 alvos `< 40px`, sem stretch no evento arrastado |
| Toasts (`.cyber-toast`) | Eventos | `transform`, `opacity` | `260ms` | solto | Ocasional (Tier 2) | Sem arco de entrada nem pouso com squash leve, sem swipe mobile |
| Chat de Suporte (`suporte-chat.js`, `liquid-glass.css`) | Abrir, arrastar, minimizar | `all`, `transform`, `opacity` | `250–350ms` | `ease` | Ocasional (Tier 2) | Não nasce no gatilho, `transition: all`, sem inércia ao soltar |
| Skeletons (`prescript-skeleton.css/js`) | Entrada no app | `opacity`, `transform`, `filter: blur`, shimmer `linear` | `1.3s` / `400ms` | `linear` (ok), `cubic-bezier` solto | Ocasional (Tier 2) | `filter: blur` no overlay, não respeita limiar de 300ms de Doherty em refresh rápido |

### 5.4 Exemplos do Output Cru do Script da Fase 1 (`bad` — amostra)
```text
totalStylesheets: 80 | badTotal: 150 | transition:all: 88 | layoutProp: 44 | boxShadow: 98 | defaultEase: 213 | looseMs: 971
1. prescript-intro.css :: #boot .pi-filament-fill => width 100ms linear
2. styles.css          :: .right-sidebar => width 0.3s cubic-bezier(0.25, 0.8, 0.25, 1)
3. styles.css          :: .control-toggle::after => all
4. styles.css          :: .stats-progress-fill => width 0.6s cubic-bezier(0.16, 1, 0.3, 1)
5. enterprise.css      :: .card, .pro-section => all var(--ds-duration-base) var(--ds-ease-out)
6. enterprise.css      :: input, select, textarea, .pro-input => all var(--ds-duration-base) var(--ds-ease-out)
7. enterprise.css      :: .spin-btns button => all var(--ds-duration-fast) ease
8. enterprise.css      :: .item-row => all var(--ds-duration-fast) ease
9. enterprise.css      :: .pro-btn-solid, .btn-print => all var(--ds-duration-base) var(--ds-ease-spring)
10. sidebar-motion-fx  :: #sidebar-active-indicator => width 240ms, height 240ms
```

### 5.5 Plano de Remoção / Simplificação por Excesso ou Defeito (Resumo para Aprovação)
1. **Eliminar todas as 88 regras `transition: all`** substituindo por listas explícitas (`transform`, `opacity`, `background-color`, `border-color`, `color`).
2. **Eliminar todas as 44 animações de layout (`width`, `height`, `top`, `left`, `margin`, `padding`)** usando `transform: translate3d / scaleX / scaleY`, FLIP (`Motion.flip`) ou `clip-path`.
3. **Eliminar `linear` fora de loops contínuos** (ex.: `#boot .pi-filament-fill` → `transform: scaleX()` com `--ease-decel`) e **todas as 213 ocorrências de `ease` genérico**.
4. **Eliminar animação direta de `box-shadow` em cards grandes** (migrar elevação para opacidade de pseudo-elemento/camada pré-pintada).
5. **Unificar os 971 tempos soltos** nos 6 tokens `--dur-*` multiplicados por `--motion-scale`, com pausa automática em `document.hidden`, auto-degradação se FPS `< 45` por 2s, seletor **Movimento** em Configurações e modo câmera lenta `?slowmo=5`.
6. **Corrigir todos os alvos `< 40px` (Fitts)** com expansão de área de clique (`>= 40×40px` mouse / `>= 44×44px` toque) e `gap >= 8px` sem quebrar a densidade visual do layout.
