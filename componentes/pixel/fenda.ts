// Renderizador puro 32-bit da Fenda de Prisma sobre QuadroDual (Canvas 2D, 120x90 — razão 4:3).
// Sem dependência de DOM ou React: testável direto no Node (tests/pixel.spec.ts).
// Todas as cores vêm de `PaletaPixel` lida em runtime de `app/tokens.css` (G26).

import { MATRIZ_BAYER_4, limparQuadro, porPixel, somarBrilho, somarLuz, type QuadroDual } from './buffer'
import { misturarRgb, type PaletaPixel, type Rgb } from './paleta'

/** Largura lógica 32-bit da Fenda de Prisma (razão exata 4:3 com as prévias 1200x900). */
export const LARGURA_FENDA = 120
/** Altura lógica 32-bit da Fenda de Prisma (razão exata 4:3 com as prévias 1200x900). */
export const ALTURA_FENDA = 90

/** Cores de categoria aceitas pela Fenda de Prisma (mapeadas em runtime via PaletaPixel). */
export type CorFendaPrisma = 'azul' | 'dourado' | 'pessego'

/** Parâmetros normalizados de um quadro da Fenda de Prisma. */
export type EstadoFendaPrisma = {
  readonly cor: CorFendaPrisma
  /** Posição horizontal normalizada do foco prismático (`-0.25..1.25`). */
  readonly progressoX: number
  /** Posição vertical normalizada do foco prismático (`0..1`). */
  readonly progressoY: number
  /** Intensidade global do efeito (`0..1`). Valores <= 0.01 limpam o quadro. */
  readonly intensidade: number
  /** Relógio em ms para cintilação sutil de prismas e estrelinhas ao longo da fenda. */
  readonly tempoMs: number
}

function limitar(valor: number, min: number, max: number): number {
  if (!Number.isFinite(valor)) return min
  return Math.min(max, Math.max(min, valor))
}

function bayer(x: number, y: number): number {
  const linha = MATRIZ_BAYER_4[y & 3]
  const celula = linha?.[x & 3] ?? 0
  return (celula + 0.5) / 16
}

type CoresFenda = {
  readonly principal: Rgb
  readonly dispersaoEsq: Rgb
  readonly dispersaoDir: Rgb
  readonly nucleo: Rgb
}

function coresDaCategoria(paleta: PaletaPixel, cor: CorFendaPrisma): CoresFenda {
  switch (cor) {
    case 'azul':
      return {
        principal: paleta.azul,
        dispersaoEsq: paleta.ceu,
        dispersaoDir: paleta.dourado,
        nucleo: misturarRgb(paleta.azul, paleta.estrela, 0.72),
      }
    case 'dourado':
      return {
        principal: paleta.dourado,
        dispersaoEsq: paleta.acento,
        dispersaoDir: paleta.azul,
        nucleo: misturarRgb(paleta.dourado, paleta.estrela, 0.75),
      }
    case 'pessego':
      return {
        principal: paleta.pessego,
        dispersaoEsq: paleta.rosa,
        dispersaoDir: paleta.dourado,
        nucleo: misturarRgb(paleta.pessego, paleta.estrela, 0.72),
      }
  }
}

/**
 * Desenha um quadro 32-bit da Fenda de Prisma em `QuadroDual`, pensado para composição com
 * `mix-blend-mode: screen` sobre as prévias 4:3 de Trabalhos.
 * Combina núcleo especular diagonal, bandas cromáticas de refração com dithering Bayer 4x4,
 * centelhas cristalinas ao longo da aresta e cantoneiras sutis de enquadramento.
 */
export function desenharFendaPrisma(quadro: QuadroDual, paleta: PaletaPixel, estado: EstadoFendaPrisma): void {
  limparQuadro(quadro, paleta.fundoBaixo, 0)

  const intensidade = limitar(estado.intensidade, 0, 1)
  if (intensidade <= 0.01) return

  const pxNorm = limitar(estado.progressoX, -0.35, 1.35)
  const pyNorm = limitar(estado.progressoY, 0, 1)
  const tempoMs = Number.isFinite(estado.tempoMs) ? estado.tempoMs : 0

  const cx = pxNorm * quadro.w
  const cy = pyNorm * quadro.h
  const inclinacao = 0.56
  const cores = coresDaCategoria(paleta, estado.cor)

  // Meia-largura total da banda prismática (núcleo + dispersão cromática lateral).
  const raioBanda = Math.max(12, Math.round(quadro.w * 0.16))
  const fasePulso = Math.sin(tempoMs * 0.0065) * 0.08 + 0.92

  for (let y = 0; y < quadro.h; y++) {
    const dyNorm = Math.abs(y - cy) / Math.max(1, quadro.h)
    const atenuacaoY = Math.max(0.32, 1 - dyNorm * 0.68)
    const centroLinha = cx - (y - cy) * inclinacao
    const xInicio = Math.max(0, Math.floor(centroLinha - raioBanda))
    const xFim = Math.min(quadro.w - 1, Math.ceil(centroLinha + raioBanda))

    for (let x = xInicio; x <= xFim; x++) {
      const u = x - centroLinha
      const dist = Math.abs(u)
      if (dist > raioBanda) continue

      const limiar = bayer(x, y)

      // 1. Núcleo especular estreito no eixo exato da fenda.
      if (dist <= 2.4) {
        const forcaNucleo = (1 - dist / 2.4) * intensidade * atenuacaoY * fasePulso
        if (forcaNucleo > limiar * 0.55) {
          const alfa = Math.round(Math.min(220, forcaNucleo * 215))
          porPixel(quadro, x, y, cores.nucleo, alfa)
          somarLuz(quadro, x, y, paleta.estrela, forcaNucleo * 0.72)
        }
        continue
      }

      // 2. Faixa principal na cor da categoria (ditherizada em Bayer 4x4).
      if (dist <= 7.5) {
        const queda = 1 - (dist - 2.4) / 5.1
        const densidade = queda * intensidade * atenuacaoY * 0.85
        if (densidade > limiar * 0.88) {
          const alfa = Math.round(Math.min(180, densidade * 175))
          porPixel(quadro, x, y, cores.principal, alfa)
          somarLuz(quadro, x, y, cores.principal, densidade * 0.55)
        }
        continue
      }

      // 3. Bandas de refração prismática (esquerda/direita) com textura Bayer 32-bit.
      const quedaRefracao = 1 - (dist - 7.5) / Math.max(1, raioBanda - 7.5)
      const densidade = quedaRefracao * quedaRefracao * intensidade * atenuacaoY * 0.62
      if (densidade > limiar * 0.96) {
        const corBanda = u < 0 ? cores.dispersaoEsq : cores.dispersaoDir
        const alfa = Math.round(Math.min(130, densidade * 135))
        porPixel(quadro, x, y, corBanda, alfa)
        somarLuz(quadro, x, y, corBanda, densidade * 0.42)
      }
    }
  }

  // Centelhas cristalinas 32-bit (estrelinhas em cruz) distribuídas ao longo do eixo da fenda.
  const totalCentelhas = 4
  for (let k = 0; k < totalCentelhas; k++) {
    const deslocY = ((k - 1.5) / 2.4) * quadro.h * 0.48
    const sy = Math.round(cy + deslocY)
    const sx = Math.round(cx - deslocY * inclinacao)
    if (sx < 2 || sx >= quadro.w - 2 || sy < 2 || sy >= quadro.h - 2) continue

    const brilho = (0.55 + 0.45 * Math.sin(tempoMs * 0.009 + k * 1.9)) * intensidade
    if (brilho <= 0.12) continue

    porPixel(quadro, sx, sy, paleta.estrela, Math.round(brilho * 235))
    somarBrilho(quadro, sx, sy, 3.2, cores.principal, brilho * 0.68)
    somarLuz(quadro, sx - 1, sy, paleta.estrela, brilho * 0.6)
    somarLuz(quadro, sx + 1, sy, paleta.estrela, brilho * 0.6)
    somarLuz(quadro, sx, sy - 1, paleta.estrela, brilho * 0.6)
    somarLuz(quadro, sx, sy + 1, paleta.estrela, brilho * 0.6)
  }

  // Cantoneiras prismáticas discretas nos 4 cantos da prévia para dar leitura nítida no foco por teclado.
  const forcaCanto = intensidade * 0.72
  const compCanto = 5
  const cantos: readonly (readonly [number, number, number, number])[] = [
    [2, 2, 1, 1],
    [quadro.w - 3, 2, -1, 1],
    [2, quadro.h - 3, 1, -1],
    [quadro.w - 3, quadro.h - 3, -1, -1],
  ]
  for (const [bx, by, dx, dy] of cantos) {
    for (let i = 0; i < compCanto; i++) {
      const queda = (1 - i / compCanto) * forcaCanto
      somarLuz(quadro, bx + dx * i, by, cores.principal, queda)
      somarLuz(quadro, bx, by + dy * i, cores.principal, queda)
    }
    porPixel(quadro, bx, by, cores.nucleo, Math.round(forcaCanto * 210))
  }
}
