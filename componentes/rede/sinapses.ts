import { GRADE, SERVICOS_ORDEM, W1, W2, W3, type ResultadoPassada } from './modelo'

// Sinapses puras da rede neural: poda estrutural top-K da base offscreen, separação da onda viva
// em 3 tiers de contribuição real, curvas Bézier cúbicas S-verticais (De Casteljau) e inspeção de nós.

const PESOS = [W1, W2, W3] as const
/** Limiar mínimo de ativação para considerar um neurônio disparado na telemetria e nos micro-soquetes. */
export const LIMIAR_ATIVACAO_CONTA = 0.14
const LIMIAR_ORIGEM_ONDA = 0.02
const LIMIAR_CONTRIB_ONDA = 0.045
const LIMIAR_PESO_INSPECAO = 0.08
const MAX_INIBITORIAS_BASE = 8

/** Conexão estrutural pré-calculada para a camada estática offscreen (`0` sutil, `1` destaque, `2` inibitória). */
export type ConexaoBase = {
  readonly k: 0 | 1 | 2
  readonly i: number
  readonly j: number
  readonly balde: 0 | 1 | 2
}

/** Par `[origem, destino]` de índices de neurônios numa camada de sinapses. */
export type ArestaAtiva = readonly [origem: number, destino: number]

/** Divisão hierárquica das arestas ativas de uma camada em contexto (`tier1`), fluxo (`tier2`) e vias principais (`tier3`). */
export type TiersCamada = {
  readonly tier1: readonly ArestaAtiva[]
  readonly tier2: readonly ArestaAtiva[]
  readonly tier3: readonly ArestaAtiva[]
}

/** Cache imutável por passada: evita recomputar `Set` de ruído, ordenação dos tiers e contagens a cada rAF. */
export type CachePassada = {
  readonly trocadosMask: ReadonlySet<number>
  readonly tiersPorCamada: readonly [TiersCamada, TiersCamada, TiersCamada]
  readonly ativosPorCamada: readonly [number, number, number]
}

/** Resumo estruturado das conexões relevantes e da ativação de um neurônio selecionado para inspeção. */
export type InspecaoNeuronio = {
  readonly ativacao: number
  readonly saidasPos: readonly number[]
  readonly entradasPos: readonly number[]
  readonly inibitoriasSaida: readonly number[]
  readonly inibitoriasEntrada: readonly number[]
}

/**
 * Seleciona, por neurônio destino, apenas as `topOculta` ligações positivas mais fortes em `W1`/`W2`
 * e `topSaida` em `W3`, somadas às ligações inibitórias de maior magnitude relativa em toda a rede.
 */
export function criarConexoesEstruturais(topOculta: number, topSaida: number): readonly ConexaoBase[] {
  const limiteOculta = Math.max(0, Math.trunc(Number.isFinite(topOculta) ? topOculta : 0))
  const limiteSaida = Math.max(0, Math.trunc(Number.isFinite(topSaida) ? topSaida : 0))
  const resultado: ConexaoBase[] = []
  const negativas: { k: 0 | 1 | 2; i: number; j: number; norm: number }[] = []
  const camadas: readonly (0 | 1 | 2)[] = [0, 1, 2]

  for (const k of camadas) {
    const matriz = PESOS[k]
    const primeiraLinha = matriz[0]
    if (primeiraLinha === undefined) continue
    const nDestino = primeiraLinha.length

    let maxMag = 0
    for (let i = 0; i < matriz.length; i++) {
      const linha = matriz[i]
      if (linha === undefined) continue
      for (let j = 0; j < linha.length; j++) {
        const mag = Math.abs(linha[j] ?? 0)
        if (mag > maxMag) maxMag = mag
      }
    }

    const topK = k === 2 ? limiteSaida : limiteOculta
    for (let j = 0; j < nDestino; j++) {
      const positivas: { i: number; w: number; norm: number }[] = []
      for (let i = 0; i < matriz.length; i++) {
        const w = matriz[i]?.[j] ?? 0
        const norm = maxMag > 0 ? Math.abs(w) / maxMag : 0
        if (w > 0) {
          positivas.push({ i, w, norm })
        } else if (w < 0) {
          negativas.push({ k, i, j, norm })
        }
      }
      positivas.sort((a, b) => b.w - a.w)
      const limite = Math.min(topK, positivas.length)
      for (let rank = 0; rank < limite; rank++) {
        const item = positivas[rank]
        if (item === undefined) continue
        const balde: 0 | 1 = rank === 0 || item.norm > 0.58 ? 1 : 0
        resultado.push({ k, i: item.i, j, balde })
      }
    }
  }

  negativas.sort((a, b) => b.norm - a.norm)
  const limiteNeg = Math.min(MAX_INIBITORIAS_BASE, negativas.length)
  for (let n = 0; n < limiteNeg; n++) {
    const neg = negativas[n]
    if (neg !== undefined) resultado.push({ k: neg.k, i: neg.i, j: neg.j, balde: 2 })
  }

  return resultado
}

/** Malha base estrutural para desktop (top-3 por neurônio oculto e top-8 por saída). */
export const CONEXOES_BASE_DESKTOP: readonly ConexaoBase[] = criarConexoesEstruturais(3, 8)

/** Malha base estrutural podada para celular (top-2 por neurônio oculto e top-6 por saída). */
export const CONEXOES_BASE_CELULAR: readonly ConexaoBase[] = criarConexoesEstruturais(2, 6)

/** Conta quantos neurônios de uma camada superam `LIMIAR_ATIVACAO_CONTA`. */
export function contarAtivos(valores: readonly number[]): number {
  let total = 0
  for (let i = 0; i < valores.length; i++) {
    if ((valores[i] ?? 0) > LIMIAR_ATIVACAO_CONTA) total++
  }
  return total
}

function coletarTiersIntermediaria(k: 0 | 1, origem: readonly number[]): TiersCamada {
  const matriz = PESOS[k]
  const candidatas: { origem: number; destino: number; contrib: number }[] = []

  for (let i = 0; i < origem.length; i++) {
    const ai = origem[i] ?? 0
    if (ai <= LIMIAR_ORIGEM_ONDA) continue
    const linhaW = matriz[i]
    if (linhaW === undefined) continue
    for (let j = 0; j < linhaW.length; j++) {
      const contrib = ai * (linhaW[j] ?? 0)
      if (contrib >= LIMIAR_CONTRIB_ONDA) {
        candidatas.push({ origem: i, destino: j, contrib })
      }
    }
  }

  candidatas.sort((a, b) => b.contrib - a.contrib)
  const paraArestas = (inicio: number, fim: number): ArestaAtiva[] =>
    candidatas.slice(inicio, fim).map((c) => [c.origem, c.destino] as const)

  return {
    tier3: paraArestas(0, 6),
    tier2: paraArestas(6, 22),
    tier1: paraArestas(22, 46),
  }
}

function coletarTiersSaida(origem: readonly number[], idxVencedora: number): TiersCamada {
  const matriz = PESOS[2]
  const porClasse: [
    { origem: number; contrib: number }[],
    { origem: number; contrib: number }[],
    { origem: number; contrib: number }[],
  ] = [[], [], []]

  for (let i = 0; i < origem.length; i++) {
    const ai = origem[i] ?? 0
    if (ai <= LIMIAR_ORIGEM_ONDA) continue
    const linhaW = matriz[i]
    if (linhaW === undefined) continue
    for (let j = 0; j < 3; j++) {
      const contrib = ai * (linhaW[j] ?? 0)
      if (contrib >= LIMIAR_CONTRIB_ONDA) {
        porClasse[j]?.push({ origem: i, contrib })
      }
    }
  }

  for (let j = 0; j < 3; j++) {
    porClasse[j]?.sort((a, b) => b.contrib - a.contrib)
  }

  const alvoVencedor = idxVencedora >= 0 && idxVencedora < 3 ? idxVencedora : 0
  const vencedoras = porClasse[alvoVencedor] ?? []
  const tier3: ArestaAtiva[] = vencedoras.slice(0, 6).map((c) => [c.origem, alvoVencedor] as const)
  const tier2: ArestaAtiva[] = vencedoras.slice(6, 18).map((c) => [c.origem, alvoVencedor] as const)
  const tier1: ArestaAtiva[] = vencedoras.slice(18, 28).map((c) => [c.origem, alvoVencedor] as const)

  for (let j = 0; j < 3; j++) {
    if (j === alvoVencedor) continue
    const perdedora = porClasse[j] ?? []
    const limite = Math.min(5, perdedora.length)
    for (let n = 0; n < limite; n++) {
      const item = perdedora[n]
      if (item !== undefined) tier1.push([item.origem, j])
    }
  }

  return { tier1, tier2, tier3 }
}

/**
 * Pré-calcula máscara de ruído, separação de contribuições `a_i * w_ij` em 3 tiers sem arestas
 * duplicadas e contadores de neurônios ativos por camada uma única vez por passada.
 */
export function prepararCachePassada(resultado: ResultadoPassada): CachePassada {
  const trocadosMask = new Set<number>()
  for (const [l, c] of resultado.trocados) trocadosMask.add(l * GRADE + c)

  const idxVencedora = SERVICOS_ORDEM.indexOf(resultado.vencedora)

  return {
    trocadosMask,
    tiersPorCamada: [
      coletarTiersIntermediaria(0, resultado.x),
      coletarTiersIntermediaria(1, resultado.h1),
      coletarTiersSaida(resultado.h2, idxVencedora),
    ],
    ativosPorCamada: [contarAtivos(resultado.x), contarAtivos(resultado.h1), contarAtivos(resultado.h2)],
  }
}

/** Pontos de controle da curva Bézier cúbica S-vertical saindo e chegando a 90 graus dos pinos. */
export function controleBezierVertical(
  ox: number,
  oy: number,
  dx: number,
  dy: number,
): readonly [c1x: number, c1y: number, c2x: number, c2y: number] {
  const curvatura = (dy - oy) * 0.46
  return [ox, oy + curvatura, dx, dy - curvatura]
}

/** Subdivide a curva Bézier S-vertical no parâmetro `tBruto` (limitado a `[0..1]`) pelo algoritmo de De Casteljau. */
export function subcurvaBezierVertical(
  ox: number,
  oy: number,
  dx: number,
  dy: number,
  tBruto: number,
): readonly [q1x: number, q1y: number, q2x: number, q2y: number, px: number, py: number] {
  const t = Number.isNaN(tBruto) ? 0 : Math.max(0, Math.min(1, tBruto))
  const [c1x, c1y, c2x, c2y] = controleBezierVertical(ox, oy, dx, dy)
  const p01x = ox + (c1x - ox) * t
  const p01y = oy + (c1y - oy) * t
  const p12x = c1x + (c2x - c1x) * t
  const p12y = c1y + (c2y - c1y) * t
  const p23x = c2x + (dx - c2x) * t
  const p23y = c2y + (dy - c2y) * t
  const p012x = p01x + (p12x - p01x) * t
  const p012y = p01y + (p12y - p01y) * t
  const p123x = p12x + (p23x - p12x) * t
  const p123y = p12y + (p23y - p12y) * t
  const px = p012x + (p123x - p012x) * t
  const py = p012y + (p123y - p012y) * t
  return [p01x, p01y, p012x, p012y, px, py]
}

/** Calcula o ponto exato `(x, y)` no parâmetro `t` da curva Bézier S-vertical (usado nos pacotes pixelados). */
export function pontoBezierVertical(
  ox: number,
  oy: number,
  dx: number,
  dy: number,
  t: number,
): readonly [number, number] {
  const [, , , , px, py] = subcurvaBezierVertical(ox, oy, dx, dy, t)
  return [px, py]
}

/** Coleta ativação e índices das sinapses excitatórias e inibitórias acima do limiar de inspeção de um neurônio. */
export function inspecionarNeuronio(k: 0 | 1 | 2, i: number, resultado: ResultadoPassada): InspecaoNeuronio {
  const ativacoes: readonly (readonly number[])[] = [resultado.x, resultado.h1, resultado.h2]
  const listaAtiv = ativacoes[k]
  const indiceValido = Number.isInteger(i) && i >= 0 && listaAtiv !== undefined && i < listaAtiv.length
  if (!indiceValido) {
    return {
      ativacao: 0,
      saidasPos: [],
      entradasPos: [],
      inibitoriasSaida: [],
      inibitoriasEntrada: [],
    }
  }

  const ativacao = listaAtiv[i] ?? 0
  const saidasPos: number[] = []
  const entradasPos: number[] = []
  const inibitoriasSaida: number[] = []
  const inibitoriasEntrada: number[] = []

  const linhaFrente = PESOS[k][i]
  if (linhaFrente !== undefined) {
    for (let j = 0; j < linhaFrente.length; j++) {
      const w = linhaFrente[j] ?? 0
      if (Math.abs(w) < LIMIAR_PESO_INSPECAO) continue
      if (w > 0) saidasPos.push(j)
      else inibitoriasSaida.push(j)
    }
  }

  if (k > 0) {
    const matrizAnt = PESOS[k - 1]
    if (matrizAnt !== undefined) {
      for (let prev = 0; prev < matrizAnt.length; prev++) {
        const w = matrizAnt[prev]?.[i] ?? 0
        if (Math.abs(w) < LIMIAR_PESO_INSPECAO) continue
        if (w > 0) entradasPos.push(prev)
        else inibitoriasEntrada.push(prev)
      }
    }
  }

  return { ativacao, saidasPos, entradasPos, inibitoriasSaida, inibitoriasEntrada }
}
