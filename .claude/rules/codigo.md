---
paths:
  - 'app/**'
  - 'componentes/**'
  - 'lib/**'
  - 'scripts/**'
  - 'tests/**'
---

# Código limpo, TypeScript e React/Next.js

Vale para todo código em `app/`, `componentes/`, `lib/`, `scripts/` e `tests/`. Complementa `conteudo.md`, `interface.md` e `testes.md` sem repetir o que já está neles.

- **Arquitetura e modularidade.** Separe lógica pura (modelos, geometria, formatação, renderização de canvas) dos componentes React e de efeitos colaterais: coloque módulos puros em subpastas (`componentes/<modulo>/`) para facilitar testes e leitura. Trate componentes acima de ~300 linhas, `useEffect` acima de ~80 linhas ou CSS monolítico muito extenso como sinal para extrair módulos ou parciais por domínio.
- **TypeScript 6 estrito.** Mantenha `strict: true` e `erasableSyntaxOnly: true` (sem `enum`, `namespace` nem parameter properties). É proibido `as any` e `@ts-ignore`; `@ts-expect-error` só entra com justificativa técnica curta na mesma linha. Em todo código novo ou modificado, elimine non-null assertions (`!`) usando type guards ou narrowing explícito.
- **Acesso indexado seguro.** Enquanto `noUncheckedIndexedAccess` não estiver ativo no `tsconfig.json` (por impacto legado e `evals/`), trate explicitamente limites e `undefined` em todo acesso indexado de arrays, matrizes e strings em código novo ou modificado, além de validar faixas e entradas em funções puras exportadas (ex.: `NaN`, `Infinity`, strings vazias, índices fora de faixa).
- **React 19 e Next.js 16 (`output: 'export'`).** Prefira Server Components por padrão e mantenha `'use client'` mínimo; nada que exija servidor. Em `useEffect`, limpe sempre timers, `requestAnimationFrame`, listeners e observers, e proteja callbacks assíncronos (como `document.fonts.ready`) com flag de montagem para resistir ao StrictMode. Evite `setState` síncrono dentro de `useEffect` e evite criar dezenas de ref callbacks inline em listas. Em interações de ponteiro no canvas, filtre clique primário e arrasto (`onClick` ou `button === 0` + limiar). Mantenha durações de timers JS sincronizadas com animações/transições CSS e não deixe `transition` ativa em estados parados.
- **Comentários e JSDoc.** Toda função ou componente exportado (e tipos públicos complexos) leva JSDoc conciso em português do Brasil explicando o contrato, o **porquê**, regras do projeto (`X2`, `X3`, `X4`, `G26`, etc.) e armadilhas — só dispensa comentário quando uma função trivial de 1 linha seria mera paráfrase do nome. Nunca repita o óbvio nem copie valores literais de constantes que possam dessincronizar, nunca narre a tarefa/histórico ("novo", "agora", "antes", "alterado") e sempre atualize ou remova comentários existentes quando o trecho mudar.
