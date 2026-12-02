import type { Servico } from '@/lib/oferta'
import { ROTULOS_SERVICOS_CURTOS } from '@/lib/texto'
import { CHIP_TELEMETRIA, curvaSensorPoolingX, pinoPoolingX, posicoesEstagiosTopo, yChipCamada } from './base'
import { blocoDoPixel, type AlvoToqueRede, type GeometriaRede, type Ponto } from './geometria'
import { BLOCOS, ENTRADAS, GRADE, OCULTOS, SERVICOS_ORDEM, type ResultadoPassada } from './modelo'
import type { HaloCor, PaletaRede } from './paleta'
import {
  contarAtivos,
  controleBezierVertical,
  inspecionarNeuronio,
  LIMIAR_ATIVACAO_CONTA,
  pontoBezierVertical,
  subcurvaBezierVertical,
  type ArestaAtiva,
  type CachePassada,
  type InspecaoNeuronio,
} from './sinapses'

// Renderização pura do quadro vivo da rede neural vertical em canvas 2D:
// - estágio óptico vivo (sensor 12×12 com brilho especular, varredura, pooling 4×4 e barramento PCB em 4 pistas);
// - acoplamento visual de hover entre pixel, bloco 3×3, célula de pooling e pino de entrada;
// - onda sináptica em curvas Bézier S-verticais separadas em 3 tiers reais + pacotes pixelados com cauda;
// - micro-soquetes pixel-art para os neurônios, inspeção com sinapses tracejadas e etiqueta pt-BR;
// - 3 módulos classificadores de saída com mini-ícones 9×9, VU LED segmentado e portas físicas inferiores.

const MINI_ICONES: Readonly<Record<Servico, readonly string[]>> = {
  site: [
    '#########',
    '#.#.#...#',
    '#########',
    '#.......#',
    '#.#####.#',
    '#.......#',
    '#.##.##.#',
    '#.......#',
    '#########',
  ],
  sistema: [
    '.......##',
    '.......##',
    '....##.##',
    '....##.##',
    '.##.##.##',
    '.##.##.##',
    '.##.##.##',
    '.........',
    '#########',
  ],
  manutencao: [
    '.....#..#',
    '.....####',
    '....###..',
    '...###...',
    '..###....',
    '.###.....',
    '###......',
    '##.......',
    '#........',
  ],
}

const NOMES_CAMADA_INSPECAO: readonly [string, string, string] = ['entrada', 'oculta 1', 'oculta 2']
const ALTURA_PILL_CAMADA = 13

function deslocamentoPillCamada(celular: boolean, k: 1 | 2 | 3): number {
  if (k === 3) return celular ? 28 : 32
  return celular ? 21 : 25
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
  readonly alvoHover: AlvoToqueRede | null
}

function formatarPtBr(valor: number): string {
  const seguro = Number.isFinite(valor) ? valor : 0
  return seguro.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

function desenharHaloDegraus(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number, halo: HaloCor) {
  const m4 = s + 4
  const m8 = s + 8
  ctx.fillStyle = halo.externo
  ctx.fillRect(Math.round(cx - m8 / 2), Math.round(cy - m8 / 2), m8, m8)
  ctx.fillStyle = halo.interno
  ctx.fillRect(Math.round(cx - m4 / 2), Math.round(cy - m4 / 2), m4, m4)
}

function desenharCantosSelecao(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, cor: string) {
  const t = 3
  ctx.fillStyle = cor
  ctx.fillRect(x, y, t, 1)
  ctx.fillRect(x, y, 1, t)
  ctx.fillRect(x + w - t, y, t, 1)
  ctx.fillRect(x + w - 1, y, 1, t)
  ctx.fillRect(x, y + h - 1, t, 1)
  ctx.fillRect(x, y + h - t, 1, t)
  ctx.fillRect(x + w - t, y + h - 1, t, 1)
  ctx.fillRect(x + w - 1, y + h - t, 1, t)
}

function desenharMiniIcone(ctx: CanvasRenderingContext2D, servico: Servico, x: number, y: number, cor: string) {
  const grade = MINI_ICONES[servico]
  ctx.fillStyle = cor
  for (let l = 0; l < grade.length; l++) {
    const linha = grade[l] ?? ''
    for (let c = 0; c < linha.length; c++) {
      if (linha[c] === '#') ctx.fillRect(x + c, y + l, 1, 1)
    }
  }
}

function tracarTrilhaSensorPooling(ctx: CanvasRenderingContext2D, geo: GeometriaRede, r: number) {
  const { sensor, pooling } = geo
  const sxDir = sensor.x + sensor.w + 5
  const pxEsq = pooling.x - 5
  const yOrigem = Math.round(sensor.y + (r + 0.5) * (sensor.h / BLOCOS)) + 0.5
  const yDestino = Math.round(pooling.y + r * pooling.passo + pooling.cel / 2) + 0.5
  const meioX = curvaSensorPoolingX(geo, r)
  ctx.moveTo(sxDir, yOrigem)
  ctx.lineTo(meioX, yOrigem)
  ctx.lineTo(meioX, yDestino)
  ctx.lineTo(pxEsq, yDestino)
}

function tracarTrilhaPoolingEntrada(ctx: CanvasRenderingContext2D, geo: GeometriaRede, i: number) {
  const destino = geo.posicoes[0][i]
  if (destino === undefined) return
  const bl = Math.floor(i / BLOCOS)
  const pistaY = (geo.pistasPoolingY[bl] ?? geo.pistasPoolingY[0]) + 0.5
  const xOrigem = pinoPoolingX(geo, i)
  const yOrigem = geo.pooling.y + geo.pooling.h + 5
  const yFim = destino.y - geo.raiosNo[0] - 2
  ctx.moveTo(xOrigem, yOrigem)
  ctx.lineTo(xOrigem, pistaY)
  ctx.lineTo(destino.x + 0.5, pistaY)
  ctx.lineTo(destino.x + 0.5, yFim)
}

function desenharSensorEPoolingVivos(ctx: CanvasRenderingContext2D, st: EstadoQuadroRede) {
  const { geo, paleta, faseVarredura, resultado, cache, xParcial, emFila, alvoHover } = st
  const { sensor, pooling, pistasPoolingY, posicoes } = geo
  const linhasLidas = Math.min(GRADE, Math.ceil(faseVarredura * GRADE))
  const varrendo = faseVarredura > 0 && faseVarredura < 1
  const aguardandoOperador = emFila !== null && faseVarredura === 0
  const linhaVarredura = varrendo ? Math.min(GRADE - 1, Math.floor(faseVarredura * GRADE)) : -1

  // Pixels 12×12 do sensor óptico com brilho especular 2×2 nos acesos.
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
      if (aceso) {
        ctx.fillStyle = paleta.corEstrelaSuave
        ctx.fillRect(px + 1, py + 1, 2, 2)
      }
    }
  }

  // Feixe dourado de varredura com rastro em 2 linhas discretas.
  if (linhaVarredura >= 0) {
    ctx.fillStyle = paleta.corDouradoSuave
    for (let rastro = 1; rastro <= 2; rastro++) {
      const lr = linhaVarredura - rastro
      if (lr < 0) continue
      const yRastro = sensor.y + lr * sensor.passo
      ctx.fillRect(sensor.x - 2, yRastro, sensor.w + 4, sensor.cel)
    }
    const yFeixe = sensor.y + linhaVarredura * sensor.passo + Math.floor(sensor.cel / 2)
    ctx.fillStyle = paleta.corDouradoSuave
    ctx.fillRect(sensor.x - 3, yFeixe - 2, sensor.w + 6, 5)
    ctx.fillStyle = paleta.dourado
    ctx.fillRect(sensor.x - 3, yFeixe, sensor.w + 6, 2)
  }

  // Células 4×4 do pooling com 4 degraus discretos e núcleo estrela.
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
        ctx.fillStyle = paleta.corCeuSuave
      }
      ctx.fillRect(px, py, pooling.cel, pooling.cel)
      if (val > 0.45) {
        ctx.fillStyle = paleta.corEstrelaSuave
        ctx.fillRect(px + 2, py + 2, Math.max(2, pooling.cel - 4), Math.max(2, pooling.cel - 4))
      }
      if (val > 0.78) {
        const miolo = Math.max(2, pooling.cel - 8)
        ctx.fillStyle = paleta.estrela
        ctx.fillRect(
          Math.round(px + (pooling.cel - miolo) / 2),
          Math.round(py + (pooling.cel - miolo) / 2),
          miolo,
          miolo,
        )
      }
    }
  }

  // Trilhas vivas entre sensor 12×12 e pooling 4×4 (acendem por faixa conforme a varredura).
  const faixaVarredura = linhaVarredura >= 0 ? Math.floor(linhaVarredura / (GRADE / BLOCOS)) : -1
  ctx.lineWidth = 1
  ctx.strokeStyle = paleta.azul
  ctx.beginPath()
  const faixasAtivas: number[] = []
  for (let r = 0; r < BLOCOS; r++) {
    const temValor =
      (xParcial[r * BLOCOS] ?? 0) > 0.05 ||
      (xParcial[r * BLOCOS + 1] ?? 0) > 0.05 ||
      (xParcial[r * BLOCOS + 2] ?? 0) > 0.05 ||
      (xParcial[r * BLOCOS + 3] ?? 0) > 0.05
    if (temValor && linhasLidas > r * (GRADE / BLOCOS)) {
      faixasAtivas.push(r)
      if (r !== faixaVarredura) tracarTrilhaSensorPooling(ctx, geo, r)
    }
  }
  ctx.stroke()

  if (faixaVarredura >= 0) {
    ctx.strokeStyle = paleta.dourado
    ctx.beginPath()
    tracarTrilhaSensorPooling(ctx, geo, faixaVarredura)
    ctx.stroke()
  }

  for (const r of faixasAtivas) {
    if (r === faixaVarredura) continue
    const yOrigem = Math.round(sensor.y + (r + 0.5) * (sensor.h / BLOCOS))
    const yDestino = Math.round(pooling.y + r * pooling.passo + pooling.cel / 2)
    const meioX = Math.floor(curvaSensorPoolingX(geo, r))
    ctx.fillStyle = paleta.azul
    ctx.fillRect(meioX - 1, yOrigem - 1, 3, 3)
    ctx.fillRect(meioX - 1, yDestino - 1, 3, 3)
  }

  if (faixaVarredura >= 0) {
    const yOrigem = Math.round(sensor.y + (faixaVarredura + 0.5) * (sensor.h / BLOCOS))
    const yDestino = Math.round(pooling.y + faixaVarredura * pooling.passo + pooling.cel / 2)
    const meioX = Math.floor(curvaSensorPoolingX(geo, faixaVarredura))
    ctx.fillStyle = paleta.dourado
    ctx.fillRect(meioX - 1, yOrigem - 1, 3, 3)
    ctx.fillRect(meioX - 1, yDestino - 1, 3, 3)
  }

  // Pistas escalonadas vivas entre pooling 4×4 e entrada 16 em um lote único.
  ctx.strokeStyle = paleta.azul
  ctx.lineWidth = 1
  ctx.beginPath()
  const pinosAtivos: number[] = []
  for (let i = 0; i < ENTRADAS; i++) {
    if ((xParcial[i] ?? 0) > 0.08) {
      pinosAtivos.push(i)
      tracarTrilhaPoolingEntrada(ctx, geo, i)
    }
  }
  ctx.stroke()
  ctx.fillStyle = paleta.azul
  for (const i of pinosAtivos) {
    const bl = Math.floor(i / BLOCOS)
    const pistaY = pistasPoolingY[bl] ?? pistasPoolingY[0]
    const destino = posicoes[0][i]
    if (destino !== undefined) ctx.fillRect(destino.x - 1, pistaY - 1, 3, 3)
  }

  // Acoplamento visual de hover no sensor: pixel, bloco 3×3, célula do pooling e pino de entrada.
  if (alvoHover?.tipo === 'pixel') {
    const idxBloco = blocoDoPixel(alvoHover.lin, alvoHover.col)
    const bl = Math.floor(idxBloco / BLOCOS)
    const bc = idxBloco % BLOCOS
    const passoBloco = GRADE / BLOCOS

    // Moldura tracejada azul ao redor do bloco 3×3 correspondente no sensor.
    const bx = sensor.x + bc * passoBloco * sensor.passo - 0.5
    const by = sensor.y + bl * passoBloco * sensor.passo - 0.5
    const blLado = passoBloco * sensor.passo
    ctx.strokeStyle = paleta.azul
    ctx.lineWidth = 1
    ctx.setLineDash([3, 2])
    ctx.strokeRect(bx, by, blLado, blLado)
    ctx.setLineDash([])

    // Contorno estrela no pixel sob o cursor e na célula correspondente do pooling.
    ctx.strokeStyle = paleta.estrela
    ctx.strokeRect(
      sensor.x + alvoHover.col * sensor.passo - 0.5,
      sensor.y + alvoHover.lin * sensor.passo - 0.5,
      sensor.cel + 1,
      sensor.cel + 1,
    )
    ctx.strokeRect(
      pooling.x + bc * pooling.passo - 0.5,
      pooling.y + bl * pooling.passo - 0.5,
      pooling.cel + 1,
      pooling.cel + 1,
    )

    // Destaque da trilha específica do bloco até o pino de entrada correspondente.
    ctx.strokeStyle = paleta.estrela
    ctx.lineWidth = 1.25
    ctx.beginPath()
    tracarTrilhaSensorPooling(ctx, geo, bl)
    tracarTrilhaPoolingEntrada(ctx, geo, idxBloco)
    ctx.stroke()
    const pistaHoverY = pistasPoolingY[bl] ?? pistasPoolingY[0]
    const destinoHover = posicoes[0][idxBloco]
    if (destinoHover !== undefined) {
      ctx.fillStyle = paleta.estrela
      ctx.fillRect(destinoHover.x - 1, pistaHoverY - 1, 3, 3)
    }
  }
}

function tracarCurvasArestas(
  ctx: CanvasRenderingContext2D,
  arestas: readonly ArestaAtiva[],
  camadaOrigem: readonly Ponto[],
  camadaDestino: readonly Ponto[],
  offsetOrigemY: number,
  offsetDestinoY: number,
  parcial: number,
  limite?: number,
  filtroDestino?: number,
) {
  const total = limite !== undefined ? Math.min(limite, arestas.length) : arestas.length
  let desenhou = false
  ctx.beginPath()
  for (let idx = 0; idx < total; idx++) {
    const par = arestas[idx]
    if (par === undefined) continue
    if (filtroDestino !== undefined && par[1] !== filtroDestino) continue
    const o = camadaOrigem[par[0]]
    const d = camadaDestino[par[1]]
    if (o === undefined || d === undefined) continue
    const ox = o.x + 0.5
    const oy = o.y + offsetOrigemY
    const dx = d.x + 0.5
    const dy = d.y - offsetDestinoY
    ctx.moveTo(ox, oy)
    if (parcial >= 1) {
      const [c1x, c1y, c2x, c2y] = controleBezierVertical(ox, oy, dx, dy)
      ctx.bezierCurveTo(c1x, c1y, c2x, c2y, dx, dy)
    } else {
      const [q1x, q1y, q2x, q2y, px, py] = subcurvaBezierVertical(ox, oy, dx, dy, parcial)
      ctx.bezierCurveTo(q1x, q1y, q2x, q2y, px, py)
    }
    desenhou = true
  }
  if (desenhou) ctx.stroke()
}

function desenharOndaSinaptica(ctx: CanvasRenderingContext2D, st: EstadoQuadroRede, frente: number) {
  const { geo, paleta, faseOnda, resultado, cache, neuronioFoco } = st
  const { celular, posicoes, raiosNo } = geo
  const idxVencedora = Math.max(0, SERVICOS_ORDEM.indexOf(resultado.vencedora))
  const raioSaida = celular ? 7 : 10
  const pacotes: {
    readonly cabecaX: number
    readonly cabecaY: number
    readonly rastro1X: number
    readonly rastro1Y: number
    readonly rastro2X: number
    readonly rastro2Y: number
    readonly corRastro: string
    readonly corCauda: string
  }[] = []

  if (neuronioFoco !== null) ctx.globalAlpha = 0.28
  try {
    const camadas: readonly (0 | 1 | 2)[] = [0, 1, 2]
    for (const k of camadas) {
      if (frente <= k) continue
      const parcial = Math.min(1, frente - k)
      const tiers = cache.tiersPorCamada[k]
      const camadaOrigem = posicoes[k]
      const camadaDestino = posicoes[k + 1]
      if (camadaDestino === undefined) continue

      const offsetOrigemY = raiosNo[k] + 2
      const offsetDestinoY = k === 2 ? raioSaida : (raiosNo[k + 1] ?? 5) + 2

      if (k === 2) {
        // Tier 1 da saída: agrupado por classe sem alocações por quadro para manter a cor suave própria de cada serviço.
        ctx.lineWidth = 1
        for (let classe = 0; classe < 3; classe++) {
          const corSuave = paleta.coresSaidaSuave[classe]
          if (corSuave === undefined) continue
          ctx.strokeStyle = corSuave
          tracarCurvasArestas(
            ctx,
            tiers.tier1,
            camadaOrigem,
            camadaDestino,
            offsetOrigemY,
            offsetDestinoY,
            parcial,
            undefined,
            classe,
          )
        }

        // Tier 2 da saída: fluxo forte na cor da classe vencedora.
        const corForte = paleta.coresSaidaForte[idxVencedora] ?? paleta.corDouradoForte
        const corHalo = paleta.coresSaidaHalo[idxVencedora] ?? paleta.corDouradoSuave
        if (tiers.tier2.length > 0) {
          ctx.lineWidth = 1.5
          ctx.strokeStyle = corForte
          tracarCurvasArestas(
            ctx,
            tiers.tier2,
            camadaOrigem,
            camadaDestino,
            offsetOrigemY,
            offsetDestinoY,
            parcial,
            celular ? 10 : undefined,
          )
        }

        // Tier 3 da saída: halo na cor vencedora + núcleo estrela.
        if (tiers.tier3.length > 0) {
          ctx.lineWidth = 3
          ctx.strokeStyle = corHalo
          tracarCurvasArestas(ctx, tiers.tier3, camadaOrigem, camadaDestino, offsetOrigemY, offsetDestinoY, parcial)
          ctx.lineWidth = 1.25
          ctx.strokeStyle = paleta.estrela
          tracarCurvasArestas(ctx, tiers.tier3, camadaOrigem, camadaDestino, offsetOrigemY, offsetDestinoY, parcial)
        }
      } else {
        const coresTier = paleta.tiersCamada[k]
        if (tiers.tier1.length > 0) {
          ctx.lineWidth = 1
          ctx.strokeStyle = coresTier.tier1
          tracarCurvasArestas(
            ctx,
            tiers.tier1,
            camadaOrigem,
            camadaDestino,
            offsetOrigemY,
            offsetDestinoY,
            parcial,
            celular ? 14 : undefined,
          )
        }
        if (tiers.tier2.length > 0) {
          ctx.lineWidth = 1.5
          ctx.strokeStyle = coresTier.tier2
          tracarCurvasArestas(
            ctx,
            tiers.tier2,
            camadaOrigem,
            camadaDestino,
            offsetOrigemY,
            offsetDestinoY,
            parcial,
            celular ? 12 : undefined,
          )
        }
        if (tiers.tier3.length > 0) {
          ctx.lineWidth = 3
          ctx.strokeStyle = coresTier.tier3Halo
          tracarCurvasArestas(ctx, tiers.tier3, camadaOrigem, camadaDestino, offsetOrigemY, offsetDestinoY, parcial)
          ctx.lineWidth = 1.25
          ctx.strokeStyle = coresTier.tier3Nucleo
          tracarCurvasArestas(ctx, tiers.tier3, camadaOrigem, camadaDestino, offsetOrigemY, offsetDestinoY, parcial)
        }
      }

      // Pacotes pixelados com cauda percorrendo as super-vias do tier 3 durante a onda.
      if (faseOnda < 1 && parcial > 0.06 && parcial < 0.96) {
        const corRastro = k === 2 ? (paleta.coresSaida[idxVencedora] ?? paleta.dourado) : paleta.dourado
        const corCauda =
          k === 2 ? (paleta.coresSaidaSuave[idxVencedora] ?? paleta.corDouradoSuave) : paleta.corDouradoSuave
        for (const par of tiers.tier3) {
          const o = camadaOrigem[par[0]]
          const d = camadaDestino[par[1]]
          if (o === undefined || d === undefined) continue
          const ox = o.x + 0.5
          const oy = o.y + offsetOrigemY
          const dx = d.x + 0.5
          const dy = d.y - offsetDestinoY
          const [cx, cy] = pontoBezierVertical(ox, oy, dx, dy, parcial)
          const [r1x, r1y] = pontoBezierVertical(ox, oy, dx, dy, Math.max(0, parcial - 0.04))
          const [r2x, r2y] = pontoBezierVertical(ox, oy, dx, dy, Math.max(0, parcial - 0.08))
          pacotes.push({
            cabecaX: Math.round(cx),
            cabecaY: Math.round(cy),
            rastro1X: Math.round(r1x),
            rastro1Y: Math.round(r1y),
            rastro2X: Math.round(r2x),
            rastro2Y: Math.round(r2y),
            corRastro,
            corCauda,
          })
        }
      }
    }

    for (const pk of pacotes) {
      ctx.fillStyle = pk.corCauda
      ctx.fillRect(pk.rastro2X - 1, pk.rastro2Y - 1, 2, 2)
      ctx.fillStyle = pk.corRastro
      ctx.fillRect(pk.rastro1X - 1, pk.rastro1Y - 1, 2, 2)
      ctx.fillStyle = paleta.estrela
      ctx.fillRect(pk.cabecaX - 2, pk.cabecaY - 2, 4, 4)
    }
  } finally {
    ctx.globalAlpha = 1
  }
}

function desenharCurvasInspecao(ctx: CanvasRenderingContext2D, st: EstadoQuadroRede, info: InspecaoNeuronio | null) {
  const { geo, paleta, neuronioFoco } = st
  if (neuronioFoco === null || info === null) return
  const { celular, posicoes, raiosNo } = geo
  const origem = posicoes[neuronioFoco.k][neuronioFoco.i]
  if (origem === undefined) return

  const raioOrigem = raiosNo[neuronioFoco.k]
  const raioSaida = celular ? 7 : 10
  const camadaSeguinte = posicoes[neuronioFoco.k + 1]
  const camadaAnterior = neuronioFoco.k > 0 ? posicoes[neuronioFoco.k - 1] : undefined
  const raioSeguinte = neuronioFoco.k === 2 ? raioSaida : (raiosNo[neuronioFoco.k + 1] ?? 5) + 2
  const raioAnterior = neuronioFoco.k > 0 ? (raiosNo[neuronioFoco.k - 1] ?? 5) + 2 : 0

  const tracarPar = (a: Ponto, offA: number, b: Ponto, offB: number) => {
    const ox = a.x + 0.5
    const oy = a.y + offA
    const dx = b.x + 0.5
    const dy = b.y - offB
    const [c1x, c1y, c2x, c2y] = controleBezierVertical(ox, oy, dx, dy)
    ctx.moveTo(ox, oy)
    ctx.bezierCurveTo(c1x, c1y, c2x, c2y, dx, dy)
  }

  ctx.lineWidth = 1.5
  if (camadaSeguinte !== undefined && info.saidasPos.length > 0) {
    ctx.strokeStyle = paleta.azul
    ctx.beginPath()
    for (const j of info.saidasPos) {
      const dest = camadaSeguinte[j]
      if (dest !== undefined) tracarPar(origem, raioOrigem + 2, dest, raioSeguinte)
    }
    ctx.stroke()
  }

  if (camadaAnterior !== undefined && info.entradasPos.length > 0) {
    ctx.strokeStyle = paleta.corAcentoForte
    ctx.beginPath()
    for (const prev of info.entradasPos) {
      const pAnt = camadaAnterior[prev]
      if (pAnt !== undefined) tracarPar(pAnt, raioAnterior, origem, raioOrigem + 2)
    }
    ctx.stroke()
  }

  if (info.inibitoriasSaida.length > 0 || info.inibitoriasEntrada.length > 0) {
    ctx.strokeStyle = paleta.corRosaForte
    ctx.setLineDash([4, 3])
    ctx.beginPath()
    if (camadaSeguinte !== undefined) {
      for (const j of info.inibitoriasSaida) {
        const dest = camadaSeguinte[j]
        if (dest !== undefined) tracarPar(origem, raioOrigem + 2, dest, raioSeguinte)
      }
    }
    if (camadaAnterior !== undefined) {
      for (const prev of info.inibitoriasEntrada) {
        const pAnt = camadaAnterior[prev]
        if (pAnt !== undefined) tracarPar(pAnt, raioAnterior, origem, raioOrigem + 2)
      }
    }
    ctx.stroke()
    ctx.setLineDash([])
  }
}

function desenharSoquetesNeuronios(ctx: CanvasRenderingContext2D, st: EstadoQuadroRede, frente: number) {
  const { geo, paleta, resultado, xParcial, neuronioFoco, alvoHover } = st
  const { posicoes, raiosNo } = geo
  const ativacoes: readonly (readonly number[])[] = [xParcial, resultado.h1, resultado.h2]
  const blocoHover = alvoHover?.tipo === 'pixel' ? blocoDoPixel(alvoHover.lin, alvoHover.col) : -1
  const camadas: readonly (0 | 1 | 2)[] = [0, 1, 2]

  for (const k of camadas) {
    const r = raiosNo[k]
    const lado = r * 2
    const cavidade = Math.max(2, lado - 2)
    const passou = frente >= k
    const listaAtiv = ativacoes[k]
    const nos = posicoes[k]
    if (listaAtiv === undefined) continue

    for (let i = 0; i < nos.length; i++) {
      const p = nos[i]
      if (p === undefined) continue
      const a = listaAtiv[i] ?? 0
      const focado = neuronioFoco?.k === k && neuronioFoco?.i === i
      const emHover =
        (alvoHover?.tipo === 'neuronio' && alvoHover.k === k && alvoHover.i === i) || (k === 0 && blocoHover === i)
      const aceso = passou && a > LIMIAR_ATIVACAO_CONTA

      let corAtiva = paleta.linha
      if (focado) {
        corAtiva = paleta.estrela
      } else if (aceso) {
        if (k === 0) corAtiva = paleta.azul
        else if (a <= 0.22) corAtiva = paleta.ceu
        else if (a <= 0.42) corAtiva = paleta.acento
        else corAtiva = paleta.dourado
      }

      if (focado) {
        desenharHaloDegraus(ctx, p.x, p.y, lado, paleta.halos.estrela)
      } else if (aceso && a > 0.34) {
        const halo = k === 0 ? paleta.halos.azul : a > 0.42 ? paleta.halos.dourado : paleta.halos.acento
        desenharHaloDegraus(ctx, p.x, p.y, lado, halo)
      }

      // Pinos superior e inferior 2×2 do micro-soquete.
      const corPino = focado ? paleta.estrela : aceso ? corAtiva : paleta.linha
      ctx.fillStyle = corPino
      ctx.fillRect(p.x - 1, p.y - r - 2, 2, 2)
      ctx.fillRect(p.x - 1, p.y + r, 2, 2)

      // Moldura externa 1 px + cavidade escura fundo-baixo.
      const x0 = p.x - r
      const y0 = p.y - r
      ctx.fillStyle = focado ? paleta.estrela : aceso ? corAtiva : emHover ? paleta.azul : paleta.linha
      ctx.fillRect(x0, y0, lado, lado)
      ctx.fillStyle = paleta.baixo
      ctx.fillRect(x0 + 1, y0 + 1, cavidade, cavidade)

      // Núcleo interno escalado em degraus discretos (2/4/6/8 px) pela ativação ReLU.
      if (focado) {
        const nFoco = Math.max(2, cavidade - 2)
        ctx.fillStyle = paleta.estrela
        ctx.fillRect(Math.round(p.x - nFoco / 2), Math.round(p.y - nFoco / 2), nFoco, nFoco)
      } else if (aceso) {
        let degrau = 2
        if (a > 0.72) degrau = 8
        else if (a > 0.45) degrau = 6
        else if (a > 0.22) degrau = 4
        const tamNucleo = Math.min(cavidade, degrau)
        ctx.fillStyle = corAtiva
        ctx.fillRect(Math.round(p.x - tamNucleo / 2), Math.round(p.y - tamNucleo / 2), tamNucleo, tamNucleo)
        if (a > 0.65 && tamNucleo >= 4) {
          ctx.fillStyle = paleta.estrela
          ctx.fillRect(p.x - 1, p.y - 1, 2, 2)
        }
      } else {
        ctx.fillStyle = paleta.poeira
        ctx.fillRect(p.x - 1, p.y - 1, 2, 2)
      }

      if (focado || emHover) {
        desenharCantosSelecao(ctx, x0 - 3, y0 - 3, lado + 6, lado + 6, focado ? paleta.estrela : paleta.azul)
      }
    }
  }
}

function desenharModulosSaida(ctx: CanvasRenderingContext2D, st: EstadoQuadroRede, frente: number) {
  const { geo, paleta, fonte, faseOnda, resultado, valoresExibidos, emFila, alvoHover } = st
  const { altura, celular, alinhadoAosCartoes, posicoes, modulosSaida } = geo
  const chegou = frente >= 2.85 || faseOnda >= 1
  const sSaida = celular ? 14 : 20
  const idxVencedora = SERVICOS_ORDEM.indexOf(resultado.vencedora)
  const halosSaida: readonly [HaloCor, HaloCor, HaloCor] = [
    paleta.halos.azul,
    paleta.halos.dourado,
    paleta.halos.pessego,
  ]

  for (let i = 0; i < SERVICOS_ORDEM.length; i++) {
    const id = SERVICOS_ORDEM[i]
    const p = posicoes[3][i]
    const mod = modulosSaida[i]
    const corServico = paleta.coresSaida[i]
    const corHalo = paleta.coresSaidaHalo[i]
    const haloServico = halosSaida[i]
    const valor = Math.min(1, Math.max(0, valoresExibidos[i] ?? 0))
    if (
      id === undefined ||
      p === undefined ||
      mod === undefined ||
      corServico === undefined ||
      corHalo === undefined ||
      haloServico === undefined
    ) {
      continue
    }

    const ganhou = chegou && i === idxVencedora
    const naFila = emFila === id && !chegou
    const emHover = alvoHover?.tipo === 'saida' && alvoHover.servico === id

    // Chassi embutido de hardware com furos 2×2 nos cantos.
    ctx.fillStyle = ganhou ? paleta.corChassiVencedor : paleta.corChassiModulo
    ctx.fillRect(mod.x, mod.y, mod.w, mod.h)
    ctx.strokeStyle = ganhou || emHover ? corServico : paleta.linha
    ctx.lineWidth = 1
    ctx.strokeRect(mod.x + 0.5, mod.y + 0.5, mod.w - 1, mod.h - 1)
    if (ganhou) {
      ctx.fillStyle = corServico
      ctx.fillRect(mod.x, mod.y, mod.w, 2)
    }

    const corFuro = ganhou ? corServico : paleta.corLinhaSutil
    ctx.fillStyle = corFuro
    ctx.fillRect(mod.x + 4, mod.y + 4, 2, 2)
    ctx.fillRect(mod.x + mod.w - 6, mod.y + 4, 2, 2)
    ctx.fillRect(mod.x + 4, mod.y + mod.h - 6, 2, 2)
    ctx.fillRect(mod.x + mod.w - 6, mod.y + mod.h - 6, 2, 2)

    // Cabeçote de recepção com 3 pads acima do nó chanfrado.
    const ny = Math.round(mod.y - sSaida / 2)
    const nx = Math.round(p.x - sSaida / 2)
    ctx.fillStyle = ganhou ? corServico : paleta.linha
    ctx.fillRect(p.x - 5, ny - 3, 2, 3)
    ctx.fillRect(p.x - 1, ny - 3, 2, 3)
    ctx.fillRect(p.x + 3, ny - 3, 2, 3)

    // Nó chanfrado 20×20 (14×14 no celular) montado na borda superior do módulo.
    if (ganhou) desenharHaloDegraus(ctx, p.x, mod.y, sSaida, haloServico)
    ctx.fillStyle = corServico
    ctx.fillRect(nx + 2, ny, sSaida - 4, sSaida)
    ctx.fillRect(nx, ny + 2, sSaida, sSaida - 4)
    ctx.fillStyle = paleta.baixo
    ctx.fillRect(nx + 2, ny + 2, sSaida - 4, sSaida - 4)
    const miolo = Math.max(2, Math.round((sSaida - 8) * Math.min(1, valor + 0.25)))
    ctx.fillStyle = ganhou ? paleta.estrela : corServico
    ctx.fillRect(Math.round(p.x - miolo / 2), Math.round(mod.y - miolo / 2), miolo, miolo)

    if (naFila) {
      ctx.strokeStyle = paleta.estrela
      ctx.lineWidth = 1
      ctx.setLineDash([3, 2])
      ctx.strokeRect(nx - 3.5, ny - 3.5, sSaida + 7, sSaida + 7)
      ctx.setLineDash([])
    }

    // Cabeçalho interno: mini-ícone 9×9 (desktop) + nome do serviço (badge invertido no vencedor).
    const nome = ROTULOS_SERVICOS_CURTOS[id]
    if (!celular) {
      const headerY = mod.y + 32
      ctx.textBaseline = 'middle'
      ctx.textAlign = 'left'
      ctx.font = `700 14px ${fonte}`
      let nomeW = Math.ceil(ctx.measureText(nome).width)
      if (9 + 7 + nomeW + 18 > mod.w - 10) {
        ctx.font = `700 12px ${fonte}`
        nomeW = Math.ceil(ctx.measureText(nome).width)
      }
      const conteudoW = Math.min(mod.w - 22, 9 + 7 + nomeW)
      const badgeW = Math.min(mod.w - 12, conteudoW + 16)
      const badgeX = Math.round(p.x - badgeW / 2)
      const inicioX = Math.max(badgeX + 6, Math.round(p.x - conteudoW / 2))
      const maxTextoW = Math.max(20, badgeX + badgeW - (inicioX + 16) - 4)

      if (ganhou) {
        ctx.fillStyle = corServico
        ctx.fillRect(badgeX, headerY - 11, badgeW, 22)
        desenharMiniIcone(ctx, id, inicioX, headerY - 4, paleta.baixo)
        ctx.fillStyle = paleta.baixo
      } else {
        if (naFila) {
          ctx.strokeStyle = corServico
          ctx.strokeRect(badgeX + 0.5, headerY - 10.5, badgeW - 1, 21)
        }
        desenharMiniIcone(ctx, id, inicioX, headerY - 4, corServico)
        ctx.fillStyle = paleta.texto
      }
      ctx.fillText(nome, inicioX + 16, headerY + 1, maxTextoW)

      // Medidor VU LED de 16 segmentos com régua milimétrica (0/25/50/75/100%).
      const totalSegs = 16
      const vuX = mod.x + 12
      const vuW = mod.w - 24
      const vuY = mod.y + 52
      const vuH = 10
      ctx.fillStyle = paleta.baixo
      ctx.fillRect(vuX, vuY, vuW, vuH + 4)
      ctx.strokeStyle = paleta.linha
      ctx.strokeRect(vuX + 0.5, vuY + 0.5, vuW - 1, vuH + 3)

      const internoX = vuX + 2
      const internoW = vuW - 4
      const gap = 2
      const segW = Math.max(2, (internoW - (totalSegs - 1) * gap) / totalSegs)
      const acesos = Math.round(valor * totalSegs)
      for (let s = 0; s < totalSegs; s++) {
        const sx = Math.round(internoX + s * (segW + gap))
        const sw = Math.max(2, Math.round(internoX + (s + 1) * segW + s * gap) - sx)
        if (s < acesos) {
          ctx.fillStyle = s === acesos - 1 ? paleta.estrela : corServico
        } else {
          ctx.fillStyle = paleta.corSegmentoApagado
        }
        ctx.fillRect(sx, vuY + 2, sw, vuH)
      }

      // Régua milimétrica abaixo do VU LED.
      const reguaY = vuY + vuH + 6
      const marcas: readonly [number, string, CanvasTextAlign][] = [
        [0, '0', 'left'],
        [0.25, '25', 'center'],
        [0.5, '50', 'center'],
        [0.75, '75', 'center'],
        [1, '100', 'right'],
      ]
      ctx.font = `500 9px ${fonte}`
      ctx.textBaseline = 'top'
      for (const [frac, rot, alin] of marcas) {
        const tx = Math.round(vuX + frac * (vuW - 1))
        ctx.fillStyle = paleta.linha
        ctx.fillRect(tx, reguaY, 1, 3)
        ctx.fillStyle = paleta.poeira
        ctx.textAlign = alin
        ctx.fillText(rot, tx, reguaY + 4)
      }

      // Rodapé numérico: confiança à esquerda + valor pt-BR à direita.
      const rodapeY = mod.y + mod.h - 14
      ctx.textBaseline = 'middle'
      ctx.textAlign = 'left'
      ctx.font = `500 11px ${fonte}`
      ctx.fillStyle = paleta.poeira
      ctx.fillText('confiança', mod.x + 12, rodapeY)
      ctx.textAlign = 'right'
      ctx.font = `700 14px ${fonte}`
      ctx.fillStyle = ganhou ? corServico : paleta.suave
      ctx.fillText(formatarPtBr(valor), mod.x + mod.w - 12, rodapeY)
    } else {
      // Versão mobile compacta: ajusta fonte se o módulo ficar estreito para não vazar do badge.
      const headerY = mod.y + 24
      ctx.textBaseline = 'middle'
      ctx.textAlign = 'center'
      ctx.font = `700 12px ${fonte}`
      let nomeW = Math.ceil(ctx.measureText(nome).width)
      if (nomeW > mod.w - 12) {
        ctx.font = `700 11px ${fonte}`
        nomeW = Math.ceil(ctx.measureText(nome).width)
      }
      if (nomeW > mod.w - 10) {
        ctx.font = `700 10px ${fonte}`
        nomeW = Math.ceil(ctx.measureText(nome).width)
      }
      const badgeW = Math.min(mod.w - 6, nomeW + 10)
      if (ganhou) {
        ctx.fillStyle = corServico
        ctx.fillRect(Math.round(p.x - badgeW / 2), headerY - 9, badgeW, 18)
        ctx.fillStyle = paleta.baixo
      } else {
        ctx.fillStyle = paleta.texto
      }
      ctx.fillText(nome, p.x, headerY + 1, Math.max(20, badgeW - 6))

      const totalSegs = 10
      const vuX = mod.x + 7
      const vuW = mod.w - 14
      const vuY = mod.y + 42
      const vuH = 7
      ctx.fillStyle = paleta.baixo
      ctx.fillRect(vuX, vuY, vuW, vuH + 4)
      ctx.strokeStyle = paleta.linha
      ctx.strokeRect(vuX + 0.5, vuY + 0.5, vuW - 1, vuH + 3)

      const internoX = vuX + 2
      const internoW = vuW - 4
      const gap = 1
      const segW = Math.max(2, (internoW - (totalSegs - 1) * gap) / totalSegs)
      const acesos = Math.round(valor * totalSegs)
      for (let s = 0; s < totalSegs; s++) {
        const sx = Math.round(internoX + s * (segW + gap))
        const sw = Math.max(2, Math.round(internoX + (s + 1) * segW + s * gap) - sx)
        ctx.fillStyle = s < acesos ? (s === acesos - 1 ? paleta.estrela : corServico) : paleta.corSegmentoApagado
        ctx.fillRect(sx, vuY + 2, sw, vuH)
      }

      const rodapeY = mod.y + mod.h - 14
      ctx.font = `700 12px ${fonte}`
      ctx.fillStyle = ganhou ? corServico : paleta.suave
      ctx.fillText(formatarPtBr(valor), p.x, rodapeY)
    }

    // Portas físicas inferiores nos 3 módulos quando alinhados aos cartões DOM (>= 900 px).
    if (alinhadoAosCartoes) {
      const yBase = mod.y + mod.h
      const altTrilha = Math.max(2, altura - (yBase + 2))
      ctx.fillStyle = ganhou ? corServico : paleta.linha
      ctx.fillRect(Math.round(p.x - 5), yBase - 2, 10, 4)
      if (ganhou) {
        ctx.fillStyle = paleta.estrela
        ctx.fillRect(Math.round(p.x - 2), yBase - 1, 4, 2)
        ctx.fillStyle = corHalo
        ctx.fillRect(Math.round(p.x - 2), yBase + 2, 4, altTrilha)
        ctx.fillStyle = corServico
        ctx.fillRect(Math.round(p.x - 1), yBase + 2, 2, altTrilha)
        ctx.fillStyle = paleta.estrela
        ctx.fillRect(Math.round(p.x - 1), Math.max(yBase + 2, altura - 3), 2, 2)
      } else {
        ctx.fillStyle = paleta.corLinhaSutil
        ctx.fillRect(Math.round(p.x - 1), yBase + 2, 2, altTrilha)
      }
    }
  }

  ctx.textAlign = 'left'
}

function desenharTelemetriaEConector(ctx: CanvasRenderingContext2D, st: EstadoQuadroRede, frente: number) {
  const {
    geo,
    paleta,
    fonte,
    agora,
    ligada,
    pulsoConector,
    faseVarredura,
    faseOnda,
    resultado,
    cache,
    xParcial,
    valoresExibidos,
  } = st
  const { largura, celular, barraTopoH, canalRotulos, conector, camadasY } = geo
  const meioY = Math.round(barraTopoH / 2)
  const chegou = frente >= 2.85 || faseOnda >= 1

  // Conector de 3 pinos energizado quando o axônio encosta ou a rede está ligada.
  const brilhoConector = Math.max(0, 1 - (agora - pulsoConector) / 550)
  if (brilhoConector > 0 || ligada) {
    const corCon = brilhoConector > 0.3 ? paleta.estrela : paleta.dourado
    if (brilhoConector > 0) desenharHaloDegraus(ctx, conector.x + 1, conector.y, 10, paleta.halos.dourado)
    ctx.fillStyle = corCon
    ctx.fillRect(conector.x - 1, conector.y - 4, 3, 1)
    ctx.fillRect(conector.x - 1, conector.y, 3, 1)
    ctx.fillRect(conector.x - 1, conector.y + 4, 3, 1)
  }

  // 3 micro-LEDs de estágio no centro da barra superior (desktop >= 760 px).
  if (largura >= 760) {
    const estadosEstagio: Readonly<Record<'sensor' | 'camadas' | 'saida', { ativo: boolean; cor: string }>> = {
      sensor: { ativo: ligada || (faseVarredura > 0 && faseVarredura < 1), cor: paleta.azul },
      camadas: { ativo: ligada && frente > 0.08, cor: paleta.acento },
      saida: { ativo: ligada && chegou, cor: paleta.dourado },
    }
    ctx.font = `700 10px ${fonte}`
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'left'
    for (const est of posicoesEstagiosTopo(largura)) {
      const info = estadosEstagio[est.id]
      if (!info.ativo) continue
      ctx.fillStyle = info.cor
      ctx.fillRect(est.ledX, meioY - 2, 4, 4)
      ctx.fillStyle = paleta.texto
      ctx.fillText(est.rotulo, est.textoX, meioY)
    }
  }

  // Status direito: LED 8×8 emoldurado + texto + tag bordada `ruído N px`.
  const ledTexto = ligada ? 'ligada' : 'em espera'
  ctx.font = `700 ${celular ? 10 : 11}px ${fonte}`
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'right'
  const ledX = largura - 14
  ctx.fillStyle = ligada ? paleta.dourado : paleta.poeira
  ctx.fillText(ledTexto, ledX, meioY)
  const textoLarg = Math.ceil(ctx.measureText(ledTexto).width)
  const caixaLedX = ledX - textoLarg - 14
  if (ligada) desenharHaloDegraus(ctx, caixaLedX + 4, meioY, 8, paleta.halos.acento)
  ctx.fillStyle = paleta.baixo
  ctx.fillRect(caixaLedX, meioY - 4, 8, 8)
  ctx.strokeStyle = ligada ? paleta.dourado : paleta.linha
  ctx.lineWidth = 1
  ctx.strokeRect(caixaLedX + 0.5, meioY - 3.5, 7, 7)
  ctx.fillStyle = ligada ? paleta.acento : paleta.linha
  ctx.fillRect(caixaLedX + 2, meioY - 2, 4, 4)

  if (resultado.trocados.length > 0) {
    ctx.font = `700 ${celular ? 10 : 11}px ${fonte}`
    let tagTexto = `ruído ${resultado.trocados.length} px`
    let tagW = Math.ceil(ctx.measureText(tagTexto).width) + 12
    let tagX = caixaLedX - tagW - 8
    // Em celulares muito estreitos (ex.: 320 px), compacta para não colidir com o rótulo `rede 16-28-28-3`.
    if (celular && tagX < 114) {
      tagTexto = `ruído ${resultado.trocados.length}`
      tagW = Math.ceil(ctx.measureText(tagTexto).width) + 10
      tagX = caixaLedX - tagW - 6
    }
    const tagH = 16
    const tagY = meioY - Math.round(tagH / 2)
    ctx.fillStyle = paleta.baixo
    ctx.fillRect(tagX, tagY, tagW, tagH)
    ctx.strokeStyle = paleta.corRosaSuave
    ctx.strokeRect(tagX + 0.5, tagY + 0.5, tagW - 1, tagH - 1)
    ctx.fillStyle = paleta.rosa
    ctx.textAlign = 'center'
    ctx.fillText(tagTexto, tagX + Math.round(tagW / 2), meioY)
  }

  ctx.textAlign = 'left'

  const ativosEntrada = faseVarredura < 1 ? contarAtivos(xParcial) : cache.ativosPorCamada[0]
  const ativosOculta1 = frente >= 1 ? cache.ativosPorCamada[1] : 0
  const ativosOculta2 = frente >= 2 ? cache.ativosPorCamada[2] : 0
  const maxSaida = Math.max(valoresExibidos[0], valoresExibidos[1], valoresExibidos[2])

  const telemetriaCamadas: readonly [
    { rotulo: string; conta: string; cor: string; aceso: boolean },
    { rotulo: string; conta: string; cor: string; aceso: boolean },
    { rotulo: string; conta: string; cor: string; aceso: boolean },
    { rotulo: string; conta: string; cor: string; aceso: boolean },
  ] = [
    {
      rotulo: `entrada ${ENTRADAS}`,
      conta: `${ativosEntrada}/${ENTRADAS}`,
      cor: paleta.azul,
      aceso: ativosEntrada > 0,
    },
    { rotulo: `oculta ${OCULTOS}`, conta: `${ativosOculta1}/${OCULTOS}`, cor: paleta.acento, aceso: ativosOculta1 > 0 },
    { rotulo: `oculta ${OCULTOS}`, conta: `${ativosOculta2}/${OCULTOS}`, cor: paleta.acento, aceso: ativosOculta2 > 0 },
    {
      rotulo: `saída ${SERVICOS_ORDEM.length}`,
      conta: `máx ${formatarPtBr(maxSaida)}`,
      cor: paleta.dourado,
      aceso: chegou,
    },
  ]

  const camadas: readonly (0 | 1 | 2 | 3)[] = [0, 1, 2, 3]
  if (canalRotulos > 0) {
    // Atualiza apenas LED e contador vivo sobre as etiquetas-chip desenhadas na base offscreen.
    ctx.font = `500 10px ${fonte}`
    ctx.textBaseline = 'middle'
    for (const k of camadas) {
      const info = telemetriaCamadas[k]
      const yChip = yChipCamada(geo, k)
      ctx.fillStyle = info.aceso ? info.cor : paleta.linha
      ctx.fillRect(CHIP_TELEMETRIA.x + 8, yChip - 8, 4, 4)
      ctx.fillStyle = info.aceso ? (k === 3 ? paleta.dourado : paleta.suave) : paleta.poeira
      ctx.fillText(info.conta, CHIP_TELEMETRIA.x + 16, yChip + 6)
    }
  } else {
    // Celular e larguras intermediárias: micro-etiquetas opacas fora das pistas PCB e acima dos nós.
    ctx.font = `700 10px ${fonte}`
    ctx.textBaseline = 'middle'
    const primeiroNoEntradaX = geo.posicoes[0][0]?.x ?? 0
    for (const k of camadas) {
      const info = telemetriaCamadas[k]
      const textoCompleto = `${info.rotulo}  ${info.conta}`
      const textoW = Math.ceil(ctx.measureText(textoCompleto).width)
      const pillW = textoW + 16
      const pillH = ALTURA_PILL_CAMADA
      const pillX = 12
      let pillY: number
      if (k === 0) {
        const cabeNaMargemEsquerda = !celular && pillX + pillW + 8 <= primeiroNoEntradaX - geo.raiosNo[0]
        pillY = cabeNaMargemEsquerda
          ? Math.round(camadasY[0] - pillH / 2)
          : Math.min(camadasY[0] - geo.raiosNo[0] - 2 - pillH - 2, geo.pistasPoolingY[3] + 4)
      } else {
        pillY = camadasY[k] - deslocamentoPillCamada(celular, k)
      }

      ctx.fillStyle = paleta.baixo
      ctx.fillRect(pillX, pillY, pillW, pillH)
      ctx.strokeStyle = paleta.corLinhaSutil
      ctx.lineWidth = 1
      ctx.strokeRect(pillX + 0.5, pillY + 0.5, pillW - 1, pillH - 1)
      ctx.fillStyle = info.aceso ? info.cor : paleta.linha
      ctx.fillRect(pillX + 4, pillY + 4, 4, 4)
      ctx.fillStyle = paleta.texto
      ctx.fillText(info.rotulo, pillX + 11, pillY + 7)
      const rotW = Math.ceil(ctx.measureText(`${info.rotulo}  `).width)
      ctx.fillStyle = info.aceso ? (k === 3 ? paleta.dourado : paleta.suave) : paleta.poeira
      ctx.fillText(info.conta, pillX + 11 + rotW, pillY + 7)
    }
  }
}

function desenharTooltipInspecao(ctx: CanvasRenderingContext2D, st: EstadoQuadroRede, info: InspecaoNeuronio | null) {
  const { geo, paleta, fonte, neuronioFoco } = st
  if (neuronioFoco === null || info === null) return
  const origem = geo.posicoes[neuronioFoco.k][neuronioFoco.i]
  if (origem === undefined) return

  const nomeCamada = NOMES_CAMADA_INSPECAO[neuronioFoco.k]
  // Sem zero à esquerda na numeração (#1, #2, #14) para cumprir G22.
  const titulo = `${nomeCamada} #${neuronioFoco.i + 1}`
  const ativTexto = `ativação ${formatarPtBr(info.ativacao)}`
  const totalPos = info.saidasPos.length + info.entradasPos.length
  const totalNeg = info.inibitoriasSaida.length + info.inibitoriasEntrada.length
  const textoPos = `+${totalPos}`
  const textoNeg = `-${totalNeg}`
  const textoPesos = 'pesos'

  ctx.font = `700 11px ${fonte}`
  const wTitulo = Math.ceil(ctx.measureText(titulo).width)
  const wPos = Math.ceil(ctx.measureText(textoPos).width)
  const wNeg = Math.ceil(ctx.measureText(textoNeg).width)
  ctx.font = `500 11px ${fonte}`
  const wAtiv = Math.ceil(ctx.measureText(ativTexto).width)
  const wPesos = Math.ceil(ctx.measureText(textoPesos).width)

  // Mantém a etiqueta fora do canal esquerdo de telemetria no desktop (evita cobrir chips em 820..1440 px).
  const minX = geo.canalRotulos > 0 ? CHIP_TELEMETRIA.x + CHIP_TELEMETRIA.w + 8 : 12
  const larguraLinha1 = wTitulo + 18 + 6 + wPos + 10 + 6 + wNeg
  const larguraLinha2 = wAtiv + 14 + wPesos
  const boxW = Math.min(geo.largura - minX - 12, Math.max(176, Math.max(larguraLinha1, larguraLinha2) + 22))
  const boxH = 44
  const raio = geo.raiosNo[neuronioFoco.k]
  const boxX = Math.max(minX, Math.min(geo.largura - boxW - 12, Math.round(origem.x - boxW / 2)))

  let ySugerido: number
  if (neuronioFoco.k === 0) {
    ySugerido = origem.y + raio + 10
    if (geo.canalRotulos === 0) {
      const tetoPillOculta1 = geo.camadasY[1] - deslocamentoPillCamada(geo.celular, 1) - 2
      ySugerido = Math.min(ySugerido, tetoPillOculta1 - boxH)
      ySugerido = Math.max(origem.y + raio + 3, ySugerido)
    }
  } else if (geo.canalRotulos === 0) {
    // Em larguras sem canal lateral, posiciona acima da micro-etiqueta da camada para não recortar o rótulo.
    const tetoPill = geo.camadasY[neuronioFoco.k] - deslocamentoPillCamada(geo.celular, neuronioFoco.k) - 2
    ySugerido = tetoPill - boxH
  } else {
    ySugerido = origem.y - raio - 10 - boxH
  }
  const boxY = Math.max(geo.barraTopoH + 6, Math.min(geo.altura - boxH - 6, Math.round(ySugerido)))

  ctx.fillStyle = paleta.baixo
  ctx.fillRect(boxX, boxY, boxW, boxH)
  ctx.strokeStyle = paleta.estrela
  ctx.lineWidth = 1
  ctx.strokeRect(boxX + 0.5, boxY + 0.5, boxW - 1, boxH - 1)
  ctx.fillStyle = neuronioFoco.k === 0 ? paleta.azul : paleta.acento
  ctx.fillRect(boxX, boxY, 3, boxH)

  ctx.textBaseline = 'middle'
  ctx.textAlign = 'left'
  ctx.font = `700 11px ${fonte}`
  ctx.fillStyle = paleta.estrela
  ctx.fillText(titulo, boxX + 10, boxY + 14)

  // Contadores de pesos positivos (azul) e inibitórios (rosa) alinhados à direita da linha 1.
  const dirX = boxX + boxW - 10
  ctx.textAlign = 'right'
  ctx.fillStyle = paleta.rosa
  ctx.fillText(textoNeg, dirX, boxY + 14)
  ctx.fillRect(dirX - wNeg - 7, boxY + 12, 4, 4)
  const posDirX = dirX - wNeg - 14
  ctx.fillStyle = paleta.azul
  ctx.fillText(textoPos, posDirX, boxY + 14)
  ctx.fillRect(posDirX - wPos - 7, boxY + 12, 4, 4)

  ctx.textAlign = 'left'
  ctx.font = `500 11px ${fonte}`
  ctx.fillStyle = paleta.dourado
  ctx.fillText(ativTexto, boxX + 10, boxY + 31)
  ctx.textAlign = 'right'
  ctx.fillStyle = paleta.poeira
  ctx.fillText(textoPesos, dirX, boxY + 31)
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
  const inspecao =
    estado.neuronioFoco !== null
      ? inspecionarNeuronio(estado.neuronioFoco.k, estado.neuronioFoco.i, estado.resultado)
      : null
  desenharSensorEPoolingVivos(ctx, estado)
  desenharOndaSinaptica(ctx, estado, frente)
  desenharCurvasInspecao(ctx, estado, inspecao)
  desenharSoquetesNeuronios(ctx, estado, frente)
  desenharModulosSaida(ctx, estado, frente)
  desenharTelemetriaEConector(ctx, estado, frente)
  desenharTooltipInspecao(ctx, estado, inspecao)
}
