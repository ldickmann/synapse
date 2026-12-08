// Leitura em runtime dos tokens `--color-sinapse-*` para o motor pixel dual-buffer (G26).
// Nenhum literal de cor entra neste módulo: todas as cores nascem de `app/tokens.css`.

/** Tupla imutável de canais RGB inteiros no intervalo `[0..255]`. */
export type Rgb = readonly [r: number, g: number, b: number]

/** Nomes tipados de todas as cores de `app/tokens.css` disponíveis para renderização em pixel art. */
export type NomeCorPixel =
  | 'fundoBaixo'
  | 'fundo'
  | 'fundoAlto'
  | 'ceu'
  | 'azul'
  | 'linha'
  | 'poeira'
  | 'acento'
  | 'brasa'
  | 'pessego'
  | 'dourado'
  | 'rosa'
  | 'estrela'
  | 'ferrugem'
  | 'marrom'
  | 'texto'
  | 'textoSuave'
  | 'logoLetra'
  | 'logoAcento'
  | 'whatsapp'
  | 'whatsappEscuro'

/** Paleta completa lida de `app/tokens.css`, exposta em tuplas `Rgb` e nas strings hex originais. */
export type PaletaPixel = Readonly<Record<NomeCorPixel, Rgb>> & {
  readonly rgb: Readonly<Record<NomeCorPixel, Rgb>>
  readonly hex: Readonly<Record<NomeCorPixel, string>>
}

const HEX_SEIS = /^[0-9a-fA-F]{6}$/
const HEX_TRES = /^[0-9a-fA-F]{3}$/
const FALLBACK_RGB: Rgb = [0, 0, 0]
const CACHE_PALETA = new WeakMap<Element, PaletaPixel>()

function limitarCanal(valor: number): number {
  if (!Number.isFinite(valor)) return 0
  return Math.min(255, Math.max(0, Math.round(valor)))
}

/**
 * Converte uma string hexadecimal (`#rrggbb`, `#rgb` ou sem `#`) em tupla `Rgb`.
 * Retorna `[0, 0, 0]` sem literais de cor caso a entrada esteja vazia ou malformada.
 */
export function hexParaRgb(hex: string): Rgb {
  const texto = hex.trim()
  const corpo = texto.startsWith('#') ? texto.slice(1) : texto

  if (HEX_SEIS.test(corpo)) {
    const r = Number.parseInt(corpo.slice(0, 2), 16)
    const g = Number.parseInt(corpo.slice(2, 4), 16)
    const b = Number.parseInt(corpo.slice(4, 6), 16)
    return [limitarCanal(r), limitarCanal(g), limitarCanal(b)]
  }

  if (HEX_TRES.test(corpo)) {
    const c0 = corpo[0] ?? '0'
    const c1 = corpo[1] ?? '0'
    const c2 = corpo[2] ?? '0'
    const r = Number.parseInt(`${c0}${c0}`, 16)
    const g = Number.parseInt(`${c1}${c1}`, 16)
    const b = Number.parseInt(`${c2}${c2}`, 16)
    return [limitarCanal(r), limitarCanal(g), limitarCanal(b)]
  }

  return FALLBACK_RGB
}

/**
 * Escala o brilho de uma tupla `Rgb` por `fator` (`< 1` escurece, `> 1` clareia), saturando em `[0..255]`.
 * Entradas não finitas retornam `[0, 0, 0]` (ou `[255, 255, 255]` para `+Infinity`).
 */
export function sombrearRgb(cor: Rgb, fator: number): Rgb {
  if (fator === Number.POSITIVE_INFINITY) return [255, 255, 255]
  if (!Number.isFinite(fator) || fator <= 0) return FALLBACK_RGB
  return [limitarCanal(cor[0] * fator), limitarCanal(cor[1] * fator), limitarCanal(cor[2] * fator)]
}

/**
 * Interpola linearmente duas cores `Rgb` no parâmetro `t` limitado a `[0..1]`.
 * Protege `NaN` (trata como `0`) e infinitos (`+Infinity` vira `1`, `-Infinity` vira `0`).
 */
export function misturarRgb(a: Rgb, b: Rgb, t: number): Rgb {
  const k = t === Number.POSITIVE_INFINITY ? 1 : Number.isFinite(t) ? Math.min(1, Math.max(0, t)) : 0
  return [
    limitarCanal(a[0] + (b[0] - a[0]) * k),
    limitarCanal(a[1] + (b[1] - a[1]) * k),
    limitarCanal(a[2] + (b[2] - a[2]) * k),
  ]
}

/**
 * Lê todas as cores `--color-sinapse-*` em runtime a partir de `raiz` (padrão `document.documentElement`).
 * Mantém conformidade estrita com G26 e degrada com segurança fora do navegador.
 */
export function lerPaletaPixel(raiz?: Element): PaletaPixel {
  const alvo = raiz ?? (typeof document !== 'undefined' ? document.documentElement : null)
  if (alvo !== null) {
    const cacheada = CACHE_PALETA.get(alvo)
    if (cacheada !== undefined) return cacheada
  }
  const estilo = alvo && typeof getComputedStyle === 'function' ? getComputedStyle(alvo) : null
  const ler = (token: string): string => (estilo ? estilo.getPropertyValue(`--color-sinapse-${token}`).trim() : '')

  const hex: Record<NomeCorPixel, string> = {
    fundoBaixo: ler('fundo-baixo'),
    fundo: ler('fundo'),
    fundoAlto: ler('fundo-alto'),
    ceu: ler('ceu'),
    azul: ler('azul'),
    linha: ler('linha'),
    poeira: ler('poeira'),
    acento: ler('acento'),
    brasa: ler('brasa'),
    pessego: ler('pessego'),
    dourado: ler('dourado'),
    rosa: ler('rosa'),
    estrela: ler('estrela'),
    ferrugem: ler('ferrugem'),
    marrom: ler('marrom'),
    texto: ler('texto'),
    textoSuave: ler('texto-suave'),
    logoLetra: ler('logo-letra'),
    logoAcento: ler('logo-acento'),
    whatsapp: ler('whatsapp'),
    whatsappEscuro: ler('whatsapp-escuro'),
  }

  const rgb: Record<NomeCorPixel, Rgb> = {
    fundoBaixo: hexParaRgb(hex.fundoBaixo),
    fundo: hexParaRgb(hex.fundo),
    fundoAlto: hexParaRgb(hex.fundoAlto),
    ceu: hexParaRgb(hex.ceu),
    azul: hexParaRgb(hex.azul),
    linha: hexParaRgb(hex.linha),
    poeira: hexParaRgb(hex.poeira),
    acento: hexParaRgb(hex.acento),
    brasa: hexParaRgb(hex.brasa),
    pessego: hexParaRgb(hex.pessego),
    dourado: hexParaRgb(hex.dourado),
    rosa: hexParaRgb(hex.rosa),
    estrela: hexParaRgb(hex.estrela),
    ferrugem: hexParaRgb(hex.ferrugem),
    marrom: hexParaRgb(hex.marrom),
    texto: hexParaRgb(hex.texto),
    textoSuave: hexParaRgb(hex.textoSuave),
    logoLetra: hexParaRgb(hex.logoLetra),
    logoAcento: hexParaRgb(hex.logoAcento),
    whatsapp: hexParaRgb(hex.whatsapp),
    whatsappEscuro: hexParaRgb(hex.whatsappEscuro),
  }

  const paleta: PaletaPixel = {
    ...rgb,
    rgb,
    hex,
  }

  if (alvo !== null && hex.fundo !== '') {
    CACHE_PALETA.set(alvo, paleta)
  }

  return paleta
}
