---
trigger: glob
globs: 'app/**, componentes/**, lib/**, scripts/**, public/_headers, next.config.ts, .github/**, package.json, pnpm-workspace.yaml'
description: Ponte para .claude/rules/seguranca.md com controles de XSS, validação de fronteiras, Prototype Pollution, cabeçalhos e supply chain.
---

# Segurança defensiva e cadeia de suprimentos

Antes de alterar código da página, scripts, cabeçalhos, dependências ou workflows, leia obrigatoriamente `.claude/rules/seguranca.md`.

Pontos não negociáveis:

- **Fronteiras externas:** valide entradas externas (APIs, URL, storage, `JSON.parse`, eventos externos) em runtime com type guards explícitos (não há lib de schema instalada).
- **XSS, URLs e CSS:** proibidos `dangerouslySetInnerHTML`, `innerHTML`/`outerHTML`, `eval` e `new Function`; bloqueie `javascript:`/`data:` em URLs dinâmicas de `href`/`src`; use `rel="noopener noreferrer"` em todo `target="_blank"`; não injete valores não validados em `style` inline ou `setProperty()`.
- **Prototype Pollution:** use `Map`/`Object.create(null)` e `Object.hasOwn()` ao lidar com chaves dinâmicas externas, rejeitando `__proto__`, `constructor` e `prototype`.
- **Cabeçalhos e supply chain:** mantenha cabeçalhos de segurança em `public/_headers` compatíveis com `output: 'export'`; preserve `save-exact`, `minimumReleaseAge`, `allowBuilds` mínimo, `--frozen-lockfile`, `pnpm audit` e, em `.github/workflows/`, `permissions:` mínimas, entradas de PR via `env:` e GitHub Actions pinadas por commit SHA.
