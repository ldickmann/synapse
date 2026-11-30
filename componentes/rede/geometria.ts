import type { Servico } from '@/lib/oferta'
import { BLOCOS, ENTRADAS, GRADE, OCULTOS, SERVICOS_ORDEM } from './modelo'

// Geometria pura e detecção de toque da rede neural vertical (sem acesso ao DOM).

/** Retângulo de posicionamento no espaço lógico (CSS px) do canvas. */
export type Caixa = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

/** Ponto inteiro `(x, y)` no espaço lógico do canvas. */
export type Ponto = { readonly x: number; readonly y: number }

/** Grade de células quadradas do sensor 12×12 ou do pooling 4×4. */
export type GradeCelulas = Caixa & { readonly cel: number; readonly passo: number }

/** Layout completo da rede vertical para uma dimensão lógica `(largura, altura)`. */
export type GeometriaRede = {
  readonly largura: number
  readonly altura: number
  readonly celular: boolean
  readonly alinhadoAosCartoes: boolean
  readonly sensor: GradeCelulas
  readonly pooling: GradeCelulas
  readonly conector: Ponto
  readonly camadasY: readonly [number, number, number, number]
  readonly posicoes: readonly [readonly Ponto[], readonly Ponto[], readonly Ponto[], readonly Ponto[]]
  readonly caixasSaida: readonly Caixa[]
}

/** Coordenadas de repouso e destino do Dendê operador na pista superior do palco. */
export type PistaOperador = {
  readonly inicioX: number
  readonly destinoX: number
  readonly destinoY: number
}

/** Alvo interativo identificado por clique/toque ou hover no canvas da rede. */
export type AlvoToqueRede =
  | { readonly tipo: 'pixel'; readonly lin: number; readonly col: number }
  | { readonly tipo: 'saida'; readonly servico: Servico }
  | { readonly tipo: 'neuronio'; readonly k: 0 | 1 | 2; readonly i: number }

const LARGURA_MASCOTE = 39
const ALCANCE_AXONIO = 12
const RAIO_NEURONIO_SQ = 7 * 7

function posicaoNoEixo(margem: number, faixa: number, i: number, n: number): number {
  return n <= 1 ? margem + faixa / 2 : margem + (i / (n - 1)) * faixa
}

/**
 * Calcula toda a geometria da rede vertical a partir das dimensões lógicas do canvas.
 * `saidasX` recebe os centros reais dos 3 cartões de serviço no desktop (`alinhadoAosCartoes: true`)
 * ou cai na divisão simétrica `1/6, 3/6, 5/6` abaixo de 900 px.
 */
export function calcularGeometria(
  largura: number,
  altura: number,
  saidasX: readonly [number, number, number] | null,
  alinhadoAosCartoes: boolean,
): GeometriaRede {
  const celular = largura < 560
  const cel = celular ? 6 : 7
  const passoSensor = cel + 1
  const sensorLado = GRADE * passoSensor - 1

  const poolCel = celular ? 11 : 14
  const poolPasso = poolCel + 2
  const poolLado = BLOCOS * poolPasso - 2

  const vaoBus = celular ? 26 : 56
  const larguraOperador = celular ? 56 : 112
  const larguraBlocoTopo = larguraOperador + sensorLado + vaoBus + poolLado
  const inicioTopo = Math.max(12, Math.round((largura - larguraBlocoTopo) / 2))

  const topoY = 52
  const sensorX = inicioTopo + larguraOperador
  const sensorY = topoY
  const poolingX = sensorX + sensorLado + vaoBus
  const poolingY = Math.round(sensorY + (sensorLado - poolLado) / 2)

  // Conector de sinapse na borda esquerda da câmara do sensor (onde o axônio do Dendê encosta).
  const conectorX = sensorX - 5
  const conectorY = Math.round(sensorY + sensorLado * 0.72)

  const yEntrada = Math.round(sensorY + sensorLado + (celular ? 42 : 44))
  const ySaida = Math.round(altura - (celular ? 88 : 96))
  const vaoCamadas = Math.max(50, (ySaida - yEntrada) / 3)
  const camadasY: readonly [number, number, number, number] = [
    yEntrada,
    Math.round(yEntrada + vaoCamadas),
    Math.round(yEntrada + vaoCamadas * 2),
    ySaida,
  ]

  const margemX = celular ? 22 : 46
  const faixaLargura = Math.max(40, largura - margemX * 2)
  const distribuir = (n: number, y: number): Ponto[] =>
    Array.from({ length: n }, (_, i) => ({
      x: Math.round(posicaoNoEixo(margemX, faixaLargura, i, n)),
      y,
    }))

  const centrosSaida: readonly [number, number, number] = saidasX ?? [largura / 6, (largura * 3) / 6, (largura * 5) / 6]

  const posicoesSaida: readonly Ponto[] = centrosSaida.map((x) => ({ x: Math.round(x), y: camadasY[3] }))
  const posicoes: readonly [readonly Ponto[], readonly Ponto[], readonly Ponto[], readonly Ponto[]] = [
    distribuir(ENTRADAS, camadasY[0]),
    distribuir(OCULTOS, camadasY[1]),
    distribuir(OCULTOS, camadasY[2]),
    posicoesSaida,
  ]

  const colLarg = Math.round(largura / 3)
  const caixasSaida: readonly Caixa[] = posicoesSaida.map((p) => ({
    x: Math.round(p.x - Math.min(colLarg * 0.46, 94)),
    y: p.y - 16,
    w: Math.round(Math.min(colLarg * 0.92, 188)),
    h: 88,
  }))

  return {
    largura,
    altura,
    celular,
    alinhadoAosCartoes,
    sensor: { x: sensorX, y: sensorY, w: sensorLado, h: sensorLado, cel, passo: passoSensor },
    pooling: { x: poolingX, y: poolingY, w: poolLado, h: poolLado, cel: poolCel, passo: poolPasso },
    conector: { x: conectorX, y: conectorY },
    camadasY,
    posicoes,
    caixasSaida,
  }
}

/**
 * Calcula início e fim da pista do Dendê operador alinhando a linha 11,5 do axônio (+12 px) ao conector.
 * Garante sempre `inicioX <= destinoX` para evitar deslocamento reverso em larguras estreitas.
 */
export function calcularPistaOperador(geo: GeometriaRede): PistaOperador {
  const destinoX = Math.max(8, Math.round(geo.conector.x - LARGURA_MASCOTE - ALCANCE_AXONIO))
  const percurso = geo.celular ? 42 : 112
  const inicioX = Math.max(8, Math.min(destinoX, destinoX - percurso))
  const destinoY = Math.max(28, Math.round(geo.conector.y - 35))
  return { inicioX, destinoX, destinoY }
}

/**
 * Identifica o elemento sob o ponto `(x, y)` do canvas: pixel do sensor 12×12, caixa de saída
 * ou neurônio mais próximo (por menor distância euclidiana quadrática, evitando viés à esquerda).
 */
export function hitTestRede(geo: GeometriaRede, x: number, y: number): AlvoToqueRede | null {
  const { sensor, caixasSaida, posicoes } = geo
  if (x >= sensor.x - 4 && x <= sensor.x + sensor.w + 4 && y >= sensor.y - 4 && y <= sensor.y + sensor.h + 4) {
    const col = Math.min(GRADE - 1, Math.max(0, Math.floor((x - sensor.x) / sensor.passo)))
    const lin = Math.min(GRADE - 1, Math.max(0, Math.floor((y - sensor.y) / sensor.passo)))
    return { tipo: 'pixel', lin, col }
  }

  for (let i = 0; i < caixasSaida.length; i++) {
    const c = caixasSaida[i]
    const servico = SERVICOS_ORDEM[i]
    if (c !== undefined && servico !== undefined && x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h) {
      return { tipo: 'saida', servico }
    }
  }

  let melhor: { k: 0 | 1 | 2; i: number; distSq: number } | null = null
  const camadas: readonly (0 | 1 | 2)[] = [0, 1, 2]
  for (const k of camadas) {
    const nos = posicoes[k]
    for (let i = 0; i < nos.length; i++) {
      const p = nos[i]
      if (p === undefined) continue
      const dx = x - p.x
      const dy = y - p.y
      const distSq = dx * dx + dy * dy
      if (distSq <= RAIO_NEURONIO_SQ && (melhor === null || distSq < melhor.distSq)) {
        melhor = { k, i, distSq }
      }
    }
  }

  return melhor === null ? null : { tipo: 'neuronio', k: melhor.k, i: melhor.i }
}
