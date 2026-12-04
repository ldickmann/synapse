// Gera `public/opengraph-image.png` (1200×630, < 600 KB para WhatsApp — G13) usando Playwright/Chromium
// já instalado, tokens de `app/tokens.css` (G26), textos de `lib/` e fontes locais do build (`out/`).
// Uso: pnpm build && pnpm gerar:og
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import path from 'node:path'
import { chromium } from '@playwright/test'
import { CIDADE, MONOGRAMA_PECAS, MONOGRAMA_VIEWBOX, NOME_COMPLETO } from '../lib/marca.ts'

// Permite que `node scripts/gerar-og.ts` importe módulos de `lib/` que usam imports relativos sem `.ts`.
registerHooks({
  resolve(specifier, context, nextResolve) {
    try {
      return nextResolve(specifier, context)
    } catch (erro) {
      if (specifier.startsWith('.') && !/\.[a-z]+$/i.test(specifier)) {
        return nextResolve(`${specifier}.ts`, context)
      }
      throw erro
    }
  },
})

const { OG_ALTURA, OG_LARGURA } = await import('../lib/metadados.ts')
const { APOIO, H1, ROTULOS_SERVICOS_CURTOS } = await import('../lib/texto.ts')

const RAIZ = path.resolve(import.meta.dirname, '..')
const ARQUIVO_TOKENS = path.join(RAIZ, 'app', 'tokens.css')
const PASTA_CHUNKS = path.join(RAIZ, 'out', '_next', 'static', 'chunks')
const PASTA_MEDIA = path.join(RAIZ, 'out', '_next', 'static', 'media')
const SAIDA_PNG = path.join(RAIZ, 'public', 'opengraph-image.png')

const LIMITE_WHATSAPP_BYTES = 600_000
const META_PESO_BYTES = 250_000
const ASSINATURA_PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] as const

const TOKENS_NECESSARIOS = [
  'fundo-baixo',
  'fundo',
  'fundo-alto',
  'ceu',
  'azul',
  'linha',
  'acento',
  'brasa',
  'pessego',
  'dourado',
  'estrela',
  'texto',
  'texto-suave',
  'logo-letra',
  'logo-acento',
  'whatsapp',
] as const

type NomeToken = (typeof TOKENS_NECESSARIOS)[number]

/** Escapa caracteres especiais de HTML antes de interpolar dados no documento da prévia. */
function escaparHtml(texto: string): string {
  return texto
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/** Lê todos os tokens `--color-sinapse-*` de `app/tokens.css` para um Map (zero literais de cor — G26). */
function lerTokensDeCor(): Map<string, string> {
  const css = readFileSync(ARQUIVO_TOKENS, 'utf8')
  const tokens = new Map<string, string>()
  for (const achado of css.matchAll(/--color-sinapse-([\w-]+)\s*:\s*(#[0-9a-fA-F]{3,8})\s*;/g)) {
    const nome = achado[1]
    const valor = achado[2]
    if (nome && valor) tokens.set(nome, valor)
  }
  for (const nome of TOKENS_NECESSARIOS) {
    if (!tokens.has(nome)) {
      throw new Error(`Token obrigatório ausente em app/tokens.css: --color-sinapse-${nome}`)
    }
  }
  return tokens
}

/** Obtém um token obrigatório já validado em `lerTokensDeCor()`. */
function cor(tokens: Map<string, string>, nome: NomeToken): string {
  const valor = tokens.get(nome)
  if (!valor) throw new Error(`Token ausente: --color-sinapse-${nome}`)
  return valor
}

/**
 * Extrai os blocos `@font-face` de `Archivo Black` e `Space Grotesk` gerados no `out/`
 * e embute os `.woff2` locais em base64 para renderizar offline com as mesmas fontes do site.
 */
function lerFontesLocaisDoBuild(): { readonly css: string; readonly carregadas: number } {
  if (!existsSync(PASTA_CHUNKS) || !existsSync(PASTA_MEDIA)) {
    throw new Error('Build ausente em out/_next/static/. Rode `pnpm build` antes de `pnpm gerar:og`.')
  }
  const arquivosCss = readdirSync(PASTA_CHUNKS).filter((nome) => nome.endsWith('.css'))
  const blocos: string[] = []
  const arquivosWoff2 = new Set<string>()
  const cacheBase64 = new Map<string, string>()

  for (const arquivoCss of arquivosCss) {
    const conteudo = readFileSync(path.join(PASTA_CHUNKS, arquivoCss), 'utf8')
    for (const achado of conteudo.matchAll(/@font-face\{[^}]+\}/g)) {
      const bloco = achado[0]
      if (!/font-family:\s*["']?(?:Archivo Black|Space Grotesk)["']?\s*;/i.test(bloco)) continue
      if (/Fallback/i.test(bloco)) continue
      const blocoEmbutido = bloco.replace(/url\(\.\.\/media\/([^)]+\.woff2)\)/g, (original, nomeArquivo: string) => {
        const seguro = path.basename(nomeArquivo)
        const caminhoWoff2 = path.join(PASTA_MEDIA, seguro)
        if (!existsSync(caminhoWoff2)) return original
        let base64 = cacheBase64.get(seguro)
        if (!base64) {
          base64 = readFileSync(caminhoWoff2).toString('base64')
          cacheBase64.set(seguro, base64)
        }
        arquivosWoff2.add(seguro)
        return `url(data:font/woff2;base64,${base64})`
      })
      blocos.push(blocoEmbutido)
    }
  }

  if (blocos.length === 0 || arquivosWoff2.size === 0) {
    throw new Error('Fontes Archivo Black / Space Grotesk não encontradas em out/_next/static/. Rode `pnpm build`.')
  }
  return { css: blocos.join('\n'), carregadas: arquivosWoff2.size }
}

/** Monta o HTML autocontido da prévia 1200×630 seguindo a direção visual Sinapse sem padrões G22. */
function montarHtmlOg(tokens: Map<string, string>, cssFontes: string): string {
  const c = (nome: NomeToken) => cor(tokens, nome)
  const tituloEscapado = escaparHtml(H1)
  const apoioEscapado = escaparHtml(APOIO)
  const nomeEscapado = escaparHtml(NOME_COMPLETO)
  const cidadeEscapada = escaparHtml(CIDADE)
  const servicoSite = escaparHtml(ROTULOS_SERVICOS_CURTOS.site)
  const servicoSistema = escaparHtml(ROTULOS_SERVICOS_CURTOS.sistema)
  const servicoManutencao = escaparHtml(ROTULOS_SERVICOS_CURTOS.manutencao)

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8" />
<style>
${cssFontes}
* { box-sizing: border-box; margin: 0; padding: 0; }
html, body {
  width: ${OG_LARGURA}px;
  height: ${OG_ALTURA}px;
  overflow: hidden;
  background: ${c('fundo-baixo')};
  color: ${c('texto')};
  font-family: "Space Grotesk", sans-serif;
  -webkit-font-smoothing: antialiased;
}
.palco {
  position: relative;
  width: ${OG_LARGURA}px;
  height: ${OG_ALTURA}px;
  padding: 28px;
  background-color: ${c('fundo')};
  background-image:
    repeating-linear-gradient(90deg, color-mix(in srgb, ${c('linha')} 28%, transparent) 0 1px, transparent 1px 40px),
    repeating-linear-gradient(0deg, color-mix(in srgb, ${c('linha')} 28%, transparent) 0 1px, transparent 1px 40px),
    linear-gradient(180deg, ${c('fundo-baixo')} 0 16%, ${c('fundo')} 16% 84%, ${c('fundo-alto')} 84% 94%, ${c('brasa')} 94% 98%, ${c('acento')} 98% 100%);
}
.moldura {
  position: relative;
  width: 100%;
  height: 100%;
  padding: 42px 52px 38px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  background: ${c('fundo-baixo')};
  background-image:
    repeating-linear-gradient(90deg, color-mix(in srgb, ${c('linha')} 12%, transparent) 0 1px, transparent 1px 40px),
    repeating-linear-gradient(0deg, color-mix(in srgb, ${c('linha')} 12%, transparent) 0 1px, transparent 1px 40px);
  border: 2px solid ${c('ceu')};
  box-shadow: 8px 8px 0 color-mix(in srgb, ${c('fundo-baixo')} 85%, transparent);
}
.parafuso {
  position: absolute;
  width: 8px;
  height: 8px;
  background: ${c('dourado')};
}
.parafuso-te { top: 10px; left: 10px; }
.parafuso-td { top: 10px; right: 10px; }
.parafuso-be { bottom: 10px; left: 10px; }
.parafuso-bd { bottom: 10px; right: 10px; }
.rede-decorativa {
  position: absolute;
  right: 52px;
  top: 132px;
  width: 210px;
  height: 290px;
}
.topo {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
}
.marca {
  display: flex;
  align-items: center;
  gap: 18px;
}
.monograma {
  width: 64px;
  height: 57px;
  display: block;
  flex: none;
}
.marca-texto {
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.marca-nome {
  font-size: 27px;
  font-weight: 700;
  line-height: 1.1;
  color: ${c('texto')};
}
.marca-papel {
  font-size: 17px;
  font-weight: 500;
  line-height: 1.2;
  color: ${c('texto-suave')};
}
.cidade {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  padding: 10px 18px;
  background: ${c('fundo-alto')};
  border: 2px solid ${c('ceu')};
  font-size: 19px;
  font-weight: 700;
  color: ${c('estrela')};
}
.cidade-pixel {
  width: 10px;
  height: 10px;
  background: ${c('acento')};
}
.centro {
  position: relative;
  z-index: 1;
  max-width: 830px;
  padding: 20px 0 20px 26px;
  border-left: 6px solid ${c('acento')};
}
h1 {
  font-family: "Archivo Black", sans-serif;
  font-size: 56px;
  font-weight: 400;
  line-height: 1.04;
  color: ${c('texto')};
}
.apoio {
  margin-top: 18px;
  max-width: 780px;
  font-size: 23px;
  font-weight: 500;
  line-height: 1.38;
  color: ${c('texto-suave')};
}
.rodape {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
  padding-top: 22px;
  border-top: 2px solid ${c('linha')};
}
.servicos {
  display: flex;
  align-items: center;
  gap: 14px;
}
.chip {
  display: inline-flex;
  align-items: center;
  gap: 9px;
  padding: 8px 16px;
  background: ${c('fundo')};
  border: 2px solid ${c('linha')};
  font-size: 18px;
  font-weight: 700;
  color: ${c('texto')};
}
.led {
  width: 9px;
  height: 9px;
  display: block;
}
.led-site { background: ${c('azul')}; }
.led-sistema { background: ${c('dourado')}; }
.led-manutencao { background: ${c('pessego')}; }
.whatsapp {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  padding: 9px 18px;
  background: ${c('fundo')};
  border: 2px solid ${c('whatsapp')};
  font-size: 18px;
  font-weight: 700;
  color: ${c('whatsapp')};
}
.whatsapp-led {
  width: 10px;
  height: 10px;
  background: ${c('whatsapp')};
}
</style>
</head>
<body>
  <div class="palco">
    <div class="moldura">
      <span class="parafuso parafuso-te"></span>
      <span class="parafuso parafuso-td"></span>
      <span class="parafuso parafuso-be"></span>
      <span class="parafuso parafuso-bd"></span>

      <svg class="rede-decorativa" viewBox="0 0 210 290" fill="none" aria-hidden="true">
        <path d="M40 36 H105 V92 H168" stroke="${c('linha')}" stroke-width="3" />
        <path d="M40 144 H105 V92" stroke="${c('ceu')}" stroke-width="3" />
        <path d="M40 144 H168" stroke="${c('linha')}" stroke-width="3" />
        <path d="M40 248 H105 V196 H168" stroke="${c('linha')}" stroke-width="3" />
        <path d="M105 92 V196" stroke="${c('azul')}" stroke-width="3" />
        <rect x="30" y="26" width="20" height="20" fill="${c('fundo-alto')}" stroke="${c('azul')}" stroke-width="3" />
        <rect x="30" y="134" width="20" height="20" fill="${c('fundo-alto')}" stroke="${c('dourado')}" stroke-width="3" />
        <rect x="30" y="238" width="20" height="20" fill="${c('fundo-alto')}" stroke="${c('pessego')}" stroke-width="3" />
        <rect x="97" y="84" width="16" height="16" fill="${c('azul')}" />
        <rect x="97" y="136" width="16" height="16" fill="${c('acento')}" />
        <rect x="97" y="188" width="16" height="16" fill="${c('dourado')}" />
        <rect x="158" y="82" width="20" height="20" fill="${c('azul')}" />
        <rect x="158" y="134" width="20" height="20" fill="${c('dourado')}" />
        <rect x="158" y="186" width="20" height="20" fill="${c('pessego')}" />
      </svg>

      <header class="topo">
        <div class="marca">
          <svg class="monograma" viewBox="${MONOGRAMA_VIEWBOX}" aria-hidden="true">
            <path fill="${c('logo-acento')}" d="${MONOGRAMA_PECAS.l}" />
            <path fill="${c('logo-letra')}" d="${MONOGRAMA_PECAS.d}" />
            <path fill="${c('logo-letra')}" d="${MONOGRAMA_PECAS.k}" />
          </svg>
          <div class="marca-texto">
            <span class="marca-nome">${nomeEscapado}</span>
            <span class="marca-papel">Desenvolvedor front-end</span>
          </div>
        </div>
        <div class="cidade">
          <span class="cidade-pixel"></span>
          <span>${cidadeEscapada}</span>
        </div>
      </header>

      <main class="centro">
        <h1>${tituloEscapado}</h1>
        <p class="apoio">${apoioEscapado}</p>
      </main>

      <footer class="rodape">
        <div class="servicos">
          <span class="chip"><span class="led led-site"></span>${servicoSite}</span>
          <span class="chip"><span class="led led-sistema"></span>${servicoSistema}</span>
          <span class="chip"><span class="led led-manutencao"></span>${servicoManutencao}</span>
        </div>
        <div class="whatsapp">
          <span class="whatsapp-led"></span>
          <span>Atendimento direto pelo WhatsApp</span>
        </div>
      </footer>
    </div>
  </div>
</body>
</html>`
}

/** Confere assinatura PNG, dimensões IHDR exatas e teto de 600 KB exigido pelo WhatsApp (G13). */
function validarPng(buffer: Buffer): { readonly largura: number; readonly altura: number; readonly bytes: number } {
  if (buffer.length < 24) {
    throw new Error(`Arquivo PNG corrompido ou muito pequeno (${buffer.length} bytes).`)
  }
  for (let i = 0; i < ASSINATURA_PNG.length; i++) {
    if (buffer[i] !== ASSINATURA_PNG[i]) {
      throw new Error('Assinatura PNG inválida no arquivo gerado.')
    }
  }
  const largura = buffer.readUInt32BE(16)
  const altura = buffer.readUInt32BE(20)
  if (largura !== OG_LARGURA || altura !== OG_ALTURA) {
    throw new Error(`Dimensões inesperadas: ${largura}×${altura} (esperado ${OG_LARGURA}×${OG_ALTURA}).`)
  }
  if (buffer.length >= LIMITE_WHATSAPP_BYTES) {
    throw new Error(
      `Imagem OG com ${buffer.length} bytes excede o limite oficial do WhatsApp (${LIMITE_WHATSAPP_BYTES} bytes).`,
    )
  }
  return { largura, altura, bytes: buffer.length }
}

const tokens = lerTokensDeCor()
const { css: cssFontes, carregadas } = lerFontesLocaisDoBuild()
const html = montarHtmlOg(tokens, cssFontes)

mkdirSync(path.dirname(SAIDA_PNG), { recursive: true })

const navegador = await chromium.launch()
try {
  const contexto = await navegador.newContext({
    viewport: { width: OG_LARGURA, height: OG_ALTURA },
    deviceScaleFactor: 1,
  })
  try {
    const pagina = await contexto.newPage()
    await pagina.setContent(html, { waitUntil: 'load' })
    await pagina.evaluate(() => document.fonts.ready)
    const buffer = await pagina.screenshot({ type: 'png' })
    const { largura, altura, bytes } = validarPng(buffer)
    writeFileSync(SAIDA_PNG, buffer)
    const kb = (bytes / 1000).toFixed(1)
    console.log(
      `gerar-og: ${path.relative(RAIZ, SAIDA_PNG)} gerado (${largura}×${altura}, ${kb} kB, ${carregadas} fontes embutidas).`,
    )
    if (bytes > META_PESO_BYTES) {
      console.warn(`Aviso: ${kb} kB ficou acima da meta interna de 250 kB (mas dentro do limite de 600 kB).`)
    }
  } finally {
    await contexto.close()
  }
} finally {
  await navegador.close()
}
