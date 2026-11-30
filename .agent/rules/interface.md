---
trigger: glob
globs: 'app/**, componentes/**'
description: Ponte para .claude/rules/interface.md ao alterar interface, estilos, tokens ou componentes em app/ e componentes/.
---

# Interface (`app/` e `componentes/`)

Antes de editar qualquer arquivo em `app/` ou `componentes/`, leia obrigatoriamente `.claude/rules/interface.md` e `docs/especificacao.md` (§2, §5 e §7).

Pontos não negociáveis:

- **Cor (G26) e contraste (G11):** literais de cor apenas em `app/tokens.css` (`--color-sinapse-*`, lidos no canvas via `getComputedStyle`); novas cores anotam a razão de contraste (≥ 4,5:1 texto corrido; ≥ 3:1 texto ≥ 24 px e controles).
- **Foco (G12) e hover/foco (X2):** contorno `:focus-visible` de pelo menos 3 px; todo efeito interativo usa `data-efeito`, `data-ativo` e `useAtivo()` (`componentes/ativo.ts`) estilizado por `[data-ativo="true"]`.
- **Paridade de texto (X3) e movimento reduzido (X4):** texto principal idêntico no modo normal, reduzido e sem JS (decorativos em `aria-hidden` ou `content: attr(...)`); com `data-motion="reduzido"`, página estática e completa (o mascote é a exceção).
- **Rolagem nativa (G15), mobile-first (X1) e padrões proibidos (G22):** sem sequestro de `wheel`/`touchmove` ou `overflow: hidden` no `body`; sem fontes proibidas, `font-mono` em rótulos, `→` (nem em comentário), caixa alta com tracking, `01`/`02`/`03` ou ponto médio; projete em 390×844 e confira 375×667, 768 e 1440.
- **Verificação visual (G25):** mudou a interface, rode `pnpm verificar:screenshots` com `pnpm start` e inspecione cada imagem em `verificacao/screenshots/`.
