// Critérios de aceite de `/` (docs/especificacao.md §5), contra `pnpm start`.
// Uso: pnpm build && pnpm verificar:testes   (um só: pnpm verificar:testes tests/site.spec.ts -g "X2")
import { existsSync } from 'node:fs'
import path from 'node:path'
import { expect, test, type BrowserContextOptions, type Page } from '@playwright/test'
import { linkWhatsApp, montarMensagemWhatsApp } from '../lib/contato.ts'
import { MUNICIPIO, NOME_COMPLETO } from '../lib/marca.ts'
import { DESCRICAO, OG_ALT, OG_ALTURA, OG_IMAGEM_CAMINHO, OG_LARGURA, TITULO } from '../lib/metadados.ts'
import { CIDADES_REGIAO, HORARIO_ATENDIMENTO, PERFIL_LINKEDIN, SERVICOS } from '../lib/oferta.ts'
import { TRABALHOS_REAIS } from '../lib/trabalhos.ts'
import { CELULAR, CELULAR_375, DESKTOP, esperarEntrada } from './comum.ts'

const RAIZ_PROJETO = path.resolve(import.meta.dirname, '..')
const ASSINATURA_PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] as const

type RegistroJson = Record<string, unknown>

function ehRegistroJson(valor: unknown): valor is RegistroJson {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor)
}

function lerStringJson(registro: RegistroJson, chave: string): string | null {
  const valor = registro[chave]
  return typeof valor === 'string' ? valor : null
}

function lerListaRegistros(valor: unknown): RegistroJson[] {
  if (!Array.isArray(valor)) return []
  return valor.filter(ehRegistroJson)
}

async function conferirLinksWhatsApp(page: Page, minimo: number): Promise<void> {
  const hrefs = await page.evaluate(() =>
    Array.from(document.querySelectorAll('a[href]'))
      .map((a) => a.getAttribute('href') ?? '')
      .filter((href) => /wa\.me|whatsapp\.com/i.test(href)),
  )
  const waMe = hrefs.filter((href) => href.startsWith('https://wa.me/'))
  expect(waMe.length, 'links https://wa.me/ na página').toBeGreaterThanOrEqual(minimo)
  expect(
    hrefs.filter((href) => href !== linkWhatsApp()),
    'links de WhatsApp diferentes de linkWhatsApp()',
  ).toEqual([])
}

/** Algum elemento do seletor está visível e inteiro dentro da viewport. */
async function algumDentroDaViewport(page: Page, seletor: string): Promise<boolean> {
  return page.evaluate((sel) => {
    return Array.from(document.querySelectorAll(sel)).some((el) => {
      const r = el.getBoundingClientRect()
      const visivel = el.checkVisibility({ opacityProperty: true, visibilityProperty: true })
      return (
        visivel &&
        r.width > 0 &&
        r.height > 0 &&
        r.left >= -0.5 &&
        r.top >= -0.5 &&
        r.right <= innerWidth + 0.5 &&
        r.bottom <= innerHeight + 0.5
      )
    })
  }, seletor)
}

type TextoDoMain = { visivel: string; porNo: string; oculto: string; h1: number }

/**
 * Texto de `main` fora dos nós aria-hidden (como textContent), o mesmo texto com um espaço entre nós
 * (para separar palavras de elementos vizinhos) e o texto dentro dos nós aria-hidden, com espaços normalizados.
 */
async function textoDoMain(page: Page): Promise<TextoDoMain> {
  return page.evaluate(() => {
    let visivel = ''
    let porNo = ''
    let oculto = ''
    const andar = (no: Node, dentroOculto: boolean) => {
      if (no.nodeType === Node.TEXT_NODE) {
        const texto = no.textContent ?? ''
        if (dentroOculto) oculto += `${texto} `
        else {
          visivel += texto
          porNo += `${texto} `
        }
        return
      }
      if (!(no instanceof Element) || ['SCRIPT', 'STYLE', 'TEMPLATE', 'NOSCRIPT'].includes(no.tagName)) return
      const oculta = dentroOculto || no.getAttribute('aria-hidden') === 'true'
      for (const filho of Array.from(no.childNodes)) andar(filho, oculta)
    }
    const main = document.querySelector('main')
    if (main) andar(main, false)
    const normalizar = (texto: string) => texto.replace(/\s+/g, ' ').trim()
    return {
      visivel: normalizar(visivel),
      porNo: normalizar(porNo),
      oculto: normalizar(oculto),
      h1: document.querySelectorAll('h1').length,
    }
  })
}

const palavras = (texto: string) => new Set(texto.toLocaleLowerCase('pt-BR').match(/[\p{L}\p{N}]+/gu) ?? [])

test.describe('G4 links de WhatsApp', () => {
  test('G4: todos os links de WhatsApp iguais a linkWhatsApp(), pelo menos 1', async ({ page }) => {
    await page.goto('/')
    await conferirLinksWhatsApp(page, 1)
  })
})

test.describe('G7 movimento reduzido', () => {
  test.use({ ...CELULAR, reducedMotion: 'reduce' })
  test('G7: data-motion="reduzido" e duas capturas com 3 s de intervalo quase iguais', async ({
    page,
    context,
  }, testInfo) => {
    await page.goto('/')
    await expect(page.locator('[data-motion="reduzido"]').first()).toBeAttached()
    await esperarEntrada(page)
    // D-05 Opção A: toda a página, inclusive os mascotes, permanece estática sem mascaramento.
    const antes = await page.screenshot()
    await page.waitForTimeout(3000)
    const depois = await page.screenshot()
    await testInfo.attach('antes', { body: antes, contentType: 'image/png' })
    await testInfo.attach('depois', { body: depois, contentType: 'image/png' })

    const comparador = await context.newPage()
    const fracao = await comparador.evaluate(
      async ({ a, b }) => {
        const carregar = (base64: string) =>
          new Promise<HTMLImageElement>((resolver, rejeitar) => {
            const imagem = new Image()
            imagem.onload = () => resolver(imagem)
            imagem.onerror = rejeitar
            imagem.src = `data:image/png;base64,${base64}`
          })
        const [ia, ib] = await Promise.all([carregar(a), carregar(b)])
        const largura = ia.naturalWidth
        const altura = ia.naturalHeight
        if (largura !== ib.naturalWidth || altura !== ib.naturalHeight) return 1
        const canvas = document.createElement('canvas')
        canvas.width = largura
        canvas.height = altura
        const ctx = canvas.getContext('2d', { willReadFrequently: true })
        if (!ctx) return 1
        ctx.drawImage(ia, 0, 0)
        const da = ctx.getImageData(0, 0, largura, altura).data
        ctx.clearRect(0, 0, largura, altura)
        ctx.drawImage(ib, 0, 0)
        const db = ctx.getImageData(0, 0, largura, altura).data
        let diferentes = 0
        for (let i = 0; i < da.length; i += 4) {
          if (
            Math.abs(da[i] - db[i]) > 16 ||
            Math.abs(da[i + 1] - db[i + 1]) > 16 ||
            Math.abs(da[i + 2] - db[i + 2]) > 16 ||
            Math.abs(da[i + 3] - db[i + 3]) > 16
          ) {
            diferentes++
          }
        }
        return diferentes / (largura * altura)
      },
      { a: antes.toString('base64'), b: depois.toString('base64') },
    )
    await comparador.close()
    console.log(`G7: ${(fracao * 100).toFixed(3)} % dos pixels diferentes`)
    expect(fracao).toBeLessThan(0.005)
  })
})

test.describe('G10 orçamento de transferência e de JS (390×844)', () => {
  test.use(CELULAR)
  test('G10: total ≤ 900 kB, JS inicial ≤ 200 kB, JS depois do HTML ≤ 350 kB', async ({ page }) => {
    type Registro = { url: string; corpo: number; total: number; codificacao: string }
    const registros: Registro[] = []
    const pendentes: Promise<void>[] = []
    page.on('requestfinished', (requisicao) => {
      pendentes.push(
        (async () => {
          const tamanhos = await requisicao.sizes()
          const cabecalhos = (await requisicao.response())?.headers() ?? {}
          registros.push({
            url: requisicao.url(),
            corpo: tamanhos.responseBodySize,
            total: tamanhos.responseBodySize + tamanhos.responseHeadersSize,
            codificacao: cabecalhos['content-encoding'] ?? '',
          })
        })(),
      )
    })
    const navegacao = await page.goto('/')
    expect(navegacao, 'resposta da navegação').not.toBeNull()
    const html = await navegacao!.text()
    await esperarEntrada(page)
    await page.waitForLoadState('networkidle')
    await Promise.all(pendentes)

    // Scripts referenciados no HTML inicial (<script src> e <link rel=preload|modulepreload as=script>).
    const iniciais = new Set<string>()
    for (const tag of html.match(/<(?:script|link)\b[^>]*>/gi) ?? []) {
      const atributo = (nome: string) => tag.match(new RegExp(`\\s${nome}="([^"]*)"`, 'i'))?.[1]?.replace(/&amp;/g, '&')
      const ehLink = /^<link/i.test(tag)
      if (ehLink && !(atributo('as') === 'script' || atributo('rel') === 'modulepreload')) continue
      // <script nomodule> (polyfills) não é baixado por navegador moderno.
      if (!ehLink && /\snomodule\b/i.test(tag)) continue
      const endereco = ehLink ? atributo('href') : atributo('src')
      if (!endereco) continue
      const url = new URL(endereco, page.url())
      if (url.pathname.endsWith('.js')) iniciais.add(url.href)
    }
    const ehJs = (url: string) => new URL(url).pathname.endsWith('.js')
    const porUrl = new Map(registros.map((r) => [r.url, r]))
    const naoCarregados = [...iniciais].filter((url) => !porUrl.has(url))
    const jsInicial = [...iniciais].reduce((soma, url) => soma + (porUrl.get(url)?.corpo ?? 0), 0)
    const tardios = registros.filter((r) => ehJs(r.url) && !iniciais.has(r.url))
    const jsDepois = tardios.reduce((soma, r) => soma + r.corpo, 0)
    const total = registros.reduce((soma, r) => soma + r.total, 0)
    const kb = (bytes: number) => `${(bytes / 1000).toFixed(1)} kB`
    const codificacoes = [...new Set(registros.filter((r) => ehJs(r.url)).map((r) => r.codificacao || 'nenhuma'))]
    console.log(
      `G10: transferência total ${kb(total)} (${registros.length} respostas); ` +
        `JS inicial ${kb(jsInicial)} (${iniciais.size} arquivos); JS depois do HTML ${kb(jsDepois)} (${tardios.length} arquivos); ` +
        `codificação do JS: ${codificacoes.join(', ')}`,
    )
    expect(naoCarregados, 'scripts do HTML inicial que o navegador não baixou').toEqual([])
    expect(total, 'transferência total (bytes)').toBeLessThanOrEqual(900_000)
    expect(jsInicial, 'JS inicial codificado (bytes)').toBeLessThanOrEqual(200_000)
    expect(jsDepois, 'JS carregado depois do HTML (bytes)').toBeLessThanOrEqual(350_000)
  })
})

test.describe('G12 foco visível (1440)', () => {
  test.use(DESKTOP)
  test('G12: outline ≥ 3 px em 5 elementos focados com Tab', async ({ page }, testInfo) => {
    await page.goto('/')
    await esperarEntrada(page)
    type Foco = { id: number; descricao: string; largura: number; estilo: string }
    const focados: Foco[] = []
    for (let i = 0; i < 40 && focados.length < 5; i++) {
      await page.keyboard.press('Tab')
      const foco = await page.evaluate(() => {
        const el = document.activeElement
        if (!el || el === document.body || el === document.documentElement) return null
        const estilo = getComputedStyle(el)
        const texto = (el.getAttribute('aria-label') ?? el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 40)
        return {
          id: Array.from(document.querySelectorAll('*')).indexOf(el),
          descricao: `<${el.tagName.toLowerCase()}> ${texto}`,
          largura: Number.parseFloat(estilo.outlineWidth),
          estilo: estilo.outlineStyle,
        }
      })
      if (foco && !focados.some((f) => f.id === foco.id)) focados.push(foco)
    }
    // Na pasta do teste, em verificacao/test-results/: a foco-1440.png de verificacao/screenshots/ é a do G25.
    await page.screenshot({ path: testInfo.outputPath('foco.png') })
    expect(focados.length, 'elementos focados com Tab').toBeGreaterThanOrEqual(5)
    for (const foco of focados) {
      expect(foco.largura, `outline-width de ${foco.descricao}`).toBeGreaterThanOrEqual(3)
      expect(foco.estilo, `outline-style de ${foco.descricao}`).not.toBe('none')
    }
  })
})

for (const [tela, opcoes] of [
  ['390×844', CELULAR],
  ['1440×900', DESKTOP],
] as const) {
  test.describe(`G12 foco não encoberto pelo cabeçalho fixo (${tela})`, () => {
    test.use(opcoes)
    test(`G12 ${tela}: 0 elementos fora de header encobertos ao navegar com Tab e Shift+Tab (WCAG 2.4.11)`, async ({
      page,
    }) => {
      await page.goto('/')
      await esperarEntrada(page)

      const metricaInicial = await page.evaluate(() => {
        const header = document.querySelector('header')
        const headerBottom = header ? header.getBoundingClientRect().bottom : 0
        const scrollPaddingTop = Number.parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0
        return { headerBottom, scrollPaddingTop }
      })
      expect(metricaInicial.headerBottom, 'altura do cabeçalho fixo').toBeGreaterThan(0)
      expect(metricaInicial.scrollPaddingTop, `scroll-padding-top no html em ${tela}`).toBeGreaterThanOrEqual(
        metricaInicial.headerBottom + 15,
      )

      type ViolacaoFoco = { direcao: string; descricao: string; top: number; bottom: number; headerBottom: number }
      const lerFocoForaCabecalho = () =>
        page.evaluate(() => {
          const el = document.activeElement
          if (!(el instanceof Element) || el === document.body || el === document.documentElement) return null
          const dentroHeader = Boolean(el.closest('header'))
          const ehSkipLink = el.classList.contains('sinapse-pular-conteudo')
          const ehAssinatura = Boolean(el.closest('.ldk-story'))
          const header = document.querySelector('header')
          const headerBottom = header ? header.getBoundingClientRect().bottom : 0
          const r = el.getBoundingClientRect()
          const texto = (el.getAttribute('aria-label') ?? el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 40)
          return {
            dentroHeader,
            ehSkipLink,
            ehAssinatura,
            descricao: `<${el.tagName.toLowerCase()}> ${texto}`,
            top: Math.round(r.top * 10) / 10,
            bottom: Math.round(r.bottom * 10) / 10,
            width: r.width,
            height: r.height,
            headerBottom: Math.round(headerBottom * 10) / 10,
          }
        })

      const encobertos: ViolacaoFoco[] = []
      let visitadosDescendo = 0
      for (let i = 0; i < 90; i++) {
        await page.keyboard.press('Tab')
        const estado = await lerFocoForaCabecalho()
        if (!estado) continue
        if (!estado.dentroHeader && !estado.ehSkipLink && estado.width > 0 && estado.height > 0) {
          visitadosDescendo += 1
          if (estado.top < estado.headerBottom - 0.5 || estado.bottom <= estado.headerBottom) {
            encobertos.push({
              direcao: 'Tab',
              descricao: estado.descricao,
              top: estado.top,
              bottom: estado.bottom,
              headerBottom: estado.headerBottom,
            })
          }
        }
        if (estado.ehAssinatura) break
      }

      let visitadosSubindo = 0
      for (let i = 0; i < 90; i++) {
        await page.keyboard.press('Shift+Tab')
        const estado = await lerFocoForaCabecalho()
        if (!estado) continue
        if (estado.dentroHeader || estado.ehSkipLink) {
          if (visitadosSubindo > 0) break
          continue
        }
        if (estado.width > 0 && estado.height > 0) {
          visitadosSubindo += 1
          if (estado.top < estado.headerBottom - 0.5 || estado.bottom <= estado.headerBottom) {
            encobertos.push({
              direcao: 'Shift+Tab',
              descricao: estado.descricao,
              top: estado.top,
              bottom: estado.bottom,
              headerBottom: estado.headerBottom,
            })
          }
        }
      }

      expect(visitadosDescendo, `elementos fora do header visitados com Tab em ${tela}`).toBeGreaterThanOrEqual(10)
      expect(visitadosSubindo, `elementos fora do header visitados com Shift+Tab em ${tela}`).toBeGreaterThanOrEqual(10)
      expect(encobertos, `elementos encobertos pelo cabeçalho fixo em ${tela}`).toEqual([])
    })
  })
}

test.describe('Acessibilidade: skip link, links externos e opacidade legível (T-08)', () => {
  test('Skip link foca no primeiro Tab acima do cabeçalho, leva a #conteudo-principal e todos target="_blank" informam nova aba', async ({
    page,
  }) => {
    await page.goto('/')
    await esperarEntrada(page)

    await page.keyboard.press('Tab')
    const skip = page.locator('a.sinapse-pular-conteudo')
    await expect(skip).toBeFocused()
    await expect(skip).toBeVisible()
    await expect(skip).toHaveAccessibleName('Pular para o conteúdo')
    await expect(skip).toHaveAttribute('href', '#conteudo-principal')

    const metricasSkip = await skip.evaluate((el) => {
      const estilo = getComputedStyle(el)
      const header = document.querySelector('header')
      const zHeader = header ? Number.parseInt(getComputedStyle(header).zIndex, 10) || 0 : 0
      const zSkip = Number.parseInt(estilo.zIndex, 10) || 0
      const caixa = el.getBoundingClientRect()
      return {
        zHeader,
        zSkip,
        largura: caixa.width,
        altura: caixa.height,
        top: caixa.top,
        outlineWidth: Number.parseFloat(estilo.outlineWidth) || 0,
      }
    })
    expect(metricasSkip.zSkip, 'z-index do skip link acima do cabeçalho').toBeGreaterThan(metricasSkip.zHeader)
    expect(metricasSkip.largura, 'largura visível do skip link').toBeGreaterThan(80)
    expect(metricasSkip.altura, 'altura mínima do skip link').toBeGreaterThanOrEqual(44)
    expect(metricasSkip.top, 'skip link dentro da viewport').toBeGreaterThanOrEqual(0)
    expect(metricasSkip.outlineWidth, 'outline do skip link ≥ 3 px').toBeGreaterThanOrEqual(3)

    await page.keyboard.press('Enter')
    await expect(page.locator('main#conteudo-principal')).toBeFocused()

    // Todo link externo target="_blank" na página informa "(abre em nova aba)" no nome acessível.
    const linksExternos = page.locator('a[target="_blank"]')
    const totalExternos = await linksExternos.count()
    expect(totalExternos, 'links externos com target="_blank"').toBeGreaterThanOrEqual(6)
    for (let i = 0; i < totalExternos; i++) {
      await expect(linksExternos.nth(i), `link externo ${i} anuncia nova aba`).toHaveAccessibleName(/nova aba/i)
    }

    // Links "Ver código" informam de qual projeto são no nome acessível (WCAG 2.4.4).
    const linksCodigo = page.locator('#trabalhos a.sinapse-trabalho-codigo')
    await expect(linksCodigo).toHaveCount(2)
    await expect(linksCodigo.nth(0)).toHaveAccessibleName(/Ver código de Mãos de Tesoura.*nova aba/i)
    await expect(linksCodigo.nth(1)).toHaveAccessibleName(/Ver código de Smash Burger.*nova aba/i)
  })

  for (const [tela, opcoes] of [
    ['390×844', CELULAR],
    ['1440×900', DESKTOP],
  ] as const) {
    test(`Legibilidade na rolagem (${tela}): nenhum texto visível na viewport dentro de main fica com opacity < 0.6`, async ({
      browser,
      baseURL,
    }) => {
      const contexto = await browser.newContext({ ...opcoes, baseURL })
      try {
        const page = await contexto.newPage()
        await page.goto('/')
        await esperarEntrada(page)

        // Rola por passos curtos até o fim e valida que textos visíveis em seções reveladas não caem abaixo de 0.6.
        const violacoes: { y: number; seletor: string; texto: string; opacidade: number }[] = []
        const alturaTotal = await page.evaluate(() => document.documentElement.scrollHeight)
        const passo = Math.round((opcoes.viewport?.height ?? 844) * 0.65)
        for (let y = 0; y <= alturaTotal; y += passo) {
          await page.evaluate((posY) => window.scrollTo({ top: posY, behavior: 'instant' }), y)
          await page.waitForTimeout(120)
          const encontradas = await page.evaluate((posY) => {
            const lista: { y: number; seletor: string; texto: string; opacidade: number }[] = []
            const alvos = document.querySelectorAll('main .sinapse-letra, main .sinapse-frase-palavra')
            for (const el of Array.from(alvos)) {
              const secao = el.closest('section')
              if (secao && secao.getAttribute('data-visto') === 'false') continue
              const r = el.getBoundingClientRect()
              if (r.width <= 0 || r.height <= 0 || r.bottom <= 64 || r.top >= window.innerHeight - 16) continue
              const op = Number.parseFloat(getComputedStyle(el).opacity)
              if (Number.isFinite(op) && op < 0.6) {
                lista.push({
                  y: posY,
                  seletor: `${el.tagName.toLowerCase()}.${Array.from(el.classList).join('.')}`,
                  texto: (el.textContent ?? '').trim(),
                  opacidade: Math.round(op * 100) / 100,
                })
              }
            }
            return lista
          }, y)
          violacoes.push(...encontradas)
        }
        expect(violacoes, `textos visíveis em main com opacity < 0.6 em ${tela}`).toEqual([])
      } finally {
        await contexto.close()
      }
    })
  }
})

test.describe('G13 prévia social Open Graph e WhatsApp', () => {
  test('G13: prévia social 1200×630 (< 600 KB) em og:image e twitter:image com PNG válido e head < 300 KB', async ({
    page,
    request,
  }) => {
    const respostaHtml = await request.get('/')
    expect(respostaHtml.status(), 'status de /').toBe(200)
    const html = await respostaHtml.text()
    const fimHead = html.toLowerCase().indexOf('</head>')
    expect(fimHead, 'tag </head> presente no HTML').toBeGreaterThan(0)
    const bytesHead = Buffer.byteLength(html.slice(0, fimHead + '</head>'.length), 'utf8')
    expect(bytesHead, 'tamanho do <head> abaixo do limite de 300 KB do WhatsApp').toBeLessThan(300_000)

    await page.goto('/')
    const lerMeta = async (seletor: string): Promise<string | null> =>
      page.locator(seletor).first().getAttribute('content')

    const ogImage = await lerMeta('meta[property="og:image"]')
    const ogWidth = await lerMeta('meta[property="og:image:width"]')
    const ogHeight = await lerMeta('meta[property="og:image:height"]')
    const ogType = await lerMeta('meta[property="og:image:type"]')
    const ogAlt = await lerMeta('meta[property="og:image:alt"]')
    const twitterImage = await lerMeta('meta[name="twitter:image"]')
    const twitterAlt = await lerMeta('meta[name="twitter:image:alt"]')

    expect(ogImage, 'meta og:image presente').toBeTruthy()
    expect(twitterImage, 'meta twitter:image presente').toBeTruthy()
    expect(ogWidth, 'og:image:width').toBe(String(OG_LARGURA))
    expect(ogHeight, 'og:image:height').toBe(String(OG_ALTURA))
    expect(ogType, 'og:image:type').toBe('image/png')
    expect(ogAlt, 'og:image:alt').toBe(OG_ALT)
    expect(twitterAlt, 'twitter:image:alt').toBe(OG_ALT)
    if (!ogImage || !twitterImage) return

    const urlOg = new URL(ogImage)
    const urlTwitter = new URL(twitterImage)
    expect(['http:', 'https:'], 'protocolo absoluto em og:image').toContain(urlOg.protocol)
    expect(['http:', 'https:'], 'protocolo absoluto em twitter:image').toContain(urlTwitter.protocol)
    expect(urlOg.pathname, 'caminho de og:image').toBe(OG_IMAGEM_CAMINHO)
    expect(urlTwitter.pathname, 'caminho de twitter:image').toBe(OG_IMAGEM_CAMINHO)

    const respostaImg = await request.get(urlOg.pathname)
    expect(respostaImg.status(), `status de ${urlOg.pathname}`).toBe(200)
    const tipoImg = (respostaImg.headers()['content-type'] ?? '').split(';')[0]?.trim() ?? ''
    expect(tipoImg, 'Content-Type da imagem OG').toBe('image/png')

    const corpo = await respostaImg.body()
    expect(corpo.length, 'tamanho da imagem OG > 0').toBeGreaterThan(24)
    expect(corpo.length, 'peso da imagem OG abaixo do limite de 600 KB do WhatsApp').toBeLessThan(600_000)
    for (let i = 0; i < ASSINATURA_PNG.length; i++) {
      expect(corpo[i], `assinatura PNG byte ${i}`).toBe(ASSINATURA_PNG[i])
    }
    expect(corpo.readUInt32BE(16), 'largura IHDR do PNG').toBe(OG_LARGURA)
    expect(corpo.readUInt32BE(20), 'altura IHDR do PNG').toBe(OG_ALTURA)
  })
})

test.describe('G14 fontes self-hosted', () => {
  test('G14: nenhuma requisição a fonts.googleapis.com ou fonts.gstatic.com', async ({ page }) => {
    const externas: string[] = []
    page.on('request', (requisicao) => {
      const url = requisicao.url()
      if (/^https?:\/\/fonts\.(googleapis|gstatic)\.com\//i.test(url)) externas.push(url)
    })
    await page.goto('/')
    await esperarEntrada(page)
    await page.waitForLoadState('networkidle')
    expect(externas).toEqual([])
  })
})

test.describe('G15 rolagem nativa', () => {
  test.use(DESKTOP)
  test('G15: mouse.wheel rola, sem preventDefault em wheel/touchmove, body sem overflow hidden', async ({ page }) => {
    await page.addInitScript(() => {
      const registro: string[] = []
      ;(window as unknown as { __preventDefaultRolagem: string[] }).__preventDefaultRolagem = registro
      const original = Event.prototype.preventDefault
      Event.prototype.preventDefault = function (this: Event) {
        if (this.type === 'wheel' || this.type === 'mousewheel' || this.type === 'touchmove') registro.push(this.type)
        return original.call(this)
      }
    })
    await page.goto('/')
    await esperarEntrada(page)
    const antes = await page.evaluate(() => scrollY)
    await page.mouse.move(720, 450)
    await page.mouse.wheel(0, 600)
    await expect.poll(() => page.evaluate(() => scrollY), { timeout: 5000 }).not.toBe(antes)
    const registro = await page.evaluate(
      () => (window as unknown as { __preventDefaultRolagem: string[] }).__preventDefaultRolagem,
    )
    expect(registro, 'preventDefault chamado em wheel/touchmove').toEqual([])
    const overflow = await page.evaluate(() => {
      const estilo = getComputedStyle(document.body)
      return { x: estilo.overflowX, y: estilo.overflowY }
    })
    expect(['hidden', 'clip'], 'overflow-x do body').not.toContain(overflow.x)
    expect(['hidden', 'clip'], 'overflow-y do body').not.toContain(overflow.y)
  })
})

test('G19: html[lang="pt-BR"]', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('html')).toHaveAttribute('lang', 'pt-BR')
})

test.describe('G27 cabeçalhos e 404 da exportação', () => {
  test('G27: cabeçalhos de segurança/CSP em /, cache em /_next/static e /trabalhos/*, e 404 em português', async ({
    page,
    request,
  }) => {
    const pagina = await request.get('/')
    expect(pagina.status(), 'status de /').toBe(200)
    const cabecalhosPagina = pagina.headers()
    expect(cabecalhosPagina['x-content-type-options'], 'X-Content-Type-Options em /').toBe('nosniff')
    expect(cabecalhosPagina['referrer-policy'], 'Referrer-Policy em /').toBe('strict-origin-when-cross-origin')
    expect(cabecalhosPagina['x-frame-options'], 'X-Frame-Options em /').toBe('DENY')
    expect(cabecalhosPagina['permissions-policy'], 'Permissions-Policy em /').toBe(
      'camera=(), microphone=(), geolocation=()',
    )
    const csp = cabecalhosPagina['content-security-policy'] ?? ''
    expect(csp, 'Content-Security-Policy em /').toContain("default-src 'self'")
    expect(csp, 'CSP restringe object-src').toContain("object-src 'none'")
    expect(csp, 'CSP restringe frame-ancestors').toContain("frame-ancestors 'none'")
    expect(csp, 'CSP restringe base-uri').toContain("base-uri 'self'")

    const script = (await pagina.text()).match(/<script\b[^>]*\ssrc="(\/_next\/static\/[^"]+\.js)"/i)?.[1]
    expect(script, 'script de /_next/static no HTML de /').toBeDefined()
    if (!script) return
    const estatico = await request.get(script)
    expect(estatico.status(), `status de ${script}`).toBe(200)
    // Vem do public/_headers; sem ele, o Pages manda o padrão, max-age=0.
    expect(estatico.headers()['cache-control'], `Cache-Control de ${script}`).toBe(
      'public, max-age=31536000, immutable',
    )

    const imagemTrabalho = await request.get('/trabalhos/belezuura-640.webp')
    expect(imagemTrabalho.status(), 'status de /trabalhos/belezuura-640.webp').toBe(200)
    expect(imagemTrabalho.headers()['content-type'], 'Content-Type de /trabalhos/belezuura-640.webp').toContain(
      'image/webp',
    )
    expect(imagemTrabalho.headers()['cache-control'], 'Cache-Control de /trabalhos/*').toBe(
      'public, max-age=604800, stale-while-revalidate=86400',
    )

    // Sem o 404.html, o Pages (e o scripts/servir.ts) serve / com 200 em qualquer caminho.
    const inexistente = await request.get('/nao-existe')
    expect(inexistente.status(), 'status de /nao-existe').toBe(404)
    expect(inexistente.headers()['content-type'], 'Content-Type de /nao-existe').toContain('text/html')
    const html404 = await inexistente.text()
    expect(html404, '404 em português').toContain('Página não encontrada')
    expect(html404, '404 sem texto padrão em inglês do Next.js').not.toContain('This page could not be found')

    // Confere 0 erros de console/CSP e pageerror na home sob Content-Security-Policy.
    const errosHomeConsole: string[] = []
    const errosHomePagina: string[] = []
    const aoConsoleHome = (msg: { type: () => string; text: () => string }) => {
      if (msg.type() === 'error') errosHomeConsole.push(msg.text())
    }
    const aoErroHome = (erro: Error) => errosHomePagina.push(erro.message)
    page.on('console', aoConsoleHome)
    page.on('pageerror', aoErroHome)
    await page.goto('/')
    await esperarEntrada(page)
    page.off('console', aoConsoleHome)
    page.off('pageerror', aoErroHome)
    expect(errosHomeConsole, 'zero console.error em / sob CSP').toEqual([])
    expect(errosHomePagina, 'zero pageerror em / sob CSP').toEqual([])

    // Navega na rota 404 real no browser conferindo idioma, links úteis e 0 erros além do próprio 404 HTTP.
    const erros404Console: string[] = []
    const erros404Pagina: string[] = []
    page.on('console', (msg) => {
      if (msg.type() === 'error') erros404Console.push(msg.text())
    })
    page.on('pageerror', (erro) => erros404Pagina.push(erro.message))

    const respostaNavegacao = await page.goto('/nao-existe')
    expect(respostaNavegacao?.status(), 'status HTTP ao abrir /nao-existe').toBe(404)
    await expect(page.locator('html')).toHaveAttribute('lang', 'pt-BR')
    await expect(page.locator('h1')).toHaveText('Página não encontrada')
    await expect(page.locator('a[href="/"]', { hasText: 'Voltar para o início' })).toBeVisible()
    await expect(page.locator('[data-testid="whatsapp-404"]')).toHaveAttribute('href', linkWhatsApp())
    const errosInesperados404 = erros404Console.filter((texto) => !/status of 404 \(Not Found\)/i.test(texto))
    expect(errosInesperados404, 'zero console.error inesperado/CSP na página 404').toEqual([])
    expect(erros404Pagina, 'zero pageerror na página 404 sob CSP').toEqual([])
  })
})

test.describe('G28 favicon, ícones e manifesto', () => {
  test('G28: o <head> aponta os ícones de app/ e o manifesto, e cada arquivo responde 200 com o tipo certo', async ({
    page,
    request,
  }) => {
    const TIPOS: Record<string, string> = {
      '.ico': 'image/x-icon',
      '.svg': 'image/svg+xml',
      '.png': 'image/png',
      '.json': 'application/json',
    }
    const conferir = async (endereco: string) => {
      const resposta = await request.get(endereco)
      expect(resposta.status(), `status de ${endereco}`).toBe(200)
      const extensao = new URL(endereco, 'http://x').pathname.match(/\.\w+$/)?.[0] ?? ''
      const tipo = (resposta.headers()['content-type'] ?? '').split(';')[0].trim()
      expect(tipo, `Content-Type de ${endereco}`).toBe(TIPOS[extensao])
      return resposta
    }

    await page.goto('/')
    // O Next põe um hash de cache na query (/icon0.svg?icon0.<hash>.svg): compara só o caminho.
    const links = await page.evaluate(() =>
      Array.from(
        document.head.querySelectorAll('link[rel="icon"], link[rel="apple-touch-icon"], link[rel="manifest"]'),
      ).map((link) => ({ rel: link.getAttribute('rel') ?? '', href: link.getAttribute('href') ?? '' })),
    )
    const caminhos = (rel: string) =>
      links.filter((link) => link.rel === rel).map((link) => new URL(link.href, 'http://x').pathname)
    expect(caminhos('icon').sort(), 'link rel="icon" no <head>').toEqual(['/favicon.ico', '/icon0.svg', '/icon1.png'])
    expect(caminhos('apple-touch-icon'), 'link rel="apple-touch-icon" no <head>').toEqual(['/apple-icon.png'])
    expect(caminhos('manifest'), 'link rel="manifest" no <head>').toEqual(['/manifest.json'])
    for (const link of links) await conferir(link.href)

    const manifesto = await (await conferir('/manifest.json')).json()
    expect(manifesto.name, 'name do manifesto').toBe(NOME_COMPLETO)
    const icones: string[] = (manifesto.icons ?? []).map((icone: { src: string }) => icone.src)
    expect(icones, 'ícones do manifesto').toEqual(['/web-app-manifest-192x192.png', '/web-app-manifest-512x512.png'])
    for (const icone of icones) await conferir(icone)

    // O gerador do favicon põe blocos <metadata> (o crédito dele e as credenciais C2PA do SVG de origem): 15 kB que a
    // aba não usa.
    expect(await (await request.get('/icon0.svg')).text(), 'icon0.svg').not.toContain('<metadata')
  })
})

test.describe('G29 SEO técnico, rastreamento e JSON-LD Schema.org', () => {
  test('G29: robots.txt, sitemap.xml, canonical, metadados sociais e JSON-LD válido', async ({ page, request }) => {
    // 1. robots.txt sem Disallow: / e com Sitemap:.
    const respRobots = await request.get('/robots.txt')
    expect(respRobots.status(), 'status de /robots.txt').toBe(200)
    expect(respRobots.headers()['content-type'] ?? '', 'Content-Type de /robots.txt').toContain('text/plain')
    const textoRobots = await respRobots.text()
    expect(textoRobots, 'Allow: / em robots.txt').toMatch(/^Allow:\s*\/$/m)
    expect(textoRobots, 'ausência de Disallow: / em robots.txt').not.toMatch(/^Disallow:\s*\/$/m)
    expect(textoRobots, 'Sitemap em robots.txt').toMatch(/^Sitemap:\s*https?:\/\/\S+\/sitemap\.xml$/m)

    // 2. sitemap.xml limpo (sem changefreq nem priority).
    const respSitemap = await request.get('/sitemap.xml')
    expect(respSitemap.status(), 'status de /sitemap.xml').toBe(200)
    expect(respSitemap.headers()['content-type'] ?? '', 'Content-Type de /sitemap.xml').toContain('application/xml')
    const textoSitemap = await respSitemap.text()
    expect(textoSitemap, '<urlset em sitemap.xml').toContain('<urlset')
    expect(textoSitemap, '<loc> da home canônica em sitemap.xml').toMatch(/<loc>https?:\/\/[^<]+\/<\/loc>/)
    expect(textoSitemap, 'sem <changefreq> em sitemap.xml').not.toContain('<changefreq>')
    expect(textoSitemap, 'sem <priority> em sitemap.xml').not.toContain('<priority>')

    // 3. Artefatos gerados presentes na exportação estática (out/).
    expect(existsSync(path.join(RAIZ_PROJETO, 'out', 'robots.txt')), 'out/robots.txt existe').toBe(true)
    expect(existsSync(path.join(RAIZ_PROJETO, 'out', 'sitemap.xml')), 'out/sitemap.xml existe').toBe(true)
    expect(
      existsSync(path.join(RAIZ_PROJETO, 'out', OG_IMAGEM_CAMINHO.replace(/^\//, ''))),
      'imagem OG existe em out/',
    ).toBe(true)

    // 4. Hidratação sem console.error nem pageerror + metadados on-page e sociais.
    const errosConsole: string[] = []
    const errosPagina: string[] = []
    page.on('console', (msg) => {
      if (msg.type() === 'error') errosConsole.push(msg.text())
    })
    page.on('pageerror', (erro) => errosPagina.push(erro.message))

    await page.goto('/')
    await esperarEntrada(page)
    expect(errosConsole, 'console.error na hidratação').toEqual([])
    expect(errosPagina, 'pageerror na hidratação').toEqual([])

    const lerMeta = async (seletor: string): Promise<string | null> =>
      page.locator(seletor).first().getAttribute('content')

    await expect(page).toHaveTitle(TITULO)
    const canonical = await page.locator('link[rel="canonical"]').first().getAttribute('href')
    expect(canonical, 'link rel="canonical" presente').toBeTruthy()
    if (canonical) {
      const urlCanonical = new URL(canonical)
      expect(['http:', 'https:'], 'canonical absoluto').toContain(urlCanonical.protocol)
    }

    const descricao = await lerMeta('meta[name="description"]')
    expect(descricao, 'meta description').toBe(DESCRICAO)
    expect(descricao?.length ?? 0, 'comprimento de meta description ≤ 165').toBeLessThanOrEqual(165)

    const robotsMeta = (await lerMeta('meta[name="robots"]')) ?? ''
    const googlebotMeta = (await lerMeta('meta[name="googlebot"]')) ?? ''
    expect(`${robotsMeta} ${googlebotMeta}`, 'max-image-preview:large presente').toContain('max-image-preview:large')

    expect(await lerMeta('meta[property="og:title"]'), 'og:title').toBe(TITULO)
    expect(await lerMeta('meta[property="og:description"]'), 'og:description').toBe(DESCRICAO)
    expect(await lerMeta('meta[property="og:site_name"]'), 'og:site_name').toBe(NOME_COMPLETO)
    expect(await lerMeta('meta[property="og:locale"]'), 'og:locale').toBe('pt_BR')
    expect(await lerMeta('meta[name="twitter:card"]'), 'twitter:card').toBe('summary_large_image')
    expect(await lerMeta('meta[name="twitter:title"]'), 'twitter:title').toBe(TITULO)
    expect(await lerMeta('meta[name="twitter:description"]'), 'twitter:description').toBe(DESCRICAO)

    // 5. Exatamente 1 bloco JSON-LD válido e validado por type guards explícitos.
    const blocosJsonLd = page.locator('script[type="application/ld+json"]')
    await expect(blocosJsonLd).toHaveCount(1)
    const brutoJsonLd = (await blocosJsonLd.first().textContent()) ?? ''
    expect(brutoJsonLd.trim().length, 'conteúdo JSON-LD não vazio').toBeGreaterThan(0)

    for (const proibido of [
      'ProfessionalService',
      'LocalBusiness',
      'streetAddress',
      'postalCode',
      'aggregateRating',
      'review',
      'priceRange',
      'openingHoursSpecification',
    ]) {
      expect(brutoJsonLd, `termo proibido ${proibido} ausente no JSON-LD`).not.toContain(`"${proibido}"`)
    }

    const documento: unknown = JSON.parse(brutoJsonLd)
    expect(ehRegistroJson(documento), 'JSON-LD raiz é objeto').toBe(true)
    if (!ehRegistroJson(documento)) return

    expect(lerStringJson(documento, '@context'), '@context Schema.org').toBe('https://schema.org')
    const grafo = lerListaRegistros(documento['@graph'])
    expect(grafo.length, 'nós em @graph').toBeGreaterThanOrEqual(6)

    const porTipo = (tipo: string) => grafo.filter((no) => lerStringJson(no, '@type') === tipo)

    const websites = porTipo('WebSite')
    expect(websites, '1 nó WebSite').toHaveLength(1)
    const website = websites[0]
    if (website) {
      expect(lerStringJson(website, 'name'), 'WebSite.name').toBe(NOME_COMPLETO)
      expect(lerStringJson(website, 'inLanguage'), 'WebSite.inLanguage').toBe('pt-BR')
    }

    const paginas = porTipo('ProfilePage')
    expect(paginas, '1 nó ProfilePage').toHaveLength(1)
    const profilePage = paginas[0]
    if (profilePage) {
      expect(lerStringJson(profilePage, 'name'), 'ProfilePage.name').toBe(TITULO)
      expect(ehRegistroJson(profilePage.mainEntity), 'ProfilePage.mainEntity').toBe(true)
      expect(lerStringJson(profilePage, 'dateModified'), 'ProfilePage.dateModified').toMatch(/^\d{4}-\d{2}-\d{2}$/)
    }

    const pessoas = porTipo('Person')
    expect(pessoas, '1 nó Person').toHaveLength(1)
    const pessoa = pessoas[0]
    if (pessoa) {
      expect(lerStringJson(pessoa, 'name'), 'Person.name').toBe(NOME_COMPLETO)
      expect(lerStringJson(pessoa, 'telephone'), 'Person.telephone E.164').toMatch(/^\+\d{12,13}$/)
      expect(Object.hasOwn(pessoa, 'areaServed'), 'Person sem areaServed').toBe(false)
      expect(
        Array.isArray(pessoa.sameAs) && pessoa.sameAs.includes('https://github.com/ldickmann'),
        'sameAs GitHub',
      ).toBe(true)
      expect(Array.isArray(pessoa.sameAs) && pessoa.sameAs.includes(PERFIL_LINKEDIN), 'sameAs LinkedIn').toBe(true)
      expect(brutoJsonLd.toLowerCase(), 'Credly ausente no JSON-LD').not.toContain('credly')
    }

    const servicos = porTipo('Service')
    expect(servicos, '3 nós Service').toHaveLength(SERVICOS.length)
    expect(
      servicos.map((s) => lerStringJson(s, 'name')),
      'nomes dos Service alinhados a SERVICOS',
    ).toEqual(SERVICOS.map((s) => s.nome))
    for (const servico of servicos) {
      const areas = lerListaRegistros(servico.areaServed).map((a) => lerStringJson(a, 'name'))
      expect(areas, 'Service.areaServed inclui Blumenau').toContain(MUNICIPIO)
      for (const cidade of CIDADES_REGIAO) {
        expect(areas, `Service.areaServed inclui ${cidade}`).toContain(cidade)
      }
      expect(areas, 'Service.areaServed inclui Santa Catarina').toContain('Santa Catarina')
      expect(areas, 'Service.areaServed inclui Brasil').toContain('Brasil')
    }

    const trabalhosJson = porTipo('CreativeWork')
    expect(trabalhosJson, '3 nós CreativeWork').toHaveLength(TRABALHOS_REAIS.length)
    expect(
      trabalhosJson.map((t) => lerStringJson(t, 'name')),
      'nomes dos CreativeWork alinhados a TRABALHOS_REAIS',
    ).toEqual(TRABALHOS_REAIS.map((t) => t.nome))
    for (const item of trabalhosJson) {
      expect(lerStringJson(item, 'url'), 'CreativeWork.url https:').toMatch(/^https:\/\//)
    }
  })
})

// Checagens da página (docs/especificacao.md §5): X1 a X5 e X7 (X6 em tests/rede.spec.ts).

for (const [tela, opcoes, ehDesktop] of [
  ['375×667', CELULAR_375, false],
  ['390×844', CELULAR, false],
  ['1280×720', { viewport: { width: 1280, height: 720 } }, true],
  ['1440×900', DESKTOP, true],
] as const) {
  test.describe(`X1 primeira tela e largura (${tela})`, () => {
    test.use(opcoes)
    test(`X1 ${tela}: monograma, h1, apoio e whatsapp-hero sem rolar, e nada passa da largura`, async ({ page }) => {
      await page.goto('/')
      await esperarEntrada(page)
      for (const seletor of ['svg[data-monograma="DLK"]', 'h1', '.sinapse-apoio', '[data-testid="whatsapp-hero"]']) {
        expect(await algumDentroDaViewport(page, seletor), `${seletor} visível dentro da viewport`).toBe(true)
      }
      if (ehDesktop) {
        const atalhoCabecalho = page.locator('[data-testid="whatsapp-cabecalho"]')
        await expect(atalhoCabecalho).toBeVisible()
        await expect(atalhoCabecalho).toHaveAttribute('href', linkWhatsApp())
        const caixaAtalho = await atalhoCabecalho.boundingBox()
        expect(caixaAtalho, 'dimensões do atalho WhatsApp no cabeçalho').not.toBeNull()
        if (caixaAtalho) expect(caixaAtalho.height).toBeGreaterThanOrEqual(44)
        expect(
          await algumDentroDaViewport(page, '[data-testid="whatsapp-cabecalho"]'),
          'atalho WhatsApp do cabeçalho dentro da viewport',
        ).toBe(true)
      }
      // Para em cada seção até o IntersectionObserver revelar o que entra ao rolar; depois, no fim da página.
      const secoes = page.locator('section')
      for (let i = 0; i < (await secoes.count()); i++) {
        await secoes.nth(i).scrollIntoViewIfNeeded()
        await expect(secoes.nth(i), `section ${i} revelada`).not.toHaveAttribute('data-visto', 'false')
      }
      await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }))
      await esperarEntrada(page)
      const largura = await page.evaluate(() => ({ rolagem: document.documentElement.scrollWidth, janela: innerWidth }))
      expect(largura.rolagem, `scrollWidth com janela de ${largura.janela} px`).toBeLessThanOrEqual(largura.janela)
    })
  })
}

test.describe('X1 largura intermediária sem rolagem horizontal (768 e 1024)', () => {
  for (const larguraAlvo of [768, 1024] as const) {
    test(`X1 ${larguraAlvo}px: cabeçalho com atalho WhatsApp sem overflow horizontal`, async ({ browser, baseURL }) => {
      const contexto = await browser.newContext({ viewport: { width: larguraAlvo, height: 800 }, baseURL })
      try {
        const page = await contexto.newPage()
        await page.goto('/')
        await esperarEntrada(page)
        const atalho = page.locator('[data-testid="whatsapp-cabecalho"]')
        await expect(atalho).toBeVisible()
        await expect(atalho).toHaveAttribute('href', linkWhatsApp())
        const largura = await page.evaluate(() => ({
          rolagem: document.documentElement.scrollWidth,
          janela: innerWidth,
        }))
        expect(largura.rolagem, `scrollWidth em ${larguraAlvo} px`).toBeLessThanOrEqual(largura.janela)
      } finally {
        await contexto.close()
      }
    })
  }
})

test.describe('X1 refluxo 320 px (WCAG 1.4.10) e espaçamento de texto (WCAG 1.4.12)', () => {
  const coletarCortesTexto = (page: Page) =>
    page.evaluate(() => {
      const seletores = 'h1, h2, .sinapse-nome, .sinapse-titulo-gigante, .sinapse-frase, .sinapse-botao'
      const cortes: { seletor: string; texto: string; scrollWidth: number; clientWidth: number }[] = []
      for (const el of Array.from(document.querySelectorAll(seletores))) {
        if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue
        const sw = Math.round(el.scrollWidth)
        const cw = Math.round(el.clientWidth)
        if (cw > 0 && sw > cw + 2) {
          cortes.push({
            seletor: `${el.tagName.toLowerCase()}.${Array.from(el.classList).join('.')}`,
            texto: (el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 40),
            scrollWidth: sw,
            clientWidth: cw,
          })
        }
      }
      return {
        rolagem: document.documentElement.scrollWidth,
        janela: window.innerWidth,
        cortes,
      }
    })

  test('X1 320×568: sem rolagem horizontal nem recorte em títulos e botões (WCAG 1.4.10)', async ({
    browser,
    baseURL,
  }) => {
    const contexto = await browser.newContext({ ...CELULAR, viewport: { width: 320, height: 568 }, baseURL })
    try {
      const page = await contexto.newPage()
      await page.goto('/')
      await esperarEntrada(page)
      await page.evaluate(() => document.fonts.ready)

      const secoes = page.locator('section')
      for (let i = 0; i < (await secoes.count()); i++) {
        await secoes.nth(i).scrollIntoViewIfNeeded()
        await expect(secoes.nth(i), `section ${i} revelada em 320 px`).not.toHaveAttribute('data-visto', 'false')
      }

      const resultado = await coletarCortesTexto(page)
      expect(resultado.rolagem, 'scrollWidth em 320 px').toBeLessThanOrEqual(resultado.janela)
      expect(resultado.cortes, 'títulos ou botões cortados em 320 px').toEqual([])
    } finally {
      await contexto.close()
    }
  })

  test('X1 390×844: sem rolagem horizontal nem recorte sob espaçamento de texto WCAG 1.4.12', async ({
    browser,
    baseURL,
  }) => {
    const contexto = await browser.newContext({ ...CELULAR, baseURL })
    try {
      const page = await contexto.newPage()
      await page.goto('/')
      await esperarEntrada(page)
      await page.evaluate(() => document.fonts.ready)
      await page.addStyleTag({
        content: `
          * {
            line-height: 1.5 !important;
            letter-spacing: 0.12em !important;
            word-spacing: 0.16em !important;
          }
          p {
            margin-bottom: 2em !important;
          }
        `,
      })

      const secoes = page.locator('section')
      for (let i = 0; i < (await secoes.count()); i++) {
        await secoes.nth(i).scrollIntoViewIfNeeded()
        await expect(secoes.nth(i), `section ${i} revelada sob WCAG 1.4.12`).not.toHaveAttribute('data-visto', 'false')
      }

      const resultado = await coletarCortesTexto(page)
      expect(resultado.rolagem, 'scrollWidth em 390 px com WCAG 1.4.12').toBeLessThanOrEqual(resultado.janela)
      expect(resultado.cortes, 'títulos ou botões cortados em 390 px com WCAG 1.4.12').toEqual([])
    } finally {
      await contexto.close()
    }
  })
})

test.describe('X2 hover e foco levam ao mesmo estado (1440)', () => {
  test.use(DESKTOP)
  test('X2: todo [data-efeito] fica com data-ativo="true" por hover e por foco com Tab', async ({ page }) => {
    await page.goto('/')
    await esperarEntrada(page)
    const efeitos = page.locator('[data-efeito]')
    const alvos = Array.from({ length: await efeitos.count() }, (_, i) => i)
    expect(alvos.length, '[data-efeito] na página').toBeGreaterThan(0)

    for (const indice of alvos) {
      const el = efeitos.nth(indice)
      await el.scrollIntoViewIfNeeded()
      await el.hover()
      await expect(el, `hover no efeito ${indice}`).toHaveAttribute('data-ativo', 'true')
      await page.mouse.move(0, 0)
      await expect(el, `fim do hover no efeito ${indice}`).toHaveAttribute('data-ativo', 'false')
    }

    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
    await page.mouse.move(0, 0)
    for (const indice of alvos) {
      const el = efeitos.nth(indice)
      let focado = false
      for (let i = 0; i < 120 && !focado; i++) {
        await page.keyboard.press('Tab')
        focado = await el.evaluate((no) => no === document.activeElement)
      }
      expect(focado, `Tab chega ao efeito ${indice}`).toBe(true)
      await expect(el, `foco no efeito ${indice}`).toHaveAttribute('data-ativo', 'true')
    }
  })
})

test.describe('X3 paridade de texto (1440)', () => {
  test('X3: o texto de main sem aria-hidden é o mesmo no modo normal, com movimento reduzido e sem JavaScript', async ({
    browser,
    baseURL,
  }) => {
    const ler = async (opcoes: BrowserContextOptions): Promise<TextoDoMain> => {
      const contexto = await browser.newContext({ ...DESKTOP, baseURL, ...opcoes })
      try {
        const page = await contexto.newPage()
        await page.goto('/')
        if (opcoes.javaScriptEnabled !== false) await esperarEntrada(page)
        return await textoDoMain(page)
      } finally {
        await contexto.close()
      }
    }
    const modos: Record<string, TextoDoMain> = {
      normal: await ler({ reducedMotion: 'no-preference' }),
      'movimento reduzido': await ler({ reducedMotion: 'reduce' }),
      'sem JavaScript': await ler({ javaScriptEnabled: false }),
    }

    const base = modos.normal.visivel
    expect(base.length, 'texto de main no modo normal').toBeGreaterThan(100)
    for (const [modo, texto] of Object.entries(modos)) {
      expect(texto.h1, `h1 (${modo})`).toBe(1)
      expect(texto.visivel, `texto de main (${modo})`).toBe(base)
      const visiveis = palavras(texto.porNo)
      const soOcultas = [...palavras(texto.oculto)].filter((palavra) => !visiveis.has(palavra))
      expect(soOcultas, `palavras que só existem em nós aria-hidden (${modo})`).toEqual([])
    }
  })
})

test.describe('X4 movimento reduzido: página estática e completa (1440)', () => {
  test.use({ ...DESKTOP, reducedMotion: 'reduce' })
  test('X4: data-motion="reduzido", todas as section visíveis e o mesmo texto do modo normal e da página sem JavaScript', async ({
    page,
    browser,
    baseURL,
  }) => {
    await page.goto('/')
    await expect(page.locator('[data-motion="reduzido"]').first()).toBeAttached()
    await esperarEntrada(page)
    // D-05 Opção A: o Dendê do cabeçalho permanece renderizado em quadro estático 1:1 (sem trocar pixels).
    const mascoteCabecalho = page.locator('.sinapse-cabecalho .sinapse-mascote')
    await expect(mascoteCabecalho).toHaveAttribute('data-mascote', '')
    const lerQuadroMascote = () =>
      mascoteCabecalho.evaluate((el) => {
        const caixa = el.getBoundingClientRect()
        let pixelsVisiveis = 0
        let assinatura = ''
        if (el instanceof HTMLCanvasElement) {
          const ctx = el.getContext('2d')
          if (ctx && el.width > 0 && el.height > 0) {
            const dados = ctx.getImageData(0, 0, el.width, el.height).data
            for (let i = 3; i < dados.length; i += 4) {
              if ((dados[i] ?? 0) > 0) pixelsVisiveis += 1
            }
            assinatura = Array.from(dados).join(',')
          }
        }
        return { largura: caixa.width, altura: caixa.height, pixelsVisiveis, assinatura }
      })
    const dadosMascoteAntes = await lerQuadroMascote()
    expect(dadosMascoteAntes.largura, 'largura do Dendê do cabeçalho (px)').toBeGreaterThanOrEqual(36)
    expect(
      Math.abs(dadosMascoteAntes.largura - dadosMascoteAntes.altura),
      'razão quadrada 1:1 do Dendê do cabeçalho',
    ).toBeLessThanOrEqual(0.5)
    expect(dadosMascoteAntes.pixelsVisiveis, 'pixels renderizados no canvas do Dendê do cabeçalho').toBeGreaterThan(20)
    await page.waitForTimeout(1500)
    const dadosMascoteDepois = await lerQuadroMascote()
    expect(dadosMascoteDepois.assinatura, 'Dendê do cabeçalho estático em movimento reduzido (D-05)').toBe(
      dadosMascoteAntes.assinatura,
    )
    await expect(page.locator('[data-testid="pausar-animacoes"]')).toHaveAttribute('aria-pressed', 'true')
    // Visíveis antes de rolar: nada espera a rolagem para aparecer.
    const visiveis = await page.evaluate(() =>
      Array.from(document.querySelectorAll('section')).map((secao) => {
        const caixa = secao.getBoundingClientRect()
        return (
          secao.checkVisibility({ opacityProperty: true, visibilityProperty: true }) &&
          caixa.width > 0 &&
          caixa.height > 0
        )
      }),
    )
    expect(visiveis.length, 'section na página').toBeGreaterThanOrEqual(3)
    expect(visiveis.every(Boolean), `section visíveis: ${JSON.stringify(visiveis)}`).toBe(true)
    // E continuam visíveis quando a rolagem chega a cada uma.
    const secoes = page.locator('section')
    for (let i = 0; i < visiveis.length; i++) {
      const secao = secoes.nth(i)
      await secao.scrollIntoViewIfNeeded()
      await expect(secao, `section ${i}`).toBeVisible()
      const visivel = await secao.evaluate((el) =>
        el.checkVisibility({ opacityProperty: true, visibilityProperty: true }),
      )
      expect(visivel, `section ${i} sem opacidade 0 nem visibility hidden`).toBe(true)
    }

    const reduzido = await textoDoMain(page)
    for (const [modo, opcoes] of [
      ['normal', { reducedMotion: 'no-preference' }],
      ['sem JavaScript', { javaScriptEnabled: false }],
    ] as const) {
      const contexto = await browser.newContext({ ...DESKTOP, baseURL, ...opcoes })
      try {
        const outra = await contexto.newPage()
        await outra.goto('/')
        if (modo === 'normal') await esperarEntrada(outra)
        expect(reduzido.visivel, `texto de main com movimento reduzido e ${modo}`).toBe(
          (await textoDoMain(outra)).visivel,
        )
      } finally {
        await contexto.close()
      }
    }
  })
})

for (const [tela, opcoes] of [
  ['390×844', CELULAR],
  ['1440×900', DESKTOP],
] as const) {
  test.describe(`X4 controle Pausar animações (WCAG 2.2.2, ${tela})`, () => {
    test.use(opcoes)
    test(`X4 ${tela}: Pausar animações interrompe 100% das animações infinitas, fundo e mascotes e funciona por teclado`, async ({
      page,
    }) => {
      await page.goto('/')
      await esperarEntrada(page)

      const invol = page.locator('.sinapse-invol')
      const botaoPausa = page.locator('[data-testid="pausar-animacoes"]')
      await expect(botaoPausa).toBeVisible()
      await expect(botaoPausa).toHaveAccessibleName('Pausar animações')
      await expect(botaoPausa).toHaveAttribute('aria-pressed', 'false')
      await expect(invol).toHaveAttribute('data-motion', 'normal')
      await expect(page.locator('canvas.sinapse-fundo')).toHaveCount(1)

      const caixaBotao = await botaoPausa.boundingBox()
      expect(caixaBotao, 'dimensões do botão Pausar animações').not.toBeNull()
      if (caixaBotao) expect(caixaBotao.height, 'altura mínima do botão de pausa').toBeGreaterThanOrEqual(44)

      const infinitasAntes = await page.evaluate(
        () =>
          document
            .getAnimations()
            .filter((a) => a.playState === 'running' && a.effect?.getComputedTiming().iterations === Infinity).length,
      )
      expect(infinitasAntes, 'animações infinitas rodando antes de pausar').toBeGreaterThan(0)

      // Alcança o botão via Tab para conferir contorno visível (>= 3 px) e ativa com Enter.
      const linkAnterior = page.locator('.sinapse-papel-link').last()
      await linkAnterior.focus()
      await page.keyboard.press('Tab')
      await expect(botaoPausa).toBeFocused()
      const focoBotao = await botaoPausa.evaluate((el) => {
        const estilo = getComputedStyle(el)
        return { largura: Number.parseFloat(estilo.outlineWidth) || 0, estilo: estilo.outlineStyle }
      })
      expect(focoBotao.largura, 'outline-width do botão Pausar animações').toBeGreaterThanOrEqual(3)
      expect(focoBotao.estilo, 'outline-style do botão Pausar animações').not.toBe('none')

      await page.keyboard.press('Enter')
      await expect(botaoPausa).toHaveAttribute('aria-pressed', 'true')
      await expect(invol).toHaveAttribute('data-motion', 'reduzido')
      await expect(invol).toHaveAttribute('data-pausado', 'true')
      await expect(page.locator('canvas.sinapse-fundo')).toHaveCount(0)

      const infinitasPausadas = await page.evaluate(
        () =>
          document
            .getAnimations()
            .filter((a) => a.playState === 'running' && a.effect?.getComputedTiming().iterations === Infinity).length,
      )
      expect(infinitasPausadas, 'animações infinitas rodando após pausar').toBe(0)

      // Confirma que o mascote pousado no Hero também permanece estático após pausar.
      const lerMascoteHero = () =>
        page.locator('.sinapse-pouso canvas.sinapse-mascote').evaluate((el) => {
          if (!(el instanceof HTMLCanvasElement)) return ''
          const ctx = el.getContext('2d')
          if (!ctx || el.width <= 0 || el.height <= 0) return ''
          return Array.from(ctx.getImageData(0, 0, el.width, el.height).data).join(',')
        })
      const quadroHeroAntes = await lerMascoteHero()
      expect(quadroHeroAntes.length, 'canvas do Dendê do Hero desenhado').toBeGreaterThan(0)
      await page.waitForTimeout(1500)
      const quadroHeroDepois = await lerMascoteHero()
      expect(quadroHeroDepois, 'Dendê do Hero estático após pausar animações').toBe(quadroHeroAntes)

      // Clicar novamente retoma as animações contínuas.
      await botaoPausa.click()
      await expect(botaoPausa).toHaveAttribute('aria-pressed', 'false')
      await expect(invol).toHaveAttribute('data-motion', 'normal')
      await expect(invol).toHaveAttribute('data-pausado', 'false')
      await expect(page.locator('canvas.sinapse-fundo')).toHaveCount(1)
    })
  })
}

test.describe('X5 rede vertical responde a hover, foco e chaves (1440)', () => {
  test.use(DESKTOP)
  test('X5: hover, foco por Tab e clique atualizam data-lendo em ≤ 500 ms e data-vencedora em ≤ 5 s (≤ 500 ms em movimento reduzido)', async ({
    page,
    browser,
    baseURL,
  }) => {
    // Termina o hover em manutencao para que o foco por Tab começando em site teste uma troca real.
    const servicosHover = ['sistema', 'site', 'manutencao'] as const
    const servicosTab = ['site', 'sistema', 'manutencao'] as const

    await page.goto('/')
    await esperarEntrada(page)
    const grade = page.locator('.sinapse-servicos-grade')
    await grade.scrollIntoViewIfNeeded()

    // Hover em cada cartão de serviço.
    for (const id of servicosHover) {
      const cartao = page.locator(`.sinapse-servico[data-servico="${id}"]`)
      await cartao.scrollIntoViewIfNeeded()
      await cartao.hover()
      await expect(grade, `hover em ${id} marca data-lendo`).toHaveAttribute('data-lendo', id, { timeout: 500 })
      await expect(grade, `hover em ${id} elege data-vencedora`).toHaveAttribute('data-vencedora', id, {
        timeout: 5000,
      })
      await expect(cartao, `cartão ${id} marcado como vencedor`).toHaveAttribute('data-vencedora', 'true')
      await page.mouse.move(0, 0)
    }

    // Foco por teclado (Tab) chegando nos 3 cartões em sequência.
    const acaoRuido = page.locator('.sinapse-rede-acao')
    await acaoRuido.focus()
    for (const id of servicosTab) {
      const cartao = page.locator(`.sinapse-servico[data-servico="${id}"]`)
      let focado = false
      for (let t = 0; t < 12 && !focado; t++) {
        await page.keyboard.press('Tab')
        focado = await cartao.evaluate((el) => el === document.activeElement)
      }
      expect(focado, `Tab alcança o cartão ${id}`).toBe(true)
      await expect(grade, `foco em ${id} marca data-lendo`).toHaveAttribute('data-lendo', id, { timeout: 500 })
      await expect(grade, `foco em ${id} elege data-vencedora`).toHaveAttribute('data-vencedora', id, {
        timeout: 5000,
      })
    }

    // Clique numa chave tátil da barra da rede, conferindo aria-pressed exclusivo.
    const chaveSite = page.locator('.sinapse-rede-chave[data-servico="site"]')
    const chaveSistema = page.locator('.sinapse-rede-chave[data-servico="sistema"]')
    await chaveSite.click()
    await expect(grade, 'chave site elege data-vencedora').toHaveAttribute('data-vencedora', 'site', {
      timeout: 5000,
    })
    await expect(chaveSite, 'chave site com aria-pressed="true"').toHaveAttribute('aria-pressed', 'true')
    await expect(chaveSistema, 'chave sistema com aria-pressed="false"').toHaveAttribute('aria-pressed', 'false')

    // Botão Ruído e clique num pixel do sensor mantêm a rede funcional e com vencedora válida.
    await acaoRuido.click()
    await expect(grade, 'botão Ruído mantém data-vencedora válida').toHaveAttribute(
      'data-vencedora',
      /^(site|sistema|manutencao)$/,
      { timeout: 5000 },
    )
    const canvas = page.locator('.sinapse-rede')
    const caixa = await canvas.boundingBox()
    expect(caixa, 'dimensões do canvas da rede').not.toBeNull()
    if (caixa) {
      await page.mouse.click(caixa.x + caixa.width / 2, caixa.y + 82)
      await expect(grade, 'clique no sensor mantém data-vencedora válida').toHaveAttribute(
        'data-vencedora',
        /^(site|sistema|manutencao)$/,
        { timeout: 5000 },
      )
    }

    // Movimento reduzido: vencedora assenta em até 500 ms sem esperar onda nem caminhada, e data-lendo volta a nenhum.
    const contextoReduzido = await browser.newContext({ ...DESKTOP, baseURL, reducedMotion: 'reduce' })
    try {
      const pageRed = await contextoReduzido.newPage()
      await pageRed.goto('/')
      await esperarEntrada(pageRed)
      const gradeRed = pageRed.locator('.sinapse-servicos-grade')
      for (const id of servicosHover) {
        const cartao = pageRed.locator(`.sinapse-servico[data-servico="${id}"]`)
        await cartao.scrollIntoViewIfNeeded()
        await cartao.hover()
        await expect(gradeRed, `movimento reduzido: ${id} vence em ≤ 500 ms`).toHaveAttribute('data-vencedora', id, {
          timeout: 500,
        })
        await pageRed.mouse.move(0, 0)
        await expect(gradeRed, `movimento reduzido: data-lendo volta a nenhum após ${id}`).toHaveAttribute(
          'data-lendo',
          'nenhum',
          { timeout: 500 },
        )
      }
    } finally {
      await contextoReduzido.close()
    }
  })
})

test.describe('X7 telefone em linha única e placa interativa de Quem faz', () => {
  test('X7: .sinapse-numero-digitos fica em 1 linha dentro de .sinapse-sobre-dados em 375, 390, 768, 1024, 1280 e 1440', async ({
    browser,
    baseURL,
  }) => {
    const perfis: { largura: number; opcoes: BrowserContextOptions }[] = [
      { largura: 375, opcoes: CELULAR_375 },
      { largura: 390, opcoes: CELULAR },
      { largura: 768, opcoes: { viewport: { width: 768, height: 900 } } },
      { largura: 1024, opcoes: { viewport: { width: 1024, height: 900 } } },
      { largura: 1280, opcoes: { viewport: { width: 1280, height: 900 } } },
      { largura: 1440, opcoes: DESKTOP },
    ]
    for (const { largura, opcoes } of perfis) {
      const contexto = await browser.newContext({ ...opcoes, baseURL })
      try {
        const page = await contexto.newPage()
        await page.goto('/')
        await esperarEntrada(page)
        await page.evaluate(() => document.fonts.ready)
        await page.locator('#quem').scrollIntoViewIfNeeded()

        const medicao = await page.evaluate(() => {
          const digitos = document.querySelector('.sinapse-numero-digitos')
          const placa = document.querySelector('.sinapse-sobre-dados')
          if (!digitos || !placa) return null
          const range = document.createRange()
          range.selectNodeContents(digitos)
          const retangulos = Array.from(range.getClientRects()).filter((r) => r.width > 0 && r.height > 0)
          const topos = new Set(retangulos.map((r) => Math.round(r.top)))
          const caixaTexto = range.getBoundingClientRect()
          const caixaPlaca = placa.getBoundingClientRect()
          const estiloPlaca = getComputedStyle(placa)
          const bordaEsq = Number.parseFloat(estiloPlaca.borderLeftWidth)
          const bordaDir = Number.parseFloat(estiloPlaca.borderRightWidth)
          return {
            linhas: topos.size,
            textoEsq: caixaTexto.left,
            textoDir: caixaTexto.right,
            placaInternaEsq: caixaPlaca.left + bordaEsq,
            placaInternaDir: caixaPlaca.right - bordaDir,
          }
        })

        expect(medicao, `medição de .sinapse-numero-digitos em ${largura} px`).not.toBeNull()
        if (!medicao) continue
        expect(medicao.linhas, `número de linhas do telefone em ${largura} px`).toBe(1)
        expect(medicao.textoEsq, `borda esquerda do telefone em ${largura} px`).toBeGreaterThanOrEqual(
          medicao.placaInternaEsq - 0.5,
        )
        expect(medicao.textoDir, `borda direita do telefone em ${largura} px`).toBeLessThanOrEqual(
          medicao.placaInternaDir + 0.5,
        )

        // Em 1440 px, valida nomes acessíveis, chip LCD de coordenadas e chips da RAM.
        if (largura === 1440) {
          const lcd = page.locator('.sinapse-coordenadas')
          const numero = page.locator('.sinapse-numero')
          await expect(lcd).toHaveAccessibleName(/26,9189° S.*49,0658° O/)
          await expect(numero).toHaveAccessibleName(/WhatsApp/i)
          await expect(lcd).toHaveAttribute('aria-pressed', 'false')
          await expect(lcd).toContainText('26,9189° S')
          await expect(lcd).toContainText('49,0658° O')
          await lcd.click()
          await expect(lcd).toHaveAttribute('aria-pressed', 'true')
          await expect(lcd).toContainText('-26.9189')
          await expect(lcd).toContainText('-49.0658')
          await lcd.click()
          await expect(lcd).toHaveAttribute('aria-pressed', 'false')
          await expect(lcd).toContainText('26,9189° S')
          await expect(lcd).toContainText('49,0658° O')
        }
      } finally {
        await contexto.close()
      }
    }

    // Valida clique num chip da RAM de forma independente (sem clique prévio no LCD) e em movimento reduzido.
    const contextoRam = await browser.newContext({ ...DESKTOP, baseURL })
    try {
      const pageRam = await contextoRam.newPage()
      await pageRam.goto('/')
      await esperarEntrada(pageRam)
      await pageRam.locator('#quem').scrollIntoViewIfNeeded()

      const chip3 = pageRam.locator('.sinapse-ram-chip[data-chip="2"]')
      const endereco = pageRam.locator('.sinapse-ram-endereco')
      const legenda = pageRam.locator('.sinapse-ram-legenda')
      await chip3.click()
      await expect(chip3).toHaveAttribute('data-selecionado', 'true')
      await expect(chip3).toHaveAttribute('aria-pressed', 'true')
      await expect(endereco).toHaveAttribute('data-endereco', /^0x402[0-9A-F]$/)
      await expect(endereco).toHaveAttribute('data-modo', 'escrita')
      await expect(legenda).toHaveAttribute('data-ascii', 'chip 3 [LK]')

      await chip3.click()
      await expect(endereco).toHaveAttribute('data-modo', 'leitura')
    } finally {
      await contextoRam.close()
    }

    const contextoReduzido = await browser.newContext({ ...DESKTOP, baseURL, reducedMotion: 'reduce' })
    try {
      const pageRed = await contextoReduzido.newPage()
      await pageRed.goto('/')
      await esperarEntrada(pageRed)
      await pageRed.locator('#quem').scrollIntoViewIfNeeded()

      const chip3 = pageRed.locator('.sinapse-ram-chip[data-chip="2"]')
      const endereco = pageRed.locator('.sinapse-ram-endereco')
      await chip3.click()
      await expect(chip3).toHaveAttribute('aria-pressed', 'true')
      await expect(endereco).toHaveAttribute('data-endereco', '0x4020')
      await expect(endereco).toHaveAttribute('data-modo', 'escrita')
      await expect(pageRed.locator('.sinapse-ram-chip i[data-aceso]')).toHaveCount(0)
    } finally {
      await contextoReduzido.close()
    }
  })
})

test.describe('Fase 2: gaveta mobile em 375×667', () => {
  test.use(CELULAR_375)
  test('gaveta mobile: botão 3×3 ≥ 44×44 px abre, fecha com Escape devolvendo foco e fecha ao escolher seção', async ({
    page,
  }) => {
    await page.goto('/')
    await esperarEntrada(page)

    const botao = page.locator('.sinapse-burger')
    await expect(botao).toBeVisible()
    await expect(botao).toHaveAttribute('aria-expanded', 'false')
    const caixa = await botao.boundingBox()
    expect(caixa, 'dimensões do botão 3×3').not.toBeNull()
    if (caixa) {
      expect(caixa.width, 'largura mínima de toque do botão 3×3').toBeGreaterThanOrEqual(44)
      expect(caixa.height, 'altura mínima de toque do botão 3×3').toBeGreaterThanOrEqual(44)
    }

    const gaveta = page.locator('#sinapse-gaveta-mobile')
    await expect(gaveta).toHaveCount(0)

    await botao.click()
    await expect(botao).toHaveAttribute('aria-expanded', 'true')
    await expect(gaveta).toBeVisible()
    await expect(gaveta.locator('a.sinapse-gaveta-link')).toHaveCount(5)
    const whatsappGaveta = gaveta.locator('a[data-testid="whatsapp-gaveta"]')
    await expect(whatsappGaveta).toBeVisible()
    await expect(whatsappGaveta).toHaveAttribute('href', linkWhatsApp())

    await page.keyboard.press('Escape')
    await expect(gaveta).toHaveCount(0)
    await expect(botao).toHaveAttribute('aria-expanded', 'false')
    await expect(botao).toBeFocused()

    await botao.click()
    await expect(gaveta).toBeVisible()
    await gaveta.locator('a[href="#quem"]').click()
    await expect(gaveta).toHaveCount(0)
    await expect(botao).toHaveAttribute('aria-expanded', 'false')
  })
})

test.describe('Fase 2: scroll-spy, Dendê 1:1 e Rever abertura (1440)', () => {
  test.use(DESKTOP)
  test('cabeçalho e rodapé: scroll-spy marca aria-current="location", Dendê exibe dica e Rever abertura reexecuta cortina', async ({
    page,
  }) => {
    await page.goto('/')
    await esperarEntrada(page)

    await expect(page.locator('.sinapse-burger')).toHaveCount(0)
    await expect(page.locator('.sinapse-boot-canvas')).toHaveCount(0)

    const dendeBtn = page.locator('.sinapse-passeio-btn')
    await expect(dendeBtn).toBeVisible()
    await dendeBtn.click()
    const dica = page.locator('.sinapse-dende-dica')
    await expect(dica).toHaveAttribute('data-visivel', 'true')
    expect((await dica.textContent())?.trim().length ?? 0, 'texto da dica contextual do Dendê').toBeGreaterThan(3)

    await page.locator('#quem').scrollIntoViewIfNeeded()
    await expect(page.locator('.sinapse-nav-link[href="#quem"]')).toHaveAttribute('aria-current', 'location')

    const botaoRever = page.getByRole('button', { name: 'Rever abertura' })
    await botaoRever.scrollIntoViewIfNeeded()
    await expect(botaoRever).toBeVisible()
    await botaoRever.click()
    await expect(page.locator('.sinapse-invol')).toHaveAttribute('data-abertura-seq', '1')
    await expect(page.locator('.sinapse-boot-canvas')).toHaveCount(0, { timeout: 4000 })
  })
})

test.describe('Fase 3: Hero re-decodificável, Dendê 32-bit pousado e Marquee clicável (1440)', () => {
  test.use(DESKTOP)
  test('Hero: clique em palavra preserva texto (X3) e clique em "Sistemas" no marquee seleciona sistema em #servicos', async ({
    page,
  }) => {
    await page.goto('/')
    await esperarEntrada(page)

    const antes = await textoDoMain(page)
    const palavrasHero = page.locator('.sinapse-palavra-btn')
    await expect(palavrasHero).toHaveCount(3)
    for (const [idx, esperada] of ['Lucas', 'Elias', 'Dickmann'].entries()) {
      await expect(palavrasHero.nth(idx)).toHaveAccessibleName(new RegExp(`^${esperada}.*decodificação`, 'i'))
    }
    const primeiraPalavra = palavrasHero.first()
    await primeiraPalavra.click()
    await expect(primeiraPalavra.locator('.sinapse-decod-real')).toHaveText('Lucas')
    await expect(page.locator('[data-decodificando="true"]')).toHaveCount(0, { timeout: 3000 })
    const depois = await textoDoMain(page)
    expect(depois.visivel, 're-decodificação preserva texto visível de main (X3)').toBe(antes.visivel)

    // Dendê 32-bit pousado no Hero responde ao clique sem adicionar texto órfão no DOM.
    const pousoBtn = page.locator('.sinapse-pouso-btn')
    await expect(pousoBtn).toBeVisible()
    await pousoBtn.click()
    await expect(page.locator('.sinapse-balao')).toHaveAttribute('data-forcado', 'true')

    // Clique em "Sistemas" no marquee navega para #servicos e pré-seleciona `sistema` na rede.
    const linkSistemas = page.locator('.sinapse-papel-link', { hasText: 'Sistemas' })
    await linkSistemas.click()
    await expect(page.locator('.sinapse-invol')).toHaveAttribute('data-servico-externo', 'sistema')
    await expect(page.locator('.sinapse-servicos-grade')).toHaveAttribute('data-vencedora', 'sistema', {
      timeout: 5000,
    })
  })
})

test.describe('Fase 4: pintura contínua 12×12, Restaurar, telemetria viva, Operador 32-bit e bandeja prática (1440)', () => {
  test.use(DESKTOP)
  test('Serviços: arrasto no sensor 12×12 altera telemetria e exibe Restaurar, Restaurar limpa ruído e bandeja prática abre 3 etapas', async ({
    page,
  }) => {
    await page.goto('/')
    await esperarEntrada(page)

    const grade = page.locator('.sinapse-servicos-grade')
    await grade.scrollIntoViewIfNeeded()

    // Rede neural permanece acima dos 3 cartões, com texto de apoio direto, legenda e botão "Testar ruído" (D-04 Opção B).
    const apoioServicos = page.locator('#servicos .sinapse-servicos-apoio')
    await expect(apoioServicos).toContainText('Escolha o que o seu negócio precisa hoje')
    await expect(apoioServicos).not.toContainText(/rede decide|Dendê liga/i)
    await expect(page.locator('#servicos .sinapse-rede-legenda')).toContainText('Demonstração interativa')
    await expect(page.locator('#servicos .sinapse-rede-acao')).toHaveText('Testar ruído')
    const boxRede = await page.locator('#servicos .sinapse-rede-moldura').boundingBox()
    const boxLista = await page.locator('#servicos .sinapse-servicos-lista').boundingBox()
    expect(boxRede && boxLista && boxRede.y < boxLista.y, 'rede neural acima dos 3 cartões de serviço').toBe(true)

    // Dendê Operador 32-bit (canvas 76x46 com data-mascote) e trilhos de Escada de Jacó montados.
    const operadorCanvas = page.locator('.sinapse-operador-canvas')
    await expect(operadorCanvas).toHaveAttribute('data-mascote', '')
    await expect(page.locator('.sinapse-trilhos-jaco')).toBeVisible()

    // Telemetria começa no texto padrão e botão Restaurar começa oculto.
    const telemetria = page.locator('.sinapse-rede-telemetria')
    const restaurar = page.locator('.sinapse-rede-restaurar')
    await expect(telemetria).toContainText('sensor 12×12')
    await expect(restaurar).toHaveCount(0)

    // Arrasto contínuo sobre a sobreposição .sinapse-sensor-toque pinta múltiplas células 12×12.
    const sensor = page.locator('.sinapse-sensor-toque')
    await expect(sensor).toBeVisible()
    const caixa = await sensor.boundingBox()
    expect(caixa, 'dimensões da sobreposição .sinapse-sensor-toque').not.toBeNull()
    if (caixa) {
      await page.mouse.move(caixa.x + 6, caixa.y + 6)
      await page.mouse.down()
      await page.mouse.move(caixa.x + caixa.width * 0.45, caixa.y + 6, { steps: 6 })
      await page.mouse.move(caixa.x + caixa.width * 0.45, caixa.y + caixa.height * 0.45, { steps: 6 })
      await page.mouse.up()
    }

    await expect(telemetria).toHaveAttribute('data-editado', 'true')
    await expect(telemetria).toContainText(/pixel(s)? alterado(s)?/i)
    await expect(restaurar).toBeVisible()

    // Clique em Restaurar limpa o ruído, atualiza a telemetria e oculta o botão Restaurar.
    await restaurar.click()
    await expect(restaurar).toHaveCount(0)
    await expect(telemetria).toHaveAttribute('data-editado', 'false')
    await expect(telemetria).toContainText('Sensor restaurado')

    // Hierarquia semântica: cada serviço usa <h3> e <p> dentro do <article>.
    await expect(page.locator('article.sinapse-servico-item h3.sinapse-servico-nome')).toHaveCount(3)
    await expect(page.locator('article.sinapse-servico-item p.sinapse-servico-linha')).toHaveCount(3)

    // Bandeja <details> "Como funciona na prática" dentro do cartão abre 3 etapas factuais.
    const primeiroDetalhes = page.locator('.sinapse-servico-item[data-servico="site"] .sinapse-servico-pratica')
    await expect(primeiroDetalhes).not.toHaveAttribute('open', '')
    await primeiroDetalhes.locator('summary').click()
    await expect(primeiroDetalhes).toHaveAttribute('open', '')
    await expect(primeiroDetalhes.locator('.sinapse-servico-pratica-etapa')).toHaveCount(3)
    await expect(primeiroDetalhes).toContainText('Conversa e proposta')

    // Faixa sempre visível do processo de atendimento em 4 etapas (T-13, sem preços/prazos/garantias fixas).
    const processo = page.locator('#servicos .sinapse-processo')
    await expect(processo).toBeVisible()
    await expect(processo.locator('#sinapse-processo-titulo')).toHaveText(
      'Como funciona do primeiro contato até ir ao ar',
    )
    const etapasProcesso = processo.locator('.sinapse-processo-etapa')
    await expect(etapasProcesso).toHaveCount(4)
    await expect(etapasProcesso.nth(0)).toContainText('Conversa inicial')
    await expect(etapasProcesso.nth(1)).toContainText('Proposta sob medida')
    await expect(etapasProcesso.nth(2)).toContainText('Construção acompanhada')
    await expect(etapasProcesso.nth(3)).toContainText('Publicação e entrega')
  })
})

test.describe('Fase 5: Trabalhos com 3 projetos WebP, filtros, Fenda de Prisma 32-bit e Detalhes (1440)', () => {
  test.use(DESKTOP)
  test('Trabalhos: exibe 3 projetos https válidos (4:3 via srcSet), filtra por categoria, abre Detalhes e não aninha <a>', async ({
    page,
  }) => {
    await page.goto('/')
    await esperarEntrada(page)

    const secao = page.locator('#trabalhos')
    await secao.scrollIntoViewIfNeeded()
    await expect(secao).toHaveAttribute('data-visto', 'true')

    // Título contínuo "Trabalhos" (sem fatiamento de sílabas — D-09 Opção A) e Dendê dourado 32-bit.
    await expect(secao.locator('h2#sinapse-trabalhos-titulo')).toHaveText('Trabalhos')
    await expect(secao.locator('.sinapse-pedaco')).toHaveCount(0)
    await expect(secao.locator('.sinapse-trabalhos-mascote .sinapse-mascote')).toHaveAttribute('data-mascote', '')

    // 3 cartões de TRABALHOS_REAIS com links https:, target="_blank", rel="noopener noreferrer" e zero <a> aninhado.
    const cartoes = secao.locator('article.sinapse-trabalho')
    await expect(cartoes).toHaveCount(TRABALHOS_REAIS.length)
    await expect(secao.locator('article.sinapse-trabalho a a')).toHaveCount(0)

    // Todas as 3 imagens WebP carregam em 4:3 selecionando a variante 640w via srcSet/sizes em 1440 (DPR 1).
    await expect
      .poll(async () =>
        secao.locator('img').evaluateAll((imgs) =>
          imgs.map((img) => ({
            completo: img instanceof HTMLImageElement && img.complete,
            proporcao4por3:
              img instanceof HTMLImageElement && img.naturalWidth > 0 && img.naturalWidth * 3 === img.naturalHeight * 4,
            carregouVariante640: img instanceof HTMLImageElement && img.currentSrc.endsWith('-640.webp'),
          })),
        ),
      )
      .toEqual(TRABALHOS_REAIS.map(() => ({ completo: true, proporcao4por3: true, carregouVariante640: true })))

    await expect(secao.locator('canvas.sinapse-trabalho-fenda')).toHaveCount(TRABALHOS_REAIS.length)

    for (const trabalho of TRABALHOS_REAIS) {
      const cartao = secao.locator(`article.sinapse-trabalho[data-categoria="${trabalho.categoria}"]`, {
        hasText: trabalho.nome,
      })
      const linkPrincipal = cartao.locator('h3.sinapse-trabalho-nome a.sinapse-trabalho-principal')
      await expect(linkPrincipal).toHaveAttribute('href', /^https:\/\//)
      await expect(linkPrincipal).toHaveAttribute('target', '_blank')
      await expect(linkPrincipal).toHaveAttribute('rel', 'noopener noreferrer')
      const imagem = cartao.locator('img')
      await expect(imagem).toHaveAttribute('alt', `Prévia de ${trabalho.nome}: ${trabalho.tipo}`)
      await expect(imagem).toHaveAttribute('decoding', 'async')
      if (trabalho.imagem && trabalho.imagemPequena) {
        await expect(imagem).toHaveAttribute('srcset', `${trabalho.imagemPequena} 640w, ${trabalho.imagem} 1200w`)
        await expect(imagem).toHaveAttribute('sizes', /\(max-width: 767px\) calc\(100vw - 68px\)/)
      }
    }

    // Belezuura aparece primeiro com selo "Loja real em Blumenau" e contexto visível fora de Detalhes.
    await expect(cartoes.first()).toContainText('Belezuura')
    await expect(cartoes.first()).toContainText('Loja real em Blumenau')
    await expect(cartoes.first().locator('.sinapse-trabalho-destaque')).toContainText('sem tirar a loja do ar')
    await expect(cartoes.first().locator('a.sinapse-trabalho-codigo')).toHaveCount(0)

    // Sem jargão técnico voltado a leigos nos cartões comerciais (Modo Raio-X desligado).
    await expect(secao).not.toContainText(/Vue 3|Headless|Docker/i)

    // Painel Detalhes usa <details> nativo (presente no HTML inicial para SEO e paridade X3) e alterna ao clicar.
    const cartaoSmash = secao.locator('article.sinapse-trabalho', { hasText: 'Smash Burger' })
    await expect(cartaoSmash).toContainText('Projeto demonstrativo')
    const blocoDetalhes = cartaoSmash.locator('details.sinapse-trabalho-detalhes-bloco')
    const resumoDetalhes = blocoDetalhes.locator('summary.sinapse-trabalho-detalhes')
    await expect(blocoDetalhes).not.toHaveAttribute('open', '')
    await expect(blocoDetalhes.locator('.sinapse-trabalho-extra')).toContainText('Cardápio personalizável')
    await expect(blocoDetalhes.locator('.sinapse-trabalho-extra')).not.toContainText('Vue 3')
    await resumoDetalhes.click()
    await expect(blocoDetalhes).toHaveAttribute('open', '')
    await expect(blocoDetalhes.locator('.sinapse-trabalho-extra')).toBeVisible()
    await resumoDetalhes.click()
    await expect(blocoDetalhes).not.toHaveAttribute('open', '')

    // Mãos de Tesoura exibe selo "Projeto demonstrativo" e link Ver código para o GitHub.
    const cartaoBarbearia = secao.locator('article.sinapse-trabalho', { hasText: 'Mãos de Tesoura' })
    await expect(cartaoBarbearia).toContainText('Projeto demonstrativo')
    const codigoBarbearia = cartaoBarbearia.locator('a.sinapse-trabalho-codigo')
    await expect(codigoBarbearia).toHaveAttribute('href', 'https://github.com/ldickmann/maos-de-tesoura')
    await expect(codigoBarbearia).toHaveAttribute('target', '_blank')
    await expect(codigoBarbearia).toHaveAttribute('rel', 'noopener noreferrer')

    // Filtros progressivos (Todos, Site, Sistema, Loja) e link secundário Ver código só onde há repositório.
    const filtroSistema = secao.locator('.sinapse-trabalhos-filtro[data-categoria="sistema"]')
    await filtroSistema.click()
    await expect(filtroSistema).toHaveAttribute('aria-pressed', 'true')
    await expect(cartoes).toHaveCount(1)
    await expect(cartoes.first()).toContainText('Smash Burger')
    const linkCodigo = cartoes.first().locator('a.sinapse-trabalho-codigo')
    await expect(linkCodigo).toHaveAttribute('href', 'https://github.com/ldickmann/smash-burguer')
    await expect(linkCodigo).toHaveAttribute('target', '_blank')
    await expect(linkCodigo).toHaveAttribute('rel', 'noopener noreferrer')

    const filtroLoja = secao.locator('.sinapse-trabalhos-filtro[data-categoria="loja"]')
    await filtroLoja.click()
    await expect(cartoes).toHaveCount(1)
    await expect(cartoes.first()).toContainText('Belezuura')
    await expect(cartoes.first().locator('a.sinapse-trabalho-codigo')).toHaveCount(0)

    const filtroTodos = secao.locator('.sinapse-trabalhos-filtro[data-categoria="todos"]')
    await filtroTodos.click()
    await expect(cartoes).toHaveCount(TRABALHOS_REAIS.length)
  })
})

test.describe('Fase 6: Quem faz PCB, Holograma RAM 32-bit, Dendê Leitor, Copiar número e DIP Raio-X (1440)', () => {
  test.use(DESKTOP)
  test('Quem faz: holograma RAM 120×27, Dendê Leitor aciona chips/modo, Copiar atualiza aria-live e DIP alterna Raio-X', async ({
    page,
    browser,
    baseURL,
  }) => {
    await page.goto('/')
    await esperarEntrada(page)

    const secao = page.locator('#quem')
    await secao.scrollIntoViewIfNeeded()
    await expect(secao).toHaveAttribute('data-visto', 'true')

    // Trajetória confirmada, formação UNIVALI e link verificado do LinkedIn (sem Credly, "formado" ou NFS-e).
    await expect(secao).toContainText('Belezuura')
    await expect(secao).toContainText('Lesco Revestimentos')
    await expect(secao).toContainText('Roos Corporation')
    await expect(secao).toContainText('Centro Esperança')
    await expect(secao).toContainText('UNIVALI')
    await expect(secao).toContainText('2015 a 2022')
    const linkLinkedin = secao.locator('a.sinapse-sobre-linkedin')
    await expect(linkLinkedin).toHaveAttribute('href', PERFIL_LINKEDIN)
    await expect(linkLinkedin).toHaveAttribute('target', '_blank')
    await expect(linkLinkedin).toHaveAttribute('rel', 'noopener noreferrer')
    await expect(linkLinkedin).toHaveAccessibleName(/LinkedIn.*nova aba/i)
    const textoMain = (await textoDoMain(page)).visivel
    expect(
      textoMain,
      'ausência de termos vedados (formado, NFS-e, nota fiscal, Credly, vou até você, preços, prazos ou garantias fixas)',
    ).not.toMatch(/\bformado\b|NFS-e|nota fiscal|credly|vou até você|R\$|dias úteis|garantia de/i)
    await expect(secao).toContainText('Blumenau, Indaial e Timbó, reunião presencial a combinar.')

    // Holograma RAM 32-bit presente acima dos 8 chips DIMM.
    const holograma = secao.locator('canvas.sinapse-ram-holograma')
    await expect(holograma).toBeVisible()
    await expect(holograma).toHaveAttribute('width', '120')
    await expect(holograma).toHaveAttribute('height', '27')
    await expect(holograma).toHaveAttribute('aria-hidden', 'true')

    // Dendê Leitor Rosa 32-bit ampliado (72x72 no desktop) com canvas data-mascote e mini-balão via attr().
    const leitorBtn = secao.locator('.sinapse-ram-mascote-btn')
    await expect(leitorBtn).toBeVisible()
    await expect(leitorBtn.locator('canvas.sinapse-mascote')).toHaveAttribute('data-mascote', '')
    const dimensoesLeitor = await leitorBtn.evaluate((el) => ({
      largura: el instanceof HTMLElement ? el.offsetWidth : 0,
      altura: el instanceof HTMLElement ? el.offsetHeight : 0,
    }))
    expect(dimensoesLeitor.largura, 'offsetWidth do botão do Dendê Leitor').toBeGreaterThanOrEqual(72)
    expect(dimensoesLeitor.altura, 'offsetHeight do botão do Dendê Leitor').toBeGreaterThanOrEqual(72)
    const caixaLeitor = await leitorBtn.boundingBox()
    expect(caixaLeitor, 'dimensões do botão do Dendê Leitor').not.toBeNull()
    if (caixaLeitor) {
      expect(Math.round(caixaLeitor.width)).toBeGreaterThanOrEqual(72)
      expect(Math.round(caixaLeitor.height)).toBeGreaterThanOrEqual(72)
    }

    const balao = secao.locator('.sinapse-ram-balao')
    await expect(balao).toHaveText('')
    await leitorBtn.click()
    await expect(secao.locator('.sinapse-ram-chip[data-chip="0"]')).toHaveAttribute('data-selecionado', 'true')
    await expect(secao.locator('.sinapse-ram-endereco')).toHaveAttribute('data-modo', 'escrita')
    await expect(balao).toHaveAttribute('data-visivel', 'true')
    await expect(balao).toHaveAttribute('data-fala', 'gravando DLK')

    await leitorBtn.click()
    await expect(secao.locator('.sinapse-ram-chip[data-chip="1"]')).toHaveAttribute('data-selecionado', 'true')
    await expect(secao.locator('.sinapse-ram-endereco')).toHaveAttribute('data-modo', 'leitura')
    await expect(balao).toHaveAttribute('data-fala', 'lendo DLK')

    // Botão Copiar número (>= 44px) e região role="status" aria-live="polite" vazia no carregamento inicial (X3).
    const statusCopia = secao.locator('.sinapse-copiado-status')
    await expect(statusCopia).toHaveAttribute('role', 'status')
    await expect(statusCopia).toHaveAttribute('aria-live', 'polite')
    await expect(statusCopia).toHaveText('')

    const copiarBtn = secao.locator('.sinapse-copiar-btn')
    const caixaCopiar = await copiarBtn.boundingBox()
    expect(caixaCopiar, 'dimensões do botão Copiar número').not.toBeNull()
    if (caixaCopiar) expect(caixaCopiar.height).toBeGreaterThanOrEqual(44)
    await copiarBtn.click()
    await expect(statusCopia).not.toHaveText('')

    // Chave DIP "Bastidores técnicos" (>= 44px) com descrição ligada por aria-describedby alterna data-xray="true".
    const invol = page.locator('.sinapse-invol')
    const dipBtn = secao.locator('.sinapse-dip-btn')
    await expect(dipBtn).toContainText('Bastidores técnicos')
    await expect(dipBtn).toHaveAttribute('aria-describedby', 'sinapse-dip-desc')
    await expect(secao.locator('#sinapse-dip-desc')).toBeVisible()
    await expect(invol).toHaveAttribute('data-xray', 'false')
    await expect(dipBtn).toHaveAttribute('aria-pressed', 'false')
    await expect(page.locator('.sinapse-xray-chip')).toHaveCount(0)

    const caixaDip = await dipBtn.boundingBox()
    expect(caixaDip, 'dimensões da chave DIP Modo Raio-X').not.toBeNull()
    if (caixaDip) expect(caixaDip.height).toBeGreaterThanOrEqual(44)

    await dipBtn.click()
    await expect(invol).toHaveAttribute('data-xray', 'true')
    await expect(dipBtn).toHaveAttribute('aria-pressed', 'true')
    expect(await page.locator('.sinapse-xray-chip').count()).toBeGreaterThanOrEqual(4)
    await expect(secao.locator('.sinapse-xray-chip')).toBeVisible()

    await dipBtn.click()
    await expect(invol).toHaveAttribute('data-xray', 'false')
    await expect(dipBtn).toHaveAttribute('aria-pressed', 'false')
    await expect(page.locator('.sinapse-xray-chip')).toHaveCount(0)

    // Movimento reduzido: Dendê Leitor alterna chip/modo sem acender células [data-aceso] (G7/X4/X7).
    const contextoReduzido = await browser.newContext({ ...DESKTOP, baseURL, reducedMotion: 'reduce' })
    try {
      const pageRed = await contextoReduzido.newPage()
      await pageRed.goto('/')
      await esperarEntrada(pageRed)
      await pageRed.locator('#quem').scrollIntoViewIfNeeded()

      await pageRed.locator('.sinapse-ram-mascote-btn').click()
      await expect(pageRed.locator('.sinapse-ram-chip[data-chip="0"]')).toHaveAttribute('data-selecionado', 'true')
      await expect(pageRed.locator('.sinapse-ram-endereco')).toHaveAttribute('data-modo', 'escrita')
      await expect(pageRed.locator('.sinapse-ram-chip i[data-aceso]')).toHaveCount(0)
    } finally {
      await contextoReduzido.close()
    }
  })
})

test.describe('Fase 7: Perguntas (filtros + ponte), Montador em 2 toques, Farol WhatsApp e AssinaturaStory (1440)', () => {
  test.use(DESKTOP)
  test('Perguntas filtra e expõe ponte #contato; Contato atualiza prévia/href, acende Farol WhatsApp e preserva AssinaturaStory', async ({
    page,
  }) => {
    await page.goto('/')
    await esperarEntrada(page)

    // G4 no carregamento inicial: CTA final igual a linkWhatsApp().
    const ctaFinal = page.locator('[data-testid="whatsapp-final"]')
    await expect(ctaFinal).toHaveAttribute('href', linkWhatsApp())

    // 1. Perguntas: filtros progressivos + ponte #contato ao abrir perguntas de "Começar" e "Atendimento".
    const perguntas = page.locator('#perguntas')
    await perguntas.scrollIntoViewIfNeeded()
    await expect(perguntas.locator('.sinapse-pergunta')).toHaveCount(7)

    const filtroComecar = perguntas.locator('.sinapse-perguntas-filtro[data-categoria="comecar"]')
    await filtroComecar.click()
    await expect(filtroComecar).toHaveAttribute('aria-pressed', 'true')
    await expect(perguntas.locator('.sinapse-pergunta')).toHaveCount(2)

    const primeiraPergunta = perguntas.locator('.sinapse-pergunta').first()
    const ponte = primeiraPergunta.locator('a.sinapse-pergunta-ponte')
    await expect(ponte).not.toHaveAttribute('data-efeito', '')
    await primeiraPergunta.locator('summary').click()
    await expect(primeiraPergunta).toHaveAttribute('open', '')
    await expect(ponte).toHaveAttribute('href', '#contato')
    await expect(ponte).toHaveAttribute('data-efeito', '')

    // "Quanto custa?" detalha orçamento sob consulta e proposta individual sem preços, prazos nem NFS-e (D-02/D-03).
    const perguntaPreco = perguntas.locator('.sinapse-pergunta', { hasText: 'Quanto custa?' })
    await perguntaPreco.locator('summary').click()
    await expect(perguntaPreco).toHaveAttribute('open', '')
    await expect(perguntaPreco).toContainText('proposta individual detalhando o escopo e as condições')
    await expect(perguntaPreco).not.toContainText(/R\$|NFS-e|nota fiscal|dias úteis/i)

    // Filtro "Atendimento" traz localidade e expectativa pós-clique com horário confirmado (Pendência 7).
    await perguntas.locator('.sinapse-perguntas-filtro[data-categoria="atendimento"]').click()
    await expect(perguntas.locator('.sinapse-pergunta')).toHaveCount(2)
    const perguntaPosClique = perguntas.locator('.sinapse-pergunta', {
      hasText: 'Como funciona depois que eu chamo no WhatsApp?',
    })
    await perguntaPosClique.locator('summary').click()
    await expect(perguntaPosClique).toHaveAttribute('open', '')
    await expect(perguntaPosClique).toContainText(HORARIO_ATENDIMENTO)
    await expect(perguntaPosClique.locator('a.sinapse-pergunta-ponte')).toHaveAttribute('href', '#contato')

    await perguntas.locator('.sinapse-perguntas-filtro[data-categoria="tecnico"]').click()
    await expect(perguntas.locator('.sinapse-pergunta')).toHaveCount(3)

    await perguntas.locator('.sinapse-perguntas-filtro[data-categoria="todas"]').click()
    await expect(perguntas.locator('.sinapse-pergunta')).toHaveCount(7)

    // 2. Contato: título contínuo (D-09 Opção A) e Montador em 2 toques.
    const contato = page.locator('#contato')
    await contato.scrollIntoViewIfNeeded()
    await expect(contato.locator('h2#sinapse-contato-titulo')).toHaveText('Contato')
    await expect(contato.locator('.sinapse-pedaco')).toHaveCount(0)
    await expect(contato.locator('.sinapse-aceno canvas.sinapse-mascote')).toHaveAttribute('data-mascote', '')
    const balaoAceno = contato.locator('.sinapse-aceno-balao')
    await expect(balaoAceno).toHaveText('')

    const previa = contato.locator('.sinapse-montador-mensagem')
    await expect(previa).toHaveAttribute('role', 'status')
    await expect(previa).toHaveAttribute('aria-live', 'polite')
    await expect(previa).toHaveText(montarMensagemWhatsApp('site', 'qualquer'))

    await contato.locator('.sinapse-montador-chip[data-grupo="assunto"][data-valor="sistema"]').click()
    await contato.locator('.sinapse-montador-chip[data-grupo="formato"][data-valor="presencial"]').click()

    const esperada = montarMensagemWhatsApp('sistema', 'presencial')
    await expect(previa).toHaveText(esperada)
    await expect(ctaFinal).toHaveAttribute('href', linkWhatsApp(esperada))
    await expect(balaoAceno).toHaveAttribute('data-visivel', 'true')

    // 3. Farol WhatsApp: hover e foco por Tab aplicam exatamente --color-sinapse-whatsapp no background.
    const corEsperadaWa = await page.evaluate(() => {
      const probe = document.createElement('span')
      probe.style.backgroundColor = 'var(--color-sinapse-whatsapp)'
      document.body.appendChild(probe)
      const cor = getComputedStyle(probe).backgroundColor
      probe.remove()
      return cor
    })

    await ctaFinal.hover()
    await expect(ctaFinal).toHaveAttribute('data-ativo', 'true')
    await expect.poll(() => ctaFinal.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(corEsperadaWa)

    await page.mouse.move(0, 0)
    await expect(ctaFinal).toHaveAttribute('data-ativo', 'false')

    const ultimoChipFormato = contato.locator('.sinapse-montador-chip[data-grupo="formato"]').last()
    await ultimoChipFormato.focus()
    let focadoPorTab = false
    for (let i = 0; i < 6 && !focadoPorTab; i++) {
      await page.keyboard.press('Tab')
      focadoPorTab = await ctaFinal.evaluate((el) => el === document.activeElement)
    }
    expect(focadoPorTab, 'Tab chega em whatsapp-final').toBe(true)
    await expect(ctaFinal).toHaveAttribute('data-ativo', 'true')
    await expect.poll(() => ctaFinal.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(corEsperadaWa)

    // 4. Modo Raio-X exibe chips em todas as 6 seções (incluindo Perguntas e Contato).
    const dip = page.locator('.sinapse-dip-btn')
    await dip.scrollIntoViewIfNeeded()
    await dip.click()
    await expect(page.locator('.sinapse-xray-chip')).toHaveCount(6)
    await expect(perguntas.locator('.sinapse-xray-chip')).toBeVisible()
    await expect(contato.locator('.sinapse-xray-chip')).toBeVisible()
    await dip.click()
    await expect(page.locator('.sinapse-xray-chip')).toHaveCount(0)

    // 5. Assinatura Story intacta ao final da página, com rel="noopener noreferrer me" (sem nofollow).
    const assinatura = page.locator('.sinapse-assinatura .ldk-story')
    await assinatura.scrollIntoViewIfNeeded()
    await expect(assinatura).toBeVisible()
    await expect(assinatura.locator('a')).toHaveAttribute('rel', 'noopener noreferrer me')
  })

  test('Fluxo Serviços -> Contato pré-seleciona assunto no Montador, atualiza presencial e expõe CTAs contextuais', async ({
    page,
  }) => {
    await page.goto('/')
    await esperarEntrada(page)

    // Carga inicial preserva G4 em todos os links de WhatsApp, inclusive nos CTAs contextuais de Trabalhos e Quem faz.
    await conferirLinksWhatsApp(page, 4)
    await expect(page.locator('[data-testid="whatsapp-trabalhos"]')).toHaveAttribute('href', linkWhatsApp())
    await expect(page.locator('[data-testid="whatsapp-sobre"]')).toHaveAttribute('href', linkWhatsApp())

    const contato = page.locator('#contato')
    const chipPresencial = contato.locator('.sinapse-montador-chip[data-grupo="formato"][data-valor="presencial"]')
    await expect(chipPresencial).toContainText('Blumenau, Indaial e Timbó')
    const horarioContato = contato.locator('[data-testid="contato-horario"]')
    await expect(horarioContato).toHaveText(`Atendimento direto com Lucas pelo WhatsApp, de ${HORARIO_ATENDIMENTO}.`)
    await expect(horarioContato).not.toContainText('segure o botão')

    // Clicar em "Sistema ou painel sob medida" pré-seleciona `sistema` no Montador e atualiza `whatsapp-final`.
    const cartaoSistema = page.locator('.sinapse-servico[data-servico="sistema"]')
    await cartaoSistema.scrollIntoViewIfNeeded()
    await cartaoSistema.click()

    const chipSistema = contato.locator('.sinapse-montador-chip[data-grupo="assunto"][data-valor="sistema"]')
    const previa = contato.locator('.sinapse-montador-mensagem')
    const ctaFinal = page.locator('[data-testid="whatsapp-final"]')
    const msgSistema = montarMensagemWhatsApp('sistema', 'qualquer')

    await expect(chipSistema).toHaveAttribute('aria-pressed', 'true')
    await expect(previa).toHaveText(msgSistema)
    await expect(ctaFinal).toHaveAttribute('href', linkWhatsApp(msgSistema))

    // Clicar em "Manutenção e evolução de site que já existe" atualiza para `manutencao`.
    const cartaoManutencao = page.locator('.sinapse-servico[data-servico="manutencao"]')
    await cartaoManutencao.scrollIntoViewIfNeeded()
    await cartaoManutencao.click()

    const chipManutencao = contato.locator('.sinapse-montador-chip[data-grupo="assunto"][data-valor="manutencao"]')
    const msgManutencao = montarMensagemWhatsApp('manutencao', 'qualquer')

    await expect(chipManutencao).toHaveAttribute('aria-pressed', 'true')
    await expect(previa).toHaveText(msgManutencao)
    await expect(ctaFinal).toHaveAttribute('href', linkWhatsApp(msgManutencao))
  })
})
