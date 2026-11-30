---
trigger: always_on
description: Restrições de comandos, proteção de arquivos sensíveis/gerados e guarda do histórico Git (espelho de .claude/settings.json e .claude/hooks/).
---

# Restrições e permissões do repositório

Esta regra espelha `.claude/settings.json`, `.claude/hooks/proteger-git.mjs` e `.claude/hooks/proteger-arquivos.mjs`.

## Comandos expressamente bloqueados (`deny`)

Nunca execute — diretamente, com flags globais (`git -C`), em subshell, `$(...)`, crase, heredoc, `bash -c`, `pwsh -c` ou script — nenhum dos comandos abaixo:

- `git push` (em qualquer forma ou argumento)
- `gh pr create`
- `gh pr merge`
- `gh release`
- `wrangler`, `npx wrangler`, `pnpm dlx wrangler` e `pnpx wrangler`

Push, abertura/merge de PR, release e deploy são ações exclusivas do Lucas.

## Comandos que exigem confirmação (`ask`)

- `gh api` — solicite confirmação explícita do usuário antes de executar.

## Comandos operacionais permitidos (`allow`)

Espelho da lista de rotina de `.claude/settings.json`:

- Validação e build: `pnpm lint`, `pnpm typecheck`, `pnpm build`, `pnpm formatar`, `pnpm formatar:checar`, `pnpm verificar:padroes`, `pnpm verificar:testes`, `pnpm verificar:screenshots`, `pnpm verificar:lighthouse`.
- Git local (apenas fora de `main` e `develop`): `git switch -c`, `git add`, `git commit`.
- Leitura no GitHub CLI: `gh pr view`, `gh pr checks`, `gh run view`.

## Proteção de arquivos sensíveis e gerados

- **Leitura e escrita bloqueadas:** `.env`, `.env.local`, `.env.*.local` e qualquer outro `.env*`, exceto `.env.example` (onde entram novas variáveis com comentário).
- **Edição manual bloqueada:** `pnpm-lock.yaml` (usar `pnpm add`/`remove`/`update`), `CHANGELOG.md`, `.release-please-manifest.json` e o campo `version` do `package.json` (mantidos pelo `release-please`).

## Proteção do histórico Git e commitlint

- **Branches protegidas:** nunca execute `git commit`, `git merge` (exceto `--abort`, `--quit` ou `--ff-only`), `git cherry-pick` (exceto `--abort`/`--quit`), `git revert` (exceto `--abort`/`--quit`) nem `git am` (exceto `--abort`/`--quit`) quando a branch alvo for `main` ou `develop`. Crie antes uma branch `<tipo>/<assunto>` a partir de `develop`.
- **Integridade do hook `commit-msg`:** nunca pule ou desative o commitlint com `--no-verify` (ou abreviações como `--no-v`), `git commit -n` (inclusive agrupado como `-an` ou `-nm`), `HUSKY=0` / `$env:HUSKY`, nem altere/remova `core.hooksPath`.
