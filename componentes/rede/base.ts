import { calcularPistaOperador, type GeometriaRede } from './geometria'
import { BLOCOS, ENTRADAS, GRADE, OCULTOS, SERVICOS_ORDEM } from './modelo'
import type { PaletaRede } from './paleta'
import { CONEXOES_BASE_CELULAR, CONEXOES_BASE_DESKTOP, controleBezierVertical } from './sinapses'

// Camada base estática (offscreen) do painel de hardware da rede neural:
// barra superior de telemetria, micro-grade PCB, barramentos laterais perfurados, etiquetas-chip
// do canal esquerdo, pista do operador, câmaras ópticas com subgrade 3×3, barramento escalonado
// em 4 pistas e curvas Bézier estruturais podadas em 3 lotes.

/** Posição horizontal e dimensões das etiquetas-chip do canal esquerdo de telemetria (desktop). */
export const CHIP_TELEMETRIA = {
  x: 16,
  w: 102,
  h: 28,
} as const

/** Coordenada de um estágio (`sensor`, `camadas`, `saída`) na barra superior de telemetria. */
export type EstagioTopo = {
  readonly id: 'sensor' | 'camadas' | 'saida'
  readonly rotulo: string
  readonly ledX: number
  readonly textoX: number
}

const MATRIZ_ICONE: readonly string[] = ['#.#.#', '.###.', '#####', '.###.', '#.#.#']

/** Calcula as posições dos 3 indicadores de estágio centralizados na barra superior (desktop >= 760 px). */
export function posicoesEstagiosTopo(largura: number): readonly EstagioTopo[] {
  const segura = Number.isFinite(largura) ? Math.max(240, largura) : 240
  const cx = Math.round(segura / 2)
  return [
    { id: 'sensor', rotulo: 'sensor', ledX: cx - 102, textoX: cx - 94 },
    { id: 'camadas', rotulo: 'camadas', ledX: cx - 28, textoX: cx - 20 },
    { id: 'saida', rotulo: 'saída', ledX: cx + 56, textoX: cx + 64 },
  ]
}

/**
 * Retorna a coordenada vertical central da etiqueta-chip da camada `k` no canal esquerdo.
 * A camada `saída 3` sobe acima da borda superior do módulo `Site` para evitar sobreposição.
 */
export function yChipCamada(geo: GeometriaRede, k: 0 | 1 | 2 | 3): number {
  const cy = geo.camadasY[k]
  return k === 3 && geo.canalRotulos > 0 ? cy - 32 : cy
}

/** Posição X (alinhada em meio pixel) do pino `i` (0..15) na base da moldura do pooling 4×4. */
export function pinoPoolingX(geo: GeometriaRede, i: number): number {
  const idx = Number.isFinite(i) ? Math.max(0, Math.min(ENTRADAS - 1, Math.trunc(i))) : 0
  const px = geo.pooling.x - 5
  const pw = geo.pooling.w + 10
  const margem = geo.celular ? 5 : 6
  const faixa = Math.max(8, pw - margem * 2)
  return Math.round(px + margem + (idx / (ENTRADAS - 1)) * faixa) + 0.5
}

/** Coordenada X intermediária da trilha `r` (0..3) entre a câmara 12×12 e o pooling 4×4 (sem sobreposição vertical). */
export function curvaSensorPoolingX(geo: GeometriaRede, r: number): number {
  const faixa = Number.isFinite(r) ? Math.max(0, Math.min(BLOCOS - 1, Math.trunc(r))) : 0
  const direitaSensor = geo.sensor.x + geo.sensor.w + 5
  const esquerdaPool = geo.pooling.x - 5
  const meio = Math.round((direitaSensor + esquerdaPool) / 2)
  const desloc = geo.celular ? 3 : 6
  const externo = faixa === 0 || faixa === 3
  return (externo ? meio - desloc : meio + desloc) + 0.5
}

/** Desenha as 4 cantoneiras pixeladas (`tamanho × 2 px`) nos cantos externos de uma moldura. */
export function desenharCantoneiras(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  cor: string,
  tamanho = 7,
): void {
  ctx.fillStyle = cor
  ctx.fillRect(x, y, tamanho, 2)
  ctx.fillRect(x, y, 2, tamanho)
  ctx.fillRect(x + w - tamanho, y, tamanho, 2)
  ctx.fillRect(x + w - 2, y, 2, tamanho)
  ctx.fillRect(x, y + h - 2, tamanho, 2)
  ctx.fillRect(x, y + h - tamanho, 2, tamanho)
  ctx.fillRect(x + w - tamanho, y + h - 2, tamanho, 2)
  ctx.fillRect(x + w - 2, y + h - tamanho, 2, tamanho)
}

function desenharViaPerfurada(ctx: CanvasRenderingContext2D, x: number, y: number, paleta: PaletaRede) {
  ctx.fillStyle = paleta.linha
  ctx.fillRect(x, y, 5, 5)
  ctx.fillStyle = paleta.baixo
  ctx.fillRect(x + 2, y + 2, 1, 1)
}

function desenharBarraTopoBase(ctx: CanvasRenderingContext2D, geo: GeometriaRede, paleta: PaletaRede, fonte: string) {
  const { largura, celular, barraTopoH } = geo
  const meioY = Math.round(barraTopoH / 2)

  ctx.fillStyle = paleta.corFaixaFundo
  ctx.fillRect(0, 0, largura, barraTopoH)
  ctx.fillStyle = paleta.corLinhaSutil
  ctx.fillRect(0, barraTopoH, largura, 1)

  // Tiques de escala a cada 64 px sob a barra de telemetria.
  ctx.fillStyle = paleta.linha
  for (let x = 64; x < largura - 16; x += 64) {
    ctx.fillRect(x, barraTopoH, 1, 2)
  }

  // Ícone pixelado 5×5 da matriz neural à esquerda.
  const ix = 14
  const iy = Math.round((barraTopoH - 5) / 2)
  for (let l = 0; l < MATRIZ_ICONE.length; l++) {
    const linha = MATRIZ_ICONE[l] ?? ''
    for (let c = 0; c < linha.length; c++) {
      if (linha[c] !== '#') continue
      ctx.fillStyle = l === 2 && c === 2 ? paleta.dourado : paleta.acento
      ctx.fillRect(ix + c, iy + l, 1, 1)
    }
  }

  ctx.font = `700 ${celular ? 10 : 11}px ${fonte}`
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'left'
  ctx.fillStyle = paleta.azul
  ctx.fillText(`rede ${ENTRADAS}-${OCULTOS}-${OCULTOS}-${SERVICOS_ORDEM.length}`, 24, meioY)

  // Rótulos estáticos dos 3 estágios no centro em larguras de desktop.
  if (largura >= 760) {
    ctx.font = `700 10px ${fonte}`
    ctx.fillStyle = paleta.poeira
    for (const est of posicoesEstagiosTopo(largura)) {
      ctx.fillStyle = paleta.linha
      ctx.fillRect(est.ledX, meioY - 2, 4, 4)
      ctx.fillStyle = paleta.poeira
      ctx.fillText(est.rotulo, est.textoX, meioY)
    }
  }
}

function desenharGradeEBarramentos(
  ctx: CanvasRenderingContext2D,
  geo: GeometriaRede,
  paleta: PaletaRede,
  fonte: string,
) {
  const { largura, altura, barraTopoH, canalRotulos, camadasY } = geo

  // Micro-grade PCB de cruzes 3×3 a cada 24 px.
  ctx.fillStyle = paleta.corGradeCruz
  for (let y = barraTopoH + 14; y < altura - 10; y += 24) {
    for (let x = 18; x < largura - 12; x += 24) {
      ctx.fillRect(x - 1, y, 3, 1)
      ctx.fillRect(x, y - 1, 1, 3)
    }
  }

  // Barramentos verticais laterais.
  ctx.strokeStyle = paleta.corLinhaSutil
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(8.5, barraTopoH + 4)
  ctx.lineTo(8.5, altura - 10)
  ctx.moveTo(largura - 8.5, barraTopoH + 4)
  ctx.lineTo(largura - 8.5, altura - 10)
  ctx.stroke()

  const rotulos: readonly [string, string, string, string] = [
    `entrada ${ENTRADAS}`,
    `oculta ${OCULTOS}`,
    `oculta ${OCULTOS}`,
    `saída ${SERVICOS_ORDEM.length}`,
  ]
  const coresFilete: readonly [string, string, string, string] = [
    paleta.azul,
    paleta.acento,
    paleta.acento,
    paleta.dourado,
  ]
  const camadas: readonly (0 | 1 | 2 | 3)[] = [0, 1, 2, 3]

  for (const k of camadas) {
    const cy = camadasY[k]
    const yChip = yChipCamada(geo, k)

    // Linha de barramento horizontal sutil em cada camada.
    const inicioTrilho = k < 3 && canalRotulos > 0 ? CHIP_TELEMETRIA.x + CHIP_TELEMETRIA.w : 11
    ctx.strokeStyle = paleta.corLinhaSutil
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(inicioTrilho, cy + 0.5)
    ctx.lineTo(largura - 11, cy + 0.5)
    if (canalRotulos > 0) {
      ctx.moveTo(11, yChip + 0.5)
      ctx.lineTo(CHIP_TELEMETRIA.x, yChip + 0.5)
    }
    ctx.stroke()

    desenharViaPerfurada(ctx, 6, yChip - 2, paleta)
    desenharViaPerfurada(ctx, largura - 11, cy - 2, paleta)

    // Base opaca das 4 etiquetas-chip no canal esquerdo dedicado (desktop).
    if (canalRotulos > 0) {
      const cx = CHIP_TELEMETRIA.x
      const cw = CHIP_TELEMETRIA.w
      const ch = CHIP_TELEMETRIA.h
      const topo = Math.round(yChip - ch / 2)

      ctx.fillStyle = paleta.baixo
      ctx.fillRect(cx, topo, cw, ch)
      ctx.strokeStyle = paleta.corLinhaSutil
      ctx.strokeRect(cx + 0.5, topo + 0.5, cw - 1, ch - 1)
      ctx.fillStyle = coresFilete[k]
      ctx.fillRect(cx, topo, 3, ch)

      ctx.font = `700 10px ${fonte}`
      ctx.textBaseline = 'middle'
      ctx.textAlign = 'left'
      ctx.fillStyle = paleta.texto
      ctx.fillText(rotulos[k], cx + 16, yChip - 6)
    }
  }
}

function desenharEstagioOpticoBase(
  ctx: CanvasRenderingContext2D,
  geo: GeometriaRede,
  paleta: PaletaRede,
  fonte: string,
) {
  const { celular, sensor, pooling, conector, pistasPoolingY, posicoes, raiosNo } = geo

  // Pista do Dendê operador com doca e travas laterais 2×4.
  const { inicioX, destinoY } = calcularPistaOperador(geo)
  const pistaY = destinoY + 42
  ctx.fillStyle = paleta.linha
  ctx.fillRect(inicioX + 2, pistaY, 34, 2)
  ctx.fillStyle = paleta.ceu
  ctx.fillRect(inicioX, pistaY - 2, 2, 4)
  ctx.fillRect(inicioX + 36, pistaY - 2, 2, 4)
  ctx.strokeStyle = paleta.corLinhaSutil
  ctx.lineWidth = 1
  ctx.setLineDash([3, 3])
  ctx.beginPath()
  ctx.moveTo(inicioX + 38, pistaY + 0.5)
  ctx.lineTo(conector.x - 4, pistaY + 0.5)
  ctx.stroke()
  ctx.setLineDash([])

  // Moldura dupla da câmara óptica 12×12 com cantoneiras e subgrade 3×3.
  const sx = sensor.x - 5
  const sy = sensor.y - 5
  const sw = sensor.w + 10
  const sh = sensor.h + 10
  ctx.fillStyle = paleta.fundo
  ctx.fillRect(sx, sy, sw, sh)
  ctx.strokeStyle = paleta.linha
  ctx.strokeRect(sx + 0.5, sy + 0.5, sw - 1, sh - 1)
  ctx.fillStyle = paleta.baixo
  ctx.fillRect(sensor.x - 2, sensor.y - 2, sensor.w + 4, sensor.h + 4)
  desenharCantoneiras(ctx, sx, sy, sw, sh, paleta.azul, 7)

  // Divisórias sutis dos 16 blocos 3×3 no vão de 1 px entre células do sensor.
  ctx.fillStyle = paleta.corSubgradeSensor
  const passoBloco = GRADE / BLOCOS
  for (let b = 1; b < BLOCOS; b++) {
    const gx = sensor.x + b * passoBloco * sensor.passo - 1
    const gy = sensor.y + b * passoBloco * sensor.passo - 1
    ctx.fillRect(gx, sensor.y, 1, sensor.h)
    ctx.fillRect(sensor.x, gy, sensor.w, 1)
  }

  // Soquete de 3 pinos horizontais na lateral esquerda da câmara (alvo do axônio).
  ctx.fillStyle = paleta.linha
  ctx.fillRect(conector.x - 2, conector.y - 7, 6, 15)
  ctx.fillStyle = paleta.baixo
  ctx.fillRect(conector.x - 1, conector.y - 5, 4, 11)
  ctx.fillStyle = paleta.ceu
  ctx.fillRect(conector.x - 1, conector.y - 4, 3, 1)
  ctx.fillRect(conector.x - 1, conector.y, 3, 1)
  ctx.fillRect(conector.x - 1, conector.y + 4, 3, 1)

  // Moldura dupla do bloco de pooling 4×4.
  const px = pooling.x - 5
  const py = pooling.y - 5
  const pw = pooling.w + 10
  const ph = pooling.h + 10
  ctx.fillStyle = paleta.fundo
  ctx.fillRect(px, py, pw, ph)
  ctx.strokeStyle = paleta.linha
  ctx.strokeRect(px + 0.5, py + 0.5, pw - 1, ph - 1)
  ctx.fillStyle = paleta.baixo
  ctx.fillRect(pooling.x - 2, pooling.y - 2, pooling.w + 4, pooling.h + 4)
  desenharCantoneiras(ctx, px, py, pw, ph, paleta.ceu, 7)

  // 4 trilhas em degraus entre a câmara 12×12 e o pooling 4×4 com micro-vias 3×3 nos cotovelos.
  ctx.strokeStyle = paleta.corLinhaSutil
  ctx.lineWidth = 1
  ctx.beginPath()
  for (let r = 0; r < BLOCOS; r++) {
    const yOrigem = Math.round(sensor.y + (r + 0.5) * (sensor.h / BLOCOS)) + 0.5
    const yDestino = Math.round(pooling.y + r * pooling.passo + pooling.cel / 2) + 0.5
    const meioX = curvaSensorPoolingX(geo, r)
    ctx.moveTo(sx + sw, yOrigem)
    ctx.lineTo(meioX, yOrigem)
    ctx.lineTo(meioX, yDestino)
    ctx.lineTo(px, yDestino)
  }
  ctx.stroke()
  ctx.fillStyle = paleta.linha
  for (let r = 0; r < BLOCOS; r++) {
    const yOrigem = Math.round(sensor.y + (r + 0.5) * (sensor.h / BLOCOS))
    const yDestino = Math.round(pooling.y + r * pooling.passo + pooling.cel / 2)
    const meioX = Math.floor(curvaSensorPoolingX(geo, r))
    ctx.fillRect(meioX - 1, yOrigem - 1, 3, 3)
    ctx.fillRect(meioX - 1, yDestino - 1, 3, 3)
  }

  // Barramento PCB escalonado em 4 pistas (uma pista horizontal por linha bl=0..3 do pooling).
  ctx.strokeStyle = paleta.corCeuPino
  ctx.beginPath()
  const yBasePool = py + ph
  const raioEntrada = raiosNo[0]
  for (let i = 0; i < ENTRADAS; i++) {
    const bl = Math.floor(i / BLOCOS)
    const pistaY = (pistasPoolingY[bl] ?? pistasPoolingY[0]) + 0.5
    const xOrigem = pinoPoolingX(geo, i)
    const destino = posicoes[0][i]
    if (destino === undefined) continue
    const yFim = destino.y - raioEntrada - 2
    ctx.moveTo(xOrigem, yBasePool)
    ctx.lineTo(xOrigem, pistaY)
    ctx.lineTo(destino.x + 0.5, pistaY)
    ctx.lineTo(destino.x + 0.5, yFim)
  }
  ctx.stroke()

  ctx.fillStyle = paleta.corCeuPino
  for (let i = 0; i < ENTRADAS; i++) {
    const bl = Math.floor(i / BLOCOS)
    const pistaY = pistasPoolingY[bl] ?? pistasPoolingY[0]
    const destino = posicoes[0][i]
    if (destino === undefined) continue
    ctx.fillRect(destino.x - 1, pistaY - 1, 3, 3)
  }

  // Rótulos do estágio óptico.
  const tamRotulo = celular ? 10 : 11
  ctx.font = `700 ${tamRotulo}px ${fonte}`
  ctx.textBaseline = 'bottom'
  ctx.textAlign = 'left'
  ctx.fillStyle = paleta.azul
  ctx.fillText('sensor 12×12', sx, sy - 3)
  ctx.fillText('pooling 4×4', px, py - 3)
  ctx.font = `500 ${celular ? 10 : 11}px ${fonte}`
  ctx.textBaseline = 'top'
  ctx.fillStyle = paleta.suave
  ctx.fillText('toque nos pixels', sx, sy + sh + 4)
}

function desenharSinapsesBase(ctx: CanvasRenderingContext2D, geo: GeometriaRede, paleta: PaletaRede) {
  const { celular, posicoes, raiosNo } = geo
  const conexoes = celular ? CONEXOES_BASE_CELULAR : CONEXOES_BASE_DESKTOP
  const raioSaida = celular ? 7 : 10

  ctx.lineWidth = 1
  for (let balde = 0; balde < paleta.alfaBase.length; balde++) {
    const corBalde = paleta.alfaBase[balde]
    if (corBalde === undefined) continue
    ctx.strokeStyle = corBalde
    ctx.beginPath()
    for (let idx = 0; idx < conexoes.length; idx++) {
      const item = conexoes[idx]
      if (item === undefined || item.balde !== balde) continue
      const origem = posicoes[item.k][item.i]
      const destino = posicoes[item.k + 1]?.[item.j]
      if (origem === undefined || destino === undefined) continue

      const raioOrigem = raiosNo[item.k]
      const oy = origem.y + raioOrigem + 2
      const dy = item.k === 2 ? destino.y - raioSaida : destino.y - (raiosNo[item.k + 1] ?? 5) - 2
      const [c1x, c1y, c2x, c2y] = controleBezierVertical(origem.x + 0.5, oy, destino.x + 0.5, dy)
      ctx.moveTo(origem.x + 0.5, oy)
      ctx.bezierCurveTo(c1x, c1y, c2x, c2y, destino.x + 0.5, dy)
    }
    ctx.stroke()
  }
}

/**
 * Desenha toda a camada estática offscreen da rede (telemetria, micro-grade, barramentos laterais,
 * canal de rótulos, câmaras ópticas, barramento PCB escalonado e curvas Bézier estruturais).
 */
export function desenharBaseRede(
  ctx: CanvasRenderingContext2D,
  geo: GeometriaRede,
  paleta: PaletaRede,
  fonte: string,
): void {
  desenharBarraTopoBase(ctx, geo, paleta, fonte)
  desenharGradeEBarramentos(ctx, geo, paleta, fonte)
  desenharEstagioOpticoBase(ctx, geo, paleta, fonte)
  desenharSinapsesBase(ctx, geo, paleta)
}
