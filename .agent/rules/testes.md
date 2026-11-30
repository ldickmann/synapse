---
trigger: glob
globs: 'tests/**, scripts/**, playwright.config.ts'
description: Ponte para .claude/rules/testes.md ao alterar testes Playwright, configuração ou scripts de verificação.
---

# Testes e scripts de verificação (`tests/`, `scripts/` e `playwright.config.ts`)

Antes de editar qualquer arquivo nestes caminhos, leia obrigatoriamente `.claude/rules/testes.md` e `docs/especificacao.md` (§4 e §5).

Pontos não negociáveis:

- **Build antes dos testes:** rode `pnpm build` antes de `pnpm verificar:testes`; cuidado com `reuseExistingServer` na porta 3000 (use outra `PORTA`, ex.: `$env:PORTA = '3100'`, se houver `pnpm dev` ativo).
- **Rastreabilidade e limites:** cada título de teste começa pelo código do critério de `docs/especificacao.md` §5; nunca afrouxe limites para passar (mudar limite é mudar especificação com o Lucas no mesmo commit); sem `test.only`.
- **Estabilidade:** espere por estado (`esperarEntrada`, `toHaveAttribute`, `toBeVisible`, `expect.poll`), não por `waitForTimeout`; em comparação de pixels, mascare `.sinapse-robo` e `.sinapse-operador-faisca`; use `CELULAR`, `CELULAR_375` e `DESKTOP`.
- **Scripts Node:** `scripts/*.ts` rodam diretamente no Node (`erasableSyntaxOnly` — sem `enum` ou `namespace`). Exceção nova em `scripts/checar-padroes.ts` entra em `EXCECOES` com justificativa comentada.
