// Leitura dos tokens `--color-sinapse-*` em runtime para o canvas da rede neural (G26).
// Todas as cores com transparência são pré-calculadas aqui para evitar alocações por quadro.

const HEX_SEIS = /^#[0-9a-fA-F]{6}$/

/** Par de alfas pré-calculados para o halo em degraus de pixel (sem `shadowBlur`). */
export type HaloCor = {
  readonly externo: string
  readonly interno: string
}

/** Conjunto de cores dos 3 tiers de contribuição sináptica de uma camada intermediária. */
export type TierCorCamada = {
  readonly tier1: string
  readonly tier2: string
  readonly tier3Halo: string
  readonly tier3Nucleo: string
}

/** Paleta de tokens e cores pré-calculadas usada pelo desenho da rede em canvas 2D. */
export type PaletaRede = {
  readonly baixo: string
  readonly fundo: string
  readonly fundoAlto: string
  readonly linha: string
  readonly ceu: string
  readonly azul: string
  readonly poeira: string
  readonly acento: string
  readonly brasa: string
  readonly dourado: string
  readonly pessego: string
  readonly rosa: string
  readonly texto: string
  readonly suave: string
  readonly estrela: string
  readonly coresSaida: readonly [string, string, string]
  readonly coresSaidaForte: readonly [string, string, string]
  readonly coresSaidaSuave: readonly [string, string, string]
  readonly coresSaidaHalo: readonly [string, string, string]
  readonly alfaBase: readonly [string, string, string]
  readonly tiersCamada: readonly [TierCorCamada, TierCorCamada]
  readonly corGradeCruz: string
  readonly corSubgradeSensor: string
  readonly corFaixaFundo: string
  readonly corChassiModulo: string
  readonly corChassiVencedor: string
  readonly corPixelApagado: string
  readonly corSegmentoApagado: string
  readonly corCeuSuave: string
  readonly corCeuPino: string
  readonly corEstrelaSuave: string
  readonly corLinhaSutil: string
  readonly corAcentoForte: string
  readonly corDouradoForte: string
  readonly corDouradoSuave: string
  readonly corRosaForte: string
  readonly corRosaSuave: string
  readonly halos: Readonly<Record<'azul' | 'acento' | 'dourado' | 'pessego' | 'estrela', HaloCor>>
}

/**
 * Converte hex `#rrggbb` + alfa `[0..1]` para hex de 8 dígitos (evita `rgb()`/`rgba()`, G26).
 * Devolve `hex` sem alteração se o token lido não estiver no formato `#rrggbb`.
 */
export function comAlfa(hex: string, alfa: number): string {
  if (!HEX_SEIS.test(hex)) return hex
  const seguro = Number.isFinite(alfa) ? Math.min(1, Math.max(0, alfa)) : 0
  const canal = Math.round(seguro * 255)
    .toString(16)
    .padStart(2, '0')
  return `${hex}${canal}`
}

function criarHalo(cor: string): HaloCor {
  return {
    externo: comAlfa(cor, 0.1),
    interno: comAlfa(cor, 0.25),
  }
}

/** Lê os tokens `--color-sinapse-*` em runtime a partir de `raiz` (normalmente `document.documentElement`). */
export function lerPaletaRede(raiz: Element): PaletaRede {
  const estilo = getComputedStyle(raiz)
  const ler = (nome: string) => estilo.getPropertyValue(`--color-sinapse-${nome}`).trim()

  const baixo = ler('fundo-baixo')
  const fundo = ler('fundo')
  const fundoAlto = ler('fundo-alto')
  const linha = ler('linha')
  const ceu = ler('ceu')
  const azul = ler('azul')
  const poeira = ler('poeira')
  const acento = ler('acento')
  const brasa = ler('brasa')
  const dourado = ler('dourado')
  const pessego = ler('pessego')
  const rosa = ler('rosa')
  const texto = ler('texto')
  const suave = ler('texto-suave')
  const estrela = ler('estrela')

  return {
    baixo,
    fundo,
    fundoAlto,
    linha,
    ceu,
    azul,
    poeira,
    acento,
    brasa,
    dourado,
    pessego,
    rosa,
    texto,
    suave,
    estrela,
    coresSaida: [azul, dourado, pessego],
    coresSaidaForte: [comAlfa(azul, 0.88), comAlfa(dourado, 0.88), comAlfa(pessego, 0.88)],
    coresSaidaSuave: [comAlfa(azul, 0.22), comAlfa(dourado, 0.22), comAlfa(pessego, 0.22)],
    coresSaidaHalo: [comAlfa(azul, 0.22), comAlfa(dourado, 0.22), comAlfa(pessego, 0.22)],
    alfaBase: [comAlfa(linha, 0.16), comAlfa(ceu, 0.26), comAlfa(rosa, 0.1)],
    tiersCamada: [
      {
        tier1: comAlfa(ceu, 0.36),
        tier2: comAlfa(azul, 0.78),
        tier3Halo: comAlfa(azul, 0.2),
        tier3Nucleo: dourado,
      },
      {
        tier1: comAlfa(azul, 0.26),
        tier2: comAlfa(acento, 0.82),
        tier3Halo: comAlfa(acento, 0.22),
        tier3Nucleo: dourado,
      },
    ],
    corGradeCruz: comAlfa(linha, 0.18),
    corSubgradeSensor: comAlfa(ceu, 0.28),
    corFaixaFundo: comAlfa(fundo, 0.55),
    corChassiModulo: comAlfa(fundo, 0.56),
    corChassiVencedor: comAlfa(fundoAlto, 0.58),
    corPixelApagado: comAlfa(linha, 0.24),
    corSegmentoApagado: comAlfa(linha, 0.3),
    corCeuSuave: comAlfa(ceu, 0.55),
    corCeuPino: comAlfa(ceu, 0.24),
    corEstrelaSuave: comAlfa(estrela, 0.34),
    corLinhaSutil: comAlfa(linha, 0.44),
    corAcentoForte: comAlfa(acento, 0.86),
    corDouradoForte: comAlfa(dourado, 0.92),
    corDouradoSuave: comAlfa(dourado, 0.25),
    corRosaForte: comAlfa(rosa, 0.88),
    corRosaSuave: comAlfa(rosa, 0.45),
    halos: {
      azul: criarHalo(azul),
      acento: criarHalo(acento),
      dourado: criarHalo(dourado),
      pessego: criarHalo(pessego),
      estrela: criarHalo(estrela),
    },
  }
}
