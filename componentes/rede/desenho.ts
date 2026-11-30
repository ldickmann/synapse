import type { Servico } from '@/lib/oferta'
import { ROTULOS_SERVICOS_CURTOS } from '@/lib/texto'
import { calcularPistaOperador, type GeometriaRede, type Ponto } from './geometria'
import { BLOCOS, ENTRADAS, GRADE, OCULTOS, SERVICOS_ORDEM, W1, W2, W3, type ResultadoPassada } from './modelo'
import { comAlfa, type HaloCor, type PaletaRede } from './paleta'

// Renderização pura da rede neural vertical em canvas 2D:
// - camada base offscreen em 5 lotes de conexões (sem névoa visual e sem alocações repetidas);
// - quadro vivo com varredura óptica, pooling 4×4, onda de contribuições reais, pacotes de pixel,
//   inspeção de sinapses em 3 lotes e saídas com barra LED e valores em pt-BR.

type ConexaoBase = { readonly k: 0 | 1 | 2; readonly i: number; readonly j: number; readonly balde: number }

const PESOS = [W1, W2, W3] as const

/** Cache por resultado de passada: evita recomputar `Set` de pixels trocados e arestas fortes a cada rAF. */
export type CachePassada = {
  readonly trocadosMask: ReadonlySet<number>
  readonly arestasPorCamada: readonly [
    readonly (readonly [number, number])[],
    readonly (readonly [number, number])[],
    readonly (readonly [number, number])[],
  ]
}

/** Estado imutável necessário para renderizar um quadro completo da rede neural. */
export type EstadoQuadroRede = {
  readonly geo: GeometriaRede
  readonly paleta: PaletaRede
  readonly fonte: string
  readonly agora: number
  readonly ligada: boolean
  readonly pulsoConector: number
  readonly faseVarredura: number
  readonly faseOnda: number
  readonly resultado: ResultadoPassada
  readonly cache: CachePassada
  readonly xParcial: readonly number[]
  readonly valoresExibidos: readonly [number, number, number]
  readonly emFila: Servico | null
  readonly neuronioFoco: { readonly k: 0 | 1 | 2; readonly i: number } | null
}

function formatarPtBr(valor: number): string {
  return valor.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

// Classifica todas as 1 316 ligações uma única vez na carga do módulo em 5 lotes de cor/alfa (4 positivos + topo 10 % negativo).
function prepararConexoesBase(): readonly ConexaoBase[] {
  const lista: { k: 0 | 1 | 2; i: number; j: number; balde: number }[] = []
  const negativas: { idx: number; mag: number }[] = []
  const camadas: readonly (0 | 1 | 2)[] = [0, 1, 2]

  for (const k of camadas) {
    const matriz = PESOS[k]
    let maxMag = 0
    for (let i = 0; i < matriz.length; i++) {
      const linha = matriz[i]
      if (linha === undefined) continue
      for (let j = 0; j < linha.length; j++) {
        const m = Math.abs(linha[j] ?? 0)
        if (m > maxMag) maxMag = m
      }
    }
    for (let i = 0; i < matriz.length; i++) {
      const linha = matriz[i]
      if (linha === undefined) continue
      for (let j = 0; j < linha.length; j++) {
        const w = linha[j] ?? 0
        const norm = maxMag > 0 ? Math.abs(w) / maxMag : 0
        if (w < 0) {
          negativas.push({ idx: lista.length, mag: norm })
          lista.push({ k, i, j, balde: -1 })
        } else {
          const balde = norm > 0.72 ? 3 : norm > 0.48 ? 2 : norm > 0.25 ? 1 : 0
          lista.push({ k, i, j, balde })
        }
      }
    }
  }

  // Somente o topo de 10 % de magnitude das ligações negativas entra na base para manter o contraste limpo.
  negativas.sort((a, b) => b.mag - a.mag)
  const corte = Math.max(1, Math.floor(negativas.length * 0.1))
  for (let n = 0; n < corte; n++) {
    const neg = negativas[n]
    const alvo = neg !== undefined ? lista[neg.idx] : undefined
    if (alvo !== undefined) alvo.balde = 4
  }

  return lista.filter((item) => item.balde >= 0)
}

const CONEXOES_BASE: readonly ConexaoBase[] = prepararConexoesBase()

/** Pré-calcula máscara de ruído e arestas com contribuição relevante `a_i * w_ij` uma vez por passada. */
export function prepararCachePassada(resultado: ResultadoPassada): CachePassada {
  const trocadosMask = new Set<number>()
  for (const [l, c] of resultado.trocados) trocadosMask.add(l * GRADE + c)

  const idxVencedora = SERVICOS_ORDEM.indexOf(resultado.vencedora)
  const ativacoes: readonly (readonly number[])[] = [resultado.x, resultado.h1, resultado.h2]
  const coletar = (k: 0 | 1 | 2): (readonly [number, number])[] => {
    const matriz = PESOS[k]
    const origem = ativacoes[k]
    if (origem === undefined) return []
    const limiar = k === 2 ? 0.055 : 0.065
    const pares: (readonly [number, number])[] = []
    for (let i = 0; i < origem.length; i++) {
      const ai = origem[i] ?? 0
      if (ai <= 0.01) continue
      const linhaW = matriz[i]
      if (linhaW === undefined) continue
      for (let j = 0; j < linhaW.length; j++) {
        const contrib = ai * (linhaW[j] ?? 0)
        if (contrib < limiar) continue
        if (k === 2 && j !== idxVencedora && contrib < limiar * 2.2) continue
        pares.push([i, j])
      }
    }
    return pares
  }

  return {
    trocadosMask,
    arestasPorCamada: [coletar(0), coletar(1), coletar(2)],
  }
}

function desenharCantoneiras(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, cor: string) {
  const t = 6
  ctx.fillStyle = cor
  ctx.fillRect(x, y, t, 2)
  ctx.fillRect(x, y, 2, t)
  ctx.fillRect(x + w - t, y, t, 2)
  ctx.fillRect(x + w - 2, y, 2, t)
  ctx.fillRect(x, y + h - 2, t, 2)
  ctx.fillRect(x, y + h - t, 2, t)
  ctx.fillRect(x + w - t, y + h - 2, t, 2)
  ctx.fillRect(x + w - 2, y + h - t, 2, t)
}

function desenharHaloDegraus(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number, halo: HaloCor) {
  const m4 = s + 4
  const m8 = s + 8
  ctx.fillStyle = halo.externo
  ctx.fillRect(Math.round(cx - m8 / 2), Math.round(cy - m8 / 2), m8, m8)
  ctx.fillStyle = halo.interno
  ctx.fillRect(Math.round(cx - m4 / 2), Math.round(cy - m4 / 2), m4, m4)
}

/** Desenha a camada estática offscreen (telemetria, micro-grade, câmaras, rótulos e 5 lotes de conexões base). */
export function desenharBaseRede(
  ctx: CanvasRenderingContext2D,
  geo: GeometriaRede,
  paleta: PaletaRede,
  fonte: string,
): void {
  const { largura, altura, celular, sensor, pooling, conector, camadasY, posicoes } = geo

  // Barra superior de telemetria dentro do painel de hardware.
  ctx.fillStyle = paleta.corFaixaFundo
  ctx.fillRect(0, 0, largura, 26)
  ctx.fillStyle = paleta.corLinhaSutil
  ctx.fillRect(0, 26, largura, 1)
  ctx.fillStyle = paleta.acento
  ctx.fillRect(14, 11, 4, 4)
  ctx.font = `700 ${celular ? 10 : 11}px ${fonte}`
  ctx.textBaseline = 'middle'
  ctx.fillStyle = paleta.azul
  ctx.fillText(`rede ${ENTRADAS}-${OCULTOS}-${OCULTOS}-${SERVICOS_ORDEM.length}`, 24, 13)

  // Micro-grade de hardware (cruzes de 3 px a cada 32 px).
  ctx.fillStyle = paleta.corGradeCruz
  for (let y = 40; y < altura - 12; y += 32) {
    for (let x = 16; x < largura - 12; x += 32) {
      ctx.fillRect(x - 1, y, 3, 1)
      ctx.fillRect(x, y - 1, 1, 3)
    }
  }

  // Barramentos verticais laterais com vias pixeladas na altura de cada camada.
  ctx.strokeStyle = paleta.corLinhaSutil
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(8.5, 30)
  ctx.lineTo(8.5, altura - 14)
  ctx.moveTo(largura - 8.5, 30)
  ctx.lineTo(largura - 8.5, altura - 14)
  ctx.stroke()

  // Faixas sutis de fundo em cada camada + marcador e rótulo opaco.
  const rotulos: readonly string[] = [
    `entrada ${ENTRADAS}`,
    `oculta ${OCULTOS}`,
    `oculta ${OCULTOS}`,
    `saída ${SERVICOS_ORDEM.length}`,
  ]
  const tamRotulo = celular ? 11 : 12
  ctx.font = `700 ${tamRotulo}px ${fonte}`
  ctx.textBaseline = 'bottom'
  for (let k = 0; k < 4; k++) {
    const cy = camadasY[k]
    const rotulo = rotulos[k]
    if (cy === undefined || rotulo === undefined) continue
    const faixaH = k === 3 ? 28 : 18
    ctx.fillStyle = paleta.corFaixaFundo
    ctx.fillRect(14, Math.round(cy - faixaH / 2), largura - 28, faixaH)
    ctx.fillStyle = paleta.linha
    ctx.fillRect(6, cy - 2, 5, 5)
    ctx.fillRect(largura - 11, cy - 2, 5, 5)
    const rx = 18
    const ry = cy - Math.round(faixaH / 2) - 4
    ctx.fillStyle = k === 3 ? paleta.dourado : paleta.acento
    ctx.fillRect(rx, ry - 8, 4, 4)
    ctx.fillStyle = paleta.azul
    ctx.fillText(rotulo, rx + 8, ry)
  }

  // Pista do Dendê operador sob os pés dele + doca de repouso.
  const { inicioX, destinoY } = calcularPistaOperador(geo)
  const pistaY = destinoY + 42
  ctx.fillStyle = paleta.linha
  ctx.fillRect(inicioX + 2, pistaY, 34, 2)
  ctx.strokeStyle = paleta.corLinhaSutil
  ctx.setLineDash([3, 3])
  ctx.beginPath()
  ctx.moveTo(inicioX + 4, pistaY + 0.5)
  ctx.lineTo(conector.x - 4, pistaY + 0.5)
  ctx.stroke()
  ctx.setLineDash([])

  // Moldura da câmara óptica 12×12 com cantoneiras de mira em pixel.
  const sx = sensor.x - 5
  const sy = sensor.y - 5
  const sw = sensor.w + 10
  const sh = sensor.h + 10
  ctx.fillStyle = paleta.fundo
  ctx.fillRect(sx, sy, sw, sh)
  ctx.strokeStyle = paleta.linha
  ctx.lineWidth = 1
  ctx.strokeRect(sx + 0.5, sy + 0.5, sw - 1, sh - 1)
  desenharCantoneiras(ctx, sx, sy, sw, sh, paleta.azul)

  // Conector de entrada à esquerda da câmara (alvo do axônio).
  ctx.fillStyle = paleta.linha
  ctx.fillRect(conector.x - 2, conector.y - 5, 6, 11)
  ctx.fillStyle = paleta.fundo
  ctx.fillRect(conector.x - 1, conector.y - 3, 4, 7)

  // Moldura do bloco de pooling 4×4.
  const px = pooling.x - 5
  const py = pooling.y - 5
  const pw = pooling.w + 10
  const ph = pooling.h + 10
  ctx.fillStyle = paleta.fundo
  ctx.fillRect(px, py, pw, ph)
  ctx.strokeStyle = paleta.linha
  ctx.strokeRect(px + 0.5, py + 0.5, pw - 1, ph - 1)
  desenharCantoneiras(ctx, px, py, pw, ph, paleta.ceu)

  // Trilhas de barramento em degraus entre a câmara 12×12 e o pooling 4×4.
  ctx.strokeStyle = paleta.corLinhaSutil
  ctx.beginPath()
  for (let r = 0; r < BLOCOS; r++) {
    const yOrigem = Math.round(sensor.y + (r + 0.5) * (sensor.h / BLOCOS)) + 0.5
    const yDestino = Math.round(pooling.y + r * pooling.passo + pooling.cel / 2) + 0.5
    const meioX = Math.round((sx + sw + px) / 2) + 0.5
    ctx.moveTo(sx + sw, yOrigem)
    ctx.lineTo(meioX, yOrigem)
    ctx.lineTo(meioX, yDestino)
    ctx.lineTo(px, yDestino)
  }
  ctx.stroke()

  // Pinos conectando o bloco de pooling 4×4 à faixa `entrada 16`.
  ctx.strokeStyle = paleta.corCeuPino
  ctx.beginPath()
  for (let i = 0; i < ENTRADAS; i++) {
    const bc = i % BLOCOS
    const xOrigem = Math.round(pooling.x + bc * pooling.passo + pooling.cel / 2) + 0.5
    const yOrigem = py + ph
    const destino = posicoes[0][i]
    if (destino === undefined) continue
    const meioY = Math.round((yOrigem + destino.y) / 2) + 0.5
    ctx.moveTo(xOrigem, yOrigem)
    ctx.lineTo(xOrigem, meioY)
    ctx.lineTo(destino.x + 0.5, meioY)
    ctx.lineTo(destino.x + 0.5, destino.y)
  }
  ctx.stroke()

  // Rótulos da faixa de leitura.
  ctx.font = `700 ${tamRotulo}px ${fonte}`
  ctx.textBaseline = 'bottom'
  ctx.fillStyle = paleta.azul
  ctx.fillText('sensor 12×12', sx, sy - 4)
  ctx.fillText('pooling 4×4', px, py - 4)
  ctx.font = `500 ${celular ? 10 : 11}px ${fonte}`
  ctx.textBaseline = 'top'
  ctx.fillStyle = paleta.suave
  ctx.fillText('toque nos pixels', sx, sy + sh + 4)

  // Ligações base em 5 lotes totais (1 `beginPath` por balde de cor/alfa).
  ctx.lineWidth = 1
  for (let balde = 0; balde < paleta.alfaBase.length; balde++) {
    const corBalde = paleta.alfaBase[balde]
    if (corBalde === undefined) continue
    ctx.strokeStyle = corBalde
    ctx.beginPath()
    for (let idx = 0; idx < CONEXOES_BASE.length; idx++) {
      const item = CONEXOES_BASE[idx]
      if (item === undefined || item.balde !== balde) continue
      const origem = posicoes[item.k][item.i]
      const destino = posicoes[item.k + 1]?.[item.j]
      if (origem === undefined || destino === undefined) continue
      ctx.moveTo(origem.x + 0.5, origem.y + 0.5)
      ctx.lineTo(destino.x + 0.5, destino.y + 0.5)
    }
    ctx.stroke()
  }
}

function desenharConectorELed(ctx: CanvasRenderingContext2D, st: EstadoQuadroRede) {
  const { geo, paleta, fonte, agora, ligada, pulsoConector, resultado } = st
  const { largura, celular, conector } = geo

  const brilhoConector = Math.max(0, 1 - (agora - pulsoConector) / 550)
  if (brilhoConector > 0 || ligada) {
    const corCon = brilhoConector > 0.3 ? paleta.estrela : ligada ? paleta.dourado : paleta.linha
    if (brilhoConector > 0) desenharHaloDegraus(ctx, conector.x + 1, conector.y, 8, paleta.halos.dourado)
    ctx.fillStyle = corCon
    ctx.fillRect(conector.x - 1, conector.y - 3, 4, 7)
  }

  // LED de estado na barra superior direita (desenhado no canvas para não entrar no DOM nem no X3).
  const ledTexto = ligada ? 'ligada' : 'em espera'
  ctx.font = `700 ${celular ? 10 : 11}px ${fonte}`
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'right'
  const ledX = largura - 14
  const ledY = 13
  ctx.fillStyle = ligada ? paleta.dourado : paleta.poeira
  ctx.fillText(ledTexto, ledX, ledY)
  const textoLarg = Math.ceil(ctx.measureText(ledTexto).width)
  const pontoLedX = ledX - textoLarg - 12
  if (ligada) desenharHaloDegraus(ctx, pontoLedX + 3, ledY, 6, paleta.halos.acento)
  ctx.fillStyle = ligada ? paleta.acento : paleta.linha
  ctx.fillRect(pontoLedX, ledY - 3, 6, 6)
  if (resultado.trocados.length > 0) {
    const sepX = pontoLedX - 10
    ctx.fillStyle = paleta.linha
    ctx.fillRect(sepX, ledY - 5, 1, 10)
    ctx.font = `700 ${celular ? 10 : 11}px ${fonte}`
    ctx.fillStyle = paleta.rosa
    ctx.fillText(`ruído ${resultado.trocados.length} px`, sepX - 8, ledY)
  }
  ctx.textAlign = 'left'
}

function desenharSensorEPooling(ctx: CanvasRenderingContext2D, st: EstadoQuadroRede) {
  const { geo, paleta, faseVarredura, resultado, cache, xParcial, emFila } = st
  const { sensor, pooling } = geo
  const linhasLidas = Math.min(GRADE, Math.ceil(faseVarredura * GRADE))
  const varrendo = faseVarredura > 0 && faseVarredura < 1
  const aguardandoOperador = emFila !== null && faseVarredura === 0
  const linhaVarredura = varrendo ? Math.min(GRADE - 1, Math.floor(faseVarredura * GRADE)) : -1

  for (let l = 0; l < GRADE; l++) {
    const linhaStr = resultado.grade[l] ?? ''
    const lida = aguardandoOperador || l < linhasLidas
    for (let c = 0; c < GRADE; c++) {
      const aceso = linhaStr[c] === '#'
      const trocado = cache.trocadosMask.has(l * GRADE + c)
      const px = sensor.x + c * sensor.passo
      const py = sensor.y + l * sensor.passo
      if (trocado) {
        ctx.fillStyle = aceso ? paleta.rosa : paleta.corRosaSuave
      } else if (aceso) {
        ctx.fillStyle = l === linhaVarredura ? paleta.dourado : lida ? paleta.azul : paleta.corCeuSuave
      } else {
        ctx.fillStyle = paleta.corPixelApagado
      }
      ctx.fillRect(px, py, sensor.cel, sensor.cel)
      if (aceso && (trocado || l === linhaVarredura)) {
        ctx.fillStyle = paleta.corEstrelaSuave
        ctx.fillRect(px + 1, py + 1, Math.max(1, sensor.cel - 2), Math.max(1, sensor.cel - 2))
      }
    }
  }

  if (linhaVarredura >= 0) {
    const yFeixe = sensor.y + linhaVarredura * sensor.passo + Math.floor(sensor.cel / 2)
    ctx.fillStyle = paleta.corDouradoSuave
    ctx.fillRect(sensor.x - 3, yFeixe - 2, sensor.w + 6, 5)
    ctx.fillStyle = paleta.dourado
    ctx.fillRect(sensor.x - 3, yFeixe, sensor.w + 6, 2)
  }

  for (let bl = 0; bl < BLOCOS; bl++) {
    for (let bc = 0; bc < BLOCOS; bc++) {
      const val = xParcial[bl * BLOCOS + bc] ?? 0
      const px = pooling.x + bc * pooling.passo
      const py = pooling.y + bl * pooling.passo
      if (val <= 0.01) {
        ctx.fillStyle = paleta.corPixelApagado
      } else if (val > 0.65) {
        ctx.fillStyle = paleta.dourado
      } else if (val > 0.32) {
        ctx.fillStyle = paleta.azul
      } else {
        ctx.fillStyle = comAlfa(paleta.ceu, 0.45 + val)
      }
      ctx.fillRect(px, py, pooling.cel, pooling.cel)
      if (val > 0.5) {
        ctx.fillStyle = paleta.corEstrelaSuave
        ctx.fillRect(px + 2, py + 2, Math.max(2, pooling.cel - 4), Math.max(2, pooling.cel - 4))
      }
    }
  }
}

function desenharInspecaoNeuronio(
  ctx: CanvasRenderingContext2D,
  geo: GeometriaRede,
  paleta: PaletaRede,
  foco: { readonly k: 0 | 1 | 2; readonly i: number },
) {
  const { posicoes } = geo
  const origem = posicoes[foco.k][foco.i]
  if (origem === undefined) return

  const frentePos: Ponto[] = []
  const trasPos: Ponto[] = []
  const negativas: [Ponto, Ponto][] = []

  const matrizFrente = PESOS[foco.k]
  const linhaFrente = matrizFrente[foco.i]
  const camadaSeguinte = posicoes[foco.k + 1]
  if (linhaFrente !== undefined && camadaSeguinte !== undefined) {
    for (let j = 0; j < linhaFrente.length; j++) {
      const w = linhaFrente[j] ?? 0
      if (Math.abs(w) < 0.08) continue
      const destino = camadaSeguinte[j]
      if (destino === undefined) continue
      if (w > 0) frentePos.push(destino)
      else negativas.push([origem, destino])
    }
  }

  if (foco.k > 0) {
    const matrizAnt = PESOS[foco.k - 1]
    const camadaAnt = posicoes[foco.k - 1]
    if (matrizAnt !== undefined && camadaAnt !== undefined) {
      for (let prev = 0; prev < matrizAnt.length; prev++) {
        const w = matrizAnt[prev]?.[foco.i] ?? 0
        if (Math.abs(w) < 0.08) continue
        const pAnt = camadaAnt[prev]
        if (pAnt === undefined) continue
        if (w > 0) trasPos.push(pAnt)
        else negativas.push([pAnt, origem])
      }
    }
  }

  // Agrupa todas as sinapses do neurônio inspecionado em 3 lotes (saída +, entrada +, inibitórias -).
  ctx.lineWidth = 1.5
  if (frentePos.length > 0) {
    ctx.strokeStyle = paleta.azul
    ctx.beginPath()
    for (const d of frentePos) {
      ctx.moveTo(origem.x + 0.5, origem.y + 0.5)
      ctx.lineTo(d.x + 0.5, d.y + 0.5)
    }
    ctx.stroke()
  }
  if (trasPos.length > 0) {
    ctx.strokeStyle = paleta.corAcentoForte
    ctx.beginPath()
    for (const pAnt of trasPos) {
      ctx.moveTo(pAnt.x + 0.5, pAnt.y + 0.5)
      ctx.lineTo(origem.x + 0.5, origem.y + 0.5)
    }
    ctx.stroke()
  }
  if (negativas.length > 0) {
    ctx.strokeStyle = paleta.corRosaForte
    ctx.beginPath()
    for (const [a, b] of negativas) {
      ctx.moveTo(a.x + 0.5, a.y + 0.5)
      ctx.lineTo(b.x + 0.5, b.y + 0.5)
    }
    ctx.stroke()
  }
}

function desenharOndaENeuronios(ctx: CanvasRenderingContext2D, st: EstadoQuadroRede, frente: number) {
  const { geo, paleta, faseOnda, resultado, cache, xParcial, neuronioFoco } = st
  const { celular, posicoes } = geo
  const pacotes: { x: number; y: number; cor: string }[] = []
  const camadas: readonly (0 | 1 | 2)[] = [0, 1, 2]

  // Desenha as conexões ativas de cada camada em um lote único por camada para manter 60 fps no celular.
  ctx.lineWidth = 1.5
  for (const k of camadas) {
    if (frente < k) continue
    const parcial = Math.min(1, frente - k)
    const esfriando = faseOnda >= 1 ? 0.65 : Math.max(0.32, 1 - Math.max(0, frente - (k + 1)) * 0.45)
    const arestas = cache.arestasPorCamada[k]
    const camadaOrigem = posicoes[k]
    const camadaDestino = posicoes[k + 1]
    if (camadaDestino === undefined) continue

    ctx.strokeStyle = k === 2 ? paleta.corDouradoForte : comAlfa(paleta.acento, 0.72 * esfriando)
    ctx.beginPath()
    for (let idx = 0; idx < arestas.length; idx++) {
      const par = arestas[idx]
      if (par === undefined) continue
      const o = camadaOrigem[par[0]]
      const d = camadaDestino[par[1]]
      if (o === undefined || d === undefined) continue
      const xj = o.x + (d.x - o.x) * parcial
      const yj = o.y + (d.y - o.y) * parcial
      ctx.moveTo(o.x + 0.5, o.y + 0.5)
      ctx.lineTo(xj + 0.5, yj + 0.5)
      if (faseOnda < 1 && parcial > 0.05 && parcial < 0.96 && idx % 3 === 0) {
        pacotes.push({ x: Math.round(xj), y: Math.round(yj), cor: k === 2 ? paleta.estrela : paleta.dourado })
      }
    }
    ctx.stroke()
  }

  if (neuronioFoco !== null) desenharInspecaoNeuronio(ctx, geo, paleta, neuronioFoco)

  for (const pk of pacotes) {
    ctx.fillStyle = pk.cor
    ctx.fillRect(pk.x - 1, pk.y - 1, 3, 3)
  }

  const ativacoes: readonly (readonly number[])[] = [xParcial, resultado.h1, resultado.h2]
  const tamanhos: readonly [number, number, number] = [celular ? 6 : 8, celular ? 4 : 6, celular ? 4 : 6]

  for (const k of camadas) {
    const s = tamanhos[k]
    const passou = frente >= k
    const listaAtiv = ativacoes[k]
    const nos = posicoes[k]
    if (listaAtiv === undefined) continue
    for (let i = 0; i < nos.length; i++) {
      const p = nos[i]
      if (p === undefined) continue
      const a = listaAtiv[i] ?? 0
      const focado = neuronioFoco?.k === k && neuronioFoco?.i === i
      const aceso = passou && a > 0.14
      if (focado) {
        desenharHaloDegraus(ctx, p.x, p.y, s + 2, paleta.halos.estrela)
        ctx.fillStyle = paleta.estrela
      } else if (aceso) {
        const corNo = k === 0 ? paleta.azul : a > 0.35 ? paleta.dourado : paleta.acento
        if (a > 0.28) {
          const halo = k === 0 ? paleta.halos.azul : a > 0.35 ? paleta.halos.dourado : paleta.halos.acento
          desenharHaloDegraus(ctx, p.x, p.y, s, halo)
        }
        ctx.fillStyle = corNo
      } else {
        ctx.fillStyle = paleta.poeira
      }
      ctx.fillRect(Math.round(p.x - s / 2), Math.round(p.y - s / 2), s, s)
    }
  }
}

function desenharSaidas(ctx: CanvasRenderingContext2D, st: EstadoQuadroRede, frente: number) {
  const { geo, paleta, fonte, faseOnda, resultado, valoresExibidos, emFila } = st
  const { largura, altura, celular, alinhadoAosCartoes, posicoes } = geo
  const chegou = frente >= 2.85 || faseOnda >= 1
  const sSaida = celular ? 14 : 16
  const colLarg = Math.floor(largura / 3)
  const idxVencedora = SERVICOS_ORDEM.indexOf(resultado.vencedora)
  const halosSaida: readonly [HaloCor, HaloCor, HaloCor] = [
    paleta.halos.azul,
    paleta.halos.dourado,
    paleta.halos.pessego,
  ]

  for (let i = 0; i < SERVICOS_ORDEM.length; i++) {
    const id = SERVICOS_ORDEM[i]
    const p = posicoes[3][i]
    const corServico = paleta.coresSaida[i]
    const haloServico = halosSaida[i]
    const valor = valoresExibidos[i] ?? 0
    if (id === undefined || p === undefined || corServico === undefined || haloServico === undefined) continue

    const ganhou = chegou && i === idxVencedora
    const naFila = emFila === id && !chegou

    if (ganhou) desenharHaloDegraus(ctx, p.x, p.y, sSaida, haloServico)
    ctx.fillStyle = corServico
    ctx.fillRect(Math.round(p.x - sSaida / 2), Math.round(p.y - sSaida / 2), sSaida, sSaida)
    ctx.fillStyle = paleta.baixo
    ctx.fillRect(Math.round(p.x - sSaida / 2) + 2, Math.round(p.y - sSaida / 2) + 2, sSaida - 4, sSaida - 4)
    const miolo = Math.max(2, Math.round((sSaida - 6) * Math.min(1, valor + 0.2)))
    ctx.fillStyle = ganhou ? paleta.estrela : corServico
    ctx.fillRect(Math.round(p.x - miolo / 2), Math.round(p.y - miolo / 2), miolo, miolo)

    if (naFila) {
      ctx.strokeStyle = paleta.estrela
      ctx.lineWidth = 1
      ctx.strokeRect(Math.round(p.x - sSaida / 2) - 4.5, Math.round(p.y - sSaida / 2) - 4.5, sSaida + 9, sSaida + 9)
    }

    const nome = ROTULOS_SERVICOS_CURTOS[id]
    const tamNome = celular ? 13 : 15
    ctx.font = `700 ${tamNome}px ${fonte}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const nomeY = p.y + sSaida / 2 + 19
    const lw = Math.ceil(ctx.measureText(nome).width)
    const caixaW = Math.min(colLarg - 8, lw + 14)

    if (ganhou) {
      ctx.fillStyle = corServico
      ctx.fillRect(Math.round(p.x - caixaW / 2), Math.round(nomeY - 11), caixaW, 22)
      ctx.fillStyle = paleta.baixo
    } else {
      if (naFila) {
        ctx.strokeStyle = corServico
        ctx.lineWidth = 1
        ctx.strokeRect(Math.round(p.x - caixaW / 2) + 0.5, Math.round(nomeY - 11) + 0.5, caixaW - 1, 21)
      }
      ctx.fillStyle = paleta.texto
    }
    ctx.fillText(nome, p.x, nomeY + 1)

    // Barra LED segmentada de 5 px proporcional ao valor real.
    const barraW = Math.min(celular ? 74 : 112, colLarg - 16)
    const barraX = Math.round(p.x - barraW / 2)
    const barraY = Math.round(nomeY + 18)
    ctx.fillStyle = paleta.linha
    ctx.fillRect(barraX, barraY, barraW, 5)
    const preench = Math.max(2, Math.round(barraW * Math.min(1, Math.max(0, valor))))
    ctx.fillStyle = corServico
    ctx.fillRect(barraX, barraY, preench, 5)
    ctx.fillStyle = paleta.baixo
    for (let sx = barraX + 8; sx < barraX + barraW - 4; sx += 8) {
      ctx.fillRect(sx, barraY, 1, 5)
    }

    const valY = barraY + 16
    ctx.font = `700 ${celular ? 12 : 13}px ${fonte}`
    ctx.fillStyle = ganhou ? corServico : paleta.suave
    ctx.fillText(formatarPtBr(valor), p.x, valY)

    // Trilho vertical até a base só aparece quando os 3 cartões estão em 3 colunas (>= 900 px).
    if (alinhadoAosCartoes && ganhou) {
      ctx.fillStyle = corServico
      ctx.fillRect(Math.round(p.x - 1), valY + 11, 2, Math.max(4, altura - (valY + 11)))
    }
  }
  ctx.textAlign = 'left'
}

/** Desenha um quadro completo da rede sobre a imagem base offscreen (função pura de desenho). */
export function desenharQuadroRede(
  ctx: CanvasRenderingContext2D,
  base: HTMLCanvasElement,
  dpr: number,
  estado: EstadoQuadroRede,
): void {
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height)
  ctx.drawImage(base, 0, 0)
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

  // Frente da onda avança de 0 até 3,35 para que a terceira camada assente antes do fim de `faseOnda`.
  const frente = estado.faseOnda * 3.35
  desenharConectorELed(ctx, estado)
  desenharSensorEPooling(ctx, estado)
  desenharOndaENeuronios(ctx, estado, frente)
  desenharSaidas(ctx, estado, frente)
}
