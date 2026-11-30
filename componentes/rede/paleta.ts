// Leitura dos tokens `--color-sinapse-*` em runtime para o canvas da rede neural (G26).
// Todas as cores com transparência são pré-calculadas aqui para evitar alocações por quadro.

const HEX_SEIS = /^#[0-9a-fA-F]{6}$/

/** Par de alfas pré-calculados para o halo em degraus de pixel (sem `shadowBlur`). */
export type HaloCor = {
  readonly externo: string
  readonly interno: string
}

/** Paleta de tokens e cores pré-calculadas usada pelo desenho da rede em canvas 2D. */
export type PaletaRede = {
  readonly baixo: string
  readonly fundo: string
  readonly linha: string
  readonly ceu: string
  readonly azul: string
  readonly poeira: string
  readonly acento: string
  readonly dourado: string
  readonly pessego: string
  readonly rosa: string
  readonly texto: string
  readonly suave: string
  readonly estrela: string
  readonly coresSaida: readonly [string, string, string]
  readonly alfaBase: readonly [string, string, string, string, string]
  readonly corAcentoForte: string
  readonly corDouradoForte: string
  readonly corDouradoSuave: string
  readonly corGradeCruz: string
  readonly corFaixaFundo: string
  readonly corPixelApagado: string
  readonly corCeuSuave: string
  readonly corCeuPino: string
  readonly corEstrelaSuave: string
  readonly corLinhaSutil: string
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
  const canal = Math.round(Math.min(1, Math.max(0, alfa)) * 255)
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
  const linha = ler('linha')
  const ceu = ler('ceu')
  const azul = ler('azul')
  const poeira = ler('poeira')
  const acento = ler('acento')
  const dourado = ler('dourado')
  const pessego = ler('pessego')
  const rosa = ler('rosa')
  const texto = ler('texto')
  const suave = ler('texto-suave')
  const estrela = ler('estrela')

  return {
    baixo,
    fundo,
    linha,
    ceu,
    azul,
    poeira,
    acento,
    dourado,
    pessego,
    rosa,
    texto,
    suave,
    estrela,
    coresSaida: [azul, dourado, pessego],
    alfaBase: [comAlfa(ceu, 0.06), comAlfa(ceu, 0.1), comAlfa(ceu, 0.16), comAlfa(ceu, 0.24), comAlfa(rosa, 0.12)],
    corAcentoForte: comAlfa(acento, 0.85),
    corDouradoForte: comAlfa(dourado, 0.92),
    corDouradoSuave: comAlfa(dourado, 0.25),
    corGradeCruz: comAlfa(linha, 0.28),
    corFaixaFundo: comAlfa(fundo, 0.42),
    corPixelApagado: comAlfa(linha, 0.28),
    corCeuSuave: comAlfa(ceu, 0.55),
    corCeuPino: comAlfa(ceu, 0.22),
    corEstrelaSuave: comAlfa(estrela, 0.28),
    corLinhaSutil: comAlfa(linha, 0.45),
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
