---
trigger: glob
globs: 'app/**, componentes/**, lib/**, scripts/**, tests/**'
description: Ponte para .claude/rules/codigo.md com padrões de código limpo, TypeScript 6, React 19/Next.js 16 e JSDoc.
---

# Código limpo, TypeScript e React/Next.js

Antes de criar ou editar código em `app/`, `componentes/`, `lib/`, `scripts/` ou `tests/`, leia obrigatoriamente `.claude/rules/codigo.md`.

Pontos não negociáveis:

- **Modularidade:** separe lógica pura (modelos, geometria, desenho de canvas) dos componentes React em subpastas (`componentes/<modulo>/`); evite componentes acima de ~300 linhas, `useEffect` acima de ~80 linhas e CSS monolítico sem divisão por domínio.
- **TypeScript estrito:** `strict: true` e `erasableSyntaxOnly: true`; proibidos `as any` e `@ts-ignore` (`@ts-expect-error` só com justificativa curta); elimine non-null assertions (`!`) em código novo/modificado e faça checagem explícita de limites e `undefined` em acessos indexados e funções puras exportadas.
- **React 19 / Next.js 16 (`output: 'export'`):** limpeza completa de timers/rAF/listeners/observers e guarda de montagem contra StrictMode em callbacks assíncronos; sem `setState` síncrono em `useEffect` nem dezenas de ref callbacks inline em listas; eventos de canvas filtrados por botão primário/arrasto; timers JS sincronizados com animações CSS.
- **JSDoc e comentários fiéis:** toda função ou componente exportado (e tipos públicos complexos) traz JSDoc conciso em português explicando contrato, porquê, regras e armadilhas (dispensado apenas em funções triviais de 1 linha); sem repetir código, copiar valores literais ou narrar a tarefa/histórico; atualize ou remova comentários quando o trecho mudar.
