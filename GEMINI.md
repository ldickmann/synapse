# GEMINI.md

Ponte direta de configuração do Google Antigravity para este repositório. As fontes canônicas de regras, convenções e critérios continuam sendo `CLAUDE.md`, `docs/especificacao.md`, `CONTRIBUTING.md` e `.claude/rules/*` — não duplique nem reinterprete essas definições aqui.

## Leitura obrigatória antes de alterar qualquer código

Antes de editar ou criar arquivos, leia obrigatoriamente:

1. `CLAUDE.md` — comandos, convenções técnicas, fluxo de Git, encerramento de tarefa e armadilhas do ambiente.
2. `docs/especificacao.md` — em especial **§2** (piso de qualidade), **§4** (desempenho no celular), **§5** (critérios de aceite), **§6** (dados pendentes) e **§7** (direção visual: Sinapse), sempre antes de mexer no que cada seção cobre.
3. `.claude/rules/*`, conforme a área alterada:
   - `.claude/rules/conteudo.md` ao tocar `lib/**`.
   - `.claude/rules/interface.md` ao tocar `app/**` ou `componentes/**`.
   - `.claude/rules/testes.md` ao tocar `tests/**`, `playwright.config.ts` ou `scripts/**`.
   - `.claude/rules/codigo.md` ao criar ou editar código em `app/**`, `componentes/**`, `lib/**`, `scripts/**` ou `tests/**`.
   - `.claude/rules/seguranca.md` ao alterar código da página, scripts, `public/_headers`, `next.config.ts`, dependências ou `.github/**`.
4. `CONTRIBUTING.md` ao criar branches, commits ou sugestões de PR.

## Convenções técnicas e de Git (obrigatórias)

Siga rigorosamente tudo o que está em `CLAUDE.md`, com atenção especial a:

- **Branches:** crie sempre uma branch `<tipo>/<assunto>` a partir de `develop` (`git switch -c <tipo>/<assunto>`). Nunca trabalhe ou faça commit direto em `develop` ou `main`.
- **Commits:** use Conventional Commits com tipo em inglês e descrição em português (conforme `CONTRIBUTING.md` e `commitlint.config.mjs`).
- **Cores e tokens (G26):** literais de cor (hex, `rgb()`, `hsl()`, `0xRRGGBB`) entram exclusivamente em `app/tokens.css` com prefixo `--color-sinapse-`. Os canvas leem os tokens em runtime via `getComputedStyle`.
- **Exportação estática (`out/`):** o site usa `output: 'export'`. Não introduza nada que exija servidor (rotas de API, middleware, server actions, `headers()`, `redirects()` ou `rewrites()` no `next.config.ts`, nem `next/image` com loader padrão). Cabeçalhos de hospedagem ficam em `public/_headers`.
- **Demais regras canônicas:** `lib/` sem visual (G21); dado pendente permanece `null` sem invenção; paridade de texto (X3); hover e foco iguais com `data-efeito`, `data-ativo` e `useAtivo()` (X2); movimento reduzido estático e completo com exceção do mascote (X4); padrões proibidos ausentes (G22); qualquer mudança de regra atualiza `docs/especificacao.md` e o teste correspondente no mesmo commit.
- **Encerramento da tarefa:** a tarefa termina nos commits locais com a árvore limpa e um aviso ao Lucas contendo lista de commits, comandos de push e sugestão de título e descrição do PR no formato de `.github/pull_request_template.md`. Push, PR, merge, release e deploy são exclusivos do Lucas.

## Regras obrigatórias que replicam `.claude/hooks/`

Os scripts de `.claude/hooks/` não executam automaticamente no Antigravity; cumpra manualmente o comportamento equivalente em toda sessão:

### 1. Verificação de contexto inicial (`.claude/hooks/contexto-da-sessao.mjs`)

- Antes de alterar qualquer arquivo, confira a branch atual (`git branch --show-current`) e o estado da árvore (`git status --short`).
- Se estiver em `main` ou `develop`, crie a branch `<tipo>/<assunto>` a partir de `develop` antes de editar.

### 2. Proteção de arquivos sensíveis e gerados (`.claude/hooks/proteger-arquivos.mjs`)

- **Nunca leia, edite ou crie** `.env`, `.env.local`, `.env.*.local` ou qualquer outro `.env*`, exceto `.env.example` (onde entram variáveis novas com comentário).
- **Nunca edite à mão** arquivos mantidos por ferramentas:
  - `pnpm-lock.yaml` (use `pnpm add`, `pnpm remove` ou `pnpm update`);
  - `CHANGELOG.md`, `.release-please-manifest.json` e o campo `version` do `package.json` (mantidos pelo `release-please`).

### 3. Proteção de Git, PRs e deploy (`.claude/hooks/proteger-git.mjs` e `.claude/settings.json`)

- **Nunca execute**, sob nenhuma forma (direta, via `git -C`, subshell, wrapper ou script):
  - `git push`
  - `gh pr create`
  - `gh pr merge`
  - `gh release`
  - `wrangler`, `npx wrangler`, `pnpm dlx wrangler` ou `pnpx wrangler`
- **Peça confirmação explícita** antes de executar `gh api`.
- **Nunca crie commits em `main` ou `develop`** (`git commit`, `git merge` fora de `--abort`/`--quit`/`--ff-only`, `git cherry-pick`, `git revert` ou `git am`).
- **Nunca pule ou desative o hook `commit-msg` / `commitlint`:** é proibido usar `--no-verify` (ou abreviações como `--no-v`), `git commit -n` (inclusive agrupado como `-an` ou `-nm`), `HUSKY=0` / `$env:HUSKY`, ou alterar/remover `core.hooksPath`. Se o commitlint recusar a mensagem, corrija a mensagem.

### 4. Formatação contínua (`.claude/hooks/formatar.mjs`)

- Após editar arquivos, execute `pnpm formatar` (Prettier conforme `.prettierrc.json`) e confirme antes de encerrar que `pnpm formatar:checar` passa sem pendências.

### 5. Bateria obrigatória de validação antes de concluir (`.claude/hooks/verificar-ao-parar.mjs` e `CLAUDE.md`)

Antes de declarar qualquer tarefa com alteração de código como concluída, execute e valide com sucesso toda a bateria:

```sh
pnpm formatar:checar
pnpm lint
pnpm typecheck
pnpm verificar:padroes
pnpm build
pnpm verificar:testes
```

- Se houve mudança em `app/` ou `componentes/`, execute também `pnpm verificar:screenshots` contra `pnpm start` e inspecione cada imagem gerada em `verificacao/screenshots/`.
- No Windows/PowerShell, se a porta `3000` já estiver em uso por outro servidor (ex.: `pnpm dev`), defina outra porta antes dos testes: `$env:PORTA = '3100'; pnpm verificar:testes`.
- Em `scripts/*.ts`, use apenas sintaxe aceita pelo Node com `erasableSyntaxOnly` (sem `enum` ou `namespace`).
- **Revisão obrigatória do diff:** antes de commitar, audite `git diff` contra `.claude/rules/codigo.md` e `.claude/rules/seguranca.md` (JSDoc em exportados e comentários fiéis, limpeza StrictMode/timers/observers, ausência de `!`/`as any`/`@ts-ignore` em código novo ou alterado, acessos indexados checados, ausência de sinks XSS/URLs sem validação/Prototype Pollution, Actions pinadas por SHA e testes sem falsos positivos).
