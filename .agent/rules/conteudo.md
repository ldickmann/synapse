---
trigger: glob
globs: 'lib/**'
description: Ponte para .claude/rules/conteudo.md ao alterar dados, fatos, textos ou metadados em lib/.
---

# Conteúdo e fatos (`lib/`)

Antes de editar qualquer arquivo em `lib/`, leia obrigatoriamente `.claude/rules/conteudo.md` e `docs/especificacao.md` (§1 e §6).

Pontos não negociáveis:

- **Sem visual (G21):** `lib/` contém apenas `.ts` com dados e funções — sem `.tsx`, `.css` ou `className` (validado por `pnpm verificar:padroes`).
- **Dado pendente é `null`:** nunca invente fatos, números, depoimentos, clientes, garantias, preço ou prazo; quando um dado chegar, atualize `lib/` e remova da tabela do §6 de `docs/especificacao.md` no mesmo commit.
- **WhatsApp (G4) e Trabalhos:** todo link de WhatsApp vem de `linkWhatsApp()` (`lib/contato.ts`) com `MENSAGEM_WHATSAPP`; só aparecem trabalhos com link em `TRABALHOS_REAIS` e imagem 4:3 em `public/trabalhos/`.
- **Tom e G22:** português do Brasil, frases curtas e diretas; sem seta `→`, ponto médio entre metadados ou numeração `01`/`02`/`03` em texto.
