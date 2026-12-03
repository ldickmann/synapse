import type { Servico } from '@/lib/oferta'
import { BLOCOS, ENTRADAS, GRADE, OCULTOS, SERVICOS_ORDEM } from './modelo'

// Geometria pura e detecção de toque da rede neural vertical (sem acesso ao DOM).

/** Retângulo de posicionamento no espaço lógico (CSS px) do canvas. */
export type Caixa = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

/** Ponto inteiro `(x, y)` no espaço lógico do canvas. */
export type Ponto = { readonly x: number; readonly y: number }

/** Grade de células quadradas do sensor 12×12 ou do pooling 4×4. */
export type GradeCelulas = Caixa & { readonly cel: number; readonly passo: number }

/** Faixa horizontal útil reservada aos neurônios e sinapses (fora do canal esquerdo de telemetria). */
export type FaixaHorizontal = { readonly x: number; readonly w: number }

/** Layout completo da rede vertical para uma dimensão lógica `(largura, altura)`. */
export type GeometriaRede = {
  readonly largura: number
  readonly altura: number
  readonly celular: boolean
  readonly alinhadoAosCartoes: boolean
  readonly barraTopoH: number
  readonly canalRotulos: number
  readonly areaNeural: FaixaHorizontal
  readonly sensor: GradeCelulas
  readonly pooling: GradeCelulas
  readonly pistasPoolingY: readonly [number, number, number, number]
  readonly conector: Ponto
  readonly camadasY: readonly [number, number, number, number]
  readonly raiosNo: readonly [number, number, number]
  readonly posicoes: readonly [readonly Ponto[], readonly Ponto[], readonly Ponto[], readonly Ponto[]]
  readonly modulosSaida: readonly Caixa[]
  readonly caixasSaida: readonly Caixa[]
}

/** Coordenadas de repouso e destino do Dendê operador na pista superior do palco. */
export type PistaOperador = {
  readonly inicioX: number
  readonly destinoX: number
  readonly destinoY: number
}

/** Coordenada discreta `(lin, col)` (0..11) de uma célula do sensor óptico 12×12. */
export type CelulaSensor = {
  readonly lin: number
  readonly col: number
}

/** Alvo interativo identificado por clique/toque ou hover no canvas da rede. */
export type AlvoToqueRede =
  | { readonly tipo: 'pixel'; readonly lin: number; readonly col: number }
  | { readonly tipo: 'saida'; readonly servico: Servico }
  | { readonly tipo: 'neuronio'; readonly k: 0 | 1 | 2; readonly i: number }

const LARGURA_MASCOTE = 39
const ALCANCE_AXONIO = 12
const MARGEM_ESQ_OPERADOR = 14
const RAIO_NEURONIO_SQ = 9 * 9

function posicaoNoEixo(inicio: number, faixa: number, i: number, n: number): number {
  return n <= 1 ? inicio + faixa / 2 : inicio + (i / (n - 1)) * faixa
}

/**
 * Retorna o índice `0..15` do bloco de pooling 4×4 (e do neurônio de entrada correspondente)
 * para um pixel `(lin, col)` da câmara óptica 12×12.
 */
export function blocoDoPixel(lin: number, col: number): number {
  const passo = GRADE / BLOCOS
  const linSegura = Number.isFinite(lin) ? lin : 0
  const colSegura = Number.isFinite(col) ? col : 0
  const bl = Math.max(0, Math.min(BLOCOS - 1, Math.floor(linSegura / passo)))
  const bc = Math.max(0, Math.min(BLOCOS - 1, Math.floor(colSegura / passo)))
  return bl * BLOCOS + bc
}

/**
 * Calcula toda a geometria da rede vertical a partir das dimensões lógicas do canvas.
 * Mantém a câmara óptica cobrindo `(largura / 2, 82)` no desktop 1440 px (critério X5) e usa
 * distribuição em ampulheta nas camadas densas para evitar cruzamentos rasos entre sinapses.
 * `saidasX` recebe os centros reais dos 3 cartões de serviço no desktop (`alinhadoAosCartoes: true`)
 * ou cai na divisão simétrica `1/6, 3/6, 5/6` abaixo de 900 px.
 */
export function calcularGeometria(
  larguraBruta: number,
  alturaBruta: number,
  saidasX: readonly [number, number, number] | null,
  alinhadoAosCartoes: boolean,
): GeometriaRede {
  const largura = Math.max(240, Math.round(Number.isFinite(larguraBruta) ? larguraBruta : 240))
  const altura = Math.max(420, Math.round(Number.isFinite(alturaBruta) ? alturaBruta : 420))
  const celular = largura < 560
  const barraTopoH = celular ? 26 : 28
  const canalRotulos = largura >= 820 ? 104 : 0
  const areaNeural: FaixaHorizontal = {
    x: canalRotulos > 0 ? canalRotulos + 32 : 16,
    w: Math.max(40, largura - (canalRotulos > 0 ? canalRotulos + 56 : 32)),
  }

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

  // Mantém a câmara óptica cobrindo `(largura / 2, 82)` no desktop 1440 px (critério X5).
  const topoY = celular ? 48 : 52
  const sensorX = inicioTopo + larguraOperador
  const sensorY = topoY
  const poolingX = sensorX + sensorLado + vaoBus
  const poolingY = Math.round(sensorY + (sensorLado - poolLado) / 2)

  // Conector de sinapse na borda esquerda da câmara do sensor (onde o axônio do Dendê encosta).
  const conectorX = sensorX - 5
  const conectorY = Math.round(sensorY + sensorLado * 0.72)

  const basePistas = sensorY + sensorLado + 23
  const passoPista = celular ? 4 : 6
  const pistasPoolingY: readonly [number, number, number, number] = [
    basePistas,
    basePistas + passoPista,
    basePistas + passoPista * 2,
    basePistas + passoPista * 3,
  ]

  // Com canal lateral ausente, reserva folga vertical extra para a micro-etiqueta `entrada 16` abaixo das pistas PCB.
  const folgaEntrada = celular ? 28 : canalRotulos === 0 ? 24 : 18
  const yEntrada = Math.round(pistasPoolingY[3] + folgaEntrada)
  const ySaida = Math.round(altura - (celular ? 100 : 132))
  const disponivel = Math.max(24, ySaida - yEntrada)
  const extraSaida = disponivel > 120 ? (celular ? 8 : 12) : 0
  const vaoCamadas = (disponivel - extraSaida) / 3
  const camadasY: readonly [number, number, number, number] = [
    yEntrada,
    Math.round(yEntrada + vaoCamadas),
    Math.round(yEntrada + vaoCamadas * 2),
    ySaida,
  ]

  const raiosNo: readonly [number, number, number] = celular ? [4, 3, 3] : [6, 5, 5]

  const distribuir = (n: number, y: number, inicio: number, faixa: number): Ponto[] =>
    Array.from({ length: n }, (_, i) => ({
      x: Math.round(posicaoNoEixo(inicio, faixa, i, n)),
      y,
    }))

  const largEntrada = celular ? areaNeural.w * 0.94 : areaNeural.w * 0.64
  const inicioEntrada = areaNeural.x + (areaNeural.w - largEntrada) / 2
  const largOculta = areaNeural.w * 0.94
  const inicioOculta = areaNeural.x + (areaNeural.w - largOculta) / 2

  const saidasValidas =
    saidasX !== null && Number.isFinite(saidasX[0]) && Number.isFinite(saidasX[1]) && Number.isFinite(saidasX[2])
  const centrosSaida: readonly [number, number, number] = saidasValidas
    ? saidasX
    : [largura / 6, (largura * 3) / 6, (largura * 5) / 6]

  const posicoesSaida: readonly Ponto[] = centrosSaida.map((x) => ({
    x: Math.max(24, Math.min(largura - 24, Math.round(x))),
    y: camadasY[3],
  }))
  const posicoes: readonly [readonly Ponto[], readonly Ponto[], readonly Ponto[], readonly Ponto[]] = [
    distribuir(ENTRADAS, camadasY[0], inicioEntrada, largEntrada),
    distribuir(OCULTOS, camadasY[1], inicioOculta, largOculta),
    distribuir(OCULTOS, camadasY[2], inicioOculta, largOculta),
    posicoesSaida,
  ]

  const p0 = posicoesSaida[0]?.x ?? Math.round(largura / 6)
  const p1 = posicoesSaida[1]?.x ?? Math.round(largura / 2)
  const p2 = posicoesSaida[2]?.x ?? Math.round((largura * 5) / 6)
  const margemMod = celular ? 6 : 14
  const vaoEntre = Math.min(Math.abs(p1 - p0), Math.abs(p2 - p1))
  const meiaMax = Math.max(
    24,
    Math.floor(Math.min(p0 - margemMod, largura - margemMod - p2, vaoEntre / 2 - (celular ? 4 : 6))),
  )
  const wBase = celular ? Math.max(84, Math.floor((largura - 20) / 3) - 6) : Math.min(268, Math.floor(largura / 3) - 36)
  const wMod = Math.max(48, Math.min(wBase, meiaMax * 2))
  const hMod = Math.min(celular ? 90 : 114, Math.max(48, altura - camadasY[3] - (celular ? 6 : 12)))

  const modulosSaida: readonly Caixa[] = posicoesSaida.map((p) => ({
    x: Math.max(4, Math.min(largura - wMod - 4, Math.round(p.x - wMod / 2))),
    y: camadasY[3],
    w: wMod,
    h: hMod,
  }))

  // Expande acima do chassi para incluir o nó chanfrado montado na borda superior do módulo.
  const caixasSaida: readonly Caixa[] = modulosSaida.map((m) => {
    const topo = Math.max(0, m.y - 12)
    return { x: m.x, y: topo, w: m.w, h: m.h + (m.y - topo) }
  })

  return {
    largura,
    altura,
    celular,
    alinhadoAosCartoes,
    barraTopoH,
    canalRotulos,
    areaNeural,
    sensor: { x: sensorX, y: sensorY, w: sensorLado, h: sensorLado, cel, passo: passoSensor },
    pooling: { x: poolingX, y: poolingY, w: poolLado, h: poolLado, cel: poolCel, passo: poolPasso },
    pistasPoolingY,
    conector: { x: conectorX, y: conectorY },
    camadasY,
    raiosNo,
    posicoes,
    modulosSaida,
    caixasSaida,
  }
}

/**
 * Calcula início e fim da pista do Dendê operador alinhando a linha 11,5 do axônio (+12 px) ao conector.
 * Garante sempre `MARGEM_ESQ_OPERADOR <= inicioX <= destinoX` para manter a doca dentro do trilho lateral.
 */
export function calcularPistaOperador(geo: GeometriaRede): PistaOperador {
  const destinoX = Math.max(MARGEM_ESQ_OPERADOR, Math.round(geo.conector.x - LARGURA_MASCOTE - ALCANCE_AXONIO))
  const percurso = geo.celular ? 42 : 112
  const inicioX = Math.max(MARGEM_ESQ_OPERADOR, Math.min(destinoX, destinoX - percurso))
  const destinoY = Math.max(geo.barraTopoH + 2, Math.round(geo.conector.y - 35))
  return { inicioX, destinoX, destinoY }
}

/**
 * Converte coordenadas lógicas `(x, y)` do canvas na célula `(lin, col)` (0..11) do sensor 12×12,
 * aceitando tolerância externa opcional `margem` (em px) e devolvendo `null` fora da área útil.
 */
export function celulaDoSensor(geo: GeometriaRede, x: number, y: number, margem = 0): CelulaSensor | null {
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(margem)) return null
  const folga = Math.max(0, margem)
  const { sensor } = geo
  if (
    x < sensor.x - folga ||
    x > sensor.x + sensor.w + folga ||
    y < sensor.y - folga ||
    y > sensor.y + sensor.h + folga
  ) {
    return null
  }
  const col = Math.min(GRADE - 1, Math.max(0, Math.floor((x - sensor.x) / sensor.passo)))
  const lin = Math.min(GRADE - 1, Math.max(0, Math.floor((y - sensor.y) / sensor.passo)))
  return { lin, col }
}

/**
 * Identifica o elemento sob o ponto `(x, y)` do canvas: pixel do sensor 12×12, caixa de saída
 * ou neurônio mais próximo (por menor distância euclidiana quadrática, evitando viés à esquerda).
 */
export function hitTestRede(geo: GeometriaRede, x: number, y: number): AlvoToqueRede | null {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null
  const celula = celulaDoSensor(geo, x, y, 4)
  if (celula !== null) {
    return { tipo: 'pixel', lin: celula.lin, col: celula.col }
  }
  const { caixasSaida, posicoes } = geo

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
