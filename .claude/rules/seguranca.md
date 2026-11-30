---
paths:
  - 'app/**'
  - 'componentes/**'
  - 'lib/**'
  - 'scripts/**'
  - 'public/_headers'
  - 'next.config.ts'
  - '.github/**'
  - 'package.json'
  - 'pnpm-workspace.yaml'
---

# Segurança defensiva e cadeia de suprimentos

Práticas aplicáveis à stack estática do projeto (`Next.js 16` com `output: 'export'`, `React 19`, `TypeScript 6`, Cloudflare Pages e GitHub Actions). Sem teoria genérica de backend.

- **Validação nas fronteiras externas.** Não há biblioteca de schema instalada (pacote novo exige motivo no commit): valide toda entrada externa — respostas de API, parâmetros de URL, storage, `JSON.parse` e eventos externos — com **type guards explícitos** em TypeScript antes de usar os dados.
- **Proteção contra XSS e injeções em React/CSS.** São proibidos `dangerouslySetInnerHTML`, `innerHTML`, `outerHTML`, `eval` e `new Function` (se algum caso excepcional exigir HTML dinâmico no futuro, somente após sanitização explícita e revisão). Nunca injete valores não validados em `style` inline ou `style.setProperty()` (somente números finitos, tokens `--color-sinapse-*` ou valores de lista fechada).
- **URLs e links externos.** Valide o protocolo de qualquer URL dinâmica em `href` ou `src`, aceitando apenas `https:` (ou caminhos relativos internos seguros `/...`, `#...`) e bloqueando `javascript:`, `data:` e equivalentes. Todo link com `target="_blank"` deve levar `rel="noopener noreferrer"`.
- **Proteção contra Prototype Pollution.** Ao indexar ou mesclar chaves dinâmicas vindas de fontes externas, use `Map` ou `Object.create(null)` e confira chaves com `Object.hasOwn()`, rejeitando `__proto__`, `constructor` e `prototype`.
- **Cabeçalhos de segurança (`public/_headers`).** Mantenha cabeçalhos de hospedagem exclusivamente em `public/_headers` (validados via `scripts/servir.ts`), incluindo `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy` restritiva e proteção contra clickjacking (`X-Frame-Options` / `frame-ancestors`). Ao configurar CSP, respeite os scripts/estilos inline emitidos pelo `output: 'export'` do Next.js (testando hidratação e estilos no build).
- **Cadeia de suprimentos e CI.** Preserve versões exatas (`save-exact`), `minimumReleaseAge`, `allowBuilds` restrito ao mínimo necessário, `pnpm install --frozen-lockfile` e `pnpm audit --prod --audit-level=high`. Em `.github/workflows/`, declare `permissions:` mínimas, passe campos de PR/issue por `env:` (nunca interpolados direto em `run:`) e **pine todas as GitHub Actions por commit SHA** (com comentário da versão/tag ao lado).
