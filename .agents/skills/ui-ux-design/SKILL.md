---
name: ui-ux-design
description: Cria e revisa interfaces de usuário (UI) e fluxos de experiência (UX) com foco em hierarquia visual, acessibilidade (WCAG AA), design responsivo, design tokens e estados completos de interação. Use sempre que o usuário pedir para projetar telas, componentes, dashboards, landing pages ou melhorar a usabilidade de uma interface.
---

# Diretrizes de Design de UI/UX

## Objetivo
Garantir que toda interface projetada ou codificada tenha clareza visual, consistência de espaçamento, alto contraste, acessibilidade por teclado e cobertura de todos os estados de interação.

## 1. Processo antes de codificar
Antes de escrever CSS/HTML/JSX, defina rapidamente no raciocínio:
1. **Hierarquia de informação:** Qual é a ação principal (CTA primário) e o que é secundário?
2. **Arquétipo da interface:** Dashboard denso, formulário focado, página de marketing ou fluxo mobile?
3. **Tokens base:** Defina variáveis semânticas para cores (`--bg-surface`, `--text-primary`, `--accent`), escalas de espaçamento (múltiplos de 4px ou 8px) e tipografia.

## 2. Regras de UI (Visual e Layout)
* **Sistema de 8pt:** Use espaçamentos consistentes (`4px`, `8px`, `16px`, `24px`, `32px`, `48px`, `64px`). Evite valores arbitrários quebrados.
* **Hierarquia tipográfica:** Limite-se a no máximo 2 famílias tipográficas. Use peso (`font-weight`) e cor antes de aumentar excessivamente o tamanho da fonte. Mantenha largura de leitura entre `55ch` e `75ch` para textos longos.
* **Regra 60-30-10 de cores:** 60% superfície neutra, 30% superfícies secundárias/bordas sutis, 10% cor de destaque (apenas para CTAs principais e indicadores ativos).
* **Alinhamento e agrupamento:** Aplique a Lei da Proximidade — elementos relacionados ficam mais próximos entre si do que de outros grupos.

## 3. Regras de UX (Interação e Estados)
Nunca entregue apenas o "estado ideal" (happy path). Todo componente ou tela interativa deve prever:
* **Default:** Estado inicial limpo.
* **Hover / Focus-visible:** Feedback claro no mouse e anel de foco visível para navegação via teclado (`outline` ou `ring`).
* **Loading:** Skeletons que respeitam o layout final (evitando *Layout Shift*) ou spinners contextualizados.
* **Empty State:** Mensagem orientativa + botão de ação quando não houver dados.
* **Error State:** Mensagem clara próxima ao campo/ação explicando como corrigir (nunca apenas "Erro 500" ou borda vermelha sem texto).
* **Disabled:** Contraste reduzido com `cursor: not-allowed` e atributo `disabled`/`aria-disabled`.

## 4. Acessibilidade (WCAG 2.1 AA) e Mobile
* **Contraste:** Mínimo de `4.5:1` para texto normal e `3:1` para textos grandes e elementos gráficos.
* **Área de toque:** Botões e links interativos devem ter no mínimo `44x44px` em telas touch.
* **Semântica:** Use `<button>` para ações, `<a>` para navegação, `<label>` associado a todo `<input>` e `alt` descritivo em imagens informativas.
* **Responsividade:** Projete *mobile-first* e valide que não há rolagem horizontal indesejada em `360px`.

## 5. Restrições (O que NÃO fazer)
* Não use cores puras (`#000000` ou `#FFFFFF`) em excesso quando tons levemente suavizados melhoram o conforto visual.
* Não dependa apenas de cor para comunicar status (combine cor + ícone + texto).
* Não crie modais dentro de modais ou bloqueios de fluxo sem botão claro de fechar/cancelar.
* Não use placeholders dentro de inputs como substitutos de `<label>`.
