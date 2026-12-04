// Motor puro de renderização pixel art dual-buffer (cor base + luz aditiva) para Canvas 2D.
// Sem dependência de DOM ou React: testável direto no Node (tests/pixel.spec.ts).

import type { Rgb } from './paleta'

/** Quadro dual-buffer com plano de cor RGBA (`col`) e plano de luz aditiva (`lit`), ambos de tamanho `w * h * 4`. */
export type QuadroDual = {
  readonly w: number
  readonly h: number
  readonly col: Uint8ClampedArray
  readonly lit: Uint8ClampedArray
}

/** Matriz de dithering ordenado Bayer 4x4 (valores inteiros únicos de 0 a 15). */
export const MATRIZ_BAYER_4: readonly (readonly [number, number, number, number])[] = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
]

function normalizarDimensao(valor: number): number {
  if (!Number.isFinite(valor)) return 1
  return Math.max(1, Math.floor(valor))
}

/**
 * Aloca um `QuadroDual` normalizando largura e altura para inteiros >= 1.
 * Evita falhas de `ImageData` em viewports 0x0 ou medidas degeneradas.
 */
export function criarQuadro(w: number, h: number): QuadroDual {
  const largura = normalizarDimensao(w)
  const altura = normalizarDimensao(h)
  const bytes = largura * altura * 4
  return {
    w: largura,
    h: altura,
    col: new Uint8ClampedArray(bytes),
    lit: new Uint8ClampedArray(bytes),
  }
}

/**
 * Limpa o plano de cor com `(rgb, alfa)` e zera o plano de luz aditiva.
 * Quando `alfa <= 0`, limpa ambos os buffers para transparência total.
 */
export function limparQuadro(f: QuadroDual, rgb: Rgb, alfa = 255): void {
  f.lit.fill(0)
  const a = Number.isFinite(alfa) ? Math.min(255, Math.max(0, Math.round(alfa))) : 0
  if (a === 0) {
    f.col.fill(0)
    return
  }
  const [r, g, b] = rgb
  const total = f.col.length
  for (let i = 0; i < total; i += 4) {
    f.col[i] = r
    f.col[i + 1] = g
    f.col[i + 2] = b
    f.col[i + 3] = a
  }
}

/**
 * Escreve um pixel sólido (ou translúcido via `alfa`) no plano de cor, ignorando coordenadas fora de `[0, w) x [0, h)`.
 */
export function porPixel(f: QuadroDual, x: number, y: number, rgb: Rgb, alfa = 255): void {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return
  const px = Math.floor(x)
  const py = Math.floor(y)
  if (px < 0 || py < 0 || px >= f.w || py >= f.h) return
  const a = Number.isFinite(alfa) ? Math.min(255, Math.max(0, Math.round(alfa))) : 0
  const i = (py * f.w + px) * 4
  f.col[i] = rgb[0]
  f.col[i + 1] = rgb[1]
  f.col[i + 2] = rgb[2]
  f.col[i + 3] = a
}

/**
 * Soma luz aditiva saturada em `255` no plano `lit` na coordenada `(x, y)`.
 * Coordenadas fora do quadro ou forças `<= 0` / não finitas são ignoradas.
 */
export function somarLuz(f: QuadroDual, x: number, y: number, rgb: Rgb, forca: number): void {
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(forca) || forca <= 0) return
  const px = Math.floor(x)
  const py = Math.floor(y)
  if (px < 0 || py < 0 || px >= f.w || py >= f.h) return
  const i = (py * f.w + px) * 4
  const atualR = f.lit[i] ?? 0
  const atualG = f.lit[i + 1] ?? 0
  const atualB = f.lit[i + 2] ?? 0
  const atualA = f.lit[i + 3] ?? 0
  f.lit[i] = Math.min(255, atualR + Math.round(rgb[0] * forca))
  f.lit[i + 1] = Math.min(255, atualG + Math.round(rgb[1] * forca))
  f.lit[i + 2] = Math.min(255, atualB + Math.round(rgb[2] * forca))
  f.lit[i + 3] = Math.min(255, atualA + Math.round(255 * forca))
}

/**
 * Aplica brilho radial aditivo com queda quadrática centrada em `(cx, cy)` até `raio`.
 */
export function somarBrilho(f: QuadroDual, cx: number, cy: number, raio: number, rgb: Rgb, forca: number): void {
  if (!Number.isFinite(cx) || !Number.isFinite(cy) || !Number.isFinite(raio) || !Number.isFinite(forca)) return
  if (raio <= 0 || forca <= 0) return

  const xMin = Math.max(0, Math.floor(cx - raio))
  const xMax = Math.min(f.w - 1, Math.ceil(cx + raio))
  const yMin = Math.max(0, Math.floor(cy - raio))
  const yMax = Math.min(f.h - 1, Math.ceil(cy + raio))

  for (let py = yMin; py <= yMax; py++) {
    for (let px = xMin; px <= xMax; px++) {
      const dist = Math.hypot(px - cx, py - cy)
      if (dist > raio) continue
      const queda = 1 - dist / raio
      somarLuz(f, px, py, rgb, forca * queda * queda)
    }
  }
}

/**
 * Desenha uma linha pixelada via algoritmo de Bresenham entre `(x0, y0)` e `(x1, y1)`,
 * com halo aditivo opcional nos pixels da linha e vizinhos cardinais.
 */
export function desenharLinha(
  f: QuadroDual,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  rgb: Rgb,
  luzRgb?: Rgb,
  forcaLuz = 0,
): void {
  if (!Number.isFinite(x0) || !Number.isFinite(y0) || !Number.isFinite(x1) || !Number.isFinite(y1)) return
  let ix0 = Math.round(x0)
  let iy0 = Math.round(y0)
  const ix1 = Math.round(x1)
  const iy1 = Math.round(y1)

  const dx = Math.abs(ix1 - ix0)
  const dy = Math.abs(iy1 - iy0)
  const sx = ix0 < ix1 ? 1 : -1
  const sy = iy0 < iy1 ? 1 : -1
  let erro = dx - dy
  const temLuz = luzRgb !== undefined && Number.isFinite(forcaLuz) && forcaLuz > 0
  const maxPassos = dx + dy + 1

  for (let passo = 0; passo < maxPassos; passo++) {
    porPixel(f, ix0, iy0, rgb)
    if (temLuz && luzRgb !== undefined) {
      somarLuz(f, ix0, iy0, luzRgb, forcaLuz)
      const halo = forcaLuz * 0.35
      somarLuz(f, ix0 - 1, iy0, luzRgb, halo)
      somarLuz(f, ix0 + 1, iy0, luzRgb, halo)
      somarLuz(f, ix0, iy0 - 1, luzRgb, halo)
      somarLuz(f, ix0, iy0 + 1, luzRgb, halo)
    }
    if (ix0 === ix1 && iy0 === iy1) break
    const erroDobro = erro * 2
    if (erroDobro > -dy) {
      erro -= dy
      ix0 += sx
    }
    if (erroDobro < dx) {
      erro += dx
      iy0 += sy
    }
  }
}

/**
 * Combina o plano base `col` com o plano aditivo `lit` gravando em `destino` (`ImageData.data`).
 * Quando `col` está transparente (`alfa === 0`), preserva o brilho aditivo normalizando a croma
 * pelo canal de pico para evitar bordas escuras na composição do navegador.
 */
export function descarregarQuadro(f: QuadroDual, destino: Uint8ClampedArray): void {
  const total = Math.min(f.col.length, f.lit.length, destino.length)
  for (let i = 0; i + 3 < total; i += 4) {
    const cr = f.col[i] ?? 0
    const cg = f.col[i + 1] ?? 0
    const cb = f.col[i + 2] ?? 0
    const ca = f.col[i + 3] ?? 0
    const lr = f.lit[i] ?? 0
    const lg = f.lit[i + 1] ?? 0
    const lb = f.lit[i + 2] ?? 0
    const picoLuz = Math.max(lr, lg, lb)

    if (ca === 0) {
      if (picoLuz === 0) {
        destino[i] = 0
        destino[i + 1] = 0
        destino[i + 2] = 0
        destino[i + 3] = 0
      } else {
        const escala = 255 / picoLuz
        destino[i] = Math.min(255, Math.round(lr * escala))
        destino[i + 1] = Math.min(255, Math.round(lg * escala))
        destino[i + 2] = Math.min(255, Math.round(lb * escala))
        destino[i + 3] = Math.min(255, picoLuz)
      }
      continue
    }

    destino[i] = Math.min(255, cr + lr)
    destino[i + 1] = Math.min(255, cg + lg)
    destino[i + 2] = Math.min(255, cb + lb)
    destino[i + 3] = Math.min(255, Math.max(ca, picoLuz))
  }
}

/**
 * Gerador pseudoaleatório determinístico (Mulberry32) que devolve valores em `[0, 1)`.
 * Mantém raios, arcos e traços estáveis dentro do mesmo quadro.
 */
export function aleatorioSemente(semente: number): () => number {
  let estado = (Number.isFinite(semente) ? Math.trunc(semente) : 0) >>> 0
  return () => {
    // Constante de incremento 0x6d2b79f5 do algoritmo Mulberry32 escrita em decimal.
    estado = (estado + 1831565813) >>> 0
    let t = Math.imul(estado ^ (estado >>> 15), 1 | estado)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
